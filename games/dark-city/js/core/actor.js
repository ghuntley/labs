// A person in the scene: where they are, how they move, what they are doing.
import { F, gravity, jumpSpeed } from './feel.js';
import { CAST } from './vocab.js';
import { clamp, turnTo, damp, wrap } from './util.js';
import { thingPos } from './kit.js';

export const isStranger = m => /^(hand|book|wall|quick|sleep|stranger)/.test(m || '');

// Where the head sits in poses that carry it away from the usual place: [share of height, metres forward].
// head() keeps its plainer guess, which authored staging allows for.
const POSED = { sitSlump: [0.54, 0.29], sitBath: [0.45, -0.36], crouch: [0.48, 0.29], lie: [0.15, -0.75], lieSide: [0.11, -0.71], lieStrapped: [0.14, -0.75], recline: [0.43, -0.46], sleepStand: [0.84, 0.10], leanRail: [0.80, 0.43], cower: [0.73, 0.20], playPiano: [0.67, 0.06], tuneStrain: [0.83, 0.16], float: [1.16, -0.02], floatTune: [1.20, 0.13], hover: [1.02, 0.02], swim: [0.61, 0.63], tread: [0.76, 0.03], sleepCounter: [0.63, 0.31] };

export class Actor {
  constructor(id, model, o = {}) {
    this.id = id; this.model = model;
    this.h = CAST[model]?.[2] || 1.75;
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.yaw = 0;
    this.pose = o.pose || null; this.overlay = o.overlay || null; this.gait = o.gait || (isStranger(model) ? 'glide' : null);
    this.mood = o.mood || 'calm'; this.moodT = 0; this.talk = 0; this.look = null; this.lookAt = o.look || null;
    this.asleep = !!o.asleep; this.show = !o.hide; this.held = o.hold || null; this.tune = 0; this.tremble = 0;
    this.name = o.name; this.ground = true; this.under = null; this.route = null; this.faceTo = null;
    this.ride = o.ride || null; this.seat = o.seat || [0, 0, 0]; this.fixed = !!o.fixed; this.fly = !!o.fly;
    this.coyote = 0; this.jumpBuf = 0; this.stride = 0; this.speed = 0; this.air = false; this.dodge = 0; this.knock = [0, 0];
    this.warped = 0; this.safe = [0, 0, 0]; this.safeOn = null; this.follow = o.follow || null; this.wet = o.wet || 0;
    this.alien = isStranger(model); this.touch = o.touch || null;
  }
  get voice() { return CAST[this.model]?.[1] || ''; }
  get label() { return this.name ?? CAST[this.model]?.[0] ?? ''; }
  head(out = [0, 0, 0]) {
    const p = this.pose || '';
    const k = /^lie/.test(p) ? 0.2 : /^sitGround/.test(p) ? 0.45 : /^(sit|sleepSlump|recline|row|kneel)/.test(p) ? 0.68 : /crouch|cower/.test(p) ? 0.6 : 0.92;
    out[0] = this.p[0]; out[1] = this.p[1] + this.h * k; out[2] = this.p[2]; return out;
  }
  face() {
    const q = POSED[this.pose]; if (!q) return this.head();
    const f = q[1] * this.h / 1.8; return [this.p[0] + Math.sin(this.yaw) * f, this.p[1] + this.h * q[0], this.p[2] + Math.cos(this.yaw) * f];
  }
  place(p, yaw) {
    this.p[0] = p[0]; this.p[1] = p[1]; this.p[2] = p[2];
    if (yaw !== undefined && yaw !== null) this.yaw = yaw;
    this.v[0] = this.v[1] = this.v[2] = 0; this.route = null; this.speed = 0; this.warped++; this.ground = true; this.under = null;
    this.knock[0] = this.knock[1] = 0; this.safe = p.slice(); this.faceTo = null;
  }
}

// Carries an actor with whatever they stand on.
export function carry(a, world) {
  const u = a.under;
  if (!u || !a.ground) return;
  if (u.vel) { // building
    if (u.moving > 0.001 || u.vel[0] || u.vel[1] || u.vel[2] || a.anchor) {
      if (a.anchor && a.anchor.on === u) {
        const [x, z] = u.world(a.anchor.lx * (u.w / a.anchor.w), a.anchor.lz * (u.d / a.anchor.d));
        a.p[0] = x; a.p[2] = z; a.yaw += wrap(u.yaw - a.anchor.yaw);
      }
      a.p[1] = u.top;
    }
  } else if (u.tag && a.anchor && a.anchor.on === u) {
    a.p[0] += u.x - a.anchor.x; a.p[2] += u.z - a.anchor.z; a.p[1] = u.y1;
  }
}
export function anchor(a) {
  const u = a.under;
  if (!u) { a.anchor = null; return; }
  if (u.vel) { const [lx, lz] = u.local(a.p[0], a.p[2]); a.anchor = { on: u, lx, lz, w: u.w, d: u.d, yaw: u.yaw }; }
  else if (u.tag) a.anchor = { on: u, x: u.x, z: u.z };
  else a.anchor = null;
}

export function ride(a, th) {
  const p = thingPos(th), yaw = th.yaw + (th.turn ? th.turn[1] * th.v : 0), c = Math.cos(yaw), s = Math.sin(yaw);
  a.p[0] = p[0] + a.seat[0] * c + a.seat[2] * s; a.p[1] = p[1] + a.seat[1]; a.p[2] = p[2] - a.seat[0] * s + a.seat[2] * c;
  a.yaw = yaw + (a.seat[3] || 0);
}

