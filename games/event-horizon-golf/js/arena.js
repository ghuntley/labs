// A live match as the client sees it. The same round rules run locally
// (offline, with rival bots) or on the hub (with other people).
import { LIVE, OUT, PARS, createRound, addPlayer, removePlayer, advance, apply, capFor } from './round.js';
import { HolePlay } from './game.js';
import { search, botShot, makeRng } from './solver.js';
import { DT } from './physics.js';

export const BOTS = [
  { name: 'Vega', skill: 0.72 }, { name: 'Orion', skill: 0.55 }, { name: 'Lyra', skill: 0.82 },
  { name: 'Cass', skill: 0.45 }, { name: 'Draco', skill: 0.62 }, { name: 'Juno', skill: 0.68 },
];
export const EMOTES = ['👋', '👏', '😱', '🔥', '😂', '🌌'];
const ME = 1;
const CALL_A = ['Nova', 'Cosmo', 'Astro', 'Luna', 'Solar', 'Quasar', 'Echo', 'Zenith', 'Pixel', 'Rigel', 'Stellar', 'Orbit', 'Comet', 'Pulsar', 'Meteor', 'Apollo'];
const CALL_B = ['Fox', 'Wren', 'Ace', 'Moth', 'Finch', 'Otter', 'Lynx', 'Heron', 'Badger', 'Koi', 'Gecko', 'Puffin', 'Yak', 'Newt', 'Ibis', 'Hare'];
// Friendly, stable callsign for an anonymous guest label.
export function callsign(name) {
  const m = /^Guest-([0-9A-F]+)$/i.exec(name || '');
  if (!m) return name || 'Guest';
  const n = parseInt(m[1].slice(0, 6), 16);
  return `${CALL_A[n & 15]} ${CALL_B[(n >> 4) & 15]}`;
}
const q = v => Math.round(v * 10);

export function encode(round, n, lie, shot, o = {}) {
  const h = shot || { a: 0, p: 0, k: 0, t: 0, m: 0, s: -1 };
  const e = o.lie || lie;
  return {
    r: round, n, h: [q(lie.x), q(lie.y), h.a, h.p, h.k ? 1 : 0, Math.max(0, Math.min(1e6, Math.round(h.t || 0))), h.m || 0, h.s ?? -1],
    o: o.out || 0, e: [q(e.x), q(e.y)], s: o.s || 0, f: o.f || 0, b: Math.min(LIVE.maxBonus, o.b || 0), c: o.c ? 1 : 0, d: o.d || 0, w: o.w ? 1 : 0, x: o.x || 0,
  };
}
export function decode(s) {
  const [x, y, a, p, k, t, m, d] = s.h;
  return { from: { x: x / 10, y: y / 10 }, shot: { a, p, k, t, m, s: d }, lie: { x: s.e[0] / 10, y: s.e[1] / 10 } };
}

class Bot {
  constructor(id, def, seed) { this.id = id; Object.assign(this, def); this.rand = makeRng(seed); this.n = 0; this.total = 0; this.col = 0; }
  begin(course, round) {
    this.play = new HolePlay(course); this.round = round; this.fed = 0; this.job = null; this.ball = null;
    this.wait = 1.5 + this.rand() * 4; this.pending = null; this.from = null; this.shot = null; this.outc = 0;
  }
}

// hooks: course(i), onShot(rival, from, shot), onDrop(rival, step), onSettle(rival, lie, out), onEmote(rival,k), now()
export class Arena {
  constructor(hooks, { seed = (Math.random() * 2 ** 31) | 0, bots = 3, start } = {}) {
    this.h = hooks; this.rand = makeRng(seed); this.seed = seed;
    this.mode = 'local'; // local | live | match
    this.me = ME; this.n = 0; this.rivals = new Map();
    this.botCount = bots; this.bots = [];
    this.local = createRound(seed, this.localNow(), start !== undefined ? { start } : {});
    addPlayer(this.local, ME, this.localNow());
    this.w = this.local;
    this.names = new Map();
    this.fillBots();
    this.lastSent = ''; this.mine = null; this.key = '';
    this.overlay = { mass: 0, comet: 0, round: -1 };
  }
  localNow() { return this.h.clock ? this.h.clock() : performance.now(); }
  now() { return this.mode === 'local' ? this.localNow() : this.h.now(); }
  get tick() { return Math.max(0, Math.floor(((this.now() - this.w.t0) / 1000) * 120)); }
  get left() { return Math.max(0, this.w.ends - this.now()); }
  get self() { return this.w.players.find(p => p.id === this.me); }
  get humans() { return this.mode === 'local' ? 0 : this.w.players.filter(p => p.on).length; }
  get roundKey() { return `${this.epoch || 0}:${this.w.round}:${this.w.hole}`; }

