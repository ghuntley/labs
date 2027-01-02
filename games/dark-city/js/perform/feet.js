// Feet that stay where they are put. A planted foot holds its place in the world while the body passes over it,
// steps after the body when it turns or shifts on the spot, and finds the ground beneath it on steps and slopes.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, smooth, damp, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a3 = V(), b3 = V(), c3 = V(), g3 = V(), w3 = V(), k3 = V(), t3 = V(), q1 = Q(), q2 = Q(), qr = Q(), Y = new THREE.Vector3(0, 1, 0);
const N = 48;
const STANDS = /^(|idle\d?|listen|nervous|sadIdle|proud|angryIdle|still|stoop|stand\w*|talk\w*|think|armsCrossed|handsHips|read|examine|write|holdPhone|holdUp|smoke|drink|aim|aimRifle|handsUp|command|tune|tuneUp|dazed|elder|sleepStand\d?|work)$/;

// When each foot of a gait is on the ground, found once per clip and build.
function stanceOf(f, c) {
  const M = (f.asset.stanceOf ||= new Map()); let r = M.get(c); if (r) return r;
  const B = f.B, bn = f.bones, e = f.nt * 4, keep = f.anims.buffer(), buf = f.anims.buffer(), pos = bn[0].position.clone();
  for (let i = 0; i < f.nt; i++) bn[i].quaternion.toArray(keep, i * 4);
  const cyc = c.dur / (c.cycles || 1), n = N * (c.cycles || 1), ank = f.rest[B.footL].y, toe = f.rest[B.toeL].y;
  const S = [0, 1].map(() => ({ y: new Float32Array(n), t: new Float32Array(n), z: new Float32Array(n), on: new Uint8Array(n) }));
  for (let k = 0; k < n; k++) {
    f.anims.sample(c, (k / N) * cyc, buf, 1);
    for (let i = 0; i < f.nt; i++) bn[i].quaternion.fromArray(buf, i * 4);
    bn[0].position.set(buf[e] * f.hip, buf[e + 1] * f.hip, buf[e + 2] * f.hip);
    for (let i = 0; i < 2; i++) { const sd = i ? 'R' : 'L'; f.joint('foot' + sd, a3); f.joint('toe' + sd, b3); S[i].y[k] = a3.y - ank; S[i].t[k] = b3.y - toe; S[i].z[k] = (a3.z + b3.z) / 2; }
  }
  for (let i = 0; i < f.nt; i++) bn[i].quaternion.fromArray(keep, i * 4);
  bn[0].position.copy(pos);
  const per = (c.speed * f.hip * cyc) / N, u = f.hip / 0.974;
  for (const s of S) {
    let lo = 9, lt = 9; for (let k = 0; k < n; k++) { lo = Math.min(lo, s.y[k]); lt = Math.min(lt, s.t[k]); }
    for (let k = 0; k < n; k++) {
      const v = -(s.z[(k + 1) % n] - s.z[(k + n - 1) % n]) / 2 / (per || 1);
      s.on[k] = (s.y[k] - lo < 0.035 * u || s.t[k] - lt < 0.02 * u) && v > 0.6 && v < 1.5 ? 1 : 0;
    }
    // take hold as soon as the foot is down
    for (let k = 0; k < n; k++) if (s.on[k] === 1 && !s.on[(k + n - 1) % n]) for (let j = 1; j <= 3; j++) { const b = (k + n - j) % n; if (s.y[b] - lo > 0.02 * u) break; s.on[b] = 2; }
  }
  r = { n, on: [S[0].on, S[1].on] }; M.set(c, r); return r;
}

