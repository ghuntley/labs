// Signage typefaces (SIL Open Font License, see assets/gfx/fonts/OFL.txt).
import { assetUrl } from '../app/assets.js';

// name: [fallback, size correction so that every face fills a line alike]
export const FONTS = {
  tech: ['"Arial Black", sans-serif', 0.82],      // wide squared capitals for ships and consoles
  stencil: ['Impact, sans-serif', 0.95],          // military stencil
  condensed: ['"Arial Narrow", Impact, sans-serif', 1.15], // tall plain signage
  terminal: ['"Courier New", monospace', 1.3],    // phosphor readouts
  royal: ['Georgia, serif', 0.95],                // engraved capitals
  script: ['cursive', 0.85],                      // diner neon
  retro: ['"Arial Black", serif', 0.85],          // fat 70s display
};
const ALIAS = { scifi: 'tech', wide: 'tech', army: 'stencil', military: 'stencil', sans: 'condensed', tall: 'condensed', mono: 'terminal', crt: 'terminal', serif: 'royal', elegant: 'royal', cursive: 'script', neon: 'script', seventies: 'retro', groovy: 'retro' };
export const fontName = n => (FONTS[n] ? n : ALIAS[n] || null);

const jobs = new Map(), ready = new Set();
export const fontReady = n => !fontName(n) || ready.has(fontName(n));

// Resolves once the named faces (all of them by default) can be drawn.
export function loadFonts(names = Object.keys(FONTS)) {
  return Promise.all([].concat(names).map(fontName).filter(Boolean).map(n => {
    if (!jobs.has(n)) jobs.set(n, (async () => {
      try {
        if (typeof FontFace === 'undefined' || !document.fonts) return;
        const f = new FontFace('sb-' + n, `url(${assetUrl(`gfx/fonts/${n}.woff2`)}) format("woff2")`);
        await f.load(); document.fonts.add(f);
      } catch (e) { console.warn(`font ${n}:`, e?.message || e); } finally { ready.add(n); }
    })());
    return jobs.get(n);
  }));
}

// A CSS font for canvas drawing: ctx.font = font('tech', 40).
export function font(n, px) {
  const k = fontName(n);
  if (!k) return String(n || 'bold {s}px sans-serif').replace('{s}', px);
  const [fb, s] = FONTS[k];
  return `${(px * s).toFixed(1)}px "sb-${k}", ${fb}`;
}