  // Effective shared mass and comet holder, including local companions.
  get mass() { return Math.min(LIVE.maxMass, this.w.mass + (this.overlay.round === this.roundKey ? this.overlay.mass : 0)); }
  get cometBy() { return this.w.comet || (this.overlay.round === this.roundKey ? this.overlay.comet : 0); }

  fillBots() {
    const want = this.mode === 'local' || (this.mode === 'live' && this.w.players.length <= 1) ? this.botCount : 0;
    while (this.bots.length > want) { const b = this.bots.pop(); this.dropRival(b.id); if (this.mode === 'local') removePlayer(this.local, b.id); }
    if (!want && this.overlay && this.overlay.round !== -1) this.overlay = { mass: 0, comet: 0, round: -1 };
    while (this.bots.length < want) {
      const i = this.bots.length, def = BOTS[(i + (this.seed % 3)) % BOTS.length];
      const b = new Bot(1000 + i, def, this.seed + i * 77);
      this.bots.push(b);
      if (this.mode === 'local') { const p = addPlayer(this.local, b.id, this.localNow()); p.in = this.local.phase === 'play'; b.col = p.col; }
      else { const used = new Set([this.self?.col ?? 0, ...this.bots.slice(0, -1).map(x => x.col)]); let c = 0; while (used.has(c)) c++; b.col = c; b.side = { id: b.id, col: c, on: true, in: true, s: 0, done: false, sunk: false, pts: 0, total: 0, played: 0 }; }
    }
  }

  // Everyone in the standings, companions included.
  table() {
    const rows = this.w.players.filter(p => p.on || p.total > 0 || this.mode !== 'live').map(p => ({ ...p, name: this.nameOf(p.id), me: p.id === this.me, bot: p.id >= 1000 && this.mode === 'local' }));
    if (this.mode === 'live') for (const b of this.bots) if (b.side) rows.push({ ...b.side, name: b.name, bot: true });
    return rows.sort((a, b) => b.total - a.total || (b.pts - a.pts));
  }
  nameOf(id) {
    if (id === this.me) return 'You';
    const b = this.bots.find(x => x.id === id); if (b) return b.name;
    return callsign(this.names.get(id));
  }

  rival(id) {
    let r = this.rivals.get(id);
    if (!r) {
      const p = this.w.players.find(x => x.id === id), b = this.bots.find(x => x.id === id);
      r = { id, name: this.nameOf(id), col: p?.col ?? b?.col ?? 1, n: -1, state: null, bot: !!b };
      this.rivals.set(id, r);
      this.h.onJoin?.(r);
    }
    return r;
  }
  dropRival(id) { const r = this.rivals.get(id); if (r) { this.rivals.delete(id); this.h.onLeave?.(r); } }

  // Called by the game once it has loaded the hole for this round.
  enterRound() {
    for (const id of [...this.rivals.keys()]) this.dropRival(id);
    this.key = this.roundKey;
    this.course = this.h.course(this.w.hole);
    this.fed = 0; this.mine = null; this.cur = null; this.lastSent = ''; this.held = null; this.holdFrom = undefined;
    this.overlay = { mass: 0, comet: 0, round: this.roundKey };
    for (const b of this.bots) { b.begin(this.course, this.w.round); if (b.side) Object.assign(b.side, { in: true, s: 0, done: false, sunk: false, pts: 0 }); this.rival(b.id); }
    this.sideClosed = false;
    if (this.pendingStates) this.ingest(this.pendingStates, true);
  }

