// Movement, driving and timing judgement. No rendering here.
import { T } from './tuning.js';
import { clamp, damp, wrap, dampAngle, dist2 } from './world.js';

export const lerp = (a, b, t) => a + (b - a) * t;
export const EASE = {
  linear: t => t, in: t => t * t, out: t => 1 - (1 - t) * (1 - t), inOut: t => t * t * (3 - 2 * t),
  out3: t => 1 - (1 - t) ** 3, in3: t => t ** 3, back: t => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};

export function shapeStick(x, y) {
  const m = Math.hypot(x, y); if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

// One queued press that survives a short lockout.
export class Buffer {
  constructor(ms = T.inputBufferMs) { this.ms = ms; this.at = -1e9; }
  press(now) { this.at = now; }
  take(now) { if (now - this.at <= this.ms) { this.at = -1e9; return true; } return false; }
  clear() { this.at = -1e9; }
}

// Grades a press `err` seconds from the beat: 2 perfect, 1 good, 0 off.
export function grade(err, perfectMs = T.cuePerfectMs, goodMs = T.cueGoodMs, mul = 1) {
  const e = Math.abs(err) * 1000;
  return e <= perfectMs * mul ? 2 : e <= goodMs * mul ? 1 : 0;
}

export class Body {
  constructor(p) { this.x = p.x; this.y = p.y || 0; this.z = p.z; this.ry = p.ry || 0; this.vx = 0; this.vz = 0; this.speed = 0; this.turn = 0; }
  place(p) { this.x = p.x; this.y = p.y || 0; this.z = p.z; this.ry = p.ry || 0; this.vx = this.vz = this.speed = 0; }
  // mx, mz: desired direction in world space, length 0..1
  move(w, mx, mz, max, dt, ghost = false) {
    const l = Math.hypot(mx, mz), m = Math.min(1, l);
    const tx = l ? mx / l * m * max : 0, tz = l ? mz / l * m * max : 0;
    const reversing = tx * this.vx + tz * this.vz < 0;
    const rate = Math.max(max, 1) / (m > 0.01 ? T.accelSec : T.decelSec) * (reversing ? T.turnAccelMul : 1);
    const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = Math.min(1, rate * dt / (d || 1));
    this.vx += dx * k; this.vz += dz * k;
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!ghost) {
      w.collide(this);
      if (!w.wading && w.depth(this.x, this.z) > 0.9 && w.depth(this.x, this.z) > w.depth(ox, oz)) { this.x = ox; this.z = oz; this.vx = this.vz = 0; }
    }
    this.speed = dt > 0 ? Math.hypot(this.x - ox, this.z - oz) / dt : 0;
    let turn = 0;
    if (m > 0.05) { const a = wrap(Math.atan2(mx, mz) - this.ry), s = clamp(a, -T.turnRateRadPerSec * dt, T.turnRateRadPerSec * dt); this.ry = wrap(this.ry + s); turn = s / dt; }
    this.turn = damp(this.turn, turn, 10, dt);
    if (!this.air) { const g = w.height(this.x, this.z, this.y); this.y = Math.abs(g - this.y) > 1.5 ? g : damp(this.y, g, T.groundSnapPerSec, dt); }
  }
  face(x, z, dt, k = 8) { if (Math.hypot(x - this.x, z - this.z) > 0.05) this.ry = dampAngle(this.ry, Math.atan2(x - this.x, z - this.z), k, dt); }
}

// Walks a body along a list of points.
export class Walker {
  constructor(body, pts, speed = 1.5, ghost = true) { this.b = body; this.pts = pts.slice(); this.speed = speed; this.ghost = ghost; this.done = !pts.length; this.stuck = 0; }
  update(w, dt) {
    if (this.done) return true;
    const p = this.pts[0], d = dist2(this.b, p), last = this.pts.length === 1;
    if (d < (last ? 0.1 : 0.5)) { this.pts.shift(); if (!this.pts.length) this.finish(); return this.done; }
    const sp = last ? Math.min(this.speed, d * 3 + 0.35) : this.speed;
    this.b.move(w, (p.x - this.b.x) / d, (p.z - this.b.z) / d, sp, dt, this.ghost);
    if (this.b.speed < 0.1) { this.stuck += dt; if (this.stuck > 1) this.ghost = true; }
    return false;
  }
  finish(snap = false) {
    const p = this.pts[this.pts.length - 1] || this.end;
    if (snap && p) { this.b.x = p.x; this.b.z = p.z; }
    this.pts = []; this.done = true; this.b.vx = this.b.vz = this.b.speed = 0;
  }
}

