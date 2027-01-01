// Skeletons, skinning helpers and the pose solver.
import { m4 } from './gl.js';

export const B = { hips: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9, thighL: 10, shinL: 11, footL: 12, thighR: 13, shinR: 14, footR: 15, prop: 16, off: 17, tail: 18, aux: 19 };
export const NB = 20;
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14, 9, 6, 0, -1];

// A skeleton is a list of joint pivots in model space.
export function humanoid(o = {}) {
  const h = o.h || 1, w = o.w || 1, sh = (o.sh || 0.215) * w, hipW = 0.105 * w * (o.hipW || 1), leg = o.leg || 1, arm = o.arm || 1;
  const hipY = 0.95 * leg * h, Y = y => hipY + (y - 0.95) * h;
  const J = [];
  J[0] = [0, hipY, 0]; J[1] = [0, Y(1.08), 0]; J[2] = [0, Y(1.28), 0]; J[3] = [0, Y(1.52), 0.01];
  const sy = Y(1.43), ua = 0.29 * arm * h, fa = 0.26 * arm * h;
  // Bind pose: arms hang slightly out from the body.
  const out = 0.07 * w + (o.armOut || 0);
  for (const [s, i] of [[1, 4], [-1, 7]]) { J[i] = [s * sh, sy, 0]; J[i + 1] = [s * (sh + out), sy - ua, -0.01]; J[i + 2] = [s * (sh + out * 1.5), sy - ua - fa, 0.03]; }
  for (const [s, i] of [[1, 10], [-1, 13]]) { J[i] = [s * hipW, hipY - 0.04 * h, 0]; J[i + 1] = [s * (hipW + 0.02), hipY * 0.54, 0.02]; J[i + 2] = [s * (hipW + 0.03), 0.1 * h, -0.01]; }
  J[16] = [J[9][0], J[9][1] - 0.08 * h, J[9][2] + 0.01]; J[17] = [J[6][0], J[6][1] - 0.08 * h, J[6][2] + 0.01];
  J[18] = [0, hipY + 0.02, -0.08]; J[19] = o.aux || [0, 0, 0];
  return { J, parent: o.parents || PARENT, h, w, hipY, Y, n: NB, kind: 'human' };
}
export function custom(J, parent, kind) { return { J, parent, n: J.length, kind, h: 1 }; }

