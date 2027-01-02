// Codebreaking at the desk.
import { Mission, pct } from '../mission.js';
import { clamp } from '../util.js';
import * as C from '../crypto.js';

const { A, num, chr, letters } = C;

// ---------------------------------------------------------------- substitution
class Subst extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'subst';
    const numeric = this.kind === 'numeric';
    this.title = numeric ? 'Number cipher' : 'Substitution cipher';
    this.help = 'Pick a cipher symbol, then the letter you think it hides. Common symbols usually stand for common letters such as E, T and A.';
    this.plain = this.arg; const key = C.substKey(this.r); this.cipher = C.subst(this.plain, key);
    this.truth = {}; [...this.plain].forEach((c, i) => { if (C.isL(c)) this.truth[this.cipher[i]] = c; });
    this.freq = C.frequencies(this.cipher);
    const nums = this.r.shuffle(Array.from({ length: 26 }, (_, i) => i + 1).filter(n => n !== 18));
    this.label = {}; let k = 0; for (const [c] of this.freq) this.label[c] = numeric ? String(this.truth[c] === 'E' ? 18 : nums[k++]) : c;
    this.guess = {}; this.fixed = new Set();
    // give away enough to get started
    const give = Math.ceil(this.freq.length * (this.easy ? 0.6 : 0.45));
    const order = [...this.freq].sort((a, b) => (this.truth[b[0]] === 'E') - (this.truth[a[0]] === 'E') || b[1] - a[1]);
    for (const [c] of order.slice(0, give)) this.reveal(c);
    this.sel = this.nextOpen();
  }
  reveal(c) { for (const k in this.guess) if (this.guess[k] === this.truth[c]) delete this.guess[k]; this.guess[c] = this.truth[c]; this.fixed.add(c); }
  nextOpen() { return this.freq.map(f => f[0]).find(c => !this.guess[c]) || this.freq.map(f => f[0]).find(c => this.guess[c] !== this.truth[c]) || null; }
  get text() { return C.mapL(this.cipher, c => this.guess[c] || '_'); }
  get right() { return this.freq.filter(([c]) => this.guess[c] === this.truth[c]).length; }
  get progress() { return pct(this.right, this.freq.length); }
  check() { if (this.right === this.freq.length) this.win(); }
  ops = {
    pick(c) { if (this.fixed.has(c) || !this.truth[c]) return this.deny(), false; this.sel = c; this.emit('click'); },
    set(l) {
      const c = this.sel; if (!c || !C.isL(l)) return this.deny(), false;
      const other = Object.keys(this.guess).find(k => this.guess[k] === l);
      if (other && this.fixed.has(other)) return this.deny(), false;
      if (other) delete this.guess[other];
      this.guess[c] = l;
      if (l === this.truth[c]) { this.fixed.add(c); this.good(); this.sel = this.nextOpen(); this.check(); }
      else { this.bad(); this.wrong = c; }
    },
  };
  solve() { const c = this.freq.map(f => f[0]).find(c => !this.fixed.has(c)); if (c) { this.reveal(c); this.sel = this.nextOpen(); this.check(); } }
}

// ---------------------------------------------------------------- Vigenère
class Vigenere extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'wheels'; this.title = 'Vigenère cipher';
    this.plain = this.arg; this.key = this.r.pick(['AXIS', 'ZERO', 'NAVY', 'GOLD', 'REEF']).slice(0, this.easy ? 3 : 4);
    this.cipher = C.vigenere(this.plain, this.key);
    this.crib = this.plain.split(' ')[0];
    this.help = `Each wheel shifts every ${this.key.length === 3 ? 'third' : 'fourth'} letter. Turn the wheels until the message opens with the crib ${this.crib}.`;
    this.wheels = [...this.key].map((c, i) => ({ v: (num(c) + this.r.int(3, 22)) % 26, n: 26, want: num(c), label: `Wheel ${i + 1}`, show: v => A[v] }));
  }
  get text() { return C.vigenere(this.cipher, this.wheels.map(w => A[w.v]).join(''), -1); }
  get group() { return i => i % this.wheels.length; }
}
// shared behaviour for anything solved by turning wheels
function wheeled(K) {
  Object.assign(K.prototype, {
    ops: {
      turn(i, d) { const w = this.wheels[i]; if (!w) return false; w.v = (((w.v + d) % w.n) + w.n) % w.n; this.emit('tick'); this.turned?.(); if (this.solved()) { this.good(); this.win(); } },
    },
    solved() { return this.wheels.every(w => w.v === w.want); },
    solve() { const w = this.wheels.find(w => w.v !== w.want); if (w) { w.v = w.want; this.turned?.(); } if (this.solved()) this.win(); },
  });
  Object.defineProperty(K.prototype, 'progress', { get() { return pct(this.wheels.filter(w => w.v === w.want).length, this.wheels.length); } });
  return K;
}
wheeled(Vigenere);

