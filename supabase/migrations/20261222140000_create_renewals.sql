-- Renewals (domains, hosting, SSL, licenses...) and their renewal history.
--
-- A renewal may or may not belong to a client (client_id is nullable). The alert
-- state (overdue / due soon / ok) is never stored: the `renewals_overview` view
-- computes it from today's date, so it can't go stale.
--
-- Access model is the same as clients: any internal member reads and writes,
-- only a super_admin hard-deletes. Cancelling (cancelled_at) is the normal way
-- to retire one; `renewal_events` keeps the history.

create type public.renewal_category as enum ('domain', 'hosting', 'ssl', 'license', 'email', 'other');
create type public.period_unit as enum ('day', 'week', 'month', 'year');

-- ---------------------------------------------------------------------------
-- renewals
-- ---------------------------------------------------------------------------
create table public.renewals (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid references public.clients (id) on delete restrict,
  category      public.renewal_category not null default 'other',
  name          text not null,                 -- e.g. midominio.com.ar
  provider      text,
  started_on    date,
  due_on        date not null,                 -- next expiration
  period_count  integer not null default 1 check (period_count > 0),
  period_unit   public.period_unit not null default 'year',
  notice_days   integer not null default 30 check (notice_days >= 0),
  cost          numeric(14, 2) check (cost is null or cost >= 0),
  currency      char(3) not null default 'ARS',
  notes         text,
  metadata      jsonb not null default '{}',   -- free-form extras (DNS, account...)
  cancelled_at  timestamptz,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint renewals_name_not_blank check (btrim(name) <> ''),
  constraint renewals_currency_upper check (currency = upper(currency))
);

create index renewals_client_id_idx on public.renewals (client_id);
create index renewals_created_by_idx on public.renewals (created_by);
-- "What expires next" is the main query, and it only concerns active ones.
create index renewals_active_due_idx on public.renewals (due_on) where cancelled_at is null;

create trigger renewals_set_updated_at
  before update on public.renewals
  for each row execute function public.set_updated_at();

alter table public.renewals enable row level security;
revoke all on table public.renewals from anon, authenticated;
grant select, insert, update, delete on table public.renewals to authenticated;

create policy "Members read renewals"
  on public.renewals for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create renewals"
  on public.renewals for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members update renewals"
  on public.renewals for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Super admins delete renewals"
  on public.renewals for delete to authenticated
  using ((select public.is_internal_super_admin()));

-- ---------------------------------------------------------------------------
-- renewal_events: one row per time someone pressed "Renew"
-- ---------------------------------------------------------------------------
-- Append-only from the panel: members can read and add, nobody edits history.
create table public.renewal_events (
  id               uuid primary key default gen_random_uuid(),
  renewal_id       uuid not null references public.renewals (id) on delete cascade,
  renewed_on       date not null default current_date,
  previous_due_on  date not null,
  new_due_on       date not null,
  amount           numeric(14, 2) check (amount is null or amount >= 0),
  note             text,
  created_by       uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now()
);

create index renewal_events_renewal_id_idx on public.renewal_events (renewal_id, renewed_on desc);
create index renewal_events_created_by_idx on public.renewal_events (created_by);

alter table public.renewal_events enable row level security;
revoke all on table public.renewal_events from anon, authenticated;
grant select, insert on table public.renewal_events to authenticated;

create policy "Members read renewal events"
  on public.renewal_events for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create renewal events"
  on public.renewal_events for insert to authenticated
  with check ((select public.is_internal_member()));

-- ---------------------------------------------------------------------------
-- renew_renewal(): advance the due date by one period and log it, atomically
-- ---------------------------------------------------------------------------
-- The new date is anchored on the previous due date (not on today), so renewing
-- a few days late doesn't shift the cycle. If it was overdue by more than a
-- period, it advances as many periods as needed to land in the future.
-- SECURITY INVOKER: it runs with the caller's rights, so RLS still applies.
create function public.renew_renewal(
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
  while new_due <= current_date loop
    n := n + 1;
    new_due := (r.due_on + step * n)::date;
  end loop;

  update public.renewals set due_on = new_due where id = r.id;

  insert into public.renewal_events (renewal_id, previous_due_on, new_due_on, amount, note)
  values (r.id, r.due_on, new_due, coalesce(p_amount, r.cost), nullif(btrim(p_note), ''));

  return new_due;
end;
$$;

revoke execute on function public.renew_renewal(uuid, numeric, text) from public, anon;
grant execute on function public.renew_renewal(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- renewals_overview: renewals + client name + computed alert state
-- ---------------------------------------------------------------------------
-- security_invoker so the caller's RLS applies to the underlying tables.
--   overdue  : due today or already past
--   due_soon : within the notice window
--   ok       : further away
--   cancelled: retired, never alerts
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
