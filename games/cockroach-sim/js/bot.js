// Nestmate brains. The same planner drives the attract loop and autopilot.
import { T, rng } from './tuning.js';
import { findPath, walkable } from './nav.js';
import { sweepAt } from './layout.js';
import { noInput } from './roach.js';

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  constructor(seed = 1, { skill = 1, hero = false, haul = true } = {}) {
    this.rand = rng(seed);
    this.skill = skill; this.hero = hero; this.haul = haul;
    this.climbs = false;
    this.reset();
  }
  reset() { this.path = []; this.goal = null; this.re = 0; this.task = null; this.stuck = 0; this.idle = 0; this.last = null; this.skip = new Set(); this.taskT = 0; this.wiggle = 0; }

  go(L, r, x, z, inp, dt, stop = 1) {
    if (!this.goal || Math.hypot(this.goal.x - x, this.goal.z - z) > 4 || this.re <= 0) {
      this.goal = { x, z }; this.path = findPath(L, r.x, r.z, x, z); this.re = 2.5;
    }
    this.re -= dt;
    while (this.path.length > 1 && d2(this.path[0], r) < 3.5) this.path.shift();
    const w = this.path[0] ?? { x, z };
    const dx = w.x - r.x, dz = w.z - r.z, d = Math.hypot(dx, dz);
    if (Math.hypot(x - r.x, z - r.z) <= stop) return true;
    if (d > 0.01) { inp.mx = dx / d; inp.mz = dz / d; }
    return false;
  }

  think(g, r, m, dt) {
    const inp = noInput(), c = g.colony, L = g.L;
    if (!m) return inp;
    if (r.down) { if (r.downT > 2.5 || !g.rescuable) inp.actHeld = true; return inp; }
    this.taskT += dt;

    // Unstick
    if (this.last && this.moving) {
      const moved = Math.hypot(r.x - this.last.x, r.z - this.last.z);
      this.stuck = moved < 2 * dt ? this.stuck + dt : Math.max(0, this.stuck - dt);
      if (this.stuck > 0.8) { this.wiggle = 0.5; this.wa = this.rand() * 6.283; this.stuck = 0; this.re = 0; if (this.task?.slot !== undefined) this.skip.add(this.task.slot); this.task = null; inp.leap = m.haul < 0; }
    }
    this.last = { x: r.x, z: r.z };
    this.plan(g, r, m, inp, dt);
    if (this.wiggle > 0) { this.wiggle -= dt; inp.mx = Math.cos(this.wa); inp.mz = Math.sin(this.wa); }
    if (m.haul < 0 || this.hero) this.avoid(g, r, m, inp);
    // Fell off or ended up on top of something: walk off.
    if (r.ground && r.y > L.base(r.x, r.z) + 1.5 && !walkable(L, r.x, r.z) && this.goal) {
      const dx = this.goal.x - r.x, dz = this.goal.z - r.z, d = Math.hypot(dx, dz) || 1; inp.mx = dx / d; inp.mz = dz / d;
    }
    this.moving = Math.hypot(inp.mx, inp.mz) > 0.1;
    return inp;
  }

  plan(g, r, m, inp, dt) {
    const c = g.colony, L = g.L;
    if (c.phase === 'migrate') {
      if (!m.exited) { this.go(L, r, L.exit.x + (this.hero ? 0 : (r.id % 3) * 3 - 3), L.exit.z, inp, dt, 3); inp.dashHeld = r.stamina > 0.3; }
      return;
    }
    if (c.phase !== 'forage') return;

    // Rescue
    let victim = null;
    for (const o of c.members.values()) if (o !== m && o.down && !o.out && !o.noBotSave && d2(o, r) < (o.bot ? 60 : 400)) {
      if (!this.hero && o.bot && g.bots.some(b => b.r !== r && b.ai.task?.kind === 'rescue' && b.ai.task.id === o.id)) continue;
      victim = o; if (!o.bot) break;
    }
    if (victim && Math.abs(victim.y - L.base(victim.x, victim.z)) < 3) {
      if (m.haul >= 0) this.use(g, r, inp, 'drop');
      this.task = { kind: 'rescue', id: victim.id };
      this.go(L, r, victim.x, victim.z, inp, dt, 2.5);
      inp.dashHeld = true;
      return;
    }
    if (this.task?.kind === 'rescue') this.task = null;

    if (m.haul >= 0) {
      this.task = { kind: 'haul' };
      this.go(L, r, L.nest.x, L.nest.z, inp, dt, 2);
      if (this.taskT > 40) { this.use(g, r, inp, 'drop'); this.task = null; this.noHaul = g.time + 20; }
      return;
    }
    if (this.task?.kind === 'haul') { this.task = null; this.noHaul = g.time + (this.hero ? 2 : 25); }

    // Breathe
    if (L.swim && this.hero && r.breath < 0.35) {
      let best = { x: L.nest.x, z: L.nest.z }, bd = d2(L.nest, r);
      for (const d of g.drops) if (d.wait <= 0 && d2(d, r) < bd) { bd = d2(d, r); best = d; }
      this.go(L, r, best.x, best.z, inp, dt, 0.5);
      return;
    }

    const cap = this.hero ? r.cap : T.botCarry;
    if (this.task?.kind === 'home' || m.carry >= cap || (m.carry >= Math.min(cap, c.goal - c.stock) && m.carry > 0)) {
      this.task = { kind: 'home' };
      if (m.carry === 0) { this.task = null; this.idle = this.hero ? 0 : T.botRestSec * (0.6 + this.rand() * 0.8); return; }
      this.go(L, r, L.nest.x, L.nest.z, inp, dt, 2);
      if (this.hero && d2(r, L.nest) > 50 && r.stamina > 0.6) inp.dashHeld = true;
      return;
    }
    if (this.idle > 0) {
      this.idle -= dt;
      const a = g.time * 0.7 + r.id;
      this.go(L, r, L.nest.x + Math.cos(a) * 6, L.nest.z + Math.sin(a) * 5, inp, dt, 1.5);
      inp.mx *= 0.4; inp.mz *= 0.4;
      return;
    }

    // Help a nestmate haul, or start one.
    if (this.haul) {
      let f = null;
      if (this.task?.kind === 'fetch') { f = c.feasts[this.task.i]; if (!f.on || this.taskT > 15) { f = null; this.task = null; this.noHaul = g.time + 10; } }
      if (!f) {
        for (const o of c.feasts) {
          if (!o.on || !o.haulers.length || o.haulers.length > 1) continue;
          const lead = c.members.get(o.haulers[0]);
          if (lead && !lead.bot && d2(o, r) < 200 && !g.bots.some(b => b.r !== r && b.ai.task?.kind === 'fetch')) { f = o; break; }
        }
        if (!f && (this.noHaul ?? 0) < g.time && this.hero && m.carry < 4) {
          let bd = this.hero ? 90 : 70;
          for (const o of c.feasts) if (o.on && !o.haulers.length && d2(o, r) < bd) { bd = d2(o, r); f = o; }
          if (!f) this.noHaul = g.time + 8;
        }
        if (f) { this.task = { kind: 'fetch', i: f.i }; this.taskT = 0; }
      }
      if (f) {
        if (d2(f, r) < T.actRadiusCm + 1) { this.use(g, r, inp, 'grab', f.i); this.taskT = 0; }
        else { this.go(L, r, f.x, f.z, inp, dt, 3); if (f.haulers.length) inp.dashHeld = true; }
        return;
      }
    }

    // Forage
    let k = this.task?.kind === 'crumb' ? c.crumbs[this.task.slot] : null;
    if (!k || k.wait > 0 || k.spot !== this.task.spot || this.taskT > 10) {
      if (k && this.taskT > 10) this.skip.add(this.task.slot);
      let best = -1, bs = Infinity;
      c.crumbs.forEach((q, i) => {
        if (q.wait > 0 || this.skip.has(i)) return;
        const s = L.spots[q.spot];
        if (s.y > L.base(s.x, s.z) + 1.2) return;
        let sc = d2(s, r) + d2(s, L.nest) * 0.25;
        if (!this.hero) {
          if (q.spot < L.trail && c.t < 40) return; // the opening trail is the player's
          if (d2(s, g.p) < 25) sc += 40; // leave the player's pickings alone
          if (g.bots.some(b => b.r !== r && b.ai.task?.slot === i)) sc += 80;
        }
        for (const h of c.hunters) if (d2(h, s) < 25) sc += 30;
        if (sc < bs) { bs = sc; best = i; }
      });
      if (best < 0) {
        this.skip.clear();
        if (m.carry > 0) this.task = { kind: 'home' }; else { this.task = null; this.idle = 1; }
        return;
      }
      this.task = { kind: 'crumb', slot: best, spot: c.crumbs[best].spot }; this.taskT = 0;
      k = c.crumbs[best];
    }
    const s = L.spots[k.spot];
    this.go(L, r, s.x, s.z, inp, dt, 0.5);
  }

  use(g, r, inp, what, i) {
    if (r === g.p) { if (what === 'drop' || ['grab', 'help'].includes(g.context().kind)) inp.act = true; }
    else if (what === 'grab') g.colony.grab(r.id, i);
    else if (what === 'drop') g.colony.drop(r.id);
    else g.colony.hiss(r.id);
  }

  avoid(g, r, m, inp) {
    const c = g.colony, L = g.L;
    const flee = (x, z, dash) => {
      let dx = r.x - x, dz = r.z - z; const d = Math.hypot(dx, dz) || 1;
      inp.mx = dx / d; inp.mz = dz / d;
      if (dash && r.dashCd <= 0 && m.haul < 0) inp.dash = true;
    };
    for (const s of c.slams) {
      if (s.t > s.warn || s.t < (1 - this.skill) * 0.9 + 0.15) continue;
      if (d2(s, r) < s.r + 3) { if (m.haul >= 0) { if (d2(s, r) > s.r - 1) continue; if (this.hero && (s.r - d2(s, r)) / (T.runSpeedCmS * 0.6) > s.warn - s.t) inp.act = true; } flee(s.x + 0.1, s.z, s.warn - s.t < 0.4); return; }
    }
    for (const h of c.hunters) {
      if (h.target !== r.id) continue;
      if (h.state === 'wind' && h.st > T.hunterWindSec - 0.3 + (1 - this.skill) * 0.3) {
        if (m.haul >= 0) { if (this.hero) inp.act = true; return; }
        const sx = Math.cos(h.yaw), sz = -Math.sin(h.yaw);
        inp.mx = sx; inp.mz = sz; if (r.dashCd <= 0 && (this.hero || this.rand() < 0.2)) inp.dash = true;
        return;
      }
      if (h.state === 'chase' && this.hero && r.hissCd <= 0 && d2(h, r) < T.hissRadiusCm && g.context().kind === 'hiss') inp.act = true;
    }
    L.lanes.forEach((lane, i) => {
      if (lane.push) return;
      const sw = sweepAt(lane, c.t, i);
      if (!sw) return;
      const across = lane.axis === 'z' ? r.x : r.z, along = lane.axis === 'z' ? r.z : r.x;
      const ahead = (along - sw.pos) * sw.dir;
      if (ahead < -(lane.len ?? 14) - 2 || ahead > lane.speed * 1.6 + 20 + (lane.len ?? 0)) return;
      const off = across - lane.at, half = lane.width / 2 + 4;
      const comp = lane.axis === 'z' ? 'mx' : 'mz';
      if (Math.abs(off) < half) { inp[comp] = Math.sign(off) || 1; if (ahead < 50 && m.haul < 0 && r.dashCd <= 0) inp.dash = true; }
      else if (Math.abs(off) < half + 8 && inp[comp] * off < 0) inp[comp] = 0;
    });
  }
}
