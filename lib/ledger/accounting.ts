import Decimal from "decimal.js";
import type { Balance, Trade } from "../cg/schemas";

export const D = Decimal.clone({ precision: 48, toExpNeg: -36, toExpPos: 36 });
export const zero = () => new D(0);
export const decimal = (value: string | number | null | undefined) =>
	value == null ? null : new D(value);

export const baseAssets = {
	SOL: "So11111111111111111111111111111111111111112",
	USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
	USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
	PYUSD: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
	USD1: "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB",
	USDS: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
	JitoSOL: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
	mSOL: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
	bSOL: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1",
} as const;

const base = new Set<string>(Object.values(baseAssets));
type Leg = {
	side: "buy" | "sell";
	address: string;
	ts: number;
	qty: Decimal;
	usd: Decimal;
	pool?: string;
};

export function normalize(raw: Trade[]) {
	const byId = new Map(
		raw
			.filter((row) => row.attributes.is_anomalous !== true)
			.map((row) => [row.id, row]),
	);
	return [...byId.values()]
		.sort(
			(a, b) =>
				Date.parse(a.attributes.block_timestamp) -
					Date.parse(b.attributes.block_timestamp) ||
				(a.attributes.block_number ?? 0) - (b.attributes.block_number ?? 0) ||
				a.id.localeCompare(b.id),
		)
		.map(({ attributes: row }) => {
			const ts = Date.parse(row.block_timestamp);
			const volume = decimal(row.volume_in_usd);
			const legs: Leg[] = [];
			function leg(
				side: Leg["side"],
				address: string,
				units: string | number,
				price: string | number | null | undefined,
			) {
				if (
					base.has(address) ||
					row.from_token_address === row.to_token_address
				)
					return;
				const qty = new D(units);
				const unit = decimal(price);
				const usd = unit?.gt(0) ? unit.mul(qty) : volume;
				if (qty.gt(0) && usd?.gt(0))
					legs.push({
						side,
						address,
						ts,
						qty,
						usd,
						pool: row.pool_address ?? undefined,
					});
			}
			leg(
				"sell",
				row.from_token_address,
				row.from_token_amount,
				row.price_from_in_usd,
			);
			leg(
				"buy",
				row.to_token_address,
				row.to_token_amount,
				row.price_to_in_usd,
			);
			return {
				ts,
				volume: volume?.gte(0) ? volume : null,
				dex: row.pool_dex ?? "unknown",
				legs,
			};
		});
}
export type Swap = ReturnType<typeof normalize>[number];

export type Position = {
	address: string;
	qty: Decimal;
	cost: Decimal;
	buy: Decimal;
	sell: Decimal;
	sold: Decimal;
	matched: Decimal;
	realized: Decimal;
	unrealized: Decimal | null;
	held: Decimal;
	firstBuy?: Leg;
	lastSell?: Leg;
	buys: Leg[];
	sells: Leg[];
};

export function account(
	swaps: Swap[],
	balances?: Balance[],
	holdingsComplete = false,
) {
	const positions = new Map<string, Position>();
	const series = new Map<string, Decimal>();
	let realized = zero();
	for (const swap of swaps) {
		for (const leg of swap.legs) {
			let position = positions.get(leg.address);
			if (!position) {
				position = {
					address: leg.address,
					qty: zero(),
					cost: zero(),
					buy: zero(),
					sell: zero(),
					sold: zero(),
					matched: zero(),
					realized: zero(),
					unrealized: null,
					held: zero(),
					buys: [],
					sells: [],
				};
				positions.set(leg.address, position);
			}
			if (leg.side === "buy") {
				position.firstBuy ??= leg;
				position.buys.push(leg);
				position.qty = position.qty.plus(leg.qty);
				position.cost = position.cost.plus(leg.usd);
				position.buy = position.buy.plus(leg.usd);
				continue;
			}
			position.lastSell = leg;
			position.sells.push(leg);
			position.sold = position.sold.plus(leg.qty);
			position.sell = position.sell.plus(leg.usd);
			if (position.qty.isZero()) continue;
			const matched = D.min(leg.qty, position.qty);
			const proceeds = leg.usd.mul(matched).div(leg.qty);
			const cost = matched.equals(position.qty)
				? position.cost
				: position.cost.mul(matched).div(position.qty);
			position.qty = position.qty.minus(matched);
			position.cost = position.cost.minus(cost);
			position.matched = position.matched.plus(proceeds);
			const pnl = proceeds.minus(cost);
			position.realized = position.realized.plus(pnl);
			realized = realized.plus(pnl);
			series.set(new Date(leg.ts).toISOString().slice(0, 10), realized);
		}
	}

	const byAddress = new Map(balances?.map((row) => [row.address, row]));
	let unrealized = zero();
	let unpriced = 0;
	let buy = zero();
	let sell = zero();
	let matched = zero();
	for (const row of positions.values()) {
		buy = buy.plus(row.buy);
		sell = sell.plus(row.sell);
		matched = matched.plus(row.matched);
		if (row.qty.isZero()) {
			row.unrealized = zero();
			continue;
		}
		const balance = byAddress.get(row.address);
		const qty = balance
			? (decimal(balance.balance) ??
				decimal(balance.balance_raw)?.div(new D(10).pow(balance.decimals)))
			: holdingsComplete
				? zero()
				: null;
		const price =
			decimal(balance?.price_usd) ??
			(qty?.gt(0) ? decimal(balance?.value_usd)?.div(qty) : null);
		if (qty?.isZero() && holdingsComplete) {
			row.unrealized = zero();
			continue;
		}
		if (!qty || qty.isNegative() || !price || price.isNegative()) {
			unpriced++;
			continue;
		}
		row.held = D.min(qty, row.qty);
		row.unrealized = price.minus(row.cost.div(row.qty)).mul(row.held);
		unrealized = unrealized.plus(row.unrealized);
	}

	const net = realized.plus(unrealized);
	return {
		positions,
		realized,
		unrealized,
		net,
		buy,
		sell,
		matched,
		unpriced,
		roi: buy.gt(0) ? net.div(buy).mul(100) : null,
		coverage: sell.gt(0) ? matched.div(sell).mul(100) : null,
		series: [...series].map(([day, value]) => ({
			day,
			value: value.toString(),
		})),
	};
}
