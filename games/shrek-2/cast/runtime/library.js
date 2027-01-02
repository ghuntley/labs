// Loads packs and textures, caches assembled looks, and hands out figures.
import * as THREE from '../../vendor/three.module.min.js';
import { readPack } from './pack.js';
import { castMaterial, setDetail, groomDepth } from './shade.js';
import { assemble, createFigure, freeGroup } from './figure.js';
import { extraMaterial } from './extras.js';

export function createLibrary(R, o = {}) {
  const base = o.base || 'assets/cast/', A = R.assets, level = R.q?.level ?? 3;
  const packs = new Map(), looks = new Map(), pending = new Set();
  let epoch = 0, common = null;
  const track = p => { pending.add(p); p.catch(() => {}).finally(() => pending.delete(p)); return p; };
  const tex = (f, srgb) => A.texture(base + f, { srgb, flipY: false, aniso: level >= 3 ? 8 : 4 });

  function loadCommon() {
    return (common ||= (async () => {
      try {
        const r = await fetch(A.url(base + 'detail.webp')); const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        setDetail(bmp); bmp.close?.();
      } catch (e) { console.warn('cast detail', e); }
      if (o.common) await o.common(lib, tex);
    })());
  }
  function loadPack(name) {
    let e = packs.get(name);
    if (!e) {
      e = { used: epoch };
      e.p = track((async () => {
        const [pack] = await Promise.all([A.buffer(base + name + '.glb').then(readPack), loadCommon()]);
        if (pack.tex) [pack.map, pack.surfMap, pack.maskMap] = await Promise.all([tex(pack.tex + '_c.webp', true), tex(pack.tex + '_s.webp', false), pack.mask ? tex(pack.tex + '_m.webp', false) : null]);
        if (pack.card) pack.cardMap = await tex(pack.card + '.webp', true);
        if (pack.crease && level > 0) pack.creaseMap = await tex(pack.tex + '_k.webp', false);
        if (Object.values(pack.parts).some(p => p.kind === 'groom')) lib.strands ||= await tex('strands.webp', false);
        for (const k in pack.parts) if (pack.parts[k].ex.tex) { const t = pack.parts[k].ex.tex; pack.parts[k].map = await tex(t + '.webp', true); }
        return (e.pack = pack);
      })());
      e.p.catch(err => { console.warn('cast pack ' + name, err); e.failed = true; });
      packs.set(name, e);
    }
    e.used = epoch; return e;
  }
  const split = s => { const i = s.indexOf('/'); return [s.slice(0, i), s.slice(i + 1)]; };

  const lib = {
    R, level, sockets: o.sockets, minLod: level === 0 ? 2 : level === 1 ? 1 : 0, lodBias: [1, 0.8, 1, 1.25, 1.6][level] ?? 1, tex, base,
    fringe: level >= 2, strands: null,
    groomDepth() { return groomDepth(lib.strands); },
    material(g, U, def, fur, fringe) {
      let m;
      if (g.kind === 'groom') m = castMaterial({ U, low: level === 0, side: THREE.DoubleSide, fringe, groom: { map: lib.strands, cut: lib.fringe ? 0.5 : 0.4, ...g.ex } });
      else if (g.kind === 'body' || g.kind === 'face') {
        const card = /cards$/.test(g.ex.group || '');
        m = castMaterial({ map: g.pack.map, surf: g.pack.surfMap, mask: g.pack.maskMap, U, low: level === 0, fur, card, side: g.ex.double || card ? THREE.DoubleSide : THREE.FrontSide, crease: g.pack.creaseMap && g.ex.crease && !fur ? { map: g.pack.creaseMap, k: g.ex.crease, rect: g.pack.crease } : null });
      } else m = extraMaterial(g, U, def, lib);
      return lib.hook ? lib.hook(m, g, def) : m;
    },
    hook: o.hook,
    // def.parts: ['pack/part', ...]
    load(key, def) {
      let L = looks.get(key);
      for (const s of def.parts) loadPack(split(s)[0]);
      if (L) { L.used = epoch; return L.p; }
      L = { used: epoch, groups: null, def };
      L.p = track(Promise.all(def.parts.map(s => { const [pk, pt] = split(s); return loadPack(pk).p.then(p => { if (!p.parts[pt]) throw new Error(`missing part ${s}`); return p.parts[pt]; }); }))
        .then(parts => (L.groups = assemble(def, parts))));
      L.p.catch(err => { L.failed = err; console.warn('cast look ' + key, err); });
      looks.set(key, L); return L.p;
    },
    create(key, def, opt) {
      const fig = createFigure(def, lib, opt); const p = lib.load(key, def), L = looks.get(key);
      if (L.groups) fig._build(L.groups); else p.then(g => fig._build(g), () => o.fallback?.(fig, def));
      L.live = (L.live || 0) + 1; const d = fig.dispose; fig.dispose = () => { if (!fig.dead) { fig.dead = true; L.live--; L.used = epoch; } d(); };
      return fig;
    },
    async ready() { while (pending.size) await Promise.allSettled([...pending]); },
    trim(keep = 1) {
      epoch++;
      for (const [k, L] of looks) if (!L.live && L.groups && epoch - L.used > keep) { for (const g of L.groups) freeGroup(g); looks.delete(k); }
      const need = new Set(); for (const L of looks.values()) for (const s of L.def.parts) need.add(split(s)[0]);
      // GPU copies only; three re-uploads if the texture is used again
      for (const [k, e] of packs) if (!need.has(k) && e.pack && epoch - e.used > keep) { e.pack.map?.dispose(); e.pack.surfMap?.dispose(); e.pack.maskMap?.dispose(); e.pack.creaseMap?.dispose(); }
    },
    stats() { const r = {}; for (const [k, L] of looks) if (L.groups) r[k] = { draws: L.groups.length, tris: [0, 1, 2].map(i => L.groups.reduce((s, g) => s + g.tris[i], 0)) }; return r; },
  };
  return lib;
}
