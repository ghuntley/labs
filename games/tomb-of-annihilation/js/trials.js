// Challenges and puzzles. Pure rules stepped in seconds; the view and the interface draw them.
import { T, FEEL } from './tuning.js';
import { GODS, RIVALS } from './data.js';
import { rng, clamp, approach, hashStr } from './util.js';

export const IDLE = { x: 0, y: 0, act: false, actP: false, dx: 0, dy: 0 };
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class Trial {
  constructor(id, o = {}) {
    this.id = id; this.r = rng(o.seed ?? hashStr(id)); this.ease = clamp(o.ease || 0, -0.2, 0.6); this.t = 0; this.events = []; this.over = null; this.why = ''; this.score = 0; this.streak = 0; this.idle = 0;
    this.board = false;
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  win() { if (!this.over) { this.over = 'won'; this.emit('won'); } }
  lose(why) { if (!this.over) { this.over = 'lost'; this.why = why; this.emit('lost', { why }); } }
  good(n = 10) { this.streak++; this.score += n * Math.min(5, this.streak); this.emit('good', { n: this.streak }); }
  bad(why) { this.streak = 0; this.lives--; this.emit('bad', { why }); if (this.lives <= 0) this.lose(why); }
  get progress() { return 0; }
  get status() { return ''; }
}
const lives = (n, e) => n + Math.round(Math.max(0, e) * 5);

// ---------------------------------------------------------------- lanes: the dinosaur race, Executioner's Run, the mine cart
class Run extends Trial {
  constructor(id, o) {
    super(id, o);
    const [k, v] = id.split(' '); this.kind = k; this.v = v;
    if (v === 'assist') this.ease = Math.max(this.ease, 0.4);
    const hard = v === 'hard' ? 1.15 : 1;
    this.len = k === 'race' ? T.raceLenM : k === 'cart' ? 560 : 380;
    this.base = (k === 'run' ? 11 : k === 'cart' ? 20 : T.raceMps) * hard * (1 - this.ease * 0.3);
    this.title = { race: 'The dinosaur race', run: 'Executioner’s Run', cart: 'The long descent' }[k];
    this.tip = { race: 'Dodge the carts, jump the logs and grab mangoes for speed. Finish in the top two.', run: 'Outrun the raptors. Dodge rubble and jump the logs.', cart: 'Switch rails to dodge rockfalls and jump the spikes.' }[k];
    this.d = 0; this.lane = 0; this.x = 0; this.h = 0; this.vh = 0; this.speed = this.base * 0.6; this.boost = 0; this.slow = 0; this.safe = 0; this.buf = 0; this.cool = 0;
    this.lives = lives(k === 'race' ? 99 : 4, this.ease); this.maxLives = this.lives;
    this.g = 2 * T.jumpHeightM / T.jumpTimeS ** 2; this.v0 = this.g * T.jumpTimeS;
    this.things = [];
    const gap = this.base * (1.05 + this.ease) / hard;
    for (let d = 50; d < this.len - 30; d += gap * this.r.range(0.85, 1.3)) {
      const lane = this.r.int(-1, 1), kind = this.r();
      if (kind < 0.3) for (const l of [-1, 0, 1]) this.things.push({ d, lane: l, k: 'low' });
      else {
        this.things.push({ d, lane, k: 'high' });
        const other = [-1, 0, 1].filter(l => l !== lane), free = this.r.pick(other);
        if (kind > 0.7 && this.ease < 0.3) this.things.push({ d, lane: other.find(l => l !== free), k: 'high' });
        this.things.push({ d: d + 4, lane: free, k: 'pick' });
      }
    }
    this.rivals = k === 'race' ? ['Big Honker', 'Ubtao’s Favorite', 'Scarback'].map((name, i) => ({ name, d: 2 + i, lane: [-1, 1, 0][i], x: [-1, 1, 0.4][i], pace: [1.04, 0.98, 0.92][i] * (1 - this.ease * 0.25) })) : [];
    this.chaser = 14;
  }
  get progress() { return clamp(this.d / this.len, 0, 1); }
  get place() { return 1 + this.rivals.filter(r => r.d > this.d).length; }
  get status() { return this.kind === 'race' ? `Place ${this.place} of 4` : `${Math.round(this.len - this.d)} m to go`; }
  step(dt, inp) {
    if (this.over) return; this.t += dt;
    if (this.t < 1.2) return; // a breath at the line
    this.cool -= dt;
    let dir = inp.dx || 0;
    if (dir) this.cool = T.laneRepeatS;
    else if (Math.abs(inp.x) > 0.5 && this.cool <= 0) { dir = Math.sign(inp.x); this.cool = T.laneRepeatS; }
    if (Math.abs(inp.x) < 0.3) this.cool = 0;
    if (dir) { const l = clamp(this.lane + dir, -1, 1); if (l !== this.lane) { this.lane = l; this.emit('lane'); } }
    this.x = approach(this.x, this.lane, T.laneRatePerS * dt);
    // jumping, with a short buffer before landing
    if (inp.actP) this.buf = FEEL.buffer ? T.jumpBufferMs / 1000 : dt;
    else this.buf -= dt;
    if (this.h <= 0 && this.buf > 0) { this.vh = this.v0; this.h = 0.001; this.buf = 0; this.emit('jump'); }
    if (this.h > 0) { this.vh -= this.g * (this.vh < 0 ? T.fallScale : 1) * dt; this.h += this.vh * dt; if (this.h <= 0) { this.h = 0; this.vh = 0; this.emit('land'); } }
    this.boost -= dt; this.slow -= dt; this.safe -= dt;
    const want = this.base * (this.slow > 0 ? 0.55 : 1) + (this.boost > 0 ? T.boostMps * this.base / 17 : 0);
    this.speed = approach(this.speed, want, (want < this.speed ? 40 : 10) * dt);
    const d0 = this.d; this.d += this.speed * dt;
    for (const o of this.things) {
      if (o.done || o.d > this.d + 0.6) continue;
      if (o.late === undefined && o.d < d0 - 1.5) { o.done = true; continue; }
      const off = Math.abs(o.lane - this.x);
      if (o.k === 'pick') { if (off < 0.5 * T.pickScale) { o.done = o.got = true; this.boost = 1.8; this.chaser = Math.min(20, this.chaser + 3); this.good(); } continue; }
      if (o.d > this.d) continue;
      // a jump pressed a moment late still clears a low obstacle
      if (o.late !== undefined) {
        if (this.h > 0) { o.done = true; this.good(5); continue; }
        if ((o.late -= dt) > 0) continue;
      } else if (o.k === 'low' && FEEL.coyote && this.h <= 0.35 && this.safe <= 0 && off <= 0.5 * T.hurtScale + 0.1) { o.late = T.coyoteMs / 1000; continue; }
      o.done = true;
      if (o.late === undefined && (off > 0.5 * T.hurtScale + 0.1 || (o.k === 'low' && this.h > 0.35))) { if (off < 0.6) this.good(5); continue; }
      if (this.safe > 0) continue;
      o.hit = true; this.safe = T.mercyS; this.slow = 1; this.boost = 0; this.chaser -= 5;
      this.bad(o.k === 'low' ? 'You tripped. Jump the low obstacles.' : 'You ran into an obstacle. Change lanes sooner.');
      if (this.over) return;
    }
    for (const r of this.rivals) {
      const lead = clamp((this.d - r.d) / 200, -0.06, 0.06); // keep the pack in sight
      r.d += this.base * (r.pace + lead) * dt;
      const ahead = this.things.find(o => o.k === 'high' && o.d > r.d && o.d < r.d + 12 && o.lane === r.lane);
      if (ahead) r.lane = [-1, 0, 1].find(l => !this.things.some(o => o.k === 'high' && o.d === ahead.d && o.lane === l));
      r.x = approach(r.x, r.lane, 4 * dt);
    }
    if (this.d >= this.len) { if (this.kind === 'race' && this.place > 2) this.lose(`You finished ${this.place === 3 ? 'third' : 'last'}. Grab more mangoes.`); else { this.score += 100 * (this.kind === 'race' ? 5 - this.place : this.lives); this.win(); } }
  }
  bot() {
    const look = this.things.filter(o => !o.done && o.d > this.d && o.d < this.d + this.speed * 0.9);
    const inp = { ...IDLE };
    const next = look[0]; if (!next) return inp;
    const row = look.filter(o => Math.abs(o.d - next.d) < 5);
    if (row.some(o => o.k === 'low')) { if (next.d - this.d < this.speed * 0.25) inp.actP = true; return inp; }
    const blocked = l => row.some(o => o.k === 'high' && o.lane === l), pick = row.find(o => o.k === 'pick');
    const want = pick ? pick.lane : blocked(this.lane) ? [-1, 0, 1].find(l => !blocked(l)) : this.lane;
    if (want !== this.lane) inp.dx = Math.sign(want - this.lane);
    return inp;
  }
}

// ---------------------------------------------------------------- flight through rings over the canopy
class Flight extends Trial {
  constructor(id, o) {
    super(id, o); this.kind = 'flight'; this.title = 'Dance of the Seven Winds'; this.tip = 'Steer through the rings of wind. Hold to soar faster.';
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.d = 0; this.speed = 26; this.got = 0; this.i = 0;
    this.rings = []; let x = 0, y = 0;
    for (let i = 0; i < 16; i++) { x = clamp(x + this.r.range(-9, 9), -14, 14); y = clamp(y + this.r.range(-5, 5), -6, 8); this.rings.push({ d: 70 + i * 48, x, y }); }
    this.need = Math.round(10 - this.ease * 8); this.rad = 3.4 * T.pickScale * (1 + this.ease);
  }
  get progress() { return this.i / this.rings.length; }
  get status() { return `Rings ${this.got} / ${this.need}`; }
  step(dt, inp) {
    if (this.over) return; this.t += dt;
    const k = Math.min(1, dt * 6); this.vx += (inp.x * 16 - this.vx) * k; this.vy += (inp.y * 12 - this.vy) * k;
    this.x = clamp(this.x + this.vx * dt, -18, 18); this.y = clamp(this.y + this.vy * dt, -9, 11);
    this.soaring = !!inp.act; this.speed = approach(this.speed, inp.act ? 36 : 26, 20 * dt); this.d += this.speed * dt;
    const r = this.rings[this.i];
    if (r && this.d >= r.d) {
      this.i++;
      if (Math.hypot(r.x - this.x, r.y - this.y) < this.rad) { r.hit = true; this.got++; this.good(20); } else { r.miss = true; this.streak = 0; this.emit('miss'); }
      if (this.got + this.rings.length - this.i < this.need) this.lose('Too many rings slipped past.');
      else if (this.i >= this.rings.length) this.win();
    }
  }
  bot() { const r = this.rings[this.i]; return r ? { ...IDLE, x: clamp((r.x - this.x) / 3, -1, 1), y: clamp((r.y - this.y) / 2.5, -1, 1) } : IDLE; }
}

// ---------------------------------------------------------------- balance: climbing and crossing beams
class Balance extends Trial {
  constructor(id, o) {
    super(id, o); this.kind = id; this.title = id === 'climb' ? 'The climb' : 'Across the beams';
    this.tip = id === 'climb' ? 'Lean against the sway to keep your grip while you climb.' : 'Keep your weight over the beam as you cross the pit.';
    this.p = 0; this.vel = 0; this.up = 0; this.dur = 14; this.zone = 0.55 * (1 + this.ease); this.lives = lives(3, this.ease); this.maxLives = this.lives; this.safe = 1; this.ph = this.r() * 6;
  }
  get progress() { return this.up; }
  get status() { return `${Math.round(this.up * 100)}% ${this.kind === 'climb' ? 'climbed' : 'across'}`; }
  step(dt, inp) {
    if (this.over) return; this.t += dt; this.safe -= dt;
    if (this.t < 1) return;
    const gust = (Math.sin(this.t * 1.3 + this.ph) * 0.9 + Math.sin(this.t * 2.9 + this.ph * 2) * 0.5 + this.p * 1.1) * (1 - this.ease * 0.8);
    this.vel += (gust + inp.x * 3.2) * dt; this.vel *= Math.exp(-1.6 * dt); this.p += this.vel * dt;
    const steady = Math.abs(this.p) < this.zone;
    const before = Math.floor(this.up * 8); this.up = Math.min(1, this.up + dt / this.dur * (steady ? 1 : 0.4));
    if (Math.floor(this.up * 8) > before) this.good();
    if (Math.abs(this.p) >= 1) { this.p = 0; this.vel = 0; this.safe = T.mercyS; this.bad(this.kind === 'climb' ? 'You lost your grip.' : 'You slipped from the beam.'); }
    if (this.up >= 1) this.win();
  }
  bot() { return { ...IDLE, x: clamp(-(this.p * 4 + this.vel * 1.5), -1, 1) }; }
}

// ---------------------------------------------------------------- rhythm: the false goddess and the dance
class Rhythm extends Trial {
  constructor(id, o) {
    super(id, o); this.kind = 'ritual'; this.v = id.split(' ')[1] || 'rite';
    this.title = this.v === 'dance' ? 'Steps of the Seven Winds' : 'A goddess for one night';
    this.tip = 'Press as each beat reaches the ring.';
    this.beat = 60 / 100; this.win_ = T.hitWindowMs / 1000 * (1 + this.ease); this.notes = [];
    const pats = this.v === 'dance' ? ['x.x.xxx.', 'x.xxx.x.', 'xxx.x.x.'] : ['x...x.x.', 'x.x.x...', 'x..x..x.'];
    for (let b = 0; b < 8; b++) [...pats[b % 3]].forEach((c, i) => { if (c === 'x') this.notes.push({ t: 2 + (b * 4 + i / 2) * this.beat }); });
    this.need = Math.ceil(this.notes.length * (0.6 - this.ease * 0.5)); this.got = 0; this.last = -1; this.end = this.notes[this.notes.length - 1].t + 1;
  }
  get progress() { return clamp(this.t / this.end, 0, 1); }
  get status() { return `Beats ${this.got} / ${this.need}`; }
  step(dt, inp) {
    if (this.over) return; this.t += dt;
    const b = Math.floor((this.t - 2) / this.beat); if (b !== this.last && this.t > 2 - this.beat * 3) { this.last = b; this.emit('beat', { n: b }); }
    if (inp.actP) {
      const n = this.notes.find(q => !q.done && Math.abs(q.t - this.t) <= this.win_);
      if (n) { n.done = n.hit = true; this.got++; this.good(Math.abs(n.t - this.t) < T.perfectWindowMs / 1000 ? 20 : 10); } else { this.streak = 0; this.emit('miss'); }
    }
    for (const n of this.notes) if (!n.done && this.t - n.t > this.win_) { n.done = true; this.streak = 0; this.emit('miss'); }
    if (this.t > this.end) { if (this.got >= this.need) this.win(); else this.lose('The rhythm fell apart.'); }
  }
  bot() { return { ...IDLE, actP: this.notes.some(n => !n.done && Math.abs(n.t - this.t) < 0.02) }; }
}

// ---------------------------------------------------------------- board puzzles
class Board extends Trial {
  constructor(id, o) { super(id, o); this.board = true; this.hinted = false; this.mistakes = 0; this.limit = 3 + Math.round(Math.max(0, this.ease) * 4); this.canFail = !!o.canFail; }
  step(dt) { if (this.over) return; this.t += dt; this.idle += dt; if (this.idle > T.puzzleHintS && !this.hinted) this.hint(); }
  wrong(why) { this.mistakes++; this.streak = 0; this.emit('bad', { why }); if (this.canFail && this.mistakes >= this.limit) this.lose(why); }
  press(i) { if (this.over) return; this.idle = 0; this.hinted = false; this.mark = -1; this.act(i); }
  hint() { this.hinted = true; this.mark = this.answer(); this.emit('hint'); }
  get status() { return this.canFail ? `Mistakes ${this.mistakes} / ${this.limit}` : ''; }
}

const SEQ = {
  croc: ['The man and the crocodile', 'Act out the old tale in order.', ['River', 'Crocodile', 'Crossing', 'Shore', 'Shoulders', 'Home']],
  ijin: ['I’jin’s hieroglyphs', 'Watch the signs your friend calls, then step on them in order.', ['Vulture', 'Hare', 'Serpent', 'Eye', 'Sun', 'Reed']],
  trials: ['The five trials', 'Remember the order of the trials and repeat it.', ['Triangle', 'Pages', 'Feast', 'Candles', 'Rhymes', 'Lock']],
};
class Sequence extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'sequence'; const v = this.v = id.split(' ')[1] || 'ijin';
    const [title, tip, names] = SEQ[v]; this.title = title; this.tip = tip; this.cols = 3;
    this.order = v === 'croc' ? [0, 1, 2, 3, 4, 5] : v === 'trials' ? [0, 1, 2, 3, 4] : [0, ...shuffle([1, 2, 3, 4, 5], this.r).slice(0, 4)];
    this.cells = shuffle(names.map((n, i) => ({ n, i })), this.r); this.k = 0; this.show = 0;
    this.story = v === 'croc' ? 'At the river a crocodile offered a crossing. On the far shore the man lifted it onto his shoulders and carried it home.' : '';
    if (v === 'croc') this.show = -1;
  }
  get showing() { return this.show >= 0 && this.show < this.order.length * 0.8 + 0.4; }
  get lit() { return this.showing ? this.cells.findIndex(c => c.i === this.order[Math.floor(this.show / 0.8)]) : -1; }
  step(dt) {
    if (this.showing) { const a = this.lit; this.show += dt; if (this.lit !== a && this.lit >= 0) this.emit('show', { n: Math.floor(this.show / 0.8) }); return; }
    super.step(dt);
  }
  get progress() { return this.k / this.order.length; }
  answer() { return this.cells.findIndex(c => c.i === this.order[this.k]); }
  hint() { if (this.v === 'croc') super.hint(); else { this.show = 0; this.k = 0; this.idle = 0; } }
  act(i) {
    if (this.showing) return;
    if (i === this.answer()) { this.k++; this.good(); if (this.k === this.order.length) this.win(); }
    else { this.wrong('That was the wrong sign.'); if (this.v !== 'croc' && !this.over) { this.k = 0; this.show = 0; } }
  }
  view() { return this.cells.map((c, i) => ({ t: c.n, g: c.i, on: i === this.lit || this.order.indexOf(c.i) > -1 && this.order.indexOf(c.i) < this.k, hint: i === this.mark })); }
  get note() { return this.story || (this.showing ? 'Watch closely…' : `Your turn: ${this.k} of ${this.order.length}`); }
}

