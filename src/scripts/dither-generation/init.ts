/* Inicializador declarativo del dither: cualquier elemento con `data-dither`
   recibe la textura, sin escribir JS en el componente.

   Uso (en el markup):
     <div class="mi-fondo" data-dither data-dither-seed="583921" aria-hidden="true"></div>

   Y en el <script> de la página/componente:
     import '../../scripts/dither-generation/init';

   Atributos (todos opcionales):
     data-dither-seed    número; fija la textura. Sin él, es random en cada carga.
     data-dither-bg      color de fondo   (default #000014)
     data-dither-accent  color de acento  (default #0000A8)
   También se acepta ?seed=12345 en la URL para probar (pisa el atributo).

   El contenedor tiene que tener tamaño (p. ej. `position:absolute; inset:0` dentro de
   una sección con `position:relative`). La textura se genera al tamaño real del
   contenedor y se regenera si el ancho cambia ≥ 40px. */
import { renderDither } from './index';

const RESIZE_THRESHOLD = 40;

function resolveSeed(el: HTMLElement): number {
  const fromUrl = new URLSearchParams(location.search).get('seed');
  if (fromUrl && !isNaN(+fromUrl)) return +fromUrl;
  const attr = el.dataset.ditherSeed;
  if (attr && !isNaN(+attr)) return +attr;
  return Math.floor(Math.random() * 2 ** 31);
}

async function paint(el: HTMLElement) {
  const seed = resolveSeed(el);
  el.dataset.ditherSeed = String(seed); // lo fija para los redibujados posteriores
  // Tamaño real del contenedor (con un margen) para que la celda de 3px no se escale.
  const width = Math.ceil(el.offsetWidth / 3) * 3 + 3;
  const height = Math.ceil(el.offsetHeight / 3) * 3 + 3;
  if (el.offsetWidth === 0 || el.offsetHeight === 0) return;
  try {
    const { bytes } = await renderDither(el, {
      width,
      height,
      seed,
      bg: el.dataset.ditherBg,
      accent: el.dataset.ditherAccent,
    });
    console.info('[Devias dither] seed:', seed, '· PNG', (bytes / 1024).toFixed(1) + ' KB');
  } catch (err) {
    console.error(err);
  }
}

function setup(el: HTMLElement) {
  el.style.overflow = 'hidden'; // la imagen puede pasarse hasta 3px del contenedor
  let lastWidth = el.offsetWidth;
  let timer: ReturnType<typeof setTimeout>;

  // Esperar fuentes: el alto del contenedor depende de la tipografía.
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    lastWidth = el.offsetWidth;
    paint(el);
  });

  // Solo regenerar si cambió el ancho de forma significativa (evita re-render por la barra de URL en mobile).
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (Math.abs(el.offsetWidth - lastWidth) < RESIZE_THRESHOLD) return;
      lastWidth = el.offsetWidth;
      paint(el);
    }, 200);
  }).observe(el);
}

document.querySelectorAll<HTMLElement>('[data-dither]').forEach(setup);
