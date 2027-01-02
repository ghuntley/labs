// Browser side of the quest kit: turns Geo builds into meshes and gives set views a common frame.
import * as THREE from '../../../vendor/three.module.min.js';
import { Geo, IDS, rgb, remap } from './geo.js';
import { plan, spare, FLAT } from './slots.js';
import { MATS } from './mats.js';
import { rng, damp, clamp } from '../../../core/math.js';
import { Atlas } from './paint.js';

export { Geo, THREE };
export const lodOf = q => [0.2, 0.5, 0.8, 1, 1][q?.detail ?? 3] ?? 1;

// ------------------------------------------------------------------ meshes
let table = null;
function indexMap(R) { if (!table) table = Uint8Array.from(IDS.map(id => R.kit.index(id))); return table; }

// ------------------------------------------------------------------ texture slots
// The shared kit frees texture slots only between chapters, so a chapter that visits several sets
// would run out. Each set starts a fresh round when the renderer allows it.
let release = null, slots = null;
export async function prepare(R) {
  if (!R.kit) return;
  if (R.kit.trim) { R.kit.trim(); return; }
  release ||= import('../../../gfx/materials.js').then(m => m.kitTrim || (() => {}), () => () => {});
  (await release)();
  // Whatever outlives the last set keeps its textures.
  R.kit.use([...usedIn(R.scene, R.kit)]);
}
export const abandon = () => { slots = null; };
// The light rig of the set on show, for props that arrive later.
let live = null;
export const liveRig = () => live;
function usedIn(root, kit) {
  const seen = new Uint8Array(256), done = new Set();
  root?.traverse(n => { const a = n.material?.userData?.kit && n.geometry?.attributes?.s3m; if (!a || done.has(a) || !a.normalized) return; done.add(a); for (let i = 0; i < a.array.length; i += 4) seen[a.array[i]] = 1; });
  return new Set(kit.ids.filter((id, i) => seen[i] && !FLAT.has(id)));
}
function dress(fold) {
  const out = [];
  for (const [id, to] of fold) out[MATS[id].i] = { c: MATS[id].mean.map(v => Math.round(v * 255)), glow: id === 'emissive' ? 96 : 0, k: (id === 'glass' || id === 'water') && to === 'gloss' ? 0.73 : 0 };
  return out;
}
// Choose stand-ins so that `area` fits the slots of this tier.
function fit(R, area, shared = new Set()) {
  const n = [...FLAT].every(id => R.kit.ids?.includes(id)) ? R.q?.kit?.[1] : 0, fold = n ? plan(area, n, shared) : new Map();
  return { n, fold, live: new Set([...shared, ...[...area.keys()].map(id => fold.get(id) || id)].filter(id => !FLAT.has(id))) };
}
// Map one build's surfaces onto the kit, claiming slots for them.
function claim(R, ids) {
  const S = slots || fit(R, new Map(ids.map(id => [id, 1])));
  for (const id of ids) {
    if (S.fold.has(id) || S.live.has(id)) continue;
    if (S.n && S.live.size >= S.n - 3) { const to = spare(id, S.live); S.fold.set(id, S.fold.get(to) || to); } else S.live.add(id);
  }
  const index = indexMap(R).slice();
  for (const [id, to] of S.fold) index[MATS[id].i] = R.kit.index(to);
  const use = [...new Set(ids.map(id => S.fold.get(id) || id))].filter(id => !FLAT.has(id));
  R.kit.use(use);
  return { index, fold: S.fold.size ? dress(S.fold) : null, use, key: ids.map(id => S.fold.get(id) || '').join() };
}
export const claimSlots = (R, geo) => (R.kit && !slots?.wait ? claim(R, geo.used ||= geo.ids) : null);

