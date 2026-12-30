// Checks for src/lib/internal/reports/{dates,parseText,group}.ts. No test runner
// in this repo:   node scripts/test-reports.mjs      (exit code 1 if anything fails)
import { addDays, defaultReportTitle, isValidDay, periodLabel, presetRange, todayAR } from "../src/lib/internal/reports/dates.ts";
import { subsectionAnchor, placeCharts, isValidAnchor, renameAnchor, sectionAnchor } from "../src/lib/internal/reports/charts/layout.ts";
import { renderReportEmail } from "../src/lib/internal/reports/emailTemplate.ts";
import { buildSnapshot } from "../src/lib/internal/reports/snapshot.ts";
import { groupBySection } from "../src/lib/internal/reports/group.ts";
import { headingName, parseReportText, takeDate } from "../src/lib/internal/reports/parseText.ts";

let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok ? "" : `\n       got      ${JSON.stringify(actual)}\n       expected ${JSON.stringify(expected)}`}`);
};

// ---------------------------------------------------------------- dates
check("hoy en Argentina a las 01:00 UTC todavía es el día anterior", todayAR(new Date("2026-12-23T01:00:00Z")), "2026-12-22");
check("hoy en Argentina a las 03:00 UTC ya es el día nuevo", todayAR(new Date("2026-12-23T03:00:00Z")), "2026-12-23");
check("fecha válida", isValidDay("2026-02-28"), true);
check("30 de febrero no existe", isValidDay("2026-02-30"), false);
check("año bisiesto", isValidDay("2028-02-29"), true);
check("formato inválido", isValidDay("2026-2-3"), false);
check("sumar días cruzando el año", addDays("2026-12-30", 3), "2027-01-02");
check("restar días cruzando el mes", addDays("2026-03-01", -1), "2026-02-28");
check("mes pasado desde diciembre", presetRange("last_month", "2026-12-22"), ["2026-11-01", "2026-11-30"]);
check("mes pasado desde enero (cruza el año)", presetRange("last_month", "2027-01-10"), ["2026-12-01", "2026-12-31"]);
check("este mes (febrero bisiesto)", presetRange("this_month", "2028-02-10"), ["2028-02-01", "2028-02-29"]);
check("últimos 30 días incluye hoy", presetRange("last_30", "2026-12-22"), ["2026-11-23", "2026-12-22"]);
check("este trimestre", presetRange("this_quarter", "2026-11-05"), ["2026-10-01", "2026-12-31"]);
check("trimestre pasado desde enero", presetRange("last_quarter", "2027-01-15"), ["2026-10-01", "2026-12-31"]);
check("este año", presetRange("this_year", "2026-06-01"), ["2026-01-01", "2026-12-31"]);
check("etiqueta: mes completo", periodLabel("2026-10-01", "2026-10-31"), "Octubre 2026");
check("etiqueta: año completo", periodLabel("2026-01-01", "2026-12-31"), "2026");
check("etiqueta: dentro de un mes", periodLabel("2026-10-01", "2026-10-15"), "1 al 15 de octubre de 2026");
check("etiqueta: cruza de mes", periodLabel("2026-10-20", "2026-11-05"), "20 de octubre al 5 de noviembre de 2026");
check("etiqueta: cruza de año", periodLabel("2026-12-20", "2027-01-05"), "20 de diciembre de 2026 al 5 de enero de 2027");
check("etiqueta: un solo día", periodLabel("2026-10-15", "2026-10-15"), "15 de octubre de 2026");
check("título: mes completo", defaultReportTitle("2026-10-01", "2026-10-31"), "Reporte mensual");
check("título: año completo", defaultReportTitle("2026-01-01", "2026-12-31"), "Reporte anual");
check("título: período libre", defaultReportTitle("2026-10-01", "2026-10-15"), "Reporte de novedades");

// ---------------------------------------------------------------- headings
check("encabezado: 'ÁREA GESTIÓN FINANCIERA'", headingName("ÁREA GESTIÓN FINANCIERA"), "Área Gestión Financiera");
check("encabezado: sigla corta queda en mayúsculas", headingName("DIPRES"), "DIPRES");
check("encabezado: palabra larga se capitaliza", headingName("MEDITEC"), "Meditec");
check("encabezado: conectores en minúscula", headingName("APLICACIÓN DE GESTIÓN"), "Aplicación de Gestión");

// ---------------------------------------------------------------- the real sample mail
const MAIL = `Buen día, estimados:
Reporte Mensual – Octubre 2026
ÁREA GESTIÓN FINANCIERA
Facturación – Cupones mensuales:
Se corrigió el proceso de facturación en la generación de cupones mensuales dentro del detalle de aportes y subsidios.
DDJJ de monotributo:
Se realizó una corrección sobre el proceso mensual de generación de DDJJ de monotributo.
ÁREA PRESTACIONES
Liquidaciones – Fecha de cierre:
Se modificó el ABM de liquidación para grabar la fecha de cierre de la misma.
Anulación / Modificación de liquidaciones:
Se modificó el proceso para revertir la fecha de cierre y la fecha de autorización del comprobante.
Reporte Planilla de Liquidación:
Se corrigió el reporte para mostrar la información correcta del cierre de la liquidación y de la autorización del comprobante.
ÁREA BENEFICIARIOS
Preexistencia Diabetes:
Se incorporó la preexistencia Diabetes en la ficha del afiliado y del familiar. Asimismo, se agregó el criterio de preexistencia Diabetes al reporte Listado Padrón.
DIPRES
Circuito de Pagos360:
Conforme a lo acordado con las áreas de Gestión Financiera y Prestaciones, se modificó el circuito de Pagos360 para contemplar la posibilidad de aplicar una tasa de interés diferente en casos de alta complejidad (montos superiores a $500.000).
Incorporación del token:
El área de Prestaciones aprobó la incorporación del token, que queda pendiente de subir al sistema DIPRES hasta que esté listo el rediseño de la APP.
APLICACIÓN MÓVIL
Rediseño de la APP:
Durante este período se aprobó el rediseño de la aplicación. Se estima que tanto el rediseño como la incorporación del token estarán listos a fin del mes de noviembre.

