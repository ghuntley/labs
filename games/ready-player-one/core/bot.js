// An autopilot that plays the campaign through the same inputs a person uses.
// Drives tests, the attract loop and the optional auto-walk assist.
import { T } from './tuning.js';
import { dist, angleTo, wrap } from './util.js';
import { inLine } from './sim.js';
import { botInput } from './arcade.js';

export function inHazard(h, x, z, pad = 0) {
  const d = Math.hypot(x - h.x, z - h.z);
  if (h.shape === 'circle') return d < h.r + pad;
  if (h.shape === 'ring') return d < h.r + pad && d > h.inner - pad;
  if (h.shape === 'cone') return d < h.r + pad && Math.abs(wrap(Math.atan2(x - h.x, z - h.z) - h.a)) < h.arc / 2 + 0.1;
  return inLine({ x, z, r: 0 }, h.x, h.z, h.a, h.r, h.w / 2 + pad);
}

/** Route across the floating discs of a void zone. */
function hops(L, from, to) {
  const D = L.cols.filter(c => c.r && c.y1 === 0);
  const near = o => D.reduce((b, c) => (dist(c, o) - c.r < dist(b, o) - b.r ? c : b), D[0]);
  const s = near(from), e = near(to); if (s === e) return [to];
  const prev = new Map([[s, null]]), q = [s];
  while (q.length) { const c = q.shift(); if (c === e) break; for (const o of D) if (!prev.has(o) && dist(c, o) - c.r - o.r < 6) { prev.set(o, c); q.push(o); } }
  if (!prev.has(e)) return [to];
  const out = []; for (let c = e; c !== s; c = prev.get(c)) out.unshift({ x: c.x, z: c.z, hop: 1, r: c.r });
  out.push(to); return out;
}

