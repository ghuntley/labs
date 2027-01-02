// Review mannequin on the canonical rig. Left limbs are tinted warm and right limbs cool so sides read at a glance.
import * as THREE from '../../../../games/the-matrix/vendor/three.module.min.js';
import { BONES, PARENT, REST, SOCKETS } from '../../../../games/the-matrix/core/rig.js';

export function mannequin(o = {}) {
  const root = new THREE.Group(), bones = {};
  for (const n of BONES) {
    const b = new THREE.Bone(); b.name = n; bones[n] = b; const p = PARENT[n], r = REST[n], q = p ? REST[p] : [0, 0, 0];
    b.position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]); if (p) bones[p].add(b);
  }
  root.add(bones.hips);
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05 });
  const body = mat(o.color ?? 0x9a9c98), dark = mat(0x3a3c40), skin = mat(0xc8a890);
  const side = { L: mat(o.left ?? 0xc07850), R: mat(o.right ?? 0x5088c0) };
  const sph = new THREE.SphereGeometry(1, 20, 14);
  const add = (b, g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.castShadow = true; bones[b].add(me); return me; };
  const limb = (b, child, r0, r1, m, ext = null) => {
    const d = ext || new THREE.Vector3(...REST[child]).sub(new THREE.Vector3(...REST[b])), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, 14, 1); g.translate(0, L / 2, 0);
    const me = add(b, g, m); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    add(b, sph, m, 0, 0, 0, r0, r0, r0);
  };
  add('hips', sph, dark, 0, -0.01, 0, 0.165, 0.12, 0.115);
  add('spine', sph, body, 0, 0.07, 0, 0.145, 0.13, 0.1);
  add('chest', sph, body, 0, 0.08, 0.005, 0.165, 0.14, 0.115);
  add('upperChest', sph, body, 0, 0.06, 0, 0.19, 0.11, 0.115);
  add('upperChest', sph, dark, 0, 0.06, 0.1, 0.06, 0.06, 0.03);
  limb('neck', 'head', 0.055, 0.05, skin);
  add('head', sph, skin, 0, 0.09, 0.02, 0.078, 0.108, 0.098);
  add('head', sph, skin, 0, 0.02, 0.05, 0.058, 0.06, 0.065);
  add('head', sph, dark, 0, 0.085, 0.105, 0.06, 0.018, 0.02);
  add('head', sph, skin, 0, 0.055, 0.12, 0.014, 0.022, 0.018);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const m = side[s];
    limb('shoulder' + s, 'upperArm' + s, 0.05, 0.05, body);
    limb('upperArm' + s, 'foreArm' + s, 0.052, 0.04, m);
    limb('foreArm' + s, 'hand' + s, 0.04, 0.03, m);
    add('hand' + s, sph, skin, 0.05 * k, 0, 0, 0.055, 0.017, 0.043);
    for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const r = f === 'thumb' ? 0.011 : 0.009;
      limb(f + '1' + s, f + '2' + s, r, r, skin); limb(f + '2' + s, f + '3' + s, r, r * 0.9, skin);
      const d = new THREE.Vector3(...REST[f + '3' + s]).sub(new THREE.Vector3(...REST[f + '2' + s])).multiplyScalar(0.8);
      limb(f + '3' + s, null, r * 0.9, r * 0.7, skin, d);
    }
    limb('thigh' + s, 'shin' + s, 0.085, 0.058, m);
    limb('shin' + s, 'foot' + s, 0.056, 0.04, m);
    add('foot' + s, sph, dark, 0, 0, 0, 0.042, 0.042, 0.042);
    const fg = new THREE.BoxGeometry(0.09, 0.07, 0.19); add('foot' + s, fg, m, 0, -0.055, 0.035);
    add('toe' + s, new THREE.BoxGeometry(0.09, 0.035, 0.08), dark, 0, 0, 0.04);
  }
  const sockets = {};
  const fig = {
    id: 'mannequin', root, bones, height: 1.8, hipHeight: 0.98, scale: 1,
    rest: Object.fromEntries(BONES.map(n => [n, bones[n].position.clone()])),
    socket(name) {
      if (!sockets[name]) {
        const s = SOCKETS[name], ob = new THREE.Object3D(); ob.position.fromArray(s.pos);
        if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up), x = new THREE.Vector3().crossVectors(y, z); ob.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
        bones[s.bone].add(ob); sockets[name] = ob;
      }
      return sockets[name];
    },
    attach(n, ob) { fig.socket(n).add(ob); return ob; },
    setFace() {}, setMouth() {}, setEffect() {}, setGlasses() {}, setWind() {}, update() {}, teleport() {}, setLod() {}, dispose() { root.removeFromParent(); },
  };
  return fig;
}
