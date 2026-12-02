import { createHash, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import {
	blobStorageEnabled,
	compareAndWriteBlob,
	readBlob,
} from "./blob-storage";
import { redis } from "./redis";

type Limits = {
	month: string;
	starts: number;
	active: { id: string; until: number }[];
	windows: Record<string, { count: number; until: number }>;
};
type Permit =
	| { allowed: true; release: () => Promise<void> }
	| { allowed: false; retryAfter: number; message: string };

const hour = 3_600_000;
const maxStarts = 170;
const stateKey = "admission";
const redisScript = `
local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],3600) end
return n
`;
const noop = async () => {};

function limited(retryAfter: number, message: string): Permit {
	return { allowed: false, retryAfter, message };
}

async function releaseBlobSlot(id: string) {
	for (let attempt = 0; attempt < 5; attempt++) {
		const current = await readBlob<Limits>(stateKey);
		if (!current?.value.active.some((lease) => lease.id === id)) return;
		const active = current.value.active.filter((lease) => lease.id !== id);
		if (
			await compareAndWriteBlob(
				stateKey,
				{ ...current.value, active },
				current.etag,
			)
		)
			return;
		await setTimeout(30 * (attempt + 1));
	}
	// The stored lease also expires if a worker cannot release it.
}

export async function reserveReview(request: Request): Promise<Permit> {
	if (!redis && !blobStorageEnabled) return { allowed: true, release: noop };
	const ip =
		request.headers
			.get(process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for")
			?.split(",")[0]
			?.trim() || "unknown";
	const fingerprint = createHash("sha256")
		.update(ip)
		.digest("hex")
		.slice(0, 32);
	const hourlyMessage =
		"You’ve reached the hourly limit. Try again in an hour.";

	if (redis) {
		const count = await redis.eval<string[], number>(
			redisScript,
			[`solwrap:jobs:${fingerprint}`],
			[],
		);
		return count <= 8
			? { allowed: true, release: noop }
			: limited(3600, hourlyMessage);
	}

	const id = randomUUID();
	for (let attempt = 0; attempt < 5; attempt++) {
		const current = await readBlob<Limits>(stateKey);
		const now = Date.now();
		const month = new Date(now).toISOString().slice(0, 7);
		const starts = current?.value.month === month ? current.value.starts : 0;
		const active = (current?.value.active ?? []).filter(
			(lease) => lease.until > now,
		);
		const windows = Object.fromEntries(
			Object.entries(current?.value.windows ?? {}).filter(
				([, window]) => window.until > now,
			),
		);
		if (starts >= maxStarts) {
			const time = new Date(now);
			const nextMonth = Date.UTC(
				time.getUTCFullYear(),
				time.getUTCMonth() + 1,
				1,
			);
			return limited(
				Math.ceil((nextMonth - now) / 1000),
				"This month’s live review capacity has been reached. The recorded demo is still available.",
			);
		}
		const window = windows[fingerprint] ?? { count: 0, until: now + hour };
		if (window.count >= 8)
			return limited(Math.ceil((window.until - now) / 1000), hourlyMessage);
		if (active.length >= 2)
			return limited(15, "Live reviews are busy. Try again in a few seconds.");
		windows[fingerprint] = { ...window, count: window.count + 1 };
		const next: Limits = {
			month,
			starts: starts + 1,
			active: [...active, { id, until: now + 140_000 }],
			windows,
		};
		if (await compareAndWriteBlob(stateKey, next, current?.etag))
			return { allowed: true, release: () => releaseBlobSlot(id) };
		await setTimeout(30 * (attempt + 1));
	}
	return limited(15, "Live reviews are busy. Try again in a few seconds.");
}
