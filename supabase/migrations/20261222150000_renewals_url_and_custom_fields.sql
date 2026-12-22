-- Renewals: a link to where each one is renewed, and free-form extra data.
--
--  * renewal_url   : where to go to pay/renew (registrar panel, hosting, ...).
--                    http(s) only, so it can be rendered as a link safely.
--  * custom_fields : ordered list of {"label": "...", "value": "..."} pairs the
--                    user adds as needed (account number, DNS, plan, ...).
--                    A JSON array (not an object) to keep order and allow
--                    repeated labels. Replaces the unused `metadata` column.
--
-- Plain text visible to every panel member: not a place for passwords.
--
-- The overview view copies the table's columns when it is created, so it has
-- to be dropped and recreated for the new columns to show up.

drop view public.renewals_overview;

alter table public.renewals drop column metadata;

alter table public.renewals
  add column renewal_url   text,
  add column custom_fields jsonb not null default '[]';

alter table public.renewals
  add constraint renewals_renewal_url_http check (
    renewal_url is null or (renewal_url ~* '^https?://' and char_length(renewal_url) <= 500)
  ),
  add constraint renewals_custom_fields_array check (
    jsonb_typeof(custom_fields) = 'array' and jsonb_array_length(custom_fields) <= 30
  );

create view public.renewals_overview
with (security_invoker = true) as
select
  r.*,
  c.name as client_name,
  (r.due_on - current_date) as days_remaining,
  case
    when r.cancelled_at is not null then 'cancelled'
    when r.due_on - current_date <= 0 then 'overdue'
    when r.due_on - current_date <= r.notice_days then 'due_soon'
    else 'ok'
  end as alert_state
from public.renewals r
left join public.clients c on c.id = r.client_id;

revoke all on table public.renewals_overview from anon, authenticated;
grant select on table public.renewals_overview to authenticated;
