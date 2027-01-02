// build: props, instancing and set dressing.
import * as THREE from '../three.js';
export async function install(engine, options = {}) {
  const info = id => ({ id, size: [0.5, 0.5, 0.5], bounds: [-0.25, 0, -0.25, 0.25, 0.5, 0.25], sockets: {} });
  const box = () => new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(0, 0.25, 0);
  const api = {
    load: async () => {}, list: () => [], info, has: () => false,
    async prop(id) { const g = new THREE.Group(); g.add(new THREE.Mesh(box(), engine.material('standard', {}))); g.userData.sockets = {}; g.userData.build = { id, info: info(id), socket: () => g, setLod() {}, setTint() {}, dispose() { g.removeFromParent(); } }; return g; },
    instance(id, m) { const g = new THREE.Group(); g.ready = Promise.resolve(g); g.setMatrices = () => {}; g.dispose = () => g.removeFromParent(); return g; },
    plan: () => [],
    dress() { const h = { root: new THREE.Group(), items: [], lights: [], colliders: [], marks: {}, dispose() {} }; h.ready = Promise.resolve(h); h.then = (a, b) => h.ready.then(() => { delete h.then; return a ? a(h) : h; }, b); return h; },
    trim() {}, stats: () => ({}), dispose() {},
  };
  engine.services.build = api; return api;
}
