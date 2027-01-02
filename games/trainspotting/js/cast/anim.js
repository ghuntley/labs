// Skinned characters: clip blending, head tracking, reach and cloth sway.
import * as THREE from '../gfx/three.js';
import { pack, bytes, forget } from '../gfx/assets.js';
import { T as TUNE } from '../core/tuning.js';
import { ALIAS2, MORE_POSES, GRIP } from './moves.js';
import { Grip } from './grip.js';
import { dress, afterPose, undress, setFar, showFace } from './skin.js';
import { Face } from './face.js';
import { bindRig } from './move/ik.js';
import { addPack, dropPack, hasPack, packNames } from './move/track.js';
import { TRACKED } from './move/tracked.js';
import * as contact from './move/contact.js';

let RIG = null, ANIM = null;
const B = {};
let NB = 0, NT = 0;

export async function loadRig() {
  if (ANIM) return;
  const [rig, an] = await Promise.all([bytes('cast/rig.json').then(b => JSON.parse(new TextDecoder().decode(b))), pack('anims.bin')]);
  RIG = rig; NB = rig.bones.length; NT = an.tracks.length;
  rig.bones.forEach((b, i) => { B[b] = i; }); bindRig(rig);
  const rot = new Float32Array(an.v.rot.length); for (let i = 0; i < rot.length; i++) rot[i] = an.v.rot[i] / 32767;
  const root = new Float32Array(an.v.root.length); for (let i = 0; i < root.length; i++) root[i] = an.v.root[i] / 8000;
  ANIM = { clips: an.clips, rot, root };
  for (const k in an.clips) { const c = an.clips[k]; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps; c.name = k; }
  LEG0 = B.thighL; tmp = new Float32Array(NT * 4);
}
let LEG0 = 0, tmp = null;
// Fetches whatever this chapter's performances need (lip tracks and the like) before it plays.
export async function loadChapter(id) {
  if (!TRACKED.includes(id) || hasPack(id)) return;
  try { addPack(id, await pack(`move/${id}.bin`)); } catch (e) { console.warn(e); return; }
  for (const k of packNames()) if (packNames().length > 3 && k !== id) { dropPack(k); forget(`move/${k}.bin`); }
}

// Clip flags from tests/trainspotting/art/moves.py: floor, still, gaze, seat, up.
const find = (sex, name) => { const C = ANIM.clips; return C[name] || C[`${sex}_${name}`] || C[`m_${name}`] || C[`f_${name}`]; };
export const hasClip = n => !!(POSES[n] || ANIM && (find('m', n) || ALIAS2[n] && find('m', ALIAS2[n])));
export const clipDur = n => { const c = clipFor('m', POSES[n]?.base || n); return c ? c.dur : 1; };
export function clipFor(sex, name) { return find(sex, name) || ALIAS2[name] && find(sex, ALIAS2[name]) || find(sex, 'idle'); }
const gaitFor = (sex, name) => { const c = find(sex, 'g_' + name) || find(sex, name); return c?.speed ? c : find(sex, 'walk'); };
// Gaits that never break into a run.
const STEADY = /^(sneak|carry|stagger|limp|push|crawl|drag)$/;
// Above this speed an ordinary run becomes a sprint.
const SPRINT_MPS = 6.2;

