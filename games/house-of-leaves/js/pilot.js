// Plays the game by itself: used by tests, attract mode and capture.
import { noInput } from './sim.js';
import { dist } from './util.js';
import { T } from './tuning.js';
import { offBeat, frameTarget } from './pieces.js';
import { inZone } from './combat.js';

export class Pilot {
  constructor(o = {}) { this.o = o; this.path = null; this.re = 0; this.cool = 0; this.goal = null; this.stuck = 0; this.lx = 0; this.lz = 0; this.wait = 0; }
  walk(g, I, tx, tz, dt, stopAt = 0.3) {
    const p = g.p, d = Math.hypot(tx - p.x, tz - p.z);
    if (d < stopAt) return true;
    this.re -= dt;
    if (this.re <= 0 || !this.goal || Math.hypot(this.goal.x - tx, this.goal.z - tz) > 1.5) { this.re = 0.8; this.goal = { x: tx, z: tz }; this.path = g.L.findPath(p.x, p.z, tx, tz) || [{ x: tx, z: tz }]; }
    while (this.path.length > 1 && dist(p, this.path[0]) < 0.45) this.path.shift();
    const w = this.path[0] || { x: tx, z: tz }, dx = w.x - p.x, dz = w.z - p.z, l = Math.hypot(dx, dz) || 1;
    I.mx = dx / l; I.mz = dz / l; I.sprint = d > 8;
    // wedged on furniture: sidestep
    this.stuck = p.speed < 0.6 ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.5);
    if (this.stuck > 0.6) { const s = Math.floor(g.t / 2) % 2 ? 1 : -1; I.mx = -dz / l * s - dx / l * 0.3; I.mz = dx / l * s - dz / l * 0.3; if (this.stuck > 1.3) { this.stuck = 0; this.re = 0; } }
    return false;
  }
  input(g, dt) {
    const I = noInput(), p = g.p; this.cool -= dt;
    if (g.choice) { this.wait += dt; if (this.wait > (this.o.think ?? 0.5)) { this.wait = 0; I.pick = (this.o.pick || 0) % g.choice.opts.length; } return I; }
    if (g.ending) { if (this.o.skip) I.skipAll = true; return I; }
    if (p.st === 'down') return I;
    if (this.o.skip && g.line && g.line.t > 0.02) g.skipLine();
    const s = g.step; if (!s) return I;
    const press = k => { if (this.cool <= 0) { I[k] = true; this.cool = this.o.gap ?? 0.12; } };

    // threats
    let foe = null, fd = 1e9;
    for (const f of g.foes) { if (f.dead || !f.aware || f.D.immortal) continue; const d = dist(f, p) - f.r; if (d < fd) { fd = d; foe = f; } }
    for (const f of g.foes) {
      if (f.dead || f.st !== 'wind' || !f.tele || f.wind - f.stT > 0.16) continue;
      const t = f.tele; let danger = false;
      if (t.shape === 'disc') danger = Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.4;
      else if (t.shape === 'lane') { const dx = Math.sin(t.yaw), dz = Math.cos(t.yaw), rx = p.x - t.x, rz = p.z - t.z, al = rx * dx + rz * dz; danger = al > -0.5 && al < t.len && Math.abs(rx * dz - rz * dx) < t.w + 0.5; if (danger) { I.mx = dz; I.mz = -dx; } }
      if (danger && p.dodgeCd <= 0 && !this.o.reckless) { if (!I.mx && !I.mz) { const a = Math.atan2(p.x - f.x, p.z - f.z) + 1.2; I.mx = Math.sin(a); I.mz = Math.cos(a); } I.dodge = true; return I; }
    }
    for (const w of g.waves) { const gap = dist(w, p) - w.r; if (!w.hit && gap > 0 && gap < 1.6 && p.dodgeCd <= 0) { const a = Math.atan2(w.x - p.x, w.z - p.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.dodge = true; return I; } }
    for (const z of g.zones) if (z.shape === 'lane') { if (inZone(z, p) && z.dur - z.t < 0.6) { const a = z.yaw + 1.57; I.mx = Math.sin(a); I.mz = Math.cos(a); if (z.dur - z.t < 0.15) I.dodge = true; return I; } continue; } else if (dist(z, p) < z.r + 0.3 && z.dur - z.t < (z.hazard ? 1.2 : 0.5)) { const a = Math.atan2(p.x - z.x, p.z - z.z); I.mx = Math.sin(a); I.mz = Math.cos(a); if (z.dur - z.t < 0.15) I.dodge = true; return I; }
    for (const sh of g.shots) if (!sh.mine && dist(sh, p) < 2.2 && p.dodgeCd <= 0) { I.mx = -sh.vz / 9; I.mz = sh.vx / 9; I.dodge = true; return I; }

    if (g.staged) return I;
    if (g.framing) return I;
    if (s.type === 'rhythm' && s.on) { if (p.st === 'use' && s.clock > 0.3 && Math.abs(offBeat(s)) < 0.03 + (this.o.sloppy || 0)) press('use'); return I; }
    const fighting = foe && !s.flee && !s.sneak && !p.carry && (s.type === 'fight' && s.wave >= 0 || s.type === 'hold' && s.started && fd < 7 || fd < 5);
    if (fighting) {
      const a = Math.atan2(foe.x - p.x, foe.z - p.z); I.aim = a;
      if (s.type === 'hold' && dist(p, s.pos) > (s.r || 6) + 2) { this.walk(g, I, s.pos.x, s.pos.z, dt); return I; }
      if (p.riposte > 0 && fd < 5) { press('strike'); if (I.strike) return I; }
      if (p.charge >= T.flashCost && fd < 7 && (foe.exposed <= 0) && (foe.D.armor || foe.D.veiled || foe.D.boss || (foe.st === 'wind' && p.charge > 80))) { press('flash'); if (I.flash) return I; }
      if (p.flares > 0 && fd < 6 && !g.flares.length && (foe.D.boss || g.foes.filter(f => !f.dead && f.aware).length > 3)) { press('flare'); if (I.flare) return I; }
      if (fd > 1.5) this.walk(g, I, foe.x, foe.z, dt, 0.5);
      else { I.mx = Math.sin(a) * 0.15; I.mz = Math.cos(a) * 0.15; press('strike'); }
      if (fd <= 2.2 && fd > 1.5) press('strike');
      return I;
    }
    if (g.listening) { if (this.o.skip) g.skipLine(); return I; }
    let tgt = g.target();
    if (s.frame) { const f = frameTarget(g); if (f && dist(f, p) < 8) { press('flash'); return I; } }
    if (this.o.pages && !p.carry && !s.sneak && !(s.on)) { const pg = g.objs.find(o => o.kind === 'page' && !o.done && dist(o, p) < (this.o.pages === true ? 1e9 : this.o.pages)); if (pg && !s.flee) tgt = pg; }
    if (!tgt) return I;
    const d = dist(p, tgt);
    if (tgt.kind) {
      const how = tgt.how || 'use';
      if (p.st === 'use') return I;
      if (how === 'use') { if (this.walk(g, I, tgt.x, tgt.z, dt, 1.5) || (g.focus === tgt && d < 2)) { I.mx = I.mz = 0; if (g.focus) press('use'); else this.walk(g, I, tgt.x, tgt.z, dt, 0.2); } }
      else if (how === 'frame') this.walk(g, I, tgt.x, tgt.z, dt, 3);
      else if (how === 'flash') { if (d < 7 && g.L.sight(p.x, p.z, tgt.x, tgt.z)) { I.aim = Math.atan2(tgt.x - p.x, tgt.z - p.z); press('flash'); } else this.walk(g, I, tgt.x, tgt.z, dt, 3); }
      else if (how === 'call') { if (this.walk(g, I, tgt.x, tgt.z, dt, 4)) press('call'); }
      else if (how === 'strike') { if (this.walk(g, I, tgt.x, tgt.z, dt, 1.8)) { I.aim = Math.atan2(tgt.x - p.x, tgt.z - p.z); press('strike'); } }
      return I;
    }
    if (s.type === 'hold' && s.started) { this.walk(g, I, s.pos.x, s.pos.z, dt, 2); return I; }
    if (s.type === 'escort' && s.following && !s.carry && dist(p, s.npc) > 7) return I;
    if (s.type === 'lead') { this.walk(g, I, tgt.x, tgt.z, dt, 3); I.sprint = !!s.fast; return I; }
    if (s.watch) {
      const w = s.watch, dw = dist(w, p);
      // hold still while it looks this way, unless time is getting on
      if (dw < T.watchSeeM && (s.seen || dw < 3) && s.t < 25 && (s.caught || 0) < 2) { if (dw < 3.5) { const a = Math.atan2(p.x - w.x, p.z - w.z); I.mx = Math.sin(a); I.mz = Math.cos(a); } return I; }
      this.walk(g, I, tgt.x, tgt.z, dt, 0.5); I.sprint = s.t > 25; return I;
    }
    this.walk(g, I, tgt.x, tgt.z, dt, 0.5);
    if (s.flee) I.sprint = true;
    return I;
  }
}
