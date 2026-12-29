// SVG -> PNG. Mail apps do not show SVG, and PNG makes the editor, the preview and the
// email show exactly the same picture.
import { chartSvg } from "./svg.ts";
import type { ChartSpec } from "./spec.ts";

export async function chartPng(spec: ChartSpec): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(Buffer.from(chartSvg(spec))).png({ compressionLevel: 9 }).toBuffer();
}
