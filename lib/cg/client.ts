import { createHash } from "node:crypto";
import type { z } from "zod";
import { redis } from "../redis";

const base = "https://pro-api.coingecko.com/api/v3";

export class CoinGeckoError extends Error {
	constructor(
		public readonly status: number,
		public readonly kind: "config" | "plan" | "request" | "schema" | "budget",
		public readonly providerCode?: number,
		public readonly retryAfter?: number,
	) {
		super(
			`CoinGecko ${kind} error (${status}${providerCode ? ` / ${providerCode}` : ""})`,
		);
	}
}

const limitScript = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],0,now-60000)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[1]) then
  local oldest=redis.call('ZRANGE',KEYS[1],0,0,'WITHSCORES')
  return math.max(1,60000-now+tonumber(oldest[2]))
end
redis.call('ZADD',KEYS[1],now,ARGV[2])
redis.call('PEXPIRE',KEYS[1],61000)
redis.call('INCR',KEYS[2])
redis.call('EXPIRE',KEYS[2],7776000)
return 0
`;

let localRequests: number[] = [];
async function acquire(signal: AbortSignal) {
	// Hosted reviews without Redis are limited to two concurrent jobs.
	const ceiling = process.env.VERCEL && !redis ? 140 : 400;
	const rpm = Math.max(
		1,
		Math.min(ceiling, Math.floor(Number(process.env.CG_RPM_LIMIT) || ceiling)),
	);
	while (!signal.aborted) {
		const now = Date.now();
		if (redis) {
			const day = new Date(now).toISOString().slice(0, 10);
			const wait = await redis.eval<[number, string], number>(
				limitScript,
				["cg:rate", `credits:${day}`],
				[rpm, crypto.randomUUID()],
			);
			if (wait === 0) return;
			await pause(wait, signal);
		} else {
			localRequests = localRequests.filter((ts) => ts > now - 60_000);
			if (localRequests.length < rpm) {
				localRequests.push(now);
				return;
			}
			await pause(60_000 - (now - localRequests[0]), signal);
		}
	}
	signal.throwIfAborted();
}

async function pause(ms: number, signal: AbortSignal) {
	const { setTimeout } = await import("node:timers/promises");
	await setTimeout(ms, undefined, { signal });
}

type Params = Record<string, string | number | boolean | undefined>;
export type Call = {
	endpoint: string;
	status: number;
	ms: number;
	cached?: boolean;
	retryAfter?: string;
	rateLimitRemaining?: string;
};
type Options = {
	endpoint: string;
	cacheSeconds?: number;
	budget?: { remaining: number };
};

export function createClient(
	config: {
		signal?: AbortSignal;
		observe?: (call: Call) => void;
		maxAttempts?: number;
	} = {},
) {
	async function get<T>(
		path: string,
		schema: z.ZodType<T>,
		params: Params,
		options: Options,
	): Promise<T> {
		const key = process.env.COINGECKO_API_KEY?.trim();
		if (!key) throw new CoinGeckoError(503, "config");
		const url = new URL(base + path);
		for (const [k, value] of Object.entries(params))
			if (value !== undefined) url.searchParams.set(k, String(value));
		const cacheKey = `cg:response:${createHash("sha256")
			.update(url.pathname + url.search)
			.digest("hex")}`;
		const cache = options.cacheSeconds && redis ? redis : null;
		const cached = await cache?.get<unknown>(cacheKey);
		if (cached != null) {
			const parsed = schema.safeParse(cached);
			if (parsed.success) {
				config.observe?.({
					endpoint: options.endpoint,
					status: 200,
					ms: 0,
					cached: true,
				});
				return parsed.data;
			}
		}

		const deadline = config.signal ?? AbortSignal.timeout(45_000);
		const maxAttempts = config.maxAttempts ?? 5;
		for (let attempt = 0; attempt < maxAttempts; attempt++) {
			if (options.budget && options.budget.remaining <= 0)
				throw new CoinGeckoError(429, "budget");
			if (options.budget) options.budget.remaining--;
			await acquire(deadline);
			const started = Date.now();
			let error: CoinGeckoError;
			try {
				const response = await fetch(url, {
					headers: { "x-cg-pro-api-key": key, accept: "application/json" },
					signal: AbortSignal.any([deadline, AbortSignal.timeout(10_000)]),
					cache: "no-store",
					redirect: "error",
				});
				config.observe?.({
					endpoint: options.endpoint,
					status: response.status,
					ms: Date.now() - started,
					retryAfter: response.headers.get("retry-after") ?? undefined,
					rateLimitRemaining:
						response.headers.get("x-ratelimit-remaining") ?? undefined,
				});
				const body = await response.json().catch(() => undefined);
				if (response.ok) {
					const parsed = schema.safeParse(body);
					if (!parsed.success) throw new CoinGeckoError(502, "schema");
					if (cache && options.cacheSeconds)
						await cache.set(cacheKey, body, { ex: options.cacheSeconds });
					return parsed.data;
				}
				const code =
					Number(body?.status?.error_code ?? body?.code) || undefined;
				const kind =
					code === 10005
						? "plan"
						: [10002, 10010, 10011].includes(code ?? 0) ||
								response.status === 401
							? "config"
							: "request";
				const retryHeader = response.headers.get("retry-after");
				const retryAfter = retryHeader
					? /^\d+$/.test(retryHeader)
						? Number(retryHeader) * 1_000
						: Date.parse(retryHeader) - Date.now()
					: undefined;
				error = new CoinGeckoError(response.status, kind, code, retryAfter);
			} catch (failure) {
				if (failure instanceof CoinGeckoError) throw failure;
				deadline.throwIfAborted();
				config.observe?.({
					endpoint: options.endpoint,
					status: 408,
					ms: Date.now() - started,
				});
				error = new CoinGeckoError(408, "request");
			}
			if (
				error.kind !== "request" ||
				(error.status !== 429 && error.status !== 408 && error.status < 500) ||
				attempt + 1 === maxAttempts
			)
				throw error;
			await pause(
				Math.max(
					error.retryAfter || 0,
					400 * 2 ** attempt + Math.random() * 200,
				),
				deadline,
			);
		}
		throw new CoinGeckoError(503, "request");
	}
	return { get };
}
export type Client = ReturnType<typeof createClient>;
