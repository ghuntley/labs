// Procedural animation for every creature: swimming, flopping, the dreadful
// moment it stands up, and a full fighting set.
import * as THREE from 'three';
import { buildFish } from './fishkit.js';
import { makeRig } from './kit.js';
import { surface } from './mat.js';
import { SPECIES } from '../content.js';
import { MOVES } from '../foes.js';
import { T } from '../tuning.js';
import { clamp, sat, lerp, smooth, sstep, damp, outBack, outCubic, spring, wrap } from '../util.js';

const cache = new Map();
export function fishModel(i, detail = 1) {
  const key = i + ':' + detail;
  if (!cache.has(key)) cache.set(key, buildFish(SPECIES[i], detail));
  return cache.get(key);
}

// pose channels, blended toward targets each frame
const CH = ['lean', 'twist', 'roll', 'crouch', 'aLx', 'aLz', 'eL', 'aRx', 'aRz', 'eR', 'jaw', 'headX', 'headY', 'lunge', 'puff', 'shake', 'lL', 'lR', 'spin'];
const zero = () => Object.fromEntries(CH.map(c => [c, 0]));
// Heave up off the sand: gather, push upright, overshoot a little and settle.
const heave = (k, over) => smooth(k / 0.8) + over * Math.sin(Math.PI * sat((k - 0.45) / 0.55)) ** 2;

export class FishView {
  constructor(i, o = {}) {
    this.sp = SPECIES[i]; this.M = fishModel(i, o.detail ?? 1);
    this.mat = surface({ char: true, rim: 0.35, rimCol: 0xfff2e0 });
    this.U = this.mat.userData.u;
    this.rig = makeRig(this.M.def, this.M.geo, this.mat);
    this.b = this.rig.b; this.root = new THREE.Group(); this.root.add(this.rig.mesh);
    this.rig.mesh.castShadow = o.shadow ?? true; this.rig.mesh.receiveShadow = false;
    this.inner = this.rig.mesh;
    this.pose = zero(); this.tgt = zero(); this.walk = 0; this.mv = 0; 
    this.sq = { x: 0, v: 0 }; this.flinch = { x: 0, v: 0 }; this.seed = o.seed ?? 1;
    this.crab = this.M.S.kind === 'crab'; this.t = this.seed;
    for (const n of ['armL', 'armR']) if (this.b[n]) this.b[n].rotation.order = 'ZXY';
    this.b.body.rotation.order = 'YXZ';
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.rig.mesh.skeleton.dispose(); }
  hit(k = 1) { this.flinch.v += 9 * k; this.sq.v -= 2.5 * k; }
  land(k = 1) { this.sq.v -= 6 * k; }

  // Size multiplier: creatures bulk up as they rise.
  setScale(len, bulk = 1) { this.len = len; this.bulk = bulk; }

