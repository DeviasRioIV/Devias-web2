-- Storage for client logos.
--
-- Private bucket: nothing is reachable by public URL. The panel shows logos
-- through short-lived signed URLs created with the member's session, and the
-- server (report PDFs / emails) can read them with the secret key.
--
-- Objects live under `<client_id>/<random>.<ext>`; `clients.logo_path` stores
-- that key. Only PNG / JPEG / WebP, max 2 MB. SVG is left out on purpose: it
-- can carry scripts, which would run if someone opened the object URL directly.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-logos',
  'client-logos',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Any internal member can see, add and remove logos. Logos are never edited in
-- place (every upload gets a new key), so there is no UPDATE policy.
create policy "Members read client logos"
  on storage.objects for select to authenticated
  using (bucket_id = 'client-logos' and (select public.is_internal_member()));

create policy "Members upload client logos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'client-logos' and (select public.is_internal_member()));

create policy "Members delete client logos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'client-logos' and (select public.is_internal_member()));
