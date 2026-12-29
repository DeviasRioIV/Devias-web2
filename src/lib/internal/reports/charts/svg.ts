// Draws a chart as an SVG string. All text is converted to outlines with the embedded
// Roboto, so the result looks the same on any machine (see fontData.ts). Brand colours only.
import opentype from "opentype.js";
import { ROBOTO_400_B64, ROBOTO_700_B64 } from "./fontData.ts";
import { BRAND, type ChartSpec } from "./spec.ts";

export const CHART_WIDTH = 1200;
export const CHART_HEIGHT = 640;

const load = (b64: string) => {
  const b = Buffer.from(b64, "base64");
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
let fonts: { regular: opentype.Font; bold: opentype.Font } | null = null;
const getFonts = () => (fonts ??= { regular: load(ROBOTO_400_B64), bold: load(ROBOTO_700_B64) });

const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
export const formatNumber = (n: number) => nf.format(n);

type Anchor = "start" | "middle" | "end";

/** Text as an SVG <path>. Too wide for maxWidth: shortened with an ellipsis. */
function text(
  value: string,
  x: number,
  y: number,
  opts: { size: number; fill?: string; bold?: boolean; anchor?: Anchor; maxWidth?: number },
): string {
  const { regular, bold } = getFonts();
  const font = opts.bold ? bold : regular;
  let s = value;
  const width = (t: string) => font.getAdvanceWidth(t, opts.size);
  if (opts.maxWidth && width(s) > opts.maxWidth) {
    while (s.length > 1 && width(`${s}…`) > opts.maxWidth) s = s.slice(0, -1);
    s = `${s.trimEnd()}…`;
  }
  const w = width(s);
  const left = opts.anchor === "middle" ? x - w / 2 : opts.anchor === "end" ? x - w : x;
  const d = font.getPath(s, left, y, opts.size).toPathData(1);
  return `<path d="${d}" fill="${opts.fill ?? BRAND.text}"/>`;
}

/** Axis from min..max with 4-6 round steps. */
export function niceScale(min: number, max: number): { lo: number; hi: number; step: number } {
  const lo0 = Math.min(0, min);
  const hi0 = Math.max(0, max);
  if (hi0 === lo0) return { lo: 0, hi: 1, step: 0.25 };
  const raw = (hi0 - lo0) / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return { lo: Math.floor(lo0 / step) * step, hi: Math.ceil(hi0 / step) * step, step };
}

const color = (i: number) => BRAND.palette[i % BRAND.palette.length];
const f2 = (n: number) => Math.round(n * 100) / 100;

function legend(spec: ChartSpec, x: number, y: number, parts: string[]) {
  const size = 24;
  let cx = x;
  for (const [i, s] of spec.series.entries()) {
    const label = s.name || "Serie";
    const w = getFonts().regular.getAdvanceWidth(label, size);
    parts.push(`<rect x="${cx}" y="${y - 18}" width="22" height="22" rx="4" fill="${color(i)}"/>`);
    parts.push(text(label, cx + 32, y, { size, fill: BRAND.text }));
    cx += 32 + w + 36;
  }
}

function axes(spec: ChartSpec, parts: string[]) {
  const all = spec.series.flatMap((s) => s.values);
  const { lo, hi, step } = niceScale(Math.min(...all), Math.max(...all));
  const multi = spec.series.length > 1;
  const left = 110;
  const right = CHART_WIDTH - 30;
  const top = multi ? 80 : 50; // room for the value label above the tallest bar
  const bottom = CHART_HEIGHT - 90;
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  if (multi) legend(spec, left, 36, parts);
  for (let v = lo; v <= hi + step / 1000; v += step) {
    const yy = f2(y(v));
    parts.push(`<line x1="${left}" y1="${yy}" x2="${right}" y2="${yy}" stroke="${v === 0 ? "#9ca3af" : BRAND.grid}" stroke-width="${v === 0 ? 2 : 1.5}"/>`);
    parts.push(text(formatNumber(f2(v)), left - 14, yy + 8, { size: 22, fill: BRAND.muted, anchor: "end" }));
  }
  return { left, right, top, bottom, y };
}

function xLabels(spec: ChartSpec, parts: string[], g: { left: number; right: number; bottom: number }, slot: number) {
  const { regular } = getFonts();
  const fits = (t: string) => regular.getAdvanceWidth(t, 22) <= slot - 8;
  for (const [i, label] of spec.labels.entries()) {
    const cx = g.left + slot * i + slot / 2;
    let lines = [label];
    if (!fits(label)) {
      // Two lines when there is a space to break at ("Gestión Financiera"); the rest is shortened.
      const words = label.split(" ");
      let best = -1;
      for (let k = 1; k < words.length; k++) {
        const a = words.slice(0, k).join(" ");
        if (best === -1 || Math.abs(a.length - (label.length - a.length)) < Math.abs(words.slice(0, best).join(" ").length - (label.length - words.slice(0, best).join(" ").length))) best = k;
      }
      if (best > 0) lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
    }
    for (const [row, t] of lines.entries()) {
      parts.push(text(t, cx, g.bottom + 36 + row * 28, { size: 22, fill: BRAND.text, anchor: "middle", maxWidth: slot - 8 }));
    }
  }
}

function bar(spec: ChartSpec): string[] {
  const parts: string[] = [];
  const g = axes(spec, parts);
  const n = spec.labels.length;
  const k = spec.series.length;
  const slot = (g.right - g.left) / n;
  const group = slot * 0.74;
  const bw = Math.min(group / k, 90);
  const used = bw * k;
  const showValues = k === 1 && n <= 8;
  for (let i = 0; i < n; i++) {
    const x0 = g.left + slot * i + (slot - used) / 2;
    for (const [s, series] of spec.series.entries()) {
      const v = series.values[i];
      const y0 = g.y(0);
      const y1 = g.y(v);
      const x = f2(x0 + bw * s);
      parts.push(`<rect x="${x}" y="${f2(Math.min(y0, y1))}" width="${f2(bw - 4)}" height="${f2(Math.max(Math.abs(y0 - y1), 1))}" rx="4" fill="${color(s)}"/>`);
      if (showValues) {
        const above = v >= 0;
        parts.push(text(formatNumber(v), x + (bw - 4) / 2, above ? y1 - 12 : y1 + 28, { size: 22, bold: true, anchor: "middle" }));
      }
    }
  }
  xLabels(spec, parts, g, slot);
  return parts;
}

function line(spec: ChartSpec): string[] {
  const parts: string[] = [];
  const g = axes(spec, parts);
  const n = spec.labels.length;
  const slot = (g.right - g.left) / n;
  const px = (i: number) => f2(g.left + slot * i + slot / 2);
  const showValues = spec.series.length === 1 && n <= 8;
  for (const [s, series] of spec.series.entries()) {
    const pts = series.values.map((v, i) => `${px(i)},${f2(g.y(v))}`);
    if (n > 1) parts.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${color(s)}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`);
    for (const [i, v] of series.values.entries()) {
      parts.push(`<circle cx="${px(i)}" cy="${f2(g.y(v))}" r="9" fill="#fff" stroke="${color(s)}" stroke-width="5"/>`);
      if (showValues) parts.push(text(formatNumber(v), px(i), g.y(v) - 20, { size: 22, bold: true, anchor: "middle" }));
    }
  }
  xLabels(spec, parts, g, slot);
  return parts;
}

function pie(spec: ChartSpec): string[] {
  const parts: string[] = [];
  const values = spec.series[0].values;
  const total = values.reduce((a, b) => a + b, 0);
  const cx = 320;
  const cy = CHART_HEIGHT / 2;
  const r = 250;
  let angle = -Math.PI / 2;
  const slices = values.map((v, i) => ({ v, i })).filter((s) => s.v > 0);
  for (const { v, i } of slices) {
    const frac = v / total;
    const a1 = angle + frac * Math.PI * 2;
    if (slices.length === 1) {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color(i)}"/>`);
    } else {
      const p = (a: number) => `${f2(cx + r * Math.cos(a))} ${f2(cy + r * Math.sin(a))}`;
      parts.push(`<path d="M${cx} ${cy} L${p(angle)} A${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${p(a1)} Z" fill="${color(i)}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>`);
    }
    if (frac >= 0.06) {
      const mid = angle + (frac * Math.PI * 2) / 2;
      const dark = ["#00006c", "#008a00", "#4a56c7", "#374151", "#5b6bb5"].includes(color(i));
      parts.push(text(`${formatNumber(Math.round(frac * 1000) / 10)}%`, cx + r * 0.66 * Math.cos(mid), cy + r * 0.66 * Math.sin(mid) + 9, { size: 26, bold: true, fill: dark ? "#fff" : BRAND.text, anchor: "middle" }));
    }
    angle = a1;
  }
  // Legend: colour, label, value (and nothing else: the share is on the slice).
  const rowH = Math.min(52, 520 / values.length);
  const top = cy - (rowH * values.length) / 2;
  const lx = 640;
  for (const [i, label] of spec.labels.entries()) {
    const yy = top + rowH * i + rowH / 2;
    parts.push(`<rect x="${lx}" y="${f2(yy - 14)}" width="28" height="28" rx="5" fill="${color(i)}"/>`);
    parts.push(text(label, lx + 44, yy + 8, { size: 26, maxWidth: 360 }));
    parts.push(text(formatNumber(values[i]), CHART_WIDTH - 30, yy + 8, { size: 26, bold: true, anchor: "end" }));
  }
  return parts;
}

export function chartSvg(spec: ChartSpec): string {
  const body = spec.type === "pie" ? pie(spec) : spec.type === "line" ? line(spec) : bar(spec);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CHART_WIDTH}" height="${CHART_HEIGHT}" viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}"><rect width="100%" height="100%" fill="#fff"/>${body.join("")}</svg>`;
}
