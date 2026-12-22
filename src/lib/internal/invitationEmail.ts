import { Resend } from "resend";
import { readEnv } from "../supabase";
import type { Role } from "./supabase";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const ROLE_LABEL: Record<Role, string> = { admin: "administrador", super_admin: "super administrador" };

/** Returns true when Resend accepted the email. Never throws. */
export async function sendInvitationEmail(opts: {
  to: string;
  role: Role;
  invitedBy: string;
  loginUrl: string;
  expiresAt: Date;
}): Promise<boolean> {
  const apiKey = readEnv("RESEND_API_KEY");
  const from = readEnv("RESEND_FROM");
  if (!apiKey || !from) {
    console.error("[invitation] Missing RESEND_API_KEY or RESEND_FROM, email not sent");
    return false;
  }

  const expires = opts.expiresAt.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
  const inviter = escapeHtml(opts.invitedBy);
  const url = escapeHtml(opts.loginUrl);

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px 12px;background:#f3f6fb;font-family:'Segoe UI',Arial,sans-serif;color:#10243b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f3;border-radius:12px;">
        <tr><td style="padding:28px 28px 8px;">
          <h1 style="margin:0 0 12px;font-size:20px;color:#00006c;">Te invitaron al panel interno de Devias</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">${inviter} te dio acceso como <strong>${ROLE_LABEL[opts.role]}</strong>.</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Ingresá con la cuenta de Google asociada a este email (${escapeHtml(opts.to)}).</p>
          <p style="margin:0 0 20px;"><a href="${url}" style="display:inline-block;background:#00006c;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px;">Ir al panel</a></p>
          <p style="margin:0 0 24px;font-size:13px;color:#5b6b80;">La invitación vence el ${escapeHtml(expires)}.</p>
        </td></tr>
      </table>
    </td></tr></table>
  </body>
</html>`;

  try {
    const { error } = await new Resend(apiKey).emails.send({
      from,
      to: opts.to,
      subject: "Te invitaron al panel interno de Devias",
      html,
      text: `${opts.invitedBy} te dio acceso como ${ROLE_LABEL[opts.role]} al panel interno de Devias.\nIngresá con tu cuenta de Google (${opts.to}): ${opts.loginUrl}\nLa invitación vence el ${expires}.`,
    });
    if (error) {
      console.error("[invitation] Resend failed:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[invitation] unexpected error sending email:", err);
    return false;
  }
}
