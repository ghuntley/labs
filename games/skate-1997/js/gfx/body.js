// Procedural skinned people. Bind pose: standing, facing +z, arms straight out.
// The character's left side is +x.
import * as THREE from 'three';
import { rgb, mixc, mulc } from './geo.js';
import { actorMaterial } from './mat.js';
import { rng, clamp, lerp, smooth } from '../util.js';

export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5,
  clavL: 6, armL: 7, foreL: 8, handL: 9, fingL: 10, idxL: 11, thumbL: 12,
  clavR: 13, armR: 14, foreR: 15, handR: 16, fingR: 17, idxR: 18, thumbR: 19,
  thighL: 20, shinL: 21, footL: 22, thighR: 23, shinR: 24, footR: 25,
};
export const DIM = { hipY: 0.96, hipX: 0.095, thigh: 0.44, shin: 0.43, ankle: 0.09, shX: 0.178, shY: 1.43, upper: 0.285, fore: 0.255, headY: 1.555 };

const J = []; // [parent, x, y, z]
J[B.hips] = [-1, 0, 0.98, 0];
J[B.spine] = [B.hips, 0, 1.08, -0.01];
J[B.chest] = [B.spine, 0, 1.25, -0.01];
J[B.neck] = [B.chest, 0, 1.47, -0.015];
J[B.head] = [B.neck, 0, 1.555, -0.005];
J[B.jaw] = [B.head, 0, 1.615, 0.0];
for (const [s, o] of [[1, 0], [-1, 7]]) {
  J[B.clavL + o] = [B.chest, s * 0.04, 1.42, 0.0];
  J[B.armL + o] = [B.clavL + o, s * DIM.shX, DIM.shY, -0.01];
  J[B.foreL + o] = [B.armL + o, s * (DIM.shX + DIM.upper), DIM.shY, -0.01];
  J[B.handL + o] = [B.foreL + o, s * (DIM.shX + DIM.upper + DIM.fore), DIM.shY, -0.01];
  const w = DIM.shX + DIM.upper + DIM.fore;
  J[B.fingL + o] = [B.handL + o, s * (w + 0.092), DIM.shY, -0.02];
  J[B.idxL + o] = [B.handL + o, s * (w + 0.092), DIM.shY, 0.02];
  J[B.thumbL + o] = [B.handL + o, s * (w + 0.025), DIM.shY - 0.01, 0.025];
}
for (const [s, o] of [[1, 0], [-1, 3]]) {
  J[B.thighL + o] = [B.hips, s * DIM.hipX, DIM.hipY, 0];
  J[B.shinL + o] = [B.thighL + o, s * DIM.hipX, DIM.hipY - DIM.thigh, 0];
  J[B.footL + o] = [B.shinL + o, s * DIM.hipX, DIM.ankle, 0];
}
export const JOINTS = J;

// Atlas layout in 0..1 (u right, v up).
const R_TORSO = [0, 0.5, 0.5, 0.5], R_HEAD = [0.5, 0.5, 0.5, 0.5], R_ARM = [0, 0.25, 0.5, 0.25], R_LEG = [0.5, 0, 0.5, 0.5], R_PLAIN = [0.02, 0.02, 0.2, 0.2], R_CLOTH = [0.25, 0, 0.25, 0.25];

class Skin {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.m = []; this.si = []; this.sw = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, c, uv, w, skin = 0, gloss = 0.05) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.uv.push(uv[0], uv[1]);
    this.m.push(skin, 0, gloss, 0);
    let t = 0; const ww = typeof w === 'number' ? [[w, 1]] : w;
    for (const e of ww) t += e[1];
    for (let k = 0; k < 4; k++) { const e = ww[k]; this.si.push(e ? e[0] : 0); this.sw.push(e ? e[1] / t : 0); }
    return this.count - 1;
  }
  // grid[r][k] = {p, c, w, uv, s, g}
  grid(rows, { closed = true, flip = false, capA = false, capB = false } = {}) {
    const R = rows.length, N = rows[0].length, W = closed ? N + 1 : N;
    const at = (r, k) => rows[clamp(r, 0, R - 1)][closed ? ((k % N) + N) % N : clamp(k, 0, N - 1)].p;
    const i0 = this.count;
    for (let r = 0; r < R; r++) for (let k = 0; k < W; k++) {
      const a = at(r, k - 1), b = at(r, k + 1), c = at(r - 1, k), d = at(r + 1, k);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-10) { // degenerate pole
        const o = rows[r === 0 ? Math.min(1, R - 1) : r - 1]; const m = [0, 0, 0];
        for (const q of o) { m[0] += q.p[0] / N; m[1] += q.p[1] / N; m[2] += q.p[2] / N; }
        const p = at(r, k); nx = p[0] - m[0]; ny = p[1] - m[1]; nz = p[2] - m[2]; l = Math.hypot(nx, ny, nz) || 1;
        if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      }
      const f = (flip ? -1 : 1) / l;
      const q = rows[r][k % N];
      let uv = q.uv || [R_PLAIN[0] + 0.1, R_PLAIN[1] + 0.1];
      if (k === N && q.uvEnd) uv = q.uvEnd;
      this.v(q.p, [nx * f, ny * f, nz * f], q.c, uv, q.w, q.s ?? 0, q.g ?? 0.04);
    }
    for (let r = 0; r < R - 1; r++) for (let k = 0; k < W - 1; k++) {
      const a = i0 + r * W + k, b = a + W;
      if (flip) this.i.push(a, b, b + 1, a, b + 1, a + 1); else this.i.push(a, a + 1, b + 1, a, b + 1, b);
    }
    const cap = (r, rev) => {
      const row = rows[r], o = rows[r === 0 ? 1 : R - 2];
      const m = [0, 0, 0], mo = [0, 0, 0];
      for (let k = 0; k < N; k++) for (let a = 0; a < 3; a++) { m[a] += row[k].p[a] / N; mo[a] += o[k].p[a] / N; }
      let n = [m[0] - mo[0], m[1] - mo[1], m[2] - mo[2]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
      const q0 = row[0];
      const c0 = this.v(m, n, q0.c, q0.uv || [0.1, 0.1], q0.w, q0.s ?? 0, q0.g ?? 0.04);
      for (const q of row) this.v(q.p, n, q.c, q.uv || [0.1, 0.1], q.w, q.s ?? 0, q.g ?? 0.04);
      for (let k = 0; k < N; k++) { const a = c0 + 1 + k, b = c0 + 1 + (k + 1) % N; (rev !== flip) ? this.i.push(c0, b, a) : this.i.push(c0, a, b); }
    };
    if (capA) cap(0, true);
    if (capB) cap(R - 1, false);
  }
  // Ellipsoid with optional deformation.
  blob(c, r, w, col, { ws = 10, hs = 8, s = 0, g = 0.04, fn, rot, uvf } = {}) {
    const rows = [];
    const e = rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')) : null;
    const t = new THREE.Vector3();
    for (let j = 0; j <= hs; j++) {
      const ph = Math.PI * (1 - j / hs), row = [];
      for (let k = 0; k < ws; k++) {
        const th = (k / ws) * Math.PI * 2;
        const d = [Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)];
        let p = [d[0] * r[0], d[1] * r[1], d[2] * r[2]], cc = col, ww = w;
        if (fn) { const o = fn(d, p); if (o) { p = o.p || p; cc = o.c || cc; ww = o.w || ww; } }
        if (e) { t.set(p[0], p[1], p[2]).applyMatrix4(e); p = [t.x, t.y, t.z]; }
        row.push({ p: [c[0] + p[0], c[1] + p[1], c[2] + p[2]], c: cc, w: ww, s, g, uv: uvf?.(d) });
      }
      rows.push(row);
    }
    // th goes from +z toward +x, rows go up: u x v = outward
    this.grid(rows);
  }
  // Tube along a polyline of stations {p, r:[ra, rb], w, c}. `up` orients ra.
  tube(st, { seg = 10, up = [0, 1, 0], capA = true, capB = true, s = 0, g = 0.04, rect, fn, sq = 2 } = {}) {
    const rows = [];
    const A = new THREE.Vector3(), Uu = new THREE.Vector3(), Vv = new THREE.Vector3(), ref = new THREE.Vector3(...up);
    st.forEach((q, i) => {
      const a = st[Math.max(0, i - 1)].p, b = st[Math.min(st.length - 1, i + 1)].p;
      A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      Uu.copy(q.up ? new THREE.Vector3(...q.up) : ref); Uu.addScaledVector(A, -Uu.dot(A)).normalize();
      Vv.crossVectors(A, Uu); // A x U
      const row = [];
      for (let k = 0; k < seg; k++) {
        const th = (k / seg) * Math.PI * 2;
        let cs = Math.cos(th), sn = Math.sin(th);
        if (sq !== 2) { cs = Math.sign(cs) * Math.abs(cs) ** (2 / sq); sn = Math.sign(sn) * Math.abs(sn) ** (2 / sq); }
        let ra = q.r[0] * cs, rb = (q.r[1] ?? q.r[0]) * sn;
        let c = q.c;
        if (fn) { const o = fn(i / (st.length - 1), th, cs, sn, i); if (o) { ra *= o.k ?? 1; rb *= o.k ?? 1; c = o.c || c; } }
        const off = q.o || [0, 0];
        ra += off[0]; rb += off[1];
        const p = [q.p[0] + Uu.x * ra + Vv.x * rb, q.p[1] + Uu.y * ra + Vv.y * rb, q.p[2] + Uu.z * ra + Vv.z * rb];
        const e = { p, c, w: q.w, s: q.s ?? s, g: q.g ?? g };
        if (rect) {
          const vv = rect[1] + 0.006 + (rect[3] - 0.012) * clamp(q.t ?? i / (st.length - 1), 0, 1);
          e.uv = [rect[0] + 0.004 + (rect[2] - 0.008) * (k / seg), vv];
          if (k === 0) e.uvEnd = [rect[0] + rect[2] - 0.004, vv];
        }
        row.push(e);
      }
      rows.push(row);
    });
    // around: U -> V = A x U, so U x V = A. u x axis = outward.
    this.grid(rows, { capA, capB });
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('amat', new THREE.Float32BufferAttribute(this.m, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.i);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2);
    return g;
  }
}

