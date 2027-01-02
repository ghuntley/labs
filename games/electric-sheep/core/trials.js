// Pure simulations for the action between conversations.
import { T, F } from './tuning.js';
import { rng, clamp } from './rng.js';

// ------------------------------------------------------------------ standoff
// The opponent shifts, sometimes feints, then draws. Fire inside the window.
export class Duel {
  constructor({ seed = 1, hits = 2, hp = 3, ease = 1, feints = T.duelFeintChance, windup = T.duelWindupSec } = {}) {
    this.R = rng(seed); this.need = hits; this.hits = 0; this.hp = this.maxHp = hp;
    this.window = T.duelWindowSec * ease; this.feints = feints; this.windup = windup;
    this.phase = 'wait'; this.t = 0; this.events = []; this.perfect = 0; this.first = true; this.mercy = 0; this.buffer = 0;
    this.next();
  }
  next() {
    this.phase = 'wait'; this.t = 0;
    this.dur = Math.max(0.6, this.windup + this.R.range(-1, 1) * T.duelWindupJitterSec);
    this.feint = !this.first && this.R() < this.feints;
    this.side = this.R.int(-1, 1);
  }
  go(phase, dur) { this.phase = phase; this.t = 0; this.dur = dur; this.events.push(phase); }
  get done() { return this.phase === 'won' || this.phase === 'lost'; }
  get progress() { return clamp(this.t / this.dur, 0, 1); }
  update(dt) {
    if (this.done) return;
    this.t += dt; this.mercy -= dt;
    if (this.buffer > 0) { this.buffer -= dt; if (this.phase === 'draw') { this.buffer = 0; this.fire(); return; } }
    if (this.t < this.dur) return;
    switch (this.phase) {
      case 'wait': this.go(this.feint ? 'feint' : 'aim', this.feint ? 0.55 : 0.45); break;
      case 'feint': this.next(); break;
      case 'aim': this.go('draw', this.window); break;
      case 'draw': this.go('late', T.duelGraceSec); break;
      case 'late':
        if (this.first) { this.first = false; this.events.push('graze'); this.go('recover', T.duelRecoverSec); }
        else this.hurt('shot');
        break;
      case 'recover': case 'struck': case 'hurt':
        if (this.hits >= this.need) this.go('won', 1); else if (this.hp <= 0) this.go('lost', 1); else this.next();
        break;
    }
  }
  hurt(why) {
    this.hp--; this.mercy = T.duelMercySec; this.events.push(why); this.go('hurt', T.duelRecoverSec);
  }
  fire() {
    if (this.done) return 'none';
    if (this.phase === 'draw' || this.phase === 'late') {
      const perfect = this.phase === 'draw' && this.t <= T.duelPerfectSec;
      this.hits++; this.first = false; if (perfect) this.perfect++;
      this.events.push(perfect ? 'perfect' : 'hit'); this.go('struck', T.duelRecoverSec);
      return 'hit';
    }
    if (F.buffer && this.phase === 'aim' && this.dur - this.t <= T.inputBufferMs / 1000) { this.buffer = T.inputBufferMs / 1000 + 0.02; return 'buffered'; }
    if (this.phase === 'wait' || this.phase === 'feint' || this.phase === 'aim') { this.first = false; this.hurt('early'); return 'early'; }
    return 'none';
  }
}

