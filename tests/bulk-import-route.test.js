import assert from "node:assert/strict";
import test from "node:test";
import { loadWithStubs } from "./helpers/load-with-stubs.js";
import { bulkDraftFingerprint, bulkImportBatch, bulkImportBatchRow, BULK_DRAFT_BATCH_SIZE } from "../lib/bulk-draft-logic.js";
import { createBulkCsvTemplate, MAX_BULK_FILE_BYTES, previewBulkFile } from "../lib/bulk-calendar-preview.js";
import { parseCsvRows, stringifyCsvRows } from "../lib/bulk-csv.js";

const client = { _id: "a".repeat(24), name: "Example Client", status: "active", timezone: "America/Chicago" };
const account = { _id: "b".repeat(24), clientId: client._id, platform: "facebook", accountName: "Page" };
const contentId = "c".repeat(24);
const batchId = "d".repeat(64);
const apiError = () => Response.json({ error: "Unexpected backend error." }, { status: 500 });

test("grouping an original file with a past release links only the matching saved draft", async (t) => {
  const original = process.env.BULK_DRAFT_WRITES_ENABLED;
  process.env.BULK_DRAFT_WRITES_ENABLED = "true";
  t.after(() => {
    if (original === undefined) delete process.env.BULK_DRAFT_WRITES_ENABLED;
    else process.env.BULK_DRAFT_WRITES_ENABLED = original;
  });
  const writes = [];
  const route = await loadWithStubs(new URL("../app/api/calendar/bulk-drafts/route.js", import.meta.url), {
    apiError, BULK_DRAFT_BATCH_SIZE, MAX_BULK_FILE_BYTES, bulkDraftFingerprint, bulkImportBatch, bulkImportBatchRow,
    getClientById: async () => client,
    listSocialConnections: async () => [account],
    requireApiSession: async () => null,
    previewBulkFile: (bytes, options) => previewBulkFile(bytes, { ...options, now: new Date("2026-12-08T16:01:00Z") }),
    importBulkDraftRow: async () => assert.fail("Linking must never create drafts."),
    linkImportedBulkContent: async (...args) => { writes.push(args); return contentId; },
  });
  const rows = parseCsvRows(Buffer.from(createBulkCsvTemplate({ client, connections: [account] })));
  rows.push(["plymouth", "Plymouth post", "Text", "", "", "2026-12-08", "10:00", "X"]);
  const bytes = Buffer.from(stringifyCsvRows(rows));
  const form = new FormData();
  form.set("clientId", client._id);
  form.set("offset", "0");
  form.set("confirm", "link_existing");
  form.set("file", new File([bytes], "original.csv"));
  const response = await route.POST(new Request("https://test.example/api/calendar/bulk-drafts", { method: "POST", body: form }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.results[0].status, "linked");
  assert.equal(writes.length, 1);
  const source = await previewBulkFile(bytes, {
    filename: "original.csv", client, connections: [account], allowPastReleases: true,
  });
  assert.deepEqual(writes[0], [
    client._id, "plymouth", bulkDraftFingerprint(client._id, source.posts[0]),
    { id: body.batchId, name: "original.csv", clientId: client._id, row: 3,
      accounts: [{ id: account._id, name: account.accountName, platform: account.platform }] },
  ]);
});

test("saved review is read-only and refuses drafts outside the requested batch", async () => {
  const draft = { _id: contentId };
  const route = await loadWithStubs(new URL("../app/api/content/bulk-imports/route.js", import.meta.url), {
    apiError, readJson: request => request.json(), BULK_SCHEDULE_BATCH_SIZE: 5,
    requireApiSession: async () => null,
    getClientById: async () => client,
    listBulkImportDrafts: async (owner, group, ids) => {
      assert.equal(owner, client._id);
      assert.deepEqual(ids, [contentId]);
      return group === batchId ? [draft] : [];
    },
    reviewSavedBulkRow: async saved => ({ contentId: saved._id, destinations: [] }),
    scheduleReviewedBulkRow: async () => assert.fail("Review must never schedule."),
  });
  const review = group => route.POST(new Request("https://test.example/api/content/bulk-imports", {
    method: "POST", body: JSON.stringify({ action: "review", clientId: client._id, batchId: group, contentIds: [contentId] }),
  }));
  const correct = await review(batchId);
  assert.equal(correct.status, 200);
  assert.deepEqual((await correct.json()).results, [{ contentId, destinations: [] }]);
  assert.equal((await review("e".repeat(64))).status, 409);
});
