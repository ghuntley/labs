// The secondary life of each building: how hard it is working, how it sways and settles.
// Pure arithmetic, no rendering, so that it can be tested on its own.
import { clamp, damp, smooth } from '../core/util.js';
import { TUNE } from './tuning.js';

// Damped spring, sub-stepped so that it behaves alike at any frame rate.
export function spring(s, target, hz, zeta, dt) {
  const w = hz * 2 * Math.PI, n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * w * w - 2 * zeta * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}

export class Motion {
  constructor(b) {
    this.b = b;
    this.prev = this.read(); this.vel = { x: 0, y: 0, z: 0, h: 0, tw: 0 };
    this.energy = 0; this.tele = 0; this.slide = 0; this.tremor = 0; this.works = 0;
    this.sx = { x: 0, v: 0 }; this.sz = { x: 0, v: 0 }; this.lead = { x: 0, v: 0 };
    this.ripple = (b.seed || 0) % 6.28; this.phase = ((b.seed || 0) * 0.37) % 6.28; this.spin = 0;
    this.sprout = 1; this.glow = b.glow || 0; this.strain = b.strain || 0;
    this.idle = 10; this.active = false; this.started = false; this.stopped = false;
    this.rise = 0; this.travel = 0;
  }
  read() { const b = this.b; return { x: b.x, y: b.y || 0, z: b.z, h: b.h, w: b.w, d: b.d, yaw: b.yaw || 0, tw: b.twist || 0, lean: b.lean || 0, morph: b.morph || 0 }; }
  // Forget motion, after a jump.
  snap() { this.prev = this.read(); this.vel = { x: 0, y: 0, z: 0, h: 0, tw: 0 }; for (const s of [this.sx, this.sz, this.lead]) s.x = s.v = 0; this.energy = this.tele = this.slide = this.tremor = this.works = 0; this.idle = 10; this.active = false; }

  // Returns true while anything about the building is changing.
  step(dt) {
    const b = this.b, p = this.prev; this.started = this.stopped = false;
    const glow = clamp(+b.glow || 0, 0, 1), strain = clamp(+b.strain || 0, 0, 1);
    if (dt <= 0) return this.active;
    const c = this.read();
    const dx = c.x - p.x, dz = c.z - p.z, dy = c.y - p.y, dh = c.h - p.h, dtw = c.tw - p.tw;
    const grow = Math.abs(dh) + Math.abs(c.w - p.w) + Math.abs(c.d - p.d), turn = Math.abs(dtw) + Math.abs(c.yaw - p.yaw) + Math.abs(c.lean - p.lean), mo = Math.abs(c.morph - p.morph);
    const shift = Math.hypot(dx, dz, dy);
    this.prev = c;
    // a jump of many metres in one frame is a cut, not motion
    if (shift > 25 || grow > 25) { this.snap(); this.cut = true; return true; }
    this.cut = false;
    const rate = (shift + grow + turn * 8 + mo * 12) / dt;
    const target = Math.max(clamp(rate / 3, 0, 1), clamp(b.moving || 0, 0, 1) * (rate > 0.01 ? 1 : 0.5));
    const was = this.active;
    if (rate > 0.02) { this.idle = 0; if (!was) { this.active = true; this.started = true; this.travel = 0; } } else this.idle += dt;
    this.travel += dh;

    const k = target > this.energy ? TUNE.energyRiseHz : TUNE.energyFallHz;
    this.energy = damp(this.energy, target, k, dt);
    const g = clamp(grow / dt / 2.5, 0, 1);
    this.tele = damp(this.tele, TUNE.on.telescope ? g : 0, g > this.tele ? 4 : 2.2, dt);
    const sl = clamp((shift + grow * 0.6 + turn * 6 + mo * 10) / dt / 3, 0, 1);
    this.slide = damp(this.slide, TUNE.on.slide ? sl : 0, sl > this.slide ? 2.5 : 1.8, dt);
    const busy = this.idle < 0.6 && (g > 0.05 || this.works > 0.3);
    this.works = damp(this.works, busy ? 1 : 0, busy ? 2.5 : 1.5, dt);
    this.rise = damp(this.rise, dh / dt, 6, dt);

    // sway from acceleration, in the building's frame
    const vx = dx / dt, vz = dz / dt, vy = (dh + dy) / dt, vtw = dtw / dt;
    // the change in smoothed velocity this step, so that the push does not depend on the frame rate
    const push = (k, v) => { const was = this.vel[k]; this.vel[k] = damp(was, clamp(v, -30, 30), 20, dt); return this.vel[k] - was; };
    const ax = push('x', vx), az = push('z', vz), ay = push('y', vy); this.vel.tw = damp(this.vel.tw, vtw, 10, dt);
    if (TUNE.on.wobble) {
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = ax * cs - az * sn, lz = ax * sn + az * cs;
      const gain = TUNE.wobblePerAccel * 12 * clamp(c.h / 30, 0.3, 1.5), ph = this.phase;
      this.sx.v -= lx * gain - ay * gain * 0.25 * Math.cos(ph * 3 + 1); this.sz.v -= lz * gain - ay * gain * 0.25 * Math.sin(ph * 3 + 1);
      for (const s of [this.sx, this.sz]) { spring(s, 0, TUNE.wobbleHz, TUNE.wobbleDamp, dt); s.x = clamp(s.x, -TUNE.wobbleMaxM, TUNE.wobbleMaxM); }
      spring(this.lead, clamp(this.vel.tw * 0.25, -1, 1) * TUNE.twistLeadRad * 2, 1.4, 0.35, dt);
    } else this.sx.x = this.sz.x = this.lead.x = 0;

    this.glow = damp(this.glow, glow, 10, dt); this.strain = damp(this.strain, strain, strain > this.strain ? 14 : 5, dt);
    this.tremor = Math.max(this.strain, this.energy * 0.35);

    this.ripple += dt * TUNE.rippleHz * 6.283 * (0.3 + this.energy) * (this.rise < -0.1 ? -1 : 1);
    this.phase += dt * TUNE.slideHz * 6.283 * (0.4 + this.slide);
    this.spin += dt * (this.energy * 2.5 + this.works * 0.5) + dh * 0.4;

    // crowns unfold on a building that has just come up out of the ground, or been given cause
    if (this.started && p.h < 4 && dh > 0 && TUNE.on.sprout) this.sprout = 0;
    if (this.sprout < 1 && (c.h > Math.min(8, (b.anim?.goal?.h ?? b.goal?.h ?? 12) * 0.5) || this.idle > 0.2)) this.sprout = Math.min(1, this.sprout + dt / TUNE.sproutS);

    if (this.active && this.idle > 0.25 && !this.stopping) { this.stopped = true; this.stopping = true; }
    if (this.idle === 0) this.stopping = false;
    if (this.active && this.idle > 1.5 && this.energy < 0.02 && this.works < 0.02 && this.tele < 0.02) { this.active = false; this.energy = this.tele = this.slide = this.works = 0; }
    const settling = Math.abs(this.sx.x) + Math.abs(this.sz.x) + Math.abs(this.sx.v) + Math.abs(this.sz.v) + Math.abs(this.lead.x) > 1e-3;
    return this.active || settling || this.sprout < 1 || Math.abs(this.glow - glow) > 1e-3 || Math.abs(this.strain - strain) > 1e-3 || mo > 0;
  }
  resprout() { if (TUNE.on.sprout) this.sprout = 0; }
}

