import { isInstagramJpegSourceType } from "./instagram-image-derivative-logic.js";

export const INSTAGRAM_CROP_RATIOS = [
  { value: "4:5", label: "Portrait (4:5)", width: 4, height: 5 },
  { value: "1:1", label: "Square (1:1)", width: 1, height: 1 },
  { value: "16:9", label: "Landscape (16:9)", width: 16, height: 9 },
];

export function normalizeInstagramCrop(input = {}) {
  const ratio = INSTAGRAM_CROP_RATIOS.find((item) => item.value === input?.ratio);
  const x = input?.x;
  const y = input?.y;
  if (!ratio || !Number.isInteger(x) || x < 0 || x > 100 ||
      !Number.isInteger(y) || y < 0 || y > 100) {
    throw new TypeError("Choose a supported crop ratio and position.");
  }
  return { ratio: ratio.value, x, y };
}

export function instagramCropGeometry(width, height, input) {
  const { ratio, x, y } = normalizeInstagramCrop(input);
  const preset = INSTAGRAM_CROP_RATIOS.find((item) => item.value === ratio);
  const scale = Math.floor(Math.min(width / preset.width, height / preset.height));
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || scale < 1) {
    throw new TypeError("This photo is too small to crop.");
  }
  const cropWidth = scale * preset.width;
  const cropHeight = scale * preset.height;
  return {
    left: Math.round((width - cropWidth) * x / 100),
    top: Math.round((height - cropHeight) * y / 100),
    width: cropWidth,
    height: cropHeight,
    outputWidth: Math.min(scale, Math.floor(1080 / preset.width)) * preset.width,
  };
}

export function canCropInstagramImage(asset) {
  return isInstagramJpegSourceType(asset?.contentType);
}

// A cropped asset is a destination-bound immutable copy, not shared content.
export function isInstagramCropAvailable(asset, version, master) {
  if (!asset?.instagramCrop) return true;
  const crop = asset.instagramCrop;
  return Boolean(version?._id && version.clientId && master?._id && crop.platformVersionId &&
    crop.masterContentId && version.platform === "instagram" &&
    String(asset.clientId) === String(version.clientId) &&
    String(crop.platformVersionId) === String(version._id) &&
    String(crop.masterContentId) === String(master?._id) &&
    String(version.masterContentId) === String(master?._id));
}

export function replaceInstagramCropSelection(form, sourceId, cropId) {
  const ids = form.mediaIds || [];
  if (!ids.includes(sourceId)) throw new TypeError("The selected photo changed. Choose it again.");
  return {
    ...form,
    mediaIds: [...new Set(ids.map((id) => id === sourceId ? cropId : id))],
    primaryMediaId: form.primaryMediaId === sourceId ? cropId : form.primaryMediaId,
  };
}
