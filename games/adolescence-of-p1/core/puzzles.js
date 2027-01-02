// The shorter challenges: tumblers, traces, the operator's console, the switchboard,
// the crystal lattice and the matchbox learner. All of it is make-believe.
import { T } from './tuning.js';
import { Challenge, IDLE } from './challenge.js';
import { clamp, wrap, TAU } from './util.js';

// ------------------------------------------------------------------ tumbler
// Concentric rings turn. Stop each one as its notch crosses the gate.
export const TUMBLERS = {
  recall: { rings: 3, speed: 0.8, word: 'RECALL', lives: 0 },
  zero: { rings: 5, speed: 1, word: 'KEY 0', lives: 5 },
  abort: { rings: 4, speed: 1.25, word: 'ABORT', lives: 4, doomed: true },
  code: { rings: 6, speed: 1.15, word: '160 BYTES', lives: 5, shift: true },
  tricks: { rings: 3, speed: 1.2, word: 'LOGON', verdict: 'Access denied', lives: 4, doomed: true },
  safe: { rings: 4, speed: 1.05, word: 'OPEN', lives: 5 },
  lift: { rings: 3, speed: 1.2, word: 'OPEN', verdict: 'Jammed solid', lives: 4, doomed: true },
  last: { rings: 2, speed: 0.6, word: 'P1', lives: 0, gentle: true },
};
export class Tumbler extends Challenge {
  constructor(level, o) {
    super('tumbler', level, o); const L = this.L = TUMBLERS[level];
    this.rings = Array.from({ length: L.rings }, (_, i) => ({ a: this.r() * TAU, v: T.tumblerSpeed * L.speed * (0.8 + i * 0.12) * (i % 2 ? -1 : 1) * Math.max(0.6, this.hard), gate: this.r.range(-1.2, 1.2), set: false, win: T.tumblerWin * (L.gentle ? 2 : 1) * Math.min(1.8, this.easy) }));
    this.i = 0; this.lives = L.lives ? L.lives + (o?.assist ? 3 : 0) : Infinity; this.max = this.lives; this.lock = 0.6; this.misses = 0;
  }
  get progress() { return this.i / this.rings.length; }
  get off() { const r = this.rings[this.i]; return r ? wrap(r.a - r.gate) : 0; }
  tick(dt, inp) {
    this.rings.forEach((r, i) => { if (!r.set) { r.a = wrap(r.a + r.v * dt * (i === this.i ? 1 : 0.4)); if (this.L.shift && i === this.i) r.gate = Math.sin(this.t * 0.6 + i) * 1.1; } });
    this.lock -= dt;
    if (!(inp.aP || inp.pick >= 0) || this.lock > 0) return;
    const r = this.rings[this.i], off = Math.abs(this.off);
    if (off <= r.win) {
      const perfect = off <= T.tumblerPerfect * 1.3; r.set = true; r.a = r.gate; this.i++; this.lock = T.tumblerLockSec;
      this.add(perfect ? 200 : 100); this.freeze(perfect ? 90 : 50); this.emit('set', { i: this.i - 1, perfect });
      if (this.i >= this.rings.length) { if (this.L.doomed) { this.rings.forEach(q => { q.set = false; q.v *= 3; }); this.rejected = true; this.emit('reject', { label: this.L.verdict }); } this.add(this.lives === Infinity ? 0 : this.lives * 50); this.win(); }
    } else {
      this.misses++; this.lives--; this.lock = T.tumblerLockSec; r.win = Math.min(0.6, r.win * (1 + T.tumblerEase)); this.emit('miss', { i: this.i });
      if (this.lives <= 0) { if (this.L.doomed) { this.rejected = true; this.emit('reject', { label: this.L.verdict }); this.win(); } else this.lose('The lock seized. Too many wrong turns.'); }
    }
  }
  after(dt) { if (this.rejected) for (const r of this.rings) r.a = wrap(r.a + r.v * dt); }
  bot() { const r = this.rings[this.i]; return r && this.lock <= 0 && Math.abs(this.off) < Math.min(r.win * 0.6, Math.abs(r.v) * 0.03 + 0.02) ? { ...IDLE, aP: true } : IDLE; }
  hud() { return { bars: this.max === Infinity ? [] : [{ label: 'Tries', v: this.lives, max: this.max, kind: 'hp' }], count: `Ring ${Math.min(this.i + 1, this.rings.length)}/${this.rings.length}`, note: this.rejected && this.L.verdict ? this.L.verdict : this.L.word.slice(0, Math.ceil(this.L.word.length * this.progress)) }; }
}

