// Feet that stay where they land, and the body's part in starting, stopping and turning.
import { clamp, lerp, damp, smooth, angle } from '../core/math.js';
import { C, G, LEG0, LEGN, ARM0, ARMN } from './body.js';
import { frac } from './pose.js';
import { clip, at, frameBuf, M, MA0, MAN } from './motion.js';
import { ANIM as T } from './tuning.js';

// A damped spring.
class Spring {
  constructor() { this.x = 0; this.v = 0; }
  step(goal, hz, zeta, dt) {
    const w = hz * 6.2832, n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((goal - this.x) * w * w - 2 * zeta * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  // Kick so the spring peaks near `amp`.
  kick(amp, hz) { this.v += amp * hz * 6.2832 * 1.9; }
  reset() { this.x = this.v = 0; }
}
export { Spring };

const foot = () => ({ x: 0, z: 0, yaw: 0, lock: false, t: -1, dur: 0.25, fx: 0, fz: 0, fyaw: 0, fy: 0, lift: 0, ox: 0, oz: 0, oyaw: 0, y: 0 });
const buf = frameBuf(), ref = frameBuf();

export class Steps {
  constructor(B, st) {
    this.B = B; this.st = st; this.f = [foot(), foot()];
    this.pitch = new Spring(); this.dip = new Spring(); this.roll = new Spring(); this.arms = new Spring(); this.head = new Spring();
    this.k = Math.sqrt(clamp(Math.max(B.leg, B.H * 0.4) / 0.85, 0.1, 10));
    this.reset();
  }
  reset() {
    this.on = false; this.was = false; this.peak = 0; this.ev = null; this.evT = 0; this.evW = 0; this.lag = 0; this.since = 9; this.last = 0; this.settle = 0; this.shift = 0; this.pivot = 0;
    for (const s of [this.pitch, this.dip, this.roll, this.arms, this.head]) s.reset();
    for (const f of this.f) { f.lock = false; f.t = -1; f.ox = f.oz = f.oyaw = 0; }
  }

  // ------------------------------------------------------------ transitions
  // Called before the gait advances. Returns nothing; may set the gait phase.
  sense(dt, L, a, gait, want, fresh) {
    const B = this.B, sc = L.sc || 1, n = Math.max((a.speed || 0) / sc, 0) / B.leg, heavy = clamp(this.st.weight, 0.5, 2);
    const hz = (this.hz = T.settleHz / Math.sqrt(this.k * heavy));
    this.since += dt; this.pivot -= dt;
    // React to the stated speed at once; the smoothed one lags.
    const go = want && (n > T.moveStartFrac || (a.speed || 0) < 0.05);
    if (fresh) { this.was = !!go; this.peak = n; this.since = 9; return go; }
    if (go && !this.was) {
      // Lead with the foot that is further back.
      const f0 = this.f[0], f1 = this.f[1];
      let lead = this.last ^ 1;
      if (this.on) { const d = (f0.mx - f1.mx) * L.dx + (f0.mz - f1.mz) * L.dz; if (Math.abs(d) > B.leg * 0.08) lead = d < 0 ? 0 : 1; }
      this.last = lead;
      gait.ph = frac((lead ? 0.5 : 0) + 0.62);
      this.since = 0; this.peak = n; this.settle = 0; this.pending = true;
    } else if (!go && this.was) {
      const k = clamp(this.peak / 6, 0.25, 1.3);
      if (this.since > 0.25) {
        this.fire(this.peak > 3.2 ? 'stop_run' : 'stop_walk', k);
        this.pitch.kick(-T.stopLean * k, hz); this.dip.kick(T.stopDip * k * Math.sqrt(heavy), hz * 1.2); this.arms.kick(k * 0.5, hz * 0.8);
      }
      this.settle = 1.2; this.since = 0; this.peak = 0; this.pending = false;
    } else if (go) {
      this.peak = Math.max(n, damp(this.peak, n, 2.5, dt));
      // A hard reversal while moving.
      if (Math.abs(L.dyaw || 0) / Math.max(dt, 1e-3) > T.pivotRadps && this.peak > 2.5 && this.pivot <= 0 && this.since > 0.2) {
        this.pivot = 0.6; this.fire('pivot', 1, L.dyaw < 0); this.dip.kick(T.stopDip, hz * 1.2); this.pitch.kick(-T.stopLean * 0.6, hz);
        for (const f of this.f) if (f.lock) this.release(f);
      }
    }
    if (this.pending && (this.since > 0.05 || a.trip)) {
      this.pending = false;
      const goal = (a.trip?.speed || 0) / sc / B.leg || n * 1.6;
      this.fire(goal > 3.2 ? 'go_run' : 'go_walk', clamp(goal / 5, 0.4, 1.1));
      this.pitch.kick(T.startLean * clamp(goal / 5, 0.4, 1.2), hz);
    }
    this.was = !!go;
    // The hips trail a sudden turn; head and chest arrive first.
    if (!go || this.since < 0.3) this.lag = clamp(this.lag - (L.dyaw || 0) * T.turnLagShare, -T.turnLagMaxRad, T.turnLagMaxRad);
    this.lag = damp(this.lag, 0, T.turnLagRate / Math.sqrt(this.k), dt);
    this.pitch.step(0, hz, 0.5, dt); this.dip.step(0, hz * 1.2, 0.55, dt); this.arms.step(0, hz * 0.8, 0.4, dt); this.head.step(this.pitch.x, hz * 0.9, 0.45, dt);
    if (this.ev) { this.evT += dt * this.evRate; if (this.evT >= this.ev.dur) this.ev = null; }
    return go;
  }
  fire(name, w, mirror = false) {
    const c = clip(name); if (!c) return;
    this.ev = c; this.evT = 0; this.evW = w; this.evM = mirror ? -1 : 1;
    this.evRate = c.dur / ((c.play || 0.6) * Math.sqrt(this.k));
  }
  // Lay the transition over the pose.
  overlay(v, w, arms = true) {
    if (w <= 0.01) return;
    const L = this.B.leg, A = this.B.arm;
    const p = clamp(this.pitch.x, -0.4, 0.4) * w, d = clamp(this.dip.x, -0.1, 0.3) * w;
    v[C.bend] += p; v[C.hy] -= Math.max(-0.03, d) * L; v[C.nod] += (this.head.x - this.pitch.x) * 0.8 * w;
    v[C.hipTwist] += this.lag * w; v[C.twist] += this.lag * 0.45 * w; v[C.turn] -= this.lag * 0.25 * w;
    if (arms) for (let k = 0; k < 2; k++) { const o = ARM0 + k * ARMN; v[o + 2] += clamp(this.arms.x, -0.5, 0.5) * 0.5 * A * w; v[o + 1] += Math.max(0, this.arms.x) * 0.2 * A * w; v[o] += (k ? -1 : 1) * Math.abs(d) * 0.6 * A; }
    const c = this.ev; if (!c) return;
    const u = this.evT / c.dur, e = smooth(u / 0.2) * (1 - smooth((u - 0.55) / 0.45)) * this.evW * w * T.transitionAmt, m = this.evM;
    at(c, this.evT, buf); at(c, c.ref ? c.dur : 0, ref);
    const D = i => (buf[i] - ref[i]) * e;
    v[C.hy] += clamp(D(M.hy), -0.25, 0.1) * L; v[C.hx] += clamp(D(M.hx), -0.15, 0.15) * L * m;
    v[C.bend] += clamp(D(M.bend) + D(M.pitch), -0.3, 0.3); v[C.twist] += clamp(D(M.twist), -0.5, 0.5) * m; v[C.lean] += clamp(D(M.lean), -0.3, 0.3) * m;
    v[C.nod] += clamp(D(M.nod), -0.3, 0.3) * 0.6; v[C.turn] += clamp(D(M.turn), -0.8, 0.8) * m * 0.7;
    if (arms) for (let k = 0; k < 2; k++) {
      const o = ARM0 + k * ARMN, s = MA0 + (m < 0 ? 1 - k : k) * MAN;
      v[o] += clamp(D(s), -0.3, 0.3) * A * m * 0.4; v[o + 1] += clamp(D(s + 1), -0.3, 0.3) * A * 0.4; v[o + 2] += clamp(D(s + 2), -0.4, 0.4) * A * 0.4;
    }
  }

  // ------------------------------------------------------------ feet
  release(f) { if (f.lock || f.t >= 0) { f.ox = f.cx; f.oz = f.cz; f.oyaw = f.cyaw; f.oy = f.cy; } f.lock = false; f.t = -1; f.rel = 1; }

  // v: final pose. mode: 'walk' (gait decides contact), 'stand' (feet hold and step home), or null.
  plant(dt, v, root, yaw, sc, gait, mode, fresh) {
    const B = this.B, L = B.leg;
    if (!mode || !T.on.steps) { if (this.on) for (const f of this.f) { f.lock = false; f.t = -1; f.rel = 0; } this.on = false; this.mode = null; return; }
    const c = Math.cos(yaw), s = Math.sin(yaw), rx = root.x, rz = root.z;
    const wx = (x, z) => rx + (x * c + z * s) * sc, wz = (x, z) => rz + (-x * s + z * c) * sc;
    const lx = (x, z) => ((x - rx) * c - (z - rz) * s) / sc, lz = (x, z) => ((x - rx) * s + (z - rz) * c) / sc;
    const first = fresh || !this.on; this.on = true;
    const prev = this.mode; this.mode = mode;
    this.settle -= dt;
    let busy = this.f[0].t >= 0 || this.f[1].t >= 0, pick = -1;
    const err = [0, 0];
    for (let k = 0; k < 2; k++) {
      const f = this.f[k], o = LEG0 + k * LEGN, x = v[o], y = v[o + 1], z = v[o + 2], fy = v[o + G.yaw];
      f.tx = x; f.ty = y; f.tz = z; f.tyaw = fy;
      if (first) { f.x = wx(x, z); f.z = wz(x, z); f.yaw = yaw + fy; f.lock = mode === 'stand'; f.t = -1; f.rel = 0; f.mx = x; f.mz = z; f.my = y; f.myaw = fy; f.cx = f.cz = f.cyaw = f.cy = 0; }
      if (mode === 'stand') {
        if (prev === 'walk' && !first) {
          // Come to rest from wherever the stride left each foot.
          f.x = wx(f.mx, f.mz); f.z = wz(f.mx, f.mz); f.yaw = yaw + f.myaw; f.rel = 0; f.t = -1; f.lock = true; f.air = f.my - B.ankle.y;
        }
        const ex = lx(f.x, f.z) - x, ez = lz(f.x, f.z) - z, ey = Math.abs(angle(f.yaw - yaw - fy));
        err[k] = Math.hypot(ex, ez) / L + ey * 0.25 + (f.air > L * 0.06 ? 1 : 0);
        if (Math.hypot(ex, ez) > L * 1.6) { f.x = wx(x, z); f.z = wz(x, z); f.yaw = yaw + fy; f.t = -1; f.lock = true; f.air = 0; err[k] = 0; }
      }
    }
    if (mode === 'stand' && !busy) {
      const lim = this.settle > 0 ? T.stepSettleFrac : T.stepAfterFrac;
      const k = err[0] >= err[1] ? 0 : 1;
      if (err[k] > lim && this.f[k].lock) pick = k;
    }
    let shift = 0;
    for (let k = 0; k < 2; k++) {
      const f = this.f[k], o = LEG0 + k * LEGN, x = f.tx, y = f.ty, z = f.tz, fy = f.tyaw;
      let ox = x, oy = y, oz = z, oyaw = fy;
      if (mode === 'walk') {
        const q = frac(gait.ph - k * 0.5), down = q < gait.duty * 0.92 && q > 0.01;
        if (prev === 'stand' && !first) { f.cx = f.mx - x; f.cz = f.mz - z; f.cy = f.my - y; f.cyaw = angle(f.myaw - fy); this.release(f); f.held = down; }
        if (down && !f.lock && !f.held) {
          const r = f.rel || 0; f.x = wx(x + f.ox * r, z + f.oz * r); f.z = wz(x + f.ox * r, z + f.oz * r); f.yaw = yaw + fy; f.lock = true; f.held = true; f.rel = 0;
        }
        if (!down) { f.held = false; if (f.lock) this.release(f); }
        if (f.lock) {
          let ex = lx(f.x, f.z) - x, ez = lz(f.x, f.z) - z; const e = Math.hypot(ex, ez), max = L * T.lockSlipFrac * clamp(this.since / 0.6, 0.3, 1);
          if (e > max) { ex *= max / e; ez *= max / e; f.x = wx(x + ex, z + ez); f.z = wz(x + ex, z + ez); }
          ox = x + ex; oz = z + ez; oyaw = fy + clamp(angle(f.yaw - yaw - fy), -0.5, 0.5);
        }
      } else {
        f.held = false;
        if (k === pick) {
          f.lock = false; f.t = 0; f.fx = lx(f.x, f.z); f.fz = lz(f.x, f.z); f.fyaw = angle(f.yaw - yaw); f.fy = f.air || 0;
          const d = Math.min(1, err[k]);
          f.dur = lerp(T.stepSec[0], T.stepSec[1], d) * Math.sqrt(this.k) * (this.settle > 0 ? 0.85 : 1); f.lift = L * lerp(0.05, T.stepLiftFrac, d); f.air = 0;
          f.wx = f.x; f.wz = f.z; f.wyaw = f.yaw; this.last = k;
        }
        if (f.t >= 0) {
          f.t = Math.min(1, f.t + dt / f.dur);
          const e = smooth(f.t), sx = lx(f.wx, f.wz), sz = lz(f.wx, f.wz);
          ox = lerp(sx, x, e); oz = lerp(sz, z, e); oy = y + Math.sin(Math.PI * f.t) * f.lift * (f.fy > f.lift ? 0.3 : 1) + f.fy * (1 - f.t) ** 2;
          oyaw = fy + angle(f.wyaw - yaw - fy) * (1 - e);
          v[o + G.pitch] = v[o + G.pitch] * e + Math.sin(Math.PI * 2 * f.t) * 0.25; v[o + G.air] = 1;
          shift = (k ? 1 : -1) * Math.sin(Math.PI * f.t);
          if (f.t >= 1) { f.t = -1; f.lock = true; f.x = wx(x, z); f.z = wz(x, z); f.yaw = yaw + fy; }
        } else { ox = lx(f.x, f.z); oz = lz(f.x, f.z); oyaw = fy + angle(f.yaw - yaw - fy); if (this.settle > 0) { f.air = Math.max(0, (f.air || 0) - dt * L * 3); oy = Math.min(y, B.ankle.y + L * 0.04) + f.air; v[o + G.pitch] *= 0.3; v[o + G.air] = 0; } }
      }
      if (f.rel > 0) {
        f.rel = Math.max(0, f.rel - dt / T.releaseSec); const r = smooth(f.rel);
        ox += f.ox * r; oz += f.oz * r; oy += (f.oy || 0) * r; oyaw += f.oyaw * r;
      } else if (!f.lock) { f.ox = f.oz = f.oyaw = f.oy = 0; }
      if (f.lock) { f.cx = ox - x; f.cz = oz - z; f.cy = oy - y; f.cyaw = angle(oyaw - fy); }
      f.mx = ox; f.my = oy; f.mz = oz; f.myaw = oyaw;
      v[o] = ox; v[o + 1] = oy; v[o + 2] = oz; v[o + G.yaw] = oyaw;
      if (mode === 'stand') { const tw = angle(oyaw - fy) * 0.6, cc = Math.cos(tw), ss = Math.sin(tw), kx = v[o + G.kx], kz = v[o + G.kz]; v[o + G.kx] = kx * cc + kz * ss; v[o + G.kz] = -kx * ss + kz * cc; }
    }
    this.shift = damp(this.shift, shift, 14, dt);
    v[C.hx] += this.shift * L * 0.035; v[C.hipTilt] -= this.shift * 0.03;
  }
}