// ---------------------------------------------------------------- Enigma
class Rotor extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'wheels'; this.title = 'Enigma';
    this.plain = this.arg; const pos = [this.r.int(0, 25), this.r.int(0, 25), this.r.int(0, 25)];
    this.cipher = C.enigma(this.plain, pos); this.crib = this.plain.split(' ').slice(0, this.plain.split(' ')[0].length < 4 ? 2 : 1).join(' ');
    this.help = `The bombe has narrowed the day's key. Set the rotors so the decrypt begins with the crib ${this.crib}.`;
    this.wheels = pos.map((p, i) => ({ v: i === 0 || (i === 1 && this.easy) ? p : (p + this.r.int(2, i === 1 ? 4 : 9)) % 26, n: 26, want: p, label: ['Left', 'Middle', 'Right'][i], show: v => A[v], locked: i === 0 || (i === 1 && this.easy) }));
    this.rotor = true;
  }
  get text() { return C.enigma(this.cipher, this.wheels.map(w => w.v)); }
}
wheeled(Rotor);
{ const turn = Rotor.prototype.ops.turn; Rotor.prototype.ops = { turn(i, d) { if (this.wheels[i]?.locked) return this.deny(), false; return turn.call(this, i, d); } }; }

// ---------------------------------------------------------------- Morse
class Morse extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'morse'; this.word = letters(this.arg); this.i = 0;
    this.send = this.word === 'SOS';
    this.title = this.send ? 'Sending Morse' : 'Reading Morse';
    this.help = this.send ? 'Key each letter with dots and dashes. The chart shows the pattern.' : 'Watch and listen to the signal, then choose the letter it spells.';
    this.buf = ''; this.deal();
  }
  get cur() { return this.word[this.i]; }
  get code() { return C.MORSE[this.cur] || ''; }
  get progress() { return pct(this.i, this.word.length); }
  deal() {
    if (this.i >= this.word.length) return this.win();
    this.buf = ''; this.beat = 0;
    const near = [...A].filter(c => c !== this.cur).sort((a, b) => Math.abs(C.MORSE[a].length - this.code.length) - Math.abs(C.MORSE[b].length - this.code.length)).slice(0, 8);
    this.opts = this.r.shuffle([this.cur, ...this.r.shuffle(near).slice(0, 3)]);
    this.emit('morse', { code: this.code });
  }
  ops = {
    pick(c) { if (this.send) return false; if (c === this.cur) { this.i++; this.good(); this.deal(); } else { this.bad(); this.emit('morse', { code: this.code }); } },
    key(s) {
      if (!this.send) return false; this.buf += s; this.emit(s === '.' ? 'dit' : 'dah');
      if (!this.code.startsWith(this.buf)) { this.buf = ''; this.bad(); } else if (this.buf === this.code) { this.i++; this.good(); this.deal(); }
    },
    replay() { this.emit('morse', { code: this.code }); },
  };
  solve() { this.i++; this.deal(); }
}

// ---------------------------------------------------------------- one-time pad
class Pad extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'pad'; this.title = 'One-time pad';
    this.help = 'Add each key letter to the message letter, counting A as 1 and wrapping past Z. A + A = B.';
    this.full = letters(this.arg); this.plain = this.full.slice(0, this.easy ? 4 : 6);
    this.key = [...this.plain].map(() => A[this.r.int(0, 11)]).join('');
    this.out = [...this.plain].map((c, i) => C.padAdd(c, this.key[i])).join(''); this.i = 0; this.deal();
  }
  get progress() { return pct(this.i, this.plain.length); }
  deal() {
    if (this.i >= this.plain.length) return this.win();
    const w = num(this.out[this.i]); this.opts = this.r.shuffle([0, 1, -1, this.r.pick([2, -2, 3])].map(k => chr(w + k)));
  }
  ops = { pick(c) { if (c === this.out[this.i]) { this.i++; this.good(); this.deal(); } else this.bad(); } };
  solve() { this.i++; this.deal(); }
}