// Keeps whole storeys between the street storey and the roof whenever the building rests.
export class Courses {
  constructor(G, S0, top) { this.G0 = G; this.S0 = S0; this.top = top; this.S = S0; this.G = G; this.from = null; }
  solve(h) {
    const { G0, S0, top } = this, len = h - G0 - top;
    if (len < S0 * 0.55) return { S: this.S, G: G0 };
    let best = null;
    const n0 = Math.max(1, Math.round(len / S0));
    for (const n of [n0 - 1, n0, n0 + 1]) {
      if (n < 1) continue;
      // share the remainder between taller storeys and a deeper course over the shops
      let S = clamp(len / n, S0 * 0.86, S0 * 1.14), rest = len - n * S;
      const G = G0 + (G0 > 0 ? clamp(rest, 0, S0 * 0.7) : 0); rest -= G - G0;
      const cost = Math.abs(rest) * 10 + Math.abs(S / S0 - 1) * 4 + Math.abs(G - G0);
      if (!best || cost < best.cost) best = { S, G, cost };
    }
    return best;
  }
  reset(h) { const s = this.solve(h); this.S = s.S; this.G = s.G; }
  // goal: the height the building is heading for, when known.
  step(h, goal, dt, resting) {
    if (goal !== undefined && goal !== null) {
      if (!this.from || this.from.goal !== goal) this.from = { goal, h, S: this.S, G: this.G, to: this.solve(goal) };
      const f = this.from, span = goal - f.h, u = Math.abs(span) < 1e-3 ? 1 : smooth((h - f.h) / span);
      this.S = f.S + (f.to.S - f.S) * u; this.G = f.G + (f.to.G - f.G) * u;
      if (u >= 1) this.from = null;
    } else {
      this.from = null;
      if (resting) { const s = this.solve(h); this.S = damp(this.S, s.S, 3, dt); this.G = damp(this.G, s.G, 3, dt); if (Math.abs(this.S - s.S) + Math.abs(this.G - s.G) < 2e-3) { this.S = s.S; this.G = s.G; return false; } return true; }
    }
    return false;
  }
}
