// Chase camera. Pure maths so it can be tested without a renderer.
import { T, F } from './tuning.js';
import { clamp, damp, dampAngle, lerp, sat, wrap } from './util.js';

export class ChaseCam {
  constructor(world) {
    this.w = world;
    this.pos = { x: 0, y: 0, z: 0 }; this.look = { x: 0, y: 0, z: 0 };
    this.yaw = 0; this.fov = T.camFov; this.roll = 0; this.trauma = 0; this.t = 0;
    this.orbit = 0; this.orbitV = 0; this.pitchOff = 0; this.idle = 0;
    this.dist = T.camDistM; this.baseY = 0; this.kick = 0; this.shakeK = 1; this.motionK = 1; this.zoom = 1;
    this.sx = 0; this.sy = 0; this.snap = true;
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  reset(p) { this.snap = true; this.yaw = p.yaw; this.orbit = 0; this.baseY = p.y; }

  update(p, dt, o = {}) {
    this.t += dt;
    const sp = p.speed, air = p.mode === 'air';
    if (this.snap) { this.yaw = p.yaw; this.baseY = p.y; this.dist = T.camDistM * this.zoom; this.fov = T.camFov; this.fx = p.x; this.fz = p.z; this.cur = this.dist; }
    // heading follows travel, not spin
    let want = p.yaw;
    if (sp > 2 && p.mode !== 'bail' && !p.vert) want = Math.atan2(p.vx, p.vz);
    if (p.mode === 'bail' || (p.vert && air)) want = this.yaw;
    if (o.face !== undefined) want = o.face;
    const k = sp < 1 ? 1.5 : T.camYawK * (p.mode === 'skitch' ? 1.3 : 1);
    this.yaw = wrap(dampAngle(this.yaw, want, k, dt));
    this.idle += dt;
    if (this.idle > 1.5 && sp > 2) { this.orbit = damp(this.orbit, 0, 2.5, dt); this.pitchOff = damp(this.pitchOff, 0, 2.5, dt); }

    // vertical: hold the take-off height through small hops
    const gy = air ? Math.min(p.y, Math.max(this.w.height(p.x, p.z, p.y + 0.2), p.y - 6)) : p.y;
    const ty = air ? lerp(gy, p.y, p.bigAir ? 0.65 : 0.25) : p.y;
    this.baseY = this.snap ? ty : damp(this.baseY, ty, air ? 3.5 : T.camVertK + 2, dt);
    if (Math.abs(this.baseY - p.y) > 5) this.baseY = p.y + clamp(this.baseY - p.y, -5, 5);

    const fast = sat((sp - 8) / 12);
    let dist = (T.camDistM + fast * 0.9 + (p.boosting ? 0.5 : 0) + (air && p.bigAir ? 1.2 : 0) + (o.far || 0)) * this.zoom;
    this.dist = damp(this.dist, dist, 2.5, dt);
    const yaw = this.yaw + this.orbit + (o.swing || 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // tight horizontal follow with a little lag
    this.fx = damp(this.fx, p.x, 30, dt); this.fz = damp(this.fz, p.z, 30, dt);
    const slope = clamp(p.slope || 0, -0.4, 0.4);
    const h = T.camHeightM * (0.6 + 0.4 * this.zoom) + this.pitchOff + (o.high || 0) - slope * 3 + (air && p.bigAir ? 0.3 : 0);
    const ax = this.fx, ay = this.baseY + T.camLookM, az = this.fz;
    let cx = ax - fx * this.dist, cy = this.baseY + h, cz = az - fz * this.dist;
    // keep out of walls
    const f = this.w.cast(ax, ay + 0.3, az, cx, cy, cz, 0.25, true, 0.3);
    const allowed = Math.max(0.8, this.dist * f - (f < 1 ? 0.2 : 0));
    this.cur = allowed < this.cur || this.snap ? allowed : damp(this.cur, allowed, 3, dt);
    const r = this.cur / this.dist;
    cx = ax - fx * this.cur; cz = az - fz * this.cur; cy = lerp(ay + 0.3, cy, r) + (1 - r) * 0.6;
    const floor = this.w.height(cx, cz, cy + 0.5) + 0.35;
    if (cy < floor) cy = floor;
    this.pos.x = cx; this.pos.y = this.snap ? cy : Math.max(floor, damp(this.pos.y, cy, 14, dt)); this.pos.z = cz;

    const ahead = T.camAheadM * sat(sp / 10) * (1 - Math.min(1, Math.abs(this.orbit)));
    this.look.x = ax + fx * ahead; this.look.z = az + fz * ahead;
    this.look.y = ay + (air ? (p.y - this.baseY) * 0.45 : 0) + slope * 2;

    const fovT = T.camFov + (F.fovKick ? (fast * 0.6 + (p.boosting ? 0.6 : 0)) * T.camFovBoost * this.motionK : 0) + this.kick * this.motionK;
    this.kick = damp(this.kick, 0, 5, dt);
    this.fov = damp(this.fov, fovT, 4, dt);
    this.roll = damp(this.roll, -(p.steer || 0) * 0.025 * sat(sp / 10) * this.motionK, 4, dt);

    this.trauma = Math.max(0, this.trauma - T.shakeDecay * dt);
    const s = this.trauma * this.trauma * this.shakeK, t = this.t * 38;
    this.sx = (Math.sin(t) + Math.sin(t * 1.73 + 1)) * 0.5 * s; this.sy = (Math.sin(t * 1.31 + 2) + Math.sin(t * 2.11)) * 0.5 * s;
    this.snap = false;
  }
  drag(dx, dy) { this.orbit = wrap(this.orbit - dx * 0.006); this.pitchOff = clamp(this.pitchOff + dy * 0.01, -1, 3); this.idle = 0; }
}
