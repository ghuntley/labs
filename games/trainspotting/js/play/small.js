// Short hands-on moments: timing, holding, balancing, rhythm, steadiness, struggle.
import { Game } from '../core/director.js';
import { clamp } from '../core/world.js';
import { P, BPM } from './tuning.js';

class Small extends Game {
  start() {
    const o = this.o; this.controls = { move: false, act: o.verb || 'Go' };
    if (o.anim) this.g.me.pose(o.anim);
    if (o.face) this.g.me.face(o.face);
    if (o.cam) this.g.cam(o.cam); else if (o.cam !== false) this.g.frame(this.g.me, 'mid', { side: o.side ?? 0.9 });
    this.hits = 0; this.miss = 0; this.need = o.n || 3; this.q = 0;
  }
  hit(perfect) {
    this.hits++; this.q += perfect ? 1 : 0.7; const o = this.o;
    this.g.sfx(o.sfx || (perfect ? 'perfect' : 'good'), 1, 1 + this.hits * 0.06);
    if (o.act) this.g.me.act(o.act, 0.6);
    if (o.burst) this.g.burst(o.burst, o.at || this.g.me, 10);
    o.onHit?.(this.hits, perfect, this);
    if (this.need > 1) this.g.count(this.hits, this.need);
    if (this.hits >= this.need) this.win(clamp(this.q / this.need - this.miss * 0.08, 0.2, 1));
  }
  slip() {
    this.miss++; this.g.sfx('bad'); this.g.shake(0.2); this.o.onMiss?.(this.miss, this);
    if (this.miss > (this.o.misses ?? P.timingMisses) + Math.round(this.ease * 6)) this.lose(this.o.why || 'You lost the knack of it');
  }
  stop() { if (this.o.anim) this.g.me.pose('idle'); }
}

// Press as the cursor crosses the zone. { n, verb, period, zone, act, anim, sfx, onHit, onMiss }
export class Timing extends Small {
  start() { super.start(); this.ph = 0; this.v = 0; this.place(); this.help = 'Press as the marker crosses the green.'; if (this.need > 1) this.g.count(0, this.need); }
  place() {
    // every miss widens the zone a little
    const z = Math.min(P.timingZoneMax, this.easier(this.o.zone || P.timingZone) + this.miss * P.timingMissWiden);
    // keep the next zone clear of where the marker is
    for (let i = 0; i < 8; i++) { this.lo = 0.15 + this.rand() * (0.7 - z); this.hi = this.lo + z; if (this.v < this.lo - 0.15 || this.v > this.hi + 0.15) break; }
  }
  update(dt, inp) {
    this.ph += dt / this.easier(this.o.period || P.timingPeriodSec); const u = this.ph % 1; this.v = u < 0.5 ? u * 2 : 2 - u * 2;
    this.g.show({ k: 'timing', v: this.v, lo: this.lo, hi: this.hi, label: this.o.label || '' });
    if (inp.act && this.t > (this.ready ?? P.timingGraceSec)) {
      this.ready = this.t + P.timingCoolSec;
      if (this.v >= this.lo && this.v <= this.hi) { const c = (this.lo + this.hi) / 2; this.place(); this.hit(Math.abs(this.v - c) < P.timingPerfect / 2); }
      else { this.slip(); const c = (this.lo + this.hi) / 2, z = Math.min(P.timingZoneMax, this.hi - this.lo + P.timingMissWiden); this.lo = Math.max(0.05, Math.min(0.95 - z, c - z / 2)); this.hi = this.lo + z; }
    }
  }
  pilot() { return { act: Math.abs(this.v - (this.lo + this.hi) / 2) < 0.04 }; }
}

// Hold to fill. { sec, verb, anim }
export class Hold extends Small {
  start() { super.start(); this.v = 0; this.controls.act = this.o.verb || 'Hold'; }
  update(dt, inp) {
    this.v = clamp(this.v + (inp.held ? dt / this.harder(this.o.sec || P.holdSec) : -dt * P.holdDrainPerSec), 0, 1);
    this.o.onFill?.(this.v, this); this.g.show({ k: 'power', v: this.v, lo: 0.98, hi: 1, label: this.o.label || 'Hold' });
    if (this.v >= 1) { this.g.sfx(this.o.sfx || 'good'); this.win(clamp(1.4 - this.t / ((this.o.sec || P.holdSec) * 3), 0.4, 1)); }
  }
  pilot() { return { held: true }; }
}