const qd = new THREE.Quaternion(), qe = new THREE.Quaternion(), [V3a, V3b, V3c, V3d, V3e, V3f, V3g, V3h, V3i, V3j, V3k] = Array.from({ length: 11 }, () => new THREE.Vector3());
const ZAX = new THREE.Vector3(0, 0, 1), m4a = new THREE.Matrix4(), m4b = new THREE.Matrix4();
// Rotation carrying a limb that rests along X, with its reference axis (rx, ry, rz), onto `dir` and `ref`.
function basis(m, dir, ref) { const y = V3h.copy(ref).addScaledVector(dir, -ref.dot(dir)).normalize(); return m.makeBasis(dir, y, V3i.crossVectors(dir, y)); }
function aim(q, sg, dir, ref, rx, ry, rz) {
  basis(m4a, dir, ref); basis(m4b, V3j.set(sg, 0, 0), V3k.set(rx, ry, rz));
  return q.setFromRotationMatrix(m4a.multiply(m4b.transpose()));
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const tmpR = [0, 0, 0], qf = new THREE.Quaternion(), qg = new THREE.Quaternion();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function sample(c, t, out, root, w) {
  let f = t * c.fps, i0, i1;
  if (c.loop) { f = ((f % c.n) + c.n) % c.n; i0 = Math.floor(f); i1 = (i0 + 1) % c.n; }
  else { f = Math.min(Math.max(f, 0), c.n - 1); i0 = Math.floor(f); i1 = Math.min(i0 + 1, c.n - 1); }
  const u = f - i0, R = ANIM.rot, a0 = (c.s + i0) * NT * 4, b0 = (c.s + i1) * NT * 4;
  for (let b = 0; b < NT; b++) {
    const a = a0 + b * 4, o = b0 + b * 4, k = b * 4;
    let x = R[a], y = R[a + 1], z = R[a + 2], ww = R[a + 3];
    const s = x * R[o] + y * R[o + 1] + z * R[o + 2] + ww * R[o + 3] < 0 ? -u : u;
    x = x * (1 - u) + R[o] * s; y = y * (1 - u) + R[o + 1] * s; z = z * (1 - u) + R[o + 2] * s; ww = ww * (1 - u) + R[o + 3] * s;
    if (w < 1) {
      const sg = (x * out[k] + y * out[k + 1] + z * out[k + 2] + ww * out[k + 3] < 0 ? -w : w);
      x = out[k] * (1 - w) + x * sg; y = out[k + 1] * (1 - w) + y * sg; z = out[k + 2] * (1 - w) + z * sg; ww = out[k + 3] * (1 - w) + ww * sg;
    }
    const l = 1 / (Math.hypot(x, y, z, ww) || 1);
    out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = ww * l;
  }
  const r = ANIM.root, ra = (c.s + i0) * 3, rb = (c.s + i1) * 3;
  for (let i = 0; i < 3; i++) { const val = r[ra + i] + (r[rb + i] - r[ra + i]) * u; root[i] += (val - root[i]) * w; }
}

// Hand-set poses layered over or replacing clips. Euler XYZ in radians, in the T-pose frame.
const mirror = o => { const r = { ...o }; for (const k in o) if (k.endsWith('L')) { const [x, y, z] = o[k]; r[k.slice(0, -1) + 'R'] = [x, -y, -z]; } return r; };
// `reach` places each wrist in the frame of the upper chest: [wrist, elbow, fingers, palm, curl].
const both = ([w, e, f, p, c]) => { const m = v => [-v[0], v[1], v[2]]; return { L: [w, e, f, p, c], R: [m(w), m(e), m(f), m(p), c] }; };
export const POSES = {
  pray: { base: 'idle', full: mirror({ thighL: [-0.12, 0, 0.05], shinL: [1.62, 0, 0], footL: [0.6, 0, 0], spine: [0.08, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0] }),
    reach: both([[0.025, -0.08, 0.24], [0.6, -1, 0], [-0.05, 0.8, 0.6], [-1, 0, 0], 0.1]), y: 0.56 },
  kneelReach: { base: 'idle', full: mirror({ thighL: [-0.35, 0, 0.08], shinL: [1.85, 0, 0], footL: [0.6, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0] }),
    reach: both([[0.14, -0.22, 0.4], [0.6, -1, -0.2], [-0.2, -0.5, 1], [-0.4, -1, 0], 0.35]), y: 0.54 },
  // kneeling astride behind someone who leans back, hands on their shoulders
  kneelHold: { base: 'idle', full: mirror({ thighL: [-0.75, 0, 0.42], shinL: [2.1, 0, 0], footL: [0.5, 0, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0], head: [0.25, 0, 0] }),
    reach: both([[0.19, -0.2, 0.36], [0.8, -1, -0.2], [-0.3, -0.5, 1], [-0.5, -1, 0], 0.4]), y: 0.38 },
  bow: { base: 'idle', over: { spine: [0.15, 0, 0], head: [0.4, 0, 0] } },
  cradle: { base: 'idle', reach: { L: [[0.02, -0.23, 0.28], [0.6, -1, 0.1], [-1, 0.1, 0.1], [0, 1, -0.4], 0.45], R: [[-0.15, -0.22, 0.33], [-0.6, -1, 0], [1, 0.25, 0.1], [0, 0.4, -1], 0.4] } },
  embrace: { base: 'idle', over: { spine: [0.05, 0, 0], head: [0.1, 0.45, 0.1] },
    reach: { L: [[0.12, 0.06, 0.4], [1, -0.3, 0], [-1, 0.1, 0.3], [0, 0, -1], 0.4], R: [[-0.12, -0.08, 0.4], [-1, -0.5, 0], [1, 0.2, 0.3], [0, 0, -1], 0.4] } },
  torch: { base: 'idle', reach: { R: [[-0.3, 0.02, 0.3], [-0.8, -1, -0.3], [0.1, 0.15, 1], [1, 0, -0.1], 1.3] } },
  offer: { base: 'idle', reach: { R: [[-0.16, -0.14, 0.4], [-0.6, -1, -0.2], [0.1, 0.1, 1], [0.4, 1, 0], 0.25] } },
  feel: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.06, -0.3, 0.5], [-0.8, -1, -0.2], [0.6, 0.1, 0.8], [-0.3, 0, 1], 0.15] } },
  raise: { base: 'idle', reach: { R: [[-0.26, 0.36, 0.26], [-1, -0.5, 0], [-0.05, 1, 0.15], [0.3, 0, 1], 0.6] } },
  belly: { base: 'idle', reach: { L: [[0.17, -0.13, 0.29], [1, -0.6, -0.3], [-0.8, -0.2, 0.55], [-0.55, 0, -0.8], 0.3], R: [[-0.16, -0.25, 0.29], [-1, -0.6, -0.3], [0.8, 0.1, 0.55], [0.55, 0.2, -0.8], 0.3] } },
  // the two halves of a throw, and both arms spread to shoo something along
  windUp: { base: 'idle', over: { spine: [-0.06, -0.3, 0], chest: [-0.05, -0.2, 0] }, reach: { R: [[-0.36, 0.36, -0.02], [-1, -0.2, -0.2], [-0.1, 1, -0.3], [0.2, 0.2, 1], 0.7], L: [[0.22, -0.05, 0.36], [0.8, -0.8, 0], [0, 0.2, 1], [-1, 0, 0], 0.3] } },
  shoo: { base: 'idle', over: { spine: [0.08, 0, 0] }, reach: both([[0.46, 0.02, 0.3], [0.5, -1, -0.2], [0.5, 0.7, 0.5], [0, 0, 1], 0.15]) },
  pour: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.12, -0.12, 0.36], [-1, -0.4, -0.2], [0.5, 0, 1], [1, 0, -0.3], 0.9], L: [[0.06, -0.26, 0.34], [0.7, -1, -0.2], [-0.5, 0, 1], [-0.6, 0.8, 0], 0.6] } },
  // both arms thrown up
  aimUp: { base: 'idle', over: { chest: [-0.08, 0, 0], head: [-0.4, 0, 0] }, reach: both([[0.24, 0.6, 0.14], [1, -0.2, 0.3], [0, 1, 0.2], [-1, 0, 0], 1.25]) },
  hands: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: both([[0.09, -0.2, 0.3], [0.7, -1, -0.2], [-0.6, 0.1, 0.8], [-0.8, 0.5, 0], 0.55]) },
};

