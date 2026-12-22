-- Access control for the internal panel (/internal).
--
-- Model: nobody can sign in unless a super_admin invited their email first.
--   * `invitations` holds the pending invites (email + role + expiry).
--   * `profiles` holds the members that already signed in, with their role.
--   * A trigger on auth.users enforces the invite at the database level: a
--     sign-up that is not Google, has an unverified email or has no live
--     invitation is rejected, so it never creates a row in auth.users no matter
--     how the Auth settings are configured in the dashboard.
--
-- All writes to these tables go through the server with the secret key
-- (/internal/users), which bypasses RLS. The browser roles only get to read
-- their own profile, which the middleware uses to check the role on each request.
--
-- Bootstrapping the first super_admin (once, by hand, in the SQL editor):
--
--   insert into public.invitations (email, role, expires_at)
--   values ('you@example.com', 'super_admin', now() + interval '7 days');
--
-- ...then sign in at /internal/login with that Google account.

create type public.app_role as enum ('admin', 'super_admin');

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text,
  avatar_url  text,
  role        public.app_role not null,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- A member can read only their own profile. No insert/update/delete policy:
-- roles can only change through the server (secret key).
create policy "Members read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- invitations
-- ---------------------------------------------------------------------------
create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  email        text not null unique,
  role         public.app_role not null,
  invited_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  constraint invitations_email_lowercase check (email = lower(email))
);

create index invitations_invited_by_idx on public.invitations (invited_by);

-- RLS on and no policies: invisible to anon/authenticated, only the secret key
-- (server side) can read or write it.
alter table public.invitations enable row level security;
revoke all on table public.invitations from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Enforce the invitation when a user is created
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER because it runs as the Auth service and has to write to
-- `profiles` / `invitations`. It is a trigger function (cannot be called as an
-- RPC) and EXECUTE is revoked anyway.
create function public.handle_new_internal_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.invitations%rowtype;
begin
  -- Only Google, and only with an email Google has verified. Otherwise someone
  -- could register an invited address through another provider (or an
  -- unconfirmed email sign-up) and inherit the invitation.
  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'google'
     or coalesce(new.raw_user_meta_data ->> 'email_verified', 'false') <> 'true' then
    raise exception 'internal_access_denied: unsupported sign-in method';
  end if;

  select * into invite
  from public.invitations
  where email = lower(new.email)
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'internal_access_denied: no valid invitation for this email';
  end if;

  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    invite.role
  );

  update public.invitations set accepted_at = now() where id = invite.id;

  return new;
end;
$$;

revoke execute on function public.handle_new_internal_user() from public, anon, authenticated;

create trigger on_auth_user_created_internal_access
  after insert on auth.users
  for each row execute function public.handle_new_internal_user();
