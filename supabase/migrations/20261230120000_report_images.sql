-- Pictures inside a report (screenshots, photos...), next to the charts.
--
-- Like charts (report_charts) and the item selection, an image belongs to ONE report.
-- The file lives in a private Storage bucket; this table holds where it is and how it is shown:
--   path     object key in the bucket `report-images`: <report_id>/<uuid>.<png|jpg>
--   caption  optional text under the picture;  alt  text for when the picture does not load
--   anchor   where it sits in the sheet, between blocks: the same values as charts
--            ('start' | 'end' | 'section:<name>' | 'section-other' | 'item:<uuid>');
--            `sort` orders blocks (charts and images together) that share an anchor.
--
-- The app compresses every upload (sharp: max 1600 px wide, JPEG or PNG, no metadata) BEFORE it
-- gets here, so the bucket only accepts PNG/JPEG, max 5 MB. How many images fit in a report is
-- an app setting (src/lib/internal/reports/images/limits.ts), not enforced here.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-images', 'report-images', false, 5242880, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Members read report images"
  on storage.objects for select to authenticated
  using (bucket_id = 'report-images' and (select public.is_internal_member()));

create policy "Members upload report images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'report-images' and (select public.is_internal_member()));

create policy "Members delete report images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'report-images' and (select public.is_internal_member()));

create table public.report_images (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references public.reports (id) on delete cascade,
  path       text not null,
  caption    text not null default '',
  alt        text not null default '',
  width      integer not null,
  height     integer not null,
  bytes      integer not null,
  anchor     text not null default 'end',
  sort       integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_images_path_check check (char_length(path) between 1 and 200),
  constraint report_images_caption_check check (char_length(caption) <= 500),
  constraint report_images_alt_check check (char_length(alt) <= 300),
  constraint report_images_size_check check (width between 1 and 10000 and height between 1 and 10000 and bytes between 1 and 20971520),
  constraint report_images_anchor_check check (char_length(anchor) between 1 and 300)
);

create index report_images_report_idx on public.report_images (report_id, sort);

create trigger report_images_set_updated_at
  before update on public.report_images
  for each row execute function public.set_updated_at();

alter table public.report_images enable row level security;
revoke all on table public.report_images from anon, authenticated;
grant select, insert, update, delete on table public.report_images to authenticated;

create policy "Members read report images"
  on public.report_images for select to authenticated
  using ((select public.is_internal_member()));

create policy "Members add report images"
  on public.report_images for insert to authenticated
  with check ((select public.is_internal_member()));

create policy "Members edit report images"
  on public.report_images for update to authenticated
  using ((select public.is_internal_member()))
  with check ((select public.is_internal_member()));

create policy "Members delete report images"
  on public.report_images for delete to authenticated
  using ((select public.is_internal_member()));
