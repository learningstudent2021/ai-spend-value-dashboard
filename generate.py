"""Generate a year of AI usage for Aster Mutual, a FICTIONAL UK insurer (1,200 staff).

This is a STRESS-TEST SCENARIO, not observed data. Volumes, token sizes and behaviour are simulated,
and three common problems are PLANTED on purpose so the dashboard can show how it finds and sizes them:
  1. oversized models  - teams send tasks to a bigger model than the task needs   (OVERSIZE)
  2. caching left off  - repeated input is mostly billed at the full price       (CACHE_HIT)
  3. a runaway agent   - one agent loops for four days in September              (RUNAWAY)
Department budgets come from a rule fixed before any results were looked at (see budget_rule()).
Prices are real published list prices (OpenAI API, standard short-context rates, read 20 Dec 2026).
Run directly to write aster_ai_usage.sqlite with the default settings; sweep.py reruns it with others.
"""
from pathlib import Path
import sqlite3
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
DAYS = pd.date_range("2026-01-01", "2026-11-30", freq="D")

MODELS = [  # tier, priced as, USD per 1M tokens: input, cached input, output
    ("frontier", "Frontier", "gpt-6.3-astra", 8.00, 0.40, 40.00),
    ("mid", "Mid", "gpt-6.2-sol", 2.00, 0.10, 10.00),
    ("small", "Small", "gpt-6-luna", 0.10, 0.01, 0.50),
]
DEPTS = [  # id, name (monthly budgets come from budget_rule below)
    ("claims", "Claims"), ("service", "Customer Service"), ("broker", "Broker Relations"),
    ("uw", "Underwriting"), ("fraud", "Fraud & Compliance"), ("finance", "Finance"),
    ("people", "HR & Internal"),
]
# id, dept, name, task tier, outcome unit, manual minutes per outcome, launch date,
# outcomes/working day at launch -> by Nov, requests per outcome, input tokens/request, output tokens/request,
# share of input that repeats (cacheable), model mix as used (frontier, mid, small), human review minutes per outcome
WFS = [
    ("fnol", "claims", "First-notice-of-loss triage", "simple", "claims triaged", 12, "2026-01-05", 140, 260, 1, 2600, 220, .70, (.60, .30, .10), 3),
    ("claimsum", "claims", "Claim file summaries", "standard", "claim files summarised", 20, "2026-01-05", 90, 170, 1, 14000, 700, .25, (.50, .45, .05), 6),
    ("agent", "claims", "Claims investigation agent", "complex", "investigations prepared", 90, "2026-04-01", 10, 34, 14, 9000, 900, .55, (.85, .15, .00), 30),
    ("chat", "service", "Customer chat assistant", "standard", "customer enquiries resolved", 8, "2026-03-02", 220, 520, 5, 2300, 260, .75, (.35, .55, .10), 2),
    ("broker", "broker", "Broker email drafting", "standard", "broker emails drafted", 6, "2026-01-12", 60, 120, 1, 1800, 420, .50, (.40, .50, .10), 2),
    ("policy", "uw", "Policy document summaries", "complex", "policy documents summarised", 25, "2026-02-02", 30, 65, 1, 42000, 1100, .15, (.70, .30, .00), 8),
    ("fraud", "fraud", "Fraud note screening", "standard", "cases screened", 10, "2026-02-16", 70, 140, 1, 3800, 260, .60, (.45, .45, .10), 4),
    ("complaint", "fraud", "Complaint classification", "simple", "complaints classified", 3, "2026-01-19", 45, 80, 1, 900, 40, .80, (.55, .25, .20), 1),
    ("report", "finance", "Monthly reporting drafts", "complex", "report packs drafted", 240, "2026-01-26", 0.5, 0.7, 30, 16000, 2200, .40, (.90, .10, .00), 90),
    ("kb", "people", "Internal knowledge assistant", "simple", "staff questions answered", 5, "2026-01-05", 80, 230, 2, 3200, 300, .65, (.50, .35, .15), 1),
]
# ---- the three planted problems (scenario settings, all adjustable) ----
OVERSIZE = 1.0     # 0 = every task on the model its tier needs; 1 = the oversized mixes in WFS above
CACHE_HIT = 0.12   # share of repeated (cacheable) input actually billed at the cached rate
RUNAWAY = ("agent", "2026-09-14", "2026-09-17", 9.0)   # a looping agent: 9x normal requests for 4 days
RIGHT = {"simple": (0, 0, 1), "standard": (0, 1, 0), "complex": (1, 0, 0)}   # frontier, mid, small share
# ---- budget rule, fixed in advance ----
# Each department's monthly budget = its workflows' PLANNED November volume (outcomes per working day x 22,
# report packs: 9 a month) x requests and tokens per outcome, priced on the model the task needs,
# no caching assumed, plus 20% contingency. It uses only the plan, never the simulated usage.
BUDGET_CONTINGENCY = 0.20
FX_USD_PER_GBP = 1.3408         # 2026 average GBP/USD (Pound Sterling Live, to 4 Dec 2026)
HOURLY_GBP = 20.81              # ONS ASHE 2026 median hourly pay, full-time employees
ON_COST = 1.30                  # assumption: employer NI, pension and overheads on top of pay


