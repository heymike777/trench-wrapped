import { redis } from "@/lib/redis";

export function GET() {
	return Response.json({
		status: "ok",
		liveWallets: Boolean(
			process.env.COINGECKO_API_KEY?.trim() && (!process.env.VERCEL || redis),
		),
	});
}
