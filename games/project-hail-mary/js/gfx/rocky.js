// Rocky: five legs on a pentagonal body, moved entirely by code.
import * as THREE from 'three';
import { model, modelMat } from './models.js';
import { patch } from './atmos.js';
import { damp, clamp, TAU, ease } from '../util.js';

const L1 = 0.36, L2 = 0.42, STAND = 0.4, REACH = 0.6, HIP = 0.22;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _h = new THREE.Vector3(), _k = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

// Body language: height, pitch, and what each of the front legs is doing.
const POSE = {
  stand: { h: 1, reach: 1 }, low: { h: 0.6, reach: 1.15, pitch: 0.12 }, sleep: { h: 0.42, reach: 1.2, still: 1 }, down: { h: 0.36, reach: 1.3, roll: 0.25, still: 1, limp: 1 },
  high: { h: 1.3, reach: 0.9 }, float: { h: 1, reach: 0.85, tuck: 0.12 }, ball: { h: 0.95, reach: 0.72 },
};
const GEST = { wave: 2.2, jazz: 1.8, play: 3, shake: 1.6, fist: 1.6, low: 2.5, high: 1.8, reach: 3.2, work: 3, turn: 1.4, raise: 3, tap: 1.2, cheer: 1.8, nod: 1 };
// mood -> [height, bounce, shiver, octave]
const MOOD = { joy: [1.25, 1, 0, 1], excite: [1.2, 1, 0, 1], eager: [1.12, 0.5, 0, 1], proud: [1.25, 0.1, 0, 0], surprise: [1.3, 0.3, 0, 1], awe: [1.2, 0.2, 0, 1], relief: [0.95, 0, 0, 0], warm: [1.05, 0.1, 0, 0],
  sad: [0.65, 0, 0, -1], despair: [0.55, 0, 0, -1], guilt: [0.7, 0, 0, -1], wistful: [0.8, 0, 0, -1], weary: [0.75, 0, 0, -1], plead: [0.85, 0, 0.3, -1],
  angry: [1.15, 0.6, 0.6, 0], fury: [1.2, 0.8, 1, 0], annoy: [1.05, 0.2, 0.3, 0], indig: [1.2, 0.5, 0.3, 0], fear: [0.75, 0, 0.8, 0], panic: [1.1, 0.8, 1, 1], worry: [0.9, 0, 0.3, 0], nervous: [0.95, 0.2, 0.4, 0], urgent: [1.15, 0.6, 0.2, 0], pain: [0.6, 0, 0.6, -1], shock: [1.3, 0, 0.4, 1] };

function orient(o, from, to, pole) {
  _y.subVectors(to, from).normalize(); _x.crossVectors(_y, pole); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _y);
  o.position.copy(from); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

let ballGeo, edgeGeo;
export function xenoball(r = 0.78) {
  const g = new THREE.Group();
  if (!ballGeo) {
    ballGeo = new THREE.DodecahedronGeometry(1, 0);
    const e = new THREE.EdgesGeometry(ballGeo), P = e.attributes.position;
    const pos = [], nrm = [];
    for (let i = 0; i < P.count; i += 2) {
      const a = new THREE.Vector3().fromBufferAttribute(P, i), b = new THREE.Vector3().fromBufferAttribute(P, i + 1);
      const c = new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(b), 5, 1, true).toNonIndexed();
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      pos.push(...c.attributes.position.array); nrm.push(...c.attributes.normal.array);
    }
    edgeGeo = new THREE.BufferGeometry(); edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); edgeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  }
  const glass = new THREE.Mesh(ballGeo, glassMat()); glass.renderOrder = 5;
  const edge = new THREE.Mesh(edgeGeo, edgeMat()); edge.castShadow = true;
  g.add(glass, edge); g.scale.setScalar(r); return g;
}
let _glass, _edge;
export const glassMat = () => (_glass ||= clearMat('#c8d8d0', 0.1));
const edgeMat = () => (_edge ||= patch(new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 0.45, metalness: 0.6 }), 'xedge'));
/** Clear xenonite: nearly invisible face on, bright at grazing angles. */
export function clearMat(col = '#bcd0d8', a = 0.08) {
  return patch(new THREE.MeshStandardMaterial({ color: col, roughness: 0.06, metalness: 0.3, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide }), 'clear', sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);
      diffuseColor.a = clamp(diffuseColor.a + fr * 0.55, 0.0, 0.9); outgoingLight += uRimC * fr * 0.6; }
      #include <opaque_fragment>`);
  });
}

