// The one way the game gets materials. Callers name a surface or a purpose and
// change a material only through the setters below.
import * as THREE from '../gfx/three.js';
import { surf, glow, facade, lit, skin, U, LOOK, PLAIN } from '../gfx/mats.js';

export { loadCommon, loadSurfs, tileOf } from '../gfx/mats.js';
export { loadEarthMap, earthMaterial, atmosphereMaterial, haloMaterial, cityMaterial } from '../gfx/custom.js';

// For merged geometry with vertex colours. A number is the gain of a light source.
// Returns { mat, fuv } where fuv says the facade reads its own coordinates.
export function surface(name, { ground = false, shaped = false } = {}) {
  if (typeof name === 'number') return { mat: glow(name), fuv: false };
  if (name.startsWith('fac')) return { mat: facade(+name[3]), fuv: true };
  return { mat: surf(name, ground, shaped), fuv: false };
}

// For a single object. `skin` takes a library surface, `plain` a flat finish,
// `lit` emits its own colour, `points` draws unlit specks.
export { skin, lit };
export const plain = (color, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
export const points = size => new THREE.PointsMaterial({ size, vertexColors: true, fog: false });

export const setColor = (m, c) => m.color.set(c);
export const setColorRGB = (m, r, g, b) => m.color.setRGB(r, g, b);
export const setEmissive = (m, r, g, b) => m.emissive.setRGB(r, g, b);
export const setOpacity = (m, a) => { m.opacity = a; };
export const twoSided = m => { m.side = THREE.DoubleSide; return m; };

// Scene-wide ageing of every surface.
export const setAge = (weather, rust, wear) => U.uAge.value.set(weather, rust, wear, 0);
export const isPlain = name => name in PLAIN;
// How much dressing and how many bevelled edges this quality level affords.
export const dressing = () => ({ density: LOOK.dress || 0, bevels: LOOK.bevels });
