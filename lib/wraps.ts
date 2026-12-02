import { getJob, resolvePercentSlug } from "./jobs";
import sample from "@/fixtures/sample.json";
import heavy from "@/fixtures/sample-heavy.json";
import type { Wrap } from "./types";

export function getSample(slug = "sample"): Wrap | null {
	if (slug === "sample") return sample as Wrap;
	if (slug === "sample-heavy") return heavy as Wrap;
	return null;
}

export async function getWrap(slug: string): Promise<Wrap | null> {
	const demo = getSample(slug);
	if (demo) return demo;
	const origin = await resolvePercentSlug(slug);
	const job = await getJob(origin ?? slug);
	if (job?.status !== "done") return null;
	if (!origin) return job.wrap;
	return {
		...job.wrap,
		slug,
		percentSlug: undefined,
		redacted: true,
		slides: job.wrap.slides.map((slide) => ({
			...slide,
			value:
				slide.unit === "usd" ? (slide.privacyValue ?? "Hidden") : slide.value,
			unit:
				slide.unit === "usd"
					? slide.privacyValue == null
						? "text"
						: "pct"
					: slide.unit,
			trend: slide.unit === "usd" ? undefined : slide.trend,
			highlights: slide.highlights?.filter((detail) => !detail.money),
		})),
	};
}
