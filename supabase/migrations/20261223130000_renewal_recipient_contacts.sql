-- A client's contacts can be recipients of a renewal's alerts.
--
-- A recipient row is now one of: a panel member (profile_id), a plain email, or a
-- client contact (contact_id). The contact is stored BY REFERENCE, so if the
-- contact's address changes on the client page the alerts follow it, and if the
-- contact is deleted the row disappears with it (on delete cascade).
-- Contacts only make sense on a specific renewal, never on the general list.

alter table public.renewal_recipients
  add column contact_id uuid references public.client_contacts (id) on delete cascade;

alter table public.renewal_recipients drop constraint renewal_recipients_one_target;
alter table public.renewal_recipients
  add constraint renewal_recipients_one_target
    check (num_nonnulls(profile_id, email, contact_id) = 1),
  add constraint renewal_recipients_contact_needs_renewal
    check (contact_id is null or renewal_id is not null);

create unique index renewal_recipients_contact_uniq
  on public.renewal_recipients (renewal_id, contact_id)
  where contact_id is not null;
create index renewal_recipients_contact_id_idx on public.renewal_recipients (contact_id);

-- ---------------------------------------------------------------------------
-- set_renewal_recipients(): + p_contact_ids
-- ---------------------------------------------------------------------------
-- p_contact_ids NULL  -> leave this scope's contact rows untouched (what the previous
--                        version of the app sends, so deploys can overlap safely).
-- p_contact_ids array -> replace them. Only contacts of THE RENEWAL'S client and with
--                        an email are kept; anything else is silently dropped.
drop function public.set_renewal_recipients(uuid, uuid[], text[]);

create function public.set_renewal_recipients(
  p_renewal_id  uuid,
  p_member_ids  uuid[],
  p_emails      text[],
  p_contact_ids uuid[] default null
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

  delete from public.renewal_recipients
  where renewal_id is not distinct from p_renewal_id
    and (p_contact_ids is not null or contact_id is null);

  insert into public.renewal_recipients (renewal_id, profile_id)
  select p_renewal_id, m from (select distinct unnest(coalesce(p_member_ids, '{}'::uuid[])) as m) s;

  insert into public.renewal_recipients (renewal_id, email)
  select p_renewal_id, e
  from (select distinct lower(btrim(x)) as e from unnest(coalesce(p_emails, '{}'::text[])) as x) s
  where e <> '';

  if p_renewal_id is not null and p_contact_ids is not null then
    insert into public.renewal_recipients (renewal_id, contact_id)
    select r.id, cc.id
    from public.renewals r
    join public.client_contacts cc on cc.client_id = r.client_id
    where r.id = p_renewal_id
      and cc.id = any (p_contact_ids)
      and cc.email is not null;
  end if;
end;
$$;

revoke execute on function public.set_renewal_recipients(uuid, uuid[], text[], uuid[]) from public, anon;
grant execute on function public.set_renewal_recipients(uuid, uuid[], text[], uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- has_recipients: a contact without an address cannot be told, so it doesn't count
-- ---------------------------------------------------------------------------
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
    select 1
    from public.renewal_recipients rr
    left join public.client_contacts cc on cc.id = rr.contact_id
    where (rr.renewal_id = r.id or rr.renewal_id is null)
      and (rr.contact_id is null or (cc.email is not null and cc.client_id = r.client_id))
  ) as has_recipients
from public.renewals r
left join public.clients c on c.id = r.client_id;

-- ---------------------------------------------------------------------------
-- service_role (alerts cron): read just the contact columns it needs
-- ---------------------------------------------------------------------------
-- Column-level on purpose: the cron never needs phones or the report flags. The view
-- above is security_invoker, so it needs these columns too when the cron queries it.
grant select (id, client_id, name, email) on table public.client_contacts to service_role;
