// Shared environment kit: props, held items, terrain, ground cover, decals, clutter and backdrops. See README.md.
import { SIZES } from './sizes.js';
import { MANIFEST } from './manifest.js';
import { createProps, split } from './props.js';
import { trimBundles } from './kit.js';
import { createTerrain, trimTerrain } from './terrain.js';
import { createGrass, GRASS_KINDS } from './grass.js';
import { createDecals, DECAL_KINDS, loadDecals } from './decals.js';
import { createBackdrop, BACKDROP_KINDS } from './backdrop.js';
import { createDressing } from './dress.js';
import { THEMES, parseList } from './themes.js';
import { PRESETS } from './layout.js';
import { ALIASES } from './extra.js';

// Common names that have no model of their own borrow a close one.
const resolve = kind => {
  if (typeof kind !== 'string') return [null];
  let [k, v] = split(kind);
  if (!MANIFEST[k] && !MANIFEST['h_' + k] && !MANIFEST['c_' + k] && ALIASES[k]) { const [k2, v2] = split(ALIASES[k]); k = k2; v ??= v2; }
  return [k, v];
};
const modelFor = (k, prefer) => {
  if (!k) return null;
  const order = prefer === 'held' ? ['h_' + k, k, 'c_' + k] : [k, 'h_' + k, 'c_' + k];
  return order.find(m => MANIFEST[m]) || null;
};