const gauss = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
const W1 = [1, 1, 1];

// Catmull interpolation of a table of rows keyed by first column.
function table(T, y) {
  if (y <= T[0][0]) return T[0].slice(1);
  for (let i = 0; i < T.length - 1; i++) if (y <= T[i + 1][0]) {
    const t = (y - T[i][0]) / (T[i + 1][0] - T[i][0]);
    const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)];
    return b.slice(1).map((_, k) => {
      k++; const p0 = a[k], p1 = b[k], p2 = c[k], p3 = d[k];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    });
  }
  return T[T.length - 1].slice(1);
}

// y, half width, front depth, back depth, z centre
const TORSO = [
  [0.86, 0.10, 0.07, 0.08, 0], [0.92, 0.152, 0.095, 0.112, 0], [1.0, 0.155, 0.1, 0.105, 0], [1.08, 0.143, 0.1, 0.09, 0.0],
  [1.16, 0.147, 0.104, 0.092, 0.0], [1.25, 0.168, 0.118, 0.102, 0.0], [1.33, 0.182, 0.124, 0.11, -0.005], [1.39, 0.186, 0.11, 0.106, -0.01],
  [1.435, 0.172, 0.09, 0.095, -0.014], [1.47, 0.13, 0.072, 0.08, -0.015], [1.5, 0.085, 0.062, 0.066, -0.013], [1.53, 0.06, 0.056, 0.058, -0.012],
];

function torsoW(y, x) {
  if (y < 1.02) return [[B.hips, 1]];
  if (y < 1.14) { const t = smooth(1.02, 1.14, y); return [[B.hips, 1 - t], [B.spine, t]]; }
  if (y < 1.3) { const t = smooth(1.16, 1.3, y); return [[B.spine, 1 - t], [B.chest, t]]; }
  const ax = Math.abs(x);
  if (y > 1.49) { const t = smooth(1.49, 1.56, y); return [[B.chest, 1 - t], [B.neck, t]]; }
  if (ax > 0.08 && y > 1.3) { const t = smooth(0.08, 0.17, ax) * smooth(1.3, 1.42, y) * 0.6; const u = smooth(0.13, 0.19, ax) * smooth(1.32, 1.4, y) * 0.45; return [[B.chest, Math.max(0.01, 1 - t - u * 0.5)], [x > 0 ? B.clavL : B.clavR, t], [x > 0 ? B.armL : B.armR, u + 0.001]]; }
  return [[B.chest, 1]];
}

function torsoPoint(y, th, o) {
  // th 0 = front, +th toward +x
  let [hw, fd, bd, zc] = table(TORSO, y);
  const bulk = o.bulk ?? 1, belly = o.belly ?? 0;
  hw *= bulk; fd *= bulk; bd *= bulk;
  if (o.fem) { hw *= 1 - 0.1 * gauss(y, 1.12, 0.08) + 0.06 * gauss(y, 0.95, 0.06) - 0.08 * smooth(1.3, 1.42, y); }
  const sn = Math.sin(th), cs = Math.cos(th);
  const e = 2 / (2.5 - 0.4 * smooth(1.36, 1.46, y));
  let x = hw * Math.sign(sn) * Math.abs(sn) ** e;
  let z = (cs > 0 ? fd : bd) * Math.sign(cs) * Math.abs(cs) ** e;
  const ax = Math.abs(x);
  let d = 0;
  if (cs > 0) {
    if (o.fem) d += 0.035 * gauss(ax, 0.075, 0.05) * gauss(y, 1.29, 0.05);
    else {
      d += 0.016 * gauss(ax, 0.085, 0.065) * gauss(y, 1.33, 0.055) * (o.muscle ?? 1);
      d -= 0.008 * gauss(ax, 0, 0.015) * gauss(y, 1.3, 0.08);
      if (o.bare) {
        d += 0.006 * gauss(ax, 0.035, 0.025) * (gauss(y, 1.2, 0.02) + gauss(y, 1.15, 0.02) + gauss(y, 1.1, 0.02));
        d -= 0.004 * gauss(ax, 0, 0.01) * gauss(y, 1.15, 0.08);
      }
    }
    d += belly * 0.07 * gauss(y, 1.1, 0.1) * cs;
  } else {
    d -= 0.008 * gauss(ax, 0, 0.02) * gauss(y, 1.25, 0.15);
    d += 0.01 * gauss(ax, 0.09, 0.05) * gauss(y, 1.36, 0.06);
  }
  z += Math.sign(cs) * d * Math.abs(cs);
  const inf = o.inflate ?? 0;
  x *= 1 + inf; z *= 1 + inf;
  return [x, y, z + zc];
}

function addTorso(S, o, y0, y1, rowsN, seg, colFn, extra = {}) {
  const rows = [];
  for (let j = 0; j <= rowsN; j++) {
    const t = j / rowsN, y = lerp(y0, y1, t), row = [];
    for (let k = 0; k < seg; k++) {
      const th = ((k / seg) - 0.5) * Math.PI * 2; // seam at the back
      const p = torsoPoint(y, th, { ...o, ...extra });
      if (extra.wave) { const wv = 1 + extra.wave * Math.sin(th * 7 + y * 30) * smooth(y1, y0, y); p[0] *= wv; p[2] *= wv; }
      const rect = extra.rect || R_TORSO;
      const vv = rect[1] + 0.004 + (rect[3] - 0.008) * clamp((y - 0.86) / 0.68, 0, 1);
      const e = { p, c: colFn(y, th, p), w: torsoW(y, p[0]), s: extra.s ?? 0, g: extra.g ?? 0.04, uv: [rect[0] + 0.004 + (rect[2] - 0.008) * (k / seg), vv] };
      if (k === 0) e.uvEnd = [rect[0] + rect[2] - 0.004, vv];
      row.push(e);
    }
    rows.push(row);
  }
  S.grid(rows, { capA: !!extra.capA, capB: !!extra.capB });
}

// ---------- head ----------
const HS = 1.1, HPIV = [0, 1.56, 0.0], HDROP = -0.022;
const headXform = (v, a) => HPIV[a] + (v - HPIV[a]) * HS + (a === 1 ? HDROP : 0);
const HC = [0, 1.665, 0.012]; // head centre
function headShape(d) {
  // d unit direction; returns offset from HC
  let [x, y, z] = d;
  let rx = 0.08, ry = 0.11, rz = 0.099;
  // jaw taper
  const low = smooth(0.0, -1.0, y);
  rx *= 1 - 0.2 * low * low - 0.05 * low;
  rx *= 1 + 0.07 * gauss(y, -0.55, 0.2);
  let px = x * rx, py = y * ry, pz = z * rz;
  if (z < 0) { pz *= 1.05; if (y < 0) pz *= 1 - 0.45 * smooth(0, -0.8, y); }
  else {
    pz *= 0.97;
    // flatten face front a little
    pz -= 0.008 * gauss(y, 0.0, 0.5) * (1 - Math.abs(x));
    // chin forward and squarer
    pz += 0.014 * gauss(y, -0.8, 0.2) * gauss(x, 0, 0.4);
    py -= 0.006 * gauss(y, -0.85, 0.2) * gauss(x, 0, 0.5);
    // brow ridge
    pz += 0.007 * gauss(y, 0.2, 0.08) * gauss(Math.abs(x), 0.35, 0.3);
    // eye sockets
    pz -= 0.009 * gauss(y, 0.06, 0.1) * gauss(Math.abs(x), 0.4, 0.16);
    // cheekbones
    px *= 1 + 0.06 * gauss(y, -0.12, 0.15) * gauss(Math.abs(x), 0.7, 0.25);
    pz += 0.005 * gauss(y, -0.15, 0.12) * gauss(Math.abs(x), 0.55, 0.2);
    // muzzle
    pz += 0.008 * gauss(y, -0.45, 0.16) * gauss(x, 0, 0.35);
    // nose
    const nose = gauss(x, 0, 0.12 + 0.07 * smooth(0.1, -0.25, y)) * smooth(0.18, -0.2, y) * (1 - smooth(-0.24, -0.34, y));
    pz += 0.026 * nose;
    pz += 0.01 * gauss(Math.abs(x), 0.17, 0.08) * gauss(y, -0.25, 0.07);
  }
  // cranium
  if (y > 0.3) px *= 1.02;
  return [px, py, pz];
}
// Head uv: cylindrical around, front centred.
const headUV = (u, v) => [R_HEAD[0] + 0.01 + (R_HEAD[2] - 0.02) * u, R_HEAD[1] + 0.01 + (R_HEAD[3] - 0.02) * v];
// angular mapping that gives the face more texels
const faceWarp = a => Math.sign(a) * (Math.abs(a) / Math.PI) ** 0.75; // a in -pi..pi -> -1..1
const faceUnwarp = w => Math.sign(w) * Math.abs(w) ** (1 / 0.75) * Math.PI;