// Cross a floor without treading on the same beast twice.
class Path extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'path'; this.title = 'Floor of beasts'; this.tip = 'Cross from the near row to the far row. Never step on the same beast twice.';
    this.names = ['Hare', 'Frog', 'Cat', 'Bird', 'Snake', 'Bear', 'Boar', 'Crab']; this.cols = 5; this.rows = 5;
    // lay one sure route first, then fill around it
    let x = this.r.int(0, 4); const route = []; const kinds = shuffle([0, 1, 2, 3, 4, 5, 6, 7], this.r);
    this.grid = Array(25).fill(-1);
    for (let y = 4; y >= 0; y--) {
      route.push(y * 5 + x);
      if (y % 2 === 1 && route.length < 7) { x = clamp(x + (this.r() < 0.5 ? -1 : 1), 0, 4); if (route[route.length - 1] === y * 5 + x) x = x === 0 ? 1 : x - 1; route.push(y * 5 + x); }
    }
    route.forEach((c, i) => { this.grid[c] = kinds[i]; });
    for (let i = 0; i < 25; i++) if (this.grid[i] < 0) this.grid[i] = this.r.int(0, 7);
    this.trail = [];
  }
  get progress() { return this.trail.length ? (5 - Math.floor(this.trail[this.trail.length - 1] / 5)) / 5 : 0; }
  ok(i, trail = this.trail) {
    if (trail.some(c => this.grid[c] === this.grid[i])) return false;
    if (!trail.length) return i >= 20;
    const c = trail[trail.length - 1]; return Math.abs(c % 5 - i % 5) + Math.abs(Math.floor(c / 5) - Math.floor(i / 5)) === 1;
  }
  solve(trail = this.trail) {
    if (trail.length && trail[trail.length - 1] < 5) return trail;
    for (let i = 0; i < 25; i++) if (this.ok(i, trail)) { const s = this.solve([...trail, i]); if (s) return s; }
    return null;
  }
  answer() { const s = this.solve(); return s ? s[this.trail.length] : this.trail[this.trail.length - 1]; }
  undo() { if (this.trail.pop() !== undefined) this.emit('undo'); }
  act(i) {
    if (i === this.trail[this.trail.length - 1]) return this.undo();
    if (this.ok(i)) { this.trail.push(i); this.good(); if (i < 5) this.win(); return; }
    const c = this.trail[this.trail.length - 1];
    const adj = c === undefined ? i >= 20 : Math.abs(c % 5 - i % 5) + Math.abs(Math.floor(c / 5) - Math.floor(i / 5)) === 1;
    if (adj) this.wrong(`You have already stepped on the ${this.names[this.grid[i]].toLowerCase()}.`); else this.emit('deny');
  }
  view() { return this.grid.map((g, i) => ({ t: this.names[g], g, on: this.trail.includes(i), cur: i === this.trail[this.trail.length - 1], dim: !this.ok(i) && !this.trail.includes(i), hint: i === this.mark })); }
  get note() { return this.solve() ? 'Step on your current tile to go back.' : 'No way on from here. Step back.'; }
}

