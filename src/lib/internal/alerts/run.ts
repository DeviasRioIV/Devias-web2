// The daily job: plan -> one email per person -> log what was sent.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Member } from "../recipients";
import { renderDigestEmail } from "./emailTemplate";
import { buildPlan, toDigestItem } from "./plan";
import { mailMode, sendMail, sleep, type MailMode } from "./send";

export type RecipientResult = {
  email: string;
  items: number;
  status: "sent" | "failed" | "preview";
  error?: string;
};

export type RunSummary = {
  mode: MailMode;
  checked: number;
  dueForAlert: number;
  uncovered: number;
  mailsSent: number;
  mailsFailed: number;
  recipients: RecipientResult[];
};

/** Addresses to warn when a renewal has nobody assigned (comma-separated env). */
export const fallbackEmailsFromEnv = (raw: string | undefined): string[] =>
  (raw ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export async function executeAlerts(opts: {
  /** Secret-key client: this runs without a signed-in user. */
  admin: SupabaseClient;
  baseUrl: string;
  fallbackEmails: string[];
  trigger: "cron" | "manual";
  mode?: MailMode;
}): Promise<RunSummary> {
  const mode = opts.mode ?? mailMode();

  const { data: profileRows, error: pErr } = await opts.admin.from("profiles").select("id, email, full_name, role");
  if (pErr) throw new Error(`profiles: ${pErr.message}`);

  const plan = await buildPlan(opts.admin, {
    profiles: (profileRows ?? []) as Member[],
    fallbackEmails: opts.fallbackEmails,
  });

  const results: RecipientResult[] = [];
  let sent = 0;
  let failed = 0;

  for (const [index, person] of plan.recipients.entries()) {
    const mail = renderDigestEmail({
      recipientName: person.name,
      isMember: person.isMember,
      fallback: person.items.some((i) => i.uncovered),
      test: false,
      baseUrl: opts.baseUrl,
      items: person.items.map((i) => toDigestItem(i.renewal)),
    });

    if (mode === "send" && index > 0) await sleep(600);
    const result = await sendMail({ to: person.email, ...mail }, mode);

    if (!result.ok) {
      failed++;
      results.push({ email: person.email, items: person.items.length, status: "failed", error: result.error });
      continue; // not logged -> it is retried on the next run
    }
    if (result.skipped) {
      // Preview mode: nothing went out, so nothing may be marked as sent.
      results.push({ email: person.email, items: person.items.length, status: "preview" });
      continue;
    }

    sent++;
    results.push({ email: person.email, items: person.items.length, status: "sent" });
    const { error } = await opts.admin.from("renewal_alert_log").upsert(
      person.items.map((i) => ({
        renewal_id: i.renewal.id,
        due_on: i.renewal.due_on,
        milestone: i.milestone.key,
        email: person.email,
      })),
      { onConflict: "renewal_id,due_on,milestone,email", ignoreDuplicates: true },
    );
    // The mail already left; if the log fails we may repeat it tomorrow. Say so loudly.
    if (error) console.error("[alerts] mail sent but logging failed:", person.email, error);
  }

  const summary: RunSummary = {
    mode,
    checked: plan.checked,
    dueForAlert: plan.dueForAlert,
    uncovered: plan.uncovered,
    mailsSent: sent,
    mailsFailed: failed,
    recipients: results,
  };

  // Only real runs are recorded, so a local dry run can't pose as "the last check".
  if (mode === "send") {
    const { error } = await opts.admin.from("renewal_alert_runs").insert({
      trigger: opts.trigger,
      renewals_checked: plan.checked,
      due_for_alert: plan.dueForAlert,
      mails_sent: sent,
      mails_failed: failed,
      uncovered: plan.uncovered,
      error: failed > 0 ? results.filter((r) => r.status === "failed").map((r) => `${r.email}: ${r.error}`).join("; ").slice(0, 1000) : null,
    });
    if (error) console.error("[alerts] could not record the run:", error);
  }

  return summary;
}
