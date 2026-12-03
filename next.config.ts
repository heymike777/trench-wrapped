import type { NextConfig } from "next";

const config: NextConfig = {
	poweredByHeader: false,
	outputFileTracingIncludes: {
		"/api/og/**": [
			"./public/eclipse-card.jpg",
			"./public/coingecko.png",
			"./public/geckoterminal.png",
			"./public/card-portraits/*.png",
			"./public/fonts/SpaceGrotesk-*.ttf",
		],
	},
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{
						key: "Permissions-Policy",
						value: "camera=(), microphone=(), geolocation=()",
					},
				],
			},
			{
				source: "/sw.js",
				headers: [{ key: "Cache-Control", value: "no-cache" }],
			},
		];
	},
};

export default config;
