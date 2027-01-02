// Autopilot for the ground simulation. Drives tests, attract mode and capture.
import { blankInput } from './sim.js';
import { dist2, clamp, wrap } from './util.js';

export class Bot {
  constructor(sim, o = {}) { this.sim = sim; this.inp = blankInput(); this.o = o; this.stuck = 0; this.last = { x: 0, z: 0 }; this.side = 0; this.sideT = 0; this.t = 0; this.chk = 0; }
  go(tx, tz, stop = 0.5) {
    const p = this.sim.p, i = this.inp, d = Math.hypot(tx - p.x, tz - p.z);
    if (d < stop) { i.mx = i.mz = 0; return true; }
    let a = Math.atan2(tx - p.x, tz - p.z);
    if (this.sideT > 0) a += this.side;
    else if (this.sim.w.inside(p.x + Math.sin(a) * 1.5, p.z + Math.cos(a) * 1.5, 0.4) && d > 2) {
      for (const o of [0.7, -0.7, 1.3, -1.3]) if (!this.sim.w.inside(p.x + Math.sin(a + o) * 2, p.z + Math.cos(a + o) * 2, 0.4)) { a += o; break; }
    }
    // express world direction in the current yaw frame
    const rel = wrap(a - i.yaw); i.mz = Math.cos(rel); i.mx = -Math.sin(rel);
    return false;
  }
  aim(c) {
    const e = this.sim.eye(), i = this.inp, dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, L = Math.hypot(dx, dy, dz) || 1;
    i.yaw = Math.atan2(dx, dz); i.pitch = Math.asin(clamp(dy / L, -1, 1)); i.aimO = e; i.aimD = { x: dx / L, y: dy / L, z: dz / L };
  }
  step(dt) {
    const s = this.sim, p = s.p, ob = s.obj, i = this.inp; this.t += dt;
    const wasFire = i.fire, wasAlt = i.alt;
    Object.assign(i, { mx: 0, mz: 0, fire: false, alt: false, use: false, sprint: false, jump: false, dodge: false, crouch: false, rally: false, aimO: null, aimD: null, assist: 10, autoRepeat: true });
    if (!ob || ob.done || p.dead) return i;
    this.sideT -= dt; this.chk += dt;
    if (this.chk > 1) { const moved = dist2(p, this.last); if (moved < 0.8 && this.wantMove) { this.stuck++; this.side = (this.stuck % 2 ? 1 : -1) * 1.4; this.sideT = 0.8; if (this.stuck > 3 && this.o.cheat && this.goal) { const f = s.w.free(this.goal.x, this.goal.z); p.x = f.x; p.z = f.z; p.y = s.rules.swim ? p.y : s.w.height(f.x, f.z); this.stuck = 0; } } else this.stuck = 0; this.last = { x: p.x, z: p.z }; this.chk = 0; }
    this.wantMove = false; this.goal = null;
    const walk = (g, stop, run = true) => { this.goal = g; i.yaw = Math.atan2(g.x - p.x, g.z - p.z); const there = this.go(g.x, g.z, stop); this.wantMove = !there; i.sprint = run && !there && dist2(p, g) > 12; return there; };

    const w = p.weapon, foes = s.ents.filter(e => e.team === 'foe' && e.alive && !e.d.capture && (ob.t === 'fight' ? e.wave : !e.d.harmless && e.d.ai !== 'static'));
    const cap = s.ents.find(e => e.alive && e.d?.capture);
    // hazards
    const bub = s.shots.some(q => q.kind === 'bubble' && Math.hypot(q.x - p.x, q.z - p.z) < 25);
    if (bub !== p.crouch && (bub || this.ducked)) { i.crouch = !this.prevC; this.ducked = bub; }
    this.prevC = i.crouch;

    if (foes.length && w.kind !== 'none' && ob.t !== 'hold' && !(ob.t === 'go' && this.o.rush)) {
      const f = foes.reduce((a, b) => (dist2(a, p) < dist2(b, p) ? a : b)), d = dist2(f, p) - f.r, c = s.center(f);
      this.aim(c); this.goal = f;
      if (p.hp < 60 && p.rallyCd <= 0) i.rally = !this.prevR;
      this.prevR = i.rally;
      if (w.kind === 'melee') {
        if (d > 1.8) { this.go(f.x, f.z, 1); this.wantMove = true; i.sprint = d > 10; }
        if (d < 4) i.fire = !wasFire;
        if (f.d.duel && f.st !== 'stun' && (f.st !== 'swing' || f.chain > 0) && (f.pokes >= 1 || f.st === 'wind' || f.chain > 0) && d < 4) i.fire = false;
        if (f.st === 'wind' && f.stT > f.wind - 0.15 && d < 3) { i.alt = true; i.fire = false; }
      } else {
        const range = w.kind === 'beam' ? 50 : w.kind === 'gun' ? Math.min(40, w.range - 5) : 30;
        const los = s.w.sees(s.eye(), c);
        if (d > range || !los) { this.go(f.x, f.z, 2); this.wantMove = true; i.sprint = d > range + 15; }
        else if (d < 8 && f.d.ai === 'melee') { i.mz = -1; }
        else if (f.d.ai !== 'static' && !this.o.still) i.mx = Math.sin(this.t * 0.8) > 0 ? 0.6 : -0.6;
        if (los && d < range + 20) {
          if (w.kind === 'beam') i.fire = !this.cooling;
          if (p.heat > 0.85) this.cooling = true; if (p.heat < 0.3) this.cooling = false;
          if (w.kind === 'gun') i.fire = true;
          if (w.kind === 'bow' || w.kind === 'throw') i.fire = p.draw < (w.kind === 'bow' ? 0.8 : 0.5) && !(p.cd > 0 && !wasFire);
          if ((w.alt === 'grenade' || w.alt === 'rocket') && (f.d.weak || foes.length > 2) && d < (w.alt === 'rocket' ? 100 : 50) && d > 6) i.alt = !wasAlt && p.altCd <= 0.02 && p.nades > 0;
        }
        if (s.rules.swim) { i.jump = c.y > p.y + 1; i.crouch = c.y < p.y - 1; if (f.st === 'charge' && d < 3.5) { i.dodge = true; i.mx = 1; i.mz = 0; } }
      }
      for (const z of s.zones) if (dist2(z, p) < z.r + 0.5) { this.go(p.x + (p.x - z.x) * 3 + 0.1, p.z + (p.z - z.z) * 3, 0); break; }
      if (bub) i.sprint = false;
      return i;
    }
    if (cap) { if (walk(cap, 2)) i.use = true; else if (dist2(cap, p) < 3) i.use = true; return i; }
    if (ob.t === 'hold') { if (ob.goal) { walk(ob.goal, 1, false); if (ob.calm) { i.mz *= 0.5; i.mx *= 0.5; } } return i; }
    if (ob.t === 'escort' && ob.e) { walk(ob.e, 4); return i; }
    const items = s.items.filter(q => !q.done && (q.after === undefined || s.items[q.after]?.done));
    if (p.carry) { if (walk(ob.goal, 2)) i.use = true; return i; }
    const needMore = ob.t === 'carry' || ob.n < ob.need || (ob.t === 'free' && !ob.goal) || (this.o.all && items.length);
    if (items.length && needMore) {
      const it = items.reduce((a, b) => (dist2(a, p) < dist2(b, p) ? a : b));
      if (walk(it, Math.min(1.8, (it.r || 3) * 0.6)) || (p.focus === it)) { i.mx = i.mz = 0; i.use = true; this.wantMove = false; }
      return i;
    }
    if (ob.goal) walk(ob.goal, 0.5);
    if (bub) i.sprint = false;
    return i;
  }
}
