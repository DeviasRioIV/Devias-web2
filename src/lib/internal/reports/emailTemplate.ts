// The email a client receives with their report: HTML (inline styles, table layout)
// plus a plain-text version. Rendered from a snapshot, so the same code draws what is
// sent and what the history shows afterwards.
//
// It is meant to look like the report sheet in the editor (client logo left, Devias
// logo right, a bar in the client's colour, sections with a rule, dates on the right).
// If you change one, change the other: `.report-paper` in src/styles/internal.css and
// the <article> in pages/es/internal/reports/[id].astro. The sheet is always white, so
// the email is too, and it asks mail apps not to recolour it ("light only").
//
// The client's logo lives in a private bucket, so in the real email it travels as an
// inline attachment (`cid:`); in the history page it is a signed URL.
//
// Charts sit in the same places as in the sheet (charts/layout.ts decides, for both). Each one
// is a PNG: an inline attachment (`cid:`) in the real mail, a data: URL in the preview.
//
// Standalone on purpose (no imports beyond types and layout.ts): see scripts/test-reports.mjs.
import { placeCharts, subsectionAnchor } from "./charts/layout.ts";
import type { ReportSnapshot, SnapshotChart, SnapshotImage } from "./snapshot";

/** Charts and pictures are "blocks" of one common order (see charts/layout.ts). */
type Block = (SnapshotChart & { kind: "chart" }) | (SnapshotImage & { kind: "image" });

export type LogoRef = { kind: "cid"; cid: string } | { kind: "url"; url: string } | null;
/** How a chart's picture reaches the mail. A chart with no entry is left out. */
export type ChartRef = { kind: "cid"; cid: string } | { kind: "data"; url: string };

export type ReportEmailOptions = {
  /** Site origin, no trailing slash (for the Devias logo). */
  baseUrl: string;
  logo: LogoRef;
  /** A test goes to the sender only: banner + subject prefix. */
  test?: boolean;
  /** Picture of each chart of the snapshot, by chart id. */
  charts?: Map<string, ChartRef>;
  /** Same for each picture of the snapshot, by image id. */
  images?: Map<string, ChartRef>;
};

const INK = "#10243b";
const MUTED = "#5b6b80";
const LINE = "#e2e8f3";
const NAVY = "#00006c";
const PAGE = "#f3f6fb";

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

/** The accent mixed with white, for the thin rule under a section title (as the sheet does). */
const tint = (hex: string, share = 0.35) => {
  const channel = (i: number) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * share + 255 * (1 - share));
  return `#${[0, 1, 2].map((i) => channel(i).toString(16).padStart(2, "0")).join("")}`;
};

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "2026-12-23" -> "23 dic 2026"; anything unexpected gives "". */
const shortDate = (day: string | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? "");
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
};

/** Only a PNG/JPEG we produced ourselves may be a data: URL. */
const safeDataUrl = (value: string) => (/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : "");

