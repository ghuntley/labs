// Plays chapters headlessly with the autopilot.
import { Game } from '../../games/service-model/js/sim.js';
import { Pilot } from '../../games/service-model/js/pilot.js';
import { buildWorld } from '../../games/service-model/js/world/index.js';

export function play(ch, o = {}) {
  const W = buildWorld(ch.at), g = new Game(ch, W, { idx: ch.idx, quick: true, ...o }), P = new Pilot(), dt = 1 / 30;
  let t = 0, last = -1, since = 0;
  while (!g.done) {
    g.update(dt, P.input(g, dt)); g.events.length = 0; t += dt; since += dt;
    if (g.si !== last) { last = g.si; since = 0; }
    if (since > (o.limit || 150)) { const s = g.S.s; throw new Error(`${ch.id} stuck at step ${g.si} (${s.t} ${s.text || ''} @${s.at || s.to || s.from || ''}) p=${g.p.x.toFixed(1)},${g.p.z.toFixed(1)} tg=${JSON.stringify((g.S.tg || []).filter(q => !q.done).map(q => [q.ref, +q.x.toFixed(1), +q.z.toFixed(1)]))}`); }
  }
  return { g, t };
}
