// Characters: loading, creating and updating figures. See README.md.
import * as THREE from '../three.js';
import { hasMaterial } from '../core/engine.js';
import { decodeFigure, needs } from './pack.js';
import { CastFigure, buildGeometry, isMinor } from './figure.js';
import { T, TIERS } from './tuning.js';
import { makeCrowd } from './crowd.js';

const _v = new THREE.Vector3();
const isTex = k => /(^map|Map)$/.test(k);
const SRGB = new Set(['map', 'emissiveMap', 'irisMap']);

// Colours of the garments a runtime look puts over the chest and the legs.
function wornColors(look, at) {
  const o = {};
  for (const p of look.parts || []) for (const e of p.mat?.userData?.kit?.entries || []) {
    if (e.name !== 'main' || !e.color) continue;
    const slot = at.info?.(e.item)?.slot;
    if (slot === 'top' || slot === 'full' || slot === 'outer') o.top ??= e.color;
    if (slot === 'bottom' || slot === 'full') o.bottom ??= e.color;
  }
  return o;
}

export async function install(engine, options = {}) {
  if (options.tuning) Object.assign(T, options.tuning);
  let backend = null;
  if (engine.backend === 'gl') backend = await (await import('./gl/index.js')).setup(engine);
  const manifestPath = options.manifest || 'cast/cast.bin';
  const dir = manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1);
  const hooks = new Set(), loaded = new Map(), pending = new Map();
  let manifest = { figures: {}, shared: {} };
  if (options.manifest !== false) {
    try { manifest = (await engine.assets.pack(manifestPath)).meta; } catch (e) { if (options.strict) throw e; }
  }

  const resolveId = (id, costume) => (costume && !id.includes(':') ? `${id}:${costume}` : id);
  const entry = id => manifest.figures[id] || (id.endsWith(':') ? manifest.figures[id.slice(0, -1)] : null);

  async function textures(params, base) {
    const out = { ...params };
    await Promise.all(Object.entries(params).map(async ([k, v]) => {
      if (typeof v === 'string' && isTex(k)) {
        const path = v.startsWith('/') ? v : base + v;
        out[k] = await engine.assets.texture(path, { srgb: SRGB.has(k), repeat: !!params.repeat, max: Math.min(api.tier.tex, engine.q.tex) });
      }
    }));
    return out;
  }

  async function addPack(pack, base = dir, id) {
    let f = pack;
    if (!pack.parts) { const sh = {}; await Promise.all(needs(pack).map(async n => { sh[n] = await engine.assets.pack(base + n); })); f = decodeFigure(pack, sh); }
    if (isMinor(f.meta) || isMinor(entry(id || f.meta.id))) {
      f.meta.minor = true;
      if (!f.parts.some(p => p.locked)) throw new Error(`cast: ${f.meta.id} is a minor without fixed clothing`);
    }
    for (const p of f.parts) { p.geometry = buildGeometry(p); p.resolved = await textures(p.params || {}, base); }
    const a = { ...f, id: id || f.meta.id, users: 0, base };
    loaded.set(a.id, a); return a;
  }

  function loadOne(id) {
    if (typeof id === 'object') id = resolveId(id.id, id.costume);
    if (loaded.has(id)) return Promise.resolve(loaded.get(id));
    if (pending.has(id)) return pending.get(id);
    const e = entry(id); if (!e) return Promise.reject(new Error(`cast: unknown figure ${id}`));
    const job = engine.assets.pack(dir + e.file).then(p => addPack(p, dir, id)).finally(() => pending.delete(id));
    pending.set(id, job); return job;
  }

  // Clothing from the attire module, when it is installed.
  function dress(f, over) {
    const at = engine.services.attire, spec = over ?? f.meta.attire, fitted = over ? null : f.meta.fitted;
    if (!at || f.dressed || (!spec && !fitted)) return f.ready || (f.ready = Promise.resolve(f));
    f.dressed = true;
    if (at.attach) { const l = at.attach(f, spec); if (l && !f.attire && !l.then) f.attire = l; }
    f.ready = Promise.resolve(at.dress?.(f, spec, { fitted: fitted ? dir + fitted : null, lod: f.fixedLod ?? undefined, minor: f.minor })).then(look => {
      if (!look) return f;
      if (!f.attire && typeof look.set === 'function') f.attire = look;
      for (const k in f.state) f._forward(k, f.state[k], look);
      const spec2 = over ?? f.meta.attire, parts = Array.isArray(look.parts) ? look.parts : null;
      const worn = parts ? parts.some(p => p.kind === 'wear') : !!(look.meshes?.length || fitted);
      // a look that lists its parts hides the base layer itself when it covers the body
      if (worn && !parts && f.parts.base && !f.minor) f.showPart('base', false);
      if (worn && f.parts.shoes?.data.standIn) f.showPart('shoes', false);
      if (worn && f.minor) f.coverColor(look.cover || wornColors(look, at));
      const hair = parts ? parts.some(p => p.kind === 'hair') : !!(spec2 && typeof spec2 === 'object' && spec2.hair);
      if (f.parts.hair?.data.standIn && (look.hidesHair || hair)) f.showPart('hair', false);
      return f;
    }, e => { console.warn('cast: attire failed for', f.id, e); return f; });
    return f.ready;
  }

  function free(a) { for (const p of a.parts) p.geometry.dispose(); a.relief?.tex.dispose(); loaded.delete(a.id); }

  const api = {
    engine, options, tuning: T, tier: TIERS[engine.q.name] || TIERS.high, auto: options.auto !== false,
    figures: new Set(), crowds: new Set(), manifest, backend,
    get ready() { return true; },
    async load(ids) { await Promise.all([].concat(ids).map(loadOne)); return api; },
    addPack,
    has: id => loaded.has(id) || !!entry(id),
    info: id => entry(id) || loaded.get(id)?.meta || null,
    list(filter) {
      const ids = [...new Set([...Object.keys(manifest.figures), ...loaded.keys()])];
      if (!filter) return ids;
      return ids.filter(id => { const i = api.info(id); return typeof filter === 'function' ? filter(i, id) : typeof filter === 'string' ? i.tags?.includes(filter) : Object.entries(filter).every(([k, v]) => i[k] === v); });
    },
    create(id, opts = {}) {
      id = resolveId(id, opts.costume);
      const a = loaded.get(id); if (!a) throw new Error(`cast: ${id} is not loaded`);
      const f = new CastFigure(api, a, opts); a.users++; api.figures.add(f);
      dress(f, opts.attire);
      for (const h of hooks) h(f, api);
      return f;
    },
    onCreate(fn) { hooks.add(fn); return () => hooks.delete(fn); },
    _release(f) { if (api.figures.delete(f)) f.asset.users--; },
    makeMaterial(p, fig) {
      const params = { ...p.resolved, character: true };
      const own = p.family === 'cloth' && (p.name === 'base' || p.locked || p.data?.standIn) && (!!p.attributes.aux || !hasMaterial(engine.backend, 'cloth'));
      if (own) params.castOwn = true;
      if (backend?.accepts ? backend.accepts(p.family, params) : backend?.families.includes(p.family)) return backend.make(p.family, params, fig, p);
      const mine = (p.family === 'skin' || p.family === 'eye') && (params.kind || params.vertexColors || !params.eyeMap);
      const fam = !mine && hasMaterial(engine.backend, p.family) ? p.family : 'standard';
      const std = { ...params };
      if (mine && (params.kind === 'lash' || params.kind === 'tear' || params.kind === 'groom')) { const m = new THREE.MeshBasicMaterial({ visible: false }); return m; }
      if (mine && params.kind) { delete std.kind; if (params.normalPack === 2) delete std.normalMap; }
      if (Array.isArray(std.color) && fam === 'standard') std.color = new THREE.Color(...std.color);
      const m = engine.material(fam, std);
      if (fam === 'standard') {
        if (params.vertexColors) m.vertexColors = true;
        if (params.doubleSide) m.side = THREE.DoubleSide;
        if (params.alphaTest) m.alphaTest = params.alphaTest;
        if (params.transparent) { m.transparent = true; m.depthWrite = false; m.opacity = params.opacity ?? 1; }
        if (params.avg) m.userData.avg = params.avg;
        if (params.normalK && m.normalScale) m.normalScale.set(params.normalK, -params.normalK);
      }
      return m;
    },
    trim(keep = []) {
      const k = typeof keep === 'function' ? keep : id => keep.includes(id);
      for (const a of [...loaded.values()]) if (!a.users && !k(a.id)) free(a);
      const live = new Set();
      for (const a of loaded.values()) { const e = entry(a.id); if (e) live.add(dir + e.file); for (const p of a.parts) for (const v of Object.values(p.resolved)) if (v?.isTexture) live.add(v.name); }
      engine.assets.trim(path => !path.startsWith(dir) || path === manifestPath || path.startsWith(dir + 'shared/') || live.has(path));
    },
    dress: (f, spec) => { f.dressed = false; return dress(f, spec); },
    crowd(opts) { const c = makeCrowd(api, opts, id => loaded.get(id)); api.crowds.add(c); return c; },

    update(dt) {
      const cam = engine.camera, list = [];
      for (const f of api.figures) {
        if (!f.root.parent) continue;
        const d = cam.getWorldPosition(_v).distanceTo(f.root.getWorldPosition(f._wp || (f._wp = new THREE.Vector3())).setY(f._wp.y + f.height * 0.6));
        const span = cam.isPerspectiveCamera ? 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * Math.max(d, 0.01) / cam.zoom : (cam.top - cam.bottom) / cam.zoom;
        f.screen = f.height / span; list.push(f);
      }
      list.sort((a, b) => b.screen - a.screen);
      let full = 0;
      for (const f of list) {
        if (f.fixedLod == null) {
          let l = 0; while (l < T.lodScreen.length && f.screen < T.lodScreen[l] * (l < f.lod ? 1 + T.lodHysteresis : 1 - T.lodHysteresis)) l++;
          l = Math.max(l, api.tier.lod); if (l === api.tier.lod && ++full > api.tier.maxFull) l++;
          f._setLod(l);
        }
        if (!f.dressed && engine.services.attire && (f.meta.attire || f.meta.fitted)) dress(f);
        if (!api.auto || f.manual) continue;
        f.acc += dt; const iv = T.updateIntervalS[f.lod] || 0;
        if (f.acc >= iv || !f.stepped) { const s = f.acc; f.acc = 0; f.step(s); }
      }
      for (const c of api.crowds) if (api.auto) c.update(dt);
    },
    setTier(q) {
      api.tier = TIERS[q.name] || TIERS.high; backend?.setTier?.(q);
      for (const f of api.figures) { const l = f.lod; f.lod = -1; f._setLod(f.fixedLod ?? Math.max(l, api.tier.lod)); }
    },
    stats() {
      let tris = 0, calls = 0, tex = 0, geo = 0; const seen = new Set();
      for (const f of api.figures) for (const m of f.meshes) if (m.visible && m.geometry?.index) { calls++; tris += Math.min(m.geometry.drawRange.count, m.geometry.index.count) / 3; }
      for (const a of loaded.values()) for (const p of a.parts) {
        for (const at of Object.values(p.attributes)) geo += at.array.byteLength; geo += p.index.byteLength;
        for (const v of Object.values(p.resolved)) if (v?.isTexture && !seen.has(v)) { seen.add(v); tex += (v.image?.width || 0) * (v.image?.height || 0) * 4 * 1.33; }
      }
      return { figures: api.figures.size, loaded: loaded.size, calls, tris, texMB: +(tex / 1048576).toFixed(1), geoMB: +(geo / 1048576).toFixed(1) };
    },
    dispose() {
      for (const f of [...api.figures]) f.dispose(); for (const c of [...api.crowds]) c.dispose();
      for (const a of [...loaded.values()]) free(a);
      backend?.dispose?.(); engine.remove(api); if (engine.services.cast === api) delete engine.services.cast;
    },
  };
  engine.services.cast = api; engine.add(api);
  return api;
}