function jawW(d) {
  if (d[2] < -0.1) return B.head;
  const t = smooth(-0.36, -0.52, d[1]) * smooth(-0.1, 0.45, d[2]);
  return t <= 0.001 ? B.head : [[B.head, 1 - t], [B.jaw, t]];
}

function addHead(S, o, hi) {
  const ws = hi ? 40 : 14, hs = hi ? 32 : 10;
  const rows = [];
  for (let j = 0; j <= hs; j++) {
    const v = j / hs;
    // more rows around the features
    const ph = lerp(-1.45, Math.PI / 2, v);
    const row = [];
    for (let k = 0; k < ws; k++) {
      const w = (k / ws) * 2 - 1, a = faceUnwarp(w);
      const d = [Math.cos(ph) * Math.sin(a), Math.sin(ph), Math.cos(ph) * Math.cos(a)];
      const p = headShape(d);
      const e = { p: [HC[0] + p[0], HC[1] + p[1], HC[2] + p[2]], c: W1, w: jawW(d), s: 1, g: 0.03, uv: headUV(k / ws, v) };
      if (k === 0) e.uvEnd = headUV(1, v);
      row.push(e);
    }
    rows.push(row);
  }
  S.grid(rows);
  const skin = rgb(o.skin);
  // ears
  for (const s of [1, -1]) S.blob([s * 0.077, 1.655, 0.0], [0.012, 0.03, 0.019], B.head, mulc(skin, 0.92), { ws: 8, hs: 6, s: 1, rot: [0, s * 0.3, 0] });
}
function addNeck(S, o, hi) {
  const skin = rgb(o.skin), neckC = mixc(skin, rgb(o.burn || '#b8452f'), 0.3);
  S.tube([
    { p: [0, 1.46, -0.015], r: [0.064, 0.07], w: [[B.chest, 1]], c: neckC },
    { p: [0, 1.515, -0.012], r: [0.058, 0.06], w: [[B.neck, 0.7], [B.chest, 0.3]], c: mulc(neckC, 0.92) },
    { p: [0, 1.555, -0.004], r: [0.057, 0.058], w: [[B.neck, 0.5], [B.head, 0.5]], c: mulc(neckC, 0.78) },
    { p: [0, 1.62, 0.005], r: [0.055, 0.056], w: B.head, c: mulc(neckC, 0.7) },
  ], { up: [0, 0, 1], seg: hi ? 14 : 8, capA: false, capB: false, s: 1, g: 0.03 });
}
function dirOf(a, ph) { return [Math.cos(ph) * Math.sin(a), Math.sin(ph), Math.cos(ph) * Math.cos(a)]; }

function shell(S, { from, to, a0 = -Math.PI, a1 = Math.PI, grow = 0.01, col, ws = 20, hs = 8, fn, w = B.head, closed = true }) {
  const rows = [];
  for (let j = 0; j <= hs; j++) {
    const row = [];
    const n = closed ? ws : ws + 1;
    for (let k = 0; k < n; k++) {
      const a = lerp(a0, a1, k / ws);
      const f = typeof from === 'function' ? from(a) : from;
      const ph = lerp(f, to, j / hs);
      const d = dirOf(a, ph);
      let p = headShape(d);
      let gk = typeof grow === 'function' ? grow(a, ph, j / hs) : grow;
      p = [p[0] + d[0] * gk, p[1] + d[1] * gk, p[2] + d[2] * gk];
      let c = typeof col === 'function' ? col(a, ph, j / hs) : col;
      if (fn) { const o = fn(a, ph, p, j / hs); if (o) { p = o.p || p; c = o.c || c; } }
      row.push({ p: [HC[0] + p[0], HC[1] + p[1], HC[2] + p[2]], c, w, g: 0.08 });
    }
    rows.push(row);
  }
  S.grid(rows, { closed });
}

function addHair(S, o, hi) {
  const hc = rgb(o.hair || '#2a1c14'), st = o.hairStyle || 'short';
  const ws = hi ? 28 : 12, hs = hi ? 10 : 5;
  const line = a => { const f = Math.abs(a); return f < 0.9 ? lerp(0.62, 0.42, f / 0.9) : f < 1.5 ? lerp(0.42, 0.05, (f - 0.9) / 0.6) : lerp(0.05, -0.55, smooth(1.5, 2.4, f)); };
  const shade = (a, ph, t) => mulc(hc, 0.8 + 0.3 * t + 0.08 * Math.sin(a * 23));
  if (st === 'bald') return;
  if (st === 'short' || st === 'crop') {
    shell(S, { from: line, to: 1.57, grow: (a, ph, t) => (st === 'crop' ? 0.004 : 0.006 + 0.012 * t + 0.006 * gauss(a, 0, 0.8) * gauss(ph, 0.8, 0.3)), col: shade, ws, hs });
    
  } else if (st === 'long' || st === 'bob' || st === 'mullet') {
    shell(S, { from: a => (Math.abs(a) < 0.8 ? 0.5 : line(a)), to: 1.57, grow: (a, ph, t) => 0.012 + 0.012 * t, col: shade, ws, hs });
    const len = st === 'long' ? 0.3 : st === 'bob' ? 0.16 : 0.2;
    const a0 = st === 'mullet' ? 1.7 : 1.0;
    const rows = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, row = [];
      for (let k = 0; k <= 16; k++) {
        const a = lerp(a0, Math.PI * 2 - a0, k / 16);
        const r = 0.088 + 0.02 * Math.sin(t * 2.5) + (st === 'long' ? 0.03 * t : 0);
        const y = HC[1] + 0.03 - t * (len + 0.06);
        const w = t > 0.5 && st === 'long' ? [[B.head, 1 - (t - 0.5)], [B.chest, t - 0.5]] : B.head;
        row.push({ p: [Math.sin(a) * r, y, HC[2] + Math.cos(a) * r * 1.12 - 0.01], c: mulc(hc, 1 - 0.3 * t + 0.1 * Math.sin(k * 2.1)), w, g: 0.1 });
      }
      rows.push(row);
    }
    S.grid(rows.reverse(), { closed: false });
    S.grid(rows.map(r => r.map(q => ({ ...q, p: [q.p[0] * 0.93, q.p[1], q.p[2] * 0.93], c: mulc(q.c, 0.6) }))), { closed: false, flip: true });
  } else if (st === 'pony' || st === 'bun') {
    shell(S, { from: line, to: 1.57, grow: 0.01, col: shade, ws, hs });
    if (st === 'bun') S.blob([0, 1.76, -0.07], [0.045, 0.042, 0.045], B.head, hc);
    else S.tube([{ p: [0, 1.71, -0.09], r: [0.025, 0.025], w: B.head, c: hc }, { p: [0, 1.66, -0.14], r: [0.035, 0.03], w: B.head, c: hc }, { p: [0, 1.56, -0.15], r: [0.028, 0.025], w: B.head, c: mulc(hc, 0.85) }, { p: [0, 1.49, -0.14], r: [0.008, 0.008], w: B.head, c: mulc(hc, 0.8) }], { up: [1, 0, 0], seg: 8 });
  } else if (st === 'curly') {
    const r = rng(7);
    shell(S, { from: line, to: 1.57, grow: (a, ph, t) => 0.02 + 0.02 * t + 0.008 * Math.sin(a * 9 + ph * 11), col: (a, ph) => mulc(hc, 0.75 + 0.4 * r()), ws, hs });
  }
  if (o.beard) shell(S, { from: -1.35, to: -0.3, a0: -1.5, a1: 1.5, closed: false, grow: 0.006, col: hc, ws: 14, hs: 5,
    fn: (a, ph, p) => ({ w: jawW(dirOf(a, ph)), p: Math.abs(a) < 0.45 && ph > -0.62 ? p.map(v => v * 0.9) : p }) });
}

