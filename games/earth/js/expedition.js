// Runs expeditions: the shared round (local or live), the player's descent
// and the AI pilots who fill empty seats.
import { T } from './tuning.js';
import * as rules from './rules.js';
import { SITES } from './sites.js';
import { makeCourse } from './course.js';
import { Run, Bot } from './run.js';
import { sub, dot, len, clamp } from './geo.js';

export const ME = 0; // local seat id in solo worlds
export const PALETTE = [[1.0, 0.72, 0.3], [0.35, 0.8, 1.0], [1.0, 0.45, 0.55], [0.55, 0.95, 0.6], [0.75, 0.6, 1.0], [1.0, 0.6, 0.35], [0.4, 0.95, 0.9], [0.95, 0.9, 0.5]];
const { A } = rules;
const copy = (w) => JSON.parse(JSON.stringify(w));

export class Expedition {
  constructor({ seed = (Math.random() * 2 ** 31) | 0, now = () => Date.now(), site = -1 } = {}) {
    this.clock = now;
    this.local = rules.newWorld(seed, now(), site);
    rules.presence(this.local, [{ seatId: ME, online: true }], now());
    this.live = null;
    this.run = null; // player's run
    this.runKey = null;
    this.bots = [];
    this.course = null; this.courseKey = null;
    this.assist = T.assistOn;
    this.solo = false; // a private practice round
    this.guess = null; // predicted shared world while the hub answers
    this.taken = 0; // gates AI pilots reached before us in a live round
    this.held = 0;
  }
  get link() { return this.live?.online && this.live.world ? this.live.world : null; }
  // The shared world as we expect it to be.
  get sharedNow() {
    const w = this.link;
    if (!w) return null;
    const g = this.guess;
    if (g) {
      const same = w.seed === g.w.seed;
      const answered = same && w.round === g.w.round && (g.kind === 'next' || !w.fresh);
      if (answered || !same || this.clock() - g.at > 4000 || (w.round !== g.from && w.round !== g.w.round)) this.guess = null;
      else return g.w;
    }
    return w;
  }
  // A descent in progress stays in the world it began in.
  get shared() {
    if (this.solo) return null;
    if (this.pin) return this.pin.live ? (this.link && this.link.seed === this.pin.w.seed ? this.sharedNow : this.pin.w) : null;
    return this.sharedNow;
  }
  get world() { return this.shared || this.local; }
  get seat() { return this.shared ? (this.pin?.live ? this.pin.seat : this.live.seat) : ME; }
  now() { return this.shared && this.live ? this.live.now() : this.clock(); }
  hold() { const w = this.shared; this.pin = w ? { live: true, w, seat: this.live.seat } : { live: false }; }
  key(w = this.world) { return `${w.seed}:${w.round}:${w.site}`; }
  get site() { return SITES[this.world.site] || SITES[0]; }
  // Where the next descent goes: an untouched sky takes our own pick.
  get upcoming() { const w = this.shared; return w && w.fresh && !this.run ? SITES[this.local.site] : this.site; }
  get remaining() { const w = this.world; return w.go ? Math.max(0, w.end - this.now()) : 0; }

  ensureCourse() {
    const k = this.key();
    if (k !== this.courseKey) { this.courseKey = k; this.course = makeCourse(this.site, this.world.course); this.bots = []; }
    return this.course;
  }
  get humans() { return this.shared && this.live ? this.live.peers.size : 0; }
  get finished() { const c = rules.entry(this.world, this.seat); return !!c && c[3] > 0; }
  // Can a descent in the shared round start now?
  get open() { const w = this.shared; return !w || rules.joinable(w, this.seat, this.now()) || rules.canAdvance(w, this.seat, this.now()); }

