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
    if (g.talk) { if (g.talk.t > (this.o.talkS ?? 0.05)) g.advance(); return I; }
    if (g.choice) {
      this.ct = (this.ct || 0) + dt;
      if (this.ct > (this.o.talkS ?? 0.05)) { this.ct = 0; const o = g.choice.k === 'again' ? g.choice.opts[1] : g.choice.opts.find(o => o.g > 0) || g.choice.opts[0]; g.choose(o.i); }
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
      case 'drill': {
        const q = m.gas.find(q => !q.done && q.warn - q.t < 0.8);
        let want = m.vein(m.depth + 0.1);
        if (q && Math.abs(want - q.x) < q.r + 0.1) want = q.x + (q.x > 0 ? -1 : 1) * (q.r + 0.15);
        I.mx = clamp((want - m.x) * 6, -1, 1);
        if (m.heat > 0.8) this.vent = true; else if (m.heat < 0.2) this.vent = false;
        I.act = !this.vent;
        break;
      }
      case 'sneak': {
        const t = m.open[0]; if (!t) break;
        const there = this.toward(I, t, dt, 1.5);
        I.run = false; I.alt = true;
        if (there) { this.far = 0; I.act = true; break; }
        // wait in cover until the way ahead is unwatched
        const guards = m.crew.filter(a => a.pts), danger = (x, z) => guards.some(a => { const d = Math.hypot(a.x - x, a.z - z); return d < 3 || (d < T.sightM * 0.7 && Math.abs(wrap(Math.atan2(x - a.x, z - a.z) - a.yaw)) < 0.8 && !g.L.blocked(a.x, a.z, x, z)); });
        const fx = Math.sin(I.yaw), fz = Math.cos(I.yaw);
        this.waited = this.waited || 0;
        if (m.alert > 0.4) { I.mz = -1; this.waited = 0; }
        else if (!danger(p.x, p.z) && (danger(p.x + fx * 2, p.z + fz * 2) || danger(p.x + fx * 4, p.z + fz * 4)) && this.waited < 12) { I.mz = 0; this.waited += dt; this.far -= dt; }
        else if (!danger(p.x + fx * 3, p.z + fz * 3)) this.waited = Math.max(0, this.waited - dt * 0.5);
        if (!guards.some(a => dist2(a, p) < 13)) I.alt = false;
        break;
      }
      case 'fight': {
        const alive = m.alive.sort((a, b) => dist2(a, p) - dist2(b, p)), f = alive[0]; if (!f) break;
        I.yaw = Math.atan2(f.x - p.x, f.z - p.z);
        const w = alive.find(a => a.st === 'wind' && a.mv !== 'volley' && a.stT > a.wind - 0.15 && dist2(a, p) < (a.mv === 'charge' ? 12 : a.mv === 'slam' ? 6 : 4));
        const z = m.zones.find(z => !z.hit && z.t > z.warn - 0.4 && dist2(z, p) < z.r + 0.5);
        if (w && !this.o.sloppy) { I.altP = true; I.mx = 1; if (w.mv === 'slam') { I.mx = 0; I.mz = -1; } }
        else if (z) { I.altP = true; I.mx = 1; }
        else if (dist2(f, p) > 2.4) I.mz = 1;
        else if (this.cool <= 0 && (f.st !== 'wind' || this.o.sloppy)) {
          if (m.fury >= 100 || ((f.st === 'guard' || f.kind === 'guard' || m.combo === 2) && m.hcd <= 0)) I.useP = true; else I.actP = true;
          this.cool = this.o.sloppy ? 0.5 : 0.3;
        }
        break;
      }
      default: this.road(I, m);
    }
    return I;
  }

  road(I, m) {
    if (!m.started) { I.mz = 1; return; }
    if (m.k === 'fly') { const [x, y] = m.aim(); I.mx = clamp((x - m.off) * 0.4, -1, 1); I.mz = clamp((y - m.up) * 0.4, -1, 1); return; }
    const want = m.line();
    I.mx = clamp((want - m.off) * (m.k === 'climb' ? 2 : 1.2), -1, 1);
    if (Math.abs(I.mx) < 0.08) I.mx = 0;
    if (m.k === 'climb') { I.mz = 1; I.actP = Math.abs(m.beat - Math.round(m.beat)) < 0.05 && m.heaved !== Math.round(m.beat) && m.beat > 0.5; return; }
    I.mz = !this.o.calm && (m.s.chase || m.s.race) && m.str > 40 ? 1 : 0;
    if (m.jumps && m.hop <= 0) {
      const lead = m.v * 0.22;
      if (m.K.obs.some(b => b.bar && b.d - m.d > 0 && b.d - m.d < lead && Math.abs(b.off - m.off) < b.hw + 0.5)) I.actP = true;
    }
    if (!this.o.calm && (m.s.chase ? m.gap < 12 : m.rival && m.lead < 0) && m.str > 60 && m.cd <= 0) I.altP = true;
  }
}