  // ---------------------------------------------------------- my reports
  report(play, extra = {}) {
    if (!this.w || this.key !== this.roundKey) return;
    const cur = this.cur;
    const base = { s: Math.min(9, play.strokes), f: Math.min(9, this.fed), b: play.bonus, c: play.comet && !(this.overlay.comet && this.overlay.comet !== this.me), d: play.done ? (play.sunk ? 1 : 2) : 0, lie: play.lie, x: this.x || 0 };
    let st;
    if (extra.aim) st = encode(this.w.round, this.n, play.lie, { ...extra.aim, t: 0, s: -1 }, { ...base, w: 1, out: 0 });
    else if (cur) st = encode(this.w.round, this.n, cur.from, cur.shot, { ...base, out: cur.out });
    else st = encode(this.w.round, this.n, play.lie, null, base);
    // Hold the final card briefly so companions can finish when playing beside the hub.
    if (st.d && this.mode === 'live' && this.bots.some(b => b.play && !b.play.done) && this.holdDone()) { this.held = play; st = { ...st, d: 0 }; }
    else this.held = null;
    this.send(st);
  }
  holdDone() { this.holdFrom ??= this.now(); return this.now() - this.holdFrom < 12000 && this.left > 4000; }
  send(st) {
    const key = JSON.stringify(st);
    if (key === this.lastSent) return;
    this.mine = st;
    if (this.mode === 'local') { apply(this.local, ME, st, this.localNow()); this.lastSent = key; }
    else if (!this.adopting && this.h.send(st)) this.lastSent = key;
    else this.lastSent = '';
  }
  shotStarted(play) {
    this.n++; this.holdFrom = undefined;
    this.cur = { from: { ...play.from }, shot: { ...play.shot, s: -1 }, out: 0 };
    this.report(play);
  }
  claimComet(play) {
    if (this.cometBy && this.cometBy !== this.me) { play.comet = false; return; }
    if (this.mode === 'live' && this.bots.length) this.overlay.comet = this.me;
    this.report(play);
  }
  shotDropped(play, at) { if (this.cur) { this.cur.shot.s = at; this.report(play); } }
  shotEnded(play, out) {
    if (out.state === 'lost' && out.cause === 'horizon') this.fed++;
    if (this.cur) { this.cur.out = OUT[out.state === 'lost' ? out.cause : out.state] || 1; this.cur.shot.s = out.shot.s; }
    if (out.comet && this.mode === 'live' && this.bots.length && !this.overlay.comet) this.overlay.comet = this.me;
    this.holdFrom = undefined;
    this.report(play);
  }

  // ---------------------------------------------------------- network
  onWorld(w, me, names, states, mode = 'live') {
    if (!w) return;
    const switched = this.mode !== mode || this.me !== me;
    if (switched) {
      const alone = mode === 'live' && w.players.length === 1;
      // Back inside the grace window: same seat, same hole, so carry on where we are.
      const was = this.lost, self = w.players.find(p => p.id === me);
      this.lost = null;
      const resume = was && mode === 'live' && this.mode === 'local' && was.me === me && was.round === w.round && was.t0 === w.t0 &&
        w.phase === 'play' && this.local.phase === 'play' && this.local.round === w.round && this.key === this.roundKey && self?.in;
      const carry = !resume && alone && this.mode === 'local' && this.local.phase === 'play' && !this.self?.done && w.round === 1;
      this.prevLocal = carry ? { hole: this.local.hole, strokes: this.self.s } : null;
      for (const b of this.bots) this.dropRival(b.id);
      this.bots = [];
      this.mode = mode; this.me = me; this.epoch = (this.epoch || 0) + 1;
      this.w = w;
      if (resume) { this.key = this.roundKey; this.overlay = { mass: 0, comet: 0, round: this.roundKey }; this.keep = true; }
      if (carry) {
        this.adopting = true; this.adoptAt = this.now();
        this.h.send(encode(0, this.n, { x: 0, y: 0 }, { a: 0, p: 0, k: 0, t: this.prevLocal.hole, m: 0, s: -1 }));
      }
    }
    this.w = w; this.names = names;
    if (this.adopting) {
      if (!switched && (w.adopted || this.now() - this.adoptAt > 2500 || w.players.length > 1)) {
        this.adopting = false;
        if (w.hole === this.prevLocal.hole && w.phase === 'play') { this.key = this.roundKey; this.overlay.round = this.roundKey; this.keep = true; }
      } else return;
    }
    const before = this.bots.length;
    this.fillBots();
    if (this.keep) {
      this.keep = false; this.lastSent = '';
      for (const b of this.bots) { b.begin(this.course, w.round); this.rival(b.id); }
      this.h.onResync?.();
    } else if (before !== this.bots.length && this.key === this.roundKey) {
      for (const b of this.bots) if (!b.play) { b.begin(this.course, w.round); this.rival(b.id); }
    }
    this.pendingStates = states;
    if (this.key === this.roundKey) this.ingest(states, switched);
  }
  get settling() { return !!this.adopting; }

