// The pictures of a snapshot as files, for the email and its preview, and the frozen copy that a
// real send keeps. Server side, with the member's session (the bucket is private).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportSnapshot } from "../snapshot.ts";
import { IMAGE_BUCKET } from "./images.ts";

export type ImageFile = { content: Buffer; contentType: "image/png" | "image/jpeg"; ext: "png" | "jpg" };

/** Reads each picture of the snapshot. A missing one is left out and logged (see `strict`). */
export async function snapshotImageFiles(supabase: SupabaseClient, snapshot: ReportSnapshot, strict = false): Promise<Map<string, ImageFile>> {
  const out = new Map<string, ImageFile>();
  for (const image of snapshot.images ?? []) {
    const { data, error } = await supabase.storage.from(IMAGE_BUCKET).download(image.path);
    if (error || !data) {
      console.error("[internal/images] could not read a picture for the email:", image.id, error);
      if (strict) throw new Error("image_unreadable");
      continue;
    }
    const png = image.path.endsWith(".png");
    out.set(image.id, { content: Buffer.from(await data.arrayBuffer()), contentType: png ? "image/png" : "image/jpeg", ext: png ? "png" : "jpg" });
  }
  return out;
}

/**
 * Before a real send: copies every picture to `<report>/sent/<uuid>` and returns the snapshot
 * pointing at the copies. If one copy fails, the ones already made are removed and it throws:
 * a send must never record a picture that is not really kept.
 */
export async function freezeImages(supabase: SupabaseClient, reportId: string, snapshot: ReportSnapshot): Promise<{ snapshot: ReportSnapshot; copies: string[] }> {
  if (!snapshot.images?.length) return { snapshot, copies: [] };
  const copies: string[] = [];
  const images = [];
  for (const image of snapshot.images) {
    const to = `${reportId}/sent/${crypto.randomUUID()}.${image.path.endsWith(".png") ? "png" : "jpg"}`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).copy(image.path, to);
    if (error) {
      console.error("[internal/images] could not keep a copy of a picture:", image.id, error);
      await removeCopies(supabase, copies);
      throw new Error("images_freeze_failed");
    }
    copies.push(to);
    images.push({ ...image, path: to });
  }
  return { snapshot: { ...snapshot, images }, copies };
}

export async function removeCopies(supabase: SupabaseClient, copies: string[]) {
  if (copies.length === 0) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove(copies);
  if (error) console.error("[internal/images] could not remove unused copies:", error);
}

export const imagesWeight = (snapshot: ReportSnapshot) => (snapshot.images ?? []).reduce((sum, i) => sum + i.bytes, 0);
