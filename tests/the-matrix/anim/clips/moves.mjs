// Building blocks for keyed martial arts.
import { P, mir, GUARD, O, W, H, Mv, Air, AirP, UP, DN, FW, BK, LF, RT, add, sub, mul, K, anim, solve } from './common.mjs';

export const G = GUARD;
// Derive a pose from the guard (or another base).
export const g = (o, base = G) => P(base, o);

// Striking hands in world space. side 'L'|'R'.
const sg = s => (s === 'L' ? 1 : -1);
export const fist = (s, at, o = {}) => W(at, { f: 'fist', dir: FW, palm: o.palm || [-0.7 * sg(s), -0.7, 0], pole: [0.5 * sg(s), -1, -0.2], ...o });
export const palmS = (s, at, o = {}) => W(at, { f: 'knife', dir: [0, 1, 0.25], palm: FW, pole: [0.5 * sg(s), -1, -0.2], ...o });
export const knife = (s, at, dir, palm, o = {}) => W(at, { f: 'knife', dir, palm, pole: [0.7 * sg(s), -1, 0], ...o });
// Chambered fist at the hip, palm up.
export const chamber = (s, o = {}) => H([0.2 * sg(s), 1.1, 0.12], { f: 'fist', dir: FW, palm: UP, pole: [0.4 * sg(s), -0.5, -1], ...o });
// Tight guard by the chin.
export const chin = (s, o = {}) => H([0.1 * sg(s), 1.5, 0.2], { f: 'fist', dir: [0, 1, 0.3], palm: [-sg(s), 0, -0.3], pole: [0.3 * sg(s), -1, 0], ...o });
export const open = (s, at, o = {}) => W(at, { f: 'open', pole: [0.6 * sg(s), -1, -0.2], ...o });

// Kicking feet.
export const kickF = (at, o = {}) => Air(at, { dir: [0, 0.5, 1], up: [0, 0.8, -0.6], pole: [0, 1, 0.3], ...o }); // instep / ball
export const pushF = (at, o = {}) => Air(at, { dir: [0, 1, 0.25], up: [0, 0.2, -1], pole: [0, 1, 0.3], ...o }); // sole forward
export const foot = (at, dir, up, pole, o = {}) => Air(at, { dir, up, pole, ...o }); // dir: toes, up: toward the shin

// A strike timeline: guard -> [wind] -> hit -> hold -> [follow] -> guard.
// Player strikes leave the guard immediately; the weight lives in the hold and recovery.
export function strike(m, o) {
  const base = o.base || G, end = o.end || base, t = o.t ?? m.hit, hold = o.hold ?? Math.min(0.07, (m.dur - t) * 0.25);
  const keys = [[0, o.start || base]];
  if (o.wind) keys.push([o.windT ?? t * 0.45, o.wind, o.windE || 'out']);
  if (o.pre) keys.push(...o.pre);
  keys.push([t, o.hit, o.hitE || 'hit']);
  keys.push([t + hold, o.after || o.hit, 'out']);
  if (o.mid) keys.push([o.midT ?? t + hold + (m.dur - t - hold) * 0.45, o.mid, o.midE]);
  if (o.post) keys.push(...o.post);
  keys.push([m.dur, end, o.endE]);
  return K(m, keys, { lag: { hip: -0.025, spine: -0.012, head: 0.02 }, ...o.opt });
}
export const sh = (v, x, y, z) => [v[0] + x, v[1] + y, v[2] + z];

// ------------------------------------------------------------------ whole-body helpers
import { sym, legs, mx, Pv } from './common.mjs';
export const NOLAG = { lag: { hip: 0, spine: 0, head: 0.02 } };
export const RIGID = { lag: { hip: 0, spine: 0, head: 0 } };
// Body-relative limbs (rest-body coordinates), for airborne and tumbling poses.
export const arm = (at, o = {}) => H(at, { pole: [0.5, -0.6, -0.6], f: 'relaxed', ...o });
export const leg = (at, o = {}) => AirP(at, { pole: [0.1, 0.2, 1], pitch: 30, ...o });
export const arms = (at, o) => sym(arm(at, o));
export const bothLegs = (at, o) => legs(leg(at, o));
// An airborne body.
export const fly = (o, base) => P(base || FLYB, o);
import { STAND as _S } from './common.mjs';
const FLYB = P(_S, { fit: false, look: null, lookW: 0, ch: { look: 0 }, ...arms([0.3, 1.0, 0.05]), ...bothLegs([0.12, 0.12, 0]) });
export const AIRB = FLYB;
export const TUCK = { ...bothLegs([0.14, 0.62, 0.3], { pole: [0.1, 0.8, 1], pitch: 40 }), ...arms([0.16, 1.05, 0.38], { pole: [1, -0.3, 0], f: 'loose' }), spine: [35, 0, 0], head: [25, 0, 0] };
