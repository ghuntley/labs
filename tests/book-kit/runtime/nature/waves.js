// Wave spectra and tileable wave textures. No renderer access.
import { rng, clamp, D2R } from './util.js';
import { fbmField, equalize, pack4 } from './noise.js';

const G = 9.81;

// Significant wave height (m) and peak wavelength (m) of a fully developed sea.
export const seaState = (windMps, fetch = 1) => {
  const U = Math.max(0.5, windMps);
  return { heightM: 0.0246 * U * U * fetch, lengthM: (2 * Math.PI * G) / ((0.855 * G) / U) ** 2 * Math.sqrt(fetch) };
};

// Draws `n` Gerstner components from a JONSWAP spectrum.
// Returns [{ dx, dz, k, amp, omega, phase, steep }].
export function spectrum({ windMps = 6, windDeg = 0, waveM, lengthM, n = 12, chop = 1, spread = 1, seed = 1, fetch = 1 } = {}) {
  const sea = seaState(windMps, fetch), H = waveM ?? sea.heightM;
  const Lp = clamp(lengthM ?? (waveM !== undefined ? Math.max(1.5, 22 * Math.sqrt(Math.max(waveM, 0.01)) * (0.6 + 0.4 * Math.min(1.5, waveM))) : sea.lengthM), 0.8, 220);
  const r = rng(seed * 31 + 7), out = [];
  if (H <= 1e-4 || n <= 0) return out;
  const wp = Math.sqrt(G * 2 * Math.PI / Lp), w0 = windDeg * D2R;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.2 : i / (n - 1);
    const w = wp * (0.8 * 4.2 ** t) * (0.96 + r() * 0.08), q = w / wp;
    const sig = q <= 1 ? 0.07 : 0.09, peak = 3.3 ** Math.exp(-((q - 1) ** 2) / (2 * sig * sig));
    // energy in this band of the log-spaced sampling
    const S = q ** -5 * Math.exp(-1.25 * q ** -4) * peak * q;
    const a = Math.sqrt(S + 0.004 / q);
    const ang = w0 + (r() + r() - 1) * (0.5 + 1.1 * t) * spread;
    const k = w * w / G;
    out.push({ dx: Math.sin(ang), dz: Math.cos(ang), k, amp: a, omega: w, phase: r() * 6.2832, steep: 0 });
    energy += a * a;
  }
  // significant height is four standard deviations; variance of a sine is a^2/2
  const s = (H / 4) / Math.sqrt(energy / 2);
  let sum = 0;
  for (const c of out) { c.amp *= s; sum += c.k * c.amp; }
  const Q = Math.min(1.2, 0.9 / Math.max(sum, 1e-4)) * chop;
  for (const c of out) c.steep = Q;
  return out;
}

// Displacement of the surface point resting at (x, z).
export function displace(W, x, z, t, scale = 1, out = [0, 0, 0]) {
  let ox = 0, oy = 0, oz = 0;
  for (let i = 0; i < W.length; i++) {
    const c = W[i], th = c.k * (c.dx * x + c.dz * z) - c.omega * t + c.phase, a = c.amp * scale, co = Math.cos(th) * a * c.steep;
    ox += c.dx * co; oz += c.dz * co; oy += a * Math.sin(th);
  }
  out[0] = ox; out[1] = oy; out[2] = oz; return out;
}

const _d = [0, 0, 0];
// Height of the displaced surface above (x, z).
export function waveHeight(W, x, z, t, scale = 1) {
  if (!W.length || scale <= 0) return 0;
  let px = x, pz = z;
  for (let i = 0; i < 3; i++) { displace(W, px, pz, t, scale, _d); px = x - _d[0]; pz = z - _d[2]; }
  return displace(W, px, pz, t, scale, _d)[1];
}
export function waveNormal(W, x, z, t, scale = 1, out = [0, 1, 0]) {
  let nx = 0, ny = 1, nz = 0;
  for (const c of W) {
    const th = c.k * (c.dx * x + c.dz * z) - c.omega * t + c.phase, wa = c.k * c.amp * scale, co = Math.cos(th) * wa;
    nx -= c.dx * co; nz -= c.dz * co; ny -= c.steep * wa * Math.sin(th);
  }
  const l = Math.hypot(nx, ny, nz); out[0] = nx / l; out[1] = ny / l; out[2] = nz / l; return out;
}

