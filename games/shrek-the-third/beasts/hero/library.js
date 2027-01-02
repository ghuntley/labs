// Loads the baked hero packs and their textures, caches assembled looks and frees them between chapters.
import * as THREE from '../../vendor/three.module.min.js';
import { readPack } from './pack.js';
import { castMaterial, setDetail } from './shade.js';
import { assemble } from './figure.js';
import { extraMaterial } from './extras.js';
import { TUNE } from './tuning.js';

const split = s => { const i = s.indexOf('/'); return [s.slice(0, i), s.slice(i + 1)]; };

export function createLibrary(R, o = {}) {
  const A = R.assets, level = R.q?.detail ?? 3, common = o.common || 'assets/beasts/';
  const packs = new Map(), looks = new Map(), pending = new Set();
  let epoch = 0, shared = null;
  const track = p => { pending.add(p); p.catch(() => {}).finally(() => pending.delete(p)); return p; };
  const tex = (path, srgb) => A.texture(path, { srgb, flipY: false, aniso: level >= 3 ? 8 : level >= 1 ? 4 : 1 }).then(t => {
    if (t.flipY) { t.flipY = false; t.needsUpdate = true; }
    return t;
  });

  function loadCommon() {
    return (shared ||= (async () => {
      if (typeof createImageBitmap === 'undefined') return;
      try {
        const buf = await A.buffer(common + 'detail.webp');
        const bmp = await createImageBitmap(new Blob([buf], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        setDetail(bmp); bmp.close?.();
      } catch (e) { console.warn('hero detail', e); shared = null; }
    })());
  }
  function loadPack(base, name) {
    const key = base + name; let e = packs.get(key);
    if (!e) {
      e = { used: epoch, key };
      e.p = track((async () => {
        const [pack] = await Promise.all([A.buffer(key + '.glb').then(readPack), loadCommon()]);
        if (pack.tex) [pack.map, pack.surfMap, pack.maskMap] = await Promise.all([tex(base + pack.tex + '_c.webp', true), tex(base + pack.tex + '_s.webp', false), pack.mask ? tex(base + pack.tex + '_m.webp', false) : null]);
        return (e.pack = pack);
      })());
      e.p.catch(() => { if (packs.get(key) === e) packs.delete(key); });
      packs.set(key, e);
    }
    e.used = epoch; return e;
  }

  const lib = {
    R, level, minLod: TUNE.minLod[level] ?? 0,
    material(g, U, def, fur) {
      if (g.kind === 'body' || g.kind === 'face') {
        const card = /cards$/.test(g.ex.group || '');
        return castMaterial({ R, map: g.pack.map, surf: g.pack.surfMap, mask: g.pack.maskMap, U, low: level === 0, fur, card, side: g.ex.double || card ? THREE.DoubleSide : THREE.FrontSide });
      }
      return extraMaterial(g, U, def, lib);
    },
    // def.parts: ['pack/part', ...]
    load(key, def) {
      let L = looks.get(key);
      for (const s of def.parts) loadPack(def.base, split(s)[0]);
      if (L) { L.used = epoch; return L; }
      L = { used: epoch, groups: null, def, live: 0 };
      L.p = track(Promise.all(def.parts.map(s => { const [pk, pt] = split(s); return loadPack(def.base, pk).p.then(p => { if (!p.parts[pt]) throw new Error(`missing part ${s}`); return p.parts[pt]; }); }))
        .then(parts => (L.groups = assemble(def, parts))));
      L.p.catch(err => { L.failed = err; console.warn('hero look ' + key, err); if (looks.get(key) === L) looks.delete(key); });
      looks.set(key, L); return L;
    },
    async ready() { while (pending.size) await Promise.allSettled([...pending]); },
    // Between chapters: free what the last `keep` chapters did not use.
    trim(keep = 1) {
      epoch++;
      for (const [k, L] of looks) if (L.live <= 0 && L.groups && epoch - L.used > keep) { for (const g of L.groups) g.geo.dispose(); looks.delete(k); }
      const need = new Set(); for (const L of looks.values()) for (const s of L.def.parts) need.add(L.def.base + split(s)[0]);
      for (const [k, e] of packs) {
        if (need.has(k)) { e.used = epoch; continue; }
        if (e.pack && epoch - e.used > keep) { e.pack.map?.dispose(); e.pack.surfMap?.dispose(); e.pack.maskMap?.dispose(); packs.delete(k); if (A.release) for (const x of ['.glb', '_c.webp', '_s.webp', '_m.webp']) A.release(k + x); }
      }
    },
    touch(L) { L.used = epoch; },
    get size() { return looks.size; },
    stats() { const r = {}; for (const [k, L] of looks) if (L.groups) r[k] = { draws: L.groups.length, tris: [0, 1, 2].map(i => L.groups.reduce((s, g) => s + g.tris[i], 0)) }; return r; },
  };
  return lib;
}