// ---------------------------------------------------------------- Pontifex
const SOL_NAMES = { a: 'Move joker A down one', b: 'Move joker B down two', triple: 'Triple cut', count: 'Count cut' };
class Cards extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'cards'; this.title = 'Pontifex';
    this.help = 'Work the deck in order: joker A down one, joker B down two, triple cut, count cut. Then read the output card.';
    this.plain = letters(this.arg); this.names = SOL_NAMES; this.steps = C.SOL_STEPS;
    if (this.arg === 'DO NOT USE PC') { this.stream = 'KDWUPONOWT'; this.deck = C.solKey('PONTIFEX'); this.fixedStream = true; }
    else { this.deck = this.arg === 'SOLITAIRE' ? C.solKey('CRYPTONOMICON') : C.solKey('ROOT'); this.stream = C.solStream(this.deck, this.plain.length); }
    this.gen = this.arg === 'PONTIFEX';
    this.cipher = [...this.plain].map((c, i) => C.padAdd(c, this.stream[i])).join('');
    this.answer = this.gen ? this.cipher : this.plain;
    this.need = this.easy ? 2 : 3; this.i = 0; this.s = 0; this.menu = this.r.shuffle([...C.SOL_STEPS]);
  }
  get progress() { return this.status === 'won' ? 1 : pct(this.i * 5 + this.s, this.need * 5); }
  get reading() { return this.s === 4; }
  advance() {
    if (this.s < 4) { this.deck = C.SOL[C.SOL_STEPS[this.s]](this.deck); this.s++; if (this.s === 4) { const w = num(this.answer[this.i]); this.opts = this.r.shuffle([0, 1, -1, 2].map(k => chr(w + k))); } }
    else { this.i++; this.s = 0; if (this.i >= this.need) this.win(); }
  }
  ops = {
    step(s) { if (this.reading) return this.deny(), false; if (s === C.SOL_STEPS[this.s]) { this.emit('card'); this.idle = 0; this.advance(); } else this.bad(); },
    pick(c) { if (!this.reading) return false; if (c === this.answer[this.i]) { this.good(); this.advance(); } else this.bad(); },
  };
  solve() { this.advance(); }
}

// ---------------------------------------------------------------- direction finding
class Huff extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'huff'; this.title = 'High-frequency direction finding';
    this.help = 'Swing each station\'s antenna until the signal peaks, then lock the bearing. The transmitter lies where the bearings cross.';
    this.rounds = this.easy ? 1 : 2; this.round = 0; this.tol = this.easy ? 7 : 5; this.deal();
  }
  deal() {
    const r = this.r; this.target = { x: r.range(0.3, 0.7), y: r.range(0.15, 0.45) };
    this.st = [[0.12, 0.85], [0.5, 0.92], [0.88, 0.82]].map(([x, y]) => { const want = Math.atan2(this.target.x - x, y - this.target.y) * 180 / Math.PI; return { x, y, want, a: clamp(want + r.pick([-1, 1]) * r.range(25, 45), -80, 80), lock: false }; });
    this.sel = 0;
  }
  strength(i = this.sel) { const s = this.st[i]; return Math.exp(-(((s.a - s.want) / 14) ** 2)); }
  get progress() { return pct(this.round * 3 + this.st.filter(s => s.lock).length, this.rounds * 3); }
  ops = {
    aim(a) { const s = this.st[this.sel]; if (s.lock) return false; s.a = clamp(a, -85, 85); },
    nudge(d) { return this.ops.aim.call(this, this.st[this.sel].a + d); },
    lock() {
      const s = this.st[this.sel];
      if (Math.abs(s.a - s.want) > this.tol) { this.bad(); return; }
      this.fix();
    },
  };
  fix() {
    const s = this.st[this.sel]; s.a = s.want; s.lock = true; this.good();
    if (this.sel < 2) this.sel++; else if (++this.round >= this.rounds) this.win(); else { this.emit('round'); this.deal(); }
  }
  solve() { this.fix(); }
}

