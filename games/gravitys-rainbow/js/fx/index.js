// Effects and weather. Stand-in until they are built; see tests/gravitys-rainbow/CONTRACT.md.
import * as THREE from '../gfx/three.js';

export async function install(engine) {
  const root = new THREE.Group(); engine.scene.add(root);
  const handle = o => ({ obj: o, set() {}, stop() { o?.removeFromParent(); }, done: false });
  const api = {
    root, names: [],
    spawn(name, o = {}) { return handle(null); },
    // A red thread of suspicion between two points.
    thread(a, b, o = {}) {
      const g = new THREE.BufferGeometry().setFromPoints([a, b]), l = new THREE.Line(g, new THREE.LineBasicNodeMaterial({ color: o.color ?? 0xff2a1a }));
      root.add(l); const h = handle(l); h.set = (p, q) => { g.setFromPoints([p, q]); }; return h;
    },
    weather(kind, k = 1) {},
    enter(set) {}, clear() { root.clear(); }, update(dt) {}, dispose() { root.removeFromParent(); },
  };
  engine.services.fx = api; return api;
}
