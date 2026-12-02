import { blobStorageEnabled } from "./blob-storage";
import { redis } from "./redis";

export const liveWalletsEnabled = Boolean(
	process.env.COINGECKO_API_KEY?.trim() &&
		(!process.env.VERCEL || redis || blobStorageEnabled),
);