// ---------------------------------------------------------------- traffic analysis and deception
const TRAFFIC = {
  pacific: { what: 'strike', unit: 'force', cover: 'Send a scout plane', names: ['Carrier group', 'Troop convoy', 'Tanker', 'Cruiser division', 'Supply convoy', 'Submarine tender', 'Destroyer flotilla', 'Oiler', 'Transport', 'Picket boat'] },
  med: { what: 'convoy', unit: 'convoy', cover: 'Fly a spotter over', names: ['Fuel for Rommel', 'Ammunition', 'Rations', 'Tank parts', 'Aviation fuel', 'Trucks', 'Water', 'Shells', 'Spare engines', 'Mail'] },
  atlantic: { what: 'milchcow', unit: 'U-boat', cover: 'Plant a cover story', names: ['Milchcow U-459', 'Milchcow U-460', 'Milchcow U-461', 'Milchcow U-462', 'Milchcow U-463', 'Milchcow U-487', 'Milchcow U-488', 'Milchcow U-489', 'Milchcow U-490', 'Milchcow U-117'] },
};
class Traffic extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'traffic'; this.title = 'The appearance of randomness';
    this.th = TRAFFIC[this.arg] || TRAFFIC.med;
    this.help = `Act on enough intercepts to meet the quota, but keep enemy suspicion below 100. Letting a ${this.th.unit} pass lowers suspicion. Cover makes a strike look like luck.`;
    const vals = this.r.shuffle([5, 4, 4, 3, 3, 2, 2, 1, 5, 3]);
    this.list = this.r.shuffle([...this.th.names]).map((name, i) => ({ name, v: vals[i], risk: 10 + vals[i] * 6 + this.r.int(0, 6) }));
    this.quota = this.easy ? 12 : 15; this.got = 0; this.susp = 20; this.cover = this.easy ? 4 : 3; this.i = 0; this.log = [];
  }
  get cur() { return this.list[this.i]; }
  get progress() { return pct(this.got, this.quota); }
  ops = {
    strike(covered) {
      const c = this.cur; if (covered && this.cover <= 0) return this.deny(), false;
      if (covered) this.cover--;
      this.got += c.v; this.susp += covered ? 4 : c.risk; this.log.push({ ...c, did: covered ? 'covered' : 'struck' }); this.emit(covered ? 'good' : 'blast'); this.next();
    },
    pass() { this.susp = Math.max(0, this.susp - 14); this.log.push({ ...this.cur, did: 'passed' }); this.emit('click'); this.next(); },
  };
  next() {
    this.i++; this.idle = 0;
    if (this.susp >= 100) return this.lose('The enemy grew suspicious and changed the cipher.');
    if (this.got >= this.quota) { this.bonus = Math.round((100 - this.susp) * 2); return this.win(); }
    const left = this.list.slice(this.i).reduce((s, c) => s + c.v, 0);
    if (this.got + left < this.quota) this.lose('Too many targets slipped through to meet the quota.');
  }
  solve() {
    const c = this.cur, left = this.list.slice(this.i + 1).reduce((s, x) => s + x.v, 0), must = this.got + left < this.quota;
    if (this.cover > 0 && (c.v >= 3 || must || this.susp + c.risk >= 100 && c.v >= 3)) this.ops.strike.call(this, true);
    else if (this.susp + c.risk < 100 && (c.v >= 3 || must)) this.ops.strike.call(this, false);
    else if (must && this.cover > 0) this.ops.strike.call(this, true);
    else if (must) this.ops.strike.call(this, false);
    else this.ops.pass.call(this);
  }
}

// ---------------------------------------------------------------- Turing machine and relatives
const TAPES = {
  invert: { title: 'Universal Turing machine', goal: 'Invert every bit on the tape.', tape: '0110100_', want: '1001011_', syms: ['0', '1', '_'], states: 1, sol: { '0:0': ['1', 1, 0], '0:1': ['0', 1, 0], '0:_': ['_', 0, -1] } },
  clear: { title: 'The surf as a Turing machine', goal: 'Wipe every mark from the sand, then stop at the end.', tape: 'x.xx.x_', want: '......_', syms: ['x', '.', '_'], states: 1, sol: { '0:x': ['.', 1, 0], '0:.': ['.', 1, 0], '0:_': ['_', 0, -1] } },
  increment: { title: 'Pipe memory', goal: 'Add one to the binary number. The head starts on the rightmost bit.', tape: '_100111', want: '_101000', start: 6, syms: ['0', '1', '_'], states: 1, sol: { '0:1': ['0', -1, 0], '0:0': ['1', 0, -1], '0:_': ['1', 0, -1] } },
};
class Turing extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'turing'; const P = this.P = TAPES[this.arg];
    this.title = P.title; this.help = `${P.goal} Fill in the rule table, then run the machine.`;
    this.rows = P.syms.map(s => ({ s, write: s, move: 1, stop: false }));
    this.reset();
  }
  reset() { this.tape = [...this.P.tape]; this.head = this.P.start || 0; this.run = false; this.n = 0; this.acc = 0; }
  get progress() { return this.status === 'won' ? 1 : pct(this.rows.filter(r => this.ok(r)).length, this.rows.length + 1); }
  ok(r) { const [w, m, n] = this.P.sol['0:' + r.s]; return r.write === w && (n < 0 ? r.stop : !r.stop && r.move === m); }
  ops = {
    write(i) { if (this.run) return false; const r = this.rows[i], o = this.P.syms; r.write = o[(o.indexOf(r.write) + 1) % o.length]; this.reset(); this.emit('click'); },
    move(i) { if (this.run) return false; const r = this.rows[i]; if (r.stop) { r.stop = false; r.move = 1; } else if (r.move === 1) r.move = -1; else r.stop = true; this.reset(); this.emit('click'); },
    go() { this.reset(); this.run = true; this.emit('click'); },
  };
  step() {
    const r = this.rows.find(r => r.s === this.tape[this.head]);
    if (!r || ++this.n > 40) { this.run = false; this.bad(); this.msg = 'The head ran off the tape.'; return; }
    this.tape[this.head] = r.write; this.emit('tick');
    if (r.stop) { this.run = false; if (this.tape.join('') === this.P.want) { this.good(); this.win(); } else { this.bad(); this.msg = 'The machine stopped with the wrong tape.'; } return; }
    this.head += r.move;
  }
  tick(dt) { if (!this.run) return; this.acc += dt; while (this.acc > 0.22 && this.run) { this.acc -= 0.22; this.step(); this.touch(); } }
  solve(hint) {
    this.reset(); this.msg = '';
    const r = this.rows.find(r => !this.ok(r));
    if (r) { const [w, m, n] = this.P.sol['0:' + r.s]; Object.assign(r, { write: w, move: m || 1, stop: n < 0 }); if (hint) return; }
    if (!hint) { this.run = true; while (this.run) this.step(); }
  }
}

