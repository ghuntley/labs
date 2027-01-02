// Asset loading with content-hash stamps, sharing and progress.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { STAMPS } from './stamps.js';

const ROOT = new URL('../', import.meta.url);
export function url(path) { const p = path.replace(/^\.?\//, ''), u = new URL(p, ROOT); if (STAMPS[p]) u.search = '?v=' + STAMPS[p]; return u.href; }
const cache = new Map(), used = new Map(), trimmers = new Set(); let epoch = 0, loader;
const progress = { total: 0, done: 0 };
function track(key, make) {
  used.set(key, epoch); if (cache.has(key)) return cache.get(key);
  progress.total++; const p = make().finally(() => { progress.done++; }); p.catch(() => cache.delete(key)); cache.set(key, p); return p;
}
const get = path => fetch(url(path)).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r; });
export function disposeTree(root) { root?.traverse(n => { n.geometry?.dispose(); for (const m of [].concat(n.material || [])) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); }
export const assets = {
  url, progress,
  gltf: path => track('g:' + path, () => (loader ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)).loadAsync(url(path))),
  texture: (path, o = {}) => track(`t:${path}:${+!!o.srgb}${+!!o.repeat}`, () => new THREE.TextureLoader().loadAsync(url(path)).then(t => {
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flipY !== undefined) t.flipY = o.flipY; t.anisotropy = o.aniso ?? 4; return t; })),
  buffer: path => track('b:' + path, () => get(path).then(r => r.arrayBuffer())),
  json: path => track('j:' + path, () => get(path).then(r => r.json())),
  prefetch: path => fetch(url(path), { priority: 'low' }).catch(() => {}),
  release(prefix) { for (const k of [...cache.keys()]) if (k.includes(prefix)) cache.delete(k); },
  onTrim(fn) { trimmers.add(fn); return () => trimmers.delete(fn); },
  // Between chapters: drop what the last `keep` chapters did not use.
  trim(keep = 1) {
    epoch++; for (const f of trimmers) try { f(keep); } catch (e) { console.warn(e); }
    for (const [k, p] of cache) {
      if (epoch - (used.get(k) ?? 0) <= keep || /assets\/(gfx|fx|app|audio|play)\//.test(k)) continue;
      cache.delete(k); used.delete(k);
      if (k[0] === 'g') p.then(g => disposeTree(g.scene), () => {}); else if (k[0] === 't') p.then(t => t.dispose(), () => {});
    }
  },
};
