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

commit;