// abacus: set beads to a target number
class Abacus extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'abacus'; this.title = 'The frozen abaci';
    this.help = 'Each upper bead counts five and each lower bead one. Set the rods to the result of each sum.';
    this.rounds = this.easy ? 2 : 3; this.round = 0; this.deal();
  }
  deal() { const a = this.r.int(120, 480), b = this.r.int(3, 9) * (this.round ? 11 : 1) + (this.round ? 0 : 100); this.q = this.round ? `${a} × ${b}` : `${a} + ${b}`; this.want = this.round ? a * b : a + b; this.rods = [0, 0, 0, 0, 0]; }
  get val() { return this.rods.reduce((s, v) => s * 10 + v, 0); }
  get progress() { return pct(this.round, this.rounds); }
  ops = {
    set(i, v) { this.rods[i] = clamp(v, 0, 9); this.emit('tick'); },
    check() { if (this.val === this.want) { this.good(); this.solve(); } else this.bad(); },
  };
  solve() { if (++this.round >= this.rounds) { this.rods = [...String(this.want).padStart(5, '0')].map(Number); this.win(); } else this.deal(); }
}

// pipeline: order operations so the input becomes the output
const PIPE = [['+3', x => x + 3], ['×2', x => x * 2], ['−1', x => x - 1], ['square', x => x * x], ['×3', x => x * 3], ['+5', x => x + 5], ['mod 10', x => x % 10], ['−4', x => x - 4]];
class Pipeline extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'pipeline'; this.title = 'Human computers';
    this.help = 'Route the slips through the stations in an order that turns the input into the output.';
    this.rounds = this.easy ? 2 : 3; this.round = 0; this.deal();
  }
  deal() {
    for (;;) {
      this.in = this.r.int(2, 9); const n = this.round ? 4 : 3; this.sol = this.r.shuffle([...PIPE.keys()]).slice(0, n);
      this.want = this.eval(this.sol); this.pool = this.r.shuffle([...this.sol]);
      if (this.eval(this.pool) !== this.want && this.want > 0 && this.want < 2000) break;
    }
    this.chain = [];
  }
  name(k) { return PIPE[k][0]; }
  eval(ch) { return ch.reduce((x, k) => PIPE[k][1](x), this.in); }
  get progress() { return pct(this.round, this.rounds); }
  ops = {
    add(k) { if (this.chain.includes(k)) return false; this.chain.push(k); this.emit('click'); if (this.chain.length === this.pool.length) { if (this.eval(this.chain) === this.want) { this.good(); this.solve(); } else { this.bad(); this.last = this.eval(this.chain); this.chain = []; } } },
    clear() { this.chain = []; this.emit('click'); },
  };
  solve() { if (++this.round >= this.rounds) { this.chain = [...this.sol]; this.win(); } else this.deal(); }
}

// ---------------------------------------------------------------- van Eck phreaking
class Phreak extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'phreak'; this.title = 'Van Eck phreaking';
    this.help = 'Tune the three dials until the stolen picture holds still. Each meter shows how close that dial is.';
    this.dials = ['Frequency', 'Line sync', 'Frame sync'].map(label => { const want = this.r.range(0.2, 0.8); return { label, want, v: want > 0.5 ? want - 0.35 : want + 0.35 }; });
    this.tol = this.easy ? 0.06 : 0.04; this.hold = 0;
  }
  q(i) { const d = this.dials[i]; return clamp(1 - Math.abs(d.v - d.want) / 0.4, 0, 1); }
  locked(i) { const d = this.dials[i]; return Math.abs(d.v - d.want) <= this.tol; }
  get progress() { return pct(this.dials.filter((_, i) => this.locked(i)).length, 3); }
  ops = { set(i, v) { this.dials[i].v = clamp(v, 0, 1); this.idle = 0; } };
  tick(dt) { if (this.progress === 1) { this.hold += dt; if (this.hold > 0.8) { this.good(); this.win(); } } else this.hold = 0; }
  solve(hint) { const i = this.dials.findIndex((_, i) => !this.locked(i)); if (i >= 0) this.dials[i].v = this.dials[i].want; else if (!hint) this.win(); }
}

