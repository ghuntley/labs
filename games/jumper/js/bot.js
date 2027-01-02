// An autopilot for tests, attract mode and capture.
import { NO_INPUT } from './sim.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.talkS = o.talkS ?? 1.5; this.pause = o.pause ?? 0.3; this.pick = o.pick || 0; this.path = null; this.re = 0; this.stuck = 0; this.askT = 0; }
  think(dt) {
    const g = this.g;
    if (g.done || g.loading) return NO_INPUT;
    if (g.talk) { if (g.talk.t > this.talkS) g.advance(); return NO_INPUT; }
    if (g.ask) { if ((this.askT += dt) > this.talkS) { this.askT = 0; g.choose(Math.min(this.pick, g.ask.opts.length - 1)); } return NO_INPUT; }
    if (!g.task) { if (this.talkS < 0.5) { g.cue = null; g.cues = []; } return NO_INPUT; }
    if (g.visit) return NO_INPUT;
    if (g.task.lost) { if (g.task.lostT > 0.3) g.retry(); return NO_INPUT; }
    return { ...NO_INPUT, ...g.task.bot(this, dt) };
  }
  // Walk, or jump where walking will not do.
  reach(q, dt, walk = false) {
    const g = this.g, p = g.p, t = g.task;
    if (Math.hypot(q.x - p.x, q.y - p.y) < 0.4) return {};
    this.re -= dt;
    if (!this.path || this.re <= 0 || this.L !== g.L || Math.hypot(q.x - this.q.x, q.y - this.q.y) > 1.5) {
      this.q = { x: q.x, y: q.y }; this.L = g.L; this.re = 1.5;
      const o = { range: g.range, rise: t.rise, noJump: walk || t.noJump, hasty: !walk, blind: g.blind };
      this.path = g.L.route(p, q, o);
      if (!this.path && !t.noJump) {
        if (!g.refuse(q.x, q.y, { known: true })) return { aim: { x: q.x, y: q.y + 0.8 } };
        this.path = g.L.route(p, q, { ...o, noJump: false, blind: true, hasty: true });
      }
      this.path ||= [{ x: q.x, y: q.y }];
    }
    while (this.path.length > 1 && !this.path[0].jump && Math.abs(this.path[0].x - p.x) < 0.3) this.path.shift();
    const s = this.path[0];
    if (s.jump) {
      if (Math.hypot(s.x - p.x, s.y - p.y) < 1.5) { this.path.shift(); return {}; }
      if (p.cd > 0) return {};
      this.path = null;
      if (!g.refuse(s.x, s.y)) return { aim: { x: s.x, y: s.y + 0.1 } };
      const hop = g.hopToward(q); if (hop && (this.tries = (this.tries || 0) + 1) < 6) return { aim: { x: hop.x, y: hop.y + 0.1 } };
      this.tries = 0;
      g.blink(p, s.x, s.y); return {};
    }
    const dx = s.x - p.x;
    this.stuck = p.speed < 0.2 ? this.stuck + dt : 0;
    if (this.stuck > 2) { this.stuck = 0; this.path = null; this.rescued = (this.rescued || 0) + 1; if (!t.noJump) g.blink(p, q.x, q.y); return {}; }
    return { mx: Math.max(-1, Math.min(1, dx * 2)), my: Math.abs(s.y - p.y) > 0.15 ? Math.sign(s.y - p.y) : 0 };
  }
}
