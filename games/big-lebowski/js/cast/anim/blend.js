// Inertialized transitions and pose masks.
import { NB, NCH, BODY, B, CH } from './skeleton.js';
import { qmul, qmulinv, qlog, qexp, qnlerp } from './math.js';

const _q = new Float64Array(4), _v = new Float64Array(3);

// Records the gap between the pose shown last frame and the new target, then decays it.
export class Inertia {
  constructor() { this.o = new Float32Array(NB * 3); this.p = new Float32Array(3); this.c = new Float32Array(NCH); this.t = 0; this.dur = 0; this.on = false; }
  start(from, to, dur, sharp = false) {
    this.sharp = sharp;
    if (dur <= 0.001) { this.on = false; return; }
    for (let b = 0; b < NB; b++) { qmulinv(_q, 0, from.q, b * 4, to.q, b * 4); qlog(this.o, b * 3, _q, 0); }
    for (let i = 0; i < 3; i++) this.p[i] = from.p[i] - to.p[i];
    for (let i = 0; i < NCH; i++) this.c[i] = from.c[i] - to.c[i];
    this.t = 0; this.dur = dur; this.on = true;
  }
  apply(pose, dt) {
    if (!this.on) return;
    this.t += dt;
    const u = this.t / this.dur;
    if (u >= 1) { this.on = false; return; }
    // sharp: leaves at once (strikes, hits). Otherwise eases in and out.
    const r = 1 - u, w = this.sharp ? r * r * (1 + 0.5 * u) : r * r * r * (1 + 3 * u);
    for (let b = 0; b < NB; b++) {
      const i = b * 3; qexp(_q, 0, this.o[i] * w, this.o[i + 1] * w, this.o[i + 2] * w); qmul(pose.q, b * 4, _q, 0, pose.q, b * 4);
    }
    for (let i = 0; i < 3; i++) pose.p[i] += this.p[i] * w;
    for (let i = 0; i < NCH; i++) { const v = pose.c[i] + this.c[i] * w; pose.c[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
  }
}

const mask = f => Float32Array.from(BODY.map((n, i) => f(n, i)));
export const MASKS = {
  upper: mask((n, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.5 : i === 2 ? 0.85 : 1)),
  upperFull: mask((n, i) => (i === 0 || i >= 14 ? 0 : 1)),
  arms: mask((n, i) => (i >= 6 && i < 14 ? 1 : i === 3 ? 0.3 : 0)),
  armL: mask((n, i) => (i >= 6 && i < 10 ? 1 : 0)),
  armR: mask((n, i) => (i >= 10 && i < 14 ? 1 : 0)),
  // the upper body without the right arm, which keeps hold of something
  keepR: mask((n, i) => (i === 0 || i >= 10 ? 0 : i === 1 ? 0.5 : i === 2 ? 0.85 : 1)),
  keepBoth: mask((n, i) => (i === 0 || i >= 6 ? 0 : i === 1 ? 0.5 : i === 2 ? 0.85 : 1)),
  head: mask((n, i) => (i === 4 || i === 5 ? 1 : i === 3 ? 0.4 : 0)),
  // one-armed gestures: the working arm and head lead, the other arm keeps its own pose
  sideR: mask((n, i) => (i >= 10 && i < 14 ? 1 : i === 1 ? 0.5 : i === 2 ? 0.8 : i === 3 ? 1 : i === 4 || i === 5 ? 0.9 : 0)),
  sideL: mask((n, i) => (i >= 6 && i < 10 ? 1 : i === 1 ? 0.5 : i === 2 ? 0.8 : i === 3 ? 1 : i === 4 || i === 5 ? 0.9 : 0)),
  // gestures over a lying body
  loose: mask((n, i) => (i === 0 || i >= 14 ? 0 : i < 4 ? 0.3 : i < 6 ? 0.7 : 0.8)),
  torso: mask((n, i) => (i === 0 || i >= 14 ? 0 : i < 6 ? 1 : i === 6 || i === 10 ? 0.5 : 0.12)),
  talk: mask((n, i) => (i === 0 || i >= 14 ? 0 : i === 1 ? 0.3 : i === 2 ? 0.6 : i === 3 ? 0.8 : i < 6 ? 0.6 : 1)),
};

// Layer `src` over `dst` through a mask, keeping dst's chest heading partly independent of src's hips.
// comp: 0..1 how much to counter-rotate the spine so the upper body keeps src's model-space orientation.
export function layer(dst, src, w, m, comp = 0) {
  if (w <= 0.001) return;
  if (comp > 0) {
    // delta taking dst hips to src hips, applied at the spine
    _q2[0] = -dst.q[0]; _q2[1] = -dst.q[1]; _q2[2] = -dst.q[2]; _q2[3] = dst.q[3];
    qmul(_q3, 0, _q2, 0, src.q, 0); // inv(dst)*src : local correction
    qmul(_fix, 0, _q3, 0, src.q, 4);
  }
  for (let b = 1; b < 14; b++) {
    const k = w * m[b]; if (k <= 0) continue;
    if (b === 1 && comp > 0) { qnlerp(_q, 0, src.q, 4, _fix, 0, comp); qnlerp(dst.q, 4, dst.q, 4, _q, 0, Math.max(k, w * comp)); }
    else qnlerp(dst.q, b * 4, dst.q, b * 4, src.q, b * 4, k);
  }
  const wl = w * m[B.handL], wr = w * m[B.handR];
  for (let i = 0; i < 7; i++) { dst.c[i] += (src.c[i] - dst.c[i]) * wl; dst.c[7 + i] += (src.c[7 + i] - dst.c[7 + i]) * wr; }
  for (const i of CHX) dst.c[i] += (src.c[i] - dst.c[i]) * w * (i === CH.grip ? wl : 1);
}
const CHX = [CH.grip, CH.look, CH.face, CH.mouth];
const _q2 = new Float64Array(4), _q3 = new Float64Array(4), _fix = new Float64Array(4);


// Add the difference between src and ref onto dst.
export function additive(dst, src, ref, w, m = null, root = false) {
  if (w <= 0.001) return;
  for (let b = 0; b < NB; b++) {
    const k = m ? w * m[b] : w; if (k <= 0) continue;
    const i = b * 4;
    // local delta = inv(ref) * src
    _q2[0] = -ref.q[i]; _q2[1] = -ref.q[i + 1]; _q2[2] = -ref.q[i + 2]; _q2[3] = ref.q[i + 3];
    qmul(_q, 0, _q2, 0, src.q, i);
    if (k !== 1) { qlog(_v, 0, _q, 0); qexp(_q, 0, _v[0] * k, _v[1] * k, _v[2] * k); }
    qmul(dst.q, i, dst.q, i, _q, 0);
  }
  if (root) for (let i = 0; i < 3; i++) dst.p[i] += (src.p[i] - ref.p[i]) * w;
}
