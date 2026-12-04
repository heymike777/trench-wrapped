import { expect, it } from "vitest";
import { displayHighlight } from "../lib/presentation";
import { formatDate, formatDatesInText } from "../public/date-format.mjs";

it("formats dates consistently in UTC, including dates on saved recaps", () => {
	expect(formatDate("2026-12-03T22:30:00-03:00")).toBe("Dec 4, 2026");
	expect(displayHighlight({ label: "Busiest day", value: "2026-04-25" })).toBe(
		"Apr 25, 2026",
	);
	expect(formatDatesInText("From 2026-01-01 to 2026-12-04 (UTC).")).toBe(
		"From Jan 1, 2026 to Dec 4, 2026 (UTC).",
	);
	expect(
		formatDatesInText("Invalid date 2026-02-31 or ID abc2026-12-04-x."),
	).toBe("Invalid date 2026-02-31 or ID abc2026-12-04-x.");
});
