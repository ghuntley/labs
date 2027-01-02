// Tileable noise shared by all shaders. R broad fbm, G finer fbm, B cells, A white noise.
import * as THREE from '../vendor/three.module.min.js';
import { random } from '../engine/math.js';

export function makeNoise(N = 256) {
  const r = random(1234), data = new Uint8Array(N * N * 4);
  const lattice = n => Float32Array.from({ length: n * n }, r);
  const fbm = (base, oct) => {
    const out = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const n = base << o, L = lattice(n);
      for (let y = 0; y < N; y++) {
        const fy = y / N * n, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = (iy % n) * n, y1 = ((iy + 1) % n) * n;
        for (let x = 0; x < N; x++) {
          const fx = x / N * n, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x0 = ix % n, x1 = (ix + 1) % n;
          const a = L[y0 + x0] + (L[y0 + x1] - L[y0 + x0]) * sx, b = L[y1 + x0] + (L[y1 + x1] - L[y1 + x0]) * sx;
          out[y * N + x] += (a + (b - a) * sy) * amp;
        }
      }
      tot += amp; amp *= 0.5;
    }
    let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return out.map(v => (v - lo) / (hi - lo));
  };
  const A = fbm(4, 5), B = fbm(8, 4);
  const C = 12, pts = Float32Array.from({ length: C * C * 2 }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / N * C, fy = y / N * C, ix = Math.floor(fx), iy = Math.floor(fy); let d1 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, k = (((cy + C) % C) * C + (cx + C) % C) * 2;
      const d = Math.hypot(cx + pts[k] - fx, cy + pts[k + 1] - fy); if (d < d1) d1 = d;
    }
    const i = y * N + x;
    data[i * 4] = A[i] * 255; data[i * 4 + 1] = B[i] * 255; data[i * 4 + 2] = Math.min(255, d1 * 255); data[i * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
