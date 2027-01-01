// Draws one skater: body, board and the procedural animation that ties them together.
import * as THREE from 'three';
import { makeBody, B } from './body.js';
import { Rig, makePose, blendPose, copyPose } from './rig.js';
import { makeBoard, makeCan, DECK_Y } from './board.js';
import { clamp, lerp, damp, smooth, sat, easeOut, easeInOut } from '../util.js';

const HP = Math.PI / 2;
const SIDE = -1.35; // hip yaw when riding across the board (chest toward -x)
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();

// Board-local trick motion. Returns offsets for the board and how the feet react.
export const FLIPS = {
  kickflip: { roll: 1 }, heelflip: { roll: -1 }, shoveit: { yaw: 1 }, treflip: { roll: 1, yaw: 2 }, varial: { roll: 1, yaw: 1 },
  hardflip: { roll: 1, yaw: -1, pitch: 0.5 }, impossible: { pitch: 1 }, laser: { roll: -1, yaw: -2 }, bigspin: { yaw: 2, roll: 0.0 }, doubleflip: { roll: 2 },
};
export const GRABS = {
  indy: { hand: 1, at: [-0.11, 0, 0.0], tilt: 0.25 },
  melon: { hand: 0, at: [0.11, 0, 0.02], tilt: -0.3 },
  nosegrab: { hand: 0, at: [0, 0.03, 0.38], pitch: -0.35 },
  tailgrab: { hand: 1, at: [0, 0.03, -0.38], pitch: 0.4 },
  method: { hand: 0, at: [0.11, 0, 0.05], tilt: -0.9, lift: 0.25 },
  stalefish: { hand: 1, at: [0.11, 0, -0.08], tilt: -0.35 },
  mute: { hand: 0, at: [-0.11, 0, 0.1], tilt: 0.35 },
  judo: { hand: 1, at: [-0.11, 0, -0.1], tilt: 0.2, kick: 1 },
};

export class SkaterView {
  constructor(look, deck = 0, hi = true) {
    this.look = look;
    this.root = new THREE.Group();
    this.spinG = new THREE.Group(); this.root.add(this.spinG);
    this.board = makeBoard(deck); this.spinG.add(this.board.root);
    this.body = makeBody(look, hi);
    this.bodyG = new THREE.Group(); this.bodyG.add(this.body.mesh); this.spinG.add(this.bodyG);
    this.scale = look.scale ?? 1;
    this.body.mesh.scale.setScalar(this.scale);
    this.rig = new Rig(this.body);
    this.pose = makePose(); this.tgt = makePose(); this.tmp = makePose();
    this.can = null;
    if (look.can) { this.can = makeCan(); this.bodyG.add(this.can); }
    this.t = Math.random() * 10;
    this.s = { crouch: 0.3, lean: 0, push: 0, pushW: 0, air: 0, grab: 0, grind: 0, manual: 0, skitch: 0, bail: 0, land: 0, landV: 0, wobble: 0, brake: 0, tuck: 0, cheer: 0, hero: 0, idle: 0, armsUp: 0, fwd: 0 };
    this.first = true;
    this.heroW = 0;
    this.boardOff = { y: 0, x: 0, z: 0, roll: 0, yaw: 0, pitch: 0 };
  }
  setDeck(i) { this.spinG.remove(this.board.root); this.board = makeBoard(i); this.spinG.add(this.board.root); }

  // Helper: set a hand target relative to its shoulder, in root axes.
  reach(P, i, x, y, z) { const s = this.sh[i]; P.hand[i].set(s.x + x, s.y + y, s.z + z); }

