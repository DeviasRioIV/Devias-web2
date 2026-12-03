import type { APIRoute } from "astro";

export const prerender = false;

// POST only: a GET logout can be triggered from any page with an <img> tag.
export const POST: APIRoute = async ({ locals, redirect }) => {
  await locals.supabase.auth.signOut();
  return redirect("/internal/login");
};
