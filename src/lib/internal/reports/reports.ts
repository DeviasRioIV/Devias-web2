// Types, validation and queries shared by the /internal/reports pages.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { addDays, defaultReportTitle, isValidDay } from "./dates";

export type Report = {
  id: string;
  client_id: string;
  title: string;
  period_start: string;
  period_end: string;
  greeting: string;
  intro: string;
  closing: string;
  created_at: string;
  updated_at: string;
};

export type ReportItemSource = "manual" | "paste" | "clickup";
/** Only "pending" (imported, still to review) means something now: which items go in a report is that report's own selection (report_selected_items). */
export type Visibility = "included" | "excluded" | "pending";

export const VISIBILITIES: { value: Visibility; label: string }[] = [
  { value: "pending", label: "Pendientes de revisar" },
];
export const SOURCES: { value: ReportItemSource; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "paste", label: "Texto pegado" },
  { value: "clickup", label: "ClickUp" },
];
export const sourceLabel = (v: string) => SOURCES.find((s) => s.value === v)?.label ?? v;

export type ReportItem = {
  id: string;
  client_id: string;
  item_date: string;
  section: string | null;
  subsection: string | null;
  title: string;
  body: string;
  position: number;
  visibility: Visibility;
  source: ReportItemSource;
  source_id: string | null;
  source_url: string | null;
  created_at: string;
  updated_at: string;
};

export const DEFAULT_GREETING = "Buen día, estimados:";
export const DEFAULT_CLOSING =
  "Quedamos a disposición y atentos ante cualquier inquietud, sugerencia o mejora que consideren necesaria implementar.";

export const MAX_IMPORT_ITEMS = 200;

// ---------------------------------------------------------------- validation
const text = (max: number, what: string) =>
  z.string().trim().max(max, `${what} es demasiado largo (máximo ${max} caracteres).`);
const day = (what: string) => z.string().refine(isValidDay, `${what} no es una fecha válida.`);

export const reportSchema = z
  .object({
    client_id: z.string().uuid("Elegí un cliente."),
    title: text(150, "El título").min(1, "El título es obligatorio."),
    period_start: day("La fecha de inicio"),
    period_end: day("La fecha de fin"),
    greeting: text(300, "El saludo"),
    intro: text(2000, "La introducción"),
    closing: text(1000, "El cierre"),
  })
  .refine((v) => v.period_end >= v.period_start, {
    message: "La fecha de fin no puede ser anterior a la de inicio.",
    path: ["period_end"],
  })
  .refine((v) => v.period_end <= addDays(v.period_start, 366), {
    message: "El período no puede superar un año.",
    path: ["period_end"],
  });

export type ReportFormValues = Record<
  "client_id" | "title" | "period_start" | "period_end" | "greeting" | "intro" | "closing",
  string
>;

const field = (form: FormData, name: string) => String(form.get(name) ?? "").replace(/\r\n/g, "\n");

export function reportFormValues(form: FormData): ReportFormValues {
  return {
    client_id: field(form, "client_id"),
    title: field(form, "title"),
    period_start: field(form, "period_start"),
    period_end: field(form, "period_end"),
    greeting: field(form, "greeting"),
    intro: field(form, "intro"),
    closing: field(form, "closing"),
  };
}

/** An empty title falls back to "Reporte mensual" / "anual" / "de novedades" by period. */
export function parseReportForm(form: FormData) {
  const raw = reportFormValues(form);
  const datesOk = isValidDay(raw.period_start) && isValidDay(raw.period_end);
  // With bad dates there is no period to name: any placeholder lets the date error be the one reported.
  const title = raw.title.trim() || (datesOk ? defaultReportTitle(raw.period_start, raw.period_end) : "Reporte");
  return reportSchema.safeParse({ ...raw, title });
}

export const itemSchema = z
  .object({
    section: text(120, "La sección").transform((v) => (v === "" ? null : v)),
    subsection: text(120, "La subárea").transform((v) => (v === "" ? null : v)),
    title: text(200, "El título").min(1, "El título es obligatorio."),
    body: text(4000, "La descripción"),
    item_date: day("La fecha"),
  })
  // A subsection lives inside a section (the database enforces it too).
  .refine((v) => v.subsection === null || v.section !== null, { message: "La subárea necesita una sección: completá también «Área / sección».", path: ["subsection"] });
