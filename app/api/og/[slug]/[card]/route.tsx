import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { hasPortrait } from "@/lib/archetype-art";
import { compare } from "@/lib/battle";
import { display, displayHighlight } from "@/lib/presentation";
import type { Slide, Source } from "@/lib/types";
import { getWrap } from "@/lib/wraps";

export const runtime = "nodejs";
const theme = {
	lime: "#c6ff3d",
	pink: "#ff6a9c",
	mint: "#65f8ba",
	violet: "#ad8bff",
};
const assets = new Map<string, Promise<string>>();
function asset(name: string, type: string) {
	let promise = assets.get(name);
	if (!promise) {
		promise = readFile(join(process.cwd(), "public", name)).then(
			(data) => `data:image/${type};base64,${data.toString("base64")}`,
		);
		assets.set(name, promise);
	}
	return promise;
}

export async function GET(
	request: Request,
	{ params }: { params: Promise<{ slug: string; card: string }> },
) {
	const { slug, card } = await params;
	if (!card.endsWith(".png"))
		return new Response("Card not found", { status: 404 });
	const id = card.slice(0, -4);
	const url = new URL(request.url);
	const wrap = await getWrap(slug);
	if (
		!wrap ||
		(url.searchParams.has("v") && url.searchParams.get("v") !== wrap.version)
	)
		return new Response("Wrap not found", { status: 404 });
	const story = url.searchParams.get("size") === "story";
	const hideMoney = Boolean(
		wrap.redacted || url.searchParams.get("mode") === "pct",
	);
	const width = story ? 1080 : 1200;
	const height = story ? 1920 : 630;
	let slide: Slide | undefined = wrap.slides.find((entry) => entry.id === id);
	const sources: Source[] = [wrap.source];
	if (id === "vs") {
		const target = url.searchParams.get("against");
		const opponent = target && (await getWrap(target));
		if (!opponent) return new Response("Opponent not found", { status: 404 });
		if (opponent.source !== wrap.source) sources.push(opponent.source);
		const match = compare(wrap, opponent);
		slide = {
			id,
			label: "Wallet vs. wallet",
			title: match.headline,
			value: `${match.a}–${match.b}`,
			unit: "text",
			description: "Rounds won across comparable metrics.",
			tone: "violet",
			highlights: [
				{ label: "Wallet A", value: wrap.label },
				{ label: "Wallet B", value: opponent.label },
			],
		};
	}
	if (!slide) return new Response("Card not found", { status: 404 });
	const value = display(slide, hideMoney);
	const accent = theme[slide.tone ?? "lime"];
	const highlights =
		slide.highlights?.filter((item) => !hideMoney || !item.money).slice(0, 3) ??
		[];
	const portrait = hasPortrait(slide.portrait)
		? await asset(`card-portraits/${slide.portrait}.png`, "png").catch(
				() => undefined,
			)
		: undefined;
	const art = portrait ?? (await asset("eclipse-card.jpg", "jpeg"));
	const marks = await Promise.all(
		sources.map((source) =>
			asset(
				source === "coingecko" ? "coingecko.png" : "geckoterminal.png",
				"png",
			),
		),
	);
	const namedOrigin =
		process.env.NEXT_PUBLIC_APP_URL ||
		(process.env.VERCEL_PROJECT_PRODUCTION_URL
			? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
			: url.origin);
	const previewHost = new URL(namedOrigin).host;

	const rendered = new ImageResponse(
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				width,
				height,
				background: "#0b0b12",
				color: "#f7f6fb",
				position: "relative",
				padding: story ? "220px 76px 320px" : "44px 55px",
				overflow: "hidden",
			}}
		>
			<img
				src={art}
				width={portrait ? (story ? 760 : 530) : story ? 1080 : 670}
				height={portrait ? (story ? 760 : 530) : story ? 1080 : 670}
				alt=""
				style={{
					position: "absolute",
					right: portrait ? (story ? 8 : -22) : story ? 0 : -95,
					bottom: portrait ? (story ? 230 : 67) : story ? 105 : -30,
					opacity: portrait ? 0.85 : story ? 0.62 : 0.48,
				}}
			/>
			<div style={{ display: "flex", flexDirection: "column" }}>
				<div
					style={{
						display: "flex",
						color: accent,
						fontSize: story ? 41 : 31,
						fontWeight: 700,
					}}
				>
					SolWrap.
				</div>
				<div
					style={{
						display: "flex",
						marginTop: story ? 98 : 67,
						fontSize: story ? 26 : 20,
						color: "#ddd8e9",
						textTransform: "uppercase",
						letterSpacing: 4,
					}}
				>
					{slide.label}
				</div>
				<div
					style={{
						display: "flex",
						marginTop: 16,
						fontWeight: 700,
						fontSize: story
							? value.length > 14
								? 84
								: 130
							: value.length > 14
								? 65
								: 97,
						lineHeight: 1.03,
						color: accent,
						maxWidth: story ? 920 : 730,
						overflowWrap: "break-word",
					}}
				>
					{value}
				</div>
				<div
					style={{
						display: "flex",
						marginTop: 18,
						fontWeight: 700,
						fontSize: story ? 51 : 38,
						maxWidth: story ? 900 : 720,
						lineHeight: 1.12,
					}}
				>
					{slide.title}
				</div>
				{highlights.length > 0 && (
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							marginTop: story ? 52 : 30,
							gap: story ? 33 : 27,
						}}
					>
						{highlights.map((detail) => (
							<div
								key={detail.label}
								style={{ display: "flex", flexDirection: "column", gap: 7 }}
							>
								<span style={{ fontSize: story ? 24 : 16, color: "#c9c4d5" }}>
									{detail.label}
								</span>
								<span style={{ fontSize: story ? 36 : 24 }}>
									{displayHighlight(detail)}
								</span>
							</div>
						))}
					</div>
				)}
			</div>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: 10,
					paddingTop: 15,
					borderTop: "1px solid #736882",
					width: "100%",
				}}
			>
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						width: "100%",
						fontSize: story ? 24 : 18,
						color: "#ebe7f2",
					}}
				>
					<span>{wrap.sample ?? wrap.label}</span>
					<span>{wrap.asOf.slice(0, 10)} UTC</span>
				</div>
				<div
					style={{
						display: "flex",
						justifyContent: "space-between",
						gap: 18,
						alignItems: "center",
						flexWrap: "wrap",
					}}
				>
					<div style={{ display: "flex", gap: 20 }}>
						{sources.map((source, index) => (
							<div
								key={source}
								style={{
									display: "flex",
									alignItems: "center",
									gap: 8,
									color: "#dbd6e5",
									fontSize: story ? 22 : 16,
								}}
							>
								<img
									src={marks[index]}
									width={story ? 28 : 23}
									height={story ? 28 : 23}
									alt=""
								/>
								{source === "coingecko"
									? "Data by CoinGecko API"
									: "Data by GeckoTerminal"}
							</div>
						))}
					</div>
					<span style={{ color: "#dbd6e5", fontSize: story ? 22 : 15 }}>
						{previewHost}
					</span>
				</div>
			</div>
		</div>,
		{ width, height },
	);
	const png = Buffer.from(await rendered.arrayBuffer());
	const compact =
		png.byteLength > 600_000
			? await sharp(png)
					.png({ palette: true, colours: 160, dither: 0.35 })
					.toBuffer()
			: png;
	return new Response(new Uint8Array(compact), {
		headers: {
			"Content-Type": "image/png",
			"Cache-Control": "public, max-age=60",
			"X-Robots-Tag": "noindex, nofollow",
		},
	});
}
