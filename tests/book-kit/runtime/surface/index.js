// The surface module: PBR library, relief, ageing. See README.md.
import * as THREE from '../three.js';
import { registerMaterial, hasMaterial } from '../core/engine.js';
import { CATALOG } from './catalog.js';
import { SPECIAL } from './kinds.js';
import { find, standin } from './find.js';
import { resolveParams, STRUCTURAL, rgb } from './params.js';
import { TIERS, TUNE } from './tuning.js';
import { prepareGeometry, boxUv } from './geometry.js';

const ALL = { ...CATALOG, ...SPECIAL };

export async function install(engine, options = {}) {
  if (engine.services.surface) return engine.services.surface;
  let base = options.base || 'surface/';
  if (!base.endsWith('/')) base += '/';
  const A = engine.assets;
  let man = { items: {}, shared: [], alias: {} };
  try { man = { ...man, ...(await A.pack(base + 'manifest.bin')).meta }; } catch (e) { console.warn(`surface: no manifest at ${base}; materials will be flat colours`); }
  for (const [id, s] of Object.entries(man.items)) s.id = id;

  const ctx = {
    engine, options, base, items: man.items, T: TIERS[engine.q.name] || TIERS.high,
    tex: new Map(), shared: {}, recs: new Set(), bytes: 0, prepMs: 0, prepared: 0,
    g: { wear: 1, dirt: 1, dust: 1, streak: 1, imperfect: 1, wet: 0, snow: 0, moss: 0, rain: 0, relief: 1, macro: 1, emissive: 1, groundY: null,
         dustColor: TUNE.dustColor, dirtColor: TUNE.dirtColor, debug: 0 },
  };
  const backend = engine.backend === 'gl' ? (await import('./gl/index.js')).create(ctx)
    : engine.impl?.surfaceBackend ? standInBackend(ctx, engine.impl.surfaceBackend(ctx)) : fallbackBackend(ctx);
  ctx.backend = backend;

  const maxAniso = engine.renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  const loadTex = async (file, srgb, max) => {
    const img = await A.image(base + file, max);
    const t = new THREE.Texture(img);
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(maxAniso, ctx.T.aniso); t.name = file; t.needsUpdate = true;
    t.userData.bytes = Math.round(img.width * img.height * 4 * 4 / 3);
    return t;
  };
  const dropTex = t => { if (t?.isTexture) { t.dispose(); t.image?.close?.(); } };

  const resolve = id => SPECIAL[id] ? id : man.alias?.[id] || standin(CATALOG, man.items, id) || (CATALOG[id] ? id : find(CATALOG, id) || 'concrete_wall');

  function loadOne(id, hero) {
    id = resolve(id);
    const info = man.items[id];
    if (!info) return Promise.resolve(null);
    const T = ctx.T, wantHero = (hero ?? (options.hero === true || options.hero?.includes?.(id))) && info.hero && T.texPx > 1024;
    let e = ctx.tex.get(id);
    if (e && (e.hero || !wantHero)) return e.job;
    const old = e;
    e = { id, info, hero: !!wantHero, a: old?.a, n: old?.n, h: old?.h, e: old?.e, ready: !!old?.ready };
    const suf = wantHero ? '_2k' : '';
    e.job = Promise.all([...(info.maps || 'anh')].map(async k => {
      if ((k === 'n' || k === 'h') && !T.dataPx) return;
      const t = await loadTex(`${id}/${id}_${k}${suf}.webp`, k === 'a' || k === 'e', k === 'a' ? T.texPx : k === 'e' ? 512 : T.dataPx);
      return [k, t];
    })).then(list => {
      if (ctx.tex.get(id) !== e) { list.forEach(x => x && dropTex(x[1])); return ctx.tex.get(id) || null; }
      for (const x of list) if (x) { dropTex(e[x[0]]); e[x[0]] = x[1]; }
      e.ready = true;
      backend.loaded?.(e);
      for (const r of ctx.recs) if (r.id === id || r.p.layer?.rid === id) backend.update(r, true);
      return e;
    }, err => { console.warn('surface:', err.message); ctx.tex.delete(id); return null; });
    ctx.tex.set(id, e);
    return e.job;
  }

  await Promise.all((man.shared || []).map(async k => { if (ctx.T.level) ctx.shared[k] = await loadTex(`shared/${k}.webp`, false, ctx.T.detailPx); }));

  const cache = new Map();
  const keyOf = (id, o) => id + JSON.stringify(o, (k, v) => (v && v.isTexture ? 'tex' + v.uuid : v));

  function params(rec) {
    const p = resolveParams(rec.info, rec.o);
    if (p.layer) { p.layer.rid = resolve(p.layer.id); p.layer.info = man.items[p.layer.rid]; if (!p.layer.info) p.layer = null; else { p.layer.p = resolveParams(p.layer.info, p.layer); loadOne(p.layer.rid); } }
    return p;
  }

  function material(id, o = {}) {
    const rid = resolve(id);
    if (SPECIAL[rid]) return special(rid, o);
    const key = o.unique ? null : keyOf(rid, o);
    if (key && cache.has(key)) return cache.get(key);
    const info = man.items[rid] || { ...CATALOG[rid], id: rid };
    const rec = { id: rid, asked: id, info, o: { ...o }, key };
    rec.p = params(rec);
    loadOne(rid);
    const m = rec.mat = backend.make(rec);
    m.name = rid;
    m.userData.family = 'surface';
    m.userData.surface = { id: rid, asked: id, kind: info.kind, impact: info.impact };
    m.userData.avg = rec.p.avg;
    const prev = m.userData.kit || {};
    const kit = {
      ...prev,
      set(name, v) {
        if (name === 'bake') { kit.setBake(v); return kit; }
        if (name === 'relief' || name in rec.p || OWN.has(name)) {
          rec.o[name] = v; rec.p = params(rec); m.userData.avg = rec.p.avg;
          backend.update(rec, STRUCTURAL.has(name) || name === 'relief' || name === 'depth'); return kit;
        }
        if (backend.forward) backend.forward(rec, name, v); else prev.set?.(name, v); return kit;
      },
      get: name => (name in rec.o ? rec.o[name] : name in rec.p ? rec.p[name] : prev.get?.(name)),
      setLight: s => { if (backend.setLight) backend.setLight(rec, s); else prev.setLight?.(s); return kit; },
      setBake: b => { rec.o.bake = b; if (backend.setBake) backend.setBake(rec, b); else prev.setBake?.(b); return kit; },
      dispose: () => m.dispose(),
    };
    Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
    if (o.bake && !prev.setBake) backend.setBake?.(rec, o.bake);
    m.addEventListener('dispose', () => { ctx.recs.delete(rec); if (key && cache.get(key) === m) cache.delete(key); });
    rec.base = prev;
    m.clone = () => material(rec.asked, { ...rec.o, unique: true });
    ctx.recs.add(rec);
    if (key) cache.set(key, m);
    return m;
  }

  function special(id, o) {
    const s = SPECIAL[id], key = o.unique ? null : keyOf(id, o);
    if (key && cache.has(key)) return cache.get(key);
    const p = { ...s.p, ...o, id };
    if (s.family === 'glass') p.tint = o.tint ?? o.recolor ?? o.color ?? s.avg; else p.color = o.color ?? o.emissive ?? o.tint ?? o.recolor ?? s.avg;
    if (o.emissiveIntensity != null) p.intensity = (p.intensity || 1) * o.emissiveIntensity;
    const m = backend[s.family](p);
    m.name = id; m.userData.family = s.family; m.userData.avg = rgb(p.tint || p.color);
    m.userData.surface = { id, asked: id, kind: s.kind, impact: 'glass' };
    if (key) { cache.set(key, m); m.addEventListener('dispose', () => cache.delete(key)); }
    return m;
  }

  const globRe = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  function list(tag, o = {}) {
    const t = o.all || !Object.keys(man.items).length ? ALL : { ...man.items, ...SPECIAL };
    const ids = Object.keys(t);
    if (!tag) return ids;
    tag = String(tag).replace(/^#/, '');
    if (tag.includes('*')) { const re = globRe(tag); return ids.filter(i => re.test(i)); }
    return ids.filter(i => t[i].tags.includes(tag) || t[i].group === tag || t[i].kind === tag);
  }
  const expand = ids => [ids].flat().flatMap(i => (typeof i === 'string' && (i[0] === '#' || i.includes('*')) ? list(i) : [i]));

  // ---- geometry
  const prepared = new WeakMap();
  function prepOne(mesh, o = {}) {
    const g = mesh.geometry, m = [mesh.material].flat().find(x => x?.userData.surface);
    if (!g || g.userData.relief || mesh.isSkinnedMesh) return g;
    let out = prepared.get(g);
    if (!out || o.force) {
      const t0 = performance.now();
      const depth = o.depth ?? Math.max(0, ...[mesh.material].flat().map(x => x?.userData.kit?.get?.('depth') || 0));
      mesh.updateWorldMatrix(true, false);
      const s = new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld);
      out = prepareGeometry(g, { depth: depth || 0.02, cut: o.cut ?? depth >= (ctx.T.cutDepthM || 1), scale: s.x, ...o });
      ctx.prepMs += performance.now() - t0; ctx.prepared++;
      prepared.set(g, out);
    }
    if (out !== g) mesh.geometry = out;
    if (m) backend.prepared?.(mesh, out);
    return out;
  }
  function prepare(target, o = {}) {
    if (target.isBufferGeometry) return prepareGeometry(target, o);
    if (target.isMesh && !o.deep) { prepOne(target, o); return target; }
    target.traverse(c => { if (c.isMesh && c.userData.relief !== false) prepOne(c, o); });
    return target;
  }

  function apply(root, mapping = {}, o = {}) {
    const done = [];
    root.updateWorldMatrix(true, true);
    root.traverse(mesh => {
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.userData.relief === false) return;
      const swap = m => {
        if (!m || m.userData.surface) return m;
        const name = m.name || mesh.name || m.map?.name || '';
        let r = typeof mapping === 'function' ? mapping(m, mesh) : mapping[m.name] ?? mapping[mesh.name];
        if (r === undefined && o.auto && !m.transparent && !m.isMeshBasicMaterial && !m.isShaderMaterial) {
          const c = m.color ? [m.color.r, m.color.g, m.color.b] : null;
          const id = api.find(name + ' ' + (m.map?.name || ''), { color: m.map ? null : c, rough: m.roughness, metal: m.metalness });
          if (id) r = [id, { ...(o.keepColor !== false && c && !m.map ? { recolor: c } : {}) }];
        }
        if (!r) return m;
        const [id, ov = {}] = Array.isArray(r) ? r : [r, {}];
        const over = { ...(o.overrides || {}), ...ov };
        if (over.uv == null && over.triplanar == null) {
          const uv = mesh.geometry.attributes.uv;
          if (!uv) over.triplanar = true;
          else if (o.uv === 'box' || (!o.uv && needsUv(mesh))) { if (!mesh.geometry.userData.boxUv) { mesh.geometry = boxUv(mesh.geometry, new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld)); } }
          else if (o.uv) over.uv = o.uv;
        }
        const out = material(id, over); done.push({ mesh, from: m, to: out }); return out;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    return { replaced: done, ready: api.settle(), undo() { for (const d of done) if (!Array.isArray(d.mesh.material)) d.mesh.material = d.from; } };
  }

  // ---- automatic preparation of meshes that show up in the scene
  const prepBudget = () => (ctx.T.prepTris && backend.prepared ? options.prepTris ?? ctx.T.prepTris : 0);
  let scanT = 0, budget = prepBudget(); const queue = [], seen = new WeakSet();
  function scan() {
    engine.scene.traverse(c => {
      if (!c.isMesh || seen.has(c) || c.isSkinnedMesh || c.userData.relief === false) return;
      if (![c.material].flat().some(m => m?.userData.family === 'surface')) return;
      seen.add(c); queue.push(c);
    });
  }
  function work(ms) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < ms) {
      const c = queue.shift(), g = c.geometry;
      if (g.attributes.relief0 && !g.userData.relief) prepareGeometry(g);
      if (g.userData.relief) { backend.prepared?.(c, g); continue; }
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (!prepared.has(g)) { if (n > budget) { backend.prepared?.(c, g); continue; } budget -= n; }
      prepOne(c);
    }
  }

  const sys = engine.add({
    update(dt) {
      if (options.auto !== false) {
        scanT -= dt;
        if (scanT <= 0) { scanT = TUNE.scanEveryS; scan(); }
        if (queue.length) work(engine.fixedStep ? 1e9 : TUNE.prepFrameMs);
      }
      backend.frame?.(dt);
    },
    beforeRender() { backend.frame?.(0); },
    setTier(q) {
      const was = ctx.T; ctx.T = TIERS[q.name] || TIERS.high; budget = prepBudget();
      if (was === ctx.T) return;
      backend.setTier?.();
      for (const r of ctx.recs) backend.update(r, true);
      if (!was.dataPx && ctx.T.dataPx) {
        for (const id of [...ctx.tex.keys()]) { const e = ctx.tex.get(id); ctx.tex.delete(id); loadOne(id).then(() => ['a', 'n', 'h', 'e'].forEach(k => dropTex(e[k]))); }
        for (const k of man.shared || []) loadTex(`shared/${k}.webp`, false, ctx.T.detailPx).then(t => { ctx.shared[k] = t; for (const r of ctx.recs) backend.update(r, true); });
      }
    },
    dispose() { api.dispose(); },
  });

  const api = {
    async load(ids, o = {}) { await Promise.all(expand(ids).map(i => loadOne(i, o.hero))); return api; },
    material, list, resolve, prepare, apply,
    glass: p => backend.glass(p || {}), emissive: p => backend.emissive(p || {}),
    has: id => !!(man.items[id] || SPECIAL[id]),
    info(id) {
      if (man.items[id]) return man.items[id];
      if (ALL[id]) return { ...ALL[id], id, ready: !!SPECIAL[id], standIn: resolve(id) };
      const r = resolve(id); return { ...(man.items[r] || ALL[r]), id: r, asked: id };
    },
    find: (q, hints) => find(Object.keys(man.items).length ? man.items : CATALOG, q, hints),
    textures(id) { const e = ctx.tex.get(resolve(id)); return e?.ready ? { a: e.a, n: e.n, h: e.h, e: e.e, info: e.info } : null; },
    async array(ids, o = {}) {
      const want = expand(ids), size = o.size || Math.min(ctx.T.texPx, 1024), got = await Promise.all(want.map(i => loadOne(i)));
      const list = [...new Set(got.filter(Boolean))], layers = {}, out = { a: null, n: null, h: null, layers, info: list.map(e => e.info) };
      want.forEach((i, k) => { if (got[k]) layers[i] = layers[got[k].id] = list.indexOf(got[k]); });
      if (!list.length) return out;
      for (const k of ['a', 'n', 'h']) {
        if (!list.some(e => e[k])) continue;
        const data = new Uint8Array(size * size * 4 * list.length);
        list.forEach((e, i) => data.set(pixels(e[k]?.image || e.a.image, size), i * size * size * 4));
        const t = out[k] = new THREE.DataArrayTexture(data, size, size, list.length);
        t.colorSpace = k === 'a' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.anisotropy = Math.min(maxAniso, ctx.T.aniso); t.needsUpdate = true;
      }
      out.dispose = () => ['a', 'n', 'h'].forEach(k => out[k]?.dispose());
      return out;
    },
    trimUv(id, strip) { const s = man.items[resolve(id)]?.strips?.[strip]; return s ? [s[0], s[1]] : [0, 1]; },
    mesh(geometry, id, o = {}, po = {}) {
      const m = new THREE.Mesh(geometry, material(id, o));
      m.castShadow = m.receiveShadow = true;
      if (ctx.T.prepTris && backend.prepared && po !== false) prepOne(m, po); else backend.prepared?.(m, geometry);
      return m;
    },
    set(g) {
      for (const k in g) ctx.g[k] = /Color$/.test(k) ? rgb(g[k]) : g[k];
      if ('emissive' in g) backend.glow?.(ctx.g.emissive);
      backend.changed?.(g);
      backend.frame?.(0); return api;
    },
    globals: ctx.g,
    decal: (...a) => backend.decal?.(...a) || new THREE.Group(),
    decals: (...a) => backend.decals?.(...a) || new THREE.Group(),
    async settle() {
      await Promise.all([...ctx.tex.values()].map(e => e.job));
      if (options.auto !== false) { scan(); work(1e9); }
      return api;
    },
    trim(keep = []) {
      const k = new Set(expand(keep).map(resolve));
      for (const [id, e] of ctx.tex) if (!k.has(id)) {
        for (const r of [...ctx.recs]) if (r.id === id) r.mat.dispose();
        ctx.tex.delete(id); backend.unload?.(e); ['a', 'n', 'h', 'e'].forEach(c => dropTex(e[c]));
      }
    },
    stats() {
      let b = 0; const add = t => { b += t?.userData?.bytes || 0; };
      for (const e of ctx.tex.values()) ['a', 'n', 'h', 'e'].forEach(k => add(e[k]));
      Object.values(ctx.shared).forEach(add);
      return { surfaces: ctx.tex.size, materials: ctx.recs.size, texMB: +(b / 1048576).toFixed(1), prepared: ctx.prepared, prepMs: +ctx.prepMs.toFixed(1), tier: engine.q.name };
    },
    dispose() {
      api.trim([]); for (const r of [...ctx.recs]) r.mat.dispose();
      for (const m of cache.values()) m.dispose();
      Object.values(ctx.shared).forEach(dropTex); backend.dispose?.();
      engine.remove(sys); delete engine.services.surface;
    },
  };

  ctx.stretched = stretched;

  if (engine.backend === 'gl') {
    registerMaterial('gl', 'surface', (p, eng) => {
      const s = eng.services.surface || api;
      const id = p.id || p.surface;
      if (id) { const { id: _, surface: __, ...o } = p; return s.material(id, o); }
      return (s._ctx || ctx).backend.custom(p);
    });
    registerMaterial('gl', 'glass', (p, eng) => ((eng.services.surface || api)._ctx).backend.glass(p));
    // render owns a general 'emissive' family; ours is reached through the emit_* ids when that exists.
    if (!hasMaterial('gl', 'emissive')) registerMaterial('gl', 'emissive', (p, eng) => ((eng.services.surface || api)._ctx).backend.emissive(p));
  }
  api._ctx = ctx;
  engine.services.surface = api;
  backend.frame?.(0);
  return api;
}