Quedamos a disposición y atentos ante cualquier inquietud, sugerencia o mejora que consideren necesaria implementar.`;

const mail = parseReportText(MAIL);
check("mail real: 9 ítems", mail.items.length, 9);
check("mail real: secciones en orden", [...new Set(mail.items.map((i) => i.section))],
  ["Área Gestión Financiera", "Área Prestaciones", "Área Beneficiarios", "DIPRES", "Aplicación Móvil"]);
check("mail real: ítems por sección", mail.items.map((i) => `${i.section}|${i.title}`), [
  "Área Gestión Financiera|Facturación – Cupones mensuales",
  "Área Gestión Financiera|DDJJ de monotributo",
  "Área Prestaciones|Liquidaciones – Fecha de cierre",
  "Área Prestaciones|Anulación / Modificación de liquidaciones",
  "Área Prestaciones|Reporte Planilla de Liquidación",
  "Área Beneficiarios|Preexistencia Diabetes",
  "DIPRES|Circuito de Pagos360",
  "DIPRES|Incorporación del token",
  "Aplicación Móvil|Rediseño de la APP",
]);
check("mail real: la descripción queda con su título", mail.items[0].body,
  "Se corrigió el proceso de facturación en la generación de cupones mensuales dentro del detalle de aportes y subsidios.");
check("mail real: saludo, encabezado y cierre ignorados", mail.ignored.length, 3);
check("mail real: el cierre no se pega a la última descripción", mail.items[8].body.includes("Quedamos"), false);

// ---------------------------------------------------------------- edge cases
// One-line "Title: description" (the format of a colleague's monthly summary).
const oneLine = parseReportText([
  "MEDITEC",
  "Área Gestión Financiera",
  "Resolución 1725/2025 de la SSSalud: Se adecuaron los resúmenes. La facturación de febrero ya los incluyó.",
  "Pagos360: Se habilitó la reimputación.",
  "Área Contable",
  "Importador de comprobantes, controles: Se sumaron bloqueos durante la importación.",
  "Actualización técnica",
  "Protocolos de conexión: Se renovaron las bibliotecas.",
  "DIPRES",
  "Token: Se completó el desarrollo.",
  "Aplicación móvil",
  "Actualización de la app: En julio se publicó una nueva versión.",
].join("\n"));
check("una línea: 6 novedades", (oneLine.items.length === 6), true);
check("una línea: título corto y descripción completa", (oneLine.items[0].title === "Resolución 1725/2025 de la SSSalud" && oneLine.items[0].body.startsWith("Se adecuaron") && oneLine.items[0].body.endsWith("los incluyó.")), true);
check("una línea: sección «Área Gestión Financiera»", (oneLine.items[0].section === "Área Gestión Financiera" && oneLine.items[1].section === "Área Gestión Financiera"), true);
check("una línea: «Actualización técnica» es sección", (oneLine.items[3].section === "Actualización Técnica" && oneLine.items[3].title === "Protocolos de conexión"), true);
check("una línea: «Aplicación móvil» es sección", (oneLine.items[5].section === "Aplicación Móvil"), true);
check("una línea: DIPRES queda en mayúsculas", (oneLine.items.some((i) => i.section === "DIPRES")), true);

// "Reporte de X: ..." is an item; the mail's own "Reporte de Octubre" line is still ignored.
const repItem = parseReportText("Reporte de Octubre 2026\nÁrea X\nReporte de empresas: Se incorporó el Excel.");
check("«Reporte de X: ...» es una novedad y la línea del mail se ignora", (repItem.items.length === 1 && repItem.items[0].title === "Reporte de empresas" && repItem.ignored.length === 1), true);

// Dates in brackets at the start of a line.
const dated = parseReportText([
  "ÁREA CONTABLE",
  "[18/05/2026] Registración Pagos360: Se contabilizan con su fecha de creación.",
  "[07/2026] Importador: Se sumaron bloqueos.",
  "[31/02/2026] Fecha imposible: queda en el texto.",
  "Sin fecha: Esta no trae.",
  "[03/12/2026] Con título aparte:",
  "Y su descripción abajo.",
].join("\n"));
check("fechas: dd/mm/aaaa", dated.items[0].date, "2026-05-18");
check("fechas: título sin el corchete", dated.items[0].title, "Registración Pagos360");
check("fechas: mm/aaaa toma el día 1", dated.items[1].date, "2026-07-01");
check("fechas: una fecha que no existe no se interpreta", [dated.items[2].date, dated.items[2].title.startsWith("[31/02/2026]")], [null, true]);
check("fechas: sin corchete = sin fecha", dated.items[3].date, null);
check("fechas: título aparte + descripción abajo", [dated.items[4].date, dated.items[4].title, dated.items[4].body], ["2026-12-03", "Con título aparte", "Y su descripción abajo."]);
check("takeDate: mes 13 no vale", takeDate("[13/2026] x").date, null);

const multi = parseReportText("Cambio X:\nPrimera línea.\nSegunda línea.\n\nTercera línea.");
check("descripción de varias líneas", multi.items[0].body, "Primera línea.\nSegunda línea.\nTercera línea.");

const bullets = parseReportText("- Mejora uno:\n- detalle uno\n• Mejora dos:\n* detalle dos");
check("viñetas se limpian", bullets.items.map((i) => [i.title, i.body]), [["Mejora uno", "detalle uno"], ["Mejora dos", "detalle dos"]]);

const noTitle = parseReportText("Se actualizó el servidor principal sin interrupciones.");
check("texto sin título: usa el texto como título", noTitle.items.map((i) => [i.title, i.body]), [["Se actualizó el servidor principal sin interrupciones.", ""]]);

const longNoTitle = parseReportText("Se actualizó el servidor principal y se migraron todas las bases de datos al nuevo proveedor sin cortes de servicio.");
check("texto largo sin título: se recorta", longNoTitle.items[0].title.endsWith("…") && longNoTitle.items[0].title.length <= 80, true);

const titleOnly = parseReportText("Solo título:\nOtro título:\ncon texto");
check("título sin descripción se conserva", titleOnly.items.map((i) => [i.title, i.body]), [["Solo título", ""], ["Otro título", "con texto"]]);

const noSection = parseReportText("Item suelto:\ntexto");
check("sin encabezado: sección nula", noSection.items[0].section, null);

const sentenceUpper = parseReportText("SE CORRIGIÓ EL PROCESO.\nOtro:\ntexto");
check("una oración en mayúsculas con punto NO es encabezado", sentenceUpper.items[0].section, null);

const areaColon = parseReportText("Área Soporte:\nTicket:\narreglado");
check("'Área X:' con dos puntos también es encabezado", areaColon.items.map((i) => [i.section, i.title]), [["Área Soporte", "Ticket"]]);

check("texto vacío", parseReportText("   \n\n").items.length, 0);
check("CRLF de Windows", parseReportText("ÁREA X\r\nTítulo:\r\ntexto\r\n").items.map((i) => [i.section, i.title, i.body]), [["Área X", "Título", "texto"]]);

// ---------------------------------------------------------------- grouping
const it = (id, section, position, date = "2026-10-01") => ({ id, section, position, item_date: date });
const groups = groupBySection([it("a", "Beta", 3), it("b", null, 1), it("c", "Alfa", 2), it("d", "Beta", 4), it("e", "Alfa", 0, "2026-10-05")]);
check("secciones en el orden en que se cargaron; sin sección al final",
  groups.map((g) => `${g.label}:${g.items.map((i) => i.id).join("")}`), ["Alfa:ec", "Beta:ad", "Otras novedades:b"]);
check("sin ítems", groupBySection([]), []);

// ---- subsections: a second level inside a section
const sit = (id, section, subsection, position) => ({ id, section, subsection, position, item_date: "2026-12-01", title: `T${id}`, body: `B${id}` });
const sg = groupBySection([sit("a", "Fin", "Móvil", 1), sit("b", "Fin", null, 2), sit("c", "Fin", "Web", 3), sit("d", "Fin", "Móvil", 4), sit("e", "Otra", null, 5), sit("f", null, null, 6)]);
check("subárea: primero las sin subárea, luego cada subárea (en orden de carga) con sus ítems", sg.map((g) => `${g.label}:${g.items.map((i) => i.id).join("")}`), ["Fin:bacd".replace("bacd", "bad" + "c"), "Otra:e", "Otras novedades:f"]);
check("subárea: la sección sin subáreas queda igual", groupBySection([sit("a", "X", null, 2), sit("b", "X", "", 1)]).map((g) => g.items.map((i) => i.id).join("")), ["ba"]);
const secs = [{ name: "Fin", itemIds: ["a"], subsections: ["Móvil"] }];
const pl = placeCharts(secs, [{ id: "g1", anchor: subsectionAnchor("Fin", "Móvil"), sort: 0 }, { id: "g2", anchor: subsectionAnchor("Fin", "Borrada"), sort: 1 }]);
check("gráfico antes de una subárea; si la subárea ya no existe, va al final", [pl.beforeSubsection.get(subsectionAnchor("Fin", "Móvil"))?.map((x) => x.id), pl.end.map((x) => x.id)], [["g1"], ["g2"]]);
check("ancla de subárea: válida (con tildes y espacios) e inválida", [isValidAnchor(subsectionAnchor("Área Gestión", "Aplicación Móvil")), isValidAnchor("subsection:solo"), isValidAnchor("subsection:a:b:c")], [true, false, false]);
const grp = (items) => [{ name: "Fin", label: "Fin", items }];
const mkS = (items, extra = {}) => buildSnapshot({ title: "R", periodLabel: "p", periodStart: "2026-12-01", periodEnd: "2026-12-31", greeting: "", intro: "", closing: "", client: { id: "c", name: "ACME", brandColor: "#112233" }, groups: grp(items), ...extra });
const snapSub = mkS([{ id: "1", title: "SIN", body: "", item_date: "2026-12-01" }, { id: "2", title: "UNO", body: "", item_date: "2026-12-01", subsection: "Móvil" }, { id: "3", title: "DOS", body: "", item_date: "2026-12-01", subsection: "Móvil" }, { id: "4", title: "TRES", body: "", item_date: "2026-12-01", subsection: "Web" }]);
const sm = renderReportEmail(snapSub, { baseUrl: "https://x.test", logo: null });
const cnt = (s, n) => s.split(n).length - 1;
check("mail: cada subárea tiene su subtítulo una sola vez, antes de sus ítems", [cnt(sm.html, ">Móvil<"), cnt(sm.html, ">Web<"), sm.html.indexOf(">SIN<") < sm.html.indexOf(">Móvil<"), sm.html.indexOf(">Móvil<") < sm.html.indexOf(">UNO<"), sm.html.indexOf(">DOS<") < sm.html.indexOf(">Web<")], [1, 1, true, true, true]);
check("mail (texto): la subárea aparece en su lugar", [sm.text.indexOf("Móvil") > sm.text.indexOf("SIN:"), sm.text.indexOf("Móvil") < sm.text.indexOf("UNO:")], [true, true]);
check("snapshot: una novedad sin subárea no lleva el campo", "subsection" in snapSub.sections[0].items[0], false);
const plainSnap = mkS([{ id: "1", title: "SIN", body: "x", item_date: "2026-12-01" }]);
check("mail: un reporte sin subáreas no cambia", renderReportEmail(plainSnap, { baseUrl: "https://x.test", logo: null }).html.includes("font-size:15px;line-height:22px;font-weight:700"), false);
const chartSnap = mkS(snapSub.sections[0].items.map((i) => ({ ...i, item_date: i.date })), { charts: [{ id: "g", type: "bar", title: "G-ANTES-MOVIL", note: "", labels: ["a"], series: [{ name: "", values: [1] }], anchor: subsectionAnchor("Fin", "Móvil"), sort: 0 }] });
const cm = renderReportEmail(chartSnap, { baseUrl: "https://x.test", logo: null, charts: new Map([["g", { kind: "cid", cid: "c1" }]]) });
check("mail: un gráfico «antes de la subárea» queda entre la última novedad sin subárea y el subtítulo", [cm.html.indexOf(">SIN<") < cm.html.indexOf("G-ANTES-MOVIL"), cm.html.indexOf("G-ANTES-MOVIL") < cm.html.indexOf(">Móvil<")], [true, true]);

check("renombrar sección: mueve el ancla de la sección y las de sus subáreas, y deja las demás",
  [renameAnchor("section:Fin", { section: { from: "Fin", to: "Finanzas" } }), renameAnchor(subsectionAnchor("Fin", "Móvil"), { section: { from: "Fin", to: "Finanzas" } }), renameAnchor(sectionAnchor("Otra"), { section: { from: "Fin", to: "Finanzas" } }), renameAnchor("end", { section: { from: "Fin", to: "Finanzas" } })],
  ["section:Finanzas", subsectionAnchor("Finanzas", "Móvil"), "section:Otra", "end"]);
check("renombrar subárea: solo la de esa sección",
  [renameAnchor(subsectionAnchor("Fin", "Web"), { subsection: { section: "Fin", from: "Web", to: "Sitio" } }), renameAnchor(subsectionAnchor("Otra", "Web"), { subsection: { section: "Fin", from: "Web", to: "Sitio" } })],
  [subsectionAnchor("Fin", "Sitio"), subsectionAnchor("Otra", "Web")]);
console.log(failures === 0 ? "\nTODO OK" : `\n${failures} FALLA(S)`);
process.exit(failures === 0 ? 0 : 1);
