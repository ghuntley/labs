// Where a body meets the world: feet that stay planted, and the seats, tables and floors found around it.
import { clamp, smooth, qnlerp, qrot, qaxis, qmul } from './math.js';

export const FOOT = { slipM: 0.05, twistRad: 0.4, stepSec: 0.36, liftM: 0.045, freeM: 0.08, maxM: 0.45, jumpRad: 0.5, jumpM: 0.3 };
const _v = new Float64Array(3), _q = new Float64Array(4);
const yawOf = (q, i) => { qrot(_v, 0, q, i, 0, 0, 1); return Math.atan2(_v[0], _v[2]); };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Holds each foot where it was set down until the pose asks it too far away, then steps it over.
 * Given `root` [x, y, z, yaw] of the body in the world, feet also stay put while the body turns on the spot. */
export class FootLock {
  constructor() { this.f = [0, 1].map(() => ({ on: false, p: [0, 0, 0], q: [0, 0, 0, 1], from: [0, 0, 0], fq: [0, 0, 0, 1], u: -1 })); this.w = 0; }
  reset() { for (const f of this.f) { f.on = false; f.u = -1; } this.w = 0; this.at = null; }
  /** Carries planted feet back against a movement of the root. */
  follow(root) {
    const a = this.at; this.at = root ? root.slice() : null;
    if (!a || !root) return;
    const dx = root[0] - a[0], dz = root[2] - a[2], da = wrapA(root[3] - a[3]);
    if (!dx && !dz && !da) return;
    if (Math.abs(da) > FOOT.jumpRad || Math.hypot(dx, dz) > FOOT.jumpM) { for (const f of this.f) { f.on = false; f.u = -1; } return; }
    const c0 = Math.cos(a[3]), s0 = Math.sin(a[3]), c1 = Math.cos(root[3]), s1 = Math.sin(root[3]);
    const mv = p => { const x = p[0] * c0 + p[2] * s0 - dx, z = p[2] * c0 - p[0] * s0 - dz; p[0] = x * c1 - z * s1; p[2] = z * c1 + x * s1; };
    qaxis(_q, 0, 0, 1, 0, -da);
    for (const f of this.f) if (f.on) { mv(f.p); mv(f.from); qmul(f.q, 0, _q, 0, f.q, 0); qmul(f.fq, 0, _q, 0, f.fq, 0); }
  }
  apply(P, dt, on, floor = null, root = null) {
    this.w = on ? Math.min(1, this.w + dt * 5) : Math.max(0, this.w - dt * 6);
    if (this.w <= 0) { if (!on) this.reset(); return; }
    if (on) this.follow(root);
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
        f.u = 0; f.from = f.p.slice(); f.fq = f.q.slice(); f.len = Math.max(d, 0.06);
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
 * and returns the distance to the first surface, or max. h is the seat height expected.
 * Returns { seat, back, backTop, rake, edge, table: { y, z } | null, rest: [{ x, y, z0, z1 } | null, ...], floor: [l, r], ahead, side: [l, r] }.
 * back: z of the backrest 0.22 m above the seat. backTop: its height above the seat. rake: how far it leans back per metre up.
 * edge: z of the front of the seat. ahead: how far the legs may reach. side: clear room beside each hip.
 */
export function survey(probe, h, o = {}) {
  const down = (x, y, z, max) => { const d = probe(x, y, z, 0, -1, 0, max); return d < max ? y - d : null; };
  const R = { seat: null, back: null, backTop: 0, rake: 0, edge: 0.25, table: null, rest: [null, null], floor: [0, 0], ahead: 1.2, side: [1, 1] };
  // the seat under the hips
  const tops = [[0, -0.04], [0.1, 0], [-0.1, 0], [0, 0.1], [0.08, 0.12]].map(([x, z]) => down(x, h + 0.2, z, 0.4)).filter(v => v !== null).sort((a, b) => a - b);
  if (tops.length >= 3) R.seat = tops[tops.length >> 1];
  const s = R.seat ?? h;
  if (R.seat !== null) {
    let e = 0.1;
    for (let z = 0.14; z < 0.5; z += 0.04) { const y = down(0.05, s + 0.15, z, 0.3); if (y === null || y < s - 0.1) break; e = z; }
    R.edge = e + 0.02;
  }
  // the backrest
  const behind = (up, x = 0) => { const d = probe(x, s + up, 0.1, 0, 0, -1, 0.65); return d < 0.65 && d > 0.12 ? 0.1 - d : null; };
  let at = 0.22;
  for (const up of [0.22, 0.32, 0.16]) { const z = behind(up); if (z !== null) { R.back = z; at = up; break; } }
  if (R.back !== null) {
    let t = null;
    for (const dz of [0.03, 0.07, 0.12, 0.18]) { const y = down(0, s + 1.0, R.back - dz, 0.9); if (y !== null && (t === null || y > t)) t = y; }
    R.backTop = t !== null ? t - s : probe(0, s + 0.8, 0.1, 0, 0, -1, 0.8) < 0.8 ? 1 : 0.35;
    const hi = Math.min(at + 0.16, R.backTop - 0.06);
    if (hi > at + 0.06) { const z = behind(hi); if (z !== null) R.rake = clamp((R.back - z) / (hi - at), 0, 0.6); }
    R.back += R.rake * (at - 0.22);
    // how deep the top of the backrest is
    const y = s + R.backTop - 0.04, z0 = R.back - R.rake * (R.backTop - 0.26);
    R.backAt = z0; const d2 = probe(0, y, z0 - 0.6, 0, 0, 1, 0.7); R.backDeep = d2 < 0.7 ? clamp(z0 - (z0 - 0.6 + d2), 0.03, 0.4) : 0.1;
  }
  // a table or counter ahead
  if (o.table !== false) {
    const hi = s + 0.6, lo = s + 0.14, at2 = (x, z) => down(x, hi, z, hi - lo);
    for (let z = 0.26; z < 0.7; z += 0.06) {
      const y = at2(0, z); if (y === null) continue;
      const ys = [at2(0.14, z + 0.1), at2(-0.14, z + 0.1), at2(0, z + 0.16)].filter(v => v !== null && Math.abs(v - y) < 0.08).sort((a, b) => a - b);
      if (ys.length < 2) continue;
      const top = ys[ys.length >> 1];
      let a = z - 0.06, b = z;
      for (let k = 0; k < 4; k++) { const m = (a + b) / 2, yy = at2(0, m); if (yy !== null && Math.abs(yy - top) < 0.08) b = m; else a = m; }
      R.table = { y: top, z: b, ...extent(probe, top, b, s) }; break;
    }
  }
  // armrests and room to either side
  for (let i = 0; i < 2; i++) {
    const g = i ? -1 : 1, isRest = y => y !== null && y > s + 0.1 && y < s + 0.34;
    for (let x = 0.25; x < 0.52; x += 0.03) {
      let y = down(g * x, s + 0.45, 0.02, 0.37), z = 0.02;
      if (!isRest(y)) { y = down(g * x, s + 0.45, -0.1, 0.37); z = -0.1; }
      if (!isRest(y)) continue;
      // its width and length
      let x1 = x; for (let w = x + 0.03; w < x + 0.3; w += 0.03) { const v = down(g * w, s + 0.45, z, 0.37); if (v === null || Math.abs(v - y) > 0.06) break; x1 = w; if (v > y) y = v; }
      const mid = Math.min((x + x1) / 2, x + 0.07);
      let z0 = z, z1 = z;
      for (let q = z + 0.06; q < 0.5; q += 0.06) { const v = down(g * mid, s + 0.45, q, 0.37); if (v === null || Math.abs(v - y) > 0.07) break; z1 = q; }
      for (let q = z - 0.06; q > -0.4; q -= 0.06) { const v = down(g * mid, s + 0.45, q, 0.37); if (v === null || Math.abs(v - y) > 0.07) break; z0 = q; }
      if (z1 - z0 < 0.1) break;
      R.rest[i] = { x: mid, y, z0: z0 - 0.03, z1: z1 + 0.03, w: x1 - x + 0.03 };
      break;
    }
    // room for the knees, just beyond the front of the seat
    const kz = Math.max(0.3, R.edge + 0.06);
    R.side[i] = Math.min(probe(0, s + 0.12, 0.2, g, 0, 0, 1) + 0.04, probe(0, s + 0.08, kz, g, 0, 0, 1));
    const fz = Math.max(0.5, R.edge + 0.15);
    const y = down(g * 0.15, s - 0.1, fz, s + 0.4), y2 = down(g * 0.15, s - 0.1, fz + 0.12, s + 0.4);
    // the lower of two readings, so that a chair's foot is not taken for the floor
    const f = y === null ? y2 : y2 === null ? y : Math.min(y, y2);
    if (f !== null && f < s - 0.18) R.floor[i] = f;
  }
  // whatever stops the legs stretching out
  const fy = Math.max(R.floor[0], R.floor[1]), z0 = Math.max(0.4, R.edge + 0.08);
  R.ahead = z0 + Math.min(probe(0, fy + 0.12, z0, 0, 0, 1, 1.2 - z0), probe(0.1, fy + 0.3, z0, 0, 0, 1, 1.2 - z0));
  if (R.ahead < z0 + 0.02) R.ahead = Math.max(0.6, z0 + 0.1);
  return R;
}

/**
 * The run of a table's near edge. Adds { x0, x1 } where the top ends to either side, `edge` (z of the near edge
 * every 0.1 m from -0.6 to 0.6, or null) and `under` (how far ahead the knees may go beneath it, likewise).
 */
function extent(probe, top, z, s) {
  const on = (x, q) => { const d = probe(x, top + 0.1, q, 0, -1, 0, 0.2); return d < 0.2 && Math.abs(top + 0.1 - d - top) < 0.08; };
  const edge = [], under = [];
  for (let i = -6; i <= 6; i++) {
    const x = i / 10; let e = null;
    for (let q = Math.max(0.14, z - 0.2); q < z + 0.36; q += 0.04) {
      if (!on(x, q)) continue;
      let a = q - 0.04, b = q; for (let k = 0; k < 3; k++) { const m = (a + b) / 2; if (on(x, m)) b = m; else a = m; }
      e = b; break;
    }
    edge.push(e);
    under.push(Math.abs(x) < 0.55 ? 0.26 + probe(x, s + 0.1, 0.26, 0, 0, 1, 0.7) : 1);
  }
  // follow the top outward from the middle
  if (edge[6] === null) edge[6] = z;
  // stopping where the edge breaks away round a corner
  const end = g => { let i = 6; while (i + g >= 0 && i + g <= 12 && edge[i + g] !== null && Math.abs(edge[i + g] - edge[i]) < 0.12) i += g; return (i - 6) / 10 + (i + g < 0 || i + g > 12 ? g : g * 0.05); };
  const x0 = end(-1), x1 = end(1);
  for (let i = 0; i <= 12; i++) if ((i - 6) / 10 < x0 || (i - 6) / 10 > x1) edge[i] = null;
  return { x0, x1, edge, under };
}
/** z of a table's near edge at x. */
export function edgeAt(T, x) {
  if (!T.edge) return T.z;
  const f = clamp(x * 10 + 6, 0, 12), i = Math.min(11, Math.floor(f)), a = T.edge[i], b = T.edge[i + 1];
  if (a === null || b === null) return a ?? b ?? T.edge[clamp(Math.round(clamp(x, T.x0 + 0.05, T.x1 - 0.05) * 10) + 6, 0, 12)] ?? T.z;
  return a + (b - a) * (f - i);
}
