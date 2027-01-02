// Shared noise and small procedural maps for the architecture kit. Library surfaces come from the renderer.
import * as THREE from '../../../../vendor/three.js';

// ---------------------------------------------------------------- noise
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function lattice(n, seed) { const r = rng(seed), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
const L = 64, LAT = lattice(L, 7);
// Tileable value noise; u, v in 0..1, fx, fy integer frequencies.
function vn(u, v, fx, fy = fx, o = 0) {
  const x = u * fx, y = v * fy, xi = Math.floor(x), yi = Math.floor(y); let tx = x - xi, ty = y - yi;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const x0 = ((xi % fx) + fx) % fx + o, x1 = ((xi + 1) % fx + fx) % fx + o, y0 = ((yi % fy) + fy) % fy + o * 3, y1 = ((yi + 1) % fy + fy) % fy + o * 3;
  const g = (a, b) => LAT[((a * 7 + b * 13) & 63) * L + ((a + b * 31) & 63)];
  const a = g(x0, y0), b = g(x1, y0), c = g(x0, y1), d = g(x1, y1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
export function fbm(u, v, f = 4, oct = 4, fy = f, o = 0) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { s += vn(u, v, f, fy, o + i) * a; t += a; a *= 0.5; f *= 2; fy *= 2; } return s / t; }

const maps = new Map();
// A tileable data texture. fn(u, v) -> [r, g, b, a] in 0..1.
export function dataTex(key, N, fn, o = {}) {
  if (maps.has(key)) return maps.get(key);
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = fn(x / N, y / N), i = (y * N + x) * 4; for (let j = 0; j < 4; j++) d[i + j] = Math.max(0, Math.min(255, (c[j] ?? 1) * 255)); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.metres) t.repeat.set(1 / o.metres, 1 / o.metres);
  t.needsUpdate = true; maps.set(key, t); return t;
}
// Soft mottling for roughness of painted odds and ends.
export const grime = () => dataTex('grime', 128, (u, v) => { const n = 0.72 + fbm(u, v, 4, 4) * 0.4; return [n, n, n]; }, { metres: 1.2 });

// Normal map from a height function fn(u, v) -> 0..1.
export function normalTex(key, N, fn, k = 2, o = {}) {
  if (maps.has(key)) return maps.get(key);
  const H = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = fn(x / N, y / N);
  return dataTex(key, N, (u, v) => {
    const x = Math.round(u * N), y = Math.round(v * N), at = (i, j) => H[((j + N) % N) * N + ((i + N) % N)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1);
    return [-dx / l * 0.5 + 0.5, -dy / l * 0.5 + 0.5, 1 / l * 0.5 + 0.5];
  }, o);
}
export { rng };

// Unbounded 2D noise for terrain.
const P2 = lattice(256, 31);
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let tx = x - xi, ty = y - yi; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
  const a = xi & 255, b = (xi + 1) & 255, c = (yi & 255) << 8, d = ((yi + 1) & 255) << 8;
  const p = P2[c + a] + (P2[c + b] - P2[c + a]) * tx, q = P2[d + a] + (P2[d + b] - P2[d + a]) * tx; return p + (q - p) * ty;
}
export function fbm2(x, y, oct = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { s += noise2(x, y) * a; t += a; a *= 0.5; const nx = x * 1.6 - y * 1.2 + 17.3; y = x * 1.2 + y * 1.6 + 9.1; x = nx; } return s / t; }
export function ridged(x, y, oct = 5) { let s = 0, a = 0.5, t = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise2(x, y) * 2 - 1); n *= n; s += n * a * w; w = Math.min(1, n * 1.6); t += a; a *= 0.5; const nx = x * 1.6 - y * 1.2 + 31.7; y = x * 1.2 + y * 1.6 + 5.3; x = nx; } return s / t; }
