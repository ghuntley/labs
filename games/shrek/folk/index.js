// Supporting characters, crowds and hand props. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { HAND_PROPS } from '../engine/vocab.js';
import { castModule, Figure } from '../heroes/shared/index.js';
import { FOLK } from './cast.js';

export const folk = (c, o) => FOLK[c.id]?.(c.costume, o) || null;
// The mirror accepts pictures before its model has loaded.
const resolve = (c, o) => {
  const d = folk(c, o); if (c.id !== 'mirror') return d;
  return { ...d, make(R, id, opt) { const f = new Figure(R, id, d, opt); f.show ||= (src, so) => { f.pendingShow = [src, so]; }; return f; } };
};

export async function createCast(R, cast) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.7 });
  return {
    ...castModule(R, 'assets/folk/', resolve),
    // Hand prop: origin at the grip, +Z along its length, +Y on the thumb side.
    prop(id) {
      if (!HAND_PROPS.includes(id)) return null;
      const long = /sword|spear|pitchfork|torch|broom|staff|stick|branch|bow|axe|cane/.test(id), g = new THREE.Group();
      const m = new THREE.Mesh(long ? new THREE.CylinderGeometry(0.025, 0.025, /spear|pitchfork/.test(id) ? 1.8 : 0.9, 8).rotateX(Math.PI / 2).translate(0, 0, 0.3) : new THREE.SphereGeometry(0.08, 10, 8), mat);
      m.castShadow = true; g.add(m); return g;
    },
    // Background crowd. o: { kind: 'duloc'|'village'|'knights'|'fairytale'|'wedding'|'party', area, mood: 'idle'|'cheer'|'sit'|'dance'|'walk' }
    crowd(n, o = {}) {
      const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.25, 1.1, 4, 8), new THREE.MeshStandardMaterial({ color: 0x7a6a8a }), n), m4 = new THREE.Matrix4();
      const C = { object: im, count: n, set(i, p, yaw = 0) { im.setMatrixAt(i, m4.makeRotationY(yaw).setPosition(p[0], p[1] + 0.8, p[2])); im.instanceMatrix.needsUpdate = true; }, mood(m) {}, update(dt) {}, dispose() { im.removeFromParent(); } };
      if (o.area) for (let i = 0; i < n; i++) C.set(i, [o.area[0] + Math.random() * (o.area[2] - o.area[0]), o.y || 0, o.area[1] + Math.random() * (o.area[3] - o.area[1])]);
      return C;
    },
  };
}
