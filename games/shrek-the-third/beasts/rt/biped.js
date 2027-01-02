// Solves a pose vector onto a biped skeleton.
import * as THREE from '../../vendor/three.module.min.js';
import { C, SIDE } from './pose.js';
import { Limb, V3, align } from './skel.js';

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler();
const t1 = V3(), t2 = V3(), t3 = V3(), t4 = V3(), pole = V3(), X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class BipedRig {
  constructor(S, info) {
    this.S = S; this.I = info; this.kind = 'biped';
    const i = n => S.i(n);
    this.hips = i('hips'); this.spine = i('spine'); this.chest = i('chest'); this.neck = i('neck'); this.head = i('head');
    this.L = info.legLen; this.A = info.armLen; this.H = info.height;
    this.side = {};
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const arm = new Limb(S, 'upperArm' + s, 'foreArm' + s, 'hand' + s, V3(0, 0, -1));
      const leg = new Limb(S, 'thigh' + s, 'shin' + s, 'foot' + s, V3(0, 0, 1));
      const d = { s, k, arm, leg, sh: i('shoulder' + s), hand: i('hand' + s), fing: i('fingers' + s), fing2: i('fingers2' + s), index: i('index' + s), thumb: i('thumb' + s), foot: i('foot' + s), toe: i('toe' + s), ch: SIDE[s] };
      if (arm.ok) {
        d.dir = arm.d1.clone(); // along the fingers at rest
        d.back = V3().crossVectors(Z, d.dir).multiplyScalar(k).normalize(); // back of hand
        if (d.back.y < 0 && Math.abs(d.dir.y) < 0.99) d.back.negate();
        // curl axis: rotating fingers toward the palm
        d.curl = V3().crossVectors(d.dir, d.back).normalize().negate();
        d.thumbAx = V3().crossVectors(Z, d.back.clone().negate()).normalize();
      }
      this.side[s] = d;
    }
    this.sides = [this.side.L, this.side.R];
    // measurements in normalized units for clip authors
    const sh = S.rest[this.side.L.arm.a] || V3(0.2, 1.4, 0);
    this.sh = sh.clone();
    this.hipRest = S.rest[this.hips].clone();
    const A = this.A, face = V3(...(info.faceC || [0, this.H * 0.9, 0.05]));
    this.faceC = face; this.headR = info.headR || this.H * 0.07;
    // Convert a rest-space model point to arm-space for side s (x outward).
    this.toArm = (s, x, y, z, out = [0, 0, 0]) => { const k = s === 'L' ? 1 : -1; out[0] = (x * k - sh.x) / A; out[1] = (y - sh.y) / A; out[2] = (z - sh.z) / A; return out; };
    this.girth = (info.girth || 0.17) ; this.depth = info.depth || 0.12;
    // how far out hands must hang to clear the hips
    this.clear = Math.max(0.1, (this.girth + (info.handLen || 0.1) * 0.45 - sh.x) / A + 0.06);
    this.wide = clamp((this.girth / this.H - 0.09) * 6, 0, 1); // 0 slim .. 1 round
    this.chestZ = (this.depth - sh.z) / A;
    this.midX = -sh.x / A; // arm-space x of the midline
    this.ank = info.ankY / this.L;
    this.ground = { L: 0, R: 0 };
    this.ik = { L: null, R: null, wL: 0, wR: 0 };
    this.lookQ = null; this.lookYaw = 0; this.lookPitch = 0;
    this.footOut = { L: V3(), R: V3() };
    this.style = info.style || {};
  }
  // Named anchors -> arm space. Offsets in head radii for the face, arm lengths elsewhere.
  at(s, where, x = 0, y = 0, z = 0) {
    const k = s === 'L' ? 1 : -1, r = this.headR, A = this.A, f = this.faceC, I = this.I;
    switch (where) {
      case 'face': return this.toArm(s, k * x * r, f.y + y * r, f.z + (0.75 + z) * r + I.handLen * 0.3);
      case 'mouth': return this.toArm(s, k * x * r, f.y - 0.55 * r + y * r, f.z + (0.8 + z) * r + I.handLen * 0.45);
      case 'chin': return this.toArm(s, k * x * r, f.y - 1.15 * r + y * r, f.z + (0.6 + z) * r + I.handLen * 0.3);
      case 'top': return this.toArm(s, k * x * r, f.y + (1.25 + y) * r, f.z + z * r);
      case 'ear': return this.toArm(s, k * (1.15 + x) * r + k * I.handLen * 0.3, f.y + y * r, f.z + (z - 0.2) * r);
      case 'eye': return this.toArm(s, k * (0.4 + x) * r, f.y + (0.15 + y) * r, f.z + (0.8 + z) * r + I.handLen * 0.5);
      case 'chest': return this.toArm(s, k * x * A, this.sh.y - 0.25 * A + y * A, this.depth * 0.85 + (0.12 + z) * A);
      case 'belly': return this.toArm(s, k * x * A, this.hipRest.y + (this.sh.y - this.hipRest.y) * 0.35 + y * A, this.depth + (0.1 + z) * A);
      case 'hip': return this.toArm(s, k * (this.girth + 0.06 * A + x * A), this.hipRest.y + (0.28 + y) * A, z * A);
      case 'mid': return this.toArm(s, k * x * A, this.sh.y + y * A, this.depth + z * A); // in front of the torso midline
      case 'back': return this.toArm(s, k * x * A, this.hipRest.y + (0.25 + y) * A, -(I.backD || 0.1) - (0.12 + z) * A);
      default: return [x, y, z];
    }
  }

  solve(P, o = {}) {
    const S = this.S, L = this.L, A = this.A;
    // ---- hips
    const hb = this.hips;
    e1.set(P[C.grx], P[C.gry] + P[C.spin], P[C.grz], 'YZX'); q1.setFromEuler(e1);
    e1.set(P[C.hrx], P[C.hry], P[C.hrz], 'YXZ'); q2.setFromEuler(e1);
    // body transform about a pivot at hip height (or pivY blend to the ground)
    const piv = t4.set(0, this.hipRest.y * (1 - P[C.pivY]), 0);
    const gOff = this._g || (this._g = V3()); gOff.set(P[C.gx] * L, P[C.gy] * L, P[C.gz] * L);
    const gq = this._gq || (this._gq = new THREE.Quaternion()); gq.copy(q1);
    const hp = t1.set(this.hipRest.x + P[C.hx] * L, this.hipRest.y + P[C.hy] * L - (o.drop || 0), this.hipRest.z + P[C.hz] * L);
    hp.sub(piv).applyQuaternion(gq).add(piv).add(gOff);
    S.p[hb].copy(hp); S.q[hb].multiplyQuaternions(gq, q2); S.fk(hb);
    const gpiv = this._piv || (this._piv = V3()); gpiv.copy(piv);

    // ---- spine and head
    const ly = this.lookYaw, lp = this.lookPitch;
    const tw = ly * 0.18;
    S.rot(this.spine, P[C.sx] * 0.55, P[C.sy] * 0.5 + tw * 0.4, P[C.sz] * 0.55); S.fk(this.spine);
    S.rot(this.chest, P[C.sx] * 0.45 + P[C.cx], P[C.sy] * 0.5 + P[C.cy] + tw * 0.6, P[C.sz] * 0.45 + P[C.cz]); S.fk(this.chest);
    const nx = P[C.nx] + lp, ny = P[C.ny] + ly - tw, nz = P[C.nz];
    S.rot(this.neck, nx * 0.4, ny * 0.4, nz * 0.4); S.fk(this.neck);
    S.rot(this.head, nx * 0.6, ny * 0.6, nz * 0.6); S.fk(this.head);

    const cq = S.wq[this.chest];
    for (const d of this.sides) {
      const ch = d.ch, k = d.k;
      // ---- arm
      if (d.arm.ok) {
        let ax = P[ch.ax], ay = P[ch.ay], az = P[ch.az];
        // keep hanging hands out of wide hips
        const free = 1 - clamp(P[ch.aw], 0, 1);
        if (free > 0 && ay < -0.3 && ax < this.clear + 0.1 && Math.abs(az) < 0.45) { const w = clamp((-ay - 0.3) * 3, 0, 1) * clamp(1 - (Math.abs(az) - 0.25) * 5, 0, 1) * clamp((ax + 0.1) * 6, 0, 1); const want = Math.max(ax, this.clear + (ax - 0.16) * 0.5); ax += (want - ax) * w * free; }
        // keep hands in front of deep chests
        const minZ = this.chestZ * 0.9 + 0.08;
        if (az > -0.1 && ax < 0.05 && ay > -1.1 && ay < 0.1 && az < minZ && free > 0) { const w = clamp((0.05 - ax) * 5, 0, 1) * clamp((az + 0.1) * 6, 0, 1); az += (minZ - az) * w * (this.wide * 0.8 + 0.2) * free; }
        const raise = clamp(ay + 0.2, 0, 1.2), fwd = clamp(az, -0.5, 1);
        const shr = P[k > 0 ? C.shrugL : C.shrugR] + raise * 0.28, fw = P[k > 0 ? C.fwdL : C.fwdR] + (fwd * 0.16 + clamp(-ax, 0, 1) * 0.1) * (1 - this.wide * 0.5);
        if (d.sh >= 0) { S.rot(d.sh, 0, -fw * k, shr * k); S.fk(d.sh); }
        // target relative to the rest shoulder carried by the chest, partly following the clavicle
        S.point(this.chest, S.rest[d.arm.a], t2);
        t3.set(ax * k * A, ay * A, az * A);
        t3.applyQuaternion(cq);
        t2.add(t3);
        const ikw = o.ik && o.ik[d.s]; if (ikw && ikw.w > 0.001) t2.lerp(ikw.p, ikw.w);
        pole.set(P[ch.ex] * k, P[ch.ey], P[ch.ez]).applyQuaternion(cq);
        d.arm.solve(t2, pole, 0.03);
        // wrist: twist about the forearm, shared with the forearm
        const tw_ = P[ch.wt] * k;
        if (tw_) { q3.setFromAxisAngle(d.arm.d1, tw_ * 0.35); S.q[d.arm.b].multiply(q3); S.fk(d.arm.b); }
        q3.setFromAxisAngle(d.arm.d1, tw_ * 0.65);
        q2.setFromAxisAngle(d.curl, P[ch.wb]); q3.multiply(q2);
        if (P[ch.wd]) { q2.setFromAxisAngle(d.back, P[ch.wd] * k); q3.multiply(q2); }
        S.q[d.hand].copy(q3); S.fk(d.hand);
        const cu = P[ch.cu], pt = P[ch.pt];
        if (d.fing >= 0) { S.q[d.fing].setFromAxisAngle(d.curl, cu * 1.35); if (d.fing2 >= 0) S.q[d.fing2].setFromAxisAngle(d.curl, cu * 1.5); }
        if (d.index >= 0) S.q[d.index].setFromAxisAngle(d.curl, cu * (1 - pt) * 1.5 + pt * 0.05);
        if (d.thumb >= 0) S.q[d.thumb].setFromAxisAngle(d.thumbAx, P[ch.th] * 0.9);
      }
      // ---- leg
      if (d.leg.ok) {
        const rest = S.rest[d.leg.c], fp = P[ch.fp], fyaw = P[ch.fw] * k;
        const air = P[C.air];
        t2.set(rest.x + P[ch.fx] * k * L, rest.y + P[ch.fy] * L, rest.z + P[ch.fz] * L);
        // toes-down pitch pivots about the ball of the foot when planted
        const plant = P[C.plant] * (1 - air);
        if (fp > 0 && plant > 0) { const fl = (this.I.footLen || 0.2) * 0.5, lift = Math.sin(fp) * fl * plant * clamp(1 - P[ch.fy] * 8, 0, 1); t2.y += lift; t2.z += (1 - Math.cos(fp)) * fl * 0.5 * plant; }
        if (plant > 0) t2.y += this.ground[d.s] * plant;
        e1.set(fp, fyaw, P[ch.fr] * k, 'YXZ'); q2.setFromEuler(e1);
        if (air > 0) { // feet follow the hips
          t3.set(rest.x + P[ch.fx] * k * L, rest.y + P[ch.fy] * L, rest.z + P[ch.fz] * L); S.point(hb, t3, t3); t2.lerp(t3, air);
        }
        // into body space
        if (air < 1) { if (air > 0) { t1.set(rest.x + P[ch.fx] * k * L, rest.y + P[ch.fy] * L + this.ground[d.s] * plant, rest.z + P[ch.fz] * L).sub(gpiv).applyQuaternion(gq).add(gpiv).add(gOff); t2.copy(t1).lerp(t3, air); }
          else t2.sub(gpiv).applyQuaternion(gq).add(gpiv).add(gOff); }
        q3.copy(gq); if (air > 0) q3.slerp(S.wq[hb], air);
        const kn = P[ch.kn];
        pole.set(Math.sin(fyaw) + kn * k, 0.05, Math.cos(fyaw)).applyQuaternion(q3);
        d.leg.solve(t2, pole, 0.015);
        q1.multiplyQuaternions(q3, q2); S.setW(d.foot, q1);
        if (d.toe >= 0) { const bendT = fp > 0 ? -fp * plant * clamp(1 - P[ch.fy] * 6, 0, 1) : 0; S.q[d.toe].setFromAxisAngle(X, bendT); }
        this.footOut[d.s].copy(S.wp[d.foot]);
      }
    }
  }
}