  // Prepare to fly. Always returns a course: nobody waits for a round.
  // `prefer` is the site promised before the live link came up.
  enlist(site = -1, prefer = -1) {
    this.pin = null; this.run = null; this.bots = []; this.enlisted = null; this.taken = 0; this.held = 0;
    this.solo = site >= 0;
    const w = this.shared, now = this.now();
    if (w) {
      const seat = this.seat;
      if (rules.joinable(w, seat, now)) {
        if (w.fresh && prefer >= 0 && prefer !== w.site && !this.guess) {
          const g = copy(w); g.site = prefer; g.fresh = 0;
          this.guess = { kind: 'site', w: g, from: w.round, at: this.clock() };
        }
      } else if (rules.canAdvance(w, seat, now)) {
        this.guess = { kind: 'next', w: rules.skip(copy(w), now), from: w.round, at: this.clock() };
      } else {
        // The crew is still on its way down; fly the next site meanwhile.
        this.solo = true;
        site = rules.siteFor(w.seed, rules.nextRound(w));
      }
    }
    if (this.solo) rules.skip(this.local, this.clock(), site);
    else if (!this.shared && this.local.go) rules.skip(this.local, this.clock());
    this.enlisted = this.key();
    return this.ensureCourse();
  }
  release() { this.pin = null; this.run = null; this.bots = []; this.enlisted = null; this.solo = false; }
  start() {
    if (!this.pin) this.hold();
    const c = this.ensureCourse();
    this.run = new Run(c, { assist: this.assist });
    // Crewmates launching together start side by side.
    if (this.humans) { const k = (this.seat % 4) - 1.5; this.run.a = k * 0.07; this.run.camA = this.run.a; this.run.place(0); }
    this.runKey = this.key();
    this.runRound = this.world.round;
    this.runLive = !!this.shared;
    this.taken = 0; this.held = 0; this.alone = this.humans === 0; this.last = null;
    this.spawnBots();
    return this.run;
  }
  spawnBots() {
    // One other pilot is company enough to thin the AI field.
    const want = this.humans ? clamp(2 - this.humans, 0, 1) : 3;
    if (this.bots.length) return;
    for (let i = 0; i < want; i++) {
      const b = new Bot(this.course, i, this.course.seed & 0xffff, i * 0.25);
      b.color = PALETTE[(i + 1 + ((this.course.seed >>> 16) % 3)) % PALETTE.length];
      this.bots.push(b);
    }
  }
  abandon() {
    if (this.run && this.run.phase !== 'done') this.report(A.free);
    this.release();
  }
  get active() { return !!this.run && this.run.phase !== 'done'; }

  rep(a) {
    const r = this.run, w = this.world;
    if (this.guess?.kind === 'next' && this.shared) return { r: this.guess.from, g: 0, p: 0, q: 0, ms: 0, a: A.next, s: -1 };
    if (!r) {
      if (this.enlisted !== this.key()) return null;
      return { r: w.round, g: 0, p: 0, q: 0, ms: 0, a: A.approach, s: w.site };
    }
    if (this.runKey !== this.key()) return null;
    return { r: this.runRound, g: r.g, p: r.p, q: r.q, ms: r.ms, a: a ?? (r.phase === 'done' ? A.done : A.fly), s: w.site };
  }
  report(a) {
    if (this.shared) return; // carried in the presence packet
    const s = this.rep(a);
    if (s) rules.report(this.local, ME, s, this.clock());
  }

  // Other pilots on this course in course coordinates.
  others() {
    const out = [];
    for (const b of this.bots) if (b.run.phase === 'dive') out.push(b.run);
    if (this.shared && this.link && this.run) for (const p of this.live.peers.values()) {
      if (p.state?.r !== this.runRound || p.state.a !== A.fly || !p.pos) continue;
      const c = this.locate(p);
      if (c) { c.human = true; out.push(c); }
    }
    return out;
  }
  // Recover course coordinates of a remote pilot near our own progress.
  locate(p) {
    const C = this.run.course;
    let l = p.l ?? this.run.l;
    for (let i = 0; i < 6; i++) {
      const S = C.section(l), along = dot(sub(p.pos, S.p), S.t);
      const step = len(sub(C.at(l - 0.05), S.p)) / 0.05;
      l = clamp(l - clamp(along / Math.max(step, 1e-6), -0.5, 0.5), C.l1, C.l0);
    }
    p.l = l;
    const S = C.section(l), v = sub(p.pos, S.p);
    return { l, a: dot(v, S.r) / S.s, b: dot(v, S.u) / S.s };
  }
  // Hold the countdown briefly while crewmates are still flying in.
  get gathering() {
    if (!this.shared || !this.link || !this.run || this.run.phase !== 'count' || this.held > T.gatherSec) return false;
    let coming = false;
    for (const p of this.live.peers.values()) {
      if (p.state?.r !== this.runRound) continue;
      if (p.state.a === A.approach) coming = true;
    }
    return coming;
  }

