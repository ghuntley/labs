// Small things people handle: Bates's rubber ball and, on bodies without one, Cunningham's cigarette.
import * as THREE from '../three.js';
import { bind } from '../core/lighting.js';

export const BALL_R = 0.032;

function lit(mesh, body) {
  const h = bind(mesh.material, { mode: 'object', kind: 'prop' });
  mesh.userData.sync = () => { if (body.light) h.set(body.light); };
  mesh.castShadow = !body.o?.ghost; return mesh;
}

export function makeBall(body) {
  const m = lit(new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9a2a22, roughness: 0.55 })), body);
  m.name = 'ball'; body.root.add(m);
  return { o: m, sync: m.userData.sync, dispose() { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } };
}

export function makeCigarette(body) {
  const g = new THREE.Group();
  const stick = lit(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 8), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.8 })), body);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.2, 0.3) }));
  tip.position.y = 0.036; g.add(stick, tip); g.name = 'cigarette';
  return { o: g, sync: stick.userData.sync, dispose() { g.removeFromParent(); for (const m of [stick, tip]) { m.geometry.dispose(); m.material.dispose(); } } };
}
