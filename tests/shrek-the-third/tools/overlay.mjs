// Checks that canvas overlays keep text out of the middle of the screen.
// node tools/overlay.mjs <chapter|owner|all|games>
import { pathToFileURL } from 'node:url';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { GAMES } from '../../../games/shrek-the-third/core/vocab.js';
import { inClear } from '../../../games/shrek-the-third/core/layout.js';
import { SCREENS, drawActivity, hasDrawing } from '../../../games/shrek-the-third/app/overlay.js';

export const SIZES = [[1280, 720, 'keys'], [390, 844, 'touch'], [844, 390, 'touch'], [820, 1180, 'touch']];
export function recorder() {
  const out = [], st = { font: '10px sans', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1 }; let M = [1, 0, 0, 1, 0, 0]; const stack = [];
  const size = () => parseFloat(/([\d.]+)px/.exec(st.font)?.[1] || 10), width = t => String(t).length * size() * 0.55;
  const mul = m => { const [a, b, c, d, e, f] = M; M = [a * m[0] + c * m[1], b * m[0] + d * m[1], a * m[2] + c * m[3], b * m[2] + d * m[3], a * m[4] + c * m[5] + e, b * m[4] + d * m[5] + f]; };
  const grad = { addColorStop() {} };
  const fns = {
    measureText: t => ({ width: width(t), actualBoundingBoxAscent: size() * 0.8, actualBoundingBoxDescent: size() * 0.2 }),
    fillText(t, x, y) { t = String(t); if (!t.trim() || st.globalAlpha < 0.05) return; const w = width(t), h = size(); const x0 = st.textAlign === 'center' ? x - w / 2 : /right|end/.test(st.textAlign) ? x - w : x, y0 = st.textBaseline === 'middle' ? y - h / 2 : st.textBaseline === 'top' ? y : y - h * 0.8; out.push({ t, x: M[0] * x0 + M[4], y: M[3] * y0 + M[5], w: w * M[0], h: h * M[3] }); },
    save() { stack.push([M, { ...st }]); }, restore() { const s = stack.pop(); if (s) { M = s[0]; Object.assign(st, s[1]); } },
    translate: (x, y) => mul([1, 0, 0, 1, x, y]), scale: (x, y) => mul([x, 0, 0, y, 0, 0]), rotate() {}, transform: (...m) => mul(m), setTransform: (...m) => { M = m.length === 6 ? m : [1, 0, 0, 1, 0, 0]; }, resetTransform() { M = [1, 0, 0, 1, 0, 0]; },
    createLinearGradient: () => grad, createRadialGradient: () => grad, createConicGradient: () => grad, createPattern: () => grad, getLineDash: () => [], isPointInPath: () => false,
  };
  return { out, ctx: new Proxy(st, { get: (o, k) => fns[k] || (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } }) };
}
export async function checkOverlay(id, o = {}) {
  const bad = new Map(); let n = 0, extra = o.draw || {};
  if (!o.draw) try { const m = await import('../../../games/shrek-the-third/play/draw.js'); extra = m.DRAW || {}; } catch { /* optional */ }
  const r = await autoplay(id, { dt: 1 / 20, each(g) {
    if (n++ % 10) return; const a = g.ui.activity, s = g.ui.screen;
    const paints = []; if (hasDrawing(a) || (a && extra[a.kind])) paints.push(['activity ' + a.kind, a.draw || extra[a.kind] || drawActivity, a]); if (s && (s.paint || SCREENS[s.kind])) paints.push(['screen ' + s.kind, s.paint || SCREENS[s.kind], s]);
    for (const [what, fn, st] of paints) for (const [w, h, dev] of SIZES) {
      g.input.device = dev; const R = recorder(), key = `${g.chapter.beats[g.beat].id} ${what} ${w}x${h}`;
      try { fn(R.ctx, w, h, st, g, t => t); } catch (e) { bad.set(key, `${key}: ${e.message}`); continue; }
      for (const t of R.out) if (inClear(w, h, t.x + 4, t.y + 4, t.w - 8, t.h - 8, dev === 'touch' && !g.cine)) bad.set(key, `${key}: "${t.t}" at ${Math.round(t.x)},${Math.round(t.y)} is in the middle`);
    }
  } });
  return { id: r.id, bad: [...bad.values()] };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const want = process.argv[2] || 'all'; let n = 0;
  const ids = want === 'games' ? [(await import('./fixture.mjs')).fixture(GAMES)] : want === 'all' ? CHAPTERS.map(c => c.id) : CHAPTERS.some(c => c.owner === want) ? CHAPTERS.filter(c => c.owner === want).map(c => c.id) : [want];
  for (const id of ids) { const r = await checkOverlay(id); n += r.bad.length; console.log(`${r.bad.length ? 'FAIL' : 'OK  '} ${r.id}`); for (const b of r.bad) console.log('  ' + b); }
  process.exit(n ? 1 : 0);
}
