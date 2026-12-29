// Checks for src/lib/internal/reports/charts/*. Run: node scripts/test-charts.mjs [outDir]
// With an outDir it also writes a sample PNG of each type there (to look at them).
import fs from "node:fs";
import path from "node:path";
import { CHART_LIMITS, chartSpecSchema } from "../src/lib/internal/reports/charts/spec.ts";
import { chartPng } from "../src/lib/internal/reports/charts/png.ts";
import { parseChartForm, parseNumber, valuesFromSpec } from "../src/lib/internal/reports/charts/chartForm.ts";
import { isValidAnchor, parseLayout, placeCharts } from "../src/lib/internal/reports/charts/layout.ts";
import { renderReportEmail } from "../src/lib/internal/reports/emailTemplate.ts";
import { buildSnapshot } from "../src/lib/internal/reports/snapshot.ts";
import { snapshotChartPngs } from "../src/lib/internal/reports/charts/mailCharts.ts";
import { niceScale } from "../src/lib/internal/reports/charts/svg.ts";

let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n       got      ${JSON.stringify(actual)}\n       expected ${JSON.stringify(expected)}`}`);
};
const msg = (spec) => { const r = chartSpecSchema.safeParse(spec); return r.success ? null : r.error.issues[0].message; };
const base = { type: "bar", title: "Tickets", note: "", labels: ["Ene", "Feb", "Mar"], series: [{ name: "", values: [3, 5, 2] }] };

check("válido: barras", msg(base), null);
check("válido: línea con 2 series con nombre", msg({ ...base, type: "line", series: [{ name: "A", values: [1, 2, 3] }, { name: "B", values: [3, 2, 1] }] }), null);
check("válido: torta", msg({ ...base, type: "pie" }), null);
check("sin título", msg({ ...base, title: "  " }), "El gráfico necesita un título.");
check("límite de datos", msg({ ...base, labels: Array(CHART_LIMITS.maxPoints + 1).fill("x"), series: [{ name: "", values: Array(CHART_LIMITS.maxPoints + 1).fill(1) }] }), `Máximo ${CHART_LIMITS.maxPoints} datos por gráfico.`);
check("límite de series", msg({ ...base, series: Array(CHART_LIMITS.maxSeries + 1).fill({ name: "s", values: [1, 2, 3] }) }), `Máximo ${CHART_LIMITS.maxSeries} series por gráfico.`);
check("valores de menos", msg({ ...base, series: [{ name: "", values: [1, 2] }] }), "La serie 1 tiene 2 valores y hay 3 etiquetas.");
check("valor que no es número", msg({ ...base, series: [{ name: "", values: [1, "x", 3] }] }), "Todos los valores tienen que ser números.");
check("etiqueta vacía", msg({ ...base, labels: ["a", "", "c"] }), "Hay una etiqueta vacía.");
check("varias series necesitan nombre", msg({ ...base, series: [{ name: "A", values: [1, 2, 3] }, { name: "", values: [1, 2, 3] }] }), "Poné un nombre a la serie 2: se usa en la leyenda.");
check("torta con 2 series", msg({ ...base, type: "pie", series: [{ name: "A", values: [1, 2, 3] }, { name: "B", values: [1, 2, 3] }] }), "La torta lleva una sola serie.");
check("torta con negativos", msg({ ...base, type: "pie", series: [{ name: "", values: [1, -2, 3] }] }), "La torta no admite valores negativos.");
check("torta en cero", msg({ ...base, type: "pie", series: [{ name: "", values: [0, 0, 0] }] }), "La torta necesita al menos un valor mayor que cero.");
check("escala: 0..47", niceScale(0, 47), { lo: 0, hi: 50, step: 10 });
check("escala: con negativos", niceScale(-3, 8), { lo: -5, hi: 10, step: 2.5 });
check("escala: todo cero", niceScale(0, 0).hi > 0, true);

