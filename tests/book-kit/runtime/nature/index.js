// nature: terrain, vegetation, rocks, sky, water, planets. See README.md.
import * as THREE from '../three.js';
import { TUNING, tierFor } from './tuning.js';
import { dirOf, countTris } from './util.js';
import { createSky } from './sky.js';
import { createTerrain } from './terrain.js';
import { createAssets } from './assets.js';

export { dirOf };

export async function install(engine, options = {}) {
  if (engine.services.nature) return engine.services.nature;
  const live = new Set();
  let gfx = null, bridge = null;
  if (engine.backend === 'gl') { gfx = await import('./gl/index.js'); bridge = await gfx.createGfx(engine, options); }
  const assets = await createAssets(engine, options.base);
  const shared = { uWeatherN: { value: new THREE.Vector4(0, 0, 0, 1) } };
  const ctx = { engine, options, gfx, bridge, assets, shared, tier: tierFor(engine.q), live, sky: null, land: null, waters: [], scatters: [] };
  const norm = (d, k = 'preset') => (typeof d === 'string' ? { [k]: d } : { ...(d || {}) });
  ctx.handle = (desc, kind) => {
    const root = new THREE.Group(); root.name = 'nature-' + kind;
    const parent = desc.parent === undefined ? engine.scene : desc.parent;
    parent?.add(root);
    const h = {
      kind, root, desc,
      set(p) { Object.assign(h.desc, p); return h; },
      stats: () => countTris(root),
      dispose() { if (!live.has(h)) return; live.delete(h); engine.remove(h); h.onDispose?.(); root.removeFromParent(); },
    };
    engine.add(h); live.add(h); return h;
  };
  const sys = engine.add({ beforeRender() { bridge?.sync(); }, setTier(q) { ctx.tier = tierFor(q); } });
  const api = {
    tuning: TUNING, options, ctx,
    sky: d => createSky(ctx, norm(d)),
    terrain: d => createTerrain(ctx, norm(d, 'biome')),
    frame(dt) { engine.update(dt); for (const s of engine.systems) s.beforeRender?.(engine); },
    dispose() { for (const h of [...live]) h.dispose(); engine.remove(sys); bridge?.dispose(); delete engine.services.nature; },
  };
  engine.services.nature = api;
  return api;
}
