// Recorded motion from assets/anims.bin and assets/anim/*.bin, sampled into poses.
// Packs are written by tests/big-lebowski/art/anim/encode.py. Clips decode the first time they are sampled.
import { NB, HC, Pose } from './skeleton.js';

export const LIB = { clips: {}, alias: {}, packs: new Set(), live: [], bank: { m: {}, f: {}, x: {} } };

const ALIAS = { kneel: 'u_kneel', aim: 'u_aim', aimUp: 'u_aimUp', shoot: 'u_shoot', push: 'u_push', drive: 'u_drive', fall: 'u_fall', hit: 'u_hit',
  reach: 'u_interact', pick: 'u_pick', sneak: 'u_sneak', sneakIdle: 'u_sneakIdle', sitTalk: 'u_sitTalk', wade: 'u_wade', swing: 'u_swing',
  arms: 'u_arms', phone: 'u_phone', no: 'u_no', yes: 'u_yes', getup: 'u_getup', carry: 'u_carry', eat: 'u_consume',
  rail: 'u_rail', chop: 'u_chop', air: 'u_jump', jig: 'u_dance', throw: 'u_throw', punch: 'u_punch' };

const QS = 1 / 2047, PS = 1 / 2000, HS = 1 / 127, NX = 16, S4 = NB * 4;
// Decoded frames kept before the least recently used are let go.
export const BUDGET = { frames: 90000, held: 0 };
let stamp = 0;

/** Adds the clips of a pack. */
export function loadClips(an, id = 'core') {
  if (LIB.packs.has(id)) return LIB;
  LIB.packs.add(id);
  const src = { lo: an.v.lo, hi: an.v.hi };
  for (const k in an.clips) {
    const m = an.clips[k], c = { ...m, name: k, src, q: null, r: null, x: null, used: 0 };
    c.dur = Math.max(1, c.n - 1) / c.fps; c.y = m.y ?? 1;
    LIB.clips[k] = c;
  }
  if (an.alias) Object.assign(LIB.alias, an.alias);
  if (an.bank) for (const k in an.bank) { const L = an.bank[k].map(n => LIB.clips[n]); for (const c of L) c.group = k; (LIB.bank[an.sex || 'x'][k] ||= []).push(...L); }
  for (const k in merged) delete merged[k];
  return LIB;
}

