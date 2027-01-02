// Loads the baked hero packs and their textures, caches assembled looks and frees them between chapters.
import * as THREE from '../../vendor/three.module.min.js';
import { readPack } from './pack.js';
import { castMaterial, setDetail } from './shade.js';
import { assemble } from './figure.js';
import { extraMaterial } from './extras.js';
import { TUNE } from './tuning.js';
import { tickCover } from './strands.js';
import { growFibres } from './fibres.js';

const split = s => { const i = s.indexOf('/'); return [s.slice(0, i), s.slice(i + 1)]; };

export function createLibrary(R, o = {}) {
  const A = R.assets, level = R.q?.detail ?? 3, common = o.common || 'assets/beasts/';
  const packs = new Map(), looks = new Map(), pending = new Set();
  let epoch = 0, shared = null;
  const track = p => { pending.add(p); p.catch(() => {}).finally(() => pending.delete(p)); return p; };
  const cap = TUNE.texCap[level] || 1024;
  const tex = (path, srgb, repeat) => A.texture(path, { srgb, flipY: false, repeat: !!repeat, aniso: level >= 3 ? 8 : level >= 1 ? 4 : 1 }).then(t => {
    if (!t) return t;
    if (t.flipY) { t.flipY = false; t.needsUpdate = true; }
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    // close-up maps are for desktop; smaller devices keep a reduced copy
    const im = t.image;
    if (im && im.width > cap && typeof document !== 'undefined') {
      const c = document.createElement('canvas'); c.width = cap; c.height = Math.round(im.height * cap / im.width);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      t.image = c; t.needsUpdate = true;
    }
    return t;
  });
  const common2 = {};
  const sharedTex = (name, repeat) => (common2[name] ||= tex(common + name + '.webp', false, repeat).catch(e => { console.warn('hero ' + name, e); return null; }));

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
        const more = [];
        if (pack.skin && level > 0) more.push(sharedTex('micro', true).then(t => (pack.micro = t)));
        if (Object.values(pack.parts).some(p => p.ex.strand)) more.push(sharedTex('strands').then(t => (pack.strands = t)));
        if (pack.tex) [pack.map, pack.surfMap, pack.maskMap, pack.wrinkleMap] = await Promise.all([tex(base + pack.tex + '_c.webp', true), tex(base + pack.tex + '_s.webp', false), pack.mask ? tex(base + pack.tex + '_m.webp', false) : null, pack.wrinkle && level >= 2 ? tex(base + pack.tex + '_w.webp', false) : null]);
        await Promise.all(more);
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
      if (g.fibres) {
        const H = { ...TUNE.hair, ...(g.ex.hair || {}) };
        const m = castMaterial({ R, U, strand: { map: g.pack.strands, fibre: g.ex.width, p: [H.gloss, H.shift, H.wrap, H.shadow] } });
        m.onBeforeRender = r => {
          const f = r.info.render.frame; if (f !== lib.frame) { lib.frame = f; tickCover(R); }
          const t = r.getRenderTarget(); m.userData.cast.uFibre.value.y = t ? t.height : r.domElement.height;
        };
        return m;
      }
      if (g.ex.strand) {
        const soft = !!g.ex.soft, H = { ...(soft && !g.ex.hair ? TUNE.brow : TUNE.hair), ...(g.ex.hair || {}) };
        const m = castMaterial({ R, U, low: level === 0, strand: { map: g.pack.strands, soft, p: [H.gloss, H.shift, H.wrap, H.shadow] } });
        if (!soft) m.onBeforeRender = r => { const f = r.info.render.frame; if (f !== lib.frame) { lib.frame = f; tickCover(R); } };
        return m;
      }
      if (g.kind === 'body' || g.kind === 'face') {
        const card = /cards$/.test(g.ex.group || '');
        let skin = null;
        if (g.pack.skin && !card && !fur) { const K = { ...TUNE.skin, ...(def.skin || {}) }; skin = { micro: g.pack.micro, p: [K.scatter, K.spec, K.relief, K.tiles] }; }
        return castMaterial({ R, map: g.pack.map, surf: g.pack.surfMap, mask: g.pack.maskMap, U, low: level === 0, fur, card, skin, side: g.ex.double || card ? THREE.DoubleSide : THREE.FrontSide });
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
        .then(parts => {
          const out = assemble(def, parts.filter(p => !p.ex.guides)), n = TUNE.fibres.count[level] || 0;
          if (n) for (const p of parts) if (p.ex.guides) out.push(growFibres(def, p, n));
          return (L.groups = out);
        }));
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
        if (e.pack && epoch - e.used > keep) { e.pack.map?.dispose(); e.pack.surfMap?.dispose(); e.pack.maskMap?.dispose(); e.pack.wrinkleMap?.dispose(); packs.delete(k); if (A.release) for (const x of ['.glb', '_c.webp', '_s.webp', '_m.webp', '_w.webp']) A.release(k + x); }
      }
    },
    touch(L) { L.used = epoch; },
    get size() { return looks.size; },
    stats() { const r = {}; for (const [k, L] of looks) if (L.groups) r[k] = { draws: L.groups.filter(g => !g.fibres).length, tris: [0, 1, 2].map(i => L.groups.reduce((s, g) => s + g.tris[i], 0)) }; return r; },
  };
  return lib;
}
