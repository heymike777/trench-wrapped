import { generateWrap } from "../lib/live";
import { isAddress } from "../lib/wallet";

const address = process.argv[2] ?? "";
if (!isAddress(address)) {
	console.error("Usage: pnpm wrap <Solana address>");
	process.exit(1);
}
generateWrap("local", address, "UTC", async (progress, teaser) => {
	console.error(
		progress + (teaser === undefined ? "" : ` · ${teaser} lifetime tokens`),
	);
})
	.then((wrap) => console.log(JSON.stringify(wrap, null, 2)))
	.catch((error: unknown) => {
		console.error(
			error instanceof Error ? error.message : "Could not generate the wrap.",
		);
		process.exitCode = 1;
	});
