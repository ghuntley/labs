// Asset loading with content-hash cache stamps, de-duplication and progress.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { STAMPS } from './stamps.js';

const ROOT = new URL('../', import.meta.url);
// path is relative to games/the-matrix/, e.g. 'assets/gfx/brick_c.webp'.
export function url(path) { const p = path.replace(/^\.?\//, ''); const u = new URL(p, ROOT); if (STAMPS[p]) u.search = '?v=' + STAMPS[p]; return u.href; }

const cache = new Map();
export const progress = { total: 0, done: 0, onchange: null };
const used = new Map(); let epoch = 0;
function track(key, make) {
  used.set(key, epoch);
  if (cache.has(key)) return cache.get(key);
  progress.total++; progress.onchange?.();
  const p = make().finally(() => { progress.done++; progress.onchange?.(); });
  p.catch(() => cache.delete(key));
  cache.set(key, p); return p;
}
const freeMat = m => { if (!m) return; for (const k in m) if (m[k]?.isTexture) m[k].dispose(); };
// Call between chapters, with no set loaded. Frees the GPU copies of set assets the last
// `keep` chapters did not touch. three.js uploads them again if they are drawn later.
const trimmers = new Set();
// onTrim(fn): fn(keep) runs between chapters so owners of their own caches can let go.
export function onTrim(fn) { trimmers.add(fn); return () => trimmers.delete(fn); }
export function trim(keep = 1) {
  epoch++;
  for (const f of trimmers) try { f(keep); } catch (e) { console.warn('trim', e); }
  for (const [k, p] of cache) {
    if (epoch - (used.get(k) ?? 0) <= keep || /assets\/(gfx|fx|cast|anim|combat|audio|app)\//.test(k)) continue;
    if (k[0] === 'g') p.then(g => g.scene?.traverse(n => { n.geometry?.dispose(); for (const m of [].concat(n.material || [])) freeMat(m); }), () => {});
    else if (k[0] === 't') p.then(t => t.dispose(), () => {});
  }
}
export function release(prefix) { for (const k of [...cache.keys()]) if (k.includes(prefix)) cache.delete(k); }

let gltf;
const loader = () => (gltf ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
export const assets = {
  url, release, trim, onTrim, progress,
  // Resolves to the shared gltf ({scene, animations, ...}). Clone before mutating.
  gltf: path => track('g:' + path, () => loader().loadAsync(url(path))),
  texture: (path, o = {}) => track(`t:${path}:${o.srgb ? 1 : 0}:${o.repeat ? 1 : 0}`, () => new THREE.TextureLoader().loadAsync(url(path)).then(t => {
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (o.flipY !== undefined) t.flipY = o.flipY;
    t.anisotropy = o.aniso ?? 4; return t;
  })),
  buffer: path => track('b:' + path, () => fetch(url(path)).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.arrayBuffer(); })),
  json: path => track('j:' + path, () => fetch(url(path)).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); })),
  // Warm the HTTP cache without decoding.
  prefetch: path => fetch(url(path), { priority: 'low' }).catch(() => {}),
};
