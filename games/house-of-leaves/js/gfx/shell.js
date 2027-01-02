// Reads the shape of a mesh so that the surface shader knows where its edges are
// and how it curves. Flat faces learn how far each point lies from their outer
// (convex) edges; rounded parts learn their curvature. Silhouette parallax
// mapping, edge wear and softened edges all draw on this.
//
// Per vertex, 20 bytes:
//   vec4  flat:   metres to the four sides of the face (-s, +s, -t, +t); FAR where a side is not an outer edge
//         curved: xyz the axis about which it bends least, w the greatest curvature in 1/m
//   u8x4  mode: 0 plain, 1 flat, 2 curved, 3 the arris of a chamfer
//               | 4 the relief may cut the outline | 8 back faces are hidden | 16 the edge is already chamfered
//               | 32 the built fabric of a place,
//         deepest relief allowed in half millimetres,
//         flat and plain: the pattern of panel seams; curved: curvature along the axis as a share of w,
//         how far time and use have worn it
import { carves, organic } from './mats.js';

export const SHELL = 20, FAR = 1000;
export const FLAT_FACE = 1, CURVED = 2, ARRIS = 3, CUTS = 4, SOLID = 8, CHAMFERED = 16, BUILT = 32;
export const depthByte = d => Math.min(255, Math.max(0, Math.round(d * 2000)));
export const flatDepth = (thick, span) => Math.min(0.12, thick * 0.3, span * 0.2);
export const roundDepth = k => Math.min(0.12, 0.2 / Math.max(k, 0.5));
export const roundCuts = k => k > 0.15 && k < 16;

const relevant = id => id < 240 || id === 242 || id === 243 || id === 255 || id === 250;

