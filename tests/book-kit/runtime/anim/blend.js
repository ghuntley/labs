// Inertialized transitions and layered blending.
import { NB, NCH, B } from './skeleton.js';
import { qmul, qmulinv, qinvmul, qlog, qexp, qnlerp, qslerp } from './math.js';

const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _v = new Float64Array(3);

// Records the gap between the pose shown last and the new target, then decays it.
export class Inertia {
  constructor() { this.o = new Float32Array(NB * 3); this.p = new Float32Array(3); this.c = new Float32Array(NCH); this.t = 0; this.dur = 0; this.on = false; this.sharp = false; }
  start(from, to, dur, sharp = false) {
    if (dur <= 0.001) { this.on = false; return; }
    for (let b = 0; b < NB; b++) { qmulinv(_q, 0, from.q, b * 4, to.q, b * 4); qlog(this.o, b * 3, _q, 0); }
    for (let i = 0; i < 3; i++) this.p[i] = from.p[i] - to.p[i];
    for (let i = 0; i < NCH; i++) this.c[i] = from.c[i] - to.c[i];
    this.t = 0; this.dur = dur; this.on = true; this.sharp = sharp;
  }
  get weight() { if (!this.on) return 0; const u = this.t / this.dur, r = 1 - u; return this.sharp ? r * r * (1 + 0.5 * u) : r * r * r * (1 + 3 * u); }
  apply(pose, dt) {
    if (!this.on) return;
    this.t += dt;
    if (this.t >= this.dur) { this.on = false; return; }
    const w = this.weight;
    for (let b = 0; b < NB; b++) { const i = b * 3; qexp(_q, 0, this.o[i] * w, this.o[i + 1] * w, this.o[i + 2] * w); qmul(pose.q, b * 4, _q, 0, pose.q, b * 4); }
    for (let i = 0; i < 3; i++) pose.p[i] += this.p[i] * w;
    for (let i = 0; i < NCH; i++) { const v = pose.c[i] + this.c[i] * w; pose.c[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
  }
}

// Layer src over dst through a mask. comp counter-rotates the spine so the upper body keeps
// src's model-space orientation whatever dst's hips are doing.
export function layer(dst, src, w, m, comp = 0) {
  if (w <= 0.001) return dst;
  if (m[0] > 0) {
    const k = w * m[0]; qnlerp(dst.q, 0, dst.q, 0, src.q, 0, k);
    for (let i = 0; i < 3; i++) dst.p[i] += (src.p[i] - dst.p[i]) * k;
  }
  if (comp > 0) { qinvmul(_q2, 0, dst.q, 0, src.q, 0); qmul(_q3, 0, _q2, 0, src.q, 4); }
  for (let b = 1; b < NB; b++) {
    let k = w * m[b];
    if (b === 1 && comp > 0) { qnlerp(_q, 0, src.q, 4, _q3, 0, comp); k = Math.max(k, w * comp); qnlerp(dst.q, 4, dst.q, 4, _q, 0, k); continue; }
    if (k > 0) qslerp(dst.q, b * 4, dst.q, b * 4, src.q, b * 4, k);
  }
  dst.blendChannels(src, w, m);
  return dst;
}

// Add the difference between src and ref onto dst.
export function additive(dst, src, ref, w, m = null, root = false) {
  if (w <= 0.001) return dst;
  for (let b = 0; b < NB; b++) {
    const k = m ? w * m[b] : w; if (k <= 0) continue;
    const i = b * 4;
    qinvmul(_q, 0, ref.q, i, src.q, i);
    if (k !== 1) { qlog(_v, 0, _q, 0); qexp(_q, 0, _v[0] * k, _v[1] * k, _v[2] * k); }
    qmul(dst.q, i, dst.q, i, _q, 0);
  }
  if (root) for (let i = 0; i < 3; i++) dst.p[i] += (src.p[i] - ref.p[i]) * w;
  return dst;
}