  ingest(states, baseline) {
    const seen = new Set();
    for (const [id, s] of states) {
      if (id === this.me) continue;
      const p = this.w.players.find(x => x.id === id);
      if (!p || !p.on || !p.in) continue;
      seen.add(id);
      const r = this.rival(id);
      r.col = p.col;
      if (this.mode === 'match') {
        const seen = (this.emotes ||= new Map()), x = s?.x || 0;
        if (x && seen.has(id) && seen.get(id) !== x) this.h.onEmote?.(r, x & 7);
        seen.set(id, x);
      }
      if (!s || s.r !== this.w.round) continue;
      this.feed(r, s, baseline);
    }
    for (const [id, r] of this.rivals) if (!r.bot && !seen.has(id)) this.dropRival(id);
  }

  feed(r, s, baseline) {
    r.state = s;
    const d = decode(s);
    const fresh = r.n < 0 && !r.bot && this.tick - d.shot.t > 360;
    if (s.w || (s.o === 0 && d.shot.p === 0)) { // at rest, maybe aiming
      if (r.flying && r.n === s.n) { r.flying = false; }
      r.n = s.n; r.aim = s.w ? d.shot : null;
      this.h.onSettle(r, d.lie, 0);
      return;
    }
    r.aim = null;
    if (s.n !== r.n) {
      r.n = s.n;
      if ((baseline || fresh) && s.o !== 0) { r.flying = false; r.out = s.o; this.h.onSettle(r, d.lie, s.o, true); return; }
      if ((baseline || fresh) && s.o === 0 && this.tick - d.shot.t > 240) { r.flying = false; r.out = 0; this.h.onSettle(r, d.from, 0, true); return; }
      r.flying = true; r.out = 0; r.dropAt = d.shot.s;
      this.h.onShot(r, d.from, d.shot);
    } else if (d.shot.s >= 0 && r.dropAt !== d.shot.s) { r.dropAt = d.shot.s; this.h.onDrop(r, d.shot.s); }
    if (s.o !== 0 && r.out !== s.o) { r.out = s.o; r.flying = false; this.h.onResult(r, d.lie, s.o); }
  }

  // Lost the hub: carry on locally from the same hole.
  detach() {
    if (this.mode === 'local') return;
    const w = this.w, now = this.localNow(), shift = now - this.h.now();
    this.lost = this.mode === 'live' && !this.adopting ? { me: this.me, round: w.round, t0: w.t0 } : null;
    this.held = null;
    const self = this.self;
    for (const id of [...this.rivals.keys()]) this.dropRival(id);
    const L = createRound(this.seed, now, { start: w.hole });
    L.round = w.round; L.t0 = w.t0 + shift; L.ends = w.ends + shift; L.phase = w.phase === 'over' ? 'tally' : w.phase; L.mass = w.mass;
    if (L.phase === 'tally') L.ends = now + 3000;
    const p = addPlayer(L, ME, now);
    if (self) Object.assign(p, { in: self.in, s: self.s, f: this.fed || 0, b: this.mine?.b || 0, done: self.done, sunk: self.sunk, pts: self.pts, total: self.total, played: self.played, col: self.col });
    if (w.comet) L.comet = w.comet === this.me ? ME : 999;
    if (w.first) L.first = w.first === this.me ? ME : 999;
    const same = this.key === this.roundKey;
    this.local = L; this.w = L; this.mode = 'local'; this.me = ME; this.bots = []; this.adopting = false; this.pendingStates = null;
    this.epoch = (this.epoch || 0) + 1;
    if (same) this.key = this.roundKey;
    this.overlay = { mass: 0, comet: 0, round: this.roundKey };
    // Companions sit out the rest of an interrupted hole.
    this.lastSent = '';
    if (this.mine && same) this.send({ ...this.mine });
  }

  emote(k, play) {
    if (this.mode === 'live') this.h.emote?.(k);
    else if (this.mode === 'match' && play) { this.x = (Math.min(99999, ((this.x || 0) >> 3) + 1) << 3) | k; this.report(play); }
  }