function fallbackMesh(R, part) {
  // Without the batched material (bare engine), split per library id.
  const g = part.geometry, M = g.attributes.s3m, C = g.attributes.s3c, S = g.attributes.s3s, I = g.index.array, by = new Map();
  for (let t = 0; t < I.length; t += 3) { const id = M.array[I[t] * 4]; let l = by.get(id); if (!l) by.set(id, l = []); l.push(I[t], I[t + 1], I[t + 2]); }
  const n = M.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = C.array[i * 4 + 3] ? 1 : 0, mean = MATS[IDS[M.array[i * 4]]].mean, k = 1 - S.array[i * 4 + 2]; for (let j = 0; j < 3; j++) col[i * 3 + j] = ((a ? C.array[i * 4 + j] / 255 : mean[j]) ** 2.2) * k; }
  const ca = new THREE.BufferAttribute(col, 3), out = [];
  for (const [id, l] of by) { const h = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) h.setAttribute(k, g.attributes[k]); h.setAttribute('color', ca); h.setIndex(l); h.boundingSphere = g.boundingSphere; const d = MATS[IDS[id]]; out.push(new THREE.Mesh(h, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.kind === 'metal' ? 0.35 : 0.8, metalness: d.kind === 'metal' ? 0.8 : 0, side: part.layer === 'two' ? THREE.DoubleSide : THREE.FrontSide }))); }
  return out;
}

// Geo -> Group of meshes. o: {chunk, shadow, kit:{moss,grime,wet,glow}, instances:[[x,y,z,ry,s]]}
export function toObject(R, geo, o = {}) {
  const grp = new THREE.Group(); grp.name = o.name || 'geo';
  const kit = R.kit, later = kit && slots?.wait, map = kit && !later ? o.map || claim(R, geo.ids) : null, parts = geo.geometries({ chunk: o.chunk });
  const apply = m => { const done = new Set(); for (const p of parts) if (!done.has(p.M)) { done.add(p.M); remap(p.M, p.C, m.index, m.fold); } };
  if (map) apply(map); else if (later) { geo.areas(later.area, o.instances?.length || 1); later.list.push(apply); }
  for (const part of parts) {
    let meshes;
    if (!kit) meshes = fallbackMesh(R, part);
    else {
      const L = part.layer;
      const mat = L === 'glass' ? R.material('glass', { double: true }) : kit.material({ ...(o.kit || {}), double: L === 'two' || L === 'seetwo', see: L === 'see' || L === 'seetwo' });
      let m;
      if (o.instances) {
        m = new THREE.InstancedMesh(part.geometry, mat, o.instances.length); const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
        o.instances.forEach(([x, y, z, ry = 0, s = 1, rx = 0, rz = 0], i) => { m.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? S.set(...s) : S.setScalar(s))); });
        m.computeBoundingSphere();
      } else m = new THREE.Mesh(part.geometry, mat);
      if (part.windy && kit.depth) m.customDepthMaterial = kit.depth();
      meshes = [m];
    }
    for (const m of meshes) { m.castShadow = o.shadow !== false && part.layer !== 'glow' && part.layer !== 'glass' && part.layer !== 'flat'; m.receiveShadow = true; m.userData.own = true; grp.add(m); }
  }
  return grp;
}
export function disposeObject(o) { o.traverse(n => { if (n.userData.own) { n.geometry?.dispose(); if (n.isInstancedMesh) n.dispose(); } if (n.userData.ownMat) { n.material.map?.dispose(); n.material.dispose(); } }); }

