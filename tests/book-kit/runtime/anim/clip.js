// Decoder and sampler for packed clips (written by py/anim/codec.py).
import { NB, NCH, B, BODY, CHANNELS, Pose, refSkel } from './skeleton.js';

const QS = 1 / 8191, PS = 1 / 1000, YS = 1 / 2000, CS = 1 / 255;
export const decoded = new Set();
let kt = new Int32Array(512), kv = new Float32Array(2048);

class Reader {
  constructor(u8, o) { this.b = u8; this.o = o; }
  v() { let r = 0, s = 0, c; do { c = this.b[this.o++]; r |= (c & 127) << s; s += 7; } while (c & 128); return r; }
  z() { const v = this.v(); return v & 1 ? -((v + 1) >> 1) : v >> 1; }
}

function track(r, n, dst, stride, at, dim, scale, rot) {
  const cnt = r.v();
  if (cnt > kt.length) { kt = new Int32Array(cnt * 2); kv = new Float32Array(cnt * 8); }
  let f = 0; kt[0] = 0;
  for (let k = 1; k < cnt; k++) { f += r.v(); kt[k] = f; }
  const D = rot ? 4 : dim;
  for (let d = 0; d < dim; d++) {
    let v = 0; const sc = scale.length ? scale[d] : scale;
    for (let k = 0; k < cnt; k++) { v += r.z(); kv[k * D + d] = v * sc; }
  }
  if (rot) {
    for (let k = 0; k < cnt; k++) {
      const i = k * 4; kv[i + 3] = Math.sqrt(Math.max(0, 1 - kv[i] * kv[i] - kv[i + 1] * kv[i + 1] - kv[i + 2] * kv[i + 2]));
      if (k && kv[i] * kv[i - 4] + kv[i + 1] * kv[i - 3] + kv[i + 2] * kv[i - 2] + kv[i + 3] * kv[i - 1] < 0) for (let d = 0; d < 4; d++) kv[i + d] = -kv[i + d];
    }
  }
  if (!dst) return;
  for (let k = 0; k < cnt - 1; k++) {
    const a = kt[k], b = kt[k + 1], inv = 1 / (b - a), ka = k * D;
    for (let i = a; i < b; i++) {
      const t = (i - a) * inv, o = i * stride + at;
      for (let d = 0; d < D; d++) dst[o + d] = kv[ka + d] + (kv[ka + D + d] - kv[ka + d]) * t;
      if (rot) { const l = 1 / Math.sqrt(dst[o] * dst[o] + dst[o + 1] * dst[o + 1] + dst[o + 2] * dst[o + 2] + dst[o + 3] * dst[o + 3]); dst[o] *= l; dst[o + 1] *= l; dst[o + 2] *= l; dst[o + 3] *= l; }
    }
  }
  const ka = (cnt - 1) * D;
  for (let i = kt[cnt - 1]; i < n; i++) for (let d = 0; d < D; d++) dst[i * stride + at + d] = kv[ka + d];
}

