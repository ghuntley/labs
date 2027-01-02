// Stances and hand placements shared by loops, actions and manners.
import { S, C, TAU, sm, mix, wob, sat, hash } from './puppet.js';
import { girth } from './shape.js';

// Hand orientations: f fingers, n palm.
export const O = {
  down: { f: [0, -0.2, 1], n: [0, -1, 0] },
  up: { f: [0, 0, 1], n: [0, 1, 0] },
  in: { f: [0, 0, 1], n: [-1, 0, 0] },
  out: { f: [0, 1, 0], n: [1, 0, 0] },
  fwd: { f: [0, 1, 0], n: [0, 0, 1] },          // palm out, fingers up
  back: { f: [0, 1, 0], n: [0, 0, -1] },        // palm to the body, fingers up
  self: { f: [-1, 0.2, 0], n: [0, 0, -1] },     // flat on the chest
  hang: { f: [0, -1, 0.1], n: [-1, 0, 0] },
  hold: { up: [0, 1, 0], fw: [-0.3, 0, 1], g: 'hold' },
  aim: { up: [0, 1, 0.15], fw: [0, -0.15, 1], g: 'gun' },
};
export const o = (base, extra) => ({ ...O[base], ...extra });
const E_OUT = [1, -0.3, -0.3], E_DOWN = [0.4, -1, -0.2], E_FWD = [0.3, -1, 0.4];
// `touch` marks a hand that rests on the body, meets the other or points: it goes all the way or not at all.

// Where the surface of this body lies, in the units of a frame. Authored values stand for a middling body.
const side = (p, y, x) => { const S_ = p.shape; if (!p.soft) return x; const r = girth(S_, p.k.leg + y * p.u, 1.57) + 0.015 * p.u; return mix(x, r / (p.u * p.girth), 0.7); };
const front = (p, y, z) => {
  const S_ = p.shape; if (!p.soft) return z;
  const Y = p.mid[1] + y * p.ua, g = Math.max(girth(S_, Y, 0), girth(S_, Y + 0.05 * p.ua, 0.3), girth(S_, Y - 0.05 * p.ua, 0));
  const r = (S_.zc + g - p.mid[2] + 0.015 * p.ua) / (p.ua * p.deep);
  return r > z ? Math.min(z * 2, r) : mix(z, r, 0.7);
};
// Whether a hand can lie on this chest: mantles and great bellies leave no room for it.
export const chestFree = p => !p.soft || front(p, -0.12, 0.17) < 0.26;

