// The kinds of play inside the story. Pure simulation, driven at a fixed step.
import { T, FEEL } from './tuning.js';
import { clamp, damp, rng, hashStr, smooth, noise, dist2, course, FLIGHT_M, turn } from './util.js';
import { crewOf, crewName, CREW } from './cast.js';

const shuffle = (r, a) => { for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class Engine {
  constructor(g, def) {
    this.g = g; this.def = def; this.cfg = def.cfg; this.kind = def.engine; this.mode = def.cfg.mode || '';
    this.r = rng(hashStr(def.id) + g.fails * 31);
    this.D = g.diff;
    this.ease = FEEL.adaptive ? Math.min(0.45, g.fails * 0.15) : 0;
    this.lenient = this.D.window * (1 + this.ease);
    this.drain = this.D.drain * (1 - this.ease);
    this.pace = this.D.pace * (1 - this.ease * 0.5);
    this.t = 0; this.progress = 0; this.over = null; this.misses = 0; this.streak = 0;
    this.ctl = 'aim'; // how it is played: aim, tap, move, choose
    this.lead = 0.02;
  }
  get boost() { return this.g.courage > 0 ? 1 + T.courageBoost : 1; }
  get quick() { return this.g.quick > 1; }
  emit(type, o) { this.g.emit(type, o); }
  win() { if (this.over) return; this.over = 'won'; this.progress = 1; }
  lose(why) { if (this.over || this.g.god) return; this.over = 'lost'; this.why = why; }
  good(n, why, perfect) { this.streak++; this.g.add(n, why); if (perfect) this.g.stats.perfect++; }
  bad() { this.streak = 0; this.misses++; }
  setLives(n) { this.lives = this.maxLives = Math.max(2, n + this.D.lives + this.g.fails); }
  hurtLife(why) { this.bad(); if (!this.g.god) this.lives--; if (this.lives <= 0) this.lose(why); }
  // Stretch n rounds so that the spoken lines fit.
  rounds(n, each) { return this.quick ? n : Math.max(n, Math.min(n * 2, Math.ceil(this.g.cueTime(this.def) / each))); }
  aid() {}
  get count() { return ''; }
  get warn() { return ''; }
  get gauges() { return []; }
  get trouble() { return this.lives !== undefined && this.lives <= 1; }
}

// ------------------------------------------------------------------ hold
// Keep a wandering needle inside a band. Holding pushes it up, letting go lets it fall.
const LOST = { revive: 'Your heart faltered', laser: 'The beam wandered off', still: 'You moved' };
class Hold extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg; this.ctl = 'tap'; this.look = c.look || '';
    this.need = Math.max(c.time || 8, g.cueTime(def) * 0.85); this.plan = g.planCues(def, this.need);
    this.zone = clamp((c.zone || 0.3) * this.lenient, 0.15, 0.6);
    this.v = 0.5; this.vel = 0; this.c = 0.5; this.grip = 1; this.inside = true; this.outT = 0; this.shoveT = T.holdShoveEveryS; this.warnT = 0; this.dir = 1; this.tick = 0; this.started = false;
    this.seed = this.r.int(1, 999); this.label = c.label || 'Hold';
  }
  get half() { return this.zone / 2 * (this.g.courage > 0 ? 1.3 : 1); }
  get count() { return `${Math.round(this.progress * 100)}%`; }
  get warn() { return this.grip < 0.35 ? 'Slipping' : ''; }
  get trouble() { return this.grip < 0.35; }
  step(dt, inp) {
    this.t += dt;
    const drift = (this.cfg.drift || 0.6) * this.pace;
    if (inp.act) this.started = true;
    if (!this.started && this.t < 4) return;
    this.started = true; this.run = (this.run || 0) + dt;
    const target = 0.5 + (noise(this.run * T.holdDriftPerS * 2.2 * drift, 0.5, this.seed) - 0.5) * 1.3 * (this.look === 'still' ? 0.6 : 1);
    this.c = damp(this.c, clamp(target, this.half + 0.05, 0.95 - this.half), 2.5, dt);
    this.vel = damp(this.vel, (inp.act ? T.holdRisePerS : -T.holdFallPerS) * 0.6, T.holdInertiaPerS, dt);
    this.v += this.vel * dt;
    if (this.cfg.shove) {
      this.shoveT -= dt * this.pace;
      if (this.shoveT < T.holdShoveWarnS && !this.warnT) { this.warnT = 1; this.dir = this.v > 0.5 ? -1 : 1; this.emit('warn'); }
      if (this.shoveT <= 0) { this.warnT = 0; this.shoveT = T.holdShoveEveryS * this.r.range(0.8, 1.3); this.vel += this.dir * T.holdShove * 5 * Math.min(1.2, this.drain); this.emit('shove', { dir: this.dir }); }
    }
    if (this.v < 0 || this.v > 1) { this.v = clamp(this.v, 0, 1); this.vel = 0; }
    const off = Math.abs(this.v - this.c), was = this.inside;
    this.inside = off <= this.half;
    if (this.inside !== was) this.emit(this.inside ? 'in' : 'out');
    if (this.inside) {
      this.outT = 0;
      const perfect = off < this.half * T.holdPerfectFrac;
      this.progress = Math.min(1, this.progress + dt / this.need * this.boost * (perfect ? 1.15 : 1));
      this.grip = Math.min(1, this.grip + dt * 0.12);
      this.tick += dt; if (this.tick > 1) { this.tick = 0; this.good(perfect ? T.scorePerfect : T.scoreHit, '', perfect); this.emit('steady', { perfect, streak: this.streak }); }
    } else {
      this.outT += dt;
      if (this.outT > T.holdMercyS && this.run > T.holdGraceS) {
        if (this.streak) this.bad();
        this.grip -= T.holdDrainPerS * this.drain * dt;
        if (this.g.god) this.grip = Math.max(0.3, this.grip);
        if (this.grip <= 0) { this.grip = 0; this.lose(LOST[this.look] || (this.cfg.shove ? 'Your grip slipped' : 'You lost your composure')); }
      }
    }
    if (this.progress >= 1) this.win();
  }
  aid(k) { this.grip = Math.min(1, this.grip + k * 2); }
  bot() { return { act: this.v + this.vel * 0.12 < this.c }; }
}

// ------------------------------------------------------------------ conclusions
// Shared by reading and synthesis: weigh what was seen, then choose what it means.
class Reason extends Engine {
  constructor(g, def) {
    super(g, def);
    this.words = def.words || []; this.notes = []; this.k = -1; this.q = null; this.wait = 0; this.after = null;
    this.setLives(T.quizLives);
  }
  get subject() { return null; }
  ask() {
    this.k++; this.ctl = 'choose';
    if (this.k >= this.def.asks.length) { this.q = null; this.win(); return; }
    const a = this.def.asks[this.k];
    this.q = { id: 'q' + this.k, who: this.heading, text: a.q || a.t, line: a, notes: this.notes.slice(), opts: shuffle(this.r, a.a.map((t, i) => ({ i, t }))), out: new Set(), clean: true };
    this.emit('ask', { line: a });
  }
  later(s, f) { this.wait = this.quick ? 0.05 : s; this.after = f; }
  waiting(dt) { if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0 && this.after) { const f = this.after; this.after = null; f(); } return true; } return false; }
  answer(i) {
    const q = this.q; if (!q || this.wait > 0 || this.over || q.out.has(i) || !q.opts.some(o => o.i === i)) return;
    if (i === 0) {
      this.g.stats.quiz++; this.good(q.clean ? T.scoreQuiz : T.scoreQuiz / 2, q.clean ? 'Insight' : '', q.clean);
      this.emit('right', { i }); this.later(T.quizRightS, () => this.ask());
    } else {
      q.clean = false; q.out.add(i); this.emit('wrong', { i });
      this.hurtLife(this.kind === 'read' ? 'You misread the topology' : 'The synthesis fell apart');
      this.later(T.quizWrongS * 0.5, null);
    }
  }
  reason(dt, inp) { if (this.waiting(dt)) return; if (inp.pick !== undefined && inp.pick >= 0) this.answer(inp.pick); }
  aid() { if (this.q && this.q.out.size < this.q.opts.length - 2) { this.credit = (this.credit || 0) + 0.25; if (this.credit >= 1) { this.credit = 0; const o = this.q.opts.find(o => o.i && !this.q.out.has(o.i)); this.q.out.add(o.i); this.emit('wrong', { i: o.i, quiet: true }); } } }
  think(s = 1.2) { this.bt = (this.bt || 0) + 1 / 60; if (this.bt > (this.quick ? 0.2 : s) && this.wait <= 0) { this.bt = 0; return true; } return false; }
  bot() { return this.q && this.think() ? { pick: 0 } : {}; }
}

