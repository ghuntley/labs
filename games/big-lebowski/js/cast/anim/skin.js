// The outer surface of a body as the animator feels it: where a palm comes to rest on a thigh or a belly, how thick
// a forearm is, and how to keep a hand out of the torso. Read once from `fig.shape` (fig/shape.js) when the cast
// offers it, and otherwise estimated from the body's measurements.
import { B, Skel, Pose } from './skeleton.js';
import { qrot, qirot, clamp } from './math.js';

const NA = 12, TAU = Math.PI * 2;
const TORSO = ['hips', 'spine', 'chest', 'upperChest'];
const LIMBS = [['thigh', 'shin'], ['shin', 'foot'], ['upperArm', 'foreArm'], ['foreArm', 'hand']];
const NEXT = { hips: 'spine', spine: 'chest', chest: 'upperChest', upperChest: 'neck' };

// A hull: rings of radii about an axis in its bone's frame. Ring angles run from U toward V.
function hull(name, a, axis, len, ns) {
  const l = Math.hypot(...axis), X = axis.map(v => v / l);
  let U = [0, 0, 1]; const d = X[2]; U = [-X[0] * d, -X[1] * d, 1 - X[2] * d];
  const ul = Math.hypot(...U); U = U.map(v => v / ul);
  const V = [X[1] * U[2] - X[2] * U[1], X[2] * U[0] - X[0] * U[2], X[0] * U[1] - X[1] * U[0]];
  return { name, b: B[name], a, X, U, V, len, ns, R: new Float32Array(ns * NA), mean: 0, max: 0 };
}
const ringDir = (h, j) => { const t = j / NA * TAU, c = Math.cos(t), s = Math.sin(t); return [h.U[0] * c + h.V[0] * s, h.U[1] * c + h.V[1] * s, h.U[2] * c + h.V[2] * s]; };
function finish(h) {
  let sum = 0, max = 0; for (const r of h.R) { sum += r; if (r > max) max = r; }
  h.mean = sum / h.R.length; h.max = max; return h;
}
function radius(h, u, ang) {
  const f = clamp(u, 0, 1) * (h.ns - 1), s = Math.min(h.ns - 2, f | 0), w = f - s;
  let g = ang / TAU * NA; g = ((g % NA) + NA) % NA; const j = Math.min(NA - 1, g | 0), e = g - j, j2 = (j + 1) % NA, R = h.R, o = s * NA;
  return (R[o + j] * (1 - e) + R[o + j2] * e) * (1 - w) + (R[o + NA + j] * (1 - e) + R[o + NA + j2] * e) * w;
}

function layout(m) {
  const S = new Skel(m.off), p = new Pose(); p.p.set([m.off[0], m.off[1], m.off[2]]); S.fk(p);
  const at = n => [S.wp[B[n] * 3], S.wp[B[n] * 3 + 1], S.wp[B[n] * 3 + 2]], k = m.height / 1.8, out = [];
  for (const n of TORSO) {
    const o = at(n), e = at(NEXT[n]);
    const y0 = n === 'hips' ? at('thighL')[1] - 0.08 * k : o[1], y1 = n === 'upperChest' ? e[1] - 0.01 * k : e[1];
    out.push(hull(n, [-o[0], y0 - o[1], -o[2]], [0, 1, 0], y1 - y0, n === 'hips' || n === 'upperChest' ? 5 : 3));
  }
  for (const s of 'LR') for (const [a, b] of LIMBS) {
    const o = at(a + s), e = at(b + s), d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]];
    out.push(hull(a + s, [0, 0, 0], d, Math.hypot(...d), a === 'thigh' ? 7 : 5));
  }
  return { out, at, k };
}

/** Samples the hulls of `fig.shape` into this layout. */
function fromShape(m, shape) {
  const { out } = layout(m), o = { d: 0, point: [0, 0, 0], normal: [0, 0, 0] }, q = [0, 0, 0];
  for (const h of out) {
    for (let s = 0; s < h.ns; s++) {
      // keep off the very ends, where a hull is capped
      const u = clamp(s / (h.ns - 1), 0.04, 0.96) * h.len;
      const c = [h.a[0] + h.X[0] * u, h.a[1] + h.X[1] * u, h.a[2] + h.X[2] * u];
      for (let j = 0; j < NA; j++) {
        const d = ringDir(h, j); let r = 0.01, lo = 0, hi = -1;
        // march out to the surface, then close in on it
        for (let i = 0; i < 24; i++) {
          q[0] = c[0] + d[0] * r; q[1] = c[1] + d[1] * r; q[2] = c[2] + d[2] * r;
          const hit = shape.local(h.name, q, o); if (!hit) return null;
          if (hit.d >= 0) { hi = r; break; }
          lo = r; r += Math.max(0.006, -hit.d * 0.9); if (r > 0.5) { hi = 0.5; break; }
        }
        if (hi < 0) hi = r;
        for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2; q[0] = c[0] + d[0] * mid; q[1] = c[1] + d[1] * mid; q[2] = c[2] + d[2] * mid; if (shape.local(h.name, q, o).d < 0) lo = mid; else hi = mid; }
        h.R[s * NA + j] = Math.max(0.015, (lo + hi) / 2);
      }
    }
    finish(h);
  }
  const palm = shape.points?.palmL;
  return { hulls: out, palm: palm ? -palm.p[1] : -m.palm[1] * 0.9, real: true };
}

