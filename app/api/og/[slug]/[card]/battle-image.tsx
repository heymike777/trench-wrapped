import type { CSSProperties } from "react";
import {
	type battleParticipant,
	battleValue,
	type compare,
} from "@/lib/battle";
import type { Source } from "@/lib/types";

const ink = "#0b0b12";
const white = "#f7f6fb";
const muted = "#b7b2c5";
const border = "#302c40";
const lime = "#c6ff3d";
const violet = "#ad8bff";
const row: CSSProperties = { display: "flex", alignItems: "center" };
const column: CSSProperties = { display: "flex", flexDirection: "column" };

type Wallet = ReturnType<typeof battleParticipant> & { art?: string };

function Fighter({
	wallet,
	side,
	winner,
	story,
}: {
	wallet: Wallet;
	side: "left" | "right";
	winner: boolean;
	story: boolean;
}) {
	const left = side === "left";
	const accent = left ? lime : violet;
	const tint = left ? "#27321a" : "#2d2046";
	const size = story ? 280 : 132;
	return (
		<div
			style={{
				...row,
				flexDirection: story ? "column" : left ? "row" : "row-reverse",
				justifyContent: "center",
				flex: 1,
				minWidth: 0,
				height: story ? 420 : 146,
				gap: story ? 12 : 8,
				padding: story ? "20px 14px" : "0 12px",
				borderRadius: story ? 28 : 18,
				border: `1px solid ${winner ? accent : border}`,
				backgroundImage: `radial-gradient(ellipse at ${story ? "50% 32%" : left ? "15% 50%" : "85% 50%"}, ${tint}, #15141e 82%)`,
				overflow: "hidden",
			}}
		>
			{wallet.art && <img src={wallet.art} width={size} height={size} alt="" />}
			<div
				style={{
					...column,
					alignItems: story ? "center" : left ? "flex-start" : "flex-end",
					textAlign: story ? "center" : left ? "left" : "right",
					gap: story ? 8 : 5,
					minWidth: 0,
					maxWidth: story ? 328 : wallet.art ? 266 : 400,
				}}
			>
				<span
					style={{
						color: winner ? accent : white,
						fontWeight: 700,
						fontSize: story ? 36 : 28,
						lineHeight: 1.05,
					}}
				>
					{wallet.label}
				</span>
				{wallet.archetype && (
					<span style={{ color: muted, fontSize: story ? 24 : 17 }}>
						{wallet.archetype}
					</span>
				)}
			</div>
		</div>
	);
}

function RoundValue({
	value,
	unit,
	won,
	accent,
	story,
}: {
	value: number | null;
	unit: string;
	won: boolean;
	accent: string;
	story: boolean;
}) {
	const label = battleValue(value, unit);
	const size = story ? 39 : 24;
	return (
		<div
			style={{
				...row,
				justifyContent: "center",
				gap: story ? 12 : 8,
				flex: 1,
				minWidth: 0,
				color: won ? accent : value === null ? muted : white,
				fontWeight: won ? 700 : 400,
				fontSize: label.length > 12 ? size * 0.75 : size,
			}}
		>
			{won && (
				<span
					style={{
						width: story ? 9 : 6,
						height: story ? 9 : 6,
						borderRadius: 8,
						background: accent,
					}}
				/>
			)}
			{label}
		</div>
	);
}