export class Clip {
  constructor(name, m, bin = null, layout = null) {
    this.name = name; this.m = m; this.n = Math.max(2, m.n); this.dur = m.dur || 1 / 30; this.loop = !!m.loop;
    this.rate = (this.n - 1) / this.dur; this.bin = bin; this.layout = layout;
    this.q = this.p = this.c = this.rm = null; this.used = 0;
  }
  decode() {
    if (this.q) return this;
    const n = this.n, m = this.m, r = new Reader(this.bin, m.o), L = this.layout;
    this.q = new Float32Array(n * NB * 4); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * NCH);
    track(r, n, this.p, 3, 0, 3, PS, false);
    if (m.rm) { this.rm = new Float32Array(n * 4); track(r, n, this.rm, 4, 0, 4, [PS, PS, PS, YS], false); }
    if (L) for (let i = 0; i < n * NB; i++) this.q[i * 4 + 3] = 1;
    const nb = L ? L.bones.length : NB, nc = L ? L.ch.length : NCH;
    for (let b = 0; b < nb; b++) { const t = L ? L.bones[b] : b; track(r, n, t < 0 ? null : this.q, NB * 4, t * 4, 3, QS, true); }
    for (let c = 0; c < nc; c++) { const t = L ? L.ch[c] : c; track(r, n, t < 0 ? null : this.c, NCH, t, 1, CS, false); }
    decoded.add(this);
    return this;
  }
  get bytes() { return this.q ? this.q.byteLength + this.p.byteLength + this.c.byteLength : 0; }
  release() { if (!this.bin) return; this.q = this.p = this.c = this.rm = null; decoded.delete(this); }

  wrap(t) { if (this.loop) { t %= this.dur; return t < 0 ? t + this.dur : t; } return t < 0 ? 0 : t > this.dur ? this.dur : t; }

  // Sample into a Pose in reference space. Catmull-Rom keeps slow motion free of kinks.
  sample(t, out, cubic = true, loop = this.loop) {
    if (!this.q) this.decode();
    this.used = ++Clip.clock;
    const n = this.n, last = n - 1;
    let f = t * this.rate;
    if (loop) { f %= last; if (f < 0) f += last; } else if (f < 0) f = 0; else if (f > last) f = last;
    let i1 = Math.floor(f); if (i1 >= last) i1 = last - 1;
    const u = f - i1, i2 = i1 + 1, Q = this.q, P = this.p, C = this.c, S = NB * 4, oq = out.q, a1 = i1 * S, a2 = i2 * S;
    if (cubic && n > 3) {
      let i0 = i1 - 1, i3 = i2 + 1;
      if (i0 < 0) i0 = loop ? last - 1 : 0;
      if (i3 > last) i3 = loop ? 1 : last;
      const u2 = u * u, u3 = u2 * u;
      const w0 = -0.5 * u3 + u2 - 0.5 * u, w1 = 1.5 * u3 - 2.5 * u2 + 1, w2 = -1.5 * u3 + 2 * u2 + 0.5 * u, w3 = 0.5 * u3 - 0.5 * u2;
      const a0 = i0 * S, a3 = i3 * S;
      for (let b = 0; b < S; b += 4) {
        const x1 = Q[a1 + b], y1 = Q[a1 + b + 1], z1 = Q[a1 + b + 2], q1 = Q[a1 + b + 3];
        const s0 = Q[a0 + b] * x1 + Q[a0 + b + 1] * y1 + Q[a0 + b + 2] * z1 + Q[a0 + b + 3] * q1 < 0 ? -w0 : w0;
        const s2 = Q[a2 + b] * x1 + Q[a2 + b + 1] * y1 + Q[a2 + b + 2] * z1 + Q[a2 + b + 3] * q1 < 0 ? -w2 : w2;
        const s3 = Q[a3 + b] * x1 + Q[a3 + b + 1] * y1 + Q[a3 + b + 2] * z1 + Q[a3 + b + 3] * q1 < 0 ? -w3 : w3;
        const x = Q[a0 + b] * s0 + x1 * w1 + Q[a2 + b] * s2 + Q[a3 + b] * s3, y = Q[a0 + b + 1] * s0 + y1 * w1 + Q[a2 + b + 1] * s2 + Q[a3 + b + 1] * s3;
        const z = Q[a0 + b + 2] * s0 + z1 * w1 + Q[a2 + b + 2] * s2 + Q[a3 + b + 2] * s3, w = Q[a0 + b + 3] * s0 + q1 * w1 + Q[a2 + b + 3] * s2 + Q[a3 + b + 3] * s3;
        const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
        oq[b] = x * l; oq[b + 1] = y * l; oq[b + 2] = z * l; oq[b + 3] = w * l;
      }
      for (let d = 0; d < 3; d++) out.p[d] = P[i0 * 3 + d] * w0 + P[i1 * 3 + d] * w1 + P[i2 * 3 + d] * w2 + P[i3 * 3 + d] * w3;
    } else {
      const r = 1 - u;
      for (let b = 0; b < S; b += 4) {
        const x1 = Q[a1 + b], y1 = Q[a1 + b + 1], z1 = Q[a1 + b + 2], q1 = Q[a1 + b + 3];
        const s = Q[a2 + b] * x1 + Q[a2 + b + 1] * y1 + Q[a2 + b + 2] * z1 + Q[a2 + b + 3] * q1 < 0 ? -u : u;
        const x = x1 * r + Q[a2 + b] * s, y = y1 * r + Q[a2 + b + 1] * s, z = z1 * r + Q[a2 + b + 2] * s, w = q1 * r + Q[a2 + b + 3] * s;
        const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
        oq[b] = x * l; oq[b + 1] = y * l; oq[b + 2] = z * l; oq[b + 3] = w * l;
      }
      for (let d = 0; d < 3; d++) out.p[d] = P[i1 * 3 + d] + (P[i2 * 3 + d] - P[i1 * 3 + d]) * u;
    }
    for (let d = 0; d < NCH; d++) out.c[d] = C[i1 * NCH + d] + (C[i2 * NCH + d] - C[i1 * NCH + d]) * u;
    return out;
  }

  // Accumulated root motion [x,y,z,yaw] at time t.
  rootAt(t, out = [0, 0, 0, 0]) {
    if (!this.m.rm && !this.rm) { out[0] = out[1] = out[2] = out[3] = 0; return out; }
    if (!this.q) this.decode();
    const last = this.n - 1; let f = t * this.rate; f = f < 0 ? 0 : f > last ? last : f;
    let i = Math.floor(f); if (i >= last) i = last - 1; const u = f - i, R = this.rm;
    for (let d = 0; d < 4; d++) out[d] = R[i * 4 + d] + (R[i * 4 + 4 + d] - R[i * 4 + d]) * u;
    return out;
  }
  event(name) { const e = this.m.events?.find(e => e[1] === name); return e ? e[0] : -1; }
  get hit() { return this.m.hits?.[0]?.t ?? -1; }
  // Time of the drawn-back pose before contact: where the striking limb is furthest from where it lands.
  get windup() {
    if (this._wind !== undefined) return this._wind;
    if (this.m.windup != null) return (this._wind = this.m.windup);
    const hit = this.hit; if (hit < 0) return (this._wind = -1);
    const b = (B[this.m.hits[0].limb] ?? B.handR) * 3, P = new Pose(), at = t => { refSkel.fk(this.sample(t, P, false, false)); const w = refSkel.wp; return [w[b] - w[9], w[b + 1] - w[10], w[b + 2] - w[11]]; };
    const end = at(hit); let best = Math.max(0.02, hit - Math.min(0.14, hit * 0.4)), bd = -1;
    for (let i = 0; i <= 24; i++) {
      const t = hit * (0.25 + 0.6 * i / 24), p = at(t), d = Math.hypot(p[0] - end[0], p[1] - end[1], p[2] - end[2]);
      if (d > bd * 1.02) { bd = d; best = t; }
    }
    return (this._wind = Math.min(best, hit - Math.min(0.06, hit * 0.2)));
  }
}
Clip.clock = 0;

