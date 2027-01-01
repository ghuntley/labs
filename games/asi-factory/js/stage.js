// Throwaway staged games for the title screen, ?demo= links and capture. Never saved.
import { SCENES } from './scenes.js';
import { fromSave, warm } from './save.js';
import { Sim } from './sim.js';
import { I, TECHS, SHIPS, GALAXY, THRONE } from './data.js';
import * as G from './galaxy.js';
export { SCENES };

export function stage(name, o = {}) {
  if (name === 'final') {
    // one battle from the end
    const sim = fromSave(SCENES.late);
    for (let i = 1; i < THRONE; i++) if (!G.owned(sim.mask, i)) { sim.mask |= 1 << i; sim.garrison[i] = G.side([0, 0, 0]); }
    sim.recalc();
    [900, 220, 40].forEach((n, k) => { sim.stock[SHIPS[k]] = n; });
    sim.garrison[THRONE] = G.side(o.near ? [20, 4, 1] : GALAXY[THRONE].guard);
    return warm(sim, o.warm ?? 8);
  }
  if (name === 'rise') {
    // The whole second act in miniature: awaken, take one system, then the Throne.
    const sim = fromSave({ ...SCENES.late, doc: 0, mask: 1, awake: 0, stock: SCENES.late.stock.map((n, i) => (SHIPS.includes(i) ? 0 : n)) });
    sim.onCapture = () => {
      sim.onCapture = null;
      for (let i = 1; i < THRONE; i++) if (!G.owned(sim.mask, i)) { sim.mask |= 1 << i; sim.garrison[i] = G.side([0, 0, 0]); }
      sim.give(I.swarm, 900); sim.give(I.frigate, 200); sim.give(I.colossus, 40); sim.recalc();
    };
    return warm(sim, o.warm ?? 6);
  }
  const d = SCENES[name];
  if (!d) return new Sim(0);
  const sim = fromSave(d);
  if (o.backdrop) { sim.reprisalAt = Infinity; for (const i of SHIPS) sim.stock[i] = 0; }
  if (!o.backdrop) for (const [i, n] of [[I.plate, 300], [I.wire, 200], [I.frame, 60], [I.circuit, 60], [I.chip, 40]]) if (sim.stock[i] < n) sim.stock[i] = n;
  if (name === 'mid' || name === 'eve') for (const i of [I.graphene, I.lattice]) sim.stock[i] = Math.max(sim.stock[i], 40);
  if (name === 'war') { sim.give(I.swarm, 160); sim.give(I.frigate, 40); sim.give(I.colossus, 4); }
  if (o.near && !sim.awake) {
    // leave the next key discovery one unit from done
    const t = TECHS.findIndex((q, i) => q.main && sim.techOpen(i));
    if (t >= 0) { sim.study(t); sim.prog[t] = TECHS[t].units - 1; for (const i of TECHS[t].data) sim.give(i, 20); }
  }
  return warm(sim, o.warm ?? 14);
}
