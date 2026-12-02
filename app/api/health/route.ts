import { liveWalletsEnabled } from "@/lib/live-config";

export function GET() {
	return Response.json({ status: "ok", liveWallets: liveWalletsEnabled });
}