export type ItemInput = z.infer<typeof itemSchema>;

export function parseItemForm(form: FormData) {
  return itemSchema.safeParse({
    section: field(form, "section"),
    subsection: field(form, "subsection"),
    title: field(form, "title"),
    body: field(form, "body"),
    item_date: field(form, "item_date"),
  });
}

/** What the "paste text" preview posts back: parallel lists + which rows are ticked. */
export type PreviewRow = { section: string; subsection: string; title: string; body: string; include: boolean; date: string };

export function previewRowsFromForm(form: FormData): PreviewRow[] {
  const sections = form.getAll("p_section").map(String);
  const subsections = form.getAll("p_subsection").map(String);
  const titles = form.getAll("p_title").map(String);
  const bodies = form.getAll("p_body").map(String);
  const dates = form.getAll("p_date").map(String);
  const included = new Set(form.getAll("p_include").map(String));
  return titles.slice(0, MAX_IMPORT_ITEMS).map((title, i) => ({
    section: (sections[i] ?? "").replace(/\r\n/g, "\n"),
    subsection: (subsections[i] ?? "").replace(/\r\n/g, "\n"),
    title: title.replace(/\r\n/g, "\n"),
    body: (bodies[i] ?? "").replace(/\r\n/g, "\n"),
    include: included.has(String(i)),
    date: dates[i] ?? "",
  }));
}

/** itemDate is the fallback for rows that came without a date of their own. */
export function parseImportRows(rows: PreviewRow[], itemDate: string) {
  const chosen = rows.filter((r) => r.include);
  if (chosen.length === 0) return { success: false as const, error: "Marcá al menos un ítem para importar." };
  const items: ItemInput[] = [];
  for (const [n, row] of chosen.entries()) {
    const parsed = itemSchema.safeParse({ ...row, item_date: row.date || itemDate });
    if (!parsed.success) {
      return { success: false as const, error: `Ítem ${n + 1}: ${parsed.error.issues[0]?.message ?? "revisá los datos."}` };
    }
    items.push(parsed.data);
  }
  return { success: true as const, items };
}

// ---------------------------------------------------------------- queries
/** Every item of the client whose date falls in the period (included or not). */
export async function loadPeriodItems(supabase: SupabaseClient, clientId: string, from: string, to: string) {
  const { data, error } = await supabase
    .from("report_items")
    .select("*")
    .eq("client_id", clientId)
    .gte("item_date", from)
    .lte("item_date", to)
    .order("position")
    .order("item_date")
    .returns<ReportItem[]>();
  if (error) console.error("[internal/reports] load items failed:", error);
  return { items: data ?? [], failed: Boolean(error) };
}

/** Ids of the items ticked in THIS report (the selection belongs to the report, not to the item). */
export async function loadSelectedIds(supabase: SupabaseClient, reportId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("report_selected_items").select("item_id").eq("report_id", reportId).limit(5000);
  if (error) console.error("[internal/reports] load selection failed:", error);
  return new Set((data ?? []).map((r) => r.item_id as string));
}

/** How many items ticked in this report have a date outside its period (a hint to the editor). */
export async function countOutsidePeriod(supabase: SupabaseClient, reportId: string, from: string, to: string) {
  const { count } = await supabase
    .from("report_selected_items")
    .select("item_id, report_items!inner(item_date)", { count: "exact", head: true })
    .eq("report_id", reportId)
    .or(`item_date.lt.${from},item_date.gt.${to}`, { referencedTable: "report_items" });
  return count ?? 0;
}

/** Puts items in a report's selection (already-there ones are left alone). */
export async function selectItems(supabase: SupabaseClient, reportId: string, itemIds: string[]) {
  if (itemIds.length === 0) return null;
  const { error } = await supabase
    .from("report_selected_items")
    .upsert(itemIds.map((item_id) => ({ report_id: reportId, item_id })), { onConflict: "report_id,item_id", ignoreDuplicates: true });
  return error;
}

