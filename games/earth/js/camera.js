// One camera rig from orbit to eye height. The rig orbits a focus point on
// the surface; range is handled in log space so every altitude feels alike.
import { T } from './tuning.js';
import { DEG, R_MEAN, clamp, lerp, smooth, damp, wrapAngle, add, sub, scale, madd, dot, cross, len, norm, mix3,
  slerp, rotate, angleBetween, tangent, surface, geodetic, headingDir, headingOf, travel, groundDist, rayEllipsoid } from './geo.js';
import { zoomPath, flightEase, smootherstep } from './flight.js';

export const LOG_MIN = Math.log(T.minRangeM), LOG_MAX = Math.log(T.maxRangeM);

// Tilt (radians from straight down) the rig prefers at a given log range.
export function autoTilt(logR) {
  const t = clamp((Math.log(T.tiltStartM) - logR) / (Math.log(T.tiltStartM) - Math.log(T.tiltEndM)), 0, 1);
  // ease in early so the horizon arrives while the curve of the Earth still shows
  const e = 1 - Math.pow(1 - t, 1.7);
  const s = t * t * (3 - 2 * t);
  return T.tiltMaxDeg * DEG * (0.55 * e + 0.45 * s);
}

// Exact critically damped spring. Returns [x, v].
export function spring(x, v, target, omega, dt) {
  const d = x - target, e = Math.exp(-omega * dt), c = v + omega * d;
  return [target + (d + c * dt) * e, (v - omega * c * dt) * e];
}

// Camera pose for a rig state.
export function pose(n, g, range, f, tilt, look = 0) {
  const focus = surface(n, g);
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const back = [n[0] * ct - f[0] * st, n[1] * ct - f[1] * st, n[2] * ct - f[2] * st];
  const pos = madd(focus, back, range);
  const right = norm(cross(f, n));
  const a = tilt + look, ca = Math.cos(a), sa = Math.sin(a);
  const fwd = [-n[0] * ca + f[0] * sa, -n[1] * ca + f[1] * sa, -n[2] * ca + f[2] * sa];
  return { pos, fwd, right, up: cross(right, fwd), focus };
}

export function rayFrom(cam, sx, sy, aspect) {
  // sx, sy in [-1, 1], y up
  const t = Math.tan(cam.fov / 2);
  const x = (sx - (cam.shiftX || 0)) * t * aspect, y = (sy - (cam.shiftY || 0)) * t;
  return norm([cam.fwd[0] + cam.right[0] * x + cam.up[0] * y, cam.fwd[1] + cam.right[1] * x + cam.up[1] * y, cam.fwd[2] + cam.right[2] * x + cam.up[2] * y]);
}
// Project a world point. Returns {x, y, d} in NDC, or null when behind.
export function project(cam, p, aspect) {
  const v = sub(p, cam.pos), d = dot(v, cam.fwd);
  if (d <= 1e-6) return null;
  const t = Math.tan(cam.fov / 2) * d;
  return { x: dot(v, cam.right) / (t * aspect) + (cam.shiftX || 0), y: dot(v, cam.up) / t + (cam.shiftY || 0), d };
}

export class Rig {
  constructor(heightAt = () => 0) {
    this.heightAt = heightAt;
    this.n = [1, 0, 0];
    this.f = [0, 1, 0];
    this.g = 0;
    this.logR = this.logT = Math.log(T.homeRangeM);
    this.vR = 0;
    this.tiltOff = 0; // user offset from auto tilt, radians; beyond the limit it becomes look-up
    this.tiltOffT = 0;
    this.vel = [0, 0]; // pan velocity in ranges/s (right, forward)
    this.turnV = 0; this.pitchV = 0; this.zoomV = 0;
    this.drift = [0, 0, 0]; // inertial angular velocity vector (rad/s * axis)
    this.lift = 0;
    this.anchor = null;
    this.flight = null;
    this.fov = T.fovDeg * DEG;
    this.kick = 0; this.bank = 0; this.trauma = 0; this.time = 0;
    this.comfort = { motion: 1, shake: 1 };
    this.autoTiltOn = T.autoTiltOn;
    this.fixedTilt = 0;
    this.aspect = 16 / 9;
    this.shiftX = 0; this.shiftY = 0;
    this.minLog = LOG_MIN; this.maxLog = LOG_MAX;
    this.cam = null;
    this.speed = 0; // metres per second
    this.compose(0);
  }
  get range() { return Math.exp(this.logR); }
  get heading() { return headingOf(this.n, this.f); }
  baseTilt(logR = this.logR) { return this.autoTiltOn ? autoTilt(logR) : this.fixedTilt; }
  // How much look-up past the tilt limit is allowed here.
  lookRoom(logR = this.logR) { return T.lookUpDeg * DEG * (1 - smooth(Math.log(3000), Math.log(40000), logR)); }
  tiltLimit(logR = this.logR) { return lerp(T.tiltLimitDeg, 70, smooth(Math.log(200000), Math.log(6e6), logR)) * DEG; }
  split(logR = this.logR, off = this.tiltOff) {
    const raw = Math.max(0, this.baseTilt(logR) + off), lim = this.tiltLimit(logR);
    return raw <= lim ? [raw, 0] : [lim, Math.min(raw - lim, this.lookRoom(logR))];
  }
  get tilt() { return this.split()[0]; }

