import "server-only";

import { createHash } from "node:crypto";
import { getDb } from "@/lib/mongodb";
import { toObjectId, serializeDocument } from "@/lib/ids";
import { canCropInstagramImage, normalizeInstagramCrop } from "@/lib/instagram-crop-logic";
import { renderInstagramCrop } from "@/lib/instagram-crop-render";
import { MAX_IMAGE_BYTES, readMediaObject, verifyMediaObject, writeMediaObject } from "@/lib/s3";
import { assertDestinationNotDispatching } from "@/lib/scheduled-release-guard";
import { isCurrentRevisionPublished } from "@/lib/content-composer-logic";

export async function createInstagramCrop(versionId, input) {
  const id = toObjectId(versionId);
  const mediaId = toObjectId(input?.mediaId);
  const crop = normalizeInstagramCrop(input);
  if (!id || !mediaId) throw new TypeError("Choose a valid Instagram destination and photo.");
  await assertDestinationNotDispatching(id);
  const db = await getDb();
  const version = await db.collection("platform_versions").findOne({
    _id: id, platform: "instagram", active: { $ne: false },
  });
  if (!version || isCurrentRevisionPublished(version) ||
      ["processing", "submitting", "uploading", "unknown"].includes(version.lastPublishStatus)) {
    throw new TypeError("This Instagram destination cannot be edited right now.");
  }
  const master = await db.collection("master_content").findOne({
    _id: version.masterContentId, clientId: version.clientId,
  });
  if (!master || !(master.mediaIds || []).some((attached) => String(attached) === String(mediaId))) {
    throw new TypeError("The original photo must be attached to this shared content.");
  }
  const media = db.collection("media_assets");
  const source = await media.findOne({
    _id: mediaId, clientId: version.clientId, status: "uploaded",
    instagramCrop: { $exists: false },
  });
  if (!canCropInstagramImage(source) || !source.objectKey ||
      !Number.isFinite(source.size) || source.size <= 0 || source.size > MAX_IMAGE_BYTES) {
    throw new TypeError("Choose an attached JPEG, PNG, WebP or AVIF photo up to 25 MB.");
  }

  const digest = createHash("sha256")
    .update(JSON.stringify([source.objectKey, source.size, crop]))
    .digest("hex");
  const objectKey = [
    "clients", String(version.clientId), "derivatives", "instagram",
    String(mediaId), String(id), "crop-v1-" + digest + ".jpg",
  ].join("/");
  const scope = {
    clientId: version.clientId, objectKey, status: "uploaded",
    "instagramCrop.platformVersionId": id,
    "instagramCrop.masterContentId": master._id,
  };
  const previous = await media.findOne(scope);
  if (previous) {
    try {
      await verifyMediaObject(previous.objectKey);
      return serializeDocument(previous);
    } catch {
      // The deterministic cropped copy can be restored from the original.
    }
  }

  const original = await readMediaObject(source.objectKey);
  if (original.bytes.byteLength !== source.size || original.bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new TypeError("The original photo no longer matches its saved media record.");
  }
  const rendered = await renderInstagramCrop(Buffer.from(original.bytes), crop);
  await writeMediaObject({ objectKey, bytes: rendered.bytes, contentType: "image/jpeg" });
  const now = new Date();
  const name = String(source.originalName || "photo").replace(/\.[^.]+$/, "");
  const document = {
    clientId: version.clientId, objectKey,
    originalName: name + "-instagram-" + crop.ratio.replace(":", "x") + ".jpg",
    contentType: "image/jpeg", status: "uploaded",
    size: rendered.size, width: rendered.width, height: rendered.height,
    aspectRatio: rendered.width / rendered.height,
    orientation: rendered.width === rendered.height ? "square" : rendered.width > rendered.height ? "landscape" : "portrait",
    instagramCrop: { ...crop, platformVersionId: id, masterContentId: master._id, sourceMediaId: mediaId },
    createdAt: now, updatedAt: now,
  };
  try {
    return serializeDocument(await media.findOneAndUpdate(
      scope, { $setOnInsert: document }, { upsert: true, returnDocument: "after" },
    ));
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await media.findOne(scope);
      if (existing) return serializeDocument(existing);
    }
    throw error;
  }
}
