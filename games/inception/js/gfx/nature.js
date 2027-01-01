// Vegetation, terrain and other organic scenery.
import { MAT, scalec, NEUTRAL } from './kit.js';

// value noise and fractal sums
const h2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; }
// Heightfield over given x and z samples. col(x,y,z,ny) may return a vertex colour.
export function field(m, xs, zs, H, col, ao) {
  const nx = xs.length, nz = zs.length, Y = new Float32Array(nx * nz), base = m.n;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) Y[j * nx + i] = H(xs[i], zs[j]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
    const dx = (Y[j * nx + i1] - Y[j * nx + i0]) / (xs[i1] - xs[i0]), dz = (Y[j1 * nx + i] - Y[j0 * nx + i]) / (zs[j1] - zs[j0]);
    const l = Math.hypot(dx, 1, dz), y = Y[j * nx + i];
    if (col) m.col = col(xs[i], y, zs[j], 1 / l);
    m.v(xs[i], y, zs[j], -dx / l, 1 / l, -dz / l, ao ? ao(xs[i], y, zs[j]) : 1);
  }
  const up = zs[1] > zs[0];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = base + j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (up) m.idx.push(c, d, b, c, b, a); else m.idx.push(a, b, d, a, d, c);
  }
  return m;
}
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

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
  return m;
}

// one leaf card centred at c, facing roughly `f`, lit with normals radiating from `o`
function leafCard(m, r, c, f, s, roll, o, sway = 60, aoK = 1) {
  let t = [f[2], 0, -f[0]]; let l = Math.hypot(...t) || 1; t = [t[0] / l, 0, t[2] / l];
  const b = [f[1] * t[2] - f[2] * t[1], f[2] * t[0] - f[0] * t[2], f[0] * t[1] - f[1] * t[0]];
  const cr = Math.cos(roll) * s, sr = Math.sin(roll) * s, base = m.n;
  m.bone = sway;
  const Q = [[-1, -1, r[0], r[3]], [1, -1, r[2], r[3]], [1, 1, r[2], r[1]], [-1, 1, r[0], r[1]]];
  for (const [qx, qy, u, v] of Q) {
    const X = qx * cr - qy * sr, Y = qx * sr + qy * cr;
    const p = [c[0] + t[0] * X + b[0] * Y, c[1] + t[1] * X + b[1] * Y, c[2] + t[2] * X + b[2] * Y];
    const n = [p[0] - o[0], p[1] - o[1] + 0.6, p[2] - o[2] + 0.8]; l = Math.hypot(...n) || 1;
    m.vt(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, u, v, aoK * (0.75 + 0.25 * Math.max(-1, Math.min(1, n[1] / l + 0.3))));
  }
  m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  m.bone = 0;
}
const nrm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// A card carrying a tree rendered offline under overcast light, bowed so it
// holds some depth, and subdivided so the crown can sway.
function bowed(m, c, x, y, z, w, h, ry, bow, flip, n = 4) {
  const ca = Math.cos(ry), sa = -Math.sin(ry), nx = Math.sin(ry), nz = Math.cos(ry), base = m.n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / n, q = u * 2 - 1, d = bow * (1 - q * q) * Math.sin(Math.min(1, v * 1.3) * Math.PI);
    const nn = nrm([nx + ca * q * 0.7, 0.25 + v * 0.4, nz + sa * q * 0.7]);
    m.bone = Math.round(Math.max(0, v - 0.3) * 110);
    m.vt(x + ca * q * w / 2 + nx * d, y + v * h, z + sa * q * w / 2 + nz * d, nn[0], nn[1], nn[2], c[0] + (c[2] - c[0]) * (flip ? 1 - u : u), c[3] + (c[1] - c[3]) * v);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; m.idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  m.bone = 0;
}
// Broadleaf street tree: two rendered layers with a little parallax between them.
export function tree(m, K, r, x, y, z, s = 1, det = 2, tint = [176, 178, 176]) {
  const k = r.int(0, det ? 1 : 2), c = K.cards['tree' + k], flip = r() < 0.5, ry = 0.15 + (r() - 0.5) * 0.3, sc = s * 0.82;
  const w = c[4] * sc, h = c[5] * sc;
  m.set(scalec(tint, r.range(0.9, 1.08)), MAT.impostor);
  bowed(m, c, x, y - 0.1, z, w, h, ry, 0.9 * s, flip, det > 1 ? 4 : 1);
  const f = K.cards['treef' + k];
  if (det > 1 && f) { const o = 0.8 * s; bowed(m, f, x + Math.sin(ry) * o, y - 0.1 + 0.0, z + Math.cos(ry) * o, w * 0.97, h * 0.97, ry, 0.7 * s, flip, 4); }
}
// a clipped shrub or hedge run
export function shrub(m, K, r, x0, x1, y, z, h = 0.8, tint = [150, 160, 145]) {
  const card = K.cards.leaf0 || K.cards.leaf;
  m.set('#1c2418', MAT.matte); m.box(x0 + 0.1, y, z - 0.2, x1 - 0.1, y + h * 0.6, z + 0.2, 'd');
  for (let x = x0 + 0.2; x < x1; x += 0.4) {
    m.set(scalec(tint, r.range(0.8, 1.1)), MAT.leaf);
    leafCard(m, card, [x, y + h * 0.5 + r() * 0.15, z + (r() - 0.3) * 0.4], nrm([(r() - 0.5), 0.3, 1]), h * 0.75, r() * 6, [x, y - 0.5, z - 0.5], 20, 0.9);
  }
}
// flat impostor facing the camera
export function impostor(m, K, k, x, y, z, s = 1, tint = NEUTRAL, flip = false, ry = 0) {
  const c = K.cards[k]; if (!c) return;
  const w = c[4] * s / 2, h = c[5] * s, dx = Math.cos(ry) * w, dz = -Math.sin(ry) * w;
  m.set(tint, MAT.impostor);
  const r = flip ? [c[2], c[1], c[0], c[3]] : c, base = m.n, n = [Math.sin(ry), 0, Math.cos(ry)];
  m.bone = 0; m.vt(x - dx, y, z - dz, n[0], 0, n[2], r[0], r[3]); m.vt(x + dx, y, z + dz, n[0], 0, n[2], r[2], r[3]);
  m.bone = 40; m.vt(x + dx, y + h, z + dz, n[0], 0, n[2], r[2], r[1]); m.vt(x - dx, y + h, z - dz, n[0], 0, n[2], r[0], r[1]);
  m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); m.bone = 0;
}

