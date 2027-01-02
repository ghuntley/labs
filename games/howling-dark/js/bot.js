// Autopilot used by the trailer and the tests.
import { NO_INPUT } from './sim.js';
import { dist2, rng } from './util.js';
import { findPath } from './nav.js';

export { findPath };

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = o; this.t = 0; this.cool = 0; this.path = null; this.goal = null; this.talkT = 0; this.r = rng(g.seed + 11); }
  steer(inp, x, z, m = 1) {
    const g = this.g, p = g.p, n = Math.ceil(Math.hypot(x - p.x, z - p.z));
    let open = true; for (let i = 1; i < n && open; i++) if (g.L.blocked(p.x + (x - p.x) * i / n, p.z + (z - p.z) * i / n, 0.45)) open = false;
    if (open) { go(inp, p, x, z, m); return; }
    if (!this.goal || Math.hypot(this.goal.x - x, this.goal.z - z) > 1.5 || this.t - this.pathT > 5 || this.L !== g.L) { this.goal = { x, z }; this.L = g.L; this.path = findPath(g.L, p, this.goal); this.pathT = this.t; }
    while (this.path.length > 1 && dist2(this.path[0], p) < 0.6) this.path.shift();
    let w = this.path[Math.min(2, this.path.length - 1)];
    if (!g.clear(p, w) || g.L.blocked((p.x + w.x) / 2, (p.z + w.z) / 2, 0.3)) w = this.path[0];
    go(inp, p, w.x, w.z, m);
  }
  // Drives dialogue too. Returns an input frame.
  think(dt) {
    const g = this.g, p = g.p, inp = { ...NO_INPUT, yaw: Math.PI };
    this.t += dt; this.cool -= dt;
    if (g.talk) {
      this.talkT += dt;
      if (this.talkT > (this.o.talkS ?? 0)) {
        this.talkT = 0; const l = g.line;
        if (l.menu) {
          const free = l.opts.map((o, i) => i).filter(i => !l.opts[i].used && !l.opts[i].locked);
          let i = free.find(i => l.opts[i].c.ok ?? true);
          if (this.o.wrong && !l.missed && !(g.debate?.miss)) i = free.find(j => l.opts[j].c.ok === false) ?? i;
          if (l.menu === 'choice' && this.o.pick) i = free.find(j => l.opts[j].g === this.o.pick) ?? i;
          g.choose(i);
        }
        else g.advance();
      }
      return inp;
    }
    this.talkT = 0;
    if (g.done || g.failed || g.phase !== 'act') return inp;
    const press = (k, every = 0.2) => { if (this.cool <= 0) { inp[k] = true; this.cool = every; } };
    const k = g.kind;
    if (g.trial) { g.trial.auto(dt, inp); return inp; }
    const stray = this.o.lore && g.pickups.find(q => !q.got && q.kind === 'lore');
    if (stray) { if (this.stray !== stray) { this.stray = stray; this.strayT = 0; } if ((this.strayT += dt) < 15) { this.steer(inp, stray.x, stray.z); inp.sprint = true; return inp; } }
    if (g.guide) { const a = g.guide.a, d = dist2(a, p); if (d > 3) this.steer(inp, a.x, a.z, d > 6 ? 1 : 0.7); return inp; }
    if (g.fighting) {
      const foes = g.alive; if (!foes.length) return inp;
      const ref = g.ward || p, f = foes.reduce((a, b) => (dist2(a, ref) < dist2(b, ref) ? a : b)), d = dist2(f, p) - f.D.r + 0.4;
      const threat = foes.find(e => e.st === 'wind' && !e.siege && e.mv !== 'shoot' && e.mv !== 'barrage' && e.stT > e.wind - 0.14 && (dist2(e, p) < e.D.reach + 2.5 || e.mv === 'charge' || (e.mv === 'quake' && dist2(e, p) < e.rad + 1)));
      const quake = foes.find(e => e.st === 'wind' && e.mv === 'quake');
      for (const h of g.hazards) if (!h.hit && h.t > h.warn - 0.2 && dist2(h, p) < h.r + 0.5 && p.rollCd <= 0) { const a = Math.atan2(p.x - h.x, p.z - h.z); go(inp, p, p.x + Math.sin(a), p.z + Math.cos(a)); inp.dodgeP = true; return inp; }
      if (p.resolve >= 100 && d < 4 && !this.o.clumsy && (g.art.id !== 'stillness' || p.hp < p.maxHp * 0.6)) { inp.artP = true; return inp; }
      if (quake) { const a = Math.atan2(p.x - quake.x, p.z - quake.z); go(inp, p, p.x + Math.sin(a), p.z + Math.cos(a)); if (quake.stT > quake.wind - 0.15) inp.dodgeP = true; return inp; }
      if (threat && (threat.mv === 'cut' || threat.mv === 'flurry') && !this.o.clumsy) { inp.altP = true; return inp; }
      const bolt = g.bolts.find(b => dist2(b, p) < 4);
      if ((threat || bolt) && p.rollCd <= 0 && p.act !== 'roll' && !this.o.clumsy) {
        const src = threat || bolt, a = Math.atan2(src.x - p.x, src.z - p.z) + 1.6;
        go(inp, p, p.x + Math.sin(a), p.z + Math.cos(a)); inp.dodgeP = true; return inp;
      }
      if (d > 1.9) { if (g.clear(p, f)) go(inp, p, f.x, f.z); else this.steer(inp, f.x, f.z); }
      if (p.cd <= 0 && d > 5 && d < 20) press('specialP', 0.3);
      if (this.charge) {
        if (p.act === 'charge' ? !p.full : p.act === 'strike') { inp.act = true; return inp; }
        this.charge = false; return inp;
      }
      if (d < 3.6 && (f.D.armor || f.boss) && f.st === 'chase' && this.cool <= 0 && !p.act && this.r() < 0.5) { this.charge = true; inp.actP = inp.act = true; this.cool = 1.5; return inp; }
      if (d < 3.6) press('actP', 0.22);
      return inp;
    }
    if (k === 'focus') { const F = g.focus; if (F.t > 0 && Math.abs((F.t % F.per) - F.per * 0.75) < 0.04) inp.actP = true; return inp; }
    if (k === 'chase') { const q = g.quarry; if (dist2(q, p) > 4) this.steer(inp, q.x, q.z); inp.sprint = true; return inp; }
    if (k === 'sneak') {
      const m = g.marks[0];
      for (const e of g.actors) {
        if (e.role !== 'guard') continue;
        if (e.glance) { if (e.gs !== 'away') return inp; continue; }
        const ahead = dist2(e, m) < dist2(p, m), d = dist2(e, p);
        if (ahead && d > 8.3 && d < 9.5 && (e.gs !== 'away' || e.gt < 3.5)) return inp;
      }
      this.steer(inp, m.x, m.z); return inp;
    }
    if (k === 'escape') {
      const m = g.marks[0]; this.steer(inp, m.x, m.z); inp.sprint = true;
      for (const h of g.hazards) if (!h.hit && h.t > h.warn - 0.2 && dist2(h, p) < h.r + 0.5) inp.dodgeP = true;
      return inp;
    }
    if (g.near) { press('useP', 0.1); return inp; }
    const open = [...g.pickups.filter(q => !q.got && q.kind === 'mote'), ...g.marks.filter(m => !m.done)];
    if (!open.length) return inp;
    const t = open.reduce((a, b) => (dist2(a, p) < dist2(b, p) ? a : b));
    this.steer(inp, t.x, t.z); inp.sprint = true;
    return inp;
  }
}
// world-space steering with yaw = PI: forward is -z, right is +x
function go(inp, p, x, z, m = 1) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; inp.mx = dx / d * m; inp.mz = -dz / d * m; }
