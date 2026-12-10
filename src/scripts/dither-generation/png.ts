/* Codificador PNG mínimo de 1 bit por pixel con paleta de 2 colores.
   El dither es una grilla binaria (cada celda es fondo o acento), así que no
   hace falta RGBA: 1 bit/pixel + deflate pesa una fracción de un PNG normal.
   Usa CompressionStream('deflate') (formato zlib, justo lo que pide IDAT). */

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** bits: cols*rows con 0 = fondo, 1 = acento. Devuelve los bytes del PNG. */
export async function encodeBilevelPng(
  bits: Uint8Array,
  cols: number,
  rows: number,
  bg: [number, number, number],
  accent: [number, number, number],
): Promise<Uint8Array> {
  const stride = Math.ceil(cols / 8);
  const raw = new Uint8Array((stride + 1) * rows); // 1 byte de filtro (0 = None) por fila
  for (let y = 0; y < rows; y++) {
    const rowStart = y * (stride + 1) + 1;
    for (let x = 0; x < cols; x++) {
      if (bits[y * cols + x]) raw[rowStart + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }

  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, cols);
  view.setUint32(4, rows);
  ihdr[8] = 1; // bit depth
  ihdr[9] = 3; // color type: paleta

  const plte = new Uint8Array([...bg, ...accent]);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
    chunk('IDAT', await deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    png.set(p, offset);
    offset += p.length;
  }
  return png;
}