  groundAt(n, range = this.range) {
    const h = this.terrainAt(n, range), P = this.pin;
    if (!P) return h;
    // A framed landmark holds its own focus height until you wander off.
    const w = 1 - smooth(P.r * 0.5, P.r * 1.5, groundDist(n, P.n));
    return w > 0 ? lerp(h, P.g, w * (1 - smooth(P.r * 6, P.r * 20, range))) : h;
  }
  terrainAt(n, range = this.range) {
    // Average over a footprint that grows with range, so panning high above
    // mountains does not bob. Close in it is the exact surface.
    const h0 = this.heightAt(n);
    const rad = range * 0.12;
    if (rad < 30) return h0;
    const e = tangent(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n), s = cross(n, e);
    let sum = h0 * 2;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sum += this.heightAt(travel(n, a ? e : s, (a || b) * rad));
    return lerp(h0, sum / 6, smooth(30, 400, rad));
  }

  set({ n, range, heading, f, tilt, g, focus }) {
    if (n) this.pin = focus !== undefined ? { n: norm(n), g: focus, r: range ?? this.range } : null;
    if (n) { const h = this.heading; this.n = norm(n); this.f = headingDir(this.n, h); }
    if (f) this.f = tangent(f, this.n);
    if (heading !== undefined) this.f = headingDir(this.n, heading);
    if (range !== undefined) { this.logR = this.logT = clamp(Math.log(range), LOG_MIN, LOG_MAX); this.vR = 0; }
    if (tilt !== undefined) this.tiltOff = this.tiltOffT = tilt - this.baseTilt();
    this.g = g ?? this.groundAt(this.n);
    this.lift = 0; this.stop();
    this.compose(0, true);
  }
  stop() { this.vel = [0, 0]; this.drift = [0, 0, 0]; this.turnV = this.pitchV = this.zoomV = 0; this.anchor = null; this.logT = this.logR; this.vR = 0; this.tiltOffT = this.tiltOff; }

  // ---- direct manipulation ----
  moveBy(right, fwd) { // metres
    const d = Math.hypot(right, fwd);
    if (d < 1e-9) return;
    const r = cross(this.f, this.n);
    const dir = norm(add(scale(r, right), scale(this.f, fwd)));
    this.rotateBy(norm(cross(this.n, dir)), d / (R_MEAN + Math.max(this.g, 0)));
  }
  rotateBy(axis, ang) {
    this.n = norm(rotate(this.n, axis, ang));
    this.f = tangent(rotate(this.f, axis, ang), this.n);
  }
  zoomBy(dLog, anchor = null) {
    if (!dLog) return;
    this.cancelFlight();
    const before = this.logT;
    this.logT = clamp(this.logT + clamp(dLog, -T.maxZoomStepLog, T.maxZoomStepLog), this.minLog, this.maxLog);
    // keep the pending glide bounded so frantic scrolling cannot run away
    this.logT = clamp(this.logT, this.logR - 2.2, this.logR + 2.2);
    this.anchor = T.zoomAnchorOn && anchor ? anchor : null;
    return this.logT !== before;
  }
  // Yaw. Close to the ground the view turns about the eye, as in flight.
  turn(ang) {
    const pivot = smooth(Math.log(60000), Math.log(4000), this.logR) * smooth(0.6, 1.1, this.tilt) * (this.orbitLock ? 0 : 1);
    if (pivot > 0) {
      const reach = this.range * Math.sin(this.tilt) * pivot;
      const eye = travel(this.n, this.f, -reach);
      const f2 = tangent(rotate(this.f, this.n, -ang), eye);
      this.n = travel(eye, f2, reach);
      this.f = tangent(f2, this.n);
    } else this.f = tangent(rotate(this.f, this.n, -ang), this.n);
  }
  pitchBy(ang, immediate = false) {
    const base = this.baseTilt();
    const lo = -base, hi = this.tiltLimit() + this.lookRoom() - base;
    this.tiltOffT = clamp(clamp(this.tiltOffT, lo, hi) + ang, lo, hi);
    if (immediate) this.tiltOff = this.tiltOffT;
  }

