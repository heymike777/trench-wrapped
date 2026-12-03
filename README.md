# SolWrap

**Your 2026 on Solana, wrapped.** SolWrap turns a Solana wallet’s trades, token prices, and liquidity into a year-end story, share cards, and wallet comparisons. Built during the December 2026 Long Tail hackathon for the Analytics, Data & Media track.

[Live app](https://trench-wrapped-kappa.vercel.app) · [Recorded demo](https://trench-wrapped-kappa.vercel.app/demo) · [Data by CoinGecko API](https://www.coingecko.com/en/api?utm_source=solwrap&utm_medium=referral) · [Hackathon](https://superteam.fun/earn/hackathon/long-tail)

## Preview

![SolWrap landing page](docs/screenshots/landing.webp)

![Illustrated recorded story on a phone](docs/screenshots/story.webp)
![Generated share card for the recorded sample](docs/screenshots/share-card.webp)

## Run locally

Requires Node.js 22+ and pnpm.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Open [the local demo](http://localhost:3000/demo) to see a story without an API key. Both recorded samples use real aggregate results from recent public Solana pool trades on GeckoTerminal. The UI shows the recorded date and source. The samples cover selected pool feeds and include neither raw rows nor the originating wallet addresses.

Add the CoinGecko Analyst key to `.env.local` for wallet reviews. Keep that key server-side. Run the contract probe against an active wallet with known early-2026 activity before relying on year coverage.

```sh
pnpm probe <active-solana-wallet>
pnpm wrap <solana-wallet>
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

## How CoinGecko API is used

| API | SolWrap use |
| --- | --- |
| Solana wallet trades | Time-windowed and paginated swap ledger, timing, volume, venues, and trade-time prices |
| Wallet PnL and balances | Lifetime teaser and comparison, plus indexed holdings for unrealized PnL |
| Solana token metadata, token info, and batch prices | Symbols, launch metadata, meme classification, and current price and liquidity |
| Token or pool daily OHLCV | Best-timed buys, post-exit highs, and drawdowns |
| Market chart range | Same-cashflow SOL and BTC benchmarks |
| Solana pools, pool trades, and wallet PnL | Sample for lifetime percentile and public Insights charts |
| Solana DEX list, categories, and key status | Venue labels, contract probe, and protected usage reporting |

SolWrap parses inputs with Zod, accounts in decimals and keeps USD amounts as strings. With Redis, upstream attempts share a 400-request-per-minute rolling limiter and an attempt counter. On Vercel Blob, the app admits two concurrent reviews and caps each worker at 140 upstream requests per minute. A review has a 220-attempt limit on trade ingestion and a 90-second overall budget. With Redis, recent trade-page caches can last up to 10 minutes and historical pages up to 24 hours. An API request typically consumes one CoinGecko credit. Compare observed usage with the protected usage endpoint and CoinGecko’s dashboard. [Endpoint notes](docs/api-notes.md)

## How Solana is used

CoinGecko supplies public Solana DEX trade data. Pasting an address or connecting through Wallet Standard fills the same public address field. Android Chrome can discover Mobile Wallet Adapter. A `.sol` lookup uses the official Solana Name Service SDK and a Solana mainnet RPC endpoint. The current SDK handles .sns, and the legacy SDK supports older .sol names. Viewing a story requires neither a transaction nor a message signature.

## Architecture and deployment

```mermaid
flowchart LR
  Browser -->|POST wallet address| Job[Next.js background job]
  Job -->|Paginated requests| API[CoinGecko API]
  API --> Ledger[Decimal ledger and metrics]
  Ledger --> Store[Private Blob or Redis for jobs and recaps]
  Browser -->|Poll opaque slug| Store
  Store --> Cards[Server-rendered share PNGs]
  Sampler[Scheduled wallet sampler] --> API
  Sampler --> Store
```

The Vercel project automatically deploys pushes to `main` to production. Use Node.js 22 or later. Set the server-only `COINGECKO_API_KEY` and connect a private Vercel Blob store. The connection supplies `BLOB_READ_WRITE_TOKEN`. An Upstash Redis store configured with the two `UPSTASH_REDIS_REST_*` variables also works and takes precedence. Set `NEXT_PUBLIC_APP_URL` to the canonical production origin if overriding the Vercel system URL. Local runs can keep derived jobs in the ignored `.solwrap/` directory. Production uses shared storage for live reviews. The Hobby deployment admits up to eight reviews per client per hour and 170 reviews across the project per UTC month to stay within the Blob operation allowance.

To collect the first Insights snapshot, run `pnpm baseline 3000` with the deployment’s shared storage credentials and Analyst key. The optional GitHub workflow supports the Redis configuration. Insights opens at 1,000 usable wallet records.

## Method and privacy

Open [Methodology](https://trench-wrapped-kappa.vercel.app/methodology) for formulas, eligibility, and limitations. The coverage drawer shows the request types, completion status, and important gaps. Recent or incompletely indexed transactions may affect results. Unmatched sells are omitted from realized PnL, current balances can be unpriced, and network fees are excluded. SolWrap is for informational use.

Wraps use opaque, unlisted URLs and abbreviated wallet labels. Streamer mode uses separate, redacted share links. A deletion key is stored in the browser that created the wrap. The private Blob store keeps completed recaps for about 60 days and allows earlier deletion. Redis keeps derived recaps and short-lived provider caches when configured. The public demo is separately attributed to GeckoTerminal.

[API notes](docs/api-notes.md) · [Accounting definitions](docs/methodology.md) · [Release checklist and demo outline](docs/release.md) · [MIT license](LICENSE)

The CoinGecko and GeckoTerminal attribution marks come from the [official brand kit](https://brand.coingecko.com/resources/brand-kit).
