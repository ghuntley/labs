// An autopilot that can play every scene. Used by tests, the title screen and capture.
import { NO_INPUT } from './sim.js';
import { T } from './tuning.js';
import { clamp, dist2 } from './util.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = o; this.t = 0; this.cool = 0; }

  toward(I, to, dt, stop = 1) {
    const g = this.g, p = g.p, d = dist2(p, to);
    if (d < stop) return true;
    if (this.goal !== to || this.rt <= 0) { this.goal = to; this.path = g.L.route(p.x, p.z, to.x, to.z); this.rt = 3; }
    this.rt -= dt;
    while (this.path.length > 1 && dist2(p, this.path[0]) < (g.L.indoor || g.L.fine ? 0.5 : 1.3)) this.path.shift();
    const w = this.path[0];
    this.far = (this.far || 0) + dt;
    // a last resort for test runs: never wedge for good
    if (this.far > 60) { this.far = 0; p.x = to.x + 0.5; p.z = to.z; this.warped = (this.warped || 0) + 1; }
    I.yaw = Math.atan2(w.x - p.x, w.z - p.z); I.mz = 1; I.run = d > 8;
    return false;
  }
  nearest(list) { return list.slice().sort((a, b) => dist2(a, this.g.p) - dist2(b, this.g.p))[0]; }

  think(dt) {
    const g = this.g, I = { ...NO_INPUT }; this.t += dt; this.cool -= dt;
    if (g.failed) { if ((this.failT = (this.failT || 0) + dt) > 1) { this.failT = 0; g.retry(); } return I; }
    if (g.talk) { if (g.talk.t > (this.o.talkS ?? 0.05)) g.advance(); return I; }
    if (g.choice) {
      this.ct = (this.ct || 0) + dt;
      if (this.ct > (this.o.talkS ?? 0.05)) { this.ct = 0; g.choose((g.choice.opts.find(o => o.g > 0) || g.choice.opts[0]).i); }
      return I;
    }
    const c = g.feed.cards[0];
    if (c && c.t > 2 && !this.o.calm) { if (c.kind === 'ad') { if ((c.n >> 1) % 2 || g.live?.k === 'resist' || !g.feed.accept(c.id)) g.feed.dismiss(c.id); } else if (c.kind !== 'ad') g.feed.accept(c.id); }
    const m = g.live, p = g.p;
    if (!m) {
      if (g.explore && !g.loading) {
        const open = g.openSpots.filter(s => !s.opt || this.o.all);
        const sp = this.nearest(open.length ? open : g.openSpots);
        if (sp && this.toward(I, sp, dt, 1.8)) { this.far = 0; if (g.near) I.useP = true; }
      }
      return I;
    }
    switch (m.k) {
      case 'rite':
        if (m.press) I.act = true;
        else if (m.kind === 'hold') I.act = m.y + m.vy * 0.35 < m.band;
        else if (m.kind === 'beat') I.actP = Math.abs(m.x - m.mark) < 0.03;
        else if (m.kind === 'wait') I.actP = m.ready && m.wt > 0.3;
        else if (m.kind === 'tune') { I.mx = clamp((m.tx - m.cx) * 6, -1, 1); I.mz = clamp((m.ty - m.cy) * 6, -1, 1); }
        else if (m.lit >= 0 && m.lt > 0.3) I.dir = m.lit;
        break;
      case 'roam': case 'maze': {
        const s = this.nearest(m.open); if (!s) break;
        if (this.toward(I, s, dt, m.k === 'maze' ? 0.3 : 1)) { this.far = 0; I.act = true; }
        if (m.chaser && dist2(m.chaser, p) < 3) I.actP = true;
        break;
      }
      case 'resist': {
        const s = m.near || this.nearest(m.open); if (!s) break;
        if (this.toward(I, s, dt, 1.5)) { this.far = 0; I.act = s.k < T.browseNeed + 0.05; }
        break;
      }
      case 'bounce': {
        const f = m.target; if (!f) break;
        I.yaw = Math.atan2(f.x - p.x, f.z - p.z);
        if (m.lunge <= 0 && this.cool <= 0) { I.actP = true; this.cool = 0.5; }
        break;
      }
      case 'swarm': {
        const it = m.items.find(i => !i.bad && i.t > 0.5); if (!it) break;
        I.px = it.x; I.py = it.y; if (this.cool <= 0) { I.actP = true; this.cool = 0.6; }
        break;
      }
      case 'sift': if (m.card && m.card.t > 0.8) { if (m.card.good) I.actP = true; else I.altP = true; } break;
      case 'dance': { const n = m.notes.find(n => !n.done && Math.abs(n.b - m.beat) < 0.06); if (n) I.dir = n.lane; break; }
      case 'fly': {
        const q = m.nextGate; let tx = q ? q.ox : 0, ty = q ? q.oy : 0;
        for (const o of m.obs) {
          const ahead = o.d - m.d; if (o.hit || ahead < 0 || ahead > 45) continue;
          if (Math.hypot(o.ox - m.ox, o.oy - m.oy) < 4.5 || Math.hypot(o.ox - tx, o.oy - ty) < 4) { tx = o.ox + (o.ox > 0 ? -6 : 6); ty = o.oy + (o.oy > 0 ? -3 : 3); break; }
        }
        I.mx = clamp((tx - m.ox) * 0.25, -1, 1); I.mz = clamp((ty - m.oy) * 0.3, -1, 1);
        if (m.gust.st === 'blow') I.mx = clamp(I.mx - m.gust.dir * 0.4, -1, 1);
        I.act = !this.o.calm && m.boost > 60 && q && Math.hypot(q.ox - m.ox, q.oy - m.oy) < 3;
        break;
      }
    }
    return I;
  }
}
