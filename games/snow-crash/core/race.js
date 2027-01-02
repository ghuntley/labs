// Street Run: a series of races refereed by the shared rules in net.js.
// Offline the same referee runs here. AI racers fill empty grid slots.
import { create } from './game.js';
import { Bot } from './bot.js';
import { run, COURSES, NET, dropSpots, packPose, ci, FLAG, PLACE_PTS } from './net.js';
import { clamp, rng } from './util.js';

const RIVALS = ['Roadkill', 'Vitaly', 'Hiro-bot', 'Squeaky', 'Fisheye', 'Da5id'];
const CRAFTS = ['coupe', 'sedan', 'suv', 'taxi'];

// A referee for one player, used offline and until the hub answers.
export class LocalRef {
  constructor(seed = 1, course = 0) { this.w = run.initial(seed); this.seat = 1; this.prev = null; this.course = course; run.presence(this.w, [{ seatId: 1, online: true }]); }
  send(s, now) {
    const fresh = !this.w.r; run.reduce(this.w, s, this.prev, { seatId: this.seat, now }); this.prev = s;
    if (fresh) this.w.c = this.course % COURSES.length;
  }
  tick(now) { run.tick(this.w, now); }
}

export class Race {
  constructor({ quick = false, diff = 'normal', bots = 3 } = {}) {
    this.quick = quick; this.diff = diff; this.nbots = bots; this.round = -1; this.g = null; this.w = null; this.seat = 0; this.humans = 1;
  }
  get course() { return COURSES[this.w?.c ?? 0]; }
  get mine() { return this.w?.crew[this.seat]; }

  // Adopt the referee's world. Returns true when a new round needs staging.
  sync(w, seat, humans = 1) {
    if (!w?.r) return false;
    this.w = w; this.seat = seat; this.humans = humans;
    if (w.r !== this.round || w.seed !== this.seed) { this.stage(w); return true; }
    for (const d of this.drops) {
      const owner = w.drops[d.i];
      if (owner && !d.owner) { d.owner = owner; if (owner === seat) this.award(d); }
    }
    return false;
  }
  stage(w) {
    const C = COURSES[w.c];
    this.round = w.r; this.seed = w.seed; this.claim = 0; this.placed = false; this.result = null; this.late = w.ph === 1;
    const beat = { mode: C.mode, set: C.set, p: { ...C.p }, goal: C.name, lines: [] };
    const o = { seed: w.seed + 1, len: C.len, diff: this.diff, live: true, pov: C.mode === 'skate' ? 'yt' : 'hiro' };
    const g = this.g = create(beat, o);
    g.bots = true; g.series = this; g.endDelay = 1e9; g.ch = 0; g.bi = 0; g.id = -1; g.auto = true;
    const tr = g.track, slot = (this.seat || 1) % tr.lanes;
    g.me.x = tr.lane(slot);
    this.drops = dropSpots(w.seed).map(([f, x], i) => ({ i, s: f * C.len, x: x * (tr.half - 2), owner: w.drops[i] || 0 }));
    const R = rng(w.seed);
    this.rivals = Array.from({ length: this.nbots }, (_, i) => {
      const r = create(beat, { ...o, god: true }); r.auto = true; r.endDelay = 1e9;
      r.me.x = tr.lane((slot + i + 1) % tr.lanes); r.me.s = -4 - i * 3;
      const pace = 0.9 + i * 0.05 + R() * 0.03;
      r.top *= pace;
      return { id: 'bot' + i, g: r, bot: new Bot(), name: RIVALS[(i + w.r) % RIVALS.length], fin: 0, view: { p: r.pose(), slot: i + 3, bot: true, craft: C.mode === 'drive' && C.p.car === 'pizza' ? CRAFTS[i % 4] : undefined } };
    });
    for (const r of this.rivals) { r.view.name = r.name; g.peers.set(r.id, r.view); }
    this.t = 0;
  }
  award(d) { const g = this.g; g.boost = 1; g.heal(15); if (g.kind === 'skate') g.me.v += 6; g.add(NET.dropPts, 'Hypercard'); g.emit('drop', { d }); }

  // Seconds until the lights go out, or until the phase ends.
  left(now) { return this.w ? Math.max(0, (this.w.end - now) / 1000) : 0; }