// Keep a drifting needle inside the zone. { sec, left, right, label, onLean }
export class Balance extends Small {
  start() { super.start(); this.controls = { move: 'x' }; this.v = 0.1; this.vel = 0; this.fill = 0; this.out = 0; this.sec = this.o.sec || P.balanceSec; }
  update(dt, inp) {
    const z = this.easier(this.o.zone || P.balanceZone);
    this.vel += (Math.sin(this.t * 1.3) + Math.sin(this.t * 2.9 + 1) * 0.6 + this.v) * this.harder(P.balanceDriftPerSec) * dt * 1.5 + (inp.x || 0) * P.balancePushPerSec * dt;
    this.vel *= Math.exp(-1.5 * dt); this.v = clamp(this.v + this.vel * dt, -1, 1);
    if (Math.abs(this.v) < z) this.fill += dt / this.sec; else this.out += dt;
    this.o.onLean?.(this.v, this);
    this.g.show({ k: 'balance', v: this.v, zone: z, label: this.o.label || '', left: this.o.left, right: this.o.right }); this.g.meter('fill', this.o.meter || 'Steady', this.fill);
    if (this.fill >= 1) { this.g.sfx('good'); this.win(1 - this.out / this.sec); } else if (this.out > this.easier(this.sec)) this.lose(this.o.why || 'You lost your balance');
  }
  pilot() { return { x: clamp(-(this.v * 4 + this.vel * 2), -1, 1) }; }
}

// Hit the beats. { bpm, n, lanes (1-3), anim }
export class Rhythm extends Small {
  start() {
    super.start(); this.need = this.o.n || 12; this.lanes = this.o.lanes || 3; let spb = 60 / (this.o.bpm || BPM[this.g.musicName] || 110); if (!this.o.bpm && spb < 0.5) spb *= 2;
    this.controls = this.lanes > 1 ? { move: 'x', act: this.o.verb || 'Hit', lanes: true } : { move: false, act: this.o.verb || 'Hit' };
    this.list = []; for (let i = 0; i < this.need; i++) this.list.push({ t: P.rhythmLeadSec + i * spb * (this.o.gap || 1), lane: this.lanes > 1 ? Math.floor(this.rand() * this.lanes) : 0, hit: 0 });
    this.px = 0;
  }
  update(dt, inp) {
    const win = this.easier(P.rhythmWindowMs / 1000); let lane = -1;
    if (inp.act) lane = this.lanes > 1 ? 1 : 0;
    const sx = Math.abs(inp.x) > 0.5 ? Math.sign(inp.x) : 0; if (sx && sx !== this.px && this.lanes > 1) lane = sx < 0 ? 0 : 2; this.px = sx;
    if (inp.lane !== undefined) lane = inp.lane;
    if (lane >= 0) {
      const b = this.list.find(b => !b.hit && Math.abs(b.t - this.t) < win && b.lane === lane);
      if (b) { b.hit = 1; this.hits++; const pf = Math.abs(b.t - this.t) < P.rhythmPerfectMs / 1000; this.q += pf ? 1 : 0.7; this.g.sfx(this.o.sfx || (pf ? 'perfect' : 'good')); if (this.o.act) this.g.me.act(this.o.act, 0.4); this.o.onHit?.(this.hits, pf, this); }
    }
    for (const b of this.list) if (!b.hit && this.t - b.t > win) { b.hit = -1; this.miss++; this.o.onMiss?.(this.miss, this); }
    this.g.show({ k: 'beats', list: this.list, lanes: this.lanes, now: this.t, lead: P.rhythmLeadSec }); this.g.count(this.hits, this.need);
    if (this.list.every(b => b.hit)) { const s = this.hits / this.need; if (s >= this.harder(this.o.pass ?? 0.5)) this.win(this.q / this.need); else this.lose(this.o.why || 'You lost the beat'); }
  }
  pilot() { const b = this.list.find(b => !b.hit && Math.abs(b.t - this.t) < 0.04); return b ? { lane: b.lane } : {}; }
}

