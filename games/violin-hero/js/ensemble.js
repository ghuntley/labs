// One performance of the quartet as this client sees it. Runs the shared
// rules locally with computer bandmates until (and after) a live room answers.
import * as R from './quartet.js';
import { SONGS } from './songs.js';
import { compile } from './score.js';
import { buildChart } from './chart.js';
import { makeMate, follow, MATE_COLORS } from './mates.js';
import { LOOKS } from './cast.js';

const BOT0 = 1000; // local seat ids for computer bandmates

export class Ensemble {
  constructor({ song = 0, level = 1, look = 0, now = () => Date.now(), onEvent = () => {}, seed = 1 } = {}) {
    this.now = now; this.level = level; this.look = look; this.onEvent = onEvent; this.seed = seed;
    this.w = R.initial(song); this.me = 1; this.live = false; this.peers = new Map(); this.bots = [];
    this.local = true; this.seqLift = 0; this.wasTutti = 0;
    R.presence(this.w, [{ seatId: 1, online: true }], now());
    this.w.fresh = false;
    this.enter();
  }
  get t() { return (this.now() - this.w.start) / 1000; }
  get tutti() { return !this.w.done && this.w.tutti > this.now(); }

  enter() {
    this.round = this.w.round; this.song = this.w.song; this.start = this.w.start;
    this.sc = compile(SONGS[this.song]);
    this.chart = buildChart(this.sc, Math.max(1, this.level));
    this.seqLift = this.w.liftN;
    this.sent = { s: 0, n: 0, h: 0, x: 0 };
    this.fillBots();
  }
  row(id) { return this.w.rows.find(r => r.id === id); }

  // Computer players keep at least a trio on stage when offline, and a duo partner is
  // replaced as soon as a second person sits down.
  fillBots() {
    const want = this.live && this.peers.size > 0 ? 0 : this.live ? 2 : 3;
    if (this.bots.length === want && this.bots.every(b => b.round === this.round && b.song === this.song)) return;
    const looks = [0, 1, 2, 3, 4, 5].filter(l => l !== this.look);
    const keep = this.bots.filter(b => b.round === this.round && b.song === this.song).slice(0, want);
    for (let i = keep.length; i < want; i++) {
      const look = looks[(i * 2 + this.song + this.seed) % looks.length];
      const lk = keep.some(b => b.look === look) ? looks.find(l => !keep.some(b => b.look === l)) : look;
      const b = makeMate(this.chart, { name: LOOKS[lk].name, look: lk, skill: [0.9, 0.8, 0.7][i], seed: this.seed * 31 + i * 7 + this.round });
      b.id = BOT0 + i; b.round = this.round; b.song = this.song;
      const t = this.t;
      if (t > 0) { for (let x = 0; x < t; x += 0.1) { b.bot.update(x); b.e.update(x); } }
      keep.push(b);
    }
    this.bots = keep;
    if (this.local) { this.w.rows = this.w.rows.filter(r => r.id < BOT0 || keep.some(b => b.id === r.id)); this.w.need = R.needFor(1 + keep.length); }
    else { this.bw = null; }
  }

  state(e, extra = {}) {
    const n = e.notes[Math.max(0, e.next - 1)];
    const S = this.sent;
    S.s = Math.max(S.s, R.points(e.score, e.chart.par, e.chart.level)); S.n = Math.max(S.n, Math.min(5000, e.hits));
    S.h = Math.max(S.h, Math.min(100, e.phrasesDone)); S.x = Math.max(S.x, Math.min(100, e.stats.crescendos));
    const f = (e.vibrating ? R.F.VIB : 0) | (e.cresc ? R.F.CRESC : 0) | (e.crowd < 0.35 ? R.F.WAVER : 0) | (e.t - e.lastHit < 1.5 || e.holds.length ? R.F.PLAY : 0) | (e.over ? R.F.DONE : 0);
    return { r: this.round, k: this.song, s: S.s, c: Math.min(5000, e.combo), n: S.n, h: S.h, l: n ? n.lane : 0, f, d: e.chart.level, a: this.look, x: S.x, e: 0, ...extra };
  }
  botState(b) {
    const e = b.e;
    return { r: this.world.round, k: this.song, s: R.points(e.score, e.chart.par, this.level), c: e.combo, n: e.hits, h: e.phrasesDone, l: 0,
      f: (e.crowd < 0.35 ? R.F.WAVER : 0) | R.F.PLAY, d: this.level, a: b.look, x: e.stats.crescendos, e: 0 };
  }
  // While alone in a live room the harmony with bots is kept on a private copy.
  get world() { return this.local ? this.w : (this.bots.length ? this.shadow() : this.w); }
  shadow() {
    if (!this.bw || this.bw.round !== this.w.round) {
      this.bw = JSON.parse(JSON.stringify(this.w)); this.bw.rows = []; this.bw.fresh = false; this.bw.need = R.needFor(1 + this.bots.length); this.bw.harm = 0; this.bw.tutti = 0; this.bw.lifts = []; this.bw.liftN = 0;
      this.seqLift = 0;
    }
    return this.bw;
  }

