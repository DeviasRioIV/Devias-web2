-- Reports: what was worked on for a client, written up for them.
--
-- Model (decided with the team, after the example repo's "items" + "reports"):
--   report_items  the *news*, kept per client with a date. They are written by
--                 hand, pasted from an old mail, or (later) imported from ClickUp,
--                 and managed in their own screen (filter by client and period).
--                 `visibility` says whether one goes into reports: 'included',
--                 'excluded', or 'pending' (imported, still to be reviewed).
--                 `source` / `source_id` are there so an import can be repeated
--                 without duplicating (unique per client + source).
--   reports       just a client + a period + the wording around it (greeting,
--                 closing). Its content is every *included* item of that client
--                 whose date falls inside the period, grouped by `section`; the
--                 report screen is where you pick which items go in.
--
-- So changing the period changes what appears, and fixing an item in the
-- preview fixes the item itself. What a client actually *received* is frozen in
-- a snapshot when it is sent (added with the sending step), so editing items
-- later never rewrites history.
--
-- Access: any panel member reads and writes; only a super_admin deletes a report.
-- Items can be removed by any member (it is part of editing a draft).

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id) on delete restrict,
  title         text not null default 'Reporte mensual',
  period_start  date not null,
  period_end    date not null,
  greeting      text not null default '',
  intro         text not null default '',
  closing       text not null default '',
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint reports_title_not_blank check (btrim(title) <> '' and char_length(title) <= 150),
  constraint reports_period_order check (period_end >= period_start),
  -- A guard against a typo turning into a 100-year report.
  constraint reports_period_max check (period_end - period_start <= 366),
  constraint reports_texts_length check (
    char_length(greeting) <= 300 and char_length(intro) <= 2000 and char_length(closing) <= 1000
  )
);

create index reports_client_period_idx on public.reports (client_id, period_end desc);
create index reports_created_by_idx on public.reports (created_by);

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

alter table public.reports enable row level security;
revoke all on table public.reports from anon, authenticated;
grant select, insert, update, delete on table public.reports to authenticated;

create policy "Members read reports"
  on public.reports for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create reports"
  on public.reports for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members update reports"
  on public.reports for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Super admins delete reports"
  on public.reports for delete to authenticated
  using ((select public.is_internal_super_admin()));

-- ---------------------------------------------------------------------------
-- report_items
-- ---------------------------------------------------------------------------
create table public.report_items (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete restrict,
  item_date   date not null,           -- decides which period's report it falls in
  section     text,                    -- free-form heading, e.g. "Área Prestaciones"; null = "Otras novedades"
  title       text not null,
  body        text not null default '',
  position    integer not null default 0,  -- order of entry: sections and items keep it
  visibility  text not null default 'included', -- included | excluded | pending (to review)
  source      text not null default 'manual',
  source_id   text,                    -- id in the source system (ClickUp task, ...)
  source_url  text,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint report_items_title_not_blank check (btrim(title) <> '' and char_length(title) <= 200),
  constraint report_items_body_length check (char_length(body) <= 4000),
  constraint report_items_section_length check (
    section is null or (btrim(section) <> '' and char_length(section) <= 120)
  ),
  constraint report_items_source_check check (source in ('manual', 'paste', 'clickup')),
  constraint report_items_visibility_check check (visibility in ('included', 'excluded', 'pending')),
  constraint report_items_source_url_http check (
    source_url is null or source_url ~* '^https?://'
  )
);

-- Building a report = one client, one date range.
create index report_items_client_date_idx on public.report_items (client_id, item_date);
create index report_items_created_by_idx on public.report_items (created_by);
-- The items screen lists newest first across clients.
create index report_items_date_idx on public.report_items (item_date desc);
-- Re-importing the same ClickUp task must update it, not duplicate it.
create unique index report_items_source_uniq
  on public.report_items (client_id, source, source_id)
  where source_id is not null;

create trigger report_items_set_updated_at
  before update on public.report_items
  for each row execute function public.set_updated_at();

alter table public.report_items enable row level security;
revoke all on table public.report_items from anon, authenticated;
grant select, insert, update, delete on table public.report_items to authenticated;

create policy "Members read report items"
  on public.report_items for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create report items"
  on public.report_items for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members update report items"
  on public.report_items for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Members delete report items"
  on public.report_items for delete to authenticated
  using ((select public.is_internal_member()));
