"use client";

import {
	Zap,
	ArrowDownToLine,
	ArrowLeft,
	ArrowRight,
	ArrowUpRight,
	CirclePause,
	CirclePlay,
	Copy,
	Eye,
	EyeOff,
	Link2,
	Share2,
	Swords,
	Trash2,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
	type PointerEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { Attribution, Brand } from "@/components/brand";
import { TradingCalendar } from "@/components/trading-calendar";
import {
	cardUrl,
	display,
	displayHighlight,
	pct,
	storyUrl,
} from "@/lib/presentation";
import { hasPortrait } from "@/lib/archetype-art";
import type { Job, Wrap } from "@/lib/types";

const DURATION = 6500;
const dateFormat = new Intl.DateTimeFormat("en-US", {
	dateStyle: "medium",
	timeZone: "UTC",
});

export function PendingStory({ slug, first }: { slug: string; first: Job }) {
	const [state, setState] = useState(first);
	useEffect(() => {
		if (state.status !== "loading") return;
		let active = true;
		const signal = new AbortController();
		const timer = window.setTimeout(async () => {
			try {
				const response = await fetch(`/api/wraps/${slug}`, {
					cache: "no-store",
					signal: AbortSignal.any([signal.signal, AbortSignal.timeout(6000)]),
				});
				if (!active) return;
				if (response.status === 404)
					setState({ status: "error", message: "This wrap is unavailable." });
				else if (response.ok) setState((await response.json()) as Job);
				else setState({ ...state });
			} catch {
				if (active) setState({ ...state });
			}
		}, 2000);
		return () => {
			active = false;
			clearTimeout(timer);
			signal.abort();
		};
	}, [slug, state]);
	if (state.status === "done") return <Story wrap={state.wrap} />;
	// Older jobs may store a suggestion to open the removed demo.
	const statusMessage =
		state.status === "error"
			? state.message.replace(
					/ (?:Try the recorded sample\.|Try again or open the recorded sample\.)$/,
					"",
				)
			: state.progress;
	return (
		<main className="story-shell">
			<div className="story-top">
				<Brand />
				<Link href="/" className="text-button">
					<ArrowLeft size={16} aria-hidden /> Back
				</Link>
			</div>
			<div className="story-card loading-card" data-tone="violet">
				<span className="eyebrow">
					<span className="signal-dot" /> SOLANA YEAR IN REVIEW
				</span>
				<h1>
					{state.status === "error"
						? "We couldn’t load your story."
						: "Reading your year."}
				</h1>
				<p role="status">{statusMessage}</p>
				{state.status === "loading" && state.teaser !== undefined && (
					<p>
						CoinGecko has tracked {state.teaser} tokens for this wallet over its
						lifetime.
					</p>
				)}
				{state.status === "loading" ? (
					<div className="loading-track">
						<div />
					</div>
				) : (
					<Link className="primary-button" href="/">
						Back to wallet entry <ArrowRight size={16} aria-hidden />
					</Link>
				)}
				<Attribution />
			</div>
		</main>
	);
}

function Sparkline({ series }: { series: number[] }) {
	if (series.length < 2) return null;
	const min = Math.min(...series);
	const max = Math.max(...series);
	const range = max - min || 1;
	const points = series.map(
		(value, index) =>
			`${((index * 320) / (series.length - 1)).toFixed(2)},${(54 - ((value - min) * 49) / range).toFixed(2)}`,
	);
	return (
		<svg
			className="sparkline"
			viewBox="0 0 320 60"
			aria-hidden="true"
			preserveAspectRatio="none"
		>
			<path
				d={`M${points.join(" L")}`}
				vectorEffect="non-scaling-stroke"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
			/>
		</svg>
	);
}

export function Story({
	wrap,
	initialSlide,
	initialHidden = false,
}: {
	wrap: Wrap;
	initialSlide?: string;
	initialHidden?: boolean;
}) {
	const [active, setActive] = useState(() =>
		Math.max(
			0,
			wrap.slides.findIndex((slide) => slide.id === initialSlide),
		),
	);
	const [paused, setPaused] = useState(Boolean(initialSlide));
	const [holding, setHolding] = useState(false);
	const [reduced, setReduced] = useState(true);
	const [hideMoney, setHideMoney] = useState(
		initialHidden || Boolean(wrap.redacted),
	);
	const [message, setMessage] = useState("");
	const [deletion, setDeletion] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	const deleteDialog = useRef<HTMLDialogElement>(null);
	const down = useRef<{
		x: number;
		t: number;
		width: number;
		left: number;
	} | null>(null);
	const router = useRouter();
	const slide = wrap.slides[active];
	const portrait = hasPortrait(slide.portrait) ? slide.portrait : undefined;
	const final = active === wrap.slides.length - 1;
	const playing = !paused && !holding && !reduced && !final;
	const count = wrap.slides.length;

	useEffect(() => {
		const media = matchMedia("(prefers-reduced-motion: reduce)");
		const update = () => setReduced(media.matches);
		update();
		media.addEventListener("change", update);
		try {
			setDeletion(localStorage.getItem(`solwrap:delete:${wrap.slug}`));
		} catch {}
		return () => media.removeEventListener("change", update);
	}, [wrap.slug]);
	useEffect(() => {
		try {
			localStorage.setItem(
				"solwrap:offline",
				JSON.stringify({
					slug: wrap.slug,
					source: wrap.source,
					asOf: wrap.asOf.slice(0, 10),
					slides: wrap.slides.map((entry) => ({
						title: entry.title,
						value: display(entry, true),
						description: entry.description,
					})),
				}),
			);
		} catch {
			/* Offline storage is optional. */
		}
	}, [wrap]);
	useEffect(() => {
		const target = new URLSearchParams(window.location.search).get("against");
		if (
			target &&
			/^(?:(?:pct-)?[\w-]{22}|sample(?:-heavy)?)$/.test(target) &&
			target !== wrap.slug &&
			!wrap.sample
		) {
			const participant = target.startsWith("pct-") ? (wrap.percentSlug ?? wrap.slug) : wrap.slug;
			router.replace(`/vs/${target}/${participant}`);
		}
	}, [router, wrap.slug, wrap.sample, wrap.percentSlug]);

	const step = useCallback(
		(by: number) => {
			setActive((current) => Math.min(count - 1, Math.max(0, current + by)));
			setMessage("");
		},
		[count],
	);

	useEffect(() => {
		if (!playing || active >= count - 1) return;
		const timeout = setTimeout(() => step(1), DURATION);
		return () => clearTimeout(timeout);
	}, [playing, active, count, step]);

	useEffect(() => {
		function keyboard(event: KeyboardEvent) {
			if (
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				(event.target instanceof HTMLElement &&
					event.target.closest("button,a,input,dialog,summary"))
			)
				return;
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				step(-1);
			}
			if (event.key === "ArrowRight") {
				event.preventDefault();
				step(1);
			}
			if (event.code === "Space") {
				event.preventDefault();
				setPaused((value) => !value);
			}
		}
		window.addEventListener("keydown", keyboard);
		return () => window.removeEventListener("keydown", keyboard);
	}, [step]);

	function pointerDown(event: PointerEvent<HTMLElement>) {
		if (
			event.pointerType === "mouse" ||
			(event.target instanceof Element &&
				event.target.closest("button,a,summary,details,.trading-calendar"))
		)
			return;
		const rectangle = event.currentTarget.getBoundingClientRect();
		down.current = {
			x: event.clientX,
			t: Date.now(),
			width: rectangle.width,
			left: rectangle.left,
		};
		setHolding(true);
	}
	function pointerUp(event: PointerEvent<HTMLElement>) {
		const start = down.current;
		down.current = null;
		setHolding(false);
		if (!start) return;
		const dx = event.clientX - start.x;
		if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
		else if (Date.now() - start.t < 220)
			step(start.x < start.left + start.width / 2 ? -1 : 1);
	}

	const card = final ? "summary" : slide.id;
	const shareSlug =
		hideMoney && wrap.percentSlug ? wrap.percentSlug : wrap.slug;
	const url = storyUrl(shareSlug, card, hideMoney);
	const storyImage = cardUrl(shareSlug, wrap.version, card, "story", hideMoney);
	const summaryLink = storyUrl(shareSlug, "summary", hideMoney);

	function shareOnX() {
		const text = wrap.sample
			? "A recorded Solana trading story from SolWrap."
			: "My 2026 on Solana, wrapped.";
		const intent = new URL("https://x.com/intent/post");
		intent.searchParams.set("text", text);
		intent.searchParams.set("url", new URL(url, window.location.origin).href);
		window.open(intent.href, "_blank", "noopener,noreferrer");
	}

	function blink() {
		const service = new URL("https://dial.to/");
		service.searchParams.set(
			"action",
			`solana-action:${new URL(`/api/actions/wrap/${shareSlug}`, window.location.origin).href}`,
		);
		window.open(service.href, "_blank", "noopener,noreferrer");
	}

	async function copy(path: string) {
		try {
			await navigator.clipboard.writeText(
				new URL(path, window.location.origin).href,
			);
			setMessage("Link copied.");
		} catch {
			setMessage("Clipboard access is unavailable in this browser.");
		}
	}

	async function shareImage() {
		if (!navigator.share) {
			await copy(url);
			return;
		}
		try {
			const file = new File(
				[await (await fetch(storyImage)).blob()],
				"solwrap-story.png",
				{ type: "image/png" },
			);
			const link = new URL(url, window.location.origin).href;
			await navigator.share(
				navigator.canShare?.({ files: [file] })
					? { files: [file], url: link }
					: { url: link },
			);
		} catch (error) {
			if (!(error instanceof DOMException && error.name === "AbortError"))
				setMessage("Sharing failed. Save the image or copy the link.");
		}
	}

	async function remove() {
		if (!deletion) return;
		setDeleting(true);
		try {
			const response = await fetch(`/api/wraps/${wrap.slug}`, {
				method: "DELETE",
				headers: { authorization: `Bearer ${deletion}` },
			});
			if (!response.ok) throw new Error("Delete failed");
			try {
				localStorage.removeItem(`solwrap:delete:${wrap.slug}`);
				const saved = JSON.parse(
					localStorage.getItem("solwrap:offline") ?? "null",
				);
				if (saved?.slug === wrap.slug || saved?.slug === wrap.percentSlug)
					localStorage.removeItem("solwrap:offline");
			} catch {}
			router.replace("/");
		} catch {
			deleteDialog.current?.close();
			setMessage("The wrap couldn’t be deleted. Try again.");
			setDeleting(false);
		}
	}

	return (
		<main className="story-shell">
			<div className="story-top">
				<Brand />
				<div className="story-tools">
					{!wrap.redacted && (
						<button
							className="icon-button"
							type="button"
							onClick={() => setHideMoney(!hideMoney)}
							aria-pressed={hideMoney}
							title="Toggle streamer mode"
							aria-label="Hide dollar amounts"
						>
							{hideMoney ? <EyeOff size={18} /> : <Eye size={18} />}
						</button>
					)}
					<button
						className="icon-button"
						type="button"
						onClick={() => setPaused(!paused)}
						aria-label={paused ? "Play story" : "Pause story"}
						disabled={reduced || final}
					>
						{paused ? <CirclePlay size={19} /> : <CirclePause size={19} />}
					</button>
				</div>
			</div>
			<nav className="story-progress" aria-label="Story slides">
				{wrap.slides.map((entry, index) => (
					<button
						key={entry.id}
						className={
							index === active
								? "progress-button current"
								: index < active
									? "progress-button seen"
									: "progress-button"
						}
						type="button"
						aria-label={entry.label}
						aria-current={index === active ? "step" : undefined}
						onClick={() => {
							setActive(index);
							setMessage("");
						}}
					>
						<span
							key={index === active ? `${entry.id}-${playing}` : entry.id}
							className={
								index === active && playing ? "fill-progress" : undefined
							}
						/>
					</button>
				))}
			</nav>
			<article
				key={slide.id}
				className="story-card"
				data-illustrated={Boolean(portrait)}
				data-tone={slide.tone ?? "lime"}
				onPointerDown={pointerDown}
				onPointerUp={pointerUp}
				onPointerCancel={() => {
					down.current = null;
					setHolding(false);
				}}
			>
				<div className="story-meta">
					<span>{slide.label}</span>
					<span>{wrap.label}</span>
				</div>
				<div className="story-main" aria-live={playing ? "off" : "polite"}>
					<h1>{slide.title}</h1>
					{slide.value && (
						<div
							className={
								slide.unit === "text" ? "story-value verbal" : "story-value"
							}
						>
							{display(slide, hideMoney)}
						</div>
					)}
					<p>{slide.description}</p>
					{slide.calendar && (
						<TradingCalendar
							data={slide.calendar}
							asOf={wrap.asOf}
							onInspect={() => setPaused(true)}
						/>
					)}
					{slide.trend && !(hideMoney && slide.id === "pnl") && (
						<Sparkline series={slide.trend} />
					)}
					{slide.bars && (
						<div className="venue-bars">
							{slide.bars.map(({ label, value }) => (
								<div key={label}>
									<span>{label}</span>
									<meter
										min={0}
										max={100}
										value={value}
										aria-label={`${label} volume share`}
									/>
									<span>{pct(value)}</span>
								</div>
							))}
						</div>
					)}
					{slide.highlights?.length ? (
						<dl className="story-highlights">
							{slide.highlights
								.filter((detail) => !hideMoney || !detail.money)
								.map((detail) => (
									<div key={detail.label}>
										<dt>{detail.label}</dt>
										<dd>{displayHighlight(detail)}</dd>
									</div>
								))}
						</dl>
					) : null}
				</div>
				{portrait && (
					<Image
						className="story-portrait"
						src={`/archetypes/${portrait}.png`}
						alt=""
						width={400}
						height={400}
						sizes="(min-width: 680px) 245px, (min-width: 380px) 192px, 46vw"
					/>
				)}
				<div className="story-credit">
					<Attribution source={wrap.source} />
					<span>
						{wrap.sample
							? "Sample recorded"
							: Date.parse(wrap.asOf) < Date.UTC(2027, 0, 1)
								? "2026 so far"
								: "2026 review"}{" "}
						· {dateFormat.format(new Date(wrap.asOf))} UTC
					</span>
				</div>
			</article>
			<nav className="story-arrows" aria-label="Story navigation">
				<button
					className="secondary-button"
					type="button"
					onClick={() => step(-1)}
					disabled={active === 0}
				>
					<ArrowLeft size={17} aria-hidden /> Back
				</button>
				<span>
					{String(active + 1).padStart(2, "0")} /{" "}
					{String(count).padStart(2, "0")}
				</span>
				{final ? (
					<Link className="primary-button" href="/">
						Get your wrap <ArrowRight size={17} aria-hidden />
					</Link>
				) : (
					<button
						className="primary-button"
						type="button"
						onClick={() => step(1)}
					>
						Next <ArrowRight size={17} aria-hidden />
					</button>
				)}
			</nav>
			<section className="share-actions" aria-label="Sharing options">
				<button className="secondary-button" type="button" onClick={shareOnX}>
					<ArrowUpRight size={16} aria-hidden /> Share on X
				</button>
				<a
					className="secondary-button"
					href={storyImage}
					download={`solwrap-${card}.png`}
				>
					<ArrowDownToLine size={16} aria-hidden /> Save image
				</a>
				<button
					className="icon-button"
					type="button"
					onClick={() => copy(url)}
					aria-label="Copy slide link"
					title="Copy slide link"
				>
					<Copy size={17} />
				</button>
				<button
					className="icon-button"
					type="button"
					onClick={shareImage}
					aria-label="Share image"
					title="Share image"
				>
					<Share2 size={17} />
				</button>
				{final && (
					<button
						className="icon-button"
						type="button"
						onClick={() => copy(summaryLink)}
						aria-label="Copy summary link"
						title="Copy summary link"
					>
						<Link2 size={17} />
					</button>
				)}
				{final && (
					<button className="secondary-button" type="button" onClick={blink}>
						<Zap size={16} aria-hidden /> Open Blink
					</button>
				)}
				{final && !wrap.sample && (
					<Link className="secondary-button" href={`/c/${shareSlug}`}>
						<Swords size={16} aria-hidden /> Challenge a friend
					</Link>
				)}
			</section>
			<p className="share-status" role="status">
				{message}
			</p>
			<details
				className="story-details"
				onToggle={(event) => {
					if (event.currentTarget.open) setPaused(true);
				}}
			>
				<summary>Coverage and API calls</summary>
				{wrap.notes.map((note) => (
					<p key={note}>{note}</p>
				))}
				<ul>
					{wrap.calls.map((call) => (
						<li key={call.endpoint}>
							<code>{call.endpoint}</code> · {call.requests} requests
							{call.cached ? `, ${call.cached} cached` : ""} · HTTP{" "}
							{call.statuses.join(", ")}
						</li>
					))}
				</ul>
				<Link href="/methodology">
					Read the methodology <ArrowUpRight size={14} aria-hidden />
				</Link>
			</details>
			{final && deletion && (
				<button
					className="text-button delete-button"
					type="button"
					onClick={() => deleteDialog.current?.showModal()}
				>
					<Trash2 size={16} aria-hidden /> Delete this wrap
				</button>
			)}
			<dialog
				ref={deleteDialog}
				className="wallet-dialog"
				aria-labelledby="delete-title"
			>
				<h2 id="delete-title">Delete this wrap?</h2>
				<p>The story and its shared card links will become unavailable.</p>
				<button
					className="secondary-button"
					disabled={deleting}
					type="button"
					onClick={remove}
				>
					{deleting ? "Deleting…" : "Delete wrap"}
				</button>
				<form method="dialog">
					<button type="submit" className="text-button">
						Cancel
					</button>
				</form>
			</dialog>
		</main>
	);
}
