import sharp from "sharp";
import { instagramCropGeometry } from "./instagram-crop-logic.js";
import { INSTAGRAM_MAX_IMAGE_BYTES } from "./instagram-image-derivative-logic.js";

export async function renderInstagramCrop(bytes, input) {
  const options = { limitInputPixels: 60_000_000, failOn: "error" };
  const image = sharp(bytes, options);
  const metadata = await image.metadata();
  if (!["jpeg", "png", "webp", "avif", "heif"].includes(metadata.format) ||
      Number(metadata.pages || 1) !== 1) {
    throw new TypeError("Choose a supported single-frame photo.");
  }
  // Crop in the orientation seen by the browser, not the raw EXIF pixel axes.
  const oriented = metadata.autoOrient || metadata;
  const { outputWidth, ...region } = instagramCropGeometry(oriented.width, oriented.height, input);
  const { data, info } = await image.autoOrient().extract(region)
    .flatten({ background: "#ffffff" })
    .resize({ width: outputWidth, withoutEnlargement: true })
    .toColourspace("srgb")
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  if (data.byteLength > INSTAGRAM_MAX_IMAGE_BYTES ||
      info.width / info.height < 4 / 5 || info.width / info.height > 1.91) {
    throw new TypeError("Unable to make an Instagram-compatible JPEG from this photo.");
  }
  return { bytes: data, width: info.width, height: info.height, size: data.byteLength };
}
