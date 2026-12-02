# API notes

## December 2, 2026

Compared the project brief with the [CoinGecko Pro OpenAPI specification](https://docs.coingecko.com/openapi-specs/pro-api.json). The checks in this section are based on the specification and its examples. Solana wallet endpoint behaviors require the checks in `scripts/probe.ts` with an Analyst key.

| Endpoint | Documented or observed contract |
| --- | --- |
| `/key` | `plan`, `rate_limit_request_per_minute`, `current_remaining_monthly_calls` and plan usage counters. |
| `/onchain/networks/solana/wallets/{address}/trades` | `data[]` trade resources with `id`, trade-time numeric strings, direction, venue and `meta.next_cursor`. Windows use Unix seconds and enforce half-open boundaries locally with a 29-day margin. |
| `/onchain/wallets/{address}/pnl` | `data.attributes` has lifetime USD totals, token count, and `token_stats[]`. An individual token’s unrealized number can be null. |
| `/onchain/wallets/{address}/balances` | `data.attributes` has holding count and `balances[]`. Entries have address, price, raw amount, decimals and nullable parsed amount. |
| `/onchain/networks/solana/tokens/multi/{addresses}` | Token resources plus optional top-pool relationships and included pool data. Unknown tokens can be omitted. |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Asset-keyed price, reserve and last-trade maps in `data.attributes`. The current OpenAPI spec uses `include_24hr_vol` (volume) and `include_24hr_price_change` (price change). The example has a Unix-seconds string for last trade. |
| `/onchain/networks/solana/tokens/{address}/info` | Asset identification and category or launchpad metadata in `data.attributes` where available. |
| `/onchain/networks/solana/{tokens,pools}/{address}/ohlcv/day` | `data.attributes.ohlcv_list` contains arrays of Unix seconds, open, high, low, close, and volume. Token requests may include inactive sources. Token-to-pool fallback uses the first buy’s pool. |
| `/coins/{id}/market_chart/range` | `prices` contains millisecond timestamps alongside USD prices. |
| `/onchain/networks/solana/dexes` and `/onchain/categories` | Lists of resource IDs and names. |
| `/onchain/networks/solana/pools` and `/onchain/networks/solana/pools/{address}/trades` | Pool addresses and the most recent trade resources used to sample active wallets. |

One successful Pro request is budgeted as one credit. The limiter counts every upstream attempt as RPM usage, including retries. The local build has a process-local limiter. Deployment uses Redis for a rolling global window.

### Keyless recording

On December 2, 2026 UTC, the public GeckoTerminal API returned live Solana trending pools and trades from 12 selected pools. Pool responses contained `block_timestamp`, `tx_hash`, `tx_from_address`, `kind`, token mints, quantities, USD prices, volume and the anomaly flag. Parent pool resources supplied venue IDs and symbols. For each of two anonymized wallets we computed aggregate slides and discarded the raw data. Only the derived fixtures are checked in. The on-screen source is GeckoTerminal, and the sample is scoped to the feeds captured, rather than a full wallet history.

### Live Analyst probe

Run `pnpm probe <active-address>`, using a wallet with independently known Jan–Feb activity. The optional launchpad and inactive-token mint variables make the metadata and inactive OHLCV checks usable. Pass `--burst` to send 50 usage calls and measure rate-limit and retry headers. The key stays in the server-side header. Probe logs omit addresses, signatures, balances and key material.

Pending observations include the earliest available Solana wallet history, exact range cap and inclusivity, real cursor behavior, repeated trade signatures inside multi-hop routes, balance mint format, and comparison against CoinGecko’s lifetime PnL. The wallet engine currently treats each unique trade row as a pool-routed swap and explicitly labels the unit of measurement.

For pool OHLCV fallback, the request explicitly selects the traded token address. Pool defaults can return the base-token series even if the wallet traded the quote token.

Solana Name Service resolves a separate input identifier. The current SNS Kit release reports legacy .sol names as unsupported. The isolated legacy adapter attempts those names through the same configured mainnet RPC, while current .sns names use SNS Kit.

## Live contract probe

The Long Tail credential returned HTTP 200 on `/key`. CoinGecko reported a 500-request-per-minute limit and 500,000 monthly credits. On the sampled Solana wallet, the trades endpoint accepted 29- and 30-day windows and rejected 31-day and one-sided windows. Pagination returned distinct trade rows. Many rows shared a transaction signature, which confirms why recap counts use eligible trade rows and disclose pool routing. Wallet PnL and paginated balances were also available. A successful empty time window alone cannot establish the start of CoinGecko’s history coverage.
