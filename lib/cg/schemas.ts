import { z } from "zod";

export const numeric = z.union([
	z
		.string()
		.regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,4})?$/i)
		.max(128),
	z.number().finite(),
]);
const amount = numeric.nullish();
const attrs = <T extends z.ZodType>(attributes: T) =>
	z.looseObject({ attributes });
const item = <T extends z.ZodType>(attributes: T) =>
	z.looseObject({ id: z.string(), attributes });
const list = <T extends z.ZodType>(attributes: T) =>
	z.looseObject({ data: z.array(item(attributes)) });
const resource = <T extends z.ZodType>(attributes: T) =>
	z.looseObject({ data: attrs(attributes) });

const tradeAttrs = z.looseObject({
	block_timestamp: z
		.string()
		.refine((value) => Number.isFinite(Date.parse(value))),
	block_number: z.number().int().optional(),
	tx_hash: z.string(),
	tx_from_address: z.string().optional(),
	kind: z.string().optional(),
	pool_address: z.string().nullish(),
	pool_dex: z.string().nullish(),
	from_token_address: z.string(),
	to_token_address: z.string(),
	from_token_amount: numeric,
	to_token_amount: numeric,
	price_from_in_usd: amount,
	price_to_in_usd: amount,
	volume_in_usd: amount,
	is_anomalous: z.boolean().optional(),
});

export const poolTradesSchema = list(tradeAttrs);
export const tradesSchema = poolTradesSchema.extend({
	meta: z.looseObject({ next_cursor: z.string().nullable() }),
});
export type Trade = z.infer<typeof tradesSchema>["data"][number];

export const pnlSchema = resource(
	z.looseObject({
		total_tokens: z.number().int().nonnegative(),
		total_realized_pnl_usd: amount,
		total_unrealized_pnl_usd: amount,
		token_stats: z.array(
			z.looseObject({
				address: z.string(),
				symbol: z.string().nullish(),
				total_buy_usd: amount,
				total_sell_usd: amount,
			}),
		),
	}),
);
export type Lifetime = z.infer<typeof pnlSchema>["data"]["attributes"];

const balance = z.looseObject({
	address: z.string(),
	symbol: z.string().nullish(),
	decimals: z.number().int().min(0).max(255),
	balance: amount,
	balance_raw: amount,
	price_usd: amount,
	value_usd: amount,
	token_type: z.string().optional(),
});
export const balancesSchema = resource(
	z.looseObject({
		total_holdings: z.number().int().nonnegative(),
		total_value_usd: amount,
		balances: z.array(balance),
	}),
);
export type Balance = z.infer<typeof balance>;

export const tokenSchema = z.looseObject({
	address: z.string(),
	name: z.string().nullish(),
	symbol: z.string().nullish(),
	image_url: z.string().nullish(),
	launchpad_details: z.record(z.string(), z.unknown()).nullish(),
	total_reserve_in_usd: amount,
	last_trade_timestamp: z.union([z.number(), z.string()]).nullish(),
	price_usd: amount,
	categories: z.array(z.string()).nullish(),
	gt_category_ids: z.array(z.string()).nullish(),
});
export type Token = z.infer<typeof tokenSchema>;
export const tokensSchema = list(tokenSchema).extend({
	included: z
		.array(
			z.looseObject({
				id: z.string(),
				attributes: z.looseObject({
					address: z.string().optional(),
					pool_created_at: z.string().nullish(),
				}),
			}),
		)
		.optional(),
});
export const tokenInfoSchema = resource(tokenSchema);
export const pricesSchema = resource(
	z.looseObject({
		token_prices: z.record(z.string(), amount),
		total_reserve_in_usd: z.record(z.string(), amount).optional(),
		last_trade_timestamp: z
			.record(z.string(), z.union([z.number(), z.string()]).nullable())
			.optional(),
	}),
);
export const ohlcvSchema = resource(
	z.looseObject({
		ohlcv_list: z.array(
			z.tuple([
				z.number(),
				z.number(),
				z.number(),
				z.number(),
				z.number(),
				z.number(),
			]),
		),
	}),
);
export const marketSchema = z.looseObject({
	prices: z.array(z.tuple([z.number(), z.number()])),
});
export const dexSchema = list(z.looseObject({ name: z.string() }));
export const categoriesSchema = dexSchema;
export const poolsSchema = list(z.looseObject({ address: z.string() }));
export const keySchema = z.record(z.string(), z.unknown());
