// Asset loading with cache stamps. Paths are relative to the game root: 'assets/fx/smoke.webp'.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { STAMPS } from './stamps.js';

const ROOT = new URL('../', import.meta.url);
export function url(path) { const p = path.replace(/^\.?\//, ''), u = new URL(p, ROOT); if (STAMPS[p]) u.search = '?v=' + STAMPS[p]; return u.href; }
const cache = new Map(), used = new Map(), trimmers = new Set(); let epoch = 0, loader;
const progress = { total: 0, done: 0, onchange: null };
function once(k, make) {
  used.set(k, epoch); if (cache.has(k)) return cache.get(k);
  progress.total++; progress.onchange?.();
  const p = make().finally(() => { progress.done++; progress.onchange?.(); }); p.catch(() => cache.delete(k)); cache.set(k, p); return p;
}
const get = p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(`${r.status} ${p}`); return r; });
export function disposeTree(o) { o?.traverse(n => { n.geometry?.dispose(); for (const m of [].concat(n.material || [])) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); } }); }

export const assets = {
  url, progress,
  gltf: p => once('g' + p, () => (loader ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)).loadAsync(url(p))),
  texture: (p, o = {}) => once(`t${p}|${o.srgb ? 1 : 0}${o.repeat ? 1 : 0}${o.flipY ?? ''}`, () => new THREE.TextureLoader().loadAsync(url(p)).then(t => {
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flipY !== undefined) t.flipY = o.flipY; t.anisotropy = o.aniso ?? 4; return t; })),
  buffer: p => once('b' + p, () => get(p).then(r => r.arrayBuffer())),
  json: p => once('j' + p, () => get(p).then(r => r.json())),
  text: p => once('s' + p, () => get(p).then(r => r.text())),
  onTrim(fn) { trimmers.add(fn); return () => trimmers.delete(fn); },
  // Between chapters: free GPU copies of act assets not used lately.
  trim(keep = 1) {
    epoch++; for (const f of trimmers) try { f(keep); } catch (e) { console.warn(e); }
    for (const [k, p] of cache) {
      if (epoch - (used.get(k) ?? 0) <= keep || !/assets\/(arrival|potion|ball)\//.test(k)) continue;
      if (k[0] === 'g') p.then(g => disposeTree(g.scene), () => {}); else if (k[0] === 't') p.then(t => t.dispose(), () => {});
    }
  },
};
