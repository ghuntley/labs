// Autopilot for the attract screen, balance tests and trailer capture.
import { T, TAU, wrapAngle, rng } from './tuning.js';
import { hullDist } from './world.js';
import { SHOTS } from './eras.js';
import { noInput } from './game.js';

export class Bot {
  constructor(seed = 7, { skill = 1, greed = 1 } = {}) {
    this.rand = rng(seed);
    this.skill = skill;
    this.greed = greed;
    this.input = noInput();
    this.t = 0;
    this.aim = 0;
    this.orbit = 1;
    this.wander = 0;
  }

  think(g, dt) {
    const inp = this.input, p = g.p, w = g.world;
    inp.roll = false; inp.firePressed = false; inp.assist = true;
    if (!p.alive) { inp.fire = false; return inp; }
    this.t -= dt;
    if (this.t > 0) return inp;
    this.t = 0.05 + (1 - this.skill) * 0.2;

    // Choose a goal.
    let goal = null, best = Infinity, kind = '';
    for (const c of w.chutes) {
      if (c.hidden || c.owner === g.me) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y) * (c.owner ? 0.4 : 0.75 / this.greed);
      if (d < best && d < 650) { best = d; goal = c; kind = 'chute'; }
    }
    for (const e of w.enemies) {
      if (e.hidden || e.flee) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      const off = Math.abs(wrapAngle(Math.atan2(e.y - p.y, e.x - p.x) - p.a));
      const cost = d + off * 120 + (e.k === 4 ? 200 : 0) - (e.squad ? 80 : 0);
      if (cost < best) { best = cost; goal = e; kind = 'enemy'; }
    }
    if (w.boss && w.phase === 'boss' && (kind !== 'chute' || best > 250)) { goal = w.boss; kind = 'boss'; }

    let want = p.a, fire = false, hold = false;
    if (goal) {
      const dx = goal.x - p.x, dy = goal.y - p.y, d = Math.hypot(dx, dy);
      const to = Math.atan2(dy, dx);
      if (kind === 'chute') { want = to; hold = true; }
      else {
        const t = d / (T.shotSpeed + T.cruiseSpeed);
        const lead = Math.atan2(dy + goal.vy * t, dx + goal.vx * t);
        const hd = hullDist(goal, p.x, p.y);
        const keep = kind === 'boss' ? 110 : goal.len ? 100 : 0;
        if (keep && (hd < keep || (this.backing && hd < keep + 110))) {
          this.backing = true;
          want = to + Math.PI - this.orbit * 0.7;
        } else {
          if (this.backing) this.orbit = -this.orbit;
          this.backing = false;
          want = lead;
        }
        fire = Math.abs(wrapAngle(lead - p.a)) < (kind === 'boss' ? 0.5 : 0.35) && d < 620;
      }
    } else {
      this.wander -= 0.05;
      if (this.wander <= 0) { this.wander = 2; this.aim = (this.rand() < 0.5 ? 0 : Math.PI) + this.rand.range(-0.6, 0.6); }
      want = this.aim;
    }
    if (g.coop) {
      const an = w.anchor, d = Math.hypot(an.x - p.x, an.y - p.y);
      if (d > T.tetherRadius) want = Math.atan2(an.y - p.y, an.x - p.x);
    }

    // Sample headings and score danger along each.
    let pick = want, low = Infinity, danger = 0;
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const a = i === N ? want : (i / N) * TAU;
      const risk = this.risk(g, a);
      if (i === N) danger = risk;
      const cost = risk * 6 * this.skill + Math.abs(wrapAngle(a - want)) * (hold ? 1.2 : 1) + Math.abs(wrapAngle(a - p.a)) * 0.25;
      if (cost < low) { low = cost; pick = a; }
    }
    if (danger > 1.5 && p.rollCd <= 0 && this.risk(g, p.a, 0.3) > 1) inp.roll = true;
    inp.aim = pick;
    inp.fire = fire || (w.shots.some(s => SHOTS[s.k].shootable && Math.abs(wrapAngle(Math.atan2(s.y - p.y, s.x - p.x) - p.a)) < 0.15));
    return inp;
  }

  risk(g, a, horizon = 0.7) {
    const p = g.p, w = g.world;
    let r = 0;
    const turnT = Math.abs(wrapAngle(a - p.a)) / T.turnRateRad;
    for (let t = 0.1; t <= horizon + 1e-6; t += 0.15) {
      const ang = t < turnT ? p.a + wrapAngle(a - p.a) * (t / turnT) : a;
      const x = p.x + Math.cos(ang) * T.cruiseSpeed * t, y = p.y + Math.sin(ang) * T.cruiseSpeed * t;
      for (const s of w.shots) {
        if (s.hidden) continue;
        const d = Math.hypot(s.x + s.vx * t - x, s.y + s.vy * t - y) - SHOTS[s.k].r;
        if (d < 34) r += (1 - d / 34) * 2 * (1.2 - t) * (SHOTS[s.k].shootable && t > 0.3 && Math.abs(wrapAngle(a - Math.atan2(s.y - p.y, s.x - p.x))) < 0.2 ? 0.2 : 1);
      }
      for (const e of w.enemies) {
        if (e.hidden || e.flee) continue;
        const ex = e.x + e.vx * t, ey = e.y + e.vy * t;
        if (Math.abs(ex - x) > 140 || Math.abs(ey - y) > 140) continue;
        const d = hullDist(e, x - e.vx * t, y - e.vy * t);
        if (d < 30) r += (1 - Math.max(0, d) / 30) * 2.5 * (1.2 - t);
      }
      if (w.boss && w.phase === 'boss') {
        const d = hullDist(w.boss, x - w.boss.vx * t, y - w.boss.vy * t);
        if (d < 50) r += (1 - Math.max(0, d) / 50) * 4;
      }
    }
    return r;
  }
}
