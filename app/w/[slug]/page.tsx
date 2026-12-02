import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PendingStory, Story } from "@/components/story";
import { getJob } from "@/lib/jobs";
import { cardUrl } from "@/lib/presentation";
import { getSample, getWrap } from "@/lib/wraps";

export const dynamic = "force-dynamic";
export type StoryPage = {
	params: Promise<{ slug: string }>;
	searchParams: Promise<{ s?: string; mode?: string }>;
};

export async function generateMetadata({
	params,
	searchParams,
}: StoryPage): Promise<Metadata> {
	const { slug } = await params;
	const { s, mode } = await searchParams;
	const wrap = await getWrap(slug);
	const title = wrap ? `${wrap.label} · Solana 2026` : "Your wallet story";
	const robots = { index: false, follow: false };
	if (!wrap) return { title, robots };
	const id = s && wrap.slides.some((slide) => slide.id === s) ? s : "summary";
	const image = cardUrl(
		slug,
		wrap.version,
		id,
		"og",
		mode === "pct" || wrap.redacted,
	);
	const description = wrap.sample
		? "A recorded sample of Solana pool trades."
		: "A 2026 Solana trading story from SolWrap.";
	return {
		title,
		robots,
		description,
		openGraph: {
			title,
			description,
			images: [
				{ url: image, width: 1200, height: 630, alt: `${title} share card` },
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

export default async function WrapPage({ params, searchParams }: StoryPage) {
	const { slug } = await params;
	const { s, mode } = await searchParams;
	const wrap = getSample(slug) ?? (await getWrap(slug));
	if (wrap)
		return (
			<Story wrap={wrap} initialSlide={s} initialHidden={mode === "pct"} />
		);
	const job = await getJob(slug);
	if (!job) notFound();
	return <PendingStory slug={slug} first={job} />;
}
