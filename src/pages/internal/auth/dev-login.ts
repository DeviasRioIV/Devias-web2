// DEV ONLY: signs in as the local test member without Google, so the panel can
// be tried in a regular browser against the local Supabase stack.
//
// Two locks, both must hold or the route answers 404:
//  * import.meta.env.DEV  -> false in `astro build`, so it never runs in production.
//  * SUPABASE_URL points at this machine -> it can never sign into a remote project.
//
// The user is created by scripts/seed-dev-user.sql (local database only).
import type { APIRoute } from "astro";
import { readEnv } from "../../../lib/supabase";

export const prerender = false;

const DEV_EMAIL = "dev@local.test";
const DEV_PASSWORD = "dev-local-only-123";

function isLocalSupabase() {
  try {
    const { hostname } = new URL(readEnv("SUPABASE_URL") ?? "");
    return hostname === "127.0.0.1" || hostname === "localhost";
  } catch {
    return false;
  }
}

export const GET: APIRoute = async ({ locals, redirect }) => {
  if (!import.meta.env.DEV || !isLocalSupabase()) {
    return new Response("Not found", { status: 404 });
  }

  const { error } = await locals.supabase.auth.signInWithPassword({
    email: DEV_EMAIL,
    password: DEV_PASSWORD,
  });
  if (error) {
    return new Response(
      `Dev login failed: ${error.message}. Did you run scripts/seed-dev-user.sql against the local database?`,
      { status: 500 },
    );
  }
  return redirect("/internal/clients");
};
