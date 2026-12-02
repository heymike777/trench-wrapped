import type { Metadata } from "next";
import { Story } from "@/components/story";
import { getSample } from "@/lib/wraps";

export const metadata: Metadata = { title: "Recorded demo" };
export default async function Demo({
	searchParams,
}: {
	searchParams: Promise<{ sample?: string }>;
}) {
	const query = await searchParams;
	const wrap = getSample(query.sample === "heavy" ? "sample-heavy" : "sample");
	return wrap ? <Story key={wrap.slug} wrap={wrap} /> : null;
}
