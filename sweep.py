"""Sensitivity: rerun the scenario with different planted settings and record what the analysis finds.

The headline savings are only as big as the problems planted in generate.py. This shows how they move
when those settings change, and checks the runaway detector on a year with no runaway planted.
Writes sweep.json (used by the dashboard's scenario sliders).
"""
from pathlib import Path
import json
import tempfile
import generate
from analyze import analyze

ROOT = Path(__file__).resolve().parent
OVERSIZE = [0, 0.25, 0.5, 0.75, 1.0]
CACHE_HIT = [0.12, 0.3, 0.5, 0.7, 0.9]

grid = []
with tempfile.TemporaryDirectory() as tmp:
    db = Path(tmp) / "s.sqlite"
    for o in OVERSIZE:
        for c in CACHE_HIT:
            generate.main(oversize=o, cache_hit=c, runaway=True, db=db, quiet=True)
            out, _ = analyze(db)
            grid.append({"oversize": o, "cache_hit": c, "total": out["totals"]["cost_gbp"],
                         "routing_saving": out["routing"]["saving_gbp"], "caching_saving": out["caching"]["saving_gbp"],
                         "nov_cost": out["value_nov_total"]["ai_cost"],
                         "depts_over_nov": sum(r["actual"] > r["budget"] for r in out["budget_vs_actual_nov"])})
            print(grid[-1])
    # false-alarm check: same default year, but with no runaway planted
    generate.main(runaway=False, db=db, quiet=True)
    clean, _ = analyze(db)
    no_runaway = {"flagged_days": len(clean["anomalies"]), "flags": clean["anomalies"]}
    print("no runaway planted ->", no_runaway["flagged_days"], "days flagged")

(ROOT / "sweep.json").write_text(json.dumps({"oversize": OVERSIZE, "cache_hit": CACHE_HIT, "grid": grid,
                                             "defaults": {"oversize": generate.OVERSIZE, "cache_hit": generate.CACHE_HIT},
                                             "no_runaway": no_runaway}, indent=1, default=float))
