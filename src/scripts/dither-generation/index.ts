// @ts-nocheck
/* Generación de la textura dither (Devias Design System).
   La matemática vive en dither-algorithm.js (no tocar). Acá se usa la misma
   grilla binaria que produce, pero en vez de emitir un SVG con miles de <rect>
   (varios MB) se codifica como PNG de 1 bit por pixel (unos pocos KB) y se
   muestra escalado x3 sin suavizado: el resultado visual es idéntico. */
import './dither-algorithm.js';
import { encodeBilevelPng, hexToRgb } from './png';

export interface DitherOptions {
  width: number;
  height: number;
  seed: number;
  bg?: string;
  accent?: string;
}

export interface DitherResult {
  url: string; // blob URL del PNG (liberar con URL.revokeObjectURL)
  cols: number;
  rows: number;
  cellSize: number;
  bytes: number;
  seed: number;
}

/** Genera la textura y devuelve un blob URL de un PNG de 1 bit (1 pixel = 1 celda). */
export async function generateDitherPng(opts: DitherOptions): Promise<DitherResult> {
  const D = window.DeviasDither;
  const { width, height, seed } = opts;
  const bg = opts.bg ?? '#000014';
  const accent = opts.accent ?? '#0000A8';
  const cellSize = D.CELL_SIZE;
  const cols = Math.round(width / cellSize);
  const rows = Math.round(height / cellSize);

  const params = { ...D.randomParams(seed), seed };
  const bits = D.ditherAtkinson(cols, rows, D.buildNoiseField(seed, params.octaves), params);
  const png = await encodeBilevelPng(bits, cols, rows, hexToRgb(bg), hexToRgb(accent));

  return {
    url: URL.createObjectURL(new Blob([png], { type: 'image/png' })),
    cols,
    rows,
    cellSize,
    bytes: png.length,
    seed,
  };
}

/** Pinta la textura dentro de `container` como una única <img> pixelada.
    Reemplaza la imagen anterior y libera su blob URL. */
export async function renderDither(container: HTMLElement, opts: DitherOptions): Promise<DitherResult> {
  const result = await generateDitherPng(opts);
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  img.width = result.cols * result.cellSize;
  img.height = result.rows * result.cellSize;
  // El PNG mide 1px por celda: se amplía a width/height exactos (cada celda = 3px,
  // escalado entero) con object-fit: fill; si no, se vería a tamaño nativo.
  img.style.cssText = `width:${img.width}px;height:${img.height}px;max-width:none;object-fit:fill;image-rendering:pixelated`;

  const previous = container.querySelector('img');
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('dither image failed to load'));
    img.src = result.url;
  });
  container.replaceChildren(img);
  if (previous?.src.startsWith('blob:')) URL.revokeObjectURL(previous.src);
  return result;
}
