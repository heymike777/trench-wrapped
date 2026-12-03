import type { TradingCalendar } from "./types";

export const calendarWeekdays = [
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat",
	"Sun",
];
const dayMs = 86_400_000;
const monthFormat = new Intl.DateTimeFormat("en-US", {
	month: "short",
	timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat("en-US", {
	dateStyle: "medium",
	timeZone: "UTC",
});

const levels = [
	{ max: 0, color: "#2b293a", label: "0" },
	{ max: 1, color: "#435525", label: "1" },
	{ max: 4, color: "#657e2c", label: "2–4" },
	{ max: 9, color: "#90ba32", label: "5–9" },
	{ max: Infinity, color: "#c6ff3d", label: "10+" },
];
const missing = { color: "#4a3b62", label: "No data" };
const future = { color: "#13121d", label: "After snapshot" };

export function tradingCalendar(calendar: TradingCalendar, asOf: string) {
	const start = Date.UTC(calendar.year, 0, 1);
	const cutoff = Date.parse(asOf);
	const offset = (new Date(start).getUTCDay() + 6) % 7;
	const cells = calendar.days.map((count, index) => {
		const date = new Date(start + index * dayMs);
		const state =
			date.getTime() >= cutoff
				? "future"
				: count === null
					? "missing"
					: "covered";
		return {
			date: date.toISOString().slice(0, 10),
			label: dayFormat.format(date),
			state,
			count,
			color:
				state === "future"
					? future.color
					: state === "missing"
						? missing.color
						: levels.find(({ max }) => (count ?? 0) <= max)?.color,
		};
	});
	const months = new Map(
		Array.from({ length: 12 }, (_, month) => {
			const date = Date.UTC(calendar.year, month, 1);
			return [
				Math.floor(((date - start) / dayMs + offset) / 7),
				monthFormat.format(date),
			];
		}),
	);
	const weeks = Array.from(
		{ length: Math.ceil((cells.length + offset) / 7) },
		(_, index) => ({
			index,
			month: months.get(index),
			days: Array.from({ length: 7 }, (_, weekday) => {
				const dayIndex = index * 7 + weekday - offset;
				return { timestamp: start + dayIndex * dayMs, cell: cells[dayIndex] };
			}),
		}),
	);
	const split = weeks.findIndex((week) => week.month === "Jul");
	return {
		cells,
		weeks,
		halves: [weeks.slice(0, split), weeks.slice(split)],
		legend: [
			...levels,
			...(cells.some((cell) => cell.state === "missing") ? [missing] : []),
			...(cells.some((cell) => cell.state === "future") ? [future] : []),
		],
	};
}

export function calendarDayLabel(
	cell: ReturnType<typeof tradingCalendar>["cells"][number],
) {
	if (cell.state === "future") return "After this review’s snapshot";
	if (cell.count === null) return "No trade data for this day";
	return `${cell.count.toLocaleString("en-US")} counted ${cell.count === 1 ? "swap" : "swaps"}`;
}
