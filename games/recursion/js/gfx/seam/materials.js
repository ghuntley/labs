// The one place the game asks for materials. Sets, models and the view name what they need here
// and never build a lit material or touch a uniform themselves.
import * as THREE from '../three.js';
import { MATS, LITE, getMat, propMat, signMat, decalMat, heroMat } from '../materials.js';
import { loadSurface } from '../surface.js';

// What each named surface is: { tex, size (metres per tile), n (tintable), r, m, k, mode }.
export const SURFACES = MATS;

// True on the cheapest path, where detail maps are skipped.
export const lite = () => LITE.on;
// Shared maps every material may need.
export const load = () => loadSurface();

// A named surface for static geometry. Resolves to a shared material.
export const surface = name => getMat(name);

const baked = {};
let built;
// Materials for models merged into static geometry.
export function bakeModels(map, nrm) {
  if (built === LITE.on) return; built = LITE.on;
  baked.hero = heroMat(); baked.prop = propMat(map, LITE.on ? null : nrm); baked.propCut = propMat(map, LITE.on ? null : nrm, true);
}
// Static materials that belong to one set: models, its signage and its decals.
export const forSet = ({ sign, add, cut, decal }) => ({ ...baked, sign, add, cut, decal });

// Material for one part of a movable model. `key` is 'hero', 'prop' or 'propCut'.
// o: { tint, glow, wear, scale }
export const model = (key, o = {}) => (key === 'hero' ? heroMat({ baked: false, ...o }) : baked[key]);

// Canvas-drawn signage. o: { cut, add, opacity }
export const sign = (map, o) => signMat(map, o);
// Stains, cracks and contact shadows.
export const decal = () => decalMat();
// A plain lit surface for loose geometry. o: { color, rough, metal }
export const plain = ({ color, rough = 1, metal = 0 }) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
// A self-lit screen showing a picture.
export const screen = (map, k = 1) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) });
export const show = (mat, map) => { mat.map = map; };

const own = mat => mat?.userData.u;
// Light falling on a movable object, as linear rgb.
export function light(mat, c) { own(mat)?.uLoc.value.fromArray(c); }
// Frees a material made for one object. Shared ones stay.
export function drop(mat) { if (own(mat)) mat.dispose(); }
