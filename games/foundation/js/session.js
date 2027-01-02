// One face for a Convocation, whether it runs here or on the hub.
import { T, FEEL } from '../core/tuning.js';
import { OP, AI_NAMES, DOCTRINE_COST, FORECAST_STAKE, createConv, addSeat, command, advance, nextAge, carryOn, remember, restore, pace, canPace, votes, seatScore } from '../core/convocation.js';
import { ACTS, DOCTRINES, canAct, measure, atYear, addStats } from '../core/sim.js';
import { pack, unpack } from '../core/codec.js';

const ME = 1, AI0 = 100000;
const num = (v, lo, hi, d = 0) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;

export class Session {
  constructor({ seed = 1, sim = null, saved = null, insight = 0, fx = null, bots = 2 } = {}) {
    this.out = []; this.sel = -1; this.remote = null; this.undoable = null; this.clock = 0; this.bots = bots;
    this.local(saved ? unpack(saved.s) : sim, seed);
    const me = this.c.seats[0];
    if (saved) {
      me.ins = Math.max(0, Math.min(T.insightMax, +saved.ins || 0)); me.pts = Math.max(0, +saved.pts || 0); this.c.endless = !!saved.endless;
      this.c.speed = Math.round(num(saved.sp, 0, T.yearsPerSec.length - 1, 2)); this.c.concord = num(saved.cc, 0, 1e6);
      (Array.isArray(saved.seats) ? saved.seats : []).forEach((q, k) => {
        const p = this.c.seats[k]; if (!p || !Array.isArray(q)) return;
        [p.ins, p.pts, p.acts, p.conc, p.hits] = [num(q[0], 0, T.insightMax), num(q[1], 0, 1e6), num(q[2], 0, 1e6), num(q[3], 0, 1e6), num(q[4], 0, 1e6)];
        if (Array.isArray(q[5]) && q[5].length === 5 && q[5].every(Number.isFinite)) p.fc = q[5].slice();
        if (p.ai && this.c.sim.pending >= 0) p.vote = Math.round(num(q[6], -1, 2, -1));
      });
    }
    me.ins = Math.min(T.insightMax, me.ins + insight);
    if (fx) addStats(this.c.sim, fx);
    this.base();
  }
  local(sim, seed) {
    this.c = createConv(seed, { sim });
    addSeat(this.c, ME, false, 'You');
    for (let k = 0; k < this.bots; k++) addSeat(this.c, AI0 + k, true, AI_NAMES[k]);
    this.me = ME;
  }
  base() {
    this.lastEv = this.sim.ev; this.lastLog = this.live ? (this.remote.l.at(-1)?.[0] ?? 0) : this.c.ln;
    this.shown = this.sim.year; this.wasOver = this.over; this.round = this.live ? this.remote.rd : this.c.round;
  }
  get live() { return !!this.remote; }
  get sim() { return this.live ? this.rsim : this.c.sim; }
  get over() { return !!(this.live ? this.remote.over : this.c.over); }
  get speed() { return this.live ? this.remote.sp : this.c.speed; }
  get free() { return this.live ? !!this.remote.free : canPace(this.c); }
  get rate() { return this.live ? this.remote.pace : pace(this.c); }
  get votes() { return this.live ? this.remote.v : votes(this.c); }
  get concord() { return this.live ? this.remote.cc : this.c.concord; }
  get seats() {
    if (this.live) return this.remote.p.filter(p => p[7] !== 0).map(([id, ins, pts, vote, fc, ai, conc, here]) => ({ id, ins, pts, vote, fc, ai: !!ai, conc, away: here === 1, me: id === this.me, name: id === this.me ? 'You' : ai ? AI_NAMES[id - AI0] || 'Speaker' : this.link?.peers.get(id)?.name || 'Speaker' }));
    return this.c.seats.map(p => ({ id: p.id, ins: Math.floor(p.ins), pts: seatScore(this.c, p), vote: p.vote, fc: p.fc, ai: p.ai, conc: p.conc, away: false, me: p.id === ME, name: p.name }));
  }
  get mine() { return this.seats.find(p => p.me) || { ins: 0, pts: 0, vote: -1, fc: null, conc: 0 }; }
  nameOf(id) { return this.seats.find(p => p.id === id)?.name || 'A Speaker'; }

