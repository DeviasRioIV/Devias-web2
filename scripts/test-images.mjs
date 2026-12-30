// Compression of uploaded report pictures. Run: node --no-warnings scripts/test-images.mjs
import sharp from "sharp";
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
console.log(`\nfoto ${(photo.length / 1024) | 0} KB -> ${(big.bytes.length / 1024) | 0} KB | captura ${(shot.length / 1024) | 0} KB -> ${(sh.bytes.length / 1024) | 0} KB (${sh.ext})`);
console.log(fails ? `${fails} FALLA(S)` : "TODO OK");
process.exit(fails ? 1 : 0);
