import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import {
  instagramCropGeometry, normalizeInstagramCrop, isInstagramCropAvailable,
  replaceInstagramCropSelection,
} from "../lib/instagram-crop-logic.js";
import { renderInstagramCrop } from "../lib/instagram-crop-render.js";
import { validateInstagramSingleImagePublishDraft } from "../lib/instagram-publish-logic.js";
import { validateInstagramCarouselPublishDraft } from "../lib/instagram-carousel-publish-logic.js";

test("3:4 phone portrait produces exact 4:5 bounds and selectable framing", () => {
  assert.deepEqual(instagramCropGeometry(3024, 4032, { ratio: "4:5", x: 50, y: 50 }),
    { left: 0, top: 126, width: 3024, height: 3780, outputWidth: 1080 });
  assert.equal(instagramCropGeometry(3024, 4032, { ratio: "4:5", x: 50, y: 100 }).top, 252);
  assert.equal(instagramCropGeometry(4032, 3024, { ratio: "4:5", x: 100, y: 50 }).left, 1616);
});

test("crop presets reject arbitrary ratios, invalid framing and impossible dimensions", () => {
  for (const input of [{ ratio: "3:4", x: 50, y: 50 }, { ratio: "4:5", x: -1, y: 50 },
    { ratio: "1:1", x: 10.5, y: 100 }, { ratio: "16:9", x: 50, y: 101 }]) {
    assert.throws(() => normalizeInstagramCrop(input), TypeError);
  }
  assert.throws(() => instagramCropGeometry(2, 3, { ratio: "4:5", x: 50, y: 50 }), TypeError);
});

test("photo renderer produces private-storage-ready JPEGs within Instagram limits", async () => {
  const input = await sharp({ create: { width: 3024, height: 4032, channels: 3, background: "red" } }).jpeg().toBuffer();
  const cropped = await renderInstagramCrop(input, { ratio: "4:5", x: 50, y: 100 });
  assert.equal(cropped.width, 1080);
  assert.equal(cropped.height, 1350);
  const meta = await sharp(cropped.bytes).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.width / meta.height, 4 / 5);
  assert.equal(meta.orientation, undefined);
  const asset = { _id: "crop", contentType: "image/jpeg", width: cropped.width, height: cropped.height, size: cropped.size };
  assert.equal(validateInstagramSingleImagePublishDraft({ mediaIds: ["crop"], mediaAssets: [asset] }).publishable, true);
  assert.equal(validateInstagramCarouselPublishDraft({ mediaIds: ["crop", "two"], mediaAssets: [asset, { ...asset, _id: "two" }] }).publishable, true);
});