const OWN = new Set(['scale', 'sizeM', 'recolor', 'age', 'relief', 'emissiveIntensity', 'under', 'uv', 'seed', 'bevel', 'flipV']);

// True when UVs fill 0..1 once over a mesh several tiles across.
function stretched(mesh, sizeM) {
  const g = mesh.geometry, uv = g.attributes.uv;
  if (!g.boundingSphere) g.computeBoundingSphere();
  mesh.updateWorldMatrix(true, false);
  const r = g.boundingSphere.radius * new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld).x;
  if (r < sizeM * 1.5) return false;
  for (let i = 0, n = uv.count, s = Math.max(1, (n / 2000) | 0); i < n; i += s) { const u = uv.getX(i), v = uv.getY(i); if (u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001) return false; }
  return true;
}

// True when UVs look like a 0..1 unwrap stretched over something much larger than one tile.
function needsUv(mesh) {
  const g = mesh.geometry, uv = g.attributes.uv;
  if (!g.boundingSphere) g.computeBoundingSphere();
  let lo = 1e9, hi = -1e9;
  for (let i = 0, n = Math.min(uv.count, 2000); i < n; i++) { const u = uv.getX(i), v = uv.getY(i); lo = Math.min(lo, u, v); hi = Math.max(hi, u, v); }
  const r = g.boundingSphere.radius * new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld).x;
  return lo >= -0.001 && hi <= 1.001 && r > 0.05;
}

