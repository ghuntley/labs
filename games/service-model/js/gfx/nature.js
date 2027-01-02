// Vegetation and rock.
import { MAT, scalec, NEUTRAL, CARDS, norm as nrm, put } from './kit.js';
import { fbm, rng } from '../util.js';
// A displaced rock lump with smooth normals.
export function lump(m, x, y, z, rx, ry, rz, seed = 1, seg = 10, rings = 7, rough = 0.35, flatBottom = true) {
  const P = [], base = m.n;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const a = (i % seg) / seg * Math.PI * 2, b = j / rings * Math.PI - Math.PI / 2;
    const d = [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)];
    const k = 1 + (fbm(d[0] * 1.7 + seed * 7.3 + d[1] * 0.9, d[2] * 1.7 + seed * 3.1 - d[1] * 1.1, 3) - 0.5) * 2 * rough;
    let py = d[1] * ry * k; if (flatBottom && py < -ry * 0.3) py = -ry * 0.3 + (py + ry * 0.3) * 0.3;
    P.push([x + d[0] * rx * k, y + py, z + d[2] * rz * k, d]);
  }
  const at = (i, j) => P[Math.max(0, Math.min(rings, j)) * (seg + 1) + ((i + seg) % seg)];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const p = at(i, j), A = at(i - 1, j), B = at(i + 1, j), C = at(i, j - 1), D = at(i, j + 1);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - C[0], D[1] - C[1], D[2] - C[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l < 1e-6) { n = p[3]; l = 1; }
    m.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, 0.6 + 0.4 * Math.min(1, j / rings * 1.6));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; m.idx.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
  if (m.rec) m.rec.round(m, base, m.n - base, (rx + ry + rz) / 3 * 0.8, 0, 0, 0);
  return m;
}

// A displaced vertical rock wall. Runs along `u` (horizontal) and up `h` from origin o, bulging along n.
export function crag(m, o, u, h, n, amp = 1, step = 1, seed = 0, col) {
  const L = Math.hypot(u[0], u[2]), nu = Math.max(1, Math.ceil(L / step)), nv = Math.max(1, Math.ceil(h / step)), base = m.n, P = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu, b = j / nv, x = o[0] + u[0] * a, y = o[1] + h * b, z = o[2] + u[2] * a;
    const s = (x + z) * 0.25 + seed * 13.1;
    const edge = Math.min(1, Math.min(a, 1 - a) * L / 1.5, (1 - b) * h / 1.0);
    const d = (fbm(s, y * 0.3, 4) - 0.35) * 2 * amp * edge + Math.sin(y * 1.3 + fbm(s * 0.5, 3.0) * 6) * 0.15 * amp * edge;
    P.push([x + n[0] * d, y, z + n[2] * d]);
  }
  const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i, j), A = at(i - 1, j), B = at(i + 1, j), C = at(i, j - 1), D = at(i, j + 1);
    const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [D[0] - C[0], D[1] - C[1], D[2] - C[2]];
    const q = nrm([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]);
    if (col) m.col = col(p[0], p[1], p[2], q[1]);
    m.v(p[0], p[1], p[2], q[0], q[1], q[2], 0.55 + 0.45 * Math.min(1, (j / nv) * 1.5 + 0.2));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; m.idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
  return m;
}