// ---- the form -> a spec
const fd = (pairs) => { const f = new FormData(); for (const [k, v] of pairs) f.append(k, v); return f; };
const err = (r) => (r.success ? null : r.error);
check("número: coma decimal", parseNumber("2,5"), 2.5);
check("número: miles con punto y coma decimal", parseNumber("1.234,5"), 1234.5);
check("número: punto + 3 dígitos son miles", parseNumber("1.500"), 1500);
check("número: punto decimal", parseNumber("2.5"), 2.5);
check("número: negativo", parseNumber("-3,5"), -3.5);
check("número: texto no vale", parseNumber("abc"), null);
check("número: vacío no vale", parseNumber("  "), null);

const good = parseChartForm(fd([["type", "bar"], ["title", "T"], ["note", ""], ["label", "Ene"], ["label", "Feb"], ["label", ""], ["series_name", ""], ["values_0", "3,5"], ["values_0", "4"], ["values_0", ""]]));
check("formulario: la fila vacía del final se ignora", good.success && [good.spec.labels, good.spec.series[0].values], [["Ene", "Feb"], [3.5, 4]]);
check("formulario: dos series", parseChartForm(fd([["type", "line"], ["title", "T"], ["label", "a"], ["label", "b"], ["series_name", "X"], ["series_name", "Y"], ["values_0", "1"], ["values_0", "2"], ["values_1", "3"], ["values_1", "4"]])).success, true);
check("formulario: valor que falta", err(parseChartForm(fd([["type", "bar"], ["title", "T"], ["label", "Ene"], ["label", "Feb"], ["series_name", ""], ["values_0", "3"], ["values_0", ""]]))), "Falta el valor de «Feb».");
check("formulario: valor que no es número", err(parseChartForm(fd([["type", "bar"], ["title", "T"], ["label", "Ene"], ["series_name", ""], ["values_0", "mucho"]]))), "El valor «mucho» de «Ene» no es un número.");
check("formulario: valor malo en la 2.ª serie", err(parseChartForm(fd([["type", "bar"], ["title", "T"], ["label", "Ene"], ["series_name", "A"], ["series_name", "B"], ["values_0", "1"], ["values_1", "x"]]))), "El valor «x» de «Ene» de «B» no es un número.");
check("formulario: sin datos", err(parseChartForm(fd([["type", "bar"], ["title", "T"], ["label", ""], ["series_name", ""], ["values_0", ""]]))), "Cargá al menos un dato.");
check("formulario: tipo inválido", err(parseChartForm(fd([["type", "donut"], ["title", "T"]]))), "Elegí el tipo de gráfico.");
check("formulario: demasiados datos", err(parseChartForm(fd([["type", "bar"], ["title", "T"], ["series_name", ""], ...Array.from({ length: 13 }, (_, i) => [["label", `l${i}`], ["values_0", "1"]]).flat()]))), `Máximo ${CHART_LIMITS.maxPoints} datos por gráfico.`);
check("formulario: ida y vuelta de los decimales", valuesFromSpec(good.spec).series[0].values, ["3,5", "4"]);

