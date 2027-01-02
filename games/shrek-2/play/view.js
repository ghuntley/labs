// Gameplay presentation: telegraphs, projectiles, pickups. PLACEHOLDER.
import * as THREE from '../vendor/three.module.min.js';
export async function createPlayView(V) {
  const root = new THREE.Group(); V.scene.add(root);
  const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16).rotateX(Math.PI / 2), coinMat = new THREE.MeshStandardMaterial({ color: 0xffc830, metalness: 1, roughness: 0.3, emissive: 0x553300 });
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, 300); coins.count = 0; coins.frustumCulled = false; root.add(coins);
  const shotGeo = new THREE.SphereGeometry(0.08, 8, 6), shotMat = new THREE.MeshStandardMaterial({ color: 0xffeeaa, emissive: 0xffaa44, emissiveIntensity: 3 });
  const shots = new THREE.InstancedMesh(shotGeo, shotMat, 100); shots.count = 0; shots.frustumCulled = false; root.add(shots);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const fill = (mesh, list, t, spin) => { mesh.count = Math.min(list.length, mesh.instanceMatrix.count); for (let i = 0; i < mesh.count; i++) { q.setFromAxisAngle(up, spin ? t * 3 + i : 0); mesh.setMatrixAt(i, m.compose(p.fromArray(list[i].pos), q, one)); } mesh.instanceMatrix.needsUpdate = true; };
  return {
    async preload(chapter) {},
    event(e, g) {},
    update(g, dt, rdt) { fill(coins, g.pickups, g.time, true); fill(shots, g.play?.shots || [], g.time, false); },
    clear() { coins.count = shots.count = 0; },
  };
}