// A fractured solid: a box whose faces are cut by random cleavage planes and
// stepped strata. Faces are flat-shaded where the break is sharp.
export function shard(m, x, y, z, rx, ry, rz, seed = 1, o = {}) {
  const n = o.n || 8, cuts = o.cuts ?? 9, depth = o.depth ?? 0.35, jit = o.jit ?? 0.06, strata = o.strata ?? 0, taper = o.taper ?? 0;
  let s = (seed * 9301 + 49297) % 233280; const R = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const planes = [];
  for (let i = 0; i < cuts; i++) {
    const a = R() * 6.283, e = (R() - 0.3) * 2.2, d = nrm([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]);
    planes.push([d[0], d[1], d[2], 1.35 - depth * (0.6 + R() * 0.9) - 0.2]);
  }
  const P = (u, v, w) => {
    let p = [u, v, w];
    // round the cube slightly, then cleave
    const l = Math.hypot(u, v, w), k = o.round ?? 0.25;
    p = p.map(c => c * (1 - k) + (c / l) * 1.25 * k);
    for (const [a, b, c, d] of planes) { const t = p[0] * a + p[1] * b + p[2] * c - d; if (t > 0) { p[0] -= a * t; p[1] -= b * t; p[2] -= c * t; } }
    const q = fbm(p[0] * 2.3 + seed * 3.7 + p[1] * 1.3, p[2] * 2.3 + seed - p[1] * 1.9, 3) - 0.5;
    let sc = 1 + q * jit * 2;
    if (strata) { const f = (p[1] + 1) * strata + q * 0.6; sc += ((f - Math.floor(f)) - 0.5) * 0.08; }
    sc *= 1 - taper * (p[1] * 0.5 + 0.5);
    return [x + p[0] * rx * sc + (o.lean || 0) * (p[1] + 1) * ry, y + p[1] * ry, z + p[2] * rz * sc];
  };
  const first = m.n;
  const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [F, U, V] of faces) {
    if (o.skip && o.skip.includes(F.join())) continue;
    const G = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = i / n * 2 - 1, b = j / n * 2 - 1; G.push(P(F[0] + U[0] * a + V[0] * b, F[1] + U[1] * a + V[1] * b, F[2] + U[2] * a + V[2] * b)); }
    const tri = (A, B, C) => {
      const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...c);
      if (l < 1e-7) return;
      const base = m.n;
      for (const p of [A, B, C]) {
        const r = nrm([(p[0] - x) / rx, (p[1] - y) / ry, (p[2] - z) / rz]), sm = o.smooth ?? 0.3;
        const nn = nrm([c[0] / l * (1 - sm) + r[0] * sm, c[1] / l * (1 - sm) + r[1] * sm, c[2] / l * (1 - sm) + r[2] * sm]);
        if (o.col) m.col = o.col(p[0], p[1], p[2]);
        m.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], o.ao ? o.ao(p[0], p[1], p[2]) : 1);
      }
      m.idx.push(base, base + 1, base + 2);
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; tri(G[a], G[a + 1], G[a + n + 2]); tri(G[a], G[a + n + 2], G[a + n + 1]); }
  }
  if (m.rec) m.rec.round(m, first, m.n - first, (rx + ry + rz) / 3 * 0.7, 0, 0, 0, null, true);
  return m;
}


