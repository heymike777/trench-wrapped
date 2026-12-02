import Link from "next/link";
import { Header } from "@/components/brand";

export default function Missing() {
	return (
		<>
			<Header />
			<main className="content-page">
				<span className="eyebrow">SOLWRAP</span>
				<h1>This wrap is unavailable.</h1>
				<p>The link may have expired or the creator may have removed it.</p>
				<Link className="primary-button" href="/">
					Create a wrap
				</Link>
			</main>
		</>
	);
}
