// Plays chapters headless and runs every 2D painter (g.screen paint, g.activity draw) against a
// recording canvas at phone, tablet and desktop sizes. Reports text inside the clear middle of the
// screen (core/layout.js), text off screen, text too small to read, and painters that throw.
// `diegetic: true` exempts an opaque full-frame display that replaces the world (see core/layout.js).
//   node tests/the-matrix/tools/overlay.mjs [chapter|act|all] [--quick] [--sizes 1280x720,390x844t]
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { inClear } from '../../../games/the-matrix/core/layout.js';
import { SCREENS, drawActivity } from '../../../games/the-matrix/app/screens.js';

export const SIZES = '1280x720,390x844t,844x390t,820x1180t,1180x820t';

// A stand-in 2D context that remembers where text lands.
export function recorder() {
  const out = []; let st = { font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, m: [1, 0, 0, 1, 0, 0], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, shadowBlur: 0 };
  const stack = [];
  const size = () => +(/(\d*\.?\d+)px/.exec(st.font)?.[1] || 10);
  const width = s => String(s).length * size() * (/mono|courier/i.test(st.font) ? 0.6 : /cond|narrow/i.test(st.font) ? 0.45 : 0.52);
  const mul = n => { const m = st.m; st.m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; };
  const text = (s, x, y, max) => {
    s = String(s ?? ''); if (!s.trim() || st.globalAlpha < 0.05 || api.mxGlyphs) return;
    const fs = size(), tw = Math.min(width(s), max ?? Infinity), a = st.textAlign, b = st.textBaseline;
    const x0 = a === 'center' ? x - tw / 2 : a === 'right' || a === 'end' ? x - tw : x;
    const y0 = b === 'top' || b === 'hanging' ? y : b === 'middle' ? y - fs / 2 : b === 'bottom' || b === 'ideographic' ? y - fs : y - fs * 0.8;
    const m = st.m, P = [[x0, y0], [x0 + tw, y0], [x0, y0 + fs], [x0 + tw, y0 + fs]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), X = Math.min(...xs), Y = Math.min(...ys);
    out.push({ s, x: X, y: Y, w: Math.max(...xs) - X, h: Math.max(...ys) - Y, fs: fs * Math.hypot(m[0], m[1]) });
  };
  const grad = () => ({ addColorStop() {} });
  const fns = {
    save: () => stack.push({ ...st, m: [...st.m] }), restore: () => { if (stack.length) st = stack.pop(); },
    translate: (x, y) => mul([1, 0, 0, 1, x, y]), scale: (x, y) => mul([x, 0, 0, y, 0, 0]), rotate: a => mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    transform: (...n) => mul(n), setTransform: (...n) => { st.m = n.length === 6 ? n : [1, 0, 0, 1, 0, 0]; }, resetTransform: () => { st.m = [1, 0, 0, 1, 0, 0]; },
    getTransform: () => ({ a: st.m[0], b: st.m[1], c: st.m[2], d: st.m[3], e: st.m[4], f: st.m[5] }),
    measureText: s => ({ width: width(s), actualBoundingBoxAscent: size() * 0.8, actualBoundingBoxDescent: size() * 0.2 }),
    fillText: text, strokeText: text, createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad, createPattern: () => ({}),
    getLineDash: () => [], isPointInPath: () => false, canvas: { width: 0, height: 0 },
  };
  const api = new Proxy({}, {
    get: (t, k) => (k in t || k === 'mxGlyphs' ? t[k] : k in fns ? fns[k] : k in st ? st[k] : typeof k === 'string' ? () => {} : undefined),
    set: (t, k, v) => { if (k === 'mxGlyphs') t[k] = v; else st[k] = v; return true; },
  });
  return { c: api, out };
}

// Single glyphs and pure symbols are decoration or icons.
const wordy = s => { const t = s.replace(/[\s\p{P}\p{S}\u30a0-\u30ff\uff61-\uff9f]/gu, ''); return t.length > 1; };

export function problems(boxes, w, h, thumbs) {
  const bad = [];
  for (const b of boxes) {
    if (!wordy(b.s)) continue;
    if (inClear(w, h, b.x, b.y + b.h * 0.15, b.w, b.h * 0.7, thumbs, 4)) bad.push(['middle', b]);
    else if (b.x < -4 || b.y < -4 || b.x + b.w > w + 4 || b.y + b.h > h + 4) bad.push(['offscreen', b]);
    else if (b.fs < 10.5) bad.push(['tiny', b]);
  }
  return bad;
}

export async function audit(id, { quick = false, sizes = SIZES, every = 0.5, env, tap } = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const views = sizes.split(',').map(v => { const [w, h] = v.replace('t', '').split('x').map(Number); return { v, w, h, touch: v.endsWith('t') }; });
  const g = new Game(makeEnv(env), { headless: true, auto: true, quiet: true, quick, hints: true, assist: true, autoMash: true });
  if (tap) g.tap = e => tap(e, g);
  const found = new Map(); let n = 0, seen = 0;
  const note = (kind, what, src, view, b) => { const k = `${kind}|${what}|${src}|${view}`; if (!found.has(k)) found.set(k, { ch: ch.id, beat: ch.beats[g.beat].id, src, what, view, text: b?.s?.slice(0, 60), at: b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)} ${Math.round(b.fs)}px` }); };
  await g.start(ch);
  const dt = 1 / 30, step = Math.max(1, Math.round((quick ? 0.2 : every) / dt));
  while (g.state === 'play' && g.beatT < 600) {
    g.step(dt); await flush();
    if (n++ % step) continue;
    const s = g.ui.screen, a = g.ui.activity, list = [];
    if (s && !(s.diegetic && g.cine)) { const p = s.paint || SCREENS[s.kind]; if (p) list.push(['screen:' + s.kind, p, s]); }
    if (a && !a.diegetic && (a.draw || a.bars || a.text || a.cursor)) list.push(['activity:' + a.kind, a.draw || drawActivity, a]);
    for (const [src, p, o] of list) for (const V of views) {
      g.input.device = V.touch ? 'touch' : 'keys';
      const R = recorder(); seen++;
      try { p(R.c, V.w, V.h, o, g); } catch (e) { note(ch.beats[g.beat].id, 'throws', src, V.v, { s: String(e.message), x: 0, y: 0, w: 0, h: 0, fs: 0 }); continue; }
      for (const [what, b] of problems(R.out, V.w, V.h, V.touch && !g.cine)) note(ch.beats[g.beat].id, what, src, V.v, b);
    }
    g.input.device = 'keys';
  }
  return { found: [...found.values()], seen, state: g.state, game: g };
}

if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), si = a.indexOf('--sizes'), sel = a.find((x, i) => !x.startsWith('--') && (si < 0 || i !== si + 1)) || 'all';
  const ids = CHAPTERS.filter(c => sel === 'all' || sel.split(',').some(x => x === c.id || x === c.act)).map(c => c.id); if (!ids.length) ids.push(sel);
  let total = 0;
  for (const id of ids) {
    const r = await audit(id, { quick: a.includes('--quick'), sizes: si >= 0 ? a[si + 1] : SIZES });
    const by = new Map();
    for (const f of r.found) { const k = `${f.what.padEnd(9)} ${f.ch}/${f.beat} ${f.src}`; if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
    for (const [k, l] of by) console.log(`${k}  [${l.map(f => f.view).join(' ')}]  "${l[0].text}" @ ${l[0].at}`);
    total += by.size;
  }
  console.log(total ? `${total} problems` : 'overlays keep to the edges');
  process.exit(total ? 1 : 0);
}
