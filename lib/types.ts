export type Source = "coingecko" | "geckoterminal";
export type CallSummary = {
	endpoint: string;
	requests: number;
	cached: number;
	statuses: number[];
};
export type Highlight = {
	label: string;
	value: string;
	money?: boolean;
	percent?: boolean;
};
export type TradingCalendar = { year: number; days: (number | null)[] };
export type Slide = {
	id: string;
	label: string;
	title: string;
	value?: string;
	unit?: "usd" | "pct" | "count" | "multiple" | "text";
	privacyValue?: string;
	portrait?: string;
	description: string;
	highlights?: Highlight[];
	bars?: { label: string; value: number }[];
	trend?: number[];
	calendar?: TradingCalendar;
	tone?: "lime" | "pink" | "violet" | "mint";
};
export type Wrap = {
	slug: string;
	version: string;
	percentSlug?: string;
	redacted?: boolean;
	label: string;
	source: Source;
	sample?: string;
	asOf: string;
	notes: string[];
	slides: Slide[];
	calls: CallSummary[];
	compare: {
		roi: number | null;
		hold: number | null;
		survival: number | null;
		timing: number | null;
		tokens: number | null;
	};
};
export type Job =
	| { status: "loading"; progress: string; revision: number; teaser?: number }
	| { status: "done"; wrap: Wrap }
	| { status: "error"; message: string };
