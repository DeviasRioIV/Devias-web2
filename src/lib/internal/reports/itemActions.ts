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
  parseItemForm,
  previewRowsFromForm,
  type PreviewRow,
  type Visibility,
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
  item_excluded: "Ítem quitado de los reportes.",
  item_restored: "Ítem incluido de nuevo en los reportes.",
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
const VISIBILITY_VALUES: Visibility[] = ["included", "excluded", "pending"];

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
      const values = Object.fromEntries(["client_id", "section", "title", "body", "item_date"].map((k) => [k, String(form.get(k) ?? "")]));
      if (!chosenClient) return { kind: "render", addValues: values, formError: "Elegí un cliente." };
      const parsed = parseItemForm(form);
      if (!parsed.success) return { kind: "render", addValues: values, formError: firstIssue(parsed.error) };
      const position = await nextPosition(supabase, chosenClient);
      const { error } = await supabase
        .from("report_items")
        .insert({ client_id: chosenClient, ...parsed.data, position, source: "manual" });
      if (error) {
        console.error("[internal/items] add failed:", error);
        return redirect("error", "server");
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
      const visibility: Visibility = intent === "restore_item" ? "included" : "excluded";
      const { data, error } = await scope(supabase.from("report_items").update({ visibility }).eq("id", itemId.data)).select("id");
      if (error || !data?.length) return redirect("error", error ? "server" : "invalid");
      return redirect("ok", intent === "exclude_item" ? "item_excluded" : "item_restored");
    }

    case "delete_item": {
      if (!itemId.success) return redirect("error", "invalid");
      const { data, error } = await scope(supabase.from("report_items").delete().eq("id", itemId.data)).select("id");
      if (error || !data?.length) return redirect("error", error ? "server" : "invalid");
      return redirect("ok", "item_deleted");
    }

    // Several rows ticked in a list: change their state, or delete them.
    case "bulk_set":
    case "bulk_delete": {
      const ids = idsFromForm(form, "ids");
      if (ids.length === 0) return redirect("error", "nothing_selected");
      if (intent === "bulk_delete") {
        const { error } = await scope(supabase.from("report_items").delete().in("id", ids));
        if (error) {
          console.error("[internal/items] bulk delete failed:", error);
          return redirect("error", "server");
        }
        return redirect("ok", "items_deleted");
      }
      const to = String(form.get("to") ?? "") as Visibility;
      if (!VISIBILITY_VALUES.includes(to)) return redirect("error", "invalid");
      const { error } = await scope(supabase.from("report_items").update({ visibility: to }).in("id", ids));
      if (error) {
        console.error("[internal/items] bulk set failed:", error);
        return redirect("error", "server");
      }
      return redirect("ok", "items_updated");
    }

    // The report's checklist: every listed item that is ticked goes in, every one that
    // was in and is no longer ticked goes out. Pending / excluded ones left unticked stay as they are.
    case "set_selection": {
      const listed = idsFromForm(form, "all_ids");
      const ticked = new Set(idsFromForm(form, "ids"));
      if (listed.length === 0) return redirect("error", "invalid");
      const { data: current, error: loadError } = (await scope(
        supabase.from("report_items").select("id, visibility").in("id", listed),
      )) as { data: { id: string; visibility: Visibility }[] | null; error: unknown };
      if (loadError) return redirect("error", "server");
      const toInclude = (current ?? []).filter((i) => ticked.has(i.id) && i.visibility !== "included").map((i) => i.id);
      const toExclude = (current ?? []).filter((i) => !ticked.has(i.id) && i.visibility === "included").map((i) => i.id);
      for (const [ids, visibility] of [[toInclude, "included"], [toExclude, "excluded"]] as const) {
        if (ids.length === 0) continue;
        const { error } = await supabase.from("report_items").update({ visibility }).in("id", ids);
        if (error) {
          console.error("[internal/items] selection failed:", error);
          return redirect("error", "server");
        }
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
          rows: result.items.map((i) => ({ section: i.section ?? "", title: i.title, body: i.body, include: true })),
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
      const { error } = await supabase
        .from("report_items")
        .insert(parsed.items.map((item, n) => ({ client_id: chosenClient, ...item, position: start + n, source: "paste" })));
      if (error) {
        console.error("[internal/items] import failed:", error);
        return redirect("error", "server");
      }
      return redirect("ok", inPeriod(itemDate) ? "imported" : "imported_outside");
    }

    default:
      return { kind: "none" };
  }
}
