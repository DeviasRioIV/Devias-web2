// Turns pasted text (typically a monthly mail that was already sent) into
// sections and items. Same idea as the example repo's mail importer, but with
// free-form sections and no hardcoded system names:
//
//   ÁREA PRESTACIONES            a heading (UPPERCASE, or starting with "Área")  -> section
//   Liquidaciones – Fecha:       a short line ending with ":"                    -> item title
//   Se modificó el ABM ...       the lines below it                              -> item description
//   Pagos360: Se habilitó ...    "Title: description" on ONE line                -> title + description
//   [18/05/2026] Título: ...     a leading "[dd/mm/yyyy]" is the item's date; "[mm/yyyy]" (month
//                                only) becomes the 1st of that month               -> item date
//   Actualización técnica        a short line with no punctuation, right before
//                                other headings / "Title: description" lines     -> section
//
// Greetings, sign-offs and the "Reporte mensual – Octubre 2026" line are ignored.
// It is a best guess: the page shows a preview to fix before anything is saved.
//
// Standalone on purpose (no imports): scripts/test-reports.mjs runs it with Node.

/** `date` is an ISO day (YYYY-MM-DD) when the line started with "[dd/mm/yyyy]" or "[mm/yyyy]", else null. */
export type ParsedItem = { section: string | null; title: string; body: string; date: string | null };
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

/** "Pagos360: Se habilitó la reimputación..." -> title + description. Null if it is not that shape. */
function splitInline(line: string): { title: string; body: string } | null {
  const m = /^(.{3,90}?):\s+(\S.*)$/.exec(line);
  if (!m) return null;
  const title = m[1].trim();
  if (/[.!?;]\s/.test(title)) return null; // a sentence, not a title
  return { title, body: m[2].trim() };
}

const DATE_PREFIX = /^\[\s*(?:(\d{1,2})\/)?(\d{1,2})\/(\d{4})\s*\]\s*/;

/** Splits a leading "[18/05/2026]" / "[05/2026]" off a line. A date that does not exist is left in the text. */
export function takeDate(line: string): { text: string; date: string | null } {
  const m = DATE_PREFIX.exec(line);
  if (!m) return { text: line, date: null };
  const day = m[1] ? Number(m[1]) : 1;
  const month = Number(m[2]);
  const year = Number(m[3]);
  const real = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || month > 12 || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) return { text: line, date: null };
  const p = (n: number) => String(n).padStart(2, "0");
  return { text: line.slice(m[0].length), date: `${year}-${p(month)}-${p(day)}` };
}

const SHORT_HEADING_MAX = 40;

/** A short plain line ("Actualización técnica") that is followed by items or another heading. */
function isSoftHeading(line: string, next: string | undefined): boolean {
  if (!next || line.length > SHORT_HEADING_MAX) return false;
  if (/[:.!?;,]$/.test(line) || line.includes(":")) return false;
  return isHeading(next) || splitInline(next) !== null;
}

export function parseReportText(input: string): ParsedText {
  const lines = input.replace(/\r/g, "").split("\n").map((l) => l.trim());
  const items: ParsedItem[] = [];
  const ignored: string[] = [];

  let section: string | null = null;
  let current: { title: string; body: string[]; inline?: boolean; date: string | null } | null = null;

  const flush = () => {
    if (!current) return;
    const body = current.body.join("\n").trim();
    if (current.title || body) {
      // No title line: use the start of the text, so the item can still be shown.
      const title = current.title || (body.length > 80 ? `${body.slice(0, 77).trimEnd()}…` : body);
      items.push({ section, title, body: current.title ? body : "", date: current.date });
    }
    current = null;
  };

  const nonEmpty = lines.map((l) => takeDate(l.replace(/^[-•*–]\s+/, "").trim()).text).filter(Boolean);
  let index = -1;
  for (const raw of lines) {
    // A leading bullet is formatting, not content.
    const stripped = raw.replace(/^[-•*–]\s+/, "").trim();
    if (!stripped) continue;
    const { text: line, date: lineDate } = takeDate(stripped);
    if (!line) continue;
    index++;
    const next = nonEmpty[index + 1];

    // "Reporte de empresas: Se incorporó..." is an item, not the mail's "Reporte de Octubre" line.
    if (IGNORED_LINE.some((re) => re.test(line)) && !(/^reporte\b/i.test(line) && splitInline(line))) {
      flush();
      ignored.push(line);
      continue;
    }
    if (isHeading(line)) {
      flush();
      section = headingName(line);
      continue;
    }
    if (isSoftHeading(line, next)) {
      flush();
      section = headingName(line);
      continue;
    }
    // "Title: description" on one line (not while inside a "Title:" block, where
    // a "Nota: ..." line is just more description).
    const inline = current && !current.inline ? null : splitInline(line);
    if (inline) {
      flush();
      current = { title: inline.title, body: [inline.body], inline: true, date: lineDate };
      continue;
    }
    if (/:\s*$/.test(line) && line.length <= TITLE_MAX) {
      flush();
      current = { title: line.replace(/:\s*$/, "").trim(), body: [], date: lineDate };
      continue;
    }
    if (!current) current = { title: "", body: [], date: lineDate };
    current.body.push(line);
  }
  flush();
  return { items, ignored };
}
