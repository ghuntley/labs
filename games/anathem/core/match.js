// The player's seat in the Periklyne. Runs a local arena until (and whenever)
// no live one is attached; the view and HUD only ever read `this.v`.
import { T } from './tuning.js';
import { DECK } from './deck.js';
import { CHAPTERS } from './story.js';
import { ARENA } from './field.js';
import { layout } from './layouts.js';
import { FACTIONS } from './powers.js';
import { PH, OP, EV, BOT0, BOTS, createArena, addPlayer, command, step, pack, unpack, canPower, orderOf, correctSlot, isOpen, push } from './arena.js';
import { body, move, halt, emptyInput } from './move.js';
import { dist, damp, turn } from './util.js';

const EVN = Object.fromEntries(Object.entries(EV).map(([k, v]) => [v, k.toLowerCase()]));
export const card = d => { const [c, q, s] = DECK[d], C = CHAPTERS[c]; return { ch: c, chapter: C.title, who: C.src[s][0], title: C.src[s][1], text: C.src[s][2], q: C.qs[q] }; };

export class Match {
  constructor({ f = 0, seed = 1, quick = false } = {}) {
    this.mode = 'arena'; this.pref = f; this.seed = seed; this.quick = quick; this.L = layout('periklyne', 'dusk');
    this.ev = []; this.t = 0; this.net = null; this.names = new Map(); this.pos = new Map(); this.reading = null; this.near = -1; this.bufT = 0; this.pending = new Map();
    this.local();
    const me = this.me; this.p = body(me.x, me.z, Math.atan2(-me.x, -me.z));
  }
  local() {
    this.A = createArena(this.seed++, { quick: this.quick }); this.id = 1; addPlayer(this.A, 1, this.pref);
    this.v = unpack(pack(this.A)); this.seen = this.A.evn; this.key = ''; this.sync(true);
  }
  get me() { return this.v.players.find(p => p.id === this.id); }
  get f() { return this.me?.f || this.pref || 1; }
  get powers() { return FACTIONS[this.f].powers; }
  get moving() { return this.v.ph === PH.GATHER || this.v.ph === PH.STUDY; }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  name(id) { if (id === this.id) return 'You'; if (id >= BOT0) { const f = Math.floor((id - BOT0) / 10); return BOTS[f][(id - BOT0) % 10 % 4]; } return this.names.get(id) || 'Traveller'; }

  attach(net, id, snap) { this.net = net; this.id = id; this.v = unpack(snap); this.seen = this.v.ev.length ? this.v.ev[this.v.ev.length - 1][0] : 0; this.pos.clear(); this.pending.clear(); this.reading = null; this.key = ''; this.joined = this.v.ph > PH.STUDY ? this.v.round : 0; this.sync(true); this.emit('joined'); }
  adopt(snap) { if (this.net) { this.v = unpack(snap); this.sync(false); } }
  detach() { if (!this.net) return; this.pref = this.f; this.net = null; this.pos.clear(); this.pending.clear(); this.reading = null; this.names.clear(); this.joined = 0; this.local(); this.emit('left'); }

  send(op, a) {
    if (this.net) { this.net.send([op, a], this.v.round); return true; }
    const ok = command(this.A, this.id, [op, a]); this.v = unpack(pack(this.A)); this.sync(false); return ok;
  }
  sync(first) {
    const v = this.v, key = v.round + ':' + v.ph + ':' + v.qi;
    for (const e of v.ev) if (e[0] > this.seen) {
      this.seen = e[0]; if (first) continue;
      const [, type, a, b, c] = e, at = this.pos.get(a) || this.p, cd = v.cards[b];
      const o = { who: a, mine: a === this.id, b, f: c || b, x: a === this.id ? this.p.x : at.x, z: a === this.id ? this.p.z : at.z, name: this.name(a) };
      if ((type === EV.CLAIM || type === EV.READ || type === EV.REVISE) && cd) { o.x = ARENA[cd.at][0]; o.z = ARENA[cd.at][1]; }
      if (type === EV.RIGHT || type === EV.WRONG) o.f = b;
      if (type === EV.SHIFT && o.mine && this.shiftFrom) Object.assign(o, this.shiftFrom);
      this.emit('a_' + EVN[type], o);
    }
    if (key !== this.key) {
      const was = this.key; this.key = key; this.pending.clear();
      if (v.ph !== PH.STUDY) this.reading = null;
      this.emit('aphase', { ph: v.ph, first: !was });
      if (v.ph === PH.RESULT && was && this.me && this.joined !== v.round) this.emit('aend', { score: this.me.score, won: v.winner === this.me.f, winner: v.winner, right: this.me.right, live: !!this.net });
    }
  }

