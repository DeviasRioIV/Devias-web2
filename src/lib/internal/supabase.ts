// Supabase clients for the internal panel (/internal).
//
// Two very different clients live here:
//  * createSessionClient: publishable key + the user's cookies. Acts as the
//    signed-in member, so RLS applies. Used for auth and to read their profile.
//  * createAdminClient: secret key, bypasses RLS. Server only, and only after the
//    middleware has confirmed the caller is a super_admin.
import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AstroCookies } from "astro";
import { readEnv } from "../supabase";

export type Role = "admin" | "super_admin";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: Role;
};

function requireEnv(key: string): string {
  const value = readEnv(key);
  if (!value) throw new Error(`Missing ${key}. Add it to .env (see .env.example).`);
  return value;
}

/**
 * Session-aware client. Cookies the library wants to write go through Astro's
 * cookie jar, and the cache headers it asks for (Cache-Control, ...) are
 * collected in `responseHeaders` so the middleware can put them on the response:
 * a cached response carrying a Set-Cookie could leak a session to someone else.
 */
export function createSessionClient(request: Request, cookies: AstroCookies) {
  const responseHeaders = new Headers();
  const supabase = createServerClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_KEY"), {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get("Cookie") ?? "").map(({ name, value }) => ({
          name,
          value: value ?? "",
        }));
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value, options } of cookiesToSet) cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) responseHeaders.set(key, value);
      },
    },
  });
  return { supabase, responseHeaders };
}

let admin: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient {
  if (admin) return admin;
  admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
