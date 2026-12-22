-- Local development only. Creates the test member used by /internal/auth/dev-login.
-- Run it against the LOCAL stack, never against the remote project:
--
--   docker exec -i supabase_db_devias-web-2 psql -U postgres -d postgres < scripts/seed-dev-user.sql
--
-- It skips the invitation trigger (session_replication_role = replica) because
-- the real flow only admits Google sign-ins, which don't work locally.
-- Idempotent: re-running recreates the user.

begin;
set session_replication_role = replica;

-- Cascades are triggers too, so with replica mode on they don't fire: delete the
-- dependent rows by hand.
delete from public.profiles where email = 'dev@local.test';
delete from auth.identities where user_id = '11111111-1111-1111-1111-111111111111';
delete from auth.users where email = 'dev@local.test';

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, reauthentication_token, phone_change, phone_change_token
) values (
  '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'dev@local.test',
  crypt('dev-local-only-123', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Dev Local","email_verified":true}', now(), now(),
  '', '', '', '', '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (
  gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'email',
  '{"sub":"11111111-1111-1111-1111-111111111111","email":"dev@local.test","email_verified":true}',
  now(), now(), now()
);

-- super_admin so every screen (users, delete client) can be tried.
insert into public.profiles (id, email, full_name, role)
values ('11111111-1111-1111-1111-111111111111', 'dev@local.test', 'Dev Local', 'super_admin');

-- Two extra demo members so the recipients picker has people to choose from.
-- (Local only, same trigger bypass as above. They can't log in: no password.)
delete from public.profiles where email in ('ana@local.test', 'beto@local.test');
delete from auth.users where email in ('ana@local.test', 'beto@local.test');
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@local.test', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Ana Pérez"}', now(), now()),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'beto@local.test', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Beto Gómez"}', now(), now());
insert into public.profiles (id, email, full_name, role) values
  ('22222222-2222-2222-2222-222222222222', 'ana@local.test', 'Ana Pérez', 'admin'),
  ('33333333-3333-3333-3333-333333333333', 'beto@local.test', 'Beto Gómez', 'super_admin');

commit;
