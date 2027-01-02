// Hero props and creatures. Stand-in until they are built; see tests/gravitys-rainbow/CONTRACT.md.
import * as THREE from '../gfx/three.js';

export async function install(engine) {
  const api = {
    ids: [],
    async load(ids) {},
    create(id, opts = {}) {
      const root = new THREE.Group();
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(opts.size || 0.3, 1), new THREE.MeshStandardNodeMaterial({ color: opts.color ?? 0xc08040, roughness: 0.6 }));
      root.add(m); engine.scene.add(root);
      const lit = opts.lit === false ? null : engine.set?.attach(root, { offset: 0.2 });
      return { id, root, parts: {}, play(clip, o) {}, set(k, v) {}, update(dt) { lit?.(); }, dispose() { root.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } };
    },
    update(dt) {}, dispose() {},
  };
  engine.services.props = api; return api;
}
