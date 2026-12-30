-- A second level under the section of a news item: "Área Gestión Financiera" > "Aplicación Móvil".
--
-- Free text like `section` (typed by hand, never inferred from imported text). Optional, and it
-- only makes sense INSIDE a section: an item with a subsection must have a section.
-- Existing items get null, so nothing changes for them. No grants needed: report_items already
-- has its table-level grants and RLS, which cover new columns.

alter table public.report_items
  add column subsection text,
  add constraint report_items_subsection_check check (
    subsection is null
    or (section is not null and btrim(subsection) <> '' and char_length(subsection) <= 120)
  );
