// Validation, labels and helpers shared by the /internal/renewals pages.
import { z } from "zod";

export type RenewalCategory = "domain" | "hosting" | "ssl" | "license" | "email" | "other";
export type PeriodUnit = "day" | "week" | "month" | "year";
export type AlertState = "overdue" | "due_soon" | "ok" | "cancelled";

/** One extra datum the user adds to a renewal (account number, DNS, plan...). */
export type CustomField = { label: string; value: string };

/** A row of the `renewals_overview` view (renewals + client name + computed state). */
export type Renewal = {
  id: string;
  client_id: string | null;
  client_name: string | null;
  category: RenewalCategory;
  name: string;
  provider: string | null;
  started_on: string | null;
  due_on: string;
  period_count: number;
  period_unit: PeriodUnit;
  notice_days: number;
  cost: number | null;
  currency: string;
  notes: string | null;
  renewal_url: string | null;
  custom_fields: CustomField[];
  cancelled_at: string | null;
  days_remaining: number;
  alert_state: AlertState;
  /** Someone (this renewal's own list, or the general list) will be told. */
  has_recipients: boolean;
  created_at: string;
};

export type RenewalEvent = {
  id: string;
  renewed_on: string;
  previous_due_on: string;
  new_due_on: string;
  amount: number | null;
  note: string | null;
};

/** Category labels plus the defaults the form fills in (the user can change them). */
export const CATEGORIES: {
  value: RenewalCategory;
  label: string;
  period_count: number;
  period_unit: PeriodUnit;
  notice_days: number;
}[] = [
  { value: "domain", label: "Dominio", period_count: 1, period_unit: "year", notice_days: 30 },
  { value: "hosting", label: "Hosting", period_count: 1, period_unit: "year", notice_days: 30 },
  { value: "ssl", label: "Certificado SSL", period_count: 1, period_unit: "year", notice_days: 15 },
  { value: "license", label: "Licencia", period_count: 1, period_unit: "year", notice_days: 30 },
  { value: "email", label: "Email / Workspace", period_count: 1, period_unit: "year", notice_days: 30 },
  { value: "other", label: "Otro", period_count: 1, period_unit: "year", notice_days: 30 },
];
export const categoryLabel = (value: string) => CATEGORIES.find((c) => c.value === value)?.label ?? value;

export const UNITS: { value: PeriodUnit; one: string; many: string }[] = [
  { value: "day", one: "día", many: "días" },
  { value: "week", one: "semana", many: "semanas" },
  { value: "month", one: "mes", many: "meses" },
  { value: "year", one: "año", many: "años" },
];
export const CURRENCIES = ["ARS", "USD", "EUR"] as const;

export const periodLabel = (count: number, unit: PeriodUnit) => {
  const u = UNITS.find((x) => x.value === unit)!;
  return count === 1 ? `Cada ${u.one}` : `Cada ${count} ${u.many}`;
};

export const STATE_META: Record<AlertState, { label: string; badgeClass: string; variant: string }> = {
  overdue: { label: "Vencido", badgeClass: "", variant: "destructive" },
  due_soon: {
    label: "Por vencer",
    badgeClass: "border-amber-500/60 text-amber-600 dark:text-amber-400",
    variant: "outline",
  },
  ok: { label: "Al día", badgeClass: "", variant: "secondary" },
  cancelled: { label: "Cancelado", badgeClass: "text-muted-foreground", variant: "outline" },
};

/** "vence hoy", "en 10 días", "hace 3 días". */
export function relativeDays(days: number): string {
  if (days === 0) return "hoy";
  const n = Math.abs(days);
  const text = `${n} ${n === 1 ? "día" : "días"}`;
  return days > 0 ? `en ${text}` : `hace ${text}`;
}

/** Dates come as "YYYY-MM-DD"; parse as local noon so the timezone can't shift the day. */
export const formatDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });

export const formatMoney = (amount: number | null, currency: string) =>
  amount === null ? "—" : `${currency} ${amount.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---------------------------------------------------------------------------
// Form parsing
// ---------------------------------------------------------------------------
const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => (v === "" ? null : v));

const isRealDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00`)) &&
  new Date(`${v}T12:00:00`).toISOString().slice(0, 10) === v;

const dateField = (message: string) => z.string().trim().refine(isRealDate, message);

/** "1500,50" and "1.500,50" and "1500.50" all become numbers; "" becomes null. */
function parseAmount(raw: string): number | null | undefined {
  const t = raw.trim();
  if (t === "") return null;
  const normalized = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}