function addHat(S, o, hi) {
  const kind = o.hat; if (!kind) return;
  const c1 = rgb(o.hatA || '#2c3a66'), c2 = rgb(o.hatB || '#a3202c');
  const seg = hi ? 32 : 14;
  const cy = kind === 'bucket' ? 1.712 : 1.708, cz = 0.006;
  const panel = (k, n) => { const a = (k / seg) * Math.PI * 2; return a; };
  if (kind === 'bucket') {
    // two-tone panels: build each panel separately for a crisp seam
    const prof = [[0.0, 0.082], [0.045, 0.084], [0.07, 0.078], [0.083, 0.058], [0.092, 0.02], [0.097, 0.0], [0.113, -0.008], [0.128, -0.022], [0.132, -0.028]];
    const panels = 4, per = hi ? 8 : 4;
    for (let q = 0; q < panels; q++) {
      const col = q % 2 ? c2 : c1;
      const rows = [];
      const tilt = (x, y, z) => { const t = -0.16; return [x, cy + y * Math.cos(t) - z * Math.sin(t), cz + y * Math.sin(t) + z * Math.cos(t)]; };
      prof.forEach(([r, y], i) => {
        const row = [];
        for (let k = 0; k <= per; k++) {
          const a = ((q + k / per) / panels) * Math.PI * 2 - 1.75;
          const wav = i > 5 ? 0.006 * Math.sin(a * 3 + 1) : 0;
          const cc = mulc(col, i === 5 ? 0.7 : i > 5 ? 0.95 : 1 + (i < 2 ? 0.1 : 0));
          row.push({ p: tilt(Math.sin(a) * r * 0.93, y + wav, Math.cos(a) * r * 1.08), c: cc, w: B.head, g: 0.03 });
        }
        rows.push(row);
      });
      S.grid(rows, { closed: false, flip: true });
      S.grid(rows.slice(5).map(r => r.map(e => ({ ...e, p: [e.p[0], e.p[1] - 0.006, e.p[2]], c: mulc(e.c, 0.55) }))), { closed: false });
    }
  } else if (kind === 'cap' || kind === 'backcap' || kind === 'police') {
    const dir = kind === 'backcap' ? -1 : 1;
    const rows = [];
    const prof = kind === 'police' ? [[0.094, -0.01], [0.097, 0.025], [0.125, 0.06], [0.12, 0.075], [0.0, 0.085]] : [[0.09, -0.012], [0.092, 0.02], [0.082, 0.055], [0.055, 0.08], [0.0, 0.088]];
    for (const [i, [r, y]] of prof.entries()) {
      const row = [];
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        let c = c1;
        if (kind === 'police' && i === 0) c = k % 2 ? W1 : rgb('#1c2f8a');
        if (kind !== 'police' && Math.cos(a) * dir > 0.6 && i < 3) c = c2;
        row.push({ p: [Math.sin(a) * r * 0.95, cy + y - 0.01, cz + Math.cos(a) * r * 1.1], c, w: B.head });
      }
      rows.push(row);
    }
    if (kind === 'police') rows.splice(1, 0, rows[0].map(e => ({ ...e, p: [e.p[0], e.p[1] + 0.03, e.p[2]] })));
    S.grid(rows);
    const brim = [], under = [];
    for (let j = 0; j <= 3; j++) {
      const r1 = [], r2 = [];
      for (let k = 0; k <= 10; k++) {
        const a = lerp(-1.15, 1.15, k / 10), t = j / 3;
        const len = (kind === 'police' ? 0.05 : 0.085) * Math.cos(a * 1.2);
        const r = 0.09 + len * t;
        const p = [Math.sin(a) * r * 0.95, cy - 0.018 - t * 0.012 - Math.abs(a) * 0.012 * t, cz + dir * Math.cos(a) * r * 1.1];
        const bc = kind === 'police' ? rgb('#111318') : c1;
        r1.push({ p, c: bc, w: B.head, g: kind === 'police' ? 0.6 : 0.03 }); r2.push({ p: [p[0], p[1] - 0.006, p[2]], c: mulc(bc, 0.5), w: B.head });
      }
      brim.push(r1); under.push(r2);
    }
    S.grid(brim, { closed: false, flip: dir > 0 }); S.grid(under, { closed: false, flip: dir < 0 });
  } else if (kind === 'beanie') {
    shell(S, { from: a => lerp(0.42, 0.05, Math.abs(a) / Math.PI), to: 1.57, grow: (a, ph, t) => (t < 0.25 ? 0.02 : 0.014) + 0.03 * smooth(0.5, 1, t), col: (a, ph, t) => (t < 0.25 ? c2 : mulc(c1, 0.9 + 0.1 * Math.sin(a * 30))), ws: seg, hs: 10 });
  } else if (kind === 'helmet') {
    shell(S, { from: a => lerp(0.4, -0.1, Math.abs(a) / Math.PI), to: 1.57, grow: 0.03, col: (a) => (Math.abs(Math.sin(a * 2)) < 0.3 ? c2 : c1), ws: seg, hs: 8 });
  } else if (kind === 'phones') {
    for (const s of [1, -1]) S.blob([s * 0.092, 1.655, 0.0], [0.02, 0.04, 0.04], B.head, c1, { g: 0.4 });
    const st = []; for (let k = 0; k <= 10; k++) { const a = lerp(-1.6, 1.6, k / 10); st.push({ p: [Math.sin(a) * 0.1, 1.66 + Math.cos(a) * 0.135, 0], r: [0.008, 0.012], w: B.head, c: c2 }); }
    S.tube(st, { up: [0, 0, 1], seg: 6 });
  }
}

// ---------- limbs ----------
function addArm(S, o, s, hi) {
  const off = s > 0 ? 0 : 7, A = B.armL + off, F = B.foreL + off, H = B.handL + off, C = B.clavL + off;
  const skin = rgb(o.skin), y = DIM.shY, z = -0.01, x0 = DIM.shX, L1 = DIM.upper, L2 = DIM.fore;
  const m = (o.muscle ?? 1) * (o.bulk ?? 1) * (o.fem ? 0.85 : 1);
  const seg = hi ? 14 : 7;
  // t along arm from shoulder, r vertical, r depth
  const prof = [[-0.1, 0.03, 0.045], [-0.06, 0.048, 0.06], [-0.02, 0.056, 0.062], [0.02, 0.057, 0.059], [0.06, 0.054, 0.055], [0.1, 0.049, 0.05], [0.14, 0.047, 0.05], [0.19, 0.046, 0.048], [0.25, 0.041, 0.042], [0.285, 0.04, 0.041], [0.32, 0.043, 0.043], [0.37, 0.042, 0.041], [0.43, 0.034, 0.034], [0.49, 0.026, 0.03], [0.54, 0.022, 0.029], [0.56, 0.02, 0.027]];
  const wAt = t => {
    if (t < 0.06) { const k = smooth(-0.08, 0.07, t); return [[C, 1 - k], [A, k + 0.001]]; }
    if (t > L1 - 0.06 && t < L1 + 0.06) { const k = smooth(L1 - 0.05, L1 + 0.05, t); return [[A, 1 - k], [F, k]]; }
    if (t > L1 + L2 - 0.03) { const k = smooth(L1 + L2 - 0.03, L1 + L2 + 0.02, t); return [[F, 1 - k], [H, k]]; }
    return t < L1 ? A : F;
  };
  const sleeve = o.top === 'none' || o.top === 'singlet' ? -1 : o.top === 'long' || o.top === 'hoodie' || o.top === 'flannel' ? 0.52 : 0.15;
  const list = hi ? prof : prof.filter((_, i) => i % 2 === 0 || i === 9 || i === prof.length - 1);
  const mk = (arr, inf, colr, rect, sk) => arr.map(([t, a, b]) => ({ p: [s * (x0 + t), y, z], r: [a * m + inf, b * m + inf], w: wAt(t), c: colr, t: (t + 0.07) / 0.63, s: sk }));
  const skinPart = sleeve > 0.5 ? list.filter(p => p[0] > 0.45) : list;
  S.tube(mk(skinPart, 0, W1, R_ARM, 1), { seg, rect: R_ARM, g: 0.03, capA: sleeve < 0.5, capB: false,
    fn: (u, th, cs, sn, i) => { const t = skinPart[i][0]; return { k: 1 + 0.12 * gauss(t, 0.16, 0.05) * Math.max(0, sn * s) * (o.muscle ?? 1) }; } });
  if (sleeve > 0) {
    const sl = prof.filter(p => p[0] < sleeve).concat([[sleeve, ...table(prof, sleeve)]]);
    const loose = o.top === 'hoodie' || o.top === 'flannel' ? 0.016 : 0.011;
    const tc = rgb(o.topCol || '#888');
    const st = mk(hi ? sl : sl.filter((_, i) => i % 2 === 0 || i === sl.length - 1), loose, tc, R_CLOTH, 0);
    st.forEach((q, i) => { q.c = mulc(tc, i === st.length - 1 ? 0.8 : 1); });
    S.tube(st, { seg, rect: R_CLOTH, capA: true, capB: false });
    const e = st[st.length - 1];
    S.tube([e, { ...e, r: [e.r[0] - loose - 0.004, e.r[1] - loose - 0.004], p: [e.p[0] - s * 0.01, y, z], c: mulc(tc, 0.5) }], { seg, capA: false, capB: false });
  }
  addHand(S, o, s, hi);
  if (o.watch && s > 0) S.tube([{ p: [x0 + 0.5, y, z], r: [0.03, 0.034], w: F, c: rgb('#1a1a1a') }, { p: [x0 + 0.525, y, z], r: [0.029, 0.034], w: F, c: rgb('#1a1a1a') }], { seg: 10 });
}

