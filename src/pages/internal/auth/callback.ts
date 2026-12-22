// Google → Supabase → here. Exchanges the one-time code for a session cookie.
//
// When the database trigger rejects the sign-up (no invitation, unverified
// email...), Supabase redirects here with `error` / `error_description` and no
// code, so every failure lands on the same "denied" message.
import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = async ({ locals, url, redirect }) => {
  const code = url.searchParams.get("code");
  if (!code) {
    console.warn("[internal] OAuth callback without code:", url.searchParams.get("error_description"));
    return redirect("/internal/login?error=denied");
  }

  const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.warn("[internal] code exchange failed:", error.message);
    return redirect("/internal/login?error=denied");
  }

  // The middleware checks the profile on the next request.
  return redirect("/internal");
};
