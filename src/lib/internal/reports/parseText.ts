// Turns pasted text (typically a monthly mail that was already sent) into
// sections and items. Same idea as the example repo's mail importer, but with
// free-form sections and no hardcoded system names:
//
//   ÁREA PRESTACIONES            a heading (UPPERCASE, or starting with "Área")  -> section
//   Liquidaciones – Fecha:       a short line ending with ":"                    -> item title
//   Se modificó el ABM ...       the lines below it                              -> item description
//
// Greetings, sign-offs and the "Reporte mensual – Octubre 2026" line are ignored.
// It is a best guess: the page shows a preview to fix before anything is saved.
//
// Standalone on purpose (no imports): scripts/test-reports.mjs runs it with Node.

export type ParsedItem = { section: string | null; title: string; body: string };
export type ParsedText = { items: ParsedItem[]; ignored: string[] };

export const MAX_PASTE_CHARS = 30000;
export const MAX_PASTE_ITEMS = 200;
const TITLE_MAX = 90;
const HEADING_MAX = 80;

const IGNORED_LINE = [
  /^buen(os)?\s+(d[ií]as?|tardes?|noches?)\b/i,
  /^estimad[oa]s?\b/i,
  /^hola\b/i,
  /^reporte\s+(mensual|anual|trimestral|semanal|de\b)/i,
  /^quedamos\s+a\s+disposici/i,
  /^(saludos|atentamente|cordialmente|muchas\s+gracias|gracias)\b/i,
  /^(quedo|quedamos)\s+atent/i,
];

const SMALL_WORDS = new Set(["de", "del", "y", "e", "la", "el", "los", "las", "a", "en", "para", "con"]);

/** "ÁREA GESTIÓN FINANCIERA" -> "Área Gestión Financiera"; a short acronym ("DIPRES") stays upper. */
export function headingName(raw: string): string {
  const text = raw.replace(/\s+/g, " ").replace(/:\s*$/, "").trim();
  const words = text.split(" ");
  if (words.length === 1 && text.length <= 6 && text === text.toUpperCase()) return text;
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

const letters = (s: string) => s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
const isUpper = (s: string) => {
  const l = letters(s);
  return l.length >= 3 && l === l.toUpperCase();
};

function isHeading(line: string): boolean {
  if (line.length > HEADING_MAX) return false;
  if (/^[ÁA]REA\s+\S/i.test(line)) return true; // "Área X" (the trailing ":" is optional)
  if (/:\s*$/.test(line)) return false; // a line ending in ":" is an item title
  if (/[.!?;]$/.test(line)) return false; // a sentence
  return isUpper(line);
}

export function parseReportText(input: string): ParsedText {
  const lines = input.replace(/\r/g, "").split("\n").map((l) => l.trim());
  const items: ParsedItem[] = [];
  const ignored: string[] = [];

  let section: string | null = null;
  let current: { title: string; body: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const body = current.body.join("\n").trim();
    if (current.title || body) {
      // No title line: use the start of the text, so the item can still be shown.
      const title = current.title || (body.length > 80 ? `${body.slice(0, 77).trimEnd()}…` : body);
      items.push({ section, title, body: current.title ? body : "" });
    }
    current = null;
  };

  for (const raw of lines) {
    // A leading bullet is formatting, not content.
    const line = raw.replace(/^[-•*–]\s+/, "").trim();
    if (!line) continue;

    if (IGNORED_LINE.some((re) => re.test(line))) {
      flush();
      ignored.push(line);
      continue;
    }
    if (isHeading(line)) {
      flush();
      section = headingName(line);
      continue;
    }
    if (/:\s*$/.test(line) && line.length <= TITLE_MAX) {
      flush();
      current = { title: line.replace(/:\s*$/, "").trim(), body: [] };
      continue;
    }
    if (!current) current = { title: "", body: [] };
    current.body.push(line);
  }
  flush();
  return { items, ignored };
}
