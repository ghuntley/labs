// Characters. Placeholder mannequins.
import { CAST } from '../core/vocab.js';
import { hash } from '../core/util.js';

export async function createCast(R) {
  const { THREE } = R;
  return {
    async preload() {},
    async create(id) {
      const h = CAST[id]?.[2] || 1.75, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const dark = /hand|book|wall|quick|sleep|stranger/.test(id);
      const coat = new THREE.MeshStandardMaterial({ color: dark ? 0x111111 : new THREE.Color().setHSL((hash(id) % 100) / 100, 0.25, 0.25), roughness: 0.8 });
      const skin = new THREE.MeshStandardMaterial({ color: dark ? 0xdddddd : 0xc09070, roughness: 0.6 });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2 * h / 1.8, h * 0.6, 4, 10), coat); torso.position.y = h * 0.42;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11 * h / 1.8, 12, 10), skin); head.position.y = h * 0.92;
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.06), skin); nose.position.set(0, 0, 0.11 * h / 1.8); head.add(nose);
      body.add(torso, head);
      const fig = {
        id, root, height: h, state: {},
        update(dt, s) {
          fig.state = s;
          const p = s.pose || '';
          body.rotation.x = /^lie/.test(p) ? -Math.PI / 2 : 0; body.position.y = /^lie/.test(p) ? 0.15 : 0;
          body.scale.y = /^sit|kneel|crouch/.test(p) ? 0.7 : 1;
        },
        act() { return 0.8; },
        duration() { return 0.8; },
        bone(name, out = new THREE.Vector3()) { out.set(0, name === 'head' || name === 'brow' ? h * 0.92 : name.startsWith('hand') ? h * 0.5 : h * 0.7, 0); return root.localToWorld(out); },
        attach(slot, obj) { if (obj) { obj.position.set(-0.3, h * 0.5, 0.2); root.add(obj); } },
        hold() {},
        teleport() {},
        dispose() { root.removeFromParent(); },
      };
      return fig;
    },
    async crowd(n) { const root = new THREE.Group(); return { root, update() {}, dispose() {} }; },
    trim() {},
    dispose() {},
  };
}
