// The report "as sent": a plain-data copy of a report's content at one moment.
// It is stored with every delivery (so editing the items later never rewrites what
// the client received) and it is also what the email is rendered from.
//
// Standalone on purpose (no imports): see scripts/test-reports.mjs.

export type SnapshotItem = { title: string; body: string; date: string };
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
  itemCount: number;
};

type GroupLike = { name: string | null; label: string; items: { title: string; body: string; item_date: string }[] };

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
}): ReportSnapshot {
  const sections = input.groups.map((g) => ({
    name: g.name,
    label: g.label,
    items: g.items.map((i) => ({ title: i.title, body: i.body, date: i.item_date })),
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
