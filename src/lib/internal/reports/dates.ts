// Date helpers for reports. Dates are plain "YYYY-MM-DD" strings everywhere (the
// database `date` type), so there is no time zone to get wrong: all the math is
// done on the calendar, in UTC, and only "today" needs a zone (Argentina).
//
// Standalone on purpose (no imports): scripts/test-reports.mjs runs it with Node.

export type Preset = "this_month" | "last_month" | "last_30" | "this_quarter" | "last_quarter" | "this_year";

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Today in Argentina as YYYY-MM-DD (the server runs in UTC). */
export const todayAR = (now: Date = new Date()) =>
  now.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

/** A valid calendar date written as YYYY-MM-DD (rejects 2026-02-30). */
export function isValidDay(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

const parts = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d };
};

export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addDays(day: string, days: number): string {
  const { y, m, d } = parts(day);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export const monthRange = (y: number, m: number): [string, string] => [iso(y, m, 1), iso(y, m, daysInMonth(y, m))];

/** Start and end (inclusive) of a preset, relative to `today`. */
export function presetRange(preset: Preset, today: string): [string, string] {
  const { y, m } = parts(today);
  switch (preset) {
    case "this_month":
      return monthRange(y, m);
    case "last_month":
      return m === 1 ? monthRange(y - 1, 12) : monthRange(y, m - 1);
    case "last_30":
      return [addDays(today, -29), today];
    case "this_quarter": {
      const q = Math.floor((m - 1) / 3);
      return [iso(y, q * 3 + 1, 1), monthRange(y, q * 3 + 3)[1]];
    }
    case "last_quarter": {
      const q = Math.floor((m - 1) / 3) - 1;
      const [yy, qq] = q < 0 ? [y - 1, 3] : [y, q];
      return [iso(yy, qq * 3 + 1, 1), monthRange(yy, qq * 3 + 3)[1]];
    }
    case "this_year":
      return [iso(y, 1, 1), iso(y, 12, 31)];
  }
}

export const PRESETS: { value: Preset; label: string }[] = [
  { value: "last_month", label: "Mes pasado" },
  { value: "this_month", label: "Este mes" },
  { value: "last_30", label: "Últimos 30 días" },
  { value: "last_quarter", label: "Trimestre pasado" },
  { value: "this_quarter", label: "Este trimestre" },
  { value: "this_year", label: "Este año" },
];

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthName = (m: number) => MONTHS[m - 1];

export const isFullMonth = (from: string, to: string) => {
  const a = parts(from);
  const b = parts(to);
  return a.y === b.y && a.m === b.m && a.d === 1 && b.d === daysInMonth(b.y, b.m);
};
export const isFullYear = (from: string, to: string) => {
  const a = parts(from);
  const b = parts(to);
  return a.y === b.y && a.m === 1 && a.d === 1 && b.m === 12 && b.d === 31;
};

/** "Octubre 2026", "2026", "1 al 15 de octubre de 2026", "20 de octubre al 5 de noviembre de 2026". */
export function periodLabel(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  if (isFullMonth(from, to)) return `${cap(MONTHS[a.m - 1])} ${a.y}`;
  if (isFullYear(from, to)) return String(a.y);
  if (from === to) return `${a.d} de ${MONTHS[a.m - 1]} de ${a.y}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} al ${b.d} de ${MONTHS[b.m - 1]} de ${b.y}`;
  if (a.y === b.y) return `${a.d} de ${MONTHS[a.m - 1]} al ${b.d} de ${MONTHS[b.m - 1]} de ${b.y}`;
  return `${a.d} de ${MONTHS[a.m - 1]} de ${a.y} al ${b.d} de ${MONTHS[b.m - 1]} de ${b.y}`;
}

export function defaultReportTitle(from: string, to: string): string {
  if (isFullMonth(from, to)) return "Reporte mensual";
  if (isFullYear(from, to)) return "Reporte anual";
  return "Reporte de novedades";
}

/** "15 oct 2026" for lists. */
export function shortDay(day: string): string {
  const { y, m, d } = parts(day);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}
