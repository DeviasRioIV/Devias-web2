// HTML + plain-text email for the renewal alerts: ONE digest per person.
//
// Written for email clients, not browsers: table layout, inline styles, no
// external CSS or web fonts, a PNG logo (Gmail/Outlook don't render SVG), and a
// light/dark scheme through a media query that clients without support simply
// ignore. Every dynamic value is escaped; links are only http(s).
import { formatMoney, relativeDays } from "../renewals";

export type DigestItem = {
  id: string;
  name: string;
  categoryLabel: string;
  clientName: string | null;
  provider: string | null;
  dueOn: string; // YYYY-MM-DD
  daysRemaining: number;
  state: "overdue" | "due_soon";
  cost: number | null;
  currency: string;
  /** Where to renew (already validated as http/https in the database). */
  renewalUrl: string | null;
};

export type DigestInput = {
  recipientName: string | null;
  /** Panel members get links into the panel; external emails can't open it. */
  isMember: boolean;
  /** This address got it only because the renewals had nobody assigned. */
  fallback: boolean;
  /** Marks the mail as a test (banner + subject prefix). */
  test: boolean;
  /** Site origin, no trailing slash: used for the logo and the panel links. */
  baseUrl: string;
  items: DigestItem[];
};

export type RenderedEmail = { subject: string; html: string; text: string };

const BRAND = { navy: "#00006c", green: "#00c800", ink: "#10243b", muted: "#5b6b80", line: "#e2e8f3", page: "#f3f6fb" };
const STATE = {
  overdue: { accent: "#d92d20", pillBg: "#fee4e2", pillFg: "#b42318", title: "Vencidos", dot: "#d92d20" },
  due_soon: { accent: "#f79009", pillBg: "#fef0c7", pillFg: "#b54708", title: "Por vencer", dot: "#f79009" },
} as const;

const esc = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** Escaped href, or null when the URL isn't plain http(s). */
const href = (url: string | null): string | null =>
  url && /^https?:\/\//i.test(url) && URL.canParse(url) ? esc(url) : null;

const longDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function pill(item: DigestItem): string {
  const d = item.daysRemaining;
  if (d < 0) return `Venció ${relativeDays(d)}`;
  if (d === 0) return "Vence hoy";
  return `Vence ${relativeDays(d)}`;
}

function subjectFor(items: DigestItem[], test: boolean): string {
  const overdue = items.filter((i) => i.state === "overdue").length;
  let subject: string;
  if (items.length === 1) {
    const [i] = items;
    subject = i.state === "overdue" ? `Vencido: ${i.name}` : `${i.name} ${pill(i).toLowerCase()}`;
  } else {
    subject = `${items.length} vencimientos requieren atención${overdue > 0 ? ` (${plural(overdue, "vencido", "vencidos")})` : ""}`;
  }
  return `${test ? "[PRUEBA] " : ""}[Devias] ${subject}`;
}

