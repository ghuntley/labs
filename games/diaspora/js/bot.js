// An autopilot for tests, attract mode and capture.
import { NO_INPUT } from './sim.js';
import { dist2 } from './util.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.talkS = o.talkS ?? 1.5; this.secrets = !!o.secrets; this.pick = o.pick || 0; this.path = null; this.re = 0; this.stuck = 0; }
  think(dt) {
    const g = this.g;
    if (g.done) return NO_INPUT;
    if (g.talk) {
      if (g.talk.ask && g.talk.t > this.talkS) g.choose(Math.min(this.pick, g.talk.ask.opts.length - 1));
      else if (g.talk.line && g.talk.t > this.talkS) g.advance();
      return NO_INPUT;
    }
    if (g.game) {
      if (g.phase === 'lost') { if (g.phaseT > 0.5) g.retry(); return NO_INPUT; }
      if (g.phase === 'outro' && this.talkS < 1) g.skipCue();
      return g.phase === 'play' ? { ...NO_INPUT, ...g.game.bot() } : NO_INPUT;
    }
    if (!g.explore) return NO_INPUT;
    const sp = (this.secrets && g.spots.find(s => s.kind === 'see')) || g.target;
    if (!sp) return NO_INPUT;
    const p = g.p, q = g.spotPos(sp);
    if (sp.slice !== undefined && sp.slice !== g.st.slice && (g.near === sp || dist2(q, p) < 8)) return { ...NO_INPUT, altP: true };
    if (g.near === sp) return sp.rush ? { ...NO_INPUT, act: true, sprint: true } : { ...NO_INPUT, actP: true };
    if (sp.rush && dist2(q, p) < g.L.reach * 0.8) return { ...NO_INPUT, act: true, sprint: true };
    this.re -= dt;
    if (!this.path || this.sp !== sp || this.re <= 0) { this.path = g.L.route(p.x, p.z, q.x, q.z); this.sp = sp; this.re = 1.5; }
    while (this.path.length > 1 && dist2(this.path[0], p) < 0.35) this.path.shift();
    const w = this.path[0], d = dist2(w, p) || 1;
    this.stuck = p.speed < 0.3 ? this.stuck + dt : 0;
    if (this.stuck > 3) { this.stuck = 0; this.rescued = (this.rescued || 0) + 1; if (sp.slice !== undefined) g.st.slice = sp.slice; g.visit(sp); return NO_INPUT; }
    return { ...NO_INPUT, mx: -(w.x - p.x) / d, mz: (w.z - p.z) / d, yaw: 0, sprint: dist2(q, p) > 12 };
  }
}
