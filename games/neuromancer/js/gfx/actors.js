// Skinned people on a shared rig. Model space: +y up, facing +z, feet at the origin.
// The first 26 bones follow animation clips; fingers, forearm twist, eyes and hair are driven here.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, sat, rng, wrap } from '../../core/util.js';
import { loadPack } from './assets.js';
import { LITE } from './materials.js';
import { loadDef, geometryFor, undelta, CASTCFG, trimBodies } from './cast/body.js';
import { castUniforms, castMaterials } from './cast/shade.js';
import { legacyLight } from './cast/light.js';
import { Face, lineInfo, loadLips } from './cast/face.js';
import { T as TUNE, FEEL } from '../../core/tuning.js';

export const LIB = { clips: null };
let NB = 26, PAR = [], B = {}, RIG = [], RPAR = [], UPPER, ARMSUP, LEFTARM, TMP, TMP2;

export function setClips(pk) {
  const { bones, par, clips } = pk.meta, m = pk.meta;
  NB = bones.length; PAR = par; RIG = m.rig || bones; RPAR = m.rigPar || par; B = Object.fromEntries(RIG.map((b, i) => [b, i]));
  const n = m.dq[1] / (NB * 4);
  LIB.q = Float32Array.from(undelta(pk.i16(m.dq), n, NB * 4), v => v / 32767); LIB.h = Float32Array.from(undelta(pk.i16(m.dh), n, 3), v => v / 32767 * 4);
  LIB.clips = clips; LIB.B = B; LIB.bones = bones;
  UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  ARMSUP = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing)/.test(b) ? 1 : b === 'chest2' ? 0.6 : b === 'chest' ? 0.3 : 0));
  LEFTARM = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing).*L$/.test(b) ? 1 : 0));
  TMP = newPose(); TMP2 = newPose();
}
export const loadClips = () => LIB.clipJob ||= loadPack('anim.bin').then(setClips).catch(e => { LIB.clipJob = null; throw e; });

export function loadBody(name) {
  if (!LITE.on) loadLips();
  return Promise.all([loadClips(), loadDef(name)]).then(([, d]) => d);
}
export const trimCast = trimBodies;

// ------------------------------------------------------------------ pose maths
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const copyPose = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : sat(t / c.d);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = B[bone] * 4, bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);

const _q = new THREE.Quaternion(), _w = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const worldQ = (P, i, out) => { out.fromArray(P.q, i * 4).normalize(); for (let k = PAR[i]; k >= 0; k = PAR[k]) out.premultiply(_q.fromArray(P.q, k * 4).normalize()); return out; };
// Point a limb (bind direction `bind`) along a direction in model space.
function aimLimb(P, bone, bind, x, y, z) {
  const i = B[bone]; worldQ(P, PAR[i], _w).invert();
  _w.multiply(_q.setFromUnitVectors(_a.set(...bind), _b.set(x, y, z).normalize())).toArray(P.q, i * 4);
}
// Sitting on the floor or a mattress: one knee drawn up, the other leg folded in front.
function floorSit(P) {
  P.h[1] = 0.14; rx(P, 'spine', 0.12); rx(P, 'chest', 0.06);
  const down = [0, -1, 0];
  aimLimb(P, 'thL', down, 0.22, 0.62, 0.75); aimLimb(P, 'shL', down, 0.02, -0.93, 0.36); aimLimb(P, 'ftL', [0, 0, 1], 0.1, 0, 1);
  aimLimb(P, 'thR', down, -0.45, 0.02, 0.89); aimLimb(P, 'shR', down, 0.6, -0.08, 0.8); aimLimb(P, 'ftR', [0, 0, 1], 0.6, 0.1, 0.8);
}

