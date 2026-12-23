-- Fix: grant the `service_role` (the server-side secret key) the table privileges the
-- panel's server code needs.
--
-- This project's default privileges give new tables NO access to `service_role`
-- (only REFERENCES/TRIGGER/TRUNCATE), and until now only `authenticated` was granted
-- explicitly. Local Supabase has permissive defaults, so everything worked locally and
-- failed in production with "permission denied for table profiles":
--   - the daily alerts cron (/api/cron/renewals), and
--   - the Usuarios page (invite, change role, delete invitation).
--
-- Least privilege: only what each piece of server code really does. The service role
-- bypasses RLS, but it still needs table privileges.

-- Usuarios page (src/pages/es/internal/users.astro)
grant select, update on table public.profiles to service_role;
grant select, insert, update, delete on table public.invitations to service_role;

-- Alerts cron (src/lib/internal/alerts/*): reads what is due and who is a member,
-- writes the log of what it sent and a summary of each run.
grant select on table public.renewals_overview to service_role;
-- renewals_overview is a security_invoker view: the caller also needs the tables under it.
grant select on table public.renewals to service_role;
grant select on table public.clients to service_role;
grant select on table public.renewal_recipients to service_role;
grant select, insert on table public.renewal_alert_log to service_role;
grant insert on table public.renewal_alert_runs to service_role;
-- The view calls today_ar().
grant execute on function public.today_ar(timestamptz) to service_role;
