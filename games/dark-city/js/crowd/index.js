// Crowds drawn in numbers. See README.md and tests/dark-city/ACTS.md.
// `createCrowds(R, { cast, props, perform })` may return any of:
//   cap            most figures a staged crowd may hold (becomes cast.crowdCap)
//   crowd(n, o, plain)   a crowd for `k.crowd`; same shape as cast.crowd. `plain(n, o)` is cast's own. Return null to leave it to cast.
//   ranks(list, o) hundreds of Strangers: list [[x, y, z, yaw, far?]], o { glow, k, scene }.
//                  Returns at once { u: { value }, glow, show(on) } or null to keep the set's own figures.
//   load(info)     awaited before a set is built
//   update(dt, g, stage)
import * as THREE from '../vendor/three.js';
import { TUNE as T } from './tuning.js';
import { loadPack, loaded, dropPack } from './pack.js';
import { createRanks } from './ranks.js';

export { T as TUNE };

export async function createCrowds(R, deps = {}) {
  const level = R?.q?.level ?? 0;
  const off = /[?&]crowd=0/.test(globalThis.location?.search || '');
  if (!level || off || !R.renderer) return null;
  const live = new Set(), failed = new Set();
  let driven = false;
  const get = name => loadPack(name, T.texMax[level]).catch(e => { failed.add(name); console.warn(`crowd: ${name}: ${e?.message || e}`); return null; });

  const api = {
    live,
    // Readies what a set will need.
    async load(info = {}) {
      const o = info.opts || {};
      if (T.ranks.sets.includes(info.set || info.id) && !o.ruin && !o.arena) await get('ranks');
    },
    preload: (name = 'ranks') => get(name),

    ranks(list, o = {}) {
      if (!list?.length || failed.has('ranks') || o.off) return null;
      const S = o.scene;
      if (S && S.real === false) return null;
      const P = loaded('ranks');
      const adopt = r => {
        live.add(r); r.onDispose = () => live.delete(r);
        S?.end?.(() => r.dispose());
        // without a stage to drive it, the set's own clock does
        if (!S?.stage) S?.on?.(dt => { if (!driven) r.update(dt); });
        return r;
      };
      if (P) return adopt(createRanks(R, P, list, o));
      // not here yet: answer now and fill in on arrival
      const h = { u: { value: 0 }, glow: { value: new THREE.Color(o.glow ?? 0x58e6e0).multiplyScalar(o.k ?? 0.5) }, on: true, dead: false, inner: null,
        show(on) { h.on = !!on; h.inner?.show(on); }, dispose() { h.dead = true; h.inner?.dispose(); } };
      S?.end?.(() => h.dispose());
      h.ready = get('ranks').then(p => {
        if (!p || h.dead) return null;
        const r = h.inner = adopt(createRanks(R, p, list, { ...o, scene: S && { root: S.root, motion: S.motion, stage: S.stage, on: S.on?.bind(S) } }));
        r.u = h.u; r.glow.value = h.glow.value; r.show(h.on); h.root = r.root; h.swarm = r.swarm;
        return r;
      });
      S?.wait?.(h.ready);
      return h;
    },

    update(dt, g, stage) {
      driven = true;
      for (const c of live) c.update(dt, R.camera, g, stage);
    },
    stats: () => [...live].map(c => c.stats),
    dispose() { for (const c of [...live]) c.dispose(); dropPack('ranks'); },
  };
  return api;
}
