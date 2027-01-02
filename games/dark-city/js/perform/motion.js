// How a body moves: clips blended, gaze, hands on things, fitting into seats, cars and other bodies.
// Mixed into Figure (js/cast/figure.js).
import * as THREE from '../vendor/three.js';
import { clamp, damp, hash, lerp, smooth, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { blendFrom, addFrom } from './anim.js';
import { GRIPS, IMPLIED, IMPLIED_L, standIn, freeStandIn, cordless } from './held.js';
import { findRide, toBody } from './ride.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), Q_ = Q, bx = V(), by = V();
const qa = Q(), qb = Q(), qc = Q(), qd = Q(), e3 = new THREE.Euler(), va = V(), vb = V(), vc = V(), vd = V(), m4 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);

// Finger shapes: [thumb, index, others] curl 0..1, spread.
const HANDS = { point: [0.7, 0.02, 1, 0], temple: [0.8, 0.12, 0.75, 0], spread: [0.05, 0.05, 0.08, 1], claw: [0.35, 0.4, 0.5, 1], fist: [0.9, 1, 1, 0], gun: [0.6, 0.45, 1, 0], open: [0.1, 0.08, 0.12, 0.3] };
const LOCO_OK = /^(float|floatTune|hover|swim|tread|climb|carried|row|cower|sneak)/; // poses that persist while moving
const UPPER_WHILE_MOVING = /^(aim|aimRifle|holdPhone|holdUp|handsUp|read|tune|tunePush|tuneStrain|command|smoke|drink|armsCrossed)/;
// Acts that colour whatever the body is doing and are laid over it.
const ADDITIVE = /^(nod|shake|sigh|laugh|turnLook|lookAround)$/;
// Acts of conversation, played smaller in a close frame.
const GENTLE = /^(nod|shake|shrug|wave|gasp|recoil|startle|laugh|sigh|facepalm|lookAround|turnLook)$/;
const SLOTS = { pad: 'handL', handR: 'handR', handL: 'handL', right: 'handR', left: 'handL', R: 'handR', L: 'handL', r: 'handR', l: 'handL', head: 'head', chest: 'upperChest', back: 'upperChest', hips: 'hips', hip: 'hips', mouth: 'head' };

export class Motion {
  // ------------------------------------------------------------ control
  clip(name, kind = 'pose') { return this.anims.find(name, this.sex, kind); }
  // The take of a pose this figure keeps to. `s.take` picks one outright.
  take(name, s) {
    const n = this.anims.takes?.[name];
    if (!n || n < 2) return this.clip(name);
    if (this.takeSeed === undefined) this.takeSeed = hash(String(this.o.seed ?? `${this.id}:${s.actor?.id ?? this.cast.count}`));
    let i = s.take ?? (this.takeSeed >>> 3) % n;
    // riders and the leading players, whose marks were staged with care, keep to the plainer takes
    if (s.take == null && (this.def.hero || s.actor?.ride) && name !== 'sleepSlump') i = 0;
    return (i && this.clip(`${name}_${i}`)) || this.clip(name);
  }
  duration(name) { const c = this.clip(name, 'act'); return c ? c.dur : 0; }
  act(name, o = {}) {
    const { rate = 1, hold } = o || {};
    let c = this.clip(name, 'act'); if (!c) return 0;
    const alt = this.actFor?.(name, c, o || {}); if (alt) c = alt;
    if (this.acting && this.acting.w > 0.05) this.snapshot(T.actInSec);
    const keep = hold ?? !!c.hold;
    this.acting = { c, name, t: 0, rate: rate || 1, hold: keep, w: 0, mask: c.mask && c.mask !== 'full' ? c.mask : null, out: false, into: !!c.hold, // falls take the whole body
      add: !keep && (c.add || ADDITIVE.test(name)), gentle: GENTLE.test(name), at: o?.at, target: o?.target, thing: o?.thing, o };
    return c.dur / (rate || 1);
  }
  stop() { if (this.acting) { this.acting.hold = false; this.acting.out = true; } }
  get busy() { return !!this.acting && !this.acting.out && this.acting.t < this.acting.c.dur; }
  snapshot(d) { this.prev.set(this.pose); this.seatPrev = this.seatK; this.fade = d > 0 && !this.fresh ? 0 : 1; this.fadeDur = d || 1; }
  teleport() { this.fresh = true; this.fade = 1; if (this.acting?.hold || this.acting?.out) this.acting = null; }

