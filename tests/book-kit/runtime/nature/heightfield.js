// Heightfields: decoding terrain packs, sampling, runtime shapes and analysis. No renderer access.
import { clamp, lerp, smooth, makeNoise, rng } from './util.js';

// A regular grid. Sample (i, j) sits at (x0 + i*cell, z0 + j*cell).
export class Field {
  constructor(nx, nz, cell, x0, z0, data) {
    this.nx = nx; this.nz = nz; this.cell = cell; this.x0 = x0; this.z0 = z0;
    this.data = data || new Float32Array(nx * nz);
    this.x1 = x0 + (nx - 1) * cell; this.z1 = z0 + (nz - 1) * cell;
  }
  get bounds() { return [this.x0, this.z0, this.x1, this.z1]; }
  inside(x, z) { return x >= this.x0 && x <= this.x1 && z >= this.z0 && z <= this.z1; }
  edge(x, z) { return Math.min(x - this.x0, z - this.z0, this.x1 - x, this.z1 - z); }
  at(x, z) {
    const nx = this.nx, nz = this.nz, d = this.data;
    let fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    fx = fx < 0 ? 0 : fx > nx - 1 ? nx - 1 : fx; fz = fz < 0 ? 0 : fz > nz - 1 ? nz - 1 : fz;
    let i = fx | 0, j = fz | 0; if (i > nx - 2) i = nx - 2; if (j > nz - 2) j = nz - 2;
    const u = fx - i, v = fz - j, k = j * nx + i;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + nx] * (1 - u) + d[k + nx + 1] * u) * v;
  }
  // Catmull-Rom, for smooth magnification of coarse fields.
  cubic(x, z) {
    const nx = this.nx, nz = this.nz, d = this.data;
    const fx = clamp((x - this.x0) / this.cell, 0, nx - 1), fz = clamp((z - this.z0) / this.cell, 0, nz - 1);
    const i = Math.min(nx - 2, fx | 0), j = Math.min(nz - 2, fz | 0), u = fx - i, v = fz - j;
    const w = t => [t * (-0.5 + t * (1 - 0.5 * t)), 1 + t * t * (-2.5 + 1.5 * t), t * (0.5 + t * (2 - 1.5 * t)), t * t * (-0.5 + 0.5 * t)];
    const wu = w(u), wv = w(v); let s = 0;
    for (let b = 0; b < 4; b++) {
      const r = clamp(j + b - 1, 0, nz - 1) * nx;
      for (let a = 0; a < 4; a++) s += d[r + clamp(i + a - 1, 0, nx - 1)] * wu[a] * wv[b];
    }
    return s;
  }
  range() { let a = Infinity, b = -Infinity; for (const v of this.data) { if (v < a) a = v; if (v > b) b = v; } return [a, b]; }
  fill(f) { for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.data[j * this.nx + i] = f(this.x0 + i * this.cell, this.z0 + j * this.cell); return this; }
  static cover(b, n, f) { const size = Math.max(b[2] - b[0], b[3] - b[1]), cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2; const F = new Field(n, n, size / (n - 1), cx - size / 2, cz - size / 2); return f ? F.fill(f) : F; }
}

export function decodeTerrain(pack, offset = [0, 0, 0]) {
  const m = pack.meta, n = m.nx * m.nz, src = pack.arrays.height, q = new Uint16Array(n);
  if (m.enc === 'grad16') {
    const W = m.nx;
    for (let j = 0, k = 0; j < m.nz; j++) for (let i = 0; i < W; i++, k++) {
      const z = src[k] | (src[n + k] << 8), d = (z >>> 1) ^ -(z & 1);
      const p = i && j ? q[k - 1] + q[k - W] - q[k - W - 1] : i ? q[k - 1] : j ? q[k - W] : 0;
      q[k] = p + d;
    }
  } else q.set(src);
  const s = (m.maxM - m.minM) / 65535, data = new Float32Array(n);
  for (let k = 0; k < n; k++) data[k] = m.minM + q[k] * s + (offset[1] || 0);
  const c = m.center || [0, 0], cell = m.sizeM[0] / (m.nx - 1);
  const F = new Field(m.nx, m.nz, cell, c[0] - m.sizeM[0] / 2 + (offset[0] || 0), c[1] - m.sizeM[1] / 2 + (offset[2] || 0), data);
  F.meta = m;
  if (pack.arrays.masks) { const r = m.maskRes || Math.round(Math.sqrt(pack.arrays.masks.length / 4)); F.masks = { res: r, data: pack.arrays.masks }; }
  if (pack.arrays.cover) F.cover = { res: m.maskRes || Math.round(Math.sqrt(pack.arrays.cover.length / 4)), data: pack.arrays.cover, x0: F.x0, z0: F.z0, x1: F.x1, z1: F.z1 };
  return F;
}

