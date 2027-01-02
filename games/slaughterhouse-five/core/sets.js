import { SetKit } from './setkit.js';
import { INSIDE } from './sets-in.js';
import { OUTSIDE } from './sets-out.js';
import { stage } from './staging.js';
import { dress } from './dress.js';
export const SETS = { ...INSIDE, ...OUTSIDE };
const cache = new Map();
/** id is "name" or "name:variant". */
export function getSet(id) {
  if (cache.has(id)) return cache.get(id);
  const [name, v] = id.split(':');
  if (!SETS[name]) throw new Error('unknown set ' + id);
  const k = new SetKit(id); k.name = name; k.variant = v || '';
  SETS[name](k, v); stage(k); dress(k); k.finish(); cache.set(id, k); return k;
}