def budget_rule():
    price = {m[0]: m[3:] for m in MODELS}
    budget = {d[0]: 0.0 for d in DEPTS}
    for wid, dept, name, tier, unit, mins, launch, v0, v1, rpo, tin, tout, cs, mix, review in WFS:
        per_month = 9 if wid == "report" else v1 * 22
        model = ("frontier", "mid", "small")[RIGHT[tier].index(1)]
        usd_in, _, usd_out = price[model]
        usd = per_month * rpo * (tin * usd_in + tout * usd_out) / 1e6
        budget[dept] += usd / FX_USD_PER_GBP * (1 + BUDGET_CONTINGENCY)
    return {k: round(v, -1) if v >= 50 else round(v) for k, v in budget.items()}


def main(oversize=OVERSIZE, cache_hit=CACHE_HIT, runaway=True, db=None, quiet=False):
    rng = np.random.default_rng(2026)   # same random draws whatever the settings, so runs compare like for like
    rows, outs = [], []
    for wf in WFS:
        wid, dept, name, tier, unit, mins, launch, v0, v1, rpo, tin, tout, cache_share, mix, review = wf
        launch = pd.Timestamp(launch)
        active = DAYS[DAYS >= launch]
        span = (DAYS[-1] - launch).days or 1
        for d in active:
            if wid != "report" and d.dayofweek >= 5:
                weekend = 0.25 if wid in ("chat", "kb") else 0.05
            else:
                weekend = 1.0
            growth = v0 + (v1 - v0) * ((d - launch).days / span) ** 0.8
            if wid == "report":   # month-end reporting: drafts in the last 3 working days of the month
                bd = pd.offsets.BMonthEnd().rollforward(d)
                outcomes = rng.poisson(3) if 0 <= (bd - d).days <= 2 and d.dayofweek < 5 else 0
            else:
                outcomes = rng.poisson(max(growth * weekend * rng.lognormal(0, .08), 0))
            outs.append((d.date().isoformat(), wid, int(outcomes)))
            if outcomes == 0:
                continue
            reqs = outcomes * rpo * rng.lognormal(0, .05)
            if runaway and wid == RUNAWAY[0] and RUNAWAY[1] <= d.date().isoformat() <= RUNAWAY[2]:
                reqs *= RUNAWAY[3]
            # mix shifts a little toward cheaper models over the year as teams learn (still far from optimal)
            t = (d - DAYS[0]).days / 333
            f, m, s = [oversize * a + (1 - oversize) * b for a, b in zip(mix, RIGHT[tier])]
            f2 = f * (1 - .15 * t); s2 = s + f * .15 * t * .4; m2 = 1 - f2 - s2
            for model, share in zip(("frontier", "mid", "small"), (f2, m2, s2)):
                r = reqs * share
                if r <= 0:
                    continue
                inp = r * tin * rng.lognormal(0, .1)
                cached = inp * cache_share * cache_hit
                out = r * tout * rng.lognormal(0, .1)
                rows.append((d.date().isoformat(), wid, model, round(r), round(inp - cached), round(cached), round(out)))

    db = Path(db) if db else ROOT / "aster_ai_usage.sqlite"
    db.unlink(missing_ok=True)
    con = sqlite3.connect(db)
    pd.DataFrame(MODELS, columns=["model_id", "tier", "priced_as", "usd_in_per_m", "usd_cached_per_m", "usd_out_per_m"]).to_sql("models", con, index=False)
    b = budget_rule()
    pd.DataFrame([(d, n, b[d]) for d, n in DEPTS], columns=["dept_id", "department", "monthly_budget_gbp"]).to_sql("departments", con, index=False)
    pd.DataFrame([w[:7] + (w[12], w[14]) for w in WFS], columns=["wf_id", "dept_id", "workflow", "task_tier", "outcome_unit", "manual_minutes", "launched", "cacheable_share", "review_minutes"]).to_sql("workflows", con, index=False)
    pd.DataFrame(rows, columns=["date", "wf_id", "model_id", "requests", "input_tokens", "cached_tokens", "output_tokens"]).to_sql("usage_daily", con, index=False)
    pd.DataFrame(outs, columns=["date", "wf_id", "outcomes"]).to_sql("outcomes_daily", con, index=False)
    pd.DataFrame([("fx_usd_per_gbp", FX_USD_PER_GBP), ("hourly_pay_gbp", HOURLY_GBP), ("on_cost_multiplier", ON_COST), ("cache_hit_actual", cache_hit), ("oversize", oversize), ("runaway_planted", float(runaway)), ("budget_contingency", BUDGET_CONTINGENCY)], columns=["key", "value"]).to_sql("assumptions", con, index=False)
    con.commit()
    if not quiet:
        print(len(rows), "usage rows,", len(outs), "outcome rows ->", db.name, round(db.stat().st_size / 1e6, 2), "MB")
        print("budgets (rule):", budget_rule())
    return db


if __name__ == "__main__":
    main()