Object.assign(POSES, MORE_POSES);

// Arms of someone prancing in a ring: each style moves the wrists through a beat. [x, y, z] for the left wrist, mirrored.
const PRANCE = [
  (s, c, k) => [0.36 + 0.05 * c, 0.22 + 0.16 * s * k, 0.18],             // both arms pumping overhead
  (s, c, k) => [0.42 + 0.1 * s, 0.12 + 0.14 * c, 0.2 + 0.12 * s * k],    // swung wide
  (s, c, k) => [0.3, 0.05 + 0.22 * s * k, 0.36 - 0.1 * s * k],           // beating down in front
];

export class Actor {
  constructor(asset, id) {
    this.id = id; this.asset = asset; const d = asset.d; this.sex = d.sex || 'm';
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.root.userData.actor = this;
    if (d.tall) this.body.scale.setScalar(d.tall);
    this.own = d.idle || null; this.ownGait = d.gait || null; this.stoop = d.stoop || 0;
    this.bones = RIG.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.rest = d.joints.map(j => new THREE.Vector3(...j));
    this.bones.forEach((b, i) => {
      const p = RIG.parent[i];
      if (p < 0) { b.position.copy(this.rest[i]); this.body.add(b); }
      else { b.position.subVectors(this.rest[i], this.rest[p]); this.bones[p].add(b); }
    });
    this.hip = this.rest[0].y;
    const hj = this.rest[B.head], ey = d.eye || [0, hj.y + 0.1, hj.z + 0.085]; this.eye = [0, ey[1] - hj.y, ey[2] - hj.z];
    this.root.updateMatrixWorld(true);
    dress(this, asset);
    this.pose = new Float32Array(NT * 4); this.prev = new Float32Array(NT * 4); this.rp = [0, 1, 0]; this.prp = [0, 1, 0];
    this.cur = null; this.fade = 1; this.fadeDur = 0.3; this.t = Math.random() * 5; this.phase = Math.random();
    this.speed = 0; this.loco = true; this.gait = 'walk'; this.name = '';
    this.look = null; this.lookYaw = 0; this.lookPitch = 0; this.lookW = 0;
    this.talk = 0; this.talking = false; this.mood = {}; this.face = {}; this.blinkT = 0.5 + Math.random() * 3; this.blink = -1; this.lips = null; this.jaw = 1;
    this.glance = [0, 0]; this.glanceT = Math.random(); this.gaze = [0, 0]; this.gazeTo = [0, 0]; this.stress = 0; this.nod = 0; this.mouth = { open: 0, round: 0, wide: 0 };
    this.sway = new THREE.Vector2(); this.swayV = new THREE.Vector2(); this.last = new THREE.Vector3(); this.lean = 0; this.time = Math.random() * 10;
    this.props = {}; this.rate = 1; this.overlay = null; this.overW = 0;
    this.play('idle', 0);
  }