// The six keys of Unkh, laid over one another.
class Keys extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'keys'; this.title = 'The many keys'; this.tip = 'Lay the shrine keys over one another. Choose the key that carries every tooth they show together.'; this.cols = 2;
    const bits = shuffle([0, 1, 2, 3, 4, 5, 6, 7], this.r);
    this.parts = [[bits[0], bits[1]], [bits[1], bits[2]], [bits[3], bits[4]]];
    const all = bits.slice(0, 5).sort();
    const opts = [all, all.slice(1), [...all.slice(0, 4), bits[5]].sort(), [...all, bits[6]].sort(), [bits[0], bits[2], bits[3], bits[6], bits[7]].sort(), [bits[1], bits[2], bits[4], bits[5]].sort()];
    this.opts = shuffle(opts.map((k, i) => ({ k, right: i === 0 })), this.r);
  }
  get progress() { return this.over ? 1 : 0; }
  answer() { return this.opts.findIndex(o => o.right); }
  act(i) { if (this.opts[i].right) { this.good(50); this.win(); } else { this.opts[i].out = true; this.wrong('The key jams.'); } }
  view() { return this.opts.map((o, i) => ({ t: `Key ${i + 1}`, key: o.k, dim: o.out, hint: i === this.mark })); }
  get note() { return 'The shrine keys:'; }
}

