// People and their animation. PLACEHOLDER: the people owner replaces this and keeps the interface.
import * as THREE from '../../vendor/three.js';
import { PEOPLE } from '../core/catalog.js';

const geo = { body: new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), leg: new THREE.CapsuleGeometry(0.08, 0.75, 4, 8), arm: new THREE.CapsuleGeometry(0.055, 0.55, 4, 8), head: new THREE.SphereGeometry(0.12, 14, 10), nose: new THREE.BoxGeometry(0.04, 0.04, 0.06) };

export async function createPeople(R) {
  const skin = new THREE.MeshStandardMaterial({ color: 0xc89878, roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x2c2e36, roughness: 0.8 });
  const mesh = (g, m, x, y, z, parent) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  return {
    // ids like 'phil:rough'. Resolves when they can be created without delay.
    async load(ids, clips = []) {},
    // Build a figure for an actor. Returns synchronously (a stand-in may fill in later).
    create(actor) {
      const def = PEOPLE[actor.who] || PEOPLE.man, k = def.height / 1.8, wide = def.build === 'heavy' ? 1.45 : def.build === 'big' ? 1.25 : 1;
      const cloth = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.8 });
      const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig); rig.scale.setScalar(k);
      const hips = new THREE.Group(); hips.position.y = 0.95; rig.add(hips);
      mesh(geo.body, cloth, 0, 0.3, 0, hips).scale.x = wide;
      const head = mesh(geo.head, skin, 0, 0.72, 0, hips); mesh(geo.nose, skin, 0, 0, 0.12, head);
      const limb = (g, m, x, y, len) => { const p = new THREE.Group(); p.position.set(x, y, 0); hips.add(p); mesh(g, m, 0, -len / 2, 0, p); return p; };
      const L = limb(geo.leg, dark, 0.1, 0, 0.9), Rl = limb(geo.leg, dark, -0.1, 0, 0.9), AL = limb(geo.arm, cloth, 0.27 * wide, 0.52, 0.6), AR = limb(geo.arm, cloth, -0.27 * wide, 0.52, 0.6);
      const sock = (p, y) => { const s = new THREE.Object3D(); s.position.y = y; p.add(s); return s; };
      const sockets = { R: sock(AR, -0.62), L: sock(AL, -0.62), head: sock(head, 0), chest: sock(hips, 0.35), back: sock(hips, 0.35) };
      sockets.chest.position.z = 0.3; sockets.back.position.z = -0.25;
      let ph = 0;
      return {
        root, height: def.height,
        // Where held things attach: 'R' | 'L' | 'head' | 'chest' | 'back'.
        socket: n => sockets[n] || root,
        // Pose the figure from actor state. ctx: { g, camera, ground(x,y,z), dt }
        update(dt, a, ctx) {
          ph += dt * a.speed * 4.5; const sw = Math.sin(ph) * Math.min(0.7, a.speed * 0.25);
          const down = a.pose === 'down' || (a.act?.hold && a.act.t > a.act.sec * 0.5);
          const lying = a.pose.startsWith('lie') || down, sitting = a.pose.startsWith('sit');
          rig.rotation.x = lying ? (a.pose === 'lie_front' ? Math.PI / 2 : -Math.PI / 2) : 0;
          rig.position.set(0, lying ? (down ? 0.15 : (a.seat ?? 0.5) + 0.12) : sitting ? (a.seat ?? 0.45) - 0.85 * k : 0, lying ? (rig.rotation.x > 0 ? -0.9 : 0.9) * k : 0);
          L.rotation.x = sitting ? -1.5 : sw; Rl.rotation.x = sitting ? -1.5 : -sw;
          const busy = a.act ? Math.sin(Math.min(1, a.act.t / a.act.sec) * Math.PI) : 0;
          AL.rotation.x = a.pose === 'hands_up' ? Math.PI : -sw - (a.line ? 0.5 + a.mouth * 0.3 : 0); AR.rotation.x = a.pose === 'hands_up' ? Math.PI : sw - busy * 1.6 - (a.hands.R ? 0.6 : 0);
          head.scale.setScalar(1 + a.mouth * 0.06);
        },
        reset() {},                                // after a teleport or camera cut
        dispose() { root.removeFromParent(); cloth.dispose(); },
      };
    },
    // Background extras. o: { kind: 'tourist'|'casino'|'wedding'|'street', area: [x0,z0,x1,z1], paths, y, seed }
    crowd(n, o = {}) { const root = new THREE.Group(); return { root, update(dt) {}, set(i, pos, heading, clip) {}, dispose() { root.removeFromParent(); } }; },
    trim() {},
  };
}
