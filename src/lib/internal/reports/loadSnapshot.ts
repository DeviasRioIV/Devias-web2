// Loads a report and builds its snapshot (what would be sent right now).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BRAND_COLOR } from "../clients";
import { periodLabel } from "./dates";
import { groupBySection } from "./group";
import { loadPeriodItems, loadSelectedIds, type Report } from "./reports";
import { buildSnapshot, type ReportSnapshot } from "./snapshot";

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
  const [{ items }, selected] = await Promise.all([
    loadPeriodItems(supabase, report.client_id, report.period_start, report.period_end),
    loadSelectedIds(supabase, report.id),
  ]);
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
  });
  return { report, snapshot, logoPath: client.logo_path };
}
