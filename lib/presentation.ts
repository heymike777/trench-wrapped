import { formatDatesInText } from "../public/date-format.mjs";
import type { Highlight, Slide } from "./types";

const usd = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 2,
});
const compactUsd = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	notation: "compact",
	maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const number = (raw: string) => Number(raw);
const money = (value: string) =>
	Number.isFinite(number(value))
		? (Math.abs(number(value)) >= 100_000 ? compactUsd : usd).format(
				number(value),
			)
		: "Unavailable";
export const pct = (value: string | number) =>
	Number.isFinite(Number(value))
		? `${decimal.format(Number(value))}%`
		: "Unavailable";

export function display(slide: Slide, hideMoney = false) {
	if (slide.unit === "usd" && hideMoney)
		return slide.privacyValue === undefined
			? "Hidden"
			: pct(slide.privacyValue);
	if (slide.value === undefined) return "";
	switch (slide.unit) {
		case "usd":
			return (number(slide.value) > 0 ? "+" : "") + money(slide.value);
		case "pct":
			return pct(slide.value);
		case "count":
			return integer.format(number(slide.value));
		case "multiple":
			return `${decimal.format(number(slide.value))}×`;
		default:
			return slide.value;
	}
}
export function displayHighlight(detail: Highlight) {
	return detail.money
		? money(detail.value)
		: detail.percent
			? pct(detail.value)
			: formatDatesInText(detail.value);
}

export function cardUrl(
	slug: string,
	version: string,
	card: string,
	size = "og",
	hideMoney = false,
) {
	return `/api/og/${slug}/${card}.png?size=${size}&v=${version}${hideMoney ? "&mode=pct" : ""}`;
}

export function storyUrl(slug: string, slide = "", hideMoney = false) {
	const search = new URLSearchParams();
	if (slide && slide !== "intro") search.set("s", slide);
	if (hideMoney) search.set("mode", "pct");
	return `/w/${slug}${search.size ? `?${search.toString()}` : ""}`;
}
