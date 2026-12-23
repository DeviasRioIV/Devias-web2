// Works out WHO should be told WHAT today. Pure data work: it reads, it doesn't
// send or log anything (see run.ts for that), so the "simulate" button in the
// panel can show exactly what the next run would do.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Member } from "../recipients";
import { categoryLabel, type Renewal } from "../renewals";
import type { DigestItem } from "./emailTemplate";
import { currentMilestone, type Milestone } from "./milestones";

export type PlanItem = {
  renewal: Renewal;
  milestone: Milestone;
  /** This renewal had nobody assigned; the recipient is only the fallback address. */
  uncovered: boolean;
};

export type RecipientPlan = {
  email: string;
  name: string | null;
  /** A panel member (gets links into the panel) vs. a plain address. */
  isMember: boolean;
  items: PlanItem[];
};

export type Plan = {
  /** Renewals overdue or due soon right now. */
  checked: number;
  /** Of those, how many hit a milestone that hasn't been sent yet to somebody. */
  dueForAlert: number;
  /** Renewals with nobody assigned (their mail goes to the fallback address). */
  uncovered: number;
  recipients: RecipientPlan[];
};

const logKey = (renewalId: string, dueOn: string, milestone: string, email: string) =>
  `${renewalId}|${dueOn}|${milestone}|${email}`;

export async function buildPlan(
  client: SupabaseClient,
  opts: {
    /** Panel members, to turn `profile_id`s into addresses and names. */
    profiles: Member[];
    /** Where renewals with no recipients at all are reported (ALERT_EMAIL_TO). */
    fallbackEmails: string[];
    /** Ignore what was already sent (used by the preview, never by the real run). */
    ignoreLog?: boolean;
  },
): Promise<Plan> {
  const { data: renewalRows, error } = await client
    .from("renewals_overview")
    .select("*")
    .in("alert_state", ["overdue", "due_soon"])
    .order("due_on")
    .returns<Renewal[]>();
  if (error) throw new Error(`renewals_overview: ${error.message}`);
  const renewals = renewalRows ?? [];

  const [{ data: recipientRows, error: rErr }, logged] = await Promise.all([
    client.from("renewal_recipients").select("renewal_id, profile_id, email, contact:client_contacts(client_id, name, email)"),
    loadLog(client, renewals, opts.ignoreLog ?? false),
  ]);
  if (rErr) throw new Error(`renewal_recipients: ${rErr.message}`);

  const profileById = new Map(opts.profiles.map((p) => [p.id, p]));
  const clientOf = new Map(renewals.map((r) => [r.id, r.client_id]));
  type Target = { email: string; name: string | null; isMember: boolean };
  type Row = {
    renewal_id: string | null;
    profile_id: string | null;
    email: string | null;
    contact: { client_id: string; name: string; email: string | null } | null;
  };
  const toTarget = (row: Row): Target | null => {
    if (row.contact) {
      // A client contact counts only while it still belongs to the renewal's client and has an address.
      if (!row.contact.email || !row.renewal_id || clientOf.get(row.renewal_id) !== row.contact.client_id) return null;
      return { email: row.contact.email.toLowerCase(), name: row.contact.name.trim() || null, isMember: false };
    }
    if (row.profile_id) {
      const p = profileById.get(row.profile_id);
      return p ? { email: p.email.toLowerCase(), name: p.full_name?.trim() || null, isMember: true } : null;
    }
    return row.email ? { email: row.email.toLowerCase(), name: null, isMember: false } : null;
  };

  const general: Target[] = [];
  const own = new Map<string, Target[]>();
  for (const row of (recipientRows ?? []) as unknown as Row[]) {
    const target = toTarget(row);
    if (!target) continue;
    if (row.renewal_id === null) general.push(target);
    else own.set(row.renewal_id, [...(own.get(row.renewal_id) ?? []), target]);
  }

  const byEmail = new Map<string, RecipientPlan>();
  let dueForAlert = 0;
  let uncovered = 0;

  for (const renewal of renewals) {
    const milestone = currentMilestone(renewal.days_remaining, renewal.notice_days);
    if (!milestone) continue;

    // This renewal's own people + the general list. One entry per address; if the
    // same address appears as a member and as a plain email, it counts as a member.
    const targets = new Map<string, Target & { fallback: boolean }>();
    for (const t of [...general, ...(own.get(renewal.id) ?? [])]) {
      const existing = targets.get(t.email);
      targets.set(t.email, { ...t, isMember: t.isMember || existing?.isMember === true, name: t.name ?? existing?.name ?? null, fallback: false });
    }
    let isUncovered = false;
    if (targets.size === 0) {
      isUncovered = true;
      uncovered++;
      for (const email of opts.fallbackEmails) {
        const member = opts.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase());
        targets.set(email.toLowerCase(), { email: email.toLowerCase(), name: member?.full_name?.trim() || null, isMember: Boolean(member), fallback: true });
      }
    }

    let somebodyNew = false;
    for (const target of targets.values()) {
      if (logged.has(logKey(renewal.id, renewal.due_on, milestone.key, target.email))) continue;
      somebodyNew = true;
      const entry = byEmail.get(target.email) ?? {
        email: target.email, name: target.name, isMember: target.isMember, items: [],
      };
      entry.isMember ||= target.isMember;
      entry.name ??= target.name;
      entry.items.push({ renewal, milestone, uncovered: target.fallback });
      byEmail.set(target.email, entry);
    }
    if (somebodyNew) dueForAlert++;
    else if (isUncovered) uncovered--; // nothing new to say about it today
  }

  const recipients = [...byEmail.values()].sort((a, b) => a.email.localeCompare(b.email));
  for (const r of recipients) {
    // Overdue first (most overdue on top), then by closest date.
    r.items.sort((a, b) => a.renewal.days_remaining - b.renewal.days_remaining);
  }
  return { checked: renewals.length, dueForAlert, uncovered, recipients };
}

async function loadLog(client: SupabaseClient, renewals: Renewal[], ignore: boolean): Promise<Set<string>> {
  if (ignore || renewals.length === 0) return new Set();
  const { data, error } = await client
    .from("renewal_alert_log")
    .select("renewal_id, due_on, milestone, email")
    .in("renewal_id", renewals.map((r) => r.id));
  if (error) throw new Error(`renewal_alert_log: ${error.message}`);
  return new Set((data ?? []).map((l) => logKey(l.renewal_id, l.due_on, l.milestone, l.email)));
}

export const logRowKey = logKey;

export function toDigestItem(renewal: Renewal): DigestItem {
  return {
    id: renewal.id,
    name: renewal.name,
    categoryLabel: categoryLabel(renewal.category),
    clientName: renewal.client_name,
    provider: renewal.provider,
    dueOn: renewal.due_on,
    daysRemaining: renewal.days_remaining,
    state: renewal.days_remaining <= 0 ? "overdue" : "due_soon",
    cost: renewal.cost,
    currency: renewal.currency,
    renewalUrl: renewal.renewal_url,
  };
}

/** Human label for a milestone, used in the "simulate" table. */
export function milestoneLabel(m: Milestone): string {
  switch (m.kind) {
    case "window": return "Entró en su ventana de aviso";
    case "d7": return "Faltan 7 días";
    case "d1": return "Falta 1 día";
    case "d0": return "Vence hoy";
    case "overdue": return Number(m.key.replace("overdue_w", "")) === 0 ? "Venció (primer aviso)" : "Sigue vencido (recordatorio semanal)";
  }
}
