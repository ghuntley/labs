// Stand-ins for the larger games until they are built. Same options, token play.
import { Game, walkTo } from '../core/director.js';
import { dist2 } from '../core/world.js';
import { Hold, Timing } from './small.js';

class Walk extends Game {
  start() {
    const o = this.o, g = this.g; this.controls = { move: true, act: 'Go', run: true };
    const route = o.route ? (typeof o.route === 'string' ? g.path(o.route) : o.route.map(p => g.pos(p))) : null;
    const list = o.items || o.targets || (o.to ? [o.to] : route ? [route[route.length - 1]] : []);
    this.pts = list.map(t => g.pos(t.at || t)).slice(0, 6); if (!this.pts.length) this.pts = [g.w.free(g.near(g.me, 3))];
    this.i = 0; g.mark([this.pts[0]]);
  }
  update(dt, inp) {
    this.g.steer(inp, dt, { run: true });
    if (dist2(this.g.me, this.pts[this.i]) < 2.2 || this.t > 60) { this.i++; this.g.sfx('pickup'); if (this.i >= this.pts.length || this.t > 60) return this.win(0.8); this.g.mark([this.pts[this.i]]); }
  }
  pilot() { return { ...walkTo(this.g, this.pts[this.i]), run: true }; }
}
export const stubWalk = Walk, stubAct = Timing, stubHold = Hold;