  // ---- swimming / lying pose. amt = wiggle amplitude
  swim(t, amp = 0.25, rate = 8, curl = 0) {
    const b = this.b;
    this.rig.reset(); this.hideLimbs(0);
    if (this.crab) { this.crabLegs(t * rate * 0.5, 0.4 * amp * 4); this.crabArms(0.3, 0.3, t); b.body.position.y = 0; return; }
    const w = (o, k = 1) => Math.sin(t * rate - o) * amp * k + curl * k;
    b.body.rotation.y = w(0, 0.25); b.chest.rotation.y = w(-0.6, -0.3); b.head.rotation.y = w(-1.2, -0.4);
    b.tail1.rotation.y = w(0.8, 0.8); b.tail2.rotation.y = w(1.7, 1.1); b.tail3.rotation.y = w(2.6, 1.4);
    if (b.finL) { b.finL.rotation.y = Math.sin(t * rate * 1.3) * 0.4; b.finR.rotation.y = -Math.sin(t * rate * 1.3 + 1) * 0.4; }
    if (b.jaw) b.jaw.rotation.x = 0.08 + Math.max(0, Math.sin(t * 5)) * 0.15;
    if (b.lure) b.lure.rotation.x = Math.sin(t * 3) * 0.1;
  }
  hideLimbs(k) {
    const b = this.b, s = Math.max(0.001, k);
    if (b.pelvis) { b.pelvis.scale.setScalar(s); b.arms.scale.setScalar(s); }
    if (b.brow) b.brow.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.2)));
  }
  crabLegs(ph, amp, tuck = 0) {
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const o = this.b[`cl${s > 0 ? 'L' : 'R'}${i}`], p = ph + i * 2.1 + (s > 0 ? 0 : Math.PI);
      o.rotation.z = s * (Math.max(0, Math.sin(p)) * 0.35 * amp + tuck); o.rotation.y = Math.cos(p) * 0.3 * amp;
    }
  }
  crabArms(lx, rx, t, open = 0.5) {
    const b = this.b;
    b.armL.rotation.set(-1.3 - lx, 0, 0.5 * open + 0.2); b.armR.rotation.set(-1.3 - rx, 0, -0.5 * open - 0.2);
    b.foreL.rotation.set(-0.5, 0, -0.5 + Math.sin(t * 6) * 0.08); b.foreR.rotation.set(-0.5, 0, 0.5 - Math.sin(t * 6) * 0.08);
  }

  // ---- upright fighting pose from this.pose. k = 0 lying .. 1 standing
  stand(k) {
    const b = this.b, S = this.M.S, P = this.pose, t = this.t;
    const e = heave(k, 0.07), lim = outBack(sat(k * 1.8 - 0.05), 1.6);
    const br = Math.sin(t * 3.2), w = this.walk, mv = this.mv;
    const sw = Math.sin(w) * mv, bob = Math.abs(Math.cos(w)) * 0.035 * mv;
    if (this.crab) {
      this.rig.reset(); this.hideLimbs(k);
      b.body.position.y = lerp(0.12, S.hip, e) + bob - P.crouch * 0.15;
      b.body.rotation.set(-S.tilt * e * 0.6 + P.lean, P.twist + P.spin, P.roll + sw * 0.06);
      b.body.position.z = P.lunge;
      this.crabLegs(w, 0.25 + mv, (1 - sat(k)) * 0.9);
      b.armL.rotation.set(-1.2 + P.aLx, 0, 0.55 + P.aLz); b.armR.rotation.set(-1.2 + P.aRx, 0, -0.55 - P.aRz);
      b.foreL.rotation.set(-0.6 + P.eL * 0.5, 0, -0.6); b.foreR.rotation.set(-0.6 + P.eR * 0.5, 0, 0.6);
      b.armL.rotation.order = b.armR.rotation.order = 'XZY';
      b.head.rotation.x = P.headX * 0.5; b.head.rotation.z = Math.sin(t * 4) * 0.06;
      b.jaw.position.y = b.jaw.rest.y - P.jaw * 0.06;
      return;
    }
    if (k >= 1) this.rig.reset();
    this.hideLimbs(lim);
    const hipY = S.hip - P.crouch * 0.12 + bob + br * 0.004;
    const tilt = S.tilt * e - P.lean * 0.8;
    // body centre sits ahead/above the hips along the tilted spine
    const off = (S.off || 0) + (S.kind === 'ball' ? 0.26 : 0.1);
    const lie = this.lieY || 0.1;
    b.body.position.set(P.shake ? Math.sin(t * 70) * P.shake : 0, lerp(lie, hipY + Math.sin(Math.max(tilt, 0.3)) * off + (S.kind === 'ball' ? 0.02 : 0), e), Math.cos(tilt) * off * e * (S.kind === 'ball' ? 0 : 0.6) + P.lunge);
    b.body.rotation.set(-tilt + this.flinch.x * -0.25, P.twist + sw * 0.12 + P.spin, lerp(this.lieRoll ?? 1.4, P.roll + sw * 0.07, sat(e)));
    const puff = 1 + P.puff + br * 0.012; b.body.scale.set(puff, 1 + P.puff * 0.8, 1 + P.puff * 0.6);
    // spine curve: chest and head come forward to face the foe, tail drops behind
    const bend = S.head * e;
    b.chest.rotation.set(-bend * 0.4 + P.lean * 0.3, 0, 0); b.head.rotation.set(-bend * 0.6 + P.headX + br * 0.02, P.headY, 0);
    b.chest.rotation.order = b.head.rotation.order = 'YXZ';
    const tailDrop = -(S.kind === 'tall' ? 0.3 : S.kind === 'ball' ? 0.1 : 0.4);
    const wig = Math.sin(t * 5 + w) * (0.12 + mv * 0.15);
    b.tail1.rotation.set(-tailDrop * e * 0.6, (b.tail1.rotation.y * (1 - sat(k))) + wig * e, 0);
    b.tail2.rotation.set(-tailDrop * e, wig * 1.3 * e + b.tail2.rotation.y * (1 - sat(k)), 0);
    b.tail3.rotation.set(-tailDrop * e * 0.8, wig * 1.6 * e + b.tail3.rotation.y * (1 - sat(k)), 0);
    if (S.kind === 'tall' && this.M.look.body === 'eel') { b.body.rotation.z += Math.sin(t * 3) * 0.08; b.tail1.rotation.x = 0.5 * e; b.tail2.rotation.x = 0.8 * e; b.tail3.rotation.x = 0.4 * e; b.tail2.rotation.y += 0.5 * Math.sin(t * 2.5); }
    if (b.jaw) b.jaw.rotation.x = 0.12 + P.jaw * 0.55 + Math.max(0, Math.sin(t * 2.3)) * 0.05;
    if (b.finL) { const f = Math.sin(t * 9) * 0.3; b.finL.rotation.y = 0.3 + f; b.finR.rotation.y = -0.3 - f; }
    if (b.lure) { b.lure.rotation.x = Math.sin(t * 4) * 0.12 - P.lean * 0.3; b.lure.rotation.z = Math.sin(t * 2.7) * 0.12; }
    // legs
    b.pelvis.position.set(0, lerp(lie, hipY, sat(e)), P.lunge * 0.6);
    const cr = P.crouch;
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', ph = Math.sin(w + (s > 0 ? 0 : Math.PI)) * mv, lift = Math.max(0, Math.cos(w + (s > 0 ? 0 : Math.PI))) * mv;
      const extra = s > 0 ? P.lL : P.lR;
      const th = -ph * 0.75 - cr * 0.7 - extra, kn = lift * 1.0 + cr * 1.3 + 0.08 + Math.max(0, extra) * 0.8;
      b['leg' + n].rotation.set(th, 0, s * 0.1);
      b['shin' + n].rotation.set(kn, 0, 0);
      b['foot' + n].rotation.set(-(th + kn) * 0.9, s * 0.15, -s * 0.1);
    }
    // arms ride on the chest
    const ay = S.kind === 'ball' ? b.body.position.y - 0.06 : b.body.position.y + Math.sin(tilt) * (S.kind === 'tall' ? 0.1 : 0.06) - 0.04;
    const az = S.kind === 'ball' ? b.body.position.z : b.body.position.z + Math.cos(tilt) * 0.08 + 0.03;
    b.arms.position.set(b.body.position.x, ay + 0.0, az + P.lean * 0.15);
    b.arms.rotation.set(P.lean * 0.5, P.twist + P.spin, P.roll);
    if (S.kind === 'ball') b.arms.scale.setScalar(Math.max(0.001, lim) * (1 + P.puff * 0.8));
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R', ax = s > 0 ? P.aLx : P.aRx, az2 = s > 0 ? P.aLz : P.aRz, el = s > 0 ? P.eL : P.eR;
      const r = b['arm' + n].rotation;
      r.set(ax + s * sw * 0.6, 0, s * (0.28 + az2 + br * 0.03));
      // Z spread is applied after the X swing, so flip it once the arm is overhead to keep it outward
      r.z *= clamp(Math.cos(r.x) * 2.5, -1, 1);
      b['fore' + n].rotation.set(-0.35 - el, 0, 0);
    }
  }

  // Choose target channels for a simulation state.
  targets(f) {
    const P = this.tgt; for (const c of CH) P[c] = 0;
    const guard = !!this.M.look.glove, t = this.t;
    // stance
    if (guard) { P.aLx = -0.75; P.aRx = -0.55; P.eL = 1.25; P.eR = 1.35; P.aLz = P.aRz = 0.3; P.crouch = 0.25 + Math.sin(t * 7) * 0.08; P.twist = 0.25; }
    else if (this.crab) { P.aLx = Math.sin(t * 3) * 0.15 - 0.2; P.aRx = Math.sin(t * 3 + 2) * 0.15 - 0.2; P.aLz = P.aRz = 0.2; }
    else { P.aLx = -0.5 + Math.sin(t * 3) * 0.08; P.aRx = -0.5 - Math.sin(t * 3) * 0.08; P.aLz = P.aRz = 0.35; P.eL = P.eR = 0.7; P.crouch = 0.2; P.lean = 0.12; }
    if (f.guard && !this.crab) { P.aLx = P.aRx = -1.3; P.aLz = P.aRz = -0.25; P.eL = P.eR = 1.0; }
    P.jaw = 0.25;
    let rate = 14;
    const m = MOVES[f.move];
    if (f.st === 'rise') {
      const u = f.t / T.riseS; rate = 12;
      const roar = sstep(0.45, 0.75, u);
      P.aLx = P.aRx = lerp(0.3, -2.4, roar); P.aLz = P.aRz = 0.7 * roar + 0.2; P.eL = P.eR = 0.4; P.jaw = roar; P.lean = -0.25 * roar; P.headX = -0.3 * roar; P.crouch = (1 - roar) * 0.8; P.shake = 0.01 * roar;
      if (this.crab) { P.aLx = P.aRx = -0.9 * roar; P.aLz = P.aRz = 0.5; }
    } else if (f.st === 'wind' && m) {
      const u = sat(f.t / (f.wind || m.wind)), q = outCubic(u * 1.3); rate = 18; P.shake = u > 0.6 ? 0.008 : 0; P.jaw = 0.5 + u * 0.5;
      switch (m.shape) {
        case 'arc': P.twist = -0.9 * q; P.aRx = lerp(-0.7, 0.5, q); P.aRz = 0.9 * q; P.eR = 1.5; P.aLx = -1.4; P.eL = 0.5; P.lean = -0.15 * q; P.crouch = 0.4; P.lunge = -0.06 * q;
          if (f.move === 'bite') { P.lean = -0.4 * q; P.jaw = 1.2; P.crouch = 0.7 * q; P.twist = 0; P.aLx = P.aRx = 0.6; }
          if (this.crab) { P.aRx = -1.3 * q; P.aLx = -1.0 * q; P.aLz = P.aRz = 0.6; } break;
        case 'lane': P.lean = 0.6 * q; P.crouch = 0.9 * q; P.aLx = P.aRx = 0.9 * q; P.aLz = P.aRz = 0.3; P.eL = P.eR = 0.2; P.lL = 0.6 * q; P.lR = -0.4 * q; P.headX = -0.3; P.lunge = -0.1 * q; break;
        case 'ring':
          if (f.move === 'burst') { P.puff = 0.55 * u; P.shake = 0.02 * u; P.aLz = P.aRz = 1.2; P.aLx = P.aRx = 0; P.jaw = 0.1; }
          else if (f.move === 'zap') { P.crouch = 0.8 * q; P.lean = 0.4 * q; P.aLx = P.aRx = -1.2; P.aLz = P.aRz = -0.5 * q; P.eL = P.eR = 1.6; P.shake = 0.015 * u; }
          else { P.aLx = P.aRx = -2.9 * q; P.aLz = P.aRz = 0.2; P.eL = P.eR = 0.3; P.lean = -0.35 * q; P.crouch = -0.1; if (this.crab) P.aLx = P.aRx = -1.4 * q; }
          break;
        case 'target': P.crouch = 1.1 * q; P.lean = 0.45 * q; P.aLx = P.aRx = 1.0 * q; P.eL = P.eR = 0.2; break;
        case 'aim': P.lean = -0.4 * q; P.headX = -0.35 * q; P.puff = 0.18 * q; P.jaw = 0.3 + q; P.aLz = P.aRz = 0.9 * q; P.aLx = P.aRx = 0.2; if (m.nova) P.puff = 0.35 * q; break;
        case 'rain': case 'self': P.aLx = P.aRx = (this.crab ? -1.4 : -2.8) * q; P.aLz = P.aRz = 0.5 + Math.sin(t * 14) * 0.15; P.eL = P.eR = 0.2; P.headX = -0.5 * q; P.lean = -0.25 * q; P.jaw = 1; break;
      }
    } else if (f.st === 'act' && m) {
      rate = 30; P.jaw = 1;
      switch (m.shape) {
        case 'arc': P.twist = 0.8; P.aRx = -1.65; P.aRz = -0.15; P.eR = -0.3; P.aLx = -0.3; P.eL = 1.6; P.lean = 0.35; P.lunge = 0.14; P.lL = 0.5; P.lR = -0.4; P.crouch = 0.3;
          if (f.move === 'bite') { P.lean = 0.7; P.jaw = f.t < 0.08 ? 1.2 : 0; P.lunge = 0.25; P.twist = 0; }
          if (f.move === 'swipe') { P.twist = 1.2; P.aRz = 1.0 - sat(f.t / m.act) * 1.4; }
          if (this.crab) { P.aRx = 0.5; P.aLx = 0.4; P.aLz = P.aRz = -0.4; P.eL = P.eR = 1; } break;
        case 'lane': P.lean = 0.95; P.aLx = P.aRx = 1.1; P.aLz = P.aRz = 0.4; P.eL = P.eR = 0; P.headX = -0.5; P.crouch = 0.3; break;
        case 'ring':
          if (f.move === 'zap') { P.aLz = P.aRz = 1.5; P.aLx = P.aRx = -0.3; P.eL = P.eR = -0.3; P.lean = -0.4; P.shake = 0.03; P.jaw = 1.3; P.crouch = -0.2; }
          else { P.aLx = P.aRx = this.crab ? 0.6 : -0.7; P.eL = P.eR = 0; P.lean = 0.6; P.crouch = 1; } break;
        case 'target': { const u = sat(f.t / m.act); P.aLx = P.aRx = u < 0.7 ? -2.8 : -0.8; P.lL = 0.9 * (1 - u); P.lR = 0.5 * (1 - u); P.lean = lerp(-0.3, 0.6, u); if (u > 0.85) P.crouch = 1; break; }
        case 'aim': P.lean = 0.35 + Math.sin(f.t * 40) * 0.08; P.headX = 0.15; P.jaw = 1.3; P.aLx = P.aRx = 0.6; P.aLz = P.aRz = 0.6; P.lunge = -0.05; if (m.nova) P.aLz = P.aRz = 1.5; break;
        case 'rain': case 'self': P.aLx = P.aRx = this.crab ? 0.3 : -1.5; P.aLz = P.aRz = 0.3; P.eL = P.eR = 0; P.lean = 0.3; break;
      }
    } else if (f.st === 'rec') {
      rate = 7; P.lean = 0.4; P.crouch = 0.45 + Math.sin(t * 9) * 0.08; P.aLx = P.aRx = -0.2; P.aLz = P.aRz = 0.15; P.eL = P.eR = 0.2; P.jaw = 0.6 + Math.sin(t * 9) * 0.3; P.headX = 0.2; P.twist = 0;
      if (this.crab) { P.aLx = P.aRx = 0.9; }
    } else if (f.st === 'stun') {
      rate = 10; P.roll = Math.sin(t * 6) * 0.3; P.headY = Math.sin(t * 5) * 0.5; P.lean = -0.2; P.aLz = P.aRz = 0.5; P.aLx = P.aRx = 0; P.eL = P.eR = 0; P.jaw = 0.7; P.crouch = 0.4;
    } else if (f.st === 'flee') { P.aLx = P.aRx = -2.8; P.aLz = P.aRz = 0.4 + Math.sin(t * 20) * 0.3; P.lean = 0.3; P.jaw = 1; }
    return rate;
  }

  // Drive everything from a sim fish.
  update(f, dt, o = {}) {
    this.t += dt;
    const t = this.t, len = this.len, b = this.b;
    spring(this.sq, 0, 260, 14, dt); spring(this.flinch, 0, 300, 18, dt);
    this.sq.x = clamp(this.sq.x, -0.35, 0.35); this.flinch.x = clamp(this.flinch.x, -1, 1.5);
    const B = this.M.B, halfW = this.crab ? 0.12 : B ? B.w : 0.13, halfH = this.crab ? 0.12 : B ? B.h : 0.14;
    const flat = this.crab || !B || B.ball; // lies on its back/belly rather than its side
    this.lieRoll = this.crab ? 0 : !B ? 0 : B.ball ? 0.5 : 1.45; this.lieY = (flat ? halfH * (this.crab ? 1 : 0.9) : halfW) * 0.95;
    let scale = len, glow = 0;
    this.root.position.set(f.x, f.y, f.z); this.root.rotation.set(0, f.yaw, 0);
    this.inner.position.set(0, 0, 0); this.inner.rotation.set(0, 0, 0);
    const st = f.st;
    if (st === 'fly' || st === 'swim') {
      const u = st === 'fly' ? sat(f.t / f.dur) : 0;
      this.swim(t, 0.4, 22);
      if (st === 'fly') { this.inner.rotation.x = lerp(-0.9, 0.7, u); this.inner.rotation.z = u * (this.lieRoll + 6.283 * (f.big ? 0 : 1)); this.inner.position.y = 0.3 * len * 0.5 + 0.2; if (b.jaw) b.jaw.rotation.x = 0.6; }
      scale = len * (o.small ?? 0.8);
    } else if (st === 'flop' || st === 'settle' || st === 'twitch') {
      scale = len * (o.small ?? 0.8);
      // bursts of flapping with rests between
      const cyc = (t * 1.7 + this.seed) % 1, act = st === 'settle' ? Math.max(0, 1 - f.t * 1.5) * 0.5 : cyc < 0.55 ? Math.sin((cyc / 0.55) * Math.PI) : 0.08;
      let hop = st === 'flop' ? Math.max(0, Math.sin(cyc / 0.55 * Math.PI)) * (cyc < 0.55 ? 0.16 : 0) : 0;
      if (st === 'twitch') {
        // a wrong, jerky shudder; the brows come down
        const u = sat(f.t / T.twitchS), j = Math.sin(f.t * 45) > 0.2 ? 1 : 0;
        this.swim(t, 0.05, 30, 0.3 * Math.sign(Math.sin(f.t * 16)) * (0.4 + u));
        hop = (Math.sin(f.t * 26) * 0.5 + 0.5) * 0.06 * u + (u > 0.7 ? (u - 0.7) * 0.8 : 0);
        this.inner.position.x = (j - 0.5) * 0.04 * len;
        if (b.brow) b.brow.scale.setScalar(Math.max(0.001, sstep(0.2, 0.5, u)));
        if (b.jaw) b.jaw.rotation.x = 0.3 + 0.3 * Math.sin(t * 30);
        glow = u;
      } else this.swim(t, 0.12 + act * 0.4, 6 + act * 16, act * 0.2);
      b.body.rotation.z = this.crab ? Math.sin(t * 20) * 0.1 * act : this.lieRoll;
      this.lieYaw = f.yaw; this.lieHop = hop * Math.min(scale, 2.5);
      this.inner.position.y = this.lieY * scale + this.lieHop;
      if (st === 'settle') { const u = sstep(0.9, 1.6, f.t); this.inner.position.y += u * 0.8; this.inner.rotation.y = u * 8; scale *= 1 - u * 0.95; }
    } else if (st === 'dead') {
      const u = sat(f.t / 0.5);
      this.mv = 0;
      const P = this.pose; const k2 = damp(10, dt);
      for (const c of CH) P[c] = lerp(P[c], 0, k2);
      P.aLz = P.aRz = lerp(P.aLz, 1.3, k2); P.jaw = 1; P.lL = 0.5 + Math.sin(t * 20) * 0.4 * (1 - u); P.lR = -0.2; P.lean = -0.3;
      this.stand(1);
      if (b.brow) b.brow.scale.setScalar(0.001);
      // topple backwards, limbs shrink away at the end
      const fall = outCubic(sat(f.t / 0.55));
      this.inner.rotation.x = -fall * (this.crab ? 3.0 : 1.45);
      scale = len * this.bulk * lerp(1, 0.85, sstep(0.6, 1.4, f.t));
      this.inner.position.y = fall * (this.crab ? 0.75 : 0.12 + halfW) * scale; this.inner.position.z = fall * 0.4 * scale * (this.crab ? 0 : 1);
      const end = f.big ? 4 : 2.6; this.U.uDissolve.value = sstep(end - 0.9, end, f.t) * 1.05;
      if (f.t > 0.8) this.hideLimbs(1 - sstep(0.8, 1.3, f.t));
    } else {
      const rise = f.big ? T.riseS * 1.6 : T.riseS;
      const k = st === 'rise' ? sat(f.t / (rise * 0.75)) : 1;
      if (st === 'rise' && !this.wasUp) { Object.assign(this.pose, zero()); this.sq.v += 3; }
      this.wasUp = true;
      // carry over the way it lay, so getting up never snaps round or drops
      if (k < 1 && this.lieYaw !== undefined) {
        this.root.rotation.y = f.yaw + wrap(this.lieYaw - f.yaw) * (1 - smooth(k * 1.25));
        this.inner.position.y = this.lieHop * (1 - smooth(k * 1.5));
      }
      const rate = this.targets(st === 'rise' ? { ...f, st, t: (f.t / rise) * T.riseS, move: f.move } : f), kk = damp(rate, dt);
      for (const c of CH) this.pose[c] += (this.tgt[c] - this.pose[c]) * kk;
      this.mv += ((f.moving || 0) - this.mv) * damp(10, dt);
      this.walk += dt * (f.st === 'act' ? 26 : 11) * (0.4 + this.mv) * clamp(1.6 / Math.sqrt(len), 0.55, 1.3);
      if (k < 1) this.swim(t, 0.3 * (1 - k), 20);
      this.stand(k);
      if (k < 1 && b.brow) b.brow.scale.setScalar(1);
      scale = len * lerp(o.small ?? 0.8, this.bulk, heave(k, 0.12));
      if (st === 'wind') glow = 0.35 + 0.65 * sat(f.t / (f.wind || 0.6));
    }
    const sq = this.sq.x;
    this.inner.scale.set(scale * (1 - sq * 0.5), scale * (1 + sq), scale * (1 - sq * 0.5));
    // flashes
    // brief and spaced out, so sustained fire never bleaches the fish
    this.flCd = (this.flCd || 0) - dt; let fl = 0;
    if (f.flash > 0 && this.flCd <= 0) { fl = (o.flash ?? 1); this.flCd = f.big ? 0.3 : 0.18; }
    this.fl = Math.max(fl, (this.fl || 0) - dt * 14);
    if (this.fl > 0.01) { this.U.uFlash.value = this.fl * (f.big ? 0.35 : 0.6); this.U.uFlashCol.value.setRGB(1, 0.85, 0.7); }
    else if (glow > 0) { this.U.uFlash.value = glow * (0.16 + 0.12 * Math.sin(t * 30)) * (0.4 + 0.6 * (o.flash ?? 1)); this.U.uFlashCol.value.setRGB(1, 0.25, 0.1); }
    else this.U.uFlash.value = 0;
    const hostile = this.wasUp && st !== 'dead';
    this.U.uRim.value = hostile ? 0.55 + glow * 1.5 : 0.3;
    if (hostile) this.U.uRimCol.value.setRGB(1, glow ? 0.35 : 0.55, glow ? 0.2 : 0.4); else this.U.uRimCol.value.setRGB(1, 0.95, 0.85);
  }
}