  // Surface point under a screen position.
  pick(sx, sy) {
    const cam = this.cam, d = rayFrom(cam, sx, sy, this.aspect);
    if (cam.agl > 60000) {
      const t = rayEllipsoid(cam.pos, d, 0);
      return t > 0 ? { n: geodetic(madd(cam.pos, d, t)).n, t } : null;
    }
    // march the height field
    const maxT = Math.min(400000, Math.max(cam.agl * 60, 30000));
    let t = Math.max(0.5, cam.agl * 0.05), prev = 0;
    for (let i = 0; i < 160 && t < maxT; i++) {
      const q = geodetic(madd(cam.pos, d, t)), gap = q.h - this.heightAt(q.n);
      if (gap < 0) {
        let a = prev, b = t;
        for (let k = 0; k < 14; k++) { const m = (a + b) / 2, r = geodetic(madd(cam.pos, d, m)); if (r.h - this.heightAt(r.n) < 0) b = m; else a = m; }
        return { n: geodetic(madd(cam.pos, d, b)).n, t: b };
      }
      prev = t; t += Math.max(gap * 0.6, t * 0.01, 0.3);
    }
    return null;
  }
  grab(sx, sy) {
    const hit = this.pick(sx, sy);
    this.drift = [0, 0, 0];
    const ok = hit && hit.t < this.range * 3;
    this.held = { n: ok ? hit.n : null, h: ok ? geodetic(madd(this.cam.pos, rayFrom(this.cam, sx, sy, this.aspect), hit.t)).h : 0, sx, sy, t: ok ? hit.t : this.range };
    return this.held;
  }
  drag(sx, sy, dt) {
    const H = this.held; if (!H) return;
    const n0 = this.n;
    let done = false;
    if (H.n) {
      const d = rayFrom(this.cam, sx, sy, this.aspect);
      const t = rayEllipsoid(this.cam.pos, d, H.h);
      if (t > 0 && t < this.range * 4) {
        const cur = geodetic(madd(this.cam.pos, d, t)).n;
        const ax = cross(cur, H.n), s = len(ax);
        if (s > 1e-13) this.rotateBy(scale(ax, 1 / s), Math.min(angleBetween(cur, H.n), (this.range / R_MEAN) * 0.5 + 1e-9));
        done = true;
      }
    }
    if (!done) {
      const m = Math.tan(this.cam.fov / 2) * Math.min(H.t, this.range * 2);
      const st = Math.max(0.35, Math.cos(this.tilt));
      this.moveBy(-(sx - H.sx) * m * this.aspect, (-(sy - H.sy) * m) / st);
    }
    H.sx = sx; H.sy = sy;
    const ax = cross(n0, this.n), s = len(ax);
    if (dt > 0) {
      const w = s > 1e-14 ? scale(ax, angleBetween(n0, this.n) / s / Math.max(dt, 1 / 240)) : [0, 0, 0];
      this.drift = mix3(this.drift, w, 0.5);
    }
    this.compose(0);
  }
  release(idleSec = 0) {
    this.held = null;
    if (idleSec > 0.08 || !T.inertiaOn) { this.drift = [0, 0, 0]; return; }
    const w = len(this.drift), max = (T.dragInertiaMax * this.range) / R_MEAN;
    if (w > max) this.drift = scale(this.drift, max / w);
  }

