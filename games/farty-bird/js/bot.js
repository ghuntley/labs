// Autopilot shared by rival birds, the attract loop, tests and capture.
// It plays through the same press/release calls a person uses.
import { T, gravity, launch, clamp } from './tuning.js';
import { gateShift, pestY, rng, xAt, speedAt } from './course.js';

const LOOK = 14, TICK = 0.075, SUB = 3;

export class Bot {
  // skill 1 is near flawless; lower skill adds drift, hesitation and lapses.
  constructor(world, bird, { skill = 1, greed = 0.7, seed = 1, mortal = 0, dusty = false } = {}) {
    Object.assign(this, { w: world, b: bird, skill, greed, mortal, dusty });
    this.r = rng(seed * 7919 + 13);
    this.cool = 0;
    this.think = 0;
    this.holdLeft = 0;
    this.bias = 0;
    this.plan = new Map();
    this.lapse = 0;
    this.seen = -1;
    this.goal = null;
    this.margin = 10;
  }

  wants(i, salt = 0) {
    const k = i * 4 + salt;
    if (!this.plan.has(k)) {
      this.plan.set(k, this.r() < this.greed);
      if (this.plan.size > 16) this.plan.delete(this.plan.keys().next().value);
    }
    return this.plan.get(k);
  }

  // Solid spans near the bird for the rollout.
  scan() {
    const { w, b } = this, gs = w.course.gates, out = [];
    for (let i = w.course.indexAt(b.x - 30); i < gs.length && gs[i].x < b.x + 420; i++) {
      if (!b.wrecked.has(gs[i].i)) out.push(gs[i]);
    }
    this.near = out;
    this.pests = w.pestsNear(b.x + 150).filter(p => !b.swatted.has(p.id) && p.x > b.x - 40);
  }

  clear(x, y, t, m, ram) {
    const r = T.hurtRadiusU + m;
    if (y + r > T.skyU + 4) return false;
    if (this.b.inferno > 1.2) return true;
    for (const g of this.near) {
      if (x + r < g.x || x - r > g.x + g.w) continue;
      const s = g.amp ? gateShift(g, t) : 0;
      if (y - r < g.top + s || y + r > g.bottom + s) return false;
      if (g.plug && !ram && !this.b.smashed.has(g.i) && y + r > g.plug.y0 + s && y - r < g.plug.y1 + s) return false;
    }
    if (!ram) for (const p of this.pests) {
      const dx = p.x - x;
      if (dx > 50 || dx < -50) continue;
      const dy = pestY(p, t) - y, rr = r + 16;
      if (dx * dx + dy * dy < rr * rr) return false;
    }
    return true;
  }

  // Depth-first look over toot timings; returns how many ticks survive.
  roll(x0, y, vy, k, sinceTap, first, depthLeft) {
    const { w, b } = this;
    const G = gravity(), h = TICK / SUB;
    let best = k;
    const order = first ? [1, 0] : this.prefer(y, vy, k) ? [1, 0] : [0, 1];
    const opts = depthLeft === LOOK ? [first] : order;
    for (const tap of opts) {
      if (tap && sinceTap < 2 && depthLeft !== LOOK) continue;
      let yy = y, v = tap ? -launch() : vy, ok = true;
      for (let s = 1; s <= SUB; s++) {
        v = Math.min(T.maxFallU, v + G * (v > 0 && T.on.fastFall ? T.fallGravityMul : 1) * h);
        yy += v * h;
        if (yy < T.ceilingU) { yy = T.ceilingU; v = Math.max(0, v); }
        const t = w.t + k * TICK + s * h;
        if (!this.clear(xAt(t) + b.lead, yy, t, this.margin, false)) { ok = false; break; }
      }
      if (!ok) continue;
      if (k + 1 >= LOOK) return LOOK;
      if (--this.budget < 0) return k + 1 + 0.5;
      const got = this.roll(x0, yy, v, k + 1, tap ? 1 : sinceTap + 1, 0, depthLeft - 1);
      if (got >= LOOK) return LOOK;
      if (got > best) best = got;
    }
    return best;
  }

  aimAt(x, t) {
    for (const g of this.near) {
      if (x > g.x + g.w + 10) continue;
      const s = g.amp ? gateShift(g, t) : 0;
      let lo = g.freeTop + s, hi = g.freeBottom + s;
      if (g.plug && this.b.smashed.has(g.i)) { lo = g.top + s; hi = g.bottom + s; }
      else if (g.plug && g.plug.side === 0) {
        if (this.b.y < g.plug.y0) { lo = g.top; hi = g.plug.y0; } else { lo = g.plug.y1; hi = g.bottom; }
      }
      const room = Math.max(0, (hi - lo) / 2 - 72);
      let aim = (lo + hi) / 2 + clamp(this.bias + (this.lane ?? 0) * (room + 14), -room - 8, room + 8);
      if (this.goal && this.goal.x >= 0 && x < this.goal.x + 10 && g.x - this.goal.x >= 0) aim = this.goal.y;
      else if (this.goal?.gate === g.i) aim = clamp(this.goal.y, Math.min(lo + 70, aim), hi - 58);
      return aim;
    }
    return T.skyU / 2;
  }