// ---------------------------------------------------------------- depth, cribs and hiding
const PAIRS = {
  reuse: ['MEET AT THE OLD CHURCH TONIGHT', 'BRING THE GOLD INTO THE HARBOUR', 'CHURCH'],
  crib: ['SHIPMENT LEAVES MANILA AT DAWN', 'CONFIRM BULLION COUNT BY RADIO', 'MANILA'],
  funeral: ['WILL ATTEND THE FUNERAL IN MAY', 'MEET ON THE KNOLL ABOVE GRAVES', 'FUNERAL'],
};
class Crib extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'crib'; this.title = 'Messages in depth';
    const [p1, p2, crib] = PAIRS[this.arg] || PAIRS.reuse;
    this.p1 = letters(p1); this.p2 = letters(p2); this.crib = crib;
    this.help = `Both messages used the same key, so their difference cancels it. Slide the crib ${crib} along until the other message reads like words.`;
    const key = [...this.p1].map(() => this.r.int(0, 25));
    this.c1 = [...this.p1].map((c, i) => chr(num(c) + key[i])).join(''); this.c2 = [...this.p2].map((c, i) => chr(num(c) + key[i])).join('');
    this.want = this.p1.indexOf(crib); this.at = this.want > 5 ? 0 : this.max;
    this.stage = 0;
  }
  get max() { return Math.min(this.p1.length, this.p2.length) - this.crib.length; }
  get frag() { let s = ''; for (let i = 0; i < this.crib.length; i++) { const k = this.at + i; s += chr(num(this.c2[k]) - num(this.c1[k]) + num(this.crib[i])); } return s; }
  get progress() { return this.status === 'won' ? 1 : this.stage * 0.5; }
  ops = {
    slide(d) { if (this.stage) return false; this.at = clamp(this.at + d, 0, this.max); this.emit('tick'); },
    to(i) { if (this.stage) return false; this.at = clamp(Math.round(i), 0, this.max); },
    check() {
      if (this.stage) return false;
      if (this.at !== this.want) return this.bad();
      this.good(); this.stage = 1;
      const [p1, p2] = PAIRS[this.arg] || PAIRS.reuse; this.full = [p1, p2];
      this.opts = this.r.shuffle([p2, 'WEATHER CLEAR OVER THE NORTH', 'REQUEST MORE FUEL FOR THE CAMP']);
    },
    pick(s) { if (!this.stage) return false; if (s === this.full[1]) { this.good(); this.win(); } else this.bad(); },
  };
  solve(hint) { if (!this.stage) { this.at = this.want; if (!hint) this.ops.check.call(this); } else this.win(); }
}

// align noisy traces until their shared pattern adds up
class Traces extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'traces'; this.title = 'A map from noise';
    this.help = 'Slide each trace until the peaks line up. Added together, the noise fades and the shared pattern appears.';
    this.n = 24; const pat = Array.from({ length: this.n }, (_, i) => (i % 8 === 2 || i % 8 === 3 || i % 12 === 7 ? 1 : 0));
    this.rows = Array.from({ length: this.easy ? 3 : 4 }, (_, k) => { const off = k ? this.r.int(2, 9) : 0; return { off, want: off, v: Array.from({ length: this.n }, (_, i) => pat[(i + off) % this.n] + this.r.range(-0.35, 0.35)), s: 0 }; });
  }
  val(r, i) { return r.v[(((i - r.s) % this.n) + this.n) % this.n]; }
  get sum() { return Array.from({ length: this.n }, (_, i) => this.rows.reduce((s, r) => s + this.val(r, i), 0) / this.rows.length); }
  ok(r) { return ((r.s - r.want) % this.n + this.n) % this.n === 0; }
  get progress() { return pct(this.rows.filter(r => this.ok(r)).length, this.rows.length); }
  ops = { slide(k, d) { if (!k) return this.deny(), false; this.rows[k].s = (this.rows[k].s + d + this.n) % this.n; this.emit('tick'); if (this.ok(this.rows[k])) this.good(); if (this.progress === 1) this.win(); } };
  solve() { const r = this.rows.find(r => !this.ok(r)); if (r) r.s = r.want; if (this.progress === 1) this.win(); }
}

