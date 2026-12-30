// The report "as sent": a plain-data copy of a report's content at one moment.
// It is stored with every delivery (so editing the items later never rewrites what
// the client received) and it is also what the email is rendered from.
//
// Standalone on purpose (no imports): see scripts/test-reports.mjs.

/** `id` lets a chart say "right after this item"; snapshots from before charts have no ids. */
export type SnapshotItem = { id?: string; title: string; body: string; date: string; /** only when it has one; a run of consecutive items with the same value is one subsection */ subsection?: string };
/** A chart as sent: plain data (enough to draw it again) plus where it sat. Absent in old snapshots. */
export type SnapshotChart = {
  id: string;
  type: "bar" | "line" | "pie";
  title: string;
  note: string;
  labels: string[];
  series: { name: string; values: number[] }[];
  anchor: string;
  sort: number;
};
/**
 * A picture as sent. `path` is the file in the bucket `report-images`: for a real send it is a
 * private COPY made at send time (`<report>/sent/...`), so deleting or replacing the picture in
 * the editor never changes what a past send looked like. Absent in old snapshots.
 */
export type SnapshotImage = {
  id: string;
  path: string;
  caption: string;
  alt: string;
  width: number;
  height: number;
  bytes: number;
  anchor: string;
  sort: number;
};
export type SnapshotSection = { name: string | null; label: string; items: SnapshotItem[] };

export type ReportSnapshot = {
  version: 1;
  title: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  greeting: string;
  intro: string;
  closing: string;
  client: { id: string; name: string; brandColor: string | null };
  sections: SnapshotSection[];
  charts?: SnapshotChart[];
  images?: SnapshotImage[];
  itemCount: number;
};

type GroupLike = { name: string | null; label: string; items: { id?: string; subsection?: string | null; title: string; body: string; item_date: string }[] };

export function buildSnapshot(input: {
  title: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  greeting: string;
  intro: string;
  closing: string;
  client: { id: string; name: string; brandColor: string | null };
  groups: GroupLike[];
  charts?: SnapshotChart[];
  images?: SnapshotImage[];
}): ReportSnapshot {
  const sections = input.groups.map((g) => ({
    name: g.name,
    label: g.label,
    items: g.items.map((i) => ({ id: i.id, title: i.title, body: i.body, date: i.item_date, ...(i.subsection ? { subsection: i.subsection } : {}) })),
  }));
  return {
    version: 1,
    title: input.title,
    periodLabel: input.periodLabel,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    greeting: input.greeting,
    intro: input.intro,
    closing: input.closing,
    client: input.client,
    sections,
    ...(input.charts && input.charts.length > 0 ? { charts: input.charts } : {}),
    ...(input.images && input.images.length > 0 ? { images: input.images } : {}),
    itemCount: sections.reduce((n, s) => n + s.items.length, 0),
  };
}

/** Reads a stored snapshot back, tolerating anything unexpected (it comes from the database). */
export function readSnapshot(value: unknown): ReportSnapshot | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<ReportSnapshot>;
  if (v.version !== 1 || typeof v.title !== "string" || !Array.isArray(v.sections) || !v.client) return null;
  return value as ReportSnapshot;
}