test("EXIF rotated phone photo uses visual portrait dimensions", async () => {
  const input = await sharp({ create: { width: 400, height: 300, channels: 3, background: "blue" } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const result = await renderInstagramCrop(input, { ratio: "4:5", x: 50, y: 100 });
  assert.deepEqual([result.width, result.height], [300, 375]);
});

test("square and landscape crop are compatible without stretching or enlargement", async () => {
  const input = await sharp({ create: { width: 800, height: 600, channels: 3, background: "green" } }).png().toBuffer();
  for (const ratio of ["1:1", "16:9"]) {
    const result = await renderInstagramCrop(input, { ratio, x: 0, y: 50 });
    assert.equal(result.width / result.height, ratio === "1:1" ? 1 : 16 / 9);
    assert.ok(result.width <= 800 && result.height <= 600);
  }
});

test("scoped crops cannot be selected or published by other clients or destinations", () => {
  const version = { _id: "version", masterContentId: "master", clientId: "client", platform: "instagram" };
  const master = { _id: "master" };
  const asset = { clientId: "client", instagramCrop: { platformVersionId: "version", masterContentId: "master" } };
  assert.equal(isInstagramCropAvailable(asset, version, master), true);
  for (const invalid of [
    { ...version, _id: "other" }, { ...version, clientId: "other" }, { ...version, platform: "facebook" },
    { ...version, masterContentId: "other" },
  ]) assert.equal(isInstagramCropAvailable(asset, invalid, master), false);
  assert.equal(isInstagramCropAvailable(asset, version, { _id: "other" }), false);
  assert.equal(isInstagramCropAvailable({ _id: "ordinary" }, version, master), true);
});

test("crop replacement preserves caption, carousel order and primary selection", () => {
  const form = { caption: "caption", mediaIds: ["one", "two", "three"], primaryMediaId: "two" };
  assert.deepEqual(replaceInstagramCropSelection(form, "two", "cropped"), {
    ...form, mediaIds: ["one", "cropped", "three"], primaryMediaId: "cropped",
  });
  assert.throws(() => replaceInstagramCropSelection(form, "unknown", "crop"), TypeError);
  assert.deepEqual(form.mediaIds, ["one", "two", "three"]);
});

test("crop route is authenticated and scoped copies are loaded by the existing save/publish/schedule paths", () => {
  const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const route = read("app/api/platform-versions/[id]/instagram-crop/route.js");
  assert.match(route, /await requireApiSession\(\)/);
  const server = read("lib/instagram-crops.js");
  assert.match(server, /assertDestinationNotDispatching\(id\)/);
  assert.match(server, /master\.mediaIds/);
  assert.match(server, /"derivatives", "instagram"/);
  assert.match(server, /writeMediaObject\(\{ objectKey, bytes: rendered\.bytes/);
  const versions = read("lib/platform-versions.js");
  assert.match(versions, /attachInstagramCropViews/);
  assert.match(versions, /"instagramCrop\.platformVersionId": version\._id/);
  for (const path of ["lib/instagram-publishing.js", "lib/instagram-carousel-publish-state.js", "lib/scheduling.js"])
    assert.match(read(path), /isInstagramCropAvailable\(asset, version, master\)/);
  assert.match(read("lib/data.js"), /instagramCrop: \{ \$exists: false \}/);
});

test("adjustable framing changes the actual rendered photo pixels", async () => {
  const width = 160, height = 320;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = (y * width + x) * 3;
      if (y < height / 2) pixels[pos] = 255;
      else pixels[pos + 2] = 255;
    }
  }
  const input = await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer();
  const top = await renderInstagramCrop(input, { ratio: "1:1", x: 50, y: 0 });
  const bottom = await renderInstagramCrop(input, { ratio: "1:1", x: 50, y: 100 });
  const topPixel = await sharp(top.bytes).extract({ left: 80, top: 80, width: 1, height: 1 }).raw().toBuffer();
  const bottomPixel = await sharp(bottom.bytes).extract({ left: 80, top: 80, width: 1, height: 1 }).raw().toBuffer();
  assert.ok(topPixel[0] > 240 && topPixel[2] < 15);
  assert.ok(bottomPixel[2] > 240 && bottomPixel[0] < 15);
});

test("server crop creates a reusable private version-only asset and the saved draft reloads it", async () => {
  const { loadWithStubs } = await import("./helpers/load-with-stubs.js");
  const { createHash } = await import("node:crypto");
  const { ObjectId } = await import("mongodb");
  const { isCurrentRevisionPublished } = await import("../lib/content-composer-logic.js");
  const platformLogic = await import("../lib/platform-version-logic.js");
  const googleLogic = await import("../lib/google-business-post-logic.js");
  const cropLogic = await import("../lib/instagram-crop-logic.js");
  const [clientId, masterId, versionId, foreignVersionId, mediaId, connectionId] = Array.from({ length: 6 }, () => new ObjectId());
  const original = await sharp({ create: { width: 600, height: 800, channels: 3, background: "red" } }).jpeg().toBuffer();
  const asset = { _id: mediaId, clientId, objectKey: "clients/original.jpg", status: "uploaded",
    originalName: "IMG_1943.jpeg", contentType: "image/jpeg", size: original.length, width: 600, height: 800 };
  const master = { _id: masterId, clientId, mediaIds: [mediaId], revision: 1 };
  const version = { _id: versionId, clientId, masterContentId: masterId, socialConnectionId: connectionId,
    platform: "instagram", active: true, mediaIds: [mediaId], primaryMediaId: mediaId, revision: 1 };
  const datasets = {
    media_assets: [asset],
    master_content: [master],
    platform_versions: [version, { ...version, _id: foreignVersionId }],
    social_connections: [{ _id: connectionId, clientId, platform: "instagram", accountName: "@test", capabilities: { canPublish: true } }],
  };
  const equal = (a, b) => String(a) === String(b);
  const match = (doc, filter) => Object.entries(filter).every(([key, expected]) => {
    const actual = key.split(".").reduce((v, part) => v?.[part], doc);
    if (expected && typeof expected === "object" && !(expected instanceof ObjectId)) {
      if ("$exists" in expected) return (actual !== undefined) === expected.$exists;
      if ("$ne" in expected) return !equal(actual, expected.$ne);
      if ("$in" in expected) return expected.$in.some((item) => equal(actual, item));
      if ("$nin" in expected) return !expected.$nin.some((item) => equal(actual, item));
    }
    return equal(actual, expected);
  });
  const db = { collection(name) {
    const docs = datasets[name];
    return {
      createIndex: async () => "index",
      findOne: async (filter) => docs.find((d) => match(d, filter)) || null,
      find(filter) { return { sort() { return this; }, project() { return this; },
        async toArray() { return docs.filter((d) => match(d, filter)); } }; },
      async findOneAndUpdate(filter, update, options) {
        let doc = docs.find((d) => match(d, filter));
        if (!doc && options?.upsert) { doc = { _id: new ObjectId(), ...update.$setOnInsert }; docs.push(doc); }
        if (!doc) return null;
        Object.assign(doc, update.$set || {});
        for (const [key, value] of Object.entries(update.$inc || {})) doc[key] += value;
        return doc;
      },
    };
  }};
  const toObjectId = (value) => ObjectId.isValid(value) ? new ObjectId(value) : null;
  const serializeDocument = (value) => JSON.parse(JSON.stringify(value));
  const base = { ObjectId, toObjectId, serializeDocument, getDb: async () => db, ...cropLogic, isCurrentRevisionPublished };
  const written = [];
  const store = await loadWithStubs(new URL("../lib/instagram-crops.js", import.meta.url), {
    ...base, createHash, MAX_IMAGE_BYTES: 25 * 1024 * 1024, renderInstagramCrop,
    assertDestinationNotDispatching: async () => {},
    readMediaObject: async (key) => { assert.equal(key, asset.objectKey); return { bytes: original }; },
    writeMediaObject: async (input) => written.push(input),
    verifyMediaObject: async (key) => { assert.ok(written.some((item) => item.objectKey === key)); },
  });
  const input = { mediaId: String(mediaId), ratio: "4:5", x: 50, y: 50 };
  const crop = await store.createInstagramCrop(String(versionId), input);
  assert.equal(crop.width / crop.height, 4 / 5);
  assert.equal(written[0].contentType, "image/jpeg");
  assert.match(written[0].objectKey, /derivatives\/instagram\//);
  assert.equal((await store.createInstagramCrop(String(versionId), input))._id, crop._id);
  assert.equal(written.length, 1);
  assert.equal(datasets.media_assets.length, 2);
  assert.equal(asset.width, 600);
  assert.equal(master.mediaIds[0].toString(), mediaId.toString());
  await assert.rejects(store.createInstagramCrop(String(versionId), { ...input, mediaId: crop._id }), /original photo/);
  const api = await loadWithStubs(new URL("../lib/platform-versions.js", import.meta.url), {
    ...base, ...platformLogic, ...googleLogic,
  });
  const form = { caption: "Photo", mediaIds: [crop._id], primaryMediaId: crop._id };
  await assert.rejects(api.saveInstagramPlatformVersion(String(foreignVersionId), form), /must belong/);
  const saved = await api.saveInstagramPlatformVersion(String(versionId), form);
  assert.equal(saved.revision, 2);
  assert.equal(saved.primaryMediaId, crop._id);
  const state = await api.getPlatformDestinationState(String(masterId));
  assert.equal(state.platformVersions.find((v) => v._id === String(versionId)).instagramCropMedia[0]._id, crop._id);
  assert.equal(state.platformVersions.find((v) => v._id === String(foreignVersionId)).instagramCropMedia.length, 0);
  assert.deepEqual(master.mediaIds.map(String), [String(mediaId)]);
  assert.equal(master.revision, 1);
});