export async function nextPosition(supabase: SupabaseClient, clientId: string): Promise<number> {
  const { data } = await supabase
    .from("report_items")
    .select("position")
    .eq("client_id", clientId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle<{ position: number }>();
  return (data?.position ?? 0) + 1;
}

/** Section names already in use (of one client, or of all), for the autocomplete and filters. */
export async function sectionNames(supabase: SupabaseClient, clientId: string | null): Promise<string[]> {
  let query = supabase.from("report_items").select("section").not("section", "is", null).limit(1000);
  if (clientId) query = query.eq("client_id", clientId);
  const { data } = await query;
  return [...new Set((data ?? []).map((r) => r.section as string))].sort((a, b) => a.localeCompare(b, "es"));
}

/** Subsection names already in use (of one client, or of all), for the autocomplete and filters. */
export async function subsectionNames(supabase: SupabaseClient, clientId: string | null): Promise<string[]> {
  let query = supabase.from("report_items").select("subsection").not("subsection", "is", null).limit(1000);
  if (clientId) query = query.eq("client_id", clientId);
  const { data } = await query;
  return [...new Set((data ?? []).map((r) => r.subsection as string))].sort((a, b) => a.localeCompare(b, "es"));
}

// ---------------------------------------------------------------- items screen
export const PAGE_SIZE = 50;
export const NO_SECTION = "__none";

export type ItemFilters = {
  client: string | null;
  from: string | null;
  to: string | null;
  visibility: Visibility | null;
  source: ReportItemSource | null;
  section: string | null;
  subsection: string | null;
  q: string;
  page: number;
};

/** Reads the filters from the query string; anything invalid is simply ignored. */
export function parseItemFilters(params: URLSearchParams): ItemFilters {
  const client = z.string().uuid().safeParse(params.get("client"));
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const visibility = params.get("visibility");
  const source = params.get("source");
  const section = (params.get("section") ?? "").slice(0, 120);
  const subsection = (params.get("subsection") ?? "").slice(0, 120);
  const page = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    client: client.success ? client.data : null,
    from: isValidDay(from) ? from : null,
    to: isValidDay(to) ? to : null,
    visibility: VISIBILITIES.some((v) => v.value === visibility) ? (visibility as Visibility) : null,
    source: SOURCES.some((s) => s.value === source) ? (source as ReportItemSource) : null,
    section: section === "" ? null : section,
    subsection: subsection === "" ? null : subsection,
    // These characters are meaningful inside a PostgREST filter: drop them rather than escape.
    q: (params.get("q") ?? "").replace(/[,()*\\%_]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80),
    page: Number.isFinite(page) && page >= 1 ? Math.min(page, 500) : 1,
  };
}

export const hasActiveFilters = (f: ItemFilters) =>
  Boolean(f.client || f.from || f.to || f.visibility || f.source || f.section || f.subsection || f.q);

export type ItemWithClient = ReportItem & { clients: { id: string; name: string } | null };

export async function searchItems(supabase: SupabaseClient, f: ItemFilters) {
  let query = supabase.from("report_items").select("*, clients(id, name)", { count: "exact" });
  if (f.client) query = query.eq("client_id", f.client);
  if (f.from) query = query.gte("item_date", f.from);
  if (f.to) query = query.lte("item_date", f.to);
  if (f.visibility) query = query.eq("visibility", f.visibility);
  if (f.source) query = query.eq("source", f.source);
  if (f.section === NO_SECTION) query = query.is("section", null);
  else if (f.section) query = query.eq("section", f.section);
  if (f.subsection) query = query.eq("subsection", f.subsection);
  if (f.q) query = query.or(`title.ilike.%${f.q}%,body.ilike.%${f.q}%`);
  const start = (f.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order("item_date", { ascending: false })
    .order("position", { ascending: false })
    .range(start, start + PAGE_SIZE - 1)
    .returns<ItemWithClient[]>();
  if (error) console.error("[internal/items] search failed:", error);
  return { items: data ?? [], total: count ?? 0, failed: Boolean(error) };
}
