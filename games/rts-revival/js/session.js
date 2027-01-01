// A match as the client sees it, whether simulated here or on the hub.
import { Sim } from '../core/sim.js';
import { Commander } from '../core/ai.js';
import { DT } from '../core/rules.js';
import { project, makeView, applySnap, packEvent, encodeCmd, decodeCmd } from '../core/wire.js';

// Client-side mirror of costs, so both session kinds price things alike.
import { UNITS, POWERS, D } from '../core/data.js';
export function unitCost(v, role) {
  const s = UNITS[v.factions[v.me]][role], has = d => v.doc.includes(d);
  let k = 1;
  if (role === 2 && has(D.raiders)) k = 0.75;
  if (role >= 4 && has(D.foundries)) k = 0.75;
  return { gold: Math.round(s.gold * k), aether: Math.round(s.aether * k) };
}
export function powerCost(v, p) {
  const P = POWERS[v.factions[v.me]][p], k = v.doc.includes(D.tidecaller) ? 0.7 : 1;
  return { aether: Math.round(P.aether * k), cd: P.cd * k };
}

export class LocalSession {
  constructor(o) {
    this.o = o; this.online = false; this.me = o.me || 0;
    const f = [0, 0]; f[this.me] = o.faction; f[1 - this.me] = o.enemy;
    const hp = [1, 1], inc = [1, 1], st = [1, 1];
    hp[this.me] = o.hpBonus || 1; inc[this.me] = o.income || 1; st[this.me] = o.steward ?? 1;
    if (o.enemyHp) hp[1 - this.me] = o.enemyHp;
    this.sim = new Sim({ seed: o.seed ?? (Math.random() * 2 ** 31) | 0, map: o.map || 0, factions: f, hpBonus: hp, income: inc, steward: st, limit: o.limit });
    this.ais = [];
    if (o.level !== null && o.level !== undefined) { const ai = new Commander(this.sim, 1 - this.me, o.level, o.style); if (o.enemyIncome) ai.S.income = o.enemyIncome; this.ais.push(ai); }
    if (o.auto !== undefined && o.auto !== null) this.ais.push(new Commander(this.sim, this.me, o.auto));
    this.view = makeView(); this.acc = 0; this.speed = 1; this.events = []; this.pending = [];
    this.snap();
  }
  snap() { applySnap(this.view, project(this.sim, this.me)); this.fresh = true; }
  send(c) {
    // Round-trip through the wire codec so offline and online accept the same orders.
    const d = decodeCmd(encodeCmd(c));
    if (!d) return 'Bad order';
    const err = this.sim.cmd(this.me, d);
    this.dirty = true;
    return err;
  }
  tick() {
    for (const ai of this.ais) ai.update();
    this.sim.step();
    this.collect();
  }
  collect() {
    for (const e of this.sim.events) { const p = packEvent(this.sim, this.me, e); if (p) this.events.push(e); }
    this.sim.events.length = 0;
  }
  skip(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n && this.sim.winner < 0; i++) { for (const ai of this.ais) ai.update(); this.sim.step(); this.sim.events.length = 0; } this.snap(); }
  // Returns the gap in seconds when a new snapshot is ready, else 0.
  update(dt) {
    this.acc += dt * this.speed;
    let n = 0;
    while (this.acc >= DT && n < 40) { this.acc -= DT; this.tick(); n++; }
    if (n >= 40) this.acc = 0;
    if (n || this.dirty) { this.collect(); this.dirty = false; const gap = n ? Math.max(DT, (n * DT) / this.speed) : 0; this.snap(); return gap || -1; }
    return 0;
  }
  drain() { const e = this.events; this.events = []; return e; }
  leave() {}
}