export const onHips = (p, s, w = 1) => p.hand(s, side(p, 0.16, 0.19), 0.16, 0.02, { at: 'hips', f: [-0.3, -0.6, 0.7], n: [-1, 0, 0], e: [1, 0.1, -0.5], g: 'cup', w, touch: 1 });
export const hipsBoth = (p, w = 1) => { onHips(p, 'L', w); onHips(p, 'R', w); };
export const behind = (p, w = 1) => { p.hand('L', 0.03, 0.1, -0.2, { at: 'hips', f: [-1, -0.2, 0], n: [0, 0, -1], e: [1, -0.5, -0.3], g: 'cup', w, touch: 1 }); p.hand('R', 0.02, 0.12, -0.22, { at: 'hips', f: [-1, -0.2, 0], n: [0, 0, 1], e: [1, -0.5, -0.3], g: 'cup', w, touch: 1 }); };
export const clasp = (p, y = -0.36, z = 0.2, w = 1) => { p.hand('L', 0.02, y, z, { f: [-1, -0.3, 0.3], n: [0, 0.2, -1], g: 'cup', w, touch: 1, e: [1, -1, -0.2] }); p.hand('R', 0.02, y + 0.01, z + 0.02, { f: [-1, -0.3, 0.3], n: [0, 0.2, -1], g: 'cup', w, touch: 1, e: [1, -1, -0.2] }); };
export const crossed = (p, w = 1) => {
  p.hand('L', -0.13, -0.2, 0.2, { f: [-1, 0.3, -0.3], n: [0, 0, -1], e: [0.6, -1, 0.5], g: 'cup', w, touch: 1 });
  p.hand('R', -0.13, -0.17, 0.24, { f: [-1, 0.3, -0.3], n: [0, 0, -1], e: [0.6, -1, 0.5], g: 'cup', w, touch: 1 });
};
export const pockets = (p, w = 1) => p.both(0.17, 0.04, 0.08, { at: 'hips', f: [-0.4, -1, 0.2], n: [-1, 0, -0.3], e: [1, -0.3, -0.4], g: 'cup', w, touch: 1 });
export const onChest = (p, s = 'R', w = 1) => p.hand(s, 0.0, -0.12, front(p, -0.12, 0.17), { ...O.self, g: 'flat', w, touch: 1, e: E_OUT });
export const onBelly = (p, s = 'L', w = 1) => p.hand(s, 0.04, -0.36, front(p, -0.36, 0.2), { ...O.self, g: 'relax', w, touch: 1, e: E_OUT });
export const chin = (p, s = 'R', w = 1) => p.hand(s, 0.01, -0.15, 0.06, { at: 'head', f: [-0.3, 1, 0.1], n: [0, 0, -1], g: 'cup', e: E_FWD, w, touch: 1 });
export const toMouth = (p, s = 'R', w = 1, d = 0.05) => p.hand(s, 0.01, -0.01, d, { at: 'mouth', f: [-0.4, 1, -0.1], n: [0, 0, -1], g: 'cup', e: E_FWD, w, touch: 1 });
export const toBrow = (p, s = 'R', w = 1) => p.hand(s, 0.02, 0.04, 0.07, { at: 'head', f: [-0.5, 1, 0], n: [0, 0, -1], g: 'relax', e: E_FWD, w, touch: 1 });
export const cheeks = (p, w = 1) => p.both(0.1, -0.07, 0.0, { at: 'head', f: [0, 1, 0.2], n: [-1, 0, 0], g: 'open', e: E_FWD, w, touch: 1 });
export const salute = (p, w = 1, s = 'R') => p.hand(s, 0.09 * (p.def.meta?.faceK || 1), 0.02, 0.06 * (p.def.meta?.faceK || 1), { at: 'head', f: [-1, 0.6, -0.1], n: [0, -0.5, 0.8], g: 'flat', e: [1, -0.5, 0.2], w, touch: 1 });
export const pointAt = (p, s = 'R', w = 1, x = 0.05, y = 0.02, r = 0.6) => p.hand(s, x, y, r, { at: 'sh', f: [x * 0.5, y, 1], n: [-0.6, -1, 0], g: 'point', w, e: E_DOWN, touch: 1 });
export const fistUp = (p, s, x = 0.12, y = 0.45, z = 0.1, w = 1) => p.hand(s, x, y, z, { at: 'sh', f: [0, 1, 0.1], n: [-0.5, 0, 1], g: 'fist', e: [1, -0.5, 0], w });
export const openOut = (p, x = 0.36, y = -0.2, z = 0.3, w = 1) => p.both(x, y, z, { f: [0.5, 0.1, 1], n: [0, 1, 0.2], g: 'open', w });
export const hang = (p, w = 1, out = 0.18) => p.arms2(out, 0.03, 0.15, { w, g: 'relax' });
export const coverGroin = (p, w = 1) => { p.hand('L', 0.0, -0.08, 0.17, { at: 'hips', f: [-0.5, -1, 0], n: [0, 0, -1], g: 'flat', e: [1, -0.5, 0.2], w, touch: 1 }); p.hand('R', 0.0, -0.07, 0.2, { at: 'hips', f: [-0.5, -1, 0], n: [0, 0, -1], g: 'flat', e: [1, -0.5, 0.2], w, touch: 1 }); };
export const pray = (p, y = -0.12, z = 0.28, w = 1) => p.both(0.025, y, z, { f: [0, 1, 0.4], n: [-1, 0, 0], g: 'flat', w, touch: 1, e: [1, -1, 0] });

