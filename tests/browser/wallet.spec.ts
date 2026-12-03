import { expect, test } from "@playwright/test";

test("wallet picker shows detected wallets and fills the public address after approval", async ({
	page,
}) => {
	const address = "11111111111111111111111111111111";
	await page.addInitScript((address) => {
		window.addEventListener(
			"wallet-standard:app-ready",
			(event) => {
				const { register } = (
					event as CustomEvent<{ register: (...wallets: unknown[]) => void }>
				).detail;
				const icon = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#ad8bff"/></svg>')}`;
				register(
					{
						name: "Test Solana Wallet",
						icon,
						chains: ["solana:mainnet"],
						features: {
							"standard:connect": {
								connect: () =>
									new Promise((resolve) => {
										window.addEventListener(
											"test-wallet-approve",
											() =>
												resolve({
													accounts: [{ address, chains: ["solana:mainnet"] }],
												}),
											{ once: true },
										);
									}),
							},
						},
					},
					{
						name: "Locked Wallet",
						chains: ["solana:mainnet"],
						features: {
							"standard:connect": {
								connect: async () => {
									throw new Error("Locked");
								},
							},
						},
					},
				);
			},
			{ once: true },
		);
	}, address);
	await page.goto("/");
	const trigger = page.getByRole("button", { name: "Connect wallet" });
	await trigger.click();
	const picker = page.getByRole("dialog", { name: "Connect wallet" });
	const wallet = picker.getByRole("button", { name: "Test Solana Wallet" });
	await expect(wallet).toBeVisible();
	await expect(wallet.locator("img")).toHaveJSProperty("naturalWidth", 32);
	await page.keyboard.press("Escape");
	await expect(picker).toBeHidden();
	await expect(trigger).toBeFocused();
	await trigger.click();
	await picker.getByRole("button", { name: "Locked Wallet" }).click();
	await expect(
		page
			.getByRole("alert")
			.filter({ hasText: "Couldn’t connect to Locked Wallet" }),
	).toBeVisible();
	await trigger.click();
	await wallet.click();
	await expect(picker).toBeHidden();
	await expect(
		page.getByRole("button", { name: "Waiting for wallet…" }),
	).toBeDisabled();
	await page.evaluate(() =>
		window.dispatchEvent(new Event("test-wallet-approve")),
	);
	const input = page.getByLabel("Your Solana wallet");
	await expect(input).toHaveValue(address);
	await expect(input).toBeFocused();
});

test("wallet picker offers manual entry when the browser has no wallets", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Connect wallet" }).click();
	const picker = page.getByRole("dialog", { name: "Connect wallet" });
	await expect(picker.getByText("No wallets detected")).toBeVisible();
	await picker.getByRole("button", { name: "Enter address manually" }).click();
	await expect(picker).toBeHidden();
	await expect(page.getByLabel("Your Solana wallet")).toBeFocused();
});
