// Bodies on foot and the small input helpers every gameplay system shares.
import { T } from './tuning.js';
import { clamp, damp, wrap, dampAngle, dist2 } from './world.js';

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

export const ease = {
  linear: u => u, in: u => u * u, out: u => 1 - (1 - u) ** 2, inOut: u => u * u * (3 - 2 * u),
  back: u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
};

export class Body {
  constructor(p) { this.x = p.x; this.y = p.y || 0; this.z = p.z; this.ry = p.ry || 0; this.vx = 0; this.vz = 0; this.speed = 0; this.turn = 0; this.free = false; }
  place(p) { this.x = p.x; this.y = p.y ?? this.y; this.z = p.z; if (p.ry !== undefined) this.ry = p.ry; this.stop(); }
  stop() { this.vx = this.vz = this.speed = this.turn = 0; }
  // mx, mz: wanted direction in world space, length up to 1. `free` bodies ignore the ground.
  move(w, mx, mz, max, dt, ghost = false) {
    const l = Math.hypot(mx, mz) || 1, m = Math.min(1, Math.hypot(mx, mz));
    const tx = mx / l * m * max, tz = mz / l * m * max;
    const reversing = tx * this.vx + tz * this.vz < 0;
    const rate = Math.max(max, 1) / (m > 0.01 ? T.accelSec : T.decelSec) * (reversing ? T.turnAccelMul : 1);
    const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = Math.min(1, rate * dt / (d || 1));
    this.vx += dx * k; this.vz += dz * k;
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.hit = false;
    if (!ghost) {
      this.hit = w.collide(this);
      if (!w.wading && w.depth(this.x, this.z) > 0.9 && w.depth(this.x, this.z) > w.depth(ox, oz)) { this.x = ox; this.z = oz; this.vx = this.vz = 0; }
    }
    this.speed = dt > 0 ? Math.hypot(this.x - ox, this.z - oz) / dt : 0;
    let turn = 0;
    if (m > 0.05 && dt > 0) { const a = wrap(Math.atan2(mx, mz) - this.ry), s = clamp(a, -T.turnRateRadPerSec * dt, T.turnRateRadPerSec * dt); this.ry = wrap(this.ry + s); turn = s / dt; }
    this.turn = damp(this.turn, turn, 10, dt);
    this.settle(w, dt);
    return this.hit;
  }
  settle(w, dt) {
    if (this.free) return;
    const g = w.height(this.x, this.z, this.y);
    this.y = Math.abs(g - this.y) > 1.5 ? g : damp(this.y, g, T.groundSnapPerSec, dt);
  }
  // Step straight toward a point at `speed`. Returns true on arrival.
  toward(w, p, speed, dt, { ghost = false, near = 0.15 } = {}) {
    const d = dist2(this, p);
    if (d <= near) { this.move(w, 0, 0, speed, dt, ghost); return true; }
    this.move(w, (p.x - this.x) / d, (p.z - this.z) / d, Math.min(speed, d * 4 + 0.4), dt, ghost);
    return false;
  }
  face(x, z, dt, k = 8) { if (Math.hypot(x - this.x, z - this.z) > 0.05) this.ry = dampAngle(this.ry, Math.atan2(x - this.x, z - this.z), k, dt); }
  get fx() { return Math.sin(this.ry); }
  get fz() { return Math.cos(this.ry); }
}

export class Walker {
  constructor(body, pts, speed = 1.5) { this.b = body; this.pts = pts.slice(); this.speed = speed; this.done = !pts.length; }
  update(w, dt) {
    if (this.done) return true;
    const p = this.pts[0], last = this.pts.length === 1;
    if (this.b.toward(w, p, this.speed, dt, { ghost: true, near: last ? 0.1 : 0.45 })) {
      this.pts.shift();
      if (!this.pts.length) { this.done = true; this.b.stop(); }
    }
    return this.done;
  }
}
