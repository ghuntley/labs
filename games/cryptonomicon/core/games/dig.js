// The Golgotha Dig as played: walking the site and working its objectives.
// The rules themselves live in core/net.js.
import { Arena } from './arena.js';
import * as N from '../net.js';
import { T } from '../tuning.js';
import { damp, dampAngle } from '../util.js';

const { OP, CS, PH, R, WHERE } = N;
export const DIG_SET = { set: 'dig', v: {}, era: 90, seed: 2702, arena: true };
export const BOT_NAMES = ['Doug', 'Amy', 'Jackie Woo'];
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A private copy of the shared world for offline play.
export class LocalDig {
  constructor(seed = 1) { this.w = N.initial(seed); this.seat = 1; this.now = 1000; N.presence(this.w, [{ seatId: 1, online: true }], this.now); this.n = 0; this.send([]); }
  send(q) { const prev = { n: this.n }; this.n += q.length; N.reduce(this.w, { w: WHERE.DIG, c: 0, s: 0, p: [0, 0, 0], f: 0, g: this.w.g, n: this.n, q }, prev, { seatId: this.seat, now: this.now }); }
  update(dt) { this.now += dt * 1000; N.tick(this.w, this.now); }
}

export class Dig extends Arena {
  constructor(d, o = {}) {
    super({ mode: 'dig', kind: 'dig', arg: '', seed: 7 }, { ...o, scenario: { title: 'Golgotha Dig', goal: 'Bank six caches of gold', gun: 'pistol', foe: 'rival' } });
    this.src = o.src || new LocalDig(o.seed || ((Math.random() * 1e9) | 0)); this.round = -1; this.bots = new Map(); this.puzzle = null; this.digT = 0; this.rounds = 0; this.earned = 0;
    this.help = 'Decode intercepts at the radio posts to locate caches. Dig them up and carry the gold to the drop. Drive off rival surveyors.';
    this.sync();
  }
  setup() { this.need = R.goal; }
  get w() { return this.src.w; }
  get me() { return this.w.p.find(p => p[0] === this.src.seat); }
  get carrying() { return this.w.c.findIndex(c => c[0] === CS.CARRIED && c[2] === this.src.seat); }
  get left() { return Math.max(0, (this.w.end - this.src.now) / 1000); }
  get progress() { return N.count(this.w, CS.BANKED) / R.goal; }
  get score() { return this.me?.[1] || 0; }
  pos(i) { return N.cachePos(this.w.seed, this.w.g, i); }
  send(op, a = 0) { this.src.send([[op, a]]); }