// ------------------------------------------------------------------ flight
export class Flight {
  constructor({ seed = 1, gates = 12, ease = 1, traffic = 0.6 } = {}) {
    const R = this.R = rng(seed);
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.z = 0; this.speed = T.flySpeedMps; this.t = 0;
    this.passed = 0; this.missed = 0; this.bumps = 0; this.chain = 0; this.bestChain = 0; this.mercy = 0; this.events = [];
    this.radius = T.flyGateRadiusM * ease; this.items = [];
    let gx = 0, gy = 0;
    for (let i = 0; i < gates; i++) {
      gx = clamp(gx + R.range(-14, 14), -T.flyLaneHalfW + 6, T.flyLaneHalfW - 6); gy = clamp(gy + R.range(-7, 7), -T.flyLaneHalfH + 4, T.flyLaneHalfH - 4);
      const z = 160 + i * T.flySpacingM;
      this.items.push({ kind: 'gate', x: gx, y: gy, z, i });
      if (i > 0 && R() < traffic) {
        const side = R() < 0.5 ? -1 : 1;
        this.items.push({ kind: 'car', x: clamp(gx + side * R.range(5, 12), -T.flyLaneHalfW, T.flyLaneHalfW), y: clamp(gy + R.range(-4, 4), -T.flyLaneHalfH, T.flyLaneHalfH), z: z - T.flySpacingM / 2, i, hue: R() });
      }
    }
    this.items.sort((a, b) => a.z - b.z);
    this.total = gates; this.length = 160 + gates * T.flySpacingM; this.done = false; this.boost = 0;
  }
  get nextGate() { return this.items.find(i => i.kind === 'gate' && !i.hit); }
  update(dt, ix = 0, iy = 0, boost = false) {
    if (this.done) return;
    this.t += dt; this.mercy -= dt;
    const k = 1 - Math.exp(-T.flyAccelPerSec * dt);
    this.vx += (clamp(ix, -1, 1) * T.flyStrafeMps - this.vx) * k; this.vy += (clamp(iy, -1, 1) * T.flyStrafeMps * 0.7 - this.vy) * k;
    this.x = clamp(this.x + this.vx * dt, -T.flyLaneHalfW, T.flyLaneHalfW); this.y = clamp(this.y + this.vy * dt, -T.flyLaneHalfH, T.flyLaneHalfH);
    this.boost += ((boost ? 1 : 0) - this.boost) * (1 - Math.exp(-4 * dt));
    const target = T.flySpeedMps * (1 + (T.flyBoostMul - 1) * this.boost);
    this.speed += (target - this.speed) * (1 - Math.exp(-2 * dt));
    this.z += this.speed * dt;
    for (const it of this.items) {
      if (it.hit || it.z > this.z) continue;
      it.hit = true; const d = Math.hypot(it.x - this.x, it.y - this.y);
      if (it.kind === 'gate') {
        if (d <= this.radius * T.flyPickScale) { this.passed++; this.chain++; this.bestChain = Math.max(this.bestChain, this.chain); it.ok = true; this.events.push('gate'); }
        else { this.missed++; this.chain = 0; this.events.push('miss'); }
      } else if (d <= 3.2 * T.flyHurtScale + 0.6 && this.mercy <= 0) {
        this.bumps++; this.chain = 0; this.mercy = 1; this.speed *= 0.6; it.ok = true; this.events.push('bump');
      }
    }
    if (this.z >= this.length) { this.done = true; this.events.push('done'); }
  }
  auto() {
    const g = this.nextGate; if (!g) return [0, 0];
    let tx = g.x, ty = g.y;
    const car = this.items.find(i => i.kind === 'car' && !i.hit && i.z - this.z < 50);
    if (car && Math.hypot(car.x - this.x, car.y - this.y) < 6) tx = car.x + (car.x > 0 ? -8 : 8);
    return [clamp((tx - this.x) / 4, -1, 1), clamp((ty - this.y) / 4, -1, 1)];
  }
}

