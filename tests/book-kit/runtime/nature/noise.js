// Tileable noise textures generated on the CPU, shared by sky, terrain and water.
import * as THREE from '../three.js';
import { rng, clamp, dataTex } from './util.js';

function perm(seed) {
  const r = rng(seed), P = new Uint8Array(1024), a = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < 1024; i++) P[i] = a[i & 255];
  return { P, r };
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (x, p) => ((x % p) + p) % p & 255;

// Tileable 2D gradient noise with integer periods px, py.
export function perlin2(seed) {
  const { P, r } = perm(seed), G = new Float32Array(512);
  for (let i = 0; i < 256; i++) { const t = r() * 6.2832; G[i * 2] = Math.cos(t); G[i * 2 + 1] = Math.sin(t); }
  return (x, y, px, py = px) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), v = fade(yf);
    const x0 = P[wrap(xi, px)], x1 = P[wrap(xi + 1, px)], y0 = wrap(yi, py), y1 = wrap(yi + 1, py);
    let k = P[x0 + y0] * 2; const a = G[k] * xf + G[k + 1] * yf;
    k = P[x1 + y0] * 2; const b = G[k] * (xf - 1) + G[k + 1] * yf;
    k = P[x0 + y1] * 2; const c = G[k] * xf + G[k + 1] * (yf - 1);
    k = P[x1 + y1] * 2; const d = G[k] * (xf - 1) + G[k + 1] * (yf - 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}

export function fbmField(n, period, oct, seed, gain = 0.5, mode = 0, periodY = period) {
  const N = perlin2(seed), f = new Float32Array(n * n);
  for (let o = 0, amp = 1, px = period, py = periodY; o < oct && Math.max(px, py) <= n; o++, amp *= gain, px *= 2, py *= 2) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = N(x / n * px + o * 0.37, y / n * py + o * 0.71, px, py) * 1.4;
      if (mode === 1) v = 1 - Math.abs(v) * 2; else if (mode === 2) v = Math.abs(v) * 2 - 0.5;
      f[y * n + x] += v * amp;
    }
  }
  return f;
}

export function worleyField(n, cells, seed) {
  const r = rng(seed), pts = new Float32Array(cells * cells * 2).map(() => r()), f = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = x / n * cells, fy = y / n * cells, cx = Math.floor(fx), cy = Math.floor(fy); let d = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((((cy + j + cells) % cells) * cells) + ((cx + i + cells) % cells)) * 2;
      const dx = cx + i + pts[k] - fx, dy = cy + j + pts[k + 1] - fy, e = dx * dx + dy * dy; if (e < d) d = e;
    }
    f[y * n + x] = Math.sqrt(d);
  }
  return f;
}

// Rank-normalise to a uniform 0..1 distribution.
export function equalize(f) {
  const idx = Uint32Array.from({ length: f.length }, (_, i) => i).sort((a, b) => f[a] - f[b]), o = new Float32Array(f.length);
  for (let i = 0; i < idx.length; i++) o[idx[i]] = i / (idx.length - 1);
  return o;
}
export function stretch(f) { let a = Infinity, b = -Infinity; for (const v of f) { if (v < a) a = v; if (v > b) b = v; } return f.map(v => (v - a) / (b - a || 1)); }

const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const pack4 = chans => { const n = chans[0].length, o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) o[i * 4 + c] = clamp(chans[c][i]) * 255 + 0.5; return o; };
const shared = t => { t.userData.shared = true; return t; };

// r: broad fbm, g: medium fbm, b: fine fbm, a: cellular. All uniform 0..1.
export function macroNoise() {
  return memo('macro', () => {
    const n = 256, w = worleyField(n, 12, 5), w2 = fbmField(n, 8, 3, 6);
    return shared(dataTex(pack4([equalize(fbmField(n, 4, 5, 11)), equalize(fbmField(n, 8, 4, 12)), equalize(fbmField(n, 16, 4, 13, 0.6)), equalize(w.map((v, i) => v + w2[i] * 0.5))]), n, n, { repeat: true, mips: true }));
  });
}

