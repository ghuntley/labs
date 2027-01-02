// One great board in play, seen from the player's seat. Holds the true state
// offline (or the hub's view online), tracks what is selected, and turns taps
// into orders. No rendering here.
import * as E from '../core/engine.js';
import * as AI from '../core/ai.js';
import { KINDS, CARDS, TERRAIN } from '../core/data.js';
import { R } from '../core/rules.js';
import { ON } from './tuning.js';

export const snapshot = s => { const c = E.clone(s); c.flags = { ...s.flags }; c.order = s.order.slice(); if (s.story) c.story = { ...s.story, fired: s.story.fired.slice() }; return c; };

/** Events of a batch that seat `me` may witness. */
export function witnessed(s, ev, me) {
  if (me < 0 || s.over) return ev;
  return ev.filter(e => {
    if ((e.t === 'read' || e.t === 'guise') && e.o !== me) return false;
    if ((e.t === 'offer' || e.t === 'refuse') && e.a !== me && e.b !== me) return false;
    if (e.t === 'move' || e.t === 'add' || e.t === 'bloom' || e.t === 'push' || e.t === 'rest' || e.t === 'drain') { const p = E.piece(s, e.id); if (p && E.hiddenFrom(s, p, me)) return false; }
    return true;
  }).map(e => (e.t === 'lay' && e.o !== me ? { t: 'lay', o: e.o, c: -1, k: -1 } : e));
}

export class Session {
  /** o: { s, me, net, free (unlimited undo), gate(a) -> '' | reason, after(ev) -> notes, reply(s, ev) } */
  constructor(o) {
    Object.assign(this, { me: 0, free: false, undoable: true }, o);
    this.undo = []; this.sel = 0; this.mode = null; this.aim = null; this.hover = -1; this.hint = null; this.threats = false; this.queue = []; this.gen = null; this.pending = false; this.rev = 0;
    this.refresh();
  }
  refresh() { this.v = this.net ? this.s : E.view(this.s, this.me); this.g = E.geo(this.v); this.rev++; this.cache = null; }
  get mine() { return !this.v.over && this.v.cur === this.me && !this.pending; }
  get pl() { return this.v.pl[this.me]; }
  get piece() { return this.sel ? E.piece(this.v, this.sel) : null; }
  scores() { return this.v.sc || E.scores(this.v); }
  ready() { return this.v.pcs.filter(p => p.o === this.me && E.canAct(this.v, p)); }

  // ------------------------------------------------------------ selection
  /** What the selected piece can do. */
  options() {
    if (this.cache) return this.cache;
    const p = this.piece, o = { rc: null, cells: [], targets: [], specials: [] };
    if (p) {
      if (p.o === this.me && this.mine) {
        o.specials = E.specials(this.v, p).filter(t => !this.gate || !this.gate({ t, id: p.id }));
        if (E.canAct(this.v, p)) {
          o.rc = E.reach(this.v, p);
          if (!this.gate || !this.gate({ t: 'move', id: p.id, c: -1 })) for (let c = 0; c < this.g.n; c++) if (c !== p.c && o.rc.ok(c)) o.cells.push(c);
          if (!this.gate || !this.gate({ t: 'hit', id: p.id })) o.targets = E.targets(this.v, p, o.rc);
        }
      } else if (!this.v.over) { o.rc = E.reach(this.v, p, this.me); o.look = []; for (let c = 0; c < this.g.n; c++) if (c !== p.c && o.rc.ok(c)) o.look.push(c); }
    }
    return (this.cache = o);
  }
  select(id) { this.sel = id || 0; this.mode = null; this.aim = null; this.cache = null; this.confirm = -1; }
  cancel() {
    if (this.aim) { this.aim = null; return true; }
    if (this.mode) { this.mode = null; return true; }
    if (this.sel) { this.select(0); return true; }
    return false;
  }
  nextReady() {
    const list = this.ready(); if (!list.length) return 0;
    const i = list.findIndex(p => p.id === this.sel); const p = list[(i + 1) % list.length]; this.select(p.id); return p.id;
  }
  pickCard(i) {
    if (!this.mine) return 'Wait for your turn';
    if (this.mode?.t === 'card' && this.mode.i === i) { this.mode = null; return ''; }
    const k = this.pl.hand[i]; if (k === undefined) return 'No such card';
    const why = this.gate?.({ t: 'card', i, c: -1 }); if (why) return why;
    if (this.v.cardsLeft <= 0) return 'One card a turn';
    let cells = E.cardTargets(this.v, this.me, k); if (this.filter) cells = this.filter(cells);
    if (!cells.length) return CARDS[k].kind === 'trap' ? 'Nowhere to hide that card' : 'No target for that card';
    this.select(0); this.mode = { t: 'card', i, k, cells: new Set(cells) }; return '';
  }
  pickReserve(i) {
    if (!this.mine) return 'Wait for your turn';
    if (this.mode?.t === 'deploy' && this.mode.i === i) { this.mode = null; return ''; }
    const k = this.pl.res[i]; if (k === undefined) return 'No such reserve';
    const why = this.gate?.({ t: 'deploy', i, c: -1 }); if (why) return why;
    if (this.v.depLeft <= 0) return 'No more deployments this turn';
    const cells = E.deployCells(this.v, this.me, k); if (!cells.length) return 'No free ground at home. Move a piece out from near your home to make room.';
    this.select(0); this.mode = { t: 'deploy', i, k, cells: new Set(cells) }; return '';
  }

