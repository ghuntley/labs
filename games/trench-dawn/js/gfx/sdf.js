// Signed-distance sculpting. Shapes are blended, then surfaced with naive
// surface nets. Each primitive carries a colour, a material and a bone.
import * as THREE from 'three';

const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

export class Sculpt {
  constructor() { this.prims = []; }
  add(p) {
    p.k ??= 0.03; p.col ??= [0.5, 0.5, 0.5]; p.mat ??= 0; p.bone ??= 0; p.op ??= 0;
    this.prims.push(p); return this;
  }
  // Tapered capsule.
  limb(a, b, ra, rb = ra, o = {}) {
    const R = Math.max(ra, rb) + (o.k ?? 0.03);
    return this.add({ t: 0, a, b, ra, rb, d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ...o,
      lo: [0, 1, 2].map(i => Math.min(a[i], b[i]) - R), hi: [0, 1, 2].map(i => Math.max(a[i], b[i]) + R) });
  }
  ball(c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    const R = Math.max(...r) + (o.k ?? 0.03);
    return this.add({ t: 1, c, r, ...o, lo: c.map(v => v - R), hi: c.map(v => v + R) });
  }
  box(c, h, round = 0.01, o = {}) {
    const R = Math.hypot(...h) + (o.k ?? 0.03);
    return this.add({ t: 2, c, h, round, ...o, lo: c.map(v => v - R), hi: c.map(v => v + R) });
  }
  // Vertical elliptic cylinder / cone frustum.
  cyl(c, r0, r1, h, o = {}) {
    const zs = o.zs ?? 1, R = Math.max(r0, r1, h) * Math.max(1, zs) + (o.k ?? 0.03);
    return this.add({ t: 3, c, r0, r1, h, zs, round: o.round ?? 0.01, ...o, lo: c.map(v => v - R), hi: c.map(v => v + R) });
  }
  fn(f, lo, hi, o = {}) { return this.add({ t: 4, f, lo, hi, ...o }); }
  // Trim everything sculpted so far.
  trim(f) { this.prims.push({ op: 3, f }); return this; }
}

const R3 = [0, 0, 0];
function rot(p, x, y, z) {
  const m = p.m;
  if (!m) { R3[0] = x; R3[1] = y; R3[2] = z; return R3; }
  R3[0] = m[0] * x + m[1] * y + m[2] * z; R3[1] = m[3] * x + m[4] * y + m[5] * z; R3[2] = m[6] * x + m[7] * y + m[8] * z;
  return R3;
}
export function euler(x = 0, y = 0, z = 0) {
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)).elements;
  // transpose => inverse rotation, row-major
  return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
}

function dist(p, x, y, z) {
  switch (p.t) {
    case 0: {
      const px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2], d = p.d;
      const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      let t = dd ? (px * d[0] + py * d[1] + pz * d[2]) / dd : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - d[0] * t, qy = py - d[1] * t, qz = pz - d[2] * t;
      return Math.sqrt(qx * qx + qy * qy + qz * qz) - (p.ra + (p.rb - p.ra) * t);
    }
    case 1: {
      let [qx, qy, qz] = rot(p, x - p.c[0], y - p.c[1], z - p.c[2]);
      const r = p.r;
      const ax = qx / r[0], ay = qy / r[1], az = qz / r[2];
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const bx = ax / r[0], by = ay / r[1], bz = az / r[2];
      const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
      return k1 === 0 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
    }
    case 2: {
      const [qx, qy, qz] = rot(p, x - p.c[0], y - p.c[1], z - p.c[2]);
      const ax = Math.abs(qx) - p.h[0] + p.round, ay = Math.abs(qy) - p.h[1] + p.round, az = Math.abs(qz) - p.h[2] + p.round;
      const ox = Math.max(ax, 0), oy = Math.max(ay, 0), oz = Math.max(az, 0);
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(ax, ay, az), 0) - p.round;
    }
    case 3: {
      const [qx, qy, qz] = rot(p, x - p.c[0], y - p.c[1], z - p.c[2]);
      const t = Math.min(1, Math.max(0, (qy + p.h) / (2 * p.h)));
      const r = p.r0 + (p.r1 - p.r0) * t;
      const rad = Math.sqrt(qx * qx + (qz / p.zs) ** 2) * Math.min(1, p.zs) ;
      const ax = rad - r * Math.min(1, p.zs) + p.round, ay = Math.abs(qy) - p.h + p.round;
      const ox = Math.max(ax, 0), oy = Math.max(ay, 0);
      return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(ax, ay), 0) - p.round;
    }
    default: return p.f(x, y, z);
  }
}

const clampi = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);