/** Only http(s) URLs may become an <img src>. */
const safeUrl = (value: string) => (/^https?:\/\//i.test(value) && URL.canParse(value) ? esc(value) : "");

export const reportSubject = (s: ReportSnapshot, test = false) => `${test ? "[PRUEBA] " : ""}${s.title} – ${s.periodLabel}`;

export function renderReportEmail(s: ReportSnapshot, opts: ReportEmailOptions): { subject: string; html: string; text: string } {
  const accent = safeColor(s.client.brandColor);
  const base = opts.baseUrl.replace(/\/$/, "");
  const subject = reportSubject(s, opts.test);

  const logoSrc = opts.logo ? (opts.logo.kind === "cid" ? `cid:${esc(opts.logo.cid)}` : safeUrl(opts.logo.url)) : "";
  const clientCell = logoSrc
    ? `<img src="${logoSrc}" alt="${esc(s.client.name)}" style="display:block;border:0;height:auto;width:auto;max-height:56px;max-width:220px;">`
    : `<span style="font-size:18px;line-height:24px;font-weight:700;color:${INK};">${esc(s.client.name)}</span>`;

  const rule = tint(accent);

  const refSrc = (ref: ChartRef | undefined) => (!ref ? "" : ref.kind === "cid" ? `cid:${esc(ref.cid)}` : safeDataUrl(ref.url));
  const blockHtml = (block: Block) => {
    if (block.kind === "chart") {
      const src = refSrc(opts.charts?.get(block.id));
      if (!src) return "";
      return `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px 0 0;">
              <div style="font-size:16px;line-height:24px;font-weight:600;color:${INK};">${esc(block.title)}</div>
              <img src="${src}" alt="${esc(block.title)}" width="536" style="display:block;border:1px solid ${LINE};border-radius:6px;width:100%;max-width:536px;height:auto;margin-top:8px;">
              ${block.note ? `<div style="margin-top:6px;font-size:12px;line-height:18px;color:${MUTED};">${multiline(block.note)}</div>` : ""}
            </td></tr></table>`;
    }
    const src = refSrc(opts.images?.get(block.id));
    if (!src) return "";
    const width = Math.min(536, Math.max(1, Math.round(block.width)));
    return `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px 0 0;">
              <img src="${src}" alt="${esc(block.alt || block.caption || "Imagen")}" width="${width}" style="display:block;border:1px solid ${LINE};border-radius:6px;width:${width}px;max-width:100%;height:auto;">
              ${block.caption ? `<div style="margin-top:6px;font-size:12px;line-height:18px;color:${MUTED};">${multiline(block.caption)}</div>` : ""}
            </td></tr></table>`;
  };
  const chartsHtml = (list: Block[] | undefined) => (list ?? []).map(blockHtml).join("");
  const blocks: Block[] = [
    ...(s.charts ?? []).map((c) => ({ ...c, kind: "chart" as const })),
    ...(s.images ?? []).map((i) => ({ ...i, kind: "image" as const })),
  ];
  const placement = placeCharts(
    s.sections.map((sec) => ({ name: sec.name, itemIds: sec.items.map((i) => i.id ?? ""), subsections: [...new Set(sec.items.flatMap((i) => (i.subsection ? [i.subsection] : [])))] })),
    blocks,
  );

  const sectionsHtml = s.sections
    .map(
      (section) => `${
        placement.beforeSection.get(section.name === null ? "section-other" : `section:${section.name}`)
          ? `<tr><td>${chartsHtml(placement.beforeSection.get(section.name === null ? "section-other" : `section:${section.name}`))}</td></tr>`
          : ""
      }
          <tr><td style="padding:32px 0 0;">
            <div style="border-bottom:1px solid ${rule};padding-bottom:4px;">
              <span style="font-size:14px;line-height:20px;font-weight:700;letter-spacing:.025em;text-transform:uppercase;color:${accent};">${esc(section.label)}</span>
            </div>
          </td></tr>
          <tr><td style="padding:16px 0 0;">
            ${section.items
              .map((item, index) => {
                const date = shortDate(item.date);
                // A subsection is a run of consecutive items with the same name: its heading (and any
                // chart/image placed before it) opens the run.
                const startsSub = Boolean(item.subsection) && item.subsection !== section.items[index - 1]?.subsection;
                const subHtml = startsSub && section.name !== null
                  ? `
            ${chartsHtml(placement.beforeSubsection.get(subsectionAnchor(section.name, item.subsection as string)))}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:${index === 0 ? 0 : 28}px 0 0;font-size:15px;line-height:22px;font-weight:700;color:${accent};">${esc(item.subsection as string)}</td></tr></table>`
                  : "";
                return `${subHtml}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:${startsSub ? 8 : index === 0 ? 0 : 20}px 0 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="font-size:16px;line-height:24px;font-weight:600;color:${INK};">${esc(item.title)}</td>
                ${date ? `<td align="right" valign="bottom" style="padding-left:12px;white-space:nowrap;font-size:12px;line-height:20px;color:${MUTED};">${esc(date)}</td>` : ""}
              </tr></table>
              ${item.body ? `<div style="margin-top:4px;font-size:16px;line-height:24px;color:${INK};">${multiline(item.body)}</div>` : ""}
              ${item.id ? chartsHtml(placement.afterItem.get(item.id)) : ""}
            </td></tr></table>`;
              })
              .join("")}
          </td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light">
  <title>${esc(subject)}</title>
  <style>
    :root { color-scheme: light only; supported-color-schemes: light; }
    @media (max-width: 620px) {
      .container { width: 100% !important; border-radius: 0 !important; }
      .px { padding-left: 20px !important; padding-right: 20px !important; }
      .h1 { font-size: 22px !important; line-height: 28px !important; }
    }
  </style>
