// Baked light: the probe volume of a set and the lighting node that feeds baked irradiance into PBR shading.
import * as THREE from './three.js';
import { vec3, uniform, texture3D, pmremTexture, normalView, normalWorld, positionViewDirection, positionWorld, cameraWorldMatrix, roughness, luminance, max, mix, isolate } from '../vendor/three.tsl.js';

// L1 spherical harmonics: irradiance(n) = c0 + cx n.x + cy n.y + cz n.z
export class Probes {
  constructor(meta, buf) {
    this.min = new THREE.Vector3(...meta.min); this.max = new THREE.Vector3(...meta.max); this.dims = meta.dims;
    const h = new Uint16Array(buf), n = h.length / 13; this.n = n;
    this.data = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) this.data[i] = THREE.DataUtils.fromHalfFloat(h[i]);
    // four stacked slabs in one 3D texture: c0+sun, cx, cy, cz
    const [X, Y, Z] = this.dims, out = new Uint16Array(n * 16);
    for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) {
      const o = (s * n + i) * 4;
      out[o] = h[i * 13 + s * 3]; out[o + 1] = h[i * 13 + s * 3 + 1]; out[o + 2] = h[i * 13 + s * 3 + 2]; out[o + 3] = s ? 0 : h[i * 13 + 12];
    }
    this.tex = new THREE.Data3DTexture(out, X, Y, Z * 4); this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.HalfFloatType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
  }
  // -> { c0:[3], cx, cy, cz, sun }
  sample(p, out = { sh: new Float32Array(12), sun: 1 }) {
    const [X, Y, Z] = this.dims, f = (v, a, b, n) => Math.min(n - 1, Math.max(0, (v - a) / (b - a) * n - 0.5));
    const x = f(p.x, this.min.x, this.max.x, X), y = f(p.y, this.min.y, this.max.y, Y), z = f(p.z, this.min.z, this.max.z, Z);
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
    const x1 = Math.min(X - 1, x0 + 1), y1 = Math.min(Y - 1, y0 + 1), z1 = Math.min(Z - 1, z0 + 1);
    out.sh.fill(0); out.sun = 0;
    for (let k = 0; k < 8; k++) {
      const w = (k & 1 ? fx : 1 - fx) * (k & 2 ? fy : 1 - fy) * (k & 4 ? fz : 1 - fz); if (!w) continue;
      const i = (((k & 4 ? z1 : z0) * Y + (k & 2 ? y1 : y0)) * X + (k & 1 ? x1 : x0)) * 13;
      for (let j = 0; j < 12; j++) out.sh[j] += this.data[i + j] * w;
      out.sun += this.data[i + 12] * w;
    }
    return out;
  }
  // TSL: { c0, cx, cy, cz, sun } at a world position
  nodes(p = positionWorld) {
    const Z = this.dims[2], q = p.sub(vec3(...this.min.toArray())).div(vec3(...this.max.clone().sub(this.min).toArray())).clamp(0, 1).toVar();
    const z = q.z.mul(Z).clamp(0.5, Z - 0.5);
    const at = s => texture3D(this.tex, vec3(q.x, q.y, z.add(s * Z).div(Z * 4))).level(0);
    const a = at(0);
    return { c0: a.rgb, sun: a.a, cx: at(1).rgb, cy: at(2).rgb, cz: at(3).rgb };
  }
  dispose() { this.tex.dispose(); }
}

export const shIrradiance = (s, n = normalWorld) => max(s.c0.add(s.cx.mul(n.x)).add(s.cy.mul(n.y)).add(s.cz.mul(n.z)), vec3(0));

// Uniform-driven SH for one moving object.
export function objectLight() {
  const u = { c0: uniform(new THREE.Vector3(0.5, 0.5, 0.5)), cx: uniform(new THREE.Vector3()), cy: uniform(new THREE.Vector3()), cz: uniform(new THREE.Vector3()), sun: uniform(1) };
  u.set = s => { const a = s.sh; u.c0.value.set(a[0], a[1], a[2]); u.cx.value.set(a[3], a[4], a[5]); u.cy.value.set(a[6], a[7], a[8]); u.cz.value.set(a[9], a[10], a[11]); u.sun.value = s.sun; };
  return u;
}

// Reflections only: diffuse light comes from the bake. `k` scales reflections to the local light level.
class Reflections extends THREE.LightingNode {
  constructor(env, k) { super(); this.env = env; this.k = k; }
  setup(builder) {
    const r2 = roughness.mul(roughness);
    const r = mix(positionViewDirection.negate().reflect(normalView), normalView, r2.mul(r2)).normalize().transformDirection(cameraWorldMatrix);
    builder.context.radiance.addAssign(isolate(pmremTexture(this.env, r, roughness).mul(this.k)));
  }
}
// Lights a standard node material with baked irradiance instead of scene.environment.
export function useBaked(mat, irradiance, env, gain = 1) {
  const irr = vec3(irradiance);
  mat.lightMapNode = irr;
  const k = env ? luminance(irr).div(Math.PI * Math.max(env.userData.mean || 1, 1e-4)).clamp(0.05, 3).mul(gain) : null;
  const node = env ? new Reflections(env, k) : null;
  mat.envNode = k; // takes part in the program cache key
  mat.setupEnvironment = () => node;
  return mat;
}
