"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

export function Install() {
	const [event, setEvent] = useState<InstallPrompt | null>(null);
	useEffect(() => {
		if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
			void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
		}
		function onPrompt(prompt: Event) {
			prompt.preventDefault();
			setEvent(prompt as InstallPrompt);
		}
		window.addEventListener("beforeinstallprompt", onPrompt);
		return () => window.removeEventListener("beforeinstallprompt", onPrompt);
	}, []);
	return (
		event && (
			<button
				className="install-button text-button"
				onClick={() => {
					void event.prompt().finally(() => setEvent(null));
				}}
				type="button"
			>
				<Download size={15} aria-hidden /> Install SolWrap
			</button>
		)
	);
}