  // ---------------------------------------------------------- per frame
  update(dt) {
    if (this.mode === 'local') {
      advance(this.local, this.localNow());
      if (!this.bots.length && this.local.phase === 'play' && this.key !== this.roundKey) this.fillBots();
    } else {
      if (this.adopting && this.now() - this.adoptAt > 2500) { this.adopting = false; this.fillBots(); }
      if (this.held) this.report(this.held);
      else if (this.mine && !this.lastSent) this.send(this.mine);
    }
    if (this.key !== this.roundKey || !this.course) return;
    if (this.w.phase === 'play') {
      let budget = 5; // ms of search per frame
      for (const b of this.bots) budget = this.runBot(b, dt, budget);
    } else if (!this.sideClosed) {
      this.sideClosed = true;
      for (const b of this.bots) if (b.side) {
        if (!b.side.done) { b.side.done = true; b.side.s = capFor(PARS[this.w.hole]); b.side.pts = b.play ? b.play.bonus : 0; }
        b.side.total += b.side.pts; b.side.played++;
      }
    }
  }

  botReport(b, extra) {
    const pl = b.play;
    const st = encode(this.w.round, b.n, b.from || pl.lie, b.shot || null, { out: b.outc || 0, lie: pl.lie, s: pl.strokes, f: b.fed, b: pl.bonus, c: pl.comet, d: pl.done ? (pl.sunk ? 1 : 2) : 0, ...extra });
    b.state = st;
    if (this.mode === 'local') apply(this.local, b.id, st, this.localNow());
    else if (b.side) {
      b.side.s = pl.strokes;
      if (pl.done && !b.side.done) { b.side.done = true; b.side.sunk = pl.sunk; b.side.pts = pl.points; }
    }
    return st;
  }

  runBot(b, dt, budget) {
    const pl = b.play; if (!pl) return budget;
    const r = this.rivals.get(b.id); if (!r) return budget;
    if (b.ball) {
      b.acc = (b.acc || 0) + dt;
      while (b.acc >= DT && b.ball) {
        b.acc -= DT;
        const out = pl.tick();
        if (out) {
          b.ball = null;
          if (out.state === 'lost' && out.cause === 'horizon') { b.fed++; if (this.mode === 'live') this.overlay.mass++; }
          if (out.comet && this.mode === 'live') { if (this.cometBy) pl.comet = false; else this.overlay.comet = b.id; }
          b.outc = OUT[out.state === 'lost' ? out.cause : out.state] || 1;
          const st = this.botReport(b);
          if (this.mode === 'local' && out.comet && this.local.comet !== b.id) pl.comet = false;
          this.feed(r, st, false);
          b.wait = (out.state === 'lost' ? 2.2 : 1.2) + b.rand() * 2.5;
          if (this.rand() < 0.3 && (out.state !== 'rest')) this.h.onEmote?.(r, out.state === 'sunk' ? (pl.strokes <= pl.c.par ? 3 : 1) : 2);
        }
      }
      return budget;
    }
    if (pl.done) return budget;
    b.wait -= dt;
    // hurry when the clock is short
    if (this.left < 30000) b.wait -= dt;
    if (!b.job && !b.pending) {
      b.fireAt = this.tick + Math.round(Math.max(0.5, b.wait) * 120) + 150;
      b.job = search(this.course, pl.lie, { t: this.course.dynamic ? b.fireAt : 0, m: this.mass, angles: 54, powers: 9, refine: 3, offset: b.rand(), comet: this.cometBy ? 0 : (b.rand() < 0.4 ? 250 : 0) });
      b.mass = this.mass;
    }
    if (b.job && budget > 0) {
      const t0 = performance.now();
      for (;;) {
        const res = b.job.next();
        if (res.done) {
          // Occasionally take a wild line, as people do.
          b.pending = botShot(this.course, pl.lie, res.value, b.skill - (this.left < 20000 ? 0.15 : 0), b.rand);
          b.job = null; break;
        }
        if (performance.now() - t0 > budget) break;
      }
      budget -= performance.now() - t0;
    }
    if (b.pending) {
      if (b.wait < 1.2) r.aim = b.pending;
      const due = this.course.dynamic ? this.tick >= b.fireAt : b.wait <= 0;
      if (due) {
        const shot = { a: b.pending.a, p: b.pending.p, k: b.pending.k, t: this.course.dynamic ? b.fireAt : this.tick, m: b.mass, s: -1, comet: !this.cometBy };
        b.pending = null; r.aim = null;
        b.from = { ...pl.lie }; b.shot = shot; b.outc = 0; b.n++; b.acc = 0;
        b.ball = pl.hit(shot);
        this.feed(r, this.botReport(b), false);
      }
    }
    return budget;
  }
}
