// Moments that ask for a steady hand or a clear head. Pure logic; hud.js draws them.
import { T } from './tuning.js';
import { clamp, rng } from './util.js';

class Trial {
  constructor(kind, o) { this.kind = kind; this.o = o; this.r = rng(o.seed || 1); this.ease = o.ease || 1; this.t = 0; this.done = false; this.miss = 0; this.perfect = 0; this.rev = 0; this.cur = 0; this.navT = 0; }
  emit(type, d) { this.rev++; this.o.emit?.(type, d); }
  good(perfect = false) { if (perfect) this.perfect++; this.emit('focus', { ok: true, perfect, n: this.got || 1 }); }
  bad() { this.miss++; this.emit('focus', { ok: false }); }
  win() { if (!this.done) { this.done = true; this.rev++; } }
  // Directional input as discrete steps.
  nav(dt, inp) {
    this.navT -= dt;
    const x = Math.abs(inp.mx) > 0.5 ? Math.sign(inp.mx) : 0, y = Math.abs(inp.mz) > 0.5 ? -Math.sign(inp.mz) : 0;
    if (!x && !y) { this.navT = 0; return null; }
    if (this.navT > 0) return null;
    this.navT = 0.22; return [x, x ? 0 : y];
  }
}

// Break free by pressing again and again.
export class Struggle extends Trial {
  constructor(n, o) { super('struggle', o); this.need = n; this.got = 0; this.v = 0.15; this.rt = 0; this.kick = 0; }
  get progress() { return (this.got + this.v) / this.need; }
  step(dt, inp) {
    this.t += dt; this.rt += dt; this.kick = Math.max(0, this.kick - dt * 5);
    const help = 1 + Math.max(0, this.rt - T.struggleEaseS) * 0.25;
    this.v = Math.max(0, this.v - T.struggleDrainPerS / this.ease / help * dt);
    if (inp.actP || inp.useP || inp.dodgeP || inp.altP) {
      this.v += this.ease * help / T.strugglePresses; this.kick = 1; this.emit('heave', { v: this.v });
      if (this.v >= 1) { this.got++; this.good(this.rt < 2.5); this.v = 0.15; this.rt = 0; if (this.got >= this.need) { this.v = 0; this.win(); } }
    }
  }
  auto(dt, inp) { this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { inp.actP = true; this.bt = 0.12; } }
}

// Hold to lift a needle, release to let it fall, and keep it inside a drifting band.
export class Steady extends Trial {
  constructor(n, o) { super('steady', o); this.need = n; this.got = 0; this.y = 0.3; this.vy = 0; this.v = 0; this.rt = 0; this.ph = this.r() * 6; this.out = 0; }
  get band() { return Math.min(0.4, T.steadyBand * this.ease * (1 + Math.max(0, this.rt - T.steadyEaseS) * 0.08)); }
  get mid() { return 0.5 + Math.sin(this.t * 0.7 + this.ph) * T.steadyDrift + Math.sin(this.t * 1.9 + this.ph * 2) * 0.05; }
  get progress() { return (this.got + this.v) / this.need; }
  step(dt, inp) {
    this.t += dt; this.rt += dt;
    this.vy = clamp(this.vy + (inp.act ? T.steadyRise : -T.steadyFall) * dt, -0.9, 0.9);
    this.y += this.vy * dt;
    if (this.y < 0 || this.y > 1) { this.y = clamp(this.y, 0, 1); this.vy *= -0.3; }
    this.inside = Math.abs(this.y - this.mid) < this.band;
    if (this.inside) this.v += dt / T.steadyHoldS; else { this.v = Math.max(0, this.v - dt * 0.12); if (this.rt > 1.5) this.out += dt; }
    if (this.v >= 1) { this.got++; this.good(this.out < 1); this.v = 0; this.rt = 0; this.out = 0; this.ph += 1.7; if (this.got >= this.need) this.win(); }
  }
  auto(dt, inp) { inp.act = this.y + this.vy * 0.25 < this.mid; }
}