  sync() {
    const w = this.w;
    if (w.g !== this.round && w.ph === PH.PLAY) {
      this.round = w.g; this.prev = w.c.map(c => c[0]); this.foes = []; this.puzzle = null; this.ended = false; this.rv = -1;
      const q = this.nav.snap(N.DROP.x + this.r.range(-3, 3), N.DROP.z - 2); Object.assign(this.p, q, { hp: T.hp, yaw: Math.PI, carry: false });
      this.emit('round', { g: w.g });
    }
    w.c.forEach((c, i) => {
      const was = this.prev?.[i]; if (was === undefined || was === c[0]) return; this.prev[i] = c[0]; const at = this.pos(i);
      this.emit({ [CS.FOUND]: 'found', [CS.OPEN]: was === CS.FOUND ? 'opened' : 'dropped', [CS.CARRIED]: 'taken', [CS.BANKED]: 'banked', [CS.LOST]: 'lost' }[c[0]] || 'x', { i, ...at, mine: c[2] === this.src.seat });
    });
    const rv = w.rv.length ? w.rv[0] : -1;
    if (rv !== this.rv) {
      this.rv = rv;
      if (rv >= 0) { const at = this.pos(rv); for (let k = 0; k < 2; k++) { const f = this.spawnFoe(this.nav.snap(at.x + (k ? 3 : -3), at.z - 3), 'rifle'); f.cache = rv; } this.emit('rivals', { i: rv, ...at }); }
      else for (const f of this.foes) if (f.hp > 0) { f.hp = 0; f.st = 'down'; f.fled = true; }
    }
    if ((w.ph === PH.WON || w.ph === PH.LOST) && !this.ended && this.round === w.g) {
      this.ended = true; this.rounds++; this.puzzle = null; const sc = this.score; this.earned += sc;
      this.result = { won: w.ph === PH.WON, score: sc, banked: N.count(w, CS.BANKED) }; this.emit('result', this.result);
    }
  }
  onKill() { if (this.rv >= 0 && !this.live.length) this.send(OP.REPEL, this.rv); }
  hurt(n, why, from) { // knocked down, never out
    const p = this.p;
    if (p.hp - n * this.pressure > 15) return super.hurt(n, why, from);
    if (p.mercy > 0 || p.roll > 0) return false;
    if (this.carrying >= 0) this.send(OP.DROP);
    Object.assign(p, this.nav.snap(N.DROP.x, N.DROP.z - 2), { hp: T.hp, mercy: 3 }); this.emit('downed'); return true;
  }
  tickFoes(dt, I) {
    const all = this.foes; this.foes = all.filter(f => f.hp <= 0 || D(f, this.p) < 24 || f.st === 'wind');
    for (const f of all) if (!this.foes.includes(f)) f.speed = 0;
    super.tickFoes(dt, I); this.foes = all.filter(f => !(f.gone > 6));
  }

  // what can be done where the player stands
  get spot() {
    const w = this.w, p = this.p; if (w.ph !== PH.PLAY) return null;
    if (this.carrying >= 0) return D(p, N.DROP) < 4 ? { op: OP.BANK, a: 0, verb: 'Bank the gold', ...N.DROP } : null;
    for (let i = 0; i < w.c.length; i++) {
      const at = this.pos(i), st = w.c[i][0]; if (D(p, at) > 2.8) continue;
      if (st === CS.FOUND) return { op: OP.DIG, a: i, verb: 'Dig', ...at };
      if (st === CS.OPEN) return { op: OP.TAKE, a: i, verb: 'Lift the gold', ...at };
    }
    if (N.count(w, CS.HIDDEN)) for (let k = 0; k < R.posts; k++) if (D(p, N.POSTS[k]) < 3.2) return { op: OP.DECODE, a: k, verb: 'Decode intercept', ...N.POSTS[k] };
    return null;
  }
  get target() {
    const w = this.w; if (w.ph !== PH.PLAY) return null;
    if (this.carrying >= 0) return { ...N.DROP, what: 'Drop' };
    const near = l => l.sort((a, b) => D(a, this.p) - D(b, this.p))[0] || null;
    const of = (st, what) => w.c.map((c, i) => (c[0] === st ? { ...this.pos(i), what, i } : null)).filter(Boolean);
    return near(of(CS.OPEN, 'Gold')) || (w.rv.length ? { ...this.pos(w.rv[0]), what: 'Rivals', i: w.rv[0] } : null) || near(of(CS.FOUND, 'Cache')) || (N.count(w, CS.HIDDEN) ? near(N.POSTS.map((q, i) => ({ ...q, what: 'Radio post', post: i }))) : null);
  }
  get active() { return []; }

  // a three-letter shift cipher at the radio post
  openPuzzle(k) {
    const words = ['GOLD', 'VEIN', 'LODE', 'MINE', 'SEAM', 'ORE', 'BARS', 'MINT'], word = this.r.pick(words), sh = this.r.int(2, 12);
    const enc = s => [...word].map(c => String.fromCharCode((c.charCodeAt(0) - 65 + s + 26) % 26 + 65)).join('');
    this.puzzle = { k, word, cipher: enc(sh), opts: this.r.shuffle([word, ...this.r.shuffle(words.filter(x => x !== word)).slice(0, 2)]), shift: sh };
    this.emit('puzzle');
  }
  answer(i) {
    const z = this.puzzle; if (!z) return;
    if (z.opts[i] === z.word) { this.send(OP.DECODE, z.k); this.good(); this.puzzle = null; } else { this.bad(); z.opts[i] = null; }
    this.emit('answered');
  }

