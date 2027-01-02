// Runs one live table. The hub owns the true board; each seat is sent only its
// own view. Seats left empty, or silent too long, are played by the house.
import * as E from './engine.js';
import * as AI from './ai.js';
import { decode, pack } from './wire.js';
import { PREMISES } from './data.js';

export const CLOCK = { pickMs: 6000, turnMs: 90000, awayMs: 12000, botMs: 700, maxMs: 50 * 60000 };
const KEEP = 48;
const HOUSE = ['Lo Varrin Esk', 'Ithra Mol', 'Kessan Dru', 'Ommery Tal'];

export class Table {
  constructor(ids, { seed, hidden, names = [], now = 0, fill = 0 }) {
    this.ids = ids; this.seed = seed; this.hidden = hidden; this.names = names; this.fill = fill;
    this.t0 = now; this.s = null; this.done = false; this.seq = 0; this.log = []; this.deadline = 0; this.botAt = 0; this.rev = 0;
    this.seats = ids.map(() => ({ pr: -1, b: 3, ack: 0, err: '', gone: false, heard: now, pos: null, view: null, auto: 0, budget: 20, at: now }));
  }
  begin(now) {
    const n = Math.max(this.ids.length, this.fill);
    const pick = this.seats.find(x => x.b < 3);
    const board = pick ? pick.b : this.seed % 3;
    const players = Array.from({ length: n }, (_, i) => (i < this.ids.length
      ? { name: this.names[i] || `Player ${i + 1}`, pr: this.seats[i].pr >= 0 ? this.seats[i].pr : (this.seed + i) % PREMISES.length }
      : { name: HOUSE[i % 4], pr: (this.seed + i * 3) % PREMISES.length, ai: { lv: 2 } }));
    const first = (this.hidden >>> 3) % n;
    this.s = E.createGame({ seed: this.seed % 100000, hidden: this.hidden, board, players, order: players.map((_, i) => (i + first) % n), rounds: n === 2 ? 10 : 8 });
    this.seats.forEach((x, i) => { if (x.gone) this.s.pl[i].ai = { lv: 2 }; });
    this.stamp(now);
  }
  stamp(now) { this.deadline = now + CLOCK.turnMs; this.botAt = now + CLOCK.botMs; this.turnKey = this.s.round * 16 + this.s.cur; }
  record(ev) {
    for (const e of ev) this.log.push({ ...e, n: ++this.seq });
    if (this.log.length > KEEP) this.log.splice(0, this.log.length - KEEP);
    this.rev++; for (const x of this.seats) x.view = null;
    if (this.s.over) this.done = true;
  }
  after(now) { if (!this.s.over && this.turnKey !== this.s.round * 16 + this.s.cur) this.stamp(now); }

  input(i, pkt, now) {
    const x = this.seats[i]; if (!x || this.done) return;
    x.heard = now;
    if (this.s && x.auto >= 3 && !x.gone && pkt.a !== undefined && pkt.n > x.ack) { this.s.pl[i].ai = null; x.auto = 0; this.rev++; }
    if (pkt.x !== undefined) x.pos = [pkt.x, pkt.z ?? 0, pkt.r ?? 0];
    if (!this.s) { if (pkt.pr !== undefined) x.pr = pkt.pr; if (pkt.b !== undefined) x.b = pkt.b; if (pkt.k !== undefined && i === 0) this.fill = Math.max(this.fill, pkt.k); }
    if (pkt.a !== undefined && pkt.n > x.ack) {
      x.ack = pkt.n; x.err = '';
      if (this.s) {
        x.budget = Math.min(20, x.budget + Math.max(0, now - x.at) / 250); x.at = now;
        const a = decode(pkt.a), r = x.budget < 1 ? { ok: false, err: 'Too many orders' } : a ? E.act(this.s, i, a) : { ok: false, err: 'Bad command' };
        x.budget = Math.max(0, x.budget - 1);
        if (r.ok) { x.auto = 0; this.record(r.ev); this.after(now); } else x.err = r.err;
      }
    }
    this.tick(now);
  }
  tick(now) {
    if (this.done) return;
    if (!this.s) { if (this.seats.every(x => x.pr >= 0 || x.gone) || now - this.t0 >= CLOCK.pickMs) this.begin(now); else return; }
    const s = this.s;
    if (now - this.t0 > CLOCK.maxMs) { const ev = []; E.hooks.finish(s, ev, 'time'); this.record(ev); return; }
    // house seats answer offers at once
    for (const f of s.offers.slice()) if (s.pl[f.to].ai) { const r = E.act(s, f.to, { t: AI.answer(s, f.to, f.from) ? 'accept' : 'refuse', p: f.from }); if (r.ok) this.record(r.ev); }
    const cur = s.cur, x = this.seats[cur];
    const away = x && now - x.heard > CLOCK.awayMs;
    if (s.pl[cur].ai ? now >= this.botAt : now >= this.deadline || (away && now >= this.deadline - CLOCK.turnMs + 20000)) {
      const ev = AI.playTurn(s, { lv: s.pl[cur].ai ? 2 : 1, beam: 1, width: 5 });
      if (x && !s.pl[cur].ai) { x.auto++; if (x.auto >= 3) s.pl[cur].ai = { lv: 2 }; }
      this.record(ev); this.after(now);
    }
  }
  drop(i, now) {
    const x = this.seats[i]; if (!x || this.done) return;
    x.gone = true;
    const humans = this.seats.filter(y => !y.gone).length;
    if (!this.s) { if (humans < 1) { this.done = true; return; } this.begin(now); }
    const ev = [];
    if (this.s.pl.length === 2 || humans === 0) { E.act(this.s, i, { t: 'quit' }).ev.forEach(e => ev.push(e)); if (!this.s.over) E.hooks.finish(this.s, ev, 'left'); else this.s.why = 'left'; }
    else this.s.pl[i].ai = { lv: 2 };
    this.record(ev); this.after(now);
  }
  // Events as seat i may witness them.
  visible(i) {
    const s = this.s, out = [];
    for (const e of this.log) {
      if (s.over) { out.push(e); continue; }
      if (e.t === 'lay' && e.o !== i) { out.push({ t: 'lay', o: e.o, c: -1, k: -1, n: e.n }); continue; }
      if ((e.t === 'read' || e.t === 'guise') && e.o !== i) continue;
      if ((e.t === 'offer' || e.t === 'refuse') && e.a !== i && e.b !== i) continue;
      if (e.t === 'move' || e.t === 'add' || e.t === 'bloom' || e.t === 'push' || e.t === 'rest') { const p = E.piece(s, e.id); if (p && E.hiddenFrom(s, p, i)) continue; }
      out.push(e);
    }
    return out;
  }
  view(i, now) {
    const x = this.seats[i]; if (!x) return null;
    const base = { me: i, ack: x.ack, err: x.err, pos: this.seats.map(y => y.pos), n: this.ids.length };
    if (!this.s) return { ...base, wait: Math.max(0, CLOCK.pickMs - (now - this.t0)) };
    if (!x.view) { const v = E.view(this.s, i); x.view = { g: pack(v), ev: this.visible(i) }; }
    return { ...base, ...x.view, rev: this.rev, left: Math.max(0, this.deadline - now), auto: this.s.pl.map(p => (p.ai ? 1 : 0)) };
  }
}
