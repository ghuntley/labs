// The captured motion library (tests/blindsight/act/build.py) and inertial blending between clips.
import { NT, nlerp } from './skel.js';

const CH = NT * 3 + 3 + 8;

export class Library {
  constructor(pk) {
    this.clips = {}; const d = pk.v.d, Q = 1 / pk.q;
    for (const [name, c] of Object.entries(pk.clips)) {
      const n = c.n, N = n * CH, acc = new Float32Array(N);
      for (let ch = 0; ch < CH; ch++) { let v = 0; for (let f = 0; f < n; f++) { const i = c.o + ch * n + f; v += ((d[i] | (d[i + N] << 8)) << 16) >> 16; acc[f * CH + ch] = v; } }
      const q = new Float32Array(n * NT * 4), mid = new Float32Array(n * 3), curl = new Float32Array(n * 8);
      for (let f = 0; f < n; f++) {
        const o = f * CH;
        for (let b = 0; b < NT; b++) {
          const x = acc[o + b * 3] * Q, y = acc[o + b * 3 + 1] * Q, z = acc[o + b * 3 + 2] * Q, j = (f * NT + b) * 4;
          q[j] = x; q[j + 1] = y; q[j + 2] = z; q[j + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
        }
        for (let i = 0; i < 3; i++) mid[f * 3 + i] = acc[o + NT * 3 + i] / 2000;
        for (let i = 0; i < 8; i++) curl[f * 8 + i] = acc[o + NT * 3 + 3 + i] / 60;
      }
      this.clips[name] = { ...c, name, q, mid, curl, dur: (c.loop ? n : n - 1) / c.fps };
    }
  }
  has(n) { return !!this.clips[n]; }
  // The take for a body: female takes end in F.
  get(n, female) { return (female && this.clips[n + 'F']) || this.clips[n] || this.clips[n + 'F'] || null; }
  sample(c, t, out) {
    if (typeof c === 'string') c = this.clips[c];
    let f = t * c.fps; const n = c.n;
    if (c.loop) f = ((f % n) + n) % n; else f = f < 0 ? 0 : f > n - 1 ? n - 1 : f;
    const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % n : Math.min(n - 1, i0 + 1), w = f - i0;
    const a = i0 * NT * 4, b = i1 * NT * 4, o = out.q;
    o.set(c.q.subarray(a, a + NT * 4));
    if (w > 1e-4) for (let i = 0; i < NT * 4; i += 4) nlerp(o, i, c.q, b + i, w);
    for (let i = 0; i < 3; i++) out.mid[i] = c.mid[i0 * 3 + i] + (c.mid[i1 * 3 + i] - c.mid[i0 * 3 + i]) * w;
    for (let i = 0; i < 8; i++) out.curl[i] = c.curl[i0 * 8 + i] + (c.curl[i1 * 8 + i] - c.curl[i0 * 8 + i]) * w;
    return out;
  }
  // Picks one stroke from several takes: of about the wanted strength, of a kind not seen lately, mostly one-handed.
  // Strokes are [time, strength, hand + 2 if both, kind].
  stroke(clips, want, r, { recent = [], hand = null, both = false, big = false } = {}) {
    let best = null, bs = 1e9;
    for (const c of clips) {
      const S = c?.strokes; if (!S) continue;
      for (let i = 0; i < S.length; i += 4) {
        const h = S[i + 2] & 1, two = S[i + 2] > 1, kind = S[i + 3], id = c.name + S[i];
        if (hand !== null && h !== hand) continue;
        if (kind === 5 && !big) continue;
        const e = Math.abs(S[i + 1] - want) + r() * 0.7 + (recent.includes(id) ? 5 : 0) + (recent.includes('k' + kind) ? 0.6 : 0) + (kind === 1 ? 0.25 : 0) + (both && !two ? 0.8 : 0);
        if (e < bs) { bs = e; best = { c, n: c.name, at: S[i], hand: h, both: both && two, kind, id }; }
      }
    }
    if (best) { recent.push(best.id, 'k' + best.kind); if (recent.length > 12) recent.splice(0, 2); }
    return best;
  }
}

// Inertialization: on a switch, remember the gap between what was shown and what comes next,
// with its velocity, and let a critically damped spring carry it away.
export class Inertia {
  constructor() {
    this.x = new Float32Array(NT * 3 + 3); this.v = new Float32Array(NT * 3 + 3);
    this.cx = new Float32Array(8); this.on = false; this.t = 0; this.half = 0.1;
    this.prev = new Float32Array(NT * 4); this.prevMid = new Float32Array(3); this.prevDt = 0;
  }
  reset() { this.on = false; this.prevDt = 0; }
  start(from, to, half) {
    const dt = this.prevDt;
    for (let i = 0; i < NT; i++) {
      const o = i * 4; diff(from.q, o, to.q, o, this.x, i * 3);
      if (dt > 0) { diff(from.q, o, this.prev, o, _d, 0); for (let k = 0; k < 3; k++) this.v[i * 3 + k] = clampV(_d[k] / dt, 6); } else this.v.fill(0, i * 3, i * 3 + 3);
    }
    for (let k = 0; k < 3; k++) { this.x[NT * 3 + k] = from.mid[k] - to.mid[k]; this.v[NT * 3 + k] = dt > 0 ? clampV((from.mid[k] - this.prevMid[k]) / dt, 2) : 0; }
    for (let k = 0; k < 8; k++) this.cx[k] = from.curl[k] - to.curl[k];
    this.half = half; this.t = 0; this.on = true;
  }
  apply(f, dt) {
    this.prev.set(this.last || f.q); this.prevMid.set(this.lastMid || f.mid);
    if (this.on) {
      this.t += dt; const y = 1.3863 / this.half, e = Math.exp(-y * dt), x = this.x, v = this.v;
      for (let i = 0; i < x.length; i++) { const j = v[i] + x[i] * y; x[i] = e * (x[i] + j * dt); v[i] = e * (v[i] - j * y * dt); }
      for (let i = 0; i < NT; i++) {
        const a = x[i * 3], b = x[i * 3 + 1], c = x[i * 3 + 2], th = Math.hypot(a, b, c); if (th < 1e-6) continue;
        const s = Math.sin(th / 2) / th, qx = a * s, qy = b * s, qz = c * s, qw = Math.cos(th / 2), o = i * 4, q = f.q;
        const bx = q[o], by = q[o + 1], bz = q[o + 2], bw = q[o + 3];
        q[o] = qw * bx + qx * bw + qy * bz - qz * by; q[o + 1] = qw * by - qx * bz + qy * bw + qz * bx; q[o + 2] = qw * bz + qx * by - qy * bx + qz * bw; q[o + 3] = qw * bw - qx * bx - qy * by - qz * bz;
      }
      for (let k = 0; k < 3; k++) f.mid[k] += x[NT * 3 + k];
      for (let k = 0; k < 8; k++) { this.cx[k] *= Math.exp(-y * 0.7 * dt); f.curl[k] += this.cx[k]; }
      if (this.t > this.half * 8) this.on = false;
    }
    (this.last ||= new Float32Array(NT * 4)).set(f.q); (this.lastMid ||= new Float32Array(3)).set(f.mid);
    if (dt > 0) this.prevDt = dt;
    return f;
  }
}
const _d = new Float32Array(3);
const clampV = (v, m) => (v > m ? m : v < -m ? -m : v);
// Rotation vector taking b to a: a * inv(b).
function diff(a, i, b, j, out, o) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = -b[j], by = -b[j + 1], bz = -b[j + 2], bw = b[j + 3];
  let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s < 1e-7 ? 0 : 2 * Math.atan2(s, w) / s;
  out[o] = x * k; out[o + 1] = y * k; out[o + 2] = z * k;
}
