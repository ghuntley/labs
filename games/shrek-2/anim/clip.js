// Moves as functions of time or as keyed poses.
import { MOVES } from '../core/ids.js';
import { clamp, easeOut, easeIn, easeInOut, backOut } from '../core/math.js';
import { mix, SIZE } from './body.js';
import { Pose, ease } from './pose.js';
import { ANIM } from './tuning.js';

const EASES = { s: ease, o: easeOut, i: easeIn, io: easeInOut, b: backOut, l: t => t, snap: t => 1 - (1 - clamp(t)) ** 5, whip: t => t * t, h: t => (t < 1 ? 0 : 1) };

// A looping pose: fn(P, t, c). t in seconds.
export const loop = (fn, o = {}) => ({ kind: 'loop', fn, ...o });
// A one-shot written as a function of progress: fn(P, u, c).
export const once = (fn, o = {}) => ({ kind: 'once', fn, ...o });

// Keyed one-shot. keys: [[u, fn(P, c) | null, ease]]. A null key is the pose underneath.
// u may be 'h' (first contact), 'h-.1', 'h2' and so on. The ease applies on the way into the key.
export const keys = (list, o = {}) => ({ kind: 'keys', list, ...o });

// Anticipation, strike on the contact, brief hold, follow-through, recovery.
export function strike(wind, hit, follow, o = {}) {
  const L = [[0, null], ['w', wind, 'o'], ['h', hit, 'whip'], ['k', hit, 'l']];
  if (follow) L.push(['f', follow, 'o']);
  L.push([1, null, 's']);
  return keys(L, { strike: true, ...o });
}
// Rise into a pose, hold it, come back.
export const hold = (fn, o = {}) => keys([[0, null], [o.rise ?? 0.25, fn, o.ease || 'o'], [o.fall ?? 0.75, o.fn2 || fn, 's'], [1, null, 's']], o);
// Go into a pose and stay there.
export const into = (fn, at = 0.6, o = {}) => keys([[0, null], [at, fn, o.ease || 'o'], [1, fn]], o);

function when(u, m) {
  if (typeof u === 'number') return u;
  const hits = m.hits.length ? m.hits : [m.dur * 0.4], h = hits[0] / m.dur, holdU = Math.min(0.12, ANIM.contactHoldSec / m.dur);
  if (u === 'w') return h * 0.55;
  if (u === 'k') return h + holdU;
  if (u === 'f') return h + holdU + (1 - h - holdU) * 0.4;
  const r = /^h(\d?)([+-][\d.]+)?$/.exec(u);
  return clamp(hits[(+r[1] || 1) - 1] / m.dur + (+r[2] || 0));
}
export function prepare(name, d) {
  const m = (d.info = MOVES[name] || { dur: 1, hits: [] }); d.name = name;
  if (d.kind === 'keys') d.K = d.list.map(([u, fn, e]) => ({ u: when(u, m), fn, e: EASES[e || 's'] }));
  return d;
}

let KA, KB;
// Evaluate a move into P, which holds the pose underneath.
export function sample(d, P, t, u, c) { return d.perform ? d.perform(P, t, u, c, authored) : authored(d, P, t, u, c); }
// The authored pose alone.
export function authored(d, P, t, u, c) {
  if (d.kind === 'loop') { d.fn(P, t, c); return P; }
  if (d.kind === 'once') { d.fn(P, u, c); return P; }
  const K = d.K;
  // A held move stays in its last real pose.
  if (c.mv?.hold && !K[K.length - 1].fn && K.length > 2) u = Math.min(u, K[K.length - 2].u);
  let i = 1; while (i < K.length - 1 && u > K[i].u) i++;
  const a = K[i - 1], b = K[i], span = b.u - a.u, w = b.e(span > 1e-6 ? clamp((u - a.u) / span) : 1);
  if (!KA) { KA = new Pose(P.B, new Float32Array(SIZE)); KB = new Pose(P.B, new Float32Array(SIZE)); }
  KA.B = KB.B = P.B; KA.c = KB.c = c;
  if (w >= 1 || a.fn === b.fn) { if (b.fn) b.fn(P, c); }
  else if (w <= 0) { if (a.fn) a.fn(P, c); }
  else {
    KA.copy(P); KB.copy(P); if (a.fn) a.fn(KA, c); if (b.fn) b.fn(KB, c);
    mix(P.v, KA.v, KB.v, w);
  }
  d.over?.(P, u, c);
  return P;
}
