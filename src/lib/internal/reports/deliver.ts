// Sending a report to the client's contacts, and recording that it happened.
//
//  - One email per recipient (nobody sees the others' addresses; one bad address
//    never blocks the rest).
//  - The delivery row keeps who it went to with the result of each, and the
//    snapshot of the content as sent.
//  - Nothing is recorded in "preview" mode (local dev): a check in the list must
//    mean the client really got it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { LOGO_BUCKET } from "../clientLogo";
import { toEmailLogo } from "./emailLogo";
import { mailMode, sendMail, sleep, type MailAttachment } from "../alerts/send";
import { snapshotChartPngs } from "./charts/mailCharts";
import { renderReportEmail, type ChartRef, type LogoRef } from "./emailTemplate";
import type { ReportSnapshot } from "./snapshot";

export const MAX_RECIPIENTS = 20;

const emailSchema = z.string().trim().toLowerCase().email().max(254);

export type Recipient = { email: string; name: string };
export type RecipientResult = Recipient & { status: "sent" | "failed"; error?: string };

/** Contacts ticked in the form + free-text extra addresses, validated and de-duplicated. */
export function collectRecipients(
  form: FormData,
  contacts: { id: string; name: string; email: string | null }[],
): { ok: true; recipients: Recipient[] } | { ok: false; error: "no_recipients" | "bad_email" | "too_many"; detail?: string } {
  const byId = new Map(contacts.filter((c) => c.email).map((c) => [c.id, c]));
  const picked = new Map<string, Recipient>();
  // Only ids that really are contacts of THIS client count; anything else is ignored.
  for (const id of form.getAll("contact").map(String)) {
    const c = byId.get(id);
    if (c?.email) picked.set(c.email.toLowerCase(), { email: c.email.toLowerCase(), name: c.name });
  }
  const extra = String(form.get("extra_emails") ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  for (const raw of extra) {
    const parsed = emailSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: "bad_email", detail: raw.slice(0, 80) };
    if (!picked.has(parsed.data)) picked.set(parsed.data, { email: parsed.data, name: "" });
  }
  const recipients = [...picked.values()];
  if (recipients.length === 0) return { ok: false, error: "no_recipients" };
  if (recipients.length > MAX_RECIPIENTS) return { ok: false, error: "too_many" };
  return { ok: true, recipients };
}

/** The client's logo as an inline attachment, or null when there is none / it can't be read. */
export async function logoAttachment(supabase: SupabaseClient, logoPath: string | null): Promise<MailAttachment | null> {
  if (!logoPath) return null;
  const { data, error } = await supabase.storage.from(LOGO_BUCKET).download(logoPath);
  if (error || !data) return null;
  const logo = await toEmailLogo(Buffer.from(await data.arrayBuffer()), logoPath.split(".").pop()?.toLowerCase());
  return logo ? { ...logo, contentId: "client-logo" } : null;
}

export type SendOutcome =
  | { kind: "skipped" } // preview mode: nothing sent, nothing recorded
  | { kind: "done"; sent: number; failed: number; recorded: boolean };

export async function sendReportToClient(opts: {
  supabase: SupabaseClient;
  reportId: string;
  snapshot: ReportSnapshot;
  logoPath: string | null;
  recipients: Recipient[];
  subject: string;
  baseUrl: string;
  sentBy: string;
  /** Sender's address, so the client's replies go to a person. */
  replyTo?: string;
  /** Test: goes only to `recipients` (the sender), is marked as a test and is not recorded. */
  test?: boolean;
}): Promise<SendOutcome> {
  const mode = mailMode();
  if (mode === "preview") return { kind: "skipped" };

  const attachment = await logoAttachment(opts.supabase, opts.logoPath);
  const logo: LogoRef = attachment ? { kind: "cid", cid: attachment.contentId } : null;
  // Each chart travels as an inline PNG, drawn from the snapshot (what is recorded below).
  const chartPngs = await snapshotChartPngs(opts.snapshot);
  const chartAttachments: MailAttachment[] = [];
  const chartRefs = new Map<string, ChartRef>();
  for (const [index, [chartId, content]] of [...chartPngs].entries()) {
    const cid = `chart-${index + 1}`;
    chartAttachments.push({ filename: `grafico-${index + 1}.png`, content, contentType: "image/png", contentId: cid });
    chartRefs.set(chartId, { kind: "cid", cid });
  }
  const attachments = [...(attachment ? [attachment] : []), ...chartAttachments];
  const mail = renderReportEmail(opts.snapshot, { baseUrl: opts.baseUrl, logo, test: opts.test, charts: chartRefs });

  const results: RecipientResult[] = [];
  for (const [n, recipient] of opts.recipients.entries()) {
    if (n > 0) await sleep(600); // Resend: ~2 requests per second
    const result = await sendMail(
      {
        to: recipient.email,
        subject: opts.test ? mail.subject : opts.subject,
        html: mail.html,
        text: mail.text,
        replyTo: opts.replyTo,
        attachments: attachments.length > 0 ? attachments : undefined,
      },
      mode,
    );
    results.push(result.ok ? { ...recipient, status: "sent" } : { ...recipient, status: "failed", error: result.error.slice(0, 200) });
  }

  const sent = results.filter((r) => r.status === "sent").length;
  const failed = results.length - sent;
  if (opts.test || sent === 0) return { kind: "done", sent, failed, recorded: false };

  const { error } = await opts.supabase.from("report_deliveries").insert({
    report_id: opts.reportId,
    client_id: opts.snapshot.client.id,
    channel: "email",
    subject: opts.subject,
    recipients: results,
    snapshot: opts.snapshot,
    sent_by: opts.sentBy,
  });
  if (error) console.error("[internal/reports] the mail went out but recording it failed:", error);
  return { kind: "done", sent, failed, recorded: !error };
}
