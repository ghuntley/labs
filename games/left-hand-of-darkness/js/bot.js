// An autopilot that can play every scene. Used by tests, the title screen and capture.
import { NO_INPUT } from './sim.js';
import { T } from './tuning.js';
import { clamp, dist2, wrap } from './util.js';

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = o; this.t = 0; this.cool = 0; }

  // Walk toward a point along a clear route.
  toward(I, to, dt, stop = 1) {
    const g = this.g, p = g.p, d = dist2(p, to);
    if (d < stop) return true;
    if (this.goal !== to || this.rt <= 0) { this.goal = to; this.path = g.L.route(p.x, p.z, to.x, to.z); this.rt = 3; }
    this.rt -= dt;
    while (this.path.length > 1 && dist2(p, this.path[0]) < (g.L.indoor ? 0.5 : 1.3)) this.path.shift();
    const w = this.path[0], yaw = Math.atan2(w.x - p.x, w.z - p.z);
    this.far = (this.far || 0) + dt;
    // a last resort for test runs: never wedge for good
    if (this.far > 40) { this.far = 0; p.x = to.x + 0.8; p.z = to.z; this.warped = (this.warped || 0) + 1; }
    I.yaw = yaw; I.mz = 1; I.run = d > 8;
    return false;
  }

  think(dt) {
    const g = this.g, I = { ...NO_INPUT }; this.t += dt; this.cool -= dt;
    if (g.failed) { if ((this.failT = (this.failT || 0) + dt) > 1) { this.failT = 0; g.retry(); } return I; }
    if (g.talk) { this.ct = 0; if (g.talk.t > (this.o.talkS ?? 0.05)) g.advance(); return I; }
    if (g.choice) {
      this.ct = (this.ct || 0) + dt;
      // a test driver may be given time to answer the opening question itself
      const hold = this.o.holdS && g.choice.k === 'parley' && !g.parley.log.length && !g.parley.tries ? this.o.holdS : (this.o.talkS ?? 0.05);
      if (this.ct > hold) { this.ct = 0; const o = g.choice.k === 'again' ? g.choice.opts[1] : g.choice.opts.find(o => o.g > 0) || g.choice.opts[0]; g.choose(o.i); }
      return I;
    }
    const m = g.mode && g.mode !== g.idle ? g.mode : null;
    if (!m) {
      if (g.explore && !g.loading) {
        const open = g.openSpots.filter(s => !s.opt || this.o.all);
        const sp = (open.length ? open : g.openSpots).sort((a, b) => dist2(a, g.p) - dist2(b, g.p))[0];
        if (sp && this.toward(I, sp, dt, 1.8)) { this.far = 0; if (g.near) I.useP = true; }
      }
      return I;
    }
    const p = g.p;
    switch (m.k) {
      case 'rite':
        if (m.kind === 'hold') I.act = m.y + m.vy * 0.35 < m.band;
        else if (m.kind === 'beat') I.actP = Math.abs(m.x - m.mark) < 0.03;
        else if (m.kind === 'tune') { I.mx = clamp((m.tx - m.cx) * 6, -1, 1); I.mz = clamp((m.ty - m.cy) * 6, -1, 1); }
        else if (m.lit >= 0 && m.lt > 0.3) I.dir = m.lit;
        break;
      case 'sneak': {
        const t = m.open.sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (!t) break;
        if (this.toward(I, t, dt, 1.5)) { this.far = 0; I.act = true; }
        I.run = false;
        if (m.alert > 0.25 || m.shadow?.glance) I.alt = true;
        if (m.alert > 0.6 && !m.tail) { I.mz = -1; }
        break;
      }
      case 'duel': {
        const f = m.alive.sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (!f) break;
        const w = m.alive.find(a => a.st === 'wind' && a.stT > a.wind - 0.15);
        I.yaw = Math.atan2(f.x - p.x, f.z - p.z);
        if (w) { I.altP = true; I.mx = 1; }
        else if (dist2(f, p) > 2.2) I.mz = 1;
        else if (this.cool <= 0 && f.st !== 'wind') { I.actP = true; this.cool = 0.45; }
        break;
      }
      default: this.road(I, m);
    }
    return I;
  }

  road(I, m) {
    const look = m.k === 'trek' ? 18 : m.k === 'drive' ? 45 : 32;
    let want = m.line(m.d, m.off, look);
    if (m.lost && m.mate) want = m.line(m.d, m.mate.mo, 12);
    const rel = m.h - m.bend(m.d), aim = clamp(Math.atan2(want - m.off, m.k === 'trek' ? 6 : 16), -0.8, 0.8) - (m.drift || 0);
    I.mx = clamp(wrap(aim - rel) * 4, -1, 1);
    if (Math.abs(I.mx) < 0.08) I.mx = 0;
    const onBeat = Math.abs(m.beat - Math.round(m.beat)) < 0.04 && m.heaved !== Math.round(m.beat) && m.beat > 0.5;
    if (m.k === 'trek') {
      if (m.camp) { I.act = true; return; }
      I.mz = m.s.chase || m.s.clock || !m.started || (m.str > 60 && !this.o.calm) ? 1 : 0;
      if (m.tired) I.mz = 0;
      // slow down for a sharp turn onto a snow bridge
      if (Math.abs(want - m.off) > 8) I.mz = -1;
      I.actP = onBeat && !this.o.calm;
      if (m.gust.st === 'blow' || (m.gust.st === 'warn' && m.gust.t < 0.3)) { I.alt = true; I.actP = false; }
      if ((m.lost || m.s.blind) && m.callCd <= 0) I.useP = true;
      else if (m.hp < 50 && m.rations > 0 && this.cool <= 0) { I.useP = true; this.cool = 1; }
    } else if (m.k === 'ski') { I.mz = 0.5; }
    else if (m.k === 'drive') { if (m.check && m.check.d - m.d < 40 && m.v > T.checkMps) I.alt = true; else if (!m.check) I.mz = 1; }
    else if (m.k === 'row') { I.actP = onBeat; I.mz = 1; if (m.gust.st === 'warn') { I.alt = true; I.actP = false; } }
    else if (m.k === 'march') { I.mx = clamp((m.slotOff - m.off) * 2, -1, 1); I.mz = clamp(m.slot - m.d, -1, 1); I.actP = onBeat; }
  }
}
