import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Attribution, Header } from "@/components/brand";
import { compare } from "@/lib/battle";
import { getWrap } from "@/lib/wraps";

type Context = { params: Promise<{ a: string; b: string }> };
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export async function generateMetadata({ params }: Context): Promise<Metadata> {
	const { a, b } = await params;
	const title = "Wallet vs. wallet";
	const image = `/api/og/${a}/vs.png?against=${encodeURIComponent(b)}`;
	return {
		title,
		openGraph: { title, images: [image] },
		twitter: { card: "summary_large_image", title, images: [image] },
		robots: { index: false, follow: false },
	};
}

export default async function Battle({ params }: Context) {
	const { a, b } = await params;
	const [first, second] = await Promise.all([getWrap(a), getWrap(b)]);
	if (!first || !second) notFound();
	const result = compare(first, second);
	return (
		<>
			<Header />
			<main className="content-page">
				<span className="eyebrow">WALLET VS. WALLET</span>
				<h1>{result.headline}</h1>
				<p>
					Five rounds from the 2026 review. A round needs data from both sides
					to count.
				</p>
				<div className="content-panel battle-panel">
					<table>
						<thead>
							<tr>
								<th>Round</th>
								<th>{first.label}</th>
								<th>{second.label}</th>
							</tr>
						</thead>
						<tbody>
							{result.rounds.map((round) => (
								<tr key={round.key}>
									<th scope="row">{round.label}</th>
									<td data-win={round.won === "left"}>
										{round.a === null
											? "—"
											: number.format(round.a) + round.unit}
									</td>
									<td data-win={round.won === "right"}>
										{round.b === null
											? "—"
											: number.format(round.b) + round.unit}
									</td>
								</tr>
							))}
						</tbody>
						<tfoot>
							<tr>
								<th scope="row">Rounds won</th>
								<td>{result.a}</td>
								<td>{result.b}</td>
							</tr>
						</tfoot>
					</table>
				</div>
				<div className="wallet-alternatives">
					<Attribution source={first.source} />
					{first.source !== second.source && (
						<Attribution source={second.source} />
					)}
				</div>
				<div className="share-actions">
					<Link href="/" className="primary-button">
						Get your wrap
					</Link>
					<a
						className="secondary-button"
						href={`/api/og/${a}/vs.png?against=${b}`}
						download="solwrap-battle.png"
					>
						Save battle card
					</a>
				</div>
			</main>
		</>
	);
}
