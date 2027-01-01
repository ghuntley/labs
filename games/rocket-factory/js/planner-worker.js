// Runs the foreman off the main thread.
import { fromSave, toSave } from './save.js';
import { suggest, prefab } from './planner.js';
import { Sim } from './sim.js';

self.onmessage = ({ data }) => {
  if (data.prefab !== undefined) {
    const sim = prefab(new Sim(data.site || 0), data.prefab, data.opts);
    self.postMessage({ id: data.id, save: toSave(sim) });
    return;
  }
  const sim = fromSave(data.save);
  const s = suggest(sim, data.opts);
  self.postMessage({ id: data.id, hint: s && { plan: s.plan, why: s.why, item: s.item, at: s.m ? s.m.c : -1 } });
};