  extra(dt, I) {
    this.src.update(dt); this.sync();
    const p = this.p; p.carry = this.carrying >= 0; this.digT -= dt;
    if (this.puzzle && (D(p, N.POSTS[this.puzzle.k]) > 5 || !N.count(this.w, CS.HIDDEN))) { this.puzzle = null; this.emit('answered'); }
    const s = this.spot;
    if (s && !this.puzzle) {
      if (s.op === OP.BANK) { if (this.digT <= 0) { this.digT = 0.5; this.send(OP.BANK); } }
      else if (s.op === OP.DIG && (I.use || I.useP)) { p.digging = 0.3; if (D(p, s) > 0.3) p.yaw = dampAngle(p.yaw, Math.atan2(s.x - p.x, s.z - p.z), T.turnPerS, dt); if (this.digT <= 0) { this.digT = 0.45; this.send(OP.DIG, s.a); this.emit('dig', { x: s.x, z: s.z }); } }
      else if (I.useP || (I.use && I.auto)) { if (s.op === OP.TAKE && this.digT <= 0) { this.digT = 0.5; this.send(OP.TAKE, s.a); } else if (s.op === OP.DECODE) this.openPuzzle(s.a); }
    } else if (I.useP && !s && !this.puzzle) this.deny();
    p.digging = (p.digging || 0) - dt;
    // draw AI partners heading for their jobs
    const seen = new Set();
    for (const r of this.w.p) {
      if (r[0] > 0) continue; seen.add(r[0]);
      let b = this.bots.get(r[0]); if (!b) this.bots.set(r[0], b = { id: r[0], name: BOT_NAMES[-r[0] - 1], x: N.DROP.x + r[0] * 2, z: N.DROP.z - 3, yaw: 0, speed: 0 });
      const op = (r[4] ?? 0) >> 4, a = (r[4] ?? 0) & 15, carry = this.w.c.some(c => c[0] === CS.CARRIED && c[2] === r[0]);
      const t = carry ? N.DROP : !r[4] ? { x: N.DROP.x + r[0] * 2, z: N.DROP.z - 4 } : op === OP.DECODE ? N.POSTS[a] : this.pos(a);
      const d = D(b, t), sp = d > 1.1 ? Math.min(5, Math.max(2.5, d / 4)) : 0;
      if (sp) { b.yaw = Math.atan2(t.x - b.x, t.z - b.z); b.x += Math.sin(b.yaw) * sp * dt; b.z += Math.cos(b.yaw) * sp * dt; }
      if (!sp && r[4] && d > 0.3) b.yaw = Math.atan2(t.x - b.x, t.z - b.z);
      b.speed = damp(b.speed, sp, 8, dt); b.work = !sp && !!r[4] && !carry; b.carry = carry; b.dig = op === OP.DIG;
    }
    for (const k of [...this.bots.keys()]) if (!seen.has(k)) this.bots.delete(k);
  }
  auto(dt) {
    if (this.puzzle) { this.answer(this.puzzle.opts.indexOf(this.puzzle.word)); return {}; }
    const t = this.target; if (!t) return {};
    if (t.what === 'Rivals' && this.live.length) return super.auto(dt);
    const I = { mx: 0, mz: 0, aim: this.p.yaw, auto: true }, s = this.spot;
    if (s && (s.op !== OP.DECODE || t.post !== undefined)) { I.use = true; return I; }
    const b = this.bot ||= {}; b.x = this.p.x; b.z = this.p.z; const w = this.toward(b, t, dt); I.mx = w.x; I.mz = w.z; I.sprint = true; return I;
  }
}
