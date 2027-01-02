// Dialogue, worksheets, assembly sequences, image searches and codes.
import { T } from './tuning.js';
import { Sim } from './sim.js';
import { solve } from './expr.js';
import { clamp } from './util.js';

const shuffle = (a, R) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Talk extends Sim {
  constructor(beat, o) { super(beat, o); this.i = 0; this.reply = null; this.tried = new Set(); this.log = []; this.enter(); }
  get item() { return this.beat.items[this.i]; }
  get line() { return this.reply || (this.item.t === 'say' ? this.item : null); }
  get asking() { return !this.over && !this.reply && this.item.t === 'ask'; }
  enter() {
    this.reply = null; this.tried = new Set();
    this.progress = this.i / this.beat.items.length;
    if (this.i >= this.beat.items.length) { this.i--; return this.win(); }
    if (this.item.t === 'ask') this.opts = shuffle(this.item.opts, this.R);
    else this.log.push(this.item);
    this.emit('line', { line: this.line });
  }
  act(cmd, k) {
    if (this.over) return;
    if (cmd === 'next' && !this.asking) {
      if (this.reply && this.reply.q === 0) { this.reply = null; this.emit('line', { line: null }); return; }
      this.i++; this.enter();
    } else if (cmd === 'choose' && this.asking) {
      const o = this.opts[k]; if (!o || this.tried.has(k)) return;
      this.tried.add(k);
      if (o.q === 0) this.misses++; else if (o.q === 2 && this.tried.size === 1) this.bonus += 10;
      this.reply = { who: o.who, text: o.reply, q: o.q, p: this.item.p, as: o.as, i: this.i, j: this.item.opts.indexOf(o) };
      if (o.q) this.log.push(this.reply);
      this.emit('chose', { q: o.q }); this.emit('line', { line: this.reply });
    }
  }
}

export class Calc extends Sim {
  constructor(beat, o) { super(beat, o); this.v = Object.fromEntries(beat.vars.map((v) => [v.id, v.init])); this.hints = 0; this.eval(); }
  eval() { this.r = solve(this.beat, this.v); this.progress = (this.r.goals.filter(Boolean).length / this.r.goals.length) * 0.95; }
  set(id, val) {
    const v = this.beat.vars.find((q) => q.id === id); if (!v) return;
    if (v.type === 'range') val = clamp(+(v.min + Math.round((val - v.min) / v.step) * v.step).toFixed(6), v.min, v.max);
    else if (v.type === 'toggle') val = val ? 1 : 0;
    else if (!v.opts.some((o) => o[1] === val)) return;
    const before = this.r.goals;
    this.v[id] = val; this.eval();
    if (this.r.goals.some((g, i) => g && !before[i])) this.emit('goal');
  }
  act(cmd, a, b) {
    if (this.over) return;
    if (cmd === 'set') this.set(a, b);
    else if (cmd === 'nudge') { const v = this.beat.vars.find((q) => q.id === a); if (v?.type === 'range') this.set(a, this.v[a] + b * v.step); }
    else if (cmd === 'reset') { for (const v of this.beat.vars) this.v[v.id] = v.init; this.eval(); }
    else if (cmd === 'hint') {
      const v = this.beat.vars.find((q) => this.v[q.id] !== this.beat.answer[q.id]);
      if (v) { this.misses++; this.hints++; this.set(v.id, this.beat.answer[v.id]); this.emit('hinted', { id: v.id }); }
    } else if (cmd === 'go') {
      if (this.r.done) this.win(); else this.miss('Not yet: ' + this.beat.items[this.r.goals.indexOf(false)].label + '.');
    }
  }
}

