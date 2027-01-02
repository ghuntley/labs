// Loads the character kit and wardrobe and makes figures from the roster.
import { loadKit } from './kit.js';
import { Figure } from './figure.js';
import { Textures, headLayers, poreLayer, skinMaps, skinLead } from './textures.js';
import { resolve, ROSTER } from './roster.js';
import { Wardrobe } from './wardrobe.js';
import { TUNING } from './tuning.js';

export { TUNING, ROSTER };

/** R: { assets: { url(path), buffer(path) }, q: { detail, shadows, aniso, cloth } } */
export async function createCast(R) {
  const assets = R.assets, q = R.q || {}, detail = q.detail ?? 3;
  const tex = new Textures(assets, { ...q, detail }, R.renderer);
  const [kitBuf, wearBuf] = await Promise.all([assets.buffer('assets/cast/kit.bin'), assets.buffer('assets/cast/wear.bin')]);
  const K = await loadKit(kitBuf);
  const W = await Wardrobe.load(wearBuf, K, tex, detail, q);
  const C = {
    R, K, tex, W, detail, q, assets, live: { n: 0 },
    assemble: (rec, body, head, FP, k, from) => W.assemble(rec, body, head, FP, k, from),
    dress: (fig, rec) => W.dress(fig, rec),
    release: a => W.release(a),
  };
  headLayers(tex, detail); poreLayer(tex, detail);
  if (detail >= 3) tex.get('skin/eye.hi.webp');
  for (const p of ['skin/eye.webp', 'skin/body.webp', 'skin/body_n.webp', 'skin/mouth.webp', 'skin/lash.webp']) tex.get(p);
  return {
    K, W, ctx: C,
    has: id => !!ROSTER[id],
    async preload(id) {
      const r = resolve(id);
      W.warm(r); for (const p of skinMaps(r, K, detail)) tex.get(p, skinLead(r));
      await tex.ready();
      return r;
    },
    touch(id) { const r = resolve(id); W.warm(r); for (const p of skinMaps(r, K, detail)) tex.get(p, skinLead(r)); },
    ready: () => tex.ready(),
    // Between scenes: release characters and textures nobody is using.
    trim(safe = []) { const roomy = detail >= 3; W.trim(roomy ? 8 : 2, new Set(safe)); tex.trim(roomy ? 1 : 0); },
    create(id, o = {}) { return new Figure(C, resolve(id), o); },
    dispose() { W.dispose(); tex.dispose(); },
  };
}
