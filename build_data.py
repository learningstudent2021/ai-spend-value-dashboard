"""Export the dashboard's data file: ai-spend-data.json."""
from pathlib import Path
import json
import sqlite3
import pandas as pd

ROOT = Path(__file__).resolve().parent
con = sqlite3.connect(ROOT / "aster_ai_usage.sqlite")
f = json.loads((ROOT / "findings.json").read_text())
q = lambda s: pd.read_sql(s, con)
by = q("""SELECT month, dept_id, tier, ROUND(SUM(cost_gbp), 2) cost, SUM(tokens) tokens FROM usage_cost GROUP BY month, dept_id, tier""")
depts = q("SELECT dept_id, department, monthly_budget_gbp budget FROM departments").to_dict("records")
data = {
    "company": "Aster Mutual (fictional UK insurer, 1,200 staff), stress-test scenario with planted problems",
    "period": "January to November 2026",
    "months": sorted(by.month.unique().tolist()),
    "depts": depts,
    "series": by.to_dict("records"),
    "findings": {k: f[k] for k in ["totals", "routing", "routing_curve_nov", "caching", "runaway", "value_nov", "value_nov_total", "forecast", "by_tier", "assumptions"]},
    "models": q("SELECT tier, priced_as, usd_in_per_m, usd_cached_per_m, usd_out_per_m FROM models").to_dict("records"),
    "cache_saving_nov": None,
}
# November caching saving (for the simulator)
import numpy as np
u = q("SELECT * FROM usage_cost WHERE month = '2026-11'")
m = q("SELECT * FROM models").set_index("model_id")
w = q("SELECT wf_id, cacheable_share FROM workflows").set_index("wf_id").cacheable_share
A = f["assumptions"]
allin = u.input_tokens + u.cached_tokens
extra = (allin * u.wf_id.map(w) * A["target_cache_hit"] - u.cached_tokens).clip(lower=0)
mm = m.loc[u.model_id].reset_index(drop=True)
data["cache_saving_nov"] = round(float((extra * (mm.usd_in_per_m - mm.usd_cached_per_m)).sum() / 1e6 / A["fx_usd_per_gbp"]), 2)
data["nov_cost"] = round(float(u.cost_gbp.sum()), 2)
data["nov_tokens"] = int(u.tokens.sum())
ag = q("""SELECT date, ROUND(SUM(cost_gbp), 2) cost, SUM(tokens) tokens FROM usage_cost
          WHERE wf_id = 'agent' AND date BETWEEN '2026-08-17' AND '2026-10-11' GROUP BY date ORDER BY date""")
data["agent_daily"] = ag.to_dict("records")
data["budget_nov"] = f["budget_vs_actual_nov"]
data["sweep"] = json.loads((ROOT / "sweep.json").read_text())

(ROOT / "ai-spend-data.json").write_text(json.dumps(data, separators=(",", ":"), default=float))
print("ok", round((ROOT / "ai-spend-data.json").stat().st_size / 1024), "KB", data["cache_saving_nov"], data["nov_cost"], data["nov_tokens"])