export class Build extends Sim {
  constructor(beat, o) {
    super(beat, o); this.i = 0;
    const opts = new Map();
    for (const it of beat.items) { const e = opts.get(it.pick) || { label: it.pick, left: 0 }; e.left++; opts.set(it.pick, e); }
    for (const d of beat.decoys || []) if (!opts.has(d.label)) opts.set(d.label, { label: d.label, left: 1, why: d.why, d: beat.decoys.indexOf(d) });
    this.opts = shuffle([...opts.values()], this.R); this.wrong = 0;
  }
  get item() { return this.beat.items[this.i]; }
  act(cmd, k) {
    if (this.over) return;
    if (cmd === 'hint') { this.misses++; this.emit('hinted', { k: this.opts.findIndex((o) => o.label === this.item.pick) }); return; }
    if (cmd !== 'pick') return;
    const o = this.opts[k]; if (!o || o.left <= 0) return;
    if (o.label === this.item.pick) {
      o.left--; const it = this.item; this.i++; this.wrong = 0;
      this.progress = this.i / this.beat.items.length;
      this.emit('placed', { item: it, k, n: this.i });
      if (this.i >= this.beat.items.length) { this.i--; this.win(); }
    } else {
      this.wrong++;
      if (o.why) o.left = 0;
      this.emit('wrong', { k });
      this.miss(o.why || 'That comes later.');
      if (this.wrong >= T.hintAfterMisses) this.emit('hinted', { k: this.opts.findIndex((q) => q.label === this.item.pick) });
    }
  }
}

export class Scan extends Sim {
  constructor(beat, o) { super(beat, o); this.i = 0; this.wrong = 0; this.aspect = 4 / 3; this.tol = T.scanTol * this.D.window; }
  get item() { return this.beat.items[this.i]; }
  act(cmd, x, y) {
    if (this.over) return;
    if (cmd === 'hint') { this.misses++; this.emit('hinted', { x: this.item.x, y: this.item.y }); return; }
    if (cmd !== 'pick') return;
    const it = this.item, d = Math.hypot(x - it.x, (y - it.y) / this.aspect);
    if (d <= this.tol) {
      this.i++; this.wrong = 0; this.progress = this.i / this.beat.items.length;
      this.emit('found', { item: it, n: this.i });
      if (this.i >= this.beat.items.length) { this.i--; this.win(); }
    } else {
      this.wrong++; this.emit('wrong', { x, y });
      if (this.wrong % 2 === 0) this.misses++;
      if (this.wrong === T.hintAfterMisses) this.emit('hinted', { x: it.x, y: it.y });
    }
  }
}

export const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
export const hex = (c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0');

// Each message becomes a list of groups {ch, seq}; the player keys in the first few and the rest fill themselves.
export class Code extends Sim {
  constructor(beat, o) { super(beat, o); this.mode = beat.mode; this.i = -1; this.next(); }
  get item() { return this.beat.items[this.i]; }
  next() {
    this.i++; this.g = 0; this.k = 0; this.waiting = false;
    if (this.i >= this.beat.items.length) { this.i--; return this.win(); }
    const L = this.item.label;
    if (this.mode === 'hex') this.groups = [...L].map((ch) => ({ ch, seq: ch === ' ' ? '' : hex(ch) }));
    else if (this.mode === 'morse') this.groups = [...L].map((ch) => ({ ch, seq: MORSE[ch] || '' }));
    else this.groups = L.includes(' ') ? L.split(' ').map((ch) => ({ ch, seq: ch })) : [...L].map((ch) => ({ ch, seq: ch }));
    const cap = this.mode === 'hex' ? T.hexMax : this.mode === 'morse' ? T.morseMax : 99;
    let n = 0; for (const g of this.groups) g.auto = !g.seq || n++ >= cap;
    this.skipAuto();
    this.emit('message', { item: this.item });
  }
  skipAuto() { while (this.g < this.groups.length && this.groups[this.g].auto) this.g++; }
  get want() { return this.waiting || this.over ? null : this.groups[this.g].seq[this.k]; }
  get keys() { return this.mode === 'morse' ? ['.', '-'] : [...'0123456789ABCDEF']; }
  act(cmd, key) {
    if (this.over) return;
    if (cmd === 'next') { if (this.waiting) this.next(); return; }
    if (cmd !== 'key' || this.waiting) return;
    const g = this.groups[this.g];
    if (key !== g.seq[this.k]) { this.slips = (this.slips || 0) + 1; if (this.slips % 3 === 0) this.misses++; this.emit('wrong', { key }); return; }
    this.k++; this.emit('key', { key, n: this.k });
    if (this.k >= g.seq.length) {
      this.k = 0; this.g++; this.emit('char', { ch: g.ch, g: this.g }); this.skipAuto();
      if (this.g >= this.groups.length) { this.waiting = true; this.emit('decoded', { item: this.item }); }
    }
    this.progress = (this.i + this.g / this.groups.length) / this.beat.items.length;
  }
}
