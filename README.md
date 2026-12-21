# AI Spend & Value Dashboard

A token-management oversight dashboard for **Aster Mutual, a fictional UK insurer** with 1,200 staff and ten AI workflows. It answers four questions: where the AI money goes, whether each task uses the right model, what is wasted, and what the spend is actually worth.

> **This is a stress test, not a discovery.** The usage is simulated, and three common problems are **planted on purpose** so the dashboard can show how it finds and sizes them. The savings below are only as large as the problems planted. The analysis code never reads the planted settings, so it would run unchanged on real usage logs.

**Live dashboard:** [ai-spend-dashboard.html](https://learningstudent2021.github.io/MY-PORTFOLIO-26/ai-spend-dashboard.html) · **Case study:** [ai-spend-value.html](https://learningstudent2021.github.io/MY-PORTFOLIO-26/ai-spend-value.html) · **The article behind it:** [The Hidden Economics of AI](https://learningstudent2021.github.io/MY-PORTFOLIO-26/hidden-economics-of-ai.html)

![Dashboard](p5_dashboard.png)

## Simulated usage, planted problems, real prices

No company publishes its internal AI logs, so the **usage is simulated**: a year of daily requests, input, cached and output tokens, and tasks completed, for 10 workflows on 3 model tiers.

### The planted problems (settings at the top of `generate.py`)

| Problem | Setting | Default | Range tested in `sweep.py` |
|---|---|---|---|
| Tasks sent to a bigger model than they need | `OVERSIZE` | 1.0 (the oversized model mixes in `WFS`, e.g. 60% of simple claim triage on Frontier) | 0, 0.25, 0.5, 0.75, 1.0 |
| Repeated text billed at the cached rate | `CACHE_HIT` | 0.12 | 0.12, 0.3, 0.5, 0.7, 0.9 |
| Claims investigation agent loops for four days | `RUNAWAY` | 9× requests, 14 to 17 Sep | on / off |

### Other assumptions

| Assumption | Value |
|---|---|
| Department budgets | A rule fixed before looking at results: planned November volume, priced on the model the task needs, no caching, plus 20% (`budget_rule()`) |
| Right model per task tier | simple → Small, standard → Mid, complex → Frontier |
| Caching target | 90% of repeated text served from the cache |
| Volumes, tokens per request, manual and checking minutes per task | Per workflow in `WFS` (`generate.py`) |
| On-costs on pay | 30% |

### Real reference data

- **Prices:** OpenAI API standard short-context list prices, read 20 December 2026.

  | Tier | Priced as | Input (per million tokens) | Output (per million tokens) |
  |---|---|---|---|
  | Frontier | gpt-6.3-astra | $8.00 | $40.00 |
  | Mid | gpt-6.2-sol | $2.00 | $10.00 |
  | Small | gpt-6-luna | $0.10 | $0.50 |

- **Exchange rate:** the 2026 average, $1.3408 per £.
- **Staff time:** the ONS median hourly pay for full-time employees in April 2026 (£20.81), plus 30% on-costs (an assumption).

## What the dashboard finds in the default scenario (January to November 2026)

- **Where the money goes.** £15,412 was spent on 3.4 billion tokens. Frontier models handled 51% of the tokens but took **83% of the spend**.
- **Budget vs actual.** In November, 4 of 7 departments were over budget. HR's knowledge assistant, budgeted on the cheapest model but run mostly on Frontier, cost £142 against £4; Customer Service ran 48% over. Claims and Underwriting, whose biggest jobs need Frontier, came in under.
- **The right model.** As planted, 43% of spend went on a bigger model than the task needed, including £1,659 of Frontier spend on simple tasks. Routing each task to the model its tier needs saves **£5,464 (35%)**.
- **Paying again for the same words.** 52% of the text sent to models repeats, but (as planted) only 6% was billed at the cached rate. Caching saves **£4,198**.
- **A runaway agent.** From 14 to 17 September the claims investigation agent looped, running at up to **10.6× its normal cost per task**. It burned 151 million tokens, and £826 of that spend bought nothing extra. A detector comparing each day's cost per task with the workflow's own 28-day median flagged exactly the four planted days and nothing else. On the same year with no runaway planted, it flagged nothing.
- **Value.** In November, £1,938 of AI did 35,689 tasks and freed about **4,871 staff hours** after counting the time people spend checking the work. Customer chat resolved 11,989 enquiries at **4.6p each**, against £3.61 by hand.
- **Forecast.** Excluding September's one-off, spend has grown 5.4% a month. In this scenario, routing plus caching would cut it by about **half**: roughly £1,180 a month by March 2027, against £2,450 on the current trend.

## How the findings move with the planted problems

From `sweep.py` (each row is a full regenerate and re-analyse):

| Oversized-model problem | Cached share | Spend Jan–Nov | Routing saving | Caching saving | Depts over budget (Nov) |
|---|---|---|---|---|---|
| 0% | 12% | £11,513 | £0 | £2,792 | 0 of 7 |
| 0% | 50% | £10,153 | £0 | £1,432 | 0 of 7 |
| 0% | 90% | £8,721 | £0 | £0 | 0 of 7 |
| 50% | 12% | £13,429 | £2,732 | £3,492 | 4 of 7 |
| 50% | 50% | £11,728 | £2,309 | £1,791 | 3 of 7 |
| 50% | 90% | £9,937 | £1,863 | £0 | 1 of 7 |
| 100% | 12% | £15,412 | £5,464 | £4,198 | 4 of 7 |
| 100% | 50% | £13,367 | £4,617 | £2,153 | 4 of 7 |
| 100% | 90% | £11,214 | £3,726 | £0 | 3 of 7 |

The default scenario is 100% / 12%. With no runaway planted, the detector flags 0 days.

![Case study slides](p5_story.png)

## Files

All files sit at the top level.

| File | What it does |
|---|---|
| `generate.py` | Writes the simulated year of usage into `aster_ai_usage.sqlite` (tables `models`, `departments`, `workflows`, `usage_daily`, `outcomes_daily`, `assumptions`). |
| `analyze.py` | A SQL view prices every row. Python then does budget vs actual (November), the routing what-if, caching, anomaly detection, value per task and the forecast. Writes `findings.json`. |
| `sweep.py` | Reruns generate + analyse across 25 problem sizes and once with no runaway. Writes `sweep.json`. |
| `build_data.py` | Exports `ai-spend-data.json` for the dashboard. |
| `ai-spend-dashboard.html` | The live dashboard, in plain JavaScript: flip card, filters, budget vs actual, savings simulator, scenario settings, value table and alerts. |
| `ai-spend-value.html`, `ai-spend-story.js` | The scroll-driven case study. |

```
pip install -r requirements.txt
python generate.py && python analyze.py && python sweep.py && python build_data.py
```

## Limits

- This is a stress test of the method, not evidence about any real company. The savings are as large as the problems planted.
- Value counts API spend and staff time only, not licences or build costs.
- Task tiers and checking times are assumptions.
- The forecast is a simple log-linear trend.
