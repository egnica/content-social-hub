import { apiError, readJson } from "@/lib/api";
import { BULK_SCHEDULE_BATCH_SIZE } from "@/lib/bulk-schedule-logic";
import { reviewSavedBulkRow, scheduleReviewedBulkRow } from "@/lib/bulk-schedule";
import { getClientById, listBulkImportDrafts } from "@/lib/data";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request) {
  const unauthorized = await requireApiSession();
  if (unauthorized) return unauthorized;

  try {
    const input = await readJson(request);
    const { action, batchId, clientId, contentIds, confirm, approvedKeys } = input || {};
    if (!["review", "schedule"].includes(action)) throw new TypeError("Choose review or schedule.");
    if (typeof clientId !== "string" || !/^[a-f0-9]{24}$/.test(clientId) ||
        typeof batchId !== "string" || !/^[a-f0-9]{64}$/.test(batchId) ||
        !Array.isArray(contentIds) || !contentIds.length || contentIds.length > BULK_SCHEDULE_BATCH_SIZE ||
        new Set(contentIds).size !== contentIds.length ||
        !contentIds.every(id => typeof id === "string" && /^[a-f0-9]{24}$/.test(id))) {
      throw new TypeError("Choose valid drafts from this bulk import.");
    }
    if (action === "schedule") {
      if (process.env.BULK_SCHEDULE_WRITES_ENABLED !== "true") {
        return Response.json({ error: "Bulk scheduling is disabled pending verification." }, { status: 503 });
      }
      if (confirm !== "schedule_reviewed" || !Array.isArray(approvedKeys) || !approvedKeys.length ||
          approvedKeys.length > 2000 ||
          !approvedKeys.every(key => typeof key === "string" && /^[a-f0-9]{64}$/.test(key))) {
        throw new TypeError("Explicit confirmation of reviewed destinations is required.");
      }
    }

    const client = await getClientById(clientId);
    if (!client || (action === "schedule" && client.status !== "active")) {
      throw new TypeError("Choose an active client to schedule drafts.");
    }
    const drafts = await listBulkImportDrafts(clientId, batchId, contentIds);
    if (drafts.length !== contentIds.length) {
      return Response.json({ error: "This bulk import changed. Refresh to see its current drafts." }, { status: 409 });
    }

    const approved = new Set(action === "schedule" ? approvedKeys : []);
    const results = [];
    for (const draft of drafts) {
      const review = await reviewSavedBulkRow(draft, client);
      results.push(action === "schedule" ? await scheduleReviewedBulkRow(review, client, approved) : review);
    }
    return Response.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TypeError) return Response.json({ error: error.message }, { status: 400 });
    return apiError(error, "Unable to process this bulk import.");
  }
}