// ------------------------------------------------------------------ Blender models folded into the kit
// GLBs from tests/shrek-the-third/quest/build hold one node per model. Materials are lib_<id> with
// extras {tint, glow, flags, scale, two}; COLOR_0 red carries baked occlusion (1 = open), or with `vc` a colour per vertex and occlusion in alpha.
const models = new Map();
export async function loadModels(R, file) {
  const path = `assets/quest/${file}.glb`, gl = await R.assets.gltf(path);
  gl.scene.updateMatrixWorld(true);
  const uvScale = gl.userData?.uvScale || gl.parser?.json?.extras?.uvScale || 1;
  for (const node of gl.scene.children) {
    const key = node.name; if (models.has(key)) continue;
    const g = new Geo(); // every model is authored around the origin
    node.traverse(n => {
      if (!n.isMesh) return;
      const m = n.material, u = m.userData || {}, id = (m.name || '').replace(/^lib_/, '').split(/__|\./)[0];
      const src = n.geometry, geo = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv', 'color']) { const a = src.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
      if (src.index) geo.setIndex(Array.from(src.index.array));
      geo.applyMatrix4(n.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      g.with({ mat: MATS[id] ? id : 'plain', col: u.tint, glow: u.glow, flags: u.flags || 0, uvK: u.scale || 1, vary: 0, layer: u.two ? 'two' : null, wind: u.wind || 0 }, () => g.add(geo, { flipV: true, uvScale, vc: !!u.vc }));
    });
    g.meta = node.userData || {};
    models.set(key, g);
  }
  return models;
}
export const model = name => { const g = models.get(name); if (!g) throw new Error('model not loaded: ' + name); return g; };
export const hasModel = name => models.has(name);

// ------------------------------------------------------------------ the frame every set view uses
export class Scene {
  constructor(ctx, o = {}) {
    Object.assign(this, { ctx, V: ctx.V, R: ctx.R, root: ctx.root, def: ctx.def, variant: ctx.variant || '', g: ctx.g, q: ctx.q || ctx.R.q, world: ctx.world, fx: ctx.fx });
    this.lod = lodOf(this.q); this.r = rng(o.seed || 11);
    this.geo = new Geo({ seed: o.seed || 11, lod: this.lod, sub: o.sub ?? (this.lod >= 0.5 ? 2 : 0) });
    this.atlas = new Atlas(this.q.detail >= 2 ? 2048 : 1024);
    this.ticks = []; this.props = {}; this.hooks = {}; this.makers = {}; this.owned = []; this.lights = []; this.crowds = []; this.emitters = []; this.trash = [];
    this.kitOpts = o.kit || {}; this.t = 0; this.cache = new Map();
    slots = this.R.kit ? { wait: { area: new Map(), list: [] } } : null;
    this.out = { props: this.props, hooks: this.hooks, scene: this };
  }
  get(id) { return this.g.props.get(id); }
  // Per-beat state written by chapters through play/lib.js `ctl(g)`.
  get ctl() { return this.g.props.get('ctl')?.data || {}; }
  // Smoothed follower of a ctl value: const f = S.ease('door', 0, 5); f() each frame.
  ease(key, def = 0, k = 5) { let v = null; return dt => { const to = this.ctl[key] ?? def; v = v === null || this.ctl.snap ? to : damp(v, to, k, dt); return v; }; }
  // A group shown only while ctl[key] (or its default) is truthy.
  toggle(key, ob, def = false) { const f = () => { ob.visible = !!(this.ctl[key] ?? def); }; f(); this.tick(f); return ob; }
  // Ground decal from the atlas.
  stain(it, x, y, z, s, rot = 0, o = {}) { const c = Math.cos(rot) * s / 2, n = Math.sin(rot) * s / 2, Y = (a, b) => [x + a, (typeof y === 'function' ? y(x + a, z + b) : y) + 0.02, z + b]; this.atlas.quad(it, Y(-c + n, n + c), Y(c + n, -n + c), Y(c - n, n - c), Y(-c - n, -n - c), { decal: true, ...o }); }
  // Custom pickups and held items drawn from kit models.
  kitPickup(p) { const name = p.q; if (!name) return null; const g = sharedGeo(name, { v: p.v }, this.lod); if (!g) return null; const ob = toObject(this.R, g), grp = new THREE.Group(), bb = new THREE.Box3().setFromObject(ob), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()); this.rig?.apply(ob); ob.position.sub(c); grp.add(ob); grp.scale.setScalar((p.fit || 0.7) / Math.max(sz.x, sz.y, sz.z, 0.01)); return grp; }
  newGeo(o = {}) { return new Geo({ seed: o.seed || 5, lod: o.lod ?? this.lod, ...o }); }
  // Cached small model built once per set.
  proto(key, fn, o) { let g = this.cache.get(key); if (!g) { g = this.newGeo(o); fn(g); this.cache.set(key, g); } return g; }
  object(geo, o = {}) { const ob = toObject(this.R, geo, { kit: this.kitOpts, ...o }); if (this.rig && o.rig !== false) this.rig.apply(ob); this.owned.push(ob); return ob; }
  // Build a standalone object.
  make(fn, o = {}) { const g = this.newGeo(o); fn(g); if (o.ao) g.bakeAO(o.ao); const ob = this.object(g, o); ob.userData.lights = g.lights; return ob; }
  add(ob, x = 0, y = 0, z = 0, ry = 0) { ob.position.set(x, y, z); ob.rotation.y = ry; this.root.add(ob); return ob; }
  inst(geo, list, o = {}) { if (!list.length) return null; const ob = this.object(geo, { ...o, instances: list }); this.root.add(ob); return ob; }
  tick(fn) { this.ticks.push(fn); return fn; }
  on(name, fn) { this.hooks[name] = fn; }
  // A moving part bound to prop `id`.
  prop(id, fn, o = {}) { const ob = fn.isObject3D ? fn : this.make(fn, o); this.props[id] = ob; this.root.add(ob); return ob; }
  // Props created at run time with data.make = name.
  maker(name, fn) { this.makers[name] = fn; }

  // Intensities here are in a gentle scale; K maps them onto physical falloff.
  light(pos, o = {}) {
    const K = o.type === 'spot' ? 6 : 2.2, { fx, scale, o: _o, ...rest } = o; void fx; void scale; void _o;
    const L = this.R.addLight({ pos, color: '#ffb870', range: 10, ...rest, intensity: (o.intensity ?? 12) * K }); L.base = L.intensity; if (!L.set) L.set = p => { if (p.pos) L.position.fromArray(p.pos); if (p.target) L.target?.position.fromArray(p.target); if (p.color) L.color.set(p.color); if (p.intensity !== undefined) L.intensity = p.intensity; if (p.visible !== undefined) L.visible = p.visible; return L; }; L.level = k => { L.intensity = L.base * k; return L; }; L.power = v => { L.intensity = v * K; return L; };
    this.lights.push(L); return L;
  }
  volume(o) { return this.R.addVolume(o); }
  emit(name, o) { try { const e = this.fx.emit(name, o); this.emitters.push(e); return e; } catch { return { set() {}, stop() {} }; } }
  kitProp(kind, x, y, z, ry = 0, o = {}) { const p = this.world.prop(kind, o); p.position.set(x, y, z); p.rotation.y = ry; if (o.s) p.scale.multiplyScalar(o.s); this.root.add(p); return p; }
  // Static dressing from the shared prop library, merged at the end. False when that library is missing.
  get shared() { return !!(this.world?.batch && this.world.variants && this.R.kit); }
  dress(kind, x, y, z, yaw = 0, scale = 1, o = {}) { if (!this.shared) return false; (this.dressing ||= []).push({ kind, x, y, z, yaw, scale, ...o }); return true; }
  scatter(kind, list, o) { if (!list.length) return null; const p = this.world.scatter(kind, list, o); this.root.add(p); return p; }
  // Wear from the shared decal library, gathered into one draw. Skipped on the bare engine.
  decal(kind, pos, o = {}) { if (this.world?.decals) (this.decals ||= []).push({ kind, pos, ...o }); }
  // n floor decals of mixed kinds inside [x0, z0, x1, z1]. o: {y, height, size:[a,b], opacity, ok(x,z)}
  wear(kinds, [x0, z0, x1, z1], n, o = {}) {
    if (!this.world?.decals) return; const r = this.wr ||= rng(404), [a, b] = o.size || [1.2, 2.6], H = o.height || (o.y === undefined ? this.def.terrain : null);
    for (let i = 0, k = 0; i < n * 4 && k < n; i++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (o.ok && !o.ok(x, z)) continue; k++; this.decal(kinds[k % kinds.length], [x, H ? H(x, z) : o.y || 0, z], { size: r.range(a, b), opacity: o.opacity ?? 0.8, ...(H ? { height: H } : {}) }); }
  }
  // Background crowd. spots: [[x,y,z,yaw]]
  crowd(kind, spots, anim = 'idle', o = {}) {
    const n = Math.max(1, Math.round(spots.length * Math.min(1, (0.35 + 0.65 * (this.q.crowd ?? 1)) * (o.k || 1))));
    const pick = n >= spots.length ? spots : Array.from({ length: n }, (_, i) => spots[Math.floor(i * spots.length / n)]);
    let c; try { c = this.ctx.cast.crowd(pick.length, { kind, anim, seed: o.seed || 3, scaled: true, ...o }); } catch (e) { console.warn('crowd', e); return { play() {}, object: new THREE.Group() }; }
    pick.forEach((s, i) => c.set(i, [s[0], s[1], s[2]], s[3] || 0)); c.play(anim); c.anim0 = c.now = anim; c.spots = pick;
    this.root.add(c.object); this.crowds.push(c);
    c.go = a => { if (a && a !== c.now) { c.now = a; c.play(a); } };
    return c;
  }
  // Painted surface from the atlas: returns a placer. draw(ctx2d, w, h).
  art(key, w, h, draw) { return this.atlas.add(key, w, h, draw); }

  // Finish static geometry and return the view object.
  async done(o = {}) {
    if (o.ao !== false && this.lod >= 0.5) this.geo.bakeAO({ ground: this.def.terrain || (this.def.floor ?? undefined), ...(o.ao || {}) });
    if (slots?.wait) {
      const W = slots.wait; this.geo.areas(W.area);
      await this.R.ready?.();
      slots = fit(this.R, W.area, this.R.kit.ids ? usedIn(this.root, this.R.kit) : undefined);
      const m = claim(this.R, [...W.area].sort((a, b) => b[1] - a[1]).map(e => e[0]));
      for (const f of W.list) f(m);
    }
    const stat = this.object(this.geo, { chunk: o.chunk, name: 'static' }); this.root.add(stat); this.static = stat;
    for (const l of this.geo.lights) { if (l.fx) this.emit(l.fx, { pos: l.at || l.pos, scale: l.scale || 1, ...(l.o || {}) }); if (l.intensity !== 0) this.light(l.pos, l); }
    this.geo = null; this.cache.clear();
    if (this.dressing?.length) { const b = this.world.batch(this.dressing, { cell: o.chunk || 40, ...o.dress }); this.root.add(b); await b.userData.ready; this.rig?.apply(b); this.trash.push({ dispose: () => b.userData.dispose?.() }); }
    if (this.decals) { const d = this.world.decals(this.decals); if (d) { this.root.add(d); if (this.rig) { await d.userData.ready; this.rig.apply(d, true); } } }
    const art = this.atlas.build(this.R); if (art) { this.root.add(art); this.owned.push(art); this.rig?.apply(art, true); }
    for (const c of this.cards || []) c.build();
    for (const h of this.heroes || []) h.build(o.chunk);
    if (this.rig) live = this.rig;
    const self = this;
    return Object.assign(this.out, {
      pickup: p => self.kitPickup(p),
      prop(p) { const mk = p.data?.make && self.makers[p.data.make]; return mk ? mk(p) : null; },
      update(dt, rdt, g) { self.g = g; const gap = self.gt === undefined ? 0 : g.time - self.gt; self.gt = g.time; if (gap > dt + 0.1) dt = Math.min(gap, 5); self.t += dt; for (const f of self.ticks) f(dt, g, rdt); for (const c of self.crowds) c.update?.(dt); o.update?.(dt, g, rdt); },
      dispose() { o.dispose?.(); slots = null; if (live === self.rig) live = null; for (const pk of self.V?.pickups?.values() || []) pk.removeFromParent(); for (const e of self.emitters) e.stop?.(); for (const c of self.crowds) c.dispose?.(); for (const ob of self.owned) disposeObject(ob); for (const t of self.trash) t.dispose?.(); },
      ...o.extra,
    });
  }
}

// Shared run-time models (registered by kit/props.js).
export const SHARED = {};
const sharedCache = new Map();
export function sharedGeo(name, data = {}, lod = 1) {
  const key = name + JSON.stringify(data.v ?? '') + lod; let g = sharedCache.get(key);
  if (!g) { g = hasModel(name) ? model(name) : SHARED[name] ? (g => (SHARED[name](g, typeof data.v === 'object' ? data.v : {}), g))(new Geo({ lod, seed: 3 })) : null; if (g) sharedCache.set(key, g); }
  return g;
}
export { damp, clamp, rgb };