// Tells surface on a subject for a moment. Catch them, then say what they mean.
const SPOTS = [[0, 0.55], [-0.45, 0.25], [0.45, 0.25], [0, 0.3], [-0.35, -0.35], [0.35, -0.35], [0, -0.1], [-0.6, 0.6], [0.6, 0.6]];
class Read extends Reason {
  constructor(g, def) {
    super(g, def);
    this.ctl = 'tap'; this.need = this.cfg.tells || 3; this.got = 0; this.tell = null; this.gap = 0.8; this.slips = 0; this.n = 0;
    this.heading = { signal: 'Signal analysis', specimen: 'Specimen analysis', self: 'Self-examination' }[this.mode] || 'Topology';
    this.spots = shuffle(this.r, SPOTS.slice());
  }
  get subject() { const w = this.cfg.who || []; return w[Math.min(w.length - 1, Math.max(0, this.k))] || null; }
  get count() { return this.q || this.k >= 0 ? 'Draw the conclusion' : `${this.got} of ${this.need} tells caught`; }
  get showLives() { return this.k >= 0; }
  spawn() {
    const hard = !!this.cfg.hard, [x, y] = this.spots[this.n % this.spots.length];
    const decoy = hard && this.n > 0 && !this.lastDecoy && this.r() < T.tellDecoyChance && this.D.pace >= 1;
    this.lastDecoy = decoy; this.n++;
    const life = T.tellShowS * (hard ? T.tellHardK : 1) * this.lenient * (1 + Math.min(1, this.slips / T.tellMercyAfter) * 0.6) * (this.g.courage > 0 ? 1.3 : 1);
    this.tell = { id: this.n, x: x + this.r.range(-0.08, 0.08), y: y + this.r.range(-0.08, 0.08), t: 0, life, decoy };
    this.emit('tell', { tell: this.tell });
  }
  step(dt, inp) {
    this.t += dt;
    if (this.k >= 0) { this.progress = 0.6 + 0.4 * Math.min(1, this.k / this.def.asks.length); this.reason(dt, inp); return; }
    if (this.waiting(dt)) return;
    if (!this.tell) { this.gap -= dt; if (this.gap <= 0) this.spawn(); if (inp.actP) this.buf = T.bufferMs / 1000; else this.buf = (this.buf || 0) - dt; return; }
    const s = this.tell; s.t += dt;
    const hit = inp.actP || (FEEL.buffer && this.buf > 0 && !s.decoy); this.buf = 0;
    if (hit) {
      this.tell = null; this.gap = T.tellGapS * this.r.range(0.7, 1.4);
      if (s.decoy) { this.bad(); this.emit('miss', { why: 'Noise, not signal' }); return; }
      const perfect = s.t < s.life * T.tellPerfectFrac, word = this.words[this.got % (this.words.length || 1)] || '';
      this.got++; this.notes.push(word); this.good(T.scorePick + (perfect ? T.scorePerfect : 0), '', perfect);
      this.emit('caught', { tell: s, word, perfect, streak: this.streak });
      this.progress = 0.6 * this.got / this.need;
      if (this.got >= this.need) this.later(1.3, () => this.ask());
    } else if (s.t > s.life) {
      this.tell = null; this.gap = T.tellGapS;
      if (s.decoy) { this.good(T.scoreHit); this.emit('passed'); }
      else { this.bad(); this.slips++; this.emit('miss', { why: 'It slipped past' }); }
    }
  }
  bot() { if (this.k >= 0) return super.bot(); const s = this.tell; return { actP: !!s && !s.decoy && s.t > s.life * 0.3 }; }
}

// Weigh each piece of evidence, then draw the conclusion.
class Synth extends Reason {
  constructor(g, def) {
    super(g, def); this.ctl = 'choose'; this.heading = 'Synthesis'; this.lead = 0.1;
    this.order = shuffle(this.r, this.words.map((_, i) => i)); this.board();
  }
  board() {
    const left = this.order.filter(i => !this.notes.includes(this.words[i]));
    if (!left.length) { this.ask(); return; }
    this.q = { id: 'w' + this.notes.length, who: 'Evidence', text: this.notes.length ? 'What else bears on this?' : 'Weigh each piece of evidence.', notes: this.notes.slice(), opts: left.map(i => ({ i, t: this.words[i], weigh: true })), out: new Set(), weigh: true };
    this.emit('board');
  }
  get count() { return this.k >= 0 ? `Conclusion ${Math.min(this.k + 1, this.def.asks.length)} of ${this.def.asks.length}` : `${this.notes.length} of ${this.words.length} weighed`; }
  get showLives() { return this.k >= 0; }
  step(dt, inp) {
    this.t += dt;
    const n = this.words.length + this.def.asks.length;
    this.progress = Math.min(0.999, (this.notes.length + Math.max(0, this.k)) / n);
    if (this.k >= 0) { this.reason(dt, inp); return; }
    if (this.waiting(dt)) return;
    if (inp.pick >= 0 && this.q.opts.some(o => o.i === inp.pick)) {
      this.notes.push(this.words[inp.pick]); this.good(T.scoreHit); this.emit('weigh', { i: inp.pick, n: this.notes.length });
      this.later(T.weighS, () => this.board());
    }
  }
  bot() { if (this.k >= 0) return super.bot(); return this.think(0.8) ? { pick: this.q.opts[0].i } : {}; }
}

// ------------------------------------------------------------------ aiming
// A reticle in a field running from -1 to 1 on both axes, y up.
class Aim extends Engine {
  constructor(g, def) { super(g, def); this.ax = 0; this.ay = 0; this.avx = 0; this.avy = 0; }
  steer(dt, inp, k = 1) {
    if (inp.aim) { this.ax = clamp(inp.aim[0], -1, 1); this.ay = clamp(inp.aim[1], -1, 1); this.avx = this.avy = 0; return; }
    const sp = T.aimPerS * k;
    this.avx = damp(this.avx, (inp.mx || 0) * sp, T.aimAccelPerS, dt); this.avy = damp(this.avy, (inp.mz || 0) * sp, T.aimAccelPerS, dt);
    this.ax = clamp(this.ax + this.avx * dt, -1, 1); this.ay = clamp(this.ay + this.avy * dt, -1, 1);
  }
  off(o) { return Math.hypot(o.x - this.ax, o.y - this.ay); }
  toward(o, k = 5) { return { mx: clamp((o.x - this.ax) * k, -1, 1), mz: clamp((o.y - this.ay) * k, -1, 1) }; }
  far(min = 0.7, lim = 0.8) {
    let p; for (let i = 0; i < 30; i++) { p = { x: this.r.range(-lim, lim), y: this.r.range(-lim, lim) }; if (this.off(p) > min) break; }
    return p;
  }
}

