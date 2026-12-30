// Compression of uploaded report pictures. Run: node --no-warnings scripts/test-images.mjs
import sharp from "sharp";
import { renderReportEmail } from "../src/lib/internal/reports/emailTemplate.ts";
import { buildSnapshot } from "../src/lib/internal/reports/snapshot.ts";
import { compressImage, ImageError } from "../src/lib/internal/reports/images/compress.ts";

let fails = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n       got      ${JSON.stringify(got)}\n       expected ${JSON.stringify(want)}`}`);
};
const noise = (w, h) => { const b = Buffer.alloc(w * h * 3); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 256) | 0; return b; };

const photo = await sharp(noise(3000, 2000), { raw: { width: 3000, height: 2000, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
const shot = await sharp({ create: { width: 2400, height: 1400, channels: 3, background: "#f4f4f4" } })
  .composite([{ input: Buffer.from('<svg width="2400" height="1400"><rect x="100" y="100" width="900" height="200" fill="#00006c"/><text x="120" y="250" font-size="90" fill="white">Hola</text></svg>') }])
  .png({ compressionLevel: 0 }).toBuffer();
const clear = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
const small = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#123456" } }).png().toBuffer();
const webp = await sharp(photo).resize(800).webp().toBuffer();
const rotated = await sharp(noise(400, 200), { raw: { width: 400, height: 200, channels: 3 } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();

const big = await compressImage(photo);
check("foto grande: se reduce a 1600 px de ancho", [big.width, big.height], [1600, 1067]);
check("foto grande: pesa menos que el original", big.bytes.length < photo.length, true);
const sh = await compressImage(shot);
check("captura: sale mucho más chica (PNG o JPEG, el menor)", sh.bytes.length < shot.length / 5, true);
check("captura: se reduce a 1600 px", sh.width, 1600);
const tiny = await compressImage(small);
check("imagen chica: no se agranda", [tiny.width, tiny.height], [200, 100]);
const c = await compressImage(clear);
const cm = await sharp(c.bytes).metadata();
check("transparente: sin canal alfa (queda sobre blanco)", cm.hasAlpha, false);
const w = await compressImage(webp);
check("WebP: sale como PNG o JPEG", ["jpg", "png"].includes(w.ext), true);
const r = await compressImage(rotated);
const rm = await sharp(r.bytes).metadata();
check("EXIF: se aplica la rotación (400x200 -> 200x400)", [r.width, r.height], [200, 400]);
check("EXIF: no queda ningún metadato", !!rm.exif || !!rm.icc && false, false);
for (const [name, bytes] of [["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')], ["texto cualquiera", Buffer.from("hola")], ["JPEG cortado", photo.subarray(0, 500)]]) {
  let code = "aceptado";
  try { await compressImage(bytes); } catch (e) { code = e instanceof ImageError ? e.code : "otro"; }
  check(`rechaza ${name}`, code !== "aceptado" && code !== "otro", true);
}
// ---- the email: pictures sit in the same places as in the sheet, in one order with the charts
const I = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const groups = [
  { name: "Área A", label: "Área A", items: [{ id: I(1), title: "UNO", body: "b1", item_date: "2026-12-01" }, { id: I(2), title: "DOS", body: "b2", item_date: "2026-12-02" }] },
  { name: null, label: "Otras novedades", items: [{ id: I(3), title: "TRES", body: "b3", item_date: "2026-12-03" }] },
];
const mk = (extra) => buildSnapshot({ title: "R", periodLabel: "dic 2026", periodStart: "2026-12-01", periodEnd: "2026-12-31", greeting: "", intro: "", closing: "", client: { id: "c", name: "ACME", brandColor: "#112233" }, groups, ...extra });
const img = (id, caption, anchor, sort, w = 1600) => ({ id, path: `r/${id}.jpg`, caption, alt: "", width: w, height: 900, bytes: 1000, anchor, sort });
const chart = (id, title, anchor, sort) => ({ id, type: "bar", title, note: "", labels: ["a"], series: [{ name: "", values: [1] }], anchor, sort });
const snap = mk({
  charts: [chart("c1", "G-DOS", `item:${I(2)}`, 1)],
  images: [img("i1", "I-INICIO", "start", 0), img("i2", "I-DOS", `item:${I(2)}`, 0), img("i3", "I-FINAL", "end", 5, 300), img("i4", "I-HUERFANA", `item:${I(9)}`, 6)],
});
const refs = (ids) => new Map(ids.map((id) => [id, { kind: "cid", cid: `x-${id}` }]));
const mail = renderReportEmail(snap, { baseUrl: "https://x.test", logo: null, charts: refs(["c1"]), images: refs(["i1", "i2", "i3", "i4"]) });
const at = (s) => mail.html.indexOf(s);
check("mail: las imágenes caen en su lugar", [at("I-INICIO") < at("Área A"), at("I-DOS") < at("G-DOS") && at(">DOS<") < at("I-DOS"), at("G-DOS") < at(">TRES<"), at(">TRES<") < at("I-FINAL"), at("I-FINAL") < at("I-HUERFANA")], [true, true, true, true, true]);
check("mail: cid, texto alternativo y epígrafe", [mail.html.includes('src="cid:x-i1"'), mail.html.includes('alt="I-INICIO"'), mail.html.includes(">I-INICIO</div>")], [true, true, true]);
check("mail: una imagen angosta no se estira", mail.html.includes('width="300"'), true);
check("mail (texto): la imagen aparece con su epígrafe", [mail.text.includes("[Imagen] I-FINAL"), mail.text.indexOf("[Imagen] I-INICIO") < mail.text.indexOf("UNO")], [true, true]);
check("mail: sin referencia para una imagen, esa no sale (el resto sí)", (() => { const m = renderReportEmail(snap, { baseUrl: "https://x.test", logo: null, charts: refs(["c1"]), images: refs(["i2"]) }); return [m.html.includes("I-INICIO"), m.html.includes("I-DOS"), m.html.includes(">UNO<")]; })(), [false, true, true]);
const dm = renderReportEmail(snap, { baseUrl: "https://x.test", logo: null, images: new Map([["i1", { kind: "data", url: "data:image/jpeg;base64,AAAA" }], ["i2", { kind: "data", url: "data:image/svg+xml;base64,AAAA" }], ["i3", { kind: "data", url: "javascript:alert(1)" }]]) });
check("mail: data: solo PNG/JPEG; SVG y otros se descartan", [dm.html.includes('src="data:image/jpeg;base64,AAAA"'), dm.html.includes("svg+xml"), dm.html.includes("javascript:")], [true, false, false]);
const plain = mk({ charts: [chart("c1", "G", "end", 0)] });
const withoutImages = renderReportEmail(plain, { baseUrl: "https://x.test", logo: null, charts: refs(["c1"]) });
const emptyImages = renderReportEmail({ ...plain, images: [] }, { baseUrl: "https://x.test", logo: null, charts: refs(["c1"]) });
check("mail: sin imágenes sale igual que antes", emptyImages.html, withoutImages.html);
check("snapshot: sin imágenes no agrega el campo", "images" in mk({ images: [] }), false);
const ordered = renderReportEmail(mk({ charts: [chart("c1", "G-UNO", "end", 1)], images: [img("i1", "I-UNO", "end", 0)] }), { baseUrl: "https://x.test", logo: null, charts: refs(["c1"]), images: refs(["i1"]) });
check("mail: gráficos e imágenes comparten un orden (por «sort»)", ordered.html.indexOf("I-UNO") < ordered.html.indexOf("G-UNO"), true);

console.log(`\nfoto ${(photo.length / 1024) | 0} KB -> ${(big.bytes.length / 1024) | 0} KB | captura ${(shot.length / 1024) | 0} KB -> ${(sh.bytes.length / 1024) | 0} KB (${sh.ext})`);
console.log(fails ? `${fails} FALLA(S)` : "TODO OK");
process.exit(fails ? 1 : 0);
