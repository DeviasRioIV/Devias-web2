// The email a client receives with their report: HTML (inline styles, table layout,
// light/dark) plus a plain-text version. Rendered from a snapshot, so the same code
// draws what is sent and what the history shows afterwards.
//
// The client's logo lives in a private bucket, so in the real email it travels as an
// inline attachment (`cid:`); in the history page it is a signed URL.
//
// Standalone on purpose (no imports beyond a type): see scripts/test-reports.mjs.
import type { ReportSnapshot } from "./snapshot";

export type LogoRef = { kind: "cid"; cid: string } | { kind: "url"; url: string } | null;

export type ReportEmailOptions = {
  /** Site origin, no trailing slash (for the Devias logo). */
  baseUrl: string;
  logo: LogoRef;
  /** A test goes to the sender only: banner + subject prefix. */
  test?: boolean;
};

const INK = "#10243b";
const MUTED = "#5b6b80";
const LINE = "#e2e8f3";
const NAVY = "#00006c";
const GREEN = "#00c800";

const esc = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** Escaped text with its line breaks kept. */
const multiline = (value: string) => esc(value).replace(/\r?\n/g, "<br>");

const safeColor = (value: string | null) => (value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : NAVY);

/** Only http(s) URLs may become an <img src>. */
const safeUrl = (value: string) => (/^https?:\/\//i.test(value) && URL.canParse(value) ? esc(value) : "");

export const reportSubject = (s: ReportSnapshot, test = false) => `${test ? "[PRUEBA] " : ""}${s.title} – ${s.periodLabel}`;

export function renderReportEmail(s: ReportSnapshot, opts: ReportEmailOptions): { subject: string; html: string; text: string } {
  const accent = safeColor(s.client.brandColor);
  const base = opts.baseUrl.replace(/\/$/, "");
  const subject = reportSubject(s, opts.test);

  const logoSrc = opts.logo ? (opts.logo.kind === "cid" ? `cid:${esc(opts.logo.cid)}` : safeUrl(opts.logo.url)) : "";
  const clientCell = logoSrc
    ? `<img src="${logoSrc}" alt="${esc(s.client.name)}" height="48" style="display:block;border:0;height:48px;width:auto;max-width:220px;">`
    : `<span class="t-main" style="font-size:18px;font-weight:700;color:${INK};">${esc(s.client.name)}</span>`;

  const sectionsHtml = s.sections
    .map(
      (section) => `
        <tr><td class="px" style="padding:26px 32px 0;">
          <div style="border-bottom:2px solid ${accent};padding-bottom:6px;margin:0 0 14px;">
            <span style="font-size:13px;line-height:20px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${accent};" class="t-accent">${esc(section.label)}</span>
          </div>
          ${section.items
            .map(
              (item) => `
          <div style="margin:0 0 18px;">
            <div class="t-main" style="font-size:16px;line-height:24px;font-weight:700;color:${INK};">${esc(item.title)}</div>
            ${item.body ? `<div class="t-main" style="font-size:15px;line-height:23px;color:${INK};margin-top:2px;">${multiline(item.body)}</div>` : ""}
          </div>`,
            )
            .join("")}
        </td></tr>`,
    )
    .join("");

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
      .t-accent { color: #7ddf7d !important; }
      .logo-box { background: #ffffff !important; border-radius: 8px; padding: 6px 10px; }
      .logo-box .t-main { color: #10243b !important; }
    }
  </style>
</head>
<body class="bg-page" style="margin:0;padding:0;background:#f3f6fb;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(s.title)} – ${esc(s.periodLabel)}${"&zwnj;&nbsp;".repeat(30)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg-page" style="background:#f3f6fb;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="container bg-card" style="width:600px;max-width:100%;background:#ffffff;border:1px solid ${LINE};border-radius:14px;overflow:hidden;">
        <tr><td class="px" bgcolor="${NAVY}" style="background:${NAVY};padding:22px 32px;">
          <img src="${esc(base)}/logos/logo-devias-email.png" width="120" alt="Devias" style="display:block;border:0;height:auto;color:#ffffff;font-size:20px;font-weight:700;">
        </td></tr>
        <tr><td height="4" bgcolor="${GREEN}" style="background:${GREEN};font-size:0;line-height:0;height:4px;">&nbsp;</td></tr>
        ${
          opts.test
            ? `<tr><td class="px" style="padding:12px 32px;background:#fef0c7;color:#7a2e0e;font-size:13px;line-height:20px;"><strong>Esto es una prueba.</strong> Así le va a llegar el reporte al cliente. No se registró como enviado.</td></tr>`
            : ""
        }
        <tr><td class="px" style="padding:28px 32px 0;">
          <div class="logo-box" style="display:inline-block;">${clientCell}</div>
          <h1 class="h1 t-main" style="margin:20px 0 4px;font-size:26px;line-height:32px;font-weight:700;color:${INK};">${esc(s.title)}</h1>
          <p class="t-muted" style="margin:0;font-size:15px;line-height:22px;color:${MUTED};">${esc(s.periodLabel)}</p>
          ${s.greeting ? `<p class="t-main" style="margin:24px 0 0;font-size:15px;line-height:24px;color:${INK};">${esc(s.greeting)}</p>` : ""}
          ${s.intro ? `<p class="t-main" style="margin:12px 0 0;font-size:15px;line-height:24px;color:${INK};">${multiline(s.intro)}</p>` : ""}
        </td></tr>
        ${sectionsHtml}
        <tr><td class="px" style="padding:12px 32px 30px;">
          ${s.closing ? `<p class="t-main" style="margin:14px 0 0;font-size:15px;line-height:24px;color:${INK};">${multiline(s.closing)}</p>` : ""}
          <div style="border-top:1px solid ${LINE};margin-top:26px;padding-top:16px;" class="t-muted">
            <p class="t-muted" style="margin:0;font-size:12px;line-height:18px;color:${MUTED};">Enviado por Devias &middot; devias.ar</p>
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    opts.test ? "*** PRUEBA: no se registró como enviado ***\n" : "",
    s.title.toUpperCase(),
    s.periodLabel,
    "",
    s.greeting,
    s.intro,
    ...s.sections.flatMap((section) => [
      "",
      section.label.toUpperCase(),
      ...section.items.flatMap((item) => [`${item.title}:`, item.body]),
    ]),
    "",
    s.closing,
    "",
    "—",
    "Enviado por Devias · devias.ar",
  ]
    .filter((line, i, all) => !(line === "" && all[i - 1] === ""))
    .filter((line) => line !== undefined)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { subject, html, text };
}