function decode(c) {
  const { lo, hi } = c.src, n = c.n; let [a, b] = c.o;
  const bits = []; for (let i = c.m.length - 1; i >= 0; i--) { const v = parseInt(c.m[i], 16); for (let j = 0; j < 4; j++) bits.push((v >> j) & 1); }
  const q = new Float32Array(n * S4), r = new Float32Array(n * 3), x = new Float32Array(n * NX);
  let k = 0;
  const track = (out, stride, at, dim, scale) => {
    const len = bits[k++] ? n : 1;
    for (let d = 0; d < dim; d++) {
      let v = 0;
      for (let i = 0; i < len; i++) { let s = lo[a++]; if (s === -128) s = hi[b++]; v += s; out[i * stride + at + d] = v * scale; }
      if (len === 1) for (let i = 1; i < n; i++) out[i * stride + at + d] = v * scale;
    }
  };
  track(r, 3, 0, 3, PS);
  for (let i = 0; i < NB; i++) track(q, S4, i * 4, 4, QS);
  for (let i = 0; i < NX; i++) track(x, NX, i, 1, HS);
  for (let i = 0; i < q.length; i += 4) { const l = 1 / (Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; }
  c.q = q; c.r = r; c.x = x;
  LIB.live.push(c); BUDGET.held += n;
  if (BUDGET.held > BUDGET.frames) {
    LIB.live.sort((p, o) => o.used - p.used);
    while (BUDGET.held > BUDGET.frames * 0.7 && LIB.live.length > 1) {
      const o = LIB.live.pop(); if (o === c) { LIB.live.unshift(o); break; }
      o.q = o.r = o.x = null; BUDGET.held -= o.n;
    }
  }
  return c;
}

const merged = {};
/** The performances of one group ('talk.calm') for a body of this sex. Shared ones join both; a group one sex lacks is borrowed. */
export function bank(sex, key) {
  const id = sex + key; let L = merged[id];
  if (L) return L;
  const B = LIB.bank; L = [...(B[sex]?.[key] || []), ...(B.x[key] || [])];
  if (!L.length) L = B[sex === 'm' ? 'f' : 'm'][key] || [];
  return (merged[id] = L);
}

const named = n => LIB.clips[n] || LIB.clips[LIB.alias[n]] || null;
export function findClip(sex, name) {
  return named(name) || named(`${sex}_${name}`) || named(ALIAS[name]) || named(`m_${name}`) || named(`f_${name}`) || null;
}
export const clipFor = (sex, name) => findClip(sex, name) || named(`${sex}_idle`) || named('m_idle');

/** Samples clip c at time t into pose, blended by w. Root is scaled by `hip` (metres). */
export function sample(c, t, pose, hip, w = 1, hands = true) {
  if (w <= 0) return pose;
  c.used = ++stamp;
  if (!c.q) decode(c);
  const last = c.n - 1;
  let f = t * c.fps;
  if (c.loop) { f %= last; if (f < 0) f += last; } else f = f < 0 ? 0 : f > last ? last : f;
  let i0 = Math.floor(f); if (i0 >= last) i0 = last - 1;
  const u = f - i0, R = c.q, A = i0 * S4, O = A + S4, out = pose.q, v = 1 - u;
  for (let k = 0; k < S4; k += 4) {
    const a = A + k, o = O + k;
    let x = R[a] * v + R[o] * u, y = R[a + 1] * v + R[o + 1] * u, z = R[a + 2] * v + R[o + 2] * u, ww = R[a + 3] * v + R[o + 3] * u;
    if (w < 1) {
      const sg = x * out[k] + y * out[k + 1] + z * out[k + 2] + ww * out[k + 3] < 0 ? -w : w, g = 1 - w;
      x = out[k] * g + x * sg; y = out[k + 1] * g + y * sg; z = out[k + 2] * g + z * sg; ww = out[k + 3] * g + ww * sg;
    }
    const l = 1 / (Math.sqrt(x * x + y * y + z * z + ww * ww) || 1);
    out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = ww * l;
  }
  const r = c.r, ra = i0 * 3;
  for (let i = 0; i < 3; i++) { const p = (r[ra + i] * v + r[ra + 3 + i] * u) * hip; pose.p[i] += (p - pose.p[i]) * w; }
  if (hands) {
    const X = c.x, xa = i0 * NX, pc = pose.c;
    for (let i = 0; i < HC * 2; i++) pc[i] += (X[xa + i] * v + X[xa + NX + i] * u - pc[i]) * w;
  }
  return pose;
}

/** One of a clip's two extra channels at time t: how engaged each hand is in a gesture. */
export function extra(c, t, i) {
  if (!c.q) { c.used = ++stamp; decode(c); }
  const last = c.n - 1; let f = t * c.fps;
  if (c.loop) { f %= last; if (f < 0) f += last; } else f = f < 0 ? 0 : f > last ? last : f;
  const i0 = Math.min(last - 1, Math.floor(f)), u = f - i0, a = i0 * NX + 14 + i;
  return c.x[a] + (c.x[a + NX] - c.x[a]) * u;
}

/** Mean pose of a clip, for additive layering. */
export function meanPose(c) {
  if (!c.mean) {
    const p = new Pose(), q = new Pose(); sample(c, 0, p, 1);
    const n = Math.min(c.n, 32);
    for (let i = 1; i < n; i++) { sample(c, (i / n) * c.dur, q, 1); p.blend(q, 1 / (i + 1)); }
    c.mean = p;
  }
  return c.mean;
}
