// The actions on items that both the "Novedades" screen and the report editor
// offer (add, edit, change state, delete, paste + import). They live here once so
// both screens behave identically.
//
// A screen passes the intent and the form; the answer says what to do next:
//   redirect  -> go back to the page with ?ok=<code> / ?error=<code> (shown as a toast)
//   render    -> show the page again with a form error / the import preview
//   none      -> not one of ours, the page decides
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { firstIssue } from "../clients";
import { isValidDay } from "./dates";
import { MAX_PASTE_CHARS, parseReportText } from "./parseText";
import {
  MAX_IMPORT_ITEMS,
  nextPosition,
  parseImportRows,
  selectItems,
  parseItemForm,
  previewRowsFromForm,
  type PreviewRow,
} from "./reports";

export type ImportPreview = { rows: PreviewRow[]; itemDate: string; ignored: string[]; text: string; clientId: string };

export type ItemActionResult =
  | { kind: "none" }
  | { kind: "redirect"; key: "ok" | "error"; code: string }
  | { kind: "render"; formError?: string; preview?: ImportPreview; addValues?: Record<string, string> };

/** Messages for the codes above; each screen merges these with its own. */
export const ITEM_OK_MESSAGES: Record<string, string> = {
  item_added: "Ítem agregado.",
  item_added_outside: "Ítem agregado, pero su fecha cae fuera del período de este reporte: no se ve acá.",
  item_saved: "Ítem guardado.",
  item_saved_outside: "Ítem guardado, pero su fecha quedó fuera del período de este reporte: ya no se ve acá.",
  item_excluded: "Ítem quitado de este reporte.",
  item_restored: "Ítem incluido de nuevo en este reporte.",
  item_deleted: "Ítem eliminado.",
  items_updated: "Listo, actualizamos los ítems.",
  items_deleted: "Ítems eliminados.",
  imported: "Ítems importados.",
  imported_outside: "Ítems importados, pero su fecha cae fuera del período de este reporte: no se ven acá.",
};
export const ITEM_ERROR_MESSAGES: Record<string, string> = {
  invalid: "La solicitud no es válida.",
  item_invalid: "No se pudo guardar el ítem: revisá que tenga título y una fecha válida.",
  nothing_selected: "Marcá al menos un ítem.",
  server: "Ocurrió un error. Intentá de nuevo.",
};

const redirect = (key: "ok" | "error", code: string): ItemActionResult => ({ kind: "redirect", key, code });
const clientSchema = z.string().uuid();

/** Valid ids from repeated form fields, de-duplicated and capped. */
export function idsFromForm(form: FormData, name: string): string[] {
  const ids = form.getAll(name).map(String).filter((v) => clientSchema.safeParse(v).success);
  return [...new Set(ids)].slice(0, 500);
}

type Options = {
  supabase: SupabaseClient;
  form: FormData;
  intent: string;
  /** Fixed client (report editor). null = the screen lets the user choose (Novedades). */
  clientId: string | null;
  /** Report period, to tell the user when an item lands outside it. null = no period. */
  period: { start: string; end: string } | null;
  /** The report being edited. Null in Novedades: there, items belong to no report. */
  reportId?: string | null;
  defaultItemDate: string;
};