  update(dt, inp) {
    const now = this.clock();
    if (this.pin?.live && this.link && this.link.seed === this.pin.w.seed) this.pin.w = this.sharedNow;
    if (!this.shared) {
      this.report();
      for (const b of this.bots) {
        const r = b.run;
        rules.report(this.local, b.seat, { r: this.runRound, g: r.g, p: r.p, q: r.q, ms: r.ms, a: r.phase === 'done' ? A.done : A.fly }, now);
      }
      if (this.bots.length && this.local.present.length !== this.bots.length + 1) {
        this.local.present = [ME, ...this.bots.map((b) => b.seat)];
        if (!this.local.crewDone) this.local.goal = rules.goalFor(this.local.present.length);
      }
      if (!this.bots.length && this.local.present.length !== 1) this.local.present = [ME];
      // A local round moves on only once its result has been put away.
      if (!this.run && !this.enlisted) rules.tick(this.local, now);
    }
    if (this.run) {
      const run = this.run;
      if (this.active) {
        const others = run.phase === 'dive' ? this.others() : [];
        if (run.phase === 'count' && run.count < T.countdownSec - 0.2 && this.gathering) { this.held += dt; run.count += dt; }
        // Catch up with crewmates who launched earlier.
        let lead = Infinity;
        for (const o of others) if (o.human) lead = Math.min(lead, o.l);
        run.catchUp = T.catchUpOn && lead < Infinity ? clamp((run.l - lead - T.catchUpGapLog) / 0.6, 0, 1) : 0;
        run.update(dt, inp, others);
      }
      for (const b of this.bots) {
        if (run.phase === 'count' && this.gathering && this.held > 0) continue;
        b.update(dt, run.phase === 'dive' ? run.l : undefined);
        if (this.shared && this.alone) this.taken |= b.run.g & ~run.g;
      }
    }
  }

  // Standings for display.
  standings() {
    // Results keep the table of the round they belong to.
    if (this.run && this.runKey !== this.key()) return this.last || [];
    const rows = this.table();
    if (this.run) this.last = rows;
    return rows;
  }
  table() {
    const w = this.world, rows = [];
    const mine = this.run && this.runKey === this.key() ? this.run : null;
    for (const c of w.crew) {
      const me = c[0] === this.seat;
      const bot = this.bots.find((b) => b.seat === c[0]);
      const firsts = me && mine ? c[5] & ~this.taken : c[5];
      rows.push({ seat: c[0], me, name: me ? 'You' : bot ? bot.name : this.live?.names?.get(c[0]) || 'Pilot', bot: !!bot, color: me ? PALETTE[0] : bot ? bot.color : colorFor(c[0]),
        gates: rules.bits(c[1]), done: c[3] > 0, score: rules.scoreOf({ g: c[1], p: c[2], q: c[3], ms: c[4] }, firsts, !!c[7]), firsts });
    }
    if (mine && !rows.some((r) => r.me)) rows.push({ seat: this.seat, me: true, name: 'You', color: PALETTE[0], gates: rules.bits(mine.g), done: mine.q > 0, score: mine.score, firsts: 0 });
    if (this.shared) for (const b of this.bots) rows.push({ seat: b.seat, name: b.name, bot: true, color: b.color, gates: rules.bits(b.run.g), done: b.run.q > 0, score: b.run.score, firsts: 0 });
    return rows.sort((a, b) => b.score - a.score);
  }
  // Final score including the bonuses the shared world awards.
  finalScore() {
    const r = this.run; if (!r) return { score: 0, firsts: 0, crew: false };
    const w = this.world, same = this.runKey === this.key();
    const c = same ? rules.entry(w, this.seat) : null;
    let firsts = c ? c[5] & r.g : 0;
    if (same && !(c && c[3] > 0)) {
      // Gates the hub has not echoed yet are ours unless someone holds them.
      let held = 0; for (const o of w.crew) held |= o[1];
      firsts |= r.g & ~held;
    }
    firsts &= ~this.taken;
    const crew = c && c[3] > 0 ? !!c[7] : same && rules.crewBonus(w, this.seat, r.g);
    return { score: rules.scoreOf(r, firsts, crew), firsts, crew };
  }
  survey() {
    const w = this.world;
    if (this.shared && this.bots.length) {
      let v = rules.survey(w) * w.goal;
      for (const b of this.bots) v += (rules.bits(b.run.g) / rules.R.gates) * 0.6 + (b.run.q > 0 ? 0.4 : 0);
      return Math.min(1, v / Math.max(w.goal, rules.goalFor(w.present.length + this.bots.length)));
    }
    return rules.survey(w);
  }
}
export const colorFor = (seat) => PALETTE[1 + (Math.abs(seat) % (PALETTE.length - 1))];
