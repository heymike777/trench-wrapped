import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
	blobStorageEnabled,
	deleteBlobs,
	readBlob,
	writeBlob,
} from "./blob-storage";
import { redis } from "./redis";
import type { Job } from "./types";

type Record = {
	secret: string;
	state: Job;
	started: number;
	percentSlug?: string;
};
const ttl = 60 * 60 * 24 * 366;
const root = join(process.cwd(), ".solwrap");
const key = (slug: string) => `solwrap:wrap:${slug}`;
const valid = (slug: string) => /^[\w-]{22}$/.test(slug);
const hash = (value: string) =>
	createHash("sha256").update(value).digest("hex");
const blobKey = (slug: string) => `wraps/${slug}`;
const stateFile = (slug: string) => join(root, `${slug}.json`);

const persistIfPresent = `
  if not redis.call('GET',KEYS[1]) then return 0 end
  redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2])
  return 1
`;

async function save(slug: string, record: Record, update = false) {
	if (redis) {
		if (update)
			await redis.eval(
				persistIfPresent,
				[key(slug)],
				[JSON.stringify(record), String(ttl)],
			);
		else await redis.set(key(slug), record, { ex: ttl });
		return;
	}
	if (blobStorageEnabled) {
		const ttlDays = record.state.status === "done" ? 60 : 1;
		await writeBlob(blobKey(slug), record, { overwrite: update, ttlDays });
		return;
	}
	await mkdir(root, { recursive: true, mode: 0o700 });
	const temporary = `${stateFile(slug)}.${randomBytes(5).toString("hex")}`;
	await writeFile(temporary, JSON.stringify(record), { mode: 0o600 });
	await rename(temporary, stateFile(slug));
}

async function getRecord(slug: string): Promise<Record | null> {
	if (!valid(slug)) return null;
	if (redis) return redis.get<Record>(key(slug));
	if (blobStorageEnabled)
		return (await readBlob<Record>(blobKey(slug)))?.value ?? null;
	try {
		return JSON.parse(await readFile(stateFile(slug), "utf8")) as Record;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
}

export async function getJob(slug: string): Promise<Job | null> {
	const record = await getRecord(slug);
	if (!record) return null;
	if (
		record.state.status === "loading" &&
		Date.now() - record.started > 100_000
	) {
		return {
			status: "error",
			message: "This wrap ran out of time. Start a new wrap to try again.",
		};
	}
	return record.state;
}

export async function createJob() {
	const slug = randomBytes(16).toString("base64url");
	const deleteKey = randomBytes(32).toString("base64url");
	const percentSlug = `pct-${randomBytes(16).toString("base64url")}`;
	const record: Record = {
		percentSlug,
		secret: hash(deleteKey),
		started: Date.now(),
		state: {
			status: "loading",
			progress: "Contacting CoinGecko…",
			revision: 0,
		},
	};
	await save(slug, record);
	let chain = Promise.resolve();
	let rev = 0;
	let teaser: number | undefined;
	let terminal = false;
	let blobProgressWritten = false;
	function set(state: Job) {
		if (terminal) return chain;
		chain = chain
			.catch(() => {})
			.then(async () => {
				if (terminal) return;
				if (state.status === "done") {
					if (redis) await redis.set(key(percentSlug), slug, { ex: ttl });
					else if (blobStorageEnabled)
						await writeBlob(blobKey(percentSlug), slug, {
							overwrite: true,
							ttlDays: 60,
						});
					else await writeFile(stateFile(percentSlug), slug, { mode: 0o600 });
					state.wrap.percentSlug = percentSlug;
				}
				await save(slug, { ...record, state }, true);
				terminal = state.status !== "loading";
			});
		return chain;
	}
	return {
		slug,
		deleteKey,
		set,
		update(progress: string, tokens?: number) {
			teaser = tokens ?? teaser;
			if (!redis && blobStorageEnabled) {
				if (blobProgressWritten || Date.now() - record.started < 4500)
					return Promise.resolve();
				blobProgressWritten = true;
				return set({
					status: "loading",
					progress,
					revision: ++rev,
					teaser,
				}).catch(() => {});
			}
			return set({ status: "loading", progress, revision: ++rev, teaser });
		},
	};
}

export async function deleteJob(slug: string, candidate: string) {
	const record = await getRecord(slug);
	if (
		!record ||
		record.state.status === "loading" ||
		!timingSafeEqual(Buffer.from(record.secret), Buffer.from(hash(candidate)))
	)
		return false;
	if (redis)
		await redis.del(
			key(slug),
			...(record.percentSlug ? [key(record.percentSlug)] : []),
		);
	else if (blobStorageEnabled)
		await deleteBlobs([
			blobKey(slug),
			...(record.percentSlug ? [blobKey(record.percentSlug)] : []),
		]);
	else {
		const { rm } = await import("node:fs/promises");
		await rm(stateFile(slug), { force: true });
		if (record.percentSlug)
			await rm(stateFile(record.percentSlug), { force: true });
	}
	return true;
}

export async function resolvePercentSlug(slug: string) {
	if (!/^pct-[\w-]{22}$/.test(slug)) return null;
	if (redis) return redis.get<string>(key(slug));
	if (blobStorageEnabled)
		return (await readBlob<string>(blobKey(slug)))?.value ?? null;
	try {
		return await readFile(stateFile(slug), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
}
