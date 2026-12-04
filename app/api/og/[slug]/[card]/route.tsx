import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { hasPortrait } from "@/lib/archetype-art";
import { battleParticipant, compare } from "@/lib/battle";
import { display, displayHighlight } from "@/lib/presentation";
import type { Source } from "@/lib/types";
import { getWrap } from "@/lib/wraps";
import { formatDate, formatDatesInText } from "@/public/date-format.mjs";
import { BattleImage } from "./battle-image";
import { CalendarImage } from "./calendar-image";

export const runtime = "nodejs";
const theme = {
	lime: "#c6ff3d",
	pink: "#ff6a9c",
	mint: "#65f8ba",
	violet: "#ad8bff",
};
const assets = new Map<string, Promise<string>>();
let cardFonts:
	| Promise<{ name: string; data: Buffer; weight: 400 | 700 }[]>
	| undefined;

function loadCardFonts() {
	cardFonts ??= Promise.all(
		(
			[
				["Regular", 400],
				["Bold", 700],
			] as const
		).map(async ([style, weight]) => ({
			name: "Space Grotesk",
			data: await readFile(
				join(process.cwd(), "public", "fonts", `SpaceGrotesk-${style}.ttf`),
			),
			weight,
		})),
	);
	return cardFonts;
}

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

const sourceMark = (source: Source) =>
	asset(source === "coingecko" ? "coingecko.png" : "geckoterminal.png", "png");

function cardPortrait(portrait?: string) {
	return hasPortrait(portrait)
		? asset(`card-portraits/${portrait}.png`, "png").catch(() => undefined)
		: undefined;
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
	const namedOrigin =
		process.env.NEXT_PUBLIC_APP_URL ||
		(process.env.VERCEL_PROJECT_PRODUCTION_URL
			? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
			: url.origin);
	const previewHost = new URL(namedOrigin).host;

	if (id === "vs") {
		const target = url.searchParams.get("against");
		const opponent = target && (await getWrap(target));
		if (!opponent) return new Response("Opponent not found", { status: 404 });
		const left = battleParticipant(wrap);
		const right = battleParticipant(opponent);
		const sources = [...new Set([wrap.source, opponent.source])];
		const [leftArt, rightArt, marks, fonts] = await Promise.all([
			cardPortrait(left.portrait),
			cardPortrait(right.portrait),
			Promise.all(
				sources.map(async (source) => ({
					source,
					src: await sourceMark(source),
				})),
			),
			loadCardFonts(),
		]);
		return pngResponse(
			new ImageResponse(
				<BattleImage
					match={compare(wrap, opponent)}
					left={{ ...left, art: leftArt }}
					right={{ ...right, art: rightArt }}
					marks={marks}
					host={previewHost}
					width={width}
					height={height}
				/>,
				{ width, height, fonts },
			),
		);
	}
	const slide = wrap.slides.find((entry) => entry.id === id);
	if (!slide) return new Response("Card not found", { status: 404 });
	const value = display(slide, hideMoney);
	const accent = theme[slide.tone ?? "lime"];
	const highlights =
		slide.highlights?.filter((item) => !hideMoney || !item.money).slice(0, 3) ??
		[];
	const portrait = await cardPortrait(slide.portrait);
	const art = slide.calendar
		? undefined
		: (portrait ?? (await asset("eclipse-card.jpg", "jpeg")));
	const mark = await sourceMark(wrap.source);
	const fonts = slide.calendar ? await loadCardFonts() : undefined;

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
				...(fonts ? { fontFamily: "Space Grotesk" } : {}),
				position: "relative",
				padding: story ? "220px 76px 320px" : "44px 55px",
				overflow: "hidden",
			}}
		>
			{art && (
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
			)}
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
						marginTop: slide.calendar ? (story ? 78 : 32) : story ? 98 : 67,
						fontSize: story ? 26 : 20,
						color: "#ddd8e9",
						textTransform: "uppercase",
						letterSpacing: 4,
					}}
				>
					{slide.calendar
						? `${slide.label} · ${slide.calendar.year}`
						: slide.label}
				</div>
				{value && (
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
				)}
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
				{slide.calendar && (
					<CalendarImage data={slide.calendar} asOf={wrap.asOf} story={story} />
				)}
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
					<span>
						{wrap.sample ? formatDatesInText(wrap.sample) : wrap.label}
					</span>
					<span>{formatDate(wrap.asOf)} UTC</span>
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
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 8,
							color: "#dbd6e5",
							fontSize: story ? 22 : 16,
						}}
					>
						<img
							src={mark}
							width={story ? 28 : 23}
							height={story ? 28 : 23}
							alt=""
						/>
						{wrap.source === "coingecko"
							? "Data by CoinGecko API"
							: "Data by GeckoTerminal"}
					</div>
					<span style={{ color: "#dbd6e5", fontSize: story ? 22 : 15 }}>
						{previewHost}
					</span>
				</div>
			</div>
		</div>,
		fonts ? { width, height, fonts } : { width, height },
	);
	return pngResponse(rendered);
}

async function pngResponse(rendered: ImageResponse) {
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
