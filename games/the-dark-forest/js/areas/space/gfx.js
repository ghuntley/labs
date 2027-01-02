// space: drawing hooks. See tests/the-dark-forest/tools/README.md.
import { MODELS } from './models.js';
import { hullMaterial, HULL } from './hull.js';
import { loadBattle, battle } from './battle.js';
import { isSpaceScene } from '../../gfx/space.js';

export const build = {};
export const models = {};
export const surfaces = {};
for (const k in MODELS) if (!k.startsWith('space_') && !/^(far|wreck|shard)/.test(k)) surfaces['space_' + k] = hullMaterial;
if (MODELS.wreck1) surfaces.space_wrecks = hullMaterial;
export const modes = {};
export const ground = {};
const USES = new Set(['ship', 'five', 'ark', 'escorts']);
export async function fetch(v, g) { if (isSpaceScene(g) || g.m.L.extras.some(e => USES.has(e.k))) await loadBattle(); }
export function setup(v, g) {
  if (g.m.L.extras.some(e => USES.has(e.k))) battle(v);
  const p = g.m.L.extras.find(e => e.k === 'planet' && !e.tag);
  HULL.uFill.value.w = 0;
  if (p && g.m.L.space) {
    const d = Math.hypot(p.x, p.y, p.z), k = Math.min(1, (p.r / d) * 2.2);
    HULL.uFill.value.set(p.x / d, p.y / d, p.z / d, k * 0.5);
    HULL.uFillC.value.set(p.tex === 'jupiter' ? 0xd8a878 : p.tex === 'neptune' ? 0x5070d0 : 0x6090e0);
  }
}
export function frame(v, dt) { if (v.battle?.root.parent === v.root) v.battle.update(dt); }
export function clear(v) { v.battle = null; for (const c of HULL.uBC.value) c.set(0, 0, 0); HULL.uFill.value.w = 0; }
