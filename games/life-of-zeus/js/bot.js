// An autopilot. Drives attract mode, capture, tests and the allied gods offline.
import { T } from './tuning.js';
import { clamp, sign, rng } from './util.js';

export class Bot {
  constructor(w, h = w.me, { skill = 0.85, seed = 3 } = {}) {
    this.w = w; this.h = h; this.skill = skill; this.r = rng(seed * 31 + w.heroes.indexOf(h) + 1);
    this.t = 0; this.holdJump = 0; this.pressCd = 0; this.strafeT = 0; this.fleeT = 0;
  }

  danger(x, y, look = 0.5) {
    // How threatened would the hero be standing at x, y?
    const w = this.w, h = this.h, ox = h.x, oy = h.y; let d = 0;
    h.x = x; h.y = y;
    for (const z of w.hazards) {
      if (z.dmg <= 0) continue;
      const left = z.warn - z.t;
      if (left > look + 0.35) continue;
      if (z.vx) {
        const zx = z.x; let hit = false;
        for (let k = 0; k <= 4; k++) { z.x = zx + z.vx * k * 0.08; if (w.inHazard(z, h, 20)) { hit = true; break; } }
        z.x = zx; if (hit) d += 1;
      } else if (w.inHazard(z, h, 24)) d += left < 0.3 ? 2 : 1;
    }
    for (const o of w.orbs) {
      for (let k = 1; k <= 5; k++) {
        const t = k * 0.08, px = o.x + o.vx * t, py = o.y + o.vy * t - 0.5 * o.g * t * t;
        if (Math.abs(px - x) < 50 && py > y - 20 && py < y + 150) { d += 1; break; }
      }
    }
    for (const f of w.foes) {
      if (f.dead || f.inert) continue;
      if ((f.state === 'wind' || f.state === 'attack') && f.ai === 'melee' && Math.abs(f.x + f.face * 90 - x) < 150 && y < 120) d += 1;
      if (f.ai === 'flyer' && (f.state === 'wind' || f.state === 'attack') && f.tx != null && Math.abs(f.tx - x) < 110 && Math.abs(f.ty - y) < 140) d += 1;
      if (f.kind === 'kampe' && f.state === 'charge' && f.n >= 2 && (f.n === 3 ? Math.abs(f.x - x) < 420 && sign(x - f.x) === f.dir : f.st > 0.7 && Math.abs(f.x - x) < 330) && y < 130) d += 2;
    }
    h.x = ox; h.y = oy;
    return d;
  }

