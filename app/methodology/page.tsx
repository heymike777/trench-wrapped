import type { Metadata } from "next";
import { Attribution, Footer, Header } from "@/components/brand";

export const metadata: Metadata = { title: "Methodology" };
const sections = [
	[
		"The review period",
		"The 2026 review begins January 1 at 00:00 UTC and ends at the earlier of the review date or January 1, 2027. CoinGecko receives successive 29-day queries. We deduplicate by trade ID and exclude rows flagged as anomalous. Trade count excludes priced rows below $0.05. Reported volume includes those rows. Each reported row can be a single pool leg in a multi-hop transaction.",
	],
	[
		"Token inventory and PnL",
		"For each outgoing or incoming token, we multiply units by CoinGecko’s trade-time price, with reported USD volume as a fallback. Base assets such as SOL, USDC and selected stablecoins and liquid staking tokens contribute to activity and venue stats. We exclude their holdings from token PnL. Every buy adds units and cost. A sale consumes available units at their moving-average cost. Matched proceeds minus cost produces realized PnL. Unmatched proceeds are omitted. Sell coverage is matched USD proceeds divided by all priced token sell proceeds.",
	],
	[
		"Open positions and ROI",
		"For each token, we value the smaller of indexed holdings and remaining ledger units at the wallet balance price. Unrealized PnL is that quantity times current price minus average acquisition cost. Net PnL is realized plus unrealized PnL. Net ROI divides net PnL by token buy dollars. An incomplete history or unpriced open positions can limit the story to matched realized PnL. After the year is closed, retrieving current balances would mix future activity into the review.",
	],
	[
		"Best and worst tokens",
		"We rank positive and negative token PnL separately. We use realized and unrealized PnL when net PnL is available, and matched realized PnL when the story has limited coverage.",
	],
	[
		"First meme and favorite venues",
		"The first meme is the earliest buy among tokens we can classify using a CoinGecko meme category or launchpad metadata. The metadata cap can omit early tokens. A venue’s share is its sum of reported USD volume divided by total reported USD volume. Aggregator routes are credited to underlying pools.",
	],
	[
		"Hold time and paper-hands estimate",
		"Hold time is the time between first buy and last sell for a fully closed token position with at least $20 in buys. A median needs three qualifying positions. For fully matched exits with candles, we estimate forgone gains as post-exit daily high times units sold, less actual proceeds, floored at zero and capped at ten times sell proceeds per token. We include complete UTC daily candles within 30 days of exit.",
	],
	[
		"Potential crashes",
		"A token qualifies when its current price is at most 10% of its observed post-buy daily high and liquidity is below $2,000 or the last trade was more than seven days ago. A full exit before the first post-peak daily close below 10% counts as a dodge. We count a hit when an indexed position is still held during a crash or exited on or after that crossing. We omit ambiguous cases. These are market-data indicators of a crash.",
	],
	[
		"Best-timed buy",
		"For each token buy of $20 or more, we divide the highest observed price in complete daily candles over the next 30 days by the execution price. The largest multiple wins. The observed high gives context about price movement and liquidity can make it hard to execute at that price.",
	],
	[
		"You vs. SOL and BTC",
		"We replay cash flows into SOL and BTC separately. Each buy acquires the benchmark asset with the same dollars at the latest daily price available before your trade. Each sell cashes out the same proceeds up to available benchmark units. We value remaining units at the final observed price, add cash, subtract invested dollars, and divide by invested dollars for the return.",
	],
	[
		"Trading clock and archetypes",
		"The clock groups qualifying trade timestamps by the browser’s submitted time zone. Midnight through 05:59 counts as night. Longest streak uses consecutive UTC trading dates. The archetype is the first applicable rule in this order: machine, launch sniper, scalper, crash dodger, crash holder, long-term holder, early seller, short low-meme watchlist, explorer, night owl, steady trader. Missing metrics bypass their respective rules.",
	],
	[
		"Ranking and Insights",
		"The sample uses distinct wallet addresses observed in recent trades from high-volume Solana pools. The sampler excludes unusually high activity and token counts. An active-wallet percentile is the percentage of usable sample wallets with lower or equal lifetime CoinGecko realized PnL or token count. Percentiles appear once the sample reaches 1,000 wallets. Pool selection and recent activity bias affect the results.",
	],
	[
		"Comparing to CoinGecko",
		"The API’s wallet PnL is lifetime. The review ledger is calendar-year. We flag whether their realized totals are within 10% or $50 for complete ledgers. Reconciliation is meaningful for wallets known to have begun trading in 2026. A wallet can have pre-2026 positions, transfers, or trades missing from indexed history. Coverage and request counts appear in the story’s details.",
	],
	[
		"Sharing and privacy",
		"Wrap links are unlisted and show shortened wallet labels. Streamer mode uses a separate link containing a redacted recap. The browser that created a wrap can delete it using its stored deletion credential. The public sample uses redacted aggregates from selected GeckoTerminal pools, with no wallet addresses or raw transaction rows in the repository.",
	],
] as const;

export default function Methodology() {
	return (
		<>
			<Header />
			<main className="content-page">
				<span className="eyebrow">
					<span className="signal-dot" /> DATA AND DEFINITIONS
				</span>
				<h1>Methodology.</h1>
				<p>
					SolWrap estimates trading performance from public onchain data.
					Estimates exclude network fees and provide general information only.
				</p>
				<Attribution />
				{sections.map(([title, detail]) => (
					<section key={title} className="content-panel">
						<h2>{title}</h2>
						<p>{detail}</p>
					</section>
				))}
				<section className="content-panel">
					<h2>Found a discrepancy?</h2>
					<p>
						Open the Coverage and API calls drawer on the affected wrap and
						include the metric, review date and coverage estimate in a{" "}
						<a href="https://github.com/heymike777/trench-wrapped/issues/new">
							GitHub issue
						</a>
						. Share a wrap link only if you intend to make it public.
					</p>
				</section>
			</main>
			<Footer />
		</>
	);
}
