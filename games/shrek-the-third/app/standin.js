// Stand-in characters used until the character owners deliver. Not used once they do.
import * as THREE from '../vendor/three.module.min.js';
import { CAST } from '../core/vocab.js';
import { hash } from '../core/math.js';

const TINT = { shrek: [0x8aa83a, 0x6a4a2a], fiona: [0x8aa83a, 0x3f6a3a], baby: [0x8aa83a, 0xeeeeee], donkey: [0x8a8480, 0x8a8480], puss: [0xd88a3a, 0x3a2a1a], dragon: [0xa83a4a, 0xa83a4a], dronkey: [0xa07060, 0xa07060], gingy: [0xa86a30, 0xa86a30], pinocchio: [0xd8b080, 0xc03030], pig: [0xf0a0a0, 0x4060a0], charming: [0xe8c0a0, 0x3050a0], artie: [0xe8c0a0, 0x8a6a40], merlin: [0xe8c0a0, 0x4050a0], tree: [0x5a4030, 0x3a5a2a], harold: [0x60a040, 0x60a040] };

export function standInCast() {
  const sph = new THREE.SphereGeometry(0.5, 14, 10), cyl = new THREE.CylinderGeometry(0.4, 0.5, 1, 12), box = new THREE.BoxGeometry(1, 1, 1);
  const dark = new THREE.MeshStandardMaterial({ color: 0x111111 }), white = new THREE.MeshStandardMaterial({ color: 0xffffff });
  return {
    async preload() {}, async ready() {}, trim() {},
    create(id, o = {}) {
      const [base, costume] = id.split(':'), def = CAST[base] || CAST.townsman, H = def[1], body = def[2];
      const [sk, cl] = TINT[base] || [0xd8a888, new THREE.Color().setHSL((hash(base + (costume || '') + (o.seed || 0)) % 360) / 360, 0.45, 0.4)];
      const skin = new THREE.MeshStandardMaterial({ color: sk, roughness: 0.6 }), cloth = new THREE.MeshStandardMaterial({ color: cl, roughness: 0.8 });
      const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig); root.name = 'fig:' + base;
      const part = (geo, m, p, s, at, parent = rig) => { const n = new THREE.Mesh(geo, m); n.scale.set(...s); n.position.set(...at); n.castShadow = true; const j = new THREE.Group(); j.position.set(...p); j.add(n); parent.add(j); return j; };
      const quad = /quad|dragon|dronkey|frog|bird/.test(body), wide = body === 'ogre' ? 1.5 : body === 'stout' ? 1.35 : body === 'tree' ? 1.2 : 1;
      let head, limbs = [], mouth, sockets = {};
      const sock = (n, parent, p) => { const s = new THREE.Object3D(); s.position.set(...p); parent.add(s); sockets[n] = s; };
      if (quad) {
        const L = H * 0.9;
        part(sph, skin, [0, H * 0.55, 0], [H * 0.4, H * 0.42, L], [0, 0, 0]);
        head = part(sph, skin, [0, H * 0.85, L * 0.5], [H * 0.25, H * 0.28, H * 0.45], [0, 0, H * 0.1]);
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) limbs.push(part(cyl, skin, [x * H * 0.12, H * 0.45, z * L * 0.3], [H * 0.1, H * 0.45, H * 0.1], [0, -H * 0.22, 0]));
        if (/dr/.test(body)) for (const x of [1, -1]) limbs.push(part(box, cloth, [x * H * 0.15, H * 0.7, 0], [H * 0.9, H * 0.03, H * 0.5], [x * H * 0.45, 0, 0]));
        mouth = part(box, dark, [0, -H * 0.08, H * 0.3], [H * 0.12, H * 0.03, H * 0.05], [0, 0, 0], head);
        for (const x of [1, -1]) part(sph, white, [x * H * 0.1, H * 0.05, H * 0.2], [H * 0.07, H * 0.07, H * 0.07], [0, 0, 0], head);
        for (const n of ['handR', 'handL', 'mouth']) sock(n, head, [0, -H * 0.08, H * 0.32]);
        sock('head', head, [0, H * 0.15, 0]); sock('seat', rig, [0, H * 0.75, 0]); sock('back', rig, [0, H * 0.75, 0]); sock('chest', rig, [0, H * 0.55, L * 0.5]); sock('carry', rig, [0, H * 0.8, 0]);
      } else {
        const u = H / 1.8, w = u * wide;
        part(cyl, cloth, [0, 1.15 * u, 0], [0.42 * w, 0.7 * u, 0.28 * w * wide], [0, 0, 0]);
        head = part(sph, skin, [0, 1.6 * u, 0], [0.26 * u * (H < 1.3 ? 1.5 : 1.15), 0.3 * u * (H < 1.3 ? 1.4 : 1.1), 0.27 * u * (H < 1.3 ? 1.4 : 1.1)], [0, 0.05 * u, 0]);
        const fz = 0.14 * u * (H < 1.3 ? 1.4 : 1.1);
        mouth = part(box, dark, [0, -0.03 * u, fz], [0.1 * u, 0.02 * u, 0.03 * u], [0, 0, 0], head);
        for (const x of [1, -1]) part(sph, white, [x * 0.055 * u, 0.09 * u, fz * 0.92], [0.05 * u, 0.05 * u, 0.04 * u], [0, 0, 0], head);
        for (const x of [1, -1]) limbs.push(part(cyl, cloth, [x * 0.11 * w, 0.85 * u, 0], [0.15 * w, 0.85 * u, 0.15 * w], [0, -0.42 * u, 0]));
        for (const x of [1, -1]) limbs.push(part(cyl, skin, [x * 0.27 * w, 1.42 * u, 0], [0.11 * w, 0.62 * u, 0.11 * w], [0, -0.3 * u, 0]));
        sock('handL', limbs[2], [0, -0.6 * u, 0]); sock('handR', limbs[3], [0, -0.6 * u, 0]);
        sock('head', head, [0, 0.22 * u, 0]); sock('mouth', head, [0, -0.03 * u, fz]); sock('back', rig, [0, 1.2 * u, -0.2 * w]); sock('chest', rig, [0, 1.25 * u, 0.18 * w * wide]); sock('seat', rig, [0, 1.5 * u, -0.1 * u]); sock('carry', rig, [0, 1.1 * u, 0.4 * w]);
      }
      let ph = (o.seed || 1) * 1.3;
      const fig = {
        id: base, costume: costume || def[3][0], root, height: H, bones: { head }, standIn: true,
        socket: n => sockets[n] || sockets.handR,
        attach(n, obj) { fig.socket(n).add(obj); return obj; },
        update(dt, a) {
          const sp = a.speed || 0; ph += dt * (sp > 0.1 ? 3 + sp * 2.2 / Math.max(0.5, H / 1.6) : 2);
          const sw = Math.min(1, sp / 3) * 0.7 * Math.sin(ph), b = a.base || 'idle', act = a.act, c = act?.clip || '';
          root.scale.setScalar(a.scale || 1);
          const q = a.squash || 0; rig.scale.set(1 - q * 0.15, 1 + q * 0.2, 1 - q * 0.15);
          rig.position.set(0, sp > 0.1 ? Math.abs(Math.sin(ph)) * 0.03 * H : 0, 0); rig.rotation.set(0, 0, 0);
          limbs.forEach((l, i) => l.rotation.set(i < 4 ? sw * (i === 0 || i === 3 ? 1 : -1) : 0, 0, i >= 4 ? Math.sin(ph * 3) * 0.5 * (i === 4 ? 1 : -1) : 0));
          if (/dance|cheer|celebrate/.test(b)) { rig.position.y = Math.abs(Math.sin(ph * 3)) * 0.08 * H; if (!quad) { limbs[2].rotation.z = 2.5; limbs[3].rotation.z = -2.5; } }
          if (/^(sit|ride|broom|meditate|kneel|cower)/.test(b)) { rig.position.y = /^sit_floor|meditate|kneel|cower/.test(b) ? -0.3 * H : (a.data?.seat ?? Math.min(0.45, H * 0.26)) - 0.45 * H; if (!quad) limbs[0].rotation.x = limbs[1].rotation.x = -1.4; }
          const u = act ? Math.min(1, act.t / act.dur) : 0;
          if (/^(lie|down|swoon)/.test(b) || (/^(ko|knockdown|launched|thrown|faint|lie_down)/.test(c) && u > 0.4)) { rig.rotation.x = -1.5; rig.position.y = (/^lie/.test(b) ? a.data?.seat ?? 0.5 : 0) + 0.1 * H; rig.position.z = 0.45 * H; }
          else if (act) { const k = Math.sin(Math.PI * u); if (/hit|stagger|recoil|startle/.test(c)) rig.rotation.x = -0.4 * k; else if (/kick|buck/.test(c)) limbs[0].rotation.x = -1.4 * k; else if (/bow|curtsy/.test(c)) rig.rotation.x = 0.6 * k; else if (!quad) limbs[3].rotation.x = -2.2 * k; else head.rotation.x = -0.5 * k; }
          else if (a.talk > 0.05 && !quad) limbs[2].rotation.x = -0.6 - a.talk * 0.4;
          if (!act) head.rotation.x = 0;
          mouth.scale.y = 1 + (a.talk || 0) * 3;
          const fl = a.fx?.flash || 0; skin.emissive.setScalar(fl * 0.6); cloth.emissive.setScalar(fl * 0.6 + (a.fx?.glow || 0) * 0.3);
          rig.visible = !((a.fx?.poof || 0) > 0.9);
        },
        teleport() {}, setLod() {},
        dispose() { root.removeFromParent(); skin.dispose(); cloth.dispose(); },
      };
      return fig;
    },
    // Cheap background crowd. o: {kind, anim, area:[x0,z0,x1,z1], seed}
    crowd(n, o = {}) {
      const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.25, 1.1, 4, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), Math.max(1, n)), m4 = new THREE.Matrix4(), col = new THREE.Color();
      mesh.count = n; const P = [];
      const C = { object: mesh, count: n, anim: o.anim || 'idle', t: 0,
        set(i, p, yaw = 0) { P[i] = [p[0], p[1], p[2], yaw]; m4.makeRotationY(yaw).setPosition(p[0], p[1] + 0.8, p[2]); mesh.setMatrixAt(i, m4); mesh.instanceMatrix.needsUpdate = true; },
        play(anim) { C.anim = anim; },
        update(dt) { C.t += dt; if (!/cheer|dance/.test(C.anim)) return; for (let i = 0; i < n; i++) if (P[i]) { m4.makeRotationY(P[i][3]).setPosition(P[i][0], P[i][1] + 0.8 + Math.abs(Math.sin(C.t * 6 + i)) * 0.2, P[i][2]); mesh.setMatrixAt(i, m4); } mesh.instanceMatrix.needsUpdate = true; },
        dispose() { mesh.removeFromParent(); mesh.dispose(); } };
      for (let i = 0; i < n; i++) { mesh.setColorAt(i, col.setHSL((i * 0.618) % 1, 0.4, 0.4)); if (o.area) { const [x0, z0, x1, z1] = o.area; C.set(i, [x0 + ((i * 0.7548) % 1) * (x1 - x0), o.y || 0, z0 + ((i * 0.5698) % 1) * (z1 - z0)], o.yaw || 0); } }
      return C;
    },
  };
}