// ------------------------------------------------------------------ FFT
function fft(re, im, n, off, stride, inv) {
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { const a = off + i * stride, b = off + j * stride; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < h; j++) {
        const a = off + (i + j) * stride, b = a + h * stride;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
export function ifft2(re, im, n) { for (let i = 0; i < n; i++) fft(re, im, n, i * n, 1, true); for (let i = 0; i < n; i++) fft(re, im, n, i, n, true); }

// Tileable detail waves travelling along +x. Channels: slope x, slope z, height, foam pattern.
export function waveTexture(n = 256, seed = 3) {
  const r = rng(seed), re = new Float32Array(n * n), im = new Float32Array(n * n);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const kx = i < n / 2 ? i : i - n, kz = j < n / 2 ? j : j - n, k = Math.hypot(kx, kz);
    if (k < 3 || k > n / 3) continue;
    const c = kx / k, dir = 0.15 + 0.85 * Math.max(0, c) ** 2 + 0.1 * Math.max(0, -c);
    // slope spectrum falls slowly so fine ripples survive
    const amp = Math.sqrt(dir * (1 - Math.exp(-((k / 5) ** 2)))) / k ** 1.75;
    re[j * n + i] = gauss() * amp; im[j * n + i] = gauss() * amp;
  }
  ifft2(re, im, n);
  let sd = 0; for (const v of re) sd += v * v; sd = Math.sqrt(sd / re.length) || 1;
  const h = re.map(v => v / sd), sx = new Float32Array(n * n), sz = new Float32Array(n * n);
  // sharpen crests
  for (let i = 0; i < h.length; i++) h[i] = h[i] > 0 ? h[i] * (1 + 0.25 * h[i]) : h[i] * 0.85;
  let ss = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    sx[k] = (h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n]) / 2; sz[k] = (h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]) / 2; ss += sx[k] ** 2 + sz[k] ** 2;
  }
  const g = 0.22 / Math.sqrt(ss / h.length);   // stored slope: value = 0.5 + slope / 2, rms 0.22
  const foam = foamField(n, seed + 5);
  return pack4([sx.map(v => 0.5 + v * g * 0.5), sz.map(v => 0.5 + v * g * 0.5), h.map(v => clamp(0.5 + v * 0.2)), foam]);
}

// Lacy foam: bright along the walls between bubbles of several sizes, uniform 0..1.
export function foamField(n, seed) {
  const r = rng(seed), f = new Float32Array(n * n), wx = fbmField(n, 6, 3, seed + 1), wz = fbmField(n, 6, 3, seed + 2);
  for (const [cells, amp] of [[8, 0.5], [18, 0.4], [40, 0.3]]) {
    if (cells * 4 > n) continue;
    const pts = Float32Array.from({ length: cells * cells * 2 }, () => r());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, fx = (x / n + wx[i] * 0.05) * cells + cells, fz = (y / n + wz[i] * 0.05) * cells + cells, cx = Math.floor(fx), cz = Math.floor(fz);
      let d1 = 9, d2 = 9;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = (((cz + b) % cells) * cells + ((cx + a) % cells)) * 2, dx = cx + a + pts[q] - fx, dz = cz + b + pts[q + 1] - fz, d = Math.sqrt(dx * dx + dz * dz);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      f[i] += amp * Math.exp(-(d2 - d1) * 5);
    }
  }
  const m = fbmField(n, 5, 5, seed + 9, 0.6);
  return equalize(f.map((v, i) => v + m[i] * 0.35));
}

// Chamfer distance (in cells) from land (depth <= 0) over a square grid.
export function shoreDistance(depth, n) {
  const d = new Float32Array(n * n); for (let i = 0; i < d.length; i++) d[i] = depth[i] <= 0 ? 0 : 1e6;
  const D = Math.SQRT2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let v = d[k]; if (!v) continue;
    if (i > 0) v = Math.min(v, d[k - 1] + 1);
    if (j > 0) { v = Math.min(v, d[k - n] + 1); if (i > 0) v = Math.min(v, d[k - n - 1] + D); if (i < n - 1) v = Math.min(v, d[k - n + 1] + D); }
    d[k] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let v = d[k]; if (!v) continue;
    if (i < n - 1) v = Math.min(v, d[k + 1] + 1);
    if (j < n - 1) { v = Math.min(v, d[k + n] + 1); if (i < n - 1) v = Math.min(v, d[k + n + 1] + D); if (i > 0) v = Math.min(v, d[k + n - 1] + D); }
    d[k] = v;
  }
  return d;
}
