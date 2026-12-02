import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@/lib/cg/client";
import { endpoints } from "@/lib/cg/endpoints";
import { redis } from "@/lib/redis";

const hash = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
	const key = process.env.ADMIN_TOKEN?.trim();
	const headers = { "Cache-Control": "no-store" };
	if (
		!key ||
		!timingSafeEqual(
			hash(`Bearer ${key}`),
			hash(request.headers.get("authorization") ?? ""),
		)
	)
		return Response.json({ error: "Not found" }, { status: 404, headers });
	const result = await endpoints(createClient({ maxAttempts: 1 }))
		.key()
		.catch(() => null);
	const date = new Date().toISOString().slice(0, 10);
	const attempts = await redis?.get<number>(`credits:${date}`);
	const take = (key: string) => result?.[key] ?? null;
	return Response.json(
		{
			date,
			attempts: attempts ?? null,
			plan: take("plan"),
			rateLimit: take("rate_limit_request_per_minute"),
			remainingCredits: take("current_remaining_monthly_calls"),
		},
		{ headers },
	);
}