  // ------------------------------------------------------------ aiming
  aimAt(D, from) {
    const A = this.piece, o = this.options();
    const ways = [];
    for (let d = 0; d < 6; d++) { const c = this.g.nb[D.c * 6 + d]; if (c >= 0 && (c === A.c || o.rc.ok(c))) ways.push(c); }
    ways.sort((a, b) => E.clash(this.v, A, D, b, this.g.d(A.c, b)).m - E.clash(this.v, A, D, a, this.g.d(A.c, a)).m || a - b);
    this.aim = this.forecast(A, D, from ?? ways[0], ways);
    return this.aim;
  }
  forecast(A, D, from, ways) {
    const moved = this.g.d(A.c, from), c = E.clash(this.v, A, D, from, moved, true), od = E.odds(this.v, A, D, from, moved);
    let lo = 99, hi = 0, blo = 99, bhi = 0;
    for (const [r] of this.v.dice && !this.v.calm ? E.DICE : [[0]]) { const [x, y] = E.outcome(c.m + r); lo = Math.min(lo, x); hi = Math.max(hi, x); blo = Math.min(blo, y); bhi = Math.max(bhi, y); }
    return { A, D, from, ways, ...od, parts: c.parts, lo, hi, blo, bhi, spare: E.canSpare(this.v, A, D) && od.kill > 0, path: E.pathTo(this.options().rc, A.c, from) };
  }
  cycleWay() { const a = this.aim; if (!a || a.ways.length < 2) return false; this.aimAt(a.D, a.ways[(a.ways.indexOf(a.from) + 1) % a.ways.length]); return true; }
  strike(spare = false) { const a = this.aim; if (!a) return { err: 'Choose a target' }; if (spare && !a.spare) return { err: 'It will not surrender' }; return this.act({ t: 'hit', id: a.A.id, d: a.D.id, c: a.from, s: spare ? 1 : 0 }); }

  /** A tap on cell c (and piece pid, if one was hit). Returns {sel}|{aim}|{act}|{err}|{look}|{}. */
  tap(c, pid = 0, careful = false) {
    const v = this.v, q = pid ? E.piece(v, pid) : c >= 0 ? E.at(v, c) : null;
    if (q) c = q.c;
    if (this.mode && this.mine) {
      const m = this.mode;
      if (m.cells.has(-1)) return this.act({ t: 'card', i: m.i, c: -1 });
      if (!m.cells.has(c)) { if (c < 0) { this.mode = null; return { off: 1 }; } return { err: m.t === 'card' ? 'Cannot play that there' : 'Cannot deploy there' }; }
      return this.act({ t: m.t, i: m.i, c });
    }
    const p = this.piece, o = this.options();
    if (this.aim) {
      if (q && q.id === this.aim.D.id) return this.strike(false);
      if (this.aim.ways.includes(c) && (!q || q.id === p.id)) { this.aimAt(this.aim.D, c); return { aim: this.aim }; }
      this.aim = null;
    }
    if (p && p.o === this.me && this.mine && E.canAct(v, p)) {
      if (q && q.id !== p.id) { const t = o.targets.find(t => t.D.id === q.id); if (t) return { aim: this.aimAt(q, t.from) }; }
      if (!q && o.cells.includes(c)) {
        if (careful && this.confirm !== c) { this.confirm = c; return { confirm: c }; }
        return this.act({ t: 'move', id: p.id, c });
      }
    }
    if (q) {
      if (q.id === this.sel) { this.select(0); return { off: 1 }; }
      this.select(q.id); return { sel: q };
    }
    if (!q && c >= 0 && this.mine) { const tr = v.traps.find(t => t.c === c && t.o === this.me); if (tr && E.trapVictim(v, tr)) { this.select(0); this.mode = { t: 'spring', c, k: tr.k, cells: new Set([c]) }; return { spring: tr }; } }
    if (this.sel) { this.select(0); return { off: 1 }; }
    return c >= 0 ? { look: c } : {};
  }
  commit() { // confirm a mode that needs no target
    const m = this.mode; if (!m) return { err: 'Nothing to confirm' };
    if (m.t === 'spring') return this.act({ t: 'spring', c: m.c });
    if (m.t === 'card' && m.cells.has(-1)) return this.act({ t: 'card', i: m.i, c: -1 });
    return { err: 'Choose a lit cell' };
  }
  springable() { return this.mine ? this.v.traps.filter(t => t.o === this.me && E.trapVictim(this.v, t)) : []; }

