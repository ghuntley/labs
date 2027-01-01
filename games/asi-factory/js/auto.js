// An autopilot that plays a whole run through the same actions a player has.
import { I, ITEMS, TECHS, T, B, BUILDINGS, RECIPES, GALAXY, THRONE, recipeFor } from './data.js';
import { Planner } from './planner.js';
import * as G from './galaxy.js';

const ORDER = ['photonics', 'logistics', 'drilling', 'uplink', 'gates', 'neural', 'parallel', 'solar', 'surge',
  'fusion', 'recursive', 'overclock', 'express', 'ascension', 'frigates', 'lance', 'colossi', 'foundry', 'throne', 'aegis'].map(k => T[k]);

// Production lines the autopilot wants, in order. A third field feeds the line through matter gates.
function wants(sim) {
  const w = [['plate', 1], ['wire', 1], ['d1', 1], ['plate', 2], ['frame', 1], ['circuit', 1], ['d1', 2]];
  if (sim.has(T.photonics)) w.push(['silicon', 1], ['chip', 1], ['d2', 1], ['plate', 3], ['circuit', 2], ['d2', 2], ['wire', 2]);
  if (sim.has(T.gates)) w.push(['chip', 2, 1], ['silicon', 2], ['d1', 3, 1]);
  if (sim.has(T.neural)) w.push(['graphene', 1], ['lattice', 1, 1], ['d3', 1, 1], ['circuit', 3, 1], ['plate', 4], ['chip', 3, 1], ['lattice', 2, 1], ['d3', 2, 1], ['d2', 3, 1], ['graphene', 2, 1]);
  if (sim.awake) w.push(['swarm', 1, 1], ['frame', 2, 1], ['circuit', 4, 1], ['plate', 6], ['wire', 3], ['chip', 4, 1], ['silicon', 3], ['swarm', 2, 1]);
  if (sim.has(T.frigates)) w.push(['frigate', 1, 1], ['star', 1], ['frigate', 2, 1], ['chip', 5, 1], ['frame', 3, 1]);
  if (sim.has(T.colossi)) w.push(['colossus', 1, 1], ['lattice', 3, 1], ['star', 2], ['graphene', 3, 1], ['colossus', 2, 1], ['lattice', 4, 1]);
  return w;
}

export class Auto {
  constructor(sim, opts = {}) {
    this.sim = sim;
    this.p = new Planner(sim);
    this.lines = {};
    this.cool = {};
    this.opts = opts;
    this.fails = 0;
  }
  // Call about once a second of sim time. Performs at most one construction.
  act() {
    const s = this.sim;
    if (s.research < 0) {
      const t = ORDER.find(t => s.techOpen(t) && (!this.opts.skip || !this.opts.skip.includes(TECHS[t].id)));
      if (t !== undefined) s.study(t);
    }
    if (s.canAwaken && !this.opts.holdAwake) s.awaken(this.opts.doctrine ?? 0);
    if (s.awake) this.war();
    if (s.has(T.surge) && this.opts.surge !== false) s.surge();
    if (this.opts.passive) return null; // a loaded base: command it, but build nothing new

    if ((s.demand > s.supply * 0.85 || this.p.nominalDemand() * 0.6 > this.p.nominalSupply()) && this.ready('power')) {
      if (this.p.addPower()) return 'power';
      this.cool.power = s.sec + 10;
    }
    const labs = s.list.filter(b => b.k === B.lab).length;
    const wantLabs = [2, 4, 6, 7, 7][s.era] + (this.lines.d1 > 1 ? 1 : 0);
    if (labs < wantLabs && this.lines.d1 && s.affords(BUILDINGS[B.lab].cost) && this.ready('lab')) {
      if (this.p.addLab()) return 'lab';
      this.cool.lab = s.sec + 10;
    }
    for (const [id, n, gated] of wants(s)) {
      if ((this.lines[id] || 0) >= n || !this.ready(id)) continue;
      if (this.opts.only && !this.opts.only(id, n)) continue;
      const it = I[id], r = recipeFor(it);
      const k = r < 0 ? B.miner : B[RECIPES[r].at];
      if (!s.affords(BUILDINGS[k].cost) || (!s.free && s.stock[I.plate] < 40)) { if (gated || r > 5) continue; return null; }
      const gates = !!gated || ITEMS[it].kind === 'ship';
      let built = this.p.line(it, { gates, attempts: 4 });
      if (!built && !gates && r >= 3 && (s.free || s.unlocked(B.gate)) && !/Not enough/.test(this.p.why)) built = this.p.line(it, { gates: true, attempts: 4 });
      if (built) { (this.lines[id] = (this.lines[id] || 0) + 1); return id; }
      this.fails++;
      this.lastWhy = `${id}: ${this.p.why}`;
      this.cool[id] = s.sec + (/Not enough/.test(this.p.why || '') ? 8 : 60);
      if (/Not enough/.test(this.p.why || '')) return null;
    }
    return null;
  }
  ready(k) { return !(this.cool[k] > this.sim.sec); }

  war() {
    const s = this.sim;
    if (s.won && !this.opts.after) return;
    for (const f of s.fleets) if (f.state === 'fight') s.lance(f.to);
    if (s.reprisal?.state === 'fight') { s.lance(s.reprisal.at); return; }
    if (s.fleets.length || Math.floor(s.sec) % 3) return;
    const res = s.reserve;
    if (G.power(res) < 10) return;
    const targets = GALAXY.map((g, i) => i).filter(i => !s.canAttack(i))
      .sort((a, b) => (a === THRONE ? -1 : b === THRONE ? 1 : G.power(G.count(s.garrison[a])) - G.power(G.count(s.garrison[b]))));
    for (const t of targets.slice(0, 3)) {
      const f = G.forecast(res, s.garrison[t], s.mods.might, s.mods.guard);
      if (f.win && (f.kept > 0.45 || t === THRONE)) {
        // leave a guard at home when a reprisal is coming
        s.launch(t, t === THRONE ? res : s.reprisal ? G.recommend(res, s.garrison[t], s.mods.might, s.mods.guard) : res);
        return;
      }
    }
  }
}
