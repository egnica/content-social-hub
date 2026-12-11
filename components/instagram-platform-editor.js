"use client";

/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import InstagramImageCrop from "@/components/instagram-image-crop";
import { canCropInstagramImage, replaceInstagramCropSelection } from "@/lib/instagram-crop-logic";
import InstagramPublishControls from "@/components/instagram-publish-controls";
import DestinationScheduleControls from "@/components/facebook-schedule-controls";
import { useUnsavedChanges } from "@/components/unsaved-changes";
import styles from "@/components/ui.module.css";
import PlatformIcon from "@/components/platform-icon";
import MediaChoice, { MediaThumbnail } from "@/components/media-choice";
import DestinationPublishingPanel from "@/components/destination-publishing-panel";
import { isCurrentRevisionPublished } from "@/lib/content-composer-logic";
import {
  instagramMediaModeLabel,
  isInstagramVersionOutOfSync,
  validateInstagramVersionDraft,
} from "@/lib/platform-version-logic";

function stringId(value) {
  return String(value || "");
}

function initialDraft(version) {
  return {
    caption: version?.caption || "",
    mediaIds: (version?.mediaIds || []).map(stringId),
    primaryMediaId: stringId(version?.primaryMediaId),
  };
}

function mediaPreviewUrl(asset) {
  if (!asset) return "";
  return asset.previewUrl || (asset._id ? `/api/media/${asset._id}/url` : "");
}

