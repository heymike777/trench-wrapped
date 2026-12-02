import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Attribution, Header } from "@/components/brand";
import { WalletForm } from "@/components/wallet-form";
import { getWrap } from "@/lib/wraps";

export const metadata: Metadata = {
	title: "Wallet challenge",
	robots: { index: false, follow: false },
};
export default async function Challenge({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	const wrap = await getWrap(slug);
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
					{wrap.label}
					{archetype ? ` · ${archetype}` : ""} invited you to compare your 2026
					trading stats.
				</p>
				<WalletForm challenge={slug} allowSample={false} />
				<Attribution source={wrap.source} />
			</main>
		</>
	);
}