// Ease something along without tripping the alarm: hold to advance, let go when it stirs. { sec, verb, meter, alarm, onFill }
export class Steady extends Small {
  start() { super.start(); this.v = 0; this.noise = 0; this.stir = 0; this.next = 1.5; this.controls.act = this.o.verb || 'Ease'; }
  update(dt, inp) {
    this.next -= dt;
    if (this.next <= 0) { if (this.stir) { this.stir = 0; this.next = 1.4 + this.rand() * 1.6; } else { this.stir = 1; this.next = 1.1 + this.rand() * 0.6; this.stirAt = this.t; this.g.sfx(this.o.warn || 'creak'); this.o.onStir?.(this); } }
    const hot = this.stir && this.t - this.stirAt > 0.3;
    if (inp.held) { this.v += dt * (this.o.sec ? 1 / this.o.sec : P.steadyRatePerSec * 0.5); this.noise += dt * (hot ? this.harder(P.steadyNoisePerSec) : 0.08); }
    else this.noise -= dt * 0.5;
    this.noise = clamp(this.noise, 0, 1); this.o.onFill?.(clamp(this.v, 0, 1), this);
    this.g.meter('fill', this.o.meter || 'Progress', this.v); this.g.meter('noise', this.stir ? `${this.o.alarm || 'Noise'}: stop!` : this.o.alarm || 'Noise', this.noise, { kind: this.stir ? 'bad' : 'warn' });
    if (this.v >= 1) { this.g.sfx('good'); this.win(1 - this.noise * 0.5); } else if (this.noise >= 1) this.lose(this.o.why || 'Too much noise');
  }
  pilot() { return { held: !this.stir }; }
}

// A contest of strength: hold through the surges, ease off between. { sec, verb }
export class Tug extends Small {
  start() { super.start(); this.v = 0.4; this.controls.act = this.o.verb || 'Pull'; }
  update(dt, inp) {
    this.surge = Math.sin(this.t * 3) > -0.2;
    this.v += (inp.held ? (this.surge ? P.tugPushPerSec : -0.1) : -this.harder(P.tugPullPerSec) * 0.5) * dt * (4 / (this.o.sec || 4));
    this.v = clamp(this.v, 0, 1); this.o.onFill?.(this.v, this);
    this.g.show({ k: 'power', v: this.v, lo: 0.95, hi: 1, label: this.surge ? 'Now!' : 'Wait for it' });
    if (this.v >= 1) { this.g.sfx(this.o.sfx || 'good'); this.win(clamp(1.3 - this.t / 12, 0.4, 1)); } else if (this.v <= 0) this.lose(this.o.why || 'It got away from you');
  }
  pilot() { return { held: !!this.surge }; }
}

// Press the shown sequence. { n, keys }
export class Sequence extends Small {
  start() { super.start(); this.keys = this.o.keys || ['left', 'right', 'up', 'act']; this.need = this.o.n || 3; this.roll(); this.controls = { move: true, act: this.o.verb || 'Go' }; this.prev = ''; }
  roll() { this.seq = Array.from({ length: this.o.len || 4 }, () => this.keys[Math.floor(this.rand() * this.keys.length)]); this.at = 0; }
  update(dt, inp) {
    const dir = inp.x > 0.5 ? 'right' : inp.x < -0.5 ? 'left' : inp.y > 0.5 ? 'up' : inp.y < -0.5 ? 'down' : '';
    const k = inp.key || (inp.act ? 'act' : inp.alt ? 'alt' : dir && dir !== this.prev ? dir : ''); this.prev = dir;
    if (k) { if (k === this.seq[this.at]) { this.at++; this.g.sfx('tick', 1, 1 + this.at * 0.1); if (this.at >= this.seq.length) { this.roll(); this.hit(this.miss === 0); } } else { this.at = 0; this.slip(); } }
    if (!this.over) this.g.show({ k: 'keys', list: this.seq, at: this.at, label: this.o.label || '' });
  }
  pilot() { return Math.floor(this.t * 5) !== this.last ? ((this.last = Math.floor(this.t * 5)), { key: this.seq[this.at] }) : {}; }
}
