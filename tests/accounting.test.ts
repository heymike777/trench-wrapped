import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { CoinGeckoError } from "../lib/cg/client";
import type { endpoints } from "../lib/cg/endpoints";
import type { Trade } from "../lib/cg/schemas";
import { account, baseAssets, normalize } from "../lib/ledger/accounting";
import { makeStory } from "../lib/ledger/features";
import { collectTrades, DAY, END, START, windows } from "../lib/ledger/windows";
import { tradingCalendar } from "../lib/trading-calendar";

const token = "test-token";
const row = (
	id: string,
	side: "buy" | "sell",
	qty: number,
	price: number,
	time: number,
	anomalous = false,
): Trade => ({
	id,
	attributes: {
		tx_hash: id,
		block_timestamp: new Date(START + time * 1_000).toISOString(),
		from_token_address: side === "buy" ? baseAssets.USDC : token,
		to_token_address: side === "buy" ? token : baseAssets.USDC,
		from_token_amount: String(side === "buy" ? qty * price : qty),
		to_token_amount: String(side === "buy" ? qty : qty * price),
		price_from_in_usd: String(side === "buy" ? 1 : price),
		price_to_in_usd: String(side === "buy" ? price : 1),
		volume_in_usd: String(qty * price),
		is_anomalous: anomalous,
	},
});

describe("trade windows", () => {
	it("covers the UTC year with 29-day windows in reverse order", () => {
		const work = windows(END + 3 * DAY).reverse();
		expect(work).toHaveLength(13);
		expect(work[0].from).toBe(START);
		expect(work.at(-1)?.to).toBe(END);
		for (const [index, window] of work.entries()) {
			expect(window.to - window.from).toBeLessThanOrEqual(29 * DAY);
			if (index > 0) expect(window.from).toBe(work[index - 1].to);
		}
		expect(windows(START)).toEqual([]);
	});

	it("restarts once on an expired cursor and deduplicates boundary rows", async () => {
		const swap = row("confirmed", "buy", 5, 1, 0);
		const trades = vi
			.fn()
			.mockResolvedValueOnce({
				data: [row("discarded", "buy", 2, 1, 1)],
				meta: { next_cursor: "old" },
			})
			.mockRejectedValueOnce(new CoinGeckoError(400, "request"))
			.mockResolvedValueOnce({
				data: [swap, swap],
				meta: { next_cursor: "new" },
			})
			.mockResolvedValueOnce({
				data: [swap, row("out", "buy", 1, 1, 60)],
				meta: { next_cursor: null },
			});
		const output = await collectTrades(
			{ trades } as unknown as ReturnType<typeof endpoints>,
			"wallet",
			START + 60_000,
		);
		expect(output.trades.map((trade) => trade.id)).toEqual(["confirmed"]);
		expect(output.missing).toHaveLength(0);
		expect(trades).toHaveBeenCalledTimes(4);
	});
});

describe("moving-average accounting", () => {
	it("uses a proportional basis, caps a sell to inventory, and excludes unmatched proceeds", () => {
		const trades = [
			row("a", "buy", 4, 2, 1),
			row("b", "buy", 6, 4, 2),
			row("c", "sell", 15, 5, 3),
		];
		const result = account(normalize(trades), [], true);
		expect(result.realized.toString()).toBe("18");
		expect(result.matched.toString()).toBe("50");
		expect(result.sell.toString()).toBe("75");
		expect(result.coverage?.toFixed(2)).toBe("66.67");
		expect(result.positions.get(token)?.qty.toString()).toBe("0");
		expect(result.positions.get(token)?.cost.toString()).toBe("0");
	});

	it("marks the smaller of remaining inventory and indexed holdings", () => {
		const result = account(
			normalize([row("buy", "buy", 10, 4, 1)]),
			[{ address: token, decimals: 2, balance_raw: "600", price_usd: "5" }],
			true,
		);
		expect(result.unrealized.toString()).toBe("6");
		expect(result.net.toString()).toBe("6");
		expect(result.roi?.toString()).toBe("15");
	});

	it("has stable same-timestamp ordering, excludes anomalous rows, and never creates negative inventory", () => {
		fc.assert(
			fc.property(
				fc.array(
					fc.tuple(
						fc.boolean(),
						fc.integer({ min: 1, max: 1_000 }),
						fc.integer({ min: 1, max: 1_000 }),
					),
					{ minLength: 1, maxLength: 80 },
				),
				(inputs) => {
					const trades = inputs.map(([buy, qty, price], index) =>
						row(
							String(index),
							buy ? "buy" : "sell",
							qty,
							price,
							Math.floor(index / 3),
						),
					);
					const once = account(normalize(trades));
					const repeated = account(
						normalize(
							[...trades, ...trades]
								.reverse()
								.concat(row("bad", "sell", 50, 900, 2, true)),
						),
					);
					expect(repeated.realized.toString()).toBe(once.realized.toString());
					expect(repeated.positions.get(token)?.qty.gte(0)).toBe(true);
					expect(repeated.positions.get(token)?.cost.gte(0)).toBe(true);
				},
			),
		);
	});
});

describe("available story metrics", () => {
	const input = {
		source: "coingecko" as const,
		label: "Test",
		asOf: START + DAY,
		notes: [],
		swaps: normalize([
			row("buy", "buy", 7, 4, 1),
			row("sell", "sell", 5, 6, 2),
		]),
	};

	it("shows matched realized performance when the open inventory could not be priced", () => {
		const story = makeStory(input);
		const pnl = story.slides.find((slide) => slide.id === "pnl");
		expect(pnl?.label).toBe("Matched realized PnL");
		expect(pnl?.value).toBe("10");
		expect(story.compare.roi).toBeNull();
	});

	it("explains an empty wallet and omits unavailable metrics", () => {
		const story = makeStory({ ...input, swaps: [] });
		expect(story.slides.map((slide) => slide.id)).toEqual(["intro", "summary"]);
		expect(story.slides[0].description).toMatch(/no counted swaps/);
	});

	it("preserves missing days separately from zero activity and observed swaps", () => {
		const story = makeStory({
			...input,
			asOf: START + 3 * DAY,
			partial: true,
			covered: [
				{ from: START, to: START + DAY },
				{ from: START + 2 * DAY, to: START + 3 * DAY },
			],
		});
		const calendar = story.slides.find(
			(slide) => slide.id === "calendar",
		)?.calendar;
		if (!calendar) throw new Error("Missing trading calendar");
		const cells = tradingCalendar(calendar, story.asOf).cells;
		expect(cells.slice(0, 4).map(({ count, state }) => [count, state])).toEqual(
			[
				[2, "covered"],
				[null, "missing"],
				[0, "covered"],
				[null, "future"],
			],
		);
	});
});