// Wongo's friend. Exactly one mask tells the truth.
class Logic extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'logic'; this.title = 'Test of friendship'; this.tip = 'Only one mask speaks the truth. Which is Wongo’s friend?'; this.cols = 2;
    this.names = ['Lion', 'Boar', 'Zebra', 'Vulture'];
    // claims as predicates over the true friend
    const sets = [
      [[f => f === 1, 'The boar is the friend.'], [f => f === 3, 'It is the vulture.'], [f => f !== 2, 'Certainly not me.'], [f => f !== 3, 'The boar is lying.']],
      [[f => f !== 0, 'Not I.'], [f => f === 3, 'It is the vulture.'], [f => f === 1, 'The boar is his friend.'], [f => f !== 3, 'The boar is wrong.']],
      [[f => f === 2, 'Look to the zebra.'], [f => f === 1, 'Obviously it is me.'], [f => f === 0, 'The lion, of course.'], [f => f !== 1 && f !== 3, 'Neither the boar nor I.']],
    ].map(s => ({ s, sols: [0, 1, 2, 3].filter(f => s.filter(c => c[0](f)).length === 1) }));
    const q = this.r.pick(sets); this.claims = q.s; this.sol = q.sols[0]; this.out = new Set();
  }
  get progress() { return this.over ? 1 : 0; }
  answer() { return this.sol; }
  act(i) { if (i === this.sol) { this.good(50); this.win(); } else { this.out.add(i); this.wrong(`The ${this.names[i].toLowerCase()} is no friend of Wongo.`); } }
  view() { return this.names.map((n, i) => ({ t: n, sub: `“${this.claims[i][1]}”`, g: i, dim: this.out.has(i), hint: i === this.mark })); }
  get note() { return 'Exactly one of these four claims is true.'; }
}