function PreviewMedia({ asset, label = "" }) {
  if (!asset) return null;

  if (asset.contentType?.startsWith("video/")) {
    return (
      <div style={{ position: "relative", background: "#111" }}>
        <video
          src={mediaPreviewUrl(asset)}
          muted
          preload="metadata"
          style={{
            display: "block",
            width: "100%",
            maxHeight: 440,
            objectFit: "cover",
          }}
        />
        <span
          style={{
            position: "absolute",
            left: 12,
            bottom: 10,
            padding: "4px 8px",
            borderRadius: 999,
            background: "rgba(0,0,0,.68)",
            color: "white",
            fontSize: 11,
          }}
        >
          {label || "Video"}
        </span>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", background: "#f4f4f5" }}>
      <img
        src={mediaPreviewUrl(asset)}
        alt=""
        style={{
          display: "block",
          width: "100%",
          maxHeight: asset.instagramCrop ? undefined : 440,
          height: "auto",
          objectFit: asset.instagramCrop ? "contain" : "cover",
        }}
      />
      {label ? (
        <span
          style={{
            position: "absolute",
            left: 12,
            bottom: 10,
            padding: "4px 8px",
            borderRadius: 999,
            background: "rgba(0,0,0,.68)",
            color: "white",
            fontSize: 11,
          }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}

function InstagramPreview({
  destination,
  form,
  media,
  mediaMode,
  published = false,
}) {
  const selectedMedia = form.mediaIds.map((id) =>
    media.find((asset) => stringId(asset._id) === id),
  ).filter(Boolean);
  const primary =
    selectedMedia.find(
      (asset) => stringId(asset._id) === stringId(form.primaryMediaId),
    ) || selectedMedia[0];
  const destinationName =
    destination?.accountName || destination?.providerAccountId || "Instagram";

  return (
    <div>
      {!published ? (
        <div className={styles.sectionHeader}>
          <h2>Instagram Preview</h2>
          <p>Approximate preview only. Instagram controls final rendering.</p>
        </div>
      ) : null}

      <div
        style={{
          overflow: "hidden",
          border: "1px solid #d8dde3",
          borderRadius: 14,
          background: "white",
          boxShadow: "0 8px 28px rgba(30, 40, 50, 0.08)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
          }}
        >
          {destination?.pictureUrl ? (
            <img
              src={destination.pictureUrl}
              alt=""
              width="38"
              height="38"
              style={{ borderRadius: "50%", objectFit: "cover" }}
            />
          ) : (
            <div
              style={{
                display: "grid",
                width: 38,
                height: 38,
                placeItems: "center",
                borderRadius: "50%",
                background: "#ececf0",
                fontWeight: 800,
              }}
            >
              {destinationName.replace(/^@/, "").slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <strong style={{ display: "block", fontSize: 14 }}>
              {destinationName}
            </strong>
            <span style={{ color: "#667085", fontSize: 12 }}>
              Instagram · {instagramMediaModeLabel(mediaMode)}
            </span>
          </div>
        </div>

        {mediaMode === "carousel" ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: selectedMedia.length > 1 ? "1fr 1fr" : "1fr",
              gap: 2,
              background: "#ececf0",
            }}
          >
            {selectedMedia.slice(0, 4).map((asset, index) => (
              <PreviewMedia
                key={asset._id}
                asset={asset}
                label={`${index + 1}/${selectedMedia.length}`}
              />
            ))}
          </div>
        ) : primary ? (
          <PreviewMedia
            asset={primary}
            label={mediaMode === "reel" ? "Reel preview" : ""}
          />
        ) : (
          <div
            style={{
              display: "grid",
              minHeight: 260,
              placeItems: "center",
              padding: 24,
              background: "#f5f5f6",
              color: "#667085",
              textAlign: "center",
            }}
          >
            Instagram requires an image or video. Choose compatible Master
            Content media to create a publishable destination draft.
          </div>
        )}

        <div style={{ padding: "14px 16px" }}>
          <div
            style={{ whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.5 }}
          >
            <strong>{destinationName}</strong>{" "}
            {form.caption || (
              <span style={{ color: "#98a2b3" }}>
                Instagram caption preview
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            padding: "11px 16px",
            borderTop: "1px solid #e4e7ec",
            color: "#667085",
            fontSize: 12,
            textAlign: "center",
          }}
        >
          {published
            ? "Saved content preview. View the post on Instagram for its live appearance."
            : "Preview only. Publish Now supports one compatible image, one Reel/video, or an ordered 2–10 item carousel."}
        </div>
      </div>
    </div>
  );
}

export function InstagramVersionEditor({
  initialVersion,
  destination,
  masterContent,
}) {
  const router = useRouter();
  const [version, setVersion] = useState(initialVersion);
  const [form, setForm] = useState(() => initialDraft(initialVersion));
  const published = isCurrentRevisionPublished(version);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [cropMedia, setCropMedia] = useState(() => initialVersion.instagramCropMedia || []);
  const [cropSelection, setCropSelection] = useState(null);
  const [cropping, setCropping] = useState(false);
  const media = useMemo(() => [
    ...(masterContent.media || []),
    ...cropMedia.filter((asset) => form.mediaIds.includes(stringId(asset._id))),
  ], [masterContent.media, cropMedia, form.mediaIds]);
  const editorBusy = saving || cropping;
  const editLocked = published || ["processing", "submitting", "uploading", "unknown"].includes(version.lastPublishStatus);
  function cropSource(asset) {
    const sourceId = asset.instagramCrop?.sourceMediaId;
    return sourceId
      ? (masterContent.media || []).find((item) => stringId(item._id) === stringId(sourceId))
      : asset;
  }
  const masterChanged = isInstagramVersionOutOfSync(
    version,
    masterContent.revision,
  );
  const selectedMedia = useMemo(
    () =>
      form.mediaIds
        .map((id) => media.find((asset) => stringId(asset._id) === id))
        .filter(Boolean),
    [form.mediaIds, media],
  );
  const reelCover =
    version.videoThumbnail ||
    (Number(version.masterRevisionSynced || 0) ===
    Number(masterContent.revision || 0)
      ? masterContent.defaultVideoThumbnail
      : null);
  const validation = useMemo(
    () =>
      validateInstagramVersionDraft({
        ...form,
        media,
        healthStatus: destination?.healthStatus || "unavailable",
        canPublish: destination?.canPublish === true,
        masterChanged,
        customized: version.customized === true,
      }),
    [destination, form, masterChanged, media, version.customized],
  );

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setDirty(true);
    setMessage("");
    setError("");
  }

  function toggleMedia(mediaId, checked) {
    setCropSelection(null);
    setForm((current) => {
      const nextMediaIds = checked
        ? [...new Set([...current.mediaIds, mediaId])]
        : current.mediaIds.filter((id) => id !== mediaId);
      const nextPrimary = nextMediaIds.includes(current.primaryMediaId)
        ? current.primaryMediaId
        : nextMediaIds[0] || "";

      return {
        ...current,
        mediaIds: nextMediaIds,
        primaryMediaId: nextPrimary,
      };
    });
    setDirty(true);
    setMessage("");
    setError("");
  }

  async function applyCrop(input) {
    if (!cropSelection) return;
    const source = cropSource(cropSelection);
    if (!source) return;
    setCropping(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/platform-versions/${version._id}/instagram-crop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, mediaId: stringId(source._id) }),
      });
      const result = await response.json();
      if (!response.ok || !result.media?._id) throw new Error(result.error || "Unable to crop the photo.");
      const nextForm = replaceInstagramCropSelection(form, stringId(cropSelection._id), stringId(result.media._id));
      setCropMedia((current) => [...current.filter((asset) => stringId(asset._id) !== stringId(result.media._id)), result.media]);
      setForm(nextForm);
      setDirty(true);
      setCropSelection(null);
      setMessage("Cropped photo ready. Save Instagram Version to use it.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCropping(false);
    }
  }

  async function requestUpdate(payload) {
    const response = await fetch(`/api/platform-versions/${version._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to save the Instagram version.");
    }

    return result.platformVersion;
  }

  async function saveVersion() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const saved = await requestUpdate(form);
      setVersion(saved);
      setForm(initialDraft(saved));
      setDirty(false);
      setMessage("Instagram version saved.");
      router.refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function resetFromMaster() {
    if (
      (version.customized || dirty) &&
      !window.confirm(
        "Replace this Instagram-specific version with the current Master Content defaults?",
      )
    ) {
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");

    try {
      const saved = await requestUpdate({ action: "reset_from_master" });
      setVersion(saved);
      setForm(initialDraft(saved));
      setDirty(false);
      setMessage("Instagram version updated from Master Content.");
      router.refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function handlePublished(savedVersion) {
    if (!savedVersion) return;
    setVersion(savedVersion);
    setForm(initialDraft(savedVersion));
    setDirty(false);
    router.refresh();
  }

  const postDetails = (
    <details className={styles.editorContentDetails} open={!published}>
      <summary>{published ? "Post details" : "Post text and media"}</summary>
      <fieldset className={styles.editorFieldset} disabled={editLocked || editorBusy}>
        <div className={styles.fieldGrid}>
          <label className={styles.fieldFull}>
            <span className={styles.label}>Instagram caption</span>
            <textarea
              className={styles.textarea}
              value={form.caption}
              onChange={(event) => update("caption", event.target.value)}
              placeholder="Write the Instagram-specific caption."
            />
          </label>
        </div>

        <div style={{ marginTop: 22 }}>
          <div className={styles.sectionHeader}>
            <h2>Instagram media</h2>
            <p>
              Choose an image, a Reel/video, or up to 10 ordered carousel items.
            </p>
          </div>

          {media.length ? (
            <div className={styles.mediaChoiceGrid}>
              {media.map((asset) => {
                const mediaId = stringId(asset._id);
                const checked = form.mediaIds.includes(mediaId);
                const compatible =
                  asset.contentType?.startsWith("image/") ||
                  asset.contentType?.startsWith("video/");

                return (
                  <label className={styles.mediaSelection} key={mediaId}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={(!compatible && !checked) || saving}
                      onChange={(event) =>
                        toggleMedia(mediaId, event.target.checked)
                      }
                    />
                    <MediaThumbnail asset={asset} />
                    <span>
                      <strong>{asset.originalName}</strong>
                      <span>
                        {asset.contentType || "Media"}
                        {asset.instagramCrop ? " · Instagram crop" : ""}
                        {!compatible ? " · not Instagram compatible" : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className={styles.notice}>
              No media is attached to Master Content. This Instagram version
              remains incompatible until an image or video is added.
            </div>
          )}

          {!editLocked && selectedMedia.some((asset) => canCropInstagramImage(cropSource(asset))) ? (
            <div className={styles.mediaChoiceSection}>
              <p className={styles.fieldHint}>For tall phone photos, crop to 4:5 to fit Instagram’s publishing requirements.</p>
              {selectedMedia.filter((asset) => canCropInstagramImage(cropSource(asset))).map((asset) => (
                <div key={asset._id} className={styles.mediaOrder}>
                  <span className={styles.fieldHint}>{asset.originalName}</span>
                  <button type="button" className={styles.buttonSecondary} disabled={editorBusy}
                    onClick={() => { setCropSelection(asset); setError(""); setMessage(""); }}>
                    {asset.instagramCrop ? "Adjust crop" : "Crop photo"}
                  </button>
                </div>
              ))}
              {cropSelection && cropSource(cropSelection) && form.mediaIds.includes(stringId(cropSelection._id)) ? (
                <InstagramImageCrop key={cropSelection._id}
                  asset={cropSource(cropSelection)}
                  existingCrop={cropSelection.instagramCrop}
                  busy={cropping}
                  onApply={applyCrop}
                  onCancel={() => setCropSelection(null)} />
              ) : null}
            </div>
          ) : null}

          <div className={styles.notice} style={{ marginTop: 12 }}>
            <strong>Detected Instagram format:</strong>{" "}
            {instagramMediaModeLabel(validation.mediaMode)}
          </div>

          {validation.mediaMode === "carousel" ? (
            <div className={styles.mediaChoiceSection}>
              <span className={styles.label}>Carousel order</span>
              {selectedMedia.map((asset, index) => (
                <div className={styles.mediaOrder} key={asset._id}>
                  <span className={styles.fieldHint}>
                    {index + 1}. {asset.originalName}
                  </span>
                  <button
                    className={styles.buttonGhost}
                    type="button"
                    disabled={index === 0}
                    aria-label={`Move ${asset.originalName} earlier`}
                    onClick={() => {
                      const ids = [...form.mediaIds];
                      [ids[index - 1], ids[index]] = [
                        ids[index],
                        ids[index - 1],
                      ];
                      update("mediaIds", ids);
                    }}
                  >
                    Earlier
                  </button>
                  <button
                    className={styles.buttonGhost}
                    type="button"
                    disabled={index === selectedMedia.length - 1}
                    aria-label={`Move ${asset.originalName} later`}
                    onClick={() => {
                      const ids = [...form.mediaIds];
                      [ids[index + 1], ids[index]] = [
                        ids[index],
                        ids[index + 1],
                      ];
                      update("mediaIds", ids);
                    }}
                  >
                    Later
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {validation.mediaMode === "reel" ? (
            <div className={styles.notice} style={{ marginTop: 12 }}>
              <strong>Reel cover:</strong>{" "}
              {reelCover
                ? `Master video thumbnail · ${reelCover.originalName || "selected thumbnail"}`
                : "No Master video thumbnail is saved; Instagram will use its default video-frame cover."}
              {reelCover ? (
                <img
                  src={mediaPreviewUrl(reelCover)}
                  alt=""
                  style={{
                    display: "block",
                    width: 120,
                    maxHeight: 180,
                    objectFit: "cover",
                    marginTop: 10,
                    borderRadius: 8,
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {form.mediaIds.length > 1 && validation.mediaMode !== "carousel" ? (
            <div className={styles.mediaChoiceSection}>
              <span className={styles.label}>
                {validation.mediaMode === "carousel"
                  ? "Carousel starts with"
                  : "Main image or video"}
              </span>
              <div className={styles.mediaChoiceGrid}>
                {selectedMedia.map((asset) => (
                  <MediaChoice
                    key={asset._id}
                    asset={asset}
                    selected={String(asset._id) === form.primaryMediaId}
                    onSelect={() => update("primaryMediaId", String(asset._id))}
                    badge={
                      validation.mediaMode === "carousel"
                        ? "First in carousel"
                        : "Main"
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className={styles.formActions}>
          <button
            className={styles.buttonSecondary}
            type="button"
            onClick={resetFromMaster}
            disabled={editorBusy || Boolean(cropSelection)}
          >
            {masterChanged
              ? "Update from shared content"
              : "Use shared content"}
          </button>
          <button
            className={styles.button}
            type="button"
            onClick={saveVersion}
            disabled={editorBusy || Boolean(cropSelection) || !dirty}
          >
            {saving ? "Saving" : dirty ? "Save Instagram Version" : "Saved"}
          </button>
        </div>
      </fieldset>
    </details>
  );
  const postPreview = (
    <InstagramPreview
      published={published}
      destination={destination}
      form={form}
      media={media}
      mediaMode={validation.mediaMode}
    />
  );

  return (
    <section
      className={styles.platformEditor}
      data-platform="instagram"
      data-published={published}
    >
      {!published ? (
        <div className={styles.sectionHeader}>
          <div className={styles.platformHeading}>
            <PlatformIcon platform="instagram" />
            <h2>
              Instagram ·{" "}
              {version.destinationName || destination?.accountName || "Account"}
            </h2>
          </div>
          <p>
            {published
              ? "Published version"
              : version.customized
                ? "Customized for this account"
                : "Using shared content"}
          </p>
        </div>
      ) : null}

      {error ? <div className={styles.errorNotice}>{error}</div> : null}
      {message ? <div className={styles.successNotice}>{message}</div> : null}

      {masterChanged ? (
        <div className={styles.notice}>
          <strong>Master content changed.</strong>{" "}
          {version.customized
            ? "Your Instagram-specific edits have been preserved. Use Update From Master only if you want to replace them."
            : "This Instagram version is based on an older Master revision."}
        </div>
      ) : null}

      {!published && validation.blocking.length ? (
        <div className={styles.errorNotice}>
          <strong>Blocking validation</strong>
          <ul style={{ margin: "7px 0 0 18px" }}>
            {validation.blocking.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : !published ? (
        <div className={styles.editorReady}>
          {dirty ? "Unsaved changes" : "Saved draft"}
        </div>
      ) : null}

      {!published && validation.warnings.length ? (
        <div className={styles.notice}>
          {validation.warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      ) : null}

      {!published ? (
        <div className={styles.composerColumns}>
          <div>{postDetails}</div>
          {postPreview}
        </div>
      ) : null}
      <DestinationPublishingPanel
        published={published}
        attention={[
          "processing",
          "submitting",
          "uploading",
          "unknown",
        ].includes(version.lastPublishStatus)}
        destinationName={
          version.destinationName || destination?.accountName || "Account"
        }
        schedule={
          <DestinationScheduleControls
            version={version}
            destination={destination}
            masterContent={masterContent}
            dirty={dirty}
            busy={editorBusy || Boolean(cropSelection)}
          />
        }
        publish={
          <InstagramPublishControls
            publishedPreview={postPreview}
            publishedDetails={postDetails}
            version={version}
            timezone={masterContent.clientTimezone}
            destination={destination}
            form={form}
            media={media}
            dirty={dirty}
            busy={editorBusy || Boolean(cropSelection)}
            onPublished={handlePublished}
          />
        }
      />
    </section>
  );
}

export default function InstagramPlatformEditors({
  masterContent,
  destinations,
  platformVersions,
}) {
  const activeInstagramVersions = platformVersions.filter(
    (version) => version.platform === "instagram" && version.active !== false,
  );

  if (!activeInstagramVersions.length) return null;

  return (
    <div>
      {activeInstagramVersions.map((version) => {
        const destination = destinations.find(
          (item) => stringId(item._id) === stringId(version.socialConnectionId),
        );

        return (
          <InstagramVersionEditor
            key={`${version._id}-${version.revision}-${masterContent.revision}`}
            initialVersion={version}
            destination={destination}
            masterContent={masterContent}
          />
        );
      })}
    </div>
  );
}
