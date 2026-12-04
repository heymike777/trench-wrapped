import { formatDate, formatDatesInText } from "./date-format.mjs";

const root = document.querySelector("#saved");
const title = document.querySelector("#saved-title");
const value = document.querySelector("#saved-value");
const detail = document.querySelector("#saved-detail");
const attribution = document.querySelector("#saved-source");
const status = document.querySelector("#saved-position");
const back = document.querySelector("#saved-back");
const next = document.querySelector("#saved-next");

try {
	const saved = JSON.parse(localStorage.getItem("solwrap:offline") ?? "null");
	if (saved && Array.isArray(saved.slides) && saved.slides.length) {
		let current = 0;
		function draw() {
			const slide = saved.slides[current];
			title.textContent = slide.title;
			value.textContent = slide.value;
			detail.textContent = formatDatesInText(slide.description);
			status.textContent = `${current + 1} / ${saved.slides.length} · ${formatDate(saved.asOf)} UTC`;
			back.disabled = current === 0;
			next.disabled = current === saved.slides.length - 1;
		}
		const source = saved.source === "geckoterminal";
		attribution.textContent = source
			? "Data by GeckoTerminal"
			: "Data by CoinGecko API";
		attribution.href = source
			? "https://www.geckoterminal.com/"
			: "https://www.coingecko.com/en/api";
		back.addEventListener("click", () => {
			if (current > 0) {
				current--;
				draw();
			}
		});
		next.addEventListener("click", () => {
			if (current < saved.slides.length - 1) {
				current++;
				draw();
			}
		});
		draw();
		root.hidden = false;
	}
} catch {
	// The reconnect link is usable if storage is disabled or the saved recap is unreadable.
}
