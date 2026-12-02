import { ArrowUpRight, Orbit } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Source } from "@/lib/types";

export function Brand() {
	return (
		<Link href="/" className="brand" aria-label="SolWrap home">
			<span className="brand-mark">
				<Orbit size={23} strokeWidth={2.2} />
			</span>
			<span>
				SolWrap<span className="brand-period">.</span>
			</span>
		</Link>
	);
}

export function Header() {
	return (
		<header className="site-header frame">
			<Brand />
			<nav aria-label="Main navigation">
				<Link href="/insights">Insights</Link>
				<Link href="/methodology">Methodology</Link>
				<Link href="/demo" className="nav-sample">
					View sample <ArrowUpRight size={14} aria-hidden />
				</Link>
			</nav>
		</header>
	);
}

export function Attribution({ source = "coingecko" }: { source?: Source }) {
	const publicSource = source === "geckoterminal";
	return (
		<a
			className="attribution"
			href={
				publicSource
					? "https://www.geckoterminal.com/?utm_source=solwrap&utm_medium=referral"
					: "https://www.coingecko.com/en/api?utm_source=solwrap&utm_medium=referral"
			}
		>
			<Image
				src={publicSource ? "/geckoterminal.png" : "/coingecko.png"}
				width={20}
				height={20}
				alt=""
				unoptimized
			/>
			{publicSource ? "Data by GeckoTerminal" : "Data by CoinGecko API"}
		</a>
	);
}

export function Footer() {
	return (
		<footer className="site-footer frame">
			<Attribution />
			<p>Trading estimates before network fees. For informational use.</p>
			<Link href="/methodology">
				How it works <ArrowUpRight size={13} aria-hidden />
			</Link>
		</footer>
	);
}
