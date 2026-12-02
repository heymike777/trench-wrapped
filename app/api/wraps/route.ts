import { after } from "next/server";
import { z } from "zod";
import { CoinGeckoError } from "@/lib/cg/client";
import { allowWrap, createJob } from "@/lib/jobs";
import { generateWrap } from "@/lib/live";
import { isAddress } from "@/lib/wallet";
import { redis } from "@/lib/redis";

export const maxDuration = 110;
const input = z.object({ address: z.string().trim().min(1).max(128), timezone: z.string().max(80).optional() });

async function resolve(input: string) {
  if (!/^[\p{L}\p{N}-]{1,63}\.sol$/iu.test(input)) return input;
  const [{ createSolanaRpc }, { resolve: resolveDomain }] = await Promise.all([import("@solana/kit"), import("@solana-name-service/sns-sdk-kit")]);
  const rpc = createSolanaRpc(process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com");
  const domain = input.toLowerCase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const timeout = new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("Domain resolution timed out")), { once: true }));
    return await Promise.race([resolveDomain({ rpc, domain }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a Solana address or .sol name." }, { status: 400 });
  if (!process.env.COINGECKO_API_KEY?.trim() || (process.env.VERCEL && !redis)) {
    return Response.json({ error: "Live wallet reviews are unavailable right now. You can still open the recorded sample." }, { status: 503 });
  }
  if (!(await allowWrap(request))) return Response.json({ error: "You’ve reached the hourly limit. Try again in an hour." }, { status: 429 });
  const address = await resolve(parsed.data.address).catch(() => "");
  if (!isAddress(address)) return Response.json({ error: "That address or .sol name couldn’t be resolved." }, { status: 400 });
  const job = await createJob();
  after(async () => {
    try {
      const wrap = await generateWrap(job.slug, address, parsed.data.timezone, job.update);
      await job.set({ status: "done", wrap });
    } catch (error) {
      const restricted = error instanceof CoinGeckoError && ["plan", "config"].includes(error.kind);
      await job.set({ status: "error", message: restricted
        ? "The data provider didn’t authorize this wallet lookup. Try the recorded sample."
        : "CoinGecko’s wallet history couldn’t be loaded. Try again or open the recorded sample." });
    }
  });
  return Response.json({ slug: job.slug, deleteKey: job.deleteKey }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
