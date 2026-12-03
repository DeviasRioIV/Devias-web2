/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  // Populated by src/middleware.ts for every /internal route.
  interface Locals {
    supabase: import("@supabase/supabase-js").SupabaseClient;
    profile?: import("./lib/internal/supabase").Profile;
  }
}