  // The stance from the footage: knees driven across the board, chest square to the lens, arms flung wide.
  heroPose(P, t) {
    const w = Math.sin(t * 5.1) * 0.5 + Math.sin(t * 3.3) * 0.5;
    P.hip.set(0.17, 0.85 + w * 0.006, -0.08);
    P.hipR.set(0.2, -0.8, -0.05);
    P.spine.set(0.2, 0.36, -0.2);
    P.chest.set(0.14, 0.42, -0.1 + w * 0.02);
    P.head.set(-0.36, 0.05, 0.18);
    P.lookW = 0;
    P.foot[0].set(0.03, DECK_Y + 0.085, 0.12); P.footR[0].set(0, -1.0, 0);
    P.foot[1].set(0.05, DECK_Y + 0.085, -0.13); P.footR[1].set(0.12, -0.85, 0);
    P.knee[0].set(-1, 0.1, 0.75); P.knee[1].set(-1, 0.1, 0.85);
    P.shrug = 0.45; P.jaw = 0.9 + w * 0.1;
    this.torsoIn(P);
    // right hand (can) out to the side, fingers up
    this.reach(P, 1, -0.45, 0.04 + w * 0.02, 0.2);
    P.elbow[1].set(0, -1, -0.3);
    P.hdir[1].set(-0.8, 0.55, 0.15); P.palm[1].set(0.1, 0.0, 1); P.hw[1] = 1;
    P.curl[1] = 0.75; P.icurl[1] = 0.0; P.thumb[1] = 0.6;
    // left hand out, palm pushing away
    this.reach(P, 0, 0.5, -0.1 - w * 0.02, 0.12);
    P.elbow[0].set(0, -1, -0.4);
    P.hdir[0].set(0.3, 0.9, 0.2); P.palm[0].set(1, -0.3, 0.45); P.hw[0] = 1;
    P.curl[0] = 0.05; P.icurl[0] = 0.05; P.thumb[0] = 0.0;
    return P;
  }

