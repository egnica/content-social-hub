import Link from "next/link";
import { notFound } from "next/navigation";
import BulkImportViewer from "@/components/bulk-import-viewer";
import PageHeader from "@/components/page-header";
import styles from "@/components/ui.module.css";
import { BULK_SCHEDULE_BATCH_SIZE } from "@/lib/bulk-schedule-logic";
import { getClientById, listBulkImportDrafts, listBulkImports, listClients } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Bulk Imports" };
export const dynamic = "force-dynamic";

export default async function BulkImportsPage({ searchParams }) {
  const filters = await searchParams;
  const clientId = typeof filters?.client === "string" ? filters.client : "";
  const batchId = typeof filters?.batch === "string" ? filters.batch : "";
  const indexHref = clientId ? `/content/bulk-imports?client=${encodeURIComponent(clientId)}` : "/content/bulk-imports";

  if (batchId) {
    const [client, drafts] = await Promise.all([
      getClientById(clientId),
      listBulkImportDrafts(clientId, batchId),
    ]);
    if (!client || !drafts.length) notFound();
    return (
      <>
        <PageHeader
          backHref={indexHref} backLabel="Bulk Imports"
          eyebrow={client.name} title={drafts[0].bulkImport.batch.name}
          description={`${drafts.length} posts · ${client.timezone}`}
        />
        <BulkImportViewer
          key={`${clientId}:${batchId}`}
          batchId={batchId}
          batchSize={BULK_SCHEDULE_BATCH_SIZE}
          client={{ id: clientId, name: client.name, timezone: client.timezone }}
          scheduleEnabled={client.status === "active" && process.env.BULK_SCHEDULE_WRITES_ENABLED === "true"}
          drafts={drafts.map(draft => ({
            contentId: draft._id, title: draft.internalTitle, releaseAt: draft.defaultReleaseAt,
          }))}
        />
      </>
    );
  }

  const [clients, imports] = await Promise.all([listClients(), listBulkImports(clientId)]);
  const clientNames = new Map(clients.map(client => [client._id, client.name]));
  const calendarHref = clientId ? `/calendar?client=${encodeURIComponent(clientId)}` : "/calendar";
  return (
    <>
      <PageHeader backHref="/content" backLabel="Content" title="Bulk Imports" />
      <div className={styles.filters}>
        <Link className={`${styles.filterLink} ${!clientId ? styles.filterLinkActive : ""}`} href="/content/bulk-imports">All clients</Link>
        {clients.map(client => (
          <Link
            key={client._id}
            className={`${styles.filterLink} ${client._id === clientId ? styles.filterLinkActive : ""}`}
            href={`/content/bulk-imports?client=${client._id}`}
          >{client.name}</Link>
        ))}
      </div>
      {imports.length ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Upload</th><th>Client</th><th>Posts</th><th>Earliest draft</th></tr></thead>
            <tbody>
              {imports.map(({ _id, name, count, createdAt }) => (
                <tr key={`${_id.clientId}:${_id.batchId}`} className={styles.tableRowLink}>
                  <td><Link href={`/content/bulk-imports?client=${_id.clientId}&batch=${_id.batchId}`}><strong>{name}</strong></Link></td>
                  <td>{clientNames.get(_id.clientId) || "Unknown client"}</td>
                  <td>{count}</td>
                  <td>{formatDate(createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p>No grouped imports for this view.</p>}
      <p>To group drafts from an earlier upload, preview its original file in <Link className={styles.bulkTemplateLink} href={calendarHref}>Calendar</Link> and choose <strong>Group Existing Drafts</strong>.</p>
    </>
  );
}