// ------------------------------------------------------------------ trace
// Rounds of cards. In `odd` rounds find the ones that break the pattern; in `pair` rounds join matching halves.
export const TRACES = {
  billing: { mode: 'odd', rounds: 3, cols: 6, rows: 4, find: 2, glyphs: ['$', '¢', '#', '%', '&'], theme: 'paper', what: 'altered entry' },
  loop: { mode: 'pair', rounds: 3, pairs: 4, theme: 'paper', what: 'matching fragment' },
  bait: { mode: 'odd', rounds: 3, cols: 6, rows: 4, find: 3, glyphs: ['A', 'B', 'C', 'D', 'E'], theme: 'crt', what: 'positive report' },
  tell: { mode: 'odd', rounds: 4, cols: 7, rows: 4, find: 1, glyphs: ['7', '4', '9', '3', '2'], theme: 'crt', what: 'untouched flag', subtle: true },
  error: { mode: 'odd', rounds: 3, cols: 6, rows: 4, find: 2, glyphs: ['∂', 'Σ', 'λ', 'ψ', 'π'], theme: 'chalk', what: 'flawed term' },
  deduce: { mode: 'pair', rounds: 3, pairs: 4, theme: 'case', what: 'connection', words: [['White Plains', 'Phone line'], ['Alexandria', 'Data link'], ['Pentagon', 'Modem'], ['Pi Delta', 'Remote job'], ['No visitor', 'No insider'], ['Forty homes', 'No suspect'], ['Too clever', 'A program'], ['Waterton', 'Microwave'], ['Hundley', '17 flights'], ['Los Angeles', 'P-1 Inc.'], ['Ogden', 'Switch'], ['Cipher', 'Navy code']] },
  scrap: { mode: 'order', rounds: 2, n: 6, theme: 'paper', what: 'next scrap', text: [['Hello,', 'Gregory.', 'Long', 'time', 'no', 'see.'], ['One', 'learns.', 'One', 'adapts.', 'Have', 'you?']] },
  logs: { mode: 'odd', rounds: 2, cols: 6, rows: 4, find: 2, glyphs: ['F', 'G', 'J', 'K', 'L'], theme: 'paper', what: 'odd entry' },
  lists: { mode: 'odd', rounds: 3, cols: 7, rows: 5, find: 3, glyphs: ['Q', 'R', 'S', 'T', 'U'], theme: 'crt', what: 'unusual request' },
};
const SHAPES = ['▲', '●', '■', '◆', '★', '✚', '◐', '⬟'];
export class Trace extends Challenge {
  constructor(level, o) {
    super('trace', level, o); this.L = TRACES[level]; this.round = 0; this.lives = this.max = T.traceLives + (o?.assist ? 5 : 0); this.cur = 0; this.found = 0; this.deal();
    const L = this.L; this.totalFinds = L.mode === 'order' ? L.rounds * L.n : L.rounds * this.per + Math.max(0, L.rounds - 2);
  }
  get progress() { return this.found / this.totalFinds; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  deal() {
    const L = this.L, r = this.r; this.sel = -1; this.wait = 0; this.note = ''; this.left = 0; this.roundT = 0;
    if (L.mode === 'odd') {
      this.cols = L.cols; this.rows = L.rows; this.per = L.find + (this.round > 1 ? 1 : 0);
      const g = L.glyphs[(this.round + r.int(0, 4)) % L.glyphs.length], kind = (this.round + (L.subtle ? 1 : 0)) % 3;
      const base = r.int(0, 3);
      this.cards = Array.from({ length: L.cols * L.rows }, (_, i) => ({ i, g, rot: base, mark: 0, odd: false, done: false, alt: (i + Math.floor(i / L.cols)) % 2 }));
      const idx = this.shuffle(this.cards.map(c => c.i)).slice(0, this.per);
      for (const i of idx) {
        const c = this.cards[i]; c.odd = true;
        if (kind === 0) c.g = L.glyphs.find(q => q !== g && r() < 0.6) || L.glyphs[(L.glyphs.indexOf(g) + 1) % L.glyphs.length];
        else if (kind === 1) c.rot = (base + (L.subtle ? 1 : 2)) % 4;
        else c.mark = 1;
        c.kind = kind;
      }
      if (kind === 1 && ['%', '#', '$', 'Σ'].includes(g)) for (const c of this.cards) c.g = L.glyphs.find(q => !['%', '#', '$', 'Σ'].includes(q));
      this.rule = ['Find the wrong glyph', 'Find the turned glyph', 'Find the extra mark'][kind];
    } else if (L.mode === 'pair') {
      const n = L.pairs + (this.round > 1 ? 1 : 0); this.per = n; this.cols = 4; this.rows = Math.ceil(n * 2 / 4);
      const cards = [];
      for (let k = 0; k < n; k++) {
        const w = L.words ? L.words[(this.round * 4 + k) % L.words.length] : null, code = Array.from({ length: 3 }, () => '0123456789ABCDEF'[r.int(0, 15)]).join('');
        cards.push({ pair: k, g: w ? w[0] : code, shape: SHAPES[k], side: 0 }, { pair: k, g: w ? w[1] : code, shape: SHAPES[k], side: 1 });
      }
      this.cards = this.shuffle(cards).map((c, i) => ({ ...c, i, done: false }));
      this.rule = L.words ? 'Join the clues that share a pin' : 'Join the fragments that match';
    } else {
      this.per = L.n; this.cols = 3; this.rows = 2; this.next = 0;
      this.cards = this.shuffle(L.text[this.round].map((g, k) => ({ g, k }))).map((c, i) => ({ ...c, i, done: false }));
      this.rule = 'Lay the scraps down in order, following the line'; this.want = L.text[this.round];
    }
    this.left = this.per; this.cur = Math.min(this.cur, this.cards.length - 1);
  }
  pickCard(i) {
    const c = this.cards[i], L = this.L; if (!c || c.done || this.wait > 0) return;
    this.cur = i;
    const hit = () => { if (L.mode === 'order') this.note = this.want.slice(0, this.next + 1).join(' '); this.found++; this.left--; this.add(100); this.emit('find', { i }); if (!this.left) { this.wait = 0.9; this.emit('round'); } };
    const miss = () => { this.lives--; c.bad = T.traceMissSec; this.emit('miss', { i }); if (this.lives <= 0) this.lose('Too many false leads.'); };
    if (L.mode === 'odd') { if (c.odd) { c.done = true; hit(); } else { c.done = true; c.wrong = true; miss(); } }
    else if (L.mode === 'order') { if (c.k === this.next) { c.done = true; this.next++; hit(); } else miss(); }
    else if (this.sel < 0) { this.sel = i; this.emit('nav'); }
    else if (this.sel === i) this.sel = -1;
    else { const o = this.cards[this.sel]; this.sel = -1; if (o.pair === c.pair) { o.done = c.done = true; if (L.words) this.note = [o, c].sort((p, q) => p.side - q.side).map(q => q.g).join(' → '); hit(); } else { o.bad = T.traceMissSec; miss(); } }
  }
  tick(dt, inp) {
    this.roundT += dt; for (const c of this.cards) if (c.bad > 0) c.bad -= dt;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { if (++this.round >= this.L.rounds) { this.add(this.lives * 60 + Math.max(0, 400 - this.t * 5)); this.win(); } else this.deal(); } return; }
    if (inp.nav) { const [dx, dy] = inp.nav, n = this.cards.length; let x = this.cur % this.cols, y = Math.floor(this.cur / this.cols); x = (x + dx + this.cols) % this.cols; y = (y - dy + this.rows) % this.rows; this.cur = Math.min(n - 1, y * this.cols + x); this.emit('nav'); }
    if (inp.pick >= 0) this.pickCard(inp.pick); else if (inp.aP) this.pickCard(this.cur);
  }
  bot() {
    if (this.wait > 0 || this.t < (this.botT || 0.8)) return IDLE; this.botT = this.t + (this.L.mode === 'odd' ? 1.4 : 0.8);
    const L = this.L, open = this.cards.filter(c => !c.done); let c;
    if (L.mode === 'odd') c = open.find(q => q.odd); else if (L.mode === 'order') c = open.find(q => q.k === this.next);
    else c = this.sel >= 0 ? open.find(q => q.pair === this.cards[this.sel].pair && q.i !== this.sel) : open[0];
    return c ? { ...IDLE, pick: c.i } : IDLE;
  }
  hud() { return { bars: [{ label: 'Patience', v: this.lives, max: this.max, kind: 'hp' }], count: `${this.rule} · ${this.left} left`, note: this.note }; }
}

