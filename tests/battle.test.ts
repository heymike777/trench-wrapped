import { expect, it } from "vitest";
import sample from "../fixtures/sample.json";
import { battleValue, compare } from "../lib/battle";
import type { Wrap } from "../lib/types";

it("keeps ties and unscored rounds distinct from wins and losses", () => {
	const left = {
		...(sample as Wrap),
		label: "Left",
		compare: { roi: 18, hold: null, survival: null, timing: 6, tokens: 10 },
	};
	const right = {
		...left,
		label: "Right",
		compare: { roi: -4, hold: 0.05, survival: null, timing: 6, tokens: 23 },
	};
	const draw = compare(left, right);
	expect(draw).toMatchObject({
		a: 1,
		b: 1,
		scored: 3,
		winner: null,
		headline: "It’s a draw.",
	});
	expect(draw.rounds.map(({ status, won }) => status ?? won)).toEqual([
		"left",
		"Unscored",
		"Unscored",
		"Tie",
		"right",
	]);
	right.compare.timing = 8;
	expect(compare(left, right)).toMatchObject({
		a: 1,
		b: 2,
		scored: 3,
		winner: "right",
	});
	expect(battleValue(right.compare.hold, " h")).toBe("3 min");
});