// ------------------------------------------------------------------ ascent
// Three lanes up Mercer's hill. Stones are marked before they fall.
export class Climb {
  constructor({ seed = 1, goal = 40, ease = 1, stones = 1, scripted = 0 } = {}) {
    this.R = rng(seed); this.goal = goal; this.h = 0; this.lane = 1; this.cool = 0; this.mercy = 0; this.t = 0;
    this.rocks = []; this.gap = 2; this.rate = stones / ease; this.struck = 0; this.dodged = 0; this.events = []; this.done = false;
    this.allies = 0; this.queued = false; this.scripted = scripted; this.stagger = 0; this.steps = 0;
  }
  step() {
    if (this.done) return false;
    if (this.stagger > 0) return false;
    if (this.cool > 0) { if (this.cool < T.inputBufferMs / 1000) this.queued = true; return false; }
    this.h = Math.min(this.goal, this.h + T.climbStepM * (1 + Math.min(4, this.allies) * T.climbFusionPerAlly));
    this.cool = T.climbStepCooldownSec; this.steps++; this.events.push('step');
    if (this.h >= this.goal) { this.done = true; this.events.push('done'); }
    return true;
  }
  move(d) { const l = clamp(this.lane + d, 0, 2); if (l === this.lane || this.done) return false; this.lane = l; this.events.push('move'); return true; }
  update(dt) {
    if (this.done) return;
    this.t += dt; this.cool -= dt; this.mercy -= dt; this.stagger -= dt;
    if (this.queued && this.cool <= 0) { this.queued = false; this.step(); }
    this.h = Math.max(0, this.h - T.climbSlideMps * dt);
    this.gap -= dt * this.rate;
    if (this.gap <= 0 && this.rate > 0) {
      this.gap = T.climbStoneGapSec * this.R.range(0.7, 1.3);
      const lane = this.R() < 0.65 ? this.lane : this.R.int(0, 2);
      this.rocks.push({ lane, t: 0, aimed: lane === this.lane }); this.events.push('warn');
    }
    for (const r of this.rocks) {
      r.t += dt;
      if (!r.fell && r.t >= T.climbStoneWarnSec + T.climbStoneFallSec) {
        r.fell = true;
        const fated = this.scripted > 0 && this.h > this.goal * 0.4;
        if ((r.lane === this.lane || fated) && this.mercy <= 0) {
          if (fated) { this.scripted--; r.lane = this.lane; }
          this.struck++; this.h = Math.max(0, this.h - T.climbKnockM); this.mercy = T.climbMercySec; this.stagger = 0.5; this.events.push('struck');
        } else { if (r.aimed) this.dodged++; this.events.push('thud'); }
      }
    }
    this.rocks = this.rocks.filter(r => r.t < T.climbStoneWarnSec + T.climbStoneFallSec + 0.6);
  }
  auto() {
    const danger = l => this.rocks.some(r => !r.fell && r.lane === l);
    if (danger(this.lane)) { const opts = [-1, 1].filter(d => this.lane + d >= 0 && this.lane + d <= 2); const d = opts.find(d => !danger(this.lane + d)) ?? opts[0]; this.move(d); }
    this.step();
  }
}

// ------------------------------------------------------------------ search
// Sweep a detector over the frame. Targets are in 0..1 frame coordinates.
export class Search {
  constructor(targets, { ease = 1 } = {}) { this.targets = targets.map(([x, y]) => ({ x, y, found: false })); this.x = 0.5; this.y = 0.5; this.r = T.searchFindRadius * ease; this.t = 0; this.misses = 0; }
  get left() { return this.targets.filter(t => !t.found); }
  get done() { return this.left.length === 0; }
  nearest() { let b = null, d = 9; for (const t of this.left) { const e = Math.hypot(t.x - this.x, t.y - this.y); if (e < d) { d = e; b = t; } } return [b, d]; }
  get signal() { const [, d] = this.nearest(); return clamp(1 - d / T.searchWarmRadius, 0, 1); }
  probe() {
    const [t, d] = this.nearest();
    if (t && d <= this.r * 1.3) { t.found = true; return t; }
    this.misses++; return null;
  }
}

// ------------------------------------------------------------------ haggle
export class Haggle {
  constructor({ ask, floor, purse, rounds = 4, charm = 0 }) {
    Object.assign(this, { ask, floor: Math.round(floor * (1 - charm * 0.02)), purse, rounds, round: 0, price: ask, done: null, mood: 0 });
  }
  offer(n) {
    if (this.done) return this.done;
    n = Math.round(n); this.round++;
    if (n > this.purse) { this.round--; return 'poor'; }
    if (n >= this.price || n >= this.floor + (this.price - this.floor) * 0.25) { this.price = Math.min(n, this.price); return (this.done = 'deal'); }
    if (n < this.floor * 0.7) this.mood -= 2; else this.mood -= n < this.floor ? 1 : 0;
    this.price = Math.max(this.floor, Math.round((this.price - (this.price - Math.max(n, this.floor)) * 0.45) / 10) * 10);
    if (this.round >= this.rounds || this.mood <= -3) { this.price = Math.max(this.price, this.floor); return (this.done = 'final'); }
    return n < this.floor ? 'insulted' : 'counter';
  }
  accept() { if (this.price > this.purse) return 'poor'; return (this.done = 'deal'); }
}