// ---- where the charts sit
const I = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const secs = [{ name: "Área A", itemIds: [I(1), I(2)] }, { name: null, itemIds: [I(3)] }];
const ch = (id, anchor, sort = 0) => ({ id, anchor, sort });
const ids = (l) => l.map((c) => c.id);
const pl = placeCharts(secs, [ch("a", "start"), ch("b", "section:Área A"), ch("c", `item:${I(2)}`, 2), ch("d", `item:${I(2)}`, 1), ch("e", "section-other"), ch("f", "end"), ch("g", `item:${I(9)}`), ch("h", "section:Borrada"), ch("i", "basura")]);
check("lugar: al inicio", ids(pl.start), ["a"]);
check("lugar: antes de una sección", [ids(pl.beforeSection.get("section:Área A")), ids(pl.beforeSection.get("section-other"))], [["b"], ["e"]]);
check("lugar: después de una novedad, en el orden de «sort»", ids(pl.afterItem.get(I(2))), ["d", "c"]);
check("lugar: al final, y lo que perdió su lugar (novedad/sección que ya no están, ancla rara) también", ids(pl.end), ["f", "g", "h", "i"]);
check("ancla válida: start/end/sección/novedad", [isValidAnchor("start"), isValidAnchor("end"), isValidAnchor("section:X"), isValidAnchor("section-other"), isValidAnchor(`item:${I(1)}`)], [true, true, true, true, true]);
check("ancla inválida", [isValidAnchor("item:123"), isValidAnchor("section:"), isValidAnchor("x"), isValidAnchor("")], [false, false, false, false]);
const known = new Set(["a", "b"]);
check("layout: válido", parseLayout(JSON.stringify([{ anchor: "start", ids: ["a"] }, { anchor: "end", ids: ["b"] }]), known).ok, true);
check("layout: un gráfico repetido", parseLayout(JSON.stringify([{ anchor: "start", ids: ["a"] }, { anchor: "end", ids: ["a"] }]), known).ok, false);
check("layout: un gráfico que no es del reporte", parseLayout(JSON.stringify([{ anchor: "start", ids: ["zzz"] }]), known).ok, false);
check("layout: ancla inválida", parseLayout(JSON.stringify([{ anchor: "item:1", ids: ["a"] }]), known).ok, false);
check("layout: no es JSON", parseLayout("{", known).ok, false);

// ---- the email
const mk = (charts) => buildSnapshot({
  title: "Reporte", periodLabel: "dic 2026", periodStart: "2026-12-01", periodEnd: "2026-12-31", greeting: "", intro: "", closing: "",
  client: { id: "c", name: "ACME", brandColor: "#112233" },
  groups: [
    { name: "Área A", label: "Área A", items: [{ id: I(1), title: "UNO", body: "b1", item_date: "2026-12-01" }, { id: I(2), title: "DOS", body: "b2", item_date: "2026-12-02" }] },
    { name: null, label: "Otras novedades", items: [{ id: I(3), title: "TRES", body: "b3", item_date: "2026-12-03" }] },
  ],
  charts,
});
const mc = (id, title, anchor, sort = 0) => ({ id, type: "bar", title, note: id === "g1" ? "una nota" : "", labels: ["a", "b"], series: [{ name: "", values: [1, 2.5] }], anchor, sort });
const withCharts = mk([mc("g1", "G-INICIO", "start"), mc("g2", "G-SECCION", "section-other"), mc("g3", "G-DESPUES-DOS", `item:${I(2)}`), mc("g4", "G-FINAL", "end"), mc("g5", "G-HUERFANO", "item:00000000-0000-4000-8000-000000000099")]);
const refs = new Map(["g1", "g2", "g3", "g4", "g5"].map((id, n) => [id, { kind: "cid", cid: `chart-${n + 1}` }]));
const mail = renderReportEmail(withCharts, { baseUrl: "https://x.test", logo: null, charts: refs });
const at = (needle) => mail.html.indexOf(needle);
check("mail: orden de los gráficos entre los bloques", [at("G-INICIO") < at("Área A"), at(">DOS<") < at("G-DESPUES-DOS"), at("G-DESPUES-DOS") < at(">TRES<"), at("G-SECCION") < at("Otras novedades"), at(">TRES<") < at("G-FINAL"), at("G-FINAL") < at("G-HUERFANO")], [true, true, true, true, true, true]);
check("mail: las imágenes van por cid y con texto alternativo", [mail.html.includes('src="cid:chart-1"'), mail.html.includes('alt="G-INICIO"')], [true, true]);
check("mail: la nota del gráfico", mail.html.includes("una nota"), true);
check("mail (texto): título y números en su lugar", [mail.text.includes("[Gráfico] G-FINAL"), mail.text.includes("- b: 2,5"), mail.text.indexOf("DOS:") < mail.text.indexOf("[Gráfico] G-DESPUES-DOS")], [true, true, true]);
const noRefs = renderReportEmail(withCharts, { baseUrl: "https://x.test", logo: null });
check("mail: sin imagen para un gráfico, ese gráfico no sale (el mail sí)", [noRefs.html.includes("G-INICIO"), noRefs.html.includes(">UNO<")], [false, true]);
const dataMail = renderReportEmail(withCharts, { baseUrl: "https://x.test", logo: null, charts: new Map([["g1", { kind: "data", url: "data:image/png;base64,AAAA" }], ["g2", { kind: "data", url: "javascript:alert(1)" }]]) });
check("mail: data: solo PNG; otra cosa se descarta", [dataMail.html.includes('src="data:image/png;base64,AAAA"'), dataMail.html.includes("javascript:"), dataMail.html.includes("G-SECCION")], [true, false, false]);
const old = renderReportEmail(mk([]), { baseUrl: "https://x.test", logo: null });
const oldNoIds = JSON.parse(JSON.stringify(mk([])));
for (const sec of oldNoIds.sections) for (const it of sec.items) delete it.id;
check("mail: un snapshot sin gráficos (o viejo, sin ids) sale igual", renderReportEmail(oldNoIds, { baseUrl: "https://x.test", logo: null }).html, old.html);
check("snapshot: sin gráficos no agrega el campo", "charts" in mk([]), false);
const pngs = await snapshotChartPngs(withCharts);
check("PNGs del snapshot: uno por gráfico, y válidos", [pngs.size, [...pngs.values()].every((b) => b.subarray(1, 4).toString() === "PNG")], [5, true]);
const broken = mk([{ ...mc("x1", "ROTO", "end"), labels: [], series: [{ name: "", values: [] }] }, mc("x2", "BIEN", "end")]);
check("PNGs: un gráfico que no se puede dibujar se omite, los demás salen", [...(await snapshotChartPngs(broken)).keys()].includes("x2"), true);

