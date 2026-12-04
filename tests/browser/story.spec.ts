import { expect, test } from "@playwright/test";

test("mobile landing, wallet validation, recorded story and downloadable cards", async ({
	page,
	request,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: /Your Solana/ }),
	).toBeVisible();
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(390);
	const wallet = page.getByLabel("Your Solana wallet");
	expect(
		await wallet.evaluate((input) =>
			parseFloat(getComputedStyle(input).fontSize),
		),
	).toBeGreaterThanOrEqual(16);
	await expect(wallet).toHaveAttribute("enterkeyhint", "go");
	await wallet.fill("invalid");
	await wallet.press("Enter");
	await expect(page.locator("#wallet-error")).toContainText("valid Solana");
	await expect(
		page.getByRole("link", {
			name: /view sample|try a sample/i,
			includeHidden: true,
		}),
	).toHaveCount(0);
	expect((await request.get("/demo")).status()).toBe(404);
	await page.goto("/w/sample");
	await expect(
		page.getByRole("heading", { name: "A wallet in the trenches." }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Data by GeckoTerminal" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Next", exact: true }).click();
	await expect(
		page.getByRole("heading", { name: "The year in swaps." }),
	).toBeVisible();
	await expect(page.locator(".story-highlights")).toContainText("Dec 2, 2026");
	await page.getByRole("button", { name: "Matched realized PnL" }).click();
	await expect(page.locator(".story-value")).toContainText("$");
	await page.getByRole("button", { name: "Hide dollar amounts" }).click();
	await expect(page.locator(".story-value")).toHaveText("Hidden");

	const download = await page
		.getByRole("link", { name: "Save image" })
		.getAttribute("href");
	if (!download) throw new Error("Missing download URL");
	expect(download).toContain("mode=pct");
	for (const [url, width, height] of [
		[download, 1080, 1920],
		["/api/og/sample/summary.png?size=og", 1200, 630],
		["/api/og/sample/summary.png?size=story", 1080, 1920],
	] as const) {
		const response = await request.get(url);
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toMatch(/image\/png/);
		const body = await response.body();
		expect(body.byteLength).toBeLessThanOrEqual(600_000);
		expect(body.readUInt32BE(16)).toBe(width);
		expect(body.readUInt32BE(20)).toBe(height);
	}

	await page.evaluate(() => {
		window.open = ((url: string) => {
			document.body.dataset.intent = url;
			return null;
		}) as typeof window.open;
	});
	await page.getByRole("button", { name: "Share on X" }).click();
	const intentUrl = await page.locator("body").getAttribute("data-intent");
	if (!intentUrl) throw new Error("Missing X intent");
	const intent = new URL(intentUrl);
	expect(intent.origin + intent.pathname).toBe("https://x.com/intent/post");
	const share = intent.searchParams.get("url");
	if (!share) throw new Error("Missing share URL");
	expect(new URL(share).searchParams.get("mode")).toBe("pct");
});

