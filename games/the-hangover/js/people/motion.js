// Captured motion from anims.bin. Root positions are in hip heights.
import { NT, NF, B, PAR, qlerp, qmul, qrot, clamp } from './rig.js';

export class Library {
  constructor(pk) {
    const n = (this.n = pk.v.r.length / 3), src = pk.v.q, q = (this.q = new Float32Array(n * NT * 4));
    for (let t = 0; t < NT; t++) for (let c = 0; c < 4; c++) { const o = (t * 4 + c) * n; for (let f = 0; f < n; f++) q[(f * NT + t) * 4 + c] = src[o + f] / 2047; }
    this.r = Float32Array.from(pk.v.r, x => x / 4000);
    this.c = Float32Array.from(pk.v.c, x => x / 31);
    this.clips = {};
    for (const k in pk.clips) this.clips[k] = { name: k, ...pk.clips[k], lib: this };
  }
  get(name, fem) { return (fem && this.clips['f.' + name]) || this.clips[name] || null; }

  // Sample clip c at time t (seconds) into pose. Root stays in hip heights.
  sample(c, t, pose, loop = !!c.l) {
    let f;
    if (loop) { f = ((t / c.d) % 1 + 1) % 1 * c.n; } else f = clamp(t / c.d, 0, 1) * (c.n - 1);
    const i = Math.min(Math.floor(f), c.n - 1), u = f - i, j = i + 1 < c.n ? i + 1 : loop ? 0 : i;
    const A = c.o + i, Bf = c.o + j, q = this.q, o = pose.q;
    for (let k = 0; k < NT * 4; k += 4) qlerp(o, k, q, A * NT * 4 + k, q, Bf * NT * 4 + k, u);
    for (let k = 0; k < 3; k++) pose.p[k] = this.r[A * 3 + k] + (this.r[Bf * 3 + k] - this.r[A * 3 + k]) * u;
    for (let s = 0; s < 2; s++) curl(pose, s, this.c[A * 2 + s] + (this.c[Bf * 2 + s] - this.c[A * 2 + s]) * u);
    return pose;
  }
  // Average root height of a clip.
  meanY(c) {
    if (c.my === undefined) { let s = 0; for (let i = 0; i < c.n; i++) s += this.r[(c.o + i) * 3 + 1]; c.my = s / c.n; }
    return c.my;
  }
}

// A natural hand from one curl value: the little finger closes first.
export function curl(pose, s, c) {
  const o = s * NF, f = pose.f, k = clamp(c, 0, 1);
  f[o] = 0.15 + k * 0.6; f[o + 1] = 0.12 + k * 0.8; f[o + 2] = 0.2 + k * 0.78; f[o + 3] = 0.28 + k * 0.72; f[o + 4] = 0.1 * (1 - k);
}