// Spruce built from whorls of drooping boughs.
export function fir(m, K, r, x, y, z, H = 10, det = 2, tint = NEUTRAL) {
  const R = H * 0.27;
  m.set('#4a3c32', MAT.bark); m.cyl(x, y - 0.5, z, H * 0.025, 0.03, H + 0.3, 6, false);
  const tiers = det > 1 ? 13 : 8;
  m.set('#1a2220', MAT.matte); m.cyl(x, y + H * 0.15, z, R * 0.45, 0.02, H * 0.75, 6, false);
  for (let t = 0; t < tiers; t++) {
    const u = t / tiers, ty = y + H * (0.14 + 0.82 * u), len = R * (1 - u) ** 0.85 * r.range(0.85, 1.1) + 0.35;
    const n = Math.max(4, Math.round((det > 1 ? 8 : 5) * (1 - u * 0.4))), a0 = r() * 6;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * Math.PI * 2 + (r() - 0.5) * 0.4, ca = Math.cos(a), sa = Math.sin(a);
      const L = len * r.range(0.85, 1.15), w = L * 0.42, droop = L * (0.45 - u * 0.35);
      const c = K.cards[(i + t) % 2 ? 'bough0' : 'bough1'];
      m.set(scalec(tint, r.range(0.85, 1.1)), MAT.leaf);
      // two crossed cards per bough: one lying, one standing
      for (let q = 0; q < (det > 1 ? 2 : 1); q++) {
        const tilt = q ? 1.1 : 0.35 + (r() - 0.5) * 0.4, sx = -sa * Math.cos(tilt) * w, sy = Math.sin(tilt) * w, sz = ca * Math.cos(tilt) * w;
        const base = m.n, pts = [];
        for (let k = 0; k <= 2; k++) { const f = k / 2; pts.push([x + ca * L * f, ty - droop * f * f + L * 0.08 * f, z + sa * L * f]); }
        for (let k = 0; k <= 2; k++) for (const sg of [-1, 1]) {
          const p = pts[k], nn = nrm([ca * (0.4 + k * 0.4) + sx * sg * 0.3, 0.9, sa * (0.4 + k * 0.4) + sz * sg * 0.3]);
          m.bone = k * 30;
          m.vt(p[0] + sx * sg, p[1] + sy * sg, p[2] + sz * sg, nn[0], nn[1], nn[2], c[0] + (c[2] - c[0]) * k / 2, sg < 0 ? c[3] : c[1], 0.45 + 0.27 * k);
        }
        for (let k = 0; k < 2; k++) { const b = base + k * 2; m.idx.push(b, b + 2, b + 3, b, b + 3, b + 1); }
      }
    }
  }
  m.bone = 0;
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
  return m;
}

// One column of a frozen fall: a bulging, dripping pipe of ice.
export function iceFall(m, x, y, z, R, H, seed, o = {}) {
  const seg = o.seg || 10, rows = o.rows || 14, base = m.n, P = [], tip = o.tip ?? 0.25;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, yy = v * H;
    const bulge = 0.75 + 0.6 * noise(seed * 3.1, yy * 0.45) + 0.25 * noise(seed, yy * 1.7);
    const prof = (1 + 0.3 * Math.max(0, 1 - yy / 2)) * (v > 1 - tip ? Math.sqrt(Math.max(0.02, (1 - v) / tip)) : 1);
    const ox = (noise(seed, yy * 0.2) - 0.5) * R, oz = (noise(seed + 9, yy * 0.2) - 0.5) * R;
    for (let i = 0; i <= seg; i++) {
      const a = (i % seg) / seg * Math.PI * 2, ca = Math.cos(a), sa = -Math.sin(a);
      const k = R * bulge * prof * (0.85 + 0.3 * noise(ca * 1.5 + seed, sa * 1.5 + yy * 0.3));
      P.push([x + ox + ca * k, y + yy, z + oz + sa * k]);
    }
  }
  const at = (i, j) => P[Math.max(0, Math.min(rows, j)) * (seg + 1) + ((i + seg) % seg)];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const p = at(i, j), A = at(i - 1, j), B = at(i + 1, j), C = at(i, j - 1), D = at(i, j + 1);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [D[0] - C[0], D[1] - C[1], D[2] - C[2]];
    const n = nrm([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    if (o.col) m.col = o.col(p[0], p[1], p[2]);
    m.v(p[0], p[1], p[2], n[0], n[1], n[2], o.ao ? o.ao(p[0], p[1], p[2]) : 1);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; m.idx.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
  return m;
}
