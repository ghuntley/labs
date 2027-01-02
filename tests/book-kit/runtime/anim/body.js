// Procedural layer of the animator: posture, lean, look, aim, feet and hands.
import { TUNE as T } from './tuning.js';
import { clamp, lerp, damp, smooth, sstep, wrap, spring, wobble, noise, qaxis, qmul, qmulinv, qinvmul, qrot, qirot, qexp, qeuler, qcopy, qnlerp, qfromto, qalign, qscale, qyaw, qtwist } from './math.js';
import { B, CH, NB } from './skeleton.js';
import { setHand } from './hands.js';
import { targetPos, figureOf } from './target.js';

const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _v = new Float64Array(3), _v2 = new Float64Array(3), _v3 = new Float64Array(3), _w = new Float64Array(3), _n = new Float64Array(3);
const _feet = [new Float64Array(7), new Float64Array(7)];
const LEAN_X = 0, LEAN_Z = 2, DIP = 4, FL_X = 6, FL_Y = 8, FL_Z = 10, HD_X = 12, HD_Y = 14, LOOK_Y = 16, LOOK_P = 18, AIM_Y = 20, AIM_P = 22;

// Add a rotation in the bone's parent frame.
function pre(P, b, x, y, z) { if (x === 0 && y === 0 && z === 0) return; qexp(_q, 0, x, y, z); qmul(P.q, b * 4, _q, 0, P.q, b * 4); }
// Rotate bone b in model space and refresh what hangs from it.
function turnW(sk, P, b, x, y, z, to = 14) { qexp(_q, 0, x, y, z); sk.addWorld(P, b, _q); sk.fk(P, b, Math.max(to, b + 1)); }
function turnAbout(sk, P, b, yaw, pitch, roll, to = 14) {
  // pitch and roll about the axes of the bone's own heading
  const h = qyaw(sk.wq, b * 4), c = Math.cos(h), s = Math.sin(h);
  qeuler(_q2, 0, pitch, 0, roll); qaxis(_q3, 0, 0, 1, 0, h);
  qmul(_q2, 0, _q3, 0, _q2, 0); qmulinv(_q2, 0, _q2, 0, _q3, 0);
  qaxis(_q3, 0, 0, 1, 0, yaw); qmul(_q2, 0, _q3, 0, _q2, 0);
  sk.addWorld(P, b, _q2); sk.fk(P, b, Math.max(to, b + 1));
}