// Set rival gods across from each other, with the friendless one between.
class Rivals extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'grid'; this.title = 'The door of nine cubes'; this.tip = 'Swap cubes until every pair of rivals faces across the door and the one without enemies sits in the middle.'; this.cols = 3;
    this.sol = ['kubazan', 'shagambi', 'moa', 'ijin', 'unkh', 'obolaka', 'wongo', 'nangnang', 'papazotl'];
    do this.grid = shuffle([...this.sol], this.r); while (this.solved() > 1);
    this.sel = -1;
  }
  pairOk(i) { return i === 4 ? this.grid[4] === 'unkh' : GODS[this.grid[i]].rival === this.grid[8 - i]; }
  solved() { return [0, 1, 2, 3, 4].filter(i => this.pairOk(i)).length; }
  get progress() { return this.solved() / 5; }
  get status() { return `${this.solved()} of 5 settled`; }
  answer() {
    if (this.sel >= 0) return this.sol.indexOf(this.grid[this.sel]);
    return this.grid.findIndex((g, i) => g !== this.sol[i]);
  }
  act(i) {
    if (this.sel < 0) { this.sel = i; this.emit('pick'); return; }
    if (this.sel === i) { this.sel = -1; return; }
    const before = this.solved(); [this.grid[i], this.grid[this.sel]] = [this.grid[this.sel], this.grid[i]]; this.sel = -1;
    if (this.solved() > before) this.good(); else this.emit('pick');
    if (this.solved() === 5) this.win();
  }
  view() { return this.grid.map((g, i) => ({ t: GODS[g].name, sub: GODS[g].beast, color: GODS[g].color, on: this.pairOk(i), cur: i === this.sel, hint: i === this.mark })); }
  get note() { return 'Rivals: ' + RIVALS.map(([a, b]) => `${GODS[a].name} and ${GODS[b].name}`).join(' · '); }
}

