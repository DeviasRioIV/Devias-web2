// Client logos in Supabase Storage (private bucket `client-logos`, see the
// 20261222130000 migration). Everything here runs on the server, with the
// signed-in member's session so storage RLS applies.
import type { SupabaseClient } from "@supabase/supabase-js";

export const LOGO_BUCKET = "client-logos";
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const SIGNED_URL_SECONDS = 60 * 60;

const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
type LogoType = keyof typeof EXTENSIONS;

/** What the file really is, from its first bytes (the browser's MIME type can lie). */
function sniffType(b: Uint8Array): LogoType | null {
  const startsWith = (sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export type LogoError = "logo_empty" | "logo_too_big" | "logo_type" | "server";

/** True when the form's file input was left empty. */
export const isNoFile = (file: FormDataEntryValue | null): boolean =>
  !(file instanceof File) || (file.size === 0 && file.name === "");

/**
 * Validates and uploads a new logo, points the client at it, and removes the
 * previous one. Returns an error code, or null on success.
 */
export async function replaceClientLogo(
  supabase: SupabaseClient,
  clientId: string,
  file: FormDataEntryValue | null,
  previousPath: string | null,
): Promise<LogoError | null> {
  if (!(file instanceof File) || file.size === 0) return "logo_empty";
  if (file.size > LOGO_MAX_BYTES) return "logo_too_big";

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type) return "logo_type";

  const path = `${clientId}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
  const upload = await supabase.storage.from(LOGO_BUCKET).upload(path, bytes, {
    contentType: type,
    cacheControl: "3600",
  });
  if (upload.error) {
    console.error("[internal/clients] logo upload failed:", upload.error);
    return "server";
  }

  const { error } = await supabase.from("clients").update({ logo_path: path }).eq("id", clientId);
  if (error) {
    console.error("[internal/clients] logo path update failed:", error);
    await supabase.storage.from(LOGO_BUCKET).remove([path]); // don't leave an orphan
    return "server";
  }

  if (previousPath) await supabase.storage.from(LOGO_BUCKET).remove([previousPath]);
  return null;
}

export async function removeClientLogo(
  supabase: SupabaseClient,
  clientId: string,
  path: string | null,
): Promise<boolean> {
  const { error } = await supabase.from("clients").update({ logo_path: null }).eq("id", clientId);
  if (error) {
    console.error("[internal/clients] logo remove failed:", error);
    return false;
  }
  if (path) await supabase.storage.from(LOGO_BUCKET).remove([path]);
  return true;
}

/** Deletes every logo file a client ever had (used before deleting the client). */
export async function removeAllClientLogos(supabase: SupabaseClient, clientId: string) {
  const { data } = await supabase.storage.from(LOGO_BUCKET).list(clientId);
  if (data?.length) await supabase.storage.from(LOGO_BUCKET).remove(data.map((f) => `${clientId}/${f.name}`));
}

/** path -> signed URL, for the logos that exist. One request for the whole list. */
export async function signedLogoUrls(
  supabase: SupabaseClient,
  paths: (string | null)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const urls = new Map<string, string>();
  if (unique.length === 0) return urls;
  const { data } = await supabase.storage.from(LOGO_BUCKET).createSignedUrls(unique, SIGNED_URL_SECONDS);
  for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  return urls;
}