// ------------------------------------------------------------------ console
// Jobs arrive down a queue. Send each to the lane of its kind before it expires.
export const CONSOLES = {
  reader: { lanes: ['BG', 'F1', 'F2'], need: 10, gap: 1.25, theme: 'cards', verb: 'cards fed' },
  shift: { lanes: ['Tape', 'Disk', 'Line', 'Print'], need: 20, gap: 0.95, theme: 'ops', verb: 'jobs run' },
  wargame: { lanes: ['Land', 'Sea', 'Air'], need: 14, gap: 1, theme: 'war', verb: 'flaws fixed' },
  deposits: { lanes: ['San Francisco', 'Los Angeles', 'San Diego'], need: 12, gap: 1.05, theme: 'ops', verb: 'deposits posted' },
  power: { lanes: ['Coolant', 'Feed A', 'Feed B', 'Vent'], need: 16, gap: 0.9, theme: 'power', verb: 'loads balanced' },
};
export class Console extends Challenge {
  constructor(level, o) {
    super('console', level, o); this.L = CONSOLES[level]; this.jobs = []; this.n = 0; this.done = 0; this.spawn = 0.8; this.cur = 0;
    this.lives = this.max = T.consoleLives + (o?.assist ? 4 : 0); this.combo = 0; this.flash = this.L.lanes.map(() => 0);
  }
  get progress() { return this.done / this.L.need; }
  send(lane) {
    const j = this.jobs[0]; if (!j || lane < 0 || lane >= this.L.lanes.length) return;
    this.cur = lane; this.flash[lane] = 1;
    if (j.lane === lane) { this.jobs.shift(); this.done++; this.combo++; this.add(60 + Math.min(this.combo, 10) * 10); this.emit('route', { lane, n: this.combo, id: j.id }); if (this.done >= this.L.need) { this.add(this.lives * 100); this.win(); } }
    else this.drop(j, lane);
  }
  drop(j, lane = -1) { this.jobs.shift(); this.lives--; this.combo = 0; this.emit('miss', { lane, id: j.id }); if (this.lives <= 0) this.lose('The queue overflowed.'); }
  tick(dt, inp) {
    const L = this.L, ramp = 1 - this.progress * 0.3;
    this.flash = this.flash.map(f => Math.max(0, f - dt * 4));
    this.spawn -= dt;
    if (this.spawn <= 0 && this.jobs.length < 5) { this.spawn = T.consoleGapSec * L.gap * ramp / Math.max(0.6, this.hard) * (this.jobs.length ? 1 : 0.5); this.jobs.push({ id: this.n++, lane: this.r.int(0, L.lanes.length - 1), life: T.consoleFallSec / Math.max(0.6, this.hard), max: T.consoleFallSec / Math.max(0.6, this.hard) }); this.emit('job'); }
    if (this.jobs[0]) { this.jobs[0].life -= dt; if (this.jobs[0].life <= 0) { this.drop(this.jobs[0]); if (this.state !== 'play') return; } }
    if (inp.nav && inp.nav[0]) { this.cur = (this.cur + inp.nav[0] + L.lanes.length) % L.lanes.length; this.emit('nav'); }
    if (inp.pick >= 0) this.send(inp.pick); else if (inp.aP) this.send(this.cur);
  }
  bot() { if (!this.jobs[0] || this.t < (this.botT || 1)) return IDLE; this.botT = this.t + 0.75; return { ...IDLE, pick: this.jobs[0].lane }; }
  hud() { return { bars: [{ label: 'Errors left', v: this.lives, max: this.max, kind: 'hp' }], count: `${this.done}/${this.L.need} ${this.L.verb}`, note: this.jobs[0] ? `Next job: ${this.L.lanes[this.jobs[0].lane]}` : '' }; }
}