  // Why a command would fail, checked locally so refusals are instant.
  check([op, a, b]) {
    const s = this.sim, p = this.mine;
    if (op === OP.NEXT) return this.over ? '' : 'This age continues.';
    if (this.over) return 'This age has ended.';
    if (op === OP.SPEED) return this.free ? '' : 'With several Speakers present, time keeps its own pace.';
    if (op === OP.ACT) return canAct(s, a, b) || (p.ins < ACTS[a].cost ? 'Not enough insight.' : '');
    if (op === OP.VOTE) return s.pending !== a ? 'No such crisis is at hand.' : '';
    if (op === OP.DOCTRINE) {
      if (s.doctrine === a) return 'That doctrine already guides us.';
      if (p.ins < DOCTRINE_COST) return 'Not enough insight.';
      if (this.live && !this.free && s.year - this.remote.da < 25) return 'The Convocation changed course too recently.';
      return '';
    }
    if (op === OP.FORECAST) return p.fc ? 'A forecast is already sealed.' : p.ins < FORECAST_STAKE ? 'Not enough insight.' : '';
    return 'Invalid.';
  }
  send(cmd) {
    const why = this.check(cmd); if (why) return why;
    if (this.live) {
      this.link.push(cmd);
      // show the effect of spending at once; the next snapshot corrects it
      const row = this.remote.p.find(p => p[0] === this.me);
      if (row) {
        const cost = cmd[0] === OP.ACT ? ACTS[cmd[1]].cost : cmd[0] === OP.DOCTRINE ? DOCTRINE_COST : cmd[0] === OP.FORECAST ? FORECAST_STAKE : 0;
        row[1] -= cost; if (cmd[0] === OP.VOTE) row[3] = cmd[2];
      }
      if (cmd[0] === OP.SPEED) { this.remote.sp = cmd[1]; this.remote.pace = T.yearsPerSec[cmd[1]]; }
      return '';
    }
    const keep = FEEL.undo && (cmd[0] === OP.ACT || cmd[0] === OP.DOCTRINE) ? remember(this.c) : null;
    const r = command(this.c, ME, cmd);
    if (r) return r;
    if (keep) this.undoable = { m: keep, until: this.clock + T.undoWindowSec, label: cmd[0] === OP.ACT ? ACTS[cmd[1]].name : DOCTRINES[cmd[1]].name };
    else if (cmd[0] !== OP.SPEED) this.undoable = null;
    this.collect();
    return '';
  }
  undo() {
    if (!this.undoable || this.live) return false;
    const sp = this.c.speed; restore(this.c, this.undoable.m); this.c.speed = sp; this.undoable = null; this.base();
    this.out.push({ type: 'reset', undo: true });
    return true;
  }
  carryOn() { if (!this.live && this.c.over) { carryOn(this.c); this.wasOver = false; } }

  update(dt) {
    this.clock += dt;
    if (this.undoable && (this.clock > this.undoable.until || this.c.sim.pending >= 0 || this.c.over)) this.undoable = null;
    if (this.live) {
      this.since += dt;
      const target = this.rsim.year + Math.min(this.remote.pace * 1.2, this.since * this.remote.pace);
      if (Math.abs(target - this.shown) > 60) this.shown = target;
      this.shown += (target - this.shown) * Math.min(1, dt * 4);
      return;
    }
    advance(this.c, dt * (this.boost || 1));
    this.collect();
    this.shown = this.c.sim.year;
  }
  collect() {
    const rd = this.live ? this.remote.rd : this.c.round;
    if (rd !== this.round) { this.base(); this.out.push({ type: 'reset' }); return; }
    const evs = this.live ? this.remote.e.map(([n, y, type, text, at, w]) => ({ n, y, type, text, at, w })) : this.sim.events;
    for (const e of evs) if (e.n > this.lastEv) { this.lastEv = e.n; this.out.push({ ...e, kind: 'event' }); }
    const log = this.live ? this.remote.l : this.c.log;
    for (const [n, who, k, a, b] of log) if (n > this.lastLog) { this.lastLog = n; this.out.push({ kind: 'log', who, mine: who === this.me, k, a, b }); }
    if (this.over && !this.wasOver) this.out.push({ kind: 'over' });
    this.wasOver = this.over;
  }

  // ---- link host
  where() { return { m: 0, c: 0, s: this.sel + 1 }; }
  adopt(g, seat, fresh) {
    const prev = this.live && this.remote.rd === g.rd ? this.rsim : null;
    const s = unpack(g.s);
    if (prev) s.hist = prev.hist;
    else if (!s.hist.length && s.year > 10) s.hist = atYear(Math.min(s.year, 1500)).hist.filter(h => h.y < s.year);
    const lastH = s.hist.at(-1);
    if (!lastH || s.year - lastH.y >= 10) s.hist.push(measure(s));
    this.remote = g; this.rsim = s; this.me = seat; this.since = 0; this.undoable = null;
    if (fresh) { this.base(); this.out.push({ type: 'reset', joined: true }); }
    else this.collect();
  }
  detach() {
    if (!this.live) return;
    // Carry the shared history on locally.
    const p = this.mine, s = this.rsim, sp = this.remote.sp || 2, over = this.over;
    this.remote = null;
    this.local(over ? null : s, (s.seed % 100000) + 3);
    if (!over) { Object.assign(this.c.seats[0], { ins: p.ins, pts: Math.max(0, p.pts - 500) }); this.c.speed = sp; }
    this.base(); this.out.push({ type: 'reset', left: true });
  }
  ping(seat, i) { this.out.push({ kind: 'ping', who: seat, i }); }

  save() {
    if (this.live || this.c.over) return null;
    const p = this.c.seats[0];
    return { s: pack(this.c.sim, true), ins: Math.floor(p.ins), pts: p.pts, endless: this.c.endless, sp: this.c.speed, cc: this.c.concord,
      seats: this.c.seats.map(q => [Math.round(q.ins * 10) / 10, q.pts, q.acts, q.conc, q.hits, q.fc, q.vote]) };
  }
  restart() { if (!this.live) { nextAge(this.c); this.undoable = null; this.collect(); } }
}
