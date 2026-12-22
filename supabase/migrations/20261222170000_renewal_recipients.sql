-- Who gets the renewal alerts.
--
-- One table, two scopes:
--   renewal_id = <uuid>  -> receives alerts for that renewal only
--   renewal_id IS NULL   -> the general list: receives alerts for EVERY renewal
-- A recipient is either a panel member (profile_id) or a plain email address
-- (email) for people who have no account. A person in both scopes still gets one
-- mail per alert day (the sender de-duplicates by address).
--
-- For now any panel member can edit both scopes (the team asked for no role
-- limit yet); tighten the policies later if that changes.

-- ---------------------------------------------------------------------------
-- internal_members(): the people a recipient can be picked from
-- ---------------------------------------------------------------------------
-- `profiles` only lets each member read their own row, but every member needs to
-- see their colleagues to pick them. SECURITY DEFINER + an explicit membership
-- check, and only the columns the picker needs.
create function public.internal_members()
returns table (id uuid, email text, full_name text, role public.app_role)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.full_name, p.role
  from public.profiles p
  where (select public.is_internal_member())
  order by coalesce(nullif(btrim(p.full_name), ''), p.email);
$$;

revoke execute on function public.internal_members() from public, anon;
grant execute on function public.internal_members() to authenticated;

-- ---------------------------------------------------------------------------
-- renewal_recipients
-- ---------------------------------------------------------------------------
create table public.renewal_recipients (
  id          uuid primary key default gen_random_uuid(),
  renewal_id  uuid references public.renewals (id) on delete cascade,  -- NULL = general list
  profile_id  uuid references public.profiles (id) on delete cascade,
  email       text,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  -- exactly one of member / external email
  constraint renewal_recipients_one_target check ((profile_id is null) <> (email is null)),
  constraint renewal_recipients_email_clean check (
    email is null or (
      email = lower(email)
      and char_length(email) <= 254
      and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
  )
);

-- No duplicates inside a scope. NULL scope (general list) is mapped to a fixed
-- uuid so the unique index treats it like any other scope.
create unique index renewal_recipients_member_uniq
  on public.renewal_recipients (coalesce(renewal_id, '00000000-0000-0000-0000-000000000000'::uuid), profile_id)
  where profile_id is not null;
create unique index renewal_recipients_email_uniq
  on public.renewal_recipients (coalesce(renewal_id, '00000000-0000-0000-0000-000000000000'::uuid), email)
  where email is not null;

create index renewal_recipients_renewal_id_idx on public.renewal_recipients (renewal_id);
create index renewal_recipients_profile_id_idx on public.renewal_recipients (profile_id);
create index renewal_recipients_created_by_idx on public.renewal_recipients (created_by);

alter table public.renewal_recipients enable row level security;
revoke all on table public.renewal_recipients from anon, authenticated;
grant select, insert, delete on table public.renewal_recipients to authenticated;

create policy "Members read renewal recipients"
  on public.renewal_recipients for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members add renewal recipients"
  on public.renewal_recipients for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members remove renewal recipients"
  on public.renewal_recipients for delete to authenticated
  using ((select public.is_internal_member()));

-- ---------------------------------------------------------------------------
-- set_renewal_recipients(): replace one scope's list in a single transaction
-- ---------------------------------------------------------------------------
-- p_renewal_id NULL replaces the general list. Emails are trimmed/lowercased and
-- repeated entries collapse. SECURITY INVOKER: RLS still applies.
create function public.set_renewal_recipients(
  p_renewal_id uuid,
  p_member_ids uuid[],
  p_emails     text[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_renewal_id is not null
     and not exists (select 1 from public.renewals where id = p_renewal_id) then
    raise exception 'renewal_not_found' using errcode = 'P0002';
  end if;

  delete from public.renewal_recipients where renewal_id is not distinct from p_renewal_id;

  insert into public.renewal_recipients (renewal_id, profile_id)
  select p_renewal_id, m from (select distinct unnest(coalesce(p_member_ids, '{}'::uuid[])) as m) s;

  insert into public.renewal_recipients (renewal_id, email)
  select p_renewal_id, e
  from (select distinct lower(btrim(x)) as e from unnest(coalesce(p_emails, '{}'::text[])) as x) s
  where e <> '';
end;
$$;

revoke execute on function public.set_renewal_recipients(uuid, uuid[], text[]) from public, anon;
grant execute on function public.set_renewal_recipients(uuid, uuid[], text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- overview view: + has_recipients (someone will actually be told)
-- ---------------------------------------------------------------------------
-- New column goes last, so CREATE OR REPLACE keeps the existing ones intact.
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
  end as alert_state,
  exists (
    select 1 from public.renewal_recipients rr
    where rr.renewal_id = r.id or rr.renewal_id is null
  ) as has_recipients
from public.renewals r
left join public.clients c on c.id = r.client_id;