/** The same hulls estimated from measurements of the bare body. */
function fromMeasures(m) {
  const { out, at, k } = layout(m), pad = 0.012 * k;
  const sh = at('upperArmL'), neck = at('neck');
  const rows = [m.pelvis, m.belly, { ...m.chest, w: Math.min(m.chest.w, sh[0] * 0.95) }, { y: sh[1] + 0.02, w: sh[0], front: m.chest.front * 0.7, back: m.chest.back * 0.9 }, { y: neck[1], w: 0.09 * k, front: 0.05 * k, back: -0.07 * k }];
  const slab = y => {
    let i = 0; while (i < rows.length - 2 && rows[i + 1].y < y) i++;
    const a = rows[i], b = rows[i + 1], t = clamp((y - a.y) / (b.y - a.y), 0, 1), f = n => a[n] + (b[n] - a[n]) * t;
    return { w: f('w') + pad, front: f('front') + pad, back: f('back') - pad * 1.5 };
  };
  for (const h of out) {
    const o = at(h.name);
    for (let s = 0; s < h.ns; s++) {
      const u = s / (h.ns - 1);
      for (let j = 0; j < NA; j++) {
        const d = ringDir(h, j); let r;
        if (NEXT[h.name]) {
          const S = slab(o[1] + h.a[1] + u * h.len), z = d[2] > 0 ? S.front : -S.back;
          r = 1 / Math.sqrt((d[0] / S.w) ** 2 + (d[2] / Math.max(0.03, z)) ** 2);
        } else if (h.name.startsWith('thigh')) r = m.thighR * (1.35 - 0.55 * u) + pad;
        else if (h.name.startsWith('shin')) r = (0.062 - 0.025 * u + 0.01 * Math.sin(u * 4)) * k + pad * 0.6;
        else if (h.name.startsWith('upper')) r = (0.062 - 0.012 * u) * k + pad;
        else r = (0.048 - 0.016 * u) * k + pad * 0.4;
        h.R[s * NA + j] = r;
      }
    }
    finish(h);
  }
  return { hulls: out, palm: -m.palm[1] * 0.9, real: false };
}

const _v = new Float64Array(3), _w = new Float64Array(3);
export const CORE = ['hips', 'spine', 'chest', 'upperChest', 'thighL', 'thighR'];
export const TRUNK = TORSO;

/** The surface of one body, shared by everyone built and dressed alike. */
export class Skin {
  constructor(m, shape = null) {
    let D = null;
    if (shape?.local) try { D = fromShape(m, shape); } catch (e) { console.warn('cast: shape unreadable', e); }
    D ||= fromMeasures(m);
    this.real = D.real; this.hulls = D.hulls; this.by = Object.fromEntries(D.hulls.map(h => [h.name, h]));
    // how far the grip point of the poser lies beyond the palm
    this.grip = -m.palm[1] - D.palm;
    const ring = (n, u) => { let r = 0; for (let j = 0; j < 4; j++) r += radius(this.by[n], u, j * TAU / 4) / 4; return r; };
    // sleeves give under weight
    this.fore = ring('foreArmL', 0.3) * 0.92;
    this.elbow = clamp(ring('foreArmL', 0.1) * 0.9, 0.035, 0.06);
    this.wrist = clamp(ring('foreArmL', 0.9) * 0.8, 0.025, 0.04);
    this.upper = this.by.upperArmL.mean;
    this.thigh = radius(this.by.thighL, 0.6, 0);
    this.knee = radius(this.by.thighL, 0.95, 0);
    this.under = radius(this.by.thighL, 0.4, Math.PI);
    this.shin = this.by.shinL.mean;
    this.hit = { d: 0, p: [0, 0, 0], n: [0, 1, 0], part: '' };
  }

  /** Thickness of a part at share u of its length, toward a direction given in its bone's frame. */
  r(name, u, x, y, z) {
    const h = this.by[name];
    return radius(h, u, Math.atan2(x * h.V[0] + y * h.V[1] + z * h.V[2], x * h.U[0] + y * h.U[1] + z * h.U[2]));
  }

