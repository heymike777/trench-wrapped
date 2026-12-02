import { createClient, CoinGeckoError, type Call } from "../lib/cg/client";
import { endpoints } from "../lib/cg/endpoints";
import { baseAssets } from "../lib/ledger/accounting";
import { DAY, START } from "../lib/ledger/windows";
import { isAddress } from "../lib/wallet";
import { inBatches } from "../lib/live";

const args = process.argv.slice(2);
const burst = args.includes("--burst");
const address =
	args.find((item) => !item.startsWith("--")) ?? process.env.PROBE_WALLET ?? "";
if (!isAddress(address) || !process.env.COINGECKO_API_KEY) {
	console.error(
		"Set the Analyst key in .env.local and run pnpm probe <active-wallet> [--burst].",
	);
	process.exit(1);
}
const calls: Call[] = [];
const api = endpoints(
	createClient({ observe: (call) => calls.push(call), maxAttempts: 1 }),
);
const recent = Math.min(Date.now(), Date.UTC(2027, 0, 1));
const iso = (ts: number) => new Date(ts).toISOString().slice(0, 10);

async function check<T, R>(
	label: string,
	operation: () => Promise<T>,
	summary: (value: T) => R,
) {
	try {
		const value = await operation();
		console.log(
			JSON.stringify({ check: label, ok: true, result: summary(value) }),
		);
		return value;
	} catch (error) {
		console.log(
			JSON.stringify({
				check: label,
				ok: false,
				status: error instanceof CoinGeckoError ? error.status : null,
				kind: error instanceof CoinGeckoError ? error.kind : "transport",
			}),
		);
	}
}
function pageShape(page: Awaited<ReturnType<typeof api.trades>>) {
	const rows = page.data.map((trade) => trade.attributes);
	const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))].sort();
	const timestamps = rows.map((row) => row.block_timestamp);
	return {
		count: rows.length,
		cursor: Boolean(page.meta.next_cursor),
		fields,
		first: timestamps[0],
		last: timestamps.at(-1),
		newestFirst: timestamps.every(
			(ts, i) => i === 0 || Date.parse(timestamps[i - 1]) >= Date.parse(ts),
		),
		kinds: [...new Set(rows.map((row) => row.kind))],
		venues: [...new Set(rows.map((row) => row.pool_dex))],
		repeatedTransactions:
			rows.length - new Set(rows.map((row) => row.tx_hash)).size,
	};
}

async function main() {
	const key = await check("key", api.key, (value) =>
		Object.fromEntries(
			Object.entries(value).filter(
				([field]) =>
					/plan|credit|remaining|rate|calls/i.test(field) &&
					!/key|name|email/i.test(field),
			),
		),
	);
	if (!key) {
		process.exitCode = 1;
		return;
	}
	const both = { from: iso(recent - 29 * DAY), to: iso(recent) };
	const page = await check(
		"29-day wallet window with per_page=300",
		() => api.trades(address, both),
		pageShape,
	);
	const cursor = page?.meta.next_cursor;
	if (page && cursor)
		await check(
			"next cursor page",
			() => api.trades(address, { ...both, cursor }),
			(value) => ({
				...pageShape(value),
				repeatedRows: value.data.filter((trade) =>
					page.data.some((previous) => previous.id === trade.id),
				).length,
			}),
		);
	await check(
		"exactly 30 elapsed UTC days",
		() =>
			api.trades(address, { from: iso(recent - 30 * DAY), to: iso(recent) }),
		pageShape,
	);
	await check(
		"31 elapsed days (expect HTTP 400)",
		() =>
			api.trades(address, { from: iso(recent - 31 * DAY), to: iso(recent) }),
		pageShape,
	);
	await check(
		"from only (expect HTTP 400)",
		() => api.trades(address, { from: both.from }),
		pageShape,
	);
	await check("last seven days", () => api.trades(address, {}), pageShape);
	await check(
		"Jan 2026 coverage",
		() => api.trades(address, { from: "2026-01-01", to: "2026-01-30" }),
		pageShape,
	);
	await check(
		"Feb 2026 coverage",
		() => api.trades(address, { from: "2026-02-01", to: "2026-03-02" }),
		pageShape,
	);
	await check(
		"inclusive to-boundary",
		() =>
			api.trades(address, {
				from: String(Math.floor(recent / 1000) - 5 * 3600),
				to: String(Math.floor(recent / 1000)),
			}),
		pageShape,
	);
	await check(
		"wallet PnL",
		() => api.pnl(address),
		(value) => ({
			fields: Object.keys(value),
			tokenFields: Object.keys(value.token_stats[0] ?? {}),
			items: value.token_stats.length,
			totalTokens: value.total_tokens,
			unrealizedNull: value.total_unrealized_pnl_usd === null,
		}),
	);
	await check(
		"wallet balances p1",
		() => api.balances(address),
		(value) => ({
			fields: Object.keys(value),
			rowFields: Object.keys(value.balances[0] ?? {}),
			native: value.balances.find((item) => item.token_type === "native")
				?.address,
			length: value.balances.length,
			totalHoldings: value.total_holdings,
		}),
	);
	await check(
		"wallet balances p2",
		() => api.balances(address, 2),
		(value) => ({
			length: value.balances.length,
			totalHoldings: value.total_holdings,
		}),
	);
	const probeAssets = [
		process.env.PROBE_LAUNCHPAD_TOKEN,
		process.env.PROBE_INACTIVE_TOKEN,
	].filter((value): value is string => Boolean(value && isAddress(value)));
	if (probeAssets.length) {
		await check(
			"token metadata + top pools",
			() => api.tokens(probeAssets),
			(value) => ({
				fields: Object.keys(value.data[0]?.attributes ?? {}),
				included: value.included?.length,
			}),
		);
		await check(
			"token prices and liquidity",
			() => api.prices(probeAssets),
			(value) => ({ fields: Object.keys(value) }),
		);
	}
	const inactive = process.env.PROBE_INACTIVE_TOKEN;
	if (inactive && isAddress(inactive))
		await check(
			"inactive token OHLCV",
			() => api.ohlcv(inactive, Math.floor(recent / 1000)),
			(value) => ({
				candles: value.length,
				first: value[0]?.[0],
				last: value.at(-1)?.[0],
			}),
		);
	await check("onchain categories", api.categories, (value) =>
		value.data
			.filter((item) => /meme/i.test(item.id + item.attributes.name))
			.map((item) => item.id),
	);
	await check(
		"SOL daily history",
		() => api.market("solana", START / 1000, Math.floor(recent / 1000)),
		(value) => ({
			count: value.prices.length,
			first: value.prices[0]?.[0],
			last: value.prices.at(-1)?.[0],
		}),
	);
	await check(
		"DEX identifiers",
		() => api.dexes(),
		(value) => value.data.map((item) => item.id),
	);
	for (const [ticker, mint] of Object.entries(baseAssets)) {
		await check(
			`base mint ${ticker}`,
			() => api.info(mint),
			(value) => ({
				symbol: value.symbol,
				name: value.name,
				categories: value.gt_category_ids ?? value.categories,
			}),
		);
	}
	if (burst)
		await inBatches(
			Array.from({ length: 50 }, (_, index) => index),
			50,
			() => api.key().catch(() => undefined),
		);
	console.log(JSON.stringify({ calls }));
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : "Probe failed.");
	process.exitCode = 1;
});
