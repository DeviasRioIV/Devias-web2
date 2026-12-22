// Registers `/internal` and everything under it as a real route.
//
// Why this file exists: the panel pages physically live in src/pages/es/internal/
// and the middleware rewrites /internal/... to them. Vercel's routing table is
// built from the files, so without a route for /internal/* the request falls into
// the adapter's last catch-all, which is marked `status: 404`: Vercel then forces
// a 404 status on the response even when the middleware answered 302 (redirect to
// the login) or 200 (the page). With this route the request goes to the function
// untouched and the middleware's status is the one the browser gets.
//
// The handler itself is never reached for a valid page: the middleware always
// either redirects or rewrites to /es/internal/... first. Anything that gets here
// is a path that doesn't exist.
import type { APIRoute } from "astro";

export const prerender = false;

export const ALL: APIRoute = () => new Response("Not found", { status: 404 });