  /** A point on the surface of a part at share u, facing `dir` in model space. Returns { p, n }. */
  on(P, name, u, dir) {
    const h = this.by[name], S = P.fk(), b = h.b;
    qirot(_v, 0, S.wq, b * 4, dir[0], dir[1], dir[2]);
    let cu = _v[0] * h.U[0] + _v[1] * h.U[1] + _v[2] * h.U[2], cv = _v[0] * h.V[0] + _v[1] * h.V[1] + _v[2] * h.V[2];
    const l = Math.hypot(cu, cv) || 1; cu /= l; cv /= l;
    const ang = Math.atan2(cv, cu), r = radius(h, u, ang), t = u * h.len;
    const nx = h.U[0] * cu + h.V[0] * cv, ny = h.U[1] * cu + h.V[1] * cv, nz = h.U[2] * cu + h.V[2] * cv;
    // the normal leans with the taper of the limb
    const e = 0.12, slope = clamp((radius(h, u + e, ang) - radius(h, u - e, ang)) / (2 * e * h.len), -0.6, 0.6);
    S.point(_w, 0, b, h.a[0] + h.X[0] * t + nx * r, h.a[1] + h.X[1] * t + ny * r, h.a[2] + h.X[2] * t + nz * r);
    qrot(_v, 0, S.wq, b * 4, nx - h.X[0] * slope, ny - h.X[1] * slope, nz - h.X[2] * slope);
    const nl = Math.hypot(_v[0], _v[1], _v[2]) || 1;
    return { p: [_w[0], _w[1], _w[2]], n: [_v[0] / nl, _v[1] / nl, _v[2] / nl], r };
  }

  /** A point on the front (or back) of the torso, `x` to the left of the middle of one of its parts. */
  front(P, name, u, x, side = 1) {
    const h = this.by[name], S = P.fk(), b = h.b, t = u * h.len;
    // walk round the ring to the place that far across
    let ang = 0, r = radius(h, u, side > 0 ? 0 : Math.PI), px = 0, pz = r * side;
    const sgn = h.V[0] > 0 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      ang = Math.asin(clamp(x / Math.max(r, 0.05), -0.97, 0.97));
      const a = side > 0 ? ang * sgn : Math.PI - ang * sgn;
      r = radius(h, u, a); px = Math.sin(ang) * r; pz = Math.cos(ang) * r * side;
    }
    S.point(_w, 0, b, h.a[0] + px, h.a[1] + t, h.a[2] + pz);
    // torsos are flatter than circles
    const w = radius(h, u, Math.PI / 2), d = radius(h, u, side > 0 ? 0 : Math.PI);
    let nx = px / (w * w), nz = pz / (d * d); const l = Math.hypot(nx, nz) || 1;
    qrot(_v, 0, S.wq, b * 4, nx / l, 0, nz / l);
    return { p: [_w[0], _w[1], _w[2]], n: [_v[0], _v[1], _v[2]] };
  }

  /** Nearest surface among `parts` to a model point: { d, p, n, part }. The result is reused. */
  near(P, q, parts = CORE) {
    const S = P.fk(), H = this.hit; H.d = 9;
    for (const name of parts) {
      const h = this.by[name], b = h.b, dx = q[0] - S.wp[b * 3], dy = q[1] - S.wp[b * 3 + 1], dz = q[2] - S.wp[b * 3 + 2];
      if (H.d < 9 && Math.hypot(dx, dy, dz) - h.len - h.max - 0.15 > H.d) continue;
      qirot(_v, 0, S.wq, b * 4, dx, dy, dz);
      const x = _v[0] - h.a[0], y = _v[1] - h.a[1], z = _v[2] - h.a[2];
      const t = x * h.X[0] + y * h.X[1] + z * h.X[2], tc = clamp(t, 0, h.len), over = t - tc;
      const cu = x * h.U[0] + y * h.U[1] + z * h.U[2], cv = x * h.V[0] + y * h.V[1] + z * h.V[2], rr = Math.hypot(cu, cv) || 1e-6;
      const R = radius(h, tc / h.len, Math.atan2(cv, cu));
      let d, eu = cu / rr, ev = cv / rr, et = 0, su = eu * R, sv = ev * R;
      if (over) {
        if (rr > R) { d = Math.hypot(rr - R, over); et = over / d; eu *= (rr - R) / d; ev *= (rr - R) / d; }
        else { d = Math.abs(over); et = Math.sign(over); eu = ev = 0; su = cu; sv = cv; }
      } else d = rr - R;
      if (d >= H.d) continue;
      H.d = d; H.part = name;
      const L = (a, c, e, i) => h.X[i] * a + h.U[i] * c + h.V[i] * e;
      S.point(_w, 0, b, h.a[0] + L(tc, su, sv, 0), h.a[1] + L(tc, su, sv, 1), h.a[2] + L(tc, su, sv, 2));
      H.p[0] = _w[0]; H.p[1] = _w[1]; H.p[2] = _w[2];
      qrot(_v, 0, S.wq, b * 4, L(et, eu, ev, 0), L(et, eu, ev, 1), L(et, eu, ev, 2));
      H.n[0] = _v[0]; H.n[1] = _v[1]; H.n[2] = _v[2];
    }
    return H;
  }
  dist(P, q, parts) { return this.near(P, q, parts).d; }
}

/** The skin of a poser, estimated when nobody supplied one. */
export const skinOf = P => (P.skin ||= P.m.skin ||= new Skin(P.m));