// Land cover baked into a pack: channel 0 forest, 1 rock, 2 alt, 3 scree.
export function coverAt(F, ch, x, z) { return maskAt(F, ch, x, z, F.cover); }

// channel 0 flow, 1 moisture, 2 sediment, 3 ao
export function maskAt(F, ch, x, z, src = F.masks) {
  const { res, data } = src;
  const fx = clamp((x - F.x0) / (F.x1 - F.x0) * res - 0.5, 0, res - 1.001), fz = clamp((z - F.z0) / (F.z1 - F.z0) * res - 0.5, 0, res - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * res + i) * 4 + ch, r = res * 4;
  return ((data[k] * (1 - u) + data[k + 4] * u) * (1 - v) + (data[k + r] * (1 - u) + data[k + r + 4] * u) * v) / 255;
}

// ------------------------------------------------------------------ runtime shapes
export const RELIEF = { flat: 0, plains: 0.012, hills: 0.05, mountains: 0.14, alpine: 0.18, valley: 0.12, canyon: 0.08, mesa: 0.07, badlands: 0.06, dunes: 0.02, craters: 0.04, coast: 0.08, island: 0.12, fjord: 0.16, glacier: 0.15 };

// Returns (x, z) => y for a shape of characteristic size S and relief R, centred on the origin.
export function shapeFn(shape = 'hills', { size = 1000, relief, seed = 1 } = {}) {
  const N = makeNoise(seed), R = relief ?? (RELIEF[shape] ?? 0.05) * size, S = size;
  const wx = (x, z, f, a) => x + N.fbm(x * f, z * f, 3) * a, wz = (x, z, f, a) => z + N.fbm(x * f + 31.7, z * f - 11.3, 3) * a;
  const hills = (x, z) => (N.fbm(x * 2.5 / S, z * 2.5 / S, 5) * 0.9 + 0.4) * R;
  const mount = (x, z, k = 1) => { const f = 2 / S, a = wx(x, z, f, S * 0.1), b = wz(x, z, f, S * 0.1); const m = N.ridge(a * 1.6 / S, b * 1.6 / S, 6); return (m * m * 1.6 * k + 0.25 * (N.fbm(a / S * 1.2, b / S * 1.2, 3) + 0.4)) * R; };
  const steps = (t, n = 5) => { const u = clamp(t) * n, i = Math.floor(u), f = u - i; return (i + 0.3 * smooth(0, 0.6, f) + 0.7 * smooth(0.6, 0.75, f)) / n; };
  const axis = z => N.fbm(z * 1.5 / S, 3.3, 3) * S * 0.15;
  switch (shape) {
    case 'flat': return () => 0;
    case 'plains': return (x, z) => N.fbm(x * 3 / S, z * 3 / S, 5) * R;
    case 'hills': return (x, z) => hills(wx(x, z, 2 / S, S * 0.1), wz(x, z, 2 / S, S * 0.1));
    case 'mountains': return (x, z) => mount(x, z);
    case 'alpine': return (x, z) => mount(x, z, 1.3);
    case 'valley': case 'glacier': return (x, z) => { const d = Math.abs(wx(x, z, 4 / S, S * 0.05) - axis(z)) / S; return smooth(0.06, 0.3, d) * (R * 0.3 + mount(x, z) * 0.8) + N.fbm(x * 12 / S, z * 12 / S, 3) * R * 0.01; };
    case 'fjord': return (x, z) => { const d = Math.abs(wx(x, z, 4 / S, S * 0.05) - axis(z)) / S; return -40 * (1 - smooth(0.04, 0.08, d)) + smooth(0.06, 0.2, d) * (R * 0.35 + mount(x, z) * 0.7); };
    case 'canyon': return (x, z) => { const d = Math.abs(wx(x, z, 6 / S, S * 0.05) - axis(z)) / S + N.fbm(x * 8 / S, z * 8 / S, 4) * 0.05; return steps((d - 0.05) / 0.12) * R + N.fbm(x * 16 / S, z * 16 / S, 3) * R * 0.015; };
    case 'mesa': return (x, z) => steps((N.fbm(wx(x, z, 4 / S, S * 0.08) * 3 / S, z * 3 / S, 5) - 0.05) * 5, 4) * R;
    case 'badlands': return (x, z) => { const t = clamp(N.fbm(x * 5 / S, z * 5 / S, 5) + 0.5 + (N.ridge(x * 12 / S, z * 12 / S, 4) - 0.4) * 0.4); return lerp(t, steps(t, 10), 0.4) * R; };
    case 'dunes': return (x, z) => { const u = (wx(x, z, 3 / S, S * 0.15) * 0.9 + z * 0.4) / S * 9, t = u - Math.floor(u); return (t < 0.75 ? (t / 0.75) ** 1.7 : 1 - (t - 0.75) / 0.25) * R * (0.5 + 0.6 * N(x * 2 / S, z * 2 / S)); };
    case 'craters': {
      const r = rng(seed), C = Array.from({ length: 40 }, () => [(r() - 0.5) * S, (r() - 0.5) * S, S * 0.2 * (0.05 + 0.95 * r() ** 3)]);
      return (x, z) => { let h = N.fbm(x * 3 / S, z * 3 / S, 5) * R * 0.5; for (const [cx, cz, cr] of C) { const d = Math.hypot(x - cx, z - cz) / cr; if (d > 3) continue; h += (d < 1 ? -Math.min(0.75, 1 - d * d) : 0) * cr * 0.25 + (d < 1 ? d ** 4 : d ** -3) * cr * 0.06; } return h; };
    }
    case 'coast': return (x, z) => { const d = wz(x, z, 3 / S, S * 0.1) / S; return d < 0 ? Math.max(-40, d * S * 0.06) : Math.min(d * S * 0.08, R * 0.2) + smooth(0.02, 0.3, d) * (hills(x, z) * 0.6 + mount(x, z) * 0.5); };
    case 'island': return (x, z) => { const d = Math.hypot(wx(x, z, 3 / S, S * 0.1), z) / (S * 0.36); return Math.max(-40, (1 - d) * R * 0.15 + smooth(1, 0.3, d) * mount(x, z)); };
    default: return (x, z) => hills(x, z);
  }
}

