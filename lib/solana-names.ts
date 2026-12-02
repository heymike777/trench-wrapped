const domainPattern = /^[\p{L}\p{N}-]{1,63}\.(?:sol|sns)$/iu;

export function isSolanaDomain(value: string) {
	return domainPattern.test(value);
}

export async function resolveSolanaDomain(input: string) {
	if (!isSolanaDomain(input)) return input;
	const endpoint =
		process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
	const domain = input.toLowerCase();
	const [{ createSolanaRpc }, sns] = await Promise.all([
		import("@solana/kit"),
		import("@solana-name-service/sns-sdk-kit"),
	]);
	async function lookup() {
		try {
			return await sns.resolve({ rpc: createSolanaRpc(endpoint), domain });
		} catch (error) {
			if (
				!(error instanceof sns.UnsupportedTldError) ||
				!domain.endsWith(".sol")
			)
				throw error;
			const [{ resolve }, { Connection }] = await Promise.all([
				import("@bonfida/spl-name-service"),
				import("@solana/web3.js"),
			]);
			return (
				await resolve(new Connection(endpoint, "confirmed"), domain)
			).toBase58();
		}
	}

	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(
				() => reject(new Error("Domain resolution timed out")),
				5_000,
			);
		});
		return await Promise.race([lookup(), timeout]);
	} finally {
		clearTimeout(timer);
	}
}