// RGBA bytes of a decoded image at size x size.
function pixels(img, size) {
  if (img.data) {
    const out = new Uint8Array(size * size * 4), c = img.data.length / (img.width * img.height);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = (Math.floor(y * img.height / size) * img.width + Math.floor(x * img.width / size)) * c;
      for (let k = 0; k < 4; k++) out[(y * size + x) * 4 + k] = k < c ? img.data[s + k] : 255;
    }
    return out;
  }
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

// The stand-in backend webgpu offers until surface has its own gpu family. It reads per-material values only,
// so scene-wide settings are folded in here.
function standInBackend(ctx, b) {
  const fold = rec => {
    const g = ctx.g, p = rec.p, w = p.weather >= 0 ? p.weather : 1;
    return { ...p, wet: Math.max(p.wet, g.wet * w), snow: Math.max(p.snow, g.snow * w), wear: p.wear * g.wear, dirt: p.dirt * g.dirt,
      macro: p.macro * g.macro, imperfect: p.imperfect * g.imperfect, depth: p.depth * g.relief, emissive: p.emissive.map(v => v * g.emissive) };
  };
  const via = (rec, fn) => { const p = rec.p; rec.p = fold(rec); try { return fn(); } finally { rec.p = p; } };
  const update = (rec, structural) => via(rec, () => b.update(rec, structural));
  return {
    ...b,
    make: rec => via(rec, () => b.make(rec)),
    update,
    changed() { for (const r of ctx.recs) update(r, false); },
  };
}