  // Advance local simulation. `e` is the player's engine (may be null between rounds).
  update(dt, e) {
    const now = this.now(), t = this.t;
    for (const b of this.bots) { b.e.boost = this.isTutti() ? R.Q.tuttiBoost : 1; if (t > -1) { b.bot.update(t); b.e.update(t); } }
    this.acc = (this.acc || 0) + dt;
    const W = this.world;
    if ((this.local || W !== this.w) && this.acc > 0.2) {
      this.acc = 0;
      if (e && !W.done) { R.reduce(W, { ...this.state(e), r: W.round }, null, { seatId: this.me, now }); for (const b of this.bots) R.reduce(W, this.botState(b), null, { seatId: b.id, now }); }
    }
    if (this.local) { if (R.tick(this.w, now)) this.changed(); }
    else if (W !== this.w) { if (W.tutti && now >= W.tutti) W.tutti = 0; if (this.w.done && !W.done) { W.end = Math.min(W.end, now); R.tick(W, Math.max(now, W.end)); } }
    this.watch(e);
  }
  isTutti() { const W = this.world; return !W.done && W.tutti > this.now(); }
  watch(e) {
    const W = this.world, on = this.isTutti();
    if (e) e.boost = on ? R.Q.tuttiBoost : 1;
    if (on && !this.wasTutti) this.onEvent({ type: 'tutti' });
    if (!on && this.wasTutti) this.onEvent({ type: 'tuttiEnd' });
    this.wasTutti = on;
    for (const l of W.lifts) if (l.n > this.seqLift) {
      this.seqLift = l.n;
      if (l.to.includes(this.me) && e) { e.crowd = Math.min(1, e.crowd + 0.4); e.addCharge(0.25); }
      this.onEvent({ type: 'lift', from: this.nameOf(l.from), mine: l.from === this.me, toMe: l.to.includes(this.me), to: l.to.map(id => this.nameOf(id)) });
    }
  }
  changed() {
    if (this.w.round !== this.round || this.w.song !== this.song) { this.enter(); this.onEvent({ type: 'round' }); }
    else if (this.w.start !== this.start) { this.start = this.w.start; this.onEvent({ type: 'retime' }); }
    if (this.w.done && this.doneRound !== this.round) { this.doneRound = this.round; this.onEvent({ type: 'done' }); }
  }
  nameOf(id) {
    if (id === this.me) return 'You';
    const b = this.bots.find(b => b.id === id); if (b) return b.name;
    return this.peers.get(id)?.name || 'A bandmate';
  }

