// Keeps the shared kit's automatic clutter off ground that crown's staging uses.
import { FOOTPRINT } from './footprint.js';

export function footprint(id) {
  const src = FOOTPRINT[id]; if (!src) return null;
  let cells = null;
  const load = () => { cells = new Set(); for (const row of src.split(';')) { const [z, ...r] = row.split(',').map(Number); for (let k = 0; k < r.length; k += 2) for (let x = r[k]; x <= r[k + 1]; x++) cells.add(x * 4096 + z); } };
  return (x, z) => { if (!cells) load(); return cells.has(Math.floor(x) * 4096 + Math.floor(z)); };
}

// Returns the set with its dressing kept clear of staged ground.
export function clearStage(def) {
  const used = footprint(def.id); if (!used) return def;
  const fix = env => {
    if (!env?.dress) return env;
    const one = d => ({ ...d, keepOut: [...(d.keepOut || []), used] });
    return { ...env, dress: Array.isArray(env.dress) ? env.dress.map(one) : one(env.dress) };
  };
  const variants = def.variants && Object.fromEntries(Object.entries(def.variants).map(([k, v]) => [k, v.env?.dress ? { ...v, env: fix(v.env) } : v]));
  return { ...def, env: fix(def.env), ...(variants ? { variants } : {}) };
}