// hide a signal in noise: keep the visible stream looking random while real bits go through
class Stego extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'stego'; const v = this.arg === 'vaneck';
    this.title = v ? 'Blinding the eavesdroppers' : 'Hiding in noise';
    this.help = v ? 'Work on the real message only while the decoy screen is busy. Stop when the listener is sampling a quiet line.' : 'Slip real packets into the stream while it is busy. A packet sent over a quiet line stands out.';
    this.labels = v ? ['Type real work', 'Decoy traffic'] : ['Send packet', 'Line traffic'];
    this.need = this.easy ? 8 : 12; this.sent = 0; this.alarm = 0; this.phase = this.r() * 6; this.cool = 0; this.hist = [];
  }
  get busy() { return 0.5 + 0.5 * Math.sin(this.t * 1.3 + this.phase) * Math.sin(this.t * 0.47 + 1) * 1.4; }
  get safe() { return this.busy > 0.5; }
  get progress() { return pct(this.sent, this.need); }
  tick(dt) { this.cool -= dt; this.alarm = Math.max(0, this.alarm - dt * 0.04); }
  ops = {
    send() {
      if (this.cool > 0) return this.deny(), false; this.cool = 0.18;
      if (this.safe) { this.sent++; this.good(); if (this.sent >= this.need) this.win(); }
      else { this.alarm += this.easy ? 0.2 : 0.3; this.bad(); if (this.alarm >= 1) this.lose('The listener picked your signal out of the noise.'); }
    },
  };
  solve(hint) { if (hint) { this.sent = Math.min(this.need, this.sent + 3); this.alarm = 0; if (this.sent >= this.need) this.win(); } else if (this.safe && this.cool <= 0) this.ops.send.call(this); }
}

// ---------------------------------------------------------------- bell curve
class Bell extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'bell'; this.title = 'Filling the notch';
    this.help = 'The tall women at the bombes put a second bump on the histogram. Add false records until the bars follow one smooth bell curve.';
    const n = 11; this.want = Array.from({ length: n }, (_, i) => Math.round(2 + 12 * Math.exp(-(((i - 5) / 2.6) ** 2))));
    this.base = this.want.map((w, i) => (i >= 4 && i <= 8 ? Math.max(1, w - this.r.int(2, 5)) : w));
    this.add = this.want.map(() => 0);
    this.budget = this.want.reduce((s, w, i) => s + w - this.base[i], 0);
  }
  get used() { return this.add.reduce((a, b) => a + b, 0); }
  get progress() { return pct(this.want.reduce((s, w, i) => s + Math.min(this.add[i], w - this.base[i]), 0), this.budget); }
  ops = {
    bump(i, d) {
      const v = this.add[i] + d; if (v < 0 || (d > 0 && this.used >= this.budget)) return this.deny(), false;
      this.add[i] = v; this.emit('tick'); this.idle = 0; if (this.progress === 1) { this.good(); this.win(); }
    },
  };
  solve() { this.add = this.want.map((w, i) => w - this.base[i]); this.win(); }
}

