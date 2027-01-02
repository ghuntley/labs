// In-place and arena activities. Each has update(dt, input), a `ui` record the HUD
// draws, `prog` 0..1, `done`, and auto() which plays it for the autopilot.
import { T, FEEL } from './tuning.js';
import { clamp, approach } from './util.js';

const ease = g => (g.assist ? T.assistScale : 1);

class Act {
  constructor(g, step) { this.g = g; this.step = step; this.t = 0; this.prog = 0; this.done = false; this.ui = { kind: step.verb }; this.fired = new Set(); this.n = +step.args[0] || 3; this.kind = step.args[1] || ''; this.ui.what = this.kind; this.ui.n = this.n; }
  // Lines keyed by a number fire as progress passes that share of the activity.
  marks(i) { const on = this.step.on; if (on && on[i] && !this.fired.has(i)) { this.fired.add(i); this.g.interject(on[i]); } }
  share() { const on = this.step.on; if (!on) return; const ks = Object.keys(on).map(Number).sort((a, b) => a - b); ks.forEach((k, i) => { if (this.prog >= (i + 0.15) / ks.length) this.marks(k); }); }
  finish() { if (this.done) return; this.done = true; this.prog = 1; if (this.step.on) for (const k of Object.keys(this.step.on)) this.marks(+k); this.g.award(T.ptsAct, 'act'); }
  update(dt, inp) { this.t += dt; this.tick(dt, inp); }
  auto() { return {}; }
}

/** Press on the beat. Misses still creep forward so nobody is stuck. */
class Beat extends Act {
  constructor(g, s) { super(g, s); this.per = T.beatSec * (this.kind === 'hymn' || this.kind === 'sing' ? 1.15 : 1) * (g.assist ? 1.25 : 1); this.next = T.beatLeadSec; this.credit = 0; this.i = 0; this.last = ''; }
  win() { return T.beatGoodMs / 1000 * ease(this.g); }
  hit(q) {
    this.last = q; this.lastT = this.t; this.credit += q === 'miss' ? T.beatMissCredit : 1; this.i++; this.next += this.per;
    this.prog = Math.min(1, this.credit / this.n);
    this.g.emit('beat', { q, kind: this.kind, i: this.i });
    if (q !== 'miss') this.g.award(q === 'perfect' ? T.ptsPerfect : T.ptsGood, q);
    this.marks(this.i);
    if (this.prog >= 1) this.finish();
  }
  tick(dt, inp) {
    const d = this.t - this.next;
    if (inp.act) { if (Math.abs(d) <= this.win()) this.hit(Math.abs(d) <= T.beatPerfectMs / 1000 * ease(this.g) ? 'perfect' : 'good'); else if (d > -this.per * 0.75) this.hit('miss'); }
    else if (d > this.win()) this.hit('miss');
    this.ui.phase = clamp(1 + (this.t - this.next) / this.per, 0, 1.4); this.ui.last = this.t - (this.lastT ?? -9) < 0.5 ? this.last : '';
  }
  auto() { return { act: this.t >= this.next - 0.01 }; }
}

class Hold extends Act {
  tick(dt, inp) {
    const on = inp.hold || (this.g.toggleHold && this.latched);
    if (inp.act && this.g.toggleHold) this.latched = !this.latched;
    this.prog = clamp(this.prog + (on ? dt / (this.n / ease(this.g)) : -dt * 0.6), 0, 1); this.ui.on = !!on;
    if (this.prog >= 1) this.finish();
  }
  auto() { return { hold: true, act: !this.latched }; }
}

/** Keep a drifting needle inside a wandering zone. */
class Focus extends Act {
  constructor(g, s) { super(g, s); this.x = 0.5; this.z = 0.5; this.v = 0; this.ph = g.r() * 6; }
  tick(dt, inp) {
    const half = T.focusZone * ease(this.g) * 0.75; if (inp.act && this.g.toggleHold) this.latched = !this.latched;
    this.z = 0.5 + Math.sin(this.t * 0.7 + this.ph) * 0.22 + Math.sin(this.t * 1.3) * 0.06;
    const push = inp.x || (inp.hold || (this.g.toggleHold && this.latched) ? 1 : 0);
    const drift = (Math.sin(this.t * 1.9 + this.ph) * 0.6 + (inp.x ? 0 : -0.55)) * T.focusDriftPerSec;
    this.v = approach(this.v, push * T.focusPushPerSec + drift, dt * 6);
    this.x = clamp(this.x + this.v * dt * 0.6, 0, 1);
    const inside = Math.abs(this.x - this.z) < half;
    this.prog = clamp(this.prog + (inside ? dt / this.n : -dt * T.focusDrain / this.n), 0, 1);
    Object.assign(this.ui, { x: this.x, z: this.z, half, on: inside });
    if (this.prog >= 1) this.finish();
  }
  auto() { return { x: clamp((this.z - this.x) * 8, -1, 1) || 0.001 }; }
}

