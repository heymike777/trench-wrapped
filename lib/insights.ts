import { redis } from "./redis";

export type Baseline = { asOf: string; realized: number[]; tokens: number[]; pools: number };
export const baselineKey = "solwrap:baseline:current";

export async function loadBaseline(): Promise<Baseline | null> {
  return redis ? redis.get<Baseline>(baselineKey) : null;
}

export function histogram(values: number[], cuts: number[]) {
  const buckets = Array<number>(cuts.length + 1).fill(0);
  for (const value of values) {
    const index = cuts.findIndex((cut) => value < cut);
    buckets[index === -1 ? cuts.length : index]++;
  }
  return buckets;
}