  // ---- guided flight ----
  flyTo(to, opts = {}) {
    const n1 = norm(to.n), r1 = clamp(to.range ?? this.range, T.minRangeM, T.maxRangeM);
    const D = groundDist(this.n, n1);
    let rho = T.flyRho, path = zoomPath(this.range, r1, D, rho);
    // keep the apex of long hops inside a pleasant altitude
    for (let i = 0; i < 8 && D > 1; i++) {
      let apex = 0; for (let k = 1; k < 20; k++) apex = Math.max(apex, path.at(k / 20).w);
      if (apex <= Math.max(T.flyApexM, this.range, r1) * 1.02) break;
      rho *= 0.85; path = zoomPath(this.range, r1, D, rho);
    }
    const dur = opts.sec ?? clamp(path.S * T.flySecPerLog + 1.5, T.flyMinSec, T.flyMaxSec);
    const h0 = this.heading;
    const h1 = to.heading ?? (to.f ? headingOf(n1, to.f) : h0);
    const off1 = to.tilt !== undefined ? to.tilt - this.baseTilt(Math.log(r1)) : 0;
    this.stop(); this.held = null;
    if (to.focus !== undefined) {
      // carry the present height across so nothing jumps
      const g0 = this.g; this.pin = { n: n1, g: to.focus, r: r1 }; this.g = g0;
    }
    this.flight = { n0: this.n, n1, D, path, dur, t: 0, h0, dh: wrapAngle(h1 - h0), off0: this.tiltOff, off1, done: opts.done, cancel: opts.cancel, ramp: opts.ramp ?? 0.25, swing: opts.swing || 0 };
    return this.flight;
  }
  cancelFlight() {
    if (!this.flight) return false;
    const fl = this.flight; this.flight = null;
    // hand back control with a little of the flight's momentum
    this.logT = clamp(this.logR + this.vR * T.flyCancelGlideSec * 0.5, this.minLog, this.maxLog);
    this.tiltOffT = this.tiltOff;
    fl.cancel?.();
    return true;
  }
  stepFlight(dt) {
    const F = this.flight;
    F.t = Math.min(1, F.t + dt / F.dur);
    const e = flightEase(F.t, F.ramp), p = F.path.at(e);
    const u = F.D > 1e-6 ? p.u / F.D : e;
    this.n = slerp(F.n0, F.n1, u);
    const lr = Math.log(clamp(p.w, T.minRangeM, T.maxRangeM));
    this.vR = dt > 0 ? (lr - this.logR) / dt : 0;
    this.logR = this.logT = lr;
    const k = smootherstep(F.t);
    this.f = headingDir(this.n, F.h0 + F.dh * k + F.swing * Math.sin(Math.PI * k));
    this.tiltOff = this.tiltOffT = lerp(F.off0, F.off1, k);
    if (F.t >= 1) { this.flight = null; this.vR = 0; F.done?.(); }
  }