/** Stop a swinging meter inside the zone. The zone grows after each miss. */
class Power extends Act {
  constructor(g, s) { super(g, s); this.kind = s.args[0]; this.ui.what = this.kind; this.n = 1; this.zone = T.powerZone * ease(g); this.at = 0.7; this.cool = 0.3; }
  val() { const p = (this.t / T.powerPeriodSec) % 1; return p < 0.5 ? p * 2 : 2 - p * 2; }
  tick(dt, inp) {
    this.cool -= dt; const v = this.val();
    if (inp.act && this.cool <= 0) {
      if (Math.abs(v - this.at) <= this.zone) { this.g.award(T.ptsPerfect, 'perfect'); this.g.emit('power', { ok: true, kind: this.kind }); this.finish(); }
      else { this.g.emit('power', { ok: false, kind: this.kind }); if (FEEL.assistGrow) this.zone = Math.min(0.5, this.zone + T.powerGrow); this.cool = 0.4; }
    }
    Object.assign(this.ui, { x: v, z: this.at, half: this.zone });
  }
  auto() { return { act: this.cool <= 0 && Math.abs(this.val() - this.at) < this.zone * 0.5 }; }
}

class Clock extends Power {
  constructor(g, s) { super(g, s); this.n = +s.args[0]; this.got = 0; this.zone = T.clockGood * ease(g); this.a = 0; this.dir = 1; this.sp = 1 / T.clockPeriodSec; }
  val() { return this.a; }
  tick(dt, inp) {
    this.cool -= dt; this.a = (this.a + dt * this.sp * this.dir + 1) % 1;
    const d = Math.abs(((this.a - this.at + 1.5) % 1) - 0.5);
    if (inp.act && this.cool <= 0) {
      if (d <= this.zone) { this.got++; this.prog = this.got / this.n; this.g.award(T.ptsGood, 'good'); this.g.emit('tick', { ok: true }); this.at = (this.at + 0.37) % 1; this.dir = -this.dir; this.sp *= 1.15; this.zone = T.clockGood * ease(this.g); if (this.got >= this.n) this.finish(); }
      else { this.g.emit('tick', { ok: false }); this.zone = Math.min(0.4, this.zone + 0.05); }
      this.cool = 0.25;
    }
    Object.assign(this.ui, { x: this.a, z: this.at, half: this.zone, n: this.n, got: this.got });
  }
  auto() { return { act: this.cool <= 0 && Math.abs(((this.a - this.at + 1.5) % 1) - 0.5) < this.zone * 0.5 }; }
}

class Mash extends Act {
  constructor(g, s) { super(g, s); this.c = 0; }
  tick(dt, inp) {
    if (inp.act) { this.c += ease(this.g); this.g.emit('mash', { kind: this.kind, i: Math.round(this.c) }); }
    else if (this.g.toggleHold && inp.hold) this.c += dt * 5;
    this.c = Math.max(0, this.c - dt * T.mashDecayPerSec * (this.g.assist ? 0 : 1));
    this.prog = Math.min(1, this.c / this.n);
    if (this.prog >= 1) this.finish();
  }
  auto() { return { act: Math.floor(this.t * 10) !== this.k && ((this.k = Math.floor(this.t * 10)), true) }; }
}

class Wait extends Act {
  tick(dt) { this.prog = Math.min(1, this.t / this.n); this.share(); if (this.prog >= 1) this.finish(); }
}

/** Be still. Moving pauses the count. */
class Still extends Act {
  constructor(g, s) { super(g, s); this.n = Math.min(this.n, T.stillMaxSec + (s.on ? 4 : 0)); }
  tick(dt, inp) {
    const moving = Math.hypot(inp.x || 0, inp.y || 0) > 0.3;
    if (!moving && !this.g.speaking) this.prog = Math.min(1, this.prog + dt / this.n);
    this.ui.on = !moving; this.share();
    if (this.prog >= 1 && !this.g.speaking) this.finish();
  }
}

/** Hold to keep going (rewind, hide under the blanket). */
class Crank extends Act {
  constructor(g, s) { super(g, s); if (s.verb === 'rewind') this.n = Math.min(this.n, 12); }
  tick(dt, inp) {
    if (inp.act && this.g.toggleHold) this.latched = !this.latched;
    const on = inp.hold || this.latched || (inp.y || 0) > 0.5 || (inp.x || 0) < -0.5;
    this.ui.on = !!on;
    if (on) this.prog = Math.min(1, this.prog + dt / this.n * (this.g.speaking ? 0.5 : 1));
    else if (!this.g.speaking) this.prog = Math.max(0, this.prog - dt * (this.step.verb === 'hide' ? T.hideSlip : T.rewindSlip) / this.n);
    this.share();
    if (this.prog >= 1 && !this.g.speaking) this.finish();
  }
  auto() { return { hold: true, act: !this.latched }; }
}

