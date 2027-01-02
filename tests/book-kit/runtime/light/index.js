// Baked lighting and sets. Stub: the API is in place, loading arrives with the first drop.
import * as THREE from '../three.js';
import { makeSample, hemisphereSH, luminance } from '../core/lighting.js';
import { TUNING } from './tuning.js';
export { captureScene } from './capture.js';
import { captureScene } from './capture.js';

export async function install(engine, options = {}) {
  const api = {
    options, sets: [], active: null, shape: { ...TUNING.shape },
    sample(pos, out = makeSample()) {
      hemisphereSH(engine.env.sky, engine.env.ground, out.sh);
      out.keys = []; out.sun = 1; out.spec = 1; out.rim = null; out.sky = 1; out.level = luminance(out.sh[0], out.sh[1], out.sh[2]); out.dir = [0, 1, 0];
      return out;
    },
    attach(object) {
      const h = { sample: api.sample(new THREE.Vector3()), refresh() {}, detach() {} };
      return h;
    },
    detach() {},
    async preload() {},
    async loadSet(id, o = {}) { return handle(id, o); },
    async relight(id, root, o = {}) { return handle(id, { ...o, parent: null }); },
    async solve(root, o = {}) { return handle('solve', { ...o, parent: null }); },
    capture: (root, o) => captureScene(root, o),
    bind: m => m,
    uniforms: () => ({}),
    stats: () => ({ sets: api.sets.length }),
    dispose() { for (const s of [...api.sets]) s.dispose(); if (engine.services.light === api) delete engine.services.light; },
  };
  function handle(id, o) {
    const root = new THREE.Group(); root.name = String(id);
    if (o.parent !== null) (o.parent || engine.scene).add(root);
    const s = {
      id, variant: o.variant || 'default', variants: [o.variant || 'default'], root, bounds: new THREE.Box3(), marks: {}, lights: [], colliders: [], cameras: {}, portals: [], data: {}, exposure: 1,
      mark: () => null, object: () => null, show() {}, async setVariant(v) { s.variant = v; }, setIntensity() {}, setGroup() {},
      sample: api.sample, stats: () => ({}),
      dispose() { root.removeFromParent(); api.sets.splice(api.sets.indexOf(s), 1); api.active = api.sets.at(-1) || null; if (!api.active && engine.light === api) engine.light = null; },
    };
    api.sets.push(s); api.active = s; engine.light = api;
    return s;
  }
  engine.services.light = api;
  return api;
}
