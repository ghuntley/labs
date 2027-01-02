// Where a body meets the world: feet that stay planted, and the seats, tables and floors found around it.
import { clamp, smooth, qnlerp, qrot } from './math.js';

export const FOOT = { slipM: 0.07, twistRad: 0.5, stepSec: 0.32, liftM: 0.05, freeM: 0.05, maxM: 0.45 };
const _v = new Float64Array(3), _q = new Float64Array(4);
const yawOf = (q, i) => { qrot(_v, 0, q, i, 0, 0, 1); return Math.atan2(_v[0], _v[2]); };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Holds each foot where it was set down until the pose asks it too far away, then steps it over. */
export class FootLock {
  constructor() { this.f = [0, 1].map(() => ({ on: false, p: [0, 0, 0], q: [0, 0, 0, 1], from: [0, 0, 0], fq: [0, 0, 0, 1], u: -1 })); this.w = 0; }
  reset() { for (const f of this.f) { f.on = false; f.u = -1; } this.w = 0; }
  apply(P, dt, on, floor = null) {
    this.w = on ? Math.min(1, this.w + dt * 5) : Math.max(0, this.w - dt * 6);
    if (this.w <= 0) { if (!on) this.reset(); return; }
    const S = P.fk(), pose = P.pose;
    for (let i = 0; i < 2; i++) {
      const f = this.f[i], L = S.limbs[2 + i], e = L.e, o = this.f[1 - i];
      const x = S.wp[e * 3], y = S.wp[e * 3 + 1], z = S.wp[e * 3 + 2];
      const gy = floor ? floor[i] : 0, ty = y + gy;
      const down = y < P.ankle + FOOT.freeM;
      if (!f.on) { if (!down) continue; f.on = true; f.p = [x, ty, z]; f.q = Array.from(S.wq.subarray(e * 4, e * 4 + 4)); f.u = -1; }
      const d = Math.hypot(x - f.p[0], z - f.p[2]);
      if (d > FOOT.maxM) { f.on = false; continue; }
      if (f.u < 0 && (d > FOOT.slipM || Math.abs(wrapA(yawOf(S.wq, e * 4) - yawOf(f.q, 0))) > FOOT.twistRad || !down) && (o.u < 0 || d > 0.2)) {
        f.u = 0; f.from = f.p.slice(); f.fq = f.q.slice(); f.len = d;
      }
      if (f.u >= 0) {
        f.u = Math.min(1, f.u + dt / FOOT.stepSec); const s = smooth(f.u);
        f.p[0] = f.from[0] + (x - f.from[0]) * s; f.p[2] = f.from[2] + (z - f.from[2]) * s;
        f.p[1] = f.from[1] + (ty - f.from[1]) * s + Math.sin(Math.PI * f.u) * FOOT.liftM * clamp(f.len / 0.15, 0.3, 1);
        qnlerp(f.q, 0, f.fq, 0, S.wq, e * 4, s);
        if (f.u >= 1) { f.u = -1; if (!down) f.on = false; }
      } else f.p[1] = ty;
      const w = this.w;
      for (let k = 0; k < 4; k++) _q[k] = S.wq[e * 4 + k];
      qnlerp(_q, 0, _q, 0, f.q, 0, w);
      S.ikSwing(pose, 2 + i, x + (f.p[0] - x) * w, y + (f.p[1] - y) * w, z + (f.p[2] - z) * w, false);
      S.setWorld(pose, e, _q); S.fkLimb(pose, L);
    }
  }
}

/** Remembers where the hands are, to hold them there while the torso moves. */
export function keepHands(P, which = [1, 1]) {
  const S = P.fk(), out = [];
  for (let i = 0; i < 2; i++) { const e = S.limbs[i].e; out.push(which[i] ? [S.wp[e * 3], S.wp[e * 3 + 1], S.wp[e * 3 + 2], ...S.wq.subarray(e * 4, e * 4 + 4), which[i]] : null); }
  return out;
}
export function putHands(P, K) {
  const S = P.fk();
  for (let i = 0; i < 2; i++) {
    const k = K[i]; if (!k || k[7] <= 0.01) continue; const L = S.limbs[i], e = L.e, w = k[7];
    const x = S.wp[e * 3], y = S.wp[e * 3 + 1], z = S.wp[e * 3 + 2];
    for (let j = 0; j < 4; j++) _q[j] = S.wq[e * 4 + j];
    qnlerp(_q, 0, _q, 0, k, 3, w);
    S.ikSwing(P.pose, i, x + (k[0] - x) * w, y + (k[1] - y) * w, z + (k[2] - z) * w, false);
    S.setWorld(P.pose, e, _q); S.fkLimb(P.pose, L);
  }
}

