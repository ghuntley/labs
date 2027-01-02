// Odd jobs: timing, ordering, locks, entropy and a fair division.
import { Mission, pct } from '../mission.js';
import { T } from '../tuning.js';
import { clamp } from '../util.js';

// ---------------------------------------------------------------- rhythm
const TUNES = {
  organ: { title: 'Voicing the organ', help: 'Sound each pipe as its note crosses the line.', lanes: ['C', 'E', 'G', 'C′'], notes: [60, 64, 67, 72], voice: 'organ', seq: '0123210301232', bpm: 84 },
  bugle: { title: 'Reveille on the stairs', help: 'Play each call as it crosses the line so the stairwell rings in sympathy.', lanes: ['G', 'C', 'E', 'G′'], notes: [67, 72, 76, 79], voice: 'brass', seq: '0121212321210', bpm: 100 },
  fist: { title: 'Matching the fist', help: 'Copy the operator\'s rhythm. Every hand on a Morse key has its own timing.', lanes: ['Dit', 'Dah'], notes: [81, 81], voice: 'morse', seq: '0010110 00110'.replace(' ', ''), bpm: 110, gaps: '1121112112112' },
  dance: { title: 'The first dance', help: 'Lead each step on the beat.', lanes: ['Left', 'Turn', 'Right'], notes: [62, 66, 69], voice: 'pluck', seq: '012101210121', bpm: 92, gaps: '211211211211' },
  turntable: { title: 'Project X', help: 'Drop each needle exactly as its mark crosses the line to keep the two records in step.', lanes: ['Left deck', 'Right deck'], notes: [57, 64], voice: 'pluck', seq: '01011001101001', bpm: 104 },
};
class Rhythm extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'rhythm'; const L = this.L = TUNES[this.arg]; this.title = L.title; this.help = L.help; this.lanes = L.lanes;
    const beat = 60 / L.bpm * (this.easy ? 1.25 : 1); let t = 2;
    this.notes = [...L.seq].map((c, i) => { const n = { lane: +c, t, hit: 0 }; t += beat * (+(L.gaps?.[i] || 1)); return n; });
    this.end = t + 0.6; this.win_ = T.beatWindowS * (this.easy ? 1.5 : 1.1); this.hits = 0; this.need = Math.ceil(this.notes.length * (this.easy ? 0.5 : 0.65)); this.combo = 0; this.lead = 2;
  }
  get progress() { return pct(this.hits, this.need); }
  ops = {
    hit(lane) {
      let best = null; for (const n of this.notes) if (!n.hit && n.lane === lane && Math.abs(n.t - this.t) <= this.win_ && (!best || Math.abs(n.t - this.t) < Math.abs(best.t - this.t))) best = n;
      if (!best) { this.combo = 0; this.emit('miss', { lane }); return; }
      const perfect = Math.abs(best.t - this.t) <= T.perfectWindowS; best.hit = perfect ? 2 : 1; this.hits++; this.combo++; this.bonus += perfect ? 15 : 5;
      this.emit('note', { lane, midi: this.L.notes[lane], voice: this.L.voice, perfect }); this.idle = 0;
    },
  };
  tick() {
    for (const n of this.notes) if (!n.hit && this.t - n.t > this.win_) { n.hit = -1; this.combo = 0; this.emit('miss', { lane: n.lane }); this.touch(); }
    if (this.t > this.end) { if (this.hits >= this.need) this.win(); else this.lose(`Only ${this.hits} of ${this.notes.length} landed. ${this.need} were needed.`); }
  }
  solve(hint) { if (hint) { this.need = Math.max(1, this.need - 2); return; } }
  auto() { for (const n of this.notes) if (!n.hit && Math.abs(n.t - this.t) < 0.03) this.act('hit', n.lane); return {}; }
}