export const body = {
  flinch(dir, k = 1) {
    let x = 0, z = -1;
    if (dir) { targetPos(dir, _v); qirot(_v, 0, this.rq, 0, _v[0], _v[1], _v[2]); const l = Math.hypot(_v[0], _v[2]) || 1; x = _v[0] / l; z = _v[2] / l; }
    const s = T.flinchRad * k * T.flinchFreq * 1.6, sp = this.sp;
    sp[FL_X + 1] += z * s; sp[FL_Z + 1] -= x * s; sp[FL_Y + 1] += (this.rand() - 0.5) * s;
    sp[HD_X + 1] += z * s * 1.2; sp[HD_Y + 1] += (x + this.rand() - 0.5) * s;
    sp[DIP + 1] -= 0.4 * k;
    return this;
  },

  solve(dt) {
    const P = this.out.copy(this.mixed), sk = this.sk, k = sk.k, sp = this.sp, m = this.cur?.m || {};
    const posture = this.state.posture, near = this.lod < 2;
    const grounded = !this.ride && !m.noik && !this.gait.def.free && (posture === 'stand' || posture === 'crouch') && this.seatW < 0.01;
    const standing = grounded && !this.moving && this.moveW < 0.3 && !this.full;
    this.standing = standing; this.grounded = grounded;
    const alive = !(m.hold && this.main?.held) && !m.tags?.includes('dead');

    // ---- turning in place
    if (Math.abs(this.dyaw) > T.turnSnapRad) { this.lag = 0; this.turning = false; for (const f of this.feet) { f.planted = f.lock = false; f.w = 0; f.step = -1; } }
    else if (T.turnSteps && standing && near && this.lod === 0) {
      this.lag = clamp(this.lag - this.dyaw, -T.turnMaxLagRad, T.turnMaxLagRad);
      if (Math.abs(this.lag) > T.turnStartRad) this.turning = true;
      if (this.turning) { this.lag = damp(this.lag, 0, 8, dt); if (Math.abs(this.lag) < 0.03) this.turning = false; }
      else if (Math.abs(this.yawRate) < 0.15) this.lag = damp(this.lag, 0, 2.5, dt);
    } else { this.lag = this.fresh ? 0 : damp(this.lag, 0, 14, dt); this.turning = false; }
    if (Math.abs(this.lag) > 1e-3) { qaxis(_q, 0, 0, 1, 0, this.lag); qmul(P.q, 0, _q, 0, P.q, 0); qrot(P.p, 0, _q, 0, P.p[0], P.p[1], P.p[2]); }

    this.strikeShift(dt, P);
    const dash = this.main?.dash ? this.main : null;
    if (dash) {
      const u = dash.t / Math.max(1e-3, dash.end), l = T.dashLeanRad * Math.sin(Math.PI * clamp(u * 1.15, 0, 1)) * (1 - 1.6 * sstep(0.55, 0.9, u));
      const x = Math.sin(dash.dashDir) * l, z = Math.cos(dash.dashDir) * l;
      pre(P, 1, z * 0.6, 0, -x * 0.6); pre(P, 2, z * 0.4, 0, -x * 0.4); P.p[1] -= 0.05 * k * Math.sin(Math.PI * u);
    }

    // ---- posture, mood and breath in local space
    if (near && alive) this.bearing(dt, P, m);

    // ---- lean and impacts
    if (near) {
      const mv = grounded ? this.moveW : 0, cm = this.sys.engine?.comfort?.motion ?? 1;
      let fwd = 0, side = 0;
      if (T.lean && grounded) {
        fwd = clamp(this.accel * T.leanPerAccel, -T.leanMaxRad, T.leanMaxRad) * 0.8;
        side = clamp(-this.yawRate * T.turnLeanPerRad * Math.min(1.5, this.speed / 4), -T.leanMaxRad, T.leanMaxRad) * mv;
        fwd *= 0.5 + 0.5 * cm;
      }
      spring(sp, LEAN_X, fwd * Math.cos(this.dir), T.leanHalflifeSec, dt);
      spring(sp, LEAN_Z, side - fwd * Math.sin(this.dir), T.leanHalflifeSec, dt);
      if (this.stopV) { if (this.stopV > T.stopDipMps && grounded) sp[DIP + 1] -= T.stopDipM * 14 * Math.min(1.5, this.stopV / 6); this.stopV = 0; }
      wobble(sp, DIP, 0, 14, 0.7, dt);
      for (const i of [FL_X, FL_Y, FL_Z, HD_X, HD_Y]) wobble(sp, i, 0, T.flinchFreq, T.flinchZeta, dt);
      if (grounded) P.p[1] += clamp(sp[DIP], -0.1, 0.04) * k + (T.style && standing ? -this.style.drop * k : 0) ;
      if (this.ride) this.rideSway(dt, P);
    }

    sk.fk(P);
    for (let i = 0; i < 2; i++) { const e = sk.limbs[2 + i].e, f = _feet[i]; f[0] = sk.wp[e * 3]; f[1] = sk.wp[e * 3 + 1]; f[2] = sk.wp[e * 3 + 2]; qcopy(f, 3, sk.wq, e * 4); }
    let moved = false;
    if (Math.abs(this.strideK - 1) > 0.005 && this.moveW > 0 && !this.full) {
      const mx = Math.sin(this.dir), mz = Math.cos(this.dir), s = (this.strideK - 1) * this.moveW;
      for (const f of _feet) { const d = ((f[0] - P.p[0]) * mx + (f[2] - P.p[2]) * mz) * s; f[0] += mx * d; f[2] += mz * d; }
      moved = true;
    }
    if (standing && this.style.stance && T.style) { _feet[0][0] += this.style.stance * k; _feet[1][0] -= this.style.stance * k; moved = true; }
    if (this.shiftX || this.shiftZ) for (const f of _feet) { f[0] -= this.shiftX * 0.5; f[2] -= this.shiftZ * 0.5; }

    if (near) {
      const lx = sp[LEAN_X], lz = sp[LEAN_Z];
      if (Math.abs(lx) + Math.abs(lz) > 1e-3) { turnW(sk, P, 0, lx * 0.4, 0, lz * 0.6, NB); turnW(sk, P, 1, lx * 0.35, 0, lz * 0.2); turnW(sk, P, 2, lx * 0.25, 0, lz * 0.2); moved = true; }
      if (Math.abs(sp[FL_X]) + Math.abs(sp[FL_Z]) + Math.abs(sp[FL_Y]) > 1e-3) {
        turnW(sk, P, 1, sp[FL_X] * 0.3, sp[FL_Y] * 0.3, sp[FL_Z] * 0.3); turnW(sk, P, 2, sp[FL_X] * 0.4, sp[FL_Y] * 0.4, sp[FL_Z] * 0.4); turnW(sk, P, 3, sp[FL_X] * 0.3, sp[FL_Y] * 0.3, sp[FL_Z] * 0.3);
        turnW(sk, P, 5, sp[HD_X], sp[HD_Y], 0, 6);
      }
      const aiming = this.aimSolve(dt, P);
      if (T.lookAt) this.lookSolve(dt, P, aiming || !alive);
    }

    if (this.lod === 0 && T.footIK && grounded) this.footSolve(dt, P, standing);
    else {
      for (const f of this.feet) { f.w = 0; f.lock = f.planted = false; f.step = -1; }
      this.pelvis = 0;
      if (this.seatW > 0.01 && near && (Math.abs(k - 1) > 0.02 || this.seat != null || this.seatMode !== 'auto')) this.seatFeet(P, dt);
      else if (moved && grounded) for (let i = 0; i < 2; i++) { const f = _feet[i]; sk.setWorld(P, sk.limbs[2 + i].e, f, 3); sk.ikSwing(P, 2 + i, f[0], f[1], f[2]); }
      // step events without IK
      for (let i = 0; i < 2; i++) { const on = P.c[CH.plantL + i] > 0.5, f = this.feet[i]; if (on && !f.was && this.moveW > 0.5 && !this.full) this.stepEvent(i, this.speed); f.was = on; }
    }
    if (near && T.handIK) this.handSolve(dt, P);
    this.gripHands(P, dt);
  },

  bearing(dt, P, m) {
    const S = this.style, perf = this.perf, combat = m.cat === 'fight' || m.cat === 'react';
    const goal = !T.style ? 0 : combat ? 0.3 : this.state.posture === 'lie' || this.state.posture === 'prone' ? 0 : 1;
    this.styleW = this.fresh || this.styleW == null ? goal : damp(this.styleW, goal, 4, dt);
    const w = this.styleW * S.weight, md = perf ? perf.mood : null, u = T.moodRad;
    const lean = S.lean * w + (md ? md[0] * u : 0), slouch = S.slouch * w + (md ? md[1] * u : 0), head = S.head * w + (md ? md[2] * u : 0);
    const sh = S.shoulders * w + (md ? md[3] * u : 0), chest = S.chest * w + (md ? md[4] * u : 0), tilt = S.tilt * w + (md ? md[5] * u : 0);
    let br = 0, sw = 0;
    if (T.breathing) {
      const ex = (this.exert = damp(this.exert || 0, clamp(this.speed / 6, 0, 1), this.speed > 2 ? 0.5 : 0.15, dt));
      const ib = this.figure.intent?.breath;
      this.breath += dt * T.breathHz * S.breathRate * (1 + ex * 1.5) * (ib?.rate || 1) * 6.2832;
      br = Math.sin(this.breath) * T.breathRad * S.breath * (1 + ex * 1.5) * (ib?.depth ?? 1) * (1 - 0.6 * this.moveW);
      sw = noise(this.time * 0.25, 3) * T.swayRad * S.sway * (1 - this.moveW);
    }
    pre(P, 1, lean * 0.5, 0, sw);
    pre(P, 2, lean * 0.3 + slouch * 0.4 - chest * 0.4 - br * 0.5, S.turn * w * 0.5, 0);
    pre(P, 3, lean * 0.2 + slouch * 0.6 - chest * 0.6 - br, S.turn * w * 0.5, -sw * 0.6);
    pre(P, 4, head * 0.4 - slouch * 0.3 + br * 0.6, 0, tilt * 0.4);
    pre(P, 5, head * 0.6 - slouch * 0.4 - lean * 0.5 + br * 0.6, 0, tilt * 0.6);
    const up = sh + br * 0.8, fw = S.fwd * w + slouch * 0.5, ao = S.armOut * w;
    pre(P, 6, 0, -fw, up); pre(P, 10, 0, fw, -up);
    // keep the arms hanging when the shoulders move
    pre(P, 7, 0, fw * 0.6, ao - up * 0.8); pre(P, 11, 0, -fw * 0.6, -(ao - up * 0.8));
    perf?.additive(P, pre);
  },

  rideSway(dt, P) {
    const s = this.ride.state || {}, k = this.ride.o.sway ?? 1;
    const bob = (s.bob || 0) * k, pitch = (s.pitch || 0) * k, roll = (s.roll || 0) * k, acc = clamp((s.accel || 0) * 0.02, -0.15, 0.15) * k;
    const ph = (s.phase || 0) * 6.2832, g = clamp((s.speed || 0) / 8, 0, 1) * k;
    const lean = 0.25 * g + acc - pitch * 0.6 + Math.sin(ph) * 0.05 * g;
    pre(P, 1, lean * 0.5, 0, -roll * 0.4); pre(P, 2, lean * 0.5, 0, -roll * 0.4); pre(P, 5, -lean * 0.7, 0, 0);
    P.p[1] += clamp(-bob * 0.3, -0.05, 0.05);
  },

  // Steer a strike onto its target.
  strikeShift(dt, P) {
    const h = this.main; let tx = 0, tz = 0, ty = 0; this.armE = 0;
    if (T.contact && h && h.aimAt && !h.deflected) {
      const hit = h.clip.m.hits[0], k = this.sk.k, o = h.o;
      // follow the target through the wind-up, then commit, so a late dodge gets clear
      const commit = lerp(h.t0, hit.t, o.track ?? T.trackUntil);
      if (h.t <= commit || o.track === 1) this.contactPoint(o.target, h.aimAt, h.hitP[1]);
      const e = sstep(hit.t - T.contactInSec * 2, hit.t, h.t) * (1 - sstep(hit.t + 0.03, hit.t + T.contactOutSec, h.t));
      if (e > 0) {
        this.toModel(h.aimAt[0], h.aimAt[1], h.aimAt[2], _v);
        let ax = h.hitP[0], az = h.hitP[2];
        if (h.clip.m.rm && h.rootMode === 'apply' && h.t < hit.t) { h.clip.rootAt(h.t, _r0); h.clip.rootAt(hit.t, _r1); ax += (_r1[0] - _r0[0]) * k * h.rootK; az += (_r1[2] - _r0[2]) * k * h.rootK; }
        const guard = h.foe?.main?.guarding && h.foe.main.threat === h;
        const gap = o.gap ?? (guard ? T.parryGapM * k : 0);
        let dx = _v[0] - ax, dz = _v[2] - az - gap; const d = Math.hypot(dx, dz), mx = (o.warp ?? T.contactRangeM) * k;
        if (d > mx) { dx *= mx / d; dz *= mx / d; }
        const dy = clamp(_v[1] - h.hitP[1], -0.3, 0.3);
        // the arm takes most of the correction, the body the rest
        const arm = (h.limb === B.handR || h.limb === B.handL) && this.lod < 2 ? T.strikeArmShare : 0;
        this.armD[0] = dx * arm * e; this.armD[1] = dy * arm * e; this.armD[2] = dz * arm * e; this.armE = arm ? e : 0; this.armI = h.limb === B.handL ? 0 : 1;
        tx = dx * (1 - arm) * e; tz = dz * (1 - arm) * e; ty = dy * (1 - arm) * e;
      }
    } else if (h?.deflected && this.armE0) { for (let i = 0; i < 3; i++) this.armD[i] = damp(this.armD[i], 0, 12, dt); this.armE = damp(this.armE0, 0, 12, dt); if (this.armE < 0.01) this.armE = 0; }
    this.armE0 = this.armE;
    if (h?.deflected || (!h && (this.shiftX || this.shiftZ))) { tx = damp(this.shiftX, 0, 10, dt); tz = damp(this.shiftZ, 0, 10, dt); ty = damp(this.shiftY, 0, 10, dt); if (Math.abs(tx) + Math.abs(tz) < 1e-3) tx = tz = ty = 0; }
    this.shiftX = tx; this.shiftZ = tz; this.shiftY = ty;
    P.p[0] += tx; P.p[2] += tz;
    if (ty) pre(P, 2, -ty * 0.8, 0, 0);
  },

  // Bring the striking arm onto its mark, or lay a guarding blade across an incoming one.
  bladeSolve(dt, P) {
    const sk = this.sk, k = sk.k;
    if (this.armE > 0) {
      const e = sk.limbs[this.armI].e * 3, d = this.armD;
      sk.ikSwing(P, this.armI, sk.wp[e] + d[0], sk.wp[e + 1] + d[1], sk.wp[e + 2] + d[2]);
    }
    const h = this.main, H = this.held[1];
    let goal = 0;
    if (T.contact && h?.guarding && H?.tip && h.o.meet !== false) {
      const s = h.threat;
      if (s && s.aimAt && s.swing && (s.active || s.deflected) && (h.met || !s.deflected)) {
        h.met = true;
        const foe = s.a, hit = s.clip.m.hits[0];
        if (!s.deflected && s.t <= hit.t + 0.02) {
          // where the blades should meet: out from the guarded point toward the attacker
          this.toModel(s.aimAt[0], s.aimAt[1], s.aimAt[2], _v);
          this.toModel(foe.rp[0], foe.rp[1], foe.rp[2], _v2);
          let fx = _v2[0] - _v[0], fz = _v2[2] - _v[2]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
          const gap = s.o.gap ?? T.parryGapM * foe.sk.k, g = this.guardAt;
          g[0] = _v[0] + fx * gap; g[1] = _v[1]; g[2] = _v[2] + fz * gap;
          qrot(_w, 0, foe.rq, 0, s.swing[0], s.swing[1], s.swing[2]); qirot(_w, 0, this.rq, 0, _w[0], _w[1], _w[2]);
          // blade lies across the swing and across the line of attack
          let bx = _w[1] * fz, by = _w[2] * fx - _w[0] * fz, bz = -_w[1] * fx;
          let bl = Math.hypot(bx, by, bz); const stab = bl < 0.5;
          if (stab) { bx = 0.5 * fz; by = 1; bz = -0.5 * fx; bl = Math.hypot(bx, by, bz); }   // a thrust: upright guard
          bx /= bl; by /= bl; bz /= bl;
          // tip up and toward the left, which keeps the hand on its own side
          if (by * 0.8 + (bx * fz - bz * fx) < 0) { bx = -bx; by = -by; bz = -bz; }
          // lean the point a little toward the attacker, as a parry does
          bx += fx * 0.35; bz += fz * 0.35; by += 0.25; bl = Math.hypot(bx, by, bz); bx /= bl; by /= bl; bz /= bl;
          g[3] = bx; g[4] = by; g[5] = bz;
          const el = Math.hypot(_w[0], _w[1], _w[2]) || 1;
          g[6] = -_w[0] / el; g[7] = -_w[1] / el; g[8] = -_w[2] / el;
          if (Math.abs(g[6] * bx + g[7] * by + g[8] * bz) > 0.95 || stab) { g[6] = fx; g[7] = 0; g[8] = fz; }
        }
        if (s.deflected || s.t > hit.t) h.metFor = (h.metFor || 0) + dt;
        goal = (h.metFor || 0) < 0.22 ? 1 : 0;
      }
    }
    this.guardW = clamp(this.guardW + (goal ? dt / T.parryInSec : -dt / T.parryOutSec), 0, 1);
    if (this.guardW <= 0 || !H) return;
    const g = this.guardAt, w = smooth(this.guardW), L = sk.limbs[1], e = L.e * 3, along = Math.min(T.parryAlongM, H.tip[1] * 0.5);
    qalign(_q2, 0, 0, 1, 0, 0, 0, 1, g[3], g[4], g[5], g[6], g[7], g[8]);       // prop frame
    qmulinv(_q2, 0, _q2, 0, H.frame.q, 0);                                       // hand frame
    qrot(_v2, 0, _q2, 0, H.frame.at[0], H.frame.at[1], H.frame.at[2]);
    const x = g[0] - g[3] * along - _v2[0], y = g[1] - g[4] * along - _v2[1], z = g[2] - g[5] * along - _v2[2];
    qnlerp(_q3, 0, sk.wq, L.e * 4, _q2, 0, w);
    sk.ikSwing(P, 1, lerp(sk.wp[e], x, w), lerp(sk.wp[e + 1], y, w), lerp(sk.wp[e + 2], z, w));
    this.setHandWorld(P, 1, _q3);
    // the free hand tucks in toward the chest
    if (!this.held[0] && !this.reaches[0] && P.c[CH.grip] < 0.1) {
      const o = sk.limbs[0].e * 3; sk.point(_v3, 0, 3, 0.14 * k, -0.02 * k, 0.3 * k);
      sk.ikSwing(P, 0, lerp(sk.wp[o], _v3[0], w), lerp(sk.wp[o + 1], _v3[1], w), lerp(sk.wp[o + 2], _v3[2], w));
    }
  },
  // World point on the surface of a target facing this figure.
  contactPoint(t, out, height = 1.25 * this.sk.scale) {
    const f = figureOf(t), o = f?.anim;
    if (o && o !== this) {
      this.toWorld(0, height, 0, _v3);
      o.toModel(_v3[0], _v3[1], _v3[2], _v3);
      o.body.update();
      if (t.part) o.body.spot(t.part, _v2, _n, _v3);
      else {
        // the side of the torso facing the attacker
        const c = o.sk.wp; let dx = _v3[0] - c[6], dz = _v3[2] - c[8]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const y = clamp(_v3[1], c[1] + 0.05, Math.max(c[1] + 0.05, c[10] + 0.08 * o.sk.scale));
        // walk out from the spine to the surface
        let r = 0.05; const set = (o._trunk ||= o.body.torso.filter(i => o.body.caps[i].b < 4));
        for (let i = 0; i < 5; i++) { const d = o.body.nearest(c[6] + dx * r, y, c[8] + dz * r, _n, set.length ? set : o.body.torso); if (d > -0.002) break; r -= d; }
        _v2[0] = c[6] + dx * r; _v2[1] = y; _v2[2] = c[8] + dz * r;
      }
      return o.toWorld(_v2[0], _v2[1], _v2[2], out);
    }
    return targetPos(t, out, 'chest');
  },

  // ------------------------------------------------------------ look and aim
  lookSolve(dt, P, off) {
    const sk = this.sk, sp = this.sp;
    let tgt = this.lookT || this.figure.look || this.perf?.glance || null;
    const p = !off && tgt ? targetPos(tgt, _w) : null;
    let goal = p ? (this.lookO.weight ?? 1) * P.c[CH.look] : 0, yaw = 0, pitch = 0;
    const cy = qyaw(sk.wq, 12);
    if (p) {
      this.toModel(p[0], p[1], p[2], _v);
      const dx = _v[0] - sk.wp[15], dy = _v[1] - (sk.wp[16] + 0.08 * sk.scale), dz = _v[2] - sk.wp[17], hd = Math.hypot(dx, dz);
      yaw = wrap(Math.atan2(dx, dz) - cy); pitch = Math.atan2(dy, Math.max(hd, 0.05));
      if (Math.abs(yaw) > T.lookBehindRad) goal = 0;
      yaw = clamp(yaw, -T.lookYawMaxRad, T.lookYawMaxRad); pitch = clamp(pitch, -T.lookPitchMaxRad, T.lookPitchMaxRad);
    }
    if (this.fresh || this.lookSnap) { this.lookW = goal; sp[LOOK_Y] = yaw; sp[LOOK_P] = pitch; sp[LOOK_Y + 1] = sp[LOOK_P + 1] = 0; this.lookSnap = false; }
    else {
      const r = dt / T.lookFadeSec; this.lookW += clamp(goal - this.lookW, -r, r);
      if (goal > 0) { const hl = this.lookO.halflife ?? T.lookHalflifeSec; spring(sp, LOOK_Y, yaw, hl, dt); spring(sp, LOOK_P, pitch, hl, dt); }
    }
    const w = smooth(this.lookW);
    this.state.lookYaw = sp[LOOK_Y] * w; this.state.lookPitch = sp[LOOK_P] * w;
    if (w < 1e-3) return;
    // replace most of the animated head direction, keeping a little of its life
    qrot(_v2, 0, sk.wq, 20, 0, 0, 1);
    const hy = wrap(Math.atan2(_v2[0], _v2[2]) - cy), hp = Math.asin(clamp(_v2[1], -1, 1));
    const dyaw = (sp[LOOK_Y] - hy * 0.85) * w, dp = -(sp[LOOK_P] - hp * 0.85) * w;
    const share = (this.lookO.body ?? T.lookSpine) * (this.held[1]?.K.stance ? 0.4 : 1) * (this.full ? 0.5 : 1);
    const sy = dyaw * share * sstep(0.1, 0.8, Math.abs(sp[LOOK_Y]));
    if (Math.abs(sy) > 1e-3) { turnAbout(sk, P, 1, sy * 0.3, dp * 0.05, 0); turnAbout(sk, P, 2, sy * 0.35, dp * 0.08, 0); turnAbout(sk, P, 3, sy * 0.35, dp * 0.07, 0); }
    const ry_ = dyaw - (Math.abs(sy) > 1e-3 ? sy : 0), rp = dp * (Math.abs(sy) > 1e-3 ? 0.8 : 1);
    turnAbout(sk, P, 4, ry_ * T.lookNeck, rp * T.lookNeck, 0, 6);
    turnAbout(sk, P, 5, ry_ * (1 - T.lookNeck), rp * (1 - T.lookNeck), 0, 6);
  },

  aimSolve(dt, P) {
    const sk = this.sk, sp = this.sp;
    let yaw = 0, pitch = 0, goal = 0;
    const t = this.aimT;
    if (t) {
      goal = this.aimO.weight ?? 1;
      if (t.yaw !== undefined && !t.isVector3) { yaw = t.yaw; pitch = t.pitch || 0; }
      else if (targetPos(t, _w, 'chest')) {
        this.toModel(_w[0], _w[1], _w[2], _v);
        const dx = _v[0] - sk.wp[9], dy = _v[1] - sk.wp[10] - 0.1, dz = _v[2] - sk.wp[11];
        yaw = Math.atan2(dx, dz); pitch = Math.atan2(dy, Math.hypot(dx, dz));
      } else goal = 0;
    }
    yaw = clamp(yaw, -T.aimYawMaxRad, T.aimYawMaxRad); pitch = clamp(pitch, -T.aimPitchMaxRad, T.aimPitchMaxRad);
    this.aimW = this.fresh ? goal : damp(this.aimW, goal, 10, dt);
    if (goal > 0) { sp[AIM_Y] = this.fresh ? yaw : damp(sp[AIM_Y], yaw, T.aimDampK, dt); sp[AIM_P] = this.fresh ? pitch : damp(sp[AIM_P], pitch, T.aimDampK, dt); }
    if (this.aimW < 1e-3) return false;
    const y = sp[AIM_Y] * this.aimW, p = -sp[AIM_P] * this.aimW;
    // pitch about the horizontal axis across the aim direction
    const ax = Math.cos(sp[AIM_Y]), az = -Math.sin(sp[AIM_Y]);
    for (let b = 1; b <= 3; b++) { const s = b === 1 ? 0.3 : 0.35; turnW(sk, P, b, 0, y * s, 0); turnW(sk, P, b, ax * p * s, 0, az * p * s); }
    return this.aimW > 0.5;
  },

  // ------------------------------------------------------------ feet
  groundAt(x, z, y, F) {
    F.tnx = 0; F.tny = 1; F.tnz = 0;
    if (!this.ground) return y;
    const g = this.ground(x, z, y);
    if (g == null) return y;
    if (typeof g === 'number') return Number.isFinite(g) ? g : y;
    if (g.n) { F.tnx = g.n[0] ?? g.n.x; F.tny = g.n[1] ?? g.n.y; F.tnz = g.n[2] ?? g.n.z; }
    return g.y ?? y;
  },

  footSolve(dt, P, standing) {
    const sk = this.sk, k = sk.k, base = this.rp[1], lockOn = T.footLock && !this.main?.dash, ballZ = sk.foot[2], ballY = sk.foot[1];
    let drop = 0;
    // coming to rest: feet stay where they are and step home one at a time
    const settling = !standing && !this.moving && !this.full && this.grounded && this.moveW > 0 && this.rawSpeed < T.settleBelowMps * k && (this.cur?.m.posture || 'stand') === 'stand';
    const still = settling || (standing && P.c[CH.plantL] > 0.5 && P.c[CH.plantR] > 0.5);
    if (lockOn && still) {
      let best = -1, be = 0, busy = false;
      for (let i = 0; i < 2; i++) {
        const F = this.feet[i], f = _feet[i];
        qrot(_v2, 0, f, 3, 0, ballY, ballZ); this.toWorld(f[0] + _v2[0], 0, f[2] + _v2[2], _w);
        const fyaw = qyaw(f, 3) + this.yaw;
        if (!F.planted) { F.planted = true; F.air = settling && !F.lock && P.c[CH.plantL + i] < 0.5; if (!F.lock) { F.x = _w[0] + F.ox * F.w; F.z = _w[2] + F.oz * F.w; } F.yaw = fyaw; F.step = -1; F.lock = false; F.w = 1; }
        const err = Math.hypot(_w[0] - F.x, _w[2] - F.z), yerr = Math.abs(wrap(fyaw - F.yaw));
        if (err > 1.0 * k) { F.x = _w[0]; F.z = _w[2]; F.yaw = fyaw; F.step = -1; continue; }
        const score = err + yerr * 0.2 + (F.air ? 1 : 0);
        if (F.step >= 0) busy = true;
        else if ((err > T.stepErrM * k || yerr > T.stepErrRad || (F.air && err > 0.03 * k)) && score > be && !(this.inert.on && this.inert.weight > 0.6)) { be = score; best = i; }
        else F.air = false;
      }
      if (!busy && best >= 0) { const F = this.feet[best]; F.step = 0; F.fx = F.x; F.fz = F.z; F.fyaw = F.yaw; F.dur = settling ? T.settleStepSec : T.turnStepSec; F.air = false; }
    }
    for (let i = 0; i < 2; i++) {
      const F = this.feet[i], f = _feet[i], plant = P.c[CH.plantL + i];
      qrot(_v2, 0, f, 3, 0, ballY, ballZ); this.toWorld(f[0] + _v2[0], 0, f[2] + _v2[2], _w);
      let wx = _w[0], wz = _w[2];
      const fyaw = qyaw(f, 3) + this.yaw;
      let lift = 0, yfix = 0;
      if (lockOn) {
        if (still) {
          if (F.step >= 0) {
            F.step += dt / F.dur; const u = smooth(F.step);
            F.x = lerp(F.fx, wx, u); F.z = lerp(F.fz, wz, u); F.yaw = F.fyaw + wrap(fyaw - F.fyaw) * u;
            lift = Math.sin(Math.PI * Math.min(1, F.step)) * T.stepLiftM * k;
            if (F.step >= 1) { F.step = -1; this.stepEvent(i, 0.3); }
          }
          F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; yfix = clamp(wrap(F.yaw - fyaw), -1.2, 1.2);
        } else {
          if (F.planted) { F.planted = false; F.step = -1; F.lock = plant > 0.5; F.oyaw = wrap(F.yaw - fyaw); }
          if (F.lock) {
            const err = Math.hypot(wx - F.x, wz - F.z);
            if (plant < 0.4 || err > T.lockReleaseM * k || (!this.moving && this.moveW > 0 && !this.full && err > 0.12 * k) || (this.full && this.inert.on && err > 0.15 * k)) F.lock = false;
            else { F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; }
          } else if (plant > 0.6 && (this.moving || this.moveW === 0 || this.full)) {
            F.x = wx + F.ox * F.w; F.z = wz + F.oz * F.w; F.ox = F.x - wx; F.oz = F.z - wz; F.w = 1; F.lock = true;
            if (this.moveW > 0.5 && !this.full) this.stepEvent(i, this.speed);
          }
          if (!F.lock && F.w > 0) F.w = Math.max(0, F.w - dt / T.lockBlendSec);
          if (F.oyaw) { F.oyaw = damp(F.oyaw, 0, 12, dt); yfix = F.oyaw; }
        }
        wx += F.ox * F.w; wz += F.oz * F.w;
      } else { F.w = 0; F.planted = F.lock = false; const on = plant > 0.5; if (on && !F.was && this.moveW > 0.5) this.stepEvent(i, this.speed); F.was = on; }

      let gw = this.groundAt(wx, wz, base, F);
      if (Math.abs(gw - base) > T.stepMaxM * Math.max(1, k)) { gw = base; F.tnx = F.tnz = 0; F.tny = 1; }
      F.gw = this.fresh || F.gw === null ? gw : damp(F.gw, gw, gw > F.gw ? T.footDampK * 1.5 : T.footDampK, dt);
      F.gy = (F.gw - base) / this.rs;
      F.nx = damp(F.nx, F.tnx, 12, dt); F.ny = damp(F.ny, F.tny, 12, dt); F.nz = damp(F.nz, F.tnz, 12, dt);
      if (yfix) { qaxis(_q, 0, 0, 1, 0, yfix); qmul(f, 3, _q, 0, f, 3); qrot(_v2, 0, f, 3, 0, ballY, ballZ); }
      this.toModel(wx, base, wz, _v);
      f[0] = _v[0] - _v2[0]; f[2] = _v[2] - _v2[2]; f[1] += F.gy + lift;
      if (F.gy < 0 && (still || plant > 0.5)) drop = Math.min(drop, F.gy * (still ? 1 : 0.6));
    }
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[2 + i], f = _feet[i], F = this.feet[i];
      if ((P.c[CH.plantL + i] < 0.5 && !still) || (F.gy === 0 && Math.abs(F.ox) + Math.abs(F.oz) < 0.01)) continue;
      const dx = f[0] - sk.wp[L.u * 3], dz = f[2] - sk.wp[L.u * 3 + 2], dy = sk.wp[L.u * 3 + 1] - f[1], mx = (L.la + L.lb) * 0.995, h2 = dx * dx + dz * dz;
      if (h2 < mx * mx) { const over = dy - Math.sqrt(mx * mx - h2); if (over > 0) drop = Math.min(drop, -Math.min(over, 0.1 * k + Math.max(0, -F.gy))); }
    }
    this.pelvis = this.fresh ? drop : damp(this.pelvis, drop, T.pelvisDampK, dt);
    if (Math.abs(this.pelvis) > 1e-4) { P.p[1] += this.pelvis; sk.fk(P); }
    for (let i = 0; i < 2; i++) {
      const F = this.feet[i], f = _feet[i], L = sk.limbs[2 + i];
      if (F.ny < 0.999) {
        qirot(_v, 0, this.rq, 0, F.nx, F.ny, F.nz);
        const l = Math.hypot(_v[0], _v[1], _v[2]) || 1;
        qfromto(_q, 0, 0, 1, 0, _v[0] / l, _v[1] / l, _v[2] / l); qscale(_q, 0, _q, 0, 0.4 + 0.6 * P.c[CH.plantL + i]); qmul(f, 3, _q, 0, f, 3);
      }
      const e = L.e * 3, d = Math.abs(f[0] - sk.wp[e]) + Math.abs(f[1] - sk.wp[e + 1]) + Math.abs(f[2] - sk.wp[e + 2]);
      sk.setWorld(P, L.e, f, 3);
      if (d > 1e-4) sk.ikSwing(P, 2 + i, f[0], f[1], f[2]); else sk.fkLimb(P, L);
    }
  },

  // Seated on furniture of fixed height: plant feet that reach the floor, let the rest hang.
  seatFeet(P, dt) {
    const sk = this.sk, W = this.seatW, mode = this.seatMode, k = sk.k;
    this.swingT = (this.swingT || 0) + dt;
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[2 + i], e = L.e * 3, kn = L.l * 3, hp = L.u * 3;
      const x = sk.wp[e], y = sk.wp[e + 1], z = sk.wp[e + 2], want = sk.ankle;
      const kx = sk.wp[kn], ky = sk.wp[kn + 1], kz = sk.wp[kn + 2];
      // how far short of the floor a straight shin would fall
      const short = ky - L.lb - want;
      const dangle = mode === 'dangle' ? 1 : mode === 'plant' ? 0 : sstep(T.seatReachM * 0.5 * k, T.seatReachM * 1.5 * k, short);
      let tx = x, ty = Math.max(want, Math.min(y, want + 0.02)), tz = z;
      if (dangle > 0) {
        // shin hangs under the knee, a little forward, swinging in bouts
        let fx = kx - sk.wp[hp], fz = kz - sk.wp[hp + 2]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
        const t = this.swingT, bout = this.vary ? sstep(-0.2, 0.5, noise(t * 0.18, this.swingSeed ??= this.rand() * 50)) : 1;
        const a = 0.12 + T.dangleSwingRad * this.swing * bout * Math.sin(t * T.dangleHz * 6.2832 + i * 2.6 + (this.swingSeed || 0));
        const ca = Math.cos(a) * L.lb, sa = Math.sin(a) * L.lb;
        tx = lerp(tx, kx + fx * sa, dangle); ty = lerp(ty, Math.max(want, ky - ca), dangle); tz = lerp(tz, kz + fz * sa, dangle);
      }
      sk.ikSwing(P, 2 + i, lerp(x, tx, W), lerp(y, ty, W), lerp(z, tz, W));
      if (dangle > 0.01) {
        // toes drop with the hanging shin
        qaxis(_q, 0, 1, 0, 0, 0.45 * dangle * W); qmul(P.q, L.e * 4, P.q, L.e * 4, _q, 0); sk.fkLimb(P, L);
      }
      this.state.dangling = dangle > 0.5;
    }
  },

  // ------------------------------------------------------------ hands
  reachPoint(R, out) {
    const t = R.target, f = t && t.on ? figureOf(t.on) : null;
    R.hasN = false;
    if (f?.anim) {
      const o = f.anim; o.body.update();
      this.toWorld(0, 1.3 * this.sk.scale, 0, _v3); o.toModel(_v3[0], _v3[1], _v3[2], _v3);
      o.body.spot(t.part, _v2, _n, _v3);
      const g = t.gap || 0;
      o.toWorld(_v2[0] + _n[0] * g, _v2[1] + _n[1] * g, _v2[2] + _n[2] * g, out);
      if (R.n) { qrot(R.n, 0, o.rq, 0, _n[0], _n[1], _n[2]); R.hasN = true; }
      return out;
    }
    if (R.o?.normal && R.n) { targetPos(R.o.normal, R.n); R.hasN = true; }
    return targetPos(f || t, out, t?.part || 'chest');
  },

  handSolve(dt, P) {
    const sk = this.sk, k = sk.scale;
    // keep hands out of this body's own torso and thighs
    if (this.lod === 0 && T.contact && (this.body.given || this.o.clear) && !this.cur?.m.tags?.includes('noclear')) {
      this.body.update();
      for (let i = 0; i < 2; i++) {
        const L = sk.limbs[i], e = L.e * 3;
        sk.point(_v, 0, L.e, L.s * sk.palm * 0.6, 0, 0); _v2[0] = _v[0]; _v2[1] = _v[1]; _v2[2] = _v[2];
        const set = (this._clear ||= [...this.body.torso.filter(c => this.body.caps[c].b < 4), ...this.body.legs]);
        if (this.body.push(_v2, 0, 0.015 * k, set) > 0.002) sk.ikSwing(P, i, sk.wp[e] + _v2[0] - _v[0], sk.wp[e + 1] + _v2[1] - _v[1], sk.wp[e + 2] + _v2[2] - _v[2]);
      }
    }
    for (let i = 0; i < 4; i++) {
      const R = this.reaches[i]; if (!R) continue;
      R.t += dt;
      const p = R.goal > 0 ? this.reachPoint(R, _w) : null;
      if (p) { R.p[0] = p[0]; R.p[1] = p[1]; R.p[2] = p[2]; R.ok = true; } else if (R.goal > 0 && !R.ok) { this.reaches[i] = null; R.res(false); continue; }
      const r = R.fade > 0 && !this.fresh ? dt / R.fade : 1;
      R.w += clamp(R.goal - R.w, -r, r);
      if (R.goal > 0 && R.w >= R.goal - 1e-4 && !R.touched) { R.touched = true; R.at = R.t; R.o.onTouch?.(R); this.emit('touch', { side: R.side }); if (!R.touch) R.res(true); }
      if (R.touch && R.touched && R.goal > 0 && R.t - R.at >= R.holdFor) R.goal = 0;
      if (R.w <= 0 && R.goal <= 0) { this.reaches[i] = null; R.res(R.touched); continue; }
      const W = smooth(R.w); if (W <= 0) continue;
      this.toModel(R.p[0], R.p[1], R.p[2], _v);
      const L = sk.limbs[i], e = L.e * 3, u = L.u * 3;
      if (i >= 2) { sk.ikSwing(P, i, lerp(sk.wp[e], _v[0], W), lerp(sk.wp[e + 1], _v[1], W), lerp(sk.wp[e + 2], _v[2], W)); continue; }
      if (R.o.point) { this.pointArm(P, i, _v, W); setHand(P.c, i, R.o.hand || 'point', W); continue; }
      // lean in when the target is beyond reach
      let far = Math.hypot(_v[0] - sk.wp[u], _v[1] - sk.wp[u + 1], _v[2] - sk.wp[u + 2]) - sk.armLen * 0.95;
      if (far > 0 && R.o.lean !== false) {
        const bend = Math.min(T.reachLeanMaxRad, far * 1.4) * W, hx = _v[0] - sk.wp[6], hz = _v[2] - sk.wp[8], hl = Math.hypot(hx, hz) || 1;
        const tw = clamp(wrap(Math.atan2(hx, hz) - qyaw(sk.wq, 12)), -0.6, 0.6) * 0.4 * W;
        for (let b = 1; b <= 3; b++) turnW(sk, P, b, (hz / hl) * bend / 3, tw / 3, (-hx / hl) * bend / 3);
      }
      let dx = _v[0] - sk.wp[u], dy = _v[1] - sk.wp[u + 1], dz = _v[2] - sk.wp[u + 2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      // hand orientation: palm against the surface, or fingers leading
      let oriented = false;
      if (R.hasN) {
        qirot(_n, 0, this.rq, 0, R.n[0], R.n[1], R.n[2]);
        // fingers continue the arm's direction, flattened onto the surface; prefer upward on walls
        let fx = dx, fy = dy + 0.6 * (1 - Math.abs(_n[1])), fz = dz; const d = fx * _n[0] + fy * _n[1] + fz * _n[2];
        fx -= _n[0] * d; fy -= _n[1] * d; fz -= _n[2] * d;
        qalign(_q2, 0, L.s, 0, 0, 0, -1, 0, fx, fy, fz, -_n[0], -_n[1], -_n[2]);
        qrot(_v2, 0, _q2, 0, L.s * sk.palm * 0.7, -0.02 * k, 0); oriented = true;
      } else if (R.o.rot) { _q3.set(R.o.rot); qinvmul(_q2, 0, this.rq, 0, _q3, 0); qrot(_v2, 0, _q2, 0, L.s * sk.palm * 0.8, -0.03 * k, 0); oriented = true; }
      else { const back = R.o.wrist ? 0 : sk.palm * 0.8; _v2[0] = dx * back; _v2[1] = dy * back; _v2[2] = dz * back; }
      const tx = lerp(sk.wp[e], _v[0] - _v2[0], W), ty = lerp(sk.wp[e + 1], _v[1] - _v2[1], W), tz = lerp(sk.wp[e + 2], _v[2] - _v2[2], W);
      if (R.o.pole) { _v3[0] = R.o.pole[0]; _v3[1] = R.o.pole[1]; _v3[2] = R.o.pole[2]; } else qrot(_v3, 0, sk.wq, 12, 0.6 * L.s, -1, -0.3);
      const mx = sk.wp[L.l * 3] - sk.wp[u], my = sk.wp[L.l * 3 + 1] - sk.wp[u + 1], mz = sk.wp[L.l * 3 + 2] - sk.wp[u + 2], c = 3 * (1 - W);
      sk.ik(P, i, tx, ty, tz, mx * c + _v3[0], my * c + _v3[1], mz * c + _v3[2], false, 1, 0.03);
      if (oriented) { qnlerp(_q3, 0, sk.wq, L.e * 4, _q2, 0, W); this.setHandWorld(P, i, _q3); }
      setHand(P.c, i, R.o.hand || (R.hasN ? 'flat' : 'open'), W * (R.o.hand || R.hasN ? 1 : 0.5));
    }
    this.bladeSolve(dt, P);
    this.supportHand(P);
  },

  // Set a hand's model rotation, giving half the roll to the forearm.
  setHandWorld(P, i, q) {
    const sk = this.sk, L = sk.limbs[i];
    qinvmul(_hq, 0, sk.wq, L.l * 4, q, 0);
    const tw = qtwist(_hq, 0, 1, 0, 0) * 0.5;
    qcopy(_hq2, 0, q, 0);
    qaxis(_hq, 0, 1, 0, 0, tw); qmul(P.q, L.l * 4, P.q, L.l * 4, _hq, 0); sk.fk(P, L.l, L.l + 1);
    sk.setWorld(P, L.e, _hq2, 0);
  },

  pointArm(P, i, t, W) {
    const sk = this.sk, L = sk.limbs[i], u = L.u * 3, e = L.e * 3;
    let dx = t[0] - sk.wp[u], dy = t[1] - sk.wp[u + 1], dz = t[2] - sk.wp[u + 2]; const l = Math.hypot(dx, dy, dz) || 1;
    // keep some bend in the elbow when pointing at someone close
    const r = Math.min(sk.armLen * 0.93, Math.max(sk.armLen * 0.6, l * 0.5)) / l;
    qrot(_v3, 0, sk.wq, 12, 0.5 * L.s, -1, -0.2);
    sk.ik(P, i, lerp(sk.wp[e], sk.wp[u] + dx * r, W), lerp(sk.wp[e + 1], sk.wp[u + 1] + dy * r, W), lerp(sk.wp[e + 2], sk.wp[u + 2] + dz * r, W), _v3[0], _v3[1], _v3[2], false, 1, 0.03);
  },

  // Model-space frame of a held prop.
  propFrame(H, pos, q) {
    const sk = this.sk, b = H.s ? B.handR : B.handL, f = H.frame;
    sk.point(pos, 0, b, f.at[0], f.at[1], f.at[2]); qmul(q, 0, sk.wq, b * 4, f.q, 0);
  },
  // World position of a held prop's tip (or grip).
  tipOf(side = 'R', out = [0, 0, 0]) {
    const H = this.held[side === 'L' ? 0 : 1]; if (!H) return null;
    this.propFrame(H, _pp, _pq); const t = H.tip || [0, 0, 0];
    qrot(_v, 0, _pq, 0, t[0], t[1], t[2]);
    return this.toWorld(_pp[0] + _v[0], _pp[1] + _v[1], _pp[2] + _v[2], out);
  },

  // Points along a held prop's path over the last `span` seconds of the current action, for trails.
  // Fills out with [gripX, gripY, gripZ, tipX, tipY, tipZ] per sample, oldest first. Returns the count.
  trail(side = 'R', n = 8, span = 0.1, out = new Float32Array(n * 6)) {
    const H = this.held[side === 'L' ? 0 : 1]; if (!H) return 0;
    const h = this.main || this.acts.find(a => a.clip.m.hits), t = H.tip || [0, 0, 0];
    const sk = this.sk, P = this.t4;
    for (let i = 0; i < n; i++) {
      if (h && n > 1 && i < n - 1) {
        const back = span * (1 - i / (n - 1)) * Math.max(0.1, Math.abs(h.rate()));
        this.sample(h.clip, Math.max(0, h.t - back), P, h.mirror, h.loop); sk.fk(P, 0, 14);
      } else sk.fk(this.out, 0, 14);
      this.propFrame(H, _pp, _pq); qrot(_v, 0, _pq, 0, t[0], t[1], t[2]);
      this.toWorld(_pp[0], _pp[1], _pp[2], out, i * 6); this.toWorld(_pp[0] + _v[0], _pp[1] + _v[1], _pp[2] + _v[2], out, i * 6 + 3);
    }
    return n;
  },

  supportHand(P) {
    for (let s = 0; s < 2; s++) {
      const H = this.held[s]; if (!H?.support) continue;
      const o = 1 - s; if (this.held[o] || this.reaches[o]) continue;
      const w = H.supAlways ? 1 : P.c[CH.grip]; if (w < 0.01) continue;
      const sk = this.sk, L = sk.limbs[o], e = L.e * 3, F = H.supFrame;
      this.propFrame(H, _pp, _pq);
      qrot(_v, 0, _pq, 0, H.support[0], H.support[1], H.support[2]);
      qmulinv(_q2, 0, _pq, 0, F.q, 0);                       // hand rotation that matches the prop frame
      qrot(_v2, 0, _q2, 0, F.at[0], F.at[1], F.at[2]);
      sk.ikSwing(P, o, lerp(sk.wp[e], _pp[0] + _v[0] - _v2[0], w), lerp(sk.wp[e + 1], _pp[1] + _v[1] - _v2[1], w), lerp(sk.wp[e + 2], _pp[2] + _v[2] - _v2[2], w));
      qnlerp(_q3, 0, sk.wq, L.e * 4, _q2, 0, w * 0.8); this.setHandWorld(P, o, _q3);
      setHand(P.c, o, 'grip', w);
    }
  },

  gripHands(P) {
    for (let s = 0; s < 2; s++) {
      const H = this.held[s]; if (H) setHand(P.c, s, H.hand, 1);
      const O = this.handOver[s]; if (O) setHand(P.c, s, O.pose, O.w);
    }
    if (this.posed) this.supportHand(P);
  },
};
const _hq = new Float64Array(4), _hq2 = new Float64Array(4), _pp = new Float64Array(3), _pq = new Float64Array(4), _r0 = [0, 0, 0, 0], _r1 = [0, 0, 0, 0];
