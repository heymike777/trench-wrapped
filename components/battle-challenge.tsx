"use client";

import { Copy, Share2, Swords, X } from "lucide-react";
import { useId, useRef, useState } from "react";

type Target = { label: string; path: string };

export function BattleChallenge({ targets }: { targets: Target[] }) {
	const id = useId();
	const dialog = useRef<HTMLDialogElement>(null);
	const input = useRef<HTMLInputElement>(null);
	const [origin, setOrigin] = useState("");
	const [selected, select] = useState("");
	const [canShare, setCanShare] = useState(false);
	const [notice, setNotice] = useState<{ url: string; text: string } | null>(
		null,
	);
	const target =
		targets.length === 1
			? targets[0]
			: targets.find(({ path }) => path === selected);
	const url = origin && target ? new URL(target.path, origin).href : "";

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(url);
			setNotice({ url, text: "Challenge link copied." });
		} catch {
			if (input.current?.value === url) {
				input.current.focus();
				input.current.select();
			}
			setNotice({ url, text: "Copy the selected link to share it." });
		}
	}

	async function shareLink() {
		try {
			await navigator.share({ title: "Beat my score on SolWrap", url });
		} catch (error) {
			if (!(error instanceof DOMException && error.name === "AbortError"))
				await copyLink();
		}
	}

	return (
		<>
			<button
				type="button"
				className="primary-button"
				aria-haspopup="dialog"
				onClick={(event) => {
					event.currentTarget.focus();
					setOrigin(window.location.origin);
					setCanShare(typeof navigator.share === "function");
					setNotice(null);
					dialog.current?.showModal();
				}}
			>
				<Swords size={17} aria-hidden /> Beat my score
			</button>
			<dialog
				ref={dialog}
				className="wallet-dialog battle-challenge-dialog"
				aria-labelledby={`${id}-title`}
			>
				<h2 id={`${id}-title`}>Beat my score</h2>
				<button
					type="button"
					className="wallet-picker-close"
					aria-label="Close challenge"
					onClick={() => dialog.current?.close()}
				>
					<X size={18} aria-hidden />
				</button>
				{targets.length > 1 ? (
					<fieldset className="battle-challenge-targets">
						<legend>Choose the wallet your friend will face.</legend>
						{targets.map(({ label, path }) => (
							<label key={path}>
								<input
									type="radio"
									name={`${id}-wallet`}
									checked={selected === path}
									onChange={() => {
										select(path);
										setNotice(null);
									}}
								/>
								{label}
							</label>
						))}
					</fieldset>
				) : (
					<p>Your friend will face {targets[0].label}.</p>
				)}
				{url && (
					<input
						ref={input}
						className="battle-challenge-url"
						type="url"
						aria-label="Challenge link"
						value={url}
						readOnly
						onFocus={(event) => event.currentTarget.select()}
					/>
				)}
				<div className="share-actions">
					<button
						type="button"
						className="primary-button"
						disabled={!url}
						onClick={copyLink}
					>
						<Copy size={16} aria-hidden /> Copy challenge link
					</button>
					{canShare && (
						<button
							type="button"
							className="secondary-button"
							disabled={!url}
							onClick={shareLink}
						>
							<Share2 size={16} aria-hidden /> Share
						</button>
					)}
				</div>
				{notice && notice.url === url && (
					<p className="battle-challenge-status" role="status">
						{notice.text}
					</p>
				)}
			</dialog>
		</>
	);
}
