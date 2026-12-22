// Validation and helpers shared by the /internal/clients pages.
import { z } from "zod";

export type Client = {
  id: string;
  name: string;
  legal_name: string | null;
  tax_id: string | null;
  website: string | null;
  notes: string | null;
  brand_color: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ClientContact = {
  id: string;
  client_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  receives_reports: boolean;
  receives_renewal_alerts: boolean;
};

/** Brand color used when a client has none (Devias navy). */
export const DEFAULT_BRAND_COLOR = "#00006c";

/** Empty string -> null, so optional inputs never store "". */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => (v === "" ? null : v));

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

const clientSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(120, "Máximo 120 caracteres."),
  legal_name: optional(160),
  tax_id: optional(32),
  website: optional(200).refine(
    (v) => v === null || (/^https?:\/\//i.test(v) && URL.canParse(v)),
    "El sitio web debe empezar con http:// o https://",
  ),
  notes: optional(2000),
  brand_color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "El color debe ser un hex válido, como #00006c.")
    .nullable(),
});

export type ClientInput = z.infer<typeof clientSchema>;

/** What the form shows back to the user (raw strings, nothing transformed). */
export type ClientFormValues = {
  name: string;
  legal_name: string;
  tax_id: string;
  website: string;
  notes: string;
  brand_color: string | null;
};

export function clientFormValues(form: FormData): ClientFormValues {
  return {
    name: str(form, "name"),
    legal_name: str(form, "legal_name"),
    tax_id: str(form, "tax_id"),
    website: str(form, "website"),
    notes: str(form, "notes"),
    brand_color: form.get("use_color") === "on" ? str(form, "brand_color") : null,
  };
}

export function parseClientForm(form: FormData) {
  return clientSchema.safeParse(clientFormValues(form));
}

const contactSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre del contacto es obligatorio.").max(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || z.string().email().safeParse(v).success, "El email no es válido."),
    phone: optional(40),
    role: optional(80),
    receives_reports: z.boolean(),
    receives_renewal_alerts: z.boolean(),
  })
  .refine((c) => c.email !== null || !(c.receives_reports || c.receives_renewal_alerts), {
    message: "Para recibir reportes o avisos, el contacto necesita un email.",
    path: ["email"],
  });

export function parseContactForm(form: FormData) {
  return contactSchema.safeParse({
    name: str(form, "name"),
    email: str(form, "email"),
    phone: str(form, "phone"),
    role: str(form, "role"),
    receives_reports: form.get("receives_reports") === "on",
    receives_renewal_alerts: form.get("receives_renewal_alerts") === "on",
  });
}

export const uuidSchema = z.string().uuid();

/** First human-readable message from a zod error. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisá los datos ingresados.";
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    // The server runs in UTC: without this, something created at 22:00 in Argentina shows tomorrow's date.
    timeZone: "America/Argentina/Buenos_Aires",
  });