// ---------------------------------------------------------------- cycles and seeds
class Gears extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'gears'; this.title = 'Sprocket and chain';
    this.help = 'The weak link returns to the same tooth after lcm(teeth, links) ÷ teeth turns. Choose the pair with the longest cycle.';
    this.rounds = this.easy ? 2 : 3; this.round = 0; this.deal();
  }
  deal() {
    const sets = [[[20, 100], [20, 101], [24, 96], [18, 90]], [[25, 100], [21, 110], [22, 110], [30, 120]], [[16, 96], [27, 100], [24, 108], [15, 105]], [[28, 112], [19, 120], [20, 120], [36, 108]]][this.round + (this.def.seed % 2)];
    this.opts = this.r.shuffle(sets.map(([t, l]) => ({ t, l, c: C.lcm(t, l) / t }))); this.best = Math.max(...this.opts.map(o => o.c)); this.tried = [];
  }
  get progress() { return pct(this.round, this.rounds); }
  ops = { pick(i) { const o = this.opts[i]; if (o.c === this.best) { this.good(); this.solve(); } else { this.tried.push(i); this.bad(); } } };
  solve() { if (++this.round >= this.rounds) this.win(); else this.deal(); }
}
// seed wheels: find the generator settings whose output matches the intercept
const SEEDS = {
  zeta: { title: 'The zeta seed', help: 'Arethusa\'s keystream comes from the digits of a zeta function. Find the exponent and offset that reproduce the intercept.', out: 'ARETHUSA' },
  arethusa: { title: 'Key for 4 April 1945', help: 'Set the date wheels so the generated keystream turns the intercept into the crib BULLION.', out: 'BULLION' },
  comstock: { title: 'Seeding the decoys', help: 'Dial the seed COMSTOCK into the generator to produce the decoy keystream.', out: 'COMSTOCK' },
};
class Seed extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'wheels'; const S = SEEDS[this.arg]; this.title = S.title; this.help = S.help; this.plain = S.out;
    if (this.arg === 'zeta') this.wheels = [{ label: 's', n: 8, want: this.r.int(1, 6), show: v => String(v + 2) }, { label: 'Offset', n: 6, want: this.r.int(1, 5), show: v => String(v) }];
    else if (this.arg === 'arethusa') this.wheels = [{ label: 'Month', n: 12, want: 3, show: v => String(v + 1) }, { label: 'Day', n: 30, want: 3, show: v => String(v + 1) }, { label: 'Year', n: 10, want: 5, show: v => '194' + v }];
    else this.wheels = [...'COMSTOCK'].slice(0, 8).map((c, i) => ({ label: String(i + 1), n: 26, want: num(c), show: v => A[v], near: 3 }));
    this.wheels.forEach(w => { w.v = (w.want + (w.near ? this.r.pick([-2, -1, 1, 2]) : this.r.int(1, Math.min(5, w.n - 1))) + w.n) % w.n; });
    this.stream = ws => (this.arg === 'zeta' ? C.zetaDigits(ws[0] + 2, 14).slice(ws[1], ws[1] + 8) : [...this.plain].map((_, i) => String((ws.reduce((s, v, k) => (s * 31 + v * 7 + k + 3) % 9973, 17) * (i + 3) + i * i * 7) % 10)).join(''));
    this.target = this.stream(this.wheels.map(w => w.want)); this.digits = true;
  }
  get now() { return this.stream(this.wheels.map(w => w.v)); }
  get text() { const s = this.now; return [...this.plain].map((c, i) => (this.arg === 'comstock' ? (this.wheels[i].v === this.wheels[i].want ? c : chr(num(c) + this.wheels[i].v - this.wheels[i].want)) : chr(num(c) + (+s[i]) - (+this.target[i])))).join(''); }
}
wheeled(Seed);
// binary switches
class Switches extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'switches'; this.title = 'Down for zero, up for one';
    this.help = 'Each switch is worth the number under it. Flip switches up until they add to the target.';
    this.list = this.easy ? [45, 86] : [86, 1945 % 256, 173]; this.labels = this.easy ? ['Year 45', '6 August'] : ['6 August', '1945 mod 256', 'Check word']; this.round = 0; this.bits = Array(8).fill(0);
  }
  get want() { return this.list[this.round]; }
  get val() { return this.bits.reduce((s, b) => s * 2 + b, 0); }
  get progress() { return this.status === 'won' ? 1 : pct(this.round, this.list.length); }
  ops = { flip(i) { this.bits[i] ^= 1; this.emit('tick'); this.idle = 0; if (this.val === this.want) { this.good(); this.solve(); } } };
  solve() { if (++this.round >= this.list.length) { this.round--; this.bits = [...this.want.toString(2).padStart(8, '0')].map(Number); this.win(); } else this.bits = Array(8).fill(0); }
}

// ---------------------------------------------------------------- Baudot
class Baudot extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'baudot'; this.title = 'Baudot code';
    this.help = 'Punch each letter onto five-hole tape. The chart gives the pattern for every letter.';
    this.word = letters(this.arg) || 'RUDY'; this.i = 0; this.bits = [0, 0, 0, 0, 0];
    this.chart = this.r.shuffle([...new Set([...this.word, 'E', 'T', 'A', 'O'])]).sort();
  }
  get progress() { return pct(this.i, this.word.length); }
  ops = {
    flip(i) { this.bits[i] ^= 1; this.emit('tick'); },
    punch() { if (this.bits.join('') === C.BAUDOT[this.word[this.i]]) { this.good(); this.solve(); } else this.bad(); },
  };
  solve() { this.i++; this.bits = [0, 0, 0, 0, 0]; if (this.i >= this.word.length) this.win(); }
}

export const CIPHER = {
  subst: Subst, numeric: Subst, vigenere: Vigenere, rotor: Rotor, morse: Morse, pad: Pad, cards: Cards, huff: Huff, traffic: Traffic, phreak: Phreak, bell: Bell, baudot: Baudot,
  turing: (d, o) => new (d.arg === 'abacus' ? Abacus : d.arg === 'pipeline' ? Pipeline : Turing)(d, o),
  depth: (d, o) => new (d.arg === 'depth' ? Traces : d.arg === 'stego' || d.arg === 'vaneck' ? Stego : Crib)(d, o),
  cycle: (d, o) => new (d.arg === 'cycle' ? Gears : d.arg === 'azure' ? Switches : Seed)(d, o),
};