</head>
<body bgcolor="${PAGE}" style="margin:0;padding:0;background:${PAGE};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(s.title)} – ${esc(s.periodLabel)}${"&zwnj;&nbsp;".repeat(30)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE};">
    <tr><td align="center" style="padding:24px 12px;">
      ${
        opts.test
          ? `<table role="presentation" width="600" cellpadding="0" cellspacing="0" class="container" style="width:600px;max-width:100%;margin-bottom:12px;"><tr><td style="padding:12px 16px;background:#fef0c7;color:#7a2e0e;font-size:13px;line-height:20px;border-radius:8px;"><strong>Esto es una prueba.</strong> Así le va a llegar el reporte al cliente. No se registró como enviado.</td></tr></table>`
          : ""
      }
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" class="container" style="width:600px;max-width:100%;background:#ffffff;border:1px solid ${LINE};border-radius:12px;">
        <tr><td class="px" style="padding:32px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td align="left" valign="middle">${clientCell}</td>
              <td align="right" valign="middle"><img src="${esc(base)}/logos/logo-devias-email-color.png" width="89" height="32" alt="Devias" style="display:block;border:0;width:89px;height:32px;"></td>
            </tr>
            <tr><td colspan="2" style="padding-top:16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="4" bgcolor="${accent}" style="height:4px;line-height:4px;font-size:0;background:${accent};border-radius:4px;">&nbsp;</td></tr></table></td></tr>
          </table>
          <h1 class="h1" style="margin:24px 0 0;font-size:24px;line-height:32px;font-weight:700;color:${INK};">${esc(s.title)}</h1>
          <p style="margin:0;font-size:16px;line-height:24px;color:${MUTED};">${esc(s.periodLabel)}</p>
          ${s.greeting ? `<p style="margin:24px 0 0;font-size:16px;line-height:24px;color:${INK};">${esc(s.greeting)}</p>` : ""}
          ${s.intro ? `<p style="margin:12px 0 0;font-size:16px;line-height:24px;color:${INK};">${multiline(s.intro)}</p>` : ""}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${placement.start.length > 0 ? `<tr><td>${chartsHtml(placement.start)}</td></tr>` : ""}${sectionsHtml}
            ${placement.end.length > 0 ? `<tr><td>${chartsHtml(placement.end)}</td></tr>` : ""}
          </table>
          ${s.closing ? `<p style="margin:32px 0 0;font-size:16px;line-height:24px;color:${INK};">${multiline(s.closing)}</p>` : ""}
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;line-height:18px;color:${MUTED};">Enviado por Devias &middot; devias.ar</p>
    </td></tr>
  </table>
</body>
</html>`;

  // Plain-text version: a chart becomes its title and its numbers, in the same place.
  const fmt = (n: number) => String(n).replace(".", ",");
  const chartText = (block: Block): string[] => {
    if (block.kind === "image") return [`[Imagen] ${block.caption || block.alt || ""}`.trimEnd()];
    const chart = block;
    const multi = chart.series.length > 1;
    return [
      `[Gráfico] ${chart.title}`,
      ...chart.labels.map((label, i) => `- ${label}: ${chart.series.map((x) => `${multi ? `${x.name} ` : ""}${fmt(x.values[i])}`).join(" · ")}`),
      ...(chart.note ? [chart.note] : []),
    ];
  };
  const chartsText = (list: Block[] | undefined) => (list ?? []).flatMap((c) => ["", ...chartText(c)]);

  const text = [
    opts.test ? "*** PRUEBA: no se registró como enviado ***\n" : "",
    s.title.toUpperCase(),
    s.periodLabel,
    "",
    s.greeting,
    s.intro,
    ...chartsText(placement.start),
    ...s.sections.flatMap((section) => [
      ...chartsText(placement.beforeSection.get(section.name === null ? "section-other" : `section:${section.name}`)),
      "",
      section.label.toUpperCase(),
      ...section.items.flatMap((item, index) => [
        ...(item.subsection && item.subsection !== section.items[index - 1]?.subsection && section.name !== null
          ? [...chartsText(placement.beforeSubsection.get(subsectionAnchor(section.name, item.subsection))), "", `${item.subsection}`]
          : []),
        `${item.title}:`,
        item.body,
        ...(item.id ? chartsText(placement.afterItem.get(item.id)) : []),
      ]),
    ]),
    ...chartsText(placement.end),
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
