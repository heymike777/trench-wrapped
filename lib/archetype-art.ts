const portraits = new Set([
	"machine",
	"sniper",
	"scalper",
	"rug-whisperer",
	"exit-liquidity",
	"diamond",
	"paper",
	"blue-chip",
	"explorer",
	"night-owl",
	"trencher",
]);

export function hasPortrait(id?: string) {
	return typeof id === "string" && portraits.has(id);
}
