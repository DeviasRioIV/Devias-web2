// Starts the Google sign-in. Supabase answers with the Google URL to send the
// browser to; the PKCE verifier is stored in a cookie by the session client.
import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = async ({ locals, url, redirect }) => {
  const { data, error } = await locals.supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${url.origin}/internal/auth/callback` },
  });

  if (error || !data.url) {
    console.error("[internal] could not start Google sign-in:", error);
    return redirect("/internal/login?error=denied");
  }
  return redirect(data.url);
};