  // ---- per frame ----
  // input: {x, y, turn, pitch, zoom, boost} each axis in [-1, 1]; zoom > 0 goes out.
  update(dt, inp = {}) {
    this.time += dt;
    const active = inp.x || inp.y || inp.turn || inp.pitch || inp.zoom;
    if (active && this.flight) this.cancelFlight();
    if (this.flight) this.stepFlight(dt);
    else {
      const boost = inp.boost ? T.boostRatio : 1;
      const rate = (cur, tgt) => {
        const rev = cur * tgt < 0;
        const tc = rev ? T.startSec * 0.5 : Math.abs(tgt) > Math.abs(cur) ? T.startSec : T.stopSec;
        return cur + (tgt - cur) * damp(1 / tc, dt);
      };
      let ix = inp.x || 0, iy = inp.y || 0; const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
      const sp = (this.panScale ?? 1) * T.panPerSec * boost;
      this.vel[0] = rate(this.vel[0], ix * sp); this.vel[1] = rate(this.vel[1], iy * sp);
      if (Math.abs(this.vel[0]) + Math.abs(this.vel[1]) > 1e-4) { this.moveBy(this.vel[0] * this.range * dt, this.vel[1] * this.range * dt); if (ix || iy) { this.anchor = null; this.drift = [0, 0, 0]; } }
      this.turnV = rate(this.turnV, (inp.turn || 0) * T.turnDegPerSec * DEG);
      if (Math.abs(this.turnV) > 1e-5) this.turn(this.turnV * dt);
      this.pitchV = rate(this.pitchV, (inp.pitch || 0) * T.pitchDegPerSec * DEG);
      if (Math.abs(this.pitchV) > 1e-5) this.pitchBy(this.pitchV * dt, true);

      if (!this.held) {
        const w = len(this.drift);
        if (w * R_MEAN > this.range * 0.002) {
          const k = Math.exp(-T.dragInertiaPerSec * dt);
          this.rotateBy(scale(this.drift, 1 / w), (w * (1 - k)) / T.dragInertiaPerSec);
          this.drift = scale(this.drift, k);
        } else this.drift = [0, 0, 0];
      }

      this.zoomV = rate(this.zoomV, (inp.zoom || 0) * T.keyZoomPerSec * (inp.boost ? 1.8 : 1));
      if (Math.abs(this.zoomV) > 1e-4) { this.logT = clamp(this.logT + this.zoomV * dt, this.minLog, this.maxLog); if (inp.zoom) this.anchor = inp.anchor || null; }
      this.logT = clamp(this.logT, this.minLog, this.maxLog);
      const prev = this.logR;
      [this.logR, this.vR] = spring(this.logR, this.vR, this.logT, T.zoomGlidePerSec, dt);
      if (Math.abs(this.logR - this.logT) < 1e-5 && Math.abs(this.vR) < 1e-4) { this.logR = this.logT; this.vR = 0; }
      const dl = this.logR - prev;
      if (this.anchor && dl !== 0) {
        // Keep the anchor under the cursor: scale the focus offset with range.
        const s = Math.exp(dl), D = groundDist(this.n, this.anchor);
        if (D > 1e-6) {
          const dir = tangent(sub(this.anchor, this.n), this.n);
          let mv = D * (1 - s);
          if (mv < 0) mv = Math.max(mv, -this.range * 0.5) * (1 - smooth(Math.log(2e6), Math.log(1.2e7), this.logR));
          if (len(dir) > 0.5) this.rotateBy(norm(cross(this.n, dir)), mv / R_MEAN);
        }
      }
      if (dl > 0 && this.autoTiltOn) {
        // climbing back to orbit relaxes manual tilt
        const relax = smooth(Math.log(3e5), Math.log(8e6), this.logR);
        const k = Math.exp(-dl * 1.5 * relax);
        this.tiltOff *= k; this.tiltOffT *= k;
      }
      this.tiltOff += (this.tiltOffT - this.tiltOff) * damp(T.tiltGlidePerSec * 2, dt);
      // High above the planet, north drifts back to the top.
      if (this.autoTiltOn && !this.orbitLock && T.northUpOn) {
        const w = smooth(Math.log(4e6), Math.log(1.2e7), this.logR) * (1 - smooth(1.2, 1.45, Math.abs(Math.asin(clamp(this.n[1], -1, 1)))));
        if (w > 0 && dl > 0 && !inp.turn) { const h = this.heading; if (Math.abs(h) > 1e-4) this.f = headingDir(this.n, h * Math.exp(-dl * 3 * w)); }
      }
    }
    this.compose(dt, false, inp);
    return this.cam;
  }

