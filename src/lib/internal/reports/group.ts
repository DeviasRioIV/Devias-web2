// Groups a client's items into the sections of a report.
//
// Order: sections appear in the order their first item was entered (`position`),
// items keep their own order inside a section. Items without a section go last,
// as "Otras novedades". Inside a section, items without a subsection come first, then each
// subsection (in the order its first item was entered) with its items. `items` stays ONE flat
// list in that display order, so a subsection is simply a run of consecutive items. Standalone on purpose (no imports): see scripts/test-reports.mjs.

export type GroupableItem = {
  id: string;
  section: string | null;
  subsection?: string | null;
  position: number;
  item_date: string;
};

export type Group<T extends GroupableItem> = { name: string | null; label: string; items: T[] };

export const OTHER_LABEL = "Otras novedades";

/** Items of one section: the ones without a subsection first, then each subsection's run. */
function withSubsections<T extends GroupableItem>(list: T[]): T[] {
  const subName = (i: T) => (i.subsection?.trim() ? i.subsection : null);
  const bySub = new Map<string, T[]>();
  const plain: T[] = [];
  for (const item of list) {
    const sub = subName(item);
    if (sub === null) plain.push(item);
    else bySub.set(sub, [...(bySub.get(sub) ?? []), item]);
  }
  return [...plain, ...[...bySub.values()].flat()];
}

export function groupBySection<T extends GroupableItem>(items: T[]): Group<T>[] {
  const sorted = [...items].sort(
    (a, b) => a.position - b.position || a.item_date.localeCompare(b.item_date) || a.id.localeCompare(b.id),
  );
  const named = new Map<string, T[]>();
  const other: T[] = [];
  for (const item of sorted) {
    if (item.section === null || item.section.trim() === "") other.push(item);
    else named.set(item.section, [...(named.get(item.section) ?? []), item]);
  }
  const groups: Group<T>[] = [...named.entries()].map(([name, list]) => ({ name, label: name, items: withSubsections(list) }));
  if (other.length > 0) groups.push({ name: null, label: OTHER_LABEL, items: other });
  return groups;
}