// Turn nested rings until every mark lines up. The outer ring drags the next.
export class Cipher extends Trial {
  constructor(o) {
    super('cipher', o);
    this.N = 8; this.rings = [0, 0, 0]; this.link = [1, -1, -1];
    if (this.ease > 1.3) this.link[0] = -1;
    for (let i = 0; i < 6 || (i < 40 && this.solved()); i++) this.turn(this.r.int(0, 2), this.r() < 0.5 ? 1 : -1);
    if (this.solved()) this.turn(2, 3);
    this.start = this.rings.slice(); this.moves = 0;
  }
  turn(i, d) { const m = v => ((v % this.N) + this.N) % this.N; this.rings[i] = m(this.rings[i] + d); if (this.link[i] >= 0) this.rings[this.link[i]] = m(this.rings[this.link[i]] + d); }
  solved() { return this.rings.every(v => v === 0); }
  get progress() { return this.rings.filter(v => v === 0).length / 3; }
  press(i, d = 1) {
    if (this.done) return;
    this.cur = i; this.turn(i, d); this.moves++; this.emit('tick', { i });
    if (this.rings[i] === 0) this.emit('notch', { i });
    if (this.solved()) { this.got = 1; this.good(this.moves <= 14); this.win(); }
  }
  step(dt, inp) {
    this.t += dt; const n = this.nav(dt, inp);
    if (n) { if (n[1]) { this.cur = (this.cur + n[1] + 3) % 3; this.rev++; } else this.press(this.cur, n[0]); }
    if (inp.actP || inp.useP) this.press(this.cur, 1);
    if (inp.altP) this.press(this.cur, -1);
  }
  solve() { for (let i = 0; i < 3; i++) if (this.rings[i]) return [i, this.rings[i] > this.N / 2 ? 1 : -1]; return null; }
  auto(dt) { this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { this.bt = 0.15; const s = this.solve(); if (s) this.press(...s); } }
}

