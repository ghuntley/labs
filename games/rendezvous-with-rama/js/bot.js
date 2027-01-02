// Autopilot for tests, demos and the trailer.
import { NO_INPUT } from './sim.js';
import { yawTo } from './modes/base.js';
import { clamp, wrap } from './util.js';

export class Bot {
  constructor({ skip = false, dwell = 0.8, wrong = false } = {}) { this.skip = skip; this.dwell = dwell; this.wrong = wrong; this.stuck = 0; this.t = 0; this.last = null; this.hops = 0; }
  steer(p, tx, tz, dt) {
    const e = wrap(yawTo(tx - p.x, tz - p.z) - p.yaw);
    const d = Math.hypot(tx - p.x, tz - p.z);
    const ep = (d < 8 ? -0.25 : -0.05) - p.pitch;
    return { lx: -clamp(e, -5 * dt, 5 * dt), ly: clamp(ep, -2 * dt, 2 * dt), turn: Math.abs(e) };
  }
  input(g, dt) {
    this.t += dt;
    if (g.choice) {
      if (g.lineT < this.dwell) return NO_INPUT;
      const c = g.choice;
      let i = c.l.a.findIndex(a => a.ok);
      if (this.wrong && !c.tried.size) { const w = c.l.a.findIndex(a => !a.ok); if (w >= 0) i = w; }
      g.choose(i); return NO_INPUT;
    }
    if (this.skip && g.line) { g.skip(); return NO_INPUT; }
    if (g.phase !== 'play' || g.blocked) { this.stuck = 0; return NO_INPUT; }
    const p = g.m.p;
    if (this.last) {
      const moved = Math.hypot(p.x - this.last[0], p.y - this.last[1], p.z - this.last[2]) / dt;
      this.stuck = moved < 0.4 && !g.m.near && !g.m.glide ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.5);
    }
    this.last = [p.x, p.y, p.z];
    return { ...NO_INPUT, ...g.m.bot(dt, this) };
  }
}
