// Uniforms and noise shared by every shader.
import * as THREE from './three.js';

export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBake: { value: 1 }, uGlow: { value: 1 }, uWet: { value: 0 },
  uRim: { value: new THREE.Vector4(0.5, 0.6, 0.8, 0.3) }, uFill: { value: new THREE.Vector3(0.05, 0.05, 0.05) },
  uWin: { value: 1 },
};

export const NOISE = `
uniform sampler2D uNoise; uniform float uTime;
float nz(vec2 p){ return texture2D(uNoise, p*0.0625).r; }
float nz2(vec2 p){ return texture2D(uNoise, p*0.0625).g; }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
`;

export function makeNoise() {
  const S = 256, data = new Uint8Array(S * S * 4);
  let s = 1234567; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (cells, oct) => {
    const out = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const c = cells << o, g = Float32Array.from({ length: c * c }, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const fx = x / S * c, fy = y / S * c, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[iy * c + ix], b = g[iy * c + (ix + 1) % c], cc = g[((iy + 1) % c) * c + ix], d = g[((iy + 1) % c) * c + (ix + 1) % c];
        out[y * S + x] += amp * ((a + (b - a) * u) * (1 - v) + (cc + (d - cc) * u) * v);
      }
      tot += amp; amp *= 0.5;
    }
    let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return out.map(v => (v - lo) / (hi - lo));
  };
  const A = layer(8, 5), B = layer(16, 4), C = layer(4, 3);
  for (let i = 0; i < S * S; i++) { data[i * 4] = A[i] * 255; data[i * 4 + 1] = B[i] * 255; data[i * 4 + 2] = C[i] * 255; data[i * 4 + 3] = r() * 255; }
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  U.uNoise.value = t; return t;
}

export const LITE = { on: false, amb: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, sun: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3(0, 1, 0) } };