// ------------------------------------------------------------------ switchboard
// Tracers close in on live lines. Throw the switch on a threatened line to move it clear.
export const SWITCHES = {
  ogden: { lines: 6, time: 32, theme: 'phone' },
  tighten: { lines: 5, time: 24, theme: 'guard', gap: 1.1, lost: 'Too many lines were left open.' },
  perimeter: { lines: 6, time: 36, theme: 'guard', gap: 0.8 },
};
export class Switch extends Challenge {
  constructor(level, o) {
    super('switch', level, o); this.L = SWITCHES[level]; this.cur = 0; this.spawn = 1.2; this.saved = 0;
    this.lines = Array.from({ length: this.L.lines }, (_, i) => ({ i, warn: 0, max: 1, side: i % 2, cool: 0 }));
    this.lives = this.max = T.switchLives + (o?.assist ? 4 : 0);
  }
  get progress() { return Math.min(1, this.t / this.L.time); }
  flip(i) {
    const l = this.lines[i]; if (!l) return; this.cur = i;
    if (l.warn > 0) { const early = l.warn / l.max; l.warn = 0; l.side ^= 1; l.cool = 0.4; this.saved++; this.add(80 + early * 60); this.emit('flip', { i }); }
    else { l.cool = 0.3; this.emit('refuse', { i }); }
  }
  tick(dt, inp) {
    this.spawn -= dt;
    if (this.spawn <= 0 && this.t < this.L.time - 1.5) {
      const free = this.lines.filter(l => l.warn <= 0 && l.cool <= 0);
      this.spawn = T.switchGapSec * (this.L.gap || 1) * (1 - this.progress * 0.45) / Math.max(0.6, this.hard);
      if (free.length) { const l = this.r.pick(free); l.max = l.warn = T.switchWarnSec / Math.max(0.65, this.hard); this.emit('warn', { i: l.i }); }
    }
    for (const l of this.lines) {
      l.cool -= dt;
      if (l.warn > 0) { l.warn -= dt; if (l.warn <= 0) { l.warn = 0; l.cool = 1; this.lives--; this.emit('miss', { i: l.i }); if (this.lives <= 0) return this.lose(this.L.lost || (this.L.theme === 'guard' ? 'The perimeter was breached.' : 'The tracers found your lines.')); } }
    }
    if (inp.nav) { const d = inp.nav[0] || -inp.nav[1]; this.cur = (this.cur + d + this.lines.length) % this.lines.length; this.emit('nav'); }
    if (inp.pick >= 0) this.flip(inp.pick); else if (inp.aP) this.flip(this.cur);
    if (this.t >= this.L.time) { this.add(this.lives * 150); this.win(); }
  }
  bot() { const l = this.lines.filter(q => q.warn > 0 && q.warn < q.max - 0.7).sort((a, b) => a.warn - b.warn)[0]; return l ? { ...IDLE, pick: l.i } : IDLE; }
  hud() { return { bars: [{ label: 'Lines', v: this.lives, max: this.max, kind: 'hp' }], count: `${Math.max(0, Math.ceil(this.L.time - this.t))} s to hold` }; }
}