  // ------------------------------------------------------------ acting
  act(a) {
    if (this.v.over) return { err: 'The game is over' };
    if (this.pending) return { err: 'Waiting for the table' };
    const why = this.gate?.(a); if (why) return { err: why };
    if (this.net) {
      const err = this.net.send(a); if (err) return { err };
      this.pending = true; this.select(0); this.hint = null; return { sent: a };
    }
    const before = snapshot(this.s), seen = this.v.pcs.length + this.v.traps.length;
    const r = E.act(this.s, this.me, a);
    if (!r.ok) return { err: r.err };
    const ev = r.ev;
    // answers from the house
    for (const f of this.s.offers.slice()) if (this.s.pl[f.to].ai) ev.push(...E.act(this.s, f.to, { t: AI.answer(this.s, f.to, f.from) ? 'accept' : 'refuse', p: f.from }).ev);
    if (a.t === 'quo') for (const i of E.alive(this.s)) if (i !== this.me && this.s.pl[i].ai && !this.s.quo.includes(i) && AI.acceptsHalt(this.s, i)) { this.s.quo.push(i); ev.push({ t: 'quo', o: i }); }
    if (a.t === 'quo') E.settle(this.s, ev);
    const notes = this.after ? this.after(ev, a) : [];
    const keep = this.sel;
    this.refresh();
    const quiet = (a.t === 'move' || a.t === 'rest' || a.t === 'merge') && ev.every(e => e.t === 'move' || e.t === 'rest' || e.t === 'merge') && !notes.length && this.v.pcs.length + this.v.traps.length === seen - (a.t === 'merge' ? 2 : 0) && !this.s.over;
    if (this.free) this.undo.push(before); else if (quiet && ON.undo && this.undoable) this.undo.push(before); else this.undo = [];
    this.select(a.t === 'read' || a.t === 'guise' ? keep : 0); this.hint = null;
    this.push(ev, a, notes);
    return { act: a, ev };
  }
  push(ev, a, notes = []) { this.queue.push({ ev: this.net ? ev : witnessed(this.s, ev, this.me), a, v: this.v, notes }); }
  canUndo() { return this.undo.length > 0 && !this.net && (this.free || this.mine); }
  takeBack() {
    if (!this.canUndo()) return false;
    this.s = this.undo.pop(); this.gen = null; this.queue = []; this.refresh(); this.select(0); this.hint = null; return true;
  }

