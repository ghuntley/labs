// Loads baked sets and drives their light.
import * as THREE from '../three.js';
import * as assets from '../core/assets.js';
import { readPack } from '../core/pack.js';
import { hasMaterial } from '../core/engine.js';
import { loadGeometry, setLod, lodCount } from '../core/geo.js';
import { luminance } from '../core/lighting.js';
import { decodeVolume, decodeVertexLight, decodeRefs, decodeRGBE, present } from './format.js';
import { Field, linearSH } from './volume.js';
import { LOOKS } from '../core/descriptors.js';
import { loadLightmap, equirect, loadBackdrop, loadLogImage, dataTex } from './textures.js';
import { TUNING } from './tuning.js';
import { Mixer, texelPositions, mixPano, panoMixer, shrinkPano, lerp3, flickers, stepFlicker } from './mix.js';

const fetchPack = async p => readPack(await assets.bytes(p));   // uncached: sets own and free their data
const box3 = b => new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));

export async function loadManifest(dir) { return (await fetchPack(dir + 'set.bin')).meta; }

// Everything one lighting variant holds.
// o.surfaces === false skips lightmaps and vertex light; o.probes === false skips reflection probes.
export async function loadLighting(dir, file, tier, refs = null, o = {}) {
  const pk = await fetchPack(dir + file), m = pk.meta;
  const hasSun = !!m.sun && !m.sun.baked;
  const field = new Field({ volumes: (m.volumes || []).map(v => decodeVolume(pk, v)), keys: m.keys, avg: m.avg, ref: m.ref, hasSun,
    ambient: !m.indoor && m.sky ? m.sky.sh : null, maxKeys: TUNING.maxKeys });
  if (m.sky) field.far = { up: m.sky.up, down: m.sky.down };
  const surf = o.surfaces !== false;
  const maps = await Promise.all((surf ? m.lightmaps || [] : []).map(e => loadLightmap(dir, e, { max: tier.lightmapPx, directional: tier.dir })));
  const probes = tier.probes && o.probes !== false ? await Promise.all((m.probes || []).map(async p => ({ ...p, data: await loadLogImage(dir + p.file, p.scale) }))) : [];
  const back = m.sky?.file && m.sky.visible !== false ? await loadBackdrop(dir + m.sky.file, m.sky.range, Math.max(512, tier.lightmapPx)) : null;
  const img = (name, e) => ({ width: e.w, height: e.h, rgb: decodeRGBE(pk.arrays[name]) });
  return { meta: m, field, maps, vlight: surf ? decodeVertexLight(pk, refs) : null, hasSun,
    sky: m.sky ? img('sky', m.sky) : null, backdrop: back, probes,
    bytes: pk.buf.byteLength + maps.reduce((s, x) => s + x.bytes, 0),
    dispose() { for (const b of maps) { b.map.dispose(); b.dirMap?.dispose(); } } };
}
export { fetchPack };

// One geometry per material group, sharing vertex buffers.
function split(desc, pk) {
  const g = loadGeometry(pk, { mesh: desc }), n = g.userData.groups.length, out = [];
  for (let i = 0; i < n; i++) {
    let s = g;
    if (n > 1) {
      s = new THREE.BufferGeometry();
      for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
      s.setIndex(g.index); s.boundingBox = g.boundingBox; s.boundingSphere = g.boundingSphere;
      const lods = g.userData.lodGroups.map(l => l[i]);
      s.userData = { lods, lodGroups: lods.map(l => [l]), lodErr: g.userData.lodErr, groups: [g.userData.groups[i]], lod: 0 };
      setLod(s, 0);
    }
    s.clearGroups();
    out.push({ geometry: s, mat: desc.mats ? desc.mats[i] : +g.userData.groups[i].material });
  }
  return out;
}

