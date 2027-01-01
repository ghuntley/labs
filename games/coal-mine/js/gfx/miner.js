// Procedural animation for a collier. Poses are targets for hips, hands and
// feet; two-bone IK fills in elbows and knees.
import * as THREE from 'three';
import { skeleton, bodyGeometry, DIM, LAMP_LOCAL } from './body.js';
import { Builder, L } from './build.js';
import { pickaxe } from './props.js';
import { clamp, damp, mix, smooth } from '../tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _e = new THREE.Euler();

// Solve a two-bone chain hanging along -y in bind pose. Targets in the parent's space.
const _dir = V(), _pole = V(), _x = V(), _y = V(), _z = V();
function ik(upper, lower, target, pole, l1, l2, hingeSign) {
  _dir.subVectors(target, upper.position);
  let d = _dir.length();
  d = clamp(d, 0.05, (l1 + l2) * 0.999);
  _dir.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_pole.lengthSq() < 1e-6) _pole.set(0, 0, -1).addScaledVector(_dir, _dir.z);
  _pole.normalize();
  // upper bone: -y runs to the joint
  _y.copy(_dir).multiplyScalar(along).addScaledVector(_pole, h).normalize().negate(); // +y axis of the bone
  // The lower bone folds away from the pole. hingeSign +1 folds toward local -z.
  _z.crossVectors(_dir, _pole).cross(_y).normalize();
  if (_z.dot(_pole) < 0) _z.negate();
  _z.multiplyScalar(hingeSign);
  _x.crossVectors(_y, _z).normalize();
  _m4.makeBasis(_x, _y, _z);
  upper.quaternion.setFromRotationMatrix(_m4);
  const inner = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  lower.rotation.set((Math.PI - inner) * hingeSign, 0, 0);
}

const pickGeos = [];
function pickGeo(t) {
  if (!pickGeos[t]) { const b = new Builder(); pickaxe(b, { tier: t }); pickGeos[t] = b.geometry(); }
  return pickGeos[t];
}

