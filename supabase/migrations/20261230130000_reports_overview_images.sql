-- "Changes since sent" now also notices IMAGES: one added, edited (caption) or moved after the
-- last send (report_images.updated_at), or one deleted (the count differs from the images the
-- send carried: snapshot -> 'images'; sends from before this feature have none = 0).
-- Everything else about the view is exactly as in 20261229130000 (create or replace, same columns).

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
      or exists (
        select 1 from public.report_charts rc
        where rc.report_id = r.id and rc.updated_at > d.sent_at
      )
      or exists (
        select 1 from public.report_images ri
        where ri.report_id = r.id and ri.updated_at > d.sent_at
      )
      or (select count(*) from public.report_images ri where ri.report_id = r.id)
         <> case when jsonb_typeof(d.snapshot -> 'images') = 'array'
                 then jsonb_array_length(d.snapshot -> 'images') else 0 end
      or (select count(*) from public.report_charts rc where rc.report_id = r.id)
         <> case when jsonb_typeof(d.snapshot -> 'charts') = 'array'
                 then jsonb_array_length(d.snapshot -> 'charts') else 0 end
    ),
    false
  ) as changed_since_sent
from public.reports r
join public.clients c on c.id = r.client_id
left join lateral (
  select x.sent_at, x.channel, x.snapshot, count(*) over () as total
  from public.report_deliveries x
  where x.report_id = r.id
  order by x.sent_at desc
  limit 1
) d on true;

revoke all on table public.reports_overview from anon, authenticated;
grant select on table public.reports_overview to authenticated;
