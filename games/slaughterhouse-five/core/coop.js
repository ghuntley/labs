// All at Once: travellers gather the fragments of five pages before each turns.
// The referee is the same one the hub runs; offline it runs here with AI companions.
import { Game } from './game.js';
import { findPath, clearLine } from './setkit.js';
import { NET, pages, isTwin, packPose } from './net.js';
import { T } from './tuning.js';
import { rng, dist, turnTo } from './util.js';

export const PLACES = ['woods', 'zoo', 'parade', 'fair', 'canyon', 'skate', 'chicago', 'times', 'maneuvers', 'spring'];
const BOTS = [['Echo of Derby', 'derby'], ['Echo of Rosewater', 'rosewater'], ['Echo of Valencia', 'valencia'], ['Echo of O\'Hare', 'ohare']];

/** Fragments scattered over open ground that can be walked to from the start. */
export function layout(set, seed) {
  const r = rng(seed + 1), st = set.free(set.anchors.start.x, set.anchors.start.z, 0.4), R = set.indoor ? 14 : T.coopSpreadM;
  const pick = []; let gap = set.indoor ? 2.6 : 5;
  for (let i = 0; pick.length < NET.frags && i < 1500; i++) {
    if (i % 150 === 149) gap *= 0.75;
    const a = r() * Math.PI * 2, d = 3 + Math.sqrt(r()) * (R - 3), p = { x: st.x + Math.cos(a) * d, z: st.z + Math.sin(a) * d };
    if (set.blocked(p.x, p.z, 0.6) || pick.some(q => dist(p, q) < gap)) continue;
    const path = findPath(set, st.x, st.z, p.x, p.z); if (!path) continue;
    let len = 0, o = [st.x, st.z]; for (const q of path) { len += Math.hypot(q[0] - o[0], q[1] - o[1]); o = q; }
    if (len < d * 1.8 + 4) pick.push(p);
  }
  for (let i = 0; pick.length < NET.frags; i++) pick.push(set.slots[i % set.slots.length]);
  pick.sort((a, b) => dist(a, st) - dist(b, st)); // twins lie farthest out
  return pick.map((s, i) => ({ i, x: s.x, z: s.z, twin: isTwin(i), got: false }));
}

export class Coop extends Game {
  constructor(moments, o = {}) {
    super(PLACES.map(id => { const m = moments.find(x => x.id === id); return { ...m, o: { me: m.o.me }, cast: [], steps: [{ t: 'do', verb: 'wait', args: ['99999'], o: {}, goal: 'Gather every fragment' }], details: [] }; }), o);
    this.coop = true; this.clock = 1000; this.carry = { s: 0, n: 0 }; this.seat = 1; this.remote = false; this.bots = []; this.round = 0; this.claim = 0; this.holdI = 0; this.frags = []; this.hurried = false;
    this.local();
  }
  crew() { return BOTS.slice(0, 2).map(([name, look], i) => ({ id: 101 + i, name, look, x: 0, z: 0, ry: 0, speed: 0, claim: 0, h: 0, path: null, goal: null, wait: 1 + i, bot: true })); }
  seats() { return [1, ...this.bots.map(b => b.id)].map(seatId => ({ seatId, online: true })); }
  local() {
    this.remote = false; this.seat = 1; this.w = pages.initial(this.o.seed ?? (Math.random() * 1e9) | 0); this.prev = {};
    this.bots = this.crew(); pages.presence(this.w, this.seats(), this.clock);
    this.round = 0;
  }
  /** Carry the shared reading on here, with echoes for company. */
  release() {
    if (!this.remote) return;
    const w = JSON.parse(JSON.stringify(this.w)), mine = this.mine, dt = this.clock - this.now();
    w.t0 += dt; w.end += dt; w.hold = {}; w.crew = { 1: { s: mine.s, n: mine.n, on: 1, h: 0 } }; w.who = w.who.map(id => (id === this.seat ? 1 : 0));
    this.carry = { s: 0, n: 0 }; this.remote = false; this.seat = 1; this.w = w; this.prev = {}; this.bots = this.crew();
    pages.presence(w, this.seats(), this.clock);
    if (this.me) this.bots.forEach((b, i) => Object.assign(b, this.set.free(this.me.x + (i ? 2 : -2), this.me.z + 1)));
  }
  /** Follow the hub's referee once another traveller is there. */
  adopt(w, seat, company = true) {
    if (!w?.r || !this.moments[w.at] || !w.crew || !w.who) return;
    if (!this.remote) {
      if (!company || w.ph === 2) return;
      const m = this.mine; this.carry = { s: m.s, n: m.n }; this.reading = w.run;
      this.remote = true; this.bots = []; this.round = -1;
    }
    if (w.run !== this.reading) { this.reading = w.run; this.carry = { s: 0, n: 0 }; }
    this.w = w; this.seat = seat;
  }
  get mine() { const c = this.w.crew[this.seat] || { s: 0, n: 0 }; return { s: Math.min(NET.maxScore, c.s + this.carry.s), n: c.n + this.carry.n }; }
  get left() { return Math.max(0, (this.w.end - this.now()) / 1000); }
  now() { return this.remote && this.o.now ? this.o.now() : this.clock; }
  get count() { let n = 0; for (let i = 0; i < NET.frags; i++) if (this.w.got & (1 << i)) n++; return n; }
  wire(net) { if (net && !this.remote) return { r: 0, p: packPose(this.me.x, this.me.z, this.me.ry), k: 0, h: 0 }; return { r: this.w.r, p: packPose(this.me.x, this.me.z, this.me.ry), k: this.claim, h: this.holdI }; }

