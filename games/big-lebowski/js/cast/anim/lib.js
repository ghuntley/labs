// The registry of moves and the building blocks they share.
import { clamp, lerp, noise } from './math.js';
import { ss, env, snap, wave, mix3, outBack, seg } from './poser.js';
import { clipFor, sample, meanPose } from './clips.js';
import { Pose, CH } from './skeleton.js';
import { layer, additive, MASKS } from './blend.js';

export const MOVES = {};
/** A held pose. o: { clip, rate, fn(P, t, p, A), mask, seat, air, lie, still } */
export const pose = (name, o) => (MOVES[name] = { name, loop: true, dur: 4, clip: 'idle', mask: 'upper', ...o });
/** A gesture played once over `dur` seconds. */
export const once = (name, dur, o) => (MOVES[name] = { name, loop: false, dur, clip: 'idle', mask: 'upper', ...o });
export const clip = (name, c = name, o = {}) => pose(name, { clip: c, ...o });

// Common hand shapes, for the left hand.
export const PALM_UP = { f: [0.2, 0.1, 1], p: [0, 1, 0], g: 'open' };
export const PALM_DOWN = { f: [0, -0.1, 1], p: [0, -1, 0], g: 'flat' };
export const CUP = { f: [-0.4, 0.1, 1], p: [-1, 0, -0.4], g: 'glass' };
export const POINT = { f: [0, 0.05, 1], p: [-1, -0.3, 0], g: 'point' };
export const FIST = { f: [0, 0, 1], p: [-0.7, -0.7, 0], g: 'fist' };
export const STOP = { f: [0, 1, 0.1], p: [0, 0, 1], g: 'open' };
export const w = (o, k, more) => ({ ...o, w: k, ...more });

/** Envelope of a gesture: in by `a`, out over the last `b` seconds. */
export const io = (t, d, a = 0.25, b = 0.3) => env(t, 0, a, d - b, d);
/** The same with wind-up and overshoot. */
export const pop = (t, d, a = 0.4, b = 0.3, pre = 0.15, over = 0.12) => snap(t, 0, a, pre, over) * (1 - ss(d - b, d, t));
export const c01 = v => clamp(v, 0, 1);
export const n1 = (t, s = 0) => noise(t, s);

const tmp = new Pose();
/** Layers the upper body of a recorded clip. */
export function upper(P, A, name, t, k = 1, mask = 'upper', comp = 0.6) {
  const c = clipFor(A.sex, name); sample(c, t, tmp, P.hip0); tmp.c[CH.look] = 1;
  layer(P.pose, tmp, k, MASKS[mask], comp); P.dirty = true; return P;
}
/** Adds the motion of a recorded clip about its mean. */
export function life(P, A, name, t, k = 1, mask = 'upper') {
  const c = clipFor(A.sex, name); sample(c, t, tmp, 1); additive(P.pose, tmp, meanPose(c), k, MASKS[mask]); P.dirty = true; return P;
}
/** Breathing and small shifts. */
export function breathe(P, t, k = 1, s = 0) {
  P.rot('chest', wave(t, 0.27, s) * 0.012 * k, 0, 0);
  P.head(noise(t * 0.4, s + 1) * 0.04 * k, noise(t * 0.3, s + 2) * 0.08 * k, noise(t * 0.25, s + 3) * 0.03 * k);
  return P;
}
/** Hands resting on the thighs. */
export function onLap(P, u = 0.6, k = 1, which = -1) {
  for (let i = 0; i < 2; i++) if (which < 0 || which === i) P.reachTo(i, P.lap(i, u, 0.03), { f: [-0.2, -0.15, 1], p: [0, -1, -0.1], e: [0.6, -0.5, -0.6], g: 'relaxed', w: k });
  return P;
}
/** Conversational hand beats. Returns [x, y, z] offsets and an intensity. */
export function beat(t, s = 0, amp = 1) {
  const ph = noise(t * 0.5, s + 7), on = ss(-0.2, 0.4, ph);
  return [noise(t * 1.3, s) * 0.06 * amp, (Math.abs(Math.sin(t * 4.2 + s)) * 0.05 + noise(t * 0.9, s + 3) * 0.05) * amp, noise(t * 1.1, s + 5) * 0.05 * amp, on];
}
/** Talking hands in front of the chest. */
export function chatter(P, t, s = 0, amp = 1, k = 1, y = -0.22, g = 'open') {
  for (let i = 0; i < 2; i++) {
    const [x, dy, z, on] = beat(t, s + i * 11, amp);
    P.arm(i, [0.16 + x + 0.04 * amp, y + dy + 0.06 * on, 0.3 + z], { f: [0.1 + x * 3, 0.3, 1], p: [-0.6, 0.8, 0], g, w: k * (i ? 0.5 + 0.5 * on : on) });
  }
  return P;
}
export { clamp, lerp, ss, env, snap, wave, mix3, outBack, seg };