// Hunt for a hidden signal by its strength, then hold the lock.
const DRIFTS = { mirror: 1.6, scan: 1.5, radio: 1.2, tap: 1.3, cloak: 1.0, diffraction: 0.8, sweep: 0.5, memory: 0.6 };
class Tune extends Aim {
  constructor(g, def) {
    super(g, def); this.label = this.cfg.label || 'Lock';
    this.n = this.rounds(this.cfg.n || 3, T.tunePerS * 1.5); this.got = 0; this.fixed = [];
    this.plan = g.planCues(def, this.n * T.tunePerS * 1.4);
    this.drift = (DRIFTS[this.mode] || 0) * T.tuneDriftPerS * this.pace;
    this.open = this.mode === 'sky' || this.mode === 'radar'; // these show their targets
    this.next();
  }
  get radius() { return T.tuneRadius * Math.sqrt(this.lenient) * (this.g.courage > 0 ? 1.3 : 1); }
  get count() { return `${this.got} of ${this.n} fixed`; }
  get trouble() { return this.age > 14; }
  next() {
    let p = this.far(0.8);
    if (this.mode === 'sky') { const c = [[-0.6, 0.5], [0.6, 0.4], [0, -0.5], [-0.5, -0.5], [0.6, -0.4], [0, 0.7]][this.got % 6]; p = { x: c[0], y: c[1] }; }
    this.tg = { ...p, cx: p.x, cy: p.y, ph: this.r() * 6.28 }; this.lock = 0; this.age = 0; this.sig = 0; this.on = false; this.guide = 0; this.reveal = this.open ? 1 : 0;
  }
  step(dt, inp) {
    this.t += dt; this.age += dt; this.steer(dt, inp);
    const s = this.tg;
    if (this.drift) { s.x = clamp(s.cx + Math.sin(this.age * this.drift * 4 + s.ph) * 0.18, -0.9, 0.9); s.y = clamp(s.cy + Math.cos(this.age * this.drift * 3 + s.ph) * 0.14, -0.9, 0.9); }
    const d = this.off(s), was = this.on;
    this.sig = clamp(1 - d / 1.3, 0, 1) ** 1.5; this.on = d < this.radius;
    if (this.on !== was) this.emit(this.on ? 'in' : 'out');
    // resting on the signal locks it slowly; holding locks it fast
    if (this.on) this.lock += dt / T.tuneLockS * (inp.act ? 1 : 0.4) * this.boost; else this.lock = Math.max(0, this.lock - dt * T.tuneDecayPerS);
    this.dirx = (s.x - this.ax) / (d || 1); this.diry = (s.y - this.ay) / (d || 1); this.guide = this.open || this.on ? 0 : clamp((this.age - T.tuneGuideS) / 3, 0, 1);
    this.reveal = this.open ? 1 : clamp(Math.max(smooth((this.sig - 0.55) / 0.35), (this.age - T.tuneHintS) / 6, this.g.courage > 0 ? 0.6 : 0), 0, 1);
    if (this.lock >= 1) {
      const perfect = this.age < 4; this.got++; this.fixed.push({ x: s.x, y: s.y });
      this.good(T.scorePick + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('locked', { x: s.x, y: s.y, perfect, streak: this.streak });
      if (this.got >= this.n) { this.win(); return; }
      this.next();
    }
    this.progress = Math.min(0.999, (this.got + this.lock) / this.n);
  }
  aid(k) { this.age += k * 20; }
  bot() { return { ...this.toward(this.tg), act: this.on }; }
}

// Reach for what the eyes do not report.
class Blind extends Aim {
  constructor(g, def) {
    super(g, def); this.n = this.cfg.n || 4; this.got = 0; this.tries = 0; this.setLives(T.blindLives);
    this.label = this.mode === 'will' ? 'Decide' : this.mode === 'saccade' ? 'Catch' : 'Reach';
    if (this.mode === 'will') { this.ctl = 'tap'; this.maxLives = 0; this.lives = undefined; }
    this.plan = g.planCues(def, this.n * 4);
    this.shown = null; this.next();
  }
  get radius() { return T.blindRadius * Math.sqrt(this.lenient) * (1 + this.misses * 0.08); }
  get count() { return `${this.got} of ${this.n}`; }
  next() {
    this.tg = this.far(0.7, 0.75); this.age = -T.blindWaitS * (this.quick ? 0.2 : 1); this.pull = 0; this.seen = this.mode === 'saccade' ? { ...this.tg } : null; this.moved = false; this.charge = 0;
    if (this.mode === 'saccade') this.age = 0;
  }
  step(dt, inp) {
    this.t += dt; this.age += dt;
    if (this.shown) { this.shown.t += dt; if (this.shown.t > 1) this.shown = null; }
    if (this.mode === 'will') {
      // the readiness potential builds before any decision is felt
      if (this.age < 0) return;
      this.charge = Math.min(1, this.charge + dt / 1.8);
      if (this.charge > 0.4 && !this.pre) { this.pre = true; this.emit('pre'); }
      if ((inp.actP && this.age > T.willMinS) || this.age > 8) {
        this.got++; this.pre = false; this.good(T.scorePick); this.emit('caught', { word: `Motor cortex led by ${300 + this.r.int(0, 250)} ms`, streak: this.streak });
        this.progress = Math.min(0.999, this.got / this.n);
        if (this.got >= this.n) this.win(); else this.next();
      }
      return;
    }
    const x0 = this.ax, y0 = this.ay; this.steer(dt, inp);
    if (this.age < 0) { this.pull = 0; return; }
    if (!this.live) { this.live = true; this.emit('tell', {}); }
    if (this.mode === 'saccade') {
      // it moves only while the eyes move
      const mv = Math.hypot(this.ax - x0, this.ay - y0);
      if (!this.moved && ((mv > 0.004 || inp.actP) && this.age > 0.6 || this.age > T.saccadeS * 1.5)) {
        this.moved = true; this.from = { ...this.tg }; const a = this.r() * 6.28;
        this.tg = { x: clamp(this.tg.x + Math.cos(a) * 0.55, -0.85, 0.85), y: clamp(this.tg.y + Math.sin(a) * 0.55, -0.85, 0.85) };
        if (Math.hypot(this.tg.x - this.from.x, this.tg.y - this.from.y) < 0.3) this.tg = { x: this.from.x * 0.2, y: this.from.y * 0.2 };
        this.seen = null; this.emit('saccade'); return;
      }
      if (!this.moved) return;
    }
    const d = this.off(this.tg); this.pull = clamp(1 - d / 1.4, 0, 1);
    this.dirx = (this.tg.x - this.ax) / (d || 1); this.diry = (this.tg.y - this.ay) / (d || 1);
    if (inp.actP) {
      this.tries++;
      const ok = d < this.radius * (this.g.courage > 0 ? 1.3 : 1);
      this.shown = { x: this.tg.x, y: this.tg.y, t: 0, ok };
      if (ok) { this.got++; const perfect = d < this.radius * 0.45; this.good(T.scorePick + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('caught', { perfect, streak: this.streak, x: this.tg.x, y: this.tg.y }); }
      else { this.emit('miss', { why: 'Nothing there' }); this.hurtLife('Your hand found only empty air'); }
      this.live = false; this.progress = Math.min(0.999, this.got / this.n);
      if (this.got >= this.n) { this.win(); return; }
      if (!this.over) this.next();
    }
  }
  aid() { if (this.lives !== undefined && this.lives < this.maxLives) { this.credit = (this.credit || 0) + 0.5; if (this.credit >= 1) { this.credit = 0; this.lives++; } } }
  bot() {
    if (this.mode === 'will') return { actP: this.age > 1.6 };
    if (this.age < 0) return {};
    if (this.mode === 'saccade' && !this.moved) return this.age > 0.7 ? this.toward(this.tg) : {};
    return { ...this.toward(this.tg), actP: this.off(this.tg) < this.radius * 0.4 };
  }
}

// Track targets and fire.
class Guard extends Aim {
  constructor(g, def) {
    super(g, def); this.label = 'Fire';
    this.n = this.rounds(this.cfg.n || 8, 2.2); this.got = 0; this.foes = []; this.cd = 0; this.spawnT = 0.5; this.id = 0; this.shots = 0;
    this.setLives(T.guardLives); this.plan = g.planCues(def, this.n * 1.8);
  }
  get radius() { return T.guardRadius * Math.sqrt(this.lenient); }
  get count() { return `${this.got} of ${this.n} ${this.mode === 'calibrate' ? 'calibrated' : 'stopped'}`; }
  get warn() { return this.foes.some(f => f.t / f.life > 0.75) ? (this.mode === 'spine' ? 'Boarders closing' : this.mode === 'space' ? 'Escaping' : '') : ''; }
  spawn() {
    const a = this.r() * 6.28, life = T.guardLifeS / this.pace * (this.mode === 'calibrate' ? 1.2 : 1);
    let f;
    if (this.mode === 'space') f = { x: Math.cos(a) * 0.95, y: Math.sin(a) * 0.8, tx: this.r.range(-0.25, 0.25), ty: this.r.range(-0.1, 0.3) }; // fleeing toward Rorschach
    else if (this.mode === 'spine') f = { x: this.r.range(-0.15, 0.15), y: this.r.range(-0.15, 0.2), tx: Math.cos(a) * 0.75, ty: Math.sin(a) * 0.7 };
    else f = { x: this.r.range(-0.8, 0.8), y: this.r.range(-0.7, 0.7), tx: this.r.range(-0.8, 0.8), ty: this.r.range(-0.7, 0.7) };
    this.foes.push({ id: ++this.id, x0: f.x, y0: f.y, ...f, t: 0, life, ph: this.r() * 6.28 });
    this.emit('spawn');
  }
  get target() { let b = null, bd = 1e9; for (const f of this.foes) { const d = this.off(f); if (d < bd) { bd = d; b = f; } } return b; }
  step(dt, inp) {
    this.t += dt; this.cd -= dt; this.steer(dt, inp, 1.2);
    this.spawnT -= dt * this.pace;
    const cap = this.mode === 'calibrate' ? 2 : 3;
    if (this.spawnT <= 0 && this.foes.length < cap && this.got + this.foes.length < this.n) { this.spawn(); this.spawnT = T.guardEveryS * this.r.range(0.7, 1.3); }
    for (const f of this.foes) {
      f.t += dt * (this.g.courage > 0 ? 0.6 : 1); const u = clamp(f.t / f.life, 0, 1), w = this.mode === 'calibrate' ? 0.05 : 0.12;
      f.x = clamp(f.x0 + (f.tx - f.x0) * u + Math.sin(f.t * 2.1 + f.ph) * w, -1, 1); f.y = clamp(f.y0 + (f.ty - f.y0) * u + Math.cos(f.t * 1.7 + f.ph) * w, -1, 1);
      f.u = u;
      if (u >= 1) {
        f.dead = true;
        if (this.mode === 'calibrate') { this.bad(); this.emit('miss', { why: 'Target expired' }); }
        else { this.emit('hurt', { why: 'breach', f }); this.hurtLife(this.mode === 'spine' ? 'The spine was overrun' : 'Too many reached Rorschach'); }
      }
    }
    this.foes = this.foes.filter(f => !f.dead);
    if (this.over) return;
    const tg = this.target;
    if (FEEL.assist && tg && inp.assist && !inp.aim && this.off(tg) < this.radius * 2.2) { this.ax = damp(this.ax, tg.x, 6 * T.guardAssist, dt); this.ay = damp(this.ay, tg.y, 6 * T.guardAssist, dt); }
    this.hot = !!tg && this.off(tg) < this.radius * (inp.assist && inp.aim ? T.guardTouchK : 1);
    if (inp.actP) this.buf = T.bufferMs / 1000; else this.buf = (this.buf || 0) - dt;
    if ((this.buf > 0 || (inp.act && this.hot && inp.assist)) && this.cd <= 0) {
      this.buf = 0; this.cd = T.guardCooldownS; this.shots++;
      if (this.hot) {
        const perfect = this.off(tg) < this.radius * 0.4; tg.dead = true; this.foes = this.foes.filter(f => !f.dead); this.got++;
        this.good(T.scoreGate + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('shot', { x: tg.x, y: tg.y, f: tg, hit: true, perfect, streak: this.streak });
        if (FEEL.hitStop && this.mode !== 'calibrate') this.g.stopT = T.hitStopMs / 2000;
      } else { this.streak = 0; this.emit('shot', { x: this.ax, y: this.ay, hit: false }); }
    }
    this.progress = Math.min(0.999, this.got / this.n);
    if (this.got >= this.n) this.win();
  }
  aid(k) { for (const f of this.foes) f.t = Math.max(0, f.t - k * 8); }
  bot() {
    const f = this.foes.slice().sort((a, b) => b.t / b.life - a.t / a.life)[0]; if (!f) return {};
    return { ...this.toward(f, 7), actP: this.off(f) < this.radius * 0.5 && this.cd <= 0 };
  }
}

// ------------------------------------------------------------------ room
// Match symbols by rule. Meaning is optional.
const ROOM = {
  cube: { who: 'Necker cube', text: 'Which face stands in front now?', n: 2 },
  decode: { who: 'Incoming signal', text: 'Reply with the next term in the sequence.', n: 3 },
  room: { who: 'Rulebook', text: 'Return the symbol the rulebook gives.', n: 4 },
  kluver: { who: 'Reconstructed vision', text: 'Which form matches what she saw?', n: 4 },
  rosetta: { who: 'Rosetta protocol', text: 'Find the matching shape.', n: 4, limit: 1 },
  fail: { who: 'Searching precedents', text: 'Find something to say.', n: 3 },
  virus: { who: 'Incoming fragment', text: '', n: 2 },
};
const PRECEDENTS = ['I’m sorry for your loss.', 'How are you feeling?', 'Is there anything I can do?', 'Everything will be fine.', 'I understand.', 'Time heals.', 'Stay strong.', 'Thinking of you.', 'Let me know if you need me.', 'These things happen.', 'I’m here for you.', 'Get well soon.', 'It was good to hear from you.', 'Take care.', 'We should talk sometime.'];
export const GLYPHS = 12;
class Room extends Engine {
  constructor(g, def) {
    super(g, def); this.ctl = 'choose'; this.R = ROOM[this.mode] || ROOM.room;
    this.n = this.mode === 'virus' ? (def.words || []).length || 6 : this.rounds(this.cfg.n || 6, 3.2); this.got = 0; this.k = 0; this.wait = 0; this.rival = 0;
    this.soft = this.mode === 'fail' || this.mode === 'virus';
    if (!this.soft) this.setLives(T.roomLives);
    this.limit = this.R.limit || this.cfg.hard ? T.roomLimitS * this.lenient * (this.cfg.hard ? 0.8 : 1) : 0;
    this.plan = g.planCues(def, this.n * 3); this.lead = 0.15;
    const gl = shuffle(this.r, Array.from({ length: GLYPHS }, (_, i) => i));
    this.rules = [0, 1, 2, 3].map(i => [gl[i], gl[i + 4]]); this.pool = gl;
    this.prec = shuffle(this.r, PRECEDENTS.slice());
    this.next();
  }
  get count() { return this.mode === 'rosetta' ? `You ${this.got}/${this.n} · Scramblers ${this.rival}` : `${Math.min(this.got + 1, this.n)} of ${this.n}`; }
  next() {
    const r = this.r, R = this.R, q = { id: 'r' + this.k++, who: R.who, text: R.text, out: new Set(), mode: this.mode, left: this.limit, total: this.limit, t: 0 };
    const others = (right, n, max) => shuffle(r, Array.from({ length: max }, (_, i) => i).filter(i => i !== right)).slice(0, n - 1);
    const glyphs = (right, set, n = R.n, max = GLYPHS, alt) => { q.opts = shuffle(r, [right, ...(alt || others(right, n, max))].map((v, i) => ({ i, g: [set, v] }))); };
    switch (this.mode) {
      case 'cube': { const f = r.int(0, 1); q.show = ['cube', f]; q.opts = [{ i: f, t: 'Lower left face' }, { i: 1 - f, t: 'Upper right face' }]; break; }
      case 'decode': {
        const a = r.int(1, 4), kind = this.got % 3, seq = kind === 0 ? [0, 1, 2, 3].map(i => a + i * 2) : kind === 1 ? [1, 2, 4, 8].map(v => v * (a % 2 + 1)) : [2, 3, 5, 7, 11].slice(a % 2, a % 2 + 4);
        const nx = kind === 0 ? a + 8 : kind === 1 ? seq[3] * 2 : [11, 13][a % 2];
        q.show = ['dots', seq]; q.opts = shuffle(r, [nx, nx + 1, nx - (nx > 3 ? 2 : -3)].map((v, i) => ({ i, g: ['num', v] }))); break;
      }
      case 'room': { if (this.got && this.got % 4 === 0) { const gl = shuffle(r, this.pool.slice()); this.rules = [0, 1, 2, 3].map(i => [gl[i], gl[i + 4]]); } const [a, b] = r.pick(this.rules); q.show = ['glyph', a]; q.rules = this.rules; glyphs(b, 'glyph', 4, 0, this.rules.map(x => x[1]).filter(v => v !== b)); break; }
      case 'kluver': { const f = (this.got + (this.base ??= r.int(0, 5))) % 6; q.show = ['kluver', f]; glyphs(f, 'kluver', 4, 6); break; }
      case 'rosetta': { const f = r.int(0, 7); q.show = ['shape', f]; glyphs(f, 'shape', 4, 8); break; }
      case 'fail': q.opts = [0, 1, 2].map(i => ({ i, t: this.prec[(this.got * 3 + i) % this.prec.length] })); q.text = this.got > 2 ? 'Nothing fits. Keep looking.' : R.text; break;
      case 'virus': q.text = `“${(this.def.words || ['…'])[this.got]}”`; q.opts = [{ i: 0, t: 'No usable content. Discard.' }, { i: 1, t: 'Extract the information' }]; break;
    }
    this.q = q; this.emit('board');
  }
  done(i, ok) {
    this.got++; this.progress = Math.min(0.999, this.got / this.n);
    if (this.mode === 'rosetta') this.rival += this.q.t > T.roomRivalS ? 1 : 0;
    this.wait = this.quick ? 0.05 : T.roomGapS * (ok ? 1 : 1.6); this.after = () => { if (this.got >= this.n) { this.q = null; this.win(); } else this.next(); };
  }
  step(dt, inp) {
    this.t += dt; const q = this.q; if (!q) return;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.after(); return; }
    q.t += dt;
    if (this.limit) {
      q.left -= dt * (this.g.courage > 0 ? 0.5 : 1);
      if (q.left <= 0) { this.emit('wrong', { i: -1 }); this.emit('miss', { why: 'Too slow' }); if (this.mode === 'rosetta') this.rival++; this.hurtLife(this.mode === 'rosetta' ? 'The scramblers left you behind' : 'The cube collapsed to one view'); if (!this.over) { this.wait = T.roomWrongS; this.after = () => this.next(); } return; }
    }
    const i = inp.pick; if (i === undefined || i < 0 || q.out.has(i) || !q.opts.some(o => o.i === i)) return;
    if (this.mode === 'fail') { this.emit('wrong', { i }); this.misses = 0; this.done(i, false); return; }
    if (i === 0) { const perfect = q.t < 1.5; this.good(T.scorePick / 2 + (perfect ? T.scoreHit : 0), '', perfect); this.emit('right', { i, streak: this.streak, small: true }); this.done(i, true); return; }
    q.out.add(i); this.emit('wrong', { i });
    if (this.mode === 'virus') { this.emit('miss', { why: 'Recursion. Resources consumed. Nothing returned.' }); this.done(i, false); return; }
    this.hurtLife('The pattern came apart');
    this.wait = T.roomWrongS * 0.6; this.after = () => {};
  }
  aid(k) { if (this.q && this.limit) this.q.left = Math.min(this.q.total, this.q.left + k * 8); }
  bot() { return this.q && this.wait <= 0 && this.q.t > (this.quick ? 0.1 : 0.9) ? { pick: 0 } : {}; }
}

// ------------------------------------------------------------------ preparation
export const GEAR = [[1, 'Extra shielding', 'Radiation builds a quarter slower'], [2, 'Tuned thrusters', 'Boost lasts half again as long'], [4, 'Field sedatives', 'Crew nerves fray slower'], [8, 'Spare dosimeters', 'Surges are forecast earlier']];
class Prep extends Engine {
  constructor(g, def) {
    super(g, def); this.ctl = 'choose'; this.hours = this.cfg.hours || 3; this.left = this.hours; this.spent = []; this.k = 0;
    this.crew = { ...g.crew }; this.board();
  }
  get count() { return `${this.left} of ${this.hours} hours left`; }
  board() {
    const ch = this.g.scene.ch?.n || 1, opts = [];
    Object.keys(CREW).forEach((k, i) => opts.push({ i, t: `Talk with ${k === 'gang' ? 'the Gang' : crewName(k, ch)}`, sub: `Composure ${Math.round(this.crew[k])}%`, key: k, v: this.crew[k] / 100 }));
    GEAR.forEach(([bit, t, sub], i) => { if (!(this.crew.gear & bit) && i < (ch > 7 ? 4 : 3)) opts.push({ i: 3 + i, t, sub, bit }); });
    this.q = { id: 'p' + this.k++, who: 'Before the descent', text: `${this.left} hour${this.left === 1 ? '' : 's'} to spend.`, opts, out: new Set(), notes: this.spent.slice(), prep: true };
    this.emit('board');
  }
  step(dt, inp) {
    this.t += dt; if (!this.q) return;
    const o = this.q.opts.find(o => o.i === inp.pick); if (!o) return;
    if (o.key) { this.crew[o.key] = clamp(this.crew[o.key] + T.crewPrep, 0, 100); this.spent.push(`${crewName(o.key, this.g.scene.ch?.n || 1)} steadied`); }
    else { this.crew.gear |= o.bit; this.spent.push(o.t); }
    this.left--; this.good(T.scorePick); this.emit('weigh', { i: o.i, n: this.hours - this.left });
    this.progress = Math.min(0.999, 1 - this.left / this.hours);
    if (this.left <= 0) { this.q = null; this.win(); } else this.board();
  }
  end() { if (this.over === 'won') for (const k of Object.keys(CREW)) { const d = this.crew[k] - this.g.crew[k]; if (d) this.g.sway(k, d); this.g.crew.gear = this.crew.gear; } }
  bot() { this.bt = (this.bt || 0) + 1 / 60; if (this.bt < (this.quick ? 0.1 : 1) || !this.q) return {}; this.bt = 0; return { pick: this.q.opts[(this.left * 2) % this.q.opts.length].i }; }
}

// ------------------------------------------------------------------ flight
class Fly extends Engine {
  constructor(g, def) {
    super(g, def); this.ctl = 'move'; this.label = 'Boost';
    const c = this.cfg, n = c.gates || 10;
    this.name = c.course || 'comet'; this.speed = this.cruise = T.flyMps * (c.speed || 1);
    const dur = Math.max(n * T.flyPerGateS, g.cueTime(def) + 4);
    this.len = Math.min(FLIGHT_M, dur * this.cruise);
    if (dur * this.cruise > this.len) this.speed = this.cruise = this.len / dur;
    this.d = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kick = 0; this.got = 0; this.mercy = 0; this.setLives(T.flyLives);
    this.gates = Array.from({ length: n }, (_, i) => {
      const d = this.len * (0.07 + 0.88 * i / Math.max(1, n - 1)), a = i * 1.3 + this.r() * 0.5, k = i === 0 ? 0 : 0.45 + this.r() * 0.4;
      return { i, d, ox: Math.cos(a) * T.flySpanX * k, oy: Math.sin(a * 1.3) * T.flySpanY * k * 0.8, r: T.gateRadiusM, st: 0 };
    });
    for (const q of this.gates) Object.assign(q, this.at(q.d, q.ox, q.oy));
    // hazards lie between gates, some squarely on the line from one to the next
    this.haz = []; const per = (c.hazards || 0.6) * (this.D.pace < 1 ? 0.6 : this.D.pace) * (1 - this.ease);
    const total = Math.round(dur / T.flyPerHazardS * per);
    for (let i = 0; i < total; i++) {
      const d = this.len * (0.1 + 0.86 * (i + this.r() * 0.6) / total);
      const j = this.gates.findIndex(q => q.d > d); if (j < 1) continue;
      const A = this.gates[j - 1], B = this.gates[j]; if (Math.min(d - A.d, B.d - d) < this.cruise * 0.45) continue;
      const u = (d - A.d) / (B.d - A.d), onLine = i % 3 === 0;
      const ox = onLine ? A.ox + (B.ox - A.ox) * u : this.r.range(-1.1, 1.1) * T.flySpanX, oy = onLine ? A.oy + (B.oy - A.oy) * u : this.r.range(-1.1, 1.1) * T.flySpanY;
      const h = { i, d, ox, oy, r: T.flyHazardR * this.r.range(0.8, 1.25), st: 0, seed: this.r() * 100 };
      this.haz.push(Object.assign(h, this.at(d, ox, oy)));
    }
    this.plan = g.planCues(def, this.len / this.cruise);
    this.place();
  }
  get count() { return `${this.got} of ${this.gates.length} gates`; }
  at(d, ox, oy) { const c = course(this.name, d); return { x: c.x + ox, y: c.y + oy, z: c.z }; }
  get next() { return this.gates.find(q => !q.st); }
  place() { const p = this.g.p, q = this.at(this.d, this.x, this.y); p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = Math.PI; }
  coast(dt) { this.d += this.speed * dt * 0.5; this.place(); }
  step(dt, inp) {
    this.t += dt; this.mercy -= dt;
    const sp = T.flySteerMps;
    let tx = (inp.mx || 0) * sp, ty = (inp.mz || 0) * sp * 0.8;
    const n = this.next;
    if (FEEL.assist && n && n.d - this.d < 100 && (inp.assist || this.g.courage > 0)) { const k = T.flyAssist * (this.g.courage > 0 ? 2 : 1); tx += (n.ox - this.x) * k; ty += (n.oy - this.y) * k; }
    this.vx = damp(this.vx, tx, T.flyAccelPerS, dt); this.vy = damp(this.vy, ty, T.flyAccelPerS, dt);
    this.x = clamp(this.x + this.vx * dt, -T.flySpanX * 1.2, T.flySpanX * 1.2); this.y = clamp(this.y + this.vy * dt, -T.flySpanY * 1.2, T.flySpanY * 1.2);
    this.kick = Math.max(0, this.kick - dt);
    this.boosting = !!inp.act || this.kick > 0;
    this.speed = damp(this.speed, this.cruise * (this.boosting ? T.flyBoostK : 1), 3, dt);
    this.d = Math.min(this.len, this.d + this.speed * dt);
    this.place();
    for (const q of this.gates) if (!q.st && q.d <= this.d) {
      const off = Math.hypot(q.ox - this.x, q.oy - this.y);
      if (off < q.r * T.gateK * Math.sqrt(this.lenient)) { q.st = 1; this.got++; this.g.stats.gates++; this.kick = T.flyBoostS; const perfect = off < q.r * 0.4; this.good(T.scoreGate + (perfect ? T.scorePerfect : 0), '', perfect); this.emit('gate', { q, streak: this.streak, perfect }); }
      else { q.st = -1; this.bad(); this.emit('missgate', { q }); }
    }
    for (const h of this.haz) if (!h.st && h.d <= this.d) {
      h.st = 1; const off = Math.hypot(h.ox - this.x, h.oy - this.y);
      if (off < h.r * T.flyHurtK + 1 && this.mercy <= 0) {
        this.mercy = T.mercyS * 0.7; this.kick = 0; this.speed *= 0.7;
        this.emit('hurt', { h }); if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
        this.hurtLife({ comet: 'The probe broke up in the debris', ben: 'The scout burned up', storm: 'Jack was lost in the storm', thorns: 'The sled struck a spine', escape: 'Charybdis was torn apart' }[this.name] || 'Hull breached');
        if (this.over) return;
      } else if (off < h.r * 1.6) { this.good(T.scoreHit); this.emit('graze', { h }); }
    }
    this.progress = Math.min(0.999, this.d / this.len);
    if (this.d >= this.len) this.win();
  }
  aid() { this.kick = Math.max(this.kick, 0.3); }
  bot() {
    const n = this.next; let tx = n ? n.ox : 0, ty = n ? n.oy : 0;
    for (const h of this.haz) {
      if (h.st || h.d - this.d > this.speed * 1.3) continue;
      const dx = tx - h.ox, dy = ty - h.oy, ex = this.x - h.ox, ey = this.y - h.oy, R = h.r + 5;
      if (Math.hypot(dx, dy) < R || Math.hypot(ex, ey) < R) {
        let ux = ex, uy = ey * 1.5, l = Math.hypot(ux, uy); if (l < 1) { ux = -h.ox || 1; uy = 0.3; l = Math.hypot(ux, uy); }
        tx = h.ox + ux / l * (R + 3); ty = h.oy + uy / l * (R + 3);
        if (Math.abs(tx) > T.flySpanX) tx = h.ox - Math.sign(h.ox) * (R + 3);
        if (Math.abs(ty) > T.flySpanY) { ty = h.oy; tx = h.ox + (h.ox > 0 ? -1 : 1) * (R + 3); }
        break;
      }
    }
    return { mx: clamp((tx - this.x) * 0.15, -1, 1), mz: clamp((ty - this.y) * 0.2, -1, 1) };
  }
}

// ------------------------------------------------------------------ inside Rorschach
const WORK = { bell: 'Anchor', plant: 'Plant', scan: 'Scan', calm: 'Steady' };
class Dive extends Engine {
  constructor(g, def) {
    super(g, def); this.ctl = 'move'; this.label = 'Work'; this.lead = 0.12;
    const c = this.cfg; this.drone = c.mode === 'drone'; this.ch = g.scene.ch?.n || 1;
    if (this.drone) g.remote('rorschach', 'a');
    this.L = g.L; this.home = g.actors.map(a => ({ a, x: a.x, z: a.z, yaw: a.yaw, pose: a.pose, hidden: a.hidden, at: a.at }));
    this.bell0 = !!g.st.tags.bell; this.start = { x: g.p.x, z: g.p.z, yaw: g.p.yaw };
    const gear = this.drone ? 0 : g.crew.gear;
    this.doseK = (c.dose || 1) * (gear & 1 ? 0.75 : 1); this.stamS = T.staminaS * (gear & 2 ? 1.5 : 1); this.nerveK = gear & 4 ? 0.7 : 1; this.warnS = T.surgeWarnS + (gear & 8 ? 2 : 0);
    this.tasks = c.tasks.map(([kind, at, label], i) => ({ i, kind, at, label, work: 0, done: false }));
    this.ti = 0; this.dose = 0; this.stam = 1; this.fast = !!c.fast;
    this.every = (c.surge || 25) / Math.sqrt(this.pace) + (this.drone ? 0 : this.warnS - 5); this.surgeT = this.drone ? this.every : Math.max(this.every * 0.8, 12); this.surge = 0; this.phase = 'calm';
    this.fxs = c.fx || []; this.sym = null; this.symT = T.symptomEveryS * 0.6; this.symN = 0;
    this.sonar = !!c.sonar; this.ping = -1; this.pingCd = 0;
    this.crew = (c.crew || []).map(id => g.byId[id]).filter(Boolean).map((a, i) => {
      const k = crewOf(a.id); a.pose = 'idle'; a.path = null;
      return { a, k, i, nerve: clamp(0.4 + (g.crew[k] ?? 60) / 100 * 0.6 - i * 0.06, 0.4, 1), down: false, alone: 0, re: 0, gone: false };
    });
    // anyone else in the cast who is due to be calmed waits where the task needs them
    this.escort = g.actors.filter(a => a.model === 'grunt' && !a.hidden);
    this.quarry = this.tasks.some(t => t.kind === 'chase') ? g.byId.sc : null;
    if (this.quarry) { this.quarry.hidden = false; this.quarry.path = null; const m = this.L.marks.p1; if (m && dist2(this.quarry, g.p) > 14) g.placeAt(this.quarry, m.x, m.z); }
    this.foes = [];
    if (c.foes) { this.setLives(T.foeLives); this.mercy = 0; for (let i = 0; i < c.foes; i++) this.foes.push({ id: i, x: g.p.x, y: g.p.y, z: g.p.z, yaw: 0, wait: T.foeGraceS + i * 2.5, path: null, re: 0, speed: 0, live: false }); }
    this.plan = def.cues.map(q => Math.min(0.95, q.at));
    this.begin();
    // an estimate for pacing the spoken lines
    let len = 0, x = g.p.x, z = g.p.z; for (const t of this.tasks) { const m = this.L.marks[t.at]; if (m) { len += this.L.net.length(x, z, m.x, m.z); x = m.x; z = m.z; } else len += 15; }
    this.est = len / (this.fast ? T.driftFastMps : T.driftMps) + this.tasks.length * 3;
  }
  get task() { return this.tasks[this.ti]; }
  get count() { const t = this.task; return t ? `${this.ti + 1}/${this.tasks.length} · ${t.label}` : ''; }
  get warn() {
    if (this.phase === 'warn') return this.safe ? 'Surge coming. Hold here.' : 'Magnetic surge building. Find shelter!';
    if (this.phase === 'surge') return this.safe ? 'Sheltering from the surge' : 'Exposed to the surge!';
    const f = this.crew.find(m => m.down && !m.scripted); if (f) return `${crewName(f.k, this.ch)} is faltering`;
    if (this.dose > 0.75) return this.drone ? 'Drone systems failing' : 'Radiation dose critical';
    return '';
  }
  get gauges() {
    const out = [{ k: 'dose', label: this.drone ? 'Damage' : 'Dose', v: this.dose, bad: true, low: this.dose > 0.7 }];
    for (const m of this.crew) if (!m.gone) out.push({ k: m.k, label: crewName(m.k, this.ch), v: m.nerve, low: m.down, color: CREW[m.k].color });
    if (this.stam < 0.98 || this.fast) out.push({ k: 'stam', label: 'Thrust', v: this.stam, low: this.stam < 0.15, color: '#c8d0d8' });
    return out;
  }
  get trouble() { return this.dose > 0.7 || (this.lives !== undefined && this.lives <= 1); }
  get verb() { return this.near ? WORK[this.near.kind] : ''; }

