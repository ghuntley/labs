// Checks set-piece overlays for text in the middle of the screen, off screen or too small.
// node tests/the-hangover/tools/overlay.mjs [chapter|act|all]
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { overlay, clearZone } from '../../../games/the-hangover/js/ui/overlay.js';

export const SIZES = [[1280, 720, false], [1920, 1080, false], [844, 390, true], [390, 844, true], [820, 1180, true], [1180, 820, true]];

function recorder(found) {
  const st = { font: '10px sans', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, m: [1, 0, 0, 1, 0, 0] }, stack = [];
  const size = () => +(/(\d+(?:\.\d+)?)px/.exec(st.font)?.[1] || 10);
  const width = s => String(s).length * size() * 0.52;
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const grad = { addColorStop() {} };
  const fns = {
    save: () => stack.push({ ...st }), restore: () => Object.assign(st, stack.pop() || {}),
    translate: (x, y) => { st.m = mul(st.m, [1, 0, 0, 1, x, y]); }, scale: (x, y) => { st.m = mul(st.m, [x, 0, 0, y, 0, 0]); },
    rotate: a => { st.m = mul(st.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
    setTransform: (...a) => { st.m = a.length === 6 ? a : [1, 0, 0, 1, 0, 0]; }, resetTransform: () => { st.m = [1, 0, 0, 1, 0, 0]; }, transform: (...a) => { st.m = mul(st.m, a); },
    measureText: s => ({ width: width(s), actualBoundingBoxAscent: size() * 0.8, actualBoundingBoxDescent: size() * 0.2 }),
    createLinearGradient: () => grad, createRadialGradient: () => grad, createConicGradient: () => grad, createPattern: () => grad,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getLineDash: () => [], isPointInPath: () => false,
  };
  fns.fillText = fns.strokeText = (s, x, y, max) => {
    s = String(s); if (!s.trim() || st.globalAlpha < 0.05 || st.object) return;
    const w = Math.min(width(s), max ?? Infinity), h = size();
    const x0 = x - (st.textAlign === 'center' ? w / 2 : /right|end/.test(st.textAlign) ? w : 0), y0 = y - (st.textBaseline === 'middle' ? h / 2 : st.textBaseline === 'top' || st.textBaseline === 'hanging' ? 0 : h * 0.8);
    const P = (a, b) => [st.m[0] * a + st.m[2] * b + st.m[4], st.m[1] * a + st.m[3] * b + st.m[5]], c = [P(x0, y0), P(x0 + w, y0 + h), P(x0, y0 + h), P(x0 + w, y0)];
    found.push({ s, px: h * Math.hypot(st.m[0], st.m[1]), x0: Math.min(...c.map(p => p[0])), x1: Math.max(...c.map(p => p[0])), y0: Math.min(...c.map(p => p[1])), y1: Math.max(...c.map(p => p[1])) });
  };
  return new Proxy(st, { get: (t, k) => (k in fns ? fns[k] : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
}

export function inspect(g, s) {
  const bad = [];
  for (const [w, h, touch] of SIZES) {
    const found = [], ctx = recorder(found), z = clearZone(w, h);
    try { s.draw(ctx, w, h, s, overlay(ctx, w, h, g, { touch })); } catch (e) { bad.push(`${s.kind} ${w}x${h}: draw threw ${e.message}`); continue; }
    for (const f of found) {
      const tag = `${s.kind} ${w}x${h}: "${f.s.slice(0, 30)}"`;
      if (/[a-z]{2,}/i.test(f.s) && !s.worldText && f.x1 > z.x0 + 4 && f.x0 < z.x1 - 4 && f.y1 > z.y0 + 4 && f.y0 < z.y1 - 4) bad.push(`${tag} is in the middle`);
      if (f.x0 < -2 || f.y0 < -2 || f.x1 > w + 2 || f.y1 > h + 2) bad.push(`${tag} leaves the screen`);
      if (f.px < 10.5) bad.push(`${tag} is ${f.px.toFixed(1)}px`);
    }
  }
  return bad;
}
export async function checkChapter(ch) {
  const bad = new Set(); let n = 0;
  await autoplay(ch, { each(g) { const s = g.ui.game; if (s?.draw && n++ % 20 === 5) for (const b of inspect(g, s)) bad.add(b.replace(/"[^"]*"/, m => (bad.size > 30 ? '"…"' : m))); } });
  return [...bad];
}
if (process.argv[1]?.endsWith('overlay.mjs')) {
  const what = process.argv[2] || 'all'; let n = 0;
  const ids = what === 'all' ? CHAPTERS.map(c => c.id) : CHAPTERS.some(c => c.act === what) ? CHAPTERS.filter(c => c.act === what).map(c => c.id) : [what];
  for (const id of ids) for (const b of await checkChapter(id)) { console.log(id, b); n++; }
  console.log(n ? `${n} problems` : 'overlays clear'); process.exit(n ? 1 : 0);
}