  question() {
    const v = this.v, c = v.cards[v.qi]; if (!c) return null;
    const C = card(c.d), ord = orderOf(v.perm, v.qi);
    return { ...C, text: C.q[0], opts: ord.map(i => C.q[1 + i]), ok: correctSlot(v), why: C.q[4], src: C };
  }
  knows(i) { return this.v.players.some(p => p.f === this.f && (p.read >> i) & 1); }
  station(i) { const c = this.v.cards[i], [x, z] = ARENA[c.at]; return { x, z }; }

  canPower(k) { const me = this.me; return !!me && !this.pending.has('p') && canPower(this.v, me, k); }
  power(k) {
    if (!this.canPower(k)) { this.emit('refuse', { k, why: this.me && this.me.ins < 1 ? 'Not enough insight' : this.me?.cd > 0 ? 'Recovering' : 'Not now' }); return; }
    const key = this.powers[k].key;
    if (key === 'shift' && this.v.ph === PH.STUDY) {
      const b = this.p; let dx = Math.sin(b.yaw), dz = Math.cos(b.yaw), len = T.shiftRangeM, bs = 1e9, ux = dx, uz = dz;
      this.v.cards.forEach((c, i) => { if (!this.open(i)) return; const s = this.station(i), d = dist(b, s); if (d < 4) return; const x = (s.x - b.x) / d, z = (s.z - b.z) / d, dot = x * dx + z * dz, sc = d * (2 - dot); if (dot > 0.3 && sc < bs) { bs = sc; ux = x; uz = z; len = Math.min(T.shiftRangeM, d - 1.8); } });
      this.shiftFrom = { fx: b.x, fz: b.z }; b.x += ux * len; b.z += uz * len; push(b, T.bodyRadiusM); this.place();
    }
    if (this.net) this.pending.set('p', 0.6);
    this.send(OP.POWER, k);
  }
  open(i) { const me = this.me; return this.v.ph === PH.STUDY && me && !((me.read >> i) & 1) && isOpen(this.v, i) && !this.pending.has(i); }
  claim(i) {
    this.reading = { i, c: card(this.v.cards[i].d), t: 0, first: !this.v.cards[i].owner };
    if (this.net) this.pending.set(i, 1.5);
    this.emit('aread', { i }); this.send(OP.CLAIM, i);
  }
  answer(slot) { const me = this.me; if (!me || this.v.ph !== PH.ASK || me.ans >= 0 || (me.struck >> slot) & 1 || this.pending.has('a')) return; if (this.v.delay[me.f] > 0) { this.emit('refuse', { why: 'Misdirected' }); return; } if (this.net) this.pending.set('a', 0.8); this.send(OP.ANSWER, this.v.qi * 4 + slot); }
  side(f) { this.pref = f; this.send(OP.SIDE, f); }
  next() { this.reading = null; }
  place() { if (!this.net) { const p = this.A.players.find(q => q.id === this.id); if (p) { p.x = this.p.x; p.z = this.p.z; } } }

