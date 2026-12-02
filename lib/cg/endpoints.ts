import type { Client } from "./client";
import * as s from "./schemas";

const chain = "/onchain/networks/solana";
const enc = encodeURIComponent;
const batch = (addresses: string[]) => addresses.map(enc).join(",");

export function endpoints(client: Client) {
	return {
		key: () => client.get("/key", s.keySchema, {}, { endpoint: "/key" }),
		trades: (
			wallet: string,
			input: { from?: string; to?: string; cursor?: string; per_page?: number },
			budget?: { remaining: number },
			cacheSeconds = 0,
		) =>
			client.get(
				`${chain}/wallets/${enc(wallet)}/trades`,
				s.tradesSchema,
				{ per_page: 300, ...input },
				{
					endpoint: "/onchain/networks/solana/wallets/{address}/trades",
					budget,
					cacheSeconds,
				},
			),
		pnl: async (wallet: string, per_page = 300) =>
			(
				await client.get(
					`/onchain/wallets/${enc(wallet)}/pnl`,
					s.pnlSchema,
					{ networks: "solana", per_page, sort: "realized_pnl_usd_desc" },
					{ endpoint: "/onchain/wallets/{address}/pnl", cacheSeconds: 300 },
				)
			).data.attributes,
		balances: async (wallet: string, page = 1) =>
			(
				await client.get(
					`/onchain/wallets/${enc(wallet)}/balances`,
					s.balancesSchema,
					{ networks: "solana", per_page: 100, page, sort: "value_usd_desc" },
					{
						endpoint: "/onchain/wallets/{address}/balances",
						cacheSeconds: 300,
					},
				)
			).data.attributes,
		tokens: (addresses: string[]) =>
			client.get(
				`${chain}/tokens/multi/${batch(addresses)}`,
				s.tokensSchema,
				{ include: "top_pools", include_inactive_source: true },
				{
					endpoint: "/onchain/networks/solana/tokens/multi/{addresses}",
					cacheSeconds: 900,
				},
			),
		prices: async (addresses: string[]) =>
			(
				await client.get(
					`/onchain/simple/networks/solana/token_price/${batch(addresses)}`,
					s.pricesSchema,
					{
						include_total_reserve_in_usd: true,
						include_24hr_vol: true,
						include_inactive_source: true,
					},
					{
						endpoint: "/onchain/simple/networks/solana/token_price/{addresses}",
						cacheSeconds: 300,
					},
				)
			).data.attributes,
		info: async (address: string) =>
			(
				await client.get(
					`${chain}/tokens/${enc(address)}/info`,
					s.tokenInfoSchema,
					{},
					{
						endpoint: "/onchain/networks/solana/tokens/{address}/info",
						cacheSeconds: 86400,
					},
				)
			).data.attributes,
		ohlcv: async (address: string, before: number, poolToken?: string) =>
			(
				await client.get(
					`${chain}/${poolToken ? "pools" : "tokens"}/${enc(address)}/ohlcv/day`,
					s.ohlcvSchema,
					{
						before_timestamp: before,
						currency: "usd",
						limit: 180,
						token: poolToken,
						include_inactive_source: poolToken ? undefined : true,
					},
					{
						endpoint: `/onchain/networks/solana/${poolToken ? "pools" : "tokens"}/{address}/ohlcv/day`,
						cacheSeconds: 1800,
					},
				)
			).data.attributes.ohlcv_list,
		market: (id: "solana" | "bitcoin", from: number, to: number) =>
			client.get(
				`/coins/${id}/market_chart/range`,
				s.marketSchema,
				{ vs_currency: "usd", interval: "daily", from, to },
				{ endpoint: "/coins/{id}/market_chart/range", cacheSeconds: 3600 },
			),
		dexes: (page = 1) =>
			client.get(
				`${chain}/dexes`,
				s.dexSchema,
				{ page },
				{ endpoint: "/onchain/networks/solana/dexes", cacheSeconds: 86400 },
			),
		categories: () =>
			client.get(
				"/onchain/categories",
				s.categoriesSchema,
				{},
				{ endpoint: "/onchain/categories", cacheSeconds: 86400 },
			),
		pools: (page: number) =>
			client.get(
				`${chain}/pools`,
				s.poolsSchema,
				{ page, sort: "h24_volume_usd_desc" },
				{ endpoint: "/onchain/networks/solana/pools", cacheSeconds: 600 },
			),
		poolTrades: (address: string) =>
			client.get(
				`${chain}/pools/${enc(address)}/trades`,
				s.poolTradesSchema,
				{},
				{
					endpoint: "/onchain/networks/solana/pools/{address}/trades",
					cacheSeconds: 120,
				},
			),
	};
}