// F, I8, U8 view the 32-byte vertices; idx lists triangles. Returns an ArrayBuffer or null.
// o.round: open tubes such as trunks may be cut too.
export function analyse(F, I8, U8, n, idx, o = {}) {
  const T = (idx.length / 3) | 0; if (!T) return null;
  const use = new Uint8Array(T); let used = 0;
  for (let t = 0; t < T; t++) { const v = idx[t * 3]; if (relevant(U8[v * 32 + 28]) && !U8[v * 32 + 31]) { use[t] = 1; used++; } }
  if (!used) return null;

  // weld by position
  const weld = new Int32Array(n).fill(-1), map = new Map(); let W = 0;
  const q = v => Math.round(v * 1500);
  for (let t = 0; t < T; t++) if (use[t]) for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k]; if (weld[v] >= 0) continue;
    const x = q(F[v * 8]), y = q(F[v * 8 + 1]), z = q(F[v * 8 + 2]);
    const key = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
    let e = map.get(key);
    if (e === undefined) { map.set(key, v); weld[v] = W++; continue; }
    // resolve the rare collision through a chain kept on the side
    let found = -1, list = typeof e === 'number' ? null : e;
    if (list) { for (const u of list) if (q(F[u * 8]) === x && q(F[u * 8 + 1]) === y && q(F[u * 8 + 2]) === z) { found = weld[u]; break; } if (found < 0) { list.push(v); found = W++; } }
    else if (q(F[e * 8]) === x && q(F[e * 8 + 1]) === y && q(F[e * 8 + 2]) === z) found = weld[e];
    else { map.set(key, [e, v]); found = W++; }
    weld[v] = found;
  }

  const fn = new Float32Array(T * 3), area = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    if (!use[t]) continue;
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (weld[a] === weld[b] || weld[b] === weld[c] || weld[a] === weld[c]) { use[t] = 0; continue; }
    const A = a * 8, B = b * 8, C = c * 8, ux = F[B] - F[A], uy = F[B + 1] - F[A + 1], uz = F[B + 2] - F[A + 2], vx = F[C] - F[A], vy = F[C + 1] - F[A + 1], vz = F[C + 2] - F[A + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) { use[t] = 0; continue; }
    nx /= l; ny /= l; nz /= l; area[t] = l / 2;
    if (nx * I8[a * 32 + 12] + ny * I8[a * 32 + 13] + nz * I8[a * 32 + 14] < 0) { nx = -nx; ny = -ny; nz = -nz; use[t] = 2; }
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
  }

  // neighbours across each edge
  const nb = new Int32Array(T * 3).fill(-1), edges = new Map();
  for (let t = 0; t < T; t++) if (use[t]) for (let k = 0; k < 3; k++) {
    const a = weld[idx[t * 3 + k]], b = weld[idx[t * 3 + (k + 1) % 3]], key = a < b ? a * W + b : b * W + a, e = edges.get(key);
    if (e === undefined) edges.set(key, t * 3 + k);
    else if (e >= 0) { nb[t * 3 + k] = e; nb[e] = t * 3 + k; edges.set(key, -1); }
  }
  const vn = (v, i) => I8[v * 32 + 12 + i] / 127;
  const same = (u, v) => u === v || (I8[u * 32 + 12] * I8[v * 32 + 12] + I8[u * 32 + 13] * I8[v * 32 + 13] + I8[u * 32 + 14] * I8[v * 32 + 14]) > 127 * 127 * 0.97;
  const corner = (t, w) => { for (let k = 0; k < 3; k++) if (weld[idx[t * 3 + k]] === w) return idx[t * 3 + k]; return idx[t * 3]; };

  // charts: smoothly joined triangles. parts: everything joined at all
  const chart = new Int32Array(T).fill(-1), part = new Int32Array(T).fill(-1), charts = [], stack = [];
  for (let s = 0; s < T; s++) {
    if (!use[s] || chart[s] >= 0) continue;
    const id = charts.length, list = []; charts.push(list); chart[s] = id; stack.push(s);
    while (stack.length) {
      const t = stack.pop(); list.push(t);
      const soft = organic(U8[idx[t * 3] * 32 + 28]);
      for (let k = 0; k < 3; k++) {
        const e = nb[t * 3 + k]; if (e < 0) continue; const u = (e / 3) | 0; if (chart[u] >= 0) continue;
        const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3];
        const d = fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2];
        // bark and earth bend on through the facets of a coarse mesh
        if (d > 0.9995 || (soft && d > 0.4) || (d > 0.5 && same(a, corner(u, weld[a])) && same(b, corner(u, weld[b])))) { chart[u] = id; stack.push(u); }
      }
    }
  }
  const parts = [];
  for (let s = 0; s < T; s++) {
    if (!use[s] || part[s] >= 0) continue;
    const P = { id: parts.length, open: 0, total: 0, y0: 1e9, flipped: false, list: [] }; parts.push(P); part[s] = P.id; stack.push(s);
    while (stack.length) {
      const t = stack.pop(); P.list.push(t); if (use[t] === 2) P.flipped = true;
      for (let k = 0; k < 3; k++) { const y = F[idx[t * 3 + k] * 8 + 1]; if (y < P.y0) P.y0 = y; const e = nb[t * 3 + k]; if (e >= 0) { const u = (e / 3) | 0; if (part[u] < 0) { part[u] = P.id; stack.push(u); } } }
    }
  }
  const elen = (a, b) => Math.hypot(F[a * 8] - F[b * 8], F[a * 8 + 1] - F[b * 8 + 1], F[a * 8 + 2] - F[b * 8 + 2]);
  for (const P of parts) {
    for (const t of P.list) for (let k = 0; k < 3; k++) {
      const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], e = nb[t * 3 + k];
      if (e < 0) { const l = elen(a, b); P.total += l; if (F[a * 8 + 1] > P.y0 + 0.02 || F[b * 8 + 1] > P.y0 + 0.02) P.open += l; }
      else if (chart[(e / 3) | 0] !== chart[t]) P.total += elen(a, b) / 2;
    }
    P.solid = !P.flipped && P.open < P.total * 0.05 + 1e-4;
  }

  // shape of each chart
  const info = charts.map(list => {
    let A = 0, nx = 0, ny = 0, nz = 0;
    for (const t of list) { A += area[t]; nx += fn[t * 3] * area[t]; ny += fn[t * 3 + 1] * area[t]; nz += fn[t * 3 + 2] * area[t]; }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let flat = true; for (const t of list) if (fn[t * 3] * nx + fn[t * 3 + 1] * ny + fn[t * 3 + 2] * nz < 0.998) { flat = false; break; }
    let per = 0; for (const t of list) for (let k = 0; k < 3; k++) { const e = nb[t * 3 + k]; if (e < 0 || chart[(e / 3) | 0] !== chart[t]) per += elen(idx[t * 3 + k], idx[t * 3 + (k + 1) % 3]); }
    return { A, n: [nx, ny, nz], flat, width: per > 0 ? 2 * A / per : 1, spread: A > 0 ? l / A : 1 };
  });

  const buf = new ArrayBuffer(n * SHELL), S = new Float32Array(buf), K = new Uint8Array(buf);
  let any = false;
  for (let v = 0; v < n; v++) K[v * SHELL + 17] = 255;
  const put = (v, a, b, c, d, mode, depth, r) => { const i = v * 5; S[i] = a; S[i + 1] = b; S[i + 2] = c; S[i + 3] = d; const j = v * SHELL + 16; K[j] = mode; K[j + 1] = depthByte(depth); K[j + 2] = Math.round(r * 255); any = true; };

  // How far the surface beyond edge k of triangle t falls away behind it. >0 convex, <0 concave, 0 unknown.
  const beyond = (t, k) => {
    let e = nb[t * 3 + k]; if (e < 0) return { d: 0, bevel: false };
    const a = idx[t * 3 + k] * 8, nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
    let u = (e / 3) | 0, bevel = false, from = chart[t];
    const depthOf = c => { let lo = 0, hi = 0; const L = charts[c], st = Math.max(1, (L.length / 24) | 0); for (let i = 0; i < L.length; i += st) for (let m = 0; m < 3; m++) { const v = idx[L[i] * 3 + m] * 8, d = (F[v] - F[a]) * nx + (F[v + 1] - F[a + 1]) * ny + (F[v + 2] - F[a + 2]) * nz; if (d < lo) lo = d; if (d > hi) hi = d; } return -lo > hi ? -lo : -hi; };
    let c = chart[u], d = depthOf(c);
    const facing = fn[u * 3] * nx + fn[u * 3 + 1] * ny + fn[u * 3 + 2] * nz;
    if (Math.abs(facing) > 0.97) return { d: 0, bevel: false };
    // look across a narrow chamfer to the face behind it
    if (d > 0 && d < 0.07 && info[c].width < 0.06 && info[from].width > info[c].width * 2.5) {
      for (const w of charts[c]) { let hit = false; for (let m = 0; m < 3; m++) { const f = nb[w * 3 + m]; if (f < 0) continue; const c2 = chart[(f / 3) | 0]; if (c2 !== c && c2 !== from && info[c2].width > info[c].width * 2) { const d2 = depthOf(c2); if (d2 > d) { d = d2; bevel = true; hit = true; info[c].arris = true; break; } } } if (hit) break; }
    }
    return { d, bevel };
  };

  for (let c = 0; c < charts.length; c++) {
    const list = charts[c], C = info[c], P = parts[part[list[0]]], mat = U8[idx[list[0] * 3] * 32 + 28];
    if (C.A < 1e-5) continue;
    if (C.flat) {
      // gather the outline
      const B = []; let longest = 0, sx = 0, sy = 0, sz = 0;
      for (const t of list) for (let k = 0; k < 3; k++) {
        const e = nb[t * 3 + k]; if (e >= 0 && chart[(e / 3) | 0] === c) continue;
        const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], l = elen(a, b);
        B.push(t * 3 + k, l);
        if (l > longest) { longest = l; sx = (F[b * 8] - F[a * 8]) / l; sy = (F[b * 8 + 1] - F[a * 8 + 1]) / l; sz = (F[b * 8 + 2] - F[a * 8 + 2]) / l; }
      }
      if (!B.length) continue;
      const [nx, ny, nz] = C.n, tx = ny * sz - nz * sy, ty = nz * sx - nx * sz, tz = nx * sy - ny * sx;
      const ps = v => F[v * 8] * sx + F[v * 8 + 1] * sy + F[v * 8 + 2] * sz, pt = v => F[v * 8] * tx + F[v * 8 + 1] * ty + F[v * 8 + 2] * tz;
      let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
      for (let i = 0; i < B.length; i += 2) { const v = idx[B[i]], s = ps(v), t = pt(v); if (s < s0) s0 = s; if (s > s1) s1 = s; if (t < t0) t0 = t; if (t > t1) t1 = t; }
      const ws = s1 - s0, wt = t1 - t0; if (ws < 0.004 || wt < 0.004) continue;
      const cover = [0, 0, 0, 0], thick = [1e9, 1e9, 1e9, 1e9], tol = Math.max(0.004, Math.min(ws, wt) * 0.02); let bevel = false, cache = new Map();
      for (let i = 0; i < B.length; i += 2) {
        const h = B[i], t = (h / 3) | 0, k = h % 3, e = nb[h]; if (e < 0) continue;
        const a = idx[h], b = idx[t * 3 + (k + 1) % 3], as = ps(a), bs = ps(b), at = pt(a), bt = pt(b);
        const side = Math.abs(as - s0) < tol && Math.abs(bs - s0) < tol ? 0 : Math.abs(as - s1) < tol && Math.abs(bs - s1) < tol ? 1 : Math.abs(at - t0) < tol && Math.abs(bt - t0) < tol ? 2 : Math.abs(at - t1) < tol && Math.abs(bt - t1) < tol ? 3 : -1;
        if (side < 0) continue;
        const key = chart[(e / 3) | 0] * 4 + side; let r = cache.get(key); if (!r) cache.set(key, r = beyond(t, k));
        if (r.d > 0.003) { cover[side] += B[i + 1]; thick[side] = Math.min(thick[side], r.d); if (r.bevel) bevel = true; }
      }
      const on = cover.map((l, i) => l > (i < 2 ? wt : ws) * 0.6);
      if (!on.some(Boolean)) continue;
      let th = 1e9; for (let i = 0; i < 4; i++) if (on[i]) th = Math.min(th, thick[i]);
      const full = C.A / (ws * wt) > 0.93;
      const depth = flatDepth(th, Math.min(ws, wt));
      const mode = FLAT_FACE | (full && !bevel && P.solid && depth > 0.006 && carves(mat) ? CUTS | SOLID : 0) | (bevel ? CHAMFERED : 0);
      for (const t of list) for (let k = 0; k < 3; k++) {
        const v = idx[t * 3 + k], s = ps(v), w = pt(v);
        put(v, on[0] ? s - s0 : FAR, on[1] ? s1 - s : FAR, on[2] ? w - t0 : FAR, on[3] ? t1 - w : FAR, mode, depth, 0);
      }
      if (mode & SOLID) P.cuts = true;
    } else {
      // curvature at each welded point of the chart, from normals averaged over the chart
      const acc = new Map();
      const get = v => { let r = acc.get(weld[v]); if (!r) { r = { v, e: [], nx: 0, ny: 0, nz: 0 }; acc.set(weld[v], r); } return r; };
      const soft = organic(mat);
      for (const t of list) for (let k = 0; k < 3; k++) {
        const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3], r = get(a);
        r.e.push(b); get(b).e.push(a);
        if (soft) { r.nx += fn[t * 3] * area[t]; r.ny += fn[t * 3 + 1] * area[t]; r.nz += fn[t * 3 + 2] * area[t]; }
        else { r.nx += vn(a, 0); r.ny += vn(a, 1); r.nz += vn(a, 2); }
      }
      for (const r of acc.values()) { const l = Math.hypot(r.nx, r.ny, r.nz) || 1; r.nx /= l; r.ny /= l; r.nz /= l; }
      for (const r of acc.values()) {
        const v = r.v, nx = r.nx, ny = r.ny, nz = r.nz;
        let ux = Math.abs(ny) < 0.9 ? -nz : 0, uy = Math.abs(ny) < 0.9 ? 0 : nz, uz = Math.abs(ny) < 0.9 ? nx : -ny; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
        let m00 = 0, m01 = 0, m02 = 0, m11 = 0, m12 = 0, m22 = 0, r0 = 0, r1 = 0, r2 = 0, wsum = 0;
        for (const u of r.e) {
          const ex = F[u * 8] - F[v * 8], ey = F[u * 8 + 1] - F[v * 8 + 1], ez = F[u * 8 + 2] - F[v * 8 + 2], l2 = ex * ex + ey * ey + ez * ez; if (l2 < 1e-10) continue;
          const q = acc.get(weld[u]), kap = ((q.nx - nx) * ex + (q.ny - ny) * ey + (q.nz - nz) * ez) / l2;
          let p = ex * ux + ey * uy + ez * uz, w = ex * wx + ey * wy + ez * wz; const pl = Math.hypot(p, w) || 1; p /= pl; w /= pl;
          // the slivers of a chamfer count for less than the body of the surface
          const g = Math.min(1, l2 / 0.01);
          const A0 = p * p, A1 = 2 * p * w, A2 = w * w;
          m00 += g * A0 * A0; m01 += g * A0 * A1; m02 += g * A0 * A2; m11 += g * A1 * A1; m12 += g * A1 * A2; m22 += g * A2 * A2; r0 += g * A0 * kap; r1 += g * A1 * kap; r2 += g * A2 * kap; wsum += g;
        }
        if (!wsum) { r.k = 0; continue; }
        const reg = 0.002 * wsum; m00 += reg; m11 += reg; m22 += reg;
        const c00 = m11 * m22 - m12 * m12, c01 = m02 * m12 - m01 * m22, c02 = m01 * m12 - m02 * m11, det = m00 * c00 + m01 * c01 + m02 * c02;
        if (Math.abs(det) < 1e-18) { r.k = 0; continue; }
        const c11 = m00 * m22 - m02 * m02, c12 = m01 * m02 - m00 * m12, c22 = m00 * m11 - m01 * m01;
        const a = (c00 * r0 + c01 * r1 + c02 * r2) / det, b = (c01 * r0 + c11 * r1 + c12 * r2) / det, d = (c02 * r0 + c12 * r1 + c22 * r2) / det;
        const mid = (a + d) / 2, rad = Math.hypot((a - d) / 2, b), k1 = mid + rad, k2 = mid - rad;
        const ang = 0.5 * Math.atan2(2 * b, a - d) + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
        r.k = k1; r.k2 = Math.max(0, k2); r.ax = ux * ca + wx * sa; r.ay = uy * ca + wy * sa; r.az = uz * ca + wz * sa;
      }
      // the curvature most of the chart has
      const ks = []; for (const t of list) { const r = acc.get(weld[idx[t * 3]]); ks.push([r.k > 0 ? r.k : 0, area[t]]); }
      ks.sort((p, q) => p[0] - q[0]); let run = 0, mean = 0; for (const [k, a] of ks) { run += a; if (run >= C.A / 2) { mean = k; break; } }
      let gx = 0, gy = 0, gz = 0, cnt = 0;
      for (const r of acc.values()) if (r.k > 0) { gx = r.ax; gy = r.ay; gz = r.az; cnt++; break; }
      if (!cnt || mean < 0.02) continue;
      // settle the estimate among neighbours, keeping axes pointing one way
      for (const r of acc.values()) {
        if (!(r.k > 0)) { r.sk = 0; continue; }
        let k = Math.min(r.k, mean * 3), k2 = r.k2, ax = r.ax, ay = r.ay, az = r.az, m = 1;
        for (const u of r.e) { const s = acc.get(weld[u]); if (!(s.k > 0)) continue; const sg = s.ax * r.ax + s.ay * r.ay + s.az * r.az < 0 ? -1 : 1; k += Math.min(s.k, mean * 3); k2 += s.k2; ax += s.ax * sg; ay += s.ay * sg; az += s.az * sg; m++; }
        const l = Math.hypot(ax, ay, az) || 1; r.sk = k / m; r.sk2 = k2 / m; r.sx = ax / l; r.sy = ay / l; r.sz = az / l;
      }
      // interpolation needs neighbouring axes to agree in sign
      const seen = new Set();
      for (const r0 of acc.values()) {
        if (!(r0.sk > 0) || seen.has(r0)) continue; seen.add(r0); const todo = [r0];
        while (todo.length) { const r = todo.pop(); for (const u of r.e) { const s = acc.get(weld[u]); if (!(s.sk > 0) || seen.has(s)) continue; seen.add(s); if (s.sx * r.sx + s.sy * r.sy + s.sz * r.sz < 0) { s.sx = -s.sx; s.sy = -s.sy; s.sz = -s.sz; } todo.push(s); } }
      }
      // a body that turns most of the way round can lose its outline without showing a hole
      const whole = P.solid || (!!o.round && !P.flipped && C.spread < 0.5);
      const cuts = whole && carves(mat) && roundCuts(mean) && C.spread < 0.8;
      if (cuts && P.solid) P.cuts = true;
      const mode = CURVED | (cuts ? CUTS | SOLID : 0);
      for (const t of list) for (let k = 0; k < 3; k++) {
        const v = idx[t * 3 + k], r = acc.get(weld[v]);
        if (!(r.sk > 0.02)) { put(v, gx, gy, gz, 0, mode, roundDepth(mean), 1); continue; }
        put(v, r.sx, r.sy, r.sz, r.sk, mode, roundDepth(Math.max(r.sk, mean * 0.7)), Math.min(1, r.sk2 / r.sk));
      }
    }
  }
  // the narrow strips of a chamfer are all edge
  for (let c = 0; c < charts.length; c++) if (info[c].arris) for (const t of charts[c]) for (let k = 0; k < 3; k++) put(idx[t * 3 + k], 0, 0, 0, 0, ARRIS, 0.004, 0);
  // hide the inside of every solid whose outline may be cut
  for (const P of parts) if (P.cuts) for (const t of P.list) for (let k = 0; k < 3; k++) K[idx[t * 3 + k] * SHELL + 16] |= SOLID;
  return any ? buf : null;
}
