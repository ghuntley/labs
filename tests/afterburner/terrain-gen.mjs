// Offline terrain authoring: base shapes + droplet hydraulic erosion.
// Usage: node tests/afterburner/terrain-gen.mjs <outDir> islands canyon alpine volcanic
// Copy the .bin files to games/afterburner/assets/. PATHS must match js/gfx/envs.js.
import fs from 'node:fs';
import zlib from 'node:zlib';

export const WX = 8192, WZ = 16384;
export const NX = 512, NZ = 1024; // 16 m / cell
const CELL = WX / NX;

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// periodic gradient noise; period in x = px, z = pz
function makeNoise(seed) {
  const r = mulberry(seed);
  const T = 4096, gx = new Float32Array(T), gz = new Float32Array(T), val = new Float32Array(T);
  for (let i = 0; i < T; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gz[i] = Math.sin(a); val[i] = r(); }
  const hs = (i, j, px, pz) => { i = ((i % px) + px) % px; j = ((j % pz) + pz) % pz; let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return (h ^ h >>> 16) & (T - 1); };
  // u,v in [0,1) over the domain; f = cells across X
  function n(u, v, f) {
    const px = f, pz = f * 2, x = u * px, y = v * pz;
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const a = hs(i, j, px, pz), b = hs(i + 1, j, px, pz), c = hs(i, j + 1, px, pz), d = hs(i + 1, j + 1, px, pz);
    const A = gx[a] * fx + gz[a] * fy, B = gx[b] * (fx - 1) + gz[b] * fy, C = gx[c] * fx + gz[c] * (fy - 1), D = gx[d] * (fx - 1) + gz[d] * (fy - 1);
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return ((A + (B - A) * sx) * (1 - sy) + (C + (D - C) * sx) * sy) * 1.4;
  }
  function fbm(u, v, f, o = 5, g = 0.5) { let s = 0, a = 1, t = 0; for (let k = 0; k < o; k++) { s += a * n(u + k * 0.137, v + k * 0.291, f); t += a; a *= g; f *= 2; } return s / t; }
  function ridge(u, v, f, o = 6, g = 0.5) { let s = 0, a = 1, t = 0, w = 1; for (let k = 0; k < o; k++) { let q = 1 - Math.min(1, Math.abs(n(u + k * 0.137, v + k * 0.291, f))); q *= q; s += q * a * w; t += a; w = Math.min(1, q * 1.6); a *= g; f *= 2; } return s / t; }
  function worley(u, v, f) {
    const px = f, pz = f * 2, x = u * px, y = v * pz, i = Math.floor(x), j = Math.floor(y);
    let d1 = 9, d2 = 9, id = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const h = hs(i + a, j + b, px, pz), h2 = (h * 7 + 13) & (T - 1);
      const d = Math.hypot(i + a + val[h] - x, j + b + val[h2] - y);
      if (d < d1) { d2 = d1; d1 = d; id = val[(h + 99) & (T - 1)]; } else if (d < d2) d2 = d;
    }
    return [d1, d2, id];
  }
  return { n, fbm, ridge, worley, r };
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smax = (a, b, k) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return mix(b, a, h) + k * h * (1 - h); };

export const pathX = (path, s) => path.reduce((x, [k, a, ph]) => x + a * Math.sin(s / WZ * Math.PI * 2 * k + ph), 0);

const I = (i, j) => (((j % NZ) + NZ) % NZ) * NX + (((i % NX) + NX) % NX);

function field(fn) {
  const H = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const u = (i + 0.5) / NX, v = (j + 0.5) / NZ;
    H[j * NX + i] = fn(u, v, (u - 0.5) * WX, (1 - v) * WZ);
  }
  return H;
}

function blur(H, r = 1, it = 1) {
  let a = H, b = new Float32Array(H.length);
  for (let k = 0; k < it; k++) {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let d = -r; d <= r; d++) s += a[I(i + d, j)]; b[j * NX + i] = s / (2 * r + 1); }
    const c = new Float32Array(H.length);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let d = -r; d <= r; d++) s += b[I(i, j + d)]; c[j * NX + i] = s / (2 * r + 1); }
    a = c;
  }
  return a;
}

