// Carves the rock shell of the workings out of the plan with surface nets.
import * as M from '../mine.js';
import { noise3, fbm3 } from './noise.js';

const smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Per-column description shared by mesher, props and camera.
// The winding shaft is carved for the eye only; nobody walks into it.
export const inShaft = (x, z) => Math.max(Math.abs(x) - 2.3, Math.abs(z - 9.2) - 2.0);
export function column(x, z, o = {}) {
  let d = M.sdf(x, z), y = M.floorAt(x, z), h = M.roofAt(x, z);
  o.shaft = 99;
  if (z > 5) { o.shaft = inShaft(x, z); if (o.shaft < 1.5) { y = 0; h = Math.max(h, 4.2); } }
  o.d = d; o.y = y; o.h = h;
  // How strongly a coal face flattens the rock here.
  let flat = 0;
  for (const f of M.FACES) {
    const px = x - f.x, pz = z - f.z;
    if (px > 5 || px < -5 || pz > 5 || pz < -5) continue;
    const out = px * f.nx + pz * f.nz, ac = Math.abs(px * f.rx + pz * f.rz);
    flat = Math.max(flat, (1 - sstep(0.3, 1.6, out)) * (1 - sstep(1.9, 2.9, ac)));
  }
  o.flat = flat;
  const hall = z > -4.6 ? sstep(-4.6, -3.6, z) : 0;
  o.hall = hall;
  const r = M.roadAt(x, z);
  o.district = r ? r.district : 0;
  o.surf = r ? r.surf : 0;
  return o;
}

// 3D signed distance, negative in the air.
export function carve(x, y, z, c) {
  const v = y - c.y;
  const rough = 1 - c.flat * 0.85;
  const t = Math.min(1.2, Math.max(0, v / c.h));
  // Walls lean inward toward the roof; the deep hall and pit bottom are squarer.
  const lean = (c.hall > 0.5 ? 0.25 : 0.55) * t * t * rough + 0.12 * (1 - sstep(0, 0.5, v)) * rough;
  let n = 0;
  if (c.d > -1.6 || v > c.h - 1.2) {
    // bedding: stretch noise horizontally so ledges form
    const big = noise3(x * 0.45, y * 0.9, z * 0.45);
    const mid = noise3(x * 1.3 + 9, y * 2.6, z * 1.3);
    const sm = noise3(x * 3.1, y * 4.3 + 4, z * 3.1);
    n = (big * 0.34 + mid * 0.16 + sm * 0.06) * rough * (c.hall > 0.5 ? 0.6 : 1);
  }
  const wall = c.d - 0.18 + lean + n;
  const archDrop = (1 - sstep(0, 1.6, -c.d)) * 0.45 * rough * (1 - c.hall);
  const roofN = v > c.h - 1.4 ? (noise3(x * 0.6, 3.3, z * 0.6) * 0.22 + noise3(x * 1.9, 8.1, z * 1.9) * 0.08) * rough : 0;
  const ceil = v - (c.h + 0.12 - archDrop + roofN);
  let fl = 0;
  if (v < 0.8) {
    fl = floorRelief(x, z, c);
  }
  const flo = fl - v;
  const s = smax(smax(wall, ceil, 0.5 * rough + 0.08), flo, 0.28 * rough + 0.05);
  return c.shaft < 90 ? Math.min(s, Math.max(c.shaft, -v - 0.02, v - 15.5)) : s;
}

export function floorRelief(x, z, c) {
  const edge = sstep(-1.1, 0.1, c.d);
  let r = noise3(x * 0.8, 1.7, z * 0.8) * 0.05 + noise3(x * 2.3, 5.1, z * 2.3) * 0.025;
  if (c.hall > 0.5) r *= 0.3;
  if (c.surf === M.SURF.water) r -= 0.16 * (1 - edge);
  if (c.surf === M.SURF.mud) r -= 0.05 * (1 - edge);
  if (c.surf === M.SURF.rubble) r += Math.max(0, noise3(x * 2.5, 2.2, z * 2.5)) * 0.12;
  return r + edge * edge * 0.22 * (1 - c.flat);
}