/** Moves a wrist by an offset, keeping the hand's turn. */
export function nudge(P, i, dx, dy, dz) {
  const S = P.fk(), e = S.limbs[i].e;
  S.ikSwing(P.pose, i, S.wp[e * 3] + dx, S.wp[e * 3 + 1] + dy, S.wp[e * 3 + 2] + dz, true);
}

/** Lifts a hand clear of a level surface at height y beyond z0. */
export function above(P, i, y, z0 = -9, gap = 0.035) {
  const S = P.fk(), e = S.limbs[i].e, wy = S.wp[e * 3 + 1], wz = S.wp[e * 3 + 2];
  if (wz < z0) return;
  const g = P.grip(i), low = Math.min(wy - gap, g[1] - 0.01);
  if (low < y) nudge(P, i, 0, y - low, 0);
}

// ------------------------------------------------------------ surroundings
/**
 * What lies around a seated body, in its own frame. probe(x, y, z, dx, dy, dz, max) casts a ray in that frame
 * and returns the distance to the first surface, or max.
 * Returns { seat, back, backTop, table: { y, z } | null, rest: [left, right] armrest heights or 0, floor: [l, r] }.
 */
export function survey(probe, h, o = {}) {
  const down = (x, y, z, max) => { const d = probe(x, y, z, 0, -1, 0, max); return d < max ? y - d : null; };
  const R = { seat: null, back: null, backTop: 0, table: null, rest: [0, 0], floor: [0, 0] };
  // the seat under the hips
  const tops = [[0, -0.05], [0.1, 0], [-0.1, 0], [0, 0.08]].map(([x, z]) => down(x, h + 0.22, z, 0.45)).filter(v => v !== null).sort((a, b) => a - b);
  if (tops.length >= 2) R.seat = tops[tops.length >> 1];
  const s = R.seat ?? h;
  // the backrest
  for (const up of [0.25, 0.4]) {
    const d = probe(0, s + up, 0.05, 0, 0, -1, 0.6);
    if (d < 0.6 && d > 0.08) { R.back = 0.05 - d; break; }
  }
  if (R.back !== null) { const t = down(0, s + 0.9, R.back - 0.05, 0.8); R.backTop = t !== null ? t - s : 0.9; }
  // a table or counter ahead
  if (o.table !== false) {
    const hi = s + (o.high || 0.62);
    for (const z of [0.3, 0.38, 0.46, 0.55, 0.65]) {
      const y = down(0, hi, z, hi - (s + 0.12));
      if (y === null) continue;
      const y2 = down(0.15, hi, z + 0.08, hi - (s + 0.12)), y3 = down(-0.15, hi, z + 0.08, hi - (s + 0.12));
      if (y2 === null || y3 === null || Math.abs(y2 - y) > 0.04 || Math.abs(y3 - y) > 0.04) continue;
      // find the near edge
      let edge = z; for (let k = 0; k < 4; k++) { const m = edge - 0.06 / (k + 1); const yy = down(0, hi, m, hi - (s + 0.12)); if (yy !== null && Math.abs(yy - y) < 0.04) edge = m; }
      R.table = { y, z: edge }; break;
    }
  }
  // armrests
  for (let i = 0; i < 2; i++) {
    const x = (i ? -1 : 1) * 0.3, y = down(x, s + 0.45, 0.05, 0.4);
    if (y !== null && y > s + 0.12 && y < s + 0.36) R.rest[i] = y;
  }
  for (let i = 0; i < 2; i++) { const y = down((i ? -1 : 1) * 0.15, s - 0.12, 0.45, s + 0.2); if (y !== null && Math.abs(y) < 0.25) R.floor[i] = y; }
  return R;
}
