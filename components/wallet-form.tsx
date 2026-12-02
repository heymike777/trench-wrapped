"use client";

import { ArrowRight, ArrowUpRight, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isAddress } from "@/lib/wallet";

type ConnectFeature = {
	connect: () => Promise<{
		accounts: readonly { address: string; chains: readonly string[] }[];
	}>;
};
let mobileWallet: Promise<void> | undefined;

type WalletChoice = { name: string; connect: ConnectFeature["connect"] };

export function WalletForm({
	challenge,
	allowSample = true,
	liveConfigured = true,
}: {
	challenge?: string;
	allowSample?: boolean;
	liveConfigured?: boolean;
}) {
	const [address, setAddress] = useState("");
	const [choices, setChoices] = useState<WalletChoice[] | null>(null);
	const [busy, setBusy] = useState(false);
	const [ready, setReady] = useState(false);
	const [connecting, setConnecting] = useState(false);
	const [error, setError] = useState("");
	const router = useRouter();
	const field = useRef<HTMLInputElement>(null);
	const dialog = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		setReady(true);
	}, []);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const clean = address.trim();
		if (
			!isAddress(clean) &&
			!/^[\p{L}\p{N}-]{1,63}\.(?:sol|sns)$/iu.test(clean)
		) {
			setError("Enter a valid Solana address or SNS name.");
			field.current?.focus();
			return;
		}
		setBusy(true);
		setError("");
		try {
			const response = await fetch("/api/wraps", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					address: clean,
					timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
				}),
				signal: AbortSignal.timeout(12_000),
			});
			const payload = await response.json();
			if (!response.ok)
				throw new Error(payload.error ?? "Couldn’t start a wrap. Try again.");
			try {
				localStorage.setItem(
					`solwrap:delete:${payload.slug}`,
					payload.deleteKey,
				);
			} catch {
				/* Storage can be disabled. */
			}
			router.push(
				`/w/${payload.slug}${challenge ? `?against=${encodeURIComponent(challenge)}` : ""}`,
			);
		} catch (failure) {
			setError(
				failure instanceof Error &&
					failure.name !== "TimeoutError" &&
					failure.name !== "TypeError"
					? failure.message
					: "The request didn’t complete. Try again.",
			);
			setBusy(false);
		}
	}

	async function pickWallet() {
		setError("");
		try {
			const { getWallets } = await import("@wallet-standard/app");
			if (
				/Android/i.test(navigator.userAgent) &&
				typeof window !== "undefined" &&
				window.isSecureContext
			) {
				mobileWallet ??= import("@solana-mobile/wallet-standard-mobile")
					.then((mobile) => {
						mobile.registerMwa({
							appIdentity: {
								name: "SolWrap",
								uri: window.location.origin,
								icon: "icon-192.png",
							},
							authorizationCache: mobile.createDefaultAuthorizationCache(),
							chains: ["solana:mainnet"],
							chainSelector: mobile.createDefaultChainSelector(),
							onWalletNotFound: mobile.createDefaultWalletNotFoundHandler(),
						});
					})
					.catch(() => {
						mobileWallet = undefined;
					});
				await mobileWallet;
			}
			const wallets = getWallets()
				.get()
				.flatMap((wallet) => {
					const feature = wallet.features["standard:connect"] as
						| ConnectFeature
						| undefined;
					return feature?.connect &&
						wallet.chains.some((chain) => chain.startsWith("solana:"))
						? [{ name: wallet.name, connect: () => feature.connect() }]
						: [];
				});
			setChoices([
				...new Map(wallets.map((wallet) => [wallet.name, wallet])).values(),
			]);
			dialog.current?.showModal();
		} catch {
			setError("Wallet discovery failed. You can paste your address.");
		}
	}

	async function connect(wallet: WalletChoice) {
		setConnecting(true);
		try {
			const result = await wallet.connect();
			const account = result.accounts.find(
				(account) =>
					account.chains.some((chain) => chain.startsWith("solana:")) &&
					isAddress(account.address),
			);
			if (!account) throw new Error("No Solana wallet available");
			setAddress(account.address);
			dialog.current?.close();
			field.current?.focus();
		} catch {
			dialog.current?.close();
			setError(
				"Couldn’t connect. Unlock your wallet and try again, or paste your address.",
			);
		} finally {
			setConnecting(false);
		}
	}

	return (
		<div className="wallet-entry">
			<form onSubmit={submit} aria-busy={busy || !ready}>
				<label htmlFor="wallet-address">Your Solana wallet</label>
				<div className="wallet-input">
					<Wallet aria-hidden size={19} />
					<input
						ref={field}
						id="wallet-address"
						name="wallet"
						disabled={!ready}
						value={address}
						onChange={(event) => {
							setAddress(event.target.value);
							setError("");
						}}
						placeholder="Wallet address or SNS name"
						inputMode="text"
						enterKeyHint="go"
						autoComplete="off"
						autoCorrect="off"
						autoCapitalize="none"
						spellCheck={false}
						required
						maxLength={128}
						aria-invalid={Boolean(error)}
						aria-describedby={
							error
								? "wallet-error"
								: !liveConfigured
									? "wallet-status"
									: undefined
						}
					/>
				</div>
				<button
					className="primary-button wallet-submit"
					type="submit"
					disabled={!ready || busy}
				>
					{busy ? "Starting your wrap…" : "Reveal my wrap"}{" "}
					<ArrowRight size={20} aria-hidden />
				</button>
				{error && (
					<p className="form-message" id="wallet-error" role="alert">
						{error}
					</p>
				)}
				{!liveConfigured && !error && (
					<p className="form-message status-message" id="wallet-status">
						Live wallet reviews are unavailable on this instance. The recorded
						sample is ready to view.
					</p>
				)}
			</form>
			<div className="wallet-alternatives">
				<button
					type="button"
					className="text-button"
					disabled={!ready}
					onClick={pickWallet}
				>
					<Wallet size={16} aria-hidden /> Connect wallet
				</button>
				{allowSample && (
					<Link href="/demo">
						Try a sample <ArrowUpRight size={15} aria-hidden />
					</Link>
				)}
			</div>
			<dialog
				ref={dialog}
				className="wallet-dialog"
				aria-labelledby="wallet-dialog-title"
			>
				<h2 id="wallet-dialog-title">Connect a Solana wallet</h2>
				<p>SolWrap reads your public address to fill in the form.</p>
				{choices?.length ? (
					choices.map((wallet) => (
						<button
							key={wallet.name}
							className="secondary-button"
							type="button"
							disabled={connecting}
							onClick={() => {
								dialog.current?.close();
								void connect(wallet);
							}}
						>
							{wallet.name}
						</button>
					))
				) : (
					<p>
						No Solana wallet was found in this browser. You can paste an address
						or open this page in a wallet browser.
					</p>
				)}
				<form method="dialog">
					<button type="submit" className="text-button">
						Close
					</button>
				</form>
			</dialog>
		</div>
	);
}