// Position and orientation of a bone in model space.
function place(P, def, i, pos, q) {
  const J = def.J, p = PAR[i];
  if (p < 0) { pos.set(P.h[0] * def.leg, P.h[1] * def.leg, P.h[2] * def.leg + J[2]); return q.fromArray(P.q, i * 4).normalize(); }
  place(P, def, p, pos, q);
  pos.add(_a.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]).applyQuaternion(q));
  return q.multiply(_q.fromArray(P.q, i * 4).normalize());
}
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const basis = (x, y, out) => { _x.copy(x).normalize(); _z.crossVectors(_x, y).normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
// Rotation taking the bind frame (bx, by) onto the posed frame (x, y).
const _b0 = new THREE.Quaternion();
const turnTo = (bx, by, x, y, out) => basis(x, y, out).multiply(basis(bx, by, _b0).invert());

// Where a telephone receiver sits against the right ear, in the head's bind space.
function receiverAt(def) {
  const [, ey, ez] = def.eye, w = clamp(def.hd?.[0] || 0.09, 0.075, 0.095);
  const ear = new THREE.Vector3(-w - 0.012, ey - 0.012, ez - 0.085), mouth = new THREE.Vector3(-w + 0.012, ey - 0.115, ez + 0.035);
  const up = ear.clone().sub(mouth).normalize(), face = new THREE.Vector3(1, 0, -0.25);
  const side = new THREE.Vector3().crossVectors(face, up).normalize(); face.crossVectors(up, side);
  // local frame: +x toward the face, +y toward the ear
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, up, side));
  return { at: ear.add(mouth).multiplyScalar(0.5), q };
}
const IK = { s: new THREE.Vector3(), h: new THREE.Vector3(), t: new THREE.Vector3(), e: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(),
  qc: new THREE.Quaternion(), qh: new THREE.Quaternion(), qt: new THREE.Quaternion(), qu: new THREE.Quaternion(), qf: new THREE.Quaternion() };
