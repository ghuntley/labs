// How the player moves through a hall: on foot among the pieces, or looking
// down from the high seat. Pure of rendering so it can be tested.
import { T, ON } from './tuning.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const shape = v => { const a = Math.abs(v); return a < T.stickDead ? 0 : Math.sign(v) * Math.min(1, (a - T.stickDead) / (1 - T.stickDead)) ** T.stickCurve; };

/** The share of the way from a to b that stays inside a hall. */
export function clearRun(inside, ax, ay, az, bx, by, bz) {
  if (!inside || inside(bx, by, bz)) return 1;
  if (!inside(ax, ay, az)) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (inside(ax + (bx - ax) * m, ay + (by - ay) * m, az + (bz - az) * m)) lo = m; else hi = m; }
  return lo;
}

export class Rig {
  constructor() {
    this.mode = 'walk'; this.x = 0; this.y = 0; this.z = 10; this.vx = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0.32; this.dist = T.chaseM; // yaw 0 looks toward -z
    this.seat = { x: 0, z: 0, yaw: 0, pitch: T.seatPitch, dist: 30, tx: 0, tz: 0, tdist: 30, tyaw: 0, tpitch: T.seatPitch };
    this.R = 14; this.roam = 19; this.ceil = 14; this.blend = 1; this.from = null; this.trauma = 0; this.shake = 1; this.bobT = 0; this.walked = 0; this.turned = 0;
    this.cam = { x: 0, y: 5, z: 10, tx: 0, ty: 0, tz: 0, fov: T.fovWalk, roll: 0 }; this.ground = () => 0; this.aspect = 1.6; this.first = false; this.cine = null; this.t = 0; this.inside = null;
  }
  get fitDist() { const k = this.aspect < 1 ? 1.25 / Math.max(0.5, this.aspect) * 0.95 : 1.95; return this.R * k + 4; }
  reset(R, roam, x, z, ceil = 14) {
    this.R = R; this.roam = roam; this.ceil = ceil; this.x = x; this.z = z; this.y = this.ground(x, z); this.vx = this.vz = 0;
    this.yaw = Math.atan2(x, z); this.pitch = T.chasePitch; this.walked = 0; this.turned = 0;
    Object.assign(this.seat, { x: 0, z: 0, tx: x * 0.22, tz: z * 0.22, yaw: this.yaw, tyaw: this.yaw, pitch: T.seatPitch, tpitch: T.seatPitch });
    this.seat.x = this.seat.tx; this.seat.z = this.seat.tz; this.seat.dist = this.seat.tdist = this.fitDist;
    this.blend = 1; this.from = null; this.follow = null;
  }
  setMode(m, now = false) {
    if (m === this.mode) return;
    this.from = now ? null : { ...this.cam }; this.blend = now ? 1 : 0;
    if (m === 'seat') { this.seat.tyaw = this.seat.yaw = this.yaw; }
    else { this.yaw = this.seat.yaw; }
    this.mode = m;
  }
  look(dx, dy) {
    this.turned += Math.abs(dx) + Math.abs(dy);
    if (this.mode === 'walk') { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, this.first ? -0.6 : -0.05, 1.2); }
    else { this.seat.tyaw -= dx; this.seat.tpitch = clamp(this.seat.tpitch + dy, T.seatMinPitch, T.seatMaxPitch); }
  }
  zoom(k) {
    if (this.mode === 'walk') { this.dist = clamp(this.dist * k, 1.5, 11); this.first = this.dist < 1.8; }
    else this.seat.tdist = clamp(this.seat.tdist * k, T.seatMinM, this.fitDist * T.seatMaxK + 6);
  }
  /** Drag the ground under the pointer while seated. */
  pan(dx, dy, h) {
    const s = this.seat, k = (s.dist * 0.9) / h, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    const mx = -dx * k, mz = (-dy * k) / Math.max(0.5, Math.sin(s.pitch));
    s.tx += mx * c + mz * n; s.tz += -mx * n + mz * c; this.clampSeat(); this.follow = null;
    this.walked += Math.hypot(mx, mz) * 0.5;
  }
  clampSeat() { const s = this.seat, d = Math.hypot(s.tx, s.tz), m = this.R; if (d > m) { s.tx *= m / d; s.tz *= m / d; } }
  focus(x, z, k = 0.6) { if (this.mode === 'seat' && ON.follow) { this.seat.tx += (x - this.seat.tx) * k; this.seat.tz += (z - this.seat.tz) * k; this.clampSeat(); } }
  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a); }

  /** inp: {x, y (forward +), run, turn} */
  update(dt, inp = {}) {
    this.t += dt;
    const ix = inp.x || 0, iy = inp.y || 0;
    if (inp.turn) this.look(inp.turn * T.keyTurnRadPerS * dt, 0);
    if (this.mode === 'walk') {
      const sp = inp.run ? T.runMps : T.walkMps, c = Math.cos(this.yaw), n = Math.sin(this.yaw);
      let mx = ix * c - iy * n, mz = -ix * n - iy * c; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
      const k = l > 0.01 ? T.accelPerS : T.stopPerS;
      this.vx = damp(this.vx, mx * sp, k, dt); this.vz = damp(this.vz, mz * sp, k, dt);
      this.x += this.vx * dt; this.z += this.vz * dt;
      const d = Math.hypot(this.x, this.z); if (d > this.roam) { this.x *= this.roam / d; this.z *= this.roam / d; }
      const v = Math.hypot(this.vx, this.vz); this.walked += v * dt; this.bobT += (v * dt) / T.strideM * Math.PI;
      this.y = damp(this.y, this.ground(this.x, this.z), T.stepEasePerS, dt);
    } else {
      this.vx = this.vz = 0;
      const s = this.seat, c = Math.cos(s.yaw), n = Math.sin(s.yaw), sp = T.seatPanMps * (s.dist / 25) * (inp.run ? 1.8 : 1);
      s.tx += (ix * c - iy * n) * sp * dt; s.tz += (-ix * n - iy * c) * sp * dt; this.walked += Math.hypot(ix, iy) * sp * dt * 0.5; this.clampSeat();
    }
    const s = this.seat, e = T.seatEasePerS;
    s.x = damp(s.x, s.tx, e, dt); s.z = damp(s.z, s.tz, e, dt); s.dist = damp(s.dist, s.tdist, e, dt); s.yaw = damp(s.yaw, s.tyaw, e, dt); s.pitch = damp(s.pitch, s.tpitch, e, dt);

    let o;
    if (this.cine) o = { ...this.cine };
    else if (this.mode === 'walk') {
      const cp = Math.cos(this.pitch), fx = -Math.sin(this.yaw) * cp, fy = -Math.sin(this.pitch), fz = -Math.cos(this.yaw) * cp;
      const bob = ON.bob && this.first ? Math.sin(this.bobT * 2) * T.bobM * Math.min(1, Math.hypot(this.vx, this.vz) / 3) : 0;
      const wide = this.aspect < 1 ? 14 : 0;
      if (this.first) { const ey = this.y + T.eyeM + bob; o = { x: this.x, y: ey, z: this.z, tx: this.x + fx * 10, ty: ey + fy * 10, tz: this.z + fz * 10, fov: T.fovWalk + wide }; }
      else {
        // over the right shoulder, so the avatar never hides the piece being chosen
        const off = T.shoulderM * Math.min(1.4, this.aspect) * Math.min(1, this.dist / T.chaseM), sx = Math.cos(this.yaw) * off, sz = -Math.sin(this.yaw) * off, hx = this.x + sx, hy = this.y + T.eyeM + 0.35, hz = this.z + sz;
        let cx = hx - fx * this.dist, cy = hy - fy * this.dist + T.chaseUpM * 0.5, cz = hz - fz * this.dist;
        cy = Math.max(cy, this.ground(cx, cz) + 0.5);
        const k = clearRun(this.inside, hx, hy, hz, cx, cy, cz);
        if (k < 1) { cx = hx + (cx - hx) * k; cy = hy + (cy - hy) * k; cz = hz + (cz - hz) * k; }
        o = { x: cx, y: cy, z: cz, tx: hx + fx * 6, ty: hy + fy * 6 - 0.6, tz: hz + fz * 6, fov: T.fovWalk + wide };
      }
    } else {
      // Indoors the eye stays under the roof and the lens widens to make up the distance.
      let dist = s.dist, fov = T.fovSeat + (this.aspect < 1 ? 12 : 0), pitch = s.pitch;
      const run = (p, d) => clearRun(this.inside, s.x, 0.4, s.z, s.x + Math.sin(s.yaw) * Math.cos(p) * d, Math.sin(p) * d, s.z + Math.cos(s.yaw) * Math.cos(p) * d);
      let maxD = (this.ceil + 6) / Math.sin(pitch);
      if (this.inside) {
        maxD = dist * run(pitch, dist);
        // hemmed in by a wall: climb to look down more steeply
        for (let i = 0; i < 8 && maxD < Math.min(dist, 14) && pitch < 1.3; i++) { pitch += 0.1; maxD = dist * run(pitch, dist); }
      }
      if (dist > maxD && (this.inside || this.ceil < 60)) { const want = Math.tan((fov * Math.PI) / 360) * (dist / maxD); fov = Math.min(80, (Math.atan(want) * 360) / Math.PI); dist = maxD; }
      const cp = Math.cos(pitch);
      o = { x: s.x + Math.sin(s.yaw) * cp * dist, y: Math.sin(pitch) * dist, z: s.z + Math.cos(s.yaw) * cp * dist, tx: s.x, ty: 0.4, tz: s.z, fov };
    }
    if (this.blend < 1 && this.from) {
      this.blend = Math.min(1, this.blend + dt / T.viewBlendS); const u = this.blend, k = u * u * (3 - 2 * u);
      for (const key of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'fov']) o[key] = this.from[key] + (o[key] - this.from[key]) * k;
    }
    this.trauma = Math.max(0, this.trauma - T.traumaDrainPerS * dt);
    const a = this.trauma * this.trauma * this.shake, t = this.t * 30;
    o.x += Math.sin(t * 1.1) * a * T.shakeM; o.y += Math.sin(t * 1.3 + 2) * a * T.shakeM; o.roll = Math.sin(t * 0.9 + 4) * a * T.shakeRad;
    this.cam = o;
    return o;
  }
  cut(cine, now = false) { this.from = now ? null : { ...this.cam }; this.blend = now ? 1 : 0; this.cine = cine; }
}
