// Skinned people on a shared 26-bone rig, driven by motion capture.
// Model space: +y up, facing +z.
import * as THREE from './three.js';
import { loadPack } from './assets.js';
import { quality, track } from './materials.js';
import { model } from './build.js';
import { clamp, lerp, damp, smooth, wrapAngle } from '../../core/util.js';
import { T } from '../../core/tuning.js';
import { loadFigure, release } from './cast/body.js';
import { castMaterials, MAXM } from './cast/shade.js';
import { Face, loadLips, performance } from './cast/face.js';
import { STAGE, keyLight } from './cast/light.js';
import { driveEyes } from './cast/eyes.js';
import { groom } from './cast/hair.js';
import { gaits, pickGait } from './cast/gait.js';
import { Acting, ACT, loadActs } from './cast/acting.js';

const A = { clips: null };
let NB = 26, PAR = [], B = {}, UPPER;

export function loadClips() {
  return A.job ||= Promise.all([loadPack('anim.bin'), loadActs()]).then(([pk]) => {
    const { bones, par, clips } = pk.meta;
    NB = bones.length; PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
    A.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); A.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
    A.clips = { ...ACT.clips, ...clips };
    UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
    T1 = pose(); T2 = pose();
  }).catch(e => { A.job = null; throw e; });
}

// A line for someone to perform. `at` gives seconds into it, or -1 when it has ended;
// without it the line runs on the actor's own clock.
export function spoken(key, cue, at) { return performance(key, cue, at); }
export const loadFaces = loadLips;

// ---------------------------------------------------------------- poses
const pose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
let T1, T2;
const copy = (d, s) => { d.q.set(s.q); d.h.set(s.h); return d; };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1), x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = c.Q || A.q, H = c.H || A.h, a = (c.o + i) * NB * 4, b = a + NB * 4;
  for (let k = 0; k < NB * 4; k++) out.q[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    for (let j = 0; j < 4; j++) a[o + j] += (b[o + j] * sg - a[o + j]) * k;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// Heading and dip of the head in a pose, relative to the way the actor faces.
function headAim(P) {
  _q.set(P.q[0], P.q[1], P.q[2], P.q[3]);
  for (let i = 1; i <= 5; i++) _q.multiply(_q2.set(P.q[i * 4], P.q[i * 4 + 1], P.q[i * 4 + 2], P.q[i * 4 + 3]));
  return _d.set(0, 0, 1).applyQuaternion(_q);
}
// turn a bone about an axis of its parent's frame
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = B[bone] * 4, x = ax * s, y = ay * s, z = az * s, w = Math.cos(ang / 2), bx = q[o], by = q[o + 1], bz = q[o + 2], bw = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}

const KIT = { sample, blend, copy };

// Held items. Guns follow the right hand but keep pointing where the actor faces;
// other items hang in the hand's bind frame (arm along -x, palm down).
const GUNS = { rifle: [-0.02, 0.0, -0.05], tommy: [-0.02, 0.0, -0.02], pistol: [0, 0.0, 0.04] };
const GRIP = {
  detector: { p: [-0.08, -0.04, 0], r: [0, 0, -Math.PI / 2] },
  briefcase: { p: [-0.1, -0.03, 0], r: [0, 0, -Math.PI / 2] }, gps: { p: [-0.08, -0.04, 0], r: [0, 0, 0] }, roses: { p: [-0.08, -0.04, 0], r: [Math.PI / 2, 0, 0] },
};
const _h = new THREE.Vector3();
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _s = V(), _e = V(), _w = V(), _d = V(), _p = V(), _a = V(), _b = V(), _t = V(), _u = V(), _g = V(), _q = Q(), _q2 = Q(), _q3 = Q(), _fq = Q(), _m = new THREE.Matrix4();