  update(dt, inp = emptyInput()) {
    this.t += dt;
    for (const [k, t] of this.pending) t - dt <= 0 ? this.pending.delete(k) : this.pending.set(k, t - dt);
    const b = this.p;
    if (this.moving) {
      b.boost = this.me?.lost ? 0.75 : 1;
      if (this.reading) { this.reading.t += dt; if (this.reading.t > 0.6 && Math.hypot(inp.x, inp.z) > 0.5) this.reading = null; }
      for (const e of move(b, inp, dt, q => push(q, T.bodyRadiusM))) this.emit(e);
      this.place();
      let best = -1, bd = T.claimRangeM;
      this.v.cards.forEach((c, i) => { if (!this.open(i)) return; const d = dist(b, this.station(i)); if (d < bd) { bd = d; best = i; } });
      this.near = best;
      if (inp.act) { if (best >= 0) this.claim(best); else if (this.reading) this.reading = null; else this.bufT = T.inputBufferMs / 1000; }
      else if (this.bufT > 0) { this.bufT -= dt; if (best >= 0) { this.bufT = 0; this.claim(best); } }
      if (inp.p1) this.power(0); if (inp.p2) this.power(1);
    } else { halt(b); this.near = -1; }
    if (!this.net) { step(this.A, dt); this.v = unpack(pack(this.A)); this.sync(false); }
    else { this.v.left = Math.max(0, this.v.left - dt); }
    // smoothed remote bodies
    const live = new Set();
    for (const q of this.v.players) {
      if (q.id === this.id || !q.on) continue; live.add(q.id);
      let s = this.pos.get(q.id); if (!s) this.pos.set(q.id, s = { x: q.x, z: q.z, yaw: Math.atan2(-q.x, -q.z), speed: 0, f: q.f });
      s.f = q.f; s.q = q;
      const d = dist(s, q);
      if (d > 6) { s.x = q.x; s.z = q.z; s.speed = 0; continue; }
      const ox = s.x, oz = s.z, k = this.net ? 9 : 30; s.x = damp(s.x, q.x, k, dt); s.z = damp(s.z, q.z, k, dt);
      const sp = Math.hypot(s.x - ox, s.z - oz) / dt; s.speed = damp(s.speed, sp, 10, dt);
      if (sp > 0.8) s.yaw = turn(s.yaw, Math.atan2(s.x - ox, s.z - oz), 10, dt);
    }
    for (const id of this.pos.keys()) if (!live.has(id)) this.pos.delete(id);
  }

  auto(dt) {
    const inp = this._in || (this._in = emptyInput()); Object.assign(inp, emptyInput());
    const v = this.v, me = this.me; if (!me) return inp;
    if (v.ph === PH.STUDY) {
      if (this.reading) { if (this.reading.t > (this.autoRead ?? 0.3)) this.reading = null; return inp; }
      let bi = -1, bd = 1e9; v.cards.forEach((c, i) => { if (!this.open(i)) return; const d = dist(this.p, this.station(i)) + (c.owner ? 10 : 0); if (d < bd) { bd = d; bi = i; } });
      if (bi < 0) return inp;
      if (this.near >= 0) { inp.act = true; return inp; }
      const s = this.station(bi); let dx = s.x - this.p.x, dz = s.z - this.p.z; const d = Math.hypot(dx, dz); dx /= d; dz /= d;
      // skirt the orrery
      const along = -(this.p.x * dx + this.p.z * dz), side = -this.p.x * dz + this.p.z * dx;
      if (along > 0 && along < d && Math.abs(side) < 3.4) { const sg = side > 0 ? -1 : 1; const nx = dx + dz * sg * 1.3, nz = dz - dx * sg * 1.3, l = Math.hypot(nx, nz); dx = nx / l; dz = nz / l; }
      this.stuck = this.p.speed < 0.5 ? (this.stuck || 0) + dt : 0;
      if (this.stuck > 0.4) { this.stuck = 0; this.dodge = 0.6; }
      if ((this.dodge || 0) > 0) { this.dodge -= dt; [dx, dz] = [-dz, dx]; }
      inp.x = dx; inp.z = dz; inp.sprint = d > 10;
      if (this.autoPowers !== false && me.ins > 1) for (let k = 0; k < 2; k++) if (this.canPower(k) && (this.t % 5) < dt * 1.5) { inp[k ? 'p2' : 'p1'] = true; break; }
    } else if (v.ph === PH.ASK && me.ans < 0 && v.dur - v.left > (this.autoWait ?? 0.5)) this.answer(correctSlot(v));
    return inp;
  }
}
