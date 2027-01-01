import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadCore, Core } from '../../games/freeflow/engine/js/core.js';
import { loadPack, compilePack, setup } from '../../games/freeflow/engine/js/content.js';
import { CTRL } from '../../games/freeflow/engine/js/consts.js';

const root = new URL('../../games/freeflow/', import.meta.url);
export const readJson = async u => JSON.parse(await readFile(fileURLToPath(u), 'utf8'));
export const module = await loadCore(await readFile(new URL('engine/freeflow.wasm', root)));
export const packUrl = id => new URL(`content/${id}/pack.json`, root).href;
export const dbz = compilePack(await loadPack(packUrl('dbz'), readJson));
export const newCore = () => new Core(module);

/** Run an encounter on autopilot. */
export function autoplay(c, id, o = {}) {
  const core = o.core ?? newCore();
  const g = setup(core, c, id, { ctrl: CTRL.auto, ...o });
  const counts = {}, stages = [];
  const limit = (o.limit ?? 600) * 60;
  for (let i = 0; i < limit && !core.world.outcome; i += 30) {
    core.step(30);
    for (const e of core.events()) { counts[e.type] = (counts[e.type] ?? 0) + 1; if (e.type === 'stage') stages.push([e.v, +core.world.time.toFixed(1)]); o.onEvent?.(e, core); }
    if (o.until?.(core)) break;
  }
  return { ...g, counts, stages, hero: core.fighters[g.heroes[0]], outcome: core.world.outcome, time: core.world.time };
}

export const starter = compilePack(await loadPack(packUrl('starter'), readJson));
export async function loadKit() {
  const { parsePack } = await import('../../games/freeflow/engine/js/assets.js');
  const { BodyKit } = await import('../../games/freeflow/engine/js/character.js');
  const { AnimLib } = await import('../../games/freeflow/engine/js/anim.js');
  const ld = async f => { const b = await readFile(new URL('engine/kit/' + f, root)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  return { body: new BodyKit(await ld('body.ffk')), anims: new AnimLib(await ld('anims.ffk')) };
}