// Pose: per-bone euler (x, y, z) plus a root offset. Rotation order Y*X*Z.
export class Pose {
  constructor(sk) { this.sk = sk; this.r = new Float32Array(sk.n * 3); this.t = new Float32Array(sk.n * 3); this.s = new Float32Array(sk.n).fill(1); this.world = new Float32Array(sk.n * 16); this.root = m4.id(); }
  clear() { this.r.fill(0); this.t.fill(0); this.s.fill(1); return this; }
  set(b, x = 0, y = 0, z = 0) { this.r[b * 3] = x; this.r[b * 3 + 1] = y; this.r[b * 3 + 2] = z; return this; }
  add(b, x = 0, y = 0, z = 0) { this.r[b * 3] += x; this.r[b * 3 + 1] += y; this.r[b * 3 + 2] += z; return this; }
  move(b, x, y, z) { this.t[b * 3] += x; this.t[b * 3 + 1] += y; this.t[b * 3 + 2] += z; return this; }
  solve(rootM) {
    const { J, parent, n } = this.sk, W = this.world;
    for (let i = 0; i < n; i++) {
      const p = parent[i], j = J[i], pj = p < 0 ? ZERO : J[p];
      m4.trs(L, j[0] - pj[0] + this.t[i * 3], j[1] - pj[1] + this.t[i * 3 + 1], j[2] - pj[2] + this.t[i * 3 + 2], this.r[i * 3 + 1], this.r[i * 3], this.r[i * 3 + 2], this.s[i]);
      mulTo(p < 0 ? rootM : W, p < 0 ? 0 : p * 16, L, W, i * 16);
    }
    return this;
  }
  // Write skinning matrices (world * inverse bind) into the renderer's bone array.
  write(out, base) {
    const { J, n } = this.sk, W = this.world;
    for (let i = 0; i < n; i++) {
      const k = i * 16, o = (base + i) * 12, x = J[i][0], y = J[i][1], z = J[i][2];
      for (let r = 0; r < 3; r++) {
        const a = W[k + r], b = W[k + 4 + r], c = W[k + 8 + r];
        out[o + r * 4] = a; out[o + r * 4 + 1] = b; out[o + r * 4 + 2] = c; out[o + r * 4 + 3] = W[k + 12 + r] - (a * x + b * y + c * z);
      }
    }
  }
  pos(b, ox = 0, oy = 0, oz = 0) { const W = this.world, k = b * 16; return [W[k] * ox + W[k + 4] * oy + W[k + 8] * oz + W[k + 12], W[k + 1] * ox + W[k + 5] * oy + W[k + 9] * oz + W[k + 13], W[k + 2] * ox + W[k + 6] * oy + W[k + 10] * oz + W[k + 14]]; }
}
const ZERO = [0, 0, 0], L = new Float32Array(16);
function mulTo(A, a, Bm, O, o) {
  for (let c = 0; c < 4; c++) { const b0 = Bm[c * 4], b1 = Bm[c * 4 + 1], b2 = Bm[c * 4 + 2], b3 = Bm[c * 4 + 3];
    for (let r = 0; r < 4; r++) O[o + c * 4 + r] = A[a + r] * b0 + A[a + 4 + r] * b1 + A[a + 8 + r] * b2 + A[a + 12 + r] * b3; }
}

