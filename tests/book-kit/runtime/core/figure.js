// The Figure every character module works on. cast creates it; anim, face and attire drive it.
// See CONTRACT.md, "Characters".
import * as THREE from '../three.js';
import { BONES, PARENTS, BONE, makePose } from './rig.js';

export class Figure {
  // joints: Float32Array(BONES.length*3) of bind positions in model space.
  constructor({ id = '', joints, height = 1.75, meta = {} } = {}) {
    this.id = id; this.meta = meta; this.height = height;
    this.root = new THREE.Group(); this.root.name = id;
    this.joints = joints; this.hipHeight = joints[BONE.hips * 3 + 1];
    this.bones = BONES.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bones.forEach((b, i) => {
      const p = PARENTS[i], j = joints;
      b.position.set(j[i * 3] - (p < 0 ? 0 : j[p * 3]), j[i * 3 + 1] - (p < 0 ? 0 : j[p * 3 + 1]), j[i * 3 + 2] - (p < 0 ? 0 : j[p * 3 + 2]));
      (p < 0 ? this.root : this.bones[p]).add(b);
    });
    this.extra = [];                 // per-asset bones (hair, cloth, props), driven by attire
    this.pose = makePose();          // written by anim (or a host bridge)
    this.face = {};                  // channel -> weight 0..1, written by face. Channels: VISEMES and SHAPES
    this.gaze = { yaw: 0, pitch: 0 };// eye rotation in radians relative to the head, written by face
    this.look = null;                // world-space Vector3 the head should turn to, read by anim
    this.intent = {};                // performance hints from face to anim: { mood, energy, speaking, gesture, beat }
    this.lod = 0; this.light = null;
    this.stages = { anim: [], face: [], post: [], apply: [] };
    this.measures = meta.measures || {}; this.landmarks = meta.landmarks || {}; this.colliders = meta.colliders || [];
    this.meshes = []; this.parts = {}; this.skeleton = null;
    this.shapes = new Set(meta.shapes || []);
    this.faceState = { jaw: 0, blinkL: 0, blinkR: 0, gaze: { yaw: 0, pitch: 0 }, weights: {} };
    this.state = {}; this.cut = 0; this.autoLids = true;
    this._sockets = {}; this._order = new Map();
  }
  bone(n) { return this.bones[BONE[n]] || this.extra.find(b => b.name === n); }
  // stage: 'anim' (writes pose) -> 'face' (writes face, gaze, intent; may add to pose) -> pose applied
  //     -> 'post' (IK in world space, secondary motion) -> 'apply' (face weights and light to materials)
  // Hooks in one stage run by ascending `order`, then in the order added.
  on(stage, fn, order = 0) {
    const a = this.stages[stage]; this._order.set(fn, order);
    let i = a.length; while (i > 0 && (this._order.get(a[i - 1]) || 0) > order) i--;
    a.splice(i, 0, fn);
    return () => { const k = a.indexOf(fn); if (k >= 0) a.splice(k, 1); this._order.delete(fn); };
  }
  applyPose() {
    const { q, hips } = this.pose, j = this.joints, k = this.hipHeight;
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.fromArray(q, i * 4);
    this.bones[0].position.set(j[0] + hips[0] * k, j[1] + hips[1] * k, j[2] + hips[2] * k);
  }
  update(dt) {
    const S = this.stages;
    for (const f of S.anim) f(dt, this);
    for (const f of S.face) f(dt, this);
    this.applyPose();
    for (const f of S.post) f(dt, this);
    for (const f of S.apply) f(dt, this);
  }
  worldOf(n, out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.bone(n).getWorldPosition(out); }
  setLight(sample) { this.light = sample; }
  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; }

  // Bind position of any bone in model space.
  bindOf(n, out = new THREE.Vector3()) {
    const i = BONE[n]; if (i !== undefined) return out.fromArray(this.joints, i * 3);
    const b = this.bone(n); return b?.userData.bind ? out.fromArray(b.userData.bind) : out.set(0, 0, 0);
  }
  addBone(name, parent, pos, data = {}) {
    const have = this.bone(name); if (have) return have;
    const p = this.bone(parent) || this.bones[0], b = new THREE.Bone(); b.name = name;
    b.position.fromArray(pos).sub(this.bindOf(p.name)); Object.assign(b.userData, data); b.userData.bind = [...pos];
    p.add(b); this.extra.push(b); return b;
  }
  // An Object3D that follows a named socket (or bone).
  socket(name) {
    if (this._sockets[name]) return this._sockets[name];
    const s = this.meta.sockets?.[name];
    if (!s) return this.bone(name) || this.root;
    const o = new THREE.Object3D(); o.name = 'socket:' + name;
    o.position.fromArray(s.pos).sub(this.bindOf(s.bone)); if (s.rot) o.quaternion.fromArray(s.rot);
    (this.bone(s.bone) || this.bones[0]).add(o); return (this._sockets[name] = o);
  }
  // World position of a landmark in the current pose.
  landmark(name, out = new THREE.Vector3()) {
    const p = this.landmarks[name]; if (!p) return this.bone(name) ? this.worldOf(name, out) : this.root.getWorldPosition(out);
    const bn = this.meta.lmbone?.[name] || 'head', b = this.bone(bn) || this.bones[0];
    this.root.updateMatrixWorld(true);
    return out.fromArray(p).sub(this.bindOf(b.name, _v)).applyMatrix4(b.matrixWorld);
  }
  set(name, value) { this.state[name] = value; return this; }
  get(name) { return this.state[name] ?? 0; }
  hit() { return this; }
  setLod(n) { this.fixedLod = n; if (n != null) this.lod = n; return this; }
  hide() { return this; }
  addPart(desc) { if (desc.object) (this.bone(desc.bone) || this.root).add(desc.object); return (this.parts[desc.name] = desc); }
  removePart(name) { this.parts[name]?.object?.removeFromParent(); delete this.parts[name]; }
  teleport() { this.cut++; return this; }
  dispose() { this.root.removeFromParent(); this.disposed = true; }
}
const _v = new THREE.Vector3();

