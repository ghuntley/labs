import * as THREE from '../../three.gl.js';
import { registerMaterial } from '../../core/engine.js';
import { rgb } from '../util.js';

const FAMILIES = ['particle', 'hologram', 'shield', 'dissolve', 'distort'];
for (const f of FAMILIES) registerMaterial('gl', f, p => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb(p.color, [0.3, 0.7, 1])), map: p.map || null, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
  m.userData.kit = { set() {}, hit() {}, setLight() {} };
  return m;
});

export function create() {
  const geo = new THREE.SphereGeometry(1, 12, 8);
  return {
    spawn(h) { h.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb(h.o.color, [1, 0.5, 0.2])), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); h.mesh.scale.setScalar(Math.min(h.info.size, 5) * (h.o.scale || 1) * 0.5); h.mesh.position.copy(h.pos); h.fx.root.add(h.mesh); },
    drop(h) { h.mesh.removeFromParent(); h.mesh.material.dispose(); },
    init(fx) { this.fx = fx; },
    update() { for (const h of this.fx.live) h.mesh.position.copy(h.pos); },
    dispose() { geo.dispose(); },
  };
}
