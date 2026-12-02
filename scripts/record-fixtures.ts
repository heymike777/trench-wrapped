import { mkdir, writeFile } from "node:fs/promises";
import { generateWrap } from "../lib/live";
import { isAddress } from "../lib/wallet";

const address = process.argv[2] ?? "";
const label = process.argv[3] ?? "";
if (
	process.env.CG_MODE !== "record" ||
	!isAddress(address) ||
	!/^[a-z0-9-]{1,30}$/.test(label)
) {
	console.error(
		"Usage: CG_MODE=record pnpm record <approved-wallet> <fixture-name>",
	);
	process.exit(1);
}
generateWrap(label, address, "UTC", async (progress) => console.error(progress))
	.then(async (wrap) => {
		const sample = `Recorded sample · ${wrap.asOf.slice(0, 10)}`;
		const clean = {
			...wrap,
			label: "Recorded sample",
			sample,
			notes: [
				...wrap.notes,
				"Only the derived recap is retained. The source wallet and raw API rows were removed.",
			],
		};
		await mkdir(".solwrap/recorded", { recursive: true, mode: 0o700 });
		await writeFile(
			`.solwrap/recorded/${label}.json`,
			`${JSON.stringify(clean, null, 2)}\n`,
			{ mode: 0o600 },
		);
		console.log(
			`Saved a redacted derived recap to .solwrap/recorded/${label}.json`,
		);
	})
	.catch((error: unknown) => {
		console.error(
			error instanceof Error ? error.message : "Could not record the sample.",
		);
		process.exitCode = 1;
	});
