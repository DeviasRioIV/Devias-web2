-- Which items go into WHICH report.
--
-- Until now "this item goes in reports" was a column of the item (report_items.visibility),
-- so two reports of the same client shared the same ticks: ticking everything in one
-- report ticked it in the other too. The selection belongs to the report.
--
-- report_selected_items: one row = "this item is in this report". No row = not in it.
-- report_items.visibility stays only to flag items still to review ('pending'); the old
-- 'included' / 'excluded' values are no longer read.

create table public.report_selected_items (
  report_id  uuid not null references public.reports (id) on delete cascade,
  item_id    uuid not null references public.report_items (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, item_id)
);

create index report_selected_items_item_idx on public.report_selected_items (item_id);

alter table public.report_selected_items enable row level security;
revoke all on table public.report_selected_items from anon, authenticated;
grant select, insert, delete on table public.report_selected_items to authenticated;

create policy "Members read report selection"
  on public.report_selected_items for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members add to report selection"
  on public.report_selected_items for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members remove from report selection"
  on public.report_selected_items for delete to authenticated
  using ((select public.is_internal_member()));

-- Keep what existing reports already had: every included item of the client inside the period.
insert into public.report_selected_items (report_id, item_id)
select r.id, i.id
from public.reports r
join public.report_items i
  on i.client_id = r.client_id
 and i.visibility = 'included'
 and i.item_date between r.period_start and r.period_end
on conflict do nothing;

-- The list counts / "changed since sent" now look at the report's own selection.
create or replace view public.reports_overview
with (security_invoker = true) as
select
  r.*,
  c.name as client_name,
  (
    select count(*)::integer
    from public.report_selected_items s
    join public.report_items i on i.id = s.item_id
    where s.report_id = r.id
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
        from public.report_selected_items s
        join public.report_items i on i.id = s.item_id
        where s.report_id = r.id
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

revoke all on table public.reports_overview from anon, authenticated;
grant select on table public.reports_overview to authenticated;