  /** Advances the house by one action. Returns true while the house is still to move.
   *  With `sliceMs`, long thought is broken up and `pondering` says to call again. */
  get houseTurn() { return !this.net && !this.s.over && this.s.cur !== this.me; }
  /** Does a slice of the house's thinking ahead of its next step. Returns true while more is needed. */
  think(sliceMs) {
    if (!this.houseTurn || this.reply) return false;
    if (!this.gen) this.gen = this.fresh = AI.turn(this.s, { ...(this.aiOpt || {}), sliced: 1 });
    if (this.fresh !== this.gen) return false;
    const t0 = performance.now();
    for (;;) {
      const n = this.gen.next();
      if (n.done || n.value) { this.fresh = null; return false; }
      if (performance.now() - t0 > sliceMs) return true;
    }
  }
  step(sliceMs = 0) {
    this.pondering = false;
    if (!this.houseTurn) { this.gen = null; return false; }
    if (this.reply) { const ev = []; this.reply(this.s, ev); ev.push(...E.act(this.s, this.s.cur, { t: 'end' }).ev); const notes = this.after ? this.after(ev, { t: 'end' }) : []; this.refresh(); this.push(ev, { t: 'end' }, notes); return true; }
    if (!this.gen) this.gen = AI.turn(this.s, sliceMs ? { ...(this.aiOpt || {}), sliced: 1 } : this.aiOpt || {});
    this.fresh = null;
    let n = this.gen.next();
    if (!n.done && !n.value?.a) {
      const t0 = performance.now();
      while (!n.done && !n.value?.a) {
        if (sliceMs && performance.now() - t0 > sliceMs) { this.pondering = true; return true; }
        n = this.gen.next();
      }
    }
    if (n.done) { this.gen = null; if (this.houseTurn) { const r = E.act(this.s, this.s.cur, { t: 'end' }); this.refresh(); this.push(r.ev, { t: 'end' }); } return this.houseTurn; }
    const ev = n.value.ev, notes = this.after ? this.after(ev, n.value.a) : [];
    if (notes.length || this.replan || n.value.a.t === 'end') { this.gen = null; this.replan = false; }
    this.refresh(); this.push(ev, n.value.a, notes);
    return true;
  }
  /** Online: a new view from the hub. */
  receive(v, ev) { this.s = v; this.pending = false; const keep = this.sel, mode = this.mode; this.refresh(); this.cache = null; if (keep && !E.piece(v, keep)) this.select(0); else if (this.aim) { const D = E.piece(v, this.aim.D.id), t = D && this.options().targets.find(t => t.D.id === D.id); this.aim = t ? this.aimAt(D, t.from) : null; } if (mode && (!this.mine || (mode.t === 'card' && this.pl.hand[mode.i] !== mode.k) || (mode.t === 'deploy' && this.pl.res[mode.i] !== mode.k) || (mode.t === 'spring' && !this.springable().some(t => t.c === mode.c)))) this.mode = null; this.push(ev, null); }

  advise() {
    if (!this.mine || this.net) return null;
    const a = this.solver ? this.solver(this.s) : AI.suggest(this.s);
    this.hint = a || null; return this.hint;
  }
  /** Cells any visible enemy could reach next turn. */
  danger() {
    const out = new Set();
    for (const p of this.v.pcs) {
      if (!E.hostile(this.v, p.o, this.me) || KINDS[p.k].atk <= 0) continue;
      const rc = E.reach(this.v, p, this.me);
      for (let c = 0; c < this.g.n; c++) if (rc.cost[c] < 999) { out.add(c); for (let d = 0; d < 6; d++) { const j = this.g.nb[c * 6 + d]; if (j >= 0) out.add(j); } }
    }
    return out;
  }
  canHalt() { return this.mine && !this.free && !this.gate && this.v.round >= Math.ceil(this.v.rounds * R.statusQuoFrom) && !this.v.quo.includes(this.me); }
  canPact() { return this.v.pl.length > 2 && !this.v.flags.nopact && !this.free; }
}

/** A plain description of an order, for advice. */
export function describe(s, a) {
  if (!a) return 'I see nothing to suggest.';
  const p = a.id ? E.piece(s, a.id) : null, nm = q => (q ? KINDS[q.k].name : 'piece');
  switch (a.t) {
    case 'move': return `Move your ${nm(p)} to the lit cell${s.crux[a.c] ? ' and take the crux-point' : ''}.`;
    case 'hit': return `${a.s ? 'Accept the surrender of' : 'Strike'} the ${nm(E.piece(s, a.d))} with your ${nm(p)}.`;
    case 'card': { const c = CARDS[s.pl[s.cur].hand[a.i]]; return c.kind === 'trap' ? `Lay ${c.name} face down on the lit cell.` : `Play ${c.name}${a.c >= 0 ? ' on the lit cell' : ''}.`; }
    case 'deploy': return `Deploy your ${KINDS[s.pl[s.cur].res[a.i]].name}.`;
    case 'spring': return 'Call in the trap on the lit cell.';
    case 'merge': return 'Merge those three troops.';
    case 'split': return 'Break the Composite apart.';
    case 'rest': return `Rest your ${nm(p)}.`;
    case 'read': return 'Read another sign on your seed.';
    case 'guise': return 'Disguise your Observer.';
    default: return 'End your turn.';
  }
}
export const groundText = (s, c) => { const t = TERRAIN[s.ter[c]]; return `${t.name}${s.hgt[c] > 0 ? ` · height ${s.hgt[c]}` : s.hgt[c] < 0 ? ' · low' : ''}`; };
