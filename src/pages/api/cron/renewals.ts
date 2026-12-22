// Daily job (see vercel.json): emails each person what changed in the renewals.
//
// Same guard as /api/health: Vercel sends `Authorization: Bearer $CRON_SECRET`;
// without a match the route answers 404, so it can't be used as a public button.
//
// `?dry=1` (still needs the secret) only reports the plan: nothing is sent or logged.
import type { APIRoute } from "astro";
import { sendAlertEmail } from "../../../lib/alertEmail";
import { executeAlerts, fallbackEmailsFromEnv } from "../../../lib/internal/alerts/run";
import { buildPlan } from "../../../lib/internal/alerts/plan";
import { mailMode, siteBaseUrl } from "../../../lib/internal/alerts/send";
import type { Member } from "../../../lib/internal/recipients";
import { createAdminClient } from "../../../lib/internal/supabase";
import { readEnv } from "../../../lib/supabase";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const GET: APIRoute = async ({ request, url }) => {
  const secret = readEnv("CRON_SECRET");
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not found", { status: 404 });
  }

  const admin = createAdminClient();
  const fallbackEmails = fallbackEmailsFromEnv(readEnv("ALERT_EMAIL_TO"));
  const mode = mailMode();

  try {
    if (url.searchParams.get("dry") === "1") {
      const { data } = await admin.from("profiles").select("id, email, full_name, role");
      const plan = await buildPlan(admin, { profiles: (data ?? []) as Member[], fallbackEmails });
      return json({
        ok: true,
        dry: true,
        mode,
        checked: plan.checked,
        dueForAlert: plan.dueForAlert,
        uncovered: plan.uncovered,
        recipients: plan.recipients.map((r) => ({
          email: r.email,
          isMember: r.isMember,
          items: r.items.map((i) => ({ name: i.renewal.name, milestone: i.milestone.key, uncovered: i.uncovered })),
        })),
      });
    }

    const summary = await executeAlerts({ admin, baseUrl: siteBaseUrl(url), fallbackEmails, trigger: "cron", mode });

    if (summary.uncovered > 0 && fallbackEmails.length === 0) {
      console.error(`[alerts] ${summary.uncovered} renewal(s) have no recipients and ALERT_EMAIL_TO is empty`);
    }
    if (summary.mailsFailed > 0 && mode === "send") {
      await sendAlertEmail(
        "Fallaron avisos de vencimientos",
        `No se pudieron enviar ${summary.mailsFailed} aviso(s) de vencimientos. Se reintentan en la próxima corrida.\n\n` +
          summary.recipients.filter((r) => r.status === "failed").map((r) => `${r.email}: ${r.error}`).join("\n"),
      );
    }
    return json({ ok: summary.mailsFailed === 0, ...summary }, summary.mailsFailed === 0 ? 200 : 500);
  } catch (err) {
    console.error("[alerts] daily job failed:", err);
    if (mode === "send") {
      await sendAlertEmail(
        "Falló el aviso diario de vencimientos",
        `El cron /api/cron/renewals falló y hoy no se mandó ningún aviso.\n\nError: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return json({ ok: false, error: "alerts" }, 500);
  }
};