class Maze extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'maze'; this.title = 'Unkh’s maze'; this.tip = 'Find the way through the shifting maze to the key.'; this.cols = this.rows = 11;
    const N = 11, g = this.grid = Array(N * N).fill(1), stack = [[1, 1]]; g[N + 1] = 0;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => g[(y + b) * N + x + a] === 1 && x + a > 0 && y + b > 0 && x + a < N - 1 && y + b < N - 1);
      if (!nb.length) { stack.pop(); continue; }
      const [a, b] = this.r.pick(nb); g[(y + b / 2) * N + x + a / 2] = 0; g[(y + b) * N + x + a] = 0; stack.push([x + a, y + b]);
    }
    this.at = N + 1; this.goal = 9 * N + 9; this.seen = new Set([this.at]); this.total = this.route().length; this.cool = 0;
  }
  route(from = this.at, to = this.goal) {
    const prev = new Map([[from, -1]]), q = [from];
    for (let i = 0; i < q.length; i++) for (const d of [1, -1, 11, -11]) { const n = q[i] + d; if (this.grid[n] === 0 && !prev.has(n)) { prev.set(n, q[i]); q.push(n); } }
    const p = []; for (let n = to; n !== from && n !== undefined && n >= 0; n = prev.get(n)) p.unshift(n); return p;
  }
  get progress() { return clamp(1 - this.route().length / this.total, 0, 1); }
  step(dt, inp = IDLE) {
    super.step(dt); this.cool -= dt;
    let dx = inp.dx || 0, dy = inp.dy || 0;
    if (!dx && !dy && this.cool <= 0) { if (Math.abs(inp.x) > 0.5) dx = Math.sign(inp.x); else if (Math.abs(inp.y) > 0.5) dy = -Math.sign(inp.y); if (dx || dy) this.cool = 0.16; }
    if ((dx || dy) && !this.over) this.go(this.at + dx + dy * 11);
  }
  go(n) {
    if (this.grid[n] !== 0) { this.emit('deny'); return; }
    this.at = n; this.seen.add(n); this.idle = 0; this.mark = -1; this.hinted = false; this.emit('pick');
    if (n === this.goal) { this.good(50); this.win(); }
  }
  answer() { return this.route()[0]; }
  act(i) { if (this.grid[i] !== 0) return; for (const n of this.route(this.at, i).slice(0, 6)) { if (this.over) break; this.go(n); } }
  view() { return this.grid.map((w, i) => ({ t: '', wall: !!w, cur: i === this.at, goal: i === this.goal, on: this.seen.has(i), hint: i === this.mark })); }
  get note() { return 'Use the arrow keys or tap a passage.'; }
}

