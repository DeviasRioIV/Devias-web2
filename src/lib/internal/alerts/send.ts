// Sending the alert emails through Resend, with a safety switch.
//
// ALERTS_EMAIL_MODE=send     -> really sends through Resend
// ALERTS_EMAIL_MODE=preview  -> sends NOTHING, only reports what it would have sent
// (unset)                    -> "preview" under `astro dev`, "send" in production
//
// Locally the .env usually holds the production Resend key and the data holds
// fake or real-looking addresses, so a developer running the job on their
// machine must never email people by accident.
import { Resend } from "resend";
import { readEnv } from "../../supabase";

export type MailMode = "send" | "preview";

export function mailMode(): MailMode {
  const configured = readEnv("ALERTS_EMAIL_MODE");
  if (configured === "send" || configured === "preview") return configured;
  return import.meta.env.DEV ? "preview" : "send";
}

export type SendResult = { ok: true; skipped: boolean } | { ok: false; error: string };

/** An inline image: referenced from the HTML as <img src="cid:CONTENT_ID">. */
export type MailAttachment = { filename: string; content: Buffer; contentId: string; contentType: string };

export async function sendMail(
  mail: { to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: MailAttachment[] },
  mode: MailMode = mailMode(),
): Promise<SendResult> {
  if (mode === "preview") return { ok: true, skipped: true };

  const apiKey = readEnv("RESEND_API_KEY");
  const from = readEnv("RESEND_FROM");
  if (!apiKey || !from) return { ok: false, error: "Missing RESEND_API_KEY or RESEND_FROM" };

  try {
    const { error } = await new Resend(apiKey).emails.send({ from, ...mail });
    if (error) return { ok: false, error: error.message };
    return { ok: true, skipped: false };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Resend allows ~2 requests per second per team: pace the sends. */
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Origin used for links and the logo inside the emails. */
export function siteBaseUrl(requestUrl: URL): string {
  const site = import.meta.env.DEV ? requestUrl.origin : (import.meta.env.SITE ?? requestUrl.origin);
  return site.replace(/\/$/, "");
}
