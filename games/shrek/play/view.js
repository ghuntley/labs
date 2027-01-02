// Gameplay cues in the world: attack warnings, hazard rings, projectiles.
import * as THREE from '../vendor/three.module.min.js';

export async function createPlayView(V) {
  const root = new THREE.Group(); V.scene.add(root);
  const ringGeo = new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const markGeo = new THREE.ConeGeometry(0.13, 0.3, 4).rotateX(Math.PI), arrowGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.8, 5).rotateX(Math.PI / 2);
  const flatMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xffc030 }), arrowMat = new THREE.MeshStandardMaterial({ color: 0x6a4a2a });
  const marks = new Map(), rings = new Map(), arrows = new Map();
  const sweep = (map, keep) => { for (const [k, o] of map) if (!keep.has(k)) { o.removeFromParent(); map.delete(k); } };
  const get = (map, k, make) => { let o = map.get(k); if (!o) { map.set(k, o = make()); root.add(o); } return o; };
  return {
    event() {},
    update(g, dt) {
      const S = g.sys; if (!S) return;
      const warn = new Set(S.fighters.filter(f => f.up && f.side === 'foe' && f.f?.st === 'windup'));
      sweep(marks, warn);
      for (const f of warn) { const m = get(marks, f, () => new THREE.Mesh(markGeo, warnMat)); m.position.set(f.pos[0], f.pos[1] + f.h + 0.45, f.pos[2]); m.scale.setScalar(1 + 0.6 * (f.f.t / f.f.dur)); m.rotation.y += dt * 8; }
      sweep(rings, new Set(S.hazards));
      for (const h of S.hazards) {
        const r = get(rings, h, () => { const o = new THREE.Group(); o.add(new THREE.Mesh(ringGeo, flatMat(0xff5020, 0.9)), new THREE.Mesh(discGeo, flatMat(0xff7020, 0.35))); return o; });
        r.position.set(h.pos[0], h.pos[1] + 0.08, h.pos[2]); r.children[0].scale.setScalar(h.r); r.children[1].scale.setScalar(Math.max(0.01, h.r * h.t / h.dur));
      }
      sweep(arrows, new Set(S.shots));
      for (const s of S.shots) { const m = get(arrows, s, () => new THREE.Mesh(arrowGeo, arrowMat)); m.position.fromArray(s.pos); m.lookAt(s.pos[0] + s.vel[0], s.pos[1] + s.vel[1], s.pos[2] + s.vel[2]); }
    },
    clear() { for (const m of [marks, rings, arrows]) sweep(m, new Set()); },
  };
}
