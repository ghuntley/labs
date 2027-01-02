// Ways of making clips, used by catalog.mjs.
import * as P from './process.mjs';
const { X, M, MA, MG, MA0, MAN, MG0, MGN } = P;

const keyOf = (...a) => JSON.stringify(a, (k, v) => (typeof v === 'function' ? String(v) : v));
const whole = src => (src.startsWith('rb:') || src.startsWith('ual:') ? { whole: 1 } : {});
const memo = new Map();
const base = (src, o = {}) => { const k = keyOf(src, o); if (!memo.has(k)) memo.set(k, P.gait(src, { ...whole(src), ...o })); return memo.get(k).then(c => ({ ...c, fr: c.fr.map(v => v.slice()) })); };

// Tidy a gait cycle: centred, even, head level.
const tidy = { square: 1, level: 0.8, center: 1 };

// A gait from one take, or from a base take flavoured with others: [[src, weight, {arms, body, legs, head}], ...]
export function G(src, o = {}) {
  const { mix = [], even = 1, pre = {}, toon, ...shape } = o;
  return { src: [src, ...mix.map(m => m[0])], key: keyOf('G', src, o), make: async () => {
    let c = await base(src, { ...tidy, ...pre });
    if (even) P.even(c, even);
    for (const [s, w, mo = {}] of mix) {
      const { pre: p2 = {}, even: e2 = 1, ...rest } = mo;
      const b = await base(s, { ...tidy, ...p2 }); if (e2) P.even(b, e2);
      c = P.combine(c, b, w, { time: 0.3, ...rest });
    }
    if (toon) c = P.toon(c, toon);
    return P.finish(c.fr, c.fps, meta(c), shape);
  } };
}
const meta = c => { const { fr, fps, ...m } = c; return m; };

// A cut from a take.
export const K = (src, from, to, o = {}) => ({ src: [src], key: keyOf('K', src, from, to, o), make: () => P.cut(src, from, to, o) });
// A seamless loop.
export const Lp = (src, from, to, o = {}) => K(src, from, to, { loop: 1, fps: 15, ...o });

// Per-frame edits for `edit`.
export const arms = (v, fn) => { for (let k = 0; k < 2; k++) fn(v, MA0 + k * MAN, k ? -1 : 1, k); };
export const legs = (v, fn) => { for (let k = 0; k < 2; k++) fn(v, MG0 + k * MGN, k ? -1 : 1, k); };
export { P, X, M, MA, MG, MA0, MAN, MG0, MGN };

// Overall activity per frame of a take.
function activity(mo) {
  const F = mo.frames, A = mo.m.arm, e = new Float64Array(F.length);
  for (let i = 1; i < F.length; i++) {
    let d = 0; for (const k of ['handL', 'handR', 'head', 'footL', 'footR']) d += F[i].p[k].distanceTo(F[i - 1].p[k]);
    e[i] = (d / A) * mo.fps;
  }
  return X.gauss(e, 4);
}
// The span of a take in which something happens.
export async function active(src, thr = 0.12) {
  const mo = await P.take(src), e = activity(mo), max = Math.max(...e);
  let a = 0, b = e.length - 1; while (a < b && e[a] < max * thr) a++; while (b > a && e[b] < max * thr) b--;
  return [Math.max(0, a / mo.fps - 0.15), Math.min((e.length - 1) / mo.fps, b / mo.fps + 0.2)];
}
// The liveliest window of `len` seconds.
export async function liveliest(src, len, from = 0, to = 1e9, skip = []) {
  const mo = await P.take(src), e = activity(mo), n = Math.round(len * mo.fps), i0 = Math.round(from * mo.fps), i1 = Math.min(e.length, Math.round(to * mo.fps)) - n;
  let best = i0, bs = -1;
  for (let i = i0; i <= i1; i += 5) {
    if (skip.some(s => Math.abs(s * mo.fps - i) < n)) continue;
    let s = 0; for (let j = 0; j < n; j += 3) s += e[i + j];
    if (s > bs) { bs = s; best = i; }
  }
  return best / mo.fps;
}
// A one-shot trimmed to its action. `max` keeps only the liveliest stretch of that length.
export const Act = (src, o = {}) => ({ src: [src], key: keyOf('Act', src, o), make: async () => {
  let [a, b] = o.span || await active(src, o.thr);
  if (o.max && b - a > o.max) { a = await liveliest(src, o.max, a, b); b = a + o.max; }
  const c = await P.cut(src, a, b, { heading: 'start', origin: 'start', ...o });
  if (o.dur) c.fps = (c.fr.length - 1) / o.dur;
  return c;
} });
// Several lively loops from one long take.
export function many(name, src, count, len, o = {}) {
  const out = {};
  for (let i = 0; i < count; i++) out[`${name}${i + 1}`] = { src: [src], key: keyOf('many', src, count, len, i, o), make: async () => {
    const mo = await P.take(src), dur = mo.frames.length / mo.fps, from = o.from ?? 1, to = Math.min(o.to ?? dur - 1, dur - 0.1), seg = (to - from) / count;
    const a = await liveliest(src, Math.min(len, seg), from + seg * i, from + seg * (i + 1));
    const c = await P.cut(src, a, a + Math.min(len, seg), { loop: 1, fps: 15, ...o });
    return o.post ? o.post(c) : c;
  } };
  return out;
}
// Any custom recipe.
export const custom = (src, key, make) => ({ src, key: keyOf('custom', src, key), make });
