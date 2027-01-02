// Combat presentation: weapon models, telegraphs, trails. PLACEHOLDER.
import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS } from '../core/vocab.js';

const LEN = { pistol: 0.2, deagle: 0.27, smg: 0.35, rifle: 0.85, shotgun: 0.9, minigun: 0.9, lightning_rifle: 1 };
export async function createCombatView(V) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.7, roughness: 0.4 });
  return {
    async preload() {},
    // Weapon model: origin at grip, +Z along the barrel, +Y up. userData.muzzle is an Object3D.
    weapon(id) {
      id = id.replace('dual_', ''); if (!WEAPONS[id] || id === 'fists') return null;
      const g = new THREE.Group(), L = LEN[id] || 0.3, m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, L), mat); m.position.set(0, 0.05, L / 2 - 0.04); g.add(m);
      const mz = new THREE.Object3D(); mz.position.set(0, 0.05, L); g.add(mz); g.userData.muzzle = mz; return g;
    },
    event(e, g) {},          // every simulation event
    update(g, dt, rdt) {},
    clear() {},
  };
}