// ---------------------------------------------------------------- whole-body stances
export const stance = (p, wide = 0.13, drop = 0.02, split = 0) => { p.move(0, -drop, 0); p.foot('L', wide, 0, split); p.foot('R', wide, 0, -split); };
// Seated on a 0.45 m seat, hips over the mark.
export function seated(p, c, o = {}) {
  if (c.over) return null;   // a seated take already holds the body
  const tall = p.k.leg * p.scale;
  const y = 0.45 + 0.11 * Math.min(1.3, tall / 0.9);
  p.erect(0.6);
  p.hipAt(y, -0.02 + (o.z || 0), 0, true);
  const reach = p.k.legL * p.scale, thigh = p.k.len[19] * p.scale, shin = p.k.len[20] * p.scale + p.ankle * p.scale;
  const fz = thigh * 0.95 + (o.fz || 0), lift = Math.max(0, y - 0.03 - shin);
  const wx = Math.max(0.11, p.hipW * p.scale * 1.15) + (o.wide || 0);
  p.foot('L', wx, lift, fz + 0.03, { real: true, k: [0.15 + (o.wide || 0) * 3, 0.6, 1], y: 0.15 });
  p.foot('R', wx, lift, fz - 0.02, { real: true, k: [0.15 + (o.wide || 0) * 3, 0.6, 1], y: 0.15 });
  return { y, reach };
}
export const lap = (p, w = 1) => p.both(0.13, 0.1, 0.24, { at: 'hips', f: [-0.2, -0.2, 1], n: [0, -1, 0], g: 'relax', w, e: [0.6, -0.6, -0.6] });
// Flat on the back, head toward -z.
export function supine(p, lift = 0.12) { p.free(); p.erect(1, true); p.hipAt(lift, 0.1); p.lie(-1.52, 0, 0); }
export function prone(p, lift = 0.13) { p.free(); p.erect(1, true); p.hipAt(lift, -0.1); p.lie(1.52, 0, 0); }
export function kneel1(p) {
  p.erect(0.7); p.hipAt(0.5, 0);
  p.foot('L', 0.14, 0, 0.36, { k: [0.1, 1, 0.6] }); p.foot('R', 0.13, 0.04, -0.42, { k: [0, -1, 0.3], p: 1.1, toe: 1 });
}
export function kneel2(p, h = 0.46) {
  p.erect(0.7); p.hipAt(h, -0.05);
  p.feet(0.13, 0.0, -0.4, { k: [0.1, -1, 0.5], p: 1.5 });
}
export function squat(p, h = 0.55, wide = 0.18) { p.erect(0.6); p.hipAt(h, -0.08); p.foot('L', wide, 0, 0.1, { y: 0.35 }); p.foot('R', wide, 0, -0.08, { y: 0.35 }); }

// A fighting stance.
export function fight(p, t, k = 1) {
  const b = S(t * 5) * 0.012 * k;
  p.erect(0.8); p.hipAt(0.82 + b, 0); p.tilt(0.05, -0.45, 0);
  p.foot('L', 0.1, 0, 0.24, { y: -0.1 }); p.foot('R', 0.2, 0, -0.22, { y: 0.7, p: 0.15 });
  p.lean(0.12, 0, 0.15); p.head(0.05, 0.3, 0);
}
// Procedural stepping in place or on the move. ph in cycles.
export function step(p, ph, stride = 0.3, lift = 0.1, wide = 0.12, o = {}) {
  for (const [s, off] of [['L', 0], ['R', 0.5]]) {
    const u = ((ph + off) % 1 + 1) % 1, duty = o.duty || 0.6;
    let z, y = 0, pitch = 0;
    if (u < duty) { z = stride * (0.5 - u / duty); pitch = u / duty > 0.8 ? (u / duty - 0.8) * 2 : 0; }
    else { const v = (u - duty) / (1 - duty); z = stride * (-0.5 + sm(v)); y = S(v * Math.PI) * lift; pitch = mix(0.4, -0.2, v); }
    p.foot(s, wide, y, z + (o.z || 0), { p: pitch * (o.roll ?? 1), y: o.yaw ?? 0.1, k: o.k });
  }
}
// A high-stepping parade march.
export function march(p, c, k = 1) {
  const ph = c.mv > 0.2 ? c.ph : c.t * 1.0, s = S(ph * TAU);
  if (c.mv <= 0.2) { p.erect(0.8); p.hipAt(0.9 + Math.abs(s) * 0.03, 0); p.foot('L', 0.12, Math.max(0, s) * 0.3 * k, 0.12 * Math.max(0, s), { k: [0, 0.6, 1] }); p.foot('R', 0.12, Math.max(0, -s) * 0.3 * k, 0.12 * Math.max(0, -s), { k: [0, 0.6, 1] }); }
  p.lean(-0.08 * k, s * 0.05 * k, s * 0.15 * k); p.head(-0.08 * k);
  p.arm('L', 0.15, -s * 0.9 * k, 0.3 + Math.max(0, -s) * 1.0, { g: 'fist', w: k }); p.arm('R', 0.15, s * 0.9 * k, 0.3 + Math.max(0, s) * 1.0, { g: 'fist', w: k });
}