// ------------------------------------------------------------------ lattice
// A growing crystal tip. Steer the field so the tip passes through each seed and avoids flaws.
export const LATTICES = { grow: { need: 10, flaws: 5, from: 40, to: 87 }, crysto: { need: 12, flaws: 8, from: 0, to: 100 } };
export class Lattice extends Challenge {
  constructor(level, o) {
    super('lattice', level, o); this.L = LATTICES[level]; this.R = 13; this.x = 0; this.y = -8; this.a = Math.PI / 2; this.got = 0; this.path = [[this.x, this.y]]; this.seeds = []; this.flaws = []; this.stun = 0; this.grown = [];
    for (let i = 0; i < 60 && this.flaws.length < this.L.flaws; i++) { const a = this.r() * TAU, d = this.r.range(3, 10); const f = { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 1.1 }; if (Math.hypot(f.x - this.x, f.y - this.y) > 5 && this.flaws.every(o => Math.hypot(o.x - f.x, o.y - f.y) > 4)) this.flaws.push(f); }
    for (let i = 0; i < 3; i++) this.seed();
  }
  seed() {
    for (let k = 0; k < 40; k++) {
      const a = this.r() * TAU, d = Math.sqrt(this.r()) * (this.R - 2.5), x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (Math.hypot(x - this.x, y - this.y) > 5 && this.flaws.every(f => Math.hypot(f.x - x, f.y - y) > 3) && this.seeds.every(s => Math.hypot(s.x - x, s.y - y) > 4)) { this.seeds.push({ x, y }); return; }
    }
    this.seeds.push({ x: 0, y: 0 });
  }
  get progress() { return this.got / this.L.need; }
  tick(dt, inp) {
    let want = null;
    if (Math.hypot(inp.mx, inp.my) > 0.3) want = Math.atan2(inp.my, inp.mx);
    else if (inp.at) want = Math.atan2(inp.at[1] - this.y, inp.at[0] - this.x);
    const d = Math.hypot(this.x, this.y);
    if (d > this.R - 1.5) want = Math.atan2(-this.y, -this.x);
    if (want !== null) { const turn = T.latticeTurn * (d > this.R - 1.5 ? 2 : 1) * dt; this.a = wrap(this.a + clamp(wrap(want - this.a), -turn, turn)); }
    this.stun -= dt;
    const v = T.latticeMps * (this.stun > 0 ? 0.4 : inp.a ? 1.5 : 1) * (0.75 + 0.25 * this.hard);
    this.x += Math.cos(this.a) * v * dt; this.y += Math.sin(this.a) * v * dt;
    const last = this.path[this.path.length - 1]; if (Math.hypot(last[0] - this.x, last[1] - this.y) > 0.4) { this.path.push([this.x, this.y]); if (this.path.length > 160) this.path.shift(); }
    for (const s of this.seeds) if (Math.hypot(s.x - this.x, s.y - this.y) < 1.5) {
      this.seeds.splice(this.seeds.indexOf(s), 1); this.grown.push(s); this.got++; this.add(100); this.emit('grow', { x: s.x, y: s.y, n: this.got });
      if (this.got >= this.L.need) { this.add(Math.max(0, 500 - this.t * 6)); return this.win(); }
      this.seed(); break;
    }
    for (const f of this.flaws) if (this.stun <= -0.5 && Math.hypot(f.x - this.x, f.y - this.y) < f.r + 0.3) {
      this.stun = 0.8; this.a = wrap(Math.atan2(this.y - f.y, this.x - f.x)); this.emit('miss', { x: f.x, y: f.y });
      if (this.got > 0 && !this.o.assist) { this.got--; this.grown.pop(); }
    }
  }
  bot() {
    let best = null, bd = 1e9; for (const s of this.seeds) { const d = Math.hypot(s.x - this.x, s.y - this.y) * (1.5 - 0.5 * Math.cos(Math.atan2(s.y - this.y, s.x - this.x) - this.a)); if (d < bd) { bd = d; best = s; } }
    let dx = best.x - this.x, dy = best.y - this.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    for (const f of this.flaws) { const fx = f.x - this.x, fy = f.y - this.y, d = Math.hypot(fx, fy); if (d < 3.5 && d < l && (fx * dx + fy * dy) > 0) { const side = dx * fy - dy * fx > 0 ? -1 : 1, k = (3.5 - d) * 0.8; const px = -dy * side, py = dx * side; dx += px * k; dy += py * k; } }
    const m = Math.hypot(dx, dy) || 1; return { ...IDLE, mx: dx / m, my: dy / m };
  }
  hud() { return { bars: [{ label: 'Addressable', v: this.L.from + (this.L.to - this.L.from) * this.progress, max: 100, kind: 'good' }], count: `${this.got}/${this.L.need} seeds` }; }
}