// Surface nets, chunked along the plan.
export function buildShell(step = 0.25, chunk = 12) {
  const B = M.BOUNDS;
  const nx = Math.ceil((B.x1 - B.x0) / step), nz = Math.ceil((B.z1 - B.z0) / step);
  const cols = new Array(nx * nz);
  let ymin = 1e9, ymax = -1e9;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = B.x0 + i * step, z = B.z0 + k * step;
    if (M.sdf(x, z) > 1.3 && inShaft(x, z) > 1.3) continue;
    const c = column(x, z);
    cols[k * nx + i] = c;
    ymin = Math.min(ymin, c.y); ymax = Math.max(ymax, c.y + c.h);
  }
  const y0 = Math.floor(ymin - 1);
  // Each column stores only its own vertical span.
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = cols[k * nx + i];
    if (!c) continue;
    c.j0 = Math.floor((c.y - 0.7 - y0) / step);
    const n = Math.min(250, Math.ceil(((c.shaft < 1.5 ? 15.6 : c.h) + 1.6) / step) + 1);
    c.v = new Float32Array(n);
    const x = B.x0 + i * step, z = B.z0 + k * step;
    for (let j = 0; j < n; j++) c.v[j] = carve(x, y0 + (c.j0 + j) * step, z, c);
  }
  const val = (c, j) => {
    if (!c) return 1;
    const q = j - c.j0;
    return q < 0 ? 1 : q >= c.v.length ? 1 : c.v[q];
  };
  const vid = new Map();
  const pos = [];
  const key = (i, j, k) => (k * nx + i) * 512 + j;
  const cv = new Float32Array(8);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
    const c0 = cols[k * nx + i], c1 = cols[k * nx + i + 1], c2 = cols[(k + 1) * nx + i], c3 = cols[(k + 1) * nx + i + 1];
    const any = c0 || c1 || c2 || c3;
    if (!any) continue;
    let ja = 1e9, jb = -1e9;
    for (const c of [c0, c1, c2, c3]) if (c) { ja = Math.min(ja, c.j0); jb = Math.max(jb, c.j0 + c.v.length); }
    for (let j = Math.max(0, ja - 1); j < jb; j++) {
      cv[0] = val(c0, j); cv[1] = val(c1, j); cv[2] = val(c0, j + 1); cv[3] = val(c1, j + 1);
      cv[4] = val(c2, j); cv[5] = val(c3, j); cv[6] = val(c2, j + 1); cv[7] = val(c3, j + 1);
      let mask = 0;
      for (let q = 0; q < 8; q++) if (cv[q] < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) {
        if ((cv[a] < 0) === (cv[b] < 0)) continue;
        const t = cv[a] / (cv[a] - cv[b]);
        const ax = a & 1, ay = (a >> 1) & 1, az = (a >> 2) & 1, bx = b & 1, by = (b >> 1) & 1, bz = (b >> 2) & 1;
        sx += ax + (bx - ax) * t; sy += ay + (by - ay) * t; sz += az + (bz - az) * t; n++;
      }
      vid.set(key(i, j, k), pos.length / 3);
      pos.push(B.x0 + (i + sx / n) * step, y0 + (j + sy / n) * step, B.z0 + (k + sz / n) * step);
    }
  }
  const quads = [];
  const quad = (a, b, c, d, flip) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (flip) quads.push(a, d, c, b); else quads.push(a, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) {
    const c0 = cols[k * nx + i];
    const c1 = cols[k * nx + i + 1], c2 = cols[(k + 1) * nx + i];
    const any = c0 || c1 || c2;
    if (!any) continue;
    let ja = 1e9, jb = -1e9;
    for (const c of [c0, c1, c2]) if (c) { ja = Math.min(ja, c.j0); jb = Math.max(jb, c.j0 + c.v.length); }
    for (let j = Math.max(1, ja - 1); j <= jb; j++) {
      const s0 = val(c0, j) < 0;
      if (s0 !== (val(c1, j) < 0)) quad(vid.get(key(i, j - 1, k - 1)), vid.get(key(i, j, k - 1)), vid.get(key(i, j, k)), vid.get(key(i, j - 1, k)), s0);
      if (s0 !== (val(c0, j + 1) < 0)) quad(vid.get(key(i - 1, j, k - 1)), vid.get(key(i - 1, j, k)), vid.get(key(i, j, k)), vid.get(key(i, j, k - 1)), s0);
      if (s0 !== (val(c2, j) < 0)) quad(vid.get(key(i - 1, j - 1, k)), vid.get(key(i, j - 1, k)), vid.get(key(i, j, k)), vid.get(key(i - 1, j, k)), s0);
    }
  }
  // Normals from faces, pointing into the air.
  const P = new Float32Array(pos), Nn = new Float32Array(P.length);
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q] * 3, b = quads[q + 1] * 3, c = quads[q + 2] * 3, d = quads[q + 3] * 3;
    const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2];
    const vx = P[d] - P[b], vy = P[d + 1] - P[b + 1], vz = P[d + 2] - P[b + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const o of [a, b, c, d]) { Nn[o] += fx; Nn[o + 1] += fy; Nn[o + 2] += fz; }
  }
  const nv = P.length / 3;
  // material weights: coal, wet, mud, ao ; and extras
  const mat = new Float32Array(nv * 4), ext = new Float32Array(nv * 4);
  const c = {};
  for (let i = 0; i < nv; i++) {
    const o = i * 3;
    const l = Math.hypot(Nn[o], Nn[o + 1], Nn[o + 2]) || 1;
    Nn[o] /= l; Nn[o + 1] /= l; Nn[o + 2] /= l;
    const x = P[o], y = P[o + 1], z = P[o + 2];
    column(x, z, c);
    const v = y - c.y;
    // The seam: a dark band through the walls, thicker near faces.
    const wob = noise3(x * 0.15, 1, z * 0.15) * 0.5;
    let seamTop = c.district ? 2.0 : 1.1, seamBot = c.district ? 0.15 : 0.5;
    if (c.district === 4) { seamTop = 3.2; seamBot = -1; }
    if (c.district === 3) { seamTop = 1.6; seamBot = 0; }
    let coal = sstep(seamBot - 0.15, seamBot + 0.1, v + wob) * (1 - sstep(seamTop - 0.15, seamTop + 0.15, v + wob));
    if (!c.district) coal *= sstep(-0.1, 0.25, noise3(x * 0.12, 7, z * 0.12));
    coal = Math.max(coal, c.flat * (1 - sstep(2.2, 2.8, v)));
    if (Nn[o + 1] > 0.7) coal *= 0.15;
    if (c.hall > 0.3) coal = 0;
    const wetD = c.district === 2 && x > 2 ? 1 : 0;
    const seep = sstep(0.15, 0.45, fbm3(x * 0.25, y * 0.08, z * 0.25, 2) + 0.12);
    const wet = Math.max(wetD * 0.85, seep * (c.district === 4 ? 0.5 : 0.7)) * (1 - c.hall);
    const surf = M.surfaceAt(x, z, 0);
    const mud = Nn[o + 1] > 0.5 ? (surf === M.SURF.mud || surf === M.SURF.water ? 1 : wetD * 0.6) : 0;
    // occlusion in the corners and from the noise creases
    const corner = Math.min(sstep(-0.2, 1.0, -c.d + 0.25) + sstep(0.2, 1.2, v) * 0.6, 1);
    const crease = 0.5 + 0.5 * noise3(x * 1.3 + 9, y * 2.6, z * 1.3);
    let ao = 0.55 + 0.45 * Math.min(1, corner + (Nn[o + 1] < 0.5 ? 0.35 : 0));
    ao *= 0.8 + 0.3 * crease * (Nn[o + 1] > 0.7 ? 0.3 : 1) + (Nn[o + 1] > 0.7 ? 0.1 : 0);
    ao *= 1 - 0.25 * sstep(c.h - 0.8, c.h, v) * (1 - sstep(0, 1.5, -c.d));
    mat.set([coal, wet, mud, Math.min(1, ao)], i * 4);
    ext.set([c.hall, c.district === 4 ? 1 : 0, v / c.h, surf === M.SURF.rubble ? 1 : 0], i * 4);
  }
  // chunk
  const chunks = new Map();
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q] * 3;
    const ck = Math.floor((P[a] - B.x0) / chunk) + ',' + Math.floor((P[a + 2] - B.z0) / chunk);
    let ch = chunks.get(ck);
    if (!ch) chunks.set(ck, (ch = { map: new Map(), idx: [], src: [] }));
    const id = [0, 1, 2, 3].map((e) => {
      const g = quads[q + e];
      let l = ch.map.get(g);
      if (l === undefined) { l = ch.src.length; ch.map.set(g, l); ch.src.push(g); }
      return l;
    });
    ch.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  const out = [];
  for (const ch of chunks.values()) {
    const n = ch.src.length;
    const r = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), mat: new Float32Array(n * 4), ext: new Float32Array(n * 4), idx: n > 65535 ? new Uint32Array(ch.idx) : new Uint16Array(ch.idx) };
    ch.src.forEach((g, l) => {
      r.pos.set(P.subarray(g * 3, g * 3 + 3), l * 3); r.nor.set(Nn.subarray(g * 3, g * 3 + 3), l * 3);
      r.mat.set(mat.subarray(g * 4, g * 4 + 4), l * 4); r.ext.set(ext.subarray(g * 4, g * 4 + 4), l * 4);
    });
    out.push(r);
  }
  return out;
}
