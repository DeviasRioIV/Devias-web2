-- "Today" in Argentina, not in UTC.
--
-- The database clock is UTC, so `current_date` flips to tomorrow at 21:00
-- Argentina time (UTC-3, no DST). Between 21:00 and 24:00 a renewal due "today"
-- looked overdue and every "days remaining" was off by one. Everything that
-- compares against "today" now goes through public.today_ar().
--
-- The optional argument exists so the edge (late evening) can be tested with a
-- fixed instant; callers normally pass nothing.

create function public.today_ar(p_at timestamptz default now())
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone 'America/Argentina/Buenos_Aires')::date;
$$;

revoke execute on function public.today_ar(timestamptz) from public, anon;
grant execute on function public.today_ar(timestamptz) to authenticated;

-- History rows: the day it was renewed, as seen in Argentina.
alter table public.renewal_events alter column renewed_on set default public.today_ar();

-- renew_renewal(): same logic as before, comparing against today_ar().
create or replace function public.renew_renewal(
  p_renewal_id uuid,
  p_amount     numeric default null,
  p_note       text default null
)
returns date
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r        public.renewals%rowtype;
  step     interval;
  n        integer := 1;
  new_due  date;
begin
  select * into r from public.renewals where id = p_renewal_id for update;
  if not found then
    raise exception 'renewal_not_found' using errcode = 'P0002';
  end if;
  if r.cancelled_at is not null then
    raise exception 'renewal_cancelled' using errcode = 'P0001';
  end if;

  step := case r.period_unit
    when 'day'   then make_interval(days   => r.period_count)
    when 'week'  then make_interval(weeks  => r.period_count)
    when 'month' then make_interval(months => r.period_count)
    else              make_interval(years  => r.period_count)
  end;

  new_due := (r.due_on + step * n)::date;
  while new_due <= public.today_ar() loop
    n := n + 1;
    new_due := (r.due_on + step * n)::date;
  end loop;

  update public.renewals set due_on = new_due where id = r.id;

  insert into public.renewal_events (renewal_id, previous_due_on, new_due_on, amount, note)
  values (r.id, r.due_on, new_due, coalesce(p_amount, r.cost), nullif(btrim(p_note), ''));

  return new_due;
end;
$$;

-- The overview view: same columns, "today" in Argentina.
create or replace view public.renewals_overview
with (security_invoker = true) as
select
  r.*,
  c.name as client_name,
  (r.due_on - public.today_ar()) as days_remaining,
  case
    when r.cancelled_at is not null then 'cancelled'
    when r.due_on - public.today_ar() <= 0 then 'overdue'
    when r.due_on - public.today_ar() <= r.notice_days then 'due_soon'
    else 'ok'
  end as alert_state
from public.renewals r
left join public.clients c on c.id = r.client_id;