export class Rocky {
  constructor(look = 'rocky', o = {}) {
    this.look = look; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const burnt = look === 'burnt', scar = look === 'scarred';
    this.mat = modelMat({ scale: 9, rim: 0.6, relief: 1.6, age: scar ? 2 : 0.8, all: burnt ? '#6a5a52' : scar ? '#a89888' : '#ffffff' });
    const mk = n => { const g = model(n, { shadow: o.shadow }); g.traverse(c => { if (c.isMesh) c.material = this.mat; }); return g; };
    this.shell = mk('rocky_body'); this.body.add(this.shell);
    if (look === 'party') this.shell.add(model('rocky_party', { scale: 4, rim: 0.6 }));
    this.legs = [];
    for (let i = 0; i < 5; i++) {
      // leg 0 and 4 straddle the front (+z)
      const a = Math.PI / 2 + Math.PI / 5 + i * TAU / 5;
      const L = { a, dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), up: mk('rocky_upper'), lo: mk('rocky_lower'), hand: mk('rocky_hand'), fingers: [], foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, cur: new THREE.Vector3(), grip: 0.3, g: 0 };
      for (let f = 0; f < 3; f++) { const piv = new THREE.Group(); piv.rotation.y = f * TAU / 3; const j = new THREE.Group(); j.position.set(0, 0.055, 0.022); j.add(mk('rocky_finger')); piv.add(j); L.hand.add(piv); L.fingers.push(j); }
      this.root.add(L.up, L.lo, L.hand);
      L.foot.copy(L.dir).multiplyScalar(REACH); L.cur.copy(L.foot);
      L.hurt = scar && (i === 1 || i === 2);
      this.legs.push(L);
    }
    // front pair, in order of preference for gestures
    this.front = [this.legs[4], this.legs[0], this.legs[3], this.legs[1], this.legs[2]];
    if (look === 'ball') { this.ball = xenoball(0.72); this.ball.position.y = 0.62; this.root.add(this.ball); }
    this.pose = look === 'ball' ? 'ball' : 'stand'; this.h = 1; this.reach = 1; this.pitch = 0; this.roll = 0; this.twist = 0; this.time = o.seed || 0.5;
    this.gest = null; this.gt = 0; this.gd = 1; this.mood = [1, 0, 0, 0]; this.speech = null; this.level = 0; this.vel = new THREE.Vector3(); this.last = null; this.glow = burnt ? 1.6 : 0.5;
    this.height = 0.75; this.scale = o.scale || 1; this.root.scale.setScalar(this.scale);
    this.target = null;
  }
  setPose(p, snap) { if (this.ball && (!p || p === 'stand' || p === 'float')) p = 'ball'; this.pose = POSE[p] ? p : 'stand'; if (snap) { const P = POSE[this.pose]; this.h = P.h; this.reach = P.reach; this.pitch = P.pitch || 0; this.roll = P.roll || 0; this.plant(); } }
  plant() { for (const L of this.legs) { this.home(L, L.foot); L.cur.copy(L.foot); L.t = 1; } }
  home(L, out) { const P = POSE[this.pose]; return out.copy(L.dir).multiplyScalar(REACH * this.reach).setY(P.tuck ? STAND - 0.3 : this.ball ? 0.22 : 0.075); }
  gesture(g, hold) { if (!GEST[g]) return; this.gest = g; this.gt = 0; this.gd = hold || GEST[g]; }
  emote(m) { this.mood = MOOD[m] || [1, 0, 0, 0]; this.moodName = m; }
  say(text, dur, voice) { this.speech = text ? { t: 0, dur: dur || 2, voice } : null; }
  sing(dur = 0.6) { this.song = dur; }

  /** Where a gesturing leg wants its hand, in root space. Returns weight. */
  reachFor(i, L, out, k) {
    const g = this.gest, t = this.gt, y = this.body.position.y, s = L.dir.x >= 0 ? 1 : -1;
    switch (g) {
      case 'wave': if (i === 0) { out.set(s * 0.35 + Math.sin(t * 9) * 0.12, y + 0.5, 0.4); L.grip = 0; return k; } break;
      case 'jazz': case 'cheer': if (i < 2) { out.set(s * 0.4 + Math.sin(t * 30 + i) * 0.03, y + 0.42 + Math.sin(t * 26) * 0.03, 0.3); L.grip = 0.5 + Math.sin(t * 30) * 0.5 - 0.5; return k; } break;
      case 'fist': if (i === 0) { out.set(s * 0.12, y + 0.25, 0.62 + Math.sin(Math.min(1, t * 2) * Math.PI) * 0.12); L.grip = 1; return k; } break;
      case 'shake': if (i === 0) { out.set(s * 0.3, y + 0.4 + Math.sin(t * 16) * 0.06, 0.4); L.grip = 1; return k; } break;
      case 'reach': if (i === 0) { if (this.target) { out.copy(this.target); this.root.worldToLocal(out); } else out.set(s * 0.1, y + 0.35, 0.7); L.grip = -0.3; return k; } break;
      case 'play': if (i < 2) { out.set(s * (0.12 + (i ? 0.15 * (0.5 + 0.5 * Math.sin(t * 5)) : 0)), y + 0.1, 0.5); L.grip = 0.8; return k; } break;
      case 'work': if (i < 3) { out.set(L.dir.x * 0.4 + Math.sin(t * 7 + i * 2) * 0.06, y - 0.05 + Math.abs(Math.sin(t * 9 + i)) * 0.08, 0.5 + Math.cos(t * 6 + i) * 0.05); L.grip = 0.6; return k; } break;
      case 'raise': if (i === 0) { out.set(s * 0.3, y + 0.65, 0.15); L.grip = 0; return k; } break;
      case 'tap': if (i === 0) { out.set(s * 0.15, y - 0.1 + Math.abs(Math.sin(t * 10)) * 0.08, 0.6); L.grip = 0.8; return k; } break;
    }
    return 0;
  }

  update(dt) {
    this.time += dt; const t = this.time, P = POSE[this.pose];
    // speech
    let lv = 0;
    if (this.speech) {
      const s = this.speech; s.t = s.voice ? s.voice.time() : s.t + dt;
      if (s.voice ? s.voice.done() : s.t >= s.dur) this.speech = null; else lv = s.voice ? s.voice.level() : 0.5 + 0.5 * Math.sin(s.t * 14);
    }
    if (this.song > 0) { this.song -= dt; lv = Math.max(lv, 0.8); }
    this.level = damp(this.level, lv, 18, dt);
    let k = 0;
    if (this.gest) { this.gt += dt; k = ease(Math.min(this.gt / 0.3, (this.gd - this.gt) / 0.35)); if (this.gt >= this.gd) { this.gest = null; k = 0; } }
    const [mh, bounce, shiver] = P.still ? [1, 0, 0] : this.mood;
    let h = P.h * (this.speech || this.hold ? mh : 1 + (mh - 1) * 0.4), pitch = P.pitch || 0, twist = 0;
    if (this.gest === 'low') { h *= 1 - 0.4 * k; pitch += 0.15 * k; }
    if (this.gest === 'high' || this.gest === 'cheer' || this.gest === 'jazz') h *= 1 + 0.25 * k;
    if (this.gest === 'turn' || this.gest === 'shake') twist = Math.sin(this.gt * 10) * 0.3 * k;
    if (this.gest === 'nod') pitch += Math.sin(this.gt * 10) * 0.15 * k;
    if (this.gest === 'reach' || this.gest === 'fist') pitch -= 0.12 * k;
    this.h = damp(this.h, h, 5, dt); this.reach = damp(this.reach, P.reach, 5, dt); this.pitch = damp(this.pitch, pitch, 5, dt); this.roll = damp(this.roll, P.roll || 0, 4, dt);
    const live = P.still ? 0.15 : 1, act = this.speech ? 1 : 0.25;
    const hop = Math.abs(Math.sin(t * 7)) * 0.05 * bounce * act + (this.gest === 'high' || this.gest === 'cheer' ? Math.abs(Math.sin(this.gt * 8)) * 0.08 * k : 0);
    const base = this.ball ? 0.55 : 0;
    this.body.position.set(Math.sin(t * 40) * 0.006 * shiver * act, (this.ball ? base + (this.h - 1) * 0.2 : STAND * this.h) + hop + Math.sin(t * 1.6) * 0.008 * live + this.level * 0.015, 0);
    this.twist = damp(this.twist, Math.sin(t * 0.7) * 0.06 * live + Math.sin(t * 3) * 0.05 * this.level, 6, dt);
    this.body.rotation.set(this.pitch + Math.sin(t * 5) * 0.03 * this.level, this.twist + twist, this.roll + Math.sin(t * 1.1) * 0.02 * live, 'YXZ');
    this.body.updateMatrix();
    const U = this.mat.userData.U; U.uGlow.value = this.glow * (P.still ? 0.3 : 0.6) + this.level * 3;

    // travel since last frame, in root space
    this.root.updateMatrixWorld();
    _p.setFromMatrixPosition(this.root.matrixWorld);
    if (this.last && dt > 0) { _a.subVectors(_p, this.last); if (_a.length() > 1.5) { this.plant(); _a.set(0, 0, 0); } _a.applyQuaternion(this.root.getWorldQuaternion(this._q ||= new THREE.Quaternion()).invert()).divideScalar(this.scale); }
    else _a.set(0, 0, 0);
    (this.last ||= new THREE.Vector3()).copy(_p);
    if (dt > 0) this.vel.lerp(_b.copy(_a).divideScalar(dt), 1 - Math.exp(-10 * dt));
    if (this.ball) { const sp = this.vel.length(); if (sp > 0.01) this.ball.rotateOnWorldAxis(_c.set(this.vel.z, 0, -this.vel.x).normalize().applyQuaternion(this.root.quaternion), sp * dt / 0.72); }
    const walking = !P.tuck && !this.ball;
    let stepping = this.legs.filter(L => L.t < 1).length;
    for (const L of this.legs) {
      this.home(L, _d);
      if (walking) {
        L.foot.sub(_a); L.from.sub(_a); L.to.sub(_a); L.foot.y = _d.y;
        if (L.t < 1) { L.t = Math.min(1, L.t + dt / 0.22); L.foot.lerpVectors(L.from, L.to, ease(L.t)); L.foot.y += Math.sin(L.t * Math.PI) * 0.1; }
        else {
          const err = Math.hypot(L.foot.x - _d.x, L.foot.z - _d.z);
          if ((err > 0.16 && stepping < 2) || err > 0.4 || (err > 0.05 && stepping === 0 && this.vel.lengthSq() < 0.01)) { L.from.copy(L.foot); L.to.copy(_d).addScaledVector(this.vel, 0.18); L.to.y = _d.y; L.t = 0; stepping++; }
        }
      } else { L.foot.lerp(_d, 1 - Math.exp(-6 * dt)); L.t = 1; }
    }
    this.front.forEach((L, i) => {
      L.grip = P.limp ? 0.1 : 0.15;
      _f.copy(L.foot);
      if (P.tuck) _f.y += Math.sin(t * 1.3 + i * 1.7) * 0.04;
      // a talking Eridian lifts a hand now and then
      if (i === 0 && !this.gest && !P.still) { this.chat = damp(this.chat || 0, this.speech && Math.sin(t * 0.9) > -0.2 ? 1 : 0, 4, dt); if (this.chat > 0.01) { _c.set(Math.sign(L.dir.x) * 0.38, this.body.position.y + 0.12 + Math.sin(t * 4) * 0.05, 0.45); _f.lerp(_c, this.chat * 0.8); } }
      if (this.gest) { const w = this.reachFor(i, L, _c, k); if (w > 0) _f.lerp(_c, w); }
      if (L.hurt) _f.lerp(_c.copy(L.dir).multiplyScalar(0.4).setY(this.body.position.y - 0.15), 0.7);
      L.cur.lerp(_f, 1 - Math.exp(-(dt > 0.5 ? 100 : 25) * dt));
      this.solve(L);
    });
  }

  solve(L) {
    _h.copy(L.dir).multiplyScalar(HIP).applyMatrix4(this.body.matrix);
    _a.subVectors(L.cur, _h); let d = _a.length(); const max = (L1 + L2) * 0.98;
    if (d > max) { _a.multiplyScalar(max / d); d = max; }
    d = Math.max(d, 0.12);
    _b.copy(_a).normalize();
    // knees bow upward and outward
    _c.copy(L.dir).multiplyScalar(0.5).add(UP); _c.addScaledVector(_b, -_c.dot(_b)).normalize();
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    _k.copy(_h).addScaledVector(_b, along).addScaledVector(_c, out);
    _f.copy(_h).addScaledVector(_b, d);
    orient(L.up, _h, _k, _c); orient(L.lo, _k, _f, _c);
    L.hand.position.copy(_f); L.hand.quaternion.copy(L.lo.quaternion);
    for (const j of L.fingers) j.rotation.x = 0.9 - clamp(L.grip, -0.5, 1) * 1.1;
  }
  faceWorld(out = new THREE.Vector3()) { return this.body.getWorldPosition(out); }
  snap() { this.plant(); for (let i = 0; i < 4; i++) this.update(0.6); }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); }
}