  step(dt, I, now) {
    const w = this.w, g = this.g; if (!g) return;
    const want = Math.max(0, this.nbots - (this.humans - 1));
    this.rivals.forEach((r, i) => { r.off = i >= want; if (r.off) g.peers.delete(r.id); else g.peers.set(r.id, r.view); });
    if (w.ph === 0) { g.me.v = 0; for (const r of this.rivals) { r.g.me.v = 0; r.view.p = r.g.pose(); } return; }
    if (!this.placed) {
      this.placed = true; g.me.v = g.kind === 'skate' ? 8 : g.top * 0.4;
      const el = (now - w.at) / 1000;
      if (this.late && el > 2) { // drop in behind the pack
        const est = Math.min(g.len * 0.8, el * (g.kind === 'skate' ? 18 : g.top * 0.85));
        const pack = [...g.peers.values()].filter(p => !p.bot).map(p => p.p[0]);
        g.me.s = Math.max(0, (pack.length ? Math.min(...pack) : est) - 30);
        for (const r of this.rivals) r.g.me.s = Math.min(g.len - 50, est + r.g.me.s * 3);
        for (const c of g.cars) if (c.s < g.me.s + 400) c.s += el * c.v;
      }
      if (this.quick) { g.me.s = Math.max(g.me.s, g.len - 150); for (const r of this.rivals) r.g.me.s = g.me.s - 40; }
      g.emit('go');
    }
    if (w.ph === 1) this.t = (now - w.at) / 1000;
    // crashes cost time, never the race
    if (g.hp < 30) { g.hp = 60; g.me.v *= 0.6; }
    g.update(dt, I);
    for (const d of this.drops) if (!d.owner && !(this.claim & (1 << d.i)) && Math.abs(d.s - g.me.s) < 5 && Math.abs(d.x - g.me.x) < 3.2 + g.me.hw) this.claim |= 1 << d.i;
    for (const r of this.rivals) {
      if (r.off) continue;
      const q = r.g, I2 = r.bot.read(q, dt);
      // keep the pack honest and close
      const gap = q.me.s - g.me.s; I2.a = I2.a && gap < 40;
      if (q.kind === 'skate' && gap > 60) { I2.c = false; if (q.tow) q.release(false); }
      if (gap < -120 && !g.over) q.me.s += 6 * dt;
      q.update(dt, I2); q.events.length = 0;
      if (q.over && !r.fin) r.fin = this.t || 0.01;
      r.view.p = q.pose(); r.view.tow = !!q.tow;
    }
  }

  state() {
    const g = this.g;
    if (!g) return { r: 0, p: [0, 0, 0, 0, 0], f: 0, k: 0, s: 0, e: 0 };
    return { r: this.round, p: packPose(g.pose()), f: (g.boosting ? FLAG.BOOST : 0) | (g.tow ? FLAG.TOW : 0), k: this.claim, s: ci(g.score, 0, NET.maxScore), e: g.state === 'won' ? 1 : 0 };
  }

  // Everyone in the race, leader first.
  standings(names = () => 'Racer') {
    const w = this.w, g = this.g; if (!g) return [];
    const rows = [];
    for (const id in w.crew) {
      const m = w.crew[id], me = +id === this.seat; if (!m.in && !me) continue;
      const peer = g.peers.get(+id);
      rows.push({ id: +id, me, name: me ? 'You' : names(+id), s: me ? g.me.s : peer ? peer.p[0] : m.s, fin: m.fin ? m.fin / 1000 : me && g.over ? this.t : 0, place: m.place, got: m.got, pts: m.pts });
    }
    if (!rows.some(r => r.me)) rows.push({ id: this.seat, me: true, name: 'You', s: g.me.s, fin: g.over ? this.t : 0, place: 0, got: 0, pts: 0 });
    for (const r of this.rivals) if (!r.off) rows.push({ id: r.id, bot: true, name: r.name, s: r.g.me.s, fin: r.fin, place: 0, got: 0, pts: 0 });
    rows.sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.s - a.s));
    rows.forEach((r, i) => r.pos = i + 1);
    return rows;
  }
  // Final tally once the referee closes the round.
  tally() {
    if (this.result) return this.result;
    const rows = this.standings(), me = rows.find(r => r.me);
    const pts = Math.round((PLACE_PTS[me.pos - 1] || 50) * (me.fin ? 1 : 0.5));
    return this.result = { pos: me.pos, of: rows.length, time: me.fin, drops: me.got, bonus: pts, score: clamp(Math.round(this.g.score + pts), 0, NET.maxScore), course: this.course.name };
  }
}
