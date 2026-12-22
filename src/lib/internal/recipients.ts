// Recipients of the renewal alerts: who gets told, per renewal or in the general
// list (see the 20261222170000 migration). Server-side helpers + validation.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export type Member = { id: string; email: string; full_name: string | null; role: "admin" | "super_admin" };

/** One scope's list: panel members (by id) plus plain email addresses. */
export type RecipientsValue = { members: string[]; emails: string[] };

export const MAX_EXTERNAL_EMAILS = 20;
export const emptyRecipients = (): RecipientsValue => ({ members: [], emails: [] });

/** First human-readable message from a zod error. */
export const firstIssueMessage = (error: z.ZodError): string => error.issues[0]?.message ?? "Revisá los datos ingresados.";

export const memberName = (m: Member) => m.full_name?.trim() || m.email;

/** Raw values from the picker, exactly as typed (used to re-render a form on error). */
export function recipientsFromForm(form: FormData): RecipientsValue {
  return {
    members: form.getAll("rcpt_member").map(String),
    emails: form.getAll("rcpt_email").map(String),
  };
}

const recipientsSchema = z.object({
  members: z.array(z.string().uuid("Elegí destinatarios válidos.")),
  emails: z
    .array(z.string().trim().toLowerCase().max(254, "Un email de destinatario es demasiado largo.").email("Uno de los emails de destinatarios no es válido."))
    .max(MAX_EXTERNAL_EMAILS, `Máximo ${MAX_EXTERNAL_EMAILS} emails externos.`),
});

/** Validates, drops blank email rows and repeated entries. */
export function parseRecipients(raw: RecipientsValue) {
  const parsed = recipientsSchema.safeParse({
    members: raw.members,
    emails: raw.emails.map((e) => e.trim()).filter((e) => e !== ""),
  });
  if (!parsed.success) return parsed;
  return {
    success: true as const,
    data: { members: [...new Set(parsed.data.members)], emails: [...new Set(parsed.data.emails)] },
  };
}

export async function loadMembers(supabase: SupabaseClient): Promise<Member[]> {
  const { data, error } = await supabase.rpc("internal_members");
  if (error) console.error("[internal/recipients] members failed:", error);
  return (data ?? []) as Member[];
}

/** `renewalId = null` is the general list (receives every renewal). */
export async function loadRecipients(supabase: SupabaseClient, renewalId: string | null): Promise<RecipientsValue> {
  const query = supabase.from("renewal_recipients").select("profile_id, email");
  const { data, error } = await (renewalId === null ? query.is("renewal_id", null) : query.eq("renewal_id", renewalId));
  if (error) console.error("[internal/recipients] load failed:", error);
  const rows = data ?? [];
  return {
    members: rows.map((r) => r.profile_id).filter((v): v is string => Boolean(v)),
    emails: rows.map((r) => r.email).filter((v): v is string => Boolean(v)),
  };
}

/** Replaces one scope's whole list in a single transaction. Returns false on failure. */
export async function saveRecipients(
  supabase: SupabaseClient,
  renewalId: string | null,
  value: RecipientsValue,
): Promise<boolean> {
  const { error } = await supabase.rpc("set_renewal_recipients", {
    p_renewal_id: renewalId,
    p_member_ids: value.members,
    p_emails: value.emails,
  });
  if (error) console.error("[internal/recipients] save failed:", error);
  return !error;
}

/** Display names for a list ("Ana", "jefe@devias.ar"), members first. */
export function recipientLabels(value: RecipientsValue, members: Member[]): string[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return [
    ...value.members.map((id) => (byId.has(id) ? memberName(byId.get(id)!) : null)).filter((v): v is string => v !== null),
    ...value.emails,
  ];
}
