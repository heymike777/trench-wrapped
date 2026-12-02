import { getJob, deleteJob } from "@/lib/jobs";

type Context = { params: Promise<{ slug: string }> };
const headers = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: Context) {
	const { slug } = await params;
	const result = await getJob(slug);
	return result
		? Response.json(result, { headers })
		: Response.json({ error: "Wrap not found." }, { status: 404, headers });
}

export async function DELETE(request: Request, { params }: Context) {
	const { slug } = await params;
	const proof = request.headers
		.get("authorization")
		?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
	if (!proof || !(await deleteJob(slug, proof)))
		return Response.json(
			{ error: "This browser does not have the deletion key." },
			{ status: 403, headers },
		);
	return new Response(null, { status: 204, headers });
}