// ---------------------------------------------------------------- timing gauge
const GAUGES = {
  throw: { title: 'Roses through the shutters', help: 'Let fly when the marker is inside the gap.', verb: 'Throw', need: 3, speed: 0.7, width: 0.2 },
  pan: { title: 'Panning with a wok', help: 'Swirl when the marker crosses the bright band to wash away sand and keep the gold.', verb: 'Swirl', need: 5, speed: 0.8, width: 0.24 },
  cereal: { title: 'The golden window', help: 'Each spoonful must be eaten after the milk soaks in and before it turns to paste.', verb: 'Eat', need: 5, speed: 0.45, width: 0.25, once: true },
};
class Gauge extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'gauge'; const L = this.L = GAUGES[this.arg]; this.title = L.title; this.help = L.help;
    this.hits = 0; this.lives = this.easy ? 6 : 4; this.width = L.width * (this.easy ? 1.4 : 1); this.deal();
  }
  deal() { this.p = 0; this.dir = 1; this.c = this.L.once ? this.r.range(0.5, 0.7) : this.r.range(0.3, 0.8); this.speed = this.L.speed * (1 + this.hits * 0.08) * (this.easy ? 0.8 : 1); }
  get progress() { return pct(this.hits, this.L.need); }
  get inside() { return Math.abs(this.p - this.c) <= this.width / 2; }
  tick(dt) {
    this.p += this.dir * this.speed * dt;
    if (this.L.once) { if (this.p >= 1) this.miss(); }
    else if (this.p > 1) { this.p = 1; this.dir = -1; } else if (this.p < 0) { this.p = 0; this.dir = 1; }
  }
  miss() { this.lives--; this.bad(); if (this.lives <= 0) this.lose('Out of chances.'); else this.deal(); }
  ops = { hit() { if (this.inside) { this.hits++; if (Math.abs(this.p - this.c) < this.width / 6) this.bonus += 30; this.good(); if (this.hits >= this.L.need) this.win(); else this.deal(); } else this.miss(); } };
  solve(hint) { if (hint) { this.lives++; this.width = Math.min(0.5, this.width * 1.3); } }
  auto() { if (Math.abs(this.p - this.c) < this.width / 4) this.act('hit'); return {}; }
}

// ---------------------------------------------------------------- ordering
class Order extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'order'; this.title = 'In the right order'; this.help = 'Choose the steps in the order they must happen.';
    this.steps = this.arg.split(';'); this.i = 0;
    do this.pool = this.r.shuffle([...this.steps.keys()]); while (this.pool.every((v, i) => v === i));
  }
  get progress() { return pct(this.i, this.steps.length); }
  ops = { pick(k) { if (k < this.i) return false; if (k === this.i) { this.good(); this.solve(); } else this.bad({ k }); } };
  solve() { if (++this.i >= this.steps.length) this.win(); }
}

// ---------------------------------------------------------------- combination lock
class Safe extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'safe'; this.combo = this.arg.split(',').map(Number);
    const coord = this.combo.length === 4; this.coord = coord;
    this.title = coord ? 'Exchanging seconds' : 'Cracking the safe';
    this.help = coord ? 'Each of you holds half the coordinates. Turn each dial until Goto nods, then confirm.' : 'Turn the dial slowly. When the tumbler clicks loudest, set the number. Alternate direction for each number.';
    this.n = coord ? 60 : 100; this.i = 0; this.v = 0; this.tol = T.safeTolTicks * (this.easy ? 2 : 1);
    if (this.combo[0] < 5) this.v = 20;
  }
  get want() { return this.combo[this.i]; }
  get dir() { return this.i % 2 ? -1 : 1; }
  get off() { const d = Math.abs(this.v - this.want) % this.n; return Math.min(d, this.n - d); }
  get feel() { return clamp(1 - this.off / 12, 0, 1); }
  get progress() { return this.status === 'won' ? 1 : pct(this.i, this.combo.length); }
  ops = {
    turn(d) { this.v = (((Math.round(this.v + d)) % this.n) + this.n) % this.n; this.emit('dial', { k: this.feel }); },
    to(v) { const n = ((Math.round(v) % this.n) + this.n) % this.n; if (n !== this.v) { this.v = n; this.emit('dial', { k: this.feel }); } },
    set() { if (this.off <= this.tol) { this.good(); this.solve(); } else this.bad(); },
  };
  solve(hint) { this.v = this.want; if (hint) return; if (++this.i >= this.combo.length) { this.i--; this.win(); } }
}

