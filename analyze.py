"""SQL + Python analysis of Aster Mutual's AI spend (stress-test scenario). Writes findings.json.

Nothing here knows which problems were planted: the same code would run on real usage logs.
"""
from pathlib import Path
import json
import sqlite3
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
RIGHT_MODEL = {"simple": "small", "standard": "mid", "complex": "frontier"}
TARGET_CACHE_HIT = 0.90   # assumption: share of repeated input that caching would serve once switched on


def analyze(db=ROOT / "aster_ai_usage.sqlite"):
    con = sqlite3.connect(db)
    A = dict(con.execute("SELECT key, value FROM assumptions").fetchall())
    FX = A["fx_usd_per_gbp"]
    MANUAL_GBP_PER_HOUR = A["hourly_pay_gbp"] * A["on_cost_multiplier"]

    # one row per day x workflow x model, priced in GBP
    con.executescript(f"""
    DROP VIEW IF EXISTS usage_cost;
    CREATE VIEW usage_cost AS
    SELECT u.date, substr(u.date, 1, 7) AS month, u.wf_id, w.workflow, w.task_tier, w.dept_id, d.department, u.model_id, m.tier,
           u.requests, u.input_tokens, u.cached_tokens, u.output_tokens,
           u.input_tokens + u.cached_tokens + u.output_tokens AS tokens,
           (u.input_tokens * m.usd_in_per_m + u.cached_tokens * m.usd_cached_per_m + u.output_tokens * m.usd_out_per_m) / 1e6 / {FX} AS cost_gbp
    FROM usage_daily u JOIN workflows w USING (wf_id) JOIN departments d ON d.dept_id = w.dept_id JOIN models m USING (model_id);
    """)
    q = lambda sql: pd.read_sql(sql, con)
    out = {"assumptions": {**A, "manual_gbp_per_hour": round(MANUAL_GBP_PER_HOUR, 2), "target_cache_hit": TARGET_CACHE_HIT}}

    tot = q("SELECT SUM(cost_gbp) cost, SUM(tokens) tokens, SUM(requests) requests FROM usage_cost").iloc[0]
    out["totals"] = {"cost_gbp": round(tot.cost), "tokens": int(tot.tokens), "requests": int(tot.requests)}

    monthly = q("SELECT month, SUM(cost_gbp) cost, SUM(tokens) tokens FROM usage_cost GROUP BY month ORDER BY month")
    out["monthly"] = monthly.round(0).to_dict("records")

    # 1. budget vs actual by department, November (budgets are set for planned November volume)
    nov = q("""SELECT d.department, d.monthly_budget_gbp budget, SUM(c.cost_gbp) actual FROM departments d
               JOIN usage_cost c ON c.dept_id = d.dept_id WHERE month = '2026-11' GROUP BY d.dept_id ORDER BY actual DESC""")
    out["budget_vs_actual_nov"] = nov.round(2).to_dict("records")

    # 2. spend by workflow and model tier
    wf = q("""SELECT workflow, department, task_tier, SUM(cost_gbp) cost, SUM(tokens) tokens,
                     SUM(CASE WHEN tier='Frontier' THEN cost_gbp END) frontier_cost FROM usage_cost GROUP BY wf_id ORDER BY cost DESC""")
    out["by_workflow"] = wf.fillna(0).round(0).to_dict("records")
    out["by_tier"] = q("SELECT tier, SUM(cost_gbp) cost, SUM(tokens) tokens FROM usage_cost GROUP BY tier ORDER BY cost DESC").round(0).to_dict("records")

    # 3. right-sizing: same tokens, priced on the model the task needs
    u = q("SELECT * FROM usage_cost")
    models = q("SELECT * FROM models").set_index("model_id")
    def price(df, model_col):
        m = models.loc[df[model_col]].reset_index(drop=True)
        return (df.input_tokens.values * m.usd_in_per_m + df.cached_tokens.values * m.usd_cached_per_m + df.output_tokens.values * m.usd_out_per_m) / 1e6 / FX
    u["right_model"] = u.task_tier.map(RIGHT_MODEL)
    u["cost_routed"] = price(u, "right_model").values
    u["wrong_model"] = u.model_id != u.right_model
    over = u[(u.wrong_model) & (u.cost_routed < u.cost_gbp)]
    out["routing"] = {"saving_gbp": round((u.cost_gbp - u.cost_routed).clip(lower=0).sum()),
                      "share_of_spend_on_oversized_models": round(over.cost_gbp.sum() / u.cost_gbp.sum(), 3),
                      "simple_tasks_on_frontier_gbp": round(u[(u.task_tier == "simple") & (u.model_id == "frontier")].cost_gbp.sum())}
    # routing curve: share of oversized traffic moved to the right model (0..100%) -> annual-run-rate cost (Nov x 12)
    unov = u[u.month == "2026-11"]
    out["routing_curve_nov"] = [{"moved": s, "cost": round(unov.cost_gbp.sum() - s * (unov.cost_gbp - unov.cost_routed).clip(lower=0).sum())} for s in np.linspace(0, 1, 11).round(1)]

    # 4. caching: repeated input billed at full price
    wfc = q("SELECT wf_id, cacheable_share FROM workflows").set_index("wf_id").cacheable_share
    u["all_input"] = u.input_tokens + u.cached_tokens
    u["cacheable"] = u.all_input * u.wf_id.map(wfc)
    u["cache_target"] = u.cacheable * TARGET_CACHE_HIT
    u["extra_cached"] = (u.cache_target - u.cached_tokens).clip(lower=0)
    m = models.loc[u.model_id].reset_index(drop=True)
    u["cache_saving"] = (u.extra_cached.values * (m.usd_in_per_m - m.usd_cached_per_m)) / 1e6 / FX
    out["caching"] = {"repeated_input_share": round(u.cacheable.sum() / u.all_input.sum(), 3),
                      "billed_as_cached_share": round(u.cached_tokens.sum() / u.all_input.sum(), 3),
                      "saving_gbp": round(u.cache_saving.sum())}

    # 5. anomaly: daily cost per outcome vs its own trailing 28-day median
    d = q("""SELECT c.date, c.wf_id, c.workflow, SUM(c.cost_gbp) cost, SUM(c.tokens) tokens, o.outcomes FROM usage_cost c
             JOIN outcomes_daily o ON o.date = c.date AND o.wf_id = c.wf_id GROUP BY c.date, c.wf_id""")
    d = d[d.outcomes > 0].sort_values("date")
    d["cpo"] = d.cost / d.outcomes
    d["base"] = d.groupby("wf_id").cpo.transform(lambda s: s.shift(1).rolling(28, min_periods=10).median())
    d["ratio"] = d.cpo / d.base
    an = d[d.ratio > 3].sort_values("date")
    out["anomalies"] = an[["date", "workflow", "cost", "tokens", "outcomes", "ratio"]].round(2).to_dict("records")
    if len(an):
        normal = d[(d.wf_id == an.wf_id.iloc[0]) & (d.date.between("2026-09-01", "2026-09-30")) & (d.ratio <= 3)]
        out["runaway"] = {"workflow": an.workflow.iloc[0], "start": an.date.min(), "end": an.date.max(), "days": len(an),
                          "tokens": int(an.tokens.sum()), "cost_gbp": round(an.cost.sum()),
                          "excess_gbp": round(an.cost.sum() - (an.outcomes * an.base).sum()),
                          "peak_ratio": round(an.ratio.max(), 1)}


    # 6. value: cost per outcome vs doing it by hand (November)
    val = q("""SELECT w.wf_id, w.workflow, w.outcome_unit, w.manual_minutes, w.review_minutes, SUM(c.cost_gbp) cost, SUM(c.tokens) tokens,
                      (SELECT SUM(outcomes) FROM outcomes_daily o WHERE o.wf_id = w.wf_id AND substr(o.date,1,7) = '2026-11') outcomes
               FROM workflows w JOIN usage_cost c ON c.wf_id = w.wf_id WHERE c.month = '2026-11' GROUP BY w.wf_id""")
    val["ai_cost_per_outcome"] = val.cost / val.outcomes
    val["manual_cost_per_outcome"] = val.manual_minutes / 60 * MANUAL_GBP_PER_HOUR
    val["review_cost_per_outcome"] = val.review_minutes / 60 * MANUAL_GBP_PER_HOUR      # people still check the AI's work
    val["net_saving_per_outcome"] = val.manual_cost_per_outcome - val.review_cost_per_outcome - val.ai_cost_per_outcome
    val["hours_freed"] = val.outcomes * (val.manual_minutes - val.review_minutes) / 60
    val["value_ratio"] = (val.manual_cost_per_outcome - val.review_cost_per_outcome) / val.ai_cost_per_outcome
    out["value_nov"] = val.sort_values("value_ratio").round(3).to_dict("records")
    out["value_nov_total"] = {"ai_cost": round(val.cost.sum()), "manual_equivalent": round((val.outcomes * val.manual_cost_per_outcome).sum()),
                              "review_cost": round((val.outcomes * val.review_cost_per_outcome).sum()),
                              "net_saving": round((val.outcomes * val.net_saving_per_outcome).sum()),
                              "hours_freed": round(val.hours_freed.sum()), "outcomes": int(val.outcomes.sum())}

    # 7. forecast Dec-Mar: log-linear trend on the last 6 months; plus the same volume with routing + caching fixed
    mm = monthly.tail(6).reset_index(drop=True).copy()
    if "runaway" in out:   # don't let a one-off runaway agent bend the trend
        mm.loc[mm.month == out["runaway"]["start"][:7], "cost"] -= out["runaway"]["excess_gbp"]
    b, a = np.polyfit(np.arange(6), np.log(mm.cost), 1)
    fut = ["2026-12", "2027-01", "2027-02", "2027-03"]
    fc = [float(np.exp(a + b * (6 + i))) for i in range(4)]
    fix_share = 1 - (out["routing_curve_nov"][-1]["cost"] / out["routing_curve_nov"][0]["cost"])
    nov_cache = u[u.month == "2026-11"].cache_saving.sum() / u[u.month == "2026-11"].cost_gbp.sum()
    opt = [v * (1 - fix_share) * (1 - nov_cache) for v in fc]
    out["forecast"] = {"monthly_growth": round(float(np.exp(b) - 1), 3),
                       "rows": [{"month": m_, "trend": round(t), "optimised": round(o)} for m_, t, o in zip(fut, fc, opt)],
                       "optimised_saving_share": round(1 - opt[0] / fc[0], 3)}

    con.close()
    return out, monthly


if __name__ == "__main__":
    out, monthly = analyze()
    (ROOT / "findings.json").write_text(json.dumps(out, indent=1, default=float))
    print(json.dumps({k: out[k] for k in ["totals", "routing", "caching", "runaway", "value_nov_total", "forecast"]}, indent=1, default=float))
    print(pd.DataFrame(out["budget_vs_actual_nov"])); print(pd.DataFrame(out["value_nov"])[["workflow","outcomes","ai_cost_per_outcome","manual_cost_per_outcome","value_ratio","tokens"]])
    print(monthly)
