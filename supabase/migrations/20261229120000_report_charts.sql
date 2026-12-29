-- Charts (bar / line / pie) inside a report.
--
-- A chart belongs to ONE report (like the item selection: report_selected_items), so two
-- reports of the same client never share or overwrite each other's charts.
--
--   data    {"labels": [...], "series": [{"name": "...", "values": [...]}]}
--   anchor  where it sits in the report sheet, between blocks:
--             'start'              before everything
--             'end'                after everything (default)
--             'section:<name>'     right before that section
--             'item:<uuid>'        right after that item
--           (the app checks the format; a stale anchor just falls back to the end)
--   sort    order among charts sharing the same anchor
--
-- The limits that people may want to change later (points, series, charts per report) live
-- in the app (src/lib/internal/reports/charts/spec.ts), NOT here: the database only keeps a
-- loose ceiling so nothing absurd can be stored.

create table public.report_charts (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references public.reports (id) on delete cascade,
  type       text not null,
  title      text not null,
  note       text not null default '',
  data       jsonb not null,
  anchor     text not null default 'end',
  sort       integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_charts_type_check check (type in ('bar', 'line', 'pie')),
  constraint report_charts_title_check check (btrim(title) <> '' and char_length(title) <= 200),
  constraint report_charts_note_check check (char_length(note) <= 1000),
  constraint report_charts_anchor_check check (char_length(anchor) between 1 and 300),
  constraint report_charts_data_check check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 50000)
);

create index report_charts_report_idx on public.report_charts (report_id, sort);

create trigger report_charts_set_updated_at
  before update on public.report_charts
  for each row execute function public.set_updated_at();

alter table public.report_charts enable row level security;
revoke all on table public.report_charts from anon, authenticated;
grant select, insert, update, delete on table public.report_charts to authenticated;

create policy "Members read report charts"
  on public.report_charts for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members add report charts"
  on public.report_charts for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members edit report charts"
  on public.report_charts for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Members delete report charts"
  on public.report_charts for delete to authenticated
  using ((select public.is_internal_member()));
