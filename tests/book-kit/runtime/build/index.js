// build: props, instancing, set dressing and scene loading. See README.md.
import * as THREE from '../three.js';
import { registerMaterial, hasMaterial } from '../core/engine.js';
import { loadGeometry, lodGeometry, lodCount, setLod } from '../core/geo.js';
import { TUNING, tier } from './tuning.js';
import { Catalog, matches } from './catalog.js';
import { TEX, FAMILIES, color, plainMaterial } from './materials.js';
import { plan as solve, RECIPES } from './plan.js';
import { makeLights, makeFx, flamesCovered } from './fixtures.js';
import { loadScene } from './scene.js';
import { fromHost } from './host.js';
import { contactShadows, wearPaths } from './overlays.js';

export { Catalog, matches, solve as plan, RECIPES, TUNING };

const dirOf = p => p.slice(0, p.lastIndexOf('/') + 1);
const join = (d, f) => (/^(https?:|blob:|data:|\/)/.test(f) ? f : d + f);

export function toMatrix(m, out = new THREE.Matrix4()) {
  if (m.isMatrix4) return out.copy(m);
  if (Array.isArray(m) || ArrayBuffer.isView(m)) return out.fromArray(m);
  const s = m.scale ?? 1, e = new THREE.Euler(m.pitch || 0, m.yaw || 0, m.roll || 0, 'YXZ');
  return out.compose(new THREE.Vector3(...(m.pos || [0, 0, 0])), new THREE.Quaternion().setFromEuler(e), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
}
function toArray(ms) {
  if (ArrayBuffer.isView(ms)) return ms;
  const a = new Float32Array(ms.length * 16), t = new THREE.Matrix4();
  ms.forEach((m, i) => t && toMatrix(m, t).toArray(a, i * 16)); return a;
}

export async function install(engine, options = {}) {
  if (engine.services.build && !options.fresh) return engine.services.build;
  const assets = engine.assets, base = options.base ?? 'build/';
  let backend = null;
  if (engine.backend === 'gl') { backend = await import('./gl/index.js'); backend.install(); }
  else if (!hasMaterial(engine.backend, 'prop')) registerMaterial(engine.backend, 'prop', plainMaterial);

  const catalog = new Catalog(options.items || {});
  if (options.catalog !== false) {
    try { const c = await assets.pack(options.catalog || base + 'catalog.bin'); catalog.add(c.meta.items || {}); }
    catch (e) { if (options.catalog) throw e; }
  }

  const loaded = new Map(), live = new Set();
  const stats = { props: 0, instances: 0, texBytes: 0, updateMs: 0 };
  const texSeen = new Set();

  // ------------------------------------------------------------ materials
  async function textures(p, dir, repeat = false, caps = null) {
    const o = { ...p }, max = Math.min(tier(TUNING.texMaxPx, engine.q), options.maxTex || 4096);
    await Promise.all(TEX.map(async k => {
      if (typeof p[k] !== 'string') return;
      if (engine.q.level === 0 && k === 'normalMap') { delete o[k]; return; }
      const path = join(dir, p[k]), t = await assets.texture(path, { srgb: k === 'map' || k === 'emissiveMap', repeat, max: Math.min(max, caps?.get(p[k]) || max) });
      if (!texSeen.has(t)) { texSeen.add(t); stats.texBytes += (t.image?.width || 0) * (t.image?.height || 0) * 5.33; }
      o[k] = t;
    }));
    return o;
  }
  const isSurface = id => !FAMILIES.has(id);
  async function preloadSurfaces(groups) {
    const s = engine.services.surface, ids = [...new Set(groups.map(g => g.material).filter(isSurface))];
    if (s && ids.length) await s.load(ids);
  }
  // groups -> array of materials. extra: { bake, tint, fallback(id, params) }
  async function materials(geom, dir, extra = {}) {
    const groups = geom.userData.groups, tangents = !!geom.attributes.tangent, vertexColors = !!geom.attributes.color;
    await preloadSurfaces(extra.fallback ? groups.filter(g => !extra.own?.(g.material)) : groups);
    return Promise.all(groups.map(async ({ material: id, params = {} }) => {
      if (isSurface(id)) {
        const fb = extra.fallback && await extra.fallback(id, params);
        if (fb) return engine.material('prop', { ...fb, tangents, vertexColors, mask: !!geom.attributes.mask, bake: extra.bake, ...extra.more });
        const s = engine.services.surface;
        if (s) return s.material(id, { ...params, ...(extra.bake ? { bake: extra.bake } : {}) });
        return engine.material('prop', { color: params.avg || params.recolor || [0.45, 0.43, 0.4], roughness: params.rough ?? 0.7, metalness: params.metal ?? 0, bake: extra.bake, vertexColors, ...extra.more });
      }
      const p = await textures(params, dir, !!(params.sizeM || params.repeat), extra.caps);
      if (id === 'glass') p.kind = 'glass'; else if (id === 'emissive') p.kind = 'emissive'; else if (id === 'unlit') p.kind = 'unlit'; else if (id === 'foliage') p.kind = 'foliage';
      if (p.tiled) p.mask = !!geom.attributes.mask;
      return engine.material('prop', { ...p, tangents, vertexColors, bake: extra.bake, tint: extra.tint, ...extra.more });
    }));
  }
  const casts = g => !['glass', 'unlit', 'decal', 'backdrop', 'additive'].includes(g.params?.kind) && g.params?.cast !== false;

  // ------------------------------------------------------------ loading
  function resolve(q, seed) { const e = catalog.pick(q, seed ?? 0); return e ? e.id : typeof q === 'string' ? q : null; }
  function fetchProp(id) {
    let r = loaded.get(id);
    if (r) return r.job;
    r = { id }; loaded.set(id, r);
    const e = catalog.get(id), path = e?.src || base + (e?.file || `props/${id}.bin`);
    r.job = (async () => {
      const pack = await assets.pack(path), geom = loadGeometry(pack);
      r.geom = geom; r.dir = dirOf(path); r.info = { ...(geom.userData.meta.prop || {}), ...(e || {}), id };
      r.info.sockets ||= geom.userData.sockets || {};
      if (!e) catalog.add([r.info]);
      r.mats = await materials(geom, r.dir);
      r.radius = geom.boundingSphere.radius; r.cast = geom.userData.groups.some(casts);
      r.flames = flamesCovered(geom, (r.info.fx || []).map(f => ({ ...f, pos: f.pos || r.info.sockets[f.socket] })));
      stats.props++; return r;
    })().catch(err => { loaded.delete(id); throw err; });
    return r.job;
  }
  const lodFor = (r, dist, fixed) => {
    const n = lodCount(r.geom); if (n < 2) return 0;
    if (typeof fixed === 'number') return Math.min(n - 1, fixed);
    const k = dist / Math.max(r.radius, 0.05);
    return Math.min(n - 1, k > tier(TUNING.lodRatio2, engine.q) ? 2 : k > tier(TUNING.lodRatio1, engine.q) ? 1 : 0);
  };
  const shadowOn = (r, o) => o.castShadow ?? (r.cast && r.radius >= tier(TUNING.shadowMinRadiusM, engine.q));
  const matOf = ms => (ms.length === 1 ? ms[0] : ms);
  let hidden = null;
  const noFlames = ms => ms.map(m => (m.userData.prop?.flame ? (hidden ||= Object.assign(m.clone(), { visible: false })) : m));

  // ------------------------------------------------------------ one prop
  async function prop(q, o = {}) {
    const id = resolve(q, o.seed); if (!id) throw new Error(`build: no prop matches ${JSON.stringify(q)}`);
    const r = await fetchProp(id);
    return make(r, o, o.tint || o.bake ? await materials(r.geom, r.dir, { tint: o.tint, bake: o.bake }) : null);
  }
  // Synchronous twin of prop() for props already fetched with load(). Returns null when the prop is not loaded.
  function spawn(q, o = {}) {
    const r = loaded.get(resolve(q, o.seed)); if (!r?.mats) return null;
    const g = make(r, o, null); if (o.tint) g.userData.build.setTint(o.tint); return g;
  }
  function make(r, o, custom) {
    const id = r.id, info = r.info;
    const root = new THREE.Group(); root.name = id;
    const inner = new THREE.Group(); root.add(inner);
    let mats = custom || r.mats, own = !!custom;
    const geom = lodGeometry(r.geom, lodFor(r, o.pos ? engine.camera.position.distanceTo(new THREE.Vector3(...o.pos)) : 1, o.lod));
    const mesh = new THREE.Mesh(geom, matOf(mats)); mesh.name = id;
    mesh.castShadow = shadowOn(r, o); mesh.receiveShadow = o.receiveShadow ?? true; inner.add(mesh);
    let sockets = { ...(info.sockets || {}) };
    if (o.held && info.mount !== 'hand' && sockets.grip) {
      const f = info.frames?.grip || { pos: sockets.grip, fwd: [0, 0, 1], up: [0, 1, 0] };
      const z = new THREE.Vector3(...f.fwd).normalize(), x = new THREE.Vector3().crossVectors(new THREE.Vector3(...f.up), z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      const inv = new THREE.Matrix4().makeBasis(x, y, z).setPosition(...f.pos).invert();
      inv.decompose(inner.position, inner.quaternion, inner.scale);
      sockets = Object.fromEntries(Object.entries(sockets).map(([k, v]) => [k, new THREE.Vector3(...v).applyMatrix4(inv).toArray()]));
    }
    if (o.scale) root.scale.setScalar(o.scale);
    if (o.pos) root.position.fromArray(o.pos);
    if (o.yaw) root.rotation.y = o.yaw;
    const nodes = {};
    const socket = n => {
      if (nodes[n]) return nodes[n];
      const p = info.sockets?.[n]; if (!p) return null;
      const s = nodes[n] = new THREE.Object3D(); s.name = n; s.position.fromArray(p);
      const f = info.frames?.[n];
      if (f?.fwd) { const z = new THREE.Vector3(...f.fwd).normalize(), x = new THREE.Vector3().crossVectors(new THREE.Vector3(...(f.up || [0, 1, 0])), z); if (x.lengthSq() > 1e-6) { x.normalize(); s.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)); } }
      inner.add(s); return s;
    };
    let lit = null, lights = null, fx = null, fixed = o.lod;
    const hideFlames = () => { mesh.material = matOf(noFlames(mats)); };
    if (o.flames === false) hideFlames();
    // a prop in a character's hand must not dissolve with the scenery
    if (o.cutaway !== undefined || o.held || info.mount === 'hand') root.userData.kit = { cutaway: o.cutaway ?? false };
    const tmp = new THREE.Vector3();
    const entry = {
      update(cam) {
        if (!root.parent) return;
        if (!entry.started) {
          entry.started = true; root.updateMatrixWorld(true);
          if (o.lit !== false && !o.bake) lit = engine.services.light?.attach?.(root, { offset: [0, (info.size?.[1] || 1) / 2, 0] }) || null;
          if (o.lights !== false && info.lights?.length) lights = makeLights(engine, info.lights.map(l => ({ ...l, follow: inner })), { parent: inner, scale: typeof o.lights === 'number' ? o.lights : 1 });
          if (o.fx !== false && o.flames !== false && info.fx?.length && r.flames) {
            fx = makeFx(engine, info.fx.map(f => ({ ...f, target: root })));
            if (fx.list.length) hideFlames();
          }
        }
        if (typeof fixed !== 'number' && lodCount(geom) > 1) {
          const l = lodFor(r, root.getWorldPosition(tmp).distanceTo(cam) / (root.scale.x || 1));
          if (l !== geom.userData.lod) setLod(geom, l);
        }
      },
      tier() { mesh.castShadow = shadowOn(r, o); },
    };
    live.add(entry);
    root.userData.sockets = sockets; if (info.hold) root.userData.hold = info.hold;
    root.userData.build = {
      id, info, mesh, socket,
      setLod(n) { fixed = n; setLod(geom, lodFor(r, 0, n)); },
      setTint(c) {
        if (!own) { mats = mats.map(m => { const k = m.clone(); k.userData.base = m.color?.clone(); return k; }); own = true; mesh.material = matOf(o.flames === false || fx?.list.length ? noFlames(mats) : mats); }
        for (const m of mats) if (m.userData.base) m.color.copy(m.userData.base).multiply(color(c)); else m.userData.kit?.set?.('tint', c);
      },
      dispose() { live.delete(entry); lit?.detach?.(); lights?.dispose(); fx?.dispose(); root.removeFromParent(); if (own) mats.forEach(m => m.dispose()); },
    };
    return root;
  }

  // ------------------------------------------------------------ instances
  function instance(q, matrices, o = {}) {
    const id = resolve(q, o.seed), g = new THREE.Group(); g.name = id || 'instances';
    let data = toArray(matrices), r = null, levels = [], dead = false, mats = null, made = null, assign = null;
    const build = () => {
      for (const m of levels) { g.remove(m); m.dispose(); }
      const n = data.length / 16, L = lodCount(r.geom);
      levels = [];
      for (let l = 0; l < L; l++) {
        const m = new THREE.InstancedMesh(l ? lodGeometry(r.geom, l) : lodGeometry(r.geom, 0), matOf(mats), Math.max(1, n));
        m.count = 0; m.castShadow = shadowOn(r, o); m.receiveShadow = o.receiveShadow ?? true; m.frustumCulled = false; m.visible = false;
        if (o.tints) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
        levels.push(m); g.add(m);
      }
      assign = new Int8Array(n).fill(-2); stats.instances += n;
      place(true);
    };
    const cam = new THREE.Vector3(), inv = new THREE.Matrix4();
    const place = force => {
      if (!levels.length) return;
      engine.camera.getWorldPosition(cam); g.updateWorldMatrix(true, false); cam.applyMatrix4(inv.copy(g.matrixWorld).invert());
      const n = data.length / 16, cull = tier(TUNING.cullRatio, engine.q) * (o.distance || 1); let changed = force;
      for (let i = 0; i < n; i++) {
        const b = i * 16, s = Math.hypot(data[b], data[b + 1], data[b + 2]) || 1;
        const d = Math.hypot(data[b + 12] - cam.x, data[b + 13] - cam.y, data[b + 14] - cam.z) / s;
        const l = o.cull !== false && r.radius < 1.5 && d > cull * Math.max(r.radius, 0.15) ? -1 : lodFor(r, d, o.lod);
        if (l !== assign[i]) { assign[i] = l; changed = true; }
      }
      if (!changed) return;
      for (const m of levels) m.count = 0;
      for (let i = 0; i < n; i++) {
        const l = assign[i]; if (l < 0) continue; const m = levels[l];
        m.instanceMatrix.array.set(data.subarray(i * 16, i * 16 + 16), m.count * 16);
        if (m.instanceColor) { const c = color(o.tints[i]); m.instanceColor.setXYZ(m.count, c.r, c.g, c.b); }
        m.count++;
      }
      for (const m of levels) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.frustumCulled = true; }
    };
    const entry = { update: () => place(false), tier: () => r && !dead && build() };
    g.ready = (id ? fetchProp(id) : Promise.reject(new Error('build: no prop matches'))).then(async res => {
      r = res; made = o.tint || o.bake ? await materials(r.geom, r.dir, { tint: o.tint, bake: o.bake }) : r.mats;
      mats = o.flames === false ? noFlames(made) : made;
      if (!dead) { build(); live.add(entry); }
      return g;
    });
    g.ready.catch(() => {});
    g.setMatrices = ms => { data = toArray(ms); if (r && !dead) build(); };
    g.dispose = () => { dead = true; live.delete(entry); for (const m of levels) m.dispose(); levels = []; g.removeFromParent(); if (made && made !== r.mats) made.forEach(m => m.dispose()); };
    g.userData.build = { id, get info() { return r?.info; }, dispose: g.dispose };
    return g;
  }

  // ------------------------------------------------------------ dressing
  function plan(desc) {
    const d = desc.from ? { ...desc, ...fromHost(desc.from, desc) } : desc;
    const q = engine.q;
    return solve({ ...d, density: (d.density ?? 1) * (d.tiered === false ? 1 : Math.min(1.2, 0.5 + q.density * 0.5)), budget: { tris: tier(TUNING.dressTris, q), ...(d.budget || {}) } }, catalog);
  }

  // Draws a placement list. Used by dress() and by unbaked scenes.
  async function populate(items, parent, o = {}) {
    const by = new Map(), parts = [], lights = [], colliders = [], M = new THREE.Matrix4();
    let budget = tier(TUNING.maxFx, engine.q);
    for (const it of items) { if ((it.detail || 0) > engine.q.level && o.thin !== false) continue; (by.get(it.id) || by.set(it.id, []).get(it.id)).push(it); }
    await Promise.all([...by.keys()].map(id => fetchProp(id).catch(e => { console.warn('build:', e.message); by.delete(id); })));
    const placed = [];
    for (const [id, list] of by) {
      const r = await fetchProp(id), info = r.info, mine = [];
      for (const it of list) {
        toMatrix(it.matrix || it, M); placed.push({ it, info, M: M.clone() });
        if (o.lights !== false && it.light !== 0) for (const l of info.lights || []) lights.push(xformLight(l, M, it.light ?? 1));
        if (o.fx !== false && r.flames) for (const f of info.fx || []) { const p = f.pos || info.sockets?.[f.socket]; if (p) mine.push({ ...f, socket: undefined, pos: new THREE.Vector3(...p).applyMatrix4(M).toArray() }); }
        if (info.solid !== false) for (const c of info.colliders || []) colliders.push(xformCollider(c, M));
      }
      let flames;
      if (mine.length) {
        parent.updateWorldMatrix(true, false);
        const F = makeFx(engine, mine, parent, { max: budget });
        if (F.list.length) { flames = false; budget -= F.list.length; parts.push(F); }
      }
      const tints = list.some(i => i.tint) ? list.map(i => i.tint || [1, 1, 1]) : null;
      if (list.length >= TUNING.instanceMin || o.instanced) {
        const g = instance(id, list.map(i => i.matrix || i), { tints, lod: o.lod, bake: o.bake, flames }); parent.add(g); await g.ready; parts.push(g);
      } else for (const it of list) {
        const p = await prop(id, { lights: false, fx: false, flames, tint: it.tint, lod: o.lod, lit: o.lit });
        toMatrix(it.matrix || it, M).decompose(p.position, p.quaternion, p.scale); parent.add(p); parts.push(p.userData.build);
      }
    }
    if (o.contact !== false && tier(TUNING.contactShadows, engine.q)) { const c = contactShadows(engine, placed); if (c) { parent.add(c); parts.push(c.userData); } }
    const L = makeLights(engine, lights, { parent });
    return { lights: L.list, colliders, placed, dispose() { parts.forEach(p => p.dispose()); L.dispose(); } };
  }

  function dress(desc) {
    const root = new THREE.Group(); root.name = 'dressing';
    const h = { root, items: [], lights: [], colliders: [], marks: {}, paths: [] };
    let pop = null, dead = false, wear = null;
    const res = desc.items ? { items: desc.items, marks: {}, paths: desc.paths || [] } : plan(desc);
    h.items = res.items; h.marks = res.marks || {}; h.paths = res.paths || [];
    const parent = desc.parent === undefined ? engine.scene : desc.parent; parent?.add(root);
    h.ready = (async () => {
      pop = await populate(h.items, root, desc);
      if (dead) { pop.dispose(); return h; }
      h.lights = pop.lights; h.colliders = pop.colliders;
      if (h.paths.length && desc.layers?.wear !== 0 && desc.layers?.wear !== false && engine.q.level > 0) { wear = wearPaths(engine, h.paths, desc.y || 0); if (wear) root.add(wear); }
      engine.impl?.invalidate?.();
      return h;
    })();
    // awaitable: drop `then` before resolving, or the promise would adopt the handle again
    h.then = (a, b) => { h.then = undefined; return h.ready.then(a, b); };
    h.show = on => { root.visible = on; };
    h.dispose = () => { dead = true; pop?.dispose(); wear?.userData.dispose?.(); root.removeFromParent(); };
    return h;
  }

  // ------------------------------------------------------------ system
  let acc = 1; const camPos = new THREE.Vector3();
  const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  const system = engine.add({
    update(dt) {
      acc += dt; if (acc < TUNING.lodCheckS) return; acc = 0;
      const t = now(); engine.camera.getWorldPosition(camPos);
      for (const e of live) e.update(camPos);
      stats.updateMs = now() - t;
    },
    setTier() { for (const e of live) e.tier?.(); acc = 1; },
    dispose() { api.dispose(); },
  });

  const api = {
    engine, catalog, base, backend, options,
    async load(ids) { const list = [].concat(ids).flatMap(q => (typeof q === 'string' && (catalog.has(q) || !/[#*]/.test(q)) ? [q] : catalog.list(q).map(e => e.id))); await Promise.all(list.map(fetchProp)); return list; },
    list: q => catalog.list(q), info: id => catalog.get(id) || loaded.get(id)?.info || null, has: id => catalog.has(id),
    register(id, url, info = {}) { catalog.add([{ ...info, id, src: url }]); },
    prop, spawn, instance, dress, plan, populate, recipes: () => Object.keys(RECIPES),
    scene: (path, o) => loadScene(api, path, o),
    refresh() { acc = 1; system.update(0); },
    trim(keep = () => false) {
      const k = typeof keep === 'function' ? keep : id => keep.includes(id);
      for (const [id, r] of loaded) if (!k(id) && r.geom) { r.geom.dispose(); r.mats.forEach(m => m.dispose()); loaded.delete(id); stats.props--; }
      assets.trim?.(p => !p.startsWith(base) || [...loaded.keys()].some(id => p.includes(id)) || p.endsWith('catalog.bin'));
    },
    stats: () => ({ ...stats, texMB: +(stats.texBytes / 1048576).toFixed(1), live: live.size }),
    dispose() { live.clear(); for (const r of loaded.values()) { r.geom?.dispose(); r.mats?.forEach(m => m.dispose()); } loaded.clear(); engine.remove(system); if (engine.services.build === api) delete engine.services.build; },
    _materials: materials, _textures: textures, _fetch: fetchProp,
  };
  engine.services.build = api;
  return api;
}

export function xformLight(l, M, k = 1) {
  const o = { ...l, intensity: (l.intensity ?? 5) * k }, P = v => new THREE.Vector3(...v).applyMatrix4(M).toArray(), D = v => new THREE.Vector3(...v).transformDirection(M).toArray();
  o.pos = P(l.pos); if (l.to) o.to = P(l.to); if (l.dir) o.dir = D(l.dir); if (l.up) o.up = D(l.up); if (l.target) o.target = P(l.target);
  return o;
}
export function xformCollider(c, M) {
  const e = M.elements, yaw = Math.atan2(e[8], e[10]), s = Math.hypot(e[0], e[1], e[2]);
  const o = { ...c, c: new THREE.Vector3(...c.c).applyMatrix4(M).toArray() };
  if (c.type === 'box') { o.h = c.h.map(v => v * s); o.yaw = (c.yaw || 0) + yaw; } else { o.r = c.r * s; if (c.h) o.h = c.h * s; }
  return o;
}
