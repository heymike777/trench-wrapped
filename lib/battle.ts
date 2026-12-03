import { hasPortrait } from "./archetype-art";
import type { Wrap } from "./types";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function battleParticipant(wrap: Wrap) {
	const archetype = wrap.slides.find((slide) => slide.id === "archetype");
	const portrait =
		archetype?.portrait ??
		wrap.slides.find((slide) => slide.id === "summary")?.portrait;
	return {
		label: wrap.label,
		archetype: archetype?.value,
		portrait: hasPortrait(portrait) ? portrait : undefined,
	};
}

export function battleValue(value: number | null, unit: string) {
	if (value === null) return "—";
	if (unit === " h" && value > 0 && value < 1 / 60)
		return `${number.format(value * 3600)} sec`;
	if (unit === " h" && value > 0 && value < 1)
		return `${number.format(value * 60)} min`;
	return number.format(value) + unit;
}

export function compare(first: Wrap, second: Wrap) {
	const rules = [
		{ key: "roi", label: "Net ROI", unit: "%" },
		{ key: "hold", label: "Median hold", unit: " h" },
		{ key: "survival", label: "Crash survival rate", unit: "%" },
		{ key: "timing", label: "Best-timed buy", unit: "×" },
		{ key: "tokens", label: "Tokens tried", unit: "" },
	] as const;
	const rounds = rules.map(({ key, label, unit }) => {
		const a = first.compare[key];
		const b = second.compare[key];
		const status =
			a === null || b === null ? "Unscored" : a === b ? "Tie" : null;
		const won =
			a === null || b === null || status ? null : a > b ? "left" : "right";
		return { key, label, won, status, unit, a, b } as const;
	});
	const a = rounds.filter((round) => round.won === "left").length;
	const b = rounds.filter((round) => round.won === "right").length;
	const scored = rounds.filter((round) => round.status !== "Unscored").length;
	const winner = a === b ? null : a > b ? "left" : "right";
	const headline = winner
		? `${winner === "left" ? first.label : second.label} takes it.`
		: scored
			? "It’s a draw."
			: "Awaiting comparable data.";
	return { rounds, a, b, scored, winner, headline };
}
