# Accounting definitions

The interactive [Methodology page](https://trench-wrapped-kappa.vercel.app/methodology) explains what each slide measures. This reference gives the formulas used by the ledger.

| Metric | Definition |
| --- | --- |
| Review period | January 1, 2026 00:00 UTC through the earlier of the lookup or January 1, 2027, exclusive. Provider request completion measures query coverage. It cannot prove the earliest indexed trade. |
| Activity | Unique reported trade rows after excluding flagged anomalies. Trades with known volume below $0.05 are excluded from count. Total volume sums reported volume across all retained rows. |
| Buy | Add the acquired units and USD cost to the previous inventory. The leg uses units times CoinGecko’s trade-time price, with reported volume as a fallback. |
| Matched sell | Match the smaller of available units and units sold. Recognize sell USD multiplied by the matched fraction, minus matched units multiplied by moving-average cost. Subtract matched units and basis from inventory. |
| Matched sell coverage | Matched USD proceeds divided by all priced token sell proceeds. Blank if there are no priced sells. |
| Unrealized token PnL | The smaller of indexed holdings and remaining ledger units, multiplied by current price minus average cost. Missing open-position data can limit the output to matched realized PnL. |
| Net and ROI | Net sums realized and unrealized PnL. ROI divides net by total tracked buy USD. Base assets and network fees are excluded. |
| Holding period | Last sell time minus first buy time for fully closed tracked positions with at least $20 in buys. Median needs three positions. |
| Paper-hands estimate | Maximum post-exit daily high times units sold, less matched sale proceeds. The value is floored at zero and capped at ten times sell proceeds per fully matched token. Only complete daily candles within 30 days are used. |
| Potential crash | Current price at or below 10% of its observed post-buy high, with liquidity below $2,000 or last trade older than seven days. The classification requires price history and a liquidity or trade-recency observation. |
| Timing | Maximum eligible 30-day daily high divided by the price paid for the best eligible buy of $20 or more. |
| Benchmark | Replay every priced token leg using the latest available daily SOL or BTC mark, credit capped cashouts, value remaining holdings and subtract the original buy cost. |
| Percentile | Fraction of sampled wallets with a lifetime realized PnL or token count at or below this wallet’s value. The chart and rank require at least 1,000 observations. |

The classifier uses prioritized rules in [features.ts](../lib/ledger/features.ts). Unknown inputs bypass dependent rules. Tests verify the decimal ledger and the provider contract with controlled cases. Reconciliation against a named, real wallet requires the Analyst-key probe and a wallet with a known accounting period.
