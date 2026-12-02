import { blobStorageEnabled, readBlob, writeBlob } from "./blob-storage";
import { redis } from "./redis";

export type Baseline = {
	asOf: string;
	realized: number[];
	tokens: number[];
	pools: number;
};
const baselineKey = "solwrap:baseline:current";

export async function loadBaseline(): Promise<Baseline | null> {
	if (redis) return redis.get<Baseline>(baselineKey);
	return blobStorageEnabled
		? ((await readBlob<Baseline>("baseline"))?.value ?? null)
		: null;
}

export async function saveBaseline(baseline: Baseline) {
	if (redis) await redis.set(baselineKey, baseline);
	else if (blobStorageEnabled)
		await writeBlob("baseline", baseline, { overwrite: true });
	else throw new Error("Shared baseline storage is unavailable.");
}

export function histogram(values: number[], cuts: number[]) {
	const buckets = Array<number>(cuts.length + 1).fill(0);
	for (const value of values) {
		const index = cuts.findIndex((cut) => value < cut);
		buckets[index === -1 ? cuts.length : index]++;
	}
	return buckets;
}
