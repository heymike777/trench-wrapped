import { calendarWeekdays, tradingCalendar } from "@/lib/trading-calendar";
import type { TradingCalendar } from "@/lib/types";

export function CalendarImage({
	data,
	asOf,
	story,
}: {
	data: TradingCalendar;
	asOf: string;
	story: boolean;
}) {
	const chart = tradingCalendar(data, asOf);
	const groups = story ? chart.halves : [chart.weeks];
	const cellSize = story ? 28 : 15;
	const gap = story ? 4 : 3;
	const monthHeight = story ? 30 : 17;
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: story ? 26 : 12,
				marginTop: story ? 40 : 22,
			}}
		>
			{groups.map((weeks) => (
				<div key={weeks[0].index} style={{ display: "flex", gap }}>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap,
							width: story ? 49 : 34,
							paddingTop: monthHeight + gap,
						}}
					>
						{calendarWeekdays.map((day, index) => (
							<div
								key={day}
								style={{
									display: "flex",
									alignItems: "center",
									height: cellSize,
									color: "#b7b2c5",
									fontSize: story ? 18 : 12,
								}}
							>
								{index % 2 === 0 ? day : ""}
							</div>
						))}
					</div>
					{weeks.map((week) => (
						<div
							key={week.index}
							style={{
								display: "flex",
								flexDirection: "column",
								gap,
								width: cellSize,
							}}
						>
							<div
								style={{
									display: "flex",
									height: monthHeight,
									color: "#b7b2c5",
									fontSize: story ? 22 : 14,
									whiteSpace: "nowrap",
								}}
							>
								{week.month}
							</div>
							{week.days.map(({ cell, timestamp }) => (
								<div
									key={timestamp}
									style={{
										width: cellSize,
										height: cellSize,
										borderRadius: story ? 4 : 2,
										background: cell?.color ?? "transparent",
									}}
								/>
							))}
						</div>
					))}
				</div>
			))}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					flexWrap: "wrap",
					gap: story ? 16 : 12,
					fontSize: story ? 20 : 15,
					color: "#b7b2c5",
				}}
			>
				<span>Swaps per UTC day</span>
				{chart.legend.map(({ color, label }) => (
					<div
						key={label}
						style={{ display: "flex", alignItems: "center", gap: 5 }}
					>
						<div
							style={{
								width: story ? 14 : 10,
								height: story ? 14 : 10,
								borderRadius: 2,
								border: "1px solid #393548",
								background: color,
							}}
						/>
						<span>{label}</span>
					</div>
				))}
			</div>
		</div>
	);
}