export class Car {
  constructor(p, max = T.carMaxMps) { Object.assign(this, { x: p.x, y: p.y || 0, z: p.z, ry: p.ry || 0, v: 0, steer: 0, max, off: false, hit: 0 }); }
  update(w, throttle, steer, dt, onRoad = true, collide = true) {
    this.steer = damp(this.steer, steer, 8, dt);
    const max = this.max * (onRoad ? 1 : T.carOffroadMul);
    if (throttle > 0) this.v += (this.v < 0 ? T.carBrakeMps2 : T.carAccelMps2 * (1 - Math.max(0, this.v) / (this.max * 1.15))) * throttle * dt;
    else if (throttle < 0) this.v += (this.v > 0 ? T.carBrakeMps2 : T.carAccelMps2 * 0.6) * throttle * dt;
    else this.v -= this.v * T.carDragPerSec * dt + Math.sign(this.v) * Math.min(Math.abs(this.v), 0.8 * dt);
    if (this.v > max) this.v = damp(this.v, max, 2, dt);
    this.v = Math.max(this.v, -T.carReverseMps);
    const sp = Math.abs(this.v), k = clamp(sp / 4, 0, 1) * (1 - (1 - T.carSteerAtSpeed) * clamp(sp / this.max, 0, 1));
    this.ry = wrap(this.ry - this.steer * T.carSteerRadPerSec * k * Math.sign(this.v) * dt);
    this.x += Math.sin(this.ry) * this.v * dt; this.z += Math.cos(this.ry) * this.v * dt;
    this.hit = 0;
    if (collide && w.collide(this, T.carRadiusM)) { this.hit = sp; this.v *= -0.25; }
    this.y = damp(this.y, w.height(this.x, this.z, this.y), 12, dt);
    this.off = !onRoad;
  }
}

// A polyline measured along its length.
export class Route {
  constructor(pts) { this.p = pts.map(q => (Array.isArray(q) ? { x: q[0], z: q[1] } : { x: q.x, z: q.z })); this.s = [0]; for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i - 1] + dist2(this.p[i - 1], this.p[i])); this.len = this.s[this.s.length - 1]; }
  // The point `d` metres along and `off` metres to the right of travel.
  at(d, off = 0) {
    d = clamp(d, 0, this.len); let i = 1; while (i < this.s.length - 1 && this.s[i] < d) i++;
    const a = this.p[i - 1], b = this.p[i], t = (d - this.s[i - 1]) / ((this.s[i] - this.s[i - 1]) || 1), ry = Math.atan2(b.x - a.x, b.z - a.z);
    return { x: a.x + (b.x - a.x) * t - Math.cos(ry) * off, z: a.z + (b.z - a.z) * t + Math.sin(ry) * off, ry, i };
  }
  project(q, hint = null) {
    let best = { d: 1e9, s: 0, i: 1 }; const i0 = hint === null ? 1 : Math.max(1, hint - 6), i1 = hint === null ? this.p.length : Math.min(this.p.length, hint + 10);
    for (let i = i0; i < i1; i++) {
      const a = this.p[i - 1], b = this.p[i], ex = b.x - a.x, ez = b.z - a.z, L = ex * ex + ez * ez || 1, t = clamp(((q.x - a.x) * ex + (q.z - a.z) * ez) / L, 0, 1);
      const d = Math.hypot(q.x - a.x - ex * t, q.z - a.z - ez * t); if (d < best.d) best = { d, s: this.s[i - 1] + (this.s[i] - this.s[i - 1]) * t, i };
    }
    return best;
  }
}