// Cloud weather: r coverage field, g cloud type, b detail, a cirrus streaks.
export function weatherField(seed = 1) {
  return memo('weather' + seed, () => {
    const n = 256, s = seed * 17;
    const a = fbmField(n, 4, 6, s + 1, 0.5), w = worleyField(n, 14, s + 2), w2 = worleyField(n, 26, s + 3), w3 = worleyField(n, 8, s + 11);
    const cov = equalize(a.map((v, i) => v * 1.0 - w[i] * 0.7 - w2[i] * 0.35 - w3[i] * 0.4));
    const typ = equalize(fbmField(n, 3, 3, s + 4));
    const det = equalize(fbmField(n, 12, 4, s + 5, 0.6));
    const N = perlin2(s + 6), W = fbmField(n, 3, 4, s + 7), W2 = fbmField(n, 3, 4, s + 9), cir = new Float32Array(n * n), env = equalize(fbmField(n, 3, 5, s + 8));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, u = x / n + W2[i] * 0.06, v = y / n + W[i] * 0.08; let acc = 0, amp = 1;
      for (let o = 0; o < 5; o++) { const px = 3 << o, py = Math.min(128, 8 << o); acc += N(u * px + o * 3.1, v * py, px, py) * amp; amp *= 0.6; }
      cir[i] = acc;
    }
    const c = equalize(cir).map((v, i) => clamp(v * 0.6 + env[i] * 0.6 - 0.15));
    return { n, cov, typ, det, cir: c, tex: shared(dataTex(pack4([cov, typ, det, c]), n, n, { repeat: true, mips: true })) };
  });
}

// ------------------------------------------------------------------ 3D cloud noise
function worley3(n, cells, seed, out, amp) {
  const r = rng(seed), pts = new Float32Array(cells * cells * 3).map(() => r()), s = cells / n;
  const W = v => (v + cells) % cells;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x + 0.5) * s, fy = (y + 0.5) * s, fz = (z + 0.5) * s, cx = fx | 0, cy = fy | 0, cz = fz | 0; let d = 9;
    for (let k = -1; k <= 1; k++) { const zk = W(cz + k) * cells; for (let j = -1; j <= 1; j++) { const yj = (zk + W(cy + j)) * cells; for (let i = -1; i <= 1; i++) {
      const q = (yj + W(cx + i)) * 3, dx = cx + i + pts[q] - fx, dy = cy + j + pts[q + 1] - fy, dz = cz + k + pts[q + 2] - fz, e = dx * dx + dy * dy + dz * dz; if (e < d) d = e;
    } } }
    out[(z * n + y) * n + x] += (1 - Math.min(1, Math.sqrt(d))) * amp;
  }
  return out;
}
function perlin3(n, p0, oct, seed) {
  const { P } = perm(seed), out = new Float32Array(n * n * n);
  const g = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  for (let o = 0, p = p0, amp = 1; o < oct && p <= n / 2; o++, p *= 2, amp *= 0.5) {
    const s = p / n;
    for (let z = 0; z < n; z++) { const fz = z * s, zi = fz | 0, tz = fz - zi, w = fade(tz), z0 = zi % p, z1 = (zi + 1) % p;
      for (let y = 0; y < n; y++) { const fy = y * s, yi = fy | 0, ty = fy - yi, v = fade(ty), y0 = yi % p, y1 = (yi + 1) % p;
        for (let x = 0; x < n; x++) { const fx = x * s, xi = fx | 0, tx = fx - xi, u = fade(tx), A = P[xi % p], B = P[(xi + 1) % p];
          const AA = P[A + y0], AB = P[A + y1], BA = P[B + y0], BB = P[B + y1];
          const l0 = g(P[AA + z0], tx, ty, tz), l1 = g(P[BA + z0], tx - 1, ty, tz), l2 = g(P[AB + z0], tx, ty - 1, tz), l3 = g(P[BB + z0], tx - 1, ty - 1, tz);
          const m0 = g(P[AA + z1], tx, ty, tz - 1), m1 = g(P[BA + z1], tx - 1, ty, tz - 1), m2 = g(P[AB + z1], tx, ty - 1, tz - 1), m3 = g(P[BB + z1], tx - 1, ty - 1, tz - 1);
          const a = (l0 + (l1 - l0) * u) * (1 - v) + (l2 + (l3 - l2) * u) * v, b = (m0 + (m1 - m0) * u) * (1 - v) + (m2 + (m3 - m2) * u) * v;
          out[(z * n + y) * n + x] += (a + (b - a) * w) * amp;
        } } }
  }
  return out;
}

// r: Perlin-Worley base shape, g b a: Worley fbm at rising frequency.
export function cloudNoise(n = 64) {
  return memo('cloud' + n, () => {
    const N = n * n * n, wf = (c, s) => { const o = new Float32Array(N); [0.625, 0.25, 0.125].forEach((a, i) => { if ((c << i) <= n / 2) worley3(n, c << i, s + i, o, a); }); return o; };
    const per = stretch(perlin3(n, 4, 4, 3)), w1 = wf(4, 10), w2 = wf(8, 20), w3 = wf(n / 4, 30);
    const pw = equalize(per.map((v, i) => w1[i] + v * (1 - w1[i]) * 0.8 + v * 0.3));
    const t = new THREE.Data3DTexture(pack4([pw, stretch(w1), stretch(w2), stretch(w3)]), n, n, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return shared(t);
  });
}
