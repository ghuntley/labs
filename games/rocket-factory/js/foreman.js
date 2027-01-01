// Async access to the planner, in a worker when available.
import { toSave, fromSave } from './save.js';

let worker = null, seq = 0, broken = false;
const waiting = new Map();

async function local(msg) {
  const { suggest, prefab } = await import('./planner.js');
  const { Sim } = await import('./sim.js');
  if (msg.prefab !== undefined) return { save: toSave(prefab(new Sim(msg.site || 0), msg.prefab, msg.opts)) };
  const s = suggest(fromSave(msg.save), msg.opts);
  return { hint: s && { plan: s.plan, why: s.why, item: s.item, at: s.m ? s.m.c : -1 } };
}
function call(msg) {
  msg.id = ++seq;
  if (!worker && !broken) {
    try {
      worker = new Worker(new URL('./planner-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { waiting.get(data.id)?.res(data); waiting.delete(data.id); };
      worker.onerror = () => {
        broken = true; worker = null;
        for (const { res, msg: m } of waiting.values()) local(m).then(res);
        waiting.clear();
      };
    } catch { broken = true; }
  }
  if (broken) return local(msg);
  return new Promise((res) => { waiting.set(msg.id, { res, msg }); worker.postMessage(msg); });
}
export const askHint = (sim, opts = { maxLines: 1 }) => call({ save: toSave(sim), opts }).then((r) => r.hint);
export const askPrefab = (phase, site = 0, opts) => call({ prefab: phase, site, opts }).then((r) => r.save);