  /** True when a new page must be built. */
  stale() { return this.w.r !== this.round; }
  enter() {
    const w = this.w; this.round = w.r; this.claim = 0; this.holdI = 0; this.hurried = false; this.ph = w.ph;
    this.load(w.at); this.task.hinted = true;
    const st = this.set.anchors.start, a = (this.seat % 8) * 0.8, f = this.set.free(st.x + Math.cos(a) * 1.5, st.z + Math.sin(a) * 1.5); this.me.x = f.x; this.me.z = f.z;
    this.frags = layout(this.set, w.seed); this.sync(true);
    this.bots.forEach((b, i) => { const p = this.set.free(st.x + (i ? 2 : -2), st.z + 1); Object.assign(b, { x: p.x, z: p.z, claim: 0, h: 0, path: null, goal: null, wait: 3 + i * 2, speed: 0 }); });
  }
  sync(silent) {
    for (const f of this.frags) if (!f.got && this.w.got & (1 << f.i)) {
      f.got = true; if (!silent) this.emit('frag', { f, n: this.count, mine: this.w.who[f.i] === this.seat || (f.twin && this.holdI === f.i + 1) });
      if (!silent) this.emit('gather', { sp: f, kind: f.twin ? 'glyph' : 'amber', i: 1, coop: true });
    }
  }
  send(id, s) { pages.reduce(this.w, s, this.prev[id], { seatId: id, now: this.clock }); this.prev[id] = s; }

  update(dt, inp = {}) {
    if (!this.mo) return;
    this.t += dt; this.time += dt; this.clock += dt * 1000;
    if (this.stale()) return;
    const w = this.w, live = w.ph === 0;
    if (this.auto) inp = this.pilot(dt);
    this.sight = !!inp.sight; this.canMove = live;
    this.movePlayer(dt, live ? inp : {});
    if (live) {
      let h = 0;
      for (const f of this.frags) {
        if (f.got) continue; const d = dist(f, this.me);
        if (f.twin) { if (d < T.twinRadiusM) h = f.i + 1; } else if (d < T.gatherRadiusM + 0.4) this.claim |= 1 << f.i;
      }
      this.holdI = h;
      if (!this.hurried && this.left < 12) { this.hurried = true; this.emit('hurry'); }
    }
    if (!this.remote) {
      for (const b of this.bots) { if (live) this.think(b, dt); else b.speed = 0; this.send(b.id, { r: w.r, p: [0, 0, 0], k: b.claim, h: b.h }); }
      this.send(1, this.wire()); pages.tick(w, this.clock);
    }
    if (this.stale()) return;
    this.sync();
    this.score = this.mine.s;
    if (this.w.ph !== this.ph) { this.ph = this.w.ph; this.emit('turned', { done: !!this.w.done, last: this.ph === 2 }); }
  }
  think(b, dt) {
    b.wait -= dt; b.speed = 0;
    if (b.wait > 0) return;
    const want = this.holdI ? this.frags[this.holdI - 1] : null;
    if (want && !want.got && b.goal !== want && !this.bots.some(o => o !== b && o.goal === want)) { b.goal = want; b.path = null; }
    if (!b.goal || b.goal.got) {
      const free = this.frags.filter(f => !f.got && !this.bots.some(o => o !== b && o.goal === f));
      const solo = free.filter(f => !f.twin), list = solo.length ? solo : this.frags.filter(f => !f.got);
      // leave the fragments nearest the player for the player
      const cost = f => dist(f, b) + Math.max(0, 12 - dist(f, this.me)) * 2;
      b.goal = list.sort((p, q) => cost(p) - cost(q))[0] || null; b.path = null; b.h = 0;
      if (!b.goal) return;
    }
    const g = b.goal, d = dist(g, b);
    if (d < (g.twin ? 1 : 0.8)) { if (g.twin) b.h = g.i + 1; else { b.claim |= 1 << g.i; b.goal = null; b.wait = T.botRestSec * (0.6 + Math.random() * 0.8); } return; }
    b.h = 0;
    if (!b.path) b.path = clearLine(this.set, b.x, b.z, g.x, g.z) ? [[g.x, g.z]] : findPath(this.set, b.x, b.z, g.x, g.z) || [[g.x, g.z]];
    const [px, pz] = b.path[0], l = Math.hypot(px - b.x, pz - b.z);
    if (l < 0.2) { b.path.shift(); if (!b.path.length) b.path = null; return; }
    const sp = (this.set.indoor ? T.walkInMps : T.walkOutMps) * (g.twin ? 1.5 : T.botPace), s = Math.min(l, sp * dt);
    b.x += (px - b.x) / l * s; b.z += (pz - b.z) / l * s; b.ry = turnTo(b.ry, Math.atan2(px - b.x, pz - b.z), 8, dt); b.speed = sp;
  }
  goal() { let best = null, bd = 1e9; for (const f of this.frags) if (!f.got) { const d = dist(f, this.me); if (d < bd) { bd = d; best = f; } } return best && { x: best.x, z: best.z, y: 1.6, f: best }; }
  pilot(dt) {
    const g = this.goal(); if (!g) return {};
    if (g.f.twin && dist(g, this.me) < 1) return {};
    this.repath = (this.repath || 0) - dt;
    if (!this.ap || this.repath <= 0 || this.apFor !== g.f) { this.ap = findPath(this.set, this.me.x, this.me.z, g.x, g.z) || [[g.x, g.z]]; this.repath = 2; this.apFor = g.f; }
    while (this.ap.length > 1 && Math.hypot(this.ap[0][0] - this.me.x, this.ap[0][1] - this.me.z) < 0.35) this.ap.shift();
    const [px, pz] = this.ap[0], d = Math.hypot(px - this.me.x, pz - this.me.z) || 1;
    return { wx: (px - this.me.x) / d, wz: (pz - this.me.z) / d, run: true };
  }
}
