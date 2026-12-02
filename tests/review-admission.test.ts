import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({
	value: undefined as unknown,
	revision: 0,
}));
vi.mock("../lib/blob-storage", () => ({
	blobStorageEnabled: true,
	readBlob: async () =>
		storage.revision
			? {
					value: structuredClone(storage.value),
					etag: String(storage.revision),
				}
			: null,
	compareAndWriteBlob: async (_key: string, value: unknown, etag?: string) => {
		const expected = storage.revision ? String(storage.revision) : undefined;
		if (etag !== expected) return false;
		storage.value = structuredClone(value);
		storage.revision++;
		return true;
	},
}));
vi.mock("../lib/redis", () => ({ redis: null }));

import { reserveReview } from "../lib/review-admission";

const request = (ip: string) =>
	new Request("https://solwrap.example/api/wraps", {
		headers: { "x-forwarded-for": ip, "x-vercel-forwarded-for": ip },
	});

describe("Blob-backed review admission", () => {
	beforeEach(() => {
		storage.value = undefined;
		storage.revision = 0;
	});

	it("enforces the shared concurrency limit even when reservations race", async () => {
		const contenders = await Promise.all(
			Array.from({ length: 5 }, (_, i) =>
				reserveReview(request(`192.0.2.${i + 1}`)),
			),
		);
		const allowed = contenders.filter((permit) => permit.allowed);
		expect(allowed).toHaveLength(2);
		expect(contenders.filter((permit) => !permit.allowed)).toHaveLength(3);
		await allowed[0].release();
		expect((await reserveReview(request("192.0.2.6"))).allowed).toBe(true);
	});

	it("counts completed reviews against the same hourly client limit", async () => {
		const client = request("192.0.2.1");
		for (let i = 0; i < 8; i++) {
			const permit = await reserveReview(client);
			if (!permit.allowed)
				throw new Error("A review was rejected before the hourly limit.");
			await permit.release();
		}
		expect(await reserveReview(client)).toMatchObject({ allowed: false });
		expect((await reserveReview(request("192.0.2.2"))).allowed).toBe(true);
	});
});