  bone(name, out = V()) {
    const B = this.B; let b = this.bones[B[name]], off = null;
    if (name === 'head') off = this.faceOff; else if (name === 'brow') { b = this.bones[B.head]; off = this.browOff; }
    else if (name === 'mouth') { b = this.bones[B.head]; off = this.mouthOff; } else if (name === 'eyes') { b = this.bones[B.head]; off = this.faceOff; }
    else if (name === 'chest') { b = this.bones[B.upperChest]; off = vc.set(0, 0.05, 0.08); }
    else if (name === 'handL' || name === 'handR') off = this.gripPoint(name, vc);
    if (!b) b = this.bones[B.upperChest];
    this.root.updateWorldMatrix(true, false); this.syncWorld(b);
    out.set(0, 0, 0); if (off) out.copy(off); return out.applyMatrix4(b.matrixWorld);
  }
  syncWorld(b) { const chain = []; for (let o = b; o && o !== this.root; o = o.parent) chain.push(o); for (let i = chain.length - 1; i >= 0; i--) { const o = chain[i]; o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); } }
  gripPoint(hand, out) { const k = this.rest[this.B['index' + hand[4]]].clone().sub(this.rest[this.B[hand]]); return out.set(k.x * 0.85, -0.028 * (this.hip / 0.98), k.z * 0.4); }

  // slot: handR (default), handL, head, chest, back, hips, mouth, or any bone name.
  attach(slot, obj) {
    if (slot && slot.isObject3D) [slot, obj] = ['handR', slot];
    slot = slot || 'handR';
    const old = this.slots[slot];
    if (old) { old.pivot.removeFromParent(); dropHeld(old); delete this.slots[slot]; }
    if (!obj) return null;
    const h = obj.userData.held; return this.mount(slot, obj, typeof h === 'string' ? h : obj.userData.id || obj.name);
  }
  mount(slot, obj, id) {
    const bn = SLOTS[slot] || (this.B[slot] != null ? slot : 'handR'), bone = this.bones[this.B[bn]], pivot = new THREE.Group();
    const [mode, curl] = GRIPS[id] || ['fist', 0.8];
    const s = { obj, pivot, id, mode, curl, bone: bn };
    if (bn === 'handL' || bn === 'handR') {
      const sg = bn === 'handL' ? 1 : -1; this.gripPoint(bn, pivot.position);
      // in the T-pose fingers run along x*sg, the palm faces -Y and the thumb +Z
      const f = new THREE.Vector3(sg, 0, 0), palm = new THREE.Vector3(0, -1, 0), th = new THREE.Vector3(0, 0, 1), k = this.hip / 0.98;
      let z, y;
      if (mode === 'gun') { z = f.clone().addScaledVector(th, 0.2).normalize(); y = th.clone(); }
      else if (mode === 'pinch') { z = f.clone().addScaledVector(th, 0.5).normalize(); y = palm.clone(); pivot.position.x += sg * 0.02 * k; pivot.position.z += 0.02 * k; }
      else if (mode === 'smoke') { z = f.clone().addScaledVector(palm, 0.5).addScaledVector(th, 0.3).normalize(); y = th.clone(); pivot.position.x += sg * 0.03 * k; pivot.position.z += 0.015 * k; }
      else if (mode === 'down') { z = th.clone().negate(); y = f.clone(); }
      else if (mode === 'up') { z = f.clone(); y = th.clone(); pivot.position.y -= 0.025 * k; }
      else if (mode === 'ear') { z = th.clone(); y = palm.clone().negate(); }
      else if (mode === 'staff') { z = th.clone().negate().addScaledVector(f, 0.5).normalize(); y = f.clone(); }
      else if (mode === 'tool') { z = th.clone().addScaledVector(f, 1.1).normalize(); y = f.clone(); }
      else { z = th.clone().addScaledVector(f, 0.35).normalize(); y = f.clone(); }
      basis(pivot.quaternion, y, z); s.base = pivot.quaternion.clone(); s.at = pivot.position.clone();
      if (mode === 'chest') { s.bone = 'upperChest'; pivot.position.set(0, -0.1 * k, 0.2 * k); pivot.quaternion.identity(); s.base.identity(); s.at.copy(pivot.position); this.bones[this.B.upperChest].add(pivot); }
      else bone.add(pivot);
    } else {
      if (slot === 'back') { pivot.position.set(0, 0, -0.16); pivot.rotation.y = Math.PI; }
      else if (slot === 'mouth') pivot.position.copy(this.mouthOff);
      else if (bn === 'head') pivot.position.set(0, this.faceOff.y + 0.12, this.faceOff.z - 0.08);
      else if (bn === 'upperChest') pivot.position.set(0, 0, 0.16);
      else if (bn === 'hips') pivot.position.set(-0.18, 0, 0.05);
      bone.add(pivot); s.mode = 'fixed';
    }
    pivot.scale.setScalar(1 / this.scale);
    if (obj) pivot.add(obj);
    this.slots[slot] = s; return obj;
  }
  // Puts a named thing in a hand. Models come from the prop library when there is one.
  hold(id, slot = 'handR') {
    slot = slot || 'handR';
    this.attach(slot, null); if (!id) return null;
    const props = id === 'pencil' || id === 'pad' || id === 'stick' ? null : this.cast.props?.();
    if (props) {
      this.mount(slot, null, id); const s = this.slots[slot]; s.lent = true;
      Promise.resolve(props).then((p) => p.held(id)).then((obj) => (obj && !obj.userData.missing ? obj : standIn(this.R, id)), () => standIn(this.R, id)).then((obj) => {
        s.obj = obj; if (this.slots[slot] !== s || this.dead) { dropHeld(s); return; }
        if (id === 'phone') cordless(obj);
        s.pivot.add(obj);
      });
      return s.pivot;
    }
    return this.mount(slot, standIn(this.R, id), id);
  }
  // A pose that calls for something in the hand supplies it when the hand is empty.
  imply(s) {
    const name = s.asleep || this.o.imply === false ? null : s.overlay || this.curName;
    const want = IMPLIED[name] && !this.slots.handR && !this.slots.handL && !this.def.alien ? IMPLIED[name] : null;
    if (want === (this.slots.implied?.id || null)) return;
    this.hold(want, 'implied');
    const also = want && IMPLIED_L[name]; if (also || this.slots.pad) this.hold(also || null, 'pad');
  }

  choose(s) {
    let name = s.pose || null; const moving = (s.speed || 0) > T.moveStartMps;
    if (s.asleep) {
      if (!name || !/^(sleep|lie|sitSlump|carried|recline)/.test(name)) name = name && (/^sit/.test(name) || (this.clip(this.instead?.[name] || name)?.seat && /^play/.test(name))) ? 'sitSlump' : name === 'leanWall' ? 'sleepWall' : name && /^(crouch|kneel|cower)/.test(name) ? 'lieSide' : this.sleepClip;
    } else if (s.air && !name) name = this.def.alien ? 'hover' : 'air';
    if (this.instead && this.instead[name]) name = this.instead[name];
    if (name === 'idle' && this.def.idle) name = this.def.idle;
    if (name && this.def.poses?.[name]) name = this.def.poses[name];
    else if (name === 'talk' && this.def.alien) name = this.clip('talkAlien') ? 'talkAlien' : null;
    else if (name === 'sleepStand' && s.asleep) name = this.sleepClip;
    // an accordion is played on the lap by whoever already sits, behind the wheel too
    if ((name === 'sitDrive' || (s.overlay === 'playAccordion' && name && this.clip(name)?.seat)) && (this.slots.handR?.id === 'accordion' || this.slots.handL?.id === 'accordion') && this.clip('sitAccordion')) name = 'sitAccordion';
    if (name === 'carryBody' && moving && !s.asleep && this.clip('carry', 'gait')) return { name: null, over: null, gait: 'carry' };
    if (name && moving && !s.asleep && !LOCO_OK.test(name)) return { name: null, over: UPPER_WHILE_MOVING.test(name) ? name : null };
    return { name, over: null };
  }

  motion(dt, s, fresh) {
    const A = this.anims, P = this.pose;
    this.attend(dt, s, fresh);
    if (!this.started && this.clip('sleepStand3')) { const r = this.rand(); this.sleepClip = r < 0.4 ? 'sleepStand' : r < 0.6 ? 'sleepStand2' : r < 0.8 ? 'sleepStand3' : 'sleepStand4'; }
    const { name, over, gait } = this.choose(s); if (gait || (s.speed || 0) > T.moveStartMps) this.gaitNow = gait || null;
    const key = name && this.clip(name) ? name : '';
    if (key !== this.curName || !this.started || (s.take != null && s.take !== this.takeNow)) {
      const was = this.cur, next = key ? this.take(key, s) : null; this.takeNow = s.take;
      let d = T.poseFadeSec;
      if (next?.seat || was?.seat) d = T.sitFadeSec; if (next?.lie || was?.lie) d = T.lieFadeSec;
      if (s.asleep && next?.shut) d = T.sleepFadeSec; else if (was?.shut && this.wasAsleep) d = T.wakeFadeSec;
      if (this.started) this.snapshot(d);
      // getting up from a held fall flows straight into the next pose
      const held = this.acting?.hold && this.started ? this.acting : null;
      if (held && next?.lie && held.c.hold) { held.hold = false; held.out = held.t >= held.c.dur; } // a fall flows on into lying
      else if (held && (held.t >= held.c.dur || !held.c.hold)) this.acting = null;
      this.cur = next; this.curName = key; this.t = next ? (next.loop ? this.rand() * next.dur : 0) : this.t; this.started = true;
    }
    this.wasAsleep = !!s.asleep;
    const sp = Math.max(0, +s.speed || 0);
    const before = this.speed; this.speed = fresh ? sp : damp(this.speed, sp, T.speedDampPerSec, dt);
    this.t += dt * (s.rate || 1);

    // aboard a car or boat
    if (!this.cur?.seat || this.asset.shared) this.ride = null;
    else if (fresh || (this.rideT = (this.rideT || 0) - dt) <= 0 || this.rideFor !== this.cur) { this.ride = s.ride === false ? null : findRide(this.root); this.rideT = 1 + this.rand() * 0.5; this.rideFor = this.cur; }
    if (this.ride?.oars && this.curName === 'row') this.stroke(dt, fresh);

    if (this.cur) {
      A.sample(this.cur, this.t, P, 1); this.seatK = this.cur.seat ? 1 : 0;
    } else {
      this.seatK = 0;
      const idle = (this.directed && this.stance() && this.clip(this.bd.stance)) || this.clip(this.idleClip) || this.clip('idle');
      A.sample(idle, this.t, P, 1);
      const mw = sp > T.moveStartMps ? 1 : 0; this.moveW = fresh ? mw : damp(this.moveW, mw, T.moveBlendPerSec, dt);
      if (this.moveW > 0.005) this.locomote(dt, s, P);
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); const w = smooth(this.fade); blendFrom(this.prev, P, w, this.nt); this.seatK = lerp(this.seatPrev, this.seatK, w); }

    // upper body laid over whatever the legs do
    const ov = s.overlay === 'playAccordion' && this.curName === 'sitAccordion' ? null : s.overlay || over;
    const oc = ov ? this.clip(ov) : null; if (oc) this.overName = ov;
    if (oc && oc !== this.overClip) { if (this.overClip && this.overW > 0.05) { this.overPrev = this.overClip; this.overMix = 0; this.overPrevT = this.overT; } else this.overMix = 1; this.overClip = oc; this.overT = 0; }
    const ow = oc ? 1 : 0; this.overW = fresh ? ow : clamp(this.overW + (ow ? 1 : -1) * dt / T.overlayFadeSec, 0, 1);
    if (this.overClip && this.overW > 0) {
      this.overT += dt; const mask = this.cur?.lie || this.curName === 'hang' ? A.masks.head : A.masks[this.overClip.over || this.overClip.mask] || A.masks.upper;
      if (this.overPrev && this.overMix < 1) { this.overMix = Math.min(1, this.overMix + dt / T.overlayFadeSec); A.sample(this.overPrev, this.overPrevT, P, smooth(this.overW), mask); A.sample(this.overClip, this.overT, P, smooth(this.overW) * this.overMix, mask); }
      else A.sample(this.overClip, this.overT, P, smooth(this.overW), mask);
    } else if (!oc) this.overClip = null;

    // one-shot
    const a = this.acting; this.headAdd = false;
    if (a) {
      a.t += dt * a.rate; const end = a.c.dur;
      const outS = a.c.hold ? T.lieFadeSec : T.actOutSec;
      if (!a.hold && a.t > end - (a.c.hold ? 0 : outS * a.rate)) a.out = true;
      a.w = fresh && a.hold ? 1 : clamp(a.w + (a.out ? -dt / outS : dt / T.actInSec), 0, 1);
      let mask = a.mask ? A.masks[a.mask] : null;
      // a full-body act done on the move, seated or lying keeps to the upper body
      if (!a.into) {
        if (!mask && !a.hold && (this.moveW > 0.5 && !this.cur || this.cur?.seat || this.cur?.lie || this.cur?.air || /^(kneel|crouch|cower|hang|sit)/.test(this.curName)) && !(/^(getUp|wake)$/.test(a.name) || /^(jump|land|vault|climbUp)$/.test(a.name) && !this.cur)) mask = A.masks.upper;
        if (!mask && (this.cur?.lie || this.curName === 'hang') && !a.hold) mask = A.masks.head;
      }
      let aw = smooth(a.w);
      if (a.gentle && this.bd) aw *= lerp(1, T.actCloseK, this.bd.close) * (this.def.alien ? 0.6 : 1);
      if (a.add) {
        // the head's share waits until the head has been aimed
        const M = mask || A.masks.upper, S = this.addMask ||= new Float32Array(this.nt), Hm = this.addHead ||= new Float32Array(this.nt), B = this.B;
        S.set(M); Hm.fill(0); for (const b of [B.neck, B.head]) { Hm[b] = S[b]; S[b] = 0; }
        const ref = this.addRef ||= A.buffer(), tmp = this.addTmp ||= A.buffer(), D = this.addD ||= A.buffer();
        addFrom(A, a.c, Math.min(a.t, end), P, aw, S, ref, tmp);
        for (const b of [B.neck, B.head]) { D[b * 4] = D[b * 4 + 1] = D[b * 4 + 2] = 0; D[b * 4 + 3] = 1; }
        addFrom(A, a.c, Math.min(a.t, end), D, aw, Hm, ref, tmp); this.headAdd = true;
      }
      else { A.sample(a.c, Math.min(a.t, end), P, aw, mask); if (!mask) this.seatK *= 1 - a.w; }
      if (a.out && a.w <= 0) this.acting = null;
    }
    this.accel = dt > 0 ? (this.speed - before) / dt : 0;
  }

  locomote(dt, s, P) {
    const A = this.anims; let g = this.gaitNow || s.gait || this.gaitName;
    if (g === 'walk' && this.def.gait && !s.gaitForce) g = this.def.gait;
    const k = this.hipW, sp = this.speed, nat = (c) => c.speed * k;
    let a = this.clip(g, 'gait') || this.clip('walk', 'gait'), b = a, mixK = 0;
    if (!a.speed) a = b = this.clip('walk', 'gait');
    if (g === 'walk' || g === 'walkFast' || g === 'walkSlow' || g === 'run' || g === 'sprint' || g === 'stroll') {
      // choose among the natural paces by speed, leaning toward the one asked for
      const lad = (this.ladder ||= ['walkSlow', 'walk', 'walkFast', 'jog', 'run', 'sprint'].map((n) => this.clip(n, 'gait')).filter(Boolean).sort((x, y) => x.speed - y.speed));
      let i = 0; while (i < lad.length - 1 && sp > nat(lad[i + 1])) i++;
      a = lad[i]; b = lad[Math.min(i + 1, lad.length - 1)];
      if ((g === 'run' || g === 'sprint') && sp > 1.2) {
        const r = this.clip(g, 'gait'), j = this.clip('jog', 'gait'), x = this.clip('sprint', 'gait');
        if (g === 'run' && sp < nat(r)) { a = j; b = r; mixK = clamp((sp - nat(j)) / (nat(r) - nat(j)), 0, 1); }
        else if (g === 'run') { a = r; b = x; mixK = clamp((sp - nat(r)) / (nat(x) - nat(r)), 0, 1); }
        else a = b = x;
      } else if (a !== b) {
        mixK = clamp((sp - nat(a)) / (nat(b) - nat(a)), 0, 1);
        // the game walks briskly; keep walking until well past a natural pace, then commit to a jog
        if (i === 2) mixK = smooth((sp / (k / 0.98) - T.jogFromMps) / 0.4);
      }
    } else if (g === 'limp' && sp > 2.6) { b = this.clip('jog', 'gait'); mixK = clamp((sp - 2.6) / 1, 0, 0.7); }
    const cyc = (c) => c.dur / (c.cycles || 1);
    const v = lerp(nat(a), nat(b), mixK), per = lerp(cyc(a), cyc(b), mixK);
    const cad = clamp(Math.max(sp, T.minStrideMps) / v, 0.5, g === 'limp' ? 2.2 : T.maxCadence);
    this.phase = (this.phase + (dt * cad) / per) % 2;
    this.gaitClip = mixK > 0.5 ? b : a;
    A.sample(a, this.phase * cyc(a), P, this.moveW);
    if (mixK > 0.01 && b !== a) A.sample(b, this.phase * cyc(b), P, this.moveW * mixK);
  }

  rot(b, x, y, z) { this.bones[b].quaternion.multiply(qa.setFromEuler(e3.set(x, y, z, 'YXZ'))); }

  apply(dt, s, fresh) {
    const B = this.B, P = this.pose, bones = this.bones, e = this.nt * 4, c = this.cur;
    for (let i = 0; i < this.nt; i++) bones[i].quaternion.fromArray(P, i * 4);
    // hips: scaled with the body, except that every sitter meets the same seat
    let y = P[e + 1] * this.hip;
    if (this.seatK > 0) { const ref = P[e + 1] * this.anims.hip; y = lerp(y, (ref - 0.105) / this.scale + 0.105 * (this.hip / this.anims.hip), this.seatK); }
    else if (c?.water != null) y += c.water / this.scale - c.water * (this.hip / this.anims.hip); // every swimmer meets the same surface
    bones[0].position.set(P[e] * this.hip + this.rest[0].x, y, P[e + 2] * this.hip + this.rest[0].z);
    // how the root itself is moving
    this.root.updateWorldMatrix(true, false);
    this.closeIn(dt, fresh);
    this.seize(dt, s, fresh);
    if (this.ride) this.aboard();
    if (s.touch != null || this.fit) this.seatFit(dt, s, fresh);
    if (this.world || this.seatfit) this.fitBody(dt, s, fresh);
    if (this.directed) this.pairBody(dt, s, fresh);
    const wp = va.setFromMatrixPosition(this.root.matrixWorld), me = this.root.matrixWorld.elements, yaw = Math.atan2(me[8], me[10]);
    let turn = 0;
    if (fresh) { this.vel.set(0, 0, 0); }
    else if (dt > 0) {
      vb.subVectors(wp, this.lastPos).divideScalar(dt); if (vb.lengthSq() > 400) vb.set(0, 0, 0);
      const cs = Math.cos(yaw), sn = Math.sin(yaw); vc.set(vb.x * cs - vb.z * sn, vb.y, vb.x * sn + vb.z * cs);
      this.vel.lerp(vc, 1 - Math.exp(-10 * dt)); turn = wrap(yaw - this.lastYaw) / dt;
    }
    this.lastPos.copy(wp); this.lastYaw = yaw;

    const t = this.time, live = c?.still || this.def.alien ? 0.3 : 1, upright = !c?.lie;
    // lean into starts, stops and turns
    const mv = this.cur ? 0 : this.moveW;
    this.lean = damp(this.lean, clamp(this.accel * T.leanPerMps2, -T.leanMaxRad, T.leanMaxRad) * mv + (this.def.stoop || 0), 6, dt);
    this.bank = damp(this.bank, clamp(-turn * this.speed * T.turnLeanPerRad * 0.3, -T.turnLeanMaxRad, T.turnLeanMaxRad) * mv, 5, dt);
    if (Math.abs(this.lean) + Math.abs(this.bank) > 1e-3) { this.rot(B.spine, this.lean * 0.5, 0, this.bank * 0.5); this.rot(B.chest, this.lean * 0.5, 0, this.bank * 0.5); }
    // breath
    const br = Math.sin(t * T.breathHz * 6.283 * (s.asleep ? 0.7 : 1)) * T.breathRad * (s.asleep ? 1.8 : 1) * live;
    this.rot(B.chest, -br, 0, 0); this.rot(B.upperChest, -br * 0.6, 0, 0); this.rot(B.neck, br, 0, 0);
    // trembling, and the strain of tuning
    const motionK = this.R.settings?.motion ?? 1;
    const tr = Math.max(+s.tremble || 0, this.tuneK * 0.6) * T.trembleRad * (0.3 + 0.7 * motionK);
    if (tr > 1e-4) {
      const f = t * T.trembleHz, n = (k) => Math.sin(f * 6.283 + k) * 0.6 + Math.sin(f * 9.1 + k * 2.3) * 0.4;
      this.rot(B.upperChest, n(1) * tr * 0.4, n(2) * tr * 0.4, 0); this.rot(B.head, n(3) * tr, n(4) * tr, n(5) * tr * 0.5);
      this.rot(B.foreArmL, 0, n(6) * tr * 1.5, 0); this.rot(B.foreArmR, 0, n(7) * tr * 1.5, 0); this.rot(B.handL, n(8) * tr * 3, 0, n(9) * tr * 2); this.rot(B.handR, n(10) * tr * 3, 0, n(11) * tr * 2);
    }

    this.bear(dt, s, fresh);
    if (this.directed) this.footwork(dt, s, fresh);
    this.aimBody(dt, s);

    // gaze: the eyes go first and the head follows, taking most but not all of the turn
    const C = this.carry, F = this.pf; let ty = 0, tp = 0, on = 0;
    const look = s.look, tgt = (this._look ||= V());
    if (look && !s.asleep && !(c?.shut) && this.curName !== 'embrace' && !(this.acting && !this.acting.mask && this.acting.w > 0.5)) {
      if (look.isVector3) vb.copy(look); else vb.set(look[0], look[1], look[2]);
      this.root.worldToLocal(vb); vb.divideScalar(this.scale); tgt.copy(vb);
      // direction in the frame of the chest
      this.chain(B.upperChest, qc, vc);
      vb.sub(vc).sub(vd.set(0, this.rest[B.head].y - this.rest[B.upperChest].y + this.faceOff.y, 0.05).applyQuaternion(qc));
      this.lookD = vb.length() * this.scale;
      vb.applyQuaternion(qd.copy(qc).invert());
      const ay = Math.atan2(vb.x, vb.z), ap = -Math.atan2(vb.y, Math.hypot(vb.x, vb.z));
      if (Math.abs(ay) < T.lookGiveUpRad) { on = 1; ty = clamp(ay, -T.lookMaxYawRad, T.lookMaxYawRad); tp = clamp(ap, -T.lookMaxPitchRad, T.lookMaxPitchRad); }
    }
    if (!on) { ty = this.lookYaw; tp = this.lookPitch; this.lookD = 0; }
    // small turns are left mostly to the eyes
    const share = T.headShare + (1 - T.headShare) * smooth((Math.abs(ty) - 0.2) / 0.6);
    const hy = ty * share, hp = tp * 0.85;
    if (fresh || this.lookW < 0.02) { this.lookYaw = hy; this.lookPitch = hp; this.lookLag = 0; this.lookV = 0; }
    else if (dt > 0) {
      const err = Math.abs(hy - this.lookYaw) + Math.abs(hp - this.lookPitch);
      if (err > 0.35 && !this.lookLag && !this.turning) { this.lookLag = T.headLagSec; this.turning = true; }
      if (err < 0.1) this.turning = false;
      if (this.lookLag > 0) this.lookLag = Math.max(0, this.lookLag - dt);
      else {
        // eases out of rest and into arrival
        this.lookV = damp(this.lookV || 0, 1, 10, dt);
        const kl = T.headPerSec * (0.35 + 0.65 * this.lookV) * (this.def.alien ? 0.6 : 1);
        this.lookYaw = damp(this.lookYaw, hy, kl, dt); this.lookPitch = damp(this.lookPitch, hp, kl, dt);
        if (err < 0.03) this.lookV *= 0.9;
      }
    }
    this.lookW = fresh ? on : damp(this.lookW, on, T.lookBlendPerSec, dt);
    const lw = this.lookW * (this.acting?.mask === 'head' && !this.acting.add ? 0.3 : 0.92);
    if (lw > 0.005) {
      const cs = upright ? T.chestShare * clamp(Math.abs(this.lookYaw) - 0.3, 0, 1) : 0;
      if (cs) bones[B.upperChest].quaternion.multiply(qa.setFromAxisAngle(Y, this.lookYaw * cs * lw));
      const rem = 1 - cs;
      bones[B.neck].quaternion.slerp(qa.setFromEuler(e3.set(this.lookPitch * 0.4, this.lookYaw * rem * 0.4, 0, 'YXZ')), lw);
      bones[B.head].quaternion.slerp(qa.setFromEuler(e3.set(this.lookPitch * 0.6, this.lookYaw * rem * 0.6, 0, 'YXZ')), lw);
    }
    // carriage of the head, and the beat of speech
    const talk = this.talk, H = F.head, fo = F.follow;
    let hpch = C.nod * (1 - lw * 0.5) + H[0] + fo[1] * T.avertHead, hyaw = C.turn * (1 - lw) + H[1] + fo[0] * T.avertHead, hroll = C.tilt + H[2];
    if (!F.say && talk > 0.01) { hpch += (this.stress - 0.2 * talk) * T.nodRad + Math.sin(t * 1.9) * 0.01 * talk; hyaw += Math.sin(t * 1.3) * 0.03 * talk; hroll += Math.sin(t * 0.9 + 1) * 0.02 * talk; }
    if (!c?.lie || !s.asleep) {
      const k = c?.lie ? 0.5 : 1;
      this.rot(B.neck, hpch * 0.35 * k, hyaw * 0.35 * k, hroll * 0.3 * k); this.rot(B.head, hpch * 0.65 * k, hyaw * 0.65 * k, hroll * 0.7 * k);
    }
    if (this.headAdd) for (const b of [B.neck, B.head]) bones[b].quaternion.multiply(qa.fromArray(this.addD, b * 4));
    // the eyes hold their mark however the head moves
    const G = (this.gazeTo ||= [0, 0]);
    if (on) {
      this.chain(B.head, qc, vc); vc.add(vd.copy(this.faceOff).applyQuaternion(qc));
      vb.subVectors(tgt, vc).applyQuaternion(qd.copy(qc).invert());
      G[0] = Math.atan2(vb.x, vb.z); G[1] = -Math.atan2(vb.y, Math.hypot(vb.x, vb.z));
    } else { G[0] = -H[1] * 0.5; G[1] = -H[0] * 0.5; }

    this.gesture(dt, s, fresh);
    this.aimHands(dt, s);
    if (this.seatfit) this.fitLimbs(dt, s, fresh);
    if (this.mate) this.pairHands(dt, s);
    if (c?.inst) this.playMusic(dt, s);
    if (this.fit) this.touchFit(dt, s, fresh);
    this.fingers(dt, fresh);
    if (this.pan) this.swing(dt, s, fresh);
    if (this.hair) this.hairSwing(dt, s, fresh);
    this.imply(s);
    // an arm carrying a bag stands off from the body
    for (const k in this.slots) {
      const sl = this.slots[k]; if (!sl.base || this.cur || sl.mode !== 'hang' && sl.mode !== 'up' && sl.mode !== 'shade') continue;
      const sd = sl.bone[4], sg = sd === 'L' ? 1 : -1, w = this.acting && !this.acting.mask ? 1 - this.acting.w : 1 - this.overW;
      if (sl.mode === 'hang') this.rot(B['upperArm' + sd], 0, 0, sg * 0.16 * w);
      else if (w > 0.01) { // cups and umbrellas are carried before the body
        this.chain(B.upperChest, qc, vc); const o = (this._c ||= V()).set(sg * 0.2, sl.mode === 'shade' ? -0.02 : -0.2, 0.36).multiplyScalar(this.hip / 0.98).applyQuaternion(qc).add(vc);
        this.reachTo(sd, o, w, (this._f ||= V()).set(-sg * 0.3, 0.05, 1).normalize(), (this._n ||= V()).set(-sg, 0, -0.3).normalize());
      }
    }
    if (this.ride) this.steer();
    if (this.gripK > 0.01) this.restrain();
    if (this.slots.pad) this.settle(this.slots.pad);
    for (const k in this.slots) { const sl = this.slots[k]; if (sl.base && k !== 'pad') this.settle(sl); }
  }

  // Two who embrace step in to meet, however far apart they were stood.
  closeIn(dt, fresh) {
    let want = 0;
    if (this.curName === 'embrace' && this.cast.live) {
      this.root.updateWorldMatrix(true, false);
      let best = T.embraceReachM;
      for (const o of this.cast.live) {
        if (o === this || o.root.parent !== this.root.parent || (o.state?.pose !== 'embrace')) continue;
        o.root.getWorldPosition(vb); this.root.worldToLocal(vb);
        const d = Math.hypot(vb.x, vb.z);
        if (d < best && vb.z > 0) { best = d; want = clamp((d - T.embraceGapM) / 2, 0, T.embraceStepM); }
      }
    }
    this.inK = fresh || !this.inK && !want ? want : damp(this.inK || 0, want, 8, dt);
    if (this.inK > 1e-3) this.bones[0].position.z += this.inK / this.scale;
  }

  // Whoever stands close behind a hostage with a knife steps up and holds them.
  seize(dt, s, fresh) {
    let who = null;
    if (this.slots.handR?.id === 'knife' && !this.asset.shared && !s.asleep && !s.overlay && (!this.cur || /^(idle|talk|still|proud)/.test(this.curName)) && this.moveW < 0.5) {
      let best = T.captorReachM;
      for (const o of this.cast.live) {
        if (o.state?.pose !== 'hostage' || o === this || o.root.parent !== this.root.parent || !o.root.visible) continue;
        vb.subVectors(o.root.position, this.root.position).applyAxisAngle(Y, -this.root.rotation.y);
        const d = Math.hypot(vb.x, vb.z);
        if (d < best && vb.z > 0.1 && Math.abs(vb.y) < 0.3 && Math.abs(wrap(o.root.rotation.y - this.root.rotation.y)) < 1) {
          best = d; who = o;
          const to = (this.gripTo ||= V()); to.set(vb.x - (vb.x < -0.05 ? -1 : 1) * T.captorSideM, 0, Math.max(0, vb.z - T.captorGapM)).clampLength(0, T.captorStepM);
        }
      }
    }
    if (!who && !this.captive) return;
    if (who) this.captive = who;
    this.gripK = fresh ? (who ? 1 : 0) : damp(this.gripK || 0, who ? 1 : 0, T.captorPerSec, dt);
    if (!who && this.gripK < 0.01 || this.captive.dead) { this.captive = null; this.gripK = 0; return; }
    this.bones[0].position.addScaledVector(this.gripTo, smooth(this.gripK) / this.scale);
    this.rot(this.B.spine, 0.08 * this.gripK, 0, 0);
  }
  // A point of another figure, given in metres in that figure's own frame from one of its bones, in this body.
  onOther(o, bone, x, y, z, out) {
    o.bone(bone, out); o.root.worldToLocal(out); out.x += x; out.y += y; out.z += z;
    return this.root.worldToLocal(o.root.localToWorld(out)).divideScalar(this.scale);
  }
  // One hand on the captive's shoulder, the blade before their throat.
  restrain() {
    const o = this.captive, w = smooth(this.gripK) * (this.acting && this.acting.mask !== 'head' ? 1 - this.acting.w : 1);
    this.gripW = w; if (w < 0.01) return;
    const G = (this._kg ||= V()), Fw = (this._kf ||= V()), N = (this._kn ||= V()), E = (this._ke ||= V());
    this.onOther(o, 'upperArmL', 0.04, 0.05, 0.06, G);
    this.reachTo('L', G, w, Fw.set(-0.5, -0.35, 1).normalize(), N.set(-0.4, -1, -0.3).normalize(), E.set(0.7, -1, -0.3));
    this.onOther(o, 'neck', -0.19, 0.08, 0.21, G);
    this.reachTo('R', G, w, Fw.set(0.45, -0.1, 1).normalize(), N.set(0.2, -0.3, -1).normalize(), E.set(-1, -0.9, -0.1));
  }

  // Keeps time with the oars: the catch when they are drawn furthest forward.
  stroke(dt, fresh) {
    const o = this.ride.oars[0], z = toBody(this, o.o, o.grip, vb).z * this.scale;
    // handles run from about 0.62 m ahead at the catch to 0.08 m at the finish
    const k = clamp((0.62 - z) / 0.54, 0, 1), ph = Math.acos(1 - 2 * k) / (2 * Math.PI);
    if (this.oarZ != null && Math.abs(z - this.oarZ) > 1e-4) this.oarBack = z > this.oarZ;
    this.oarZ = z;
    const want = (this.oarBack ? 1 - ph : ph) * this.cur.dur;
    this.t = fresh ? want : this.t + wrap(((want - this.t) / this.cur.dur) * 2 * Math.PI) / (2 * Math.PI) * this.cur.dur * Math.min(1, dt * 12);
  }

  // Sinks a tall rider under the roof and sets the feet on the floorboards.
  aboard() {
    const r = this.ride, B = this.B, bn = this.bones, u = 1 / this.scale;
    if (r.roof != null) {
      const roof = toBody(this, r.car, [r.seat[0], r.roof, r.seat[2]], vb).y;
      this.chain(B.head, qc, vc);
      const over = vc.y + this.crown() - roof;
      if (over > 0) bn[0].position.y -= Math.min(over, 0.1 * u);
    }
    if (r.floor != null) {
      const fl = toBody(this, r.car, [r.seat[0], r.floor, r.seat[2]], vb).y + this.rest[B.footL].y;
      for (const sd of 'LR') {
        const t = B['thigh' + sd], k = B['shin' + sd], f = B['foot' + sd];
        this.chain(f, qc, vc); if (vc.y >= fl - 0.01) continue;
        const F = (this._lf ||= Q()).copy(qc), G = (this._lg ||= V()).copy(vc);
        this.chain(t, qb, va); const H = (this._lh ||= V()).copy(va);
        const l1 = bn[k].position.length(), l2 = bn[f].position.length();
        G.y = fl; G.z = Math.max(G.z, H.z + Math.sqrt(Math.max(0, ((l1 + l2) * 0.86) ** 2 - (G.y - H.y) ** 2)) * 0.95);
        this.plant(t, k, f, G, F);
      }
    }
  }
  // Height of the top of the head, hat and all, above the head joint.
  crown() {
    if (this._crown == null) {
      let top = this.rest[this.B.head].y + this.faceOff.y + 0.13 * (this.hip / 0.98);
      const P = this.asset.geo.attributes.position;
      for (let i = 0; i < P.count; i++) if (P.getY(i) > top) top = P.getY(i);
      this._crown = top - this.rest[this.B.head].y;
    }
    return this._crown;
  }
  // Sets a foot at a point in body space, the knee rising forward.
  plant(t, k, f, G, F) {
    const bn = this.bones, I = this._lk ||= { qp: Q(), qt: Q(), qk: Q(), r: Q(), a: V(), e: V(), c: V(), d: V(), n: V(), E: V(), x: V(), y: V() };
    this.chain(this.kit.parent[t], I.qp, I.a); I.a.add(I.d.copy(bn[t].position).applyQuaternion(I.qp));
    I.qt.copy(I.qp).multiply(bn[t].quaternion); I.e.copy(bn[k].position).applyQuaternion(I.qt).add(I.a);
    I.qk.copy(I.qt).multiply(bn[k].quaternion); I.c.copy(bn[f].position).applyQuaternion(I.qk).add(I.e);
    const l1 = bn[k].position.length(), l2 = bn[f].position.length();
    I.d.subVectors(G, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    I.n.set(I.a.x * 0.6, 1, 0.4); I.n.addScaledVector(I.d, -I.n.dot(I.d)).normalize();
    I.E.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y);
    I.r.setFromUnitVectors(I.x.subVectors(I.e, I.a).normalize(), I.y.subVectors(I.E, I.a).normalize()); I.qt.premultiply(I.r); I.qk.premultiply(I.r);
    I.x.subVectors(I.c, I.e).normalize().applyQuaternion(I.r); I.y.copy(I.a).addScaledVector(I.d, L).sub(I.E).normalize();
    I.qk.premultiply(I.r.setFromUnitVectors(I.x, I.y));
    bn[t].quaternion.copy(I.qp).invert().multiply(I.qt); bn[k].quaternion.copy(I.qt).invert().multiply(I.qk); bn[f].quaternion.copy(I.qk).invert().multiply(F);
  }

  // Hands on the wheel or the oars.
  steer() {
    const r = this.ride, u = 1 / this.scale, w = smooth(this.fade) * (1 - this.overW) * (this.acting && this.acting.mask !== 'head' && !this.acting.add ? 1 - this.acting.w : 1);
    if (w < 0.01) return;
    const G = (this._sg ||= V()), Fw = (this._sf ||= V()), N = (this._sn ||= V());
    if (r.oars && this.curName === 'row') {
      for (const o of r.oars) {
        toBody(this, o.o, o.grip, G);
        this.reachTo(G.x > 0 ? 'L' : 'R', G, w, Fw.set(0, -0.15, 1).normalize(), N.set(0, -1, -0.15).normalize());
      }
    } else if (r.wheel && this.curName === 'sitDrive') {
      const a = Math.sin((this.t / this.cur.dur) * Math.PI * 2) * 0.12;
      for (const sd of 'LR') {
        const sg = sd === 'L' ? 1 : -1, th = (sg > 0 ? 0.4 : Math.PI - 0.4) + a, h = Math.sin(th) * 0.19;
        // the rim leans back toward the driver
        toBody(this, r.car, [r.wheel[0] + Math.cos(th) * 0.19, r.wheel[1] + h * 0.87, r.wheel[2] + h * 0.5], G);
        G.z -= 0.01 * u;
        this.reachTo(sd, G, w, Fw.set(-sg * 0.25, 0.45, 1).normalize(), N.set(-sg, -0.1, 0.35).normalize());
      }
    }
  }

  // Rotation and position of a bone in body space.
  chain(i, q, p) {
    const path = (this._path ||= []); path.length = 0; for (let b = i; b >= 0; b = this.kit.parent[b]) path.push(b);
    q.identity(); p.set(0, 0, 0);
    for (let k = path.length - 1; k >= 0; k--) { const b = this.bones[path[k]]; p.add(vd.copy(b.position).applyQuaternion(q)); q.multiply(b.quaternion); }
    return q;
  }

  // Where a bone's grip sits in body space.
  palm(hand, out) { this.chain(this.B[hand], qa, out); return out.add(this.gripPoint(hand, vd).applyQuaternion(qa)); }

  // Moves a palm to a point in body space, bending the elbow where it already bends. fwd and palm optionally turn the hand.
  reachTo(sd, target, w = 1, fwd = null, palm = null, elbow = null) {
    const B = this.B, bn = this.bones, u = B['upperArm' + sd], f = B['foreArm' + sd], h = B['hand' + sd], sg = sd === 'L' ? 1 : -1;
    const I = this._ik ||= { qp: Q(), qu: Q(), qf: Q(), qh: Q(), a: V(), e: V(), t: V(), g: V(), d: V(), n: V(), x: V(), y: V(), z: V(), r: Q() };
    this.chain(this.kit.parent[u], I.qp, I.a);
    I.a.add(I.d.copy(bn[u].position).applyQuaternion(I.qp)); I.qu.copy(I.qp).multiply(bn[u].quaternion);
    I.e.copy(bn[f].position).applyQuaternion(I.qu).add(I.a); I.qf.copy(I.qu).multiply(bn[f].quaternion);
    I.t.copy(bn[h].position).applyQuaternion(I.qf).add(I.e); I.qh.copy(I.qf).multiply(bn[h].quaternion);
    if (fwd) { // hand frame: fingers along x*sg, palm toward -y
      I.x.copy(fwd).multiplyScalar(sg); I.y.copy(palm).negate(); I.z.crossVectors(I.x, I.y).normalize(); I.y.crossVectors(I.z, I.x);
      I.qh.slerp(I.r.setFromRotationMatrix(m4.makeBasis(I.x, I.y, I.z)), w);
    }
    I.g.copy(this.gripPoint('hand' + sd, I.d)).applyQuaternion(I.qh).negate().add(target); I.g.lerp(I.t, 1 - w);
    const l1 = bn[f].position.length(), l2 = bn[h].position.length();
    I.d.subVectors(I.g, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L); L = clamp(L, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    I.n.subVectors(I.e, I.a); I.n.addScaledVector(I.d, -I.n.dot(I.d)); I.n.x += sg * 0.03; I.n.y -= 0.05; I.n.z -= 0.02;
    if (elbow) I.n.normalize().lerp(elbow, w);
    I.n.addScaledVector(I.d, -I.n.dot(I.d)).normalize();
    const E = I.x.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y), T = I.y.copy(I.a).addScaledVector(I.d, L);
    I.r.setFromUnitVectors(I.z.subVectors(I.e, I.a).normalize(), I.n.subVectors(E, I.a).normalize()); I.qu.premultiply(I.r);
    I.z.subVectors(I.t, I.e).normalize().applyQuaternion(I.r); I.qf.premultiply(I.r);
    I.r.setFromUnitVectors(I.z, I.n.subVectors(T, E).normalize()); I.qf.premultiply(I.r);
    bn[u].quaternion.copy(I.qp).invert().multiply(I.qu); bn[f].quaternion.copy(I.qu).invert().multiply(I.qf); bn[h].quaternion.copy(I.qf).invert().multiply(I.qh);
  }

  // Bags hang plumb, cups stay level, canes find the floor, papers turn to the reader, receivers meet the ear.
  settle(sl) {
    const B = this.B, pv = sl.pivot, m = sl.mode, k = this.hip / 0.98;
    const pose = this.overW > 0.5 && this.overName ? this.overName : this.curName;
    this.chain(B[sl.bone], qc, vc);
    const P = this._p ||= V(), Q = this._q ||= Q_(), Yd = this._y ||= V(), Zd = this._z ||= V(), O = this._o ||= V();
    P.copy(sl.at).applyQuaternion(qc).add(vc); Q.copy(qc).multiply(sl.base);
    const other = sl.bone === 'handL' ? 'handR' : 'handL', sg = sl.bone === 'handL' ? 1 : -1;
    if (m === 'hang') Q.setFromEuler(e3.set(this.lean * 2 + clamp(this.vel.z, -3, 3) * 0.03, sg < 0 ? Math.PI : 0, 0, 'YXZ'));
    else if (m === 'down') {
      // upright whenever the hand hangs low enough to lean on it
      const low = clamp((1.25 * k - P.y) / (0.2 * k), 0, 1) * (this.cur?.lie ? 0 : 1);
      if (low > 0) { basis(qd, Zd.set(0, 0, 1), Yd.set(0, -1, 0.12 + clamp(this.vel.z, 0, 3) * 0.05).normalize()); Q.slerp(qd, low); }
    } else if (m === 'up') { va.set(0, 0, 1).applyQuaternion(Q); Q.setFromAxisAngle(Y, Math.atan2(va.x, va.z)); }
    else if (m === 'shade') { basis(Q, Yd.set(0, 0, 1), Zd.set(-sg * 0.15, 1, -0.22).normalize()); P.addScaledVector(Zd, 0.3 / this.scale); }
    else if (m === 'gun') {
      if (pose === 'aim') { basis(qd, Y, Z); Q.slerp(qd, this.acting ? 0.5 : 0.9); }
      else if (pose === 'aimRifle') { this.palm(other, O); Zd.subVectors(O, P); Zd.y += 0.03; basis(Q, Y, Zd.normalize()); }
      else if (sl.id === 'shotgun' && this.cur?.seat) { this.palm(other, O); P.lerp(O, 0.5); P.y -= 0.02; P.x -= 0.12 * k; basis(Q, Yd.set(0, 0.4, -1), Zd.set(1, 0.12, 0.25).normalize()); }
    } else if (sl.id === 'knife' && this.captive && this.gripW > 0.01) {
      // laid across the throat, its flat to the onlooker
      this.onOther(this.captive, 'neck', 0.12, 0.07, 0.22, O); basis(qd, Z, Zd.subVectors(O, P).normalize()); Q.slerp(qd, this.gripW);
    } else if (m === 'tool' && this.acting?.name === 'smash') {
      // swung over the head and down before the body
      const a = this.acting, ph = a.t / a.c.dur, u = smooth((ph - 0.33) / 0.15), th = lerp(-0.5, 1.9, u);
      basis(qd, Yd.set(1, 0, 0), Zd.set(0, Math.cos(th), Math.sin(th))); Q.slerp(qd, smooth(a.w));
    } else if (m === 'staff') {
      if (pose === 'sweep') {
        this.palm(other, O); Zd.subVectors(O, P).normalize();
        const len = (sl.obj?.userData.anchors?.tip?.[2] ?? 1.15) / this.scale, reach = Math.max(0.3, (P.y - 0.02) / Math.max(0.2, -Zd.y));
        P.addScaledVector(Zd, Math.min(0.25, reach - len)); basis(Q, Yd.set(0, 0.3, 1), Zd);
      } else if (!this.cur && !this.acting && sl.id === 'broom') { basis(Q, Z, Zd.set(sg * 0.1, -1, 0.15).normalize()); P.y = Math.max(P.y, 0); P.addScaledVector(Zd, Math.min(0, P.y / 0.98 - 1.15 / this.scale)); }
    } else if (m === 'ear') {
      if (pose === 'holdPhone') {
        this.chain(B.head, qb, O);
        // earpiece at the ear, mouthpiece toward the mouth, cups facing the head
        const ear = Yd.set(sg * 0.118 * k, this.faceOff.y - 0.005 * k, this.faceOff.z - 0.085 * k).applyQuaternion(qb).add(O);
        const mo = Zd.set(sg * 0.075 * k, this.mouthOff.y - 0.02 * k, this.mouthOff.z - 0.01 * k).applyQuaternion(qb).add(O);
        Zd.subVectors(ear, mo).normalize(); P.copy(ear).addScaledVector(Zd, -0.078 / this.scale);
        basis(Q, Yd.set(sg, 0, 0.35).applyQuaternion(qb), Zd);
        const w = this.overName === pose && this.overW > 0.5 ? this.overW : smooth(this.fade);
        this.reachTo(sl.bone[4], O.copy(P).addScaledVector(Yd, 0.02), w); this.chain(B[sl.bone], qc, vc);
      }
    } else if (m === 'pinch') {
      const u = 1 / this.scale, Fw = (this._hf ||= V()), N = (this._hn ||= V());
      const w = (this.overName === pose && this.overW > 0.5 ? this.overW : smooth(this.fade)) * (this.acting && this.acting.mask !== 'head' ? 1 - this.acting.w : 1);
      if (sl.id === 'pad') {
        // a notebook on the left palm, tipped toward the writer
        this.chain(B.head, qb, O); O.add(vd.copy(this.faceOff).applyQuaternion(qb));
        Yd.subVectors(O, P).normalize().lerp(Y, 0.35).normalize(); Zd.set(-0.25, 0, 1); Zd.addScaledVector(Yd, -Zd.dot(Yd)).normalize();
        basis(Q, Yd, Zd); P.addScaledVector(Zd, -0.07 * u).addScaledVector(Yd, 0.02 * u);
        this.reachTo('L', O.set(0.01 * u, -0.025 * u, 0.06 * u).applyQuaternion(Q).add(P), w, Fw.set(-0.5, 0, 1).normalize().applyQuaternion(Q), N.copy(Yd));
        this.chain(B[sl.bone], qc, vc);
      } else if (pose === 'read' || pose === 'examine' || pose === 'write') {
        this.palm(other, O); P.lerp(O, 0.5);
        this.chain(B.head, qb, O); O.add(vd.copy(this.faceOff).applyQuaternion(qb));
        Yd.subVectors(O, P).normalize(); Zd.set(0, 1, 0).addScaledVector(Yd, -Yd.y).normalize();
        const b = sl.obj?.userData.bounds, len = (b ? b[5] : 0.2) * u, hw = (b ? (b[3] - b[0]) / 2 : 0.1) * u, cx = (b ? (b[3] + b[0]) / 2 : 0) * u;
        basis(Q, Yd, Zd); P.sub(O.set(cx, -0.02, len * 0.45).applyQuaternion(Q));
        if (pose === 'read' && w > 0.01) { // both hands cradle its lower corners, fingers behind and thumbs before
          const ex = Math.min(hw, 0.17 * u), small = hw < 0.08 * u;
          for (const sd of 'LR') {
            const o = sd === 'L' ? 1 : -1; // the page's +X is the reader's left
            O.set(cx + o * (ex - 0.005 * u), -0.022 * u, len * (small ? 0.15 : 0.22)).applyQuaternion(Q).add(P);
            Fw.set(-o * 0.7, -0.05, 0.7).normalize().applyQuaternion(Q); N.set(-o * 0.3, 1, 0).normalize().applyQuaternion(Q);
            this.reachTo(sd, O, w, Fw, N);
          }
          this.chain(B[sl.bone], qc, vc);
        }
      } else if (pose === 'holdUp') basis(Q, Yd.set(0, 0.1, 1).normalize(), Y);
    } else if (m === 'smoke' && sl.id === 'pencil' && this.slots.pad) {
      // the point scribbles across the page
      const pad = this.slots.pad.pivot, u = 1 / this.scale, Fw = (this._hf ||= V()), N = (this._hn ||= V());
      this.chain(B.handL, qb, O); Q.copy(qb).multiply(pad.quaternion); O.add(vd.copy(pad.position).applyQuaternion(qb));
      const t = this.time, line = (t * 0.5) % 1;
      Yd.set((0.035 - line * 0.07 + Math.sin(t * 23) * 0.004) * u, 0.012 * u, (0.1 + Math.sin(t * 17) * 0.006 - ((t * 0.1) % 1) * 0.05) * u).applyQuaternion(Q).add(O);
      Zd.set(0.5, -0.6, 0.6).normalize().applyQuaternion(Q);
      P.copy(Yd).addScaledVector(Zd, -0.07 * u);
      this.reachTo('R', P, smooth(this.fade), Fw.set(0.5, -0.35, 0.8).normalize().applyQuaternion(Q), N.set(0.5, -0.85, 0).normalize().applyQuaternion(Q));
      basis(Q, Y, Zd); this.chain(B[sl.bone], qc, vc);
    } else if (m === 'chest') {
      if (pose === 'playAccordion' || pose === 'sitAccordion') {
        this.palm('handR', P); this.palm('handL', O);
        // the keyboard stays in the right hand and the left draws the bellows out
        const u = 1 / this.scale, open = clamp((P.distanceTo(O) * this.scale - 0.38) / 0.14, 0, 1) * 0.6, real = !sl.obj?.userData.standIn;
        Q.setFromEuler(e3.set(-0.1, 0, 0.05));
        P.add(Yd.set((real ? 0.2 : 0.22) * u, -0.02, -0.12 * u).applyQuaternion(Q));
        if (this.ride?.closed) { // behind a wheel there is little room: held high, close and turned a little aside
          // turned toward the middle of the car, however the player sits
          const r = this.ride, ce = r.car.matrixWorld.elements, inward = r.seat[0] < 0 ? 1 : -1;
          const turn = clamp(wrap(Math.atan2(ce[8], ce[10]) - this.lastYaw) + inward * 0.5, -0.7, 0.7);
          this.chain(0, qb, O); Q.setFromEuler(e3.set(-0.35, turn, -inward * 0.15, 'YXZ'));
          P.set(O.x + Math.sin(turn) * 0.18 * u, O.y + 0.34 * u, O.z + Math.cos(turn) * 0.16 * u);
          this.reachTo('R', O.set(-(real ? 0.22 : 0.22) * u, 0.02, 0.12 * u).applyQuaternion(Q).add(P), smooth(this.fade));
        }
        sl.obj?.userData.set?.({ open });
        O.set((real ? 0.24 + 0.22 * open : 0.22) * u, 0.02, 0.12 * u).applyQuaternion(Q).add(P); this.reachTo('L', O, smooth(this.fade));
      } else if (this.cur?.seat) { this.chain(0, qb, O); P.set(0, O.y + 0.27 * k, O.z + 0.16 * k); Q.identity(); } // resting on the lap
    }
    qd.copy(qc).invert(); pv.quaternion.copy(qd).multiply(Q); pv.position.copy(P).sub(vc).applyQuaternion(qd);
  }

  fingers(dt, fresh) {
    const B = this.B, e = this.nt * 4;
    const src = this.acting && this.acting.w > 0.4 && (this.acting.c.hand || this.acting.c.gripR) ? this.acting.c : this.overW > 0.5 && this.overClip ? this.overClip : this.cur;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', sg = i ? -1 : 1, g = this.pose[e + 3 + i];
      let th = g * 0.7, ix = g * 0.85, ot = Math.min(1, g * 1.1 + 0.05), sp = 0;
      const shape = src && (src.hand === 'temple' || src.hand === 'point' ? (i ? HANDS[src.hand] : src.hand === 'temple' ? HANDS.spread : null) : HANDS[src.hand]);
      if (shape) [th, ix, ot, sp] = shape;
      if (i && src?.gripR && HANDS[src.gripR]) [th, ix, ot, sp] = HANDS[src.gripR];
      const gf = this.bd?.fing[i]; if (gf?.on) [th, ix, ot, sp] = gf;
      if (this.seatfit?.shape[i]) [th, ix, ot, sp] = this.seatfit.shape[i];
      if (this.handShape?.[i]) [th, ix, ot, sp] = this.handShape[i];
      for (const k in this.slots) {
        const sl = this.slots[k];
        if (sl.bone === 'hand' + sd) { th = sl.curl * 0.7; ix = sl.mode === 'gun' ? 0.5 : sl.curl; ot = sl.mode === 'pinch' ? 0.7 : sl.curl; sp = 0; }
        // reading, both hands lie softly against the page
        if (sl.mode === 'pinch' && sl.base && (this.overW > 0.5 && this.overName ? this.overName : this.curName) === 'read') { th = 0.3; ix = 0.12; ot = 0.16; sp = 0; }
      }
      const h = this.hands[i], r = fresh ? 1 : 1 - Math.exp(-14 * dt);
      h[0] += (th - h[0]) * r; h[1] += (ix - h[1]) * r; h[2] += (ot - h[2]) * r; h[3] += (sp - h[3]) * r;
      const bn = this.bones;
      bn[B['index' + sd]].quaternion.setFromEuler(e3.set(0, -sg * h[3] * 0.12, -sg * h[1] * 1.35));
      bn[B['index2' + sd]].quaternion.setFromAxisAngle(Z, -sg * h[1] * 1.6);
      bn[B['fingers' + sd]].quaternion.setFromEuler(e3.set(0, sg * h[3] * 0.1, -sg * h[2] * 1.4));
      bn[B['fingers2' + sd]].quaternion.setFromAxisAngle(Z, -sg * h[2] * 1.6);
      bn[B['thumb' + sd]].quaternion.setFromEuler(e3.set(h[0] * 0.5, sg * (h[0] * 0.5 - h[3] * 0.3), -sg * h[0] * 0.5));
      bn[B['thumb2' + sd]].quaternion.setFromAxisAngle(Y, sg * h[0] * 0.7);
    }
  }
}

// Orientation with +Z along z and +Y as near y as it can be.
function basis(q, y, z) { bx.crossVectors(y, z); if (bx.lengthSq() < 1e-8) bx.crossVectors(Math.abs(z.y) < 0.9 ? Y : X, z); bx.normalize(); by.crossVectors(z, bx); return q.setFromRotationMatrix(m4.makeBasis(bx, by, z)); }
function dropHeld(s) { const o = s.obj; if (!o) return; if (o.userData.standIn) freeStandIn(o); else if (s.lent) o.userData.dispose?.(); }