const amountField = z
  .string()
  .transform((v, ctx) => {
    const n = parseAmount(v);
    if (n === undefined || (n !== null && (n < 0 || n > 999_999_999_999))) {
      ctx.addIssue({ code: "custom", message: "El monto no es válido." });
      return z.NEVER;
    }
    return n;
  });

const MAX_CUSTOM_FIELDS = 30;

const customFieldSchema = z.object({
  label: z.string().trim().min(1, "Cada dato adicional necesita un nombre.").max(60, "El nombre de un dato adicional admite hasta 60 caracteres."),
  value: z.string().trim().min(1, "Cada dato adicional necesita un valor.").max(500, "El valor de un dato adicional admite hasta 500 caracteres."),
});

const renewalSchema = z.object({
  client_id: z.string().trim().transform((v) => (v === "" ? null : v)).pipe(z.string().uuid("Elegí un cliente válido.").nullable()),
  category: z.enum(["domain", "hosting", "ssl", "license", "email", "other"], { message: "Elegí una categoría." }),
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(200, "Máximo 200 caracteres."),
  provider: optional(120),
  renewal_url: optional(500).refine(
    (v) => v === null || (/^https?:\/\//i.test(v) && URL.canParse(v)),
    "El link para renovar debe empezar con http:// o https://",
  ),
  custom_fields: z.array(customFieldSchema).max(MAX_CUSTOM_FIELDS, `Máximo ${MAX_CUSTOM_FIELDS} datos adicionales.`),
  started_on: z.string().trim().transform((v) => (v === "" ? null : v)).pipe(
    z.string().refine(isRealDate, "La fecha de alta no es válida.").nullable(),
  ),
  due_on: dateField("La fecha de vencimiento no es válida."),
  period_count: z.coerce.number().int("El período tiene que ser un número entero.").min(1, "El período debe ser al menos 1.").max(1000),
  period_unit: z.enum(["day", "week", "month", "year"], { message: "Elegí la unidad del período." }),
  notice_days: z.coerce.number().int("Los días de aviso deben ser un número entero.").min(0, "Los días de aviso no pueden ser negativos.").max(3650),
  cost: amountField,
  currency: z.enum(CURRENCIES, { message: "Elegí una moneda." }),
  notes: optional(2000),
});

/** What the form shows back (raw strings, plus the extra-data rows exactly as typed). */
export type RenewalFormValues = Record<
  | "client_id" | "category" | "name" | "provider" | "renewal_url" | "started_on" | "due_on"
  | "period_count" | "period_unit" | "notice_days" | "cost" | "currency" | "notes",
  string
> & { custom_fields: CustomField[] };

export function renewalFormValues(form: FormData): RenewalFormValues {
  const keys = ["client_id", "category", "name", "provider", "renewal_url", "started_on", "due_on", "period_count",
    "period_unit", "notice_days", "cost", "currency", "notes"] as const;
  // The extra-data rows come as parallel lists: cf_label[i] goes with cf_value[i].
  const labels = form.getAll("cf_label").map(String);
  const values = form.getAll("cf_value").map(String);
  const custom_fields = labels.map((label, i) => ({ label, value: values[i] ?? "" }));
  return { ...Object.fromEntries(keys.map((k) => [k, str(form, k)])), custom_fields } as RenewalFormValues;
}

export function parseRenewalForm(form: FormData) {
  const values = renewalFormValues(form);
  // Rows left completely blank are just unused slots, not errors.
  const custom_fields = values.custom_fields.filter((f) => f.label.trim() !== "" || f.value.trim() !== "");
  return renewalSchema.safeParse({ ...values, custom_fields });
}

/** Optional amount + note given when pressing "Renovar". */
export function parseRenewForm(form: FormData) {
  return z
    .object({ amount: amountField, note: optional(500) })
    .safeParse({ amount: str(form, "amount"), note: str(form, "note") });
}

export const uuidSchema = z.string().uuid();
export const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Revisá los datos ingresados.";

/** Row -> form values, for the edit page. */
export function renewalToFormValues(r: Renewal): RenewalFormValues {
  return {
    client_id: r.client_id ?? "",
    category: r.category,
    name: r.name,
    provider: r.provider ?? "",
    renewal_url: r.renewal_url ?? "",
    started_on: r.started_on ?? "",
    due_on: r.due_on,
    period_count: String(r.period_count),
    period_unit: r.period_unit,
    notice_days: String(r.notice_days),
    cost: r.cost === null ? "" : String(r.cost),
    currency: r.currency,
    notes: r.notes ?? "",
    custom_fields: r.custom_fields ?? [],
  };
}

/** Hostname of the renewal link, for a short label ("nic.ar"). */
export const linkHost = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
};