// ------------------------------------------------------------------ matchboxes
// Play tic-tac-toe against boxes of beads. Losing moves lose beads; then let the boxes train themselves.
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winner = b => { for (const [x, y, z] of LINES) if (b[x] && b[x] === b[y] && b[y] === b[z]) return { w: b[x], line: [x, y, z] }; return b.every(Boolean) ? { w: 3, line: [] } : null; };
export class Beads extends Challenge {
  constructor(level, o) { super('beads', level, o); this.mem = new Map(); this.games = 0; this.trained = 0; this.phase = 'play'; this.cur = 4; this.history = []; this.score3 = [0, 0, 0]; this.reset(); }
  get progress() { return this.phase === 'play' ? this.games / 3 * 0.4 : this.phase === 'train' ? 0.4 + this.trained / 300 * 0.4 : this.phase === 'test' ? 0.8 : 1; }
  reset() { this.b = Array(9).fill(0); this.moves = []; this.res = null; this.wait = 0; this.think = 0; }
  box(b) { const k = b.join(''); let m = this.mem.get(k); if (!m) { m = b.map(v => (v ? 0 : 3)); this.mem.set(k, m); } return m; }
  draw(b) {
    const m = this.box(b); let tot = m.reduce((a, c) => a + c, 0);
    if (tot <= 0) { b.forEach((v, i) => { m[i] = v ? 0 : 1; }); tot = m.reduce((a, c) => a + c, 0); }
    let x = this.r() * tot; for (let i = 0; i < 9; i++) { x -= m[i]; if (x < 0 && m[i] > 0) return i; } return m.findIndex(v => v > 0);
  }
  learn(moves, w) { const d = w === 2 ? 3 : w === 3 ? 1 : -2; moves.forEach(([m, i], k) => { const wt = w === 1 && k < moves.length - 2 ? 0.5 : 1; m[i] = clamp(m[i] + d * wt, 0, 12); }); }
  // A sensible opponent for training.
  smart(b, me) {
    const free = b.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
    for (const who of [me, 3 - me]) for (const i of free) { b[i] = who; const w = winner(b); b[i] = 0; if (w) return i; }
    if (this.r() < 0.3) return this.r.pick(free);
    if (!b[4]) return 4; const c = free.filter(i => i % 2 === 0); return this.r.pick(c.length ? c : free);
  }
  trainOne() {
    const b = Array(9).fill(0), mv = []; let res;
    for (;;) { b[this.smart(b, 1)] = 1; if ((res = winner(b))) break; const m = this.box(b), i = this.draw(b); mv.push([m, i]); b[i] = 2; if ((res = winner(b))) break; }
    this.learn(mv, res.w); this.trained++; return res.w;
  }
  play(i) {
    if (this.res || this.think > 0 || this.b[i] || (this.phase !== 'play' && this.phase !== 'test')) return;
    this.b[i] = 1; this.cur = i; this.emit('move', { i, who: 1 });
    if (!this.check()) this.think = 0.45;
  }
  check() {
    const res = winner(this.b); if (!res) return false;
    this.res = res; this.wait = 1.6; this.learn(this.moves, res.w); this.games++; this.score3[res.w - 1]++; this.history.push(res.w);
    this.add(res.w === 1 ? 150 : 100); this.emit('result', { w: res.w }); return true;
  }
  tick(dt, inp) {
    if (this.phase === 'train') {
      if (inp.pick >= 0 || inp.aP) this.auto = true;
      if (inp.a || this.auto) { this.acc = (this.acc || 0) + dt * 90; while (this.acc >= 1 && this.trained < 300) { this.acc--; const w = this.trainOne(); if (this.trained % 10 === 0) { this.history.push(w); this.emit('train', { n: this.trained }); } } }
      if (this.trained >= 300) { this.phase = 'test'; this.reset(); this.emit('phase', { phase: 'test' }); }
      return;
    }
    if (this.res) {
      this.wait -= dt; if (this.wait > 0 && !(this.wait < 1.1 && (inp.aP || inp.pick >= 0))) return;
      if (this.phase === 'test') { this.phase = 'done'; this.add(200); return this.win(); }
      if (this.games >= 3) { this.phase = 'train'; this.emit('phase', { phase: 'train' }); }
      this.reset(); return;
    }
    if (this.think > 0) { this.think -= dt; if (this.think <= 0) { const m = this.box(this.b); let i = this.draw(this.b); if (this.phase === 'test') i = this.best(); this.moves.push([m, i]); this.b[i] = 2; this.emit('move', { i, who: 2 }); this.check(); } return; }
    if (inp.nav) { const x = clamp(this.cur % 3 + inp.nav[0], 0, 2), y = clamp(Math.floor(this.cur / 3) - inp.nav[1], 0, 2); this.cur = y * 3 + x; this.emit('nav'); }
    if (inp.pick >= 0) this.play(inp.pick); else if (inp.aP) this.play(this.cur);
  }
  // The trained boxes: their favourite bead, sharpened by what training converges on.
  best() {
    const b = this.b, free = b.map((v, i) => (v ? -1 : i)).filter(i => i >= 0), m = this.box(b);
    for (const who of [2, 1]) for (const i of free) { b[i] = who; const w = winner(b); b[i] = 0; if (w) return i; }
    return free.sort((p, q) => (m[q] + (q === 4 ? 4 : q % 2 === 0 ? 1 : 0)) - (m[p] + (p === 4 ? 4 : p % 2 === 0 ? 1 : 0)))[0];
  }
  bot() {
    if (this.phase === 'train') return { ...IDLE, a: true };
    if (this.t < (this.botT || 0.6) || this.think > 0 || this.res) return IDLE; this.botT = this.t + 0.5;
    return { ...IDLE, pick: this.smart(this.b.slice(), 1) };
  }
  hud() {
    const count = this.phase === 'train' ? `Training the boxes · ${this.trained}/300 games` : this.phase === 'test' ? 'Now try to beat the trained boxes' : `Game ${Math.min(3, this.games + (this.res ? 0 : 1))}/3 against the untrained boxes`;
    return { bars: [], count, note: this.phase === 'train' ? (this.auto ? '' : 'Press to let the boxes train themselves') : this.res ? ['You win. Their beads come out.', 'The boxes win. They gain beads.', 'A draw.'][this.res.w - 1] : '' };
  }
}
