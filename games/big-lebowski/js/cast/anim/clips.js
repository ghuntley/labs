// Recorded motion from assets/anims.bin, sampled into poses.
import { BODY, NB, HC, Pose } from './skeleton.js';
import { HAND_POSES } from './hands.js';

export const LIB = { clips: {}, rot: null, root: null, nt: 0, map: null, fing: [] };

const ALIAS = { kneel: 'u_kneel', aim: 'u_aim', aimUp: 'u_aimUp', shoot: 'u_shoot', push: 'u_push', drive: 'u_drive', fall: 'u_fall', hit: 'u_hit',
  reach: 'u_interact', pick: 'u_pick', sneak: 'u_sneak', sneakIdle: 'u_sneakIdle', sitTalk: 'u_sitTalk', wade: 'u_wade', swing: 'u_swing',
  arms: 'u_arms', phone: 'u_phone', no: 'u_no', yes: 'u_yes', getup: 'u_getup', carry: 'u_carry', eat: 'u_consume',
  rail: 'u_rail', chop: 'u_chop', air: 'u_jump', jig: 'u_dance', throw: 'u_throw', punch: 'u_punch' };

export function loadClips(an) {
  const nt = LIB.nt = an.tracks.length;
  LIB.rot = Float32Array.from(an.v.rot, v => v / 32767); LIB.root = Float32Array.from(an.v.root, v => v / 8000);
  LIB.map = Int8Array.from(BODY, n => an.tracks.indexOf(n));
  LIB.fing = ['L', 'R'].map(s => ['fingers' + s, 'fingers2' + s, 'thumb' + s].map(n => an.tracks.indexOf(n)));
  LIB.clips = {};
  for (const k in an.clips) {
    const c = { ...an.clips[k], name: k }; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps;
    // mean height of the hips, and how far the lowest ankle sits in the clip on the reference body
    let y = 0; for (let i = 0; i < c.n; i++) y += LIB.root[(c.s + i) * 3 + 1]; c.y = y / c.n;
    LIB.clips[k] = c;
  }
  return LIB;
}

export function findClip(sex, name) {
  const C = LIB.clips;
  return C[name] || C[`${sex}_${name}`] || C[ALIAS[name]] || C[`m_${name}`] || C[`f_${name}`] || null;
}
export const clipFor = (sex, name) => findClip(sex, name) || LIB.clips[`${sex}_idle`] || LIB.clips.m_idle;

// Curl of a recorded hand, 0 straight .. 1 fist.
function curl(R, o, o2) {
  const a = 2 * Math.acos(Math.min(1, Math.abs(R[o + 3]))) + 2 * Math.acos(Math.min(1, Math.abs(R[o2 + 3])));
  return Math.max(0.08, Math.min(0.95, a / 2.6));
}

/** Samples clip c at time t into pose, blended by w. Root is scaled by `hip` (metres). */
export function sample(c, t, pose, hip, w = 1, hands = true) {
  if (w <= 0) return pose;
  let f = t * c.fps, i0, i1;
  if (c.loop) { f = ((f % c.n) + c.n) % c.n; i0 = Math.floor(f); i1 = (i0 + 1) % c.n; }
  else { f = Math.min(Math.max(f, 0), c.n - 1); i0 = Math.floor(f); i1 = Math.min(i0 + 1, c.n - 1); }
  const u = f - i0, R = LIB.rot, nt = LIB.nt, A = (c.s + i0) * nt * 4, O = (c.s + i1) * nt * 4, out = pose.q;
  for (let b = 0; b < NB; b++) {
    const m = LIB.map[b] * 4, a = A + m, o = O + m, k = b * 4;
    let x = R[a], y = R[a + 1], z = R[a + 2], ww = R[a + 3];
    const s = x * R[o] + y * R[o + 1] + z * R[o + 2] + ww * R[o + 3] < 0 ? -u : u;
    x = x * (1 - u) + R[o] * s; y = y * (1 - u) + R[o + 1] * s; z = z * (1 - u) + R[o + 2] * s; ww = ww * (1 - u) + R[o + 3] * s;
    if (w < 1) {
      const sg = x * out[k] + y * out[k + 1] + z * out[k + 2] + ww * out[k + 3] < 0 ? -w : w;
      x = out[k] * (1 - w) + x * sg; y = out[k + 1] * (1 - w) + y * sg; z = out[k + 2] * (1 - w) + z * sg; ww = out[k + 3] * (1 - w) + ww * sg;
    }
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + ww * ww) || 1);
    out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = ww * l;
  }
  const r = LIB.root, ra = (c.s + i0) * 3, rb = (c.s + i1) * 3;
  for (let i = 0; i < 3; i++) { const v = (r[ra + i] + (r[rb + i] - r[ra + i]) * u) * hip; pose.p[i] += (v - pose.p[i]) * w; }
  if (hands) for (let h = 0; h < 2; h++) {
    const F = LIB.fing[h], k = curl(R, A + F[0] * 4, A + F[1] * 4), at = h * HC, base = HAND_POSES.relaxed;
    for (let i = 0; i < HC; i++) {
      const v = i === 0 ? 0.2 + k * 0.5 : i < 5 ? Math.min(1, k * 0.85 + (i - 1) * 0.05) : i === 5 ? base[5] * (1 - k) : 0.2 + k * 0.6;
      pose.c[at + i] += (v - pose.c[at + i]) * w;
    }
  }
  return pose;
}

/** Mean pose of a clip, for additive layering. */
export function meanPose(c) {
  if (!c.mean) {
    const p = new Pose(), q = new Pose(); sample(c, 0, p, 1);
    const n = Math.min(c.n, 24);
    for (let i = 1; i < n; i++) { sample(c, (i / n) * c.dur, q, 1); p.blend(q, 1 / (i + 1)); }
    c.mean = p;
  }
  return c.mean;
}