test("story portraits stay clear of stats on narrow and wide screens", async ({
	page,
}) => {
	for (const slide of ["summary", "archetype"]) {
		await page.goto(`/w/sample?s=${slide}`);
		const card = page.locator("article.story-card");
		const portrait = card.locator(".story-portrait");
		await expect(portrait).toBeVisible();

		for (const width of [375, 768, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			const art = await portrait.boundingBox();
			const content = await card.locator(".story-main").boundingBox();
			const footer = await card.locator(".story-credit").boundingBox();
			if (!art || !content || !footer) throw new Error("Missing story layout");

			if (width === 375) {
				expect(art.y).toBeGreaterThan(content.y + content.height);
			} else {
				expect(art.x).toBeGreaterThan(content.x + content.width);
			}
			expect(art.y + art.height).toBeLessThan(footer.y);
		}
	}
});

test("data surfaces and battle card are attributed and unavailable wraps have a recovery path", async ({
	page,
	request,
}) => {
	for (const [path, title] of [
		["/methodology", "Methodology."],
		["/insights", "State of Solana Degens 2026."],
		["/vs/sample/sample-heavy", "Awaiting comparable data."],
	]) {
		await page.goto(path);
		await expect(
			page.getByRole("heading", { name: title, exact: true }),
		).toBeVisible();
		await expect(page.locator("main .attribution").first()).toBeVisible();
	}
	await expect(page.getByText("0 of 5 scored")).toBeVisible();
	const rounds = page.getByRole("table", { name: "Round results" });
	await expect(rounds.getByText("Unscored", { exact: true })).toHaveCount(5);
	const download = await page
		.getByRole("link", { name: "Save battle card" })
		.getAttribute("href");
	const storyDownload = await page
		.getByRole("link", { name: "Story PNG" })
		.getAttribute("href");
	if (!download || !storyDownload)
		throw new Error("Missing battle card download URL");
	for (const [url, width, height] of [
		[download, 1200, 630],
		[storyDownload, 1080, 1920],
	] as const) {
		const response = await request.get(url);
		expect(response.ok()).toBeTruthy();
		expect(response.headers()["content-type"]).toMatch(/image\/png/);
		const body = await response.body();
		expect(body.byteLength).toBeLessThanOrEqual(600_000);
		expect(body.readUInt32BE(16)).toBe(width);
		expect(body.readUInt32BE(20)).toBe(height);
	}
	await page.goto("/w/invalid");
	await expect(
		page.getByRole("heading", { name: "This wrap is unavailable." }),
	).toBeVisible();
});

test("read-only Solana Action returns attributed metadata and links to the recap", async ({
	request,
}) => {
	const path = "/api/actions/wrap/sample";
	const response = await request.get(path);
	expect(response.ok()).toBeTruthy();
	expect(response.headers()["access-control-allow-origin"]).toBe("*");
	const metadata = await response.json();
	expect(metadata.description).toMatch(/Data by GeckoTerminal/);
	expect(metadata.links.actions[0].type).toBe("external-link");
	const action = await request.post(path);
	expect(action.ok()).toBeTruthy();
	expect(new URL((await action.json()).externalLink).pathname).toBe(
		"/w/sample",
	);
});

test("the last viewed story is available offline without an install button", async ({
	page,
	context,
}) => {
	await page.goto("/w/sample");
	await expect(
		page.getByRole("heading", { name: "A wallet in the trenches." }),
	).toBeVisible();
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await page.reload();
	await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
	expect(
		await page.evaluate(() =>
			window.dispatchEvent(
				new Event("beforeinstallprompt", { cancelable: true }),
			),
		),
	).toBe(true);
	await expect(
		page.getByRole("button", { name: "Install SolWrap" }),
	).toHaveCount(0);
	await context.setOffline(true);
	await page.goto("/w/sample");
	await expect(page.getByText("Last viewed story")).toBeVisible();
	await expect(page.locator("#saved-position")).toContainText(
		"Dec 2, 2026 UTC",
	);
	await page.getByRole("button", { name: "Next" }).click();
	await expect(
		page.getByRole("heading", { name: "The year in swaps." }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Data by GeckoTerminal" }),
	).toBeVisible();
});

test("wallet controls wait for hydration on a cold load", async ({ page }) => {
	let unblock = () => {};
	const scriptsReady = new Promise<void>((resolve) => {
		unblock = resolve;
	});
	await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
		await scriptsReady;
		await route.continue();
	});
	const wallet = page.getByLabel("Your Solana wallet");
	const submit = page.getByRole("button", { name: "Reveal my wrap" });
	try {
		await page.goto("/", { waitUntil: "commit" });
		await expect(wallet).toBeDisabled();
		await expect(submit).toBeDisabled();
	} finally {
		unblock();
	}
	await expect(wallet).toBeEnabled();
	await expect(submit).toBeEnabled();
});