  prefer(y, vy, k) {
    const t = this.w.t + k * TICK;
    const aim = this.aimAt(xAt(t) + this.b.lead, t);
    return vy > -150 && y + vy * 0.04 > aim + T.hopHeightU * 0.5;
  }

  chooseGoal(g) {
    const { w, b } = this;
    this.goal = null;
    if (!g) return;
    const dist = g.x - b.x;
    if (g.plug && g.kind !== 'fuse' && !b.smashed.has(g.i) && b.gas >= T.ripMinGas && dist > 60 && this.wants(g.i)) {
      this.goal = { x: -1, y: g.cy, ram: g.i, gate: -1 };
      return;
    }
    if (g.kind === 'tunnel' && b.gas >= 50 && dist > 60 && this.wants(g.i)) {
      this.goal = { x: -1, y: g.cy, ram: g.i, gate: -1 };
      return;
    }
    if (dist > 90 && this.wants(g.i, 1)) {
      const prev = w.course.gates[g.i - 1];
      for (const it of prev?.breather ? prev.items : g.items) {
        if (it.inside !== undefined || b.taken.has(it.id) || it.x < b.x + 20 || it.x > b.x + 260) continue;
        if (it.gold !== undefined && w.goldOwner.has(it.gold)) continue;
        this.goal = { x: it.x, y: it.y };
        return;
      }
    }
    if (this.wants(g.i, 2)) {
      if (g.fuse && !b.smashed.has(g.i)) this.goal = { x: -1, y: g.freeBottom - 66, gate: g.i };
      else if (g.snob && !g.plug) this.goal = { x: -1, y: g.freeBottom + gateShift(g, w.t) - 64, gate: g.i };
    }
  }

  startHold(len, gate = -1) {
    this.holdLeft = len;
    this.holdGate = gate;
    this.w.press(this.b);
  }
  endHold() {
    this.w.release(this.b);
    this.holdLeft = 0;
    this.cool = 0.1;
  }

  update(dt = T.stepSec) {
    const { w, b } = this;
    if (!b.alive || w.frozen) { if (b.held) w.release(b); this.holdLeft = 0; this.lapse = 0; return; }
    this.cool -= dt;
    const g = w.course.gates[w.course.indexAt(b.x - T.hurtRadiusU)];
    if (g && g.i !== this.seen) {
      this.seen = g.i;
      this.bias = (this.r() - 0.5) * (16 + 90 * (1 - this.skill));
      if (this.mortal && this.r() < this.mortal) this.lapseAt = 40 + this.r() * 120;
      else this.lapseAt = null;
    }
    if (g && this.lapseAt != null && g.x - b.x < this.lapseAt) { this.lapse = 0.9; this.lapseAt = null; this.lapseUp = this.r() < 0.4; }
    if (this.lapse > 0) {
      this.lapse -= dt;
      if (b.held) this.endHold();
      if (this.lapseUp && this.cool <= 0) { w.press(b); w.release(b); this.cool = 0.16; }
      return;
    }

    if (b.held) {
      this.holdLeft -= dt;
      const hg = w.course.gates[this.holdGate];
      if (hg && hg.plug && b.smashed.has(hg.i) && !this.dusty) this.holdLeft = 0;
      if (this.holdLeft <= 0 || (!b.ripping && b.ripLock) || (!b.ripping && b.heldFor > 0.4)) this.endHold();
      return;
    }
    if (b.ripping) return;
    if (this.cool > 0) return;
    this.think -= dt;
    if (this.think > 0) return;
    this.think = 1 / 60;
    this.scan();
    this.chooseGoal(g);

    const speed = speedAt(w.t);
    if (this.goal?.ram !== undefined && g) {
      const dist = g.x - b.x;
      if (dist < 200 && Math.abs(b.y - this.w.ripAimY(g, b)) < 230) {
        this.startHold(g.kind === 'tunnel' ? (g.w + dist) / speed : this.dusty ? 1.0 : 0.9, g.i);
        return;
      }
    } else if (this.dusty && g && b.gas > 50 && g.x - b.x > 150 && b.y > 110 && this.wants(g.i, 3) && this.r() < 0.05 && this.rivalBehind()) {
      this.startHold(0.8);
      return;
    }

    const want = this.prefer(b.y, b.vy, 0) ? 1 : 0;
    let pick = want, best = -1;
    for (const m of [8 + 6 * this.skill, 2]) {
      this.margin = m;
      for (const opt of [want, 1 - want]) {
        this.budget = m > 2 ? 220 : 500;
        const got = this.roll(b.x, b.y, b.vy, 0, 2, opt, LOOK);
        if (got > best) { best = got; pick = opt; }
        if (got >= LOOK) break;
      }
      if (best >= LOOK) break;
    }
    if (pick) {
      w.press(b);
      w.release(b);
      this.cool = 0.14 + (1 - this.skill) * 0.1 * this.r();
    }
  }

  rivalBehind() {
    return this.w.birds.some(o => o !== this.b && o.alive && o.x < this.b.x - 30 && Math.abs(o.y - this.b.y) < 130);
  }
}