const samples = {
  bar: { type: "bar", title: "Tickets resueltos por mes", note: "", labels: ["Ago", "Sep", "Oct", "Nov", "Dic"], series: [{ name: "", values: [18, 25, 31, 22, 40] }] },
  line: { type: "line", title: "Incidentes", note: "", labels: ["Ago", "Sep", "Oct", "Nov", "Dic", "Ene"], series: [{ name: "Críticos", values: [8, 6, 7, 3, 2, 1] }, { name: "Menores", values: [20, 24, 19, 25, 16, 14] }] },
  pie: { type: "pie", title: "Horas por área", note: "", labels: ["Gestión Financiera", "Contable", "Prestaciones", "Beneficiarios", "DIPRES", "App móvil"], series: [{ name: "", values: [120, 95, 40, 55, 30, 22] }] },
  neg: { type: "bar", title: "Balance", note: "", labels: ["Q1", "Q2", "Q3"], series: [{ name: "A", values: [-5, 12, 7] }, { name: "B", values: [3, -2, 9] }] },
  one: { type: "pie", title: "Uno", note: "", labels: ["Todo"], series: [{ name: "", values: [10] }] },
  max: { type: "bar", title: "Máximo", note: "", labels: Array.from({ length: 12 }, (_, i) => `Categoría larga ${i + 1}`), series: Array.from({ length: 4 }, (_, s) => ({ name: `Serie ${s + 1}`, values: Array.from({ length: 12 }, (_, i) => ((i * 7 + s * 5) % 23) + 1) })) },
};
const out = process.argv[2];
for (const [name, spec] of Object.entries(samples)) {
  check(`muestra ${name}: datos válidos`, msg(spec), null);
  const png = await chartPng(spec);
  check(`muestra ${name}: es un PNG de 1200x640`, [png.subarray(1, 4).toString(), png.readUInt32BE(16), png.readUInt32BE(20)], ["PNG", 1200, 640]);
  const { default: sharp } = await import("sharp");
  const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let dark = 0; for (let i = 0; i < data.length; i += 3) if (data[i] < 120 && data[i + 1] < 120) dark++;
  check(`muestra ${name}: tiene contenido dibujado`, dark > 2000, true);
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, `${name}.png`), png); }
}
console.log(failures ? `\n${failures} FALLA(S)` : "\nTODO OK");
process.exit(failures ? 1 : 0);