export function BattleImage({
	match,
	left,
	right,
	marks,
	host,
	width,
	height,
}: {
	match: ReturnType<typeof compare>;
	left: Wallet;
	right: Wallet;
	marks: { source: Source; src: string }[];
	host: string;
	width: number;
	height: number;
}) {
	const story = height > width;
	return (
		<div
			style={{
				...column,
				width,
				height,
				justifyContent: "space-between",
				background: ink,
				color: white,
				fontFamily: "Space Grotesk",
				padding: story ? "130px 64px 160px" : "27px 44px",
			}}
		>
			<div
				style={{
					...row,
					justifyContent: "space-between",
					borderBottom: `1px solid ${border}`,
					paddingBottom: story ? 24 : 10,
				}}
			>
				<span
					style={{ color: lime, fontWeight: 700, fontSize: story ? 42 : 27 }}
				>
					SolWrap.
				</span>
				<span
					style={{
						color: muted,
						letterSpacing: story ? 3 : 2,
						fontSize: story ? 22 : 14,
					}}
				>
					2026 · WALLET VS. WALLET
				</span>
			</div>
			<div style={{ ...column, gap: story ? 34 : 12 }}>
				<div
					style={{
						...row,
						justifyContent: "center",
						fontSize: story ? 60 : 38,
						fontWeight: 700,
						lineHeight: 1.08,
						letterSpacing: -1,
					}}
				>
					{match.headline}
				</div>
				<div style={{ ...row, gap: story ? 10 : 8 }}>
					<Fighter
						wallet={left}
						side="left"
						winner={match.winner === "left"}
						story={story}
					/>
					<div
						style={{
							...column,
							alignItems: "center",
							justifyContent: "center",
							flexShrink: 0,
							gap: story ? 12 : 5,
							width: story ? 190 : 170,
						}}
					>
						{match.scored ? (
							<div
								style={{
									...row,
									gap: story ? 12 : 9,
									lineHeight: 1,
									fontSize: story ? 84 : 62,
									fontWeight: 700,
								}}
							>
								<span style={{ color: lime }}>{match.a}</span>
								<span style={{ color: muted, fontSize: story ? 42 : 31 }}>
									–
								</span>
								<span style={{ color: violet }}>{match.b}</span>
							</div>
						) : (
							<span
								style={{
									color: muted,
									fontSize: story ? 64 : 48,
									fontWeight: 700,
								}}
							>
								VS
							</span>
						)}
						{match.scored > 0 && (
							<span
								style={{
									color: muted,
									fontSize: story ? 20 : 13,
									letterSpacing: 1.5,
								}}
							>
								ROUNDS WON
							</span>
						)}
					</div>
					<Fighter
						wallet={right}
						side="right"
						winner={match.winner === "right"}
						story={story}
					/>
				</div>
			</div>
			<div style={column}>
				<div
					style={{
						...row,
						justifyContent: "space-between",
						marginBottom: story ? 18 : 8,
					}}
				>
					<span style={{ fontSize: story ? 34 : 21, fontWeight: 700 }}>
						Round results
					</span>
					<span
						style={{ fontSize: story ? 25 : 16, color: muted }}
					>{`${match.scored} of ${match.rounds.length} scored`}</span>
				</div>
				{match.rounds.map((round, index) => (
					<div
						key={round.key}
						style={{
							...row,
							height: story ? 102 : 42,
							borderTop: `1px solid ${border}`,
							background: index % 2 === 0 ? "#171623" : "#11101a",
						}}
					>
						<RoundValue
							value={round.a}
							unit={round.unit}
							won={round.won === "left"}
							accent={lime}
							story={story}
						/>
						<div
							style={{
								...column,
								alignItems: "center",
								justifyContent: "center",
								width: "38%",
								fontSize: story ? 30 : 17,
								lineHeight: 1.06,
								fontWeight: 700,
								gap: story ? 6 : 1,
							}}
						>
							<span>{round.label}</span>
							{round.status && (
								<span
									style={{
										fontSize: story ? 23 : 12,
										color: muted,
										fontWeight: 400,
									}}
								>
									{round.status}
								</span>
							)}
						</div>
						<RoundValue
							value={round.b}
							unit={round.unit}
							won={round.won === "right"}
							accent={violet}
							story={story}
						/>
					</div>
				))}
			</div>
			<div
				style={{
					...row,
					flexWrap: story ? "wrap" : "nowrap",
					justifyContent: "space-between",
					gap: story ? 22 : 12,
					paddingTop: story ? 20 : 10,
					borderTop: `1px solid ${border}`,
					color: muted,
					fontSize: story ? 22 : 15,
				}}
			>
				<div style={{ ...row, gap: story ? 22 : 15 }}>
					{marks.map(({ source, src }) => (
						<div key={source} style={{ ...row, gap: story ? 10 : 6 }}>
							<img
								src={src}
								width={story ? 28 : 19}
								height={story ? 28 : 19}
								alt=""
							/>
							{source === "coingecko"
								? "Data by CoinGecko API"
								: "Data by GeckoTerminal"}
						</div>
					))}
				</div>
				<span>{host}</span>
			</div>
		</div>
	);
}
