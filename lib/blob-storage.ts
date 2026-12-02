import {
	BlobError,
	BlobPreconditionFailedError,
	del,
	get,
	put,
} from "@vercel/blob";

const token = process.env.BLOB_READ_WRITE_TOKEN;
const auth = token ? { token } : {};
export const blobStorageEnabled = Boolean(
	token || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN),
);
const pathname = (key: string) => `solwrap/v1/${key}.json`;

export async function readBlob<T>(key: string) {
	const blob = await get(pathname(key), {
		...auth,
		access: "private",
		useCache: false,
		abortSignal: AbortSignal.timeout(6_000),
	});
	if (blob?.statusCode !== 200 || !blob.stream) return null;
	return {
		value: (await new Response(blob.stream).json()) as T,
		etag: blob.blob.etag,
	};
}

export async function writeBlob(
	key: string,
	value: unknown,
	options: { overwrite?: boolean; etag?: string; ttlDays?: number } = {},
) {
	await put(pathname(key), JSON.stringify(value), {
		...auth,
		access: "private",
		contentType: "application/json",
		allowOverwrite: options.overwrite ?? options.etag !== undefined,
		ifMatch: options.etag,
		ttlDays: options.ttlDays,
		abortSignal: AbortSignal.timeout(7_000),
	});
}

export async function compareAndWriteBlob(
	key: string,
	value: unknown,
	etag?: string,
) {
	try {
		await writeBlob(key, value, { etag });
		return true;
	} catch (error) {
		if (
			error instanceof BlobPreconditionFailedError ||
			(!etag &&
				error instanceof BlobError &&
				/already exists/i.test(error.message))
		)
			return false;
		throw error;
	}
}

export async function deleteBlobs(keys: string[]) {
	await del(keys.map(pathname), {
		...auth,
		abortSignal: AbortSignal.timeout(7_000),
	});
}