  // Where a faltering crewmate drifts off to: a chamber some way off, not the next stop.
  stray(from, avoid) {
    const p = this.g.p, opts = this.L.net.list.filter(n => n.k !== 'entry' && n.k !== 'beyond' && dist2(n, from) > 8 && (!avoid || dist2(n, avoid) > 6)).map(n => ({ n, d: this.L.net.length(p.x, p.z, n.x, n.z) })).sort((a, b) => a.d - b.d);
    const pick = opts.find(o => o.d > 12 && !this.crew.some(m => m.spot === o.n)) || opts[0];
    return pick ? pick.n : this.L.net.list[0];
  }
  falter(m, scripted) {
    if (m.down) return;
    m.down = true; m.scripted = scripted; m.alone = 0; m.work = 0; m.nerve = Math.min(m.nerve, T.nerveFalter);
    const next = this.tasks[this.ti + 1], avoid = next && this.L.marks[next.at];
    if (scripted) {
      const n = m.spot = this.stray(this.g.p, avoid);
      // they have already wandered off
      const path = this.L.route(m.a.x, m.a.z, n.x, n.z), q = this.cfg.hunt ? n : path[Math.max(0, path.length - 2)] || n;
      if (dist2(q, this.g.p) > 8) this.g.placeAt(m.a, q.x, q.z);
      this.walk(m.a, n.x + 0.8, n.z + 0.5, 3);
    } else { m.a.path = null; this.lull = T.nerveLullS; this.g.sway(m.k, T.crewFalter); }
    m.a.pose = 'curl'; this.emit('falter', { m });
  }
  walk(a, x, z, pace) { a.path = this.L.route(a.x, a.z, x, z); a.goal = null; a.walkT = 0; a.pace = pace; }
  begin() {
    const t = this.task; if (!t) return;
    this.bpath = null;
    if (t.kind === 'calm') {
      let m = this.crew.find(m => m.a.id === t.at);
      if (!m) { const a = this.g.byId[t.at]; m = { a, k: crewOf(a.id), i: this.crew.length, nerve: 0.5, down: false, alone: 0, re: 0, gone: false }; this.crew.push(m); }
      m.down = false; this.falter(m, true); t.m = m;
    }
    if (t.kind === 'split') {
      const others = this.L.net.list.filter(n => n.k !== t.at && n.k !== 'entry' && dist2(n, this.g.p) > 8 && dist2(n, this.L.marks[t.at]) > 10);
      this.crew.forEach((m, i) => { m.gone = true; m.down = false; m.a.pose = 'idle'; const n = others[i % others.length]; if (n) this.walk(m.a, n.x, n.z, 3); });
    }
    if (this.quarry && this.L.marks[t.at]) { const m = this.L.marks[t.at]; this.walk(this.quarry, m.x, m.z, T.chaseMps); }
    if (this.ti) this.emit('task', { t });
  }
  posOf(t) { return t.m ? t.m.a : this.L.marks[t.at]; }
  get goal() { const t = this.task; if (!t) return null; const q = this.posOf(t); return { x: q.x, y: this.L.ground(q.x, q.z) + 1.5, z: q.z, label: t.label }; }
  get shelters() { return this.L.shelters.filter(s => s.k !== 'bell' || this.g.st.tags.bell || this.drone || !this.tasks.some(t => t.kind === 'bell')); }
  shelter() { let b = null, bd = 1e9; for (const s of this.shelters) { const d = dist2(s, this.g.p); if (d < bd) { bd = d; b = s; } } return b; }

