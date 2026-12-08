"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "@/components/ui.module.css";
import { formatDate, sentenceCase } from "@/lib/format";

const STATUS = {
  ready: "Ready",
  existing: "Already scheduled",
  scheduled: "Scheduled",
  published: "Published",
  blocked: "Needs attention",
  skipped: "Skipped",
};

function releaseLabel(releaseAt, timezone) {
  return formatDate(releaseAt, { timeZone: timezone, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

export default function BulkImportViewer({ batchId, batchSize, client, drafts, scheduleEnabled }) {
  const [reviews, setReviews] = useState({});
  const [results, setResults] = useState({});
  const [excluded, setExcluded] = useState(new Set());
  const [platform, setPlatform] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const reviewed = Object.values(reviews);
  const platforms = [...new Set(reviewed.flatMap(row => row.destinations.map(item => item.account.platform)))].sort();
  const selected = reviewed.map(row => ({
    contentId: row.contentId,
    keys: row.destinations.filter(item => item.status === "ready" && !excluded.has(item.key) &&
      (!platform || item.account.platform === platform)).map(item => item.key),
  })).filter(row => row.keys.length);
  const selectedCount = selected.reduce((count, row) => count + row.keys.length, 0);
  const finished = Object.values(results).flatMap(row => row.destinations);
  const scheduledCount = finished.filter(item => item.status === "scheduled").length;
  const attentionCount = finished.filter(item => item.status === "blocked" || item.status === "skipped").length;

  function toggle(key, included) {
    setExcluded(previous => {
      const next = new Set(previous);
      if (included) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function run(action) {
    const scheduling = action === "schedule";
    if (busy || (scheduling && (!scheduleEnabled || !complete || !selectedCount))) return;
    if (scheduling && !window.confirm(
      `Schedule ${selectedCount} selected destinations for ${client.name}? They will publish at the reviewed release times.`
    )) return;

    setBusy(action);
    setError("");
    setComplete(false);
    setResults({});
    if (!scheduling) {
      setReviews({});
      setExcluded(new Set());
      setPlatform("");
    }
    try {
      const rows = scheduling ? selected : drafts;
      const saveRows = scheduling ? setResults : setReviews;
      for (let offset = 0; offset < rows.length; offset += batchSize) {
        const chunk = rows.slice(offset, offset + batchSize);
        const response = await fetch("/api/content/bulk-imports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action, clientId: client.id, batchId, contentIds: chunk.map(row => row.contentId),
            ...(scheduling ? {
              confirm: "schedule_reviewed", approvedKeys: chunk.flatMap(row => row.keys),
            } : {}),
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to process the bulk import.");
        saveRows(previous => ({
          ...previous, ...Object.fromEntries(data.results.map(row => [row.contentId, row])),
        }));
      }
      if (!scheduling) setComplete(true);
    } catch (caught) {
      setError((caught.message || "The request was interrupted.") + " Review schedules again before retrying.");
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <div className={styles.bulkPreviewSection}>
        <div className={styles.topbarActions}>
          <button className={styles.buttonSecondary} disabled={Boolean(busy)} onClick={() => run("review")}>Review schedules</button>
          {platforms.length > 1 && <label className={styles.field}>
            <span>Platforms to schedule</span>
            <select value={platform} disabled={Boolean(busy)} onChange={event => setPlatform(event.target.value)}>
              <option value="">All platforms</option>
              {platforms.map(value => <option key={value} value={value}>{sentenceCase(value)}</option>)}
            </select>
          </label>}
          {reviewed.length > 0 && scheduleEnabled && (
            <button className={styles.button} disabled={!complete || Boolean(busy) || !selectedCount} onClick={() => run("schedule")}>
              Schedule {selectedCount} selected
            </button>
          )}
        </div>
        {!scheduleEnabled && <p>Scheduling is unavailable for this import. You can still review drafts.</p>}
        <div role="status">
          {busy === "review" && <p>Reviewed {reviewed.length} of {drafts.length} posts…</p>}
          {busy === "schedule" && <p>Scheduling. Keep this tab open until the results appear.</p>}
          {busy !== "schedule" && finished.length > 0 && <p>{scheduledCount} newly scheduled · {attentionCount} skipped or needing attention</p>}
        </div>
        {error && <p className={styles.errorNotice} role="alert">{error}</p>}
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>Post</th><th>Default release</th><th>Destinations</th></tr></thead>
          <tbody>
            {drafts.map(draft => {
              const row = results[draft.contentId] || reviews[draft.contentId] || draft;
              return (
                <tr key={draft.contentId}>
                  <td><Link href={`/content/${draft.contentId}`}><strong>{row.title}</strong></Link></td>
                  <td>{releaseLabel(row.releaseAt, client.timezone)}</td>
                  <td>{row.destinations ? (
                    <ul className={styles.bulkAccounts}>
                      {row.destinations.map(destination => (
                        <li key={destination.account.id}>
                          {destination.status === "ready" && scheduleEnabled ? (
                            <label>
                              <input type="checkbox" checked={!excluded.has(destination.key) &&
                                (!platform || platform === destination.account.platform)}
                                disabled={!complete || Boolean(busy) || Boolean(platform && platform !== destination.account.platform)}
                                onChange={event => toggle(destination.key, event.target.checked)} />
                              {" "}{destination.account.name} · {sentenceCase(destination.account.platform)}
                            </label>
                          ) : <>{destination.account.name} · {sentenceCase(destination.account.platform)}</>}
                          {" · "}<strong>{STATUS[destination.status]}</strong>
                          {destination.scheduledAt && <> · {releaseLabel(destination.scheduledAt, client.timezone)}</>}
                          {destination.error && <div className={styles.statNote}>{destination.error}</div>}
                        </li>
                      ))}
                    </ul>
                  ) : "Awaiting schedule review"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
