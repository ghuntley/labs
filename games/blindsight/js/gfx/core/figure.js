// The human figure that cast builds and act drives. See tests/blindsight/CONTRACT.md, "Characters".
import * as THREE from '../three.js';
import { BONES, PARENTS, BONE, makePose } from './rig.js';
import { makeSample } from './lighting.js';

export class Body {
  // joints: Float32Array(BONES.length*3) of bind positions in model space.
  constructor({ id = '', joints, height = 1.75, meta = {}, o = {} }) {
    this.id = id; this.meta = meta; this.o = o; this.height = height;
    this.root = new THREE.Group(); this.root.name = id;
    this.joints = joints; this.hipHeight = joints[BONE.hips * 3 + 1];
    this.bones = BONES.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => {
      const p = PARENTS[i], j = joints;
      b.position.set(j[i * 3] - (p < 0 ? 0 : j[p * 3]), j[i * 3 + 1] - (p < 0 ? 0 : j[p * 3 + 1]), j[i * 3 + 2] - (p < 0 ? 0 : j[p * 3 + 2]));
      (p < 0 ? this.root : this.bones[p]).add(b);
    });
    this.extra = {};                  // per-asset bones (hair, cloth, props)
    this.pose = makePose();           // written by act
    this.face = {};                   // channel (VISEMES, SHAPES) -> 0..1, written by act
    this.gaze = { yaw: 0, pitch: 0 }; // eye rotation relative to the head, radians; yaw + toward the figure's left, pitch + up
    this.intent = {};                 // { mood, energy, speaking, listening, gesture, beat }
    this.fx = { ghost: o.ghost || 0, meat: 0, hit: 0, aura: 0, dissolve: 0, pulse: 0, auraColor: new THREE.Color(o.aura ?? 0x9ab8ff) };
    this.light = makeSample();
    this.state = {};                  // the latest update state from the View
    this.lod = 0; this.init = false;
    this.eyeH = meta.eye ? meta.eye[1] : joints[BONE.eyeL * 3 + 1];
    this.stages = { anim: [], face: [], post: [], apply: [] };
  }
  bone(n) { return this.bones[BONE[n]] || this.extra[n]; }
  addBone(name, parent, pos) {
    const b = new THREE.Bone(), p = this.bone(parent), i = BONE[parent], j = this.joints; b.name = name;
    const q = i !== undefined ? [j[i * 3], j[i * 3 + 1], j[i * 3 + 2]] : p.userData.bind;
    b.position.set(pos[0] - q[0], pos[1] - q[1], pos[2] - q[2]); b.userData.bind = pos; p.add(b); this.extra[name] = b; return b;
  }
  // 'anim' writes pose -> 'face' writes face, gaze, intent -> pose applied -> 'post' (IK, secondary motion) -> 'apply' (to materials)
  on(stage, fn) { this.stages[stage].push(fn); return () => { const a = this.stages[stage]; a.splice(a.indexOf(fn), 1); }; }
  applyPose() {
    const { q, hips } = this.pose, j = this.joints, k = this.hipHeight;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.fromArray(q, i * 4);
    this.bones[0].position.set(j[0] + hips[0] * k, j[1] + hips[1] * k, j[2] + hips[2] * k);
  }
  // ---- the interface the View drives
  set ghost(v) { this.fx.ghost = v; } set meat(v) { this.fx.meat = v; } set hit(v) { this.fx.hit = v; }
  set aura(v) { this.fx.aura = v; } set dissolve(v) { this.fx.dissolve = v; } set pulse(v) { this.fx.pulse = v; }
  setAura(c) { this.fx.auraColor.set(c); }
  act(clip) { this.onAct?.(clip); }
  headPos(out) { return this.bone('head').getWorldPosition(out); }
  eyePos(out) { const a = this.bone('eyeL').getWorldPosition(out), b = this.bone('eyeR').getWorldPosition(_v); return a.add(b).multiplyScalar(0.5); }
  setLight(s) { this.light = s; }
  update(dt, s) {
    this.state = s; const S = this.stages;
    for (const f of S.anim) f(dt, this, s);
    for (const f of S.face) f(dt, this, s);
    this.applyPose();
    for (const f of S.post) f(dt, this, s);
    for (const f of S.apply) f(dt, this, s);
    this.init = true;
  }
  dispose() { this.onDispose?.(); this.root.removeFromParent(); }
}
const _v = new THREE.Vector3();

// Plausible joints, for working before real bodies exist.
export function mannequinJoints(height = 1.75) {
  const s = height / 1.75, J = { hips: [0, 0.98, 0], spine: [0, 1.08, 0], chest: [0, 1.2, 0], chest2: [0, 1.32, 0], neck: [0, 1.48, -0.01], head: [0, 1.58, 0],
    eyeL: [0.032, 1.68, 0.08], eyeR: [-0.032, 1.68, 0.08], jaw: [0, 1.62, 0.01] };
  const L = { clav: [0.03, 1.43, 0], ua: [0.18, 1.43, -0.01], uatwist: [0.3, 1.43, -0.01], fa: [0.46, 1.43, -0.01], twist: [0.6, 1.43, -0.01], hand: [0.72, 1.43, -0.01],
    th: [0.09, 0.93, 0], thtwist: [0.09, 0.72, 0], sh: [0.09, 0.51, 0], ft: [0.09, 0.08, -0.03], toe: [0.09, 0.02, 0.1] };
  [['thumb', 0.05, 0.74], ['idx', 0.025, 0.81], ['fing', 0.005, 0.815], ['ring', -0.015, 0.81], ['pinky', -0.033, 0.8]].forEach(([f, z, x]) =>
    ['', '2', '3'].forEach((n, i) => { L[f + n] = [x + i * 0.03, 1.425, z - 0.01]; }));
  for (const [n, v] of Object.entries(L)) { J[n + 'L'] = v; J[n + 'R'] = [-v[0], v[1], v[2]]; }
  return Float32Array.from(BONES.flatMap(n => J[n].map(v => v * s)));
}
export function mannequin(height = 1.75, o = {}) {
  const f = new Body({ id: 'mannequin', height, joints: mannequinJoints(height), o });
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.6 });
  for (let i = 1; i < 26; i++) {
    const c = f.bones[i], len = c.position.length(); if (len < 0.05) continue;
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.019 + len * 0.22, len, 4, 10), mat);
    m.position.copy(c.position).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.position.clone().normalize());
    m.castShadow = true; f.bones[PARENTS[i]].add(m);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1 * height / 1.75, 20, 14), mat); head.scale.set(0.85, 1.1, 1); head.position.set(0, 0.09, 0.02); f.bone('head').add(head);
  return f;
}
