// Guards the internal panel. Everything under /internal requires a signed-in
// member with a row in `profiles`, except the login page and the auth routes.
//
// The check runs on every request and reads the profile from the database, so
// removing a member (or changing their role) takes effect immediately instead
// of waiting for their access token to expire.
import { defineMiddleware } from "astro:middleware";
import { createSessionClient, type Profile } from "./lib/internal/supabase";

// The site routes with i18n prefixes always on, and Astro answers 404 to any
// *page* whose URL has no locale segment. The panel pages therefore live under
// src/pages/es/internal/ and are served at /internal/... through an internal
// rewrite below. (Endpoints, like /internal/auth/*, are not subject to that rule.)
const PAGE_REWRITE_PREFIX = "/es";

const PUBLIC_PATHS = new Set(["/internal/login"]);

function isPublic(pathname: string) {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith("/internal/auth/");
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  // The physical location of the pages is not a public URL: going through it
  // would skip the guard below.
  if (pathname === "/es/internal" || pathname.startsWith("/es/internal/")) {
    return new Response("Not found", { status: 404 });
  }
  if (pathname !== "/internal" && !pathname.startsWith("/internal/")) return next();

  const { supabase, responseHeaders } = createSessionClient(context.request, context.cookies);
  context.locals.supabase = supabase;

  const finish = (response: Response) => {
    responseHeaders.forEach((value, key) => response.headers.set(key, value));
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    // Per-user content: never let a shared cache keep it.
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };

  if (!isPublic(pathname)) {
    const { data } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return finish(context.redirect("/internal/login"));

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role")
      .eq("id", userId)
      .maybeSingle<Profile>();

    // Signed in with Google but not (or no longer) a member.
    if (!profile) {
      await supabase.auth.signOut();
      return finish(context.redirect("/internal/login?error=no_access"));
    }
    context.locals.profile = profile;

    if (pathname.startsWith("/internal/users") && profile.role !== "super_admin") {
      return finish(context.redirect("/internal?error=forbidden"));
    }
  }

  const isEndpoint = pathname.startsWith("/internal/auth/");
  return finish(await (isEndpoint ? next() : next(PAGE_REWRITE_PREFIX + pathname + context.url.search)));
});