export function readClips(pack) {
  const m = pack.meta;
  if (m.kind !== 'anim') throw new Error('not an anim pack');
  let layout = null;
  if (m.bones.join() !== BODY.join() || m.channels.join() !== CHANNELS.join()) layout = { bones: m.bones.map(b => BODY.indexOf(b)), ch: m.channels.map(c => CHANNELS.indexOf(c)) };
  const out = {};
  for (const name in m.clips) out[name] = new Clip(name, m.clips[name], pack.arrays.data, layout);
  return out;
}

// A clip built at runtime from frames in reference space: { name, dur, loop, q, p, c?, rm?, ...meta }.
export function makeClip(def) {
  const n = def.p.length / 3, { q, p, c, rm, name, ...m } = def;
  const clip = new Clip(name, { ...m, n, rm: rm ? 1 : 0 });
  clip.q = Float32Array.from(q); clip.p = Float32Array.from(p);
  if (c) clip.c = Float32Array.from(c);
  else { clip.c = new Float32Array(n * NCH); const d = new Pose().c; for (let i = 0; i < n; i++) clip.c.set(d, i * NCH); }
  if (rm) clip.rm = Float32Array.from(rm);
  return clip;
}

// Free the least recently used decoded clips above a byte budget.
export function trimDecoded(budget) {
  let total = 0; for (const c of decoded) total += c.bytes;
  if (total <= budget) return total;
  for (const c of [...decoded].sort((a, b) => a.used - b.used)) { if (total <= budget * 0.8) break; total -= c.bytes; c.release(); }
  return total;
}