export async function createWorld(R) {
  const P = createProps(R);
  const terrains = new Set();
  const inScene = o => { while (o.parent) o = o.parent; return !!o.isScene; };
  const ctx = {
    terrainAt(x, z) { for (const t of terrains) { const b = t.userData.bounds; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && !t.userData.gone) return t; } return null; },
    groundAt(x, z) { const t = ctx.terrainAt(x, z); if (t) return t.userData.heightAt(x, z); const w = R.game?.world; if (w) return w.ground(x, w.bounds[4], z)?.y ?? 0; return R.def?.terrain?.(x, z) ?? R.def?.floor ?? 0; },
  };
  const makeTerrain = createTerrain(R), grass = createGrass(R, ctx), decals = createDecals(R, ctx), back = createBackdrop(R, P);
  let grassMade = 0;

  // Kinds registered by a story owner but asked for here (course obstacles) are built by their owner.
  function foreign(kind, o) {
    const f = R.game?.env?.models?.[kind]; if (typeof f !== 'function') return null;
    const g = new R.THREE.Group(); g.name = kind;
    const V = { THREE: R.THREE, R, scene: R.scene, camera: R.camera, get q() { return R.q; }, world: W, fx: R.fx, assets: R.assets, g: R.game, settings: R.settings };
    const p = Promise.resolve().then(f).then(make => make(V, { kind, size: o.size || [1, 1, 1], data: o.data || {}, ...o })).then(obj => {
      if (!obj) { g.add(P.fallback(kind, o)); return; }
      if (o.pickup) { const bb = new R.THREE.Box3().setFromObject(obj); if (!bb.isEmpty()) obj.position.sub(bb.getCenter(new R.THREE.Vector3())); }
      g.add(obj);
    }).catch(e => { console.warn('world:', kind, e?.message); g.add(P.fallback(kind, o)); });
    g.userData.ready = p; R.track?.(p);
    return g;
  }

  const W = {
    sizes: SIZES,
    // Loads the bundles behind these prop, held or theme ids. Pickups and held items always come along.
    async preload(kinds = []) {
      const want = new Set(['coin']);
      for (const id of [].concat(kinds || [])) {
        if (MANIFEST[id] || typeof id !== 'string') { if (MANIFEST[id]) want.add(id); continue; }
        const m = modelFor(resolve(id)[0]);
        if (m) want.add(m);
        else if (THEMES[id]) for (const e of [...parseList(THEMES[id].wall), ...parseList(THEMES[id].edge), ...parseList(THEMES[id].floor)]) if (MANIFEST[e.kind]) want.add(e.kind);
        else if (id === 'decals') loadDecals(R);
        else { const any = Object.keys(MANIFEST).find(k => MANIFEST[k].g === id); if (any) want.add(any); }
      }
      await P.need([...want]);
    },
    has: k => !!modelFor(resolve(k)[0]),
    variants: k => { const m = modelFor(resolve(k)[0]); return m ? MANIFEST[m].v.filter(Boolean) : []; },

    // A standalone object, origin at its base centre, front toward +Z.
    prop(kind, o) {
      o = o || {};
      const [k, v] = resolve(kind), m = modelFor(k, o.pickup ? 'held' : 'prop');
      if (!m) return foreign(kind, o) || P.fallback(kind, o);
      if (o.pickup) return P.build(m, o, v, 'pickup');
      if (m.startsWith('h_') || k === 'coin' || k === 'secret' || k === 'heart') return P.build(m, o, v, 'item');
      return P.build(m, o, v, 'prop');
    },
    // Many copies: list of [x, y, z, yaw, scale]. Returns one Group.
    scatter(kind, list, o = {}) {
      const [k, v] = resolve(kind), m = modelFor(k);
      if (!m) { const g = P.scatter(kind, [], o); for (const it of list || []) { if (!Array.isArray(it)) continue; const p = P.fallback(kind, o || {}); p.position.set(it[0], it[1] || 0, it[2] || 0); p.rotation.y = it[3] || 0; p.scale.setScalar(it[4] || 1); g.add(p); } return g; }
      return P.scatter(v !== undefined ? `${m}:${v}` : m, list, o || {});
    },
    // Many different static props merged into a few draw calls: [{ kind, pos | x, y, z, yaw, scale, variant, tint }]
    batch(items = [], o = {}) {
      return P.batch(items.map(it => { const [k, v] = resolve(it.kind); const [x, y, z] = it.pos || [it.x || 0, it.y || 0, it.z || 0]; return { ...it, kind: modelFor(k), variant: it.variant ?? v, x, y, z, s: it.s ?? it.scale ?? 1 }; }).filter(i => i.kind), o);
    },
    terrain(o = {}) { const t = makeTerrain(o); terrains.add(t); return t; },
    grass(o = {}) { grassMade++; return grass.grass(o); },
    decal: (kind, o) => decals.decal(kind, o),
    decals: list => decals.decals(list),
    clutter: o => D.clutter(o),
    backdrop: o => back.backdrop(o),
    // Held object: origin at the grip, +Z along its length.
    held(id, o) {
      if (!id) return null;
      const [k, v] = resolve(id), m = modelFor(k, 'held');
      if (!m) { const g = P.fallback(id, { pickup: true, ...(o || {}) }); g.scale.setScalar(0.5); return g; }
      return P.build(m, o || {}, v, m.startsWith('h_') ? 'held' : 'carry');
    },
    dress: (c, S) => D.dress(c, S),
    update(dt = 0, rdt, cam) {
      cam = cam || R.camera;
      P.update(dt, cam); grass.update(cam);
    },
    trim() { sweep(); trimBundles(1); trimTerrain(); },
    list: { props: Object.keys(MANIFEST).filter(k => !/^[hc]_/.test(k)), held: Object.keys(MANIFEST).filter(k => k.startsWith('h_')).map(k => k.slice(2)), clutter: Object.keys(MANIFEST).filter(k => k.startsWith('c_')).map(k => k.slice(2)), themes: Object.keys(THEMES), decals: DECAL_KINDS, grass: Object.keys(GRASS_KINDS), backdrops: BACKDROP_KINDS, terrain: Object.keys(PRESETS) },
  };
  const D = createDressing(R, P, { ...W, hasGrass: () => grassMade > 0 });

  function sweep() {
    P.clear(); grass.clear(); back.clear(); decals.clear(); grassMade = 0;
    for (const t of [...terrains]) if (!inScene(t)) { t.userData.dispose(); terrains.delete(t); }
  }
  R.onSet?.((phase) => {
    if (phase === 'clear') sweep();
    else if (phase === 'built') { P.update(0, R.camera); grass.update(R.camera, true); }
  });
  R.world = W;
  return W;
}