/** A small Eridian, cheap enough for a classroom of them. */
export class Kid {
  constructor(tint = '#8a6a4a', seed = 0) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.body.add(model('kid_body', { tint, scale: 5 })); this.body.position.y = 0.4;
    this.legs = [];
    for (let i = 0; i < 5; i++) { const p = new THREE.Group(); p.rotation.y = -(Math.PI / 2 + i * TAU / 5); const l = model('kid_leg', { scale: 5, shadow: false }); l.position.x = 0.2; p.add(l); this.body.add(p); this.legs.push(l); }
    this.t = seed * 10; this.up = 0; this.want = 0; this.excite = 0.3 + (seed % 1) * 0.7;
  }
  update(dt) {
    this.t += dt; this.up = damp(this.up, this.want, 8, dt);
    const hop = Math.max(0, Math.sin(this.t * (3 + this.excite * 3))) ** 4 * 0.12 * this.excite;
    this.body.position.y = 0.4 + hop + this.up * 0.1; this.body.rotation.y = Math.sin(this.t * 0.8) * 0.4;
    this.legs[0].rotation.z = this.up * (1.9 + Math.sin(this.t * 12) * 0.15);
    for (let i = 1; i < 5; i++) this.legs[i].rotation.z = -hop * 1.5;
  }
}
