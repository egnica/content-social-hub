"use client";

import { useState } from "react";
import styles from "@/components/ui.module.css";

export default function CalendarBulkPreview({ client, accounts, draftImportEnabled = false, scheduleEnabled = false }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draftResults, setDraftResults] = useState([]);
  const [draftError, setDraftError] = useState("");
  const [batchId, setBatchId] = useState("");

  const [reviewRows, setReviewRows] = useState([]);
  const [scheduleRows, setScheduleRows] = useState([]);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const hasPassedReleases = preview?.posts.some(post => post.releaseTimePassed);
  const readyKeys = reviewRows.flatMap(row => row.destinations.filter(d => d.status === "ready").map(d => d.key));
  function clearScheduleReview() {
    setReviewRows([]); setScheduleRows([]); setScheduleError("");
  }

  async function runSchedule(action) {
    if (!client || !file || !preview?.valid || scheduleBusy || creating || loading) return;
    if (action === "schedule" && (!scheduleEnabled || !readyKeys.length || reviewRows.length !== preview.posts.length)) return;
    if (action === "schedule" && !window.confirm("Schedule " + readyKeys.length + " reviewed destinations for " + client.name +
      "? They will publish automatically at their displayed future release times. Blocked destinations are skipped.")) return;
    setScheduleBusy(true);
    setScheduleError("");
    if (action === "review") { setReviewRows([]); setScheduleRows([]); }
    else setScheduleRows([]);
    let offset = 0;
    try {
      while (offset < preview.posts.length) {
        const form = new FormData();
        form.set("clientId", client.id);
        form.set("file", file);
        form.set("offset", String(offset));
        form.set("action", action);
        if (action === "schedule") {
          form.set("confirm", "schedule_reviewed");
          form.set("approvedKeys", JSON.stringify(readyKeys));
        }
        const response = await fetch("/api/calendar/bulk-schedules", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to process schedules.");
        if (!Number.isInteger(data.nextOffset) || data.nextOffset <= offset) throw new Error("Batch did not advance.");
        const setter = action === "review" ? setReviewRows : setScheduleRows;
        setter(current => [...current, ...data.results]);
        offset = data.nextOffset;
      }
    } catch (caught) {
      setScheduleError((caught.message || "Scheduling interrupted.") + " Review again before retrying; existing schedules are not replaced.");
    } finally {
      setScheduleBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (scheduleBusy || creating) return;
    clearScheduleReview();
    setPreview(null);
    setDraftResults([]);
    setDraftError("");
    setBatchId("");
    setError("");
    if (!file) return setError("Choose a .csv or .xlsx file.");
    const form = new FormData();
    form.set("clientId", client.id);
    form.set("file", file);
    setLoading(true);
    try {
      const response = await fetch("/api/calendar/bulk-preview", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to read workbook.");
      setPreview(result.preview);
    } catch (caught) {
      setError(caught.message || "Unable to read workbook.");
    } finally {
      setLoading(false);
    }
  }

  async function saveDraftBatch(linkExisting) {
    if (!client || !file || !preview?.valid || !draftImportEnabled || creating || scheduleBusy || loading) return;
    if (!linkExisting && hasPassedReleases) return;
    const prompt = linkExisting
      ? `Group matching saved drafts for ${client.name} in Bulk Imports?`
      : `Create ${preview.posts.length} Master Content drafts for ${client.name}?`;
    if (!window.confirm(prompt)) return;
    clearScheduleReview();
    setCreating(true);
    setDraftError("");
    setDraftResults([]);
    setBatchId("");
    let offset = 0;
    try {
      while (offset < preview.posts.length) {
        const form = new FormData();
        form.set("clientId", client.id);
        form.set("file", file);
        form.set("confirm", linkExisting ? "link_existing" : "create_drafts");
        form.set("offset", String(offset));
        const response = await fetch("/api/calendar/bulk-drafts", {
          method: "POST", body: form,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to create drafts.");
        if (!Number.isInteger(data.nextOffset) || data.nextOffset <= offset) {
          throw new Error("The draft import did not advance. Check created drafts before retrying.");
        }
        setDraftResults((current) => [...current, ...data.results]);
        if (data.results.some(result => ["created", "linked"].includes(result.status))) setBatchId(data.batchId);
        offset = data.nextOffset;
      }
    } catch (caught) {
      setDraftError((caught.message || "Saving was interrupted.") + " Retry with the same workbook.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className={styles.bulkPreviewSection} aria-labelledby="bulk-preview-heading">
      <h2 id="bulk-preview-heading">Bulk post preview</h2>
      {!client ? <p>Choose one client above to prepare a bulk upload.</p> : (
        <>
          <p>Prepare posts for <strong>{client.name}</strong> in {client.timezone}. Previewing only reads your workbook. Creating drafts requires a separate confirmation and never schedules or publishes.</p>
          <div>
            <a className={styles.bulkTemplateLink} href={`/api/calendar/bulk-preview?client=${encodeURIComponent(client.id)}&format=csv`}>Download CSV template</a>
            {" · "}
            <a className={styles.bulkTemplateLink} href={`/api/calendar/bulk-preview?client=${encodeURIComponent(client.id)}`}>Download .xlsx template</a>
            {" · "}
            <a className={styles.bulkTemplateLink} href={`/api/calendar/bulk-preview?client=${encodeURIComponent(client.id)}&format=csv&sample=1`}>CSV example</a>
          </div>
          <p>One row per Master post. CSV and Excel use identical columns: post_key, title, master_text, optional link_url or media_url, and local_date (YYYY-MM-DD) and local_time (HH:mm) as text. Put <strong>X</strong> in a connected account column to include it; leave it blank to skip. All selected accounts use that row’s release time. In CSV the client/account identity row is visible: leave row 2 unchanged. Replace every placeholder in the CSV example before uploading.</p>
          <p>A link without media gives Facebook and LinkedIn a link preview; Google Business will try its metadata-image fallback at draft import. The file preview does not fetch outside links or media.</p>
          {accounts.length ? <p>Template account columns: {accounts.map((account) => `${account.platform} · ${account.name}`).join(", ")}.</p> : <p>No connected accounts are saved for this client.</p>}
          <form onSubmit={submit} className={styles.bulkPreviewForm}>
            <label htmlFor="bulk-workbook">Bulk posts (.csv or .xlsx, up to 2 MB)</label>
            <input id="bulk-workbook" type="file" accept=".csv,.xlsx" onChange={(event) => { setFile(event.target.files?.[0] || null); setPreview(null); setError(""); setDraftResults([]); setDraftError(""); setBatchId(""); clearScheduleReview(); }} disabled={creating || scheduleBusy || loading} />
            <button type="submit" disabled={loading || creating || scheduleBusy || !accounts.length}>{loading ? "Checking…" : "Preview rows"}</button>
          </form>
          {error && <p className={styles.errorNotice} role="alert">{error}</p>}
        </>
      )}
      {preview && (
        <div aria-live="polite">
          <p className={preview.valid ? styles.successNotice : styles.errorNotice}>
            {!preview.valid ? "Some rows need correction." : hasPassedReleases ?
              "The file is ready for schedule review. Some release times have passed." : "All rows passed preview checks."}
          </p>
          {preview.errors.map((message, index) => <p className={styles.errorNotice} key={index}>{message}</p>)}
          {preview.posts.map((post) => <article className={styles.bulkPostCard} key={post.row}>
            <h3>Row {post.row}: {post.title || post.post_key || "Untitled"}</h3>
            <p><strong>Key:</strong> {post.post_key || "Missing"}</p>
            <p className={styles.bulkText}>{post.master_text}</p>
            {post.link_url && <p><strong>Link:</strong> {post.link_url}</p>}
            {post.media_url && <p><strong>Media URL:</strong> {post.media_url}</p>}
            <p><strong>Release:</strong> {post.local_date || "date?"} {post.local_time || "time?"} {preview.client.timezone}</p>
            {post.releaseTimePassed && <p className={styles.errorNotice}>The release time passed. Open the saved draft to choose a new time.</p>}
            {post.errors.map((message, index) => <p className={styles.errorNotice} key={index}>{message}</p>)}
            <h4>Selected accounts</h4>
            {post.destinations.length ? <ul>{post.destinations.map((destination) => <li key={destination.account.id}>
              <strong>{destination.account.platform} · {destination.account.name}</strong> · {destination.mediaChoice}
              {destination.errors.map((message, index) => <p className={styles.errorNotice} key={index}>{message}</p>)}
            </li>)}</ul> : <p>No accounts selected for this post.</p>}
          </article>)}
          {preview.valid && <div>
            <p>Create drafts for a new upload, or group matching drafts from an earlier import.</p>
            <div className={styles.topbarActions}>
              <button type="button" className={styles.button}
                disabled={!draftImportEnabled || creating || loading || scheduleBusy || hasPassedReleases}
                onClick={() => saveDraftBatch(false)}>Confirm Create Drafts</button>
              <button type="button" className={styles.buttonSecondary}
                disabled={!draftImportEnabled || creating || loading || scheduleBusy}
                onClick={() => saveDraftBatch(true)}>Group Existing Drafts</button>
            </div>
            {creating && <p role="status">Saving drafts…</p>}
            {!draftImportEnabled && <p>Bulk draft creation and grouping are disabled.</p>}
          </div>}
          {draftResults.length > 0 && <div aria-live="polite">
            <h3>Draft import results ({draftResults.length}/{preview.posts.length})</h3>
            {batchId && <a className={styles.bulkTemplateLink} href={`/content/bulk-imports?client=${client.id}&batch=${batchId}`}>Open Bulk Import</a>}
            <ul>{draftResults.map((result) => <li key={result.post_key}>
              <strong>Row {result.row}: {result.title}</strong> · {result.status === "created" ? "Created" :
                result.status === "existing" ? "Already created, verified" : result.status === "linked" ? "Grouped" : "Needs attention"}
              {result.contentId && <> · <a href={"/content/" + result.contentId}>Open draft</a></>}
              {result.error && <p className={styles.errorNotice}>{result.error}</p>}
              {result.warning && <p>{result.warning}</p>}
            </li>)}</ul>
          </div>}
          {preview.valid && <div>
            <h3>Bulk scheduling review</h3>
            <p>Review existing imported drafts from this exact file. This step does not create schedules.</p>
            <button type="button" className={styles.button} disabled={scheduleBusy || creating || loading} onClick={() => runSchedule("review")}>Review schedules</button>
            {!scheduleEnabled && <p>Bulk scheduling writes are disabled pending verification. Review remains available.</p>}
            {reviewRows.length > 0 && <>
              <p>{reviewRows.length}/{preview.posts.length} rows reviewed · {readyKeys.length} destinations ready</p>
              {reviewRows.map(row => <article className={styles.bulkPostCard} key={row.post_key}>
                <h4>Row {row.row}: {row.title}</h4>
                <p>{preview.posts.find(post => post.post_key === row.post_key)?.local_date} {preview.posts.find(post => post.post_key === row.post_key)?.local_time} {client.timezone}</p>
                {row.contentId && <a href={"/content/" + row.contentId}>Open draft</a>}
                <ul>{row.destinations.map(d => <li key={d.account.id}>
                  <strong>{d.account.platform} · {d.account.name}</strong> · {d.status === "ready" ? "Ready" : d.status === "existing" ? "Already scheduled" : "Needs attention"}
                  {d.text && <p className={styles.bulkText}>{d.text}</p>}
                  {d.link && <p>{d.link}</p>}
                  {d.error && <p className={styles.errorNotice}>{d.error}</p>}
                  {d.warnings?.map((warning, index) => <p key={index}>{warning}</p>)}
                </li>)}</ul>
              </article>)}
              <button type="button" className={styles.button} disabled={!scheduleEnabled || scheduleBusy || !readyKeys.length || reviewRows.length !== preview.posts.length}
                onClick={() => runSchedule("schedule")}>Confirm Schedule {readyKeys.length} Destinations</button>
            </>}
            {scheduleBusy && <p role="status">Processing batch…</p>}
            {scheduleRows.length > 0 && <div aria-live="polite">
              <h3>Schedule results ({scheduleRows.length}/{preview.posts.length})</h3>
              {scheduleRows.map(row => <article key={row.post_key}><h4>Row {row.row}: {row.title}</h4>
                <ul>{row.destinations.map(d => <li key={d.account.id}>{d.account.platform} · {d.account.name} · {d.status === "scheduled" ? "Scheduled" : d.status === "existing" ? "Already scheduled" : d.status === "skipped" ? "Skipped" : "Needs attention"}{d.error && <p>{d.error}</p>}</li>)}</ul>
              </article>)}
            </div>}
            {scheduleError && <p className={styles.errorNotice} role="alert">{scheduleError}</p>}
          </div>}
          {draftError && <p className={styles.errorNotice} role="alert">{draftError}</p>}
        </div>
      )}
    </section>
  );
}