export class Bot {
  constructor(o = {}) { this.o = o; this.path = null; this.repath = 0; this.wait = 0; this.stuck = 0; this.warps = 0; this.cool = 0; this.air = false; }
  /** Steer toward a point. */
  walk(g, to, dt, out) {
    const sim = g.sim, p = sim.p, L = sim.L, k = sim.k;
    if (p.fly) {
      const d = dist(p, to), a = angleTo(p, to), up = to.y + 1 - p.y;
      if (up > 0) { out.jump = p.ground; out.jumpHeld = true; }
      if (up < 6 || d > 20) { out.mx = Math.sin(a); out.mz = Math.cos(a); }
      return out;
    }
    this.repath -= dt;
    if (!this.path || this.zone !== L.id || (this.repath <= 0 && (dist(this.to, to) > 2 * k || !L.void && this.repath < -4))) {
      this.zone = L.id; this.to = { x: to.x, z: to.z }; this.repath = 1;
      this.path = L.void ? hops(L, p, to) : L.findPath(p.x, p.z, to.x, to.z) || [{ x: to.x, z: to.z }];
    }
    while (this.path.length > 1 && dist(p, this.path[0]) < (this.path[0].hop ? Math.min(2, this.path[0].r * 0.5) : 0.7 * Math.min(k, 6))) this.path.shift();
    const w = this.path[0], a = angleTo(p, w), d = dist(p, w);
    out.mx = Math.sin(a); out.mz = Math.cos(a); out.sprint = dist(p, to) > 25;
    if (L.void) {
      if (p.ground && L.ground(p.x + out.mx * 0.8, p.z + out.mz * 0.8, p.y) < -100) { out.jump = true; this.air = true; }
      if (this.air) { out.jumpHeld = true; if (p.ground && !out.jump) this.air = false; else if (!p.ground && d < 1) { out.mx = out.mz = 0; } }
    }
    // unstick
    this.stuck += dt;
    if (this.stuck > 2.5) {
      if (this.last && dist(this.last, p) < 1 * k) { this.tries = (this.tries || 0) + 1; this.path = null; out.jump = true; out.jumpHeld = true; if (this.tries > 3 && this.o.warp !== false) { this.warps++; this.onWarp?.(to); sim.place({ x: w.x, z: w.z, y: L.ground(w.x, w.z, (to.y ?? p.y) + 1) }); this.tries = 0; } }
      else this.tries = 0;
      this.last = { x: p.x, z: p.z }; this.stuck = 0;
    }
    return out;
  }
  fight(g, dt, out) {
    const sim = g.sim, p = sim.p, k = sim.k;
    const foes = sim.foes().filter(e => !e.passive && (e.st !== 'idle' || this.o.hunt));
    if (!foes.length) return null;
    foes.sort((a, b) => dist(a, p) - a.r - dist(b, p) + b.r);
    const e = foes[0], d = dist(e, p) - e.r, a = angleTo(p, e); out.aim = a;
    if (p.hp < sim.st.hp * 0.45 && p.heals > 0) { out.press = 'heal'; return out; }
    const hz = sim.hazards.filter(h => !h.dead && h.dur - h.t < 1.1);
    if (hz.some(h => inHazard(h, p.x, p.z, 0.3 * k))) {
      let best = null, bs = 1e9;
      for (let r = 2; r <= 16 && !best; r += 2) for (let i = 0; i < 16; i++) {
        const t = i / 16 * 6.283, x = p.x + Math.sin(t) * r * k, z = p.z + Math.cos(t) * r * k;
        if (sim.hazards.some(h => !h.dead && inHazard(h, x, z, 0.8 * k)) || sim.L.blocked(x, z, p.y, 0.4) || sim.L.ground(x, z, p.y) < p.y - 3 * k) continue;
        const s = r + Math.hypot(x - e.x, z - e.z) / k * 0.3; if (s < bs) { bs = s; best = t; }
      }
      if (best !== null) { out.mx = Math.sin(best); out.mz = Math.cos(best); out.sprint = true; if (hz.some(h => h.dur - h.t < 0.25) && p.dodgeCd <= 0 && p.en > 30) out.press = 'dodge'; return out; }
    }
    for (const s of sim.shots) if (s.team === 1 && dist(s, p) < 4 * k && p.dodgeCd <= 0 && p.en > 50 && this.o.skill !== 0) { out.mx = Math.cos(a); out.mz = -Math.sin(a); out.press = 'dodge'; return out; }
    this.cool -= dt;
    if (this.cool <= 0) {
      const abs = sim.abilities;
      for (let i = abs.length - 1; i >= 0; i--) {
        const ab = abs[i]; if (!sim.unlocked(ab) || p.cd[ab.id] > 0 || p.en < ab.cost + 10) continue;
        if (ab.kind === 'nova' && d > ab.r * k * 0.8) continue;
        if (ab.kind === 'dash' && (d < 4 * k || d > 10 * k || sim.L.void)) continue;
        if (d > 30 * k) continue;
        out.press = 'a' + i; this.cool = 0.6; return out;
      }
    }
    if (d < T.strikeReachM * k * 0.9) { out.fire = true; return out; }
    if (d > 12 * k && p.en > 60 && !sim.L.indoor) out.shoot = true;
    if (d > 14 * k || sim.L.indoor && d > 6) return this.walk(g, e, dt, out);
    out.mx = Math.sin(a); out.mz = Math.cos(a); return out;
  }
  /** Handle whatever dialog is open. */
  modal(g, dt) {
    const m = g.modal, pace = typeof this.o.pace === 'function' ? this.o.pace(m) : this.o.pace ?? 0.05;
    if (m.k === 'game') {
      if (m.phase === 'play') g.tickGame(dt, botInput(m.g));
      else if (m.t > pace) { if (m.phase === 'intro') g.startGame(); else g.endGame(m.g.won ? 'go' : m.fails >= 2 || this.o.skipGames ? 'skip' : 'go'); }
      if (this.o.skipGames && g.modal?.k === 'game') g.endGame('skip');
      return;
    }
    if ((this.wait += dt) < pace) return;
    this.wait = 0;
    if (m.k === 'talk') g.advance();
    else if (m.k === 'choose') g.choose(0);
    else if (m.k === 'quiz') g.answer(m.opts.findIndex(o => o.ok));
    else if (m.k === 'chapter') { while (g.perkPoints && g.pickPerk(g.perkOffer()[0])); g.proceed(false); }
    else g.close();
  }
  input(g, dt) {
    const out = { mx: 0, mz: 0 };
    if (g.modal) { this.path = null; this.modal(g, dt); return out; }
    if (g.sim.p.dead || g.channel) return out;
    const f = this.fight(g, dt, out); if (f) return f;
    const goal = this.o.side && g.sideGoal ? g.sideGoal : g.goal;
    if (!goal) return out;
    if (goal.travel) { if ((this.wait += dt) > 0.3) { this.wait = 0; g.follow(); } return out; }
    if (goal === g.sideGoal && !goal.at) { g.travel(goal.to); return out; }
    if (g.prompt?.story && (!goal.at || dist(g.sim.p, goal.at) < 3.5 * g.sim.k)) { if ((this.wait += dt) > (this.o.dwell ?? 0.1)) { this.wait = 0; out.use = true; } return out; }
    if (goal.at) return this.walk(g, goal.at, dt, out);
    return out;
  }
}
