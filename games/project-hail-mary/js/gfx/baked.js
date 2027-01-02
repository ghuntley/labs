// Light path traced ahead of time for each indoor set (tests/project-hail-mary/art/light):
// a grid of probes holding the irradiance from six directions, and a panorama for reflections.
import * as THREE from 'three';
import { pack, evict } from './assets.js';
import { atmos, BLANK } from './atmos.js';
import { BAKED } from './baked-index.js';

const off = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nobake');
export const bakeName = id => id.replace(/\+/g, '-');
export const hasBake = id => !off && BAKED.has(bakeName(id));

export async function loadBake(id) {
  if (!hasBake(id)) return null;
  const f = `light/${bakeName(id)}.bin`;
  let pk;
  try { pk = await pack(f); } catch (e) { console.warn(e); return null; } finally { evict(f); }
  const [nx, ny, nz] = pk.n, src = pk.v.cube, n = nx * ny * nz * 6, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { d[i * 4] = src[i * 3]; d[i * 4 + 1] = src[i * 3 + 1]; d[i * 4 + 2] = src[i * 3 + 2]; d[i * 4 + 3] = 255; }
  const tex = new THREE.Data3DTexture(d, nx, ny, nz * 6);
  tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  const W = 128, H = 64, P = pk.v.pano, h = new Uint16Array(W * H * 4), one = THREE.DataUtils.toHalfFloat(1);
  for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) h[i * 4 + c] = THREE.DataUtils.toHalfFloat(Math.min(30, 2 ** (P[i * 3 + c] / 255 * 16 - 10))); h[i * 4 + 3] = one; }
  const pano = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  pano.mapping = THREE.EquirectangularReflectionMapping; pano.colorSpace = THREE.LinearSRGBColorSpace; pano.magFilter = pano.minFilter = THREE.LinearFilter; pano.needsUpdate = true;
  const lo = new THREE.Vector3(...pk.lo), hi = new THREE.Vector3(...pk.hi);
  let env = null, dead = false;
  return {
    tex, lo, hi, get dead() { return dead; }, n: pk.n, scale: pk.scale, at: new THREE.Vector3(...pk.pano), gain: pk.gain || 1,
    /** Mean irradiance arriving at a point, for judging exposure. */
    sample(p, out = new THREE.Color()) {
      const q = [p.x - lo.x, p.y - lo.y, p.z - lo.z].map((v, i) => Math.max(0, Math.min(pk.n[i] - 1, Math.round(v / (pk.hi[i] - pk.lo[i]) * (pk.n[i] - 1)))));
      const c = [0, 0, 0];
      for (let s = 0; s < 6; s++) { const i = (((s * nz + q[2]) * ny + q[1]) * nx + q[0]) * 3; for (let k = 0; k < 3; k++) c[k] += (src[i + k] / 255) ** 2 * pk.scale / 6; }
      return out.setRGB(c[0], c[1], c[2]);
    },
    env(pmrem) { if (!env) env = pmrem.fromEquirectangular(pano); return env.texture; },
    dispose() { if (atmos.tGI.value === tex) useBake(null); dead = true; tex.dispose(); pano.dispose(); env?.dispose(); },
  };
}

/** Light everything with this bake, or with none. */
export function useBake(b, k = 1) {
  if (!b) { atmos.tGI.value = BLANK.gi; atmos.uGIK.value.x = 0; return; }
  const size = b.hi.clone().sub(b.lo), [nx, ny, nz] = b.n;
  atmos.tGI.value = b.tex;
  atmos.uGILo.value.copy(b.lo);
  // from world to the centres of the texels
  atmos.uGIScale.value.set((nx - 1) / nx / size.x, (ny - 1) / ny / size.y, (nz - 1) / nz / size.z);
  atmos.uGIOff.value.set(0.5 / nx, 0.5 / ny, 0.5 / nz);
  atmos.uGIK.value.set(b.scale * k, 1, Math.max(size.x / nx, size.y / ny) * 0.6, nz);
  atmos.uGIAt.value.copy(b.at); atmos.uGIHi.value.copy(b.hi);
}