// ------------------------------------------------------------------ analysis
export function boxBlur(a, n, r, m = n) {
  if (r < 1) return a.slice();
  const t = new Float32Array(a.length), o = new Float32Array(a.length), w = 1 / (2 * r + 1);
  for (let j = 0; j < m; j++) { let s = 0; const row = j * n; for (let i = -r; i <= r; i++) s += a[row + clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { t[row + i] = s * w; s += a[row + Math.min(n - 1, i + r + 1)] - a[row + Math.max(0, i - r)]; } }
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[clamp(j, 0, m - 1) * n + i]; for (let j = 0; j < m; j++) { o[j * n + i] = s * w; s += t[Math.min(m - 1, j + r + 1) * n + i] - t[Math.max(0, j - r) * n + i]; } }
  return o;
}

// Derives flow, moisture, sediment and occlusion for a square field that has none.
export function analyse(F) {
  const n = F.nx, h = F.data, N = n * n, c = F.cell;
  const order = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => h[b] - h[a]);
  const acc = new Float32Array(N).fill(1);
  for (let q = 0; q < N; q++) {
    const k = order[q], i = k % n, j = (k / n) | 0; let tot = 0; const ws = [];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue;
      const d = h[k] - h[b * n + a]; if (d > 0) { const w = (d / (di && dj ? 1.414 : 1)) ** 2; ws.push(b * n + a, w); tot += w; }
    }
    for (let w = 0; w < ws.length; w += 2) acc[ws[w]] += acc[k] * ws[w + 1] / tot;
  }
  const flow = new Float32Array(N), L = Math.log(N * 0.02);
  for (let k = 0; k < N; k++) flow[k] = clamp(Math.log(acc[k]) / L);
  const broad = boxBlur(boxBlur(h, n, Math.max(1, n >> 4)), n, Math.max(1, n >> 4)), fb = boxBlur(flow, n, Math.max(1, n >> 7));
  let sd = 0; for (let k = 0; k < N; k++) sd += (h[k] - broad[k]) ** 2; sd = Math.sqrt(sd / N) + 1e-3;
  const out = new Uint8Array(N * 4), rad = Math.max(8, n / 10 | 0);
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785 + 0.3), Math.sin(i * 0.785 + 0.3)]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let vis = 0;
    for (const [dx, dz] of dirs) {
      let mx = 0;
      for (let s = 1; s < rad; s *= 1.6) { const a = Math.round(i + dx * s), b = Math.round(j + dz * s); if (a < 0 || b < 0 || a >= n || b >= n) break; const t = (h[b * n + a] - h[k]) / (s * c); if (t > mx) mx = t; }
      vis += 1 - mx / Math.sqrt(1 + mx * mx);
    }
    const rel = (h[k] - broad[k]) / sd;
    out[k * 4] = flow[k] * 255; out[k * 4 + 1] = clamp(0.45 + fb[k] * 0.9 - rel * 0.2) * 255;
    out[k * 4 + 2] = clamp(smooth(0.45, 0.8, flow[k]) + smooth(0.5, 2, -rel) * 0.3) * 255; out[k * 4 + 3] = clamp(vis / 8) * 255;
  }
  F.masks = { res: n, data: out };
  return F;
}

