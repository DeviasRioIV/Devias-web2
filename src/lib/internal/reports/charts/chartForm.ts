// The chart form <-> a validated ChartSpec. No database, no framework: scripts/test-charts.mjs runs it.
//
// Form fields (the page script keeps these names in order as rows / columns are added):
//   type, title, note
//   label           one per row
//   series_name     one per series (column)
//   values_0, values_1, ...   one per row, for each series
import { CHART_LIMITS, chartSpecSchema, type ChartSpec } from "./spec.ts";

export type ChartFormValues = {
  type: string;
  title: string;
  note: string;
  labels: string[];
  series: { name: string; values: string[] }[];
};

export function emptyChartValues(type = "bar"): ChartFormValues {
  return { type, title: "", note: "", labels: ["", "", ""], series: [{ name: "", values: ["", "", ""] }] };
}

export function valuesFromSpec(spec: ChartSpec): ChartFormValues {
  return {
    type: spec.type,
    title: spec.title,
    note: spec.note,
    labels: [...spec.labels],
    series: spec.series.map((s) => ({ name: s.name, values: s.values.map((v) => String(v).replace(".", ",")) })),
  };
}

const str = (form: FormData, key: string) => String(form.get(key) ?? "");

export function chartFormValues(form: FormData): ChartFormValues {
  // A little over the limits: enough for the validator to say "too many" instead of cutting silently.
  const labels = form.getAll("label").map(String).slice(0, CHART_LIMITS.maxPoints + 1);
  const names = form.getAll("series_name").map(String).slice(0, CHART_LIMITS.maxSeries + 1);
  return {
    type: str(form, "type"),
    title: str(form, "title"),
    note: str(form, "note"),
    labels,
    series: names.map((name, s) => ({ name, values: form.getAll(`values_${s}`).map(String).slice(0, labels.length) })),
  };
}

/**
 * "1.234,5" -> 1234.5, "2,5" -> 2.5, "1.500" -> 1500 (a dot followed by exactly 3 digits is a
 * thousands separator), "2.5" -> 2.5. null when it is not a number.
 */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s/g, "");
  if (s === "") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type ParsedChartForm = { success: true; spec: ChartSpec } | { success: false; error: string };

export function parseChartForm(form: FormData): ParsedChartForm {
  const v = chartFormValues(form);
  if (!["bar", "line", "pie"].includes(v.type)) return { success: false, error: "Elegí el tipo de gráfico." };

  // A row with nothing in it (the empty ones left at the end of the table) is not an error.
  const keep = v.labels
    .map((label, i) => ({ i, blank: label.trim() === "" && v.series.every((s) => (s.values[i] ?? "").trim() === "") }))
    .filter((r) => !r.blank)
    .map((r) => r.i);

  const labels = keep.map((i) => v.labels[i].trim());
  const series: { name: string; values: number[] }[] = [];
  for (const [s, serie] of v.series.entries()) {
    const values: number[] = [];
    for (const [row, i] of keep.entries()) {
      const raw = serie.values[i] ?? "";
      const n = parseNumber(raw);
      if (n === null) {
        const where = labels[row] ? `«${labels[row]}»` : `la fila ${row + 1}`;
        const which = v.series.length > 1 ? ` de ${serie.name.trim() ? `«${serie.name.trim()}»` : `la serie ${s + 1}`}` : "";
        return { success: false, error: raw.trim() === "" ? `Falta el valor de ${where}${which}.` : `El valor «${raw.trim()}» de ${where}${which} no es un número.` };
      }
      values.push(n);
    }
    series.push({ name: serie.name.trim(), values });
  }

  const parsed = chartSpecSchema.safeParse({ type: v.type, title: v.title, note: v.note, labels, series });
  return parsed.success ? { success: true, spec: parsed.data } : { success: false, error: parsed.error.issues[0]?.message ?? "Revisá los datos." };
}
