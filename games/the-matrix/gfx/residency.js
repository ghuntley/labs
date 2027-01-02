// Memory bookkeeping: which resources recent chapters used, and what may be let go.

// Folders other systems own and keep for the whole session.
const SHARED = /(^|\/)assets\/(gfx|fx|cast|anim|combat|audio|app)\//;
export const evictable = path => typeof path === 'string' && path.length > 4 && !SHARED.test(path);

// Drop one exact entry from the shared asset cache. `release` matches substrings.
export function forget(assets, kind, path) {
  if (!assets?.release || !path) return false;
  assets.release(kind === 't' ? `t:${path}:` : `${kind}:${path}`);
  return true;
}

export const texBytes = (w, h, mips = true) => Math.round((w || 0) * (h || 0) * 4 * (mips ? 4 / 3 : 1));

// Choose what to evict. items: [{used, bytes, pinned, order}]. Stale items (unused for more than
// `keep` epochs) go first, then the least recently used until the rest fits `budget`.
export function pickVictims(items, { epoch, keep, budget = Infinity }) {
  const out = [], rest = [];
  let total = 0;
  for (const it of items) {
    if (!it.pinned && epoch - it.used > keep) out.push(it);
    else { total += it.bytes || 0; if (!it.pinned) rest.push(it); }
  }
  if (total > budget) {
    rest.sort((a, b) => a.used - b.used || (a.order || 0) - (b.order || 0));
    for (const it of rest) { if (total <= budget) break; out.push(it); total -= it.bytes || 0; }
  }
  return out;
}

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'bumpMap', 'displacementMap', 'specularMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap'];

export function eachTexture(m, fn) {
  if (!m) return;
  for (const k of MAPS) { const t = m[k]; if (t && t.isTexture) fn(t, k); }
  const U = m.uniforms;
  if (U) for (const k in U) { const t = U[k]?.value; if (t && t.isTexture) fn(t, k); }
}

export function eachMaterial(root, fn) {
  root?.traverse?.(n => {
    const m = n.material; if (!m) return;
    if (Array.isArray(m)) { for (const x of m) if (x) fn(x, n); } else fn(m, n);
  });
}

// True when three.js can rebuild the GPU copy from what the texture still holds.
export function reloadable(t) {
  if (!t?.isTexture || t.isRenderTargetTexture || t.isDepthTexture || t.isVideoTexture || t.isExternalTexture || t.isFramebufferTexture || t.isCubeTexture || t.isCompressedTexture || t.isCompressedArrayTexture) return false;
  if (t.mapping === 306 || t.userData?.keepGpu) return false; // 306: CubeUVReflectionMapping
  if (t.mipmaps?.length) return false;
  const i = t.image; if (!i || Array.isArray(i)) return false;
  if ('data' in i) return !!i.data && i.data.length > 0;
  return (i.width || 0) > 0 && (i.height || 0) > 0 && i.complete !== false;
}

// Everything a subtree uses.
export function collect(root, out = { mats: new Set(), texs: new Set(), geos: new Set() }) {
  root?.traverse?.(n => {
    if (n.geometry) out.geos.add(n.geometry);
    const m = n.material; if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) if (x && !out.mats.has(x)) { out.mats.add(x); eachTexture(x, t => out.texs.add(t)); }
  });
  return out;
}

// Remembers textures that finished sets brought along, so their GPU copies can go once stale.
export class SetTextures {
  constructor(skip = () => false) { this.seen = new Map(); this.skip = skip; }
  note(root, epoch) {
    const done = new Set();
    root?.traverse?.(n => {
      if (n.isSkinnedMesh || n.userData?.keepGpu || n.userData?.fx === true) return;
      const m = n.material; if (!m) return;
      for (const x of Array.isArray(m) ? m : [m]) {
        if (!x || done.has(x)) continue; done.add(x);
        if (x.userData?.keepGpu || x.userData?.fx) continue;
        eachTexture(x, t => { if (!this.skip(t) && reloadable(t)) this.seen.set(t, epoch); });
      }
    });
  }
  trim(epoch, keep, live) {
    let n = 0;
    for (const [t, used] of this.seen) {
      if (live?.has(t)) { this.seen.set(t, epoch); continue; }
      if (epoch - used <= keep) continue;
      this.seen.delete(t);
      if (reloadable(t)) { t.dispose(); n++; }
    }
    return n;
  }
}
