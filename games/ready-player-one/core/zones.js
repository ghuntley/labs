// Every place in the game. Order is the wire index: append only.
import { Layout } from './layout.js';
import { ACT1 } from './zones1.js';
import { ACT2 } from './zones2.js';
import { ACT3 } from './zones3.js';

const DEFS = { ...ACT1, ...ACT2, ...ACT3 };
export const ZONE_IDS = Object.keys(DEFS);
export const ZONES = Object.fromEntries(ZONE_IDS.map((id, i) => [id, { id, i, ...DEFS[id][0] }]));
const built = new Map();
export function layout(id) {
  if (!built.has(id)) {
    const [meta, build] = DEFS[id];
    const L = new Layout(id, meta); build(L, L.rand);
    for (const s of Object.values(L.spots)) if (s.y === undefined) s.y = L.ground(s.x, s.z);
    built.set(id, L);
  }
  return built.get(id);
}
