// Pieces shared by the vistas.
import * as THREE from '../vendor/three.js';
import { rng } from '../core/util.js';

export const NOISE = /* glsl */`
uniform sampler2D tN;
float vh1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float vh2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 vn3(vec2 p){ return texture2D(tN, p).rgb; }
mat2 vrot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;
export const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// A tiling noise made on the spot, for when the scanned set is absent.
export function ownNoise(n = 128) {
  const r = rng(77), d = new Uint8Array(n * n * 4);
  for (let c = 0; c < 3; c++) {
    const acc = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let f = c === 2 ? 16 : 4; f <= 64; f *= 2) {
      const g = Array.from({ length: f * f }, r);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = i / n * f, y = j / n * f, x0 = Math.floor(x), y0 = Math.floor(y); let u = x - x0, v = y - y0; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const at = (a, b) => g[(b % f) * f + (a % f)];
        acc[j * n + i] += amp * ((at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v);
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < n * n; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((acc[i] / tot - 0.5) * 2.2 + 0.5) * 255));
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// Smooth value noise on the CPU, for shaping land.
export function noise2(seed = 1) {
  const r = rng(seed), g = Float32Array.from({ length: 256 * 256 }, r);
  const at = (i, j) => g[((j & 255) << 8) | (i & 255)];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += n(x, y) * a; t += a; x = x * 2.03 + 17; y = y * 2.03 + 31; a *= 0.5; } return s / t; };
}

export function toGeometry(m, extra) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
  if (extra) g.setAttribute(extra, new THREE.Float32BufferAttribute(m.k, 4));
  g.setIndex(m.i); return g;
}

// A polar grid. f(r01, angle) -> [r, y, ...extra4]
export function polar(nr, na, f, extra) {
  const pos = [], ex = [], idx = [];
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
    const a = i / na * Math.PI * 2, q = f(j / nr, a);
    pos.push(Math.sin(a) * q[0], q[1], Math.cos(a) * q[0]); if (extra) ex.push(q[2] || 0, q[3] || 0, q[4] || 0, q[5] || 0);
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (extra) g.setAttribute(extra, new THREE.Float32BufferAttribute(ex, 4));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Whoever measures a vista to fit it should measure its nominal size, whatever sea or sky hangs around it.
export function pinBounds(root, half, lo = 0, hi = 1) {
  let first = true; root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(m => {
    if (!m.isMesh || !m.geometry) return;
    const g = m.geometry, box = new THREE.Box3();
    if (first) { box.set(new THREE.Vector3(-half, lo, -half), new THREE.Vector3(half, hi, half)); box.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld).invert()); first = false; }
    g.boundingBox = box; g.computeBoundingBox = () => { g.boundingBox = box; };
    m.frustumCulled = false;
  });
}

export const U = v => ({ value: v });
export const C = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
export const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
export const V4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });

// Tileable ripples: rg slope, b height, a broader cloud. Built from sums of waves so that slopes stay smooth.
export function rippleTexture(n = 256) {
  const r = rng(5), h = new Float32Array(n * n), c = new Float32Array(n * n);
  const W = Array.from({ length: 18 }, (_, i) => { const f = 2 + i * 0.9, a = r() * 6.283; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f) || 1, r() * 6.283, 1 / Math.pow(f, 1.1)]; });
  const nz = noise2(3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n * 6.2832, v = j / n * 6.2832; let s = 0;
    for (const [a, b, p, k] of W) s += Math.sin(a * u + b * v + p) * k;
    h[j * n + i] = s;
    // tileable cloud by blending four shifted copies
    const x = i / n, y = j / n, f = (px, py) => nz(px * 6 + 20, py * 6 + 20, 5);
    c[j * n + i] = (f(x, y) * (1 - x) + f(x - 1, y) * x) * (1 - y) + (f(x, y - 1) * (1 - x) + f(x - 1, y - 1) * x) * y;
  }
  const norm = A => { let lo = 1e9, hi = -1e9; for (const v of A) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < A.length; i++) A[i] = (A[i] - lo) / (hi - lo); };
  norm(h); norm(c);
  const d = new Uint8Array(n * n * 4), at = (i, j) => h[((j + n) % n) * n + ((i + n) % n)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4, gx = (at(i + 1, j) - at(i - 1, j)) * n / 40, gy = (at(i, j + 1) - at(i, j - 1)) * n / 40;
    d[k] = Math.max(0, Math.min(255, 128 + gx * 127)); d[k + 1] = Math.max(0, Math.min(255, 128 + gy * 127)); d[k + 2] = h[j * n + i] * 255; d[k + 3] = c[j * n + i] * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