export class Miner {
  constructor(engine, coat = 0, o = {}) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const { bones, list } = skeleton();
    this.B = bones;
    this.dyn = engine.addDynamic(this.root, { r: 1.2, bakeK: 2.2, fill: o.fill ?? 0.02 });
    this.mat = this.dyn.mat();
    this.mesh = new THREE.SkinnedMesh(bodyGeometry(coat, o.lod || 1), this.mat);
    this.mesh.add(bones.root);
    this.tilt.add(this.mesh);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.frustumCulled = false;
    this.mesh.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.5);
    // pick lives in body space; hands follow it
    this.pick = new THREE.Group(); this.tilt.add(this.pick);
    this.pickMesh = new THREE.Mesh(pickGeo(o.tier || 0), this.mat); this.pick.add(this.pickMesh);
    this.back = new THREE.Group(); this.back.position.set(0, 0.02, 0.13); bones.chest.add(this.back);
    this.carry = new THREE.Group(); this.tilt.add(this.carry);

    // smoothed pose state
    this.s = { hipY: 0, lean: 0, side: 0, twist: 0, crouch: 0, fall: 0, load: 0, walk: 0, armUp: 0, look: 0, lookP: 0, hx: 0 };
    this.hand = { L: V(-0.24, 0.86, 0), R: V(0.24, 0.86, 0) };
    this.handT = { L: V(), R: V() };
    this.poleV = { L: V(-0.5, -0.3, 0.8), R: V(0.5, -0.3, 0.8) };
    this.grip = { L: 0.3, R: 0.3 };
    this.pickPos = V(0.25, 0.9, 0); this.pickQ = new THREE.Quaternion();
    this.phase = Math.random() * 10;
    this.t = Math.random() * 10;
    this.feet = [0, 1].map(() => ({ p: V(), init: false }));
    this.lampPos = V(); this.lampDir = V();
    this.first = true;
    this.breath = 0;
  }
  setTier(t) { this.pickMesh.geometry = pickGeo(t); }

  // st: { x,y,z,yaw, speed, stride, mode, load(0..1.5), lean, stoop, effort, wind, ... }
  update(st, dt) {
    const B = this.B, s = this.s;
    this.t += dt;
    const k = (r) => (this.first ? 1 : damp(r, dt));
    this.root.position.set(st.x, st.y, st.z);
    this.root.rotation.y = st.yaw;
    const mode = st.mode || 'idle';
    const sp = st.speed || 0, load = st.load || 0;
    s.walk += (clamp(sp / 0.6) - s.walk) * k(8);
    s.load += (clamp(load, 0, 1.5) - s.load) * k(4);
    s.gait = mix(s.gait ?? 0, clamp(sp / 2.2), k(6));
    const effort = st.effort || 0, tired = st.tired || 0;
    this.breath += dt * (1.6 + effort * 2.6 + tired * 2.5);
    const br = Math.sin(this.breath) * (0.012 + effort * 0.02 + tired * 0.02);

    // ---- body targets
    let hipY = -0.02 - s.load * 0.05, pitch = 0.04 + s.walk * 0.06 * (0.5 + s.gait) + s.load * 0.36, roll = 0, twist = 0, crouch = st.stoop || 0, side = 0, fall = 0, headP = 0, headY = st.lookY || 0;
    let hipZ = 0;
    roll = -(st.lean || 0) * 0.32; side = (st.lean || 0) * 0.1;
    const ph = (st.stride || 0) * Math.PI; // one step per unit stride
    const sw = Math.sin(ph), cw = Math.cos(ph);

    let hands = 'free', pickMode = 'stowed';
    const P = this.handT;
    let gripL = 0.35, gripR = 0.35, rate = 14;
    this.poleV.L.set(-0.5, -0.4, 0.8); this.poleV.R.set(0.5, -0.4, 0.8);

    switch (mode) {
      case 'idle': case 'walk': case 'carry':
        if (s.load > 0.15) hands = 'straps';
        if (st.steady) { hipY -= 0.07; pitch += 0.08; }
        headP = -pitch * 0.55;
        break;
      case 'rest':
        pitch = 0.75 + s.load * 0.1; hipY = -0.16; hipZ = 0.08; hands = 'knees'; headP = -0.35; rate = 5;
        break;
      case 'hew': case 'lift': case 'lever': case 'lodged': {
        pickMode = 'hands'; hands = 'pick';
        const c = st.charge || 0; // 0 = pick at the face, 1 = fully raised
        const aimY = st.aimY ?? 1.2, aimX = st.aimX ?? 0.2;
        const lowAim = clamp((1.1 - aimY) / 0.8, -0.6, 1);
        hipY = -0.08 - Math.max(0, lowAim) * 0.22;
        pitch = mix(0.42 + lowAim * 0.4, -0.1 + lowAim * 0.25, c);
        const cc = c * (1 - (st.rest || 0));
        twist = mix(0.3, -0.5, cc) * (1 - (st.rest || 0) * 0.7) - aimX * 0.4;
        pitch = mix(pitch, 0.12 + Math.max(0, lowAim) * 0.3, st.rest || 0);
        roll = mix(0.04, -0.06, cc);
        headP = -pitch * 0.7 + (1.5 - aimY) * 0.45; headY = -twist * 0.8 - aimX * 0.5;
        if (mode === 'lever') { pitch = 0.25 + Math.sin(this.t * 9) * 0.05 + (st.lever || 0) * 0.2; hipY -= 0.08 + (st.lever || 0) * 0.06; twist = 0.1; }
        if (mode === 'lodged') { twist = 0.2 + (st.wrench || 0) * 0.35; roll = (st.wrench || 0) * 0.1; }
        rate = 40;
        break;
      }
      case 'heave': {
        const e = st.k || 0; // 0 reaching down .. 1 upright with the load
        const up = smooth(0.55, 1, e), strain = Math.sin(this.t * 22) * 0.006 * (e > 0.05 ? 1 : 0);
        hipY = mix(-0.5, -0.12, up) + strain; pitch = mix(0.85, 0.25, up); hipZ = mix(0.16, 0.04, up);
        hands = 'hold'; headP = -0.5 + up * 0.4; rate = 10;
        this.holdY = mix(0.22, 0.95, up) + Math.sin(e * 9) * 0.02; this.holdZ = mix(-0.42, -0.36, up);
        break;
      }
      case 'pack':
        hipY = -0.52; pitch = 0.5; hipZ = 0.12; hands = 'fiddle'; headP = 0.1; rate = 6; pickMode = 'stowed';
        break;
      case 'weigh': {
        const e = (st.k || 0), th = Math.sin(e * Math.PI);
        pitch = 0.15 + th * 0.35 - 0.1; twist = mix(0.5, -0.3, smooth(0.2, 0.9, e)); hipY = -0.08 - th * 0.06;
        hands = 'hold'; this.holdY = 0.95 + th * 0.3; this.holdZ = -0.36 - smooth(0.5, 1, e) * 0.2; rate = 12;
        break;
      }
      case 'fall':
        fall = 1; hands = 'flail'; rate = 9; pitch = 0.1; headP = -0.2;
        break;
      case 'help':
        hands = 'help'; pitch = 0.25; roll = (st.helpSide || 1) * -0.1; rate = 8;
        break;
      case 'drink':
        hands = 'drink'; headP = -0.45 * Math.sin(clamp(st.k || 0) * Math.PI); pitch = -0.05; rate = 8;
        break;
      case 'ride':
        hands = 'rope'; pitch = -0.05; hipY = -0.1; break;
      case 'kneel': // knapping, sharpening
        hipY = -0.42; pitch = 0.55; hipZ = 0.1; hands = 'fiddle'; rate = 8; headP = 0; this.fast = true; break;
      case 'grind':
        hipY = -0.06; pitch = 0.4; hands = 'hold'; this.holdY = 1.0; this.holdZ = -0.45; rate = 8; break;
      case 'wave':
        hands = 'wave'; rate = 10; break;
    }
    if (st.wave > 0 && (mode === 'idle' || mode === 'walk')) hands = 'wave';
    if (mode !== 'kneel') this.fast = false;

    // stooping under a low roof
    const cr = crouch * (mode === 'fall' ? 0 : 1);
    hipY -= cr * (mode === 'heave' || mode === 'pack' || mode === 'kneel' ? 0.05 : 0.36);
    pitch += cr * 0.5 * (hands === 'hold' || hands === 'fiddle' ? 0.3 : 1);
    headP -= cr * 0.45;

    const slow = mode === 'rest' || mode === 'pack' ? 5 : 10;
    const rk = hands === 'pick' ? 25 : slow;
    s.hipY = mix(s.hipY, hipY, k(rk)); s.lean = mix(s.lean, pitch, k(rk)); s.side = mix(s.side, roll, k(10));
    s.twist = mix(s.twist, twist, k(rk)); s.hx = mix(s.hx, side, k(10)); s.hz = mix(s.hz || 0, hipZ, k(slow));
    s.fall = mix(s.fall, fall, k(fall ? 7 : 3.5));
    if (fall) this.fallSide = st.fallSide || 1;
    s.look = mix(s.look, headY, k(8)); s.lookP = mix(s.lookP, headP + (st.lookP || 0), k(8));

    // whole-body topple about the feet
    const fs = this.fallSide || 1, fe = s.fall * s.fall * (3 - 2 * s.fall);
    this.tilt.rotation.set(-fe * 0.25, 0, -fs * fe * 1.35);
    this.tilt.position.set(0, fe * 0.16, 0);

    // ---- hips and spine
    const w = s.walk * (1 - fe);
    const bob = (Math.cos(ph * 2) * 0.5) * (0.022 + s.load * 0.02) * w * (0.6 + s.gait * 0.6);
    const sway = sw * (0.018 + s.load * 0.03) * w;
    B.hips.position.set(s.hx + sway, DIM.hip + s.hipY - Math.abs(bob) - 0.01, s.hz);
    const pelvYaw = sw * 0.10 * w * (1 - s.load * 0.4);
    // forward lean is negative rotation about x (facing -z)
    B.hips.rotation.set(-s.lean * 0.35, pelvYaw + s.twist * 0.3, s.side * 0.4 + sw * 0.04 * w, 'YXZ');
    B.spine.rotation.set(-s.lean * 0.35 - br * 0.5, -pelvYaw * 0.8 + s.twist * 0.35, s.side * 0.3 - sw * 0.03 * w, 'YXZ');
    B.chest.rotation.set(-s.lean * 0.3 + br, -pelvYaw * 0.9 + s.twist * 0.35, s.side * 0.3 - sw * 0.03 * w, 'YXZ');
    B.chest.scale.set(1 + br * 0.6, 1, 1 + br * 1.2);
    B.neck.rotation.set(-s.lookP * 0.4, s.look * 0.4, -s.side * 0.4, 'YXZ');
    B.head.rotation.set(-s.lookP * 0.6 + (st.nod || 0), s.look * 0.6, -s.side * 0.3, 'YXZ');
    const shrug = s.load * 0.08 + (hands === 'pick' ? (st.charge || 0) * 0.15 : 0) + br * 2;
    B.clavL.rotation.set(0, hands === 'pick' || hands === 'hold' ? -0.15 : 0, -shrug);
    B.clavR.rotation.set(0, hands === 'pick' || hands === 'hold' ? 0.15 : 0, shrug);

    this.root.updateMatrixWorld(true);

    // ---- legs
    const strideLen = (st.strideM || 0.65);
    for (let i = 0; i < 2; i++) {
      const sgn = i ? 1 : -1, n = i ? 'R' : 'L';
      const p = ph + (i ? Math.PI : 0);
      // foot cycle: stance moves back linearly, swing arcs forward
      const cyc = (((p / (Math.PI * 2)) % 1) + 1) % 1;
      const A = strideLen * 0.5 * clamp(sp / 0.5, 0, 1) * (this.legK ?? 1);
      let fz, fy = 0, toe = 0;
      const duty = 0.6;
      if (cyc < duty) { const u = cyc / duty; fz = mix(-A, A, u) ; toe = u > 0.7 ? -(u - 0.7) * 1.6 : u < 0.15 ? (0.15 - u) * 1.5 : 0; fy = u > 0.7 ? (u - 0.7) * 0.12 : 0; }
      else { const u = (cyc - duty) / (1 - duty), e = u * u * (3 - 2 * u); fz = mix(A, -A, e); fy = Math.sin(u * Math.PI) * (0.09 + 0.05 * s.gait) * (1 - s.load * 0.3) + (1 - u) * 0.03; toe = mix(-0.45, 0.2, e); }
      fz *= w; fy *= w; toe *= w;
      // stance
      let sx = sgn * (0.11 + s.load * 0.03 + (st.steady ? 0.07 : 0)), sz = 0;
      if (hands === 'pick') { sz = i ? 0.2 : -0.16; sx = sgn * 0.17; }
      if (mode === 'heave' || mode === 'pack' || mode === 'kneel') { sx = sgn * 0.19; sz = i ? 0.12 : -0.08; }
      if (mode === 'rest') { sx = sgn * 0.17; }
      const F = this.feet[i];
      F.sx = mix(F.sx ?? sx, sx, k(8)); F.sz = mix(F.sz ?? sz, sz, k(8));
      let gx = F.sx + (st.lean ? Math.max(0, (st.lean * sgn)) * 0.18 : 0), gz = F.sz * (1 - w) + fz, gy = DIM.ankle + fy;
      if (st.ground && fe < 0.1) {
        _a.set(gx, 0, gz); this.root.localToWorld(_a);
        gy += clamp(st.ground(_a.x, _a.z) - st.y, -0.25, 0.25);
      }
      if (fe > 0.01) { gx = mix(gx, sgn * 0.15, fe); gz = mix(gz, i ? -0.15 : 0.1, fe); gy = mix(gy, 0.2 + i * 0.1, fe); }
      _a.set(gx, gy, gz);
      this.tilt.localToWorld(_a); B.hips.worldToLocal(_a);
      _b.set(sgn * 0.15, 0, -1);
      ik(B['thigh' + n], B['shin' + n], _a, _b, DIM.thigh, DIM.shin, -1);
      // keep the sole flat
      const th = B['thigh' + n], sh = B['shin' + n], ft = B['foot' + n];
      th.updateMatrixWorld(true);
      sh.getWorldQuaternion(_q); this.tilt.getWorldQuaternion(_q2);
      _q2.multiply(_q3.setFromEuler(_e.set(toe, -sgn * 0.12, 0, 'YXZ')));
      ft.quaternion.copy(_q.invert().multiply(_q2));
    }

    // ---- pick placement (tilt space)
    const chestW = B.chest.getWorldPosition(_c); this.tilt.worldToLocal(chestW);
    const shL = this.tilt.worldToLocal(B.armL.getWorldPosition(V())), shR = this.tilt.worldToLocal(B.armR.getWorldPosition(V()));
    let pk = 18;
    if (pickMode === 'hands') {
      // The stroke is an arc in one plane, hinged near the right shoulder.
      // th = 0 points at the coal, th = 1.6 straight up, beyond that behind the head.
      const c = clamp(st.charge || 0, 0, 1.1);
      const aim = V(st.aimX ?? 0.25, st.aimY ?? 1.2, -(st.aimZ ?? 1.0));
      const piv = V((shL.x + shR.x) / 2 + 0.07, (shL.y + shR.y) / 2 - 0.12, (shL.z + shR.z) / 2 - 0.05);
      const to = V().subVectors(aim, piv), D = to.length();
      const fw = V(to.x, 0, to.z).normalize();
      const side = V().crossVectors(fw, V(0, 1, 0)).normalize(); // right of the stroke
      const el = Math.atan2(to.y, Math.hypot(to.x, to.z));
      const rest = clamp(st.rest ?? 0);
      // keyframes: [c, handle elevation, grip forward, grip up, grip right, slide]
      const hitEl = el + 0.42, ext = clamp(D - 0.8, 0.22, 0.48);
      const K = [
        [0, hitEl, Math.cos(el) * ext, Math.sin(el) * ext + 0.05, 0.0, 0.16],
        [0.3, 0.8 + el * 0.4, 0.34, -0.22, 0.0, 0.32],
        [0.65, 1.65, 0.27, 0.02, 0.03, 0.3],
        [1.0, 2.35, 0.17, 0.24, 0.04, 0.2],
      ];
      let i = 0; while (i < K.length - 2 && c > K[i + 1][0]) i++;
      const A = K[i], Bk = K[i + 1], u = clamp((c - A[0]) / (Bk[0] - A[0]));
      const val = (n) => mix(A[n], Bk[n], u);
      let th = val(1), gf = val(2), gu = val(3), gr = val(4), slide = val(5);
      if (mode === 'lever') { const l = st.lever || 0, sh = Math.sin(this.t * 9) * 0.03; th = hitEl + 0.1 + l * 0.45 + sh; gu -= l * 0.3 - sh; gf -= 0.05; }
      if (mode === 'lodged') { gr += (st.wrench || 0) * 0.14; gu += Math.abs(st.wrench || 0) * 0.06; }
      const dir = V().copy(fw).multiplyScalar(Math.cos(th)); dir.y = Math.sin(th);
      dir.addScaledVector(side, 0.28 * smooth(0.3, 1, c)).normalize();
      const grip = V().copy(piv).addScaledVector(fw, gf).addScaledVector(side, gr); grip.y += gu;
      // lead of the blow: perpendicular to the handle, in the stroke plane, toward decreasing th
      const lead = V().copy(fw).multiplyScalar(Math.sin(th)); lead.y = -Math.cos(th);
      if (c < 0.3 && mode === 'hew' || mode === 'lever' || mode === 'lodged') {
        // seat the point exactly in the coal at the moment of contact
        const w8 = mode === 'hew' ? 1 - c / 0.3 : 1;
        const tip = V().copy(grip).addScaledVector(dir, 0.72).addScaledVector(lead, 0.27);
        const corr = V().subVectors(aim, tip).multiplyScalar(mode === 'hew' ? w8 : 0.6);
        if (corr.length() > 0.4) corr.setLength(0.4);
        grip.add(corr);
        // never fold the hands back into the chest
        const reach = _d.subVectors(grip, piv).dot(fw);
        if (reach < 0.2) grip.addScaledVector(fw, 0.2 - reach);
      }
      if (rest > 0) {
        const rd = V(-0.45, 0.72, -0.52).normalize();
        dir.lerp(rd, rest).normalize(); grip.lerp(V(0.2, 0.98 + s.hipY * 0.8, -0.24), rest);
        lead.lerp(V(0.3, -0.3, -0.9), rest); slide = mix(slide, 0.36, rest);
      }
      // Both fists stay on the haft: draw it in wherever an arm would fall short.
      const maxR = (DIM.upper + DIM.fore + 0.06) * 0.97;
      for (let it = 0; it < 4; it++) {
        _d.subVectors(grip, shL); let l = _d.length();
        if (l > maxR) grip.addScaledVector(_d, -(l - maxR) / l);
        _d.copy(grip).addScaledVector(dir, slide).sub(shR); l = _d.length();
        if (l > maxR) { if (slide > 0.14 && c > 0.3) slide -= Math.min(0.08, slide - 0.14); grip.addScaledVector(_d, -(l - maxR) / l * 0.8); }
      }
      if (st.tremble) { grip.x += Math.sin(this.t * 50) * 0.006 * st.tremble; grip.y += Math.cos(this.t * 43) * 0.006 * st.tremble; }
      const zax = lead.addScaledVector(dir, -lead.dot(dir)).normalize(), xax = V().crossVectors(dir, zax);
      _q.setFromRotationMatrix(_m4.makeBasis(xax, dir, zax));
      pk = st.fast ? 70 : 20;
      const kk = this.pickHeld ? k(pk) : 1;
      this.pickPos.lerp(grip, kk); this.pickQ.slerp(_q, kk);
      this.slide = mix(this.slide ?? slide, slide, kk);
      this.pickHeld = true;
      const ax = V(0, 1, 0).applyQuaternion(this.pickQ);
      P.L.copy(this.pickPos).addScaledVector(ax, -0.02);
      P.R.copy(this.pickPos).addScaledVector(ax, this.slide);
      gripL = gripR = 1;
      this.poleV.L.set(-0.7, -1, 0.2); this.poleV.R.set(1, -0.8, 0.2);
    } else this.pickHeld = false;

    // ---- hands
    const inHand = hands === 'free' && !st.noPick;
    const hang = (T, sgn, sh) => {
      const swg = -sw * sgn * w * (0.16 + s.gait * 0.1) ;
      T.set(sh.x + sgn * 0.07, sh.y - 0.50 + Math.abs(swg) * 0.15 + 0.02, sh.z + swg - 0.06 - s.lean * 0.25);
    };
    switch (hands) {
      case 'free': hang(P.L, -1, shL); hang(P.R, 1, shR); if (inHand) { gripR = 1; P.R.x += 0.03; P.R.y += 0.03; } break;
      case 'straps': {
        const pull = (st.lean || 0);
        for (const [n, sgn] of [['L', -1], ['R', 1]]) {
          _a.set(sgn * 0.12, 0.06 - Math.max(0, -pull * sgn) * 0.08 + (st.steady ? -0.05 : 0), -0.17);
          this.tilt.worldToLocal(B.chest.localToWorld(P[n].copy(_a)));
          this.poleV[n].set(sgn * 0.6, -1, 0.1);
        }
        gripL = gripR = 0.9; break;
      }
      case 'knees':
        for (const [n, sgn] of [['L', -1], ['R', 1]]) { this.tilt.worldToLocal(B['shin' + n].getWorldPosition(P[n])); P[n].y += 0.1; P[n].z -= 0.07; P[n].x += sgn * 0.02; }
        gripL = gripR = 0.5; break;
      case 'hold': {
        const wdt = st.holdW || 0.17, ox = (s.twist || 0) * -0.3;
        P.L.set(-wdt + ox, this.holdY, this.holdZ); P.R.set(wdt + ox, this.holdY, this.holdZ);
        this.carry.position.set(ox, this.holdY, this.holdZ - 0.03);
        this.poleV.L.set(-1, -0.6, 0.4); this.poleV.R.set(1, -0.6, 0.4);
        gripL = gripR = 0.7; break;
      }
      case 'fiddle': {
        const f = this.fast ? 16 : 3, a = this.fast ? 0.07 : 0.05;
        P.L.set(-0.14 + Math.sin(this.t * 2.3) * 0.05, 0.42 + Math.sin(this.t * 3.1) * 0.03, -0.5);
        P.R.set(0.12 + Math.sin(this.t * 1.7) * 0.06, 0.45 + Math.abs(Math.sin(this.t * f * 0.5)) * a * (this.fast ? 2.5 : 1), -0.52);
        gripL = gripR = 0.7; break;
      }
      case 'flail':
        P.L.set(-0.55, 1.5 + Math.sin(this.t * 5) * 0.05, -0.3); P.R.set(0.5, 1.3, -0.4); gripL = gripR = 0.2; break;
      case 'help': {
        const hs = st.helpSide || 1; // which side the mate is on
        const near = hs > 0 ? P.R : P.L, far = hs > 0 ? P.L : P.R;
        near.set(hs * 0.55, 1.25, -0.15); far.set(hs * 0.25, 1.15, -0.42);
        gripL = gripR = 0.6; break;
      }
      case 'drink': {
        hang(P.L, -1, shL);
        const e = Math.sin(clamp(st.k || 0) * Math.PI), up = smooth(0, 0.4, e);
        this.tilt.worldToLocal(B.head.localToWorld(_a.set(0.03, 0.0, -0.2)));
        P.R.set(0.22, 1.0, -0.2).lerp(_a, up); gripR = 1; break;
      }
      case 'rope': P.L.set(-0.4, 0.95, -0.3); P.R.set(-0.3, 1.0, -0.45); gripL = gripR = 1; break;
      case 'wave':
        hang(P.L, -1, shL); P.R.set(0.38 + Math.sin(this.t * 10) * 0.08, shR.y + 0.42, -0.12); gripR = 0.1; this.poleV.R.set(1, -0.5, 0); break;
    }
    this.heldFor = hands === 'pick' ? (this.heldFor || 0) + dt : 0;
    for (const n of ['L', 'R']) {
      const hnd = this.hand[n];
      if (hands === 'pick') hnd.lerp(P[n], this.first || this.heldFor > 0.25 ? 1 : k(rate)); else hnd.lerp(P[n], k(rate));
      // express in clavicle space; clavicle rotations are small, so solve in that frame
      const clav = B['clav' + n];
      _a.copy(hnd); this.tilt.localToWorld(_a); clav.worldToLocal(_a);
      clav.getWorldQuaternion(_q).invert(); this.tilt.getWorldQuaternion(_q2);
      _b.copy(this.poleV[n]).applyQuaternion(_q2).applyQuaternion(_q);
      // aim the wrist a little short of the grip point
      ik(B['arm' + n], B['fore' + n], _a, _b, DIM.upper, DIM.fore + 0.06, 1);
      const g = (this.grip[n] = mix(this.grip[n], n === 'L' ? gripL : gripR, k(12)));
      const sg = n === 'L' ? 1 : -1;
      B['fing' + n].rotation.set(0, 0, sg * g * 1.7);
      B['hand' + n].rotation.set(0.1, sg * (hands === 'pick' ? 1.2 : 0.2), sg * 0.15);
    }

    // pick visibility / stowage
    if (pickMode === 'hands') {
      if (this.pick.parent !== this.tilt) this.tilt.add(this.pick);
      this.pick.position.copy(this.pickPos); this.pick.quaternion.copy(this.pickQ); this.pick.scale.setScalar(1);
      this.pick.visible = true;
    } else if (inHand) {
      // carried low in the right hand, head forward and a little down
      if (this.pick.parent !== this.tilt) this.tilt.add(this.pick);
      this.tilt.worldToLocal(B.handR.localToWorld(_a.set(-0.03, -0.08, 0)));
      this.pick.rotation.set(-Math.PI / 2 - 0.32 - sw * w * 0.08, 0, 0.06, 'ZXY'); this.pick.scale.setScalar(1);
      this.pick.position.set(0, -0.52, 0).applyEuler(this.pick.rotation).add(_a);
      this.pick.visible = !st.noPick;
    } else {
      // slung upright beside the frame
      if (this.pick.parent !== this.back) this.back.add(this.pick);
      this.pick.position.set((st.packW || 0.5) / 2 + 0.055, -0.36, 0.06); this.pick.rotation.set(0, 0, 0, 'XYZ'); this.pick.scale.setScalar(0.85);
      this.pick.visible = !st.noPick && !!st.packW;
    }
    this.carry.visible = hands === 'hold';
    this.root.updateMatrixWorld(true);
    B.head.localToWorld(this.lampPos.set(...LAMP_LOCAL));
    this.lampDir.set(0, -0.12, -1).transformDirection(B.head.matrixWorld);
    this.first = false;
  }
  dispose(engine) { engine.removeDynamic(this.dyn); this.mesh.skeleton.dispose(); }
}
