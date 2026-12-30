// Where each chart sits in the report: always BETWEEN blocks, never inside one.
//
// A chart stores an `anchor` (see 20261229120000_report_charts.sql) and a `sort` for the order
// among charts that share it:
//   start            before the first section
//   section:<name>   right before that section        section-other  before "Otras novedades"
//   subsection:<section>:<subsection>   right before that subsection (names URI-encoded)
//   item:<uuid>      right after that item
//   end              after the last section (default)
// An anchor that no longer exists (the item was taken out of the report, the section was
// renamed) does not lose the chart: it falls back to the end.
//
// Used by the editor sheet and by the email, so both place charts exactly the same.
// Standalone on purpose (no imports): scripts/test-charts.mjs runs it with Node.

export type PlaceableChart = { id: string; anchor: string; sort: number };
export type SectionRef = { name: string | null; itemIds: string[]; subsections?: string[] };

export const ANCHOR_START = "start";
export const ANCHOR_END = "end";
export const sectionAnchor = (name: string | null) => (name === null ? "section-other" : `section:${name}`);
export const subsectionAnchor = (section: string, subsection: string) => `subsection:${encodeURIComponent(section)}:${encodeURIComponent(subsection)}`;
export const itemAnchor = (id: string) => `item:${id}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidAnchor(anchor: string): boolean {
  if (anchor === ANCHOR_START || anchor === ANCHOR_END || anchor === "section-other") return true;
  if (anchor.startsWith("section:")) return anchor.length > 8 && anchor.length <= 8 + 120;
  if (anchor.startsWith("item:")) return UUID.test(anchor.slice(5));
  if (anchor.startsWith("subsection:")) return /^subsection:[^:]+:[^:]+$/.test(anchor) && anchor.length <= 300;
  return false;
}

/**
 * The anchor after renaming a section (`{ section: {from, to} }`) or a subsection
 * (`{ subsection: {section, from, to} }`); the same anchor when it does not point there. Used so a
 * chart/image keeps its place when the heading it sits before changes its name.
 */
export function renameAnchor(
  anchor: string,
  change: { section: { from: string; to: string } } | { subsection: { section: string; from: string; to: string } },
): string {
  if ("section" in change) {
    const { from, to } = change.section;
    if (anchor === sectionAnchor(from)) return sectionAnchor(to);
    const prefix = `subsection:${encodeURIComponent(from)}:`;
    if (anchor.startsWith(prefix)) return `subsection:${encodeURIComponent(to)}:${anchor.slice(prefix.length)}`;
    return anchor;
  }
  const { section, from, to } = change.subsection;
  return anchor === subsectionAnchor(section, from) ? subsectionAnchor(section, to) : anchor;
}

export type Placement<C extends PlaceableChart> = {
  start: C[];
  beforeSection: Map<string, C[]>; // key: sectionAnchor(name)
  beforeSubsection: Map<string, C[]>; // key: subsectionAnchor(section, subsection)
  afterItem: Map<string, C[]>; // key: item id
  end: C[];
};

export function placeCharts<C extends PlaceableChart>(sections: SectionRef[], charts: C[]): Placement<C> {
  const sectionKeys = new Set(sections.map((s) => sectionAnchor(s.name)));
  const itemIds = new Set(sections.flatMap((s) => s.itemIds));
  const subKeys = new Set(sections.flatMap((s) => (s.name === null ? [] : (s.subsections ?? []).map((sub) => subsectionAnchor(s.name as string, sub)))));
  const out: Placement<C> = { start: [], beforeSection: new Map(), beforeSubsection: new Map(), afterItem: new Map(), end: [] };
  const push = (map: Map<string, C[]>, key: string, chart: C) => map.set(key, [...(map.get(key) ?? []), chart]);

  for (const chart of [...charts].sort((a, b) => a.sort - b.sort)) {
    const { anchor } = chart;
    if (anchor === ANCHOR_START) out.start.push(chart);
    else if (anchor.startsWith("section") && sectionKeys.has(anchor)) push(out.beforeSection, anchor, chart);
    else if (anchor.startsWith("subsection:") && subKeys.has(anchor)) push(out.beforeSubsection, anchor, chart);
    else if (anchor.startsWith("item:") && itemIds.has(anchor.slice(5))) push(out.afterItem, anchor.slice(5), chart);
    else out.end.push(chart); // "end", or an anchor that is gone
  }
  return out;
}

export type LayoutEntry = { anchor: string; ids: string[] };

/** The layout the editor posts (JSON) -> entries, or an error. Every chart may appear once, and only known ones. */
export function parseLayout(raw: string, knownIds: Set<string>): { ok: true; entries: LayoutEntry[] } | { ok: false } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  if (!Array.isArray(data) || data.length > 200) return { ok: false };
  const seen = new Set<string>();
  const entries: LayoutEntry[] = [];
  for (const entry of data) {
    if (typeof entry !== "object" || entry === null) return { ok: false };
    const { anchor, ids } = entry as { anchor?: unknown; ids?: unknown };
    if (typeof anchor !== "string" || !isValidAnchor(anchor) || !Array.isArray(ids)) return { ok: false };
    for (const id of ids) {
      if (typeof id !== "string" || !knownIds.has(id) || seen.has(id)) return { ok: false };
      seen.add(id);
    }
    entries.push({ anchor, ids: ids as string[] });
  }
  return { ok: true, entries };
}
