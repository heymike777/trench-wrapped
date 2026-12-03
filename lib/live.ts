import { createHash } from "node:crypto";
import { createClient, type Call } from "./cg/client";
import { endpoints } from "./cg/endpoints";
import type { Balance, Token } from "./cg/schemas";
import { account, decimal, normalize } from "./ledger/accounting";
import { makeStory, type Candle, type Details } from "./ledger/features";
import { collectTrades, DAY, END, START } from "./ledger/windows";
import { loadBaseline } from "./insights";
import { shortAddress } from "./wallet";
import type { CallSummary, Wrap } from "./types";

export async function inBatches<T>(
	values: T[],
	concurrency: number,
	run: (value: T) => Promise<unknown>,
) {
	let index = 0;
	await Promise.all(
		Array.from({ length: Math.min(concurrency, values.length) }, async () => {
			while (index < values.length) await run(values[index++]);
		}),
	);
}

export async function generateWrap(
	slug: string,
	address: string,
	timezone: string | undefined,
	update: (progress: string, teaser?: number) => Promise<void>,
): Promise<Wrap> {
	const asOf = Date.now();
	const calls = new Map<string, CallSummary>();
	const observe = (call: Call) => {
		const entry = calls.get(call.endpoint) ?? {
			endpoint: call.endpoint,
			requests: 0,
			cached: 0,
			statuses: [],
		};
		if (call.cached) entry.cached++;
		else entry.requests++;
		if (!entry.statuses.includes(call.status)) entry.statuses.push(call.status);
		calls.set(call.endpoint, entry);
	};
	const overall = AbortSignal.timeout(90_000);
	const api = endpoints(createClient({ signal: overall, observe }));
	const tradesApi = endpoints(
		createClient({
			signal: AbortSignal.any([overall, AbortSignal.timeout(60_000)]),
			observe,
		}),
	);
	const lifetimeTask = api
		.pnl(address)
		.then(async (lifetime) => {
			await update("Reading your 2026 trade windows…", lifetime.total_tokens);
			return lifetime;
		})
		.catch(() => undefined);
	const histories = await collectTrades(
		tradesApi,
		address,
		asOf,
		(received, completed, total) =>
			update(
				`${received.toLocaleString("en-US")} trade rows collected · ${completed}/${total} time windows complete`,
			),
	);
	const swaps = normalize(histories.trades);
	await update("Matching buys with sells and checking token prices…");
	const notes: string[] = [];
	if (histories.missing.length) {
		const dates = histories.covered.map((window) =>
			new Date(window.from).toISOString().slice(0, 10),
		);
		notes.push(
			`${histories.covered.length} of ${histories.covered.length + histories.missing.length} trade windows completed. Completed windows started on ${dates.join(", ")} (UTC).`,
		);
	}
	if (swaps.length)
		notes.push(
			"Provider window completion cannot verify the earliest indexed trade. Pool-routed swaps can appear as multiple rows.",
		);
	const positions = [...account(swaps).positions.values()].sort((a, b) =>
		b.buy.plus(b.sell).comparedTo(a.buy.plus(a.sell)),
	);
	const tokens = new Map<string, Token & { listing?: number }>();
	const candles = new Map<string, Candle[]>();
	const tracked = positions.slice(0, 60).map((position) => position.address);
	const featured = new Set(
		positions.slice(0, 5).map((position) => position.address),
	);
	if (positions.length) {
		const early = positions
			.flatMap(({ firstBuy }) => (firstBuy ? [firstBuy] : []))
			.sort((a, b) => a.ts - b.ts)[0];
		const byPnl = [...positions].sort((a, b) =>
			b.realized.comparedTo(a.realized),
		);
		if (early) featured.add(early.address);
		featured.add(byPnl[0].address);
		featured.add(byPnl[byPnl.length - 1].address);
	}
	const metadata = Promise.all(
		[tracked.slice(0, 50), tracked.slice(50)]
			.filter((addresses) => addresses.length)
			.map(async (addresses) => {
				const value = await api.tokens(addresses).catch(() => undefined);
				for (const token of value?.data ?? []) {
					const relationship = token.relationships as
						| { top_pools?: { data?: { id: string }[] } }
						| undefined;
					const poolId = relationship?.top_pools?.data?.[0]?.id;
					const listing = value?.included?.find((pool) => pool.id === poolId)
						?.attributes.pool_created_at;
					tokens.set(token.attributes.address, {
						...token.attributes,
						listing: listing ? Date.parse(listing) : undefined,
					});
				}
			}),
	);
	const prices = tracked.length
		? api.prices(tracked).catch(() => undefined)
		: undefined;
	const balanceTask = (async () => {
		if (!positions.length || asOf >= END)
			return { balances: undefined, holdingsComplete: false };
		const balances: Balance[] = [];
		for (let page = 1; page <= 3; page++) {
			const result = await api.balances(address, page).catch(() => undefined);
			if (!result) break;
			balances.push(...result.balances);
			if (balances.length >= result.total_holdings)
				return { balances, holdingsComplete: true };
		}
		return { balances, holdingsComplete: false };
	})();
	const ohlcvTask = inBatches(
		[...new Set([...featured, ...tracked])].slice(0, 25),
		6,
		async (address) => {
			const before = Math.floor(Math.min(asOf, END) / 1000);
			let list = await api.ohlcv(address, before).catch(() => undefined);
			let poolFallback: string | undefined;
			if (!list?.length) {
				const pool = positions.find((position) => position.address === address)
					?.firstBuy?.pool;
				if (pool) {
					poolFallback = pool;
					list = await api.ohlcv(pool, before, address).catch(() => undefined);
				}
			}
			if (!list?.length) return;
			const oldest = Math.min(...list.map((candle) => candle[0]));
			let earlier: Candle[] | undefined;
			if (oldest * 1000 > START + DAY && list.length >= 178)
				earlier = await api
					.ohlcv(
						poolFallback ?? address,
						oldest - 1,
						poolFallback ? address : undefined,
					)
					.catch(() => undefined);
			candles.set(address, [...list, ...(earlier ?? [])]);
		},
	);
	const result = await Promise.all([
		lifetimeTask,
		balanceTask,
		positions.length
			? api
					.market(
						"solana",
						START / 1000,
						Math.floor(Math.min(asOf, END) / 1000),
					)
					.catch(() => undefined)
			: undefined,
		positions.length
			? api
					.market(
						"bitcoin",
						START / 1000,
						Math.floor(Math.min(asOf, END) / 1000),
					)
					.catch(() => undefined)
			: undefined,
		swaps.length ? api.dexes().catch(() => undefined) : undefined,
		prices,
		Promise.all(
			[...featured].map((address) => api.info(address).catch(() => undefined)),
		),
		loadBaseline().catch(() => null),
		metadata,
		ohlcvTask,
	]);
	const [
		lifetime,
		holdings,
		sol,
		btc,
		venues,
		latestPrices,
		featuredInfo,
		baseline,
	] = result;
	for (const entry of featuredInfo)
		if (entry) {
			const prior = tokens.get(entry.address);
			tokens.set(entry.address, {
				...prior,
				...entry,
				launchpad_details: entry.launchpad_details ?? prior?.launchpad_details,
			});
		}
	for (const address of tracked) {
		const existing = tokens.get(address) ?? { address };
		if (
			latestPrices &&
			(latestPrices.token_prices[address] != null ||
				latestPrices.total_reserve_in_usd?.[address] != null)
		) {
			tokens.set(address, {
				...existing,
				price_usd: latestPrices.token_prices[address] ?? existing.price_usd,
				total_reserve_in_usd:
					latestPrices.total_reserve_in_usd?.[address] ??
					existing.total_reserve_in_usd,
				last_trade_timestamp:
					latestPrices.last_trade_timestamp?.[address] ??
					existing.last_trade_timestamp,
			});
		}
	}
	if (positions.length > tokens.size)
		notes.push(
			`Market metadata was available for ${tokens.size} of ${positions.length} traded tokens.`,
		);
	if (positions.length && !holdings.holdingsComplete)
		notes.push(
			asOf >= END
				? "Current balances are excluded from the closed-year review."
				: "Balance coverage is incomplete. Net PnL can be unavailable.",
		);
	if (positions.length && candles.size < positions.length)
		notes.push(
			`Daily candles were available for ${candles.size} of ${positions.length} traded tokens. Timing and drawdown metrics cover this subset.`,
		);
	const details: Details = {
		...holdings,
		lifetime,
		tokens,
		candles,
		markets: { sol: sol?.prices, btc: btc?.prices },
		venues: new Map(
			venues?.data.map((venue) => [venue.id, venue.attributes.name]),
		),
		baseline: baseline
			? { realized: baseline.realized, tokens: baseline.tokens }
			: undefined,
	};
	if (lifetime) {
		const accounting = account(swaps);
		const reported = decimal(lifetime.total_realized_pnl_usd);
		if (reported && !histories.missing.length) {
			const gap = accounting.realized.minus(reported).abs();
			const agrees = gap.lte(50) || gap.lte(reported.abs().mul(0.1));
			notes.push(
				agrees
					? "Matched 2026 realized PnL is within the stated tolerance of CoinGecko’s lifetime total. Their date ranges differ."
					: "Matched 2026 realized PnL differs from CoinGecko’s lifetime total. Their date ranges and cost-basis coverage can differ.",
			);
		}
	}
	const story = makeStory({
		swaps,
		details,
		asOf,
		source: "coingecko",
		label: shortAddress(address),
		timezone,
		notes,
		partial: histories.missing.length > 0,
		covered: histories.covered,
	});
	const version = createHash("sha256")
		.update(JSON.stringify(story))
		.digest("hex")
		.slice(0, 12);
	return {
		...story,
		slug,
		version,
		calls: [...calls.values()].sort((a, b) =>
			a.endpoint.localeCompare(b.endpoint),
		),
	};
}
