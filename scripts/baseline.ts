import { createClient } from "../lib/cg/client";
import { endpoints } from "../lib/cg/endpoints";
import { loadBaseline, saveBaseline, type Baseline } from "../lib/insights";
import { inBatches } from "../lib/live";
import { redis } from "../lib/redis";
import { blobStorageEnabled } from "../lib/blob-storage";
import { isAddress } from "../lib/wallet";

async function main() {
	if ((!redis && !blobStorageEnabled) || !process.env.COINGECKO_API_KEY)
		throw new Error(
			"A CoinGecko key and shared storage credentials are required.",
		);
	const target = Math.min(
		5000,
		Math.max(1000, Number(process.argv[2]) || 3000),
	);
	const captured: Baseline = {
		asOf: new Date().toISOString(),
		realized: [],
		tokens: [],
		pools: 0,
	};
	const api = endpoints(
		createClient({ signal: AbortSignal.timeout(35 * 60_000), maxAttempts: 3 }),
	);
	const available = new Set<string>();
	for (let page = 1; page <= 8 && available.size < 150; page++) {
		const result = await api.pools(page);
		for (const pool of result.data) available.add(pool.attributes.address);
		if (!result.data.length) break;
	}
	const wallets = new Map<string, Set<string>>();
	await inBatches([...available].slice(0, 150), 8, async (address) => {
		const page = await api.poolTrades(address).catch(() => null);
		if (!page) return;
		captured.pools++;
		for (const trade of page.data) {
			const row = trade.attributes;
			if (
				!row.tx_from_address ||
				!isAddress(row.tx_from_address) ||
				row.is_anomalous
			)
				continue;
			const activity = wallets.get(row.tx_from_address) ?? new Set<string>();
			activity.add(row.tx_hash);
			wallets.set(row.tx_from_address, activity);
		}
	});
	const randomOrder = [...wallets]
		.filter(([, trades]) => trades.size <= 5000)
		.map(([address]) => ({
			address,
			order: crypto.getRandomValues(new Uint32Array(1))[0],
		}))
		.sort((a, b) => a.order - b.order);
	let selected = 0;
	await inBatches(randomOrder.slice(0, target), 12, async ({ address }) => {
		const response = await api.pnl(address, 1).catch(() => null);
		if (
			response?.total_realized_pnl_usd == null ||
			response.total_tokens === 0 ||
			response.total_tokens > 1500
		)
			return;
		const value = Number(response.total_realized_pnl_usd);
		if (!Number.isFinite(value)) return;
		captured.realized.push(value);
		captured.tokens.push(response.total_tokens);
		if (++selected % 100 === 0)
			console.error(`${selected} usable wallet summaries`);
	});
	const previous = await loadBaseline();
	if (
		captured.realized.length < 1000 &&
		(previous?.realized.length ?? 0) > captured.realized.length
	) {
		console.log("Kept the larger prior sample.");
		return;
	}
	await saveBaseline(captured);
	console.log(
		JSON.stringify({
			asOf: captured.asOf,
			n: captured.realized.length,
			pools: captured.pools,
		}),
	);
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : "Baseline failed.");
	process.exitCode = 1;
});