// Surface nets over the sculpt's bounds.
export function surface(sculpt, cell, { noise = null, paint = null, blend = 0.05, mirror = false } = {}) {
  const prims = sculpt.prims;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of prims) if (!p.op) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i]); hi[i] = Math.max(hi[i], p.hi[i]); }
  for (let i = 0; i < 3; i++) { lo[i] -= cell * 2; hi[i] += cell * 2; }
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const val = new Float32Array(nx * ny * nz).fill(1);
  const pad = cell * 3;
  for (const p of prims) {
    if (p.op === 2) continue;
    if (p.op === 3) {
      for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
        if (val[o] >= 1) continue;
        const e = p.f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
        if (e > val[o]) val[o] = e;
      }
      continue;
    }
    const i0 = [0, 1, 2].map(a => Math.max(0, Math.floor((p.lo[a] - pad - lo[a]) / cell)));
    const i1 = [0, 1, 2].map(a => Math.min(n[a] - 1, Math.ceil((p.hi[a] + pad - lo[a]) / cell)));
    for (let k = i0[2]; k <= i1[2]; k++) {
      const z = lo[2] + k * cell;
      for (let j = i0[1]; j <= i1[1]; j++) {
        const y = lo[1] + j * cell;
        let o = i0[0] + nx * (j + ny * k);
        for (let i = i0[0]; i <= i1[0]; i++, o++) {
          const e = dist(p, lo[0] + i * cell, y, z);
          val[o] = p.op === 1 ? -smin(-val[o], e, p.k) : smin(val[o], e, p.k);
        }
      }
    }
  }
  if (noise) for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++)
    if (Math.abs(val[o]) < cell * 2.5) val[o] += noise(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const idx = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], index = [];
  const sx = 1, sy = nx, sz = nx * ny;
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + nx * (j + ny * k);
    let mask = 0;
    for (let c = 0; c < 8; c++) { cv[c] = val[o + corner[c]]; if (cv[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let ax = 0, ay = 0, az = 0, cnt = 0;
    for (const [a, b] of edges) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      ax += (a & 1) + ((b & 1) - (a & 1)) * t;
      ay += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      az += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
      cnt++;
    }
    const v = idx[o] = pos.length / 3;
    pos.push(lo[0] + (i + ax / cnt) * cell, lo[1] + (j + ay / cnt) * cell, lo[2] + (k + az / cnt) * cell);
    const inside = cv[0] < 0;
    const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (inside) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c); };
    if (j > 0 && k > 0 && inside !== (cv[1] < 0)) quad(v, idx[o - sy], idx[o - sy - sz], idx[o - sz]);
    if (i > 0 && k > 0 && inside !== (cv[2] < 0)) quad(v, idx[o - sz], idx[o - sz - sx], idx[o - sx]);
    if (i > 0 && j > 0 && inside !== (cv[4] < 0)) quad(v, idx[o - sx], idx[o - sx - sy], idx[o - sy]);
  }
  const count = pos.length / 3;
  const nor = new Float32Array(count * 3), col = new Float32Array(count * 3), mat = new Float32Array(count * 2);
  const bi = new Uint16Array(count * 4), bw = new Float32Array(count * 4);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { nor[o] += cx; nor[o + 1] += cy; nor[o + 2] += cz; }
  }
  // Bucket primitives so each vertex only tests its neighbours.
  const G = 0.1, reach = blend * 1.8 + 0.02;
  const gn = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / G) + 1);
  const buckets = Array.from({ length: gn[0] * gn[1] * gn[2] }, () => []);
  for (const p of prims) {
    if (p.op === 1 || p.op === 3) continue;
    const i0 = [0, 1, 2].map(a => clampi(Math.floor((p.lo[a] - reach - lo[a]) / G), gn[a]));
    const i1 = [0, 1, 2].map(a => clampi(Math.floor((p.hi[a] + reach - lo[a]) / G), gn[a]));
    for (let k = i0[2]; k <= i1[2]; k++) for (let j = i0[1]; j <= i1[1]; j++) for (let i = i0[0]; i <= i1[0]; i++) buckets[i + gn[0] * (j + gn[1] * k)].push(p);
  }
  const at = (x, y, z) => {
    const i = Math.round((x - lo[0]) / cell), j = Math.round((y - lo[1]) / cell), k = Math.round((z - lo[2]) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 1;
    return val[i + nx * (j + ny * k)];
  };
  const wts = new Float32Array(32);
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = nor[v * 3], gy = nor[v * 3 + 1], gz = nor[v * 3 + 2];
    const gl = Math.hypot(gx, gy, gz) || 1;
    gx /= gl; gy /= gl; gz /= gl;
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    const list = buckets[clampi(Math.floor((x - lo[0]) / G), gn[0]) + gn[0] * (clampi(Math.floor((y - lo[1]) / G), gn[1]) + gn[1] * clampi(Math.floor((z - lo[2]) / G), gn[2]))];
    let best = list[0] ?? prims[0], bd = 1e9;
    wts.fill(0);
    for (const p of list) {
      const d = dist(p, x, y, z);
      if (p.op === 2) { if (d < 0) { best = p; bd = -1e9; } continue; }
      const dd = d - (p.bias ?? 0);
      if (dd < bd) { bd = dd; best = p; }
      const w = Math.exp(-Math.max(0, d) / blend * 2.5);
      if (w > wts[p.bone]) wts[p.bone] = w;
    }
    let ao = 1;
    for (let s = 1; s <= 3; s++) {
      const h = Math.max(cell * 1.5, 0.03 * s * s * 0.8);
      const lim = Math.min(h, pad);
      ao -= Math.max(0, lim - at(x + gx * h, y + gy * h, z + gz * h)) / lim * 0.25;
    }
    ao = Math.max(0.3, ao);
    let c = best.col;
    if (paint) c = paint(c, x, y, z, best);
    col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2];
    mat[v * 2] = best.mat; mat[v * 2 + 1] = ao;
    let tot = 0;
    for (let s = 0; s < 4; s++) {
      let m = -1, mw = 0.01;
      for (let q = 0; q < 32; q++) if (wts[q] > mw) { mw = wts[q]; m = q; }
      if (m < 0) break;
      bi[v * 4 + s] = m; bw[v * 4 + s] = mw; tot += mw; wts[m] = 0;
    }
    if (!tot) { bi[v * 4] = best.bone ?? 0; bw[v * 4] = tot = 1; }
    for (let s = 0; s < 4; s++) bw[v * 4 + s] /= tot;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(mat, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bi, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4));
  g.setIndex(index);
  return g;
}