// Droplet erosion on a fully wrapped grid. Heights in metres; simulated in cell units.
function erode(Hm, { drops = 600000, life = 64, inertia = 0.1, cap = 4, erodeK = 0.3, depK = 0.3, evap = 0.02, grav = 4, R = 3, minH = -20, seed = 1, scale = 1, maxE = 0.5 } = {}) {
  const r = mulberry(seed);
  const k = scale / CELL;
  const H = Float32Array.from(Hm, h => h * k);
  const flow = new Float32Array(H.length);
  const BX = [], BY = [], BW = []; let ws = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d <= R) { BX.push(i); BY.push(j); BW.push(1 - d / (R + 0.5)); ws += 1 - d / (R + 0.5); } }
  for (let i = 0; i < BW.length; i++) BW[i] /= ws;
  const nb = BW.length, MX = NX - 1, MZ = NZ - 1;
  const lim = minH * k;
  for (let n = 0; n < drops; n++) {
    let x = r() * NX + NX * 4, y = r() * NZ + NZ * 4;
    if (H[((y | 0) & MZ) * NX + ((x | 0) & MX)] < lim) continue;
    let dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
    for (let l = 0; l < life; l++) {
      const fx = Math.floor(x), fy = Math.floor(y), u = x - fx, v = y - fy;
      const ix = fx & MX, iy = fy & MZ, ix1 = (ix + 1) & MX, r0 = iy * NX, r1 = ((iy + 1) & MZ) * NX;
      const a = H[r0 + ix], b = H[r0 + ix1], c = H[r1 + ix], d = H[r1 + ix1];
      const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u;
      const h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      const L = Math.sqrt(dx * dx + dy * dy); if (L < 1e-7) break;
      dx /= L; dy /= L; x += dx; y += dy;
      flow[r0 + ix] += w;
      const ex = Math.floor(x), ey = Math.floor(y), u2 = x - ex, v2 = y - ey;
      const jx = ex & MX, jx1 = (jx + 1) & MX, q0 = (ey & MZ) * NX, q1 = ((ey + 1) & MZ) * NX;
      const h2 = (H[q0 + jx] * (1 - u2) + H[q0 + jx1] * u2) * (1 - v2) + (H[q1 + jx] * (1 - u2) + H[q1 + jx1] * u2) * v2;
      const dh = h2 - h;
      const c1 = Math.max(-dh * sp * w * cap, 0.01);
      if (sed > c1 || dh > 0) {
        const e = dh > 0 ? Math.min(dh, sed) : (sed - c1) * depK; sed -= e;
        H[r0 + ix] += e * (1 - u) * (1 - v); H[r0 + ix1] += e * u * (1 - v); H[r1 + ix] += e * (1 - u) * v; H[r1 + ix1] += e * u * v;
      } else {
        const e = Math.min((c1 - sed) * erodeK, -dh, maxE);
        for (let q = 0; q < nb; q++) H[((iy + BY[q]) & MZ) * NX + ((ix + BX[q]) & MX)] -= e * BW[q];
        sed += e;
      }
      sp = Math.min(6, Math.sqrt(Math.max(0, sp * sp - dh * grav))); w *= 1 - evap;
      if (h2 < lim - 1) break;
    }
  }
  for (let i = 0; i < H.length; i++) Hm[i] = H[i] / k;
  return flow;
}
const erodeWrapped = erode;

function thermal(H, iters, talus, k = 0.25) {
  const t = talus * CELL;
  for (let it = 0; it < iters; it++) for (let j = 0; j < NZ; j++) for (let i = 1; i < NX - 1; i++) {
    const o = j * NX + i;
    for (const p of [o + 1, ((j + 1) % NZ) * NX + i]) {
      const d = H[o] - H[p];
      if (d > t) { const m = (d - t) * k; H[o] -= m; H[p] += m; } else if (d < -t) { const m = (-d - t) * k; H[o] += m; H[p] -= m; }
    }
  }
}

// ---------- biomes ----------
export const PATHS = {
  islands: [[1, 450, 0.4], [2, 240, 1.9], [3, 80, 0.7]],
  canyon: [[2, 380, 0.3], [3, 260, 2.0], [5, 90, 1.1]],
  alpine: [[1, 500, 1.0], [2, 330, 0.2], [4, 100, 2.5]],
  volcanic: [[1, 450, 2.0], [2, 280, 0.9], [3, 90, 0.1]],
};

