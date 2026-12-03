import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Attribution, Header } from "@/components/brand";
import { WalletForm } from "@/components/wallet-form";
import { liveWalletsEnabled } from "@/lib/live-config";
import { cardUrl } from "@/lib/presentation";
import { getWrap } from "@/lib/wraps";

type Context = { params: Promise<{ slug: string }> };
const getChallenger = cache(getWrap);

export async function generateMetadata({ params }: Context): Promise<Metadata> {
	const { slug } = await params;
	const wrap = await getChallenger(slug);
	const title = "Beat my score on SolWrap";
	const robots = { index: false, follow: false };
	if (!wrap) return { title, robots };
	const description = `Go head-to-head with ${wrap.label} in a 2026 Solana trading battle.`;
	const image = cardUrl(slug, wrap.version, "summary", "og", true);
	return {
		title,
		description,
		robots,
		openGraph: {
			title,
			description,
			images: [
				{ url: image, width: 1200, height: 630, alt: "SolWrap challenge" },
			],
		},
		twitter: {
			card: "summary_large_image",
			title,
			description,
			images: [image],
		},
	};
}

export default async function Challenge({ params }: Context) {
	const { slug } = await params;
	const wrap = await getChallenger(slug);
	if (!wrap) notFound();
	const archetype = wrap.slides.find(
		(slide) => slide.id === "archetype",
	)?.value;
	return (
		<>
			<Header />
			<main className="content-page">
				<span className="eyebrow">WALLET VS. WALLET</span>
				<h1>You’ve been challenged.</h1>
				<p>
					Compare your 2026 trading stats with {wrap.label}
					{archetype ? ` · ${archetype}` : ""}.
				</p>
				<WalletForm challenge={slug} liveConfigured={liveWalletsEnabled} />
				<Attribution source={wrap.source} />
			</main>
		</>
	);
}