// Without any gpu backend: plain standard materials with the right colour and repeat.
function fallbackBackend(ctx) {
  const { engine } = ctx;
  const set = rec => {
    const e = ctx.tex.get(rec.id), m = rec.mat, p = rec.p;
    if (e?.a) {
      const t = e.a.clone(); t.repeat.set(p.uvScale[0], p.uvScale[1]); t.needsUpdate = true;
      m.map = t; m.color.setRGB(...p.tint);
    } else m.color.setRGB(...p.avg);
    m.roughness = p.rough; m.metalness = p.metal >= 0 ? p.metal : p.metalConst; m.needsUpdate = true;
  };
  return {
    make(rec) { rec.mat = engine.material('standard', { color: 0xffffff, roughness: rec.p.rough, metalness: rec.p.metalConst }); set(rec); return rec.mat; },
    update: set,
    glass: p => { const m = engine.material('standard', { roughness: p.rough ?? 0.05, metalness: 0 }); m.color.setRGB(...rgb(p.tint)); m.transparent = !p.interior; m.opacity = p.opacity ?? 0.2; return m; },
    emissive: p => { const m = engine.material('standard', { roughness: 0.5 }); m.emissive?.setRGB(...rgb(p.color)); m.emissiveIntensity = p.intensity ?? 3; return m; },
  };
}
