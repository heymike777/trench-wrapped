import { CalendarDays } from "lucide-react";
import { type CSSProperties, useId, useMemo, useState } from "react";
import {
	calendarDayLabel,
	calendarWeekdays,
	tradingCalendar,
} from "@/lib/trading-calendar";
import type { TradingCalendar as CalendarData } from "@/lib/types";

export function TradingCalendar({
	data,
	asOf,
	onInspect,
}: {
	data: CalendarData;
	asOf: string;
	onInspect: () => void;
}) {
	const id = useId();
	const chart = useMemo(() => tradingCalendar(data, asOf), [data, asOf]);
	const [date, setDate] = useState(() => {
		const busiest = chart.cells.reduce(
			(peak, cell) => ((cell.count ?? -1) > (peak.count ?? -1) ? cell : peak),
			chart.cells[0],
		);
		return busiest.date;
	});
	const selected = chart.cells.find((cell) => cell.date === date);

	return (
		<figure
			className="trading-calendar"
			aria-label={`${data.year} trading calendar`}
		>
			<div
				className="calendar-year"
				aria-hidden="true"
				style={{ "--calendar-week-count": chart.weeks.length } as CSSProperties}
			>
				{chart.halves.map((weeks) => (
					<div className="calendar-half" key={weeks[0].index}>
						<div className="calendar-weekdays">
							{calendarWeekdays.map((weekday) => (
								<span key={weekday}>{weekday}</span>
							))}
						</div>
						<div
							className="calendar-weeks"
							style={{
								gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))`,
							}}
						>
							{weeks.map((week) => (
								<div className="calendar-week" key={week.index}>
									<span className="calendar-month">{week.month}</span>
									{week.days.map(({ cell, timestamp }) =>
										cell ? (
											<span
												key={cell.date}
												className="calendar-cell"
												data-date={cell.date}
												data-state={cell.state}
												data-selected={cell.date === date}
												title={`${cell.label} · ${calendarDayLabel(cell)}`}
												style={{ backgroundColor: cell.color }}
											/>
										) : (
											<span className="calendar-cell" key={timestamp} />
										),
									)}
								</div>
							))}
						</div>
					</div>
				))}
			</div>
			<div className="calendar-legend">
				<span>Swaps per day</span>
				{chart.legend.map(({ color, label }) => (
					<span key={label}>
						<i aria-hidden="true" style={{ backgroundColor: color }} />
						{label}
					</span>
				))}
			</div>
			<div className="calendar-inspect">
				<label htmlFor={id}>Inspect a day</label>
				<div className="calendar-date-picker">
					<span aria-hidden="true">{selected?.label ?? "Choose a date"}</span>
					<CalendarDays size={16} aria-hidden />
					<input
						id={id}
						type="date"
						min={`${data.year}-01-01`}
						max={`${data.year}-12-31`}
						value={date}
						onFocus={onInspect}
						onClick={(event) => {
							try {
								event.currentTarget.showPicker?.();
							} catch {
								// The browser's native date input remains available.
							}
						}}
						onChange={(event) => setDate(event.target.value)}
					/>
				</div>
				<output htmlFor={id}>
					{selected
						? calendarDayLabel(selected)
						: "Choose a date in the review year"}
				</output>
			</div>
		</figure>
	);
}
