// report_charts rows <-> ChartSpec.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChartSpec, ChartType } from "./spec.ts";

export type ChartRow = {
  id: string;
  report_id: string;
  type: ChartType;
  title: string;
  note: string;
  data: { labels: string[]; series: { name: string; values: number[] }[] };
  anchor: string;
  sort: number;
  created_at: string;
  updated_at: string;
};

export async function loadCharts(supabase: SupabaseClient, reportId: string): Promise<ChartRow[]> {
  const { data, error } = await supabase
    .from("report_charts")
    .select("*")
    .eq("report_id", reportId)
    .order("sort")
    .order("created_at")
    .limit(100);
  if (error) console.error("[internal/charts] load failed:", error);
  return (data ?? []) as ChartRow[];
}

/**
 * The stored chart as a spec. Only the shape is checked, NOT the limits: a chart saved under
 * the old limits keeps drawing after someone lowers them (they apply when saving). Null only
 * if the stored data is unusable.
 */
export function specFromRow(row: Pick<ChartRow, "type" | "title" | "note" | "data">): ChartSpec | null {
  const { labels, series } = row.data ?? {};
  if (!Array.isArray(labels) || !Array.isArray(series) || series.length === 0 || labels.length === 0) return null;
  if (series.some((s) => !Array.isArray(s.values) || s.values.length !== labels.length || s.values.some((v) => typeof v !== "number"))) return null;
  return { type: row.type, title: row.title, note: row.note, labels, series };
}

export const rowFromSpec = (spec: ChartSpec) => ({
  type: spec.type,
  title: spec.title,
  note: spec.note,
  data: { labels: spec.labels, series: spec.series },
});