  // ---- live wiring
  adopt(view, myId, toLocal) {
    const me = view.members.find(m => m.playerId === myId);
    if (!me || !view.shared) return null;
    const w = { ...view.shared, start: toLocal(view.shared.start), end: toLocal(view.shared.end), next: toLocal(view.shared.next), tutti: view.shared.tutti ? toLocal(view.shared.tutti) : 0 };
    const first = !this.live || this.roomId !== view.roomId || this.me !== me.seatId;
    // Back in the same seat and round after a dropped connection: keep playing.
    const resumed = first && this.was && this.was.room === view.roomId && this.was.seat === me.seatId && this.was.round === view.shared.round && this.round === view.shared.round && Math.abs(w.start - this.start) < 1500;
    this.was = null;
    this.roomId = view.roomId;
    const seen = new Set();
    for (const m of view.members) {
      if (m === me || !m.online) continue;
      seen.add(m.seatId);
      let p = this.peers.get(m.seatId);
      if (!p) { p = { id: m.seatId, name: m.name.replace(/^Guest-/, 'Guest ').slice(0, 10), cur: {}, st: null }; this.peers.set(m.seatId, p); if (!first) this.onEvent({ type: 'join', name: p.name }); }
      if (m.state) p.st = m.state;
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.onEvent({ type: 'leave', name: p.name }); }

    if (resumed) { this.live = true; this.local = false; this.me = me.seatId; this.bw = null; this.carry = null; w.start = this.start; this.seqLift = w.liftN; }
    else if (first) {
      this.live = true; this.local = false; this.me = me.seatId; this.bw = null;
      const carry = this.now() - this.start;
      if (w.fresh && !this.w.done && carry < R.Q.carryMs - 2000 && this.peers.size === 0) {
        // Bring our own performance into the empty room.
        this.carry = { r: w.round, e: Math.round(100000 + carry) };
        this.w = { ...w, song: this.song, start: this.start, end: this.start + R.SETLIST[this.song][1] + R.Q.tailMs };
        this.round = w.round; for (const b of this.bots) b.round = w.round;
        this.doneRound = 0; this.fillBots();
        return 'carry';
      }
      this.carry = null;
    }
    if (this.carry) { if (w.fresh) return 'wait'; this.carry = null; if (w.round === this.round && w.song === this.song && Math.abs(w.start - this.start) < 1500) { w.start = this.start; } }
    else if (!first && w.round === this.round && Math.abs(w.start - this.start) < 400) w.start = this.start; // ignore clock jitter
    const sameSlot = !first || resumed;
    this.w = w;
    if (!sameSlot) { this.round = -1; this.doneRound = 0; this.bots = []; }
    const before = this.bots.length;
    this.changed();
    this.fillBots();
    if (before !== this.bots.length) { this.seqLift = this.world.liftN; }
    return 'ok';
  }
  // Connection lost: carry on locally from the same moment.
  detach() {
    if (this.local) return;
    this.was = this.carry ? null : { room: this.roomId, seat: this.me, round: this.round };
    const W = JSON.parse(JSON.stringify(this.world));
    const mine = W.rows.find(r => r.id === this.me);
    W.rows = W.rows.filter(r => r.id >= BOT0); if (mine) { mine.id = 1; W.rows.push(mine); }
    W.lifts = []; W.crowns = []; W.fresh = false;
    this.w = W; this.me = 1; this.live = false; this.local = true; this.peers.clear(); this.bw = null; this.carry = null; this.roomId = null;
    this.fillBots(); this.w.need = R.needFor(1 + this.bots.length);
  }
  outgoing(e) {
    if (this.carry) return this.state(e, { r: this.carry.r, e: Math.max(100000 - R.Q.countMs - 4000, Math.min(100000 + R.Q.carryMs, Math.round(100000 + this.now() - this.start))) });
    return this.state(e);
  }

  // ---- presentation
  members() {
    const out = [];
    for (const p of this.peers.values()) {
      const st = p.st && p.st.r === this.round ? p.st : null, row = this.row(p.id);
      out.push({ id: p.id, name: p.name, look: st ? st.a : row ? row.a : (p.id % 6), score: row ? row.s : 0, combo: st ? st.c : 0, playing: !!st && !!(st.f & R.F.PLAY), waver: !!st && !!(st.f & R.F.WAVER), cresc: !!st && !!(st.f & R.F.CRESC), cur: p.cur, level: st ? st.d : 1, live: true });
    }
    for (const b of this.bots) { const row = this.world.rows.find(r => r.id === b.id); out.push({ id: b.id, name: b.name, look: b.look, score: row ? row.s : 0, combo: b.e.combo, playing: b.e.t - b.e.lastHit < 1.2 || b.e.holds.length > 0, waver: b.e.crowd < 0.35, cresc: b.e.cresc, cur: b.cur, level: this.chart.level }); }
    return out.slice(0, 3);
  }
  myScore(e) { const row = this.world.rows.find(r => r.id === this.me); const own = e ? R.points(e.score, e.chart.par, e.chart.level) + (row ? row.bonus : 0) : 0; return this.w.done && row ? row.s : Math.max(own, row ? row.s : 0); }
  present(view, e) {
    const ms = this.members(), t = this.t;
    ms.forEach((m, i) => { m.col = MATE_COLORS[i + 1]; const p = view.stage.cast[i + 1]; if (p) { follow(p, m.live ? buildChart(this.sc, m.level) : this.chart, m.cur, t, m.playing); p.ownPower = m.cresc ? 1 : 0; p.mood = m.waver ? -0.6 : 0; } });
    view.mates = ms;
    const W = this.world, tutti = this.isTutti();
    view.ens = { rows: [{ name: 'You', score: this.myScore(e), me: true, col: MATE_COLORS[0] }, ...ms].sort((a, b) => b.score - a.score), harmony: W.harm / W.need, tutti, left: tutti ? (W.tutti - this.now()) / R.Q.tuttiMs : 0 };
    return ms;
  }
  standings() {
    const W = this.world;
    return W.rows.map(r => ({ id: r.id, name: this.nameOf(r.id), score: r.s, me: r.id === this.me, look: r.a, level: r.d, crowns: W.crowns.find(c => c.id === r.id)?.n || 0 })).sort((a, b) => b.score - a.score);
  }
}
