// What the renderer and the other modules agree on. gfx fills these in; everyone else may read them.
import * as THREE from './three.js';

export const SEAMS = {
  // Temporal antialiasing. `on` while it runs; `frame` counts frames; `jitter` is the sub-pixel offset in NDC.
  // Materials may dither alpha coverage with `frame` while `on`. Objects with userData.reactive = 0..1 are trusted less.
  taa: { on: false, frame: 0, jitter: new THREE.Vector2() },
  // Baked light. `k` rises to 1 where a bake lights the current set, so hand-made fill and bounce can give way.
  // `sample(pos, out)` writes the irradiance arriving at a point when available.
  gi: { k: { value: 0 }, sample: null },
  // Light on the subject of a shot. `on` once the renderer keys subjects itself.
  // keyDir points toward the key in world space; colours are linear radiance.
  shot: { on: false, subject: null, keyDir: new THREE.Vector3(0, 1, 0), key: new THREE.Color(0, 0, 0), fill: new THREE.Color(0, 0, 0), rim: new THREE.Color(0, 0, 0) },
  // Called with every custom-patched standard material's shader after its owner has patched it.
  // family: 'gfx' | 'surf' | 'body' | 'prop' | 'ground' | 'other'.
  light: null,
};

// Owners of custom standard materials pass each one through here once it is set up, so that the renderer's
// baked light, extra lamps and shot light reach it. gfx may set SEAMS.light(sh, mat, family) and SEAMS.lightKey.
export function adopt(mat, family = 'other') {
  const own = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.userData.family = family;
  mat.onBeforeCompile = function (sh, r) { own.call(this, sh, r); SEAMS.light?.(sh, this, family); };
  mat.customProgramCacheKey = function () { const k = key === THREE.Material.prototype.customProgramCacheKey ? own.toString() : key.call(this); return SEAMS.lightKey ? `${k}|${SEAMS.lightKey}|${family}${SEAMS.lightTag ? SEAMS.lightTag(this) : ''}` : k; };
  return mat;
}