// A plain mannequin on plausible joints, for developing against before real bodies exist.
export function mannequin(height = 1.75) {
  const s = height / 1.75, J = { hips: [0, 0.98, 0], spine: [0, 1.08, 0], chest: [0, 1.2, 0], chest2: [0, 1.32, 0], neck: [0, 1.48, -0.01], head: [0, 1.58, 0],
    eyeL: [0.032, 1.68, 0.08], eyeR: [-0.032, 1.68, 0.08], jaw: [0, 1.62, 0.01] };
  const L = { clav: [0.03, 1.43, 0], ua: [0.18, 1.43, -0.01], uatwist: [0.3, 1.43, -0.01], fa: [0.46, 1.43, -0.01], twist: [0.6, 1.43, -0.01], hand: [0.72, 1.43, -0.01],
    th: [0.09, 0.93, 0], thtwist: [0.09, 0.72, 0], sh: [0.09, 0.51, 0], ft: [0.09, 0.08, -0.03], toe: [0.09, 0.02, 0.1] };
  [['thumb', 0.05, 0.74], ['idx', 0.025, 0.81], ['fing', 0.005, 0.815], ['ring', -0.015, 0.81], ['pinky', -0.033, 0.8]].forEach(([f, z, x]) =>
    ['', '2', '3'].forEach((n, i) => { L[f + n] = [x + i * 0.03, 1.425, z - 0.01]; }));
  for (const [n, v] of Object.entries(L)) { J[n + 'L'] = v; J[n + 'R'] = [-v[0], v[1], v[2]]; }
  const f = new Figure({ id: 'mannequin', height, joints: Float32Array.from(BONES.flatMap(n => J[n].map(v => v * s))) });
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.6 });
  for (let i = 1; i < 26; i++) {
    const c = f.bones[i], len = c.position.length(); if (len < 0.05) continue;
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(Math.min(0.07, len * 0.22) * s + 0.01, len, 4, 10), mat);
    m.position.copy(c.position).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.position.clone().normalize());
    m.castShadow = true; f.bones[PARENTS[i]].add(m);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 20, 14), mat); head.scale.set(0.85, 1.1, 1); head.position.set(0, 0.09 * s, 0.02 * s); f.bone('head').add(head);
  return f;
}
