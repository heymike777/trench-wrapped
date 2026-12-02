import { after } from "next/server";
import { z } from "zod";
import { CoinGeckoError } from "@/lib/cg/client";
import { createJob } from "@/lib/jobs";
import { generateWrap } from "@/lib/live";
import { liveWalletsEnabled } from "@/lib/live-config";
import { reserveReview } from "@/lib/review-admission";
import { isSolanaDomain, resolveSolanaDomain } from "@/lib/solana-names";
import { isAddress } from "@/lib/wallet";

export const maxDuration = 110;
const input = z.object({
	address: z.string().trim().min(1).max(128),
	timezone: z.string().max(80).optional(),
});

function unavailable() {
	return Response.json(
		{
			error:
				"Live wallet reviews are unavailable right now. You can still open the recorded sample.",
		},
		{ status: 503 },
	);
}

export async function POST(request: Request) {
	const parsed = input.safeParse(await request.json().catch(() => null));
	if (
		!parsed.success ||
		(!isAddress(parsed.data.address) && !isSolanaDomain(parsed.data.address))
	)
		return Response.json(
			{ error: "Enter a Solana address or SNS name." },
			{ status: 400 },
		);
	if (!liveWalletsEnabled) return unavailable();

	try {
		const permit = await reserveReview(request);
		if (!permit.allowed)
			return Response.json(
				{ error: permit.message },
				{ status: 429, headers: { "Retry-After": String(permit.retryAfter) } },
			);
		const release = () => permit.release().catch(() => {});
		const address = await resolveSolanaDomain(parsed.data.address).catch(
			() => "",
		);
		if (!isAddress(address)) {
			await release();
			return Response.json(
				{ error: "That address or SNS name couldn’t be resolved." },
				{ status: 400 },
			);
		}
		const job = await createJob().catch(async (error) => {
			await release();
			throw error;
		});
		after(async () => {
			try {
				const wrap = await generateWrap(
					job.slug,
					address,
					parsed.data.timezone,
					job.update,
				);
				await job.set({ status: "done", wrap });
			} catch (error) {
				const restricted =
					error instanceof CoinGeckoError &&
					["plan", "config"].includes(error.kind);
				await job.set({
					status: "error",
					message: restricted
						? "The data provider didn’t authorize this wallet lookup. Try the recorded sample."
						: "The wallet review couldn’t be completed. Try again or open the recorded sample.",
				});
			} finally {
				await release();
			}
		});
		return Response.json(
			{ slug: job.slug, deleteKey: job.deleteKey },
			{ status: 202, headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		return unavailable();
	}
}