  play(name, fade = 0.35, { restart = false, rate = 1, then = null } = {}) {
    if (this.name === name && !restart) { this.rate = rate; return; }
    this.snapshot(fade);
    const was = this.under || (!this.loco && this.cur?.loop ? this.cur : null), wasT = this.under ? this.underT : this.t;
    this.name = name; this.def = POSES[name] || null; this.loco = false; this.under = null;
    const c = clipFor(this.sex, this.def ? this.def.base : name === 'idle' && this.own ? this.own : name);
    // someone seated gestures from the waist up
    if (c.up && was && (was.seat || was.low)) { this.under = was; this.underT = wasT; }
    this.cur = c;
    this.t = c.loop && !restart ? Math.random() * c.dur : 0; this.rate = rate; this.then = then;
    if (this.def?.full) this.t = 0;
  }
  move(fade = 0.25) { if (this.loco) return; this.snapshot(fade); this.loco = true; this.name = 'move'; this.def = null; this.then = null; this.under = null; }
  // Lays the upper body of a clip over the pose in hand, keeping its bearing in the world.
  upper(c, t, w) {
    sample(c, t, tmp, tmpR, 1);
    const P = this.pose;
    qa.fromArray(tmp, 0).multiply(qb.fromArray(tmp, 4)); qb.fromArray(P, 0).invert(); qa.premultiply(qb).toArray(tmp, 4);
    for (let b = B.spine; b < LEG0; b++) { qa.fromArray(P, b * 4).slerp(qb.fromArray(tmp, b * 4), w).toArray(P, b * 4); }
  }
  snapshot(fade) {
    if (this.cur || this.started) { this.prev.set(this.pose); this.prp = this.rp.slice(); this.fade = fade > 0 ? 0 : 1; this.fadeDur = fade || 1; }
    else this.fade = 1;
    this.started = true;
  }
  get done() { return !this.loco && this.cur && !this.cur.loop && this.t >= this.cur.dur; }
  hold(slot, obj, bone = 'handR', off = [0, 0, 0], rot = [0, 0, 0]) {
    if (this.props[slot]) { this.props[slot].removeFromParent(); delete this.props[slot]; }
    if (slot === 'h') this.grip = null;
    if (!obj) return null;
    const spec = slot === 'h' ? GRIP[obj.name] || {} : null;
    if (spec && !spec.fixed) { // placed afresh every frame
      obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.updateMatrix();
      this.grip = new Grip(obj, spec); this.gripW = 0; this.gripArms = null; this.body.add(obj); this.props[slot] = obj; this.gripNew = true; return obj;
    }
    obj.position.set(...off); obj.rotation.set(...rot); this.bones[B[bone]].add(obj); this.props[slot] = obj; return obj;
  }
  // Position and rotation of a bone in the frame of the body.
  fk(name, pos, rot) {
    pos.set(0, 0, 0); rot.identity();
    for (let i = B[name]; i >= 0; i = RIG.parent[i]) { const b = this.bones[i]; pos.applyQuaternion(b.quaternion).add(b.position); rot.premultiply(b.quaternion); }
    return pos;
  }
  dispose() { undress(this); }
  setFar(on) { setFar(this, on); }
  // Shows a face: weights by name from channels.js.
  showFace(W) { showFace(this, W); }
  bonePos(name, out = new THREE.Vector3()) { return this.bones[B[name]].getWorldPosition(out); }
  setOverlay(name) { if (name) { const o = POSES[name]; this.overlay = o?.over || null; this.reachOver = o?.reach || null; this.overClip = o?.clip ? find(this.sex, o.clip) : null; this.overName = name; } this.overOn = !!name; }
  // Two-bone reach: sets the arm so that the wrist lands on a point given from the upper chest.
  reach(r, w) {
    const put = (i, q) => { const c = qd.fromArray(this.pose, i * 4); c.slerp(q, w).toArray(this.pose, i * 4); };
    for (const s in r) {
      const sg = s === 'L' ? 1 : -1, U = B['upperArm' + s], F = B['foreArm' + s], S = B['shoulder' + s];
      const [to, pole, hand, palm, curl] = r[s], a = this.rest[F].distanceTo(this.rest[U]), b = this.rest[B['hand' + s]].distanceTo(this.rest[F]);
      const k = this.hip / 0.92;
      const d = V3a.set(to[0] * k, to[1] * k, to[2] * k).add(this.rest[B.upperChest]).sub(this.rest[U]);
      const len = Math.min(d.length(), (a + b) * 0.98); d.normalize();
      const along = (a * a - b * b + len * len) / (2 * len), out = Math.sqrt(Math.max(0, a * a - along * along));
      const n = V3b.set(...pole); n.addScaledVector(d, -n.dot(d)).normalize();
      const e = V3c.copy(d).multiplyScalar(along).addScaledVector(n, out).normalize();
      const f = V3d.copy(d).multiplyScalar(len).addScaledVector(e, -a).normalize();
      // the elbow bends about one axis, which in the T-pose is vertical
      const hinge = V3e.crossVectors(e, f); if (hinge.lengthSq() < 1e-6) hinge.crossVectors(n, d); hinge.normalize();
      aim(qa, sg, e, hinge, 0, -sg, 0);
      aim(qb, sg, f, hinge, 0, -sg, 0);
      aim(qe, sg, V3f.set(...hand).normalize(), V3g.set(...palm), 0, -1, 0);
      // share the twist of the wrist with the forearm
      V3g.set(0, -1, 0).applyQuaternion(qe);
      aim(qc, sg, f, V3g, 0, -1, 0); qb.slerp(qc, 0.6);
      qe.premultiply(qc.copy(qb).invert());
      qb.premultiply(qc.copy(qa).invert());
      put(S, qc.identity()); put(U, qa); put(F, qb); put(B['hand' + s], qe);
      put(B['fingers' + s], qc.setFromAxisAngle(ZAX, -sg * curl)); put(B['fingers2' + s], qc.setFromAxisAngle(ZAX, -sg * curl * 0.9));
      put(B['thumb' + s], qc.setFromAxisAngle(ZAX, -sg * curl * 0.4));
    }
  }