function addHand(S, o, s, hi) {
  const off = s > 0 ? 0 : 7, H = B.handL + off, FG = B.fingL + off, IX = B.idxL + off, TH = B.thumbL + off;
  const skin = mulc(rgb(o.skin), 0.97), y = DIM.shY, z = -0.01, w = DIM.shX + DIM.upper + DIM.fore;
  const P = (a, b, c) => [s * (w + a), y + b, z + c];
  // palm: back of hand up (+y), thumb toward +z
  S.tube([
    { p: P(-0.01, 0, 0), r: [0.02, 0.027], w: H, c: skin },
    { p: P(0.03, 0, 0.002), r: [0.018, 0.038], w: H, c: skin },
    { p: P(0.07, 0, 0.002), r: [0.016, 0.043], w: H, c: skin },
    { p: P(0.095, -0.001, 0.0), r: [0.012, 0.04], w: H, c: skin },
  ], { seg: hi ? 10 : 6, s: 1, g: 0.03, sq: 2.6 });
  if (!hi) {
    S.tube([{ p: P(0.09, 0, 0), r: [0.011, 0.038], w: FG, c: skin }, { p: P(0.14, -0.004, 0), r: [0.01, 0.036], w: FG, c: skin }, { p: P(0.175, -0.01, 0), r: [0.007, 0.026], w: FG, c: skin }], { seg: 6, s: 1 });
    S.tube([{ p: P(0.03, -0.005, 0.03), r: [0.012, 0.012], w: TH, c: skin }, { p: P(0.08, -0.01, 0.065), r: [0.009, 0.009], w: TH, c: skin }], { seg: 5, s: 1 });
    return;
  }
  const fingers = [[0.031, 0.078, IX], [0.010, 0.086, IX], [-0.011, 0.08, FG], [-0.031, 0.064, FG]];
  for (const [fz, len, b] of fingers) {
    const spread = fz * 0.25;
    S.tube([
      { p: P(0.085, 0, fz), r: [0.0105, 0.0102], w: [[H, 0.5], [b, 0.5]], c: skin },
      { p: P(0.1, 0, fz), r: [0.0098, 0.0098], w: b, c: skin },
      { p: P(0.092 + len * 0.5, -0.004, fz + spread * 0.5), r: [0.009, 0.009], w: b, c: skin },
      { p: P(0.092 + len * 0.85, -0.01, fz + spread), r: [0.0082, 0.0082], w: b, c: skin },
      { p: P(0.092 + len, -0.013, fz + spread), r: [0.005, 0.005], w: b, c: mulc(skin, 1.05) },
    ], { seg: 7, s: 1, g: 0.03, capA: false });
  }
  S.tube([
    { p: P(0.02, -0.006, 0.025), r: [0.016, 0.016], w: [[H, 0.6], [TH, 0.4]], c: skin },
    { p: P(0.045, -0.01, 0.048), r: [0.013, 0.013], w: TH, c: skin },
    { p: P(0.07, -0.013, 0.062), r: [0.011, 0.011], w: TH, c: skin },
    { p: P(0.092, -0.015, 0.07), r: [0.007, 0.007], w: TH, c: skin },
  ], { seg: 7, s: 1, g: 0.03 });
}

function addLeg(S, o, s, hi) {
  const off = s > 0 ? 0 : 3, T = B.thighL + off, K = B.shinL + off, F = B.footL + off;
  const x = s * DIM.hipX, ky = DIM.hipY - DIM.thigh;
  const bag = o.baggy ?? 1; // 0 slim .. 1 very baggy
  const shorts = o.legs === 'shorts' || o.legs === 'skirt';
  const seg = hi ? 16 : 8;
  const wAt = y => {
    if (y > 0.86) { const k = smooth(0.86, 1.0, y); return [[T, 1 - k * 0.75], [B.hips, k * 0.75]]; }
    if (Math.abs(y - ky) < 0.14) { const k = smooth(ky + 0.13, ky - 0.13, y); return [[T, 1 - k], [K, k]]; }
    if (y < 0.16) { const k = smooth(0.16, 0.08, y) * 0.5; return [[K, 1 - k], [F, k]]; }
    return y > ky ? T : K;
  };
  // y, slim r, baggy r
  const prof = [[1.0, 0.07, 0.072], [0.93, 0.088, 0.094], [0.85, 0.086, 0.098], [0.75, 0.078, 0.097], [0.65, 0.068, 0.094], [0.58, 0.062, 0.092], [0.52, 0.06, 0.091], [0.46, 0.058, 0.09], [0.38, 0.058, 0.089], [0.3, 0.052, 0.088], [0.22, 0.046, 0.088], [0.16, 0.044, 0.09], [0.12, 0.045, 0.092], [0.1, 0.046, 0.086]];
  const r = rng(s > 0 ? 11 : 12);
  const ph = r() * 6;
  let list = prof;
  if (shorts) list = prof.filter(p => p[0] > 0.6).concat([[o.legs === 'skirt' ? 0.8 : 0.56, 0.075, 0.1]]);
  if (!hi) list = list.filter((_, i) => i % 2 === 0 || i === list.length - 1);
  const fem = o.fem ? 0.95 : 1;
  const st = list.map(([y, a, b]) => {
    const rr = lerp(a, b, bag) * fem * (o.bulk ?? 1);
    const xo = x + s * 0.012 * bag * smooth(0.95, 0.6, y);
    return { p: [xo, y, 0.0], r: [rr * 1.05, rr], w: wAt(y), c: W1, t: 1 - (y - 0.09) / 0.92 };
  });
  // tube goes downward with up=+z: V = A x U = (-y) x z = -x
  S.tube(st, { seg, up: [0, 0, 1], rect: R_LEG, capA: false, capB: false,
    fn: (u, th, cs, sn, i) => {
      const y = list[i][0];
      const fold = bag * (0.05 * Math.sin(th * 3 + y * 9 + ph) + 0.07 * gauss(y, 0.2, 0.1) * Math.sin(th * 2 + y * 40 + ph) + 0.05 * gauss(y, ky, 0.06) * Math.sin(th * 2 + ph));
      return { k: 1 + fold, c: mulc(W1, 1 - Math.max(0, -fold) * 3 - 0.25 * smooth(0.2, 0.09, y) * 0.6) };
    } });
  const e = st[st.length - 1];
  S.tube([{ ...e, c: [0.3, 0.3, 0.3], uv: 0 }, { ...e, r: [0.03, 0.03], p: [e.p[0], e.p[1] + 0.03, 0], c: [0.15, 0.15, 0.15] }].map(q => ({ ...q })), { seg, up: [0, 0, 1], rect: R_LEG, capA: false, capB: false });
  if (shorts) {
    const skin = rgb(o.skin), sock = rgb(o.socks || '#e8e4dc');
    const lp = [[0.85, 0.07], [0.6, 0.056], [0.52, 0.052], [0.42, 0.055], [0.3, 0.045], [0.24, 0.04], [0.235, 0.043], [0.1, 0.036]];
    S.tube(lp.map(([y, rr], i) => ({ p: [x, y, i === 3 ? -0.008 : 0], r: [rr, rr * 0.95], w: wAt(y), c: i >= 6 ? sock : skin, s: i >= 6 ? 0 : 1 })), { seg: hi ? 12 : 7, up: [0, 0, 1], capA: false, capB: false });
  }
  addShoe(S, o, s, hi);
}

