// Secondary motion: damped spring chains for ears, tails, hair, skirts and capes; jiggle for bellies.
import * as THREE from '../../vendor/three.module.min.js';
import { V3 } from './skel.js';
import { TUNE } from './tuning.js';

const d0 = V3(), d1 = V3(), tgt = V3(), acc = V3(), tmp = V3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), inv = new THREE.Matrix4();

export class Springs {
  constructor(S, list) {
    this.S = S; this.list = []; this.byBone = new Map();
    for (const s of list || []) {
      const i = S.i(s.bone); if (i < 0) continue;
      const o = { ...s, i, x: V3(), v: V3(), init: false, off: V3(), ov: V3(), drive: null };
      if (s.tip) { o.tip = V3(...s.tip).sub(S.rest[i]); o.len = o.tip.length(); if (o.len < 1e-5) continue; o.dir = o.tip.clone().normalize(); }
      this.list.push(o); this.byBone.set(i, o);
    }
    this.list.sort((a, b) => a.i - b.i);
    this.prev = V3(); this.vel = V3(); this.pvel = V3(); this.acc = V3(); this.has = false;
    this.toLocal = new THREE.Quaternion();
  }
  reset() { for (const o of this.list) { o.init = false; o.v.set(0, 0, 0); o.off.set(0, 0, 0); o.ov.set(0, 0, 0); } this.has = false; }
  // world: Object3D matrix of the model; the sim runs in model space with inertial forces from world motion.
  update(dt, mw, mq, wind, t, scale = 1) {
    const S = this.S; if (!this.list.length) return;
    tmp.setFromMatrixPosition(mw);
    if (!this.has || dt <= 0) { if (!this.has) { this.prev.copy(tmp); this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.has = true; } }
    else {
      d0.subVectors(tmp, this.prev).divideScalar(dt); if (d0.lengthSq() > 900) d0.set(0, 0, 0);
      this.pvel.copy(this.vel); this.vel.lerp(d0, 1 - Math.exp(-20 * dt));
      d1.subVectors(this.vel, this.pvel).divideScalar(dt).clampLength(0, 60); this.acc.lerp(d1, 1 - Math.exp(-25 * dt)); this.prev.copy(tmp);
    }
    this.toLocal.copy(mq).invert();
    const la = acc.copy(this.acc).applyQuaternion(this.toLocal).divideScalar(scale), lv = (this._lv ||= V3()).copy(this.vel).applyQuaternion(this.toLocal).divideScalar(scale);
    const lw = (this._lw ||= V3()); if (wind) lw.copy(wind).applyQuaternion(this.toLocal); else lw.set(0, 0, 0);
    const n = Math.min(4, Math.max(1, Math.ceil(dt / TUNE.springStepSec - 0.01))), h = Math.min(dt, 0.066) / n;
    let last = -1;
    for (const o of this.list) {
      const i = o.i, pa = S.par[i];
      // refresh ancestors between springs
      S.fk(pa); 
      if (o.jiggle) {
        if (dt > 0) for (let k = 0; k < n; k++) {
          // driven by body acceleration and by the parent's own vertical motion
          o.ov.addScaledVector(la, -h * 0.02 * (o.gain || 1)); tmp.copy(o.off).multiplyScalar(-o.k).addScaledVector(o.ov, -o.d); o.ov.addScaledVector(tmp, h); o.off.addScaledVector(o.ov, h);
        }
        const py = S.wp[pa].y; if (o.py !== undefined && dt > 0) { const vy = (py - o.py) / dt; o.ov.y -= (vy - (o.pvy || 0)) * 0.25; o.pvy = vy; } o.py = py;
        o.off.clampLength(0, o.jiggle);
        qb.copy(S.wq[pa]).invert(); S.p[i].copy(S.off[i]).add(tmp.copy(o.off).applyQuaternion(qb)); S.fk(i); continue;
      }
      S.fk(i);
      const root = S.wp[i];
      d0.copy(o.dir).applyQuaternion(S.wq[i]); // animated direction
      if (o.drive) o.drive(d0, o);
      tgt.copy(root).addScaledVector(d0, o.len);
      if (!o.init || !TUNE.on.springs) { o.x.copy(tgt); o.v.set(0, 0, 0); o.init = true; }
      else if (dt > 0) {
        const g = (o.g ?? 0.5) * 9.8 / scale * Math.min(1.5, 0.4 + o.len * 2), drag = (o.drag ?? 1);
        for (let k = 0; k < n; k++) {
          tmp.subVectors(tgt, o.x).multiplyScalar(o.k * 3).addScaledVector(o.v, -o.d);
          tmp.addScaledVector(la, -0.5 * drag); tmp.y -= g * 2;
          tmp.addScaledVector(lv, -drag * (o.cape ? 2.5 : 0.8));
          if (wind) tmp.addScaledVector(lw, (o.cape ? 6 : 2) * TUNE.windK * (0.7 + 0.3 * Math.sin(t * 3 + i)));
          o.v.addScaledVector(tmp, h); o.x.addScaledVector(o.v, h);
          d1.subVectors(o.x, root); const l = d1.length() || 1; d1.divideScalar(l);
          // cone limit
          const c = d1.dot(d0), lim = o.lim ?? 0.8;
          if (c < Math.cos(lim)) { qa.setFromUnitVectors(d0, d1); qb.identity().slerp(qa, lim / Math.max(1e-4, 2 * Math.acos(Math.min(1, qa.w)))); d1.copy(d0).applyQuaternion(qb); o.v.multiplyScalar(0.8); }
          if (o.collide) o.collide(d1, root, o);
          o.x.copy(root).addScaledVector(d1, o.len);
        }
      }
      if (o.snap > 0.01) { o.x.lerp(tgt, Math.min(1, o.snap * (1 - Math.exp(-45 * dt)))); o.v.multiplyScalar(1 - 0.5 * o.snap); }
      d1.subVectors(o.x, root).normalize();
      tmp.copy(o.dir).applyQuaternion(S.wq[i]);
      qa.setFromUnitVectors(tmp, d1); qb.copy(S.wq[i]).premultiply(qa); S.setW(i, qb);
      last = i;
    }
  }
}