// Plot a course between stars, by way of a beacon, within a fuel limit.
export class Chart extends Trial {
  constructor(o) {
    super('chart', o);
    const r = this.r, cols = 5;
    this.stars = [];
    for (let c = 0; c < cols; c++) {
      const n = c === 0 || c === cols - 1 ? 1 : 3;
      for (let i = 0; i < n; i++) this.stars.push({ c, x: 0.08 + c / (cols - 1) * 0.84 + (n > 1 ? r.range(-0.04, 0.04) : 0), y: n > 1 ? 0.18 + i * 0.32 + r.range(-0.07, 0.07) : r.range(0.35, 0.65), to: [] });
    }
    this.goal = this.stars.length - 1;
    this.stars.forEach((s, i) => this.stars.forEach((q, j) => {
      if (q.c === s.c + 1 || (q.c === s.c && Math.abs(i - j) === 1 && q.c > 0)) s.to.push(j);
    }));
    for (let tries = 0; tries < 50; tries++) {
      this.cost = {};
      this.stars.forEach((s, i) => s.to.forEach(j => { const k = this.key(i, j); if (!this.cost[k]) this.cost[k] = r.int(1, 6); }));
      this.beacon = r.int(4, 6);
      const all = this.routes();
      const best = Math.min(...all.map(a => a.cost)), worst = Math.max(...all.map(a => a.cost));
      if (worst - best >= 4 || tries === 49) { this.best = all.find(a => a.cost === best); this.fuel = best + (this.ease > 1.3 ? 3 : this.ease < 0.9 ? 0 : 1); break; }
    }
    this.path = [0]; this.cur = this.stars[0].to[0];
  }
  key(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
  len(a, b) { return this.cost[this.key(a, b)]; }
  used(p = this.path) { let s = 0; for (let i = 1; i < p.length; i++) s += this.len(p[i - 1], p[i]); return s; }
  routes() {
    const out = [];
    const walk = (p, c) => {
      const at = p.at(-1);
      if (at === this.goal) { if (p.includes(this.beacon)) out.push({ p, cost: c }); return; }
      for (const j of this.stars[at].to) if (!p.includes(j) && p.length < 9) walk([...p, j], c + this.len(at, j));
    };
    walk([this.path?.[0] ?? 0], 0); return out;
  }
  get at() { return this.path.at(-1); }
  next() { return this.stars[this.at].to.filter(j => !this.path.includes(j)); }
  get progress() { return this.done ? 1 : this.stars[this.at].c / 5; }
  press(j) {
    if (this.done) return;
    const back = this.path.indexOf(j);
    if (back >= 0) { this.path.length = back + 1; this.cur = this.next()[0] ?? j; this.emit('tick', {}); return; }
    if (!this.next().includes(j)) { this.emit('deny'); return; }
    this.path.push(j); this.emit('tick', { i: j });
    if (this.used() > this.fuel) { this.why = 'Out of fuel'; this.fail(); return; }
    if (j === this.goal) {
      if (!this.path.includes(this.beacon)) { this.why = 'The course must pass the beacon'; this.fail(); return; }
      this.got = 1; this.good(this.miss === 0); this.win(); return;
    }
    if (!this.next().length) { this.why = 'A dead end'; this.fail(); return; }
    this.cur = this.next()[0];
  }
  fail() { this.bad(); if (this.miss % T.puzzleHintAfter === 0) this.fuel += 2; this.path = [0]; this.cur = this.next()[0]; }
  step(dt, inp) {
    this.t += dt; const n = this.nav(dt, inp), opts = this.next();
    if (n && opts.length) { const d = n[0] || n[1]; this.cur = opts[(opts.indexOf(this.cur) + d + opts.length) % opts.length]; this.rev++; }
    if (inp.actP || inp.useP) this.press(this.cur);
    if (inp.altP && this.path.length > 1) this.press(this.path.at(-2));
  }
  auto(dt) { this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { this.bt = 0.2; const i = this.path.length; if (this.path.every((s, k) => s === this.best.p[k])) this.press(this.best.p[i]); else this.press(0); } }
}

// Watch a run of glyphs and repeat it.
export class Glyph extends Trial {
  constructor(o) { super('glyph', o); this.seq = Array.from({ length: 5 }, () => this.r.int(0, 3)); this.round = 0; this.need = 2; this.begin(); }
  get len() { return 3 + this.round + (this.ease < 0.9 ? 1 : 0); }
  get progress() { return (this.round + (this.show ? 0 : this.i / this.len)) / this.need; }
  begin() { this.show = true; this.st = -0.5; this.i = 0; this.lit = -1; this.litT = 0; this.rev++; }
  step(dt, inp) {
    this.t += dt;
    if (this.show) {
      this.st += dt; const per = T.glyphShowS + T.glyphGapS, k = Math.floor(this.st / per);
      const lit = this.st >= 0 && k < this.len && this.st - k * per < T.glyphShowS ? this.seq[k] : -1;
      if (lit !== this.lit) { this.lit = lit; if (lit >= 0) this.emit('glyph', { i: lit }); else this.rev++; }
      if (k >= this.len) { this.show = false; this.rev++; }
      return;
    }
    if (this.litT > 0 && (this.litT -= dt) <= 0) { this.lit = -1; this.rev++; }
    const n = this.nav(dt, inp);
    if (n) this.press(n[1] < 0 ? 0 : n[0] > 0 ? 1 : n[1] > 0 ? 2 : 3);
  }
  press(i) {
    if (this.done || this.show) return;
    this.lit = i; this.litT = 0.25; this.emit('glyph', { i });
    if (i !== this.seq[this.i]) { this.bad(); if (this.miss >= T.puzzleHintAfter && this.round === 0) this.round = 1; this.begin(); return; }
    if (++this.i >= this.len) { this.round++; this.got = this.round; this.good(this.miss === 0); if (this.round >= this.need) this.win(); else this.begin(); }
  }
  auto(dt) { this.bt = (this.bt || 0) - dt; if (!this.show && this.bt <= 0) { this.bt = 0.2; this.press(this.seq[this.i]); } }
}

// Labyrinth chess: bring your emperor to the centre. Shifting the labyrinth swaps which gates stand open.
// '#' wall, 'a' open in the first stance, 'b' open in the second, 'E' emperor, 'C' centre,
// 'h' and 'v' enemy cataphracts that patrol along their row or column.
export const BOARDS = [
  ['E..#...', '.#.#.h.', '.a###..', '..bC#..', '.####.#', '.......', '..#..#.'],
  ['#v#....', 'b....#.', '...b#..', '..#C##.', '#..#..#', '.a...b.', 'E.#...#'],
  ['....#.E', '.##.#..', '..###a.', '..#C#..', '..#b#.#', '.#.....', 'h..#...'],
  ['..#..#E', '##..a.b', '...#...', '..#C#v.', '###b...', '#......', '..##...'],
  ['..b...a', '..#...#', '.#hb...', '.##C#..', '#..##..', '.##...#', '#..E...'],
  ['...#..E', '##.....', '..##..b', '.##C##.', '#.#bh..', '#.a.##.', '..#....'],
];
export class Druaja extends Trial {
  constructor(o) {
    super('druaja', o);
    this.load(BOARDS[o.board ?? this.r.int(0, BOARDS.length - 1)]);
  }
  load(board) {
    this.board = board; this.n = 7; this.done = false;
    board.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'E') this.home = [x, y]; if (ch === 'h' || ch === 'v') { this.khome = [x, y]; this.axis = ch === 'h' ? [1, 0] : [0, 1]; } }));
    this.reset();
  }
  reset() { this.me = [...this.home]; this.foe = [...this.khome]; this.dir = 1; this.stance = 0; this.moves = 0; this.rev++; }
  free(x, y, s = this.stance) { const ch = this.board[y]?.[x]; return !!ch && ch !== '#' && ch !== (s ? 'a' : 'b'); }
  get progress() { return this.done ? 1 : clamp(1 - (Math.abs(this.me[0] - 3) + Math.abs(this.me[1] - 3)) / 6, 0, 0.9); }
  // The cataphract marches back and forth along its lane.
  patrol(foe, dir, s) {
    for (const d of [dir, -dir]) {
      const x = foe[0] + this.axis[0] * d, y = foe[1] + this.axis[1] * d;
      if (this.free(x, y, s) && !(x === 3 && y === 3)) return { foe: [x, y], dir: d };
    }
    return { foe, dir };
  }
  get threat() { return this.patrol(this.foe, this.dir, this.stance).foe; }
  apply(S, m) {
    let me = S.me, s = S.s;
    if (m === 4) { s ^= 1; if (!this.free(...me, s) || !this.free(...S.foe, s)) return null; }
    else { const [a, b] = DIRS[m]; me = [me[0] + a, me[1] + b]; if (!this.free(...me, s)) return null; }
    const moves = S.moves + 1;
    if (me[0] === 3 && me[1] === 3) return { me, s, foe: S.foe, dir: S.dir, moves, won: true };
    if (me[0] === S.foe[0] && me[1] === S.foe[1]) return { me, s, foe: S.foe, dir: S.dir, moves, lost: true };
    const { foe, dir } = this.patrol(S.foe, S.dir, s);
    return { me, s, foe, dir, moves, lost: foe[0] === me[0] && foe[1] === me[1] };
  }
  get S() { return { me: this.me, foe: this.foe, dir: this.dir, s: this.stance, moves: this.moves }; }
  play(m) {
    if (this.done) return;
    const R = this.apply(this.S, m);
    if (!R) { this.emit('deny'); return; }
    Object.assign(this, { me: R.me, foe: R.foe, dir: R.dir, stance: R.s, moves: R.moves });
    this.emit(m === 4 ? 'shift' : 'tick', {});
    if (R.won) { this.got = 1; this.good(this.miss === 0); this.win(); }
    else if (R.lost) { this.why = 'Your emperor is taken'; this.bad(); this.reset(); }
  }
  // Pressing a neighbouring square moves there; pressing your own emperor shifts the labyrinth.
  press(i) {
    if (i === 49) return this.play(4);
    if (i === 50) { this.reset(); return; }
    const x = i % 7, y = (i / 7) | 0, m = DIRS.findIndex(([a, b]) => this.me[0] + a === x && this.me[1] + b === y);
    if (m >= 0) this.play(m); else if (x === this.me[0] && y === this.me[1]) this.play(4);
  }
  step(dt, inp) {
    this.t += dt; const n = this.nav(dt, inp);
    if (n) this.play(DIRS.findIndex(([a, b]) => a === n[0] && b === n[1]));
    if (inp.actP || inp.useP) this.play(4);
    if (inp.altP) this.reset();
  }
  solve() {
    const key = S => `${S.me}|${S.foe}|${S.dir}|${S.s}`, seen = new Set([key(this.S)]), q = [[this.S, -1]];
    for (let i = 0; i < q.length && i < 20000; i++) for (let m = 0; m < 5; m++) {
      const R = this.apply(q[i][0], m); if (!R || R.lost) continue;
      const first = q[i][1] < 0 ? m : q[i][1];
      if (R.won) return first;
      const k = key(R); if (!seen.has(k)) { seen.add(k); q.push([R, first]); }
    }
    return -1;
  }
  auto(dt) { this.bt = (this.bt || 0) - dt; if (this.bt <= 0) { this.bt = 0.15; const m = this.solve(); if (m < 0) this.reset(); else this.play(m); } }
}
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// Pair the clues that belong together.
export class Deduce extends Trial {
  constructor(items, o) {
    super('deduce', o);
    this.items = items; this.need = items.filter(i => i.ok).length; this.got = 0; this.pick = -1; this.said = new Set();
    this.clues = items.flatMap((it, i) => it.pair.map(t => ({ t, i, k: this.r() }))).sort((a, b) => a.k - b.k);
  }
  get progress() { return this.got / this.need; }
  press(j) {
    const c = this.clues[j]; if (!c || c.done || this.done) return;
    this.cur = j;
    if (this.pick < 0) { this.pick = j; this.emit('tick', {}); return; }
    if (this.pick === j) { this.pick = -1; this.rev++; return; }
    const a = this.clues[this.pick], it = this.items[c.i]; this.pick = -1;
    if (a.i === c.i && it.ok) {
      a.done = c.done = true; this.got++; this.good();
      const nx = this.clues.findIndex(q => !q.done); if (nx >= 0) this.cur = nx;
      this.o.found?.(it);
      if (this.got >= this.need) this.win();
    } else {
      this.bad();
      const decoy = [a, c].map(q => this.items[q.i]).find(q => !q.ok && q.more?.length && !this.said.has(q));
      if (decoy) { this.said.add(decoy); this.o.found?.(decoy); }
    }
  }
  step(dt, inp) {
    this.t += dt; const n = this.nav(dt, inp);
    if (n) { const d = n[0] || n[1] * 2; this.cur = (this.cur + d + this.clues.length * 2) % this.clues.length; this.rev++; }
    if (inp.actP || inp.useP) this.press(this.cur);
  }
  get hint() { if (this.miss < T.puzzleHintAfter) return -1; const c = this.clues.find(q => !q.done && this.items[q.i].ok); return c ? c.i : -1; }
  auto(dt) {
    this.bt = (this.bt || 0) - dt; if (this.bt > 0) return; this.bt = 0.2;
    const want = this.pick >= 0 ? this.clues[this.pick].i : this.clues.find(q => !q.done && this.items[q.i].ok)?.i;
    if (this.pick >= 0 && !this.items[want].ok) { this.press(this.pick); return; }
    this.press(this.clues.findIndex((q, j) => q.i === want && j !== this.pick));
  }
}

export const PUZZLES = { cipher: Cipher, chart: Chart, glyph: Glyph, druaja: Druaja };
export const BOARD_TRIALS = new Set(['cipher', 'chart', 'glyph', 'druaja', 'deduce']);
