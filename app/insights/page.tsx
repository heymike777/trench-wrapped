import type { Metadata } from "next";
import Link from "next/link";
import { Attribution, Footer, Header } from "@/components/brand";
import { histogram, loadBaseline } from "@/lib/insights";
import { formatDate } from "@/public/date-format.mjs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "State of Solana Degens 2026" };
const usd = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 2,
});
const counts = new Intl.NumberFormat("en-US");

function Chart({
	title,
	labels,
	values,
	n,
}: {
	title: string;
	labels: string[];
	values: number[];
	n: number;
}) {
	const max = Math.max(...values, 1);
	return (
		<section className="content-panel">
			<h2>{title}</h2>
			<ul className="chart-list">
				{labels.map((label, index) => (
					<li key={label}>
						<span>{label}</span>
						<meter aria-label={label} value={values[index]} max={max} />
						<span>{counts.format(values[index])}</span>
					</li>
				))}
			</ul>
			<p>n = {counts.format(n)} sampled wallets</p>
			<Attribution />
		</section>
	);
}
function Stat({
	title,
	value,
	n,
}: {
	title: string;
	value: string;
	n: number;
}) {
	return (
		<section className="content-panel">
			<h2>{title}</h2>
			<div className="insights-value">{value}</div>
			<p>n = {counts.format(n)} sampled wallets</p>
			<Attribution />
		</section>
	);
}

export default async function Insights() {
	const sample = await loadBaseline().catch(() => null);
	const n = sample?.realized.length ?? 0;
	const values = [...(sample?.realized ?? [])].sort((a, b) => a - b);
	const mid = Math.floor(values.length / 2);
	const median = n ? (values[mid] + values[Math.floor((n - 1) / 2)]) / 2 : 0;
	return (
		<>
			<Header />
			<main className="content-page">
				<span className="eyebrow">
					<span className="signal-dot" /> SOLANA TRADING INSIGHTS
				</span>
				<h1>State of Solana Degens 2026.</h1>
				<p>
					Lifetime trading performance of wallets sampled from recent swaps in
					high-volume Solana pools.{" "}
					<Link href="/methodology">Sampling and coverage</Link>
				</p>
				{sample && n >= 1000 ? (
					<>
						<p>
							Snapshot {formatDate(sample.asOf)} UTC · {sample.pools} pools ·{" "}
							{counts.format(n)} usable wallets
						</p>
						<div className="insights-grid">
							<Chart
								title="Lifetime realized PnL distribution"
								labels={[
									"Below −$1k",
									"−$1k to −$100",
									"−$100 to $0",
									"$0 to $100",
									"$100 to $1k",
									"$1k or more",
								]}
								values={histogram(values, [-1000, -100, 0, 100, 1000])}
								n={n}
							/>
							<Chart
								title="Tokens traded distribution"
								labels={["0–4", "5–19", "20–49", "50–199", "200 or more"]}
								values={histogram(sample.tokens, [5, 20, 50, 200])}
								n={n}
							/>
							<Chart
								title="Wallet outcomes"
								labels={["Negative PnL", "Flat", "Positive PnL"]}
								values={[
									values.filter((value) => value < 0).length,
									values.filter((value) => value === 0).length,
									values.filter((value) => value > 0).length,
								]}
								n={n}
							/>
							<Stat
								title="Median lifetime realized PnL"
								value={usd.format(median)}
								n={n}
							/>
							<Stat
								title="Mean lifetime realized PnL"
								value={usd.format(
									values.reduce((sum, value) => sum + value, 0) / n,
								)}
								n={n}
							/>
						</div>
					</>
				) : (
					<section className="content-panel">
						<h2>Calibrating the sample.</h2>
						<p>
							Insights open after 1,000 usable wallet records have been
							collected.{n > 0 ? ` This snapshot has ${n}.` : ""}
						</p>
						<Attribution />
					</section>
				)}
			</main>
			<Footer />
		</>
	);
}