// Multi-resolution erosion: coarse pass carves the main drainage.
function erodeMulti(H, o) {
  // coarse via running on a downsampled copy is complex with fixed NX; emulate with two scales
  const f1 = erode(H, { ...o, R: 5, life: 120, drops: o.drops * 0.35, inertia: 0.3, scale: (o.scale || 1) * 0.5, maxE: 1.0, depK: 0.1 });
  const f2 = erode(H, { ...o, R: 2, life: 50, drops: o.drops * 0.65, seed: (o.seed || 1) + 1, depK: 0.15 });
  for (let i = 0; i < f1.length; i++) f1[i] = f1[i] * 2 + f2[i];
  return f1;
}
const each = fn => { for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const u = (i + .5) / NX, v = (j + .5) / NZ; fn(j * NX + i, u, v, (u - .5) * WX, (1 - v) * WZ); } };
const wrapS = d => d - Math.round(d / WZ) * WZ;

const biomes = {
  islands() {
    const N = makeNoise(11), N2 = makeNoise(12), N3 = makeNoise(13), P = PATHS.islands;
    const r = mulberry(8);
    // [s, side, gap from lane to shore, radius, height, elongation]
    const spec = [
      [1500, 1, 330, 800, 420, 1.6], [3300, -1, 300, 650, 360, 1.4], [5200, 1, 420, 1100, 620, 1.3], [7000, -1, 320, 900, 520, 1.6],
      [9000, 1, 300, 550, 300, 1.3], [10600, -1, 380, 1100, 600, 1.4], [12500, 1, 330, 850, 460, 1.7], [14400, -1, 320, 750, 400, 1.4], [15700, 1, 700, 700, 350, 1],
      [2600, -1, 1900, 1200, 700, 1.2], [8600, 1, 1800, 1300, 750, 1.4], [13200, -1, 2000, 1100, 650, 1],
      [600, -1, 260, 160, 90, 1.5], [4300, -1, 280, 200, 120, 1.3], [6200, 1, 250, 150, 70, 1.8], [8100, 1, 300, 220, 130, 1.2], [9800, -1, 260, 170, 100, 1.5], [11600, 1, 270, 180, 90, 1.6], [13600, -1, 280, 200, 110, 1.3],
    ];
    const isl = spec.map(([s, side, gap, rad, h, el]) => ({ s, side, gap, rad, h, el }));
    const M = new Float32Array(NX * NZ);
    const H = field((u, v, x, s) => {
      const wu = N.fbm(u, v, 6, 5), wv = N2.fbm(u, v, 6, 5), wf = N3.fbm(u, v, 20, 3);
      const px = pathX(P, s), rel = x - px;
      let m = -3, hh = 0;
      for (const I of isl) {
        const ds = wrapS(s - I.s); if (Math.abs(ds) > I.rad * I.el * 2.5 + 600) continue;
        const k = Math.min(1, I.rad / 600);
        // measured from the lane so shores follow its bends
        const cx = I.side * (I.gap + I.rad);
        const dx = rel - cx + (wu * 500 + wf * 120) * k * (0.4 + 0.6 * k), dz = (ds + wv * 500 * k) / I.el;
        const q = 1 - Math.hypot(dx, dz) / I.rad;
        m = smax(m, q * I.rad / 800, 0.1);
        if (q > -0.1) hh = smax(hh, Math.pow(clamp(q * 1.1 + 0.02), 0.85) * I.h, 40 * k + 1);
      }
      const c = Math.abs(rel);
      const keep = ss(140, 260, c);
      m = mix(Math.min(m, -0.4), m, keep); hh *= keep;
      M[Math.floor(v * NZ) * NX + Math.floor(u * NX)] = m;
      const rg = N3.ridge(u + wu * 0.03, v + wv * 0.015, 8, 6, 0.5);
      const rg2 = N.ridge(u + wv * 0.02, v, 18, 4, 0.5);
      const lump = N2.fbm(u, v, 10, 4);
      let h = hh * (0.45 + 0.95 * rg + lump * 0.5) * (0.8 + 0.45 * rg2);
      h = 1.5 + ss(0, 0.1, m) * 5 + h * ss(0.0, 0.12, m);
      return m < 0 ? 1.5 + m * 40 : h;
    });
    const flow = erodeMulti(H, { drops: 1400000, minH: 4, seed: 3, cap: 5, maxE: 0.5 });
    each((o, u, v, x, s) => {
      const m = M[o];
      const n1 = N2.fbm(u, v, 12, 4), n2 = N3.fbm(u, v, 40, 3);
      if (m < 0.03) {
        const e = Math.max(0, -m) + n1 * 0.1;
        const shelfW = 0.2 + n1 * 0.25;
        let bed = -1.0 - 9 * ss(0, shelfW, e) - n2 * 4 * ss(0, 0.1, e);
        bed += 5 * ss(0.07, 0, Math.abs(e - shelfW * 0.85)) * ss(-0.1, 0.2, n1 + 0.1);
        bed -= 80 * ss(shelfW, shelfW + 0.4, e);
        bed = Math.max(bed, -100);
        H[o] = m < 0 ? Math.min(bed, -0.6) : Math.min(H[o], mix(-0.6, H[o], ss(0, 0.03, m)));
      }
      const patch = N.fbm(u, v, 7, 4);
      if (H[o] < -12) H[o] = mix(H[o], Math.max(H[o], -10 + n2 * 10), ss(0.2, 0.36, patch));
    });
    return { H, flow };
  },

  canyon() {
    const N = makeNoise(21), N2 = makeNoise(22), N3 = makeNoise(23), N4 = makeNoise(24), P = PATHS.canyon;
    const ph = (s, k, o = 0) => Math.sin(s / WZ * Math.PI * 2 * k + o);
    const riverX = s => pathX(P, s) + 45 * ph(s, 7, 0.5) + 15 * ph(s, 13);
    // Each formation: [setback m, run m, rise m, cliff fraction]
    const F = [[0, 110, 60, 0], [90, 70, 200, 1], [170, 120, 50, 0], [300, 60, 160, 1], [380, 220, 60, 0], [680, 90, 260, 1], [800, 500, 120, 0], [1400, 100, 220, 1]];
    const H = field((u, v, x, s) => {
      const px = pathX(P, s), c = Math.abs(x - px), sd = x > px ? 0 : 1.7;
      const w1 = N.fbm(u, v, 5, 5), w2 = N2.fbm(u, v, 5, 5);
      const half = 120 + 50 * (0.5 + 0.5 * ph(s, 3, 1 + sd)) + 25 * ph(s, 7, 2 + sd * 2);
      // buttresses and alcoves
      const butt = N3.fbm(u + w1 * 0.04, v + w2 * 0.02, 12, 5) * 330 + (N4.ridge(u, v, 20, 3) - 0.4) * 120;
      const trib = (1 - ss(0.01, 0.09, Math.abs(N2.fbm(u + w1 * 0.06 + 0.3, v + w2 * 0.03, 4, 4)))) ;
      const trib2 = (1 - ss(0.0, 0.05, Math.abs(N4.fbm(u + w2 * 0.05, v + 0.2, 9, 3))));
      let d = c - half - (butt + 60) * 0.55 - trib * 600 * ss(3000, 300, c) - trib2 * 160;
      const big = N.fbm(u + 0.5, v, 3, 3);
      let h = 0;
      for (let i = 0; i < F.length; i++) {
        let [o, run, rise, cliff] = F[i];
        const j = i < 2 ? 0 : (i % 2 ? w1 : w2) * (120 + i * 90) + (i > 3 ? big * 900 : 0);
        const t = clamp((d - o - j) / run);
        const amp = i === 1 ? 0.55 + 0.9 * clamp(0.5 + N4.fbm(u, v, 3, 2) * 1.6) : 1;
        h += rise * amp * (cliff ? mix(t, ss(0, 1, t), 0.5) : t);
      }
      // mesas standing in the wider basins
      const [d1, d2, id] = N3.worley(u + w1 * 0.03, v + w2 * 0.015, 9);
      if (id > 0.5) {
        const m = (0.30 - d1) * 900 + butt * 0.3;
        const mesa = (260 + 300 * id) * (0.25 * ss(-120, 0, m) + 0.75 * ss(0, 90, m));
        h = Math.max(h, mesa * ss(260, 420, c));
      }
      h += N.fbm(u, v, 24, 4) * 30 * ss(20, 200, h);
      return h * ss(115, 200, c);
    });
    const f1 = erode(H, { drops: 500000, seed: 4, minH: 5, R: 2, depK: 0.1, erodeK: 0.2, life: 40, maxE: 0.25 });
    each((o, u, v, x, s) => {
      // fine ledges
      const off = N.fbm(u, v, 3, 2) * 40 + 200, st = 38, t = (H[o] + off) / st, i = Math.floor(t), f = t - i;
      const led = (i + mix(f, ss(0.35, 0.75, f), 0.6)) * st - off;
      const wall = Math.max(0, mix(H[o], led, 0.7 * ss(30, 80, H[o])));
      const dr = Math.abs(x - riverX(s)) + N3.fbm(u, v, 40, 2) * 12;
      const floor = 4 + N.fbm(u, v, 30, 3) * 5 + 8 * ss(60, 220, dr) + Math.max(0, N2.fbm(u, v, 14, 3)) * 24 * ss(80, 200, dr);
      H[o] = mix(-6, floor + wall, ss(18, 75, dr));
    });
    return { H, flow: f1 };
  },

  alpine() {
    const N = makeNoise(31), N2 = makeNoise(32), N3 = makeNoise(33), P = PATHS.alpine;
    const r = mulberry(4);
    // major summits framing the fjord
    const peaks = [];
    for (let k = 0; k < 14; k++) {
      const s = k / 14 * WZ + r() * 500, side = k % 2 ? 1 : -1, off = 1500 + r() * 1300;
      peaks.push({ s, x: pathX(P, s) + side * off, h: 1300 + r() * 900 + (off - 1500) * 0.4, rad: 1500 + r() * 700 });
    }
    const H = field((u, v, x, s) => {
      const w1 = N.fbm(u, v, 3, 4), w2 = N2.fbm(u, v, 3, 4);
      const c = Math.abs(x - pathX(P, s));
      const wid = 480 + 170 * Math.sin(s / WZ * Math.PI * 4 + 2) + 80 * Math.sin(s / WZ * Math.PI * 10);
      const cw = c + w1 * 380 + N3.fbm(u, v, 16, 3) * 100 - wid;
      let env = 0;
      for (const K of peaks) {
        const d = Math.hypot(x - K.x + w1 * 500, wrapS(s - K.s) + w2 * 500) / K.rad;
        if (d < 1.5) env = smax(env, K.h * Math.pow(Math.max(0, 1 - d / 1.5), 1.6), 150);
      }
      const rg = N.ridge(u + w1 * 0.05, v + w2 * 0.025, 4, 8, 0.5);
      const far = ss(300, 3000, cw);
      let m = 260 * ss(0, 900, cw) + env * 0.85 + far * 450;
      m *= 0.55 + 0.9 * rg;
      const wall = ss(-60, 1500, cw);
      const tr = ss(0.02, 0.2, Math.abs(N3.fbm(u + w1 * .05, v + w2 * .05, 3, 3)));
      m *= mix(mix(0.35, 1, tr), 1, ss(1200, 3000, c));
      // buttresses and benches break the long fjord wall into separate masses
      const bt = N2.ridge(u + w2 * 0.04, v + w1 * 0.02, 9, 6, 0.55);
      const wl = clamp(wall + (bt - 0.45) * 0.9 * Math.sin(wall * Math.PI));
      let h = Math.pow(wl, 0.95) * m;
      const bench = N.fbm(u, v, 5, 3) * 160 + 400, st = 170, t = (h + bench) / st, ti = Math.floor(t), tf = t - ti;
      h = mix(h, (ti + mix(tf, ss(0.3, 0.8, tf), 0.75)) * st - bench, 0.55 * ss(50, 300, h) * clamp(0.6 + w2 * 2));
      h += -80 + ss(-260, 60, cw) * 100 + N3.fbm(u, v, 20, 4) * 30 * ss(-200, 100, cw);
      return h;
    });
    const flow = erodeMulti(H, { drops: 700000, seed: 8, minH: 0, cap: 3, scale: 0.6, erodeK: 0.22 });
    thermal(H, 2, 2.2);
    each((o, u, v, x, s) => {
      const c = Math.abs(x - pathX(P, s));
      H[o] = mix(Math.min(H[o], -40 + c * 0.1), H[o], ss(160, 400, c));
    });
    return { H, flow };
  },

  volcanic() {
    const N = makeNoise(41), N2 = makeNoise(42), N3 = makeNoise(43), P = PATHS.volcanic;
    const r = mulberry(77);
    const spec = [[2600, 1, 2000, 1500, 1150], [6400, -1, 1800, 1300, 950], [10200, 1, 2400, 1900, 1500], [14000, -1, 1900, 1400, 1100], [4400, -1, 3000, 1300, 800], [12300, 1, 1500, 800, 480], [700, -1, 1500, 800, 450], [8200, 1, 1400, 750, 430]];
    const cones = spec.map(([s, side, off, rad, h]) => ({ s, x: pathX(P, s) + side * off, rad, h, ph: r() * 6 }));
    const src = [];
    const H = field((u, v, x, s) => {
      const w1 = N.fbm(u, v, 4, 4), w2 = N2.fbm(u, v, 4, 4);
      const c = Math.abs(x - pathX(P, s));
      const cw = c + w1 * 450 - 420;
      const side = ss(-200, 900, cw);
      const base = N2.fbm(u + w1 * .05, v, 4, 5);
      const landv = side * (0.75 + base * 1.2) - 0.25;
      const rg = N3.ridge(u + w1 * .03, v + w2 * .015, 8, 7);
      let h = landv < 0 ? landv * 200 - 5 : landv * 300 * (0.4 + rg) + ss(0, 0.15, landv) * 30;
      for (const C of cones) {
        const ds = wrapS(s - C.s); if (Math.abs(ds) > C.rad * 1.6) continue;
        const dx = x - C.x + w1 * 260, dz = ds + w2 * 260;
        const d = Math.hypot(dx, dz) / C.rad;
        if (d > 1.4) continue;
        const prof = q => Math.pow(Math.max(0, 1 - q / 1.3), 2.1) * C.h * 1.3;
        const cr = 0.11;
        let cn = d < cr ? prof(cr) - (1 - (d / cr) ** 2) * C.h * 0.13 : prof(d) * (0.8 + 0.4 * mix(0.5, rg, ss(cr, cr * 3, d)));
        if (d < cr) cn = prof(cr) - (1 - (d / cr) ** 2) * C.h * 0.13;
        h = smax(h, cn - 30 + Math.max(h, 0) * 0.3, 80);
      }
      return h;
    });
    const flow = erodeMulti(H, { drops: 1000000, seed: 9, minH: 0, cap: 4 });
    each((o, u, v, x, s) => { const c = Math.abs(x - pathX(P, s)); H[o] = mix(Math.min(H[o], -25), H[o], ss(170, 450, c)); });
    // lava follows steepest descent from crater notches
    const lava = new Float32Array(NX * NZ);
    const Hs = blur(H, 2);
    const toI = x => Math.round((x / WX + 0.5) * NX), toJ = s => Math.round((1 - s / WZ) * NZ);
    const splat = (x, y, rad, val) => { const R = Math.ceil(rad); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const w = val * ss(rad, rad * 0.3, Math.hypot(a, b)); const o = I(Math.round(x) + a, Math.round(y) + b); if (w > lava[o]) lava[o] = w; } };
    for (const C of cones) {
      // find crater centre: actual warped centre is offset; search the local max region
      let ci = toI(C.x), cj = toJ(C.s);
      const u = ci / NX, v = (((cj % NZ) + NZ) % NZ) / NZ;
      // warped coords: dx = x - C.x + w1*260 => centre where x = C.x - w1*260
      let cx = C.x, cs = C.s;
      for (let k = 0; k < 4; k++) { const uu = cx / WX + 0.5, vv = 1 - cs / WZ; cx = C.x - N.fbm(uu, vv, 4, 4) * 260; cs = C.s - N2.fbm(uu, vv, 4, 4) * 260; }
      ci = toI(cx); cj = toJ(cs);
      const crR = C.rad * 0.11 / CELL;
      splat(ci, cj, crR * 0.95, 1);
      const nF = C.h > 700 ? 5 : 2;
      for (let f = 0; f < nF; f++) {
        const toward = C.x > pathX(P, C.s) ? Math.PI : 0;
        const ang = toward + (f - (nF - 1) / 2) * 0.6 + (r() - 0.5) * 0.4;
        let x = ci + Math.cos(ang) * crR * 1.5, y = cj + Math.sin(ang) * crR * 1.5, dx = Math.cos(ang), dy = Math.sin(ang);
        const L = (C.rad / CELL) * (0.6 + r() * 0.8);
        for (let k = 0; k < L; k++) {
          const gx = Hs[I(Math.round(x) + 2, Math.round(y))] - Hs[I(Math.round(x) - 2, Math.round(y))];
          const gy = Hs[I(Math.round(x), Math.round(y) + 2)] - Hs[I(Math.round(x), Math.round(y) - 2)];
          const gl = Math.hypot(gx, gy) || 1;
          dx = dx * 0.85 - gx / gl * 0.15 + (r() - .5) * 0.08; dy = dy * 0.85 - gy / gl * 0.15 + (r() - .5) * 0.08;
          const l = Math.hypot(dx, dy); dx /= l; dy /= l; x += dx; y += dy;
          if (H[I(Math.round(x), Math.round(y))] < 2) break;
          const t = k / L;
          splat(x, y, 1.6 + t * 2.2 + (C.h > 700 ? 0.6 : 0), 1 - t * t * 0.7);
        }
      }
    }
    return { H, flow, mask: lava };
  },
};