// A mountain of scrap: overlapping cones of rubble studded with plates, girders and wrecks.
const SCRAP = [['rust', '#8a7464'], ['rust', '#6e625a'], ['corrust', '#8a7a6a'], ['corrust', '#6a6e70'], ['plate', '#5a5854'], ['iron', '#4a4644'], ['paint', '#5e4a3e'], ['paint', '#4a5458'], ['paint', '#6a6048'], ['concrete', '#6e6a64']];
export function heap(m, x, y, z, R, H, seed = 1, det = 2, small = false, ground = null) {
  const r = rng(seed * 7919 + 13);
  H = Math.min(H, R * 0.85);
  const lobes = [[0, 0, R, H]];
  for (let i = 0; i < 3; i++) { const a = r() * 6.283, d = R * r.range(0.35, 0.6); lobes.push([Math.cos(a) * d, Math.sin(a) * d, R * r.range(0.45, 0.65), H * r.range(0.4, 0.7)]); }
  const at = (u, v) => {
    let h = 0;
    for (const [cx, cz, lr, lh] of lobes) { const t = Math.max(0, 1 - Math.hypot(u - cx, v - cz) / lr); h = Math.max(h, lh * Math.min(1, t * 1.25) ** 1.15 * (1 - 0.15 * t)); }
    const q = fbm((x + u) * 0.22 + seed, (z + v) * 0.22, 3) - 0.5, q2 = fbm((x + u) * 0.8, (z + v) * 0.8 + seed, 2) - 0.5;
    return h * (1 + q * 0.7) + q2 * Math.min(small ? 0.5 : 1.2, h * 0.5);
  };
  const q = small ? 0.55 : 1, seg = Math.round((det > 1 ? 28 : det ? 18 : 10) * q), rings = Math.round((det > 1 ? 10 : det ? 7 : 4) * (small ? 0.6 : 1)), base = m.n, E = R * 1.3;
  m.set(NEUTRAL, MAT.junk);
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const a = (i % seg) / seg * 6.2832, d = E * (j / rings) ** 1.1, u = Math.cos(a) * d, v = -Math.sin(a) * d, e = 0.8;
    const h = at(u, v), dx = (at(u + e, v) - at(u - e, v)) / (2 * e), dz = (at(u, v + e) - at(u, v - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
    const k = 0.75 + 0.35 * fbm((x + u) * 0.15, (z + v) * 0.15, 2);
    m.col = [186 * k, 182 * k, 178 * k];
    const g0 = ground ? ground(x + u, z + v) - 0.2 : y, sink = 0.6 * (1 - Math.min(1, h));
    m.v(x + u, (h < 2 ? g0 + (y - g0) * h / 2 : y) + h - sink, z + v, -dx / l, 1 / l, -dz / l, 0.55 + 0.45 * Math.min(1, h / (H * 0.6)));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; m.idx.push(a, b, b + 1, a, b + 1, a + 1); }
  if (m.rec) m.rec.round(m, base, m.n - base, Math.max(1, Math.min(R, H) * 0.6), 0, 0, 0);
  const spot = (lo, hi) => { const a = r() * 6.283, d = R * r.range(lo, hi), u = Math.cos(a) * d, v = Math.sin(a) * d; const h = at(u, v), g0 = ground ? ground(x + u, z + v) - 0.2 : y; return [x + u, (h < 2 ? g0 + (y - g0) * h / 2 : y) + h, z + v, Math.atan2(u, v)]; };
  const n = Math.round(R * (det > 1 ? 3.2 : det ? 1.6 : 0.6)), z0 = small ? 0.6 : 1;
  for (let i = 0; i < n; i++) {
    const [px, py, pz, out] = spot(0.05, 1.05), [mat, col] = r.pick(SCRAP), k = r();
    m.set(scalec(col, r.range(0.75, 1.15)), MAT[mat]);
    if (k < 0.45) { const w = r.range(0.8, 2.6) * z0, d = r.range(0.6, 2) * z0; m.at(px, py, pz, out + r.range(-0.8, 0.8), 1, r.range(-0.4, 0.4), 0.6 + r.range(-0.4, 0.4)); m.box(-w / 2, -0.1, -d / 2, w / 2, 0.04, d / 2, 'd'); m.pop(); }
    else if (k < 0.75) { const w = r.range(0.6, 1.8) * z0, h = r.range(0.5, 1.4) * z0, d = r.range(0.6, 1.6) * z0; m.at(px, py - h * 0.3, pz, r() * 6, 1, r.range(-0.6, 0.6), r.range(-0.6, 0.6)); m.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2, 'd', 0.6); m.pop(); }
    else if (k < 0.92 || small) { const L = r.range(2, 5.5) * z0, a = out + r.range(-1, 1), up = r.range(0.2, 1.1); m.set(scalec('#6a5a50', r.range(0.7, 1.2)), MAT.rust); m.beam([px, py - 0.8, pz], [px + Math.sin(a) * Math.cos(up) * L, py + Math.sin(up) * L, pz + Math.cos(a) * Math.cos(up) * L], r.range(0.12, 0.3)); }
    else { m.at(px, py, pz, r() * 6, 1, 0, r.range(0.6, 1.5)); m.cyl(0, -1, 0, r.range(0.25, 0.6), 0.4, r.range(2, 4), 8); m.pop(); }
  }
  if (det && !small) for (let i = 0; i < (det > 1 ? 3 : 1); i++) {
    const [px, py, pz, out] = spot(0.3, 0.95), k = r.pick(['junk0', 'junk1', 'wreck', 'junk0']);
    put(m, k, px, py - (k === 'wreck' ? 0.5 : 1.2), pz, { ry: r() * 6, rx: k === 'wreck' ? 0.5 : 0.2, rz: r.range(-0.3, 0.3), s: r.range(1, 1.5), lod: true });
  }
  return m;
}

