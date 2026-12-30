// Loads a report and builds its snapshot (what would be sent right now).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BRAND_COLOR } from "../clients";
import { periodLabel } from "./dates";
import { groupBySection } from "./group";
import { loadPeriodItems, loadSelectedIds, type Report } from "./reports";
import { loadCharts, specFromRow } from "./charts/charts";
import { loadImages } from "./images/images";
import { buildSnapshot, type ReportSnapshot, type SnapshotChart } from "./snapshot";

export async function loadReportSnapshot(
  supabase: SupabaseClient,
  reportId: string,
): Promise<{ report: Report; snapshot: ReportSnapshot; logoPath: string | null } | null> {
  const { data: report } = await supabase.from("reports").select("*").eq("id", reportId).maybeSingle<Report>();
  if (!report) return null;
  const { data: client } = await supabase
    .from("clients")
    .select("id, name, brand_color, logo_path")
    .eq("id", report.client_id)
    .maybeSingle<{ id: string; name: string; brand_color: string | null; logo_path: string | null }>();
  if (!client) return null;
  const [{ items }, selected, chartRows, imageRows] = await Promise.all([
    loadPeriodItems(supabase, report.client_id, report.period_start, report.period_end),
    loadSelectedIds(supabase, report.id),
    loadCharts(supabase, report.id),
    loadImages(supabase, report.id),
  ]);
  const images = imageRows.map((i) => ({ id: i.id, path: i.path, caption: i.caption, alt: i.alt, width: i.width, height: i.height, bytes: i.bytes, anchor: i.anchor, sort: i.sort }));
  const charts: SnapshotChart[] = [];
  for (const row of chartRows) {
    const spec = specFromRow(row);
    if (spec) charts.push({ id: row.id, type: spec.type, title: spec.title, note: spec.note, labels: spec.labels, series: spec.series, anchor: row.anchor, sort: row.sort });
  }
  const groups = groupBySection(items.filter((i) => selected.has(i.id)));
  const snapshot = buildSnapshot({
    title: report.title,
    periodLabel: periodLabel(report.period_start, report.period_end),
    periodStart: report.period_start,
    periodEnd: report.period_end,
    greeting: report.greeting,
    intro: report.intro,
    closing: report.closing,
    client: { id: client.id, name: client.name, brandColor: client.brand_color ?? DEFAULT_BRAND_COLOR },
    groups,
    charts,
    images,
  });
  return { report, snapshot, logoPath: client.logo_path };
}
