import type Decimal from "decimal.js";
import type { Balance, Lifetime, Token } from "../cg/schemas";
import type { Slide, Source, Wrap } from "../types";
import {
	account,
	D,
	decimal,
	type Position,
	type Swap,
	zero,
} from "./accounting";
import { DAY, END, START, type Window, YEAR } from "./windows";

export type Candle = [number, number, number, number, number, number];
export type Market = [number, number][];
export type Details = {
	balances?: Balance[];
	holdingsComplete?: boolean;
	lifetime?: Lifetime;
	tokens?: Map<string, Token & { listing?: number }>;
	candles?: Map<string, Candle[]>;
	markets?: { sol?: Market; btc?: Market };
	venues?: Map<string, string>;
	baseline?: { realized: number[]; tokens: number[] };
};

type Inputs = {
	swaps: Swap[];
	details?: Details;
	source: Source;
	sample?: string;
	asOf: number;
	timezone?: string;
	notes: string[];
	partial?: boolean;
	covered?: Window[];
	label: string;
};

const median = (data: number[]) => {
	const values = [...data].sort((a, b) => a - b);
	const mid = Math.floor(values.length / 2);
	return values.length
		? (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2
		: null;
};
const showHold = (hours: number) =>
	hours < 1
		? `${Math.round(hours * 60)} min`
		: hours < 48
			? `${hours.toFixed(1)} h`
			: `${(hours / 24).toFixed(1)} days`;
const day = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const ratio = (count: number, total: number) =>
	total ? (count / total) * 100 : 0;
const z = () => zero();
const tradeTimestamp = (value?: string | number | null) =>
	value != null && /^\d+$/.test(String(value))
		? Number(value) * 1000
		: Date.parse(String(value ?? ""));
const within30Days = (candles: Candle[], ts: number, asOf: number) =>
	candles.filter(
		(c) =>
			c[0] * 1000 >= Math.ceil(ts / DAY) * DAY &&
			c[0] * 1000 + DAY <= Math.min(ts + 30 * DAY, asOf) &&
			c[2] > 0,
	);
const launchpads = new Set([
	"pump-fun",
	"letsbonk-fun",
	"moonshot",
	"boop-fun",
	"bags-fm",
	"meteora-dbc",
	"raydium-launchlab",
	"heaven",
	"moonit",
	"token-mill",
]);

function benchmark(series: Market | undefined, swaps: Swap[], asOf: number) {
	const data = (series ?? [])
		.filter(
			([ts, price]) => price > 0 && ts >= START && ts <= Math.min(asOf, END),
		)
		.sort((a, b) => a[0] - b[0]);
	if (!data.length) return null;
	let cursor = 0;
	let units = z();
	let cash = z();
	let invested = z();
	for (const swap of swaps) {
		while (cursor + 1 < data.length && data[cursor + 1][0] <= swap.ts) cursor++;
		if (
			swap.legs.length &&
			(data[cursor][0] > swap.ts || swap.ts - data[cursor][0] > 2 * DAY)
		)
			return null;
		for (const leg of swap.legs) {
			const price = new D(data[cursor][1]);
			if (leg.side === "buy") {
				units = units.plus(leg.usd.div(price));
				invested = invested.plus(leg.usd);
			} else {
				const sold = D.min(leg.usd.div(price), units);
				units = units.minus(sold);
				cash = cash.plus(sold.mul(price));
			}
		}
	}
	if (
		invested.isZero() ||
		Math.min(asOf, END) - data[data.length - 1][0] > 2 * DAY
	)
		return null;
	const pnl = units
		.mul(data[data.length - 1][1])
		.plus(cash)
		.minus(invested);
	return { pnl: pnl.toString(), roi: pnl.div(invested).mul(100).toNumber() };
}

function rank(values: number[], value: number) {
	return ratio(
		values.filter((candidate) => candidate <= value).length,
		values.length,
	);
}

const archetypes = [
	["machine", "The Machine", "You keep time in blocks."],
	["sniper", "The Sniper", "You were there before the crowd."],
	["scalper", "The Scalper", "Candles are your cardio."],
	["rug-whisperer", "The Rug Whisperer", "Something felt off. You listened."],
	["exit-liquidity", "Exit Liquidity Pro", "Every exit has two sides."],
	["diamond", "Diamond Monk", "Patience looks good on you."],
	["paper", "Paper-Hands Poet", "Timing is a work in progress."],
	["blue-chip", "The Blue-Chip Boomer", "You kept a short watchlist."],
	["explorer", "The Degen Explorer", "You tried almost everything once."],
	["night-owl", "The Night Owl", "The charts kept you up."],
	["trencher", "The Steady Trencher", "Consistency is a flex."],
] as const;

export function makeStory(
	input: Inputs,
): Omit<Wrap, "slug" | "version" | "calls"> {
	const {
		swaps,
		details = {},
		asOf,
		source,
		sample,
		label,
		partial = false,
	} = input;
	const evaluation = Math.min(asOf, END);
	const notes = [...input.notes];
	const ledger = account(swaps, details.balances, details.holdingsComplete);
	const positions = [...ledger.positions.values()];
	const symbol = (address: string) =>
		details.tokens?.get(address)?.symbol?.trim().slice(0, 24) ||
		details.balances
			?.find((balance) => balance.address === address)
			?.symbol?.trim()
			.slice(0, 24) ||
		`${address.slice(0, 4)}…${address.slice(-4)}`;
	const countable = swaps.filter(
		(swap) => swap.volume === null || swap.volume.gte(0.05),
	);
	const size = countable.length;
	const volume = swaps.reduce((sum, swap) => sum.plus(swap.volume ?? 0), z());
	const byDay = new Map<string, number>();
	const byVenue = new Map<string, Decimal>();
	const hour = Array<number>(24).fill(0);
	let weekends = 0;
	let countedNight = 0;
	const utc = new Intl.DateTimeFormat("en-US", {
		timeZone: "UTC",
		hour: "2-digit",
		hourCycle: "h23",
		weekday: "short",
	});
	let local = utc;
	try {
		if (input.timezone)
			local = new Intl.DateTimeFormat("en-US", {
				timeZone: input.timezone,
				hour: "2-digit",
				hourCycle: "h23",
				weekday: "short",
			});
	} catch {
		/* Invalid time zones fall back to UTC. */
	}
	for (const swap of swaps)
		if (swap.volume)
			byVenue.set(swap.dex, (byVenue.get(swap.dex) ?? z()).plus(swap.volume));
	for (const swap of countable) {
		const date = day(swap.ts);
		byDay.set(date, (byDay.get(date) ?? 0) + 1);
		const parts = local.formatToParts(swap.ts);
		const h = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
		const weekday = parts.find((part) => part.type === "weekday")?.value;
		hour[h]++;
		if (h < 6) countedNight++;
		if (weekday === "Sat" || weekday === "Sun") weekends++;
	}
	const nightShare = ratio(countedNight, size);
	let streak = 0;
	let longest = 0;
	let previous = -1;
	for (const date of [...byDay.keys()].sort()) {
		const current = Date.parse(date);
		streak = current - previous === DAY ? streak + 1 : 1;
		longest = Math.max(longest, streak);
		previous = current;
	}

	const closed = positions
		.flatMap((position) =>
			position.qty.isZero() &&
			position.firstBuy &&
			position.lastSell &&
			position.buy.gte(20)
				? [
						{
							hours: (position.lastSell.ts - position.firstBuy.ts) / 3_600_000,
							position,
						},
					]
				: [],
		)
		.sort((a, b) => a.hours - b.hours);
	const hold =
		closed.length >= 3 ? median(closed.map((entry) => entry.hours)) : null;
	const memecoin = (position: Position) => {
		const meta = details.tokens?.get(position.address);
		return Boolean(
			meta?.launchpad_details ||
				[...(meta?.categories ?? []), ...(meta?.gt_category_ids ?? [])].some(
					(category) => /meme/.test(category.toLowerCase()),
				),
		);
	};
	const memes = positions
		.filter((position) => position.firstBuy && memecoin(position))
		.sort((a, b) => (a.firstBuy?.ts ?? 0) - (b.firstBuy?.ts ?? 0));
	const memeBuy = memes.reduce((sum, position) => sum.plus(position.buy), z());
	const metadataComplete = positions.every((position) => {
		const meta = details.tokens?.get(position.address);
		return (
			meta?.launchpad_details ||
			meta?.categories != null ||
			meta?.gt_category_ids != null
		);
	});
	let launchUsd = z();
	let launchPriced = z();
	let paperTax = z();
	let regretPositions = 0;
	let dodged = 0;
	let hit = 0;
	let analyzedRugs = 0;
	let best: { position: Position; multiple: number; ts: number } | undefined;

	for (const position of positions) {
		const meta = details.tokens?.get(position.address);
		const candles = (details.candles?.get(position.address) ?? [])
			.filter((candle) => candle[0] * 1000 + DAY <= evaluation)
			.sort((a, b) => a[0] - b[0]);
		for (const leg of position.buys) {
			if (meta?.listing && leg.ts >= meta.listing) {
				launchPriced = launchPriced.plus(leg.usd);
				if (leg.ts - meta.listing < 15 * 60 * 1000)
					launchUsd = launchUsd.plus(leg.usd);
			}
			if (leg.usd.lt(20)) continue;
			const future = within30Days(candles, leg.ts, evaluation);
			if (!future.length) continue;
			const multiple = new D(Math.max(...future.map((candle) => candle[2])))
				.div(leg.usd.div(leg.qty))
				.toNumber();
			if (Number.isFinite(multiple) && multiple > (best?.multiple ?? 0))
				best = { position, multiple, ts: leg.ts };
		}
		if (
			position.qty.isZero() &&
			position.lastSell &&
			position.sold.gt(0) &&
			position.matched.eq(position.sell)
		) {
			const future = within30Days(candles, position.lastSell.ts, evaluation);
			if (future.length) {
				regretPositions++;
				const high = new D(Math.max(...future.map((candle) => candle[2])));
				paperTax = paperTax.plus(
					D.min(
						position.sell.mul(10),
						D.max(0, high.mul(position.sold).minus(position.sell)),
					),
				);
			}
		}
		const firstBuy = position.firstBuy;
		if (!firstBuy || !meta || asOf >= END) continue;
		const price = decimal(meta.price_usd);
		const reserve = decimal(meta.total_reserve_in_usd);
		const afterBuy = candles.filter(
			(candle) => candle[0] * 1000 >= firstBuy.ts,
		);
		const lastTrade = tradeTimestamp(meta.last_trade_timestamp);
		if (
			price == null ||
			price.lt(0) ||
			!afterBuy.length ||
			(reserve == null && !Number.isFinite(lastTrade))
		)
			continue;
		analyzedRugs++;
		const peak = Math.max(...afterBuy.map((candle) => candle[2]));
		if (
			peak <= 0 ||
			price.gt(peak * 0.1) ||
			!(reserve?.lt(2_000) || evaluation - lastTrade > 7 * DAY)
		)
			continue;
		const peakIndex = afterBuy.findIndex((candle) => candle[2] === peak);
		const fall = afterBuy
			.slice(peakIndex + 1)
			.find((candle) => candle[4] <= peak * 0.1);
		if (
			fall &&
			position.qty.isZero() &&
			position.lastSell &&
			position.lastSell.ts < fall[0] * 1000
		)
			dodged++;
		else if (
			position.held.gt(0) ||
			(fall && position.lastSell && position.lastSell.ts >= fall[0] * 1000)
		)
			hit++;
	}
	const survival = hit + dodged > 0 ? ratio(dodged, hit + dodged) : null;
	const periods = countable
		.slice(1)
		.map((swap, index) => (swap.ts - countable[index].ts) / 1000);
	const gap = median(periods);
	const sniperShare = launchPriced.gt(0)
		? launchUsd.div(launchPriced).toNumber()
		: null;
	const memeShare =
		metadataComplete && ledger.buy.gt(0)
			? memeBuy.div(ledger.buy).toNumber()
			: null;
	const index = [
		size >= 20_000 || (size >= 2_000 && gap !== null && gap < 10),
		sniperShare !== null && sniperShare >= 0.35 && size >= 100,
		hold !== null && hold < 0.5 && size >= 200,
		dodged >= 5 && (survival ?? 0) >= 60,
		hit >= 5 && survival !== null && survival <= 35,
		hold !== null &&
			hold >= 14 * 24 &&
			ledger.buy.gt(0) &&
			ledger.sell.div(ledger.buy).lt(0.5),
		regretPositions > 0 &&
			ledger.sell.gt(0) &&
			paperTax.gte(ledger.sell.mul(0.5)) &&
			hold !== null &&
			hold < 24,
		memeShare !== null && memeShare < 0.15 && positions.length <= 15,
		positions.length >= 150,
		nightShare >= 40,
		true,
	].findIndex(Boolean);
	const [archetypeId, archetype, tagline] = archetypes[index];
	const reliableNet =
		!partial &&
		Boolean(
			details.holdingsComplete ||
				positions.every((position) => position.qty.isZero()),
		) &&
		ledger.unpriced === 0;
	const net = reliableNet ? ledger.net : null;
	const returnPct = reliableNet ? (ledger.roi?.toNumber() ?? null) : null;
	const realizedOnly = !net;
	const pnl = net ?? ledger.realized;
	const hasMatchedSell = ledger.matched.gt(0);
	const canShowPnl = Boolean(hasMatchedSell || (net && ledger.buy.gt(0)));
	const slides: Slide[] = [
		{
			id: "intro",
			label: sample ? "Recorded sample" : "Your year onchain",
			title: sample ? "A wallet in the trenches." : "Your 2026 on Solana.",
			value: "2026",
			unit: "text",
			description: size
				? (sample ?? "The trades, timing and habits behind your year.")
				: partial
					? "No counted trades in the available history."
					: "CoinGecko returned no counted swaps in the review period.",
			tone: "lime",
		},
	];
	const busiest = [...byDay].reduce<[string, number] | undefined>(
		(peak, entry) => (!peak || entry[1] > peak[1] ? entry : peak),
		undefined,
	);
	if (swaps.length) {
		slides.push({
			id: "activity",
			label: "Trading activity",
			title: size < 5 ? "A light year in the trenches." : "The year in swaps.",
			value: String(size),
			unit: "count",
			description:
				"Swap rows reported by the data source, excluding anomalous trades and trades priced below $0.05.",
			highlights: [
				{ label: "Tokens traded", value: String(positions.length) },
				{ label: "Active UTC days", value: String(byDay.size) },
				{ label: "Reported volume", value: volume.toString(), money: true },
				...(busiest ? [{ label: "Busiest UTC day", value: busiest[0] }] : []),
			],
			tone: "lime",
		});
	}
	if (input.covered?.length) {
		const covered = input.covered;
		slides.push({
			id: "calendar",
			label: "Trading calendar",
			title: "Your year, day by day.",
			description: "Counted swaps by UTC day. Brighter days had more activity.",
			calendar: {
				year: YEAR,
				days: Array.from({ length: (END - START) / DAY }, (_, index) => {
					const start = START + index * DAY;
					return covered.some(({ from, to }) => start >= from && start < to)
						? (byDay.get(day(start)) ?? 0)
						: null;
				}),
			},
			highlights: [
				{ label: "Active days", value: String(byDay.size) },
				{
					label: "Longest streak",
					value: `${longest} ${longest === 1 ? "day" : "days"}`,
				},
				...(busiest ? [{ label: "Busiest day", value: busiest[0] }] : []),
			],
			tone: "lime",
		});
	}
	if (canShowPnl) {
		slides.push({
			id: "pnl",
			label: realizedOnly ? "Matched realized PnL" : "Estimated net PnL",
			title: pnl.gt(0)
				? "You came out ahead."
				: pnl.lt(0)
					? "Tuition paid."
					: "Right around even.",
			value: pnl.toString(),
			unit: "usd",
			privacyValue: returnPct === null ? undefined : String(returnPct),
			description: realizedOnly
				? "Realized result on matched sells in the available trades, before fees."
				: "Realized and marked open positions, before network fees.",
			highlights: [
				...(realizedOnly
					? []
					: [
							{
								label: "Realized",
								value: ledger.realized.toString(),
								money: true,
							},
							{
								label: "Unrealized",
								value: ledger.unrealized.toString(),
								money: true,
							},
						]),
				...(ledger.coverage === null
					? []
					: [
							{
								label: "Sell volume matched",
								value: ledger.coverage.toFixed(1),
								percent: true,
							},
						]),
				{ label: "Token buys", value: ledger.buy.toString(), money: true },
			],
			trend: ledger.series.map((point) => Number(point.value)),
			tone: pnl.lt(0) ? "pink" : "lime",
		});
		const ordered = positions
			.filter(
				(position) =>
					position.matched.gt(0) ||
					position.unrealized?.gt(0) ||
					position.unrealized?.lt(0),
			)
			.map((position) => ({
				symbol: symbol(position.address),
				pnl: position.realized.plus(
					!realizedOnly ? (position.unrealized ?? 0) : 0,
				),
			}))
			.sort((a, b) => b.pnl.comparedTo(a.pnl));
		const winner = ordered[0]?.pnl.gt(0) ? ordered[0] : null;
		const loser = ordered.at(-1)?.pnl.lt(0) ? ordered.at(-1) : null;
		if (winner || loser)
			slides.push({
				id: "win-loss",
				label: "The extremes",
				title: "Win some. Lose some.",
				value: winner?.symbol ?? loser?.symbol,
				unit: "text",
				description: realizedOnly
					? "Largest matched realized token results in the available trades."
					: "Largest positive and negative estimated token results.",
				highlights: [
					...(winner
						? [
								{
									label: `Best · ${winner.symbol}`,
									value: winner.pnl.toString(),
									money: true,
								},
							]
						: []),
					...(loser
						? [
								{
									label: `Worst · ${loser.symbol}`,
									value: loser.pnl.toString(),
									money: true,
								},
							]
						: []),
				],
				tone: "pink",
			});
	}
	const firstMeme = memes[0];
	if (firstMeme?.firstBuy) {
		const { firstBuy } = firstMeme;
		slides.push({
			id: "first-meme",
			label: "First classified memecoin",
			title: "Your first meme buy.",
			value: symbol(firstMeme.address),
			unit: "text",
			description: `Earliest buy among the tokens we classified, on ${day(firstBuy.ts)} UTC.`,
			highlights: [
				{
					label: "First buy",
					value: firstBuy.usd.toString(),
					money: true,
				},
			],
			tone: "pink",
		});
	}
	const venues = [...byVenue].sort((a, b) => b[1].comparedTo(a[1]));
	if (venues.length && volume.gt(0)) {
		const name = (id: string) =>
			id === "unknown" ? "Unknown venue" : details.venues?.get(id) || id;
		const launch = venues.find(([id]) => launchpads.has(id));
		slides.push({
			id: "venues",
			label: "Trading venues",
			title: "Your usual haunts.",
			value: name(venues[0][0]),
			unit: "text",
			description:
				"Underlying pool venues ranked by their share of reported volume.",
			bars: venues.slice(0, 3).map(([id, value]) => ({
				label: name(id),
				value: value.div(volume).mul(100).toNumber(),
			})),
			highlights: launch
				? [{ label: "Top launchpad venue", value: name(launch[0]) }]
				: undefined,
			tone: "mint",
		});
	}
	if (closed.length || regretPositions) {
		const fastest = closed.find((entry) => entry.position.realized.gt(0));
		slides.push({
			id: "hands",
			label: "Holding habits",
			title: "How long did you hold?",
			value: hold !== null ? showHold(hold) : "Early days",
			unit: "text",
			description:
				hold === null
					? "A median needs at least three closed positions with $20 or more in buys."
					: "Median time from first buy to last sell across qualifying closed positions.",
			highlights: [
				...(closed.length
					? [
							{
								label: "Longest closed hold",
								value: showHold(closed[closed.length - 1].hours),
							},
						]
					: []),
				...(fastest
					? [
							{
								label: "Fastest profitable flip",
								value: showHold(fastest.hours),
							},
						]
					: []),
				...(regretPositions
					? [
							{
								label: `Paper-hands estimate · ${regretPositions} tokens`,
								value: paperTax.toString(),
								money: true,
							},
						]
					: []),
			],
			tone: "violet",
		});
	}
	if (analyzedRugs)
		slides.push({
			id: "rugs",
			label: "Liquidity & drawdown",
			title: "The tokens that crashed.",
			value: String(dodged),
			unit: "count",
			description: `Potential crashes dodged across ${analyzedRugs} tokens with enough price and liquidity data.`,
			highlights: [{ label: "Held through crash", value: String(hit) }],
			tone: "pink",
		});
	if (best)
		slides.push({
			id: "timing",
			label: "Best-timed buy",
			title: `You caught ${symbol(best.position.address)} early.`,
			value: String(best.multiple),
			unit: "multiple",
			description: `The best observed daily high within 30 days of a qualifying buy on ${day(best.ts)} UTC. An observed high may have been hard to sell into.`,
			tone: "lime",
		});
	const sol = benchmark(details.markets?.sol, swaps, asOf);
	const btc = benchmark(details.markets?.btc, swaps, asOf);
	if (net && sol && btc && returnPct !== null)
		slides.push({
			id: "vs-market",
			label: "Same dollars, same timing",
			title: "You vs. SOL and BTC.",
			value: String(returnPct),
			unit: "pct",
			description:
				"Your token cash flows replayed using historical daily SOL and BTC prices.",
			highlights: [
				{ label: "SOL replay", value: String(sol.roi), percent: true },
				{ label: "BTC replay", value: String(btc.roi), percent: true },
			],
			tone: "mint",
		});
	if (size) {
		const peak = hour.indexOf(Math.max(...hour));
		slides.push({
			id: "clock",
			label: "The trading clock",
			title: "When you came online.",
			value: `${String(peak).padStart(2, "0")}:00`,
			unit: "text",
			description: `Busiest hour in ${local.resolvedOptions().timeZone.replaceAll("_", " ")}. Streaks use UTC dates.`,
			trend: hour,
			highlights: [
				{
					label: "Midnight to 6 a.m.",
					value: String(nightShare),
					percent: true,
				},
				{
					label: "Weekend trades",
					value: String(ratio(weekends, size)),
					percent: true,
				},
				{ label: "Longest streak", value: `${longest} days` },
			],
			tone: "violet",
		});
	}
	const lifetime = details.lifetime;
	const lifetimeRealized = decimal(lifetime?.total_realized_pnl_usd);
	if (
		size &&
		lifetime &&
		lifetimeRealized &&
		details.baseline &&
		details.baseline.realized.length >= 1000
	) {
		const n = details.baseline.realized.length;
		slides.push({
			id: "rank",
			label: "Lifetime percentile",
			title: "You among the active wallets.",
			value: String(
				rank(details.baseline.realized, lifetimeRealized.toNumber()),
			),
			unit: "pct",
			description: `Share of ${n.toLocaleString("en-US")} sampled active Solana DEX wallets with lower or equal lifetime realized PnL.`,
			highlights: [
				{
					label: "Token count percentile",
					value: String(rank(details.baseline.tokens, lifetime.total_tokens)),
					percent: true,
				},
			],
			tone: "mint",
		});
	}
	if (size)
		slides.push({
			id: "archetype",
			label: "Trader archetype",
			title: sample ? "Sample trading archetype." : "Meet your archetype.",
			value: archetype,
			unit: "text",
			portrait: archetypeId,
			description: tagline,
			highlights: [
				{ label: "Counted swaps", value: String(size) },
				{ label: "Tokens tried", value: String(positions.length) },
				hold === null
					? {
							label: "Late-night trades",
							value: String(nightShare),
							percent: true,
						}
					: { label: "Median hold", value: showHold(hold) },
			],
			tone: "violet",
		});
	slides.push({
		id: "summary",
		label: sample ? "Recorded sample" : "The 2026 recap",
		title: sample ? "The sample recap." : "That's your wrap.",
		value: canShowPnl ? pnl.toString() : String(size),
		unit: canShowPnl ? "usd" : "count",
		portrait: size ? archetypeId : undefined,
		privacyValue: returnPct === null ? undefined : String(returnPct),
		description: canShowPnl
			? realizedOnly
				? "Matched realized PnL before network fees."
				: "Estimated net PnL before network fees."
			: "Counted swaps in the available data.",
		highlights: [
			{ label: "Tokens tried", value: String(positions.length) },
			...(canShowPnl ? [{ label: "Counted swaps", value: String(size) }] : []),
			...(size ? [{ label: "Archetype", value: archetype }] : []),
			...(lifetimeRealized
				? [
						{
							label: "CoinGecko lifetime realized PnL",
							value: lifetimeRealized.toString(),
							money: true,
						},
					]
				: []),
		],
		tone: pnl.lt(0) ? "pink" : "lime",
	});
	if (ledger.coverage?.lt(70))
		notes.push(
			"Less than 70% of sell volume has a matching cost basis in the available trades. Unmatched proceeds are omitted from PnL.",
		);
	if (ledger.unpriced > 0)
		notes.push(
			`${ledger.unpriced} open token positions could not be fully priced or verified.`,
		);
	if (sample)
		notes.push(
			"The sample covers recent trades in selected pools. It represents a subset of one anonymized wallet’s activity.",
		);
	if (size && archetypeId === "trencher" && partial)
		notes.push("The archetype reflects the available sample only.");
	return {
		label,
		source,
		sample,
		asOf: new Date(asOf).toISOString(),
		slides,
		notes,
		compare: {
			roi: returnPct,
			hold: partial ? null : hold,
			survival: partial ? null : survival,
			timing: partial ? null : (best?.multiple ?? null),
			tokens: partial ? null : positions.length,
		},
	};
}