  update(dt = T.stepSec) {
    const w = this.w, h = this.h, I = h.in; this.t += dt; this.pressCd -= dt; this.holdJump -= dt; this.strafeT -= dt; this.fleeT -= dt;
    I.x = 0; I.strike = false; I.down = false; I.jump = this.holdJump > 0;
    if (h.down || w.over) return;
    const press = (k, cd = 0.35) => { if (this.pressCd > 0) return; this.pressCd = cd; I[k + 'P'] = true; if (k === 'jump') { I.jump = true; this.holdJump = 0.4; } };

    if (w.dir?.phase.input) { press('strike', 0.7); return; }
    if (h.frozen) return;
    const F = w.F(h);
    const way = this.wayFn ? this.wayFn() : w.dir?.way();

    // ---- choose where to be
    let gx = null, gy = 0, fight = null, hold = false;
    let best = Infinity;
    for (const f of w.foes) {
      if (!w.targetable(f)) continue;
      const [tx, ty] = w.aimPoint(f);
      let d = Math.hypot(tx - h.x, ty - h.y) + (f.objective ? 250 : 0) - (f.prio || 0) + (f.armor === 'all' ? 600 : 0);
      if (d < best) { best = d; fight = f; }
    }
    const urgent = way?.urgent || way?.hold;
    if (way && (urgent || !fight)) { gx = way.x; gy = way.y; hold = !!way.hold; }
    if (gx == null && h.hp < h.maxHp) { const n = w.pickups.find(p => p.kind === 'nectar'); if (n) { gx = n.x; gy = n.y - 30; } }
    if (gx == null && this.seek) { const s = this.seek(); if (s) { gx = s.x; gy = s.y; } }
    if (gx == null && fight) {
      const [tx, ty] = w.aimPoint(fight);
      if (F.atk === 'wail') { gx = tx - sign(tx - h.x) * 110; gy = Math.max(0, ty - 80); }
      else {
        const want = fight.objective ? 260 : fight.boss || fight.part ? 380 : 330;
        if (this.strafeT <= 0) { this.strafeT = this.r.range(1.5, 3); this.jit = this.r.range(-80, 80); }
        let side = sign(h.x - tx);
        if (tx + side * want < 80 || tx + side * want > w.W - 80) side = -side;
        if (fight.armor === 'front' && fight.guardBreak <= 0 && side === fight.face && Math.abs(tx - h.x) < 260 && h.dashCd <= 0) { I.x = -side; h.face = -side; I.dashP = true; return; }
        gx = clamp(tx + side * (want + (this.jit || 0)), 80, w.W - 80); gy = 0;
        if (Math.abs(gx - h.x) < 70) gx = h.x;
      }
    }
    if (gx == null) {
      const p = w.pickups.filter(p => p.kind !== 'nectar' && p.kind !== 'charge').sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      const idle = !p && w.dir?.idle();
      if (p) { gx = p.x; gy = p.y - 40; }
      else if (idle) { gx = idle.x; gy = idle.y; if (idle.act) press(idle.act, 0.5); }
      else if (way) { gx = way.x; gy = way.y; }
      else gx = this.homeX ?? h.x;
    }
    if (way?.act && Math.abs(way.x - h.x) < 60) press(way.act);

    // ---- move, using platforms as steps
    let mx = gx - h.x, tx = gx;
    const climb = gy - h.y;
    if (climb > 90 && h.ground) {
      // find a step up toward the goal
      const reach = T.jumpHeightU * F.jump * (F.jumps > 1 ? 1.7 : 0.95);
      let step = null, sc = Infinity;
      for (const p of w.plats) {
        if (p.y <= h.y + 20 || p.y - h.y > reach || p.y > gy + 60) continue;
        const c = Math.abs(p.x - gx) + Math.abs(p.x - h.x) * 0.5 - p.y * 0.5;
        if (c < sc) { sc = c; step = p; }
      }
      if (step) {
        const ex = clamp(h.x, step.x - step.w / 2 + 30, step.x + step.w / 2 - 30);
        tx = Math.abs(gx - step.x) < step.w / 2 ? gx : ex; mx = tx - h.x;
        if (Math.abs(h.x - step.x) < step.w / 2 + 120) { press('jump', 0.3); this.air = tx; }
      } else if (Math.abs(mx) < 150) { press('jump', 0.5); this.air = gx; }
    } else if (climb < -90 && h.ground && h.plat) { I.down = true; press('jump', 0.3); }
    if (!h.ground && this.air != null) {
      mx = (Math.abs(gx - this.air) < 400 ? gx : this.air) - h.x;
      if (climb > 20 && h.vy < 100 && h.jumpsLeft > 0) { this.pressCd = 0; press('jump', 0.3); }
    }
    if (h.ground && this.holdJump <= 0) this.air = null;
    I.x = Math.abs(mx) > (hold ? 12 : 24) ? sign(mx) : 0;

    // ---- survive
    if (!h.safe && h.rampage <= 0) {
      const here = this.danger(h.x, h.y);
      if (here > 0 && this.r() < this.skill + 0.1) {
        if (this.fleeT <= 0) {
          let bx = null, bc = Infinity;
          for (const off of [-120, 120, -220, 220, -340, 340, -480, 480, -650, 650]) {
            const x = h.x + off; if (x < 50 || x > w.W - 50) continue;
            const c = this.danger(x, 0, 0.9) * 1000 + Math.abs(off) + Math.abs(x - gx) * 0.2;
            if (c < bc) { bc = c; bx = x; }
          }
          const up = this.danger(h.x, h.y + 190);
          this.fleeX = bx; this.fleeT = 0.3; this.fleeJump = false;
          if (bc >= 1000 || (up === 0 && this.lowThreat())) { this.fleeJump = up === 0 || bc >= 1000; }
          if (this.r() > this.skill) { this.fleeX = null; this.fleeJump = false; this.fleeT = 0.5; }
        }
      }
      if (this.fleeT > 0 && (this.fleeX != null || this.fleeJump)) {
        if (this.fleeJump) {
          if (h.ground) { I.jumpP = true; I.jump = true; this.holdJump = 0.45; }
          else if (h.vy < 0 && h.jumpsLeft > 0 && here > 0) { I.jumpP = true; this.holdJump = 0.4; }
          else if (here > 1 && h.dashCd <= 0 && !h.ground) I.dashP = true;
        } else if (here > 0 || Math.abs(this.fleeX - h.x) > 30) {
          I.x = Math.abs(this.fleeX - h.x) > 15 ? sign(this.fleeX - h.x) : 0;
          if (here > 1 && h.dashCd <= 0 && I.x && Math.abs(this.fleeX - h.x) > 150) I.dashP = true;
        }
      }
    }

    // ---- attack
    if (fight && !(way?.hold && w.vars.gaze)) {
      const [fx, fy] = w.aimPoint(fight), d = Math.hypot(fx - h.x, fy - h.y - 60);
      if (F.atk === 'wail') { if (d < T.wailRadiusU) I.strike = true; }
      else if (d < T.aimRangeU) I.strike = true;
      if (w.canSmite(h) && h.storm >= T.smiteCost && d < (F.smite ? T.smiteRangeU : 280) && h.smiteCd <= 0) {
        const worthy = h.rampage > 0 || fight.boss && fight.armor !== 'all' || fight.part || fight.hp > 60 || w.liveFoes().length >= 3 || h.storm > 95;
        if (worthy && this.r() < 0.08) I.smiteP = true;
      }
    }
  }
  lowThreat() {
    const w = this.w, h = this.h;
    return w.hazards.some(z => z.dmg > 0 && ((z.vx && z.y < 20 && z.h < 130) || (z.shape === 'seg' && Math.abs(z.y - z.y2) < 5 && z.y < 120))) ||
      w.foes.some(f => f.kind === 'kampe' && f.state === 'charge');
  }
}
