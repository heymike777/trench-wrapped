import type { Wrap } from "./types";

export function compare(first: Wrap, second: Wrap) {
  const rules = [
    { key: "roi", label: "Net ROI", unit: "%" },
    { key: "hold", label: "Median hold", unit: " h" },
    { key: "survival", label: "Crash survival rate", unit: "%" },
    { key: "timing", label: "Best-timed buy", unit: "×" },
    { key: "tokens", label: "Tokens tried", unit: "" },
  ] as const;
  const rounds = rules.map(({ key, label, unit }) => {
    const a = first.compare[key];
    const b = second.compare[key];
    const won = a === null || b === null || a === b ? null : a > b ? "left" : "right";
    return { key, label, won, unit, a, b };
  });
  const a = rounds.filter((round) => round.won === "left").length;
  const b = rounds.filter((round) => round.won === "right").length;
  const comparable = rounds.some((round) => round.a !== null && round.b !== null);
  const headline = comparable ? a === b ? "It’s a draw." : `${a > b ? first.label : second.label} takes it.` : "Awaiting comparable data.";
  return { rounds, a, b, headline };
}
