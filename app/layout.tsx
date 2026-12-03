import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/service-worker";

const appUrl =
	process.env.NEXT_PUBLIC_APP_URL ||
	(process.env.VERCEL_PROJECT_PRODUCTION_URL
		? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
		: "http://localhost:3000");
export const metadata: Metadata = {
	metadataBase: new URL(appUrl),
	title: { default: "SolWrap · Your 2026 on Solana", template: "%s · SolWrap" },
	description:
		"Rewind your Solana trading year, from the first swap to the trades that defined it.",
	appleWebApp: {
		capable: true,
		title: "SolWrap",
		statusBarStyle: "black-translucent",
	},
};

export const viewport: Viewport = {
	themeColor: "#0B0B12",
	colorScheme: "dark",
	viewportFit: "cover",
};

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en">
			<body>
				{children}
				<RegisterServiceWorker />
			</body>
		</html>
	);
}
