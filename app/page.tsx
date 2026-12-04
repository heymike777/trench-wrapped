import {
	Activity,
	ChartNoAxesCombined,
	Fingerprint,
	Orbit,
} from "lucide-react";
import Image from "next/image";
import { Header, Footer } from "@/components/brand";
import { WalletForm } from "@/components/wallet-form";
import { liveWalletsEnabled } from "@/lib/live-config";
import { END, START } from "@/lib/ledger/windows";
import { formatDate } from "@/public/date-format.mjs";

export const dynamic = "force-dynamic";

export default function Home() {
	return (
		<>
			<Header />
			<main className="frame landing">
				<section className="hero">
					<div className="hero-content">
						<div className="eyebrow">
							<span className="signal-dot" /> 2026 SOLANA YEAR IN REVIEW
						</div>
						<h1>
							Your Solana.
							<br />
							Your year.
							<br />
							<em>Wrapped.</em>
						</h1>
						<p>
							Every swap tells a story. Rewind your trades, see what you
							actually made, and find out what kind of trader you were.
						</p>
						<WalletForm liveConfigured={liveWalletsEnabled} />
					</div>
					<div className="hero-art" aria-hidden="true">
						<Image
							src="/eclipse.webp"
							alt=""
							fill
							sizes="(max-width: 700px) 100vw, 48vw"
							priority
						/>
						<div className="art-overlay" />
						<div className="art-top">
							<Orbit size={20} />
							<span>
								SOLANA
								<br />
								2026
							</span>
						</div>
						<div className="art-number">
							26<span>.</span>
						</div>
						<div className="art-bottom">
							<span>
								{formatDate(START)} – {formatDate(END - 1)} · UTC
							</span>
							<span className="orbit-bars" />
						</div>
					</div>
				</section>
				<section className="benefits" aria-label="Inside your recap">
					<div>
						<ChartNoAxesCombined />
						<span>
							<b>What you made</b>
							<small>Matched realized and estimated open PnL</small>
						</span>
					</div>
					<div>
						<Activity />
						<span>
							<b>Where you traded</b>
							<small>Tokens, timing, and your favorite venues</small>
						</span>
					</div>
					<div>
						<Fingerprint />
						<span>
							<b>How you traded</b>
							<small>Your trading archetype and share cards</small>
						</span>
					</div>
				</section>
			</main>
			<Footer />
		</>
	);
}