  // st: { x,y,z,yaw, speed, steer, mode, ... }
  update(st, dt) {
    const s = this.s;
    this.t += dt;
    const t = this.t;
    const k = this.first ? 1e3 : 1;
    const D = (key, v, r = 10) => (s[key] = damp(s[key], v, r * k, dt));
    this.root.position.set(st.x, st.y, st.z);
    this.root.rotation.set(0, 0, 0);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = st.yaw + (st.spin || 0);
    this.root.rotation.x = -(st.slope || 0);
    this.root.rotation.z = st.bank || 0;

    const mode = st.mode || 'ride';
    const air = mode === 'air', grind = mode === 'grind', bail = mode === 'bail';
    const sp = st.speed || 0;
    D('air', air ? 1 : 0, air ? 16 : 22);
    D('grind', grind ? 1 : 0, 14);
    D('manual', st.manual ? 1 : 0, 10);
    D('skitch', mode === 'skitch' ? 1 : 0, 8);
    D('bail', bail ? 1 : 0, bail ? 12 : 5);
    D('lean', clamp(st.steer || 0, -1, 1), 8);
    D('brake', st.brake ? 1 : 0, 8);
    D('tuck', st.boost ? 1 : 0, 6);
    D('grab', st.grab ? 1 : 0, 16);
    D('cheer', st.cheer ? 1 : 0, 6);
    D('hero', st.hero || 0, 7);
    D('idle', sp < 0.6 && mode === 'ride' ? 1 : 0, 3);
    D('pushW', st.pushing ? 1 : 0, 10);
    D('wobble', st.wobble || 0, 10);
    if (st.grab) this.grabKind = st.grab;
    if (st.landed) { s.landV += st.landed * 9; }
    // landing spring
    const n = Math.max(1, Math.ceil(dt / 0.017));
    for (let i = 0; i < n; i++) { const h = dt / n; s.landV += (-s.land * 160 - s.landV * 16) * h; s.land += s.landV * h; }
    s.land = clamp(s.land, -0.3, 1.2);

    let crouchT = 0.28 + sat(sp / 14) * 0.15 + Math.abs(s.lean) * 0.12 + s.tuck * 0.4 + (st.charge || 0) * 0.4;
    if (grind) crouchT = 0.5;
    if (air) crouchT = 0.55 + (st.flip ? 0.3 : 0) + s.grab * 0.35;
    if (mode === 'skitch') crouchT = 0.7;
    D('crouch', crouchT, air ? 14 : 9);

    // ---- board ----
    const bo = this.boardOff; bo.x = bo.y = bo.z = bo.roll = bo.yaw = bo.pitch = 0;
    let feetLift = 0, flipK = 0;
    if (air) {
      const at = st.airT || 0;
      // pop: tail down then level
      bo.pitch = -0.45 * Math.sin(sat(at / 0.32) * Math.PI) * (st.popped ? 1 : 0);
      if (st.flip && FLIPS[st.flip]) {
        const F = FLIPS[st.flip], u = sat(st.flipU || 0), e = easeInOut(u) * 0.6 + u * 0.4;
        bo.roll = (F.roll || 0) * Math.PI * 2 * e;
        bo.yaw = (F.yaw || 0) * Math.PI * e;
        if (F.pitch) bo.pitch += F.pitch >= 1 ? -F.pitch * Math.PI * 2 * e : -Math.sin(u * Math.PI) * F.pitch;
        flipK = Math.sin(u * Math.PI);
        feetLift = 0.16 * Math.min(1, flipK * 1.6);
        bo.y = -0.04 * flipK;
      }
      const G = GRABS[this.grabKind];
      if (G && s.grab > 0.01) {
        bo.roll += (G.tilt || 0) * s.grab; bo.pitch += (G.pitch || 0) * s.grab;
        bo.y += (0.3 + (G.lift || 0) * 0.6) * s.grab; bo.x += (G.lift ? 0.15 : 0) * s.grab;
      }
    }
    if (grind) {
      const g = st.grindKind || 'fifty';
      if (g === 'boardslide') { bo.yaw = HP * s.grind; bo.y = -0.08; }
      else if (g === 'nosegrind') bo.pitch = 0.22 * s.grind;
      else if (g === 'fifty') bo.pitch = 0;
      else if (g === 'five0') bo.pitch = -0.22 * s.grind;
      else if (g === 'smith') { bo.pitch = 0.15; bo.yaw = 0.35 * s.grind; bo.roll = 0.2; }
      bo.y -= 0.03;
    }
    bo.pitch -= 0.24 * s.manual * (st.manual === 2 ? -1 : 1);
    bo.roll += s.lean * 0.1 * (1 - s.air);
    bo.yaw += s.brake * 1.1 * sat(sp / 4) * (st.slideDir || 1);
    if (bail) {
      const bt = st.bailT || 0;
      bo.z = Math.min(bt, 1.2) * 2.2 * (1 - Math.min(bt, 1.2) / 2.4) * 1.5; bo.x = 0.5 * sat(bt * 2);
      bo.yaw = bt < 1 ? bt * 7 : 7; bo.roll = Math.PI * sat(bt * 3); bo.y = Math.max(0, Math.sin(sat(bt * 1.6) * Math.PI)) * 0.5 + 0.03;
    }
    const bd = this.board;
    bd.tilt.position.set(bo.x, bo.y + Math.abs(Math.sin(bo.pitch)) * 0.25 * (air ? 0 : 1), bo.z);
    bd.spin.rotation.set(bo.pitch, bo.yaw, bo.roll, 'YXZ');

    // ---- body ----
    const P = this.tgt;
    this.ridePose(P, st, t, feetLift, flipK);
    if (s.hero > 0.01) {
      this.heroPose(this.tmp, t);
      if (st.lookAt) { this.tmp.look.copy(st.lookAt); this.toLocal(this.tmp.look); this.tmp.lookW = 0.8; }
      blendPose(P, P, this.tmp, s.hero);
    }
    if (bail || s.bail > 0.02) { this.bailPose(this.tmp, st, t); blendPose(P, P, this.tmp, s.bail); }

    if (this.first) { copyPose(this.pose, P); this.first = false; }
    else {
      blendPose(this.pose, this.pose, P, 1 - Math.exp(-(st.snap || 22) * dt));
      // feet stay planted on the board
      if (!bail && s.bail < 0.05) for (let i = 0; i < 2; i++) { this.pose.foot[i].lerp(P.foot[i], 1 - Math.exp(-40 * dt)); }
    }
    // scale compensation: pose authored in metres for a 1.0 body; convert into scaled body space
    this.applyScaled(this.pose);
    this.placeCan();
  }

  toLocal(v) { // world -> body space (approx, ignores slope)
    v.sub(this.root.position).applyAxisAngle(tv2.set(0, 1, 0), -this.root.rotation.y);
    return v;
  }

