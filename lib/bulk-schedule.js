import "server-only";
import { getImportedBulkContent } from "@/lib/data";
import { bulkDraftFingerprint, validateBulkDraftAccounts } from "@/lib/bulk-draft-logic";
import { getPlatformDestinationState } from "@/lib/platform-versions";
import { getDestinationScheduleState } from "@/lib/scheduling";
import { createDestinationScheduleWithInfrastructure } from "@/lib/schedule-infrastructure";
import { classifyBulkSchedule, reviewKey } from "@/lib/bulk-schedule-logic";

export async function reviewBulkScheduleRow(post, client, connections) {
  const base = { row: post.row, post_key: post.post_key, title: post.title, releaseAt: post.releaseAt };
  const accounts = post.destinations.map(({ account }) => account);
  try {
    validateBulkDraftAccounts(post, connections, client._id);
    const master = await getImportedBulkContent(client._id, post.post_key);
    if (!master || master.clientId !== client._id || master.bulkImport?.fingerprint !== bulkDraftFingerprint(client._id, post)) {
      return blockedRow(base, accounts, "Create or verify this exact imported draft first.");
    }
    return await reviewDestinations(base, master, client, accounts);
  } catch (error) {
    return blockedRow(base, accounts, error instanceof TypeError ? error.message : "Unable to verify the imported draft.");
  }
}

function blockedRow(base, accounts, error) {
  return { ...base, destinations: accounts.map(account => ({ account, status: "blocked", error })) };
}

export async function reviewSavedBulkRow(master, client) {
  const { batch, key } = master.bulkImport;
  const base = {
    contentId: master._id, row: batch.row, post_key: key,
    title: master.internalTitle, releaseAt: master.defaultReleaseAt,
  };
  try {
    return await reviewDestinations(base, master, client, batch.accounts, true);
  } catch (error) {
    return blockedRow(base, batch.accounts, error instanceof TypeError ? error.message : "Unable to verify the imported draft.");
  }
}

async function reviewDestinations(base, master, client, accounts, savedBatch = false) {
  const selection = await getPlatformDestinationState(master._id);
  const versions = selection?.platformVersions || [];
  const destinations = [];
  for (const account of accounts) {
    const matching = versions.filter(v => v.active !== false && v.clientId === client._id &&
      v.masterContentId === master._id && v.socialConnectionId === account.id && v.platform === account.platform);
    if (matching.length !== 1) {
      destinations.push({ account, status: "blocked", error: "The selected destination draft is missing or excluded." });
      continue;
    }
    const version = matching[0];
    try {
      const state = await getDestinationScheduleState(version._id);
      const classification = classifyBulkSchedule(state, base.releaseAt, client.timezone);
      const versionRevision = Number(version.revision || 1);
      const masterRevision = Number(master.revision || 1);
      const key = reviewKey({ clientId: client._id, masterId: master._id, masterRevision,
        versionId: version._id, versionRevision, accountId: account.id, releaseAt: base.releaseAt,
        fingerprint: master.bulkImport.fingerprint });
      if (state.platformVersionRevision !== versionRevision) {
        destinations.push({ account, status: "blocked", error: "The draft changed during review. Review again." });
        continue;
      }
      if (account.platform === "linkedin" && !state.tokenExpiresAt && classification.status === "ready") {
        classification.status = "blocked";
        classification.error = "LinkedIn authorization expiry is unavailable. Check access first.";
      }
      let result = classification;
      if (savedBatch && state.currentRevisionPublished) {
        result = { status: "published" };
      } else if (savedBatch && state.stateCode === "active_schedule" &&
          state.schedule?.state === "scheduled" && state.schedule.awsScheduleId) {
        result = { status: "existing", scheduleId: state.schedule._id };
      }
      destinations.push({ account, ...result, key, versionId: version._id, versionRevision,
        masterRevision, text: version.message || version.caption || version.summary || version.description || "",
        link: version.destinationUrl || version.ctaUrl || "", warnings: state.validation?.warnings || [],
        ...(savedBatch && state.activeScheduleId ? { scheduledAt: state.schedule?.releaseAt } : {}),
      });
    } catch (error) {
      destinations.push({ account, status: "blocked", error: error instanceof TypeError ? error.message : "Unable to verify this destination." });
    }
  }
  return { ...base, contentId: master._id, destinations };
}

export async function scheduleBulkRow(post, client, connections, approvedKeys) {
  return scheduleReviewedBulkRow(await reviewBulkScheduleRow(post, client, connections), client, approvedKeys);
}

export async function scheduleReviewedBulkRow(reviewed, client, approvedKeys) {
  const destinations = [];
  for (const destination of reviewed.destinations) {
    if (!approvedKeys.has(destination.key) && !["existing", "published"].includes(destination.status)) {
      destinations.push({ ...destination, status: "skipped", error: destination.error || "Not included in the confirmed review, or the draft changed. Review again." });
      continue;
    }
    if (destination.status !== "ready") {
      destinations.push(destination);
      continue;
    }
    try {
      const schedule = await createDestinationScheduleWithInfrastructure({
        platformVersionId: destination.versionId, releaseSource: "master",
        expectedBulk: { clientId: client._id, masterId: reviewed.contentId,
          accountId: destination.account.id, masterRevision: destination.masterRevision,
          versionRevision: destination.versionRevision, releaseAt: reviewed.releaseAt, timezone: client.timezone },
      });
      destinations.push({ ...destination, status: "scheduled", scheduleId: schedule._id });
    } catch (error) {
      // Do not retry an uncertain AWS result automatically. Re-review can identify a linked schedule.
      destinations.push({ ...destination, status: "blocked",
        error: error instanceof TypeError ? error.message : "Scheduling could not be confirmed. Review the destination before retrying." });
    }
  }
  return { ...reviewed, destinations };
}
