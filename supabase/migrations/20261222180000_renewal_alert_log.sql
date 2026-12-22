-- Log of the renewal alerts that were actually sent, and of each daily run.
--
-- renewal_alert_log: one row per (renewal, expiry cycle, milestone, recipient
--   address). It is what keeps the daily job from mailing the same milestone
--   twice, and lets it catch up when a day was missed. Keyed by `due_on` so that
--   renewing (which moves the date) starts a fresh cycle by itself. Per
--   recipient, so that if one address fails and another succeeds, only the
--   failed one is retried the next day.
-- renewal_alert_runs: one row per job run (for the "last check" line in the panel).
--
-- Written only by the server with the secret key (the cron job). Panel members
-- can read both, nobody can write them through the Data API.

create table public.renewal_alert_log (
  id          uuid primary key default gen_random_uuid(),
  renewal_id  uuid not null references public.renewals (id) on delete cascade,
  due_on      date not null,          -- the expiry cycle this alert belongs to
  milestone   text not null,          -- window | d7 | d1 | d0 | overdue_w0, overdue_w1...
  email       text not null,
  sent_at     timestamptz not null default now(),
  constraint renewal_alert_log_email_lowercase check (email = lower(email))
);

-- Also serves lookups by renewal_id (leading column).
create unique index renewal_alert_log_uniq
  on public.renewal_alert_log (renewal_id, due_on, milestone, email);

alter table public.renewal_alert_log enable row level security;
revoke all on table public.renewal_alert_log from anon, authenticated;
grant select on table public.renewal_alert_log to authenticated;

create policy "Members read renewal alert log"
  on public.renewal_alert_log for select to authenticated
  using ((select public.is_internal_member()));

create table public.renewal_alert_runs (
  id               uuid primary key default gen_random_uuid(),
  ran_at           timestamptz not null default now(),
  trigger          text not null check (trigger in ('cron', 'manual')),
  renewals_checked integer not null default 0,   -- overdue / due soon at that moment
  due_for_alert    integer not null default 0,   -- of those, how many hit a new milestone
  mails_sent       integer not null default 0,
  mails_failed     integer not null default 0,
  uncovered        integer not null default 0,   -- renewals nobody was assigned to
  error            text
);

create index renewal_alert_runs_ran_at_idx on public.renewal_alert_runs (ran_at desc);

alter table public.renewal_alert_runs enable row level security;
revoke all on table public.renewal_alert_runs from anon, authenticated;
grant select on table public.renewal_alert_runs to authenticated;

create policy "Members read renewal alert runs"
  on public.renewal_alert_runs for select to authenticated
  using ((select public.is_internal_member()));
