-- Clients and their contacts, shared by the internal tools (reports, renewals).
--
-- Access model: any internal panel member (a row in `profiles`) can read and
-- write; only a super_admin can hard-delete. Clients are normally *archived*
-- (archived_at) so old reports and renewals keep pointing at them.
--
-- Unlike `profiles` / `invitations`, these tables are used from the panel with
-- the signed-in user's session (not the secret key), so RLS does the gatekeeping
-- through the helper functions below.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Is the current user a member of the internal panel?
-- SECURITY DEFINER because `authenticated` can only read its own profile row;
-- it still needs to be callable from policies, so EXECUTE is granted to it.
create function public.is_internal_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid())
  );
$$;

create function public.is_internal_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'super_admin'
  );
$$;

revoke execute on function public.is_internal_member() from public, anon;
revoke execute on function public.is_internal_super_admin() from public, anon;
grant execute on function public.is_internal_member() to authenticated;
grant execute on function public.is_internal_super_admin() to authenticated;

-- Keeps updated_at fresh on every update. Reused by the next tables.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  legal_name  text,
  tax_id      text,                 -- CUIT / tax identifier
  website     text,
  notes       text,
  logo_path   text,                 -- path in a private Storage bucket (later)
  brand_color text,                 -- hex, used to brand reports
  archived_at timestamptz,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint clients_name_not_blank check (btrim(name) <> ''),
  constraint clients_brand_color_hex check (
    brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'
  )
);

create index clients_created_by_idx on public.clients (created_by);
-- Listing active clients by name is the common query.
create index clients_active_name_idx on public.clients (lower(name)) where archived_at is null;

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

alter table public.clients enable row level security;
revoke all on table public.clients from anon, authenticated;
grant select, insert, update, delete on table public.clients to authenticated;

create policy "Members read clients"
  on public.clients for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create clients"
  on public.clients for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members update clients"
  on public.clients for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Super admins delete clients"
  on public.clients for delete to authenticated
  using ((select public.is_internal_super_admin()));

-- ---------------------------------------------------------------------------
-- client_contacts
-- ---------------------------------------------------------------------------
-- A client can have several contacts; the flags decide who gets what.
create table public.client_contacts (
  id                        uuid primary key default gen_random_uuid(),
  client_id                 uuid not null references public.clients (id) on delete cascade,
  name                      text not null,
  email                     text,
  phone                     text,
  role                      text,   -- e.g. "CTO", "Billing"
  receives_reports          boolean not null default false,
  receives_renewal_alerts   boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint client_contacts_name_not_blank check (btrim(name) <> ''),
  constraint client_contacts_email_lowercase check (email is null or email = lower(email)),
  -- A contact that receives mail needs an address.
  constraint client_contacts_email_required check (
    email is not null or not (receives_reports or receives_renewal_alerts)
  )
);

create index client_contacts_client_id_idx on public.client_contacts (client_id);

create trigger client_contacts_set_updated_at
  before update on public.client_contacts
  for each row execute function public.set_updated_at();

alter table public.client_contacts enable row level security;
revoke all on table public.client_contacts from anon, authenticated;
grant select, insert, update, delete on table public.client_contacts to authenticated;

create policy "Members read client contacts"
  on public.client_contacts for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members create client contacts"
  on public.client_contacts for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members update client contacts"
  on public.client_contacts for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

-- Contacts are plain data of the client: any member can remove one.
create policy "Members delete client contacts"
  on public.client_contacts for delete to authenticated
  using ((select public.is_internal_member()));