// Height of the ground at a world point for a body whose root is at height y.
function groundAt(f, W, x, z, y, F) {
  const was = W.under; let g = W.floor(x, z, y, 0.4); const on = W.under; W.under = was;
  if (!(g > y - 0.5)) return y;
  // stairs are ramps to the game; the feet look for the treads
  if (on?.ramp && f.world) {
    if (!F.patch || F.on !== on || Math.hypot(F.px - x, F.pz - z) > 1.2 || Math.abs(F.py - y) > 0.8) {
      if (f.world.budget > 0 || f.R.capture || !F.patch) {
        f.world.budget--; F.patch = f.world.patch(x, y, z, 2.2, 2, 2.2, null, 'loose'); F.px = x; F.py = y; F.pz = z; F.on = on;
        F.treads = treadsOn(W, F.patch, on, x, z, g); W.under = was;
      }
    }
    const h = F.treads ? F.patch.down(x, z, g + 0.24, g - 0.16) : null;
    if (h != null) g = h;
  }
  return g;
}
// Whether the surfaces found along a ramp are its treads, and not the slab beneath them.
function treadsOn(W, P, on, x, z, g) {
  const ux = Math.sin(on.yaw || 0), uz = Math.cos(on.yaw || 0); let n = 0, sum = 0, lo = 9, hi = -9;
  for (let i = -4; i <= 4; i++) {
    const px = x + ux * i * 0.09, pz = z + uz * i * 0.09, r = W.floor(px, pz, g, 0.5); if (W.under !== on) continue;
    const h = P.down(px, pz, r + 0.24, r - 0.3); if (h == null) continue;
    const d = h - r; n++; sum += d; lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  return n >= 3 && sum / n > -0.08 && sum / n < 0.18 && hi - lo > 0.03;
}

export class Feet {
  footwork(dt, s, fresh) {
    const c = this.cur, a = this.acting, me = s.actor;
    let F = this.footing;
    const gait = this.gaitClip;
    const ok = T.footLock && STANDS.test(this.curName) && !s.air && !me?.ride && !me?.fly && !me?.fixed && !(me?.driven && !((s.speed || 0) > T.moveStartMps)) && !(gait && /glide/.test(gait.name) && this.moveW > 0.1) && !(a && !a.mask && !a.add && a.w > 0.05)
      && !(me?.under && (me.under.tag || me.under.moving > 0.001)) && this.fit?.t?.feet !== false && (this.hero || s.subject || this.dist < T.feetM);
    if (!ok) { if (F) F.live = false; return; }
    if (!F) F = this.footing = { live: false, drop: 0, lift: 0, lastY: 0, patch: null, feet: [0, 1].map(() => ({ lock: false, at: V(), yaw: 0, off: V(), oyaw: 0, g: 0, step: -1, from: V(), fromYaw: 0, prev: V() })) };
    const m = this.root.matrixWorld, e = m.elements, sc = this.scale, u = 1 / sc, B = this.B, K = this.height / 1.8;
    const rx = e[12], ry = e[13], rz = e[14], yaw = Math.atan2(e[8], e[10]), cs = Math.cos(yaw), sn = Math.sin(yaw);
    const toW = (p, o) => o.set(rx + (p.x * cs + p.z * sn) * sc, ry + p.y * sc, rz + (-p.x * sn + p.z * cs) * sc);
    const toB = (p, o) => { const dx = p.x - rx, dz = p.z - rz; return o.set((dx * cs - dz * sn) * u, (p.y - ry) * u, (dx * sn + dz * cs) * u); };
    if (fresh || !F.live || Math.hypot(rx - F.rx, rz - F.rz) > 1) {
      F.live = true; F.slope = false; F.drop = 0; F.lift = 0; F.lastY = ry; F.init = true;
      for (const q of F.feet) { q.lock = false; q.spent = q.tidy = false; q.off.set(0, 0, 0); q.oyaw = 0; q.step = -1; q.g = 0; }
    }
    const moved = Math.hypot(rx - F.rx, rz - F.rz);
    F.rx = rx; F.rz = rz;
    const moving = !c && (s.speed || 0) > T.moveStartMps;
    // carried along without walking: let the feet go with the body
    if (!moving && dt > 0 && moved / dt > 0.3) { F.live = false; return; }
    const st = moving && gait?.speed ? stanceOf(this, gait) : null;
    const W = s.game?.world?.floor ? s.game.world : null;

    // the game snaps bodies up steps; let the hips follow smoothly
    const jump = ry - F.lastY; F.lastY = ry;
    // (a ramp climbed at speed is no jump)
    const slope = !!me?.under?.ramp, wasSlope = F.slope; F.slope = slope;
    if (!slope && !wasSlope && Math.abs(jump) > Math.max(0.04, moved * 0.8) && Math.abs(jump) < 0.5) F.lift = clamp(F.lift - jump, -0.4, 0.4);
    // at a run the stride spans several steps and the legs can only follow them partway
    const ease = moving ? 1 - 0.5 * smooth(((s.speed || 0) - 2.5) / 2.5) : 1;
    F.lift = damp(F.lift, 0, 14, dt);

    const ank = this.rest[B.footL].y;
    let low = 0, any = false;
    for (let i = 0; i < 2; i++) {
      const q = F.feet[i], sd = i ? 'R' : 'L', o = F.feet[1 - i];
      this.chain(B['foot' + sd], q1, a3);
      (q.p ||= V()).copy(a3); (q.q ||= Q()).copy(q1);
      t3.set(0, 0, 1).applyQuaternion(q1); const fy = yaw + Math.atan2(t3.x, t3.z);
      toW(a3, w3);
      if (moving) {
        q.step = -1;
        const on = st && this.moveW > 0.6 && st.on[i][Math.floor((((this.phase * N) % st.n) + st.n) % st.n)] > 0;
        if (on && !q.lock && !q.spent) { q.lock = true; q.at.copy(w3).add(q.off); q.yaw = fy; }
        else if (q.lock && (!on || Math.hypot(q.at.x - w3.x, q.at.z - w3.z) > T.footSlipM * K)) { q.lock = false; q.spent = on; }
        if (!on) q.spent = false;
        if (q.lock) { q.off.set(q.at.x - w3.x, 0, q.at.z - w3.z); q.oyaw = 0; }
        else { q.off.multiplyScalar(Math.exp(-T.footFreePerSec * dt)); q.oyaw *= Math.exp(-T.footFreePerSec * dt); }
      } else {
        // standing: feet hold until the body has moved or turned too far from them
        q.spent = false;
        if (F.init) { q.lock = true; q.at.copy(w3); q.yaw = fy; }
        if (!q.lock && q.step < 0) {
          if (a3.y - ank < 0.06 * (this.hip / 0.974) || this.moveW < 0.3) { q.lock = true; q.at.copy(w3).add(q.off); q.yaw = fy + q.oyaw; }
          else q.off.multiplyScalar(Math.exp(-T.footFreePerSec * dt));
        }
        if (q.lock) {
          const d = Math.hypot(q.at.x - w3.x, q.at.z - w3.z), dy = Math.abs(wrap(q.yaw - fy));
          if (d > 0.6) { q.at.copy(w3); q.yaw = fy; }
          else if ((d > T.stepAfterM * K || dy > T.stepAfterRad || (q.tidy && d > 0.03)) && o.step < 0) {
            const od = o.lock ? Math.hypot(o.at.x - o.prev.x, o.at.z - o.prev.z) : 0;
            if (d >= od || i === 1 || od < T.stepAfterM * K) { q.lock = false; q.step = 0; q.from.copy(q.at); q.fromYaw = q.yaw; q.tidy = false; o.tidy = true; q.dur = d > 0.2 * K ? T.stepSec * 0.7 : T.stepSec * clamp(0.8 + d * 1.2, 0.8, 1.3); }
          } else if (q.tidy && o.step < 0 && d <= 0.03) q.tidy = false;
        }
        if (q.lock) { q.off.set(q.at.x - w3.x, 0, q.at.z - w3.z); q.oyaw = wrap(q.yaw - fy); }
        else if (q.step >= 0) {
          q.step = Math.min(1, q.step + dt / q.dur); const k = smooth(q.step);
          q.off.set((q.from.x - w3.x) * (1 - k), Math.sin(Math.PI * q.step) * T.stepLiftM * K, (q.from.z - w3.z) * (1 - k));
          q.oyaw = wrap(q.fromYaw - fy) * (1 - k);
          if (q.step >= 1) { q.step = -1; q.lock = true; q.at.copy(w3); q.yaw = fy; q.off.set(0, 0, 0); q.oyaw = 0; }
        }
      }
      q.prev.copy(w3);
      // ground
      let g = 0;
      if (W && T.groundFit) g = clamp(groundAt(this, W, w3.x + q.off.x, w3.z + q.off.z, ry, F) - ry, -T.footDropM, T.footRiseM);
      if (Math.abs(g) < 0.01) g = 0;
      g *= ease;
      // a swinging foot only clears what is under it
      if (moving && !q.lock) { const up = Math.max(0, (a3.y - ank) * sc); g = g > 0 ? Math.max(g * 0.5, g - up * 0.6) : g * 0.7; }
      q.g = F.init ? g : damp(q.g, g, moving ? 18 : 12, dt);
      low = Math.min(low, q.g);
      if (q.off.lengthSq() > 1e-7 || Math.abs(q.g) > 0.003 || Math.abs(q.oyaw) > 0.01) any = true;
    }
    low = Math.max(low, moving ? -0.2 : -0.3);
    F.drop = F.init ? low : damp(F.drop, low, 10, dt);
    F.init = false;
    const hipY = F.drop + F.lift;
    if (!any && Math.abs(hipY) < 0.003) return;
    // remember how the knees bend before the hips move
    for (let i = 0; i < 2; i++) {
      const q = F.feet[i], sd = i ? 'R' : 'L';
      this.joint('thigh' + sd, b3); this.joint('shin' + sd, c3);
      (q.k ||= V()).lerpVectors(b3, q.p, 0.5).negate().add(c3); q.k.z += 0.04;
    }
    this.bones[0].position.y += hipY * u;
    for (let i = 0; i < 2; i++) {
      const q = F.feet[i], sd = i ? 'R' : 'L';
      toW(q.p, w3); w3.x += q.off.x; w3.z += q.off.z; w3.y += q.g + q.off.y;
      toB(w3, g3);
      q2.copy(q.q); k3.copy(q.k);
      if (Math.abs(q.oyaw) > 0.005) { qr.setFromAxisAngle(Y, q.oyaw); q2.premultiply(qr); k3.applyQuaternion(qr); }
      this.legTo(sd, g3, q2, k3);
    }
  }
}
