# AI Spend & Value Dashboard

A token-management oversight dashboard for **Aster Mutual, a fictional UK insurer** with 1,200 staff and ten AI workflows. It answers four questions: where the AI money goes, whether each task uses the right model, what is wasted, and what the spend is actually worth.

**Live dashboard:** [ai-spend-dashboard.html](https://learningstudent2021.github.io/MY-PORTFOLIO-26/ai-spend-dashboard.html) · **Case study:** [ai-spend-value.html](https://learningstudent2021.github.io/MY-PORTFOLIO-26/ai-spend-value.html) · **The article behind it:** [The Hidden Economics of AI](https://learningstudent2021.github.io/MY-PORTFOLIO-26/hidden-economics-of-ai.html)

![Dashboard](p5_dashboard.png)

## Simulated usage, real prices

No company publishes its internal AI logs, so the **usage is simulated**: a year of daily requests, input, cached and output tokens, and tasks completed, for 10 workflows on 3 model tiers. What it is measured against is **real**:

- **Prices:** OpenAI API standard short-context list prices, read 20 December 2026.

  | Tier | Priced as | Input (per million tokens) | Output (per million tokens) |
  |---|---|---|---|
  | Frontier | gpt-6.3-astra | $8.00 | $40.00 |
  | Mid | gpt-6.2-sol | $2.00 | $10.00 |
  | Small | gpt-6-luna | $0.10 | $0.50 |

- **Exchange rate:** the 2026 average, $1.3408 per £.
- **Staff time:** the ONS median hourly pay for full-time employees in April 2026 (£20.81), plus 30% on-costs (an assumption).

## Findings (January to November 2026)

- **Where the money goes.** £15,412 was spent on 3.4 billion tokens. Frontier models handled 51% of the tokens but took **83% of the spend**.
- **Budget vs actual.** In November, 6 of 7 departments were over their January budgets: Claims +56%, Customer Service +45%, Underwriting +67%.
- **The right model.** 43% of spend went on a bigger model than the task needed, including £1,659 of Frontier spend on simple tasks. Routing each task to the model its tier needs saves **£5,464 (35%)**.
- **Paying again for the same words.** 52% of the text sent to models repeats, but only 6% was billed at the cached rate. Caching saves **£4,198**.
- **A runaway agent.** From 14 to 17 September the claims investigation agent looped, running at up to **10.6× its normal cost per task**. It burned 151 million tokens, and £826 of that spend bought nothing extra. A detector comparing each day's cost per task with the workflow's own 28-day median caught all four days and raised no false alarms.
- **Value.** In November, £1,938 of AI did 35,689 tasks and freed about **4,871 staff hours** after counting the time people spend checking the work. Customer chat resolved 11,989 enquiries at **4.6p each**, against £3.61 by hand.
- **Forecast.** Excluding September's one-off, spend has grown 5.4% a month. Routing plus caching would cut it by about **half**: roughly £1,180 a month by March 2027, against £2,450 on the current trend.

![Case study slides](p5_story.png)

## Files

All files sit at the top level.

| File | What it does |
|---|---|
| `generate.py` | Writes the simulated year of usage into `aster_ai_usage.sqlite` (tables `models`, `departments`, `workflows`, `usage_daily`, `outcomes_daily`, `assumptions`). |
| `analyze.py` | A SQL view prices every row. Python then does budget vs actual, the routing what-if, caching, anomaly detection, value per task and the forecast. Writes `findings.json`. |
| `build_data.py` | Exports `ai-spend-data.json` for the dashboard. |
| `ai-spend-dashboard.html` | The live dashboard, in plain JavaScript: flip card, filters, budget vs actual, savings simulator, value table and alerts. |
| `ai-spend-value.html`, `ai-spend-story.js` | The scroll-driven case study. |

```
pip install -r requirements.txt
python generate.py && python analyze.py && python build_data.py
```

## Limits

- The usage is simulated, so the findings show the method, not one real company.
- Value counts API spend and staff time only, not licences or build costs.
- Task tiers and checking times are assumptions.
- The forecast is a simple log-linear trend.
