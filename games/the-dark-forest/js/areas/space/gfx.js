// space: drawing hooks. See tests/the-dark-forest/tools/README.md.
import { MODELS } from './models.js';
import { hullMaterial, HULL } from './hull.js';
import { loadBattle, battle } from './battle.js';
import { loadSky, makeSky, galaxy, skyTurn } from './sky.js';
import { loadPlanets, planet } from './planet.js';
import { loadAir } from './air.js';
import { MIRROR } from '../../gfx/props.js';
import { isSpaceScene } from '../../gfx/space.js';

export const build = { planet };
export const models = {};
export const surfaces = {};
for (const k in MODELS) if (!k.startsWith('space_') && !/^(far|wreck|shard)/.test(k)) surfaces['space_' + k] = hullMaterial;
if (MODELS.wreck1) surfaces.space_wrecks = hullMaterial;
export const modes = {};
export const ground = {};
const USES = new Set(['ship', 'five', 'ark', 'escorts']);
const deep = env => env.sky === 'space' && !env.bodies && !env.noSky;
export async function fetch(v, g) { const L = g.m.L; await Promise.all([loadAir(), (isSpaceScene(g) || L.extras.some(e => USES.has(e.k))) && loadBattle(), (deep(L.env) || L.extras.some(e => e.tag === 'orbit' || e.tag === 'dissolve')) && loadSky(), loadPlanets(L)]); }
function sky(v, env) {
  if (v.deepSky) { v.deepSky.removeFromParent(); v.deepSky.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); v.deepSky = null; }
  if (deep(env) && galaxy()) v.deepSky = makeSky(v, env);
}
export function relit(v, env) { sky(v, env); }
export function setup(v, g) {
  v.deepSky = null; sky(v, v.sc.env);
  // what the droplet mirrors of the fleet
  if (galaxy()) { MIRROR.tStars.value = galaxy(); skyTurn(v.sc.env.seed ?? 0, MIRROR.uSkyM.value); }
  const war = g.m.L.lookName === 'battle', ranks = { title: [0.3, -0.25, 0.9], mantis: [0, 0.1, 1], shuttle: [0, 0.1, 1] }[g.mode === 'title' ? 'title' : g.o?.kind] || (g.o?.look === 'claw' ? [-0.5, 0.1, -0.85] : g.beat?.set === 'fleet' ? [0, 0.1, -1] : null);
  if (ranks) { const l = Math.hypot(...ranks); MIRROR.uRanks.value.set(ranks[0] / l, ranks[1] / l, ranks[2] / l, 1); } else MIRROR.uRanks.value.w = 0;
  MIRROR.uFire.value = war ? 0.6 : 0;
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
export function clear(v) { MIRROR.uRanks.value.w = 0; MIRROR.uFire.value = 0; v.battle = null; for (const c of HULL.uBC.value) c.set(0, 0, 0); HULL.uFill.value.w = 0; }