// Turn `bone` so that the direction from it to `child` points along `dir` (world space).
function aimBone(bone, child, dir, k) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b); _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, dir); bone.getWorldQuaternion(_q2); _q2.premultiply(_q);
  bone.parent.getWorldQuaternion(_q3).invert(); _q2.premultiply(_q3);
  bone.quaternion.slerp(_q2, k); bone.updateMatrixWorld(true);
}
// Two-bone reach: bring the wrist to `to`, the elbow bending towards `pole` (both in world space).
function reach(ua, fa, hand, to, pole, k) {
  ua.getWorldPosition(_s); fa.getWorldPosition(_e); hand.getWorldPosition(_w);
  const l1 = _s.distanceTo(_e), l2 = _e.distanceTo(_w);
  _d.subVectors(to, _s); const d = clamp(_d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); _d.normalize();
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _e.copy(_s).addScaledVector(_d, along).addScaledVector(_p, out);
  _w.copy(_s).addScaledVector(_d, d).sub(_e).normalize();
  aimBone(ua, fa, _e.sub(_s).normalize(), k); aimBone(fa, hand, _w, k);
}

export class Actor {
  constructor(look) {
    this.look = look; this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.x = this.y = this.z = this.yaw = 0; this.speed = 0; this.t = Math.random() * 5; this.phase = Math.random(); this.state = 'move'; this.st = 0;
    this.fade = 1; this.fadeT = 0.2; this.key = ''; this.move = 0; this.lookA = 0; this.lookT = 0; this.flinch = 0; this.flash = 0; this.aim = 0; this.ready = false;
    this.lookA = 0; this.lookT = 0; this.lookP = 0; this.lookPT = 0; this.line = null; this.heard = null; this.chatter = false; this.sway = new THREE.Vector3();
    const q = quality();
    this.loaded = track(loadClips().then(() => loadFigure(look.body, look.head, { fine: look.extra ? 0 : q.fine ? 2 : q.detail > 1 ? 1 : 0, crop: !!look.hat, groom: !look.extra })).then(def => this.attach(def)).catch(e => { this.lost = true; throw e; }));
  }
  attach(def) {
    if (this.dead) { release(def); return; }
    this.def = def; const J = def.J, par = i => (i < NB ? PAR[i] : B.head);
    this.bones = Array.from({ length: NB + 2 }, (_, i) => { const b = new THREE.Bone(), p = par(i); b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2])); return b; });
    this.bones.forEach((b, i) => (par(i) < 0 ? this.inner : this.bones[par(i)]).add(b));
    const { u, mats } = castMaterials(def, this.look); this.u = u; this.mats = mats;
    this.face = new Face(this, u, def.shapes, MAXM);
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, mats);
    mesh.bind(new THREE.Skeleton(this.bones, def.inv), new THREE.Matrix4());
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.shared = true;
    this.inner.add(mesh);
    const s = this.look.h || 1, w = this.look.w || 1; this.inner.scale.set(s * w, s, s * w);
    // a broad build should not broaden the head as much
    const hk = 1 / Math.sqrt(w); this.bones[B.head].scale.set(hk, 1, hk);
    this.cur = pose(); this.from = pose(); this.tgt = pose();
    if (this.acts && ACT.clips) { this.act = new Acting(this, KIT); this.act.sit(this.perch?.pose); }
    if (this.look.hat && !def.head.m.cap) {
      const K = def.skull, h = model(this.look.hat), i = B.head * 3, depth = K.z1 - K.z0;
      h.position.set(0, def.eye[1] + 0.035 - J[i + 1], (K.z0 + K.z1) / 2 - J[i + 2]);
      h.scale.set(clamp(K.hw / 0.085, 0.9, 1.15), clamp((K.top - def.eye[1] - 0.035) / 0.09, 0.9, 1.2), clamp(depth / 0.2, 0.9, 1.2));
      this.bones[B.head].add(h); this.hat = h;
    }
    this.hair = groom(def, u, this.look, MAXM); if (this.hair) this.bones[B.head].add(this.hair);
    if (this.look.hold) this.hold(this.look.hold);
    if (this.rim) this.setRim(...this.rim);
    this.ready = true; this.update(0);
  }
  // Perform a line from spoken().
  say(line) {
    if (line && !line.at) { let t0 = null; const len = line.track ? line.track.length / 25 : 2.5; line.at = () => { t0 ??= this.t; const t = this.t - t0 + (line.from || 0); return t < len ? t : -1; }; }
    this.line = line || null;
  }
  // Where the eyes are, in the world.
  eyes(out = new THREE.Vector3()) {
    if (!this.ready) return out.set(this.x, this.y + 1.62 * (this.look.h || 1), this.z);
    const b = this.bones[NB]; this.root.updateMatrixWorld(true); return b.getWorldPosition(out).lerp(this.bones[NB + 1].getWorldPosition(_h), 0.5);
  }
  // Turn head and eyes toward a point in the world.
  gaze(x, y, z) {
    if (x === null) { this.lookT = this.lookPT = 0; return; }
    const dx = x - this.x, dz = z - this.z; this.lookT = wrapAngle(Math.atan2(dx, dz) - this.yaw);
    this.lookPT = clamp(Math.atan2(this.y + this.eyeH - y, Math.hypot(dx, dz)), -0.4, 0.4);
  }
  hold(name) {
    this.held = name;
    if (this.item) { this.item.removeFromParent(); this.item = null; }
    if (!name || !this.bones) { if (!this.bones) this.look = { ...this.look, hold: name }; return; }
    const it = this.item = model(name);
    if (GUNS[name]) { this.root.add(it); return; }
    if (name === 'shovel') { this.inner.add(it); return; }
    const g = GRIP[name] || GRIP.gps;
    it.position.set(...g.p); it.rotation.set(...g.r, 'YXZ'); this.bones[B.handR].add(it);
  }
  // what a partner in the dig is doing: digging with a shovel or carrying gold
  digKit(digging, carrying) {
    if (!this.ready) return;
    if (digging) { if (this.state !== 'use') this.play('use'); } else if (this.state === 'use') this.play('move');
    const want = digging ? 'shovel' : null; if ((this.held || null) !== want) this.hold(want);
    this.carry(carrying);
  }
  // a bar of gold held in both hands
  carry(on) {
    if (!this.ready) return;
    if (on && !this.load) { this.load = model('goldbar'); this.load.scale.setScalar(1.5); this.load.rotation.y = Math.PI / 2; this.inner.add(this.load); }
    if (this.load) this.load.visible = !!on;
  }
  // Something small in the hands of a bystander: 'glass', 'board' or 'crate'.
  carryProp(kind, o) { this.thing = { kind, o }; this.inner.add(o); }
  holdProp() {
    const { kind, o } = this.thing, b = this.bones, hip = b[0].position;
    this.root.updateMatrixWorld(true);
    const at = (n, v) => this.inner.worldToLocal(b[B[n]].getWorldPosition(v));
    const hand = (side, sx, x, y, z, k = 1) => {
      _t.set(x, y, z); this.inner.localToWorld(_t); _g.set(sx * 0.7, -0.6, -0.4).transformDirection(this.inner.matrixWorld);
      reach(b[B['ua' + side]], b[B['fa' + side]], b[B['hand' + side]], _t, _g, k);
    };
    if (kind === 'crate') {
      o.position.set(hip.x, hip.y - 0.02, hip.z + 0.34);
      hand('L', 1, hip.x + 0.26, hip.y + 0.1, hip.z + 0.28); hand('R', -1, hip.x - 0.26, hip.y + 0.1, hip.z + 0.28);
      return;
    }
    if (kind === 'glass') {
      at('handR', _t); at('fingR', _u); o.position.lerpVectors(_t, _u, 0.8); o.position.x += 0.03; o.position.y += 0.02;
      o.rotation.x = -clamp((o.position.y - hip.y - 0.4) * 4, 0, 0.9); return;
    }
    // a clipboard in the left hand, tilted up to the eyes, with the right hand writing on it
    const x = hip.x + 0.03, y = hip.y + 0.27, z = hip.z + 0.34, w = Math.sin(this.t * 9) * 0.012, row = ((this.t * 0.4) % 1 - 0.5) * 0.08;
    o.position.set(x, y, z); o.rotation.set(-0.75, 0, 0);
    hand('L', 1, x + 0.1, y - 0.04, z - 0.06); hand('R', -1, x - 0.1 + row, y + 0.07 + w, z - 0.04 + w);
  }
  // Seated: feet stay on the floor and forearms rest on the table.
  contact() {
    const m = this.perch, b = this.bones, s = this.look.h || 1; if (m.pose === 'squat') return;
    this.root.updateMatrixWorld(true);
    const J = this.def.J, ankle = J[B.ftL * 3 + 1];
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const th = b[B['th' + side]], sh = b[B['sh' + side]], ft = b[B['ft' + side]];
      ft.getWorldPosition(_t); this.inner.worldToLocal(_t);
      if (Math.abs(_t.y - ankle) > 0.01 && _t.y < ankle + 0.2) {
        ft.getWorldQuaternion(_fq); _t.y = ankle; this.inner.localToWorld(_t);
        _g.set(sx * 0.15, 0.6, 1).transformDirection(this.inner.matrixWorld);
        reach(th, sh, ft, _t, _g, 1);
        ft.parent.getWorldQuaternion(_q3).invert(); ft.quaternion.copy(_q3.multiply(_fq)); ft.updateMatrixWorld(true);
      }
      if (m.pose !== 'table') continue;
      const ua = b[B['ua' + side]], fa = b[B['fa' + side]], hd = b[B['hand' + side]];
      hd.getWorldPosition(_t); this.inner.worldToLocal(_t);
      const top = (m.seat.table.h + 0.045) / s, edge = m.seat.gap / s, lift = _t.y - top;
      // hands near the surface settle onto it; raised hands gesture freely
      const k = 1 - smooth((lift - 0.1) / 0.16); if (k <= 0.01) continue;
      _t.y = top; _t.z = clamp(_t.z, edge + 0.08 / s, edge + 0.22 / s);
      this.inner.localToWorld(_t); _g.set(sx * 0.8, -0.5, -0.3).transformDirection(this.inner.matrixWorld);
      reach(ua, fa, hd, _t, _g, k);
    }
  }
  // Puts both hands on what is held with two hands. Targets are in model space.
  grip(dt) {
    const digging = this.held === 'shovel' && this.item, carrying = this.load?.visible && this.state !== 'down' && this.state !== 'roll', riding = this.state === 'ride', swimming = this.state === 'swim';
    this.gripK = digging || carrying || riding || swimming ? (this.gripK === undefined || !dt ? 1 : Math.min(1, this.gripK + dt * 6)) : 0;
    if (!this.gripK) return;
    const b = this.bones, k = smooth(this.gripK), hip = b[0].position, s = this.def.leg / 0.9;
    this.root.updateMatrixWorld(true);
    const hand = (side, x, y, z) => {
      const sx = side === 'L' ? 1 : -1;
      _t.set(x, y, z); this.inner.localToWorld(_t); _g.set(sx * 0.7, -0.6, -0.4).transformDirection(this.inner.matrixWorld);
      reach(b[B['ua' + side]], b[B['fa' + side]], b[B['hand' + side]], _t, _g, k);
    };
    if (swimming) {
      // front crawl: each hand reaches ahead, pulls under the chest and swings back over the water
      const c = this.stroke || 0, J = this.def.J, go = this.crawl ?? 1;
      for (const [side, sx] of [['L', 1], ['R', -1]]) {
        const i = B['ua' + side] * 3, ox = J[i], oy = J[i + 1] + hip.y - J[1], oz = J[i + 2], a = c + (sx > 0 ? 0 : Math.PI);
        const along = Math.cos(a), under = Math.sin(a); // along 1 = reaching ahead; under > 0 = pulling
        const x = ox + sx * lerp(0.32, under > 0 ? 0.02 : 0.2 + 0.1 * -under, go) * s;
        const y = oy + lerp(-0.3, along * 0.52, go) * s, z = oz + lerp(0.25 + Math.sin(c * 2 + sx) * 0.06, under > 0 ? under * 0.42 : under * 0.16, go) * s;
        _t.set(x, y, z); this.inner.localToWorld(_t); _g.set(sx, 0.2, -1).transformDirection(this.inner.matrixWorld);
        reach(b[B['ua' + side]], b[B['fa' + side]], b[B['hand' + side]], _t, _g, k);
      }
    } else if (riding) {
      const q = this.inner.scale, c = this.stroke || 0;
      for (const [side, sx] of [['L', 1], ['R', -1]]) {
        hand(side, sx * 0.24 / q.x, 1.02 / q.y, 0.2 / q.z);
        const a = c + (sx > 0 ? 0 : Math.PI), ft = b[B['ft' + side]];
        _t.set(sx * 0.13 / q.x, (0.4 + Math.sin(a) * 0.15) / q.y, (-0.12 + Math.cos(a) * 0.15) / q.z); this.inner.localToWorld(_t);
        _g.set(sx * 0.1, 0.3, 1).transformDirection(this.inner.matrixWorld);
        reach(b[B['th' + side]], b[B['sh' + side]], ft, _t, _g, k);
        this.inner.getWorldQuaternion(_q); ft.parent.getWorldQuaternion(_q2).invert(); ft.quaternion.copy(_q2.multiply(_q));
      }
    } else if (digging) {
      // the right hand on the grip, the left lower down the shaft; the blade goes in, levers up and tosses aside
      const c = this.stroke || 0, drive = 0.5 + 0.5 * Math.cos(c), toss = Math.max(0, -Math.sin(c));
      const tx = -0.14, ty = (0.92 - 0.14 * drive) * s, tz = 0.26 + 0.06 * drive;
      _u.set(0.22 + 0.3 * toss, -0.95 + 0.3 * toss, 0.5).normalize();
      const it = this.item; it.position.set(tx, ty, tz).addScaledVector(_u, 0.8);
      _b.copy(_u).negate(); _a.set(1, 0, 0).cross(_b).normalize(); _e.crossVectors(_b, _a); it.quaternion.setFromRotationMatrix(_m.makeBasis(_e, _b, _a));
      hand('R', tx - 0.04, ty + 0.03, tz - 0.05);
      hand('L', tx + _u.x * 0.28 + 0.05, ty + _u.y * 0.28 + 0.03, tz + _u.z * 0.28 - 0.04);
    } else {
      const y = hip.y + 0.16 * s, z = hip.z + 0.32 * s; this.load.position.set(hip.x, y, z);
      hand('L', hip.x + 0.17, y, z - 0.08); hand('R', hip.x - 0.17, y, z - 0.08);
    }
  }
  // Give this person body language of their own.
  perform(role) { this.acts = true; if (!this.act && this.ready && ACT.clips) this.act = new Acting(this, KIT); this.act?.set(role); return !!ACT.clips; }
  // Take a place: { x, z, yaw, pose, seat } from staging.js, or null to stand up where one is.
  settle(m) {
    this.perch = m?.pose ? m : null; this.goto = null; this.speed = 0; this.move = 0;
    if (m) { this.x = m.x; this.z = m.z; if (m.seat) this.y = m.seat.y; this.yaw = m.yaw; this.lookA = this.lookT = this.lookP = this.lookPT = 0; }
    this.act?.sit(this.perch?.pose);
    if (this.ready) { this.key = ''; this.update(0); }
  }
  // Height of the eyes above the floor, seated or standing.
  get eyeH() {
    const s = this.look.h || 1, e = (this.def ? this.def.eye[1] : 1.62) * s, m = this.perch; if (!m) return e;
    const leg = (this.def?.leg || 0.92) * s;
    return e - leg + (m.pose === 'squat' ? leg * 0.47 - 0.08 : m.seat.h + T.seatHipM * s);
  }
  play(state, clip) { if (state !== this.state || clip !== this.clip || !A.clips?.[clip]?.l) { this.state = state; this.clip = clip; this.st = 0; this.n = (this.n || 0) + 1; } }
  hit() { this.flinch = 1; this.flash = 1; }
  setRim(c, k = 1) { this.rim = [c, k]; if (this.u) this.u.uRim.value.set(c).multiplyScalar(k); }
  place(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; if (yaw !== undefined) this.yaw = yaw; this.root.position.set(x, y, z); this.root.rotation.y = this.yaw; }

  loco(P, dt) {
    const C = A.clips, F = this.def.female, L = this.look;
    const v = this.speed / (this.def.leg * (L.h || 1));
    const walk = C[F ? 'walkF' : 'walk'], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (v > jog.v) { a = jog; b = run; k = clamp((v - jog.v) / (run.v - jog.v), 0, 1); }
    else if (this.act && (this.gaits ||= gaits(C, F)).length) [a, b, k] = pickGait(this.gaits, jog, v);
    else k = clamp((v - walk.v * 1.3) / (jog.v * 0.85 - walk.v * 1.3), 0, 1);
    this.phase += dt * Math.min(v, 10) / lerp(a.v * a.d, b.v * b.d, k);
    if (this.act) {
      this.act.update(dt, P);
      // captured heads wander; bring the face most of the way back to the other person
      if (this.act.role !== 'idle') { const d = headAim(P), k = T.actFaceK; rot(P, 'neck', 0, 1, 0, -Math.atan2(d.x, d.z) * k); rot(P, 'head', 1, 0, 0, Math.asin(clamp(d.y, -1, 1)) * k * 0.6); }
      const ac = this.act, m = this.perch;
      if (m?.seat && m.pose !== 'squat') {
        // rest the hips on this particular seat
        const sc = this.def.leg * (L.h || 1); P.h[1] += (m.seat.h + T.seatHipM * (L.h || 1)) / sc - (ac.cur.seat ?? 0.66);
        P.h[0] *= 0.3; P.h[2] *= 0.3;
      }
 if (Math.abs(ac.lean) + Math.abs(ac.bow) > 0.004) { rot(P, 'spine', 1, 0, 0, ac.lean * 0.5); rot(P, 'chest', 1, 0, 0, ac.lean * 0.5); rot(P, 'neck', 1, 0, 0, ac.bow - ac.lean * 0.4); }
    } else sample(C[this.idle || (this.armed === 'melee' ? 'guard' : F ? 'idleF' : L.idle || 'idle')] || C.idle, this.t, P);
    this.move = damp(this.move, clamp((this.speed - 0.1) / 0.6, 0, 1), this.act ? 10 : 14, dt);
    if (this.move > 0.01) { sample(a, this.phase * a.d, T1); if (k > 0.01) blend(T1, sample(b, this.phase * b.d, T2), k); blend(P, T1, this.move); if (this.bank) rot(P, 'spine', 0, 0, 1, this.bank * this.move); }
    if (this.crouch) { sample(C.crouch, this.t, T1); blend(P, T1, 1 - this.move * 0.6); }
    if (this.armed === 'gun') { sample(this.aim > 0.5 ? C.aim : C.gun, this.t, T1); blend(P, T1, 0.95, UPPER); }
    if (this.load?.visible || this.thing?.kind === 'crate') rot(P, 'spine', 1, 0, 0, -0.08);
  }

  update(dt) {
    this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw;
    if (!this.ready) return;
    // distant bystanders move at a lower rate
    if (this.look.extra && this.act && dt > 0 && STAGE.on && Math.hypot(STAGE.cam.x - this.x, STAGE.cam.z - this.z) > T.crowdFarM) {
      this.lag = (this.lag || 0) + dt; if (this.lag < 0.05) return; dt = this.lag; this.lag = 0;
    }
    this.t += dt; this.st += dt;
    const C = A.clips, P = this.tgt; let key = this.state + (this.clip || '') + (this.state === 'move' ? '' : this.n), ft = 0.18;
    switch (this.state) {
      case 'clip': if (this.clip === 'talk' && this.act) { key = 'move'; this.loco(P, dt); break; }
        sample(C[this.clip] || C.idle, this.st * (this.rate || 1) + (this.offset || 0), P); if (this.clipEnd && this.st > this.clipEnd) { this.clipEnd = 0; this.play('move'); } break;
      case 'strike': { const c = C[this.clip] || C.cross, h = c.h ?? 0.25; ft = 0.05; sample(c, Math.max(0, h - 0.08) + this.st * 1.3, P); if (this.st > 0.45) this.play('move'); break; }
      case 'shoot': this.loco(P, dt); sample(C.shoot, this.st, T1); blend(P, T1, 0.8, UPPER); key = 'move'; if (this.st > 0.3) this.play('move'); break;
      case 'roll': ft = 0.05; sample(C.roll, 0.1 + this.st * 2.6, P); if (this.st > 0.32) this.play('move'); break;
      case 'hurt': ft = 0.05; sample(C.hit, this.st * 1.2, P); if (this.st > 0.28) this.play('move'); break;
      case 'down': ft = 0.08; key = 'down'; sample(C.die, 0.2 + this.st * 1.4, P); break;
      case 'use':
        if (this.held === 'shovel') { // bend over the shovel
          key = 'dig'; this.stroke = (this.stroke || 0) + dt * Math.PI * 2 / T.shovelStrokeS;
          const c = this.stroke, drive = 0.5 + 0.5 * Math.cos(c), toss = Math.max(0, -Math.sin(c));
          sample(C.idle, this.t, P); sample(C.crouch, 0.5, T1); blend(P, T1, 0.3 + 0.15 * drive);
          rot(P, 'spine', 1, 0, 0, 0.3 + 0.25 * drive); rot(P, 'chest', 1, 0, 0, 0.2); rot(P, 'chest', 0, 1, 0, -0.15 + 0.35 * toss); rot(P, 'neck', 1, 0, 0, -0.15);
        } else { key = 'use'; sample(C.work, this.t * 1.3, P); }
        break;
      case 'swim': { // prone crawl: the body is pitched forward by `pitch`
        key = 'swim'; this.stroke = (this.stroke || 0) + dt * (1.5 + Math.min(this.speed, 6) * 0.6); const s = this.stroke;
        const want = this.still ? 0 : 1; this.crawl = this.crawl === undefined || !dt ? want : damp(this.crawl, want, 5, dt); const k = 0.15 + 0.85 * this.crawl;
        sample(C.idle, 0.5, P); // the arms are placed in grip()
        rot(P, 'thL', 1, 0, 0, Math.sin(s * 2) * 0.25 * k); rot(P, 'thR', 1, 0, 0, -Math.sin(s * 2) * 0.25 * k);
        rot(P, 'shL', 1, 0, 0, (0.15 + 0.15 * Math.cos(s * 2)) * k); rot(P, 'shR', 1, 0, 0, (0.15 - 0.15 * Math.cos(s * 2)) * k);
        rot(P, 'ftL', 1, 0, 0, 0.7 * k); rot(P, 'ftR', 1, 0, 0, 0.7 * k);
        rot(P, 'neck', 1, 0, 0, -0.5 * k); rot(P, 'chest', 0, 1, 0, Math.sin(s) * 0.25 * k); break;
      }
      case 'ride': { // on a bicycle whose origin is the actor's; hands and feet are placed in grip()
        key = 'ride'; this.stroke = (this.stroke || 0) + dt * this.speed * 0.9; const s = this.stroke;
        sample(C.idle, 0.5, P); P.h[0] = 0; P.h[1] = 1.04 / this.def.leg; P.h[2] = -0.24 / this.def.leg;
        rot(P, 'spine', 1, 0, 0, 0.45); rot(P, 'chest', 1, 0, 0, 0.2); rot(P, 'chest', 0, 1, 0, Math.sin(s) * 0.06); rot(P, 'neck', 1, 0, 0, -0.5); break;
      }
      default: key = 'move'; this.loco(P, dt);
    }
    if (this.flinch > 0.01) { rot(P, 'chest', 1, 0, 0, -0.2 * this.flinch); this.flinch = damp(this.flinch, 0, 12, dt); }
    const F = this.face, near = !STAGE.on || Math.hypot(STAGE.cam.x - this.x, STAGE.cam.z - this.z) < T.faceRangeM;
    // the eyes lead and the head follows most of the way
    this.lookA = damp(this.lookA, clamp(this.lookT, -1.1, 1.1) * 0.85, 5, dt); this.lookP = damp(this.lookP, this.lookPT * 0.7, 4, dt);
    if (near || this.line) F.update(dt, this.lookT - this.lookA, this.lookPT - this.lookP); else if (F.u.uNM.value) F.pose({});
    if (near || this.line) driveEyes(this, F, dt);
    if (this.hair) this.hair.visible = !STAGE.on || Math.hypot(STAGE.cam.x - this.x, STAGE.cam.z - this.z) < T.hairRangeM;
    if (Math.abs(this.lookA) > 0.01) { rot(P, 'chest2', 0, 1, 0, this.lookA * 0.15); rot(P, 'neck', 0, 1, 0, this.lookA * 0.35); rot(P, 'head', 0, 1, 0, this.lookA * 0.5); }
    let nod = this.lookP + F.accent * 0.05 + Math.sin(F.nod * Math.PI * 3) * F.nod * 0.08;
    if (F.mood === 'grief' || F.mood === 'sad') nod += 0.08 * F.k; else if (F.mood === 'proud' || F.mood === 'smug') nod -= 0.06 * F.k;
    if (Math.abs(nod) > 0.005) { rot(P, 'neck', 1, 0, 0, nod * 0.4); rot(P, 'head', 1, 0, 0, nod * 0.6); }
    if (!this.act && (F.talking || F.energy > 0.02)) { rot(P, 'head', 0, 0, 1, Math.sin(this.t * 1.3) * 0.04 * Math.min(1, F.energy * 3)); rot(P, 'head', 0, 1, 0, Math.sin(this.t * 0.9 + 1) * 0.05 * Math.min(1, F.energy * 3)); }
    if (!this.act && this.line?.gesture === 'shrug') { rot(P, 'clavL', 0, 0, 1, 0.08 * F.energy * 2); rot(P, 'clavR', 0, 0, 1, -0.08 * F.energy * 2); }
    if (this.lean) rot(P, 'spine', 1, 0, 0, this.lean);
    if (key !== this.key) { if (this.key) { copy(this.from, this.cur); this.fade = 0; this.fadeT = ft; } this.key = key; }
    this.fade = Math.min(1, this.fade + dt / this.fadeT);
    copy(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const q = this.cur.q, J = this.def.J, leg = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[NB].rotation.set(F.gy, F.gx, 0, 'YXZ'); this.bones[NB + 1].rotation.copy(this.bones[NB].rotation);
    this.bones[0].position.set(this.cur.h[0] * leg, this.cur.h[1] * leg, this.cur.h[2] * leg + J[2]);
    this.inner.rotation.x = damp(this.inner.rotation.x, this.pitch || 0, 6, dt || 1);
    // pitch about the hips
    const pa = this.inner.rotation.x; this.inner.position.set(0, pa ? leg * (1 - Math.cos(pa)) : 0, pa ? -leg * Math.sin(pa) : 0);
    this.grip(dt);
    if (this.perch?.seat) this.contact();
    if (this.thing) this.holdProp();
    if (this.item && GUNS[this.held]) {
      this.item.visible = this.state !== 'down' && this.state !== 'roll';
      this.root.updateMatrixWorld(true); this.bones[B.handR].getWorldPosition(_h); this.root.worldToLocal(_h);
      const g = GUNS[this.held], up = this.aim > 0.5 || this.state === 'shoot';
      this.item.position.set(_h.x + g[0], _h.y + g[1], _h.z + g[2]);
      this.item.rotation.set(this.armed === 'gun' ? (up ? 0 : 0.25) : 1.2, this.armed === 'gun' && !up ? 0.5 : 0, 0, 'YXZ');
    }
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 8); this.u.uFlash.value.setScalar(this.flash * (Actor.flashK ?? 0.18)); }
    if (dt > 0) {
      // hair lags behind turns and steps
      const turn = clamp(wrapAngle(this.yaw + this.lookA - (this.wasYaw ?? this.yaw)) / dt, -6, 6); this.wasYaw = this.yaw + this.lookA;
      this.sway.x = damp(this.sway.x, -turn * 0.006 + Math.sin(this.t * 1.7) * 0.002, 6, dt); this.sway.z = damp(this.sway.z, -Math.min(this.speed, 6) * 0.004, 5, dt);
      this.sway.y = Math.sin(this.phase * Math.PI * 4) * 0.004 * this.move; this.u.uSway.value.copy(this.sway);
    }
    keyLight(this, this.u, dt);
  }
  dispose() { if (this.dead) return; this.dead = true; this.root.removeFromParent(); if (this.mats) { for (const m of this.mats) m.dispose(); this.hair?.children.forEach(c => c.material.dispose()); this.mesh.skeleton.dispose(); release(this.def); } }
}