// Steers a body toward a wanted horizontal velocity and resolves the world.
export function drive(a, world, wx, wz, dt, o = {}) {
  const v = a.v, top = Math.max(Math.hypot(wx, wz), 0.01), cur = Math.hypot(v[0], v[2]);
  const ref = Math.max(top, cur, 1.5);
  let rate = ref / (top > 0.05 ? F.accelSec : F.decelSec);
  if (wx * v[0] + wz * v[2] < 0) rate *= F.turnAccelMul;
  if (!a.ground && !a.fly) rate *= F.airControl;
  if (o.instant) rate = 1e6;
  const dx = wx - v[0], dz = wz - v[2], d = Math.hypot(dx, dz), m = rate * dt;
  if (d <= m) { v[0] = wx; v[2] = wz; } else { v[0] += dx / d * m; v[2] += dz / d * m; }
  if (top > 0.1 && !o.keepYaw) a.yaw = turnTo(a.yaw, Math.atan2(wx, wz), F.turnRadPerSec * dt);

  const p = a.p, x0 = p[0], z0 = p[2];
  p[0] += (v[0] + a.knock[0]) * dt; p[2] += (v[2] + a.knock[1]) * dt;
  a.knock[0] = damp(a.knock[0], 0, 6, dt); a.knock[1] = damp(a.knock[1], 0, 6, dt);
  if (a.fly) {
    v[1] = damp(v[1], o.wy || 0, 6, dt); p[1] += v[1] * dt;
    world.collide(p, 0.5, 1.7, 0.2);
    const f = world.floor(p[0], p[2], p[1], 0.2); if (p[1] < f + 0.3) p[1] = f + 0.3;
    a.air = true; a.ground = false; a.under = null;
    a.speed = Math.hypot(p[0] - x0, p[2] - z0) / dt; return;
  }
  const step = a.ground ? F.stepUpM : (o.jump ? F.ledgeCatchM : 0.3);
  world.collide(p, F.bodyRadiusM, F.bodyHeightM, step);
  const f = world.floor(p[0], p[2], p[1], step), under = world.under;
  if (a.ground) {
    if (f < p[1] - (o.jump ? 0.6 : 1.0)) {
      if (o.jump || o.fall) { a.ground = false; a.coyote = F.coyoteMs / 1000; v[1] = 0; }
      else { // stay on the ledge
        p[0] = x0; p[2] = z0; v[0] = v[2] = 0;
        const tx = x0 + wx * dt, tz = z0 + wz * dt;
        if (world.floor(tx, z0, p[1]) > p[1] - 1) { p[0] = tx; } else if (world.floor(x0, tz, p[1]) > p[1] - 1) p[2] = tz;
        world.collide(p, F.bodyRadiusM, F.bodyHeightM);
        world.floor(p[0], p[2], p[1]); a.under = world.under;
        a.speed = Math.hypot(p[0] - x0, p[2] - z0) / dt; return;
      }
    } else { p[1] = f; a.under = under; }
  }
  if (!a.ground) {
    a.under = null; a.coyote -= dt;
    const g = gravity() * (v[1] < 0 ? F.fallGravityMul : 1);
    v[1] = Math.max(-F.maxFallMps, v[1] - g * dt); p[1] += v[1] * dt;
    const f2 = world.floor(p[0], p[2], p[1] - v[1] * dt, step);
    if (v[1] <= 0 && p[1] <= f2) { a.landed = -v[1]; p[1] = f2; v[1] = 0; a.ground = true; a.under = world.under; a.jumped = false; }
  }
  a.air = !a.ground;
  a.speed = Math.hypot(p[0] - x0, p[2] - z0) / dt;
}

export function tryJump(a, pressed, held, dt) {
  if (pressed) a.jumpBuf = F.jumpBufferMs / 1000; else a.jumpBuf -= dt;
  if (a.jumpBuf > 0 && (a.ground || a.coyote > 0)) {
    a.v[1] = jumpSpeed(); a.ground = false; a.coyote = 0; a.jumpBuf = 0; a.jumped = true; a.under = null; return true;
  }
  if (a.jumped && !held && a.v[1] > 0 && !a.cut) { a.v[1] *= F.jumpCutMul; a.cut = true; }
  if (a.ground) a.cut = false;
  return false;
}

// Walks an actor along a route without collision; routes come from the nav grid or the script.
export function walkRoute(a, world, dt) {
  const r = a.route; if (!r) return false;
  let left = r.speed * dt; const x0 = a.p[0], z0 = a.p[2];
  while (left > 0 && r.i < r.pts.length) {
    const t = r.pts[r.i], dx = t[0] - a.p[0], dz = t[2] - a.p[2], d = Math.hypot(dx, dz);
    if (d > 1e-4) a.yaw = turnTo(a.yaw, Math.atan2(dx, dz), 8 * dt);
    if (d <= left) { a.p[0] = t[0]; a.p[2] = t[2]; if (r.free) a.p[1] = t[1]; left -= d; r.i++; }
    else { a.p[0] += dx / d * left; a.p[2] += dz / d * left; if (r.free) a.p[1] += (t[1] - a.p[1]) * (left / d); left = 0; }
  }
  if (!r.free) { const f = world.floor(a.p[0], a.p[2], a.p[1], 0.6); if (f > a.p[1] - 2) { a.p[1] = f; a.under = world.under; } }
  a.speed = Math.hypot(a.p[0] - x0, a.p[2] - z0) / dt;
  if (r.i >= r.pts.length) { a.route = null; a.speed = 0; if (r.yaw != null) a.faceTo = r.yaw; if (r.pose !== undefined) a.pose = r.pose; r.done = true; }
  return true;
}
export const GAIT_SPEED = { walk: 1.5, walkSlow: 1.0, walkFast: 2.1, run: 4.6, sprint: 6, sneak: 1.2, limp: 1.0, glide: 1.6, stagger: 0.9, carry: 1.1 };
export { clamp };
