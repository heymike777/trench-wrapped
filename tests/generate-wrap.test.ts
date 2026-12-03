import { afterEach, expect, it, vi } from "vitest";
import { generateWrap } from "../lib/live";
import { baseAssets } from "../lib/ledger/accounting";
import { tradingCalendar } from "../lib/trading-calendar";

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

it("builds a wallet story using the time-windowed CoinGecko contract", async () => {
	vi.setSystemTime(new Date("2026-01-03T00:00:00Z"));
	vi.stubEnv("COINGECKO_API_KEY", "unit-test-key");
	const wallet = "11111111111111111111111111111111";
	const mint = "TestMint";
	const swap = (
		id: string,
		from: string,
		to: string,
		out: string,
		incoming: string,
		fromUsd: string,
		toUsd: string,
		volume: string,
	) => ({
		id,
		attributes: {
			block_timestamp: `2026-01-02T00:00:0${id}Z`,
			tx_hash: `transaction-${id}`,
			pool_dex: "venue",
			from_token_address: from,
			to_token_address: to,
			from_token_amount: out,
			to_token_amount: incoming,
			price_from_in_usd: fromUsd,
			price_to_in_usd: toUsd,
			volume_in_usd: volume,
		},
	});
	const result = (attributes: Record<string, unknown>) => ({
		data: { attributes },
	});
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: URL, init: RequestInit) => {
			expect(url.origin).toBe("https://pro-api.coingecko.com");
			expect(new Headers(init.headers).get("x-cg-pro-api-key")).toBe(
				"unit-test-key",
			);
			if (url.pathname.endsWith("/trades")) {
				expect(url.searchParams.get("per_page")).toBe("300");
				expect(url.searchParams.get("from")).toBe("1767225600");
				return Response.json({
					data: [
						swap("1", baseAssets.USDC, mint, "100", "10", "1", "10", "100"),
						swap("2", mint, baseAssets.USDC, "6", "90", "15", "1", "90"),
					],
					meta: { next_cursor: null },
				});
			}
			if (url.pathname.endsWith("/pnl"))
				return Response.json(
					result({
						total_tokens: 1,
						total_realized_pnl_usd: "30",
						token_stats: [],
					}),
				);
			if (url.pathname.endsWith("/balances"))
				return Response.json(
					result({
						total_holdings: 1,
						balances: [
							{
								address: mint,
								symbol: "MARK",
								decimals: 0,
								balance: "4",
								price_usd: "14",
							},
						],
					}),
				);
			return Response.json(
				{ error: "Optional endpoint unavailable" },
				{ status: 404 },
			);
		}),
	);
	const progress = vi.fn(async () => {});
	const wrap = await generateWrap("test", wallet, "UTC", progress);
	expect(wrap.slides.find((slide) => slide.id === "pnl")?.value).toBe("46");
	const calendar = wrap.slides.find(
		(slide) => slide.id === "calendar",
	)?.calendar;
	if (!calendar) throw new Error("Missing trading calendar");
	expect(calendar.days).toHaveLength(365);
	expect(calendar.days.slice(0, 3)).toEqual([0, 2, null]);
	const chart = tradingCalendar(calendar, wrap.asOf);
	expect(chart.weeks).toHaveLength(53);
	expect(chart.halves[1][0].month).toBe("Jul");
	expect(chart.cells[2]).toMatchObject({ date: "2026-01-03", state: "future" });
	expect(wrap.compare.roi).toBe(46);
	expect(
		wrap.notes.some((note) => note.includes("within the stated tolerance")),
	).toBe(true);
	expect(
		wrap.calls.some(
			(item) => item.endpoint.endsWith("/trades") && item.requests === 1,
		),
	).toBe(true);
	expect(progress).toHaveBeenCalledWith(expect.any(String), 1);
});