// Height of the shadow ceiling over each sample of a square grid: a point is lit when y > ceiling.
// `outer(x, z)` optionally supplies heights beyond the grid.
export function shadowCeiling(h, n, cell, x0, z0, sun, out = new Float32Array(n * n), outer = null, reach = 0) {
  const lh = Math.hypot(sun[0], sun[2]);
  if (lh < 1e-4) { out.set(h); return out; }
  const dx = sun[0] / lh, dz = sun[2] / lh, rise = Math.max(0.01, sun[1] / lh);
  // sweep from the sun side, one cell per step along the major axis
  const major = Math.abs(dx) > Math.abs(dz), sg = major ? Math.sign(dx) : Math.sign(dz);
  const step = major ? dz / Math.abs(dx) : dx / Math.abs(dz), len = Math.hypot(1, step) * cell, drop = rise * len;
  const idx = (a, b) => (major ? b * n + a : a * n + b);
  for (let s = 0; s < n; s++) {
    const a = sg > 0 ? n - 1 - s : s, pa = a + sg;
    for (let b = 0; b < n; b++) {
      const k = idx(a, b); let c = -1e9;
      const fb = b + step, b0 = Math.floor(fb), t = fb - b0;
      if (s > 0 && b0 >= 0 && b0 < n - 1) c = lerp(out[idx(pa, b0)], out[idx(pa, b0 + 1)], t) - drop;
      else if (outer && reach > 0) {
        const x = x0 + (major ? a : b) * cell, z = z0 + (major ? b : a) * cell;
        for (let d = cell * 2, st = Math.max(cell * 2, reach / 200); d < reach; d += st, st *= 1.04) { const v = outer(x + dx * d, z + dz * d) - d * rise; if (v > c) c = v; }
      }
      out[k] = Math.max(h[k], c);
    }
  }
  return out;
}
