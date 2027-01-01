// A reporter's seat at the press conference: runs the local duel, forwards
// outcomes to the referee and turns its snapshots into things to draw.
import { Duel } from './duel.js';
import { LIVE, OP, packHit } from './room.js';
import { hash } from './rules.js';

const SRC_Q = { hit: 1, gotcha: 2, special: 2, link: 1, slip: 1, swat: 0 };

export function decode(w) {
  return {
    n: w.n, set: w.set, seed: w.sd, phase: ['count', 'live', 'done'][w.ph] ?? 'count',
    t: w.t / 1000, left: w.left / 10, len: w.len, wait: w.w / 10, hp: w.hp / 10, max: w.max, heat: w.heat, frenzy: w.fz / 10,
    open: w.op ? { by: w.op[0], t: w.op[1] / 10 } : null,
    scrum: w.sc ? { segs: [...w.sc.s].map(Number), by: [...w.sc.by], t: w.sc.t / 10, len: w.sc.len, v: w.sc.v } : null,
    won: !!w.won, pinner: w.pin,
    players: w.pl.map(([id, slot, pts, dmg, hits, helps, streak, tape, look, ack, f]) =>
      ({ id, slot, pts, dmg, hits, helps, streak, tape: tape / 10, look, ack, away: !!(f & 1), late: !!(f & 2), bot: id < 0 })),
  };
}

export class Seat {
  constructor(id, send) {
    this.id = id; this.send = send; // send(op, arg)
    this.room = null; this.duel = null; this.evN = -1; this.events = [];
    this.guess = 0; // damage dealt but not yet confirmed
    this.segCool = 0;
  }
  get me() { return this.room?.players.find(p => p.id === this.id); }
  player(id) { return this.room?.players.find(p => p.id === id); }

  // Returns true when a new round started.
  apply(w) {
    const room = decode(w);
    const fresh = !this.room || room.n !== this.room.n || room.seed !== this.room.seed;
    if (fresh) {
      this.duel = new Duel({ live: true, seed: hash(room.seed, this.id), round: room.set, intro: room.phase === 'count' ? Math.max(0.01, -room.t) : 0 });
      this.guess = 0;
      if (this.evN < 0 || !this.room) this.evN = w.ev.length ? w.ev.at(-1)[0] : 0;
    } else if (this.room.scrum && room.scrum) {
      // Keep locally claimed segments briefly, until the referee answers.
      const had = this.room.scrum.by.filter(b => b === this.id).length, has = room.scrum.by.filter(b => b === this.id).length;
      room.scrum.mine = (this.room.scrum.mine ?? []).slice(Math.max(0, has - had));
    }
    if (!fresh) this.guess = Math.max(0, this.guess - Math.max(0, this.room.hp - room.hp));
    this.room = room;
    for (const e of w.ev) {
      if (e[0] <= this.evN) continue;
      this.evN = e[0];
      this.events.push({ type: 'room', ev: e[1], a: e[2], b: e[3], c: e[4] });
    }
    this.sync();
    return fresh;
  }
  sync() {
    const r = this.room, d = this.duel, me = this.me;
    if (r.phase === 'live' && d.phase === 'intro') d.begin();
    if (r.phase === 'count') d.phaseT = Math.max(0.02, -r.t);
    if (r.phase === 'done') { if (!d.over) { d.ex = null; d.finish(r.won); } return; }
    d.setHold(!!r.scrum || (me?.tape ?? 0) > 0);
    if (r.frenzy > 0 && !d.grilling && !d.hold) d.startGrill(r.frenzy);
    if (r.frenzy <= 0 && d.grilling) d.stopGrill();
  }

  press(k) {
    const r = this.room;
    if (!r || r.phase !== 'live') return false;
    if (r.scrum) {
      if (r.scrum.t < 0 || this.segCool > 0) { this.events.push({ type: 'nope', k, why: 'wait' }); return false; }
      const c = r.scrum;
      c.mine ??= [];
      const i = c.segs.findIndex((x, j) => x === k && !c.by[j] && !c.mine.some(m => m.i === j));
      this.segCool = LIVE.scrumGapSec + 0.04;
      if (i < 0) { this.events.push({ type: 'nope', k, why: 'gone' }); return false; }
      c.mine.push({ i, t: 0.8 });
      this.send(OP.SCRUM, k);
      this.events.push({ type: 'segLocal', k, i });
      return true;
    }
    const ok = this.duel.press(k);
    this.pump();
    return ok;
  }
  // Who a press of Catch would free right now.
  rescueTarget() {
    const r = this.room, me = this.me;
    if (!r || r.phase !== 'live' || !me) return null;
    if (me.tape > 0) return me;
    return r.players.find(p => p.tape > 0 && !p.away) ?? null;
  }
  canFree(p) { return p && (p.id !== this.id || LIVE.tapeSec - p.tape >= LIVE.tapeSelfSec); }
  grab(cid) {
    const p = this.rescueTarget();
    if (p) {
      if (!this.canFree(p)) { this.events.push({ type: 'nope', k: 4, why: 'tape' }); return false; }
      this.send(OP.RESCUE, p.id);
      this.events.push({ type: 'freeLocal', id: p.id });
      return true;
    }
    const ok = this.duel?.grab(cid);
    this.pump();
    return ok;
  }

  pump() {
    const d = this.duel;
    if (!d) return;
    let k = 0;
    for (const e of d.events) {
      if (e.type === 'hit' || e.type === 'link') k = e.ex?.type === 'decoy' ? 0 : e.k;
      if (e.type === 'dmg') {
        const dmg = Math.min(LIVE.maxHit, e.d);
        this.send(OP.HIT, packHit(k, SRC_Q[e.src] ?? 1, dmg));
        this.guess = Math.min(40, this.guess + dmg);
        continue;
      }
      if (e.type === 'fault') { this.send(OP.FAULT, e.soft ? 1 : 0); continue; }
      if (e.type === 'heal') { this.send(OP.HEAL, Math.min(20, Math.round(e.d))); continue; }
      if (e.type === 'heat') continue;
      this.events.push(e);
    }
    d.events.length = 0;
  }

  step(dt) {
    const r = this.room;
    if (!r) return;
    this.segCool -= dt;
    this.guess = Math.max(0, this.guess - dt * 20);
    r.t += dt;
    if (r.phase === 'live') {
      r.left = Math.max(0, r.left - dt);
      if (r.frenzy > 0) r.frenzy = Math.max(0.01, r.frenzy - dt);
      if (r.open) r.open.t = Math.max(0, r.open.t - dt);
      if (r.scrum) { r.scrum.t += dt; if (r.scrum.mine) r.scrum.mine = r.scrum.mine.filter(m => (m.t -= dt) > 0); }
      for (const p of r.players) if (p.tape > 0) p.tape = Math.max(0.01, p.tape - dt);
    } else if (r.phase === 'done') r.wait = Math.max(0, r.wait - dt);
    if (this.duel.phase === 'intro' && this.duel.phaseT < 0.05) this.duel.phaseT = 0.05;
    if (this.duel.grilling) this.duel.grillT = Math.max(0.05, r.frenzy);
    this.duel.step(dt);
    this.pump();
  }
  get hp() { return this.room ? Math.max(this.room.hp > 0 ? 1 : 0, this.room.hp - this.guess) : 0; }
}