// one leaf card centred at c, facing roughly f, lit with normals radiating from o
export function leafCard(m, r, c, f, s, roll, o, sway = 60, aoK = 1, sy = 1) {
  let t = [f[2], 0, -f[0]]; let l = Math.hypot(...t) || 1; t = [t[0] / l, 0, t[2] / l];
  const b = [f[1] * t[2] - f[2] * t[1], f[2] * t[0] - f[0] * t[2], f[0] * t[1] - f[1] * t[0]];
  const cr = Math.cos(roll) * s, sr = Math.sin(roll) * s, base = m.n;
  m.bone = sway;
  for (const [qx, qy, u, v] of [[-1, -1, r[0], r[3]], [1, -1, r[2], r[3]], [1, 1, r[2], r[1]], [-1, 1, r[0], r[1]]]) {
    const X = qx * cr - qy * sr * sy, Y = qx * sr + qy * cr * sy;
    const p = [c[0] + t[0] * X + b[0] * Y, c[1] + t[1] * X + b[1] * Y, c[2] + t[2] * X + b[2] * Y];
    const n = [p[0] - o[0], p[1] - o[1] + 0.5, p[2] - o[2]]; l = Math.hypot(...n) || 1;
    m.vt(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, u, v, aoK * (0.7 + 0.3 * Math.max(0, Math.min(1, n[1] / l + 0.5))));
  }
  m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  m.bone = 0;
}
// upright crossed cards, for grass and far trees
export function cross(m, k, x, y, z, w, h, ry = 0, n = 2, tint = NEUTRAL, mat = MAT.leaf, sway = 50) {
  const c = CARDS[k]; if (!c) return;
  m.set(tint, mat);
  for (let i = 0; i < n; i++) {
    const a = ry + i * Math.PI / n, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, b = m.n;
    const up = mat === MAT.leaf;
    const N = (s, v) => (up ? nrm([Math.cos(a) * s * 0.4, 1, Math.sin(a) * s * 0.4]) : [-Math.sin(a), 0, Math.cos(a)]);
    m.bone = 0; m.vt(x - dx, y, z - dz, ...N(-1), c[0], c[3], 0.6); m.vt(x + dx, y, z + dz, ...N(1), c[2], c[3], 0.6);
    m.bone = sway; m.vt(x + dx, y + h, z + dz, ...N(1), c[2], c[1]); m.vt(x - dx, y + h, z - dz, ...N(-1), c[0], c[1]);
    m.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  m.bone = 0;
}
export function tuft(m, r, x, y, z, k = 'grass0', s = 1, tint = NEUTRAL) {
  const q = s * r.range(0.6, 1.3), c = CARDS[k];
  if (!c || !k.startsWith('grass')) { cross(m, k, x, y - 0.05, z, q * 1.1, q * 0.8, r() * 3, 2, scalec(tint, r.range(0.8, 1.1)), MAT.leaf, 40); return; }
  // two leaning, unequal swaths, lit like the ground they grow from
  m.set(scalec(tint, r.range(0.82, 1.08)), MAT.leaf);
  const a0 = r() * 3, w = q * r.range(1.3, 1.9), h = q * r.range(0.5, 0.85);
  for (let i = 0; i < 2; i++) {
    const a = a0 + i * r.range(1.1, 2), ww = w * (i ? 0.8 : 1) / 2, hh = h * (i ? 0.85 : 1), dx = Math.cos(a) * ww, dz = Math.sin(a) * ww, lean = r.range(-0.3, 0.3) * hh, lx = -Math.sin(a) * lean, lz = Math.cos(a) * lean;
    const ox = x + (i ? r.range(-0.3, 0.3) * q : 0), oz = z + (i ? r.range(-0.3, 0.3) * q : 0), b = m.n, [u0, u1] = r() < 0.5 ? [c[0], c[2]] : [c[2], c[0]];
    m.bone = 0; m.vt(ox - dx, y - 0.06, oz - dz, 0, 1, 0, u0, c[3], 0.7); m.vt(ox + dx, y - 0.06, oz + dz, 0, 1, 0, u1, c[3], 0.7);
    m.bone = 40; m.vt(ox + dx * 1.1 + lx, y + hh, oz + dz * 1.1 + lz, 0, 1, 0, u1, c[1]); m.vt(ox - dx * 1.1 + lx, y + hh, oz - dz * 1.1 + lz, 0, 1, 0, u0, c[1]);
    m.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  m.bone = 0;
}

export function bush(m, r, x, y, z, s = 1, k = 'leaf1', tint = NEUTRAL, det = 2) {
  const c = CARDS[k], n = det > 1 ? 12 : 6, o = [x, y - s * 0.3, z];
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r(), e = r.range(0.1, 1.2), f = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
    m.set(scalec(tint, r.range(0.8, 1.1)), MAT.leaf);
    const q = i % 3 ? 0.55 : 0.15; leafCard(m, c, [x + f[0] * s * q, y + s * 0.45 + f[1] * s * q * 0.8, z + f[2] * s * q], f, s * 0.75, r() * 6, o, 30, q > 0.3 ? 1 : 0.6);
  }
}
export function hedge(m, r, x0, z0, x1, z1, y, h = 1.2, w = 0.9, tint = [150, 165, 140], det = 2) {
  const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, ry = Math.atan2(-uz, ux);
  m.set('#2a3a1c', MAT.foliage); m.at((x0 + x1) / 2, y, (z0 + z1) / 2, ry); m.box(-L / 2, 0, -w / 2 + 0.1, L / 2, h - 0.1, w / 2 - 0.1, 'd', 0.6); m.pop();
  const step = det > 1 ? 0.55 : 1.1;
  for (let d = 0.2; d < L; d += step) {
    const x = x0 + ux * d, z = z0 + uz * d;
    for (const s of [-1, 0, 1]) {
      m.set(scalec(tint, r.range(0.8, 1.1)), MAT.leaf);
      const f = s ? nrm([-uz * s + (r() - 0.5) * 0.6, 0.25, ux * s + (r() - 0.5) * 0.6]) : nrm([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5 + 0.01]);
      leafCard(m, CARDS.leaf0, [x - uz * s * w * 0.45, y + (s ? h * r.range(0.4, 0.7) : h - 0.05), z + ux * s * w * 0.45], f, Math.max(0.6, h * 0.55), r() * 6, [x, y, z], 12);
    }
  }
}
// A broadleaf tree with a real trunk and a crown of leaf cards.
export function tree(m, r, x, y, z, H = 9, o = {}) {
  const det = o.det ?? 2, k = o.k || 'leaf1', tint = o.tint || [170, 175, 165], R = H * (o.wide || 0.36), cy = y + H * 0.66;
  m.set(o.bark || '#5a4c40', MAT.bark);
  const lean = [(r() - 0.5) * H * 0.08, (r() - 0.5) * H * 0.08], tr = H * 0.03;
  const top = [x + lean[0], y + H * 0.6, z + lean[1]];
  m.tube([[x, y - 0.4, z], [x + lean[0] * 0.3, y + H * 0.2, z + lean[1] * 0.3], [x + lean[0] * 0.8, y + H * 0.4, z + lean[1] * 0.8], top], tr * 1.3, tr * 0.5, det > 1 ? 7 : 5);
  const lobes = [], nl = det > 1 ? 6 : 4;
  for (let i = 0; i < nl; i++) {
    const a = i / nl * 6.283 + r(), d = i ? R * r.range(0.45, 0.7) : 0;
    const c = [top[0] + Math.cos(a) * d, cy + (i ? r.range(-0.25, 0.2) * R : R * 0.35), top[2] + Math.sin(a) * d];
    lobes.push(c);
    if (i && det) m.tube([[top[0], y + H * 0.38 + i * 0.1, top[2]], [(top[0] + c[0]) / 2, (top[1] + c[1]) / 2 + 0.2, (top[2] + c[2]) / 2], c], tr * 0.5, tr * 0.15, 4);
  }
  const per = det > 1 ? 13 : 6, o3 = [top[0], cy - R * 0.5, top[2]];
  for (const c of lobes) {
    for (let i = 0; i < per; i++) {
      const a = r() * 6.283, e = r.range(-0.6, 1.3), f = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], d = R * r.range(0.1, 0.42);
      m.set(scalec(tint, r.range(0.8, 1.12)), MAT.leaf);
      leafCard(m, CARDS[i % 3 ? k : 'leaf0'], [c[0] + f[0] * d, c[1] + f[1] * d * 0.8, c[2] + f[2] * d], f, R * (det > 1 ? 0.4 : 0.55), r() * 6, o3, 70, 0.55 + d / R * 1.1);
    }
  }
}
export function farTree(m, r, x, y, z, s = 1, kind = 'tree', tint = [165, 170, 160]) {
  const k = kind === 'fir' ? 'fir' + r.int(0, 1) : 'tree' + r.int(0, 2), c = CARDS[k];
  cross(m, k, x, y - 0.3, z, c[4] * s, c[5] * s, r() * 3, 2, scalec(tint, r.range(0.85, 1.1)), kind === 'fir' ? MAT.leaf : MAT.impostor, 60);
}
export function fir(m, r, x, y, z, H = 10, det = 2, tint = NEUTRAL) {
  const R = H * 0.27;
  m.set('#4a3c32', MAT.bark); m.cyl(x, y - 0.5, z, H * 0.025, 0.03, H + 0.3, 6, false);
  const tiers = det > 1 ? 11 : 7;
  m.set('#1a2220', MAT.matte); m.cyl(x, y + H * 0.15, z, R * 0.45, 0.02, H * 0.75, 6, false);
  const c = CARDS.bough0;
  for (let t = 0; t < tiers; t++) {
    const u = t / tiers, ty = y + H * (0.14 + 0.82 * u), len = R * (1 - u) ** 0.85 * r.range(0.85, 1.1) + 0.35;
    const n = Math.max(4, Math.round((det > 1 ? 7 : 5) * (1 - u * 0.4))), a0 = r() * 6;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * Math.PI * 2 + (r() - 0.5) * 0.4, ca = Math.cos(a), sa = Math.sin(a);
      const L = len * r.range(0.85, 1.15), w = L * 0.45, droop = L * (0.45 - u * 0.35);
      m.set(scalec(tint, r.range(0.85, 1.1)), MAT.leaf);
      for (let q = 0; q < (det > 1 ? 2 : 1); q++) {
        const tilt = q ? 1.1 : 0.35 + (r() - 0.5) * 0.4, sx = -sa * Math.cos(tilt) * w, sy = Math.sin(tilt) * w, sz = ca * Math.cos(tilt) * w, base = m.n;
        for (let k = 0; k <= 2; k++) for (const sg of [-1, 1]) {
          const f = k / 2, nn = nrm([ca * (0.4 + k * 0.4), 0.9, sa * (0.4 + k * 0.4)]);
          m.bone = k * 30;
          m.vt(x + ca * L * f + sx * sg, ty - droop * f * f + L * 0.08 * f + sy * sg, z + sa * L * f + sz * sg, nn[0], nn[1], nn[2], c[0] + (c[2] - c[0]) * f, sg < 0 ? c[3] : c[1], 0.45 + 0.27 * k);
        }
        for (let k = 0; k < 2; k++) { const b = base + k * 2; m.idx.push(b, b + 2, b + 3, b, b + 3, b + 1); }
      }
    }
  }
  m.bone = 0;
}

// A ring of far mountains around (cx, cz), sharpest to the north.
export function range(m, cx, cz, R, H, col = '#77767c') {
  const seg = 180, rows = 10, base = m.n;
  const at = (a, t) => {
    const ca = Math.sin(a), sa = -Math.cos(a), d = R + t * R * 0.7, x = cx + ca * d, z = cz + sa * d;
    const ridge = fbm(x * 0.0016 + 3, z * 0.0016, 4), env = Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.85);
    const north = 0.25 + 0.75 * Math.max(0, Math.cos(a)) ** 0.7;
    return [x, -60 + (H * (0.35 + Math.max(0, ridge - 0.3) * 3.2) * env * north) + (fbm(x * 0.008, z * 0.008, 3) - 0.5) * H * 0.25 * env * north, z];
  };
  m.set(col, MAT.rock2);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * 6.2832, t = j / rows, p = at(a, t), q = at(a + 0.01, t), s = at(a, t + 0.02);
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
    const n = nrm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], 0.7 + 0.3 * t);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; m.idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return m;
}
