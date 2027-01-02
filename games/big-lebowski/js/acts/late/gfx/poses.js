// Hand-set poses for the late set pieces. `fn` runs each frame with the person's `v` parameters.
// With the full cast present the richer moves in moves.js are used; these plainer ones cover its absence.
import { addPoses } from './common.js';

let native = null;
export function loadPoses(S) {
  if (!S.kit.Cast.sitTalk) { poses(S); return Promise.resolve(); }
  return (native ||= import('./moves.js').catch(e => { console.warn('late moves unavailable', e); poses(S); }));
}

const L = (w, e = [0.8, -0.8, -0.2], f = [0, 0.2, 1], p = [-1, 0, 0], c = 0.5) => [w, e, f, p, c];
const R = (w, e = [-0.8, -0.8, -0.2], f = [0, 0.2, 1], p = [1, 0, 0], c = 0.5) => [w, e, f, p, c];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const fn = f => (a, t, v) => { if (a.applyOver && a.reach) f(a, t, v || {}); };

export function poses(S) {
  const { mirror, both } = S.kit;
  addPoses(S, {
    // crowbar drawn back over the shoulder
    late_heave: { base: 'idle', fn: fn((a, t, v) => {
      const k = v.k || 0, j = Math.sin(t * 40) * 0.006 * k;
      a.applyOver({ spine: [-0.12 * k, -0.35 * k, 0], chest: [-0.1 * k, -0.25 * k, 0] }, 1);
      a.reach({ R: R(mix([-0.15, -0.2, 0.35], [-0.2, 0.38 + j, 0.05], k), [-1, -0.4, 0], [0, 1, 0.2], [1, 0, 0], 1.3), L: L(mix([-0.05, -0.25, 0.35], [-0.1, 0.32 + j, 0.12], k), [0.6, -0.6, 0.4], [-0.6, 0.8, 0], [-0.8, 0, 0.3], 1.3) }, 1);
    }) },
    late_smash: { base: 'idle', fn: fn((a, t, v) => {
      const k = Math.min(1, (v.k ?? 1));
      a.applyOver({ spine: [0.4 * k, 0.2 * k, 0], chest: [0.25 * k, 0.15 * k, 0], head: [-0.3 * k, 0, 0] }, 1);
      a.reach({ R: R(mix([-0.2, 0.38, 0.05], [-0.05, -0.3, 0.5], k), [-1, -0.5, 0], [0, -0.3, 1], [1, 0, 0], 1.3), L: L(mix([-0.1, 0.32, 0.12], [0.02, -0.33, 0.45], k), [1, -0.5, 0], [-0.3, -0.3, 1], [-1, 0, 0], 1.3) }, 1);
    }) },
    late_shield: { base: 'idle', over: { spine: [0.1, 0, 0], head: [-0.1, 0, 0] }, reach: both([[0.62, 0.12, 0.15], [0.5, -1, -0.2], [1, 0.3, 0.2], [0, 0, 1], 0.1]) },
    // five figures of earnest modern dance
    late_modern: { base: 'idle', full: mirror({ thighL: [0, 0, 0.12] }), y: 0.98, fn: fn((a, t, v) => {
      const m = v.m || 0, s = Math.sin(t * 2.2), c = Math.cos(t * 2.2), w = Math.sin(t * 4.2);
      const arm = (sg, p, f = [sg * 0.5, 0.5, 0.5]) => [[p[0] * sg, p[1], p[2]], [sg, -0.6, -0.3], f, [0, -0.5, 1], 0.1];
      let l, r, o;
      if (m === 0) { l = [0.45, 0.45 + s * 0.1, 0.1]; r = [0.5, -0.1 + c * 0.1, 0.3]; o = { spine: [0.1, 0.3 * s, 0.2 * c], chest: [-0.1, 0.2 * s, 0.1], head: [-0.4, 0.4 * s, 0.2] }; }
      else if (m === 1) { l = [0.6, 0.1 + w * 0.2, 0.1]; r = [0.6, 0.1 - w * 0.2, 0.1]; o = { spine: [0.15, 0, 0.25 * s], chest: [0.1, 0.3 * c, 0.15 * s], head: [0, -0.5 * c, 0.3 * s] }; }
      else if (m === 2) { l = [0.25, -0.1 + s * 0.1, 0.45]; r = [0.25, -0.1 - s * 0.1, 0.45]; o = { spine: [0.45 + s * 0.1, 0, 0.1 * c], chest: [0.35, 0, 0], head: [0.2, 0, 0], thighL: [-0.6, 0, 0.2], shinL: [1.0, 0, 0], footL: [-0.4, 0, 0], thighR: [-0.6, 0, -0.2], shinR: [1.0, 0, 0], footR: [-0.4, 0, 0] }; if (a.rp) a.rp[1] -= 0.12; }
      else if (m === 3) { l = [0.25, 0.6, 0.1]; r = [0.25, 0.6, 0.1]; o = { spine: [-0.2, 0, 0.1 * s], chest: [-0.2, 0, 0.1 * s], head: [-0.5, 0, 0] }; }
      else { l = [0.3 + w * 0.2, 0.3 + c * 0.25, 0.35]; r = [0.3 - w * 0.2, 0.2 - w * 0.3, 0.35]; o = { spine: [0.1, 0.4 * w, 0], chest: [0, 0.3 * w, 0.2 * s], head: [0.2 * w, -0.6 * s, 0] }; }
      a.applyOver(o, 1); a.reach({ L: arm(1, l), R: arm(-1, r) }, 1);
    }) },
    sitDesk: { base: 'sit', over: { spine: [0.55, 0, 0], chest: [0.35, 0, 0], head: [0.1, 0.9, 0] }, reach: both([[0.25, 0.1, 0.45], [1, 0, 0], [-0.8, 0.3, 0.5], [0, -1, 0], 0.4]) },
    sitStiff: { base: 'sit', reach: both([[0.16, -0.45, 0.3], [0.6, -1, -0.4], [0, -0.3, 1], [0, -1, 0], 0.3]) },
    kneelHammer: { base: 'idle', full: mirror({ thighL: [-0.35, 0, 0.1], shinL: [1.85, 0, 0], footL: [0.6, 0, 0], spine: [0.35, 0, 0], chest: [0.2, 0, 0], head: [0.3, 0, 0] }), y: 0.54, fn: fn((a, t, v) => {
      const k = v.k || 0;
      a.reach({ R: R([-0.15, -0.5 + k * 0.35, 0.45 - k * 0.1], [-1, -0.3, -0.3], [0.1, -0.4 + k, 1], [1, 0, 0], 1.3), L: v.phone ? L([0.12, 0.2, 0.06], [0.8, -1, 0.2], [-0.2, 1, 0], [-1, 0, 0], 0.9) : L([0.1, -0.5, 0.45], [1, -0.3, -0.3], [-0.2, -0.5, 1], [0, -1, 0], 0.4) }, 1);
    }) },
    late_toss: { base: 'idle', fn: fn((a, t, v) => {
      const k = v.k || 0, y = -0.45 + k * 0.95;
      a.applyOver({ spine: [0.3 - k * 0.4, 0, 0], head: [-0.5 * k, 0, 0] }, 1);
      a.reach({ L: L([0.3, y, 0.4], [1, -0.6, 0], [0, k, 1], [-0.5, 0.5, 0], 1.2), R: R([-0.3, y, 0.4], [-1, -0.6, 0], [0, k, 1], [0.5, 0.5, 0], 1.2) }, 1);
    }) },
    late_hold: { base: 'idle', fn: fn((a, t, v) => {
      const k = 0.08 + (v.k || 0) * 0.2;
      a.applyOver({ spine: [0.12, 0, 0] }, 1);
      a.reach({ L: L([k, -0.1, 0.4], [1, -0.6, 0], [0, 0.3, 1], [-1, 0, 0], 1.3), R: R([-k, -0.1, 0.4], [-1, -0.6, 0], [0, 0.3, 1], [1, 0, 0], 1.3) }, 1);
    }) },
    late_scatter: { base: 'idle', fn: fn((a, t, v) => {
      const k = v.k || 0;
      a.applyOver({ spine: [-0.08 * k, 0, 0], head: [-0.2 * k, 0, 0] }, 1);
      a.reach({ R: R(mix([-0.12, -0.15, 0.35], [-0.1, 0.35, 0.5], k), [-1, -0.6, 0], [0.2, 0.3, 1], [1, 0, 0], 0.8), L: L(mix([0.1, -0.2, 0.35], [0.1, 0.3, 0.5], k), [1, -0.6, 0], [-0.2, 0.3, 1], [-1, 0, 0], 0.8) }, 1);
    }) },
  });
}
