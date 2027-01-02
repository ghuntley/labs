// A coarse map of the city seen from above: the light that lamps and shop windows lay on the
// ground (rgb) and how open each spot is to the sky (a). It carries the glow of the streets
// far beyond the few lamps the renderer keeps live.
import * as THREE from '../vendor/three.js';
import { footprint } from './streetplan.js';

export const LM_RANGE = 4; // stored value 1 means this much light

export class LightMap {
  constructor(bounds, res = 256) {
    const pad = 30, w = bounds[2] - bounds[0] + pad * 2, d = bounds[3] - bounds[1] + pad * 2, size = Math.max(w, d, 60);
    this.n = res; this.size = size; this.x0 = (bounds[0] + bounds[2]) / 2 - size / 2; this.z0 = (bounds[1] + bounds[3]) / 2 - size / 2; this.cell = size / res;
    this.acc = new Float32Array(res * res * 3); this.occ = new Float32Array(res * res);
    this.data = new Uint8Array(res * res * 4);
    this.tex = new THREE.DataTexture(this.data, res, res, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.uniforms = { tCityMap: { value: this.tex }, uCityMap: { value: new THREE.Vector4(this.x0, this.z0, 1 / size, 1) } };
    for (let i = 0; i < res * res; i++) this.data[i * 4 + 3] = 255;
    this.tex.needsUpdate = true;
  }
  clear() { this.acc.fill(0); this.occ.fill(0); }
  splat(x, z, radius, c, k) {
    const n = this.n, cs = this.cell, fx = (x - this.x0) / cs, fz = (z - this.z0) / cs, r = radius / cs;
    const cr = ((c >> 16) & 255) / 255 * k, cg = ((c >> 8) & 255) / 255 * k, cb = (c & 255) / 255 * k;
    for (let j = Math.max(0, Math.floor(fz - r)); j <= Math.min(n - 1, Math.ceil(fz + r)); j++) for (let i = Math.max(0, Math.floor(fx - r)); i <= Math.min(n - 1, Math.ceil(fx + r)); i++) {
      const d2 = ((i + 0.5 - fx) ** 2 + (j + 0.5 - fz) ** 2) / (r * r); if (d2 >= 1) continue;
      const w = (1 - d2) * (1 - d2), o = (j * n + i) * 3; this.acc[o] += cr * w; this.acc[o + 1] += cg * w; this.acc[o + 2] += cb * w;
    }
  }
  block(b) {
    const h = b.h; if (h < 1) return;
    const f = footprint({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw }), n = this.n, cs = this.cell, reach = Math.min(10, 3 + h * 0.2);
    const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), k = Math.min(1, h / 12);
    for (let j = Math.max(0, Math.floor((f[1] - reach - this.z0) / cs)); j <= Math.min(n - 1, (f[3] + reach - this.z0) / cs); j++)
      for (let i = Math.max(0, Math.floor((f[0] - reach - this.x0) / cs)); i <= Math.min(n - 1, (f[2] + reach - this.x0) / cs); i++) {
        const dx = this.x0 + (i + 0.5) * cs - b.x, dz = this.z0 + (j + 0.5) * cs - b.z;
        const lx = Math.abs(dx * c - dz * s) - b.w / 2, lz = Math.abs(dx * s + dz * c) - b.d / 2;
        const d = Math.hypot(Math.max(lx, 0), Math.max(lz, 0)); if (d >= reach) continue;
        const o = j * n + i, v = (1 - d / reach) ** 2 * k; this.occ[o] = Math.min(1, this.occ[o] + v * 0.75);
      }
  }
  commit() {
    for (let i = 0, n = this.n * this.n; i < n; i++) {
      for (let c = 0; c < 3; c++) this.data[i * 4 + c] = Math.min(255, Math.sqrt(this.acc[i * 3 + c] / LM_RANGE) * 255);
      this.data[i * 4 + 3] = 255 * (1 - this.occ[i]);
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}

export const LIGHTMAP_GLSL = `
uniform sampler2D tCityMap; uniform vec4 uCityMap;
vec4 cyMap(vec2 p){ vec2 q = (p - uCityMap.xy) * uCityMap.z; vec4 m = textureLod(tCityMap, q, 0.0);
  vec2 e = step(vec2(0.0), q) * step(q, vec2(1.0)); float k = e.x * e.y * uCityMap.w;
  return vec4(m.rgb * m.rgb * ${LM_RANGE.toFixed(1)} * k, mix(1.0, m.a, k)); }
`;
