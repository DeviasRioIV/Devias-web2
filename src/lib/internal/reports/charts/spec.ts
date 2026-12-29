// What a chart is, and the limits it has to respect. Everything that can be tuned later is
// here: change a number and redeploy, no migration needed (the database only keeps a loose
// ceiling, see 20261229120000_report_charts.sql).
import { z } from "zod";

export const CHART_TYPES = [
  { value: "bar", label: "Barras" },
  { value: "line", label: "Líneas" },
  { value: "pie", label: "Torta" },
] as const;
export type ChartType = (typeof CHART_TYPES)[number]["value"];

export const CHART_LIMITS = {
  /** Categories (bars / x axis points / pie slices). */
  maxPoints: 12,
  /** Series (bars and lines). A pie always has exactly one. */
  maxSeries: 4,
  /** Charts in one report. */
  maxPerReport: 10,
  title: 80,
  note: 300,
  label: 30,
  seriesName: 30,
} as const;

/** Devias brand (from the logo): navy and green first, then tints so up to 12 slices stay apart. */
export const BRAND = {
  navy: "#00006c",
  green: "#00c800",
  text: "#111827",
  muted: "#6b7280",
  grid: "#e5e7eb",
  palette: [
    "#00006c", "#00c800", "#4a56c7", "#7ee07e", "#8f98dc", "#008a00",
    "#9ca3af", "#c5cbee", "#374151", "#b7efb7", "#5b6bb5", "#d1d5db",
  ],
} as const;

const text = (max: number, name: string) =>
  z.string().trim().max(max, `${name} es demasiado largo (máximo ${max} caracteres).`);

export const chartSpecSchema = z
  .object({
    type: z.enum(["bar", "line", "pie"]),
    title: text(CHART_LIMITS.title, "El título").min(1, "El gráfico necesita un título."),
    note: text(CHART_LIMITS.note, "La nota"),
    labels: z
      .array(text(CHART_LIMITS.label, "Cada etiqueta").min(1, "Hay una etiqueta vacía."))
      .min(1, "Cargá al menos un dato.")
      .max(CHART_LIMITS.maxPoints, `Máximo ${CHART_LIMITS.maxPoints} datos por gráfico.`),
    series: z
      .array(
        z.object({
          name: text(CHART_LIMITS.seriesName, "El nombre de la serie"),
          values: z.array(z.number({ message: "Todos los valores tienen que ser números." }).finite("Todos los valores tienen que ser números.")),
        }),
      )
      .min(1, "Cargá al menos una serie.")
      .max(CHART_LIMITS.maxSeries, `Máximo ${CHART_LIMITS.maxSeries} series por gráfico.`),
  })
  .superRefine((spec, ctx) => {
    for (const [i, s] of spec.series.entries()) {
      if (s.values.length !== spec.labels.length) {
        ctx.addIssue({ code: "custom", message: `La serie ${i + 1} tiene ${s.values.length} valores y hay ${spec.labels.length} etiquetas.` });
      }
      if (spec.series.length > 1 && s.name === "") {
        ctx.addIssue({ code: "custom", message: `Poné un nombre a la serie ${i + 1}: se usa en la leyenda.` });
      }
    }
    if (spec.type === "pie") {
      if (spec.series.length !== 1) ctx.addIssue({ code: "custom", message: "La torta lleva una sola serie." });
      const values = spec.series[0]?.values ?? [];
      if (values.some((v) => v < 0)) ctx.addIssue({ code: "custom", message: "La torta no admite valores negativos." });
      if (values.reduce((a, b) => a + b, 0) <= 0) ctx.addIssue({ code: "custom", message: "La torta necesita al menos un valor mayor que cero." });
    }
  });

export type ChartSpec = z.infer<typeof chartSpecSchema>;
