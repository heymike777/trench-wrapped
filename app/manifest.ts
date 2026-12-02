import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
	return {
		id: "/",
		name: "SolWrap · Solana Year in Review",
		short_name: "SolWrap",
		description: "Your 2026 on Solana, wrapped.",
		start_url: "/",
		display: "standalone",
		background_color: "#0B0B12",
		theme_color: "#0B0B12",
		icons: [
			{
				src: "/icon-192.png",
				sizes: "192x192",
				type: "image/png",
				purpose: "any",
			},
			{
				src: "/icon-512.png",
				sizes: "512x512",
				type: "image/png",
				purpose: "any",
			},
			{
				src: "/maskable-512.png",
				sizes: "512x512",
				type: "image/png",
				purpose: "maskable",
			},
		],
	};
}
