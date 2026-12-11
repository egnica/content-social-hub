import { apiError, readJson } from "@/lib/api";
import { requireApiSession } from "@/lib/session";
import { createInstagramCrop } from "@/lib/instagram-crops";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const unauthorized = await requireApiSession();
  if (unauthorized) return unauthorized;
  try {
    const { id } = await params;
    const media = await createInstagramCrop(id, await readJson(request));
    return Response.json({ media }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TypeError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return apiError(error, "Unable to crop the Instagram photo.");
  }
}