function addShoe(S, o, s, hi) {
  const F = s > 0 ? B.footL : B.footR, x = s * DIM.hipX;
  const up = rgb(o.shoe || '#b8ab94'), sole = rgb(o.sole || '#e9e4d8'), acc = rgb(o.shoeAcc || '#3a3a40');
  const seg = hi ? 12 : 6;
  // along z: heel -> toe. [z, half width, top]
  const prof = [[-0.075, 0.02, 0.07], [-0.065, 0.036, 0.1], [-0.03, 0.043, 0.115], [0.02, 0.046, 0.115], [0.07, 0.05, 0.09], [0.12, 0.052, 0.07], [0.165, 0.046, 0.058], [0.195, 0.03, 0.048], [0.205, 0.012, 0.04]];
  const chunky = o.chunky ?? 1;
  const mk = (y0f, y1f, grow, colf) => {
    const rows = [];
    for (const [z, w, top] of prof) {
      const row = [], y0 = y0f(top), y1 = y1f(top), ww = w * (0.9 + 0.15 * chunky) + grow;
      for (let k = 0; k < seg; k++) {
        const th = (k / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        const cx = Math.sign(c) * Math.abs(c) ** 0.6, cy = Math.sign(sn) * Math.abs(sn) ** 0.6;
        row.push({ p: [x + cx * ww + s * 0.004, (y0 + y1) / 2 + cy * (y1 - y0) / 2, z * 0.92], c: colf(z, cy, cx * s), w: F, g: 0.06 });
      }
      rows.push(row);
    }
    S.grid(rows, { capA: true, capB: true });
  };
  const sh = 0.022 + 0.012 * chunky;
  mk(() => 0, () => sh, 0.004, (z, cy) => mulc(sole, cy < -0.3 ? 0.6 : 1));
  mk(() => sh * 0.8, t => t + 0.01 * chunky, 0, (z, cy, cx) => {
    if (z > 0.03 && z < 0.13 && cy > 0.6) return mulc(sole, 0.95); // laces
    if (z > -0.02 && z < 0.1 && Math.abs(cx) > 0.6 && cy < 0.4 && cy > -0.5) return acc;
    if (z < -0.06) return acc;
    return up;
  });
}

// ---------- textures ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const css = (hex, k = 1, a = 1) => { const c = new THREE.Color(hex); const s = c.clone().convertLinearToSRGB(); return `rgba(${clamp(s.r * 255 * k, 0, 255) | 0},${clamp(s.g * 255 * k, 0, 255) | 0},${clamp(s.b * 255 * k, 0, 255) | 0},${a})`; };

function paintBody(o, size) {
  const cv = canvas(size, size), g = cv.getContext('2d');
  const r = rng(o.seed || 5);
  const R = rect => [rect[0] * size, (1 - rect[1] - rect[3]) * size, rect[2] * size, rect[3] * size];
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  const region = (rect, fn) => { const [x, y, w, h] = R(rect); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const blot = (x, y, rad, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  const raw = (hex, k = 1) => css(hex, k, 1).replace(/,1\)$/, ',A)');
  const noise = (w, h, n, a, sz = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; g.fillRect(r() * w, r() * h, sz * (0.5 + r()), sz * (0.5 + r())); } };
  const skin = o.skin, burn = o.burn || '#b8452f';
  const k = size / 1024;

  // cloth weave (tinted by vertex colour)
  region(R_CLOTH, (w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); noise(w, h, 2500 * k, 0.06, 2); if (o.top === 'flannel') plaid(g, w, h, 8); });

  // torso
  region(R_TORSO, (w, h) => {
    const X = th => (th / (Math.PI * 2) + 0.5) * w, Y = y => (1 - (0.008 + 0.984 * (y - 0.86) / 0.68)) * h;
    if (o.top === 'none' || o.top === 'singlet') {
      g.fillStyle = css(skin); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) blot(r() * w, r() * h, (20 + r() * 50) * k, raw(r() < 0.6 ? burn : '#e8b090'), 0.12);
      // sunburn over shoulders and upper chest
      const gr = g.createLinearGradient(0, Y(1.52), 0, Y(1.25)); gr.addColorStop(0, css(burn, 1, 0.55)); gr.addColorStop(1, css(burn, 1, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, Y(1.25));
      const dark = 'rgba(70,20,10,A)';
      for (const s of [-1, 1]) {
        // under pecs
        g.save(); g.translate(X(s * 0.5), Y(1.275)); g.scale(1.6, 0.5); blot(0, 0, 42 * k, dark, 0.4); g.restore();
        g.save(); g.translate(X(s * 0.5), Y(1.34)); g.scale(1.3, 0.8); blot(0, 0, 36 * k, 'rgba(255,220,190,A)', 0.18); g.restore();
        g.fillStyle = css('#6a2a20', 1, 0.75); g.beginPath(); g.ellipse(X(s * 0.62), Y(1.3), 6 * k, 5 * k, 0, 0, 7); g.fill();
        // obliques
        g.save(); g.translate(X(s * 0.95), Y(1.12)); g.scale(0.6, 2); blot(0, 0, 40 * k, dark, 0.3); g.restore();
        for (const yy of [1.225, 1.175, 1.125]) { g.save(); g.translate(X(s * 0.2), Y(yy)); g.scale(1.8, 0.45); blot(0, 0, 14 * k, dark, 0.28); g.restore(); }
        // collarbone
        g.save(); g.translate(X(s * 0.5), Y(1.435)); g.rotate(s * -0.12); g.scale(3, 0.35); blot(0, 0, 16 * k, dark, 0.3); g.restore();
        // shoulder blades
        g.save(); g.translate(X(s * 2.6), Y(1.3)); g.scale(0.8, 1.4); blot(0, 0, 30 * k, dark, 0.25); g.restore();
      }
      g.save(); g.translate(X(0), Y(1.2)); g.scale(0.25, 4); blot(0, 0, 30 * k, dark, 0.3); g.restore();
      for (const xx of [0, w]) { g.save(); g.translate(xx, Y(1.25)); g.scale(0.3, 5); blot(0, 0, 36 * k, dark, 0.35); g.restore(); }
      g.fillStyle = 'rgba(60,20,10,0.7)'; g.beginPath(); g.ellipse(X(0), Y(1.075), 3.5 * k, 5 * k, 0, 0, 7); g.fill();
      if (o.chestHair) {
        g.strokeStyle = 'rgba(40,22,14,0.16)'; g.lineWidth = 1.1 * k;
        blot(X(0), Y(1.33), 70 * k, 'rgba(50,25,15,A)', 0.18);
        for (let i = 0; i < 1400; i++) {
          const a = (r() - 0.5) * 1.5, yy = r() < 0.7 ? 1.27 + r() * 0.12 : 1.03 + r() * 0.25;
          const aa = yy < 1.27 ? a * 0.15 : a;
          if (r() < Math.abs(aa) * 1.3 + Math.abs(yy - 1.33) * (yy > 1.27 ? 8 : 0)) continue;
          const px = X(aa), py = Y(yy); g.beginPath(); g.moveTo(px, py); g.lineTo(px + (r() - 0.5) * 6 * k, py + 5 * k); g.stroke();
        }
      }
      // tan line shadow at the waistband
      const g2 = g.createLinearGradient(0, Y(1.0), 0, Y(1.06)); g2.addColorStop(0, 'rgba(50,15,10,0.5)'); g2.addColorStop(1, 'rgba(50,15,10,0)'); g.fillStyle = g2; g.fillRect(0, Y(1.06), w, Y(0.86));
      if (o.top === 'singlet') {
        g.fillStyle = css(o.topCol); g.beginPath();
        g.moveTo(0, h); g.lineTo(0, Y(1.36));
        for (let i = 0; i <= 64; i++) { const th = (i / 64 - 0.5) * Math.PI * 2, a = Math.abs(th); const strap = gauss(a, 0.75, 0.22) + gauss(a, 2.4, 0.25); const side = gauss(a, 1.57, 0.4); g.lineTo(X(th), Y(1.36 + 0.14 * Math.min(1, strap * 1.3) - 0.1 * side - 0.03 * gauss(a, 0, 0.3))); }
        g.lineTo(w, h); g.fill(); noise(w, h, 1500 * k, 0.05);
      }
    } else {
      const tc = o.topCol || '#777';
      g.fillStyle = css(tc); g.fillRect(0, 0, w, h);
      if (o.top === 'flannel') plaid(g, w, h, 10);
      if (o.stripe) { g.fillStyle = css(o.stripe); g.fillRect(0, Y(1.36), w, Y(1.29) - Y(1.36)); if (o.stripe2) { g.fillStyle = css(o.stripe2); g.fillRect(0, Y(1.29), w, 10 * k); } }
      if (o.print) {
        g.fillStyle = css(o.printCol || '#f2e6c8'); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.save(); g.translate(X(0), Y(1.31)); g.scale(0.8, 1);
        g.font = `${46 * k}px Anton, Impact, sans-serif`; g.fillText(o.print, 0, 0, 150 * k);
        if (o.print2) { g.font = `${20 * k}px Anton, Impact, sans-serif`; g.fillText(o.print2, 0, 36 * k, 140 * k); }
        g.restore();
        if (o.backPrint) { for (const xx of [0, w]) { g.save(); g.translate(xx, Y(1.32)); g.font = `${40 * k}px Anton, Impact, sans-serif`; g.fillText(o.backPrint, 0, 0, 170 * k); g.restore(); } }
      }
      if (o.hivis) {
        g.fillStyle = css(o.hivis); g.fillRect(0, Y(1.44), w, h);
        g.fillStyle = css(tc); g.fillRect(X(1.25), 0, X(1.9) - X(1.25), Y(1.28)); g.fillRect(X(-1.9), 0, X(1.9) - X(1.25), Y(1.28));
        g.beginPath(); g.moveTo(X(-0.5), 0); g.lineTo(X(0.5), 0); g.lineTo(X(0), Y(1.3)); g.fill();
        g.fillStyle = '#d9dde0'; g.fillRect(0, Y(1.2), w, 16 * k); g.fillRect(0, Y(1.1), w, 16 * k);
        g.fillStyle = '#1b1b1b'; g.font = `${30 * k}px Anton, Impact, sans-serif`; g.textAlign = 'center';
        for (const xx of [0, w]) g.fillText(o.backPrint || 'RANGER', xx, Y(1.3), 170 * k);
      }
      if (o.uniform) {
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(X(0) - 2 * k, Y(1.45), 4 * k, h);
        for (const s of [-1, 1]) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3 * k; g.strokeRect(X(s * 0.55) - 24 * k, Y(1.36), 48 * k, 50 * k); }
        g.fillStyle = '#d8b040'; g.beginPath(); g.arc(X(0.55), Y(1.385), 10 * k, 0, 7); g.fill();
        g.fillStyle = '#15161a'; g.fillRect(0, Y(1.04), w, 30 * k);
      }
      if (o.top === 'hoodie') { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4 * k; g.strokeRect(X(-0.6), Y(1.16), X(0.6) - X(-0.6), 70 * k); g.fillStyle = '#ddd'; g.fillRect(X(-0.15), Y(1.46), 4 * k, 70 * k); g.fillRect(X(0.15), Y(1.46), 4 * k, 60 * k); }
      // folds
      for (let i = 0; i < 26; i++) { g.save(); g.translate(r() * w, Y(1.0 + r() * 0.4)); g.rotate((r() - 0.5) * 1.2); g.scale(0.4, 2.2); blot(0, 0, 22 * k, r() < 0.6 ? 'rgba(0,0,0,A)' : 'rgba(255,255,255,A)', 0.12); g.restore(); }
      for (const s of [-1, 1]) blot(X(s * 1.57), Y(1.36), 50 * k, 'rgba(0,0,0,A)', 0.25);
      noise(w, h, 3000 * k, 0.05);
      // collar
      g.fillStyle = css(skin, 0.85); g.beginPath(); g.ellipse(X(0), Y(1.52), 60 * k, 50 * k, 0, 0, 7); g.fill();
      g.fillRect(0, 0, w, Y(1.495));
    }
  });

  // arms: v along arm (canvas bottom = shoulder), u around
  region(R_ARM, (w, h) => {
    g.fillStyle = css(skin); g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, css(burn, 1, 0.5)); gr.addColorStop(0.5, css(burn, 1, 0.2)); gr.addColorStop(1, css(burn, 1, 0.3));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blot(r() * w, r() * h, (15 + r() * 30) * k, raw(r() < 0.5 ? burn : '#e8b090'), 0.12);
    g.save(); g.translate(w / 2, h * 0.85); g.scale(1, 1.5); blot(0, 0, 60 * k, 'rgba(60,20,10,A)', 0.35); g.restore();
    if (o.tattoo) { g.strokeStyle = 'rgba(20,30,50,0.7)'; g.lineWidth = 7 * k; for (let i = 0; i < 2; i++) { g.beginPath(); for (let x = 0; x <= w; x += 16 * k) g.lineTo(x, h * 0.68 + i * 16 * k + ((x / (16 * k)) % 2) * 8 * k); g.stroke(); } }
  });

  // legs: canvas top = ankle (t=1 at bottom of region is v=0 => hip at canvas bottom)
  region(R_LEG, (w, h) => {
    const lc = o.legCol || '#1c2033';
    g.fillStyle = css(lc); g.fillRect(0, 0, w, h);
    if (o.camo) for (let i = 0; i < 70; i++) { g.fillStyle = css(r.pick(o.camo), 1, 0.8); g.beginPath(); g.ellipse(r() * w, r() * h, (15 + r() * 35) * k, (10 + r() * 25) * k, r() * 3, 0, 7); g.fill(); }
    noise(w, h, 6000 * k, 0.07, 2);
    for (let i = 0; i < 40; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate((r() - 0.5) * 0.8 + (r() < 0.5 ? 1.57 : 0)); g.scale(0.35, 3); blot(0, 0, 20 * k, r() < 0.55 ? 'rgba(0,0,0,A)' : 'rgba(255,255,255,A)', 0.16); g.restore(); }
    // knee wear
    for (const xx of [0, w]) blot(xx, h * 0.5, 60 * k, 'rgba(255,255,255,A)', 0.1);
    // seams and pockets
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(w * 0.25, 0, 3 * k, h); g.fillRect(w * 0.75, 0, 3 * k, h);
    if (o.cargo) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 4 * k; for (const u of [0.25, 0.75]) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w * u - 40 * k, h * 0.6, 80 * k, 90 * k); g.strokeRect(w * u - 40 * k, h * 0.6, 80 * k, 90 * k); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(w * u - 40 * k, h * 0.6 + 70 * k, 80 * k, 5 * k); } }
    if (o.legStripe) { g.fillStyle = css(o.legStripe); for (const u of [0.25, 0.75]) { g.fillRect(w * u - 9 * k, 0, 6 * k, h); g.fillRect(w * u + 3 * k, 0, 6 * k, h); } }
  });

  // head
  region(R_HEAD, (w, h) => {
    const pad = 0.02;
    const X = a => (pad + (1 - 2 * pad) * (faceWarp(a) / 2 + 0.5)) * w;
    const Y = ph => (1 - (pad + (1 - 2 * pad) * ((ph + 1.45) / (Math.PI / 2 + 1.45)))) * h;
    // angular -> using direction components
    const P = (x, y) => { const ph = Math.asin(clamp(y, -1, 1)); const a = Math.asin(clamp(x / Math.cos(ph), -1, 1)); return [X(a), Y(ph)]; };
    g.fillStyle = css(skin); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blot(r() * w, r() * h, (15 + r() * 30) * k, raw(burn), 0.1);
    const at = (x, y, rad, col, a, sx = 1, sy = 1) => { const [px, py] = P(x, y); g.save(); g.translate(px, py); g.scale(sx, sy); blot(0, 0, rad * k, col, a); g.restore(); };
    const dark = 'rgba(60,18,10,A)';
    at(0, -0.95, 90, dark, 0.4, 3, 1);
    for (const s of [-1, 1]) {
      at(s * 0.55, -0.2, 34, raw(burn), 0.35);
      at(s * 0.4, 0.06, 26, dark, 0.4, 1.3, 0.9);
      at(s * 0.62, -0.5, 40, dark, 0.18, 0.8, 1.3);
      at(s * 0.15, -0.12, 16, dark, 0.3, 0.6, 1.8);
    }
    at(0, -0.31, 14, dark, 0.5, 1.6, 0.6);
    at(0, -0.15, 12, raw(burn), 0.4);
    at(0, -0.1, 8, 'rgba(255,230,210,A)', 0.3, 0.6, 2);
    at(0, 0.4, 40, 'rgba(255,230,210,A)', 0.15, 1.6, 0.7);
    const hair = o.hair || '#2a1c14';
    if (o.stubble) { at(0, -0.7, 60, 'rgba(40,30,30,A)', 0.22 * o.stubble, 1.8, 0.9); at(0, -0.36, 16, 'rgba(40,30,30,A)', 0.3 * o.stubble, 2.2, 0.6); }
    // scalp under hair
    if (o.hairStyle !== 'bald') {
      g.fillStyle = css(hair); g.beginPath(); g.moveTo(0, 0);
      for (let i = 0; i <= 64; i++) { const a = faceUnwarp(i / 32 - 1), f = Math.abs(a); const l = f < 0.9 ? lerp(0.62, 0.42, f / 0.9) : f < 1.5 ? lerp(0.42, 0.05, (f - 0.9) / 0.6) : lerp(0.05, -0.55, smooth(1.5, 2.4, f)); g.lineTo(X(a), Y(l - 0.06)); }
      g.lineTo(w, 0); g.fill();
    }
    // eyes
    const wide = o.wide ?? 1;
    for (const s of [-1, 1]) {
      const [ex, ey] = P(s * 0.4, 0.05);
      const ew = 19 * k, eh = 9.5 * k * wide;
      g.fillStyle = '#e9dfd6'; g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, 0, 7); g.fill();
      g.save(); g.clip();
      g.fillStyle = o.eyes || '#3b2616'; g.beginPath(); g.arc(ex - s * 1.5 * k, ey, 9 * k, 0, 7); g.fill();
      g.fillStyle = '#0c0806'; g.beginPath(); g.arc(ex - s * 1.5 * k, ey, 4 * k, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - s * 1.5 * k + 3 * k, ey - 3 * k, 2 * k, 0, 7); g.fill();
      g.fillStyle = 'rgba(60,20,10,0.3)'; g.fillRect(ex - ew, ey - eh, ew * 2, eh * 0.5);
      g.restore();
      g.strokeStyle = 'rgba(30,14,10,0.9)'; g.lineWidth = 3.2 * k; g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.strokeStyle = 'rgba(60,20,10,0.4)'; g.lineWidth = 2 * k; g.beginPath(); g.ellipse(ex, ey, ew, eh, 0, 0.2, Math.PI - 0.2); g.stroke();
      // brow
      const lift = (o.brow ?? 0) * 8 * k;
      g.strokeStyle = css(hair, 0.9); g.lineCap = 'round'; g.lineWidth = (o.fem ? 5 : 9) * k;
      g.beginPath(); g.moveTo(ex - s * 20 * k, ey - 20 * k - lift - (o.angry ? -6 * k : 0)); g.quadraticCurveTo(ex, ey - 30 * k - lift, ex + s * 22 * k, ey - 20 * k - lift * 0.5); g.stroke();
      // nostril
      const [nx, ny] = P(s * 0.1, -0.285); g.fillStyle = 'rgba(40,10,8,0.8)'; g.beginPath(); g.ellipse(nx, ny, 5 * k, 3 * k, 0, 0, 7); g.fill();
    }
    // lips
    const [mx, my] = P(0, -0.45);
    g.fillStyle = css(o.lips || '#8e3b34', 1, 0.75);
    g.beginPath(); g.ellipse(mx, my - 3 * k, 27 * k, 5.5 * k, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(mx, my + 5 * k, 23 * k, 6.5 * k, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(35,8,8,0.95)'; g.lineWidth = 3.5 * k; g.beginPath(); g.moveTo(mx - 28 * k, my - (o.smile ?? 0) * 6 * k); g.quadraticCurveTo(mx, my + 2 * k + (o.smile ?? 0) * 6 * k, mx + 28 * k, my - (o.smile ?? 0) * 6 * k); g.stroke();
    at(0, -0.6, 14, dark, 0.3, 1.8, 0.6);
    if (o.shades) {
      g.fillStyle = '#111'; for (const s of [-1, 1]) { const [ex, ey] = P(s * 0.4, 0.05); g.beginPath(); g.ellipse(ex, ey, 30 * k, 18 * k, 0, 0, 7); g.fill(); g.fillRect(s > 0 ? ex : X(-1.5), ey - 8 * k, s > 0 ? X(1.5) - ex : ex - X(-1.5), 6 * k); }
      g.fillRect(X(-0.2), P(0, 0.08)[1], X(0.2) - X(-0.2), 6 * k);
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function plaid(g, w, h, n) {
  const s = w / n;
  for (let i = 0; i < n * 2; i++) {
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(i * s, 0, s * 0.4, h); g.fillRect(0, i * s, w, s * 0.4);
    g.fillStyle = 'rgba(255,240,200,0.25)'; g.fillRect(i * s + s * 0.65, 0, s * 0.08, h); g.fillRect(0, i * s + s * 0.65, w, s * 0.08);
  }
}

const cache = new Map();
export function bodyAsset(o, hi = true) {
  const key = JSON.stringify(o) + hi;
  if (cache.has(key)) return cache.get(key);
  const S = new Skin();
  const bare = o.top === 'none' || o.top === 'singlet';
  const rowsN = hi ? 30 : 10, seg = hi ? 36 : 12;
  const loose = bare ? 0 : o.top === 'hoodie' || o.top === 'flannel' ? 0.12 : o.loose ?? 0.07;
  if (bare) addTorso(S, o, 0.95, 1.53, rowsN, seg, () => W1, { s: 1, g: 0.03 });
  else {
    addTorso(S, { ...o, muscle: 0.3 }, 0.93, 1.53, hi ? 20 : 9, hi ? 28 : 12, y => mulc(W1, y < 0.95 ? 0.8 : 1), { inflate: loose, wave: hi ? 0.02 : 0, g: 0.03 });
    // hem
    addTorso(S, { ...o, muscle: 0.3 }, 0.925, 0.93, 1, hi ? 28 : 12, () => [0.4, 0.4, 0.4], { inflate: loose, capA: true });
  }
  // pelvis / waistband
  const lc = rgb(o.legCol || '#1c2033');
  addTorso(S, o, 0.86, bare ? 1.015 : 0.97, hi ? 8 : 4, hi ? 28 : 12, (y) => mulc(lc, y > 0.99 ? 0.75 : 0.95 - 0.3 * smooth(0.95, 0.86, y)), { inflate: 0.05 + 0.06 * (o.baggy ?? 1), rect: R_PLAIN, capA: true });
  if (bare) addTorso(S, o, 1.012, 1.024, 1, hi ? 28 : 12, () => rgb(o.undies || '#8a8580'), { inflate: 0.03, rect: R_PLAIN });
  if (o.legs === 'skirt') {
    const rows = [];
    for (let j = 0; j <= 4; j++) { const t = j / 4, row = []; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, rr = lerp(0.25, 0.17, t); row.push({ p: [Math.sin(a) * rr, lerp(0.55, 1.02, t), Math.cos(a) * rr * 0.8], c: mulc(lc, 0.8 + 0.2 * t), w: [[B.hips, 0.6 + 0.4 * t], [Math.sin(a) > 0 ? B.thighL : B.thighR, 0.4 * (1 - t)]] }); } rows.push(row); }
    S.grid(rows);
  }
  if (o.top === 'hoodie') S.blob([0, 1.47, -0.1], [0.13, 0.07, 0.08], B.chest, mulc(rgb(o.topCol), 0.85), { ws: 12, hs: 8 });
  if (o.pack) {
    S.blob([0, 1.27, -0.17], [0.15, 0.2, 0.09], B.chest, rgb(o.pack), { ws: 12, hs: 8, fn: (d, p) => ({ p: p.map((v, i) => Math.sign(v) * Math.abs(d[i]) ** 0.6 * [0.15, 0.2, 0.09][i]) }) });
  }
  const h0 = S.count;
  addHead(S, o, hi);
  addHair(S, o, hi);
  addHat(S, o, hi);
  for (let i = h0 * 3; i < S.count * 3; i++) S.p[i] = headXform(S.p[i], i % 3);
  addNeck(S, o, hi);
  for (const s of [1, -1]) { addArm(S, o, s, hi); addLeg(S, o, s, hi); }
  const geo = S.build();
  const tex = paintBody(o, hi ? 1024 : 256);
  const a = { geo, tex, o };
  cache.set(key, a);
  return a;
}

export function makeBody(o, hi = true) {
  const a = bodyAsset(o, hi);
  const mat = actorMaterial({ map: a.tex, rim: 0.22, wrapK: 0.45, skin: 1 });
  const mesh = new THREE.SkinnedMesh(a.geo, mat);
  const bones = J.map(() => new THREE.Bone());
  J.forEach(([p, x, y, z], i) => {
    const b = bones[i];
    if (p < 0) { b.position.set(x, y, z); mesh.add(b); }
    else { b.position.set(x - J[p][1], y - J[p][2], z - J[p][3]); bones[p].add(b); }
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const sc = o.scale ?? 1;
  let mouth = null;
  if (hi) {
    mouth = makeMouth(o);
    const d = [0, -0.47, Math.sqrt(1 - 0.47 * 0.47)], p = headShape(d), j = J[B.head];
    mouth.position.set(0, headXform(HC[1] + p[1], 1) - j[2], headXform(HC[2] + p[2], 2) - j[3] - 0.004);
    bones[B.head].add(mouth);
  }
  return { mesh, bones, mat, mouth, scale: sc, rest: bones.map(b => b.position.clone()) };
}

// Open mouth overlay, scaled by how far the jaw drops.
const mouthCache = new Map();
function makeMouth(o) {
  const key = (o.lips || '#8e3b34') + o.skin;
  let a = mouthCache.get(key);
  if (!a) {
    const S = new Skin();
    const lip = mulc(mixc(rgb(o.lips || '#8e3b34'), rgb(o.skin), 0.35), 0.9);
    const ring = (rx, ry, z, c) => { const row = []; for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2, x = Math.cos(t) * rx, y = Math.sin(t) * ry; row.push({ p: [x, y, z - (x * x) * 9], c, w: 0 }); } return row; };
    S.grid([ring(0.03, 0.026, -0.004, mulc(rgb(o.skin), 0.95)), ring(0.026, 0.022, 0.004, lip), ring(0.021, 0.017, 0.006, mulc(lip, 0.7))]);
    S.grid([ring(0.021, 0.017, 0.006, rgb('#3a0e0e')), ring(0.012, 0.009, 0.0065, rgb('#1c0606')), ring(0.001, 0.001, 0.0068, rgb('#140404'))]);
    S.blob([0, 0.012, 0.0068], [0.014, 0.004, 0.002], 0, rgb('#e6dccb'), { ws: 8, hs: 4 });
    S.blob([0, -0.011, 0.0068], [0.011, 0.005, 0.002], 0, rgb('#8a3030'), { ws: 8, hs: 4 });
    a = { geo: S.build(), mat: actorMaterial({ rim: 0.1, wrapK: 0.5 }) };
    mouthCache.set(key, a);
  }
  const m = new THREE.Mesh(a.geo, a.mat); m.visible = false; m.receiveShadow = true;
  return m;
}
