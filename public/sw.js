const CACHE = "solwrap-v3";
self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) =>
				cache.addAll([
					"/offline.html",
					"/offline-story.js",
					"/date-format.mjs",
					"/icon-192.png",
					"/eclipse.webp",
				]),
			),
	);
});
self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((key) => key.startsWith("solwrap-") && key !== CACHE)
						.map((key) => caches.delete(key)),
				),
			),
	);
});
self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== "GET" || url.origin !== self.location.origin)
		return;
	if (event.request.mode === "navigate") {
		event.respondWith(
			fetch(event.request).catch(() => caches.match("/offline.html")),
		);
	} else if (
		url.pathname.startsWith("/_next/static/") ||
		[
			"/offline-story.js",
			"/date-format.mjs",
			"/icon-192.png",
			"/eclipse.webp",
			"/coingecko.png",
			"/geckoterminal.png",
		].includes(url.pathname)
	) {
		event.respondWith(
			caches.match(event.request).then(async (cached) => {
				if (cached) return cached;
				const response = await fetch(event.request);
				if (response.ok)
					await (await caches.open(CACHE)).put(event.request, response.clone());
				return response;
			}),
		);
	}
});
