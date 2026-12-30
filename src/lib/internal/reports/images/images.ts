// report_images rows + the files in the private bucket `report-images` (see the 20261230120000
// migration). Runs on the server with the member's session, so RLS and storage policies apply.
import type { SupabaseClient } from "@supabase/supabase-js";

export const IMAGE_BUCKET = "report-images";

export type ImageRow = {
  id: string;
  report_id: string;
  path: string;
  caption: string;
  alt: string;
  width: number;
  height: number;
  bytes: number;
  anchor: string;
  sort: number;
  created_at: string;
  updated_at: string;
};

export async function loadImages(supabase: SupabaseClient, reportId: string): Promise<ImageRow[]> {
  const { data, error } = await supabase.from("report_images").select("*").eq("report_id", reportId).order("sort").order("created_at").limit(100);
  if (error) console.error("[internal/images] load failed:", error);
  return (data ?? []) as ImageRow[];
}

/** Removes files from the bucket; a failure is logged, never thrown (a leftover file is harmless). */
export async function removeImageFiles(supabase: SupabaseClient, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove(paths);
  if (error) console.error("[internal/images] could not remove files:", error);
}

export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