  applyScaled(P) {
    if (this.scale === 1) { this.rig.apply(P); return; }
    const Q = this.scaled || (this.scaled = makePose());
    copyPose(Q, P);
    const k = 1 / this.scale;
    Q.hip.multiplyScalar(k); Q.look.multiplyScalar(k);
    for (let i = 0; i < 2; i++) { Q.foot[i].multiplyScalar(k); Q.hand[i].multiplyScalar(k); }
    this.rig.apply(Q);
  }

  ridePose(P, st, t, feetLift, flipK) {
    const s = this.s, sc = this.scale;
    const c = clamp(s.crouch + s.land * 0.45, 0, 1.2);
    const breathe = Math.sin(t * 2.2) * 0.006;
    const wob = Math.sin(t * 9) * s.wobble + Math.sin(t * 1.7) * 0.15 * (s.grind + s.manual) + (st.balance || 0);
    const push = s.pushW, ph = st.pushPh || 0;
    const fwd = Math.max(push * 0.75, s.skitch, s.tuck * 0.3); // turn to face travel
    const yaw = lerp(SIDE, -0.35, fwd);
    const deck = DECK_Y + this.board.tilt.position.y;
    const G = GRABS[this.grabKind];

    // hips
    const hipH = (lerp(0.9, 0.56, c) + breathe) * sc;
    P.hip.set(0.05 + c * 0.07 + s.lean * 0.08 + wob * 0.04, deck + hipH - s.grab * 0.3, -0.02 - s.manual * 0.08 + push * 0.08);
    if (G && G.lift) P.hip.x -= 0.05 * s.grab;
    const lean = 0.12 + c * 0.42 + s.skitch * 0.35 + s.tuck * 0.2 + s.grab * 0.35;
    // lean into turns: roll in root space ~ around travel axis. In hip space with yaw -90, root roll maps to pitch.
    const carve = -s.lean * 0.2;
    P.hipR.set(lean * 0.35 + carve * (1 - fwd), yaw, carve * fwd + wob * 0.08 - s.manual * 0.1);
    P.spine.set(lean * 0.4, 0.12 * (1 - fwd), 0);
    P.chest.set(lean * 0.35 - s.air * 0.05, 0.3 * (1 - fwd) + 0.1, -wob * 0.1);
    P.head.set(-lean * 0.55, 0.75 * (1 - fwd), 0);
    P.lookW = 0;
    if (st.lookAt) { this.toLocal(P.look.copy(st.lookAt)); P.lookW = st.lookW ?? 0.7; }
    P.shrug = 0.15 + s.air * 0.3;
    P.jaw = st.shout ? 0.7 : s.cheer * 0.6 + (st.boost ? 0.15 : 0);

    // feet on the board
    const byaw = this.boardOff.yaw * (flipK > 0 ? 0 : 1);
    const bp = flipK > 0 ? 0 : this.boardOff.pitch * 0.8;
    const place = (i, along, across, fyaw) => {
      let x = across, z = along;
      const y = -Math.sin(bp) * z;
      const cs = Math.cos(byaw), sn = Math.sin(byaw);
      P.foot[i].set(x * cs + z * sn + this.boardOff.x, deck + 0.085 * sc + y + feetLift, -x * sn + z * cs);
      P.footR[i].set(0, fyaw + byaw, flipK > 0 ? 0 : -this.boardOff.roll * 0.5 * (s.grab));
    };
    const spread = 0.2 + s.air * 0.03;
    place(0, spread + flipK * 0.12, 0.07 - flipK * 0.1, lerp(-1.25, -0.25, fwd));
    place(1, -spread - 0.02 - flipK * 0.05, 0.07, lerp(-1.5, -1.0, fwd));
    if (push > 0.01) {
      // back foot strokes the ground beside the board
      const u = ph % 1;
      const stroke = u < 0.55;
      const q = stroke ? u / 0.55 : (u - 0.55) / 0.45;
      const z = stroke ? lerp(0.25, -0.5, q) : lerp(-0.5, 0.25, easeInOut(q));
      const y = stroke ? 0.09 : 0.09 + Math.sin(q * Math.PI) * 0.16 + 0.02;
      tv.set(-0.2, y * 1 + (stroke ? 0 : 0), z);
      P.foot[1].lerp(tv, push);
      P.footR[1].set(stroke ? lerp(-0.2, 0.5, q) : 0.3, lerp(-1.5, -0.1, push), 0);
      P.hip.y -= 0.07 * push * (stroke ? Math.sin(q * Math.PI) : 0);
      P.hip.x -= 0.08 * push;
    }
    if (G && G.kick && s.grab > 0.01) { P.foot[0].lerp(tv.set(-0.55, deck + 0.25, 0.55), s.grab); }
    const fdx = Math.sin(yaw), fdz = Math.cos(yaw);
    P.knee[0].set(fdx - 0.2, 0.1, fdz + 0.45); P.knee[1].set(fdx - 0.2 + push * 0.6, 0.1, fdz - 0.25 + push * 1.2);

    this.torsoIn(P);
    // arms
    const out = 0.25 + s.air * 0.45 + s.grind * 0.55 + s.manual * 0.5 + Math.abs(s.lean) * 0.15 + s.wobble * 0.4 + c * 0.1;
    const sw = Math.sin(t * 2.3) * 0.03 + Math.sin(t * 7) * 0.08 * (s.grind + s.manual + s.wobble);
    // body axes in root space
    const cyaw = yaw + 0.42 * (1 - fwd);
    const lx = Math.cos(cyaw), lz = -Math.sin(cyaw); // body left
    const ax = Math.sin(cyaw), az = Math.cos(cyaw); // body forward
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1;
      const o = Math.min(out, 1);
      let side = lerp(0.1, 0.46, o), down = lerp(-0.5, -0.16, o), fw = 0.08 + c * 0.14 + (i ? -0.05 : 0.1) * o;
      down += (i ? sw : -sw) + wob * 0.25 * sg + s.land * 0.1;
      if (push > 0.01) { const a = Math.sin(ph * Math.PI * 2) * 0.25 * sg; fw += a * push; }
      if (s.tuck > 0.01) { fw = lerp(fw, i ? -0.25 : 0.25, s.tuck); down = lerp(down, -0.38, s.tuck); side = lerp(side, 0.12, s.tuck); }
      if (s.cheer > 0.01) { side = lerp(side, 0.3, s.cheer); down = lerp(down, 0.42 + Math.sin(t * 10 + i) * 0.05, s.cheer); fw = lerp(fw, 0.1, s.cheer); }
      const sh = this.sh[i];
      P.hand[i].set(sh.x + (lx * side * sg + ax * fw) * sc, sh.y + down * sc, sh.z + (lz * side * sg + az * fw) * sc);
      P.elbow[i].set(lx * sg * 0.5 - ax * 0.6, -0.6 + o * 0.2, lz * sg * 0.5 - az * 0.6);
      P.hw[i] = 0;
      P.curl[i] = 0.35 - o * 0.15; P.icurl[i] = 0.3 - o * 0.15; P.thumb[i] = 0.3;
      if (this.can && i === 1) {
        // carry the can loosely in front
        if (o < 0.6 && s.cheer < 0.5) { P.hand[i].x += ax * 0.14; P.hand[i].z += az * 0.14; P.hand[i].y += 0.14; }
        P.hdir[i].set(ax - lx * 0.3, 0.1, az - lz * 0.3).normalize(); P.palm[i].set(lx, 0, lz); P.hw[i] = 0.8;
        P.curl[i] = 0.8; P.icurl[i] = 0.7; P.thumb[i] = 0.7;
      }
    }
    if (s.skitch > 0.01) {
      for (let i = 0; i < 2; i++) {
        const sh = this.sh[i];
        if (i === 1 && this.can) { P.hand[i].lerp(tv.set(sh.x - 0.35, sh.y - 0.15, sh.z - 0.2), s.skitch); continue; }
        P.hand[i].lerp(tv.set(sh.x * 0.8, sh.y - 0.12, sh.z + 0.5), s.skitch);
        P.curl[i] = lerp(P.curl[i], 0.8, s.skitch); P.icurl[i] = P.curl[i];
      }
    }
    if (G && s.grab > 0.01) {
      const i = G.hand;
      tv.set(G.at[0], G.at[1] + 0.02, G.at[2]).applyEuler(this.board.spin.rotation).add(tv2.set(this.board.tilt.position.x, deck, this.board.tilt.position.z));
      P.hand[i].lerp(tv, s.grab); P.hw[i] *= 1 - s.grab;
      P.curl[i] = 0.7; P.icurl[i] = 0.7;
      const o = 1 - i, sh = this.sh[o];
      P.hand[o].lerp(tv.set(sh.x + lx * (o ? -0.4 : 0.4), sh.y + 0.15, sh.z + lz * (o ? -0.4 : 0.4)), s.grab);
    }
  }
  torsoIn(P) {
    // solve torso in unscaled space to find shoulders in metres
    if (!this.sh) this.sh = [new THREE.Vector3(), new THREE.Vector3()];
    if (this.scale === 1) { this.rig.torso(P); this.sh[0].copy(this.rig.shoulder(0)); this.sh[1].copy(this.rig.shoulder(1)); return; }
    const hy = tv2.copy(P.hip); const hx = hy.x, hyy = hy.y, hz = hy.z;
    P.hip.multiplyScalar(1 / this.scale); const lw = P.lookW; P.lookW = 0;
    this.rig.torso(P); P.hip.set(hx, hyy, hz); P.lookW = lw;
    this.sh[0].copy(this.rig.shoulder(0)).multiplyScalar(this.scale); this.sh[1].copy(this.rig.shoulder(1)).multiplyScalar(this.scale);
  }

  bailPose(P, st, t) {
    const bt = st.bailT || 0;
    const fall = easeOut(bt / 0.45), up = smooth((st.bailDur || 1.4) - 0.45, st.bailDur || 1.4, bt);
    const f = fall * (1 - up);
    const tumble = Math.sin(sat(bt / 0.6) * Math.PI);
    // sprawled on the back, sliding
    P.hip.set(0, lerp(0.75, 0.16, f) + tumble * 0.25, lerp(0, -0.1, f));
    P.hipR.set(lerp(0.3, -1.35, f), -0.6, 0.25 * f);
    P.spine.set(0.25 * f + 0.2, 0.1, 0); P.chest.set(0.2, -0.2 * f, 0.1);
    P.head.set(0.35 * f, 0.4 * Math.sin(bt * 3), 0); P.lookW = 0; P.jaw = 0.6 * f; P.shrug = 0.5;
    const fl = Math.sin(bt * 14) * (1 - sat(bt / 0.9));
    P.foot[0].set(0.25, lerp(0.1, 0.12 + tumble * 0.5, f), lerp(0.1, 0.72, f)); P.footR[0].set(-1.2 * f, 0.3, 0);
    P.foot[1].set(-0.3, lerp(0.1, 0.1 + tumble * 0.3, f), lerp(-0.1, 0.6, f)); P.footR[1].set(-1.0 * f, -0.5, 0);
    P.knee[0].set(0.3, 1, 0.3); P.knee[1].set(-0.5, 1, 0.3);
    this.torsoIn(P);
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, sh = this.sh[i];
      P.hand[i].set(sh.x + sg * 0.45, Math.max(0.06, sh.y + 0.1 + fl * 0.2 * sg + tumble * 0.3), sh.z - 0.1 + fl * 0.15);
      P.elbow[i].set(0, 0.5, -1); P.hw[i] = 0; P.curl[i] = P.icurl[i] = 0.2; P.thumb[i] = 0.2;
    }
  }

  placeCan() {
    if (!this.can) return;
    const r = this.rig, i = B.handR;
    // can sits in the right palm
    tv.set(-0.075, -0.045, 0.0).applyQuaternion(r.wq[i]).add(r.wp[i]).multiplyScalar(this.scale);
    this.can.position.copy(tv);
    // keep it roughly upright, tilted with the hand
    tv2.set(0, 0, 1).applyQuaternion(r.wq[i]);
    if (tv2.y < 0) tv2.negate();
    tv2.lerp(tv.set(0, 1, 0), 0.55).normalize();
    this.can.quaternion.setFromUnitVectors(tv.set(0, 1, 0), tv2);
    this.can.visible = this.s.bail < 0.5;
  }

  setVisible(v) { this.root.visible = v; }
  dispose() { this.root.removeFromParent(); this.body.mat.dispose(); }
}
