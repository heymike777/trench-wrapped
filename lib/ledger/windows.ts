import { CoinGeckoError } from "../cg/client";
import type { endpoints } from "../cg/endpoints";
import type { Trade } from "../cg/schemas";

export const DAY = 86_400_000;
export const YEAR = 2026;
export const START = Date.UTC(YEAR, 0, 1);
export const END = Date.UTC(YEAR + 1, 0, 1);

export type Window = { from: number; to: number };
export function windows(asOf = Date.now()) {
	const result: Window[] = [];
	const bound = Math.min(asOf, END);
	for (let from = START; from < bound; from += 29 * DAY)
		result.push({ from, to: Math.min(from + 29 * DAY, bound) });
	return result.reverse();
}

export async function collectTrades(
	api: ReturnType<typeof endpoints>,
	wallet: string,
	asOf: number,
	progress?: (
		received: number,
		completed: number,
		total: number,
	) => Promise<void>,
) {
	const work = windows(asOf);
	const completed = new Set<number>();
	const trades = new Map<string, Trade>();
	const budget = { remaining: 220 };
	let index = 0;
	let restriction: CoinGeckoError | undefined;

	async function run() {
		while (index < work.length && budget.remaining > 0 && !restriction) {
			const window = work[index++];
			for (let attempt = 0; attempt < 2; attempt++) {
				let cursor: string | undefined;
				const seen = new Set<string>();
				const rows = new Map<string, Trade>();
				try {
					do {
						if (cursor) {
							if (seen.has(cursor)) throw new CoinGeckoError(400, "request");
							seen.add(cursor);
						}
						const result = await api.trades(
							wallet,
							{
								from: String(Math.floor(window.from / 1000)),
								to: String(Math.floor(window.to / 1000)),
								cursor,
							},
							budget,
							window.to < asOf - DAY ? 86400 : 600,
						);
						for (const trade of result.data) {
							const ts = Date.parse(trade.attributes.block_timestamp);
							if (ts >= window.from && ts < window.to)
								rows.set(trade.id, trade);
						}
						cursor = result.meta.next_cursor ?? undefined;
					} while (cursor);
					completed.add(window.from);
					for (const [id, trade] of rows) trades.set(id, trade);
					break;
				} catch (error) {
					if (
						error instanceof CoinGeckoError &&
						(error.kind === "plan" || error.kind === "config")
					)
						restriction = error;
					if (
						!(
							error instanceof CoinGeckoError &&
							error.status === 400 &&
							cursor &&
							attempt === 0
						)
					)
						break;
				}
			}
			await progress?.(trades.size, completed.size, work.length);
		}
	}
	await Promise.all(Array.from({ length: Math.min(work.length, 6) }, run));
	if (restriction) throw restriction;
	if (work.length && !completed.size) throw new CoinGeckoError(503, "request");
	return {
		trades: Array.from(trades.values()),
		covered: [...work].reverse().filter((window) => completed.has(window.from)),
		missing: [...work]
			.reverse()
			.filter((window) => !completed.has(window.from)),
	};
}