// Each lever turns its own cog and the next.
class Gears extends Board {
  constructor(id, o) {
    super(id, o); this.kind = 'gears'; this.title = 'Gears of Hate'; this.tip = 'Each lever turns its cog and the one to its right. Bring every mark to the top.'; this.cols = 4;
    this.g = [0, 0, 0, 0];
    do for (let i = 0; i < 5; i++) this.turn(this.r.int(0, 3)); while (this.g.every(v => !v));
  }
  turn(i, g = this.g) { g[i] = (g[i] + 1) % 4; if (i < 3) g[i + 1] = (g[i + 1] + 1) % 4; }
  solve() { const g = [...this.g], out = []; for (let i = 0; i < 4; i++) while (g[i]) { this.turn(i, g); out.push(i); } return out; }
  get progress() { return this.g.filter(v => !v).length / 4; }
  answer() { return this.solve()[0]; }
  act(i) { this.turn(i); if (!this.g[i]) this.good(); else this.emit('pick'); if (this.g.every(v => !v)) this.win(); }
  view() { return this.g.map((v, i) => ({ t: ['Red', 'Blue', 'Gold', 'Star'][i], rot: v, on: !v, hint: i === this.mark })); }
  get note() { return 'Working from the left is wise.'; }
}

const KINDS = { race: Run, run: Run, cart: Run, flight: Flight, climb: Balance, beams: Balance, ritual: Rhythm, sequence: Sequence, path: Path, keys: Keys, logic: Logic, grid: Rivals, maze: Maze, gears: Gears };
export const TRIALS = Object.keys(KINDS);
export function makeTrial(id, o = {}) { const K = KINDS[id.split(' ')[0]]; return K ? new K(id, o) : null; }
// One move by the autopilot.
export function autoplay(tr, dt) {
  if (tr.board) { tr.step(dt, IDLE); if (!tr.showing && (tr.botT = (tr.botT || 0) - dt) <= 0) { tr.botT = 0.25; tr.press(tr.answer()); } }
  else tr.step(dt, tr.bot());
}
