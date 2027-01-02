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
// Holographic landing marker.
export function pad(V, p) {
  const r = p?.data?.r || 6, g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2, 1.2), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const k of [1, 0.6]) { const ring = new THREE.Mesh(new THREE.RingGeometry(r * k - 0.3, r * k, 48).rotateX(-Math.PI / 2), m); g.add(ring); }
  const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 30, 32, 1, true).translate(0, 15, 0), new THREE.MeshBasicMaterial({ color: 0x40ffa0, wireframe: true, transparent: true, opacity: 0.06, depthWrite: false }));
  g.add(col); let t = 0; g.userData.update = dt => { t += dt; m.opacity = 0.55 + 0.25 * Math.sin(t * 4); };
  return g;
}