  compose(dt, snap = false, inp = {}) {
    const range = this.range;
    const target = this.gOverride ?? this.groundAt(this.n, range);
    if (snap) this.g = target;
    else if (dt > 0) {
      // Far away the exact ground height is invisible; track it loosely.
      const k = target > this.g ? T.groundRisePerSec : T.groundFollowPerSec;
      this.g += (target - this.g) * damp(k * (this.gRate ?? 1), dt);
    }
    let [tilt, look] = this.split();
    let P = pose(this.n, this.g, range, this.f, tilt, look);

    // Terrain avoidance.
    let need = 0;
    if (range < 80000) {
      const clear = Math.max(T.eyeHeightM, Math.min(T.clearanceM + range * 0.02, 60));
      const q = geodetic(P.pos);
      need = Math.max(0, this.heightAt(q.n) + clear - q.h);
      // keep the sight line mostly clear of ridges between eye and focus
      for (const s of [0.25, 0.5, 0.75]) {
        const m = geodetic(mix3(P.pos, P.focus, s));
        const gap = this.heightAt(m.n) + clear * 0.5 - m.h;
        if (gap > 0) need = Math.max(need, (gap / (1 - s)) * 0.8);
      }
      need = Math.min(need, range * 1.5 + 50);
      if (snap) this.lift = need;
      else if (dt > 0) this.lift += (need - this.lift) * damp(need > this.lift ? 10 : 2.5, dt);
      const hard = this.heightAt(q.n) + T.eyeHeightM - q.h;
      if (this.lift < hard) this.lift = hard;
    } else this.lift = snap ? 0 : this.lift * Math.exp(-dt * 3);
    if (this.lift > 1e-3) {
      const pos = madd(P.pos, this.n, this.lift);
      // tilt down to hold the focus, unless looking up freely
      const toF = norm(sub(P.focus, pos));
      const hold = 1 - smooth(0, 0.3, look);
      const fwd = norm(mix3(P.fwd, toF, hold * 0.85));
      const right = norm(cross(fwd, this.n));
      P = { pos, fwd, right, up: cross(right, fwd), focus: P.focus };
    }

    // Comfort motion.
    const m = this.comfort.motion;
    if (dt > 0) {
      const sp = clamp(Math.abs(this.vR) / 2.2, 0, 1) + (inp.boost && (inp.x || inp.y) ? 0.6 : 0) + (this.extraKick || 0);
      this.kick += (Math.min(sp, 1.2) - this.kick) * damp(3, dt);
      const b = clamp(this.turnV / (T.turnDegPerSec * DEG) + this.vel[0] * 0.5 * smooth(0.7, 1.2, tilt), -1, 1) * smooth(0.5, 1.1, tilt);
      this.bank += (b - this.bank) * damp(4, dt);
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
    }
    let { fwd, right, up } = P;
    const roll = this.bank * T.bankDeg * DEG * m;
    if (roll) { right = rotate(right, fwd, roll); up = rotate(up, fwd, roll); }
    const sh = this.trauma * this.trauma * T.shakeDeg * DEG * this.comfort.shake;
    if (sh > 0) {
      const t = this.time * 23;
      const a = sh * (Math.sin(t) + 0.5 * Math.sin(t * 1.73 + 1)), b = sh * (Math.sin(t * 1.31 + 2) + 0.5 * Math.sin(t * 2.11));
      fwd = norm(madd(madd(fwd, right, a), up, b)); right = norm(cross(fwd, up)); up = cross(right, fwd);
    }
    const q = geodetic(P.pos);
    const ground = q.h < 20000 ? this.heightAt(q.n) : 0;
    if (dt > 0 && this.cam) {
      const v = len(sub(P.pos, this.cam.pos)) / dt;
      this.speed += (v - this.speed) * damp(6, dt);
    }
    // Portrait screens keep a usable horizontal field.
    const base = this.aspect < 1 ? Math.min(1.45, 2 * Math.atan(Math.tan(this.fov / 2) / Math.max(this.aspect, 0.45) * 0.72)) : this.fov;
    this.cam = { pos: P.pos, fwd, right, up, focus: P.focus, fov: Math.max(base, this.fov) + this.kick * T.fovKickDeg * DEG * m,
      alt: q.h, agl: Math.max(0.5, q.h - ground), up0: q.n, focusDist: range, shiftX: this.shiftX, shiftY: this.shiftY };
    return this.cam;
  }
}

// Rig state that reproduces a free camera pose as closely as it can.
export function rigFromPose(cam, heightAt, focusN = null) {
  const q = geodetic(cam.pos);
  let n = focusN;
  if (!n) {
    const g0 = heightAt(q.n);
    let t = rayEllipsoid(cam.pos, cam.fwd, g0);
    const agl = Math.max(10, q.h - g0);
    if (t <= 0 || t > agl * 6) t = agl * 4;
    for (let i = 0; i < 3; i++) { const m = geodetic(madd(cam.pos, cam.fwd, t)).n; const t2 = rayEllipsoid(cam.pos, cam.fwd, heightAt(m)); if (t2 > 0 && t2 < agl * 6) t = t2; }
    n = geodetic(madd(cam.pos, cam.fwd, t)).n;
  }
  const v = sub(cam.pos, surface(n, heightAt(n))), range = clamp(len(v), T.minRangeM * 2, T.maxRangeM);
  const back = norm(v);
  let f = tangent(scale(back, -1), n);
  if (len(cross(back, n)) < 1e-4) f = tangent(cam.up, n);
  return { n, range, f, tilt: Math.acos(clamp(dot(back, n), -1, 1)) };
}
export function blendPose(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const fwd = norm(mix3(a.fwd, b.fwd, k));
  const right = norm(cross(fwd, mix3(a.up, b.up, k)));
  return { pos: mix3(a.pos, b.pos, k), fwd, right, up: cross(right, fwd) };
}
