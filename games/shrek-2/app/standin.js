// Stand-in figures used until real characters exist, and as a fallback if one fails to load.
import * as THREE from '../vendor/three.module.min.js';
import { RIGS, SOCKETS } from '../core/rig.js';
import { who } from '../core/ids.js';
import { hash } from '../core/math.js';

export function buildRig(rig, k = 1) {
  const S = RIGS[rig], bones = {};
  for (const n of S.bones) { const b = (bones[n] = new THREE.Bone()), p = S.parent[n], r = S.rest[n], q = p ? S.rest[p] : [0, 0, 0]; b.name = n; b.position.set((r[0] - q[0]) * k, (r[1] - q[1]) * k, (r[2] - q[2]) * k); if (p) bones[p].add(b); }
  return bones;
}
export function socketNode(rig, name, k = 1) {
  const T = SOCKETS[rig] || SOCKETS.biped, s = T[name] || T.hand_r, o = new THREE.Object3D(); o.name = 'socket_' + name; o.position.fromArray(s.pos).multiplyScalar(k);
  if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up), x = new THREE.Vector3().crossVectors(y, z); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
  return { node: o, bone: s.bone };
}
const ball = new THREE.SphereGeometry(0.5, 14, 10), limb = new THREE.CapsuleGeometry(0.5, 1, 4, 10);
export function standIn(ref, o = {}) {
  const w = who(ref), h = w.height, rig = w.def.rig, root = new THREE.Group();
  const human = /human|ball/.test(w.look) && /shrek|fiona/.test(w.id);
  const col = new THREE.Color(human ? 0xc89878 : w.look === 'stallion' ? 0xf0f0f0 : w.def.color || new THREE.Color().setHSL((hash(w.id + w.look) % 360) / 360, 0.4, 0.45));
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.45), roughness: 0.8 });
  const add = (parent, geo, m, s, p, rz = 0) => { const x = new THREE.Mesh(geo, m); x.scale.set(...s); x.position.set(...p); x.rotation.z = rz; x.castShadow = true; parent.add(x); return x; };
  let bones = {}, k = h / 1.8;
  if (rig === 'biped') {
    bones = buildRig('biped', k); root.add(bones.hips); const f = w.def.build === 'heavy' && !human ? 1.5 : 1, B = (n, ...a) => add(bones[n], ...a);
    B('hips', ball, dark, [0.36 * f * k, 0.26 * k, 0.24 * f * k], [0, 0, 0]); B('spine', ball, mat, [0.38 * f * k, 0.5 * k, 0.26 * f * k], [0, 0.2 * k, 0]);
    B('head', ball, mat, [0.22 * k * (f > 1 ? 1.2 : 1), 0.26 * k, 0.24 * k], [0, 0.09 * k, 0.01]); B('head', ball, dark, [0.06 * k, 0.06 * k, 0.08 * k], [0, 0.08 * k, 0.13 * k]);
    for (const [s, d] of [['_l', 1], ['_r', -1]]) {
      B('upperarm' + s, limb, mat, [0.1 * f * k, 0.17 * k, 0.1 * f * k], [0.14 * d * k, 0, 0], Math.PI / 2); B('forearm' + s, limb, mat, [0.09 * f * k, 0.17 * k, 0.09 * f * k], [0.14 * d * k, 0, 0], Math.PI / 2);
      B('thigh' + s, limb, dark, [0.15 * f * k, 0.26 * k, 0.15 * f * k], [0, -0.21 * k, 0]); B('shin' + s, limb, dark, [0.12 * f * k, 0.26 * k, 0.12 * f * k], [0, -0.22 * k, 0]);
    }
  } else if (rig === 'quad') {
    k = h / 1.45; bones = buildRig('quad', k); root.add(bones.hips); const B = (n, ...a) => add(bones[n], ...a);
    B('spine', ball, mat, [0.45 * k, 0.5 * k, 1.25 * k], [0, 0, 0.12 * k]); B('neck', ball, mat, [0.22 * k, 0.6 * k, 0.28 * k], [0, 0.18 * k, 0.1 * k]); B('head', ball, mat, [0.24 * k, 0.28 * k, 0.55 * k], [0, -0.02 * k, 0.18 * k]);
    for (const s of ['_l', '_r']) { B('ear' + s, ball, dark, [0.06 * k, 0.3 * k, 0.1 * k], [0, 0.14 * k, 0]); for (const l of ['fleg1', 'bleg1']) B(l + s, limb, dark, [0.13 * k, 0.42 * k, 0.13 * k], [0, -0.4 * k, 0]); }
  } else { bones.hips = new THREE.Bone(); bones.head = new THREE.Bone(); bones.hips.add(bones.head); root.add(bones.hips); add(bones.hips, ball, mat, [h * 0.8, h * 0.8, h * 1.2], [0, h * 0.45, 0]); add(bones.head, ball, dark, [h * 0.4, h * 0.4, h * 0.4], [0, h * 0.75, h * 0.5]); }
  const sockets = {}, fx = {};
  const fig = {
    id: w.id, look: w.look, rig, root, bones, height: h, scale: k, rest: Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.position.clone()])),
    socket(n) { if (!sockets[n]) { if (RIGS[rig]) { const s = socketNode(rig, n, k); bones[s.bone].add(s.node); sockets[n] = s.node; } else { sockets[n] = new THREE.Object3D(); sockets[n].position.y = h * 0.6; root.add(sockets[n]); } } return sockets[n]; },
    attach(n, obj) { fig.socket(n).add(obj); return obj; },
    face(weights) {}, mouth(open, viseme) {},
    effect(n, v) { fx[n] = v; const e = Math.max(fx.flash || 0, fx.glow || 0, fx.morph || 0); mat.emissive.setScalar(e * 0.8); root.scale.setScalar(1 - 0.95 * Math.max(fx.dissolve || 0, fx.bubbles || 0)); },
    animate: rig === 'custom' ? (dt, a) => { bones.hips.position.y = Math.sin(a.g.time * 3) * h * 0.03; } : undefined,
    update(dt, ctx) {}, reset() {}, detail(n) {}, dispose() { root.removeFromParent(); mat.dispose(); dark.dispose(); },
  };
  return fig;
}
export function standInProp(id) {
  const g = new THREE.Group(), long = /sword|rapier|spear|halberd|pitchfork|club|axe|torch|broom|cane|wand|bow/.test(id), L = /spear|halberd|pitchfork|broom/.test(id) ? 1.8 : id === 'rapier' ? 0.45 : long ? 0.8 : 0.15;
  const m = new THREE.Mesh(new THREE.BoxGeometry(long ? 0.03 : 0.1, long ? 0.05 : 0.14, L), new THREE.MeshStandardMaterial({ color: /potion/.test(id) ? 0x60e0a0 : long ? 0xb0b0b8 : 0x9a7040, roughness: 0.5 })); m.position.z = long ? L / 2 : 0; g.add(m); return g;
}
export function standInCrowd(n, o = {}) {
  const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.25, 1.1, 4, 8).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), Math.max(1, n)), m = new THREE.Matrix4(), c = new THREE.Color();
  mesh.count = n; for (let i = 0; i < n; i++) { mesh.setColorAt(i, c.setHSL((i * 0.618) % 1, 0.4, 0.5)); const a = o.area; if (a) mesh.setMatrixAt(i, m.makeTranslation(a[0] + Math.random() * (a[2] - a[0]), o.y || 0, a[1] + Math.random() * (a[3] - a[1]))); }
  return { object: mesh, count: n, set(i, p, yaw = 0) { mesh.setMatrixAt(i, m.makeRotationY(yaw).setPosition(...p)); mesh.instanceMatrix.needsUpdate = true; }, mood(name) {}, update(dt) {}, dispose() { mesh.removeFromParent(); } };
}