function itemHtml(item: DigestItem, input: DigestInput): string {
  const s = STATE[item.state];
  const meta = [item.categoryLabel, item.clientName, item.provider].filter(Boolean).map((v) => esc(v!)).join(" · ");
  const renew = href(item.renewalUrl);
  const panel = input.isMember ? `${esc(input.baseUrl)}/internal/renewals/${esc(item.id)}` : null;

  const buttons: string[] = [];
  if (renew) {
    buttons.push(
      `<a class="btn-primary" href="${renew}" style="display:inline-block;background:${BRAND.navy};color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;line-height:20px;padding:10px 20px;border-radius:8px;margin:0 8px 8px 0;">Renovar ahora &rarr;</a>`,
    );
  }
  if (panel) {
    buttons.push(
      `<a class="btn-secondary" href="${panel}" style="display:inline-block;background:#ffffff;color:${BRAND.navy};text-decoration:none;font-weight:600;font-size:14px;line-height:20px;padding:9px 18px;border:1px solid #c9d3e3;border-radius:8px;margin:0 8px 8px 0;">Ver en el panel</a>`,
    );
  }
  const noLink =
    !renew && input.isMember
      ? `<p class="t-muted" style="margin:10px 0 0;font-size:12px;line-height:18px;color:${BRAND.muted};">Este vencimiento no tiene link para renovar cargado. Podés agregarlo desde el panel.</p>`
      : "";

  return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bd" style="border:1px solid ${BRAND.line};border-left:4px solid ${s.accent};border-radius:10px;margin:0 0 14px;">
            <tr><td style="padding:16px 18px;">
              <div class="t-main" style="font-size:17px;line-height:24px;font-weight:700;color:${BRAND.ink};">${esc(item.name)}</div>
              ${meta ? `<div class="t-muted" style="font-size:13px;line-height:20px;color:${BRAND.muted};margin-top:2px;">${meta}</div>` : ""}
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0 4px;"><tr>
                <td class="t-main" style="font-size:14px;line-height:22px;color:${BRAND.ink};padding-right:10px;">Vence el <strong>${esc(longDay(item.dueOn))}</strong></td>
                <td><span style="display:inline-block;white-space:nowrap;padding:2px 10px;border-radius:999px;font-size:12px;line-height:20px;font-weight:700;background:${s.pillBg};color:${s.pillFg};">${esc(pill(item))}</span></td>
              </tr></table>
              ${item.cost !== null ? `<div class="t-muted" style="font-size:13px;line-height:20px;color:${BRAND.muted};">Costo: ${esc(formatMoney(item.cost, item.currency))}</div>` : ""}
              ${buttons.length ? `<div style="margin-top:12px;">${buttons.join("")}</div>` : ""}
              ${noLink}
            </td></tr>
          </table>`;
}

function sectionHtml(state: "overdue" | "due_soon", items: DigestItem[], input: DigestInput): string {
  if (items.length === 0) return "";
  const s = STATE[state];
  return `
        <tr><td class="px" style="padding:12px 32px 0;">
          <div class="t-main" style="font-size:13px;line-height:20px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${BRAND.ink};margin:0 0 10px;">
            <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${s.dot};margin-right:8px;"></span>${s.title} (${items.length})
          </div>
          ${items.map((i) => itemHtml(i, input)).join("")}
        </td></tr>`;
}

export function renderDigestEmail(input: DigestInput): RenderedEmail {
  const overdue = input.items.filter((i) => i.state === "overdue");
  const soon = input.items.filter((i) => i.state === "due_soon");
  const subject = subjectFor(input.items, input.test);
  const base = input.baseUrl.replace(/\/$/, "");
  const firstName = input.recipientName?.trim().split(/\s+/)[0] ?? null;

  const title =
    input.items.length === 1
      ? overdue.length === 1
        ? "Un vencimiento ya venció"
        : "Un vencimiento está por vencer"
      : `${input.items.length} vencimientos requieren tu atención`;
  const preheader =
    input.items.length === 1
      ? `${input.items[0].name}: ${pill(input.items[0]).toLowerCase()}`
      : [overdue.length ? plural(overdue.length, "vencido", "vencidos") : "", soon.length ? `${soon.length} por vencer` : ""].filter(Boolean).join(" · ");

  const stat = (text: string, bg: string, fg: string) =>
    `<span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:13px;line-height:20px;font-weight:700;background:${bg};color:${fg};margin:0 8px 8px 0;">${esc(text)}</span>`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${esc(subject)}</title>
  <style>
    @media (max-width: 620px) {
      .container { width: 100% !important; border-radius: 0 !important; }
      .px { padding-left: 20px !important; padding-right: 20px !important; }
      .h1 { font-size: 22px !important; line-height: 28px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .bg-page { background: #080818 !important; }
      .bg-card { background: #0f0f26 !important; border-color: #24244a !important; }
      .t-main { color: #f1f1f8 !important; }
      .t-muted { color: #a0a0be !important; }
      .bd { border-top-color: #24244a !important; border-right-color: #24244a !important; border-bottom-color: #24244a !important; }
      .bd-line { border-color: #24244a !important; }
      .btn-primary { background: #00c800 !important; color: #031003 !important; }
      .btn-secondary { background: transparent !important; color: #f1f1f8 !important; border-color: #3a3a66 !important; }
    }
  </style>
</head>
<body class="bg-page" style="margin:0;padding:0;background:${BRAND.page};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}${"&zwnj;&nbsp;".repeat(40)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg-page" style="background:${BRAND.page};">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="container bg-card" style="width:600px;max-width:100%;background:#ffffff;border:1px solid ${BRAND.line};border-radius:14px;overflow:hidden;">
        <tr><td class="px" bgcolor="${BRAND.navy}" style="background:${BRAND.navy};padding:22px 32px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td align="left"><img src="${esc(base)}/logos/logo-devias-email.png" width="120" alt="Devias" style="display:block;border:0;height:auto;color:#ffffff;font-size:20px;font-weight:700;"></td>
            <td align="right" style="font-size:12px;line-height:18px;letter-spacing:.08em;text-transform:uppercase;color:#b9bce6;">Vencimientos</td>
          </tr></table>
        </td></tr>
        <tr><td height="4" bgcolor="${BRAND.green}" style="background:${BRAND.green};font-size:0;line-height:0;height:4px;">&nbsp;</td></tr>
        ${
          input.test
            ? `<tr><td class="px" style="padding:12px 32px;background:#fef0c7;color:#7a2e0e;font-size:13px;line-height:20px;"><strong>Esto es una prueba.</strong> Muestra cómo se ve el aviso con los vencimientos actuales; no se registró como enviado.</td></tr>`
            : ""
        }
        <tr><td class="px" style="padding:30px 32px 8px;">
          <h1 class="h1 t-main" style="margin:0 0 10px;font-size:25px;line-height:32px;font-weight:700;color:${BRAND.ink};">${esc(title)}</h1>
          <p class="t-main" style="margin:0 0 16px;font-size:15px;line-height:24px;color:${BRAND.ink};">${firstName ? `Hola ${esc(firstName)}, ` : "Hola, "}revisá lo siguiente y renová a tiempo para evitar interrupciones.</p>
          <div>
            ${overdue.length ? stat(plural(overdue.length, "vencido", "vencidos"), STATE.overdue.pillBg, STATE.overdue.pillFg) : ""}
            ${soon.length ? stat(`${soon.length} por vencer`, STATE.due_soon.pillBg, STATE.due_soon.pillFg) : ""}
          </div>
        </td></tr>
        ${sectionHtml("overdue", overdue, input)}
        ${sectionHtml("due_soon", soon, input)}
        <tr><td class="px" style="padding:18px 32px 30px;">
          <div class="bd-line" style="border-top:1px solid ${BRAND.line};padding-top:18px;">
            <p class="t-muted" style="margin:0 0 8px;font-size:12px;line-height:18px;color:${BRAND.muted};">Recibís este aviso porque figurás como destinatario de los avisos de vencimientos de Devias. Solo mandamos un mail cuando hay algo para avisar.</p>
            ${
              input.fallback
                ? `<p class="t-muted" style="margin:0 0 8px;font-size:12px;line-height:18px;color:${BRAND.muted};"><strong>Ojo:</strong> estos vencimientos no tienen destinatarios asignados, por eso el aviso llegó al contacto de respaldo. Asigná a alguien desde el panel.</p>`
                : ""
            }
            ${input.isMember ? `<p class="t-muted" style="margin:0;font-size:12px;line-height:18px;color:${BRAND.muted};"><a href="${esc(base)}/internal/renewals/alerts" style="color:${BRAND.navy};">Administrar avisos</a> &middot; <a href="${esc(base)}/internal/renewals" style="color:${BRAND.navy};">Ver todos los vencimientos</a></p>` : ""}
          </div>
        </td></tr>
      </table>
      <p class="t-muted" style="margin:14px 0 0;font-size:12px;line-height:18px;color:${BRAND.muted};">Devias &middot; devias.ar</p>
    </td></tr>
  </table>
</body>
</html>`;

  // Plain-text alternative (also what some clients and spam filters look at).
  const line = (i: DigestItem) =>
    [
      `- ${i.name} (${[i.categoryLabel, i.clientName, i.provider].filter(Boolean).join(" · ")})`,
      `  Vence el ${longDay(i.dueOn)} — ${pill(i)}`,
      i.renewalUrl && /^https?:\/\//i.test(i.renewalUrl) ? `  Renovar: ${i.renewalUrl}` : null,
      input.isMember ? `  Panel: ${base}/internal/renewals/${i.id}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  const text = [
    input.test ? "*** PRUEBA: no se registró como enviado ***\n" : "",
    title.toUpperCase(),
    "",
    `${firstName ? `Hola ${firstName}, ` : "Hola, "}revisá lo siguiente y renová a tiempo para evitar interrupciones.`,
    overdue.length ? `\nVENCIDOS (${overdue.length})\n${overdue.map(line).join("\n\n")}` : "",
    soon.length ? `\nPOR VENCER (${soon.length})\n${soon.map(line).join("\n\n")}` : "",
    "",
    "—",
    "Recibís este aviso porque figurás como destinatario de los avisos de vencimientos de Devias.",
    input.fallback ? "Estos vencimientos no tienen destinatarios asignados: el aviso llegó al contacto de respaldo." : "",
    input.isMember ? `Administrar avisos: ${base}/internal/renewals/alerts` : "",
  ]
    .filter((l) => l !== "")
    .join("\n");

  return { subject, html, text };
}