// The grip on the receiver, in the receiver's frame: wrist position and hand orientation.
export function grip(def) {
  if (def.grip) return def.grip;
  const R = receiverAt(def);
  // bind hand: fingers along -x, palm toward -y, thumb toward +z. Here the palm faces the head and the fingers run up and back.
  const fingers = new THREE.Vector3(0, 0.75, 0.66).normalize(), palm = new THREE.Vector3(1, 0, 0);
  const q = turnTo(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0), fingers, palm, new THREE.Quaternion());
  const wrist = fingers.clone().multiplyScalar(-0.085).addScaledVector(palm, -0.045); wrist.y -= 0.01;
  return def.grip = { R, q, wrist };
}
function toEar(P, def, w) {
  const J = def.J, G = grip(def), { s, h, t, e, d, n, u, f, qc, qh, qt, qu, qf } = IK;
  copyPose(TMP, P);
  place(P, def, B.head, h, qh);
  qt.copy(qh).multiply(G.R.q);
  t.copy(G.wrist).applyQuaternion(qt).add(u.copy(G.R.at).sub(f.set(J[B.head * 3], J[B.head * 3 + 1], J[B.head * 3 + 2])).applyQuaternion(qh)).add(h);
  qt.multiply(G.q);
  place(P, def, B.clavR, s, qc);
  const off = (i, o) => o.set(J[i * 3] - J[PAR[i] * 3], J[i * 3 + 1] - J[PAR[i] * 3 + 1], J[i * 3 + 2] - J[PAR[i] * 3 + 2]);
  s.add(off(B.uaR, u).applyQuaternion(qc));
  const L1 = off(B.faR, u).length(), L2 = off(B.handR, f).length();
  d.subVectors(t, s); const len = clamp(d.length(), 0.1, (L1 + L2) * 0.995); d.normalize();
  n.set(-0.15, -1, 0.5).applyQuaternion(qc); n.addScaledVector(d, -n.dot(d)).normalize();
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
  e.copy(s).addScaledVector(d, a).addScaledVector(n, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
  t.copy(s).addScaledVector(d, len);
  // in the bind pose the elbow bends toward +z
  const hinge = new THREE.Vector3().crossVectors(d, n).negate(), bindHinge = new THREE.Vector3(0, 1, 0);
  const bu = off(B.faR, new THREE.Vector3()), bf = off(B.handR, new THREE.Vector3());
  turnTo(bu, bindHinge, u.subVectors(e, s), hinge, qu);
  turnTo(bf, bindHinge, f.subVectors(t, e), hinge, qf);
  const set = (b, parent, world) => _q.copy(parent).invert().multiply(world).toArray(P.q, B[b] * 4);
  set('uaR', qc, qu); set('faR', qu, qf); set('handR', qf, qt);
  for (const [b, c] of [['fingR', 1.05], ['fing2R', 1.1]]) _q.setFromAxisAngle(_a.set(0, 0, 1), c).toArray(P.q, B[b] * 4);
  for (const b of ['uaR', 'faR', 'handR', 'fingR', 'fing2R']) {
    const o = B[b] * 4; _q.fromArray(TMP.q, o).slerp(_w.fromArray(P.q, o), w).toArray(P.q, o);
  }
}

// Static poses layered over clips. `alt` lists takes to vary between; `cup` puts a small prop in the right hand.
const POSES = {
  lie: { clip: 'knock', t: 9 }, dead: { clip: 'die', t: 9 }, sit: { clip: 'seated', alt: ['seated', 'seated2', 'seated3'], sit: 1 }, crouch: { clip: 'crouch' }, float: { clip: 'float' },
  work: { clip: 'work' }, talk: { clip: 'say', alt: ['say', 'say2', 'say3', 'sayCalm'] }, aim: { clip: 'aim', t: 0 }, guard: { clip: 'guard' }, cast: { clip: 'castHold' }, stun: { clip: 'stun' },
  gun: { clip: 'gun' }, idle2: { clip: 'wait' }, idle3: { clip: 'stand2' }, reach: { clip: 'reach', t: 0.4 },
  table: { clip: 'table', alt: ['table', 'table2'], sit: 1 }, drink: { clip: 'drink', cup: 'glass' }, hold: { clip: 'hold', cup: 'glass' },
  type: { clip: 'bench' }, toil: { clip: 'toil' }, text: { clip: 'text', cup: 'slate' }, think: { clip: 'think' }, ponder: { clip: 'seatedThink', sit: 1 }, look: { clip: 'look' },
  dance: { clip: 'dance' }, cheer: { clip: 'cheer' }, clap: { clip: 'clap' }, hunker: { clip: 'hunker' }, drunk: { clip: 'drunk' }, fret: { clip: 'fret' },
  crossed: { clip: 'stand3', arms: 'crossed' }, listen: { clip: 'listen' },
};
const SAY = { neutral: ['say', 'say2', 'say3'], warm: ['sayCalm', 'say'], amused: ['sayCalm', 'sayExcited', 'say2'], angry: ['sayAngry'], sad: ['saySad'], afraid: ['sayNervous'], surprised: ['sayExcited', 'say3'],
  cold: ['sayCool', 'say'], sly: ['sayCool', 'sayProud'], urgent: ['sayExcited', 'sayProud', 'say3'], tired: ['saySad', 'sayCalm'], pain: ['saySad'] };
const HEAR = { neutral: ['listen', 'listenCalm', 'nod'], warm: ['nod', 'listenCalm'], amused: ['listenCalm', 'nod'], angry: ['listenAngry', 'deny'], sad: ['listenSad'], afraid: ['listenNervous'], surprised: ['listen'],
  cold: ['listen', 'deny'], sly: ['listenCalm', 'listen'], urgent: ['listen', 'nod'], tired: ['listenCalm'], pain: ['listenSad'] };
const IDLES = ['stand', 'stand2', 'stand3', 'fidget4'];
const FIDGETS = ['fidget', 'fidget2', 'fidget3', 'look'];
const Z = new THREE.Vector3(0, 0, 1), curl = q => 2 * Math.atan2(q.w < 0 ? -q.z : q.z, Math.abs(q.w));
const _c = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3();

// Forearms folded across the chest.
const _cx = new THREE.Vector3(), _cy = new THREE.Vector3(), _cu = new THREE.Vector3(), _cf = new THREE.Vector3(), _ch = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion();
function crossArms(P) {
  worldQ(P, B.chest2, _cq);
  for (const [S, sg, lift] of [['L', 1, 0], ['R', -1, 0.14]]) {
    _cu.set(0.12 * sg, -0.9, 0.5 + lift * 0.4).normalize().applyQuaternion(_cq); _cf.set(-0.97 * sg, 0.12 + lift, 0.3 - lift * 0.6).normalize().applyQuaternion(_cq);
    _ch.crossVectors(_cu, _cf).normalize();
    const hinge = _cy.set(0, -sg, 0);
    turnTo(_cx.set(sg, 0, 0), hinge, _cu, _ch, IK.qu); turnTo(_cx, hinge, _cf, _ch, IK.qf);
    worldQ(P, B['clav' + S], _cq2).invert().multiply(IK.qu).toArray(P.q, B['ua' + S] * 4);
    _cq2.copy(IK.qu).invert().multiply(IK.qf).toArray(P.q, B['fa' + S] * 4);
    _cq2.identity().toArray(P.q, B['hand' + S] * 4);
  }
}

export class Figure {
  constructor(def, look = {}) {
    this.def = def; this.look = look; def.users++;
    this.r = rng((Math.random() * 1e9) | 0);
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.u = castUniforms(def, look); this.mats = castMaterials(this.u, look); this.mat = this.mats[0]; this.mat.userData.u = this.u;
    this.bones = []; const inv = [], J = def.J, nb = Math.min(RIG.length, J.length / 3);
    for (let i = 0; i < nb; i++) {
      const b = new THREE.Bone(), p = RPAR[i];
      if (p < 0) b.position.set(J[0], J[1], J[2]); else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(b); }
      inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]));
      this.bones.push(b);
    }
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.show = look.wear || []; this.lod = this.lod0 = CASTCFG.sub && def.meta.sub ? -1 : CASTCFG.lod + (look.crowd && CASTCFG.lod < 2 ? 1 : 0);
    this.mesh = new THREE.SkinnedMesh(geometryFor(def, this.show, this.lod), this.mats);
    this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4());
    this.mesh.castShadow = !look.holo; this.mesh.receiveShadow = false; this.mesh.frustumCulled = false;
    this.pivot.add(this.mesh);
    this.root.scale.setScalar(look.h || 1);
    this.t = this.r() * 8; this.phase = this.r(); this.state = ''; this.fade = 1; this.fadeT = 0.2; this.init = false;
    this.sp = 0; this.move = 0; this.lookA = 0; this.lookP = 0; this.talkW = 0; this.hearW = 0; this.guardW = 0; this.lean = 0; this.flinch = 0; this.turn = 0;
    this.pick = this.r.int(0, 99);
    this.idle = this.clipFor(look.idle && LIB.clips[look.idle] ? look.idle : IDLES[this.pick % IDLES.length]);
    this.walk = this.clipFor(look.walk || (look.crowd ? ['stroll', 'stroll2', 'brisk', 'swagger'][this.pick % 4] : 'brisk'));
    this.pace = this.walk.v * def.leg * (look.h || 1);
    this.sayC = this.clipFor('say'); this.hearC = this.clipFor('listen'); this.sayT = this.t; this.hearT = this.t;
    this.fid = null; this.fidT = 0; this.fidW = 0; this.nextFid = 6 + this.r() * 14;
    this.face = def.morph && !look.crowd && !LITE.on ? new Face(this) : null;
    this.hairV = [0, 0, 0, 0]; this.grip = 0;
    // thumb curl axes, from the bind pose
    this.thumbAx = ['L', 'R'].map((s, i) => { const a = B['thumb' + s], b = B['thumb2' + s]; if (b === undefined || b >= nb) return null;
      const d = new THREE.Vector3(J[b * 3] - J[a * 3], J[b * 3 + 1] - J[a * 3 + 1], J[b * 3 + 2] - J[a * 3 + 2]).normalize();
      return new THREE.Vector3().crossVectors(d, new THREE.Vector3(i ? 0.3 : -0.3, -0.8, -0.5)).normalize(); });
    legacyLight(this);
  }
  clipFor(n) { const C = LIB.clips; return (this.def.female && C[n + 'F']) || C[n] || C.idle; }
  bone(n) { return this.bones[B[n]]; }
  // attach an object modelled in bind space to a bone
  attach(n, obj) { const i = B[n], J = this.def.J; obj.position.set(obj.position.x - J[i * 3], obj.position.y - J[i * 3 + 1], obj.position.z - J[i * 3 + 2]); this.bones[i].add(obj); return obj; }
  // hold a prop (pointing +z, +y up, grip at origin) in the right hand
  hold(obj, left = false) {
    const g = new THREE.Group(); g.add(obj);
    if (left) { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.position.set(0.085, -0.03, 0); this.bone('handL').add(g); }
    else { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 0, -1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.position.set(-0.085, -0.03, 0); this.bone('handR').add(g); }
    return g;
  }
  dispose() { this.root.removeFromParent(); for (const m of new Set(this.mats)) m.dispose(); this.mesh.skeleton.dispose(); this.def.users--; }
  // Hold the mouth open for a portrait.
  portrait(o) { if (this.face) this.face.pose({ aa: o * 0.9, ee: o * 0.2, browUp: o * 0.5 }); }

  // Choose gestures to suit the line being spoken or heard.
  converse(s) {
    if (s.line && s.line !== this.line) {
      this.line = s.line; const i = lineInfo(s.line);
      let n = this.r.pick(SAY[i?.mood] || SAY.neutral);
      if (i?.gesture === 'laugh') n = 'laugh'; else if (i?.gesture === 'shrug') n = 'shrug'; else if (this.look.say && (!i || i.mood === 'neutral')) n = this.look.say;
      const c = this.clipFor(n); if (c !== this.sayC && this.talkW < 0.3) { this.sayC = c; this.sayT = c.l ? this.r() * c.d : 0; }
      this.sayK = (i?.gesture === 'whisper' ? 0.4 : i?.mood === 'cold' || i?.mood === 'tired' ? 0.5 : 0.75) * (this.look.gest ?? 1);
    } else if (!s.line) this.line = null;
    if (s.heard && s.heard !== this.heard) {
      this.heard = s.heard; const i = lineInfo(s.heard);
      const c = this.clipFor(this.r.pick(HEAR[i?.mood] || HEAR.neutral)); if (this.hearW < 0.3) { this.hearC = c; this.hearT = this.r() * c.d; }
    } else if (!s.heard) this.heard = null;
  }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * (this.look.h || 1));
    const walk = s.limp && C.limpF && this.def.female ? C.limpF : this.walk, jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = sat((v - walk.v * 1.25) / (jog.v * 0.85 - walk.v * 1.25));
    // turning on the spot takes small steps
    const stepping = sat((Math.abs(this.turn) - 1.2) / 2) * (1 - sat(sp));
    this.phase += dt * Math.min(Math.max(v, stepping * 0.9), 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(this.idle, this.t, P);
    // now and then, a fidget
    if (FEEL.fidgets && !s.talk && !s.heard && !s.combat && sp < 0.1 && !this.look.still) {
      this.nextFid -= dt;
      if (this.nextFid < 0 && !this.fid) { this.fid = this.clipFor(this.r.pick(FIDGETS)); this.fidT = 0; this.fidLen = Math.min(this.fid.d, 5); this.nextFid = TUNE.fidgetGapSec * (1 + this.r() * 2); }
    } else if (this.fid) this.fidLen = 0;
    if (this.fid) {
      this.fidT += dt; const on = this.fidT < this.fidLen - 0.5; this.fidW = damp(this.fidW, on ? 1 : 0, 4, dt);
      blend(P, sample(this.fid, this.fidT, TMP), this.fidW * 0.85, UPPER); if (!on && this.fidW < 0.01) this.fid = null;
    }
    this.talkW = damp(this.talkW, s.talk && !s.phone ? this.sayK ?? 0.8 : 0, 4, dt);
    this.hearW = damp(this.hearW, s.heard && !s.talk && !s.phone ? 0.55 : 0, 3, dt);
    this.sayT += dt; this.hearT += dt;
    if (this.hearW > 0.01) blend(P, sample(this.hearC, this.hearT, TMP), this.hearW, UPPER);
    if (this.talkW > 0.01) blend(P, sample(this.sayC, this.sayT, TMP), this.talkW, UPPER);
    this.guardW = this.init ? damp(this.guardW, s.combat ? 1 : 0, 8, dt) : +!!s.combat;
    if (this.guardW > 0.01) blend(P, sample(C.guard, this.t, TMP), this.guardW);
    const mv = Math.max(sat((sp - 0.12) / 0.6), stepping * 0.45); this.move = this.init ? damp(this.move, mv, 14, dt) : mv;
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP); if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
      if (s.limp) { rz(P, 'spine', Math.sin(this.phase * 6.283) * 0.1 * this.move); rx(P, 'chest', 0.1 * this.move); }
    }
    if (this.look.brolly) blend(P, sample(this.clipFor('brolly'), this.t, TMP), 1, LEFTARM);
    if (s.aim) blend(P, sample(C.aim, 0, TMP), 0.9, UPPER);
    else if (this.look.prop === 'shotgun') blend(P, sample(C.gun, this.t, TMP), 0.85, UPPER);
  }

  // relaxed weightless drift
  drift(P, s) {
    const C = LIB.clips, dt = s.dt ?? 0.016; sample(this.idle, this.t * 0.6, P);
    blend(P, sample(C.float, this.t * 0.5, TMP), 0.3);
    rx(P, 'thL', -0.35); rx(P, 'shL', 0.6); rx(P, 'thR', -0.1); rx(P, 'shR', 0.35);
    this.talkW = damp(this.talkW, s.talk ? 0.7 : 0, 5, dt); this.sayT += dt;
    if (this.talkW > 0.01) blend(P, sample(this.sayC, this.sayT, TMP), this.talkW, UPPER);
  }

  // s: {x,y,z,yaw,speed,st,stT,act,clip,pose,talk,mouth,line,heard,combat,look,lookP,wind,dist}
  update(dt, s) {
    const C = LIB.clips, P = this.tgt, T = s.stT || 0, st = s.st || 'move';
    this.t += dt; s.dt = dt;
    if (!this.lit) legacyLight(this);
    const yaw = s.yaw || 0;
    if (this.init && dt > 0) this.turn = damp(this.turn, clamp(wrap(yaw - this.lastYaw) / dt, -8, 8), 10, dt);
    this.lastYaw = yaw;
    if (s.dist !== undefined && !LITE.on) this.detail(s.dist);
    this.converse(s);
    let key = 'loco', fadeT = 0.22, pitch = 0, lift = 0;
    const play = (n, t) => sample(C[n] || C.idle, t, P);
    const blow = (n, t, lead = 0.07, rate = 1.5) => { const c = C[n], h = c.h ?? c.d * 0.4, t0 = Math.max(0, h - 0.16); play(n, t < lead ? lerp(t0, h, t / lead) : h + Math.max(0, t - lead - 0.04) * rate); };
    const moves = this.look.moves || ['jab', 'cross', 'kick'];
    if (st === 'strike') { key = 'strike' + s.act; fadeT = 0.05; blow(moves[(s.act || 0) % moves.length], T); }
    else if (st === 'shoot') { key = 'shoot'; fadeT = 0.05; this.loco(P, dt, s); blend(P, sample(C.shoot, T * 1.5, TMP), 1, UPPER); }
    else if (st === 'dash') { key = 'dash'; fadeT = 0.05; play('roll', 0.12 + T * 2.6); }
    else if (st === 'hurt') {
      // snap back from the blow, twisting away from alternate sides, then recover the guard
      key = 'hurt' + (s.hits || 0); fadeT = 0.03;
      const k = 1 - smooth(sat((T - 0.06) / (TUNE.recoilSec - 0.06))), side = (s.hits || 0) % 2 ? 1 : -1, amp = TUNE.recoilRad * k * (s.heavy ? 1.3 : 1);
      this.loco(P, dt, { ...s, speed: 0 });
      blend(P, sample(C.shieldBreak, 0.08 + T * 0.8, TMP), (s.heavy ? 0.7 : 0.4) * k);
      rx(P, 'spine', -amp * 0.45); rx(P, 'chest', -amp * 0.55); rx(P, 'head', -amp * 0.6); ry(P, 'chest', amp * 0.7 * side); ry(P, 'head', amp * 0.6 * side); rz(P, 'spine', amp * 0.25 * side);
    }
    else if (st === 'dead') { key = 'dead'; fadeT = 0.06; play('knock', 0.05 + T * 1.1); }
    else if (st === 'wind') { key = 'wind'; fadeT = 0.1; const p = sat(T / (s.wind || 0.6));
      if (s.ranged) play('aim', 0); else { const c = C[moves[(s.act || 0) % moves.length]], hold = Math.max(0.02, c.h - 0.12); sample(c, p < 0.8 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, c.h, (p - 0.8) / 0.2), P); ry(P, 'chest', -0.35 * smooth(p / 0.6)); } }
    else if (st === 'act') { key = 'act'; fadeT = 0.04; if (s.ranged) play('shoot', T); else { const c = C[moves[(s.act || 0) % moves.length]]; sample(c, c.h + T * 1.1, P); } }
    else if (st === 'stun') { key = 'stun'; fadeT = 0.1; play('stun', this.t * 1.5); rx(P, 'spine', 0.25); }
    else if (st === 'use') { key = 'use'; fadeT = 0.15; play('work', this.t * 1.3); }
    else if (st === 'throw') { key = 'throw'; fadeT = 0.06; blow('throw', T, 0.2, 1.2); }
    else if (s.clip) { key = 'c' + s.clip; sample(this.clipFor(s.clip), s.clipT ?? this.t, P); }
    else if (s.pose && POSES[s.pose] && !(s.speed > 0.3 && !['float'].includes(s.pose))) {
      const p = POSES[s.pose]; key = s.pose; fadeT = 0.35;
      sample(this.clipFor(p.alt ? p.alt[this.pick % p.alt.length] : p.clip), p.t ?? this.t, P);
      if (p.arms === 'crossed') crossArms(P);
      if (p.sit) {
        if (s.floor) { sample(C.sit, this.t, P); floorSit(P); }
        this.talkW = damp(this.talkW, s.talk ? 0.6 * (this.look.gest ?? 1) : 0, 4, dt); this.sayT += dt;
        if (this.talkW > 0.01) blend(P, sample(this.sayC, this.sayT, TMP), this.talkW * (s.floor ? 0.8 : 0.9), ARMSUP);
      }
      if (s.pose === 'float') { this.drift(P, s); pitch = Math.sin(this.t * 0.7) * 0.12 - 0.08 + clamp((s.speed || 0) * 0.2, 0, 0.8); lift = Math.sin(this.t * 0.9) * 0.06; }
    } else if (s.zeroG) { key = 'float'; fadeT = 0.3; this.drift(P, s); pitch = clamp((s.speed || 0) * 0.2, 0, 0.8); lift = Math.sin(this.t * 0.9) * 0.06; }
    else this.loco(P, dt, s);

    if (this.flinch > 0.01) { if (st !== 'hurt' && st !== 'dead') { rx(P, 'chest', -0.2 * this.flinch); rx(P, 'head', -0.2 * this.flinch); } this.flinch = damp(this.flinch, 0, 12, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.05, -0.12, 0.15) : 0, 10, dt);
    const L = this.look;
    rx(P, 'spine', this.lean + (L.hunch || 0));
    if (L.hunch) { rx(P, 'chest', L.hunch * 0.6); rx(P, 'neck', -L.hunch * 0.8); rx(P, 'head', -L.hunch * 0.5); }
    if (L.proud) { rx(P, 'chest', -L.proud); rx(P, 'head', L.proud * 0.6); }
    if (key === 'loco' && this.move > 0.1) rz(P, 'spine', clamp(-this.turn * 0.03, -TUNE.turnLeanRad, TUNE.turnLeanRad) * this.move); // bank into turns
    let gy = 0, gp = 0;
    if (key !== 'dead' && s.pose !== 'lie' && s.pose !== 'dead') {
      // breathing
      const br = Math.sin(this.t * (s.combat ? 3.2 : 1.6)) * (s.combat ? 0.02 : 0.012); rx(P, 'chest2', br); rx(P, 'neck', -br);
      const want = clamp(s.look || 0, -1.1, 1.1), wantP = clamp(s.lookP || 0, -0.4, 0.4);
      this.lookA = this.init ? damp(this.lookA, want * 0.85, 5, dt) : want * 0.85;
      this.lookP = damp(this.lookP, wantP * 0.8, 5, dt);
      gy = want - this.lookA; gp = wantP - this.lookP; // the eyes get there first
      if (key === 'loco') ry(P, 'chest2', this.lookA * 0.15);
      ry(P, 'neck', this.lookA * 0.35); ry(P, 'head', this.lookA * (key === 'loco' ? 0.5 : 0.65)); rx(P, 'head', this.lookP);
      const f = this.face;
      if (s.talk) { const e = f ? 0.3 + f.energy * 1.2 : 0.8; rx(P, 'head', (Math.sin(this.t * 5.3) * 0.015 + (f ? f.accent * 0.05 : 0)) * e); rz(P, 'head', Math.sin(this.t * 1.3) * 0.03 * e); ry(P, 'head', Math.sin(this.t * 0.9) * 0.04 * e); }
      else if (s.heard && f) rx(P, 'head', Math.max(0, Math.sin(this.t * 4.5)) * 0.05 * sat(Math.sin(this.t * 0.7) * 3 - 2));
      if (f) { const m = f.mood, k = f.moodK; if (m === 'sad' || m === 'tired') rx(P, 'head', 0.08 * k); else if (m === 'angry' || m === 'urgent') rx(P, 'spine', 0.05 * k); else if (m === 'sly') rz(P, 'head', 0.06 * k); }
    }
    this.earW = this.init ? clamp((this.earW || 0) + (s.phone ? dt : -dt) / TUNE.phoneLiftSec, 0, 1) : +!!s.phone;
    if (this.earW > 0) toEar(P, this.def, smooth(this.earW));
    if (this.receiver) this.receiver.visible = this.earW > 0.35;
    if (this.face && (s.dist === undefined || s.dist < 14 || !this.init)) this.face.update(dt, s, gy, gp);
    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    if (!this.init) { copyPose(this.cur, P); this.fade = 1; this.init = true; }
    else { this.fade = Math.min(1, this.fade + dt / this.fadeT); copyPose(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }

    const q = this.cur.q, h = this.cur.h, leg = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * leg, h[1] * leg, h[2] * leg + this.def.J[2]);
    this.extras(dt, s);
    this.pitch = damp(this.pitch || 0, pitch, 4, dt);
    this.pivot.rotation.x = this.pitch; this.pivot.position.set(0, 0.9 - Math.cos(this.pitch) * 0.9 + lift, -Math.sin(this.pitch) * 0.9);
    this.root.position.set(s.x, s.y || 0, s.z); this.root.rotation.y = yaw;
  }

  detail(d) {
    if ((this.look.h || 1) > 2) return;
    const base = this.lod0, cur = this.lod, edge = [4.5, 9, 22];
    let want = -1; while (want < 2 && d > edge[want + 1] * (want < cur ? 0.9 : 1.05)) want++;
    want = Math.max(base, want);
    if (want !== cur) { this.lod = want; this.mesh.geometry = geometryFor(this.def, this.show, want); }
  }

  extras(dt, s) {
    const bs = this.bones; if (bs.length <= NB) return;
    const cup = POSES[s.pose]?.cup; if (this.onCup && cup !== this.cup) { this.cup = cup; this.onCup(cup); }
    const holding = (this.held && this.held.visible && this.prop !== 'bow') || this.earW > 0.3 || cup;
    this.grip = damp(this.grip, holding ? 1 : 0, 15, dt);
    for (let i = 0; i < 2; i++) {
      const S = i ? 'R' : 'L', sg = i ? 1 : -1, f1 = bs[B['fing' + S]].quaternion, f2 = bs[B['fing2' + S]].quaternion;
      let c1 = curl(f1) * sg, c2 = curl(f2) * sg;
      // relaxed hands curl a little more toward the tips
      const add = clamp(0.35 - c2, 0, 0.35) * sat(c1 * 3);
      if (add > 0) { f2.multiply(_c.setFromAxisAngle(Z, add * sg)); c2 += add; }
      let i1 = c1 * 0.8, i2 = c2 * 0.75;
      if (i && this.grip > 0.01) {
        const g = this.grip, gun = this.prop && this.prop !== 'knife' && this.prop !== 'cobra', k = cup === 'slate' ? 0.5 : cup ? 0.75 : 1;
        f1.slerp(_c.setFromAxisAngle(Z, 1.25 * k), g); f2.slerp(_c.setFromAxisAngle(Z, 1.2 * k), g);
        i1 = lerp(i1, gun ? 0.5 : 1.15 * k, g); i2 = lerp(i2, gun ? 0.7 : 1.1 * k, g); c1 = lerp(c1, 1.25 * k, g);
      }
      if (!i && (this.look.brolly || (this.grip > 0.5 && (this.prop === 'shotgun' || ((s.pose === 'aim' || s.aim || s.st === 'shoot') && this.prop !== 'knife'))))) { f1.setFromAxisAngle(Z, -1.1); f2.setFromAxisAngle(Z, -1.0); i1 = c1 = 1.1; i2 = 1.0; }
      bs[B['idx' + S]].quaternion.setFromAxisAngle(Z, i1 * sg); bs[B['idx2' + S]].quaternion.setFromAxisAngle(Z, i2 * sg);
      const ax = this.thumbAx[i];
      if (ax) { bs[B['thumb' + S]].quaternion.setFromAxisAngle(ax, clamp(c1 * 0.3, 0, 0.5)); bs[B['thumb2' + S]].quaternion.setFromAxisAngle(ax, clamp(c1 * 0.35, 0, 0.6)); }
      // half of the wrist's roll is taken up along the forearm
      const hq = bs[B['hand' + S]].quaternion; _c.set(hq.x, 0, 0, hq.w); if (_c.lengthSq() > 1e-6) { _c.normalize(); bs[B['twist' + S]].quaternion.identity().slerp(_c, 0.6); }
    }
    if (this.face) { _e.set(this.face.gy, this.face.gx, 0, 'YXZ'); bs[B.eyeL].quaternion.setFromEuler(_e); bs[B.eyeR].quaternion.copy(bs[B.eyeL].quaternion); }
    if (FEEL.hairSway && this.def.meta.sway && dt > 0) {
      // hair lags behind the head on a damped spring
      const v = this.hairV, zg = s.zeroG || s.pose === 'float';
      const tx = clamp(this.sp * 0.06 + this.lean * 1.5, -0.3, 0.4) + (zg ? Math.sin(this.t * 0.8) * 0.12 + 0.1 : 0), tz = clamp(-this.turn * 0.06, -0.3, 0.3) + Math.sin(this.t * 1.1) * (zg ? 0.1 : 0.01);
      const h = Math.min(dt, 0.05);
      v[2] += ((tx - v[0]) * 60 - v[2] * 7) * h; v[0] += v[2] * h; v[3] += ((tz - v[1]) * 60 - v[3] * 7) * h; v[1] += v[3] * h;
      // keep hanging plumb as the head tilts
      worldQ(this.cur, B.head, _w); _p.set(0, -1, 0).applyQuaternion(_w.invert());
      const px = Math.atan2(-_p.z, -_p.y) * 0.5, pz = Math.atan2(_p.x, -_p.y) * 0.5;
      _e.set(clamp(px, -0.5, 0.5) + v[0], 0, clamp(pz, -0.5, 0.5) + v[1]); bs[B.hair].quaternion.setFromEuler(_e);
      _e.set(v[0] * 0.8, 0, v[1] * 0.8); bs[B.hair2].quaternion.setFromEuler(_e);
    }
  }
}