export function setVertexLight(g, vl, v0) {
  const n = g.attributes.position.count;
  let a = g.attributes.bakeLight, d = g.attributes.bakeDir;
  if (!a) { g.setAttribute('bakeLight', a = new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('bakeDir', d = new THREE.BufferAttribute(new Float32Array(n * 3), 3)); }
  a.array.set(vl.light.subarray(v0 * 4, (v0 + n) * 4)); d.array.set(vl.dir.subarray(v0 * 3, (v0 + n) * 3));
  a.needsUpdate = d.needsUpdate = true;
}

// Largest texture side at which a set's textures fit in `budget` bytes.
export function textureCap(dims, max, budget) {
  const cost = c => dims.reduce((s, [w, h]) => { const k = Math.min(1, c / Math.max(w, h)); return s + w * h * k * k * 5.33; }, 0);
  let c = max;
  while (c > 128 && cost(c) > budget) c = Math.max(128, Math.round(c * 0.8));
  return c;
}

const col = c => new THREE.Color().setRGB(c[0], c[1], c[2]);

// Hands a kit material a new bake. Swapping only the textures of an unchanged program can leave the old ones bound,
// so in that case the bake is detached first.
const boundTo = new WeakMap();
export function kitBake(m, b) {
  const k = m.userData.kit, was = boundTo.get(m);
  if (was && b && was.map && b.map && (was.map !== b.map || was.dirMap !== b.dirMap)) k.setBake(null);
  k.setBake(b); boundTo.set(m, b ? { map: b.map, dirMap: b.dirMap } : null);
}
export const noteBake = (m, b) => { if (b) boundTo.set(m, { map: b.map, dirMap: b.dirMap }); };

const lerp = (a, b, t) => a + (b - a) * t;
const comfortOf = e => { const v = e.comfort?.flash; return v === undefined || v === null ? 1 : +v || 0; };

// What a variant says about the set itself, over what the manifest says.
export function facts(man, L, variant) {
  const m = L.meta, only = a => (a || []).filter(e => !e || typeof e !== 'object' || present(e, variant));
  return { marks: m.marks ? { ...man.marks, ...m.marks } : man.marks || {}, cameras: m.cameras ? { ...man.cameras, ...m.cameras } : man.cameras || {},
    data: m.data ? { ...man.data, ...m.data } : man.data || {}, colliders: only(m.colliders || man.colliders), portals: only(m.portals || man.portals), fx: only(m.fx || man.fx) };
}

export class BakedSet {
  constructor(api, dir, man, o) {
    this.api = api; this.engine = api.engine; this.dir = dir; this.man = man; this.o = o;
    this.id = man.id; this.variants = Object.keys(man.variants); this.variant = null;
    this.root = new THREE.Group(); this.root.name = 'set:' + man.id;
    if (o.position) this.root.position.fromArray(o.position.toArray ? o.position.toArray() : o.position);
    if (o.yaw) this.root.rotation.y = o.yaw;
    this.root.updateMatrixWorld(true);
    this.moved = !!(o.position || o.yaw); this.inv = this.root.matrixWorld.clone().invert();
    this.bounds = box3(man.bounds).applyMatrix4(this.root.matrixWorld);
    this.marks = man.marks || {}; this.colliders = man.colliders || []; this.cameras = man.cameras || {}; this.portals = man.portals || []; this.data = man.data || {};
    this.lights = []; this.exposure = 1; this.intensity = o.intensity ?? 1; this.gain = this.intensity;
    this.parts = []; this.tags = {}; this.mats = new Map(); this.owned = []; this.handles = []; this.fx = []; this.cache = new Map();
    this.groups = {}; this.vparts = []; this.flick = []; this.time = 0; this.on = o.active !== false; this.ticket = 0; this.probeHandles = [];
    this.mixer = new Mixer({
      grid: () => this.grid(),
      vertices: () => this.vparts,
      show: b => this.showBake(b),
      stable: () => this.stable,
      showVolume: (V, i, hasSun) => this.showVolume(V, i, hasSun),
      volumeIndex: () => Math.max(0, Math.min(this.vi || 0, this.L.field.volumes.length - 1)),
    });
  }

  async init(variant) {
    const v = this.man.variants[variant];
    if (!v) throw new Error(`light: set ${this.id} has no variant ${variant}`);
    const geo = await fetchPack(this.dir + v.geo); this.refs = decodeRefs(geo);
    const L = await this.lighting(variant);
    this.geo = geo; this.geoBytes = geo.buf.byteLength; this.L = L;
    const surf = this.engine.services.surface, ids = [...new Set(geo.meta.materials.filter(m => m.surface).map(m => m.surface))];
    if (surf && ids.length) await surf.load(ids);
    await this.loadTextures();
    if (this.api.own) this.shading = new this.api.gl.Shading(this.engine, this.api.tier, { direct: 0, localSpec: 0, sun: this.o.sun || 'auto', debug: this.api.options.debug, ...this.o.shading });
    this.variant = variant;
    this.applyField();
    if (!this.shading && L.maps[0]) {
      const b = L.maps[0], copy = t => t && dataTex({ w: t.image.width, h: t.image.height, data: t.image.data.slice() });
      this.stable = { ...b, map: copy(b.map), dirMap: copy(b.dirMap) };
    }
    this.build();
    this.mixer.L = L; this.mixer.shown = this.bound = L.maps[0] || null;
    if (this.intensity !== 1) this.applyGain(this.intensity);
    this.applyFacts();
    if (this.o.parent !== null) (this.o.parent || this.engine.scene).add(this.root);
    if (this.on) this.enter(); else this.root.visible = false;
    return this;
  }
  lighting(variant) {
    if (!this.cache.has(variant)) {
      const job = loadLighting(this.dir, this.man.variants[variant].light, this.api.tier, this.refs);
      job.catch(() => this.cache.delete(variant));
      this.cache.set(variant, job);
    }
    return this.cache.get(variant);
  }
  // Fetches a variant ahead of a switch, so that setVariant starts at once.
  async preload(name) {
    this.check(name); (this.held ||= new Set()).add(name);
    const L = await this.lighting(name);
    for (const M of [L, this.L]) if (M.maps[0]) this.mixer.prepare(M);
    return this;
  }
  check(name) { if (!this.man.variants[name]) throw new Error(`light: set ${this.id} has no variant ${name}; it has ${this.variants.join(', ')}`); }
  async loadTextures() {
    this.tex = {};
    const jobs = [], q = this.engine.q, lite = q.level === 0, want = new Map();
    for (const m of this.geo.meta.materials) for (const [k, f] of Object.entries(m.maps || {})) {
      const srgb = k === 'map' || k === 'emissiveMap';
      if (!lite || srgb) want.set(f + srgb, { f, srgb });
    }
    const cap = textureCap([...want.values()].map(w => this.geo.meta.tex?.[w.f]).filter(Boolean), q.tex, (this.o.texMB ?? q.texMB * TUNING.texShare) * 1048576);
    for (const [key, { f, srgb }] of want) {
      this.tex[key] = true; jobs.push(assets.texture(this.dir + f, { srgb, max: cap }).then(t => { this.tex[key] = t; }, () => { this.tex[key] = null; }));
    }
    await Promise.all(jobs);
  }
  toWorld(p) { return new THREE.Vector3().fromArray(p).applyMatrix4(this.root.matrixWorld); }
  dirToWorld(d) { return new THREE.Vector3().fromArray(d).transformDirection(this.root.matrixWorld); }

  bakeFor(lit) {
    if (lit === 'lightmap') return this.L.maps[0] ? this.stable || this.L.maps[0] : null;
    if (lit === 'vertex' && this.L.vlight) return this.vbake ||= { vertex: true, hasSun: this.L.vlight.hasSun, ao: 0.5 };
    return null;
  }
  grid() {
    if (this._grid === undefined) {
      const parts = this.parts.filter(p => p.lit === 'lightmap').map(p => {
        const g = p.mesh.geometry, [s, c] = g.userData.lods?.[0] || [0, g.index.count];
        return { pos: g.attributes.position.array, uv: g.attributes.uv1.array, index: g.index.array.subarray(s, s + c) };
      });
      this._grid = parts.length ? texelPositions(parts) : null;
    }
    return this._grid;
  }

  // ---- emission
  emitOf(group, L = this.L) {
    const m = L.meta, g = group ? (L.field.groups[group] ?? 1) * (L.field.flick[group] ?? 1) : 1;
    return (m.emit ?? 1) * (group ? Math.sqrt(Math.max(0, m.groups?.[group] ?? 1)) * g : 1);
  }
  refreshEmit(only) {
    const f = this.mixer.fade, at = g => f ? lerp(this.emitOf(g, f.from), this.emitOf(g), f.to.field.mix?.t ?? 1) : this.emitOf(g);
    for (const m of this.owned) {
      const e = m.userData.klEmit; if (!e || e.fixed || (only && !only.has(e.group))) continue;
      if (e.std) { const k = at(e.group); if (m.emissiveIntensity !== undefined) m.emissiveIntensity = k; else m.userData.kit?.set?.('emissiveIntensity', k); continue; }
      const k = at(null), c = e.base.map(x => x * k);
      if (m.userData.kit?.set) m.userData.kit.set('color', c); else if (m.color) m.color.setRGB(...c);
    }
  }

  material(i, lit, colors) {
    const key = `${i}|${lit}|${colors}`;
    if (this.mats.has(key)) return this.mats.get(key);
    const d = this.geo.meta.materials[i], E = this.engine, bake = this.bakeFor(lit), surf = E.services.surface;
    let m;
    const own = !!this.shading;
    if (d.surface && surf) {
      // unique: this set rebinds its own bake, which a material shared with another set must not see
      m = surf.material(d.surface, { ...d.params, ...(colors ? { vertexColors: true } : {}), unique: true, ...(!own && bake ? { bake } : {}) });
      this.owned.push(m);
      if (own) this.shading.bind(m, bake);
    } else {
      const p = { ...d.params }, T = k => d.maps?.[k] ? this.tex[d.maps[k] + (k === 'map' || k === 'emissiveMap')] || null : null;
      if (d.surface) { p.color = d.avg; p.roughness = d.roughness; p.metalness = d.metalness; delete p.tint; delete p.emissive; }
      for (const k of Object.keys(d.maps || {})) { const t = T(k); if (t) p[k] = t; }
      if (p.doubleSide) p.side = THREE.DoubleSide;
      delete p.doubleSide;
      if (colors) p.vertexColors = true;
      const fam = d.surface ? 'standard' : d.family || 'standard';
      const emit = this.L.meta.emit ?? 1;
      const grouped = d.kind === 'emissive' && d.group;
      if (grouped) { if (p.map && p.emissive) p.emissiveMap ||= p.map; p.roughness ??= 0.6; }
      if (!grouped && (d.kind === 'emissive' || d.kind === 'unlit' || d.kind === 'backdrop')) {
        const c = (p.emissive || p.color || [1, 1, 1]).map(x => x * (d.kind === 'unlit' ? 1 : emit)), map = p.emissiveMap || p.map || null;
        if (!own && hasMaterial(E.backend, 'unlit')) m = E.material('unlit', { color: c, map, side: p.side, vertexColors: p.vertexColors });
        else if (this.api.gl) m = this.api.gl.unlit({ color: c, map, side: p.side, vertexColors: p.vertexColors });
        else m = E.material('standard', { color: [0, 0, 0], emissive: c, emissiveMap: map });
        m.userData.klEmit = { base: p.emissive || p.color || [1, 1, 1], fixed: d.kind === 'unlit' };
      } else {
        if (d.kind === 'glass') {
          if (!own && hasMaterial(E.backend, 'glass')) m = E.material('glass', { tint: p.color, opacity: p.opacity, rough: p.roughness, ...p });
          else Object.assign(p, { transparent: true, opacity: p.opacity ?? 0.12, roughness: Math.min(p.roughness ?? 0.05, 0.3), metalness: 0, depthWrite: false, side: THREE.DoubleSide, color: (p.color || [1, 1, 1]).map(x => x * 0.1), map: null });
        }
        if (d.kind === 'decal') Object.assign(p, { transparent: true, depthWrite: false });
        if (!m) {
          if (p.emissive) { p.emissiveIntensity = this.emitOf(d.group); }
          const custom = !grouped && fam !== 'standard' && fam !== 'surface' && hasMaterial(E.backend, fam);
          if (own && !custom) {
            const q = { ...p };
            if (q.ormMap) { q.roughnessMap = q.metalnessMap = q.ormMap; if (!d.noAO) q.aoMap = q.ormMap; }
            if (this.engine.q.level === 0 && d.maps?.ormMap) { q.metalness = 0; q.roughness = 0.7; }
            m = this.api.gl.standard(q);
            // glTF normal maps with derivative tangents
            if (m.normalMap) m.normalScale.y = -Math.abs(m.normalScale.y);
          } else {
            const q = { ...p, bake: own ? undefined : bake || undefined };
            if (q.ormMap) { q.roughnessMap ||= q.ormMap; q.metalnessMap ||= q.ormMap; if (!d.noAO) q.aoMap ||= q.ormMap; }
            if (d.kind === 'foliage') q.translucency ??= 0.4;
            if (custom) {
              // other families (build's `prop`) read the description in its authored form
              Object.assign(q, { kind: d.cloth ? 'cloth' : d.kind, avg: d.avg });
              if (d.params.doubleSide) q.doubleSide = true;
              if (q.translucency) q.transmission ??= q.translucency;
            } else {
              if (d.cloth) { const a = d.avg || [0.3, 0.3, 0.3]; q.sheen ??= 0.5; q.sheenRoughness ??= 0.5; q.sheenColor ??= a.map(v => v * 0.8 + 0.08); }
              delete q.ormMap; delete q.transmission; q.avg = d.avg;
              if (q.normalMap && this.api.options.flipNormalY !== false && !Array.isArray(q.normalScale)) { const k = q.normalScale ?? 1; q.normalScale = [k, -k]; }
            }
            m = E.material(custom ? fam : 'standard', q);
            if (!custom && m.normalMap && m.isMeshStandardMaterial && this.api.options.flipNormalY !== false && !m.userData.kit) m.normalScale.set(q.normalScale[0], q.normalScale[1]);
          }
          if (p.emissive) m.userData.klEmit = { std: true, group: d.group };
          if (own) { m.userData.klX = d.kind === 'foliage' || p.translucency ? { trans: true } : {}; this.shading.bind(m, bake, m.userData.klX); }
        }
      }
      m.userData.avg ||= d.avg;
      this.owned.push(m);
    }
    m.userData.klLit = lit;
    if (!own) noteBake(m, bake);
    this.mats.set(key, m);
    return m;
  }

  build() {
    const G = this.geo.meta, q = this.engine.q;
    for (const ch of G.chunks) {
      const parts = split(ch.mesh, this.geo);
      if (ch.lit === 'vertex' && this.refs) {
        const g0 = parts[0].geometry, n = g0.attributes.position.count;
        const light = new THREE.BufferAttribute(new Float32Array(n * 4), 4), dir = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
        if (this.L.vlight) { light.array.set(this.L.vlight.light.subarray(ch.v0 * 4, (ch.v0 + n) * 4)); dir.array.set(this.L.vlight.dir.subarray(ch.v0 * 3, (ch.v0 + n) * 3)); }
        for (const p of parts) { p.geometry.setAttribute('bakeLight', light); p.geometry.setAttribute('bakeDir', dir); }
        const P = g0.attributes.position.array, N = g0.attributes.normal.array;
        this.vparts.push({ light, dir, v0: ch.v0, at: 0, count: n, pos: (i, o) => { for (let k = 0; k < 3; k++) o[k] = P[i * 3 + k] + N[i * 3 + k] * 0.15; return o; } });
      }
      let parent = this.root;
      if (ch.tag) { parent = this.tags[ch.tag] ||= Object.assign(new THREE.Group(), { name: ch.tag }); this.root.add(parent); }
      for (const { geometry, mat } of parts) {
        const d = G.materials[mat], mesh = new THREE.Mesh(geometry, this.material(mat, ch.lit, !!geometry.attributes.color));
        const solid = !['glass', 'decal', 'unlit', 'backdrop'].includes(d.kind);
        mesh.castShadow = solid && ch.cast !== false; mesh.receiveShadow = solid;
        mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        mesh.userData.kit = { static: true };
        // batches share buffers and vertex light is tied to vertex order, so relief data comes from the baker only
        if (!geometry.attributes.relief0) mesh.userData.relief = false;
        parent.add(mesh);
        this.parts.push({ mesh, detail: ch.detail || 0, sphere: geometry.boundingSphere, lit: ch.lit, scope: ch.variants ? ch : null });
      }
    }
    const I = this.geo.arrays.inst, M = new THREE.Matrix4();
    for (const it of G.instances || []) for (const { geometry, mat } of split(it.mesh, this.geo)) {
      const mesh = new THREE.InstancedMesh(geometry, this.material(mat, 'probe', !!geometry.attributes.color), it.count);
      for (let i = 0; i < it.count; i++) { const a = I.subarray((it.at + i) * 12, (it.at + i) * 12 + 12); M.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1); mesh.setMatrixAt(i, M); }
      mesh.computeBoundingSphere(); mesh.castShadow = it.cast !== false; mesh.receiveShadow = true; mesh.userData.kit = { static: true };
      if (!geometry.attributes.relief0) mesh.userData.relief = false;
      this.root.add(mesh);
      this.parts.push({ mesh, detail: it.detail || 0, sphere: mesh.boundingSphere, radius: geometry.boundingSphere.radius, lit: 'probe', scope: it.variants ? it : null });
    }
    this.setTier(q);
  }

  // Points every material lit by `lit` at a new bake descriptor.
  rebind(lit, b) {
    if (b && !this.shading && this.gain !== 1) b = { ...b, intensity: this.gain };
    const stale = new Map();
    for (const [key, m] of [...this.mats]) {
      if (m.userData.klLit !== lit || (m.userData.klEmit && !m.userData.klEmit.std)) continue;
      if (this.shading) this.shading.bind(m, b, m.userData.klX);
      else if (m.userData.kit?.setBake) kitBake(m, b);
      else if (b) { const [i, l, c] = key.split('|'); this.mats.delete(key); stale.set(m, this.material(+i, l, c === 'true')); }
    }
    if (stale.size) for (const p of this.parts) if (stale.has(p.mesh.material)) p.mesh.material = stale.get(p.mesh.material);
  }
  showBake(b) {
    if (b === this.bound && !(b && b === this.mixer.work?.bake)) return;
    this.bound = b;
    if (this.shading || !b) { this.rebind('lightmap', b); return; }
    // kit materials keep one pair of textures for the set's lifetime; new light is copied into them
    const H = this.stable, same = (x, y) => (!x && !y) || (x && y && x.image.width === y.image.width && x.image.height === y.image.height);
    if (H && b === H) { this.rebind('lightmap', H); return; }
    if (H && H.encoding === b.encoding && H.hasSun === b.hasSun && same(H.map, b.map) && same(H.dirMap, b.dirMap)) {
      for (const k of ['map', 'dirMap']) if (b[k]) { H[k].image.data.set(b[k].image.data); H[k].needsUpdate = true; }
      if (H.scale !== b.scale) { H.scale = b.scale; this.rebind('lightmap', H); }
      return;
    }
    const copy = t => t && dataTex({ w: t.image.width, h: t.image.height, data: t.image.data.slice() });
    this.stable = { ...b, map: copy(b.map), dirMap: copy(b.dirMap) };
    this.rebind('lightmap', this.stable);
    if (H) { H.map.dispose(); H.dirMap?.dispose(); }
  }
  showVolume(V, i, hasSun) {
    if (this.shading) this.shading.setVolume(V, hasSun);
    else if (this.on && this.api.owner === this) this.installVolume(V, hasSun);
  }
  applyGain(k) {
    this.gain = k;
    if (this.shading) { this.shading.setGain(k); return; }
    for (const m of this.mats.values()) {
      const lit = m.userData.klLit, b = lit === 'lightmap' ? (this.mixer.shown ? this.stable : null) : this.bakeFor(lit);
      if (b && m.userData.kit?.setBake) kitBake(m, { ...b, intensity: k });
    }
  }

  // ---- environment
  applyField() {
    const L = this.L, m = L.meta;
    L.field.gain = this.intensity; L.field.groups = this.groups; this.vbake = null;
    this.exposure = m.ref || 1;
    this.vi = Math.max(0, L.field.volumes.indexOf(this.pickVolume()));
    if (this.shading) {
      const pr = this.api.tier.probes && this.engine.renderer ? L.probes[0] : null;
      this.reflect(pr?.data || (this.api.tier.probes ? L.sky : null));
      const sun = L.hasSun ? this.dirToWorld(m.sun.dir).toArray() : null;
      this.shading.setField(L.field, L.field.volumes[this.vi], { sun, level: pr ? pr.avg : m.avg, ownEnv: !!this.envRT });
    }
  }
  reflect(src) {
    this.envRT?.dispose(); this.envRT = null;
    if (src && this.engine.renderer && this.o.reflections !== false) {
      const t = equirect(src.rgb, src.width, src.height); this.envRT = this.api.gl.prefilter(this.engine.renderer, t); t.dispose();
    }
    if (this.envRT && !this.engine.embedded && this.on && this.saved) { this.engine.scene.environment = this.envRT.texture; this.engine.scene.environmentIntensity = 1; }
  }
  pickVolume() {
    const c = this.engine.camera.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.inv);
    return this.L.field.volumeAt(c.x, c.y, c.z);
  }

  // Facts and visibility that belong to the current variant.
  applyFacts() {
    const F = facts(this.man, this.L, this.variant), m = this.L.meta;
    Object.assign(this, { marks: F.marks, cameras: F.cameras, data: F.data, colliders: F.colliders, portals: F.portals });
    const hidden = new Set([...(this.geo.meta.hidden || []), ...(m.hide || [])]); for (const t of m.show || []) hidden.delete(t);
    for (const t in this.tags) this.tags[t].visible = !hidden.has(t);
    this.setTier(this.engine.q);
    const key = JSON.stringify(F.fx);
    if (key !== this.fxKey) { this.fxKey = key; this.fxList = F.fx; if (this.fx.length) { this.stopFx(); this.startFx(); } }
  }
  startFx() {
    const fx = this.engine.services.fx;
    if (this.api.options.fx === false || this.o.fx === false || !fx) return;
    for (const f of this.fxList || []) {
      try { const h = fx.spawn(f.name, { ...f, pos: f.pos ? this.toWorld(f.pos) : this.bounds.getCenter(new THREE.Vector3()) }); if (h) this.fx.push(h); } catch (e) { console.warn('light: fx', f.name, e); }
    }
  }
  stopFx() { for (const h of this.fx.splice(0)) (h.stop || h.dispose || h.remove)?.call(h); }

  // ---- presence in the world
  get active() { return this.on; }
  set active(v) { if (v) this.resume(); else this.suspend(); }
  get ownsEnv() { return this.o.env !== false; }
  reclaim() { this.applyWorld(); }
  enter() {
    this.root.visible = true;
    this.api.claim(this);
    this.applyWorld();
    this.startFx();
  }
  leave() {
    this.clearWorld(); this.stopFx();
    this.api.release(this);
  }
  // Hides the set and withdraws its lights, environment and volume. Everything stays loaded.
  suspend() {
    if (!this.on || this.dead) return this;
    this.mixer.finish();
    this.on = false; this.root.visible = false;
    this.leave();
    this.api.park(this);
    return this;
  }
  resume() {
    if (this.on || this.dead) return this;
    this.on = true;
    this.api.unpark(this);
    this.enter();
    this.engine.impl?.invalidate?.();
    return this;
  }

  clearWorld(keep = []) {
    for (const h of this.handles.splice(0)) { if (keep.includes(h)) continue; if (h.isObject3D) { h.removeFromParent(); h.dispose?.(); } else (h.remove || h.dispose)?.call(h); }
    this.lights = []; this.probeHandles = []; this.sunLight = null; this.flick = [];
  }
  envDesc(L) {
    const m = L.meta, sun = L.hasSun ? m.sun : null, b = this.bounds;
    const desc = { indoor: !!m.indoor, bounds: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], groundY: b.min.y, gi: false, reflections: { auto: !L.probes.length }, ...(m.indoor ? { fog: { aerial: 0 } } : {}),
      sun: sun ? { dir: this.dirToWorld(sun.dir).toArray(), color: sun.color, intensity: sun.intensity, angularRadius: sun.angularRadius, ...pick(sun, ['softness', 'range', 'cascades', 'strength']) } : false,
      sky: L.sky ? { data: L.backdrop || L.sky, sh: Float32Array.from(m.sky.sh) } : 'none',
      background: L.sky && m.sky.visible !== false ? 'sky' : [0, 0, 0], ...(m.env || {}) };
    let look = this.o.look || m.look;
    if (m.exposed && this.o.look === undefined) {
      // the bake arrives exposed: let metering adapt only a little around it
      const l = typeof look === 'string' || !look ? { preset: look || 'neutral' } : { ...look };
      const r = TUNING.exposureRangeEV;
      if (l.exposure === undefined || typeof l.exposure === 'object') l.exposure = { min: r[0], max: r[1], ...(l.exposure || {}) };
      // Baked light is measured, so characters need less help from the engine's fill and metering to sit in it.
      // The darker a variant is meant to be, the less they are lifted out of it.
      if (l.character === undefined && !LOOKS[l.preset]?.character && this.o.character !== false) {
        const C = TUNING.character, k = Math.pow(Math.min(1, 1 / Math.max(m.ref || 1, 1e-3)), C.dark);
        l.character = { rim: C.rim * (0.5 + 0.5 * k), fill: C.fill * k, limit: C.limit * k, ...(typeof this.o.character === 'object' ? this.o.character : {}) };
      }
      look = l;
    }
    if (this.o.look !== false && look) desc.look = look;
    return desc;
  }
  applyEnv(L, seconds = 0) {
    if (this.o.env === false) return;
    const m = L.meta, E = this.engine, impl = E.impl || {}, env = E.env;
    const sun = L.hasSun ? m.sun : null, sunDir = sun ? this.dirToWorld(sun.dir) : null;
    if (!this.shading && impl.setEnvironment) { impl.setEnvironment(this.envDesc(L), seconds); return; }
    if (sun) { env.sunDir.copy(sunDir); env.sunColor.setRGB(...sun.color); env.sunIntensity = sun.intensity; } else env.sunIntensity = 0;
    env.indoor = !!m.indoor;
    if (m.sky) { env.sky = m.sky.up; env.ground = m.sky.down; } else { env.sky = [m.avg, m.avg, m.avg]; env.ground = [m.avg * 0.5, m.avg * 0.5, m.avg * 0.5]; }
    if (!E.embedded) {
      this.saved = true;
      if (this.envRT) { E.scene.environment = this.envRT.texture; E.scene.environmentIntensity = 1; }
      this.backdrop(L.sky && m.sky.visible !== false ? L.backdrop || L.sky : null);
    }
    if (E.embedded && sun && this.o.hostSun !== false) this.hostSun(sun, sunDir);
  }
  backdrop(B) {
    this.bg?.dispose(); this.bg = null;
    if (B) { this.bg = equirect(B.rgb, B.width, B.height); this.engine.scene.background = this.bg; this.engine.scene.backgroundIntensity = 1; }
    else this.engine.scene.background = new THREE.Color(0, 0, 0);
  }
  addProbes(L, data) {
    const impl = this.engine.impl || {};
    for (const h of this.probeHandles) { h.remove?.(); this.handles.splice(this.handles.indexOf(h), 1); }
    this.probeHandles = [];
    L.probes.forEach((p, i) => {
      const h = impl.addProbe?.({ pos: this.toWorld(p.pos).toArray(), box: p.box && this.worldBox(p.box), data: data?.[i] || p.data, ...pick(p, ['blend', 'intensity']) });
      if (h) { this.handles.push(h); this.probeHandles.push(h); }
    });
  }
  addLights(L) {
    const impl = this.engine.impl || {};
    // live lights always, baked ones (specular only) on the engine path within budget
    const list = (L.meta.lights || []).map(l => ({ ...l, pos: this.toWorld(l.pos).toArray(), ...(l.dir ? { dir: this.dirToWorld(l.dir).toArray() } : {}), ...(l.axis && this.moved ? { axis: this.dirToWorld(l.axis).toArray() } : {}) }));
    const weight = l => l.intensity * luminance(...l.color) * (l.priority || 1) * (l.type === 'area' ? l.size[0] * l.size[1] : 1);
    const budget = this.api.tier.liveLights * (this.shading ? 0 : 4);
    const chosen = new Set(list.filter(l => l.baked && l.specular !== 0).sort((a, b) => weight(b) - weight(a)).slice(0, budget));
    this.lights = list.map(l => {
      const rec = { ...l, handle: null };
      if (this.api.options.lights !== false && this.o.lights !== false && (!l.baked || chosen.has(l))) {
        rec.handle = impl.addLight ? impl.addLight(l) : !l.baked ? this.nativeLight(l) : null;
        if (rec.handle) { this.handles.push(rec.handle); rec.k = l.type === 'area' && !rec.handle.set ? l.size[0] * l.size[1] : 1; this.drive(rec, 1); }
      }
      return rec;
    });
    this.flick = this.o.flicker === false ? [] : flickers({ meta: { lights: this.lights }, field: L.field });
    this.flickGroups = new Set(this.flick.map(f => f.group));
  }
  drive(l, k) {
    if (!l.handle) return;
    const v = l.intensity * (l.group ? this.groups[l.group] ?? 1 : 1) * k * (l.k || 1);
    if (l.handle.set) l.handle.set({ intensity: v }); else l.handle.intensity = v;
  }
  applyWorld() {
    this.clearWorld();
    const L = this.L, m = L.meta, impl = this.engine.impl || {};
    this.applyEnv(L);
    if (!this.shading) {
      this.mixer.volume();
      this.addProbes(L);
      for (const r of m.reflectors || []) { const h = impl.addReflector?.(r); if (h) this.handles.push(h); }
      for (const f of m.fogVolumes || []) { const h = impl.addVolume?.(f); if (h) this.handles.push(h); }
    } else if (L.field.grouped) this.mixer.volume();
    this.addLights(L);
  }
  worldBox(b) { const x = box3(b).applyMatrix4(this.root.matrixWorld); return [x.min.x, x.min.y, x.min.z, x.max.x, x.max.y, x.max.z]; }
  installVolume(V, hasSun = this.L.hasSun) {
    if (!V || !this.engine.impl?.setIrradiance) return;
    this.vol = V;
    this.engine.impl.setIrradiance(this.volDesc = { min: this.toWorld(V.min).toArray(), step: V.step, dims: V.dims, sh: this.api.options.dering === false ? V.sh : linearSH(V), vis: V.sky, sun: hasSun ? V.sun : undefined, occ: V.occ, intensity: this.intensity, fade: this.o.volumeFade ?? 2 });
  }
  nativeLight(l) {
    const c = col(l.color); let o;
    if (l.type === 'spot') { o = new THREE.SpotLight(c, l.intensity, l.range, l.angle, l.penumbra, 2); o.target.position.fromArray(l.pos).add(new THREE.Vector3().fromArray(l.dir)); (this.o.parent || this.engine.scene).add(o.target); this.handles.push(o.target); }
    else o = new THREE.PointLight(c, l.type === 'area' ? l.intensity * l.size[0] * l.size[1] : l.intensity, l.range, 2);
    o.position.fromArray(l.pos); (this.o.parent || this.engine.scene).add(o);
    return o;
  }
  hostSun(sun, dir) {
    const s = new THREE.DirectionalLight(col(sun.color), sun.intensity), c = this.bounds.getCenter(new THREE.Vector3()), r = this.bounds.getSize(new THREE.Vector3()).length() / 2;
    s.target.position.copy(c); s.position.copy(c).addScaledVector(dir, r * 2);
    if (this.engine.q.shadow) { s.castShadow = true; s.shadow.mapSize.setScalar(this.engine.q.shadow); Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 4 }); s.shadow.normalBias = 0.03; }
    this.engine.scene.add(s, s.target); this.handles.push(s, s.target); this.sunLight = s;
  }

  // ---- per frame
  update(dt) {
    if (!this.on) return;
    this.time += dt;
    this.mixer.update(dt);
    if (this.dirty) { this.dirty = false; if (!this.mixer.fade) this.mixer.settle(this.L); }
    if (this.flick.length) {
      this.applyGain(this.intensity * stepFlicker(this.flick, this.L, this.time, comfortOf(this.engine), this.o.flicker ?? TUNING.flickerDepth));
      if (!this.mixer.fade) this.refreshEmit(this.flickGroups);
    }
    const cam = this.engine.camera; if (!cam) return;
    const p = cam.getWorldPosition(_v).applyMatrix4(this.inv), bias = this.api.tier.lodBias, fov = cam.fov ? Math.tan(cam.fov * Math.PI / 360) : 0.5;
    for (const part of this.parts) {
      if (part.off) continue;
      const g = part.mesh.geometry, n = lodCount(g), s = part.sphere;
      if (n < 2 && !this.o.stream) continue;
      const d = Math.max(0.01, p.distanceTo(s.center) - (part.radius ? s.radius * 0.5 : s.radius));
      if (this.o.stream && !part.radius) part.mesh.visible = d < (this.o.stream === true ? TUNING.streamRadiusM : this.o.stream);
      if (n < 2) continue;
      const frac = (part.radius || s.radius) / (d * fov);
      let l = 0; while (l < TUNING.lodScreenFrac.length && frac < TUNING.lodScreenFrac[l]) l++;
      // merged batches span the room, so lower tiers also start from a coarser level
      l = Math.min(n - 1, Math.max(this.api.tier.lodMin || 0, l + (bias && frac < 1 ? bias : 0)));
      if (l !== g.userData.lod) { setLod(g, l); g.clearGroups(); }
    }
    const vols = this.L.field.volumes;
    if (vols.length > 1) {
      const i = vols.indexOf(this.L.field.volumeAt(p.x, p.y, p.z));
      if (i !== this.vi) {
        this.vi = i;
        if (this.shading) this.shading.setField(this.L.field, vols[i], { sun: this.L.hasSun ? this.dirToWorld(this.L.meta.sun.dir).toArray() : null, level: this.shading.u.klK2.value.x, ownEnv: !!this.envRT });
        this.mixer.volume();
      }
    }
  }
  get fading() { return !!this.mixer.fade || this.flick.length > 0; }
  setTier(q) { for (const p of this.parts) { p.off = p.detail > q.level || (!!p.scope && !present(p.scope, this.variant)); p.mesh.visible = !p.off; } }

  // ---- public
  mark(name) { const m = this.marks[name]; return m ? { ...m, position: this.toWorld(m.pos), yaw: (m.yaw || 0) + this.root.rotation.y } : null; }
  object(tag) { return this.tags[tag] || null; }
  show(tag, on = true) { if (this.tags[tag]) this.tags[tag].visible = on; }
  sample(pos, out, opts) { return this.api.sampleIn(this, pos, out, opts); }
  setIntensity(k) {
    this.intensity = k; this.L.field.gain = k;
    this.applyGain(k);
    if (!this.shading && this.on && this.api.owner === this && this.volDesc) this.volDesc.intensity = k;
  }
  // Live gain on a light group: its lights, its emissive surfaces and, where the bake stored it, its share of the baked light.
  setGroup(name, k) {
    k = Math.max(0, +k || 0);
    if ((this.groups[name] ?? 1) === k) return;
    this.groups[name] = k; this.refreshEmit();
    if (!this.mixer.fade) for (const l of this.lights) if (l.group === name) this.drive(l, 1);
    if (this.L.field.live.includes(name)) this.dirty = true;
    this.api.touch();
  }
  get liveGroups() { return this.L.field.live; }

  // Switches lighting. With `fade` (seconds) everything crossfades; the promise resolves when the fade ends.
  async setVariant(name, o = {}) {
    this.check(name);
    const fade = Math.max(0, +(typeof o === 'number' ? o : o?.fade) || 0), ticket = ++this.ticket; this.want = name;
    if (name === this.variant) { if (this.mixer.fade) { if (fade) await this.mixer.fade.done; else this.mixer.finish(); } return this; }
    const L = await this.lighting(name);
    if (this.dead) return this;
    if (ticket !== this.ticket) { if (!this.o.keepVariants && !this.held?.has(name) && name !== this.variant && name !== this.want) { this.cache.delete(name); L.dispose(); } return this; }
    this.mixer.finish();
    const prev = this.variant, old = this.L;
    this.held?.delete(name);
    const free = () => { if (!this.o.keepVariants && !this.held?.has(prev) && this.variant !== prev) { this.cache.delete(prev); old.dispose(); } };
    this.L = L; this.variant = name;
    if (fade > 0 && this.on) {
      await this.crossfade(old, L, fade, free);
      return this;
    }
    this.applyField();
    this.rebind('vertex', this.bakeFor('vertex'));
    this.mixer.settle(L);
    if (this.gain !== this.intensity) this.applyGain(this.intensity);
    this.refreshEmit();
    this.applyFacts();
    if (this.on) { this.applyWorld(); this.engine.impl?.invalidate?.(); }
    this.api.touch(true);
    free();
    return this;
  }

  crossfade(A, B, seconds, free) {
    const E = this.engine, impl = E.impl || {}, env = E.env, engineEnv = !this.shading && !!impl.setEnvironment, useEnv = this.o.env !== false;
    B.field.gain = this.intensity; B.field.groups = this.groups;
    this.vi = Math.max(0, B.field.volumes.indexOf(this.pickVolume()));
    const sunOf = L => L.hasSun ? { dir: this.dirToWorld(L.meta.sun.dir), col: L.meta.sun.color, i: L.meta.sun.intensity } : null;
    let sa = sunOf(A), sb = sunOf(B);
    if (sa && !sb) sb = { ...sa, i: 0 }; if (sb && !sa) sa = { ...sb, i: 0 };
    const skyOf = L => L.sky && L.meta.sky.visible !== false ? L.backdrop || L.sky : null;
    const oldLights = this.lights, oldSun = this.sunLight, keep = oldLights.filter(l => l.handle).map(l => l.handle);
    const oldProbes = this.probeHandles;
    // geometry that differs swaps halfway
    const swapped = () => { this.applyFacts(); impl.invalidate?.(); };

    // lights: the old ones fade out while the new ones fade in
    const targets = this.handles.filter(h => h.isObject3D && keep.some(k => k.target === h));
    if (oldSun) keep.push(oldSun, oldSun.target);
    this.clearWorld([...keep, ...targets, ...oldProbes]);
    this.handles.push(...keep, ...targets, ...oldProbes); this.probeHandles = oldProbes; this.sunLight = oldSun;
    const pa = A.backdrop || A.sky, pb = B.backdrop || B.sky, zero = new Array(12).fill(0);
    const shA = A.meta.sky?.sh || zero, shB = B.meta.sky?.sh || zero, shAt = t => Float32Array.from(shA, (v, i) => lerp(v, shB[i], t));
    const skyBg = skyOf(A) || skyOf(B) ? { background: 'sky' } : {};
    // Where the backend shows a texture as sky, it is blended in place; elsewhere a reduced panorama is handed over.
    const custom = B.meta.env && ('sky' in B.meta.env || 'hdri' in B.meta.env || 'background' in B.meta.env);
    let live = null;
    if (useEnv && (pa || pb) && !custom) {
      if (engineEnv) { if (E.backend === 'gl' && impl.updateEnvironment) live = panoMixer(pa, pb); }
      else if (this.shading && !E.embedded && (skyOf(A) || skyOf(B))) { live = panoMixer(skyOf(A), skyOf(B)); this.bg?.dispose(); E.scene.background = this.bg = live.tex; E.scene.backgroundIntensity = 1; }
    }
    if (useEnv && engineEnv) {
      // take the new environment's structure now; sun and sky are then driven from the old values
      const d = this.envDesc(B);
      if (sa) d.sun = { ...(d.sun || this.envDesc(A).sun), dir: sa.dir.toArray(), color: sa.col, intensity: sa.i };
      if (live) Object.assign(d, { sky: { texture: live.tex, sh: shAt(0) } }, skyBg);
      else if (A.sky) { d.sky = { data: pa, sh: Float32Array.from(A.meta.sky.sh) }; if (skyOf(A)) d.background = 'sky'; }
      impl.setEnvironment(d, seconds);
    } else if (useEnv) {
      env.indoor = !!B.meta.indoor;
      if (E.embedded && !oldSun && B.hasSun && this.o.hostSun !== false) { this.hostSun(B.meta.sun, sb.dir); this.sunLight.intensity = 0; }
    }
    if (!this.shading) {
      for (const r of B.meta.reflectors || []) { const h = impl.addReflector?.(r); if (h) this.handles.push(h); }
      for (const f of B.meta.fogVolumes || []) { const h = impl.addVolume?.(f); if (h) this.handles.push(h); }
    }
    this.addLights(B);
    const hasSun = A.hasSun || B.hasSun;
    this.vbake = B.vlight ? { vertex: true, hasSun: !!(A.vlight?.hasSun || B.vlight.hasSun), ao: 0.5 } : null;
    this.rebind('vertex', this.vbake);
    if (this.shading) {
      this.shading.setField(B.field, B.field.volumes[this.vi], { sun: hasSun ? sa.dir.toArray() : null, level: this.shading.u.klK2.value.x, ownEnv: !!this.envRT });
    }
    const la = A.probes[0]?.avg ?? A.meta.avg, lb = B.probes[0]?.avg ?? B.meta.avg;
    const upA = A.meta.sky?.up || [A.meta.avg, A.meta.avg, A.meta.avg], upB = B.meta.sky?.up || [B.meta.avg, B.meta.avg, B.meta.avg];
    const dnA = A.meta.sky?.down || upA.map(v => v / 2), dnB = B.meta.sky?.down || upB.map(v => v / 2);
    const dir = new THREE.Vector3();
    let lastEnv = 0, half = false, pano = null, small = null; const probes = [];
    const step = (t, heavy) => {
      this.exposure = lerp(A.meta.ref || 1, B.meta.ref || 1, t);
      for (const l of oldLights) this.drive(l, 1 - t);
      for (const l of this.lights) this.drive(l, t);
      if (sa) {
        dir.copy(sa.dir).lerp(sb.dir, t).normalize();
        const c = lerp3(sa.col, sb.col, t), i = lerp(sa.i, sb.i, t);
        if (useEnv) { env.sunDir.copy(dir); env.sunColor.setRGB(c[0], c[1], c[2]); env.sunIntensity = i; }
        if (this.sunLight) { this.sunLight.color.setRGB(c[0], c[1], c[2]); this.sunLight.intensity = i; this.sunLight.position.sub(this.sunLight.target.position); const r = this.sunLight.position.length(); this.sunLight.position.copy(this.sunLight.target.position).addScaledVector(dir, r); }
        if (this.shading) { const u = this.shading.u.klSun.value; u.x = dir.x; u.y = dir.y; u.z = dir.z; }
      }
      if (useEnv && !engineEnv) { env.sky = lerp3(upA, upB, t); env.ground = lerp3(dnA, dnB, t); }
      if (!heavy) return;
      this.refreshEmit();
      if (this.shading) this.shading.u.klK2.value.x = Math.max(lerp(la, lb, t), 1e-3);
      if (!half && t >= 0.5) { half = true; swapped(); }
      const f = this.mixer.fade;
      if (f.time - lastEnv < Math.max(TUNING.fadeEnvStepS, seconds / 8)) return;
      lastEnv = f.time;
      if (engineEnv) {
        // deriving an environment is costly; with the sky blended in place and probes covering reflections it can wait
        if (useEnv && (A.sky || B.sky) && impl.updateEnvironment && !custom && !(live && B.probes.length)) {
          if (live) impl.updateEnvironment({ sky: { texture: live.tex, sh: shAt(t) }, ...skyBg }, 0.1);
          else {
            small ||= [shrinkPano(pa, TUNING.fadeSkyPx), shrinkPano(pb, TUNING.fadeSkyPx)];
            pano = mixPano(small[0], small[1], t, pano);
            impl.updateEnvironment({ sky: { data: { width: pano.width, height: pano.height, rgb: pano.rgb.slice() }, sh: shAt(t) }, ...skyBg }, 0.1);
          }
          step(t, false);
        }
        if (B.probes.length) {
          const data = B.probes.map((p, i) => (probes[i] = mixPano((A.probes[i] || A.probes[0])?.data, p.data, t, probes[i])));
          if (this.probeHandles.length === data.length && this.probeHandles.every((h, i) => h.refresh && h.data && A.probes[i]?.pos.join() === B.probes[i].pos.join())) this.probeHandles.forEach((h, i) => { h.data = data[i]; h.refresh(); });
          else this.addProbes(B, data);
        }
      } else if (this.shading && this.api.tier.probes) {
        const src = B.probes[0] ? mixPano(A.probes[0]?.data, B.probes[0].data, t) : mixPano(A.sky, B.sky, t);
        if (src && this.envRT) this.reflect(src);
      }
    };
    const done = this.mixer.start(A, B, seconds, step, live);
    this.mixer.fade.free = () => { if (live && this.bg !== live.tex) live.tex.dispose(); };
    step(0, false);
    this.mixer.fade.end = () => {
      this.exposure = B.meta.ref || 1;
      this.vbake = null; this.rebind('vertex', this.bakeFor('vertex'));
      if (this.shading) { this.applyField(); if (B.field.grouped) this.mixer.volume(); }
      this.refreshEmit();
      if (!half) swapped();
      if (this.on) {
        if (engineEnv) {
          // settle on the exact environment without cutting temporal history
          this.clearWorld(); this.applyEnv(B, 0.05); this.mixer.volume(); this.addProbes(B);
          for (const r of B.meta.reflectors || []) { const h = impl.addReflector?.(r); if (h) this.handles.push(h); }
          for (const f of B.meta.fogVolumes || []) { const h = impl.addVolume?.(f); if (h) this.handles.push(h); }
          this.addLights(B);
        } else this.applyWorld();
      }
      if (live && this.bg !== live.tex) live.tex.dispose();
      this.api.touch();
      free();
    };
    return done;
  }

  stats() {
    let tris = 0, calls = 0, tex = this.L.bytes;
    for (const p of this.parts) if (p.mesh.visible && p.mesh.parent.visible) { calls++; tris += p.mesh.geometry.drawRange.count / 3 * (p.mesh.count || 1); }
    for (const t of Object.values(this.tex)) if (t?.image) tex += t.image.width * t.image.height * 5.33;
    const cost = this.man.cost, kb = cost ? cost.geoKB + cost.texKB + (this.man.variants[this.variant]?.kb || 0) : undefined;
    return { calls: this.on ? calls : 0, tris: this.on ? tris : 0, texMB: +(tex / 1048576).toFixed(1), geoMB: +(this.geoBytes / 1048576).toFixed(2), downloadKB: kb, probes: this.L.field.volumes.reduce((s, v) => s + v.n, 0), lights: this.lights.length, live: this.lights.filter(l => l.handle).length };
  }
  dispose() {
    if (this.dead) return;
    this.mixer.dispose();
    this.dead = true;
    if (this.on) this.leave(); else this.clearWorld();
    this.on = false;
    this.shading?.dispose(); this.envRT?.dispose(); this.bg?.dispose(); this.stable?.map.dispose(); this.stable?.dirMap?.dispose();
    this.root.removeFromParent();
    for (const p of this.parts) { p.mesh.geometry.dispose(); if (p.mesh.isInstancedMesh) p.mesh.dispose(); }
    for (const m of this.owned) m.dispose();
    for (const j of this.cache.values()) j.then(L => L.dispose(), () => {});
    assets.trim(p => !p.startsWith(this.dir));
    this.api.drop(this);
  }
}
const _v = new THREE.Vector3();
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
