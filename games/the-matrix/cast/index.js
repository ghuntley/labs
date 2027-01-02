// Characters. PLACEHOLDER implementation of the contract; the cast owner replaces it.
import * as THREE from '../vendor/three.module.min.js';
import { BONES, PARENT, REST, SOCKETS, REF_HEIGHT } from '../core/rig.js';
import { CAST, HAND_PROPS } from '../core/vocab.js';

const TINT = { neo: 0x15171a, trinity: 0x0c0c0e, morpheus: 0x1d2a22, smith: 0x2c3530, brown: 0x2c3530, jones: 0x2c3530, switch: 0xdddddd, reddress: 0xb01018, cop: 0x1c2a48, bigcop: 0x1c2a48, soldier: 0x4a5238, oracle: 0x6a7a50 };

export function makeSkeleton(scale = 1) {
  const bones = {};
  for (const n of BONES) {
    const b = new THREE.Bone(); b.name = n; bones[n] = b; const p = PARENT[n], r = REST[n], q = p ? REST[p] : [0, 0, 0];
    b.position.set((r[0] - q[0]) * scale, (r[1] - q[1]) * scale, (r[2] - q[2]) * scale); if (p) bones[p].add(b);
  }
  return bones;
}
export function socketFrame(name, scale = 1) {
  const s = SOCKETS[name] || SOCKETS.handR, o = new THREE.Object3D(); o.name = 'socket_' + name; o.position.fromArray(s.pos).multiplyScalar(scale);
  if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up), x = new THREE.Vector3().crossVectors(y, z); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
  return o;
}

export async function createCast(R) {
  const geo = new THREE.BoxGeometry(1, 1, 1), skin = new THREE.MeshStandardMaterial({ color: 0xb08a70, roughness: 0.6 });
  const part = (bone, mat, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; bone.add(m); return m; };
  return {
    async preload(ids) {},
    // id 'neo' or 'neo:coat'. o: {seed, lod}
    create(id, o = {}) {
      const [base, costume] = id.split(':'), def = CAST[base] || CAST.civilian, k = def[1] / REF_HEIGHT;
      const root = new THREE.Group(), bones = makeSkeleton(k); root.add(bones.hips);
      const cloth = new THREE.MeshStandardMaterial({ color: costume === 'dojo' && base === 'neo' ? 0xd8d0c0 : TINT[base] ?? new THREE.Color().setHSL(((o.seed || 1) * 0.37) % 1, 0.2, 0.3), roughness: 0.6 });
      const P = (b, m, ...a) => part(bones[b], m, ...a.map(v => v * k));
      P('hips', cloth, 0.34, 0.18, 0.2, 0, 0, 0); P('spine', cloth, 0.32, 0.16, 0.19, 0, 0.07, 0); P('chest', cloth, 0.36, 0.16, 0.21, 0, 0.07, 0); P('upperChest', cloth, 0.4, 0.16, 0.22, 0, 0.06, 0);
      P('neck', skin, 0.1, 0.1, 0.1, 0, 0.05, 0); P('head', skin, 0.17, 0.23, 0.2, 0, 0.08, 0.02); P('head', cloth, 0.15, 0.03, 0.02, 0, 0.09, 0.125);
      for (const [s, d] of [['L', 1], ['R', -1]]) {
        P('upperArm' + s, cloth, 0.28, 0.1, 0.1, 0.14 * d, 0, 0); P('foreArm' + s, cloth, 0.26, 0.08, 0.08, 0.13 * d, 0, 0); P('hand' + s, skin, 0.16, 0.03, 0.08, 0.08 * d, 0, 0);
        P('thigh' + s, cloth, 0.15, 0.43, 0.16, 0, -0.21, 0); P('shin' + s, cloth, 0.11, 0.42, 0.12, 0, -0.21, 0); P('foot' + s, cloth, 0.1, 0.08, 0.26, 0, -0.05, 0.06);
      }
      const sockets = {}, fx = {};
      const fig = {
        id: base, costume: costume || def[3][0], root, bones, height: def[1], hipHeight: REST.hips[1] * k, scale: k,
        rest: Object.fromEntries(BONES.map(n => [n, bones[n].position.clone()])),
        socket(name) { if (!sockets[name]) { sockets[name] = socketFrame(name, k); bones[(SOCKETS[name] || SOCKETS.handR).bone].add(sockets[name]); } return sockets[name]; },
        attach(name, obj) { fig.socket(name).add(obj); return obj; },
        setFace(weights) {},            // {smile: 0.5, ...} plus 'blink'
        setMouth(open, shape) {},       // 0..1 and optional viseme
        setEffect(name, v) { fx[name] = v; cloth.emissive?.setRGB(name === 'flash' ? v : 0, (fx.code || 0) * 0.5 + (name === 'flash' ? v : 0), name === 'flash' ? v : 0); root.visible = !((fx.dissolve || 0) > 0.98); },
        setGlasses(on) {},
        setWind(v) {},
        update(dt, ctx) {},             // after the animator posed the bones: cloth, hair, face, twist bones
        teleport() {},                  // reset cloth
        setLod(n) {},
        dispose() { root.removeFromParent(); cloth.dispose(); },
      };
      return fig;
    },
    // Small hand props (HAND_PROPS). Origin at the grip, +Z forward, +Y up.
    prop(id) { if (!HAND_PROPS.includes(id)) return null; const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: id === 'pill_red' ? 0xff0000 : id === 'pill_blue' ? 0x0044ff : 0x333333 })); m.scale.set(0.04, 0.04, id.startsWith('pill') ? 0.03 : 0.14); if (id.startsWith('pill')) m.scale.set(0.012, 0.012, 0.025); const g = new THREE.Group(); g.add(m); return g; },
    // Cheap instanced background people. Returns {object, set(i, pos, yaw, phase), update(dt), dispose()}.
    crowd(n, o = {}) { const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.25, 1.2), new THREE.MeshStandardMaterial({ color: 0x333a38 }), n), m4 = new THREE.Matrix4(); return { object: mesh, count: n, set(i, p, yaw = 0) { m4.makeRotationY(yaw).setPosition(p[0], p[1] + 0.85, p[2]); mesh.setMatrixAt(i, m4); mesh.instanceMatrix.needsUpdate = true; }, update() {}, dispose() { mesh.removeFromParent(); } }; },
    dispose() {},
  };
}
