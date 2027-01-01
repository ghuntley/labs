// Cached asset loading.
import { loadModel, loadTex, inflate, assetUrl } from './assets.js';
import { loadCube } from './sky.js';

const cache = new Map();
let aniso = 4;
export const setAniso = a => { aniso = a; };
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

export const model = n => once('m:' + n, () => loadModel(n));
export const tex = (n, o = {}) => once('t:' + n, () => loadTex(n, { aniso, ...o }));
export const tiled = (n, srgb = false) => tex(n, { srgb, repeat: true });
export const cube = n => once('c:' + n, () => loadCube(n));
export const raw = n => once('r:' + n, async () => { const r = await fetch(assetUrl(n)); if (!r.ok) throw new Error('missing ' + n); return inflate(await r.arrayBuffer()); });

export async function all(spec) {
  const keys = Object.keys(spec), vals = await Promise.all(keys.map(k => spec[k]));
  return Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
}
export const ship = n => all({ model: model(n), a: tex(n + '_a.webp', { srgb: true }), m: tex(n + '_m.webp'), n: tex(n + '_n.webp') });