/** Alternate left and right, or press, to climb or wriggle. */
class Alternate extends Act {
  constructor(g, s) { super(g, s); this.c = 0; this.side = 1; this.cool = 0; }
  tick(dt, inp) {
    this.cool -= dt; const x = inp.x || 0;
    if (Math.abs(x) < 0.3) this.armed = true;
    if ((x * this.side > 0.5 && this.armed !== false) || (inp.act && this.cool <= 0)) {
      this.armed = false; this.c++; this.side = -this.side; this.cool = 0.12; this.prog = this.c / this.n;
      this.g.emit('rung', { i: this.c, kind: this.step.verb });
      if (this.c >= this.n) this.finish();
    }
    this.ui.side = this.side;
  }
  auto() { return { act: this.cool <= 0 }; }
}

/** Watch a short pattern of four lights, then repeat it. */
class Memory extends Act {
  constructor(g, s) { super(g, s); this.seq = Array.from({ length: this.n }, (_, i) => (g.r.int(0, 3) + i) % 4); for (let i = 1; i < this.n; i++) if (this.seq[i] === this.seq[i - 1]) this.seq[i] = (this.seq[i] + 1) % 4; this.reset(); this.fails = 0; }
  reset() { this.show = -0.4; this.i = 0; this.lit = -1; this.litT = 0; }
  tick(dt, inp) {
    const per = T.memoryShowSec + T.memoryGapSec;
    if (this.show < this.n * per) {
      this.show += dt; const i = Math.floor(this.show / per), on = this.show >= 0 && i < this.n && this.show - i * per < T.memoryShowSec;
      const lit = on ? this.seq[i] : -1; if (lit >= 0 && lit !== this.lit) this.g.emit('tone', { i: lit }); this.lit = lit; this.ui.watch = true;
    } else {
      this.ui.watch = false; this.litT -= dt; if (this.litT <= 0) this.lit = -1;
      if (inp.pick >= 0 && inp.pick < 4) {
        this.lit = inp.pick; this.litT = 0.25; this.g.emit('tone', { i: inp.pick });
        if (inp.pick === this.seq[this.i]) { this.i++; this.prog = this.i / this.n; if (this.i >= this.n) { this.g.award(T.ptsGood * this.n, 'good'); this.finish(); } }
        else { this.fails++; this.g.emit('wrong', {}); if (this.fails >= 3) this.finish(); else { this.prog = 0; this.reset(); } }
      }
    }
    this.ui.lit = this.lit; this.ui.hint = (this.fails || this.g.assist) && !this.ui.watch ? this.seq[this.i] : -1;
  }
  auto() { return !this.ui.watch && this.litT < 0.1 ? { pick: this.seq[this.i] } : {}; }
}

/** Telegraphed strikes land where you stand. Step or burst clear. */
class Dodge extends Act {
  constructor(g, s) { super(g, s); this.free = true; this.haz = []; this.count = 0; this.gap = 0.8; this.clean = 0; }
  tick(dt) {
    const p = this.g.me, warn = T.dodgeWarnSec * ease(this.g);
    this.gap -= dt;
    if (this.gap <= 0 && this.count < this.n) {
      this.count++; this.gap = warn + T.dodgeGapSec;
      // the first strike lands a little off, to teach
      const off = this.count === 1 ? 1.2 : 0;
      this.haz.push({ x: p.x + off, z: p.z, r: T.dodgeRadiusM, t: 0, warn, kind: this.kind }); this.g.emit('warn', { kind: this.kind });
    }
    for (const h of this.haz) {
      h.t += dt;
      if (!h.hit && h.t >= h.warn) {
        h.hit = true; const inside = Math.hypot(p.x - h.x, p.z - h.z) < h.r * 0.85;
        this.g.emit('strike', { ...h, inside });
        if (inside) this.g.stagger(h); else { this.clean++; this.g.award(T.ptsGood, 'good'); }
        this.prog = this.haz.length && this.count / this.n;
      }
    }
    this.haz = this.haz.filter(h => h.t < h.warn + 0.4);
    if (this.count >= this.n && !this.haz.some(h => !h.hit)) this.finish();
  }
  auto() {
    const h = this.haz.find(h => !h.hit), p = this.g.me; if (!h) return {};
    let dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz); if (d > h.r + 0.6) return {};
    if (d < 0.1) { const c = this.g.center(); dx = c.x - p.x; dz = c.z - p.z; d = Math.hypot(dx, dz) || 1; if (d < 0.5) { dx = 1; dz = 0; d = 1; } }
    return { wx: dx / d, wz: dz / d };
  }
}

export const ACTS = { beat: Beat, hold: Hold, focus: Focus, power: Power, clock: Clock, mash: Mash, wait: Wait, still: Still, rewind: Crank, hide: Crank, climb: Alternate, dance: Alternate, memory: Memory, dodge: Dodge };