// ---------------------------------------------------------------- entropy and wiping
class Entropy extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'entropy'; this.wipe = this.arg === 'wipe';
    if (this.wipe) {
      this.title = 'Wiping the drive'; this.help = 'Overwrite every marked block before the police reach the car. Leave the clean blocks alone.';
      this.W = 8; this.H = 6; this.cells = Array(48).fill(0); this.r.shuffle([...this.cells.keys()]).slice(0, this.easy ? 12 : 16).forEach(i => this.cells[i] = 1);
      this.total = this.cells.filter(Boolean).length; this.left = this.total; this.time = this.limit = this.easy ? 40 : 25;
    } else {
      this.title = 'Gathering entropy'; this.help = 'Stir across the screen with a finger or the pointer, or mash keys, to feed Ordo randomness. Repeating the same move adds nothing.';
      this.bits = 0; this.need = 4096; this.seen = []; this.W = 16; this.H = 10; this.heat = new Float32Array(160);
    }
  }
  get progress() { return this.wipe ? pct(this.total - this.left, this.total) : pct(this.bits, this.need); }
  tick(dt) { if (this.wipe) { const s = Math.ceil(this.time); this.time -= dt; if (Math.ceil(this.time) !== s) this.touch(); if (this.time <= 0) { this.time = 0; this.lose('The police arrived before the drive was clean.'); } } }
  ops = {
    stir(k) {
      if (this.wipe) return false; k = ((k % 160) + 160) % 160;
      const rep = this.seen.filter(s => s === k).length; this.seen.push(k); if (this.seen.length > 12) this.seen.shift();
      const add = rep ? 8 : this.easy ? 128 : 80; this.bits = Math.min(this.need, this.bits + add); this.heat[k] = 1; this.idle = 0;
      if (!rep && this.seen.length % 4 === 0) this.emit('tick');
      if (this.bits >= this.need) { this.good(); this.win(); }
    },
    tap(i) {
      if (!this.wipe) return false;
      if (this.cells[i] === 1) { this.cells[i] = 2; this.left--; this.good({ i }); if (!this.left) { this.bonus = Math.round(this.time * 10); this.win(); } }
      else if (this.cells[i] === 0) { this.time -= 2; this.bad({ i }); }
    },
  };
  solve(hint) { if (this.wipe) { if (hint) this.time += 5; this.ops.tap.call(this, this.cells.indexOf(1)); } else for (let k = 0; k < (hint ? 16 : 6) && !this.over; k++) this.ops.stir.call(this, (this.k = ((this.k || 0) + 37) % 160)); }
}

// ---------------------------------------------------------------- dividing the estate
const HEIRLOOMS = [['Grand piano', 9, 6], ['Dining table', 6, 8], ['Cuckoo clock', 4, 9], ['Rolltop desk', 7, 5], ['China service', 5, 7], ['Steamer trunk', 2, 8], ['Wingback chair', 4, 3], ['Globe', 3, 4], ['Bookcase', 3, 2], ['Silver tea set', 8, 3], ['Quilt', 1, 9], ['Typewriter', 2, 5]];
class Divide extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'divide'; this.title = 'The Golgotha of furniture';
    this.help = 'Every heirloom has a cash value and a sentimental value. Share them among three heirs so each gets a fair portion of both.';
    // build from a known fair split
    for (;;) {
      const items = this.r.shuffle([...HEIRLOOMS]).slice(0, 9).map(([name, c, s]) => ({ name, c, s, to: -1 }));
      const tc = items.reduce((a, i) => a + i.c, 0) / 3, ts = items.reduce((a, i) => a + i.s, 0) / 3;
      const sums = [0, 1, 2].map(k => items.slice(k * 3, k * 3 + 3).reduce((a, i) => [a[0] + i.c, a[1] + i.s], [0, 0]));
      if (sums.every(([c, s]) => Math.abs(c - tc) <= 2 && Math.abs(s - ts) <= 2)) { items.forEach((it, i) => it.sol = (i / 3) | 0); this.items = this.r.shuffle(items); this.fair = [tc, ts]; break; }
    }
    this.tol = this.easy ? 4 : 3; this.heirs = ['Uncle Red', 'Aunt Nina', 'Randy\'s father'];
  }
  sum(k) { return this.items.filter(i => i.to === k).reduce((a, i) => [a[0] + i.c, a[1] + i.s], [0, 0]); }
  ok(k) { const [c, s] = this.sum(k); return Math.abs(c - this.fair[0]) <= this.tol && Math.abs(s - this.fair[1]) <= this.tol; }
  get progress() { return this.status === 'won' ? 1 : pct(this.items.filter(i => i.to >= 0).length, this.items.length) * 0.9; }
  ops = {
    give(i, k) { this.items[i].to = this.items[i].to === k ? -1 : k; this.emit('click'); this.idle = 0; this.check(); },
  };
  check() { if (this.items.every(i => i.to >= 0)) { if ([0, 1, 2].every(k => this.ok(k))) { this.good(); this.win(); } else this.emit('deny'); } }
  solve(hint) {
    if (hint) { const it = this.items.find(i => i.to !== i.sol); if (it) it.to = it.sol; this.tol += 0.5; }
    else this.items.forEach(i => i.to = i.sol);
    this.check();
  }
}

export const TASK = { tune: (d, o) => new (TUNES[d.arg] ? Rhythm : Gauge)(d, o), order: Order, safe: Safe, entropy: Entropy, divide: Divide };