  finish(t) {
    t.done = true; this.good(T.scoreSpot); this.emit('worked', { t, ...this.goal });
    if (t.kind === 'bell') this.g.tag('bell', true);
    if (t.m) this.calm(t.m);
    this.ti++; this.near = null;
    this.progress = Math.min(0.999, this.ti / this.tasks.length);
    if (this.ti >= this.tasks.length) { if (this.cfg.end === 'die') this.emit('died'); this.win(); return; }
    this.begin();
  }
  calm(m) { m.down = false; m.scripted = false; m.spot = null; m.nerve = T.nerveRecover; m.a.pose = 'idle'; m.a.path = null; m.work = 0; this.g.sway(m.k, T.crewCalm); this.emit('calmed', { m }); }

  step(dt, inp) {
    const g = this.g, p = g.p, L = this.L; this.t += dt;
    // drift
    const [mx, mz] = g.dirOf(inp), m = Math.hypot(mx, mz);
    const boosting = inp.sprint && m > 0.3 && this.stam > 0.02;
    this.stam = clamp(this.stam + (boosting ? -dt / this.stamS : dt * T.staminaFillPerS), 0, 1); this.boosting = boosting;
    const top = (this.fast ? T.driftFastMps : T.driftMps) * (boosting ? T.driftBoostK : 1) * (g.courage > 0 ? 1.15 : 1) * (this.quick ? 1.5 : 1);
    const k = m > 0.05 ? T.driftAccelPerS : T.driftDragPerS;
    p.vx = damp(p.vx, mx * top, k, dt); p.vz = damp(p.vz, mz * top, k, dt);
    p.x += p.vx * dt; p.z += p.vz * dt; g.settle(p, dt);

    // sonar
    this.pingCd -= dt; if (this.ping >= 0) { this.ping += dt; if (this.ping > T.sonarS) this.ping = -1; }
    if (inp.altP && this.pingCd <= 0) this.doPing();

    // surges
    const sh = this.shelter(); this.safe = !!sh && dist2(sh, p) < T.shelterM * Math.sqrt(this.lenient);
    const hunting = !!this.cfg.hunt;
    if (!hunting) {
      this.surgeT -= dt;
      if (this.phase === 'calm' && this.surgeT <= this.warnS) { this.phase = 'warn'; this.emit('surgewarn'); }
      if (this.phase === 'warn' && this.surgeT <= 0) { this.phase = 'surge'; this.surgeT = T.surgeS; this.emit('surge'); if (this.fxs.length) this.symptom(); }
      else if (this.phase === 'surge' && this.surgeT <= 0) { this.phase = 'calm'; this.surgeT = this.every * this.r.range(0.85, 1.15); this.emit('surgeend'); }
    }
    this.surge = damp(this.surge, this.phase === 'surge' ? 1 : this.phase === 'warn' ? 0.25 * (1 - this.surgeT / this.warnS) : 0, 3, dt);
    const exposed = this.phase === 'surge' && !this.safe;
    this.dose += (T.dosePerS * this.doseK * (this.safe && !this.drone ? 0.3 : 1) + (exposed ? T.surgeDosePerS : 0)) * (this.drone ? 2.4 : this.drain) * dt * (g.courage > 0 ? 0.5 : 1);
    if (this.dose >= 1) {
      if (this.cfg.end === 'die') { this.dose = 1; this.emit('died'); this.win(); return; }
      if (g.god) this.dose = 0.6; else { this.dose = 1; this.lose('A lethal dose. The crew dragged you out.'); return; }
    }

    // symptoms
    if (this.fxs.length) {
      if (this.sym) { this.sym.t += dt; this.sym.k = smooth(this.sym.t / 1.2) * smooth((this.sym.dur - this.sym.t) / 1.5); if (this.sym.t > this.sym.dur) this.sym = null; }
      else if ((this.symT -= dt) <= 0) this.symptom();
    }

    // crew
    this.lull = (this.lull || 0) - dt;
    for (const c of this.crew) {
      if (c.gone) continue;
      const d = dist2(c.a, p);
      if (c.down) {
        if (!c.scripted && (c.alone += dt) > T.nerveAloneS * 1.5) { c.down = false; c.nerve = 0.5; c.a.pose = 'idle'; this.emit('recovered', { m: c }); }
        continue;
      }
      c.nerve -= (T.nerveDrainPerS + (this.phase === 'surge' && !this.safe ? T.nerveSurgePerS : 0)) * this.nerveK * this.drain * dt * (this.fast ? 0.3 : 1);
      if (this.safe) c.nerve = Math.min(1, c.nerve + 0.04 * dt);
      if (c.nerve < T.nerveFalter && !this.fast && this.lull <= 0 && !this.crew.some(o => o.down) && this.task?.kind !== 'exit') { this.falter(c, false); continue; }
      c.nerve = Math.max(c.nerve, 0.1);
      this.follow(c.a, c, d, dt, 2.4 + c.i * 0.9);
    }
    this.escort.forEach((a, i) => this.follow(a, (this.esc ||= [])[i] ||= { re: 0, i: 3 + i }, dist2(a, p), dt, 3.2));

    // the quarry keeps just ahead
    if (this.quarry) { const d = dist2(this.quarry, p); this.quarry.pace = d > T.chaseLeadM * 1.4 ? 0 : d < T.chaseLeadM ? T.chaseMps * 1.3 : T.chaseMps * 0.8; }

    // hunters
    if (this.foes.length) {
      this.mercy -= dt;
      for (const f of this.foes) {
        if (!f.live) {
          if ((f.wait -= dt) > 0) continue;
          // they come out of the deep behind you
          const far = L.net.list.filter(n => dist2(n, p) > 14 && n.k !== 'entry').sort((a, b) => dist2(a, p) - dist2(b, p))[0] || L.net.nodes.deep;
          Object.assign(f, { x: far.x, z: far.z, live: true, path: null }); this.emit('spawn');
        }
        f.re -= dt; if (!f.path || f.re <= 0) { f.re = 0.6; f.path = L.route(f.x, f.z, p.x, p.z); }
        const d = dist2(f, p); f.speed = f.stun > 0 ? 0 : T.foeMps * this.pace * (d > 20 ? 1.8 : 1) * (g.courage > 0 ? 0.6 : 1); f.stun = (f.stun || 0) - dt;
        const w = f.path[0]; if (w) { const dx = w.x - f.x, dz = w.z - f.z, l = Math.hypot(dx, dz) || 1, s = Math.min(l, f.speed * dt); f.x += dx / l * s; f.z += dz / l * s; f.yaw = turn(f.yaw, Math.atan2(dx, dz), 8, dt); if (l < 0.3 && f.path.length > 1) f.path.shift(); }
        f.y = L.ground(f.x, f.z);
        if (d < T.foeReachM && this.mercy <= 0) {
          this.mercy = T.mercyS; f.stun = 2.5; this.emit('hurt', { f }); if (FEEL.hitStop) g.stopT = T.hitStopMs / 1000;
          this.hurtLife('The scramblers caught you'); if (this.over) return;
        }
      }
    }

    // work
    const t = this.task; if (!t) return;
    const q = this.posOf(t), d = dist2(q, p), reach = T.workReachM * (t.kind === 'chase' || t.kind === 'go' || t.kind === 'exit' || t.kind === 'split' ? 1.1 : 1);
    if (!WORK[t.kind]) { this.near = null; if (d < reach) this.finish(t); else this.help(dt, inp); return; }
    if (d < reach) {
      this.near = t;
      // on touch, lingering is enough to start; holding is faster everywhere
      const rate = inp.act ? 1 : inp.assist ? 0.5 : 0;
      this.working = rate > 0;
      if (rate) t.work += dt / ((t.kind === 'calm' ? T.calmS : T.workS) * (this.quick ? 0.3 : 1)) * rate * this.boost; else t.work = Math.max(0, t.work - dt * T.workDecayPerS * 0.3);
      this.progress = Math.min(0.999, (this.ti + t.work) / this.tasks.length);
      if (t.work >= 1) { this.working = false; this.finish(t); }
    } else { this.near = null; this.working = false; this.help(dt, inp); }
  }
  help(dt, inp) {
    const c = this.crew.find(c => c.down && !c.scripted && dist2(c.a, this.g.p) < T.workReachM);
    if (!c) { this.near = null; this.working = false; return; }
    this.near = c.job ||= { kind: 'calm', m: c, label: `Steady ${crewName(c.k, this.ch)}`, work: 0 };
    const rate = inp.act ? 1 : inp.assist ? 0.5 : 0; this.working = rate > 0;
    this.near.work += dt / T.calmS * rate;
    if (this.near.work >= 1) { this.good(T.scorePick, 'Steadied'); c.job = null; this.near = null; this.working = false; this.calm(c); }
  }
  follow(a, c, d, dt, gap) {
    const p = this.g.p;
    if (d > 30) { const path = this.L.route(p.x, p.z, a.x, a.z); const w = path[0]; const l = dist2(w, p) || 1, s = Math.min(l, 4); this.g.placeAt(a, p.x + (w.x - p.x) / l * s, p.z + (w.z - p.z) / l * s); return; }
    if (d > gap + 0.8) {
      c.re -= dt;
      if (!a.path || c.re <= 0) { c.re = 0.5; const an = c.i * 2.1 + 0.5, q = this.L.confine({ x: p.x + Math.sin(an) * 1.4, z: p.z + Math.cos(an) * 1.4 }); this.walk(a, q.x, q.z, 3); }
      a.pace = clamp(p.speed + (d - gap) * 0.9, 1.5, 9);
    } else if (d < gap) { a.path = null; a.face = Math.atan2(p.x - a.x, p.z - a.z); }
  }
  doPing() { this.ping = 0; this.pingCd = T.sonarCooldownS; this.pingAt = { x: this.g.p.x, y: this.g.p.y + 1.5, z: this.g.p.z }; if (this.sym?.kind === 'ghost') this.sym.t = Math.max(this.sym.t, this.sym.dur - 0.6); for (const f of this.foes) if (f.live && dist2(f, this.g.p) < 10) f.stun = 1; this.emit('sonar'); }
  symptom() {
    if (this.sym) return;
    const kind = this.fxs[this.symN++ % this.fxs.length];
    this.sym = { kind, t: 0, dur: kind === 'ghost' ? 3 : T.symptomS, k: 0, side: this.r() < 0.5 ? -1 : 1 }; this.symT = T.symptomEveryS * this.r.range(0.8, 1.3);
    this.emit('symptom', { kind });
  }
  end() {
    const g = this.g;
    if (this.drone) { g.remote(null); return; }
    if (this.over !== 'won' && !this.skipped) { // try again from the top
      for (const h of this.home) { g.placeAt(h.a, h.x, h.z, h.yaw); h.a.pose = h.pose; h.a.hidden = h.hidden; }
      if ('bell' in g.st.tags) g.tag('bell', this.bell0);
      g.placeAt(g.p, this.start.x, this.start.z, this.start.yaw);
      return;
    }
    // skipped or finished: leave everyone where the story expects
    const last = [...this.tasks].reverse().find(t => this.L.marks[t.at]);
    if (this.tasks.some(t => t.kind === 'bell')) g.tag('bell', true);
    if (this.over !== 'won' && last) { const m = this.L.marks[last.at]; g.placeAt(g.p, m.x, m.z, m.yaw); }
    else if (last && this.cfg.sonar && !this.cfg.hunt) { const m = this.L.marks[last.at]; g.placeAt(g.p, m.x, m.z, m.yaw); g.emit('cut'); }
    g.p.vx = g.p.vz = g.p.speed = 0;
    this.crew.forEach((c, i) => {
      c.a.pose = 'idle'; c.a.path = null;
      if (c.gone) return;
      const an = g.p.yaw + (c.a.id === this.tasks[this.tasks.length - 1].at ? 0 : (i % 2 ? 1 : -1) * (0.8 + i * 0.3)), q = this.L.confine({ x: g.p.x + Math.sin(an) * 2.4, z: g.p.z + Math.cos(an) * 2.4 });
      if (this.over !== 'won' || dist2(c.a, g.p) > 6 || dist2(c.a, g.p) < 1.2 || !this.L.marks[this.tasks[this.tasks.length - 1].at]) g.placeAt(c.a, q.x, q.z, Math.atan2(g.p.x - q.x, g.p.z - q.z));
    });
    if (this.quarry) { const q = this.L.confine({ x: g.p.x + Math.sin(g.p.yaw) * 3.5, z: g.p.z + Math.cos(g.p.yaw) * 3.5 }); g.placeAt(this.quarry, q.x, q.z, Math.atan2(g.p.x - q.x, g.p.z - q.z)); }
  }
  aid(k) { this.dose = Math.max(0, this.dose - k * 0.6); for (const c of this.crew) if (!c.down) c.nerve = Math.min(1, c.nerve + k); }
  bot() {
    const p = this.g.p, t = this.task; if (!t) return {};
    if (this.sonar && this.pingCd <= 0 && this.t > 1 && Math.floor(this.t) % 9 === 0) return { altP: true };
    let goal = this.posOf(t), stop = false;
    const f = this.crew.find(c => c.down && !c.scripted);
    if (f && dist2(f.a, p) < 25) goal = f.a;
    if (!this.drone && !this.quick && this.phase !== 'calm' && this.dose > 0.25) { const s = this.shelter(); if (s && dist2(s, p) < 20) { goal = s; stop = true; } }
    if (this.near && !stop) return { act: true };
    const d = dist2(goal, p);
    if (stop && d < 1.5) return {};
    this.bre = (this.bre || 0) - 1 / 60;
    if (!this.bpath || this.bre <= 0 || this.bgoal !== goal) { this.bpath = this.L.route(p.x, p.z, goal.x, goal.z); this.bre = 0.8; this.bgoal = goal; }
    while (this.bpath.length > 1 && dist2(this.bpath[0], p) < 0.8) this.bpath.shift();
    const w = this.bpath[0], l = dist2(w, p) || 1;
    return { mx: -(w.x - p.x) / l, mz: (w.z - p.z) / l, yaw: 0, sprint: this.fast && this.stam > 0.3 };
  }
}

export const ENGINES = { hold: Hold, read: Read, synth: Synth, tune: Tune, blind: Blind, guard: Guard, room: Room, prep: Prep, fly: Fly, dive: Dive };
export const makeEngine = (g, def) => new ENGINES[def.engine](g, def);
