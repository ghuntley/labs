// The material seam over the game's own surfaces and models.
import * as THREE from '../gfx/three.js';
import '../gfx/materials.js';
import { instance } from '../gfx/kit.js';
import { surfaces, props } from './sources.js';

const owned = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; return m; };

export const materials = {
  // A surface by the game's name for it. Resolves to a material.
  surface: (name, o) => surfaces(name, o),
  // A model by name, loaded once and placed any number of times.
  prop: name => props(name),
  instance: (handle, o) => (handle.instance ? handle.instance(o) : instance(handle, o)),
  // Light without shading, brighter than white by `i`.
  glow: (color, i = 4, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), ...o }),
  plain: color => new THREE.MeshBasicMaterial({ color }),
  // Half a hoop of cord, turning about its x axis.
  rope(r, color) { const m = owned(new THREE.TorusGeometry(r, 0.012, 4, 20, Math.PI), this.plain(color)); m.scale.set(0.6, 1, 1); return m; },
  // Frees whatever under `root` was made for it alone.
  release(root) { root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); root.removeFromParent(); },
};