  update(dt) {
    this.time += dt;
    const P = this.pose, R = this.rp;
    // sideways travel, so that a keeper dives the way he is going
    const rp = this.root.position;
    if (dt > 0 && this.seen) {
      const ry = this.root.rotation.y, side = ((rp.x - this.seen.x) * Math.cos(ry) - (rp.z - this.seen.z) * Math.sin(ry)) / dt;
      if (!this.loco && this.name === 'save' && this.t < 0.15 && side < -1 && side > -30) this.cur = find(this.sex, 'saveR') || this.cur;
      this.climbT = (this.climbT || 0) + Math.min(0.2, Math.abs(rp.y - this.seen.y)) * 1.6;
    }
    (this.seen ||= new THREE.Vector3()).copy(rp);
    let clip = this.cur;
    // people on stage perform; figures baked for crowds only play their clips
    const live = !!this.person;
    const acts = live ? this.talking || !this.extra || this.person.reactN > 0 || !this.far && (this.farAt ?? 0) < 8 : this.talking;
    if (acts) this.perform(dt); else if (this.headAdd) this.headAdd[0] = this.headAdd[1] = this.headAdd[2] = 0;
    const forced = live ? contact.prepare(this, dt) : null, fc = forced && !this.def?.full ? clipFor(this.sex, forced) : null;
    if (fc !== (this.forced || null)) { this.snapshot(this.touching?.fresh ? 0 : 0.4); this.forced = fc; }
    if (fc) {
      this.forcedT = (this.forcedT || 0) + dt * (fc.speed ? Math.max(0.15, Math.min(1.6, this.speed / (fc.speed * this.hip))) : 1);
      sample(fc, this.forcedT, P, R, 1); clip = fc; this.t += dt;
    } else if (this.loco) {
      const sp = this.speed, s = this.sex, gait = this.gait;
      const idle = clipFor(s, this.idleClip || (gait === 'carry' ? 'carry' : this.own || 'idle'));
      const walk = gaitFor(s, gait === 'prance' ? 'jog' : gait === 'walk' && this.ownGait ? this.ownGait : gait);
      const run = STEADY.test(gait) ? walk : gaitFor(s, gait === 'prance' ? 'jog' : gait === 'sprint' || sp > SPRINT_MPS ? 'sprint' : 'run');
      const fast = gait === 'walk' && !this.ownGait ? gaitFor(s, 'walkFast') : walk;
      const ws = (walk.speed || 1) * this.hip, fs = (fast.speed || 1) * this.hip, rs = (run.speed || 1) * this.hip;
      let a = walk, b = fast, k = 0;
      if (sp > fs) { a = fast; b = run; k = Math.min(1, (sp - fs) / Math.max(0.1, (rs - fs) * 0.7)); }
      else k = Math.max(0, Math.min(1, (sp - ws) / Math.max(0.01, fs - ws)));
      // two-stride cycles keep step with one-stride ones
      const cyc = c => c.speed && c.dur > 2 && c.name !== 'push' ? 2 : 1, ca = cyc(a), cb = cyc(b);
      const cs = ((a.speed || 1) + ((b.speed || 1) - (a.speed || 1)) * k) * this.hip, dur = a.dur / ca + (b.dur / cb - a.dur / ca) * k;
      this.phase = (this.phase + dt * Math.max(sp, this.gait === 'prance' ? cs * 0.75 : 0.3) / cs / dur) % 2;
      this.t += dt;
      this.moveW = damp(this.moveW || 0, sp > 0.08 ? 1 : 0, 12, dt);
      sample(idle, this.t, P, R, 1);
      if (this.moveW > 0.01) {
        sample(a, (this.phase / ca % 1) * a.dur, P, R, this.moveW);
        if (k > 0.01 && b !== a) sample(b, (this.phase / cb % 1) * b.dur, P, R, k * this.moveW);
      }
      clip = this.moveW > 0.5 ? a : idle;
    } else {
      if (this.name === 'lieFront') this.cur = find(this.sex, { rifle: 'lieFrontAim', specs: 'lieFrontSpecs' }[this.grip?.kind]) || find(this.sex, 'lieFront');
      this.t += dt * this.rate;
      if (this.done && this.then) { const n = this.then; this.play(n); }
      clip = this.cur;
      if (this.under) {
        this.underT += dt; sample(this.under, this.underT, P, R, 1);
        this.upper(this.cur, this.t, 1);
      } else sample(this.cur, this.t, P, R, 1);
      if (this.def?.full) {
        for (let b = 0; b < NT; b++) { P[b * 4] = P[b * 4 + 1] = P[b * 4 + 2] = 0; P[b * 4 + 3] = 1; }
        for (const n in this.def.full) { qa.setFromEuler(e3.set(...this.def.full[n], 'YZX')); qa.toArray(P, B[n] * 4); }
        qa.setFromEuler(e3.set(0, 0, -0.5)); qa.toArray(P, B.fingersL * 4); qa.setFromEuler(e3.set(0, 0, 0.5)); qa.toArray(P, B.fingersR * 4);
        const t = this.time, live = this.eyesShut ? 0 : 1;
        qa.setFromEuler(e3.set(Math.sin(t * 1.6) * 0.02 * live, Math.sin(t * 0.7) * 0.03 * live, Math.sin(t * 0.5 + 1) * 0.015 * live)); qb.fromArray(P, B.chest * 4).multiply(qa).toArray(P, B.chest * 4);
        qa.setFromEuler(e3.set(Math.sin(t * 0.9 + 2) * 0.04 * live, Math.sin(t * 0.6) * 0.08 * live, 0)); qb.fromArray(P, B.head * 4).multiply(qa).toArray(P, B.head * 4);
        R[0] = 0; R[1] = this.def.y; R[2] = 0;
      }
      if (this.def?.over) this.applyOver(this.def.over, 1);
      if (this.def?.reach) this.reach(this.def.reach, 1);
    }
    const clasp = this.grip ? this.grip.curl : this.clasp;
    if (clasp && !(this.def?.reach)) { // fingers close round whatever the right hand carries
      qa.setFromAxisAngle(ZAX, clasp).toArray(P, B.fingersR * 4); qa.setFromAxisAngle(ZAX, clasp * 0.9).toArray(P, B.fingers2R * 4);
      qa.setFromAxisAngle(ZAX, clasp * 0.4).toArray(P, B.thumbR * 4);
    }
    if (this.grip) {
      const arms = this.overOn && this.reachOver && this.grip.kind !== 'both' ? null : this.grip.arms(this);
      if (arms) this.gripArms = arms;
      this.gripW = this.gripNew ? (arms ? 1 : 0) : damp(this.gripW, arms ? 1 : 0, 10, dt); this.gripNew = false;
      if (this.gripArms && this.gripW > 0.01) this.reach(this.gripArms, this.gripW);
    }
    this.overW = damp(this.overW, this.overOn ? 1 : 0, this.overOn ? 8 : this.cur && !this.cur.loop ? 25 : 6, dt);
    if (this.overClip && this.overW > 0.01) { sample(this.overClip, (this.climbT || 0) + this.time * 0.25, P, R, this.overW); if (this.overW > 0.5) clip = this.overClip; }
    if (this.overlay && this.overW > 0.01) this.applyOver(this.overlay, this.overW);
    this.pranceW = damp(this.pranceW || 0, this.prance != null && this.loco ? 1 : 0, 6, dt);
    if (this.pranceW > 0.01) this.prancing(this.pranceW);
    else if (this.reachOver && this.overW > 0.01 && this.grip?.kind !== 'both') {
      const t = this.time;
      if (this.overName === 'torch') { // the brand is never held quite still
        const [w, ...rest] = this.reachOver.R, lift = this.nod * 0.08;
        this.reach({ R: [[w[0] + Math.sin(t * 1.1) * 0.04, w[1] + Math.sin(t * 1.7 + 1) * 0.04 + lift, w[2] + Math.sin(t * 0.8 + 2) * 0.03], ...rest] }, this.overW);
      } else {
        this.reach(this.reachOver, this.overW);
        if (this.overName === 'cradle' && !(this.loco && this.speed > 0.2)) { // rocking a child
          const s = Math.sin(t * 2.2) * this.overW;
          this.applyOver({ spine: [0, 0.07 * s, 0.025 * s], chest: [0.01 * Math.cos(t * 4.4), 0.05 * s, 0.02 * s] }, 1);
        }
      }
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      const w = this.fade * this.fade * (3 - 2 * this.fade);
      for (let k = 0; k < NT * 4; k += 4) { qa.fromArray(this.prev, k); qb.fromArray(P, k); qa.slerp(qb, w).toArray(P, k); }
      for (let i = 0; i < 3; i++) R[i] = this.prp[i] + (R[i] - this.prp[i]) * w;
    }
    for (let b = 0; b < NT; b++) this.bones[b].quaternion.fromArray(P, b * 4);
    const h = this.bones[0];
    h.position.set(R[0] * this.hip, R[1] * this.hip, R[2] * this.hip);

    if (live) contact.trunk(this, dt);
    const down = !!clip?.floor;
    if (this.stoop && !down) { qa.setFromEuler(e3.set(this.stoop, 0, 0)); this.bones[B.chest].quaternion.multiply(qa); qa.setFromEuler(e3.set(-this.stoop * 0.7, 0, 0)); this.bones[B.neck].quaternion.multiply(qa); }
    if (this.lean) { qa.setFromEuler(e3.set(Math.abs(this.lean) * 0.2 + (this.pitchLean || 0), 0, -this.lean)); this.bones[B.spine].quaternion.premultiply(qa); }
    else if (this.pitchLean) { qa.setFromEuler(e3.set(this.pitchLean, 0, 0)); this.bones[B.spine].quaternion.premultiply(qa); }

    // head tracking
    let yaw = 0, pitch = 0, on = 0;
    this.gazeTo[0] = this.gazeTo[1] = 0;
    const gaze = (down || clip?.still ? 0 : clip?.gaze ?? 1) * (live && this.touching.plan ? this.touching.plan.look : 1);
    if (this.look && gaze > 0) {
      v3.copy(this.look); if (this.touching?.moved) this.body.worldToLocal(v3); else this.root.worldToLocal(v3); v3.y -= this.hip + 0.7 * (this.hip / 0.9) - (1 - R[1]) * this.hip;
      yaw = Math.atan2(v3.x, v3.z); pitch = -Math.atan2(v3.y, Math.hypot(v3.x, v3.z));
      if (Math.abs(yaw) < 2.1) {
        on = gaze; const y0 = yaw, p0 = pitch; yaw = Math.max(-1.2, Math.min(1.2, yaw)); pitch = Math.max(-0.5, Math.min(0.5, pitch));
        // the eyes run ahead of the head and finish what it leaves undone
        this.gazeTo[0] = y0 - this.lookYaw * this.lookW * 0.85; this.gazeTo[1] = p0 - this.lookPitch * this.lookW * 0.85;
      } else { yaw = pitch = 0; }
    }
    this.lookW = damp(this.lookW, on, 5, dt); this.lookYaw = damp(this.lookYaw, yaw, 6, dt); this.lookPitch = damp(this.lookPitch, pitch, 6, dt);
    if (this.lookW > 0.01) {
      // replace most of the clip's head motion with the tracked direction, allowing for the lean of the chest
      qf.identity(); for (let b = 0; b <= B.upperChest; b++) qf.multiply(this.bones[b].quaternion);
      qg.setFromEuler(e3.set(this.lookPitch, this.lookYaw, 0, 'YXZ')).premultiply(qf.invert());
      const turn = 2 * Math.acos(Math.min(1, Math.abs(qg.w))); if (turn > 1.3) qg.slerp(qa.identity(), 1 - 1.3 / turn);
      qb.identity().slerp(qg, 0.4);
      this.bones[B.neck].quaternion.slerp(qb, this.lookW * 0.85);
      qa.copy(this.bones[B.neck].quaternion).invert().multiply(qg);
      this.bones[B.head].quaternion.slerp(qa, this.lookW * 0.85);
    }
    // the head beats time with stressed syllables and carries the mood
    const H = this.headAdd;
    if (H && (live || this.talking) && !this.eyesShut) {
      const k = (down || this.def?.lie ? 0.35 : clip?.still ? 0.4 : 1) * (0.5 + 0.5 * (this.stage?.opts?.motion ?? 1));
      qa.setFromEuler(e3.set(H[0] * k * 0.35, H[1] * k * 0.35, H[2] * k * 0.35, 'YXZ')); this.bones[B.neck].quaternion.multiply(qa);
      qa.setFromEuler(e3.set(H[0] * k * 0.65, H[1] * k * 0.65, H[2] * k * 0.65, 'YXZ')); this.bones[B.head].quaternion.multiply(qa);
    }
    if (live) contact.limbs(this, dt);

    if (this.grip) this.grip.place(this, dt);
    if (this.hasCloth) this.cloth(dt);
    if (this.tether) this.drag(dt, clip);
    if (this.far) { this.farMesh.castShadow = this.meshes[0].castShadow; afterPose(this, dt); return; }
    if (!acts) {
      // bystanders further off move their faces less often
      this.faceAcc = (this.faceAcc || 0) + dt;
      if (this.faceAcc >= (live ? 0.1 : 0)) { this.perform(this.faceAcc); this.faceUpdate(this.faceAcc); this.faceAcc = 0; }
    } else this.faceUpdate(dt);
    afterPose(this, dt);
  }

