-- Fix: the `reports_overview` view (migration 20261222200000) was created without
-- its grants, so signed-in members got "permission denied" and the Reports list
-- could not load. Same grants as `renewals_overview`: members read, nobody else.
revoke all on table public.reports_overview from anon, authenticated;
grant select on table public.reports_overview to authenticated;
