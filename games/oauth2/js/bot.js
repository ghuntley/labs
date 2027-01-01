// Autopilot for rival valets, the attract screen, tests and capture.
import { T } from './tuning.js';
import { rng, clamp } from './util.js';
import * as A from './arena.js';

export class Bot {
  constructor(world, v, { skill = 0.7, seed = 1, idle = 0, fight = true, vip = true, pace = 0 } = {}) {
    // pace > 0 adds human-like dawdling, in seconds per errand.
    Object.assign(this, { w: world, v, skill, fight, vip, pace });
    this.r = rng(seed * 7919 + v.slot);
    this.wait = idle;
    this.think = 0;
    this.goal = null;
    this.react = 0;
    v.slow = 0.72 + 0.28 * skill;
    this.dashT = this.r.range(1, 3);
  }

  update(dt) {
    const { w, v } = this;
    if (w.over) return;
    v.ix = v.iy = 0;
    if (this.wait > 0) { this.wait -= dt; return; }
    this.dashT -= dt;

    if (v.phase === 'draft') {
      this.think -= dt;
      if (this.think > 0) return;
      this.think = (1.15 - this.skill) * 0.9 + 0.12 + this.pace * this.r.range(0.1, 0.25);
      const i = v.offer.findIndex(o => o.need !== o.on);
      if (i >= 0) w.press(v, 'toggle', i); else { w.press(v, 'launch'); this.think = 0.3; }
      return;
    }
    if (v.phase === 'consent') {
      if (!this.tried && v.consentLen - v.pt < 0.15) { this.tried = true; if (this.r() < this.skill * 0.7) w.press(v, 'dash'); }
      return;
    }
    this.tried = false;
    if (v.phase === 'swap') return;

    let tx, ty, stop = 8;
    if (v.phase === 'idle') {
      if (!this.goal || !w.jobs.includes(this.goal) || !w.canTake(v, this.goal)) {
        this.goal = null;
        let best = Infinity;
        for (const j of w.jobs) {
          if (!w.canTake(v, j) || (j.vip && !this.vip)) continue;
          if (w.claims?.get(j) && w.claims.get(j) !== v && w.valets.includes(w.claims.get(j))) continue;
          const d = Math.hypot(j.x - v.x, j.y - v.y) * (j.vip ? 0.5 : 1) + this.r() * 200;
          if (d < best) { best = d; this.goal = j; }
        }
        if (this.goal) { (w.claims ??= new Map()).set(this.goal, v); if (w.claims.size > 30) w.claims.clear(); this.wait = (1 - this.skill) * this.r.range(0.2, 1.2) + this.pace * this.r.range(0.2, 0.5); return; }
      }
      if (this.goal) { tx = this.goal.x; ty = this.goal.y; stop = 0; }
      else { const s = A.SPAWNS[v.slot % 4]; tx = s.x + 60; ty = s.y; stop = 30; }
    } else if (v.phase === 'out') { tx = A.GATE.x; ty = A.GATE.y; stop = 0; }
    else if (v.phase === 'back') { tx = v.door.x; ty = v.door.y; stop = 0; }
    else if (v.phase === 'work') {
      if (v.stolen) {
        const f = v.stolen;
        this.react += dt;
        const d = Math.hypot(f.x - v.x, f.y - v.y);
        if (this.react > 0.5 + (1 - this.skill)) {
          if (!f.loot || d > 420 || this.react > 3.5) { if (v.revokeT <= 0) w.press(v, 'act'); }
          else { this.go(f.x, f.y, 0); if (d < 150) w.press(v, 'dash'); return; }
        }
        return;
      }
      this.react = 0;
      const left = w.tokenLeft(v);
      if (v.refresh && !v.refreshT && v.refreshCd <= 0 && left < 1.2 + this.skill * 1.5 && (v.need - v.got > 1 || left <= 0.05)) w.press(v, 'act');
      let best = null, bd = Infinity;
      for (const u of w.units) {
        if (u.v !== v || u.done) continue;
        const d = Math.hypot(u.x - v.x, u.y - v.y) - (u === this.unit ? 60 : 0);
        if (d < bd) { bd = d; best = u; }
      }
      if (best !== this.unit && this.pace && this.unit) { this.unit = best; this.wait = this.pace * this.r.range(0.02, 0.09); return; }
      this.unit = best;
      if (!best) return;
      tx = best.x; ty = best.y; stop = 0;
    }

    // Join in against raids when one is close or we have nothing in hand.
    if (this.fight && this.raider !== false) {
      let tgt = null, td = v.phase === 'idle' ? 900 : v.phase === 'work' ? 260 : 160;
      for (const f of w.foes) if (f.kind === 'raider' && !f.down && f.mode !== 'leave' && f.mode !== 'ko' && (f.i + v.slot) % 2 === (this.keen ? (f.i + v.slot) % 2 : 0)) {
        const d = Math.hypot(f.x - v.x, f.y - v.y); if (d < td && f.y < 860 && f.x < 1540) { td = d; tgt = f; }
      }
      if (tgt) { this.go(tgt.x, Math.min(tgt.y, 830), 0); if (td < 120 && v.dashCd <= 0) w.press(v, 'dash'); return; }
    }
    // Fight or flee.
    if (this.fight) {
      for (const f of w.foes) {
        if (f.mode === 'ko' || f.mode === 'leave' || f.mode === 'enter') continue;
        const d = Math.hypot(f.x - v.x, f.y - v.y);
        const threat = f.target === v || f.kind === 'raider' || (f.loot && d < 260 && w.helps(f));
        if (!threat) continue;
        if (f.kind === 'forger') continue;
        if (f.kind === 'snoop' && f.target === v) {
          if (v.pkce) continue;
          if (f.loot && d < 500) { this.go(f.x, f.y, 0); if (d < 150) w.press(v, 'dash'); return; }
        }
        if (d < 135 && v.dashCd <= 0 && (f.mode === 'wind' || f.mode === 'lunge' || f.loot || f.kind === 'raider')) {
          f.seen ??= this.r() < this.skill;
          if (f.seen || f.loot) {
            v.ix = (f.x - v.x) / (d || 1); v.iy = (f.y - v.y) / (d || 1);
            w.press(v, 'dash');
            return;
          }
        }
      }
    }
    const d = this.go(tx, ty, stop);
    if (d > 380 && this.dashT <= 0 && v.dashCd <= 0 && Math.hypot(tx - v.x, ty - v.y) > 380) {
      if ((v.phase !== 'work' || !w.foes.some(f => f.target === v))) w.press(v, 'dash');
      this.dashT = this.r.range(0.8, 2.6) * (1.6 - this.skill);
    }
  }

  go(tx, ty, stop) {
    const v = this.v, d = Math.hypot(tx - v.x, ty - v.y);
    if (d <= stop) return d;
    const p = A.route(v.x, v.y, tx, ty);
    const dx = p.x - v.x, dy = p.y - v.y, m = Math.hypot(dx, dy) || 1;
    const k = stop ? clamp(d / 60, 0.3, 1) : 1;
    v.ix = (dx / m) * k; v.iy = (dy / m) * k;
    // Unstick.
    const sp = Math.hypot(v.vx, v.vy);
    this.stuck = sp < 30 && v.stunT <= 0 ? (this.stuck ?? 0) + T.stepSec : 0;
    if (this.stuck > 0.5) { this.wig = this.r() * 6.28; this.wigT = 0.3; this.stuck = 0; }
    if (this.wigT > 0) { this.wigT -= T.stepSec; v.ix = Math.cos(this.wig); v.iy = Math.sin(this.wig); }
    return d;
  }
}
