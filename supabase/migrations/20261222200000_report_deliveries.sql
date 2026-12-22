-- Deliveries of a report to the client, and the view the reports list reads.
--
-- A delivery is what was *actually communicated*: by email (to which contacts,
-- with the result of each) or by another channel the team marks by hand
-- (WhatsApp, a meeting, a PDF sent from somewhere else). Each one keeps a
-- snapshot of the content as it went out, so editing the items afterwards never
-- rewrites history. Rows are never updated or deleted, and a report that has
-- deliveries cannot be deleted.

create table public.report_deliveries (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references public.reports (id) on delete restrict,
  client_id   uuid not null references public.clients (id) on delete restrict,
  channel     text not null default 'email',
  subject     text not null,
  -- [{ "email": "...", "name": "...", "status": "sent" | "failed", "error": "..." }]
  recipients  jsonb not null default '[]'::jsonb,
  note        text,
  -- The report as it was sent: title, period, texts and the items grouped by section.
  snapshot    jsonb not null,
  sent_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  sent_at     timestamptz not null default now(),
  constraint report_deliveries_channel_check check (channel in ('email', 'manual')),
  constraint report_deliveries_subject_check check (btrim(subject) <> '' and char_length(subject) <= 300),
  constraint report_deliveries_note_length check (note is null or char_length(note) <= 1000),
  constraint report_deliveries_recipients_array check (jsonb_typeof(recipients) = 'array'),
  constraint report_deliveries_snapshot_object check (jsonb_typeof(snapshot) = 'object'),
  -- An email delivery says who it went to; a manual one may not.
  constraint report_deliveries_email_has_recipients check (
    channel = 'manual' or jsonb_array_length(recipients) > 0
  )
);

create index report_deliveries_report_idx on public.report_deliveries (report_id, sent_at desc);
create index report_deliveries_client_idx on public.report_deliveries (client_id, sent_at desc);
create index report_deliveries_sent_by_idx on public.report_deliveries (sent_by);

alter table public.report_deliveries enable row level security;
revoke all on table public.report_deliveries from anon, authenticated;
-- No update, no delete: it is a log.
grant select, insert on table public.report_deliveries to authenticated;

create policy "Members read report deliveries"
  on public.report_deliveries for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members record report deliveries"
  on public.report_deliveries for insert to authenticated
  with check (
    (select public.is_internal_member())
    and (sent_by is null or sent_by = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- reports_overview: what the list shows for each report
-- ---------------------------------------------------------------------------
--   items_count        included items of the client inside the period
--   last_sent_at       latest delivery (any channel), and which channel it was
--   deliveries_count   how many deliveries it has
--   changed_since_sent the report or one of its items was edited after the last delivery
create view public.reports_overview
with (security_invoker = true) as
select
  r.*,
  c.name as client_name,
  (
    select count(*)::integer
    from public.report_items i
    where i.client_id = r.client_id
      and i.visibility = 'included'
      and i.item_date between r.period_start and r.period_end
  ) as items_count,
  d.sent_at as last_sent_at,
  d.channel as last_channel,
  coalesce(d.total, 0)::integer as deliveries_count,
  coalesce(
    d.sent_at is not null and (
      r.updated_at > d.sent_at
      or exists (
        select 1
        from public.report_items i
        where i.client_id = r.client_id
          and i.item_date between r.period_start and r.period_end
          and i.updated_at > d.sent_at
      )
    ),
    false
  ) as changed_since_sent
from public.reports r
join public.clients c on c.id = r.client_id
left join lateral (
  select x.sent_at, x.channel, count(*) over () as total
  from public.report_deliveries x
  where x.report_id = r.id
  order by x.sent_at desc
  limit 1
) d on true;