export async function handleItemIntent(o: Options): Promise<ItemActionResult> {
  const { supabase, form, intent } = o;
  const inPeriod = (day: string) => !o.period || (day >= o.period.start && day <= o.period.end);
  const chosenClient = o.clientId ?? (clientSchema.safeParse(form.get("client_id")).success ? String(form.get("client_id")) : null);
  const itemId = clientSchema.safeParse(form.get("item_id"));
  // A fixed client confines every query to its own items. (The Supabase builders have
  // a different type per call, so this takes and returns them untyped.)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = (query: any) => (o.clientId ? query.eq("client_id", o.clientId) : query);

  switch (intent) {
    case "add_item": {
      const values = Object.fromEntries(["client_id", "section", "subsection", "title", "body", "item_date"].map((k) => [k, String(form.get(k) ?? "")]));
      if (!chosenClient) return { kind: "render", addValues: values, formError: "Elegí un cliente." };
      const parsed = parseItemForm(form);
      if (!parsed.success) return { kind: "render", addValues: values, formError: firstIssue(parsed.error) };
      const position = await nextPosition(supabase, chosenClient);
      const { data: added, error } = await supabase
        .from("report_items")
        .insert({ client_id: chosenClient, ...parsed.data, position, source: "manual" })
        .select("id");
      if (error) {
        console.error("[internal/items] add failed:", error);
        return redirect("error", "server");
      }
      // Added from a report: it goes into THAT report (when its date falls in the period).
      if (o.reportId && inPeriod(parsed.data.item_date)) {
        const selError = await selectItems(supabase, o.reportId, (added ?? []).map((r) => r.id as string));
        if (selError) console.error("[internal/items] select new item failed:", selError);
      }
      return redirect("ok", inPeriod(parsed.data.item_date) ? "item_added" : "item_added_outside");
    }

    case "update_item": {
      if (!itemId.success) return redirect("error", "invalid");
      const parsed = parseItemForm(form);
      if (!parsed.success) return redirect("error", "item_invalid");
      // Only the screen without a fixed client can move an item to another client.
      const move = !o.clientId && chosenClient ? { client_id: chosenClient } : {};
      const { data, error } = await scope(supabase.from("report_items").update({ ...parsed.data, ...move }).eq("id", itemId.data)).select("id");
      if (error || !data?.length) {
        if (error) console.error("[internal/items] update failed:", error);
        return redirect("error", error ? "server" : "invalid");
      }
      return redirect("ok", inPeriod(parsed.data.item_date) ? "item_saved" : "item_saved_outside");
    }

    case "exclude_item":
    case "restore_item": {
      if (!itemId.success) return redirect("error", "invalid");
      // Only inside a report: it takes the item out of (or back into) THAT report's selection.
      if (!o.reportId) return redirect("error", "invalid");
      const { data: own } = await scope(supabase.from("report_items").select("id").eq("id", itemId.data));
      if (!own?.length) return redirect("error", "invalid");
      const { error } =
        intent === "restore_item"
          ? { error: await selectItems(supabase, o.reportId, [itemId.data]) }
          : await supabase.from("report_selected_items").delete().eq("report_id", o.reportId).eq("item_id", itemId.data);
      if (error) return redirect("error", "server");
      return redirect("ok", intent === "exclude_item" ? "item_excluded" : "item_restored");
    }

    case "delete_item": {
      if (!itemId.success) return redirect("error", "invalid");
      const { data, error } = await scope(supabase.from("report_items").delete().eq("id", itemId.data)).select("id");
      if (error || !data?.length) return redirect("error", error ? "server" : "invalid");
      return redirect("ok", "item_deleted");
    }

    // Several rows ticked in the Novedades list: delete them for good.
    case "bulk_delete": {
      const ids = idsFromForm(form, "ids");
      if (ids.length === 0) return redirect("error", "nothing_selected");
      const { error } = await scope(supabase.from("report_items").delete().in("id", ids));
      if (error) {
        console.error("[internal/items] bulk delete failed:", error);
        return redirect("error", "server");
      }
      return redirect("ok", "items_deleted");
    }

    // The report's checklist. It only touches THIS report's selection: every listed item
    // that is ticked goes in, every listed one that is not goes out. Ticking an item that was
    // still "pending" also marks it as reviewed.
    case "set_selection": {
      if (!o.reportId) return redirect("error", "invalid");
      const listed = idsFromForm(form, "all_ids");
      const ticked = idsFromForm(form, "ids").filter((id) => listed.includes(id));
      if (listed.length === 0) return redirect("error", "invalid");
      // Only the client's own items can be listed, whatever the form says.
      const { data: own, error: loadError } = await scope(supabase.from("report_items").select("id").in("id", listed));
      if (loadError) return redirect("error", "server");
      const ownIds = new Set((own ?? []).map((r: { id: string }) => r.id));
      const toAdd = ticked.filter((id) => ownIds.has(id));
      const toRemove = listed.filter((id) => ownIds.has(id) && !ticked.includes(id));
      const addError = await selectItems(supabase, o.reportId, toAdd);
      if (addError) {
        console.error("[internal/items] selection failed:", addError);
        return redirect("error", "server");
      }
      if (toRemove.length > 0) {
        const { error } = await supabase.from("report_selected_items").delete().eq("report_id", o.reportId).in("item_id", toRemove);
        if (error) {
          console.error("[internal/items] selection failed:", error);
          return redirect("error", "server");
        }
      }
      if (toAdd.length > 0) {
        await supabase.from("report_items").update({ visibility: "included" }).in("id", toAdd).eq("visibility", "pending");
      }
      return redirect("ok", "items_updated");
    }

    case "parse_text": {
      const text = String(form.get("text") ?? "").replace(/\r\n/g, "\n");
      const itemDate = String(form.get("item_date") ?? "");
      const base = { rows: [] as PreviewRow[], itemDate: isValidDay(itemDate) ? itemDate : o.defaultItemDate, ignored: [] as string[], text, clientId: chosenClient ?? "" };
      const fail = (formError: string): ItemActionResult => ({ kind: "render", formError, preview: base });
      if (!chosenClient) return fail("Elegí un cliente.");
      if (text.trim() === "") return fail("Pegá el texto para analizarlo.");
      if (text.length > MAX_PASTE_CHARS) return fail(`El texto es demasiado largo (máximo ${MAX_PASTE_CHARS} caracteres).`);
      if (!isValidDay(itemDate)) return fail("La fecha de las novedades no es válida.");
      const result = parseReportText(text);
      if (result.items.length === 0) return fail("No encontramos novedades en ese texto. Cada una necesita un título que termine en dos puntos (:).");
      if (result.items.length > MAX_IMPORT_ITEMS) return fail(`El texto tiene más de ${MAX_IMPORT_ITEMS} novedades: importalo en partes.`);
      return {
        kind: "render",
        preview: {
          ...base,
          rows: result.items.map((i) => ({ section: i.section ?? "", subsection: "", title: i.title, body: i.body, include: true, date: i.date ?? "" })),
          ignored: result.ignored,
        },
      };
    }

    case "import_parsed": {
      const rows = previewRowsFromForm(form);
      const itemDate = String(form.get("item_date") ?? "");
      const preview = (): ImportPreview => ({ rows, itemDate: isValidDay(itemDate) ? itemDate : o.defaultItemDate, ignored: [], text: "", clientId: chosenClient ?? "" });
      if (!chosenClient) return { kind: "render", formError: "Elegí un cliente.", preview: preview() };
      if (!isValidDay(itemDate)) return { kind: "render", formError: "La fecha de las novedades no es válida.", preview: preview() };
      const parsed = parseImportRows(rows, itemDate);
      if (!parsed.success) return { kind: "render", formError: parsed.error, preview: preview() };
      const start = await nextPosition(supabase, chosenClient);
      const { data: added, error } = await supabase
        .from("report_items")
        .insert(parsed.items.map((item, n) => ({ client_id: chosenClient, ...item, position: start + n, source: "paste" })))
        .select("id, item_date");
      if (error) {
        console.error("[internal/items] import failed:", error);
        return redirect("error", "server");
      }
      // Imported from a report: the ones dated inside its period go into THAT report.
      const inside = (added ?? []).filter((r) => inPeriod(r.item_date as string)).map((r) => r.id as string);
      if (o.reportId && inside.length > 0) {
        const selError = await selectItems(supabase, o.reportId, inside);
        if (selError) console.error("[internal/items] select imported failed:", selError);
      }
      return redirect("ok", inside.length === (added ?? []).length ? "imported" : "imported_outside");
    }

    default:
      return { kind: "none" };
  }
}
