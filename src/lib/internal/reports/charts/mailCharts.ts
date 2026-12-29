// The charts of a snapshot as PNG files, for the email (inline attachments) and for the
// preview (data: URLs). Drawn from the snapshot's own data, so a chart edited or deleted
// later never changes what a past send looked like.
import { chartPng } from "./png.ts";
import type { ChartSpec } from "./spec.ts";
import type { ReportSnapshot, SnapshotChart } from "../snapshot.ts";

const toSpec = (c: SnapshotChart): ChartSpec => ({ type: c.type, title: c.title, note: c.note, labels: c.labels, series: c.series });

/** One chart that cannot be drawn is left out (the mail still goes); it never stops the send. */
export async function snapshotChartPngs(snapshot: ReportSnapshot): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  for (const chart of snapshot.charts ?? []) {
    try {
      out.set(chart.id, await chartPng(toSpec(chart)));
    } catch (error) {
      console.error("[internal/reports] could not draw a chart for the email:", chart.id, error);
    }
  }
  return out;
}
