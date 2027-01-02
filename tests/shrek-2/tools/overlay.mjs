// Runs every 2D painter headless at phone, tablet and desktop sizes and reports text in the
// middle of the screen, off screen, too small, or painters that throw.
// node tests/shrek-2/tools/overlay.mjs [chapter|act|all] [--quick]
import { Game, flush } from '../../../games/shrek-2/core/game.js';
import { makeEnv } from '../../../games/shrek-2/core/autoplay.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { inClear } from '../../../games/shrek-2/core/layout.js';
import { OVERLAYS, drawGame } from '../../../games/shrek-2/app/overlay.js';

export const SIZES = [[1280, 720, 0], [390, 844, 1], [844, 390, 1], [820, 1180, 1], [1180, 820, 1]];
export function recorder() {
  const out = [], stack = []; let st = { font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, m: [1, 0, 0, 1, 0, 0], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1 };
  const fs = () => +(/([\d.]+)px/.exec(st.font)?.[1] || 10), wd = s => String(s).length * fs() * 0.52;
  const mul = n => { const m = st.m; st.m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; };
  const txt = (s, x, y, max) => { s = String(s ?? ''); if (!s.trim() || st.globalAlpha < 0.05) return; const f = fs(), w = Math.min(wd(s), max ?? 1e9), x0 = st.textAlign === 'center' ? x - w / 2 : /right|end/.test(st.textAlign) ? x - w : x, y0 = /top|hanging/.test(st.textBaseline) ? y : st.textBaseline === 'middle' ? y - f / 2 : y - f * 0.8, m = st.m;
    const P = [[x0, y0], [x0 + w, y0 + f]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]); out.push({ s, x: Math.min(P[0][0], P[1][0]), y: Math.min(P[0][1], P[1][1]), w: Math.abs(P[1][0] - P[0][0]), h: Math.abs(P[1][1] - P[0][1]), f: f * Math.hypot(m[0], m[1]) }); };
  const grad = () => ({ addColorStop() {} });
  const F = { save: () => stack.push({ ...st }), restore: () => { if (stack.length) st = stack.pop(); }, translate: (x, y) => mul([1, 0, 0, 1, x, y]), scale: (x, y) => mul([x, 0, 0, y, 0, 0]), rotate: a => mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    setTransform: (...n) => { st.m = n.length === 6 ? n : [1, 0, 0, 1, 0, 0]; }, resetTransform: () => { st.m = [1, 0, 0, 1, 0, 0]; }, measureText: s => ({ width: wd(s), actualBoundingBoxAscent: fs() * 0.8, actualBoundingBoxDescent: fs() * 0.2 }),
    fillText: txt, strokeText: txt, createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad, createPattern: () => ({}), getLineDash: () => [], canvas: { width: 0, height: 0 } };
  return { out, c: new Proxy({}, { get: (t, k) => F[k] || (k in st ? st[k] : typeof k === 'string' ? () => {} : undefined), set: (t, k, v) => { st[k] = v; return true; } }) };
}
export async function audit(id, { quick = false } = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id, g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, quick }), found = new Map();
  await g.start(ch); let n = 0;
  while (g.state === 'play' && g.sceneT < 600) {
    g.step(1 / 30); await flush(); if (n++ % (quick ? 5 : 15)) continue;
    const s = g.ui.overlay, a = g.ui.game, L = [];
    if (s && !(s.fullFrame && g.cine)) { const p = s.paint || OVERLAYS[s.kind]; if (p) L.push(['overlay:' + s.kind, p, s]); }
    if (a) { const d = a.draw || ((a.bars || a.text || a.cursor) && drawGame); if (d) L.push(['game:' + a.kind, d, a]); }
    if (g.play?.draw) L.push(['play', g.play.draw, g]);
    for (const [src, p, st] of L) for (const [w, h, t] of SIZES) {
      g.input.device = t ? 'touch' : 'keys'; const R = recorder(), note = (k, b) => { const key = `${k} ${ch.id}/${g.scene.id} ${src} ${w}x${h}`; if (!found.has(key)) found.set(key, `${key}: "${b}"`); };
      try { p(R.c, w, h, st, g); } catch (e) { note('throws', e.message); continue; }
      for (const b of R.out) { if (b.s.replace(/[\s\p{P}\p{S}]/gu, '').length < 2) continue;
        if (inClear(w, h, b.x, b.y + b.h * 0.15, b.w, b.h * 0.7, !!t, 4)) note('middle', b.s); else if (b.x < -4 || b.y < -4 || b.x + b.w > w + 4 || b.y + b.h > h + 4) note('offscreen', b.s); else if (b.f < 10.5) note('tiny', b.s); }
    }
    g.input.device = 'keys';
  }
  return [...found.values()];
}
if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), sel = a.find(x => !x.startsWith('--')) || 'all'; let n = 0;
  const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel).map(c => c.id); if (!ids.length) ids.push(sel);
  for (const id of ids) for (const f of await audit(id, { quick: a.includes('--quick') })) { console.log(f); n++; }
  console.log(n ? `${n} problems` : 'text stays at the edges'); process.exit(n ? 1 : 0);
}
