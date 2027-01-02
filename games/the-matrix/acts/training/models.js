// Small shared props, plus stand-ins for `neb` and `sentinel`.
import * as THREE from '../../vendor/three.module.min.js';
import { isFallback } from './view/kit.js';
import { fallbackMaterial } from './view/tex.js';

async function get(V, name) {
  const path = 'assets/training/props.glb'; let root;
  if (isFallback(V.R)) { root = (await V.assets.gltf(path)).scene.clone(true); root.traverse(c => { if (c.isMesh && c.material.name.startsWith('lib_')) c.material = fallbackMaterial(c.material.name.slice(4).split('__')[0], c.material.userData); }); }
  else root = await V.R.loadModel(path);
  const g = new THREE.Group(), n = root.getObjectByName(name); if (n) g.add(n); return g;
}
export const stool = V => get(V, 'stool');
export const tray = V => get(V, 'tray');
export const neb = V => get(V, 'neb');
export const sentinel = V => get(V, 'sentinel');