// Loft a limb through rings. ring: { p:[x,y,z], rx, rz, b, b2, w, sq, dz, dx }
// Rings run along the limb; the section's x axis stays near `side`.
export function loft(m, rings, seg = 10, o = {}) {
  const n = rings.length, base = m.n, P = [];
  const side = o.side || [1, 0, 0];
  let len = 0; const lens = [0];
  for (let i = 1; i < n; i++) lens.push(len += Math.hypot(rings[i].p[0] - rings[i - 1].p[0], rings[i].p[1] - rings[i - 1].p[1], rings[i].p[2] - rings[i - 1].p[2]));
  const a0 = o.a0 ?? 0, arc = o.arc ?? Math.PI * 2, closed = arc > 6.28;
  for (let i = 0; i < n; i++) {
    const R = rings[i], A = rings[Math.max(0, i - 1)].p, C = rings[Math.min(n - 1, i + 1)].p;
    let t = o.axis || nrm([C[0] - A[0], C[1] - A[1], C[2] - A[2]]);
    let u = nrm(sub(side, t, dot(side, t))); let v = crs(u, t); // for t=+y,u=+x => v=+z
    const row = [];
    for (let j = 0; j <= seg; j++) {
      const a = a0 + (j / seg) * arc; let c = Math.cos(a), s = Math.sin(a);
      const e = R.sq || o.sq || 1; if (e !== 1) { c = Math.sign(c) * Math.abs(c) ** e; s = Math.sign(s) * Math.abs(s) ** e; }
      let k = o.fn ? o.fn(a, i / (n - 1), R) : 1;
      const rz = (s > 0 ? (R.rf ?? R.rz) : (R.rb ?? R.rz)) ?? R.rx;
      const X = c * R.rx * k + (R.dx || 0), Z = s * rz * k + (R.dz || 0);
      row.push([R.p[0] + u[0] * X + v[0] * Z, R.p[1] + u[1] * X + v[1] * Z + (o.lift ? o.lift(a, i / (n - 1)) : 0), R.p[2] + u[2] * X + v[2] * Z]);
    }
    P.push(row);
  }
  const circ = (rings[n >> 1].rx + (rings[n >> 1].rz ?? rings[n >> 1].rx)) * 3.14 * (arc / 6.283);
  for (let i = 0; i < n; i++) {
    const R = rings[i];
    if (R.b !== undefined) m.bind(R.b, R.b2 ?? R.b, R.w ?? 1);
    for (let j = 0; j <= seg; j++) {
      const g = (ii, jj) => P[Math.max(0, Math.min(n - 1, ii))][closed ? (jj + seg) % seg : Math.max(0, Math.min(seg, jj))];
      const p = P[i][j]; let l = g(i, j - 1), r = g(i, j + 1); const d = g(i - 1, j), up = g(i + 1, j);
      if (R.rx < 1e-4) { const q = i === 0 ? 1 : i - 1; l = g(q, j - 1); r = g(q, j + 1); }
      let N = crs([r[0] - l[0], r[1] - l[1], r[2] - l[2]], [up[0] - d[0], up[1] - d[1], up[2] - d[2]]);
      if (Math.hypot(N[0], N[1], N[2]) < 1e-9) { const c = R.p; N = o.flip ? [p[0] - c[0], p[1] - c[1], p[2] - c[2]] : [c[0] - p[0], c[1] - p[1], c[2] - p[2]]; }
      // cross(around, along) points inward for this parameterisation.
      N = o.flip ? N : [-N[0], -N[1], -N[2]];
      if (R.rx < 1e-4) { const c = rings[i === 0 ? 1 : i - 1].p; N = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; }
      if (o.skin) { const s = o.skin(p, i / (n - 1), a0 + (j / seg) * arc); m.bind(s[0], s[1], s[2]); }
      m.vert(p[0], p[1], p[2], N[0], N[1], N[2], (j / seg) * circ * m.uvs, lens[i] * m.uvs, (R.sh ?? 1) * (o.shade ? o.shade(a0 + (j / seg) * arc, i / (n - 1)) : 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; o.flip ? m.quadI(a, a + 1, a + seg + 2, a + seg + 1) : m.quadI(a, a + seg + 1, a + seg + 2, a + 1); }
  return m;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b, k) => [a[0] - b[0] * k, a[1] - b[1] * k, a[2] - b[2] * k];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Resample a short list of control rings into a smooth run.
export function smoothRings(C, k = 2) {
  if (k <= 1) return C;
  const out = [], keys = ['rx', 'rz', 'rf', 'rb', 'dz', 'dx'];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < C.length - 1; i++) {
    const a = C[Math.max(0, i - 1)], b = C[i], c = C[i + 1], d = C[Math.min(C.length - 1, i + 2)];
    for (let s = 0; s < k; s++) {
      const t = s / k, R = { ...(t < 0.5 ? b : c), p: [0, 1, 2].map(j => cr(a.p[j], b.p[j], c.p[j], d.p[j], t)) };
      for (const key of keys) if (b[key] !== undefined || c[key] !== undefined) { const off = key[0] === 'd', g = q => q[key] ?? (off ? 0 : q.rz ?? q.rx); R[key] = Math.max(off ? -9 : 0, cr(g(a), g(b), g(c), g(d), t)); }
      if (b.b !== undefined && c.b !== undefined) {
        // blend weights across the span
        const wb = weights(b), wc = weights(c), mixw = {};
        for (const q in wb) mixw[q] = (mixw[q] || 0) + wb[q] * (1 - t); for (const q in wc) mixw[q] = (mixw[q] || 0) + wc[q] * t;
        const e = Object.entries(mixw).sort((x, y) => y[1] - x[1]);
        R.b = +e[0][0]; R.b2 = e[1] ? +e[1][0] : R.b; R.w = e[1] ? e[0][1] / (e[0][1] + e[1][1]) : 1;
      }
      out.push(R);
    }
  }
  out.push(C[C.length - 1]); return out;
}
const weights = r => { const w = {}; w[r.b] = r.w ?? 1; if (r.b2 !== undefined && r.b2 !== r.b) w[r.b2] = (w[r.b2] || 0) + 1 - (r.w ?? 1); else w[r.b] = 1; return w; };
