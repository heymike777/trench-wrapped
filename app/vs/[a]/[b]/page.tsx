import { ArrowDownToLine, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BattleChallenge } from "@/components/battle-challenge";
import { Attribution, Header } from "@/components/brand";
import { battleParticipant, battleValue, compare } from "@/lib/battle";
import { getWrap } from "@/lib/wraps";

type Context = { params: Promise<{ a: string; b: string }> };
const battleImage = (a: string, b: string) =>
	`/api/og/${encodeURIComponent(a)}/vs.png?against=${encodeURIComponent(b)}`;

export async function generateMetadata({ params }: Context): Promise<Metadata> {
	const { a, b } = await params;
	const title = "Wallet vs. wallet";
	const image = {
		url: battleImage(a, b),
		width: 1200,
		height: 630,
		alt: title,
	};
	return {
		title,
		openGraph: { title, images: [image] },
		twitter: { card: "summary_large_image", title, images: [image] },
		robots: { index: false, follow: false },
	};
}

function BattleWallet({
	wallet,
	side,
	winner,
}: {
	wallet: ReturnType<typeof battleParticipant>;
	side: "left" | "right";
	winner: boolean;
}) {
	return (
		<div className="battle-wallet" data-side={side} data-winner={winner}>
			{wallet.portrait && (
				<Image
					className="battle-portrait"
					src={`/archetypes/${wallet.portrait}.png`}
					alt=""
					width={240}
					height={240}
					sizes="(max-width: 600px) 25vw, 184px"
				/>
			)}
			<strong>{wallet.label}</strong>
			{wallet.archetype && <span>{wallet.archetype}</span>}
		</div>
	);
}

export default async function Battle({ params }: Context) {
	const { a, b } = await params;
	const [first, second] = await Promise.all([getWrap(a), getWrap(b)]);
	if (!first || !second) notFound();
	const result = compare(first, second);
	const targets = Array.from(
		new Map(
			[first, second]
				.filter((wrap) => !wrap.sample)
				.map((wrap) => {
					const path = `/c/${encodeURIComponent(wrap.percentSlug ?? wrap.slug)}`;
					return [path, { label: wrap.label, path }] as const;
				}),
		).values(),
	);
	return (
		<>
			<Header />
			<main className="content-page battle-page">
				<div className="battle-intro">
					<span className="eyebrow">2026 · WALLET VS. WALLET</span>
					<h1>{result.headline}</h1>
				</div>
				<div className="battle-matchup">
					<BattleWallet
						wallet={battleParticipant(first)}
						side="left"
						winner={result.winner === "left"}
					/>
					<div className="battle-score">
						{result.scored > 0 ? (
							<>
								<strong>
									<span data-side="left">{result.a}</span>
									<span aria-hidden="true">–</span>
									<span className="sr-only"> to </span>
									<span data-side="right">{result.b}</span>
								</strong>
								<span>Rounds won</span>
							</>
						) : (
							<strong>VS</strong>
						)}
					</div>
					<BattleWallet
						wallet={battleParticipant(second)}
						side="right"
						winner={result.winner === "right"}
					/>
				</div>
				<section
					className="battle-rounds"
					aria-labelledby="battle-rounds-heading"
				>
					<div className="battle-rounds-header">
						<h2 id="battle-rounds-heading">Round results</h2>
						<span>
							{result.scored} of {result.rounds.length} scored
						</span>
					</div>
					<table className="battle-table" aria-label="Round results">
						<colgroup>
							<col />
							<col />
							<col />
						</colgroup>
						<thead className="sr-only">
							<tr>
								<th scope="col">{first.label}</th>
								<th scope="col">Round</th>
								<th scope="col">{second.label}</th>
							</tr>
						</thead>
						<tbody>
							{result.rounds.map((round) => (
								<tr key={round.key}>
									<td
										data-side="left"
										data-win={round.won === "left"}
										data-missing={round.a === null}
									>
										{battleValue(round.a, round.unit)}
										{round.won === "left" && (
											<span className="sr-only"> · Round winner</span>
										)}
									</td>
									<th scope="row">
										{round.label}
										{round.status && <span>{round.status}</span>}
									</th>
									<td
										data-side="right"
										data-win={round.won === "right"}
										data-missing={round.b === null}
									>
										{battleValue(round.b, round.unit)}
										{round.won === "right" && (
											<span className="sr-only"> · Round winner</span>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
					{result.scored < result.rounds.length && (
						<p>Unscored rounds need data from both wallets.</p>
					)}
				</section>
				<div className="battle-footer">
					<div className="wallet-alternatives">
						<Attribution source={first.source} />
						{first.source !== second.source && (
							<Attribution source={second.source} />
						)}
					</div>
					<div className="share-actions">
						{targets.length > 0 && <BattleChallenge targets={targets} />}
						<a
							className={
								targets.length > 0 ? "secondary-button" : "primary-button"
							}
							href={battleImage(a, b)}
							download="solwrap-battle.png"
						>
							<ArrowDownToLine size={17} aria-hidden /> Save battle card
						</a>
						<a
							className="secondary-button"
							href={`${battleImage(a, b)}&size=story`}
							download="solwrap-battle-story.png"
						>
							Story PNG
						</a>
						<Link href="/" className="secondary-button">
							Get your wrap <ArrowRight size={17} aria-hidden />
						</Link>
					</div>
				</div>
			</main>
		</>
	);
}
