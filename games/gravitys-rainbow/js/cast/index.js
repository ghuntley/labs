// Characters. Stand-in until the cast is built; the interface is fixed in tests/gravitys-rainbow/CONTRACT.md.
import * as THREE from '../gfx/three.js';

export async function install(engine) {
  const api = {
    ids: [],
    async load(ids) {},
    create(id, opts = {}) {
      const root = new THREE.Group(); let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.0, 4, 12), new THREE.MeshStandardNodeMaterial({ color: new THREE.Color().setHSL(h / 360, 0.3, 0.35), roughness: 0.8 }));
      body.position.y = 0.75; const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardNodeMaterial({ color: 0xb08a70, roughness: 0.6 })); head.position.y = 1.62;
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.08), head.material); nose.position.set(0, 0, 0.13); head.add(nose);
      root.add(body, head); engine.scene.add(root);
      const lit = engine.set?.attach(root);
      const a = {
        id, root, height: 1.75, head,
        place(x, y, z, yaw = 0) { root.position.set(x, y, z); root.rotation.y = yaw; lit?.(); return a; },
        play(clip, o) {}, move(speed) {}, lookAt(v) {}, say(line) {}, stop() {}, mood(m, k) {}, hold(obj, hand) {},
        headPos(out = new THREE.Vector3()) { return head.getWorldPosition(out); },
        update(dt) { lit?.(); }, dispose() { root.removeFromParent(); body.geometry.dispose(); head.geometry.dispose(); },
      };
      return a;
    },
    crowd(desc) { return { root: new THREE.Group(), update() {}, dispose() {} }; },
    update(dt) {}, dispose() {},
  };
  engine.services.cast = api; return api;
}