function encode(name, { H, flow, mask }) {
  // 16 m cells -> store. Quantize to STEP metres.
  let lo = Infinity, hi = -Infinity; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  lo = Math.max(lo, -120);
  const STEP = 0.5;
  const n = NX * NZ, q = new Int32Array(n);
  for (let i = 0; i < n; i++) q[i] = Math.round((Math.max(H[i], lo) - lo) / STEP);
  // planar predictor delta, zigzag, two byte planes
  const out = Buffer.alloc(n * 2);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const o = j * NX + i;
    const a = i ? q[o - 1] : j ? q[o - NX] : 0, b = j ? q[o - NX] : a, c = i && j ? q[o - NX - 1] : b;
    const pr = Math.min(Math.max(a, b), Math.max(Math.min(a, b), a + b - c)); // MED
    const d = q[o] - pr, z = d >= 0 ? d * 2 : -d * 2 - 1;
    out[o] = z & 255; out[n + o] = z >> 8;
  }
  // mask at half res
  const mw = NX / 2, mh = NZ / 2, M = Buffer.alloc(mw * mh);
  const fb = blur(flow, 1);
  const sorted = Array.from(fb).filter((_, i) => i % 97 == 0 && H[i] > 20).sort((a, b) => a - b); const FL = Math.log2(1 + sorted[Math.floor(sorted.length * 0.6)]);
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
    let s = 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const o = (j * 2 + b) * NX + i * 2 + a; s += mask ? mask[o] : clamp((Math.log2(1 + fb[o]) - FL) / 4); }
    M[j * mw + i] = Math.round(clamp(s / 4) * 15) * 17;
  }
  const head = Buffer.alloc(16); head.write('TRN1'); head.writeUInt16LE(NX, 4); head.writeUInt16LE(NZ, 6); head.writeFloatLE(lo, 8); head.writeFloatLE(STEP, 12);
  const raw = Buffer.concat([head, out, M]);
  const z = zlib.deflateSync(raw, { level: 9, memLevel: 9 });
  fs.writeFileSync(`${OUT}/${name}.bin`, z);
  console.log(name, 'range', lo | 0, hi | 0, 'bytes', z.length);
  // preview
  const img = Buffer.alloc(n * 3);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const o = j * NX + i, gx = (H[I(i + 1, j)] - H[I(i - 1, j)]) / (2 * CELL), gy = (H[I(i, j + 1)] - H[I(i, j - 1)]) / (2 * CELL);
    const l = Math.hypot(gx, gy, 1), sh = clamp((-gx * 0.6 - gy * 0.4 + 0.6) / l / 0.94 * 1.0 + 0.1);
    let c = H[o] <= 0 ? [30 + 60 * clamp(1 + H[o] / 40), 80 + 100 * clamp(1 + H[o] / 40), 140 + 60 * clamp(1 + H[o] / 40)] : [255 * sh, 240 * sh, 225 * sh];
    const m = M[(j >> 1) * mw + (i >> 1)] / 255;
    if (mask) c = [mix(c[0], 255, m), mix(c[1], 80, m), mix(c[2], 0, m)]; else if (H[o] > 0) c[2] = mix(c[2], 255, m * 0.5);
    img[o * 3] = c[0]; img[o * 3 + 1] = c[1]; img[o * 3 + 2] = c[2];
  }
  fs.writeFileSync(`${OUT}/${name}.ppm`, Buffer.concat([Buffer.from(`P6 ${NX} ${NZ} 255\n`), img]));
}

const OUT = process.argv[2];
if (!OUT) throw new Error('usage: terrain-gen.mjs <outDir> <biome...>');
for (const name of process.argv.slice(3)) { const t = Date.now(); encode(name, biomes[name]()); console.log(name, Date.now() - t, 'ms'); }
