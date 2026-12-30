// Every uploaded picture is re-encoded before it is stored: smaller on disk, and a file that
// mail apps can show (PNG/JPEG only; WebP/GIF/anything else becomes one of those).
//   - the real format is read from the bytes (never from the file name); SVG and the like are refused
//   - rotated as the camera says (EXIF), then ALL metadata is dropped (GPS, camera, dates...)
//   - scaled down to IMAGE_LIMITS.maxWidth, never up
//   - flattened on white: the email is always white, so transparency would only turn black in some apps
//   - encoded as JPEG (mozjpeg) and as palette PNG; the smaller one is kept. Photos win as JPEG,
//     screenshots and diagrams as PNG (sharp text, much smaller than a PNG of every colour).
import { IMAGE_LIMITS } from "./limits.ts";

export type Compressed = { bytes: Buffer; contentType: "image/jpeg" | "image/png"; ext: "jpg" | "png"; width: number; height: number };
export class ImageError extends Error {
  code: "image_type" | "image_corrupt";
  constructor(code: "image_type" | "image_corrupt") {
    super(code);
    this.code = code;
  }
}

const ACCEPTED = new Set(["png", "jpeg", "webp", "gif"]);

export async function compressImage(input: Uint8Array): Promise<Compressed> {
  const { default: sharp } = await import("sharp");
  try {
    const source = sharp(input, { limitInputPixels: 50_000_000 });
    const meta = await source.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) throw new ImageError("image_type");

    const base = () =>
      sharp(input, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: IMAGE_LIMITS.maxWidth, withoutEnlargement: true })
        .flatten({ background: "#ffffff" });
    const [jpeg, png] = await Promise.all([
      base().jpeg({ quality: 80, mozjpeg: true }).toBuffer({ resolveWithObject: true }),
      base().png({ palette: true, quality: 85, effort: 8, compressionLevel: 9 }).toBuffer({ resolveWithObject: true }),
    ]);
    const best = png.data.length < jpeg.data.length ? { ...png, contentType: "image/png" as const, ext: "png" as const } : { ...jpeg, contentType: "image/jpeg" as const, ext: "jpg" as const };
    return { bytes: best.data, contentType: best.contentType, ext: best.ext, width: best.info.width, height: best.info.height };
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError("image_corrupt");
  }
}
