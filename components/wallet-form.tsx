"use client";

import { ArrowRight, ChevronRight, Keyboard, Wallet, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isAddress } from "@/lib/wallet";

type ConnectFeature = {
	connect: () => Promise<{
		accounts: readonly { address: string; chains: readonly string[] }[];
	}>;
};
let mobileWallet: Promise<void> | undefined;

type WalletChoice = {
	name: string;
	icon: string;
	connect: ConnectFeature["connect"];
};
const walletIcon = /^data:image\/(?:svg\+xml|webp|png|gif);base64,/i;

export function WalletForm({
	challenge,
	liveConfigured = true,
}: {
	challenge?: string;
	liveConfigured?: boolean;
}) {
	const [address, setAddress] = useState("");
	const [choices, setChoices] = useState<WalletChoice[] | "loading" | "error">(
		"loading",
	);
	const [busy, setBusy] = useState(false);
	const [ready, setReady] = useState(false);
	const [connecting, setConnecting] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [walletError, setWalletError] = useState("");
	const router = useRouter();
	const field = useRef<HTMLInputElement>(null);
	const dialog = useRef<HTMLDialogElement>(null);
	const walletTrigger = useRef<HTMLButtonElement>(null);
	const walletTitle = useRef<HTMLHeadingElement>(null);
	const discovery = useRef(0);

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
		const picker = dialog.current;
		if (!picker) return;
		const attempt = ++discovery.current;
		setError("");
		setWalletError("");
		setChoices("loading");
		if (!picker.open) {
			walletTrigger.current?.focus();
			picker.showModal();
		}
		walletTitle.current?.focus();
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
					return typeof feature?.connect === "function" &&
						wallet.chains.some((chain) => chain.startsWith("solana:"))
						? [
								{
									name: wallet.name,
									icon: wallet.icon,
									connect: () => feature.connect(),
								},
							]
						: [];
				});
			if (attempt !== discovery.current || !picker.open) return;
			setChoices([
				...new Map(wallets.map((wallet) => [wallet.name, wallet])).values(),
			]);
		} catch {
			if (attempt === discovery.current && picker.open) setChoices("error");
		}
	}

	async function connect(wallet: WalletChoice) {
		const draft = field.current?.value;
		setConnecting(wallet.name);
		// Wallet adapters may open their own dialog, so release the top layer first.
		dialog.current?.close();
		try {
			const result = await wallet.connect();
			const account = result.accounts.find(
				(account) =>
					account.chains.some((chain) => chain.startsWith("solana:")) &&
					isAddress(account.address),
			);
			if (!account) throw new Error("No Solana wallet available");
			if (!field.current || field.current.value !== draft) return;
			setAddress(account.address);
			field.current.focus();
		} catch {
			if (field.current && field.current.value === draft)
				setWalletError(
					`Couldn’t connect to ${wallet.name}. Unlock it and try again.`,
				);
		} finally {
			setConnecting(null);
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
							setWalletError("");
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
						Live wallet reviews are unavailable right now.
					</p>
				)}
			</form>
			<div className="wallet-alternatives">
				<button
					ref={walletTrigger}
					type="button"
					className="text-button"
					disabled={!ready || connecting !== null}
					aria-haspopup="dialog"
					onClick={pickWallet}
				>
					<Wallet size={16} aria-hidden />{" "}
					{connecting ? "Waiting for wallet…" : "Connect wallet"}
				</button>
			</div>
			<span className="sr-only" role="status">
				{connecting && `Waiting for ${connecting}`}
			</span>
			{walletError && (
				<p className="form-message" role="alert">
					{walletError}
				</p>
			)}
			<dialog
				ref={dialog}
				className="wallet-picker"
				aria-labelledby="wallet-picker-title"
				aria-describedby="wallet-picker-description"
			>
				<div className="wallet-picker-header">
					<span className="wallet-picker-mark">
						<Wallet size={22} aria-hidden />
					</span>
					<h2 id="wallet-picker-title" ref={walletTitle} tabIndex={-1}>
						Connect wallet
					</h2>
					<p id="wallet-picker-description">
						Choose a Solana wallet to fill in your public address.
					</p>
					<button
						type="button"
						className="wallet-picker-close"
						aria-label="Close wallet picker"
						onClick={() => dialog.current?.close()}
					>
						<X size={19} aria-hidden />
					</button>
				</div>
				<div className="wallet-picker-body">
					{choices === "error" ? (
						<div className="wallet-picker-empty">
							<p role="alert">Couldn’t find wallets in this browser.</p>
							<button
								type="button"
								className="secondary-button"
								onClick={pickWallet}
							>
								Try again
							</button>
						</div>
					) : choices === "loading" ? (
						<div className="wallet-options" role="status">
							<span className="sr-only">Finding Solana wallets…</span>
							<div className="wallet-option wallet-option-loading" />
							<div className="wallet-option wallet-option-loading" />
						</div>
					) : choices.length ? (
						<ul className="wallet-options" aria-label="Available wallets">
							{choices.map((wallet) => (
								<li key={wallet.name}>
									<button
										type="button"
										className="wallet-option"
										onClick={() => void connect(wallet)}
									>
										<span className="wallet-option-icon">
											<Wallet size={17} aria-hidden />
											{walletIcon.test(wallet.icon) && (
												<Image
													src={wallet.icon}
													width={34}
													height={34}
													unoptimized
													alt=""
													onError={(event) => {
														event.currentTarget.hidden = true;
													}}
												/>
											)}
										</span>
										<span className="wallet-option-name">{wallet.name}</span>
										<ChevronRight size={17} aria-hidden />
									</button>
								</li>
							))}
						</ul>
					) : (
						<div className="wallet-picker-empty">
							<strong>No wallets detected</strong>
							<p>
								Open SolWrap in your wallet’s browser or enter a public address
								below.
							</p>
						</div>
					)}
				</div>
				<div className="wallet-picker-footer">
					<button
						type="button"
						className="wallet-picker-manual"
						onClick={() => {
							dialog.current?.close();
							field.current?.focus();
						}}
					>
						<Keyboard size={18} aria-hidden /> Enter address manually
					</button>
				</div>
			</dialog>
		</div>
	);
}
