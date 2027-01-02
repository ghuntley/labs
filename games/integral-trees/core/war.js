// One sitting of skirmish: a local match with bots, swapped for a shared one while other players are here.
import { createMatch, CALLS } from './skirmish.js';
import { TEAMS } from './arenas.js';
import { T } from './tuning.js';

export class War {
  constructor(o = {}) {
    this.o = o; this.cls = o.cls || 'medium'; this.arenaI = o.arena || 0; this.team = o.team ?? 0;
    this.caps = 0; this.changes = 0;
    this.local();
  }
  local() {
    const m = createMatch({ arena: this.arenaI, diff: this.o.diff, seed: this.o.seed || ((Math.random() * 2 ** 31) >>> 0), limit: this.o.limit, length: this.o.length });
    m.join({ seat: 1, name: 'You', cls: this.cls, team: this.team, local: true });
    this.use(m);
  }
  use(m) { this.m = m; this.arenaI = m.arenaI; this.caps = 0; this.changes++; this.over = false; }
  get sim() { return this.m.sim; }
  get me() { return this.m.sim.me; }
  get mirror() { return !!this.m.mirror; }
  attach(m) { this.use(m); if (m.sim.me.cls !== this.cls) m.setClass(m.sim.me, this.cls); }
  detach() { if (this.mirror) { this.team = this.me?.team ?? this.team; this.local(); } }
  setClass(c) { this.cls = c; this.m.setClass(this.me, c); }
  order(k) { if (CALLS[k]) this.m.order(this.me, k); }
  switchTeam() {
    const t = 1 - this.me.team; this.team = t;
    if (this.mirror) this.m.setTeam(t);
    else { this.m.leave(1); this.m.join({ seat: 1, name: 'You', cls: this.cls, team: t, local: true }); }
  }
  step(dt) {
    const sim = this.m.sim; sim.step(dt);
    if (this.m.sim !== sim) { this.use(this.m); return; }
    for (const e of sim.events) if (e.k === 'flag' && e.a === 'cap' && e.id === this.me?.id) this.caps++;
  }
  get humans() { return this.m.players.filter(p => p.human).length; }
  canBoard() { const b = this.me; if (!b?.alive) return false; if (b.ship) return true; const p = this.m.w.bases[b.team].pad; return this.m.ships[b.team].ready && !b.carryFlag && Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]) < T.boardM + 4; }
}

/** The callout and caption for a skirmish event, from one team's side. */
export function announce(e, team) {
  const pre = TEAMS[team].call, ours = e.team === team;
  if (e.k === 'flag') {
    if (e.a === 'take') return ours ? [pre + 'lost', 'Your standard has been taken', 'bad'] : [pre + 'took', 'Your team has the enemy standard', 'good'];
    if (e.a === 'cap') return ours ? [pre + 'score', 'Standard captured', 'good'] : [pre + 'concede', `${TEAMS[e.team].short} captured your standard`, 'bad'];
    if (e.a === 'return') return ours ? [pre + 'return', 'Your standard is home', 'good'] : [null, 'Enemy standard returned', ''];
    if (e.a === 'drop') return [null, ours ? 'Your standard was dropped' : 'Enemy standard dropped', ''];
  }
  if (e.k === 'down' && e.what === 'gen') return ours ? [pre + 'gen', 'Your generator is down. Stay near it to repair', 'bad'] : [null, 'Enemy generator destroyed', 'good'];
  if (e.k === 'up' && ours) return [null, 'Generator restored', 'good'];
  if (e.k === 'over') return e.winner < 0 ? [null, 'A draw', ''] : e.winner === team ? [pre + 'win', 'Victory', 'good'] : [pre + 'lose', 'Defeat', 'bad'];
  if (e.k === 'call' && ours) return [pre + e.c, null, ''];
  return null;
}
