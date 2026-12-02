import { type ActionGetResponse, createActionHeaders } from "@solana/actions";
import { cardUrl, storyUrl } from "@/lib/presentation";
import { getWrap } from "@/lib/wraps";

const headers = createActionHeaders({
	chainId: "mainnet",
	actionVersion: "2.4",
});
type Context = { params: Promise<{ slug: string }> };

export function OPTIONS() {
	return new Response(null, { status: 204, headers });
}

function origin(request: Request) {
	return (
		process.env.NEXT_PUBLIC_APP_URL ??
		(process.env.VERCEL_PROJECT_PRODUCTION_URL
			? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
			: new URL(request.url).origin)
	);
}

export async function GET(request: Request, { params }: Context) {
	const { slug } = await params;
	const wrap = await getWrap(slug);
	if (!wrap)
		return Response.json(
			{ message: "This wrap is unavailable." },
			{ status: 404, headers },
		);
	const title = wrap.sample
		? "Recorded Solana trading story"
		: `${wrap.label} · SolWrap 2026`;
	const source =
		wrap.source === "coingecko" ? "CoinGecko API" : "GeckoTerminal";
	const label = "Open SolWrap";
	const payload: ActionGetResponse = {
		type: "action",
		title,
		description: `View the trading recap. Data by ${source}.`,
		icon: new URL(
			cardUrl(slug, wrap.version, "summary", "og", Boolean(wrap.redacted)),
			origin(request),
		).href,
		label,
		links: {
			actions: [
				{ type: "external-link", label, href: `/api/actions/wrap/${slug}` },
			],
		},
	};
	return Response.json(payload, { headers });
}

export async function POST(request: Request, { params }: Context) {
	const { slug } = await params;
	const wrap = await getWrap(slug);
	if (!wrap)
		return Response.json(
			{ message: "This wrap is unavailable." },
			{ status: 404, headers },
		);
	return Response.json(
		{
			type: "external-link",
			externalLink: new URL(
				storyUrl(slug, "summary", Boolean(wrap.redacted)),
				origin(request),
			).href,
			message: "Open the SolWrap recap.",
		},
		{ headers },
	);
}
