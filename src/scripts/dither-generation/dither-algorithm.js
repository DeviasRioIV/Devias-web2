/* Devias dither texture — fixed algorithm (do not alter the math, only the params below).
   Deterministic seeded Atkinson dithering over a directional+fractal-noise density field,
   emitted as a real vector SVG (row-run-length-encoded <rect>s — no raster, no base64). */
(function(global){
function mulberry32(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function buildNoiseField(seed, octaves){
  const rand = mulberry32(seed);
  const layers = [];
  for(let i = 0; i < octaves; i++){
    layers.push({
      fx: (rand() * 2.5 + 0.6) * (i + 1),
      fy: (rand() * 2.5 + 0.6) * (i + 1),
      phase: rand() * Math.PI * 2,
      amp: 1 / (i + 1.4)
    });
  }
  return function(x, y){
    let v = 0, norm = 0;
    for(const L of layers){
      v += Math.sin(x * L.fx + y * L.fy + L.phase) * L.amp;
      norm += L.amp;
    }
    return (v / norm + 1) / 2;
  };
}
function densityAt(nx, ny, noiseFn, opt){
  const rad = opt.angle * Math.PI / 180;
  const dx = Math.cos(rad), dy = Math.sin(rad);
  let g = ((nx - 0.5) * dx + (ny - 0.5) * dy) + 0.5;
  g = Math.min(1, Math.max(0, g));
  const n = noiseFn(nx * opt.noiseScale, ny * opt.noiseScale);
  let d = g * (1 - opt.noiseWeight) + n * opt.noiseWeight;
  d = Math.pow(Math.min(1, Math.max(0, d)), opt.contrast);
  return Math.min(1, Math.max(0, d + opt.bias));
}
function ditherAtkinson(cols, rows, noiseFn, opt){
  const grid = new Float32Array(cols * rows);
  for(let y = 0; y < rows; y++)
    for(let x = 0; x < cols; x++)
      grid[y * cols + x] = densityAt(x / cols, y / rows, noiseFn, opt);
  const out = new Uint8Array(cols * rows);
  for(let y = 0; y < rows; y++){
    for(let x = 0; x < cols; x++){
      const i = y * cols + x;
      const old = grid[i];
      const nw = old > 0.5 ? 1 : 0;
      out[i] = nw;
      const err = (old - nw) / 8;
      const add = (dxo, dyo) => {
        const xx = x + dxo, yy = y + dyo;
        if(xx >= 0 && xx < cols && yy >= 0 && yy < rows) grid[yy * cols + xx] += err;
      };
      add(1,0); add(2,0); add(-1,1); add(0,1); add(1,1); add(0,2);
    }
  }
  return out;
}
function rleRects(binGrid, cols, rows){
  const rects = [];
  for(let y = 0; y < rows; y++){
    let runStart = -1;
    for(let x = 0; x <= cols; x++){
      const on = x < cols && binGrid[y * cols + x] === 1;
      if(on && runStart === -1) runStart = x;
      if(!on && runStart !== -1){ rects.push({x:runStart,y,w:x-runStart}); runStart = -1; }
    }
  }
  return rects;
}

const RANGES = {
  angle: [0, 360],
  noiseScale: [1.5, 5],
  noiseWeight: [0.35, 0.75],
  octaves: [2, 4],
  contrast: [1, 2],
  bias: [-0.15, 0.15]
};
const CELL_SIZE = 3;

function randomParams(seed){
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const between = (lo, hi) => lo + rand() * (hi - lo);
  return {
    seed,
    angle: between(...RANGES.angle),
    noiseScale: between(...RANGES.noiseScale),
    noiseWeight: between(...RANGES.noiseWeight),
    octaves: Math.round(between(...RANGES.octaves)),
    contrast: between(...RANGES.contrast),
    bias: between(...RANGES.bias)
  };
}

// width/height in px, cellSize fixed at 3. bg/accent hex colors.
function generateDitherSVG(opts){
  opts = opts || {};
  const width = opts.width || 700;
  const height = opts.height || 220;
  const cellSize = CELL_SIZE;
  const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2**31);
  const params = Object.assign({}, randomParams(seed), opts.seed != null ? opts : {}, {seed});
  const bg = opts.bg || '#000014';
  const accent = opts.accent || '#0000A8';
  const cols = Math.round(width / cellSize);
  const rows = Math.round(height / cellSize);
  const noiseFn = buildNoiseField(seed, params.octaves);
  const bin = ditherAtkinson(cols, rows, noiseFn, params);
  const rects = rleRects(bin, cols, rows);
  const rectMarkup = rects.map(r =>
    `<rect x="${r.x*cellSize}" y="${r.y*cellSize}" width="${r.w*cellSize}" height="${cellSize}" fill="${accent}"/>`
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`+
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${bg}"/>`+
    rectMarkup+
    `</svg>`;
  return {svg, params};
}

global.DeviasDither = { mulberry32, buildNoiseField, densityAt, ditherAtkinson, rleRects, generateDitherSVG, randomParams, RANGES, CELL_SIZE };
})(window);