  prancing(w) {
    const ph = this.phase * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph), f = PRANCE[(this.prance ?? this.pranceWas ?? 0) % PRANCE.length];
    if (this.prance != null) this.pranceWas = this.prance;
    const hop = Math.abs(Math.sin(ph));
    this.rp[1] += (hop - 0.5) * 0.07 * w;
    this.applyOver({ spine: [0.08 * hop, 0.18 * s, 0.08 * c], chest: [-0.06, 0.15 * s, 0.06 * c], head: [-0.15 * hop, -0.15 * s, 0.1 * c] }, w);
    const arm = k => { const [x, y, z] = f(s, c, k), g = k; return [[x * g, y, z], [g, -0.8, -0.2], [0.1 * g, 0.3 + 0.3 * s * k, 1], [-g, 0, 0], 1.2]; };
    this.reach({ L: arm(1), R: arm(-1) }, w);
  }

  applyOver(o, w) {
    for (const n in o) { const k = B[n] * 4; qa.setFromEuler(e3.set(o[n][0] * w, o[n][1] * w, o[n][2] * w, 'YZX')); qb.fromArray(this.pose, k).multiply(qa).toArray(this.pose, k); }
  }

  // A ball on a chain from one ankle: dragged along beside the foot, or left dangling when the foot is off the ground.
  drag(dt, clip) {
    const T = this.tether, ball = this.bones[B.skirtL], link = this.bones[B.skirtR], hip = this.bones[0];
    const a = this.fk(T.bone, V3a, qa); v3.fromArray(T.at).applyQuaternion(qa).add(a);
    // perched well above the ground (on top of a door, say), it hangs free
    const reachL = T.len + T.r, free = !!clip?.seat && this.root.position.y > 1, floor = free ? -9 : T.r, hang = free || v3.y > reachL + 0.12 ? 1 : 0;
    const to = V3b.set(v3.x + 0.2 * (1 - hang) + 0.04, Math.max(floor, v3.y - reachL), v3.z + 0.1 * (1 - hang) - 0.12 * (this.moveW || 0) * (this.loco ? 1 : 0));
    if (!this.ballAt || this.ballAt.distanceTo(to) > 1) this.ballAt = to.clone(); else this.ballAt.lerp(to, 1 - Math.exp(-8 * dt));
    const b = V3c.copy(this.ballAt).sub(v3); const l = b.length();
    if (l > reachL) b.multiplyScalar(reachL / l); else if (l < 0.15) b.set(0.15, -0.05, 0);
    b.add(v3); b.y = Math.max(b.y, floor); this.ballAt.copy(b);
    const inv = qb.copy(hip.quaternion).invert();
    ball.position.copy(b).sub(hip.position).applyQuaternion(inv); ball.quaternion.copy(inv);
    link.position.copy(v3).sub(hip.position).applyQuaternion(inv);
    const dir = V3d.subVectors(b, v3); dir.y += T.r; const len = Math.max(0.02, dir.length());
    link.quaternion.setFromUnitVectors(V3e.set(0, -1, 0), dir.normalize()).premultiply(inv); link.scale.set(1, len / T.len, 1);
  }

  cloth(dt) {
    // swing of each thigh in the hip frame
    const sw = b => { v3.set(0, -1, 0).applyQuaternion(this.bones[b].quaternion); return Math.atan2(-v3.z, -v3.y); };
    const l = sw(B.thighL), r = sw(B.thighR);
    const p = this.root.position;
    if (dt > 0) {
      v4.subVectors(p, this.last).divideScalar(dt); if (v4.lengthSq() > 400) v4.set(0, 0, 0);
      const c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y);
      const fz = v4.x * s + v4.z * c, fx = v4.x * c - v4.z * s;
      const tx = Math.max(-0.6, Math.min(0.6, fz * 0.09)) + Math.sin(this.time * 1.3) * 0.015, tz = Math.max(-0.4, Math.min(0.4, -fx * 0.08));
      const h = Math.min(dt, 0.05);
      this.swayV.x += ((tx - this.sway.x) * 60 - this.swayV.x * 7) * h; this.swayV.y += ((tz - this.sway.y) * 60 - this.swayV.y * 7) * h;
      this.sway.x += this.swayV.x * h; this.sway.y += this.swayV.y * h;
    }
    this.last.copy(p);
    const f = Math.min(l, r), bk = Math.max(l, r);
    this.bones[B.skirtF].rotation.set(f * 1.05 + Math.min(0, this.sway.x) * 0.5, 0, this.sway.y);
    this.bones[B.skirtB].rotation.set(Math.max(bk, (l + r) * 0.5) * 0.9 + Math.max(0, this.sway.x), 0, this.sway.y);
    this.bones[B.skirtL].rotation.set(l * 0.9 + this.sway.x * 0.5, 0, this.sway.y);
    this.bones[B.skirtR].rotation.set(r * 0.9 + this.sway.x * 0.5, 0, this.sway.y);
  }
}
Object.assign(Actor.prototype, Face);
