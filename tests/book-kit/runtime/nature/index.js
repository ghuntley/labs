// nature: terrain, vegetation, rocks, sky, water, weather and planets. See README.md.
import * as THREE from '../three.js';
import { makeSample, hemisphereSH } from '../core/lighting.js';
import { TUNING, tierFor } from './tuning.js';
import { dirOf, countTris, clamp } from './util.js';
import { createSky } from './sky.js';
import { createTerrain } from './terrain.js';
import { createScatter } from './scatter.js';
import { createWater, WATER } from './water.js';
import { createPlanet, createAsteroids, PLANETS } from './planet.js';
import { createAssets } from './assets.js';
import { createModels } from './models.js';
import { createWeather } from './weather.js';
import { exportBake } from './bake.js';
import { SKIES } from './skymodel.js';
import { BIOMES } from './biomes.js';
import { RELIEF } from './heightfield.js';

export { dirOf };
export const CATALOG = { biome: Object.keys(BIOMES), sky: Object.keys(SKIES), shape: Object.keys(RELIEF), water: Object.keys(WATER), planet: Object.keys(PLANETS) };

export async function install(engine, options = {}) {
  if (engine.services.nature) return engine.services.nature;
  const live = new Set();
  let gfx = null, bridge = null;
  if (engine.backend === 'gl' && engine.renderer) { gfx = await import('./gl/index.js'); bridge = gfx.createGfx(engine); if (!bridge) gfx = null; }
  const assets = await createAssets(engine, options.base);
  const shared = {
    uWeatherN: { value: new THREE.Vector4(0, 0, 0, 1) }, uWindN: { value: new THREE.Vector4(1, 0, 2, 0) }, uEye: { value: new THREE.Vector3() }, uSeaN: { value: -1e5 },
    uPush: { value: Array.from({ length: TUNING.maxPushers }, () => new THREE.Vector4()) },
  };
  const ctx = { engine, options, gfx, bridge, assets, shared, tier: tierFor(engine.q), live, sky: null, land: null, waters: [], scatters: [], texBytes: 0 };
  ctx.models = createModels(ctx);
  const weather = createWeather(ctx);
  let pushers = [], windT = 0;

  const norm = (d, k = 'preset') => (typeof d === 'string' ? { [k]: d } : { ...(d || {}) });
  ctx.handle = (desc, kind) => {
    const root = new THREE.Group(); root.name = 'nature-' + kind; root.userData.nature = kind;
    const parent = desc.parent === undefined ? engine.scene : desc.parent;
    parent?.add(root);
    const h = {
      kind, root, desc,
      set(p) { Object.assign(h.desc, p); return h; },
      stats: () => countTris(root),
      dispose() { if (!live.has(h)) return; live.delete(h); engine.remove(h); h.onDispose?.(); root.removeFromParent(); root.clear(); },
    };
    engine.add(h); live.add(h); return h;
  };

  const tmp = new THREE.Vector3();
  const sys = {
    update(dt) {
      weather.update(dt);
      const w = engine.env.wind, sp = Math.hypot(w.x, w.z), m = engine.comfort?.motion ?? 1;
      windT += dt * (0.6 + Math.min(sp, 12) * 0.12);
      if (sp > 1e-4) shared.uWindN.value.set(w.x / sp, w.z / sp, sp * (options.windScale ?? 1) * (0.25 + 0.75 * m), windT); else shared.uWindN.value.z = 0;
    },
    beforeRender() {
      engine.camera.getWorldPosition(shared.uEye.value);
      for (let i = 0; i < TUNING.maxPushers; i++) {
        const p = pushers[i], u = shared.uPush.value[i];
        if (!p) { u.w = 0; continue; }
        const src = p.isObject3D ? p : p.object || p.position || p;
        if (src.isObject3D) src.getWorldPosition(tmp); else if (src.isVector3) tmp.copy(src); else if (Array.isArray(src)) tmp.fromArray(src); else tmp.set(src.x, src.y, src.z);
        u.set(tmp.x, tmp.y, tmp.z, p.radiusM ?? 0.6);
      }
    },
    setTier(q) { ctx.tier = tierFor(q); },
  };
  engine.add(sys);
  if (options.wind !== undefined) { const w = options.wind; if (typeof w === 'number') engine.env.wind.set(w, 0, w * 0.3); else engine.env.wind.fromArray(w); }

  const M = {};
  const api = {
    tuning: TUNING, options, ctx,
    async load(ids) {
      const jobs = [];
      for (const id of [].concat(ids || [])) {
        const b = BIOMES[id];
        if (b) { for (const l of [...(b.trees || []), ...(b.small || [])]) for (const k of Object.keys(l.ids || {})) { const r = ctx.models.resolve(k, id); if (assets.has(r)) jobs.push(assets.pack(assets.info(r).file)); } }
        else if (assets.info(id)?.file) jobs.push(assets.pack(assets.info(id).file));
      }
      await Promise.all(jobs);
    },
    list: k => (CATALOG[k] ? [...CATALOG[k]] : assets.list(k === 'hdri' ? 'sky' : k)),
    info(id) {
      if (assets.info(id)) return assets.info(id);
      for (const k in CATALOG) if (CATALOG[k].includes(id)) return { id, kind: k, ...(k === 'biome' ? { cover: BIOMES[id].cover, shape: BIOMES[id].shape } : {}) };
      return null;
    },
    sky: d => createSky(ctx, norm(d)),
    terrain: d => createTerrain(ctx, norm(d, 'biome')),
    scatter: d => { const o = norm(d, 'biome'); if (!o.terrain && !o.height && ctx.land) o.terrain = ctx.land; return createScatter(ctx, o); },
    water: d => createWater(ctx, norm(d, 'kind')),
    planet: d => createPlanet(ctx, norm(d)),
    asteroids: d => createAsteroids(ctx, norm(d)),
    // One plant or rock. With y left out it sits on the terrain.
    async place(id, o = {}) {
      const p = o.position?.toArray ? o.position.toArray() : o.position || [0, undefined, 0];
      const land = o.terrain || ctx.land, onLand = land && p[1] == null;
      return createScatter(ctx, {
        replace: true, grass: false, canopy: false, impostors: o.impostors ?? false, season: o.season, state: o.state, biome: o.biome || land?.biome, parent: o.parent,
        terrain: land || undefined, height: land ? undefined : () => p[1] || 0, moss: o.moss ?? 0,
        instances: [{ id, x: p[0], y: onLand ? undefined : p[1] || 0, z: p[2], yawDeg: o.yawDeg ?? 0, scale: o.scale ?? 1, variant: o.variant ?? 0, tint: o.tint || [1, 1, 1] }],
      });
    },
    weather: (kind, k, o) => weather.set(kind, k, o),
    get weatherState() { return weather.state; },
    pushers(list) { pushers = (list || []).slice(0, TUNING.maxPushers); },
    sample(pos, out = makeSample()) {
      const e = engine.env, s = ctx.sky?.state;
      if (s?.sh) out.sh.set(s.sh); else hemisphereSH(e.sky, e.ground, out.sh);
      out.keys = []; out.sun = 1; out.spec = 1; out.rim = null;
      const L = ctx.land;
      if (L) {
        L.masksAt(pos.x, pos.z, M);
        const can = M.canopy * (1 - clamp((pos.y - L.heightAt(pos.x, pos.z) - 8) / 10));
        out.sun = L.sunVisibility(pos.x, pos.y, pos.z) * (1 - 0.75 * can) * (ctx.sky ? ctx.sky.cloudShadowAt(pos.x, pos.z) : 1);
        const occ = (0.5 + 0.5 * M.ao) * (1 - 0.55 * can);
        for (let i = 0; i < 12; i++) out.sh[i] *= occ * (i % 3 === 1 ? 1 : 1 - 0.15 * can);
        out.spec = occ;
      }
      return out;
    },
    groundAt(x, z) {
      const L = ctx.land, y = L ? L.heightAt(x, z) : -Infinity; let w = null;
      for (const W of ctx.waters) if (W.contains(x, z)) { const wy = W.heightAt(x, z); if (wy > y) { w = wy; break; } }
      if (!L) return w === null ? null : { y: w, normal: new THREE.Vector3(0, 1, 0), surface: 'water', water: w };
      return { y, normal: L.normalAt(x, z), surface: w !== null && w - y > 0.3 ? 'water' : L.surfaceAt(x, z), water: w };
    },
    exportBake: o => exportBake(ctx, o),
    // For embedded hosts that render by themselves.
    frame(dt) { engine.update(dt); for (const s of engine.systems) s.beforeRender?.(engine); },
    stats() {
      const t = { tris: 0, calls: 0, texMB: ctx.texBytes / 1e6 };
      for (const h of live) { const s = h.stats(); t.tris += s.tris; t.calls += s.calls; t.texMB += s.texMB || 0; t[h.kind] = s; }
      t.texMB = +t.texMB.toFixed(1); return t;
    },
    trim() { assets.trim(); },
    dispose() {
      for (const h of [...live]) h.dispose();
      engine.remove(sys); assets.dispose(); ctx.models.clear(); bridge?.dispose();
      if (engine.light === provider) engine.light = null;
      delete engine.services.nature;
    },
  };
  const provider = { sample: (p, o) => api.sample(p, o) };
  if (options.provideLight && !engine.light) engine.light = provider;
  gfx?.registerFamilies?.(ctx);
  engine.services.nature = api;
  return api;
}
