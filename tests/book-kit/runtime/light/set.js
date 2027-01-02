// Loads baked sets and drives their light.
import * as THREE from '../three.js';
import * as assets from '../core/assets.js';
import { readPack } from '../core/pack.js';
import { hasMaterial } from '../core/engine.js';
import { loadGeometry, setLod, lodCount } from '../core/geo.js';
import { luminance } from '../core/lighting.js';
import { decodeVolume, decodeVertexLight, decodeRefs, decodeRGBE } from './format.js';
import { Field } from './volume.js';
import { loadLightmap, equirect, loadBackdrop, loadLogImage } from './textures.js';
import { TUNING } from './tuning.js';

const fetchPack = async p => readPack(await assets.bytes(p));   // uncached: sets own and free their data
const box3 = b => new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));

export async function loadManifest(dir) { return (await fetchPack(dir + 'set.bin')).meta; }

// Everything one lighting variant holds.
export async function loadLighting(dir, file, tier, refs = null) {
  const pk = await fetchPack(dir + file), m = pk.meta;
  const hasSun = !!m.sun && !m.sun.baked;
  const field = new Field({ volumes: (m.volumes || []).map(v => decodeVolume(pk, v)), keys: m.keys, avg: m.avg, ref: m.ref, hasSun,
    ambient: !m.indoor && m.sky ? m.sky.sh : null, maxKeys: TUNING.maxKeys });
  if (m.sky) field.far = { up: m.sky.up, down: m.sky.down };
  const maps = await Promise.all((m.lightmaps || []).map(e => loadLightmap(dir, e, { max: tier.lightmapPx, directional: tier.dir })));
  const probes = tier.probes ? await Promise.all((m.probes || []).map(async p => ({ ...p, data: await loadLogImage(dir + p.file, p.scale) }))) : [];
  const back = m.sky?.file && m.sky.visible !== false ? await loadBackdrop(dir + m.sky.file, m.sky.range, Math.max(512, tier.lightmapPx)) : null;
  const img = (name, e) => ({ width: e.w, height: e.h, rgb: decodeRGBE(pk.arrays[name]) });
  return { meta: m, field, maps, vlight: decodeVertexLight(pk, refs), hasSun,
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
    this.lights = []; this.exposure = 1; this.intensity = 1;
    this.parts = []; this.tags = {}; this.mats = new Map(); this.owned = []; this.handles = []; this.fx = []; this.cache = new Map();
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
    this.applyField();
    this.build();
    this.variant = variant;
    this.applyWorld();
    if (this.o.parent !== null) (this.o.parent || this.engine.scene).add(this.root);
    if (this.api.options.fx !== false && this.engine.services.fx) for (const f of this.man.fx || []) {
      try { const h = this.engine.services.fx.spawn(f.name, { ...f, pos: this.toWorld(f.pos) }); if (h) this.fx.push(h); } catch (e) { console.warn('light: fx', f.name, e); }
    }
    return this;
  }
  lighting(variant) {
    if (!this.cache.has(variant)) this.cache.set(variant, loadLighting(this.dir, this.man.variants[variant].light, this.api.tier, this.refs));
    return this.cache.get(variant);
  }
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
    if (lit === 'lightmap') return this.L.maps[0] || null;
    if (lit === 'vertex' && this.L.vlight) return this.vbake ||= { vertex: true, hasSun: this.L.vlight.hasSun, ao: 0.5 };
    return null;
  }

  // Emission gain for a light group in the current variant.
  emitOf(group) {
    const m = this.L.meta, g = group ? this.L.field.groups[group] ?? 1 : 1;
    return (m.emit ?? 1) * (group ? Math.sqrt(Math.max(0, m.groups?.[group] ?? 1)) * g : 1);
  }
  refreshEmit() {
    const emit = this.L.meta.emit ?? 1;
    for (const m of this.owned) {
      const e = m.userData.klEmit; if (!e || e.fixed) continue;
      if (e.std) { m.emissiveIntensity = this.emitOf(e.group); continue; }
      const c = e.base.map(x => x * emit);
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
      m = surf.material(d.surface, { ...d.params, ...(colors ? { vertexColors: true } : {}), ...(own ? { unique: true } : bake ? { bake } : {}) });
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
      if (grouped) { p.map ||= p.emissiveMap || null; if (p.map && p.emissive) p.emissiveMap ||= p.map; p.roughness ??= 0.6; }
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
            if (!custom) {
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
    this.mats.set(key, m);
    return m;
  }

  build() {
    const G = this.geo.meta, q = this.engine.q;
    for (const ch of G.chunks) {
      const parts = split(ch.mesh, this.geo);
      if (ch.lit === 'vertex' && this.L.vlight) {
        setVertexLight(parts[0].geometry, this.L.vlight, ch.v0);
        for (const p of parts.slice(1)) for (const k of ['bakeLight', 'bakeDir']) p.geometry.setAttribute(k, parts[0].geometry.attributes[k]);
      }
      let parent = this.root;
      if (ch.tag) { parent = this.tags[ch.tag] ||= Object.assign(new THREE.Group(), { name: ch.tag }); this.root.add(parent); }
      for (const { geometry, mat } of parts) {
        const d = G.materials[mat], mesh = new THREE.Mesh(geometry, this.material(mat, ch.lit, !!geometry.attributes.color));
        const solid = !['glass', 'decal', 'unlit', 'backdrop'].includes(d.kind);
        mesh.castShadow = solid && ch.cast !== false; mesh.receiveShadow = solid;
        mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        mesh.userData.kit = { static: true };
        parent.add(mesh);
        this.parts.push({ mesh, detail: ch.detail || 0, sphere: geometry.boundingSphere, lit: ch.lit });
        if (ch.detail > q.level) mesh.visible = false;
      }
    }
    const I = this.geo.arrays.inst, M = new THREE.Matrix4();
    for (const it of G.instances || []) for (const { geometry, mat } of split(it.mesh, this.geo)) {
      const mesh = new THREE.InstancedMesh(geometry, this.material(mat, 'probe', !!geometry.attributes.color), it.count);
      for (let i = 0; i < it.count; i++) { const a = I.subarray((it.at + i) * 12, (it.at + i) * 12 + 12); M.set(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], 0, 0, 0, 1); mesh.setMatrixAt(i, M); }
      mesh.computeBoundingSphere(); mesh.castShadow = it.cast !== false; mesh.receiveShadow = true; mesh.userData.kit = { static: true };
      this.root.add(mesh);
      this.parts.push({ mesh, detail: it.detail || 0, sphere: mesh.boundingSphere, radius: geometry.boundingSphere.radius, lit: 'probe' });
    }
    this.setTier(q);
  }

  // ---- environment
  applyField() {
    const L = this.L, m = L.meta;
    L.field.gain = this.intensity; this.vbake = null;
    this.exposure = m.ref || 1;
    if (this.shading) {
      const pr = this.api.tier.probes && this.engine.renderer ? L.probes[0] : null;
      const src = pr?.data || (this.api.tier.probes ? L.sky : null);
      this.envRT?.dispose(); this.envRT = null;
      if (src && this.engine.renderer && this.o.reflections !== false) {
        const t = equirect(src.rgb, src.width, src.height); this.envRT = this.api.gl.prefilter(this.engine.renderer, t); t.dispose();
      }
      const sun = L.hasSun ? this.dirToWorld(m.sun.dir).toArray() : null;
      this.shading.setField(L.field, this.pickVolume(), { sun, level: pr ? pr.avg : m.avg, ownEnv: !!this.envRT });
    }
  }
  pickVolume() {
    const c = this.engine.camera.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.inv);
    return this.L.field.volumeAt(c.x, c.y, c.z);
  }

  clearWorld() {
    for (const h of this.handles.splice(0)) { if (h.isObject3D) { h.removeFromParent(); h.dispose?.(); } else (h.remove || h.dispose)?.call(h); }
    this.lights = [];
  }
  applyWorld() {
    this.clearWorld();
    const L = this.L, m = L.meta, E = this.engine, impl = E.impl || {}, env = E.env;
    const hidden = new Set([...(this.geo.meta.hidden || []), ...(m.hide || [])]); for (const t of m.show || []) hidden.delete(t);
    for (const t in this.tags) this.tags[t].visible = !hidden.has(t);
    const sun = L.hasSun ? m.sun : null, sunDir = sun ? this.dirToWorld(sun.dir) : null;
    const b = this.bounds, bounds = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
    if (this.o.env !== false) {
      if (!this.shading && impl.setEnvironment) {
        const desc = { indoor: !!m.indoor, bounds, groundY: b.min.y, gi: false, reflections: { auto: !L.probes.length }, ...(m.indoor ? { fog: { aerial: 0 } } : {}),
          sun: sun ? { dir: sunDir.toArray(), color: sun.color, intensity: sun.intensity, angularRadius: sun.angularRadius, ...pick(sun, ['softness', 'range', 'cascades']) } : false,
          sky: L.sky ? { data: L.backdrop || L.sky, sh: Float32Array.from(m.sky.sh) } : 'none',
          background: L.sky && m.sky.visible !== false ? 'sky' : [0, 0, 0], ...(m.env || {}) };
        let look = this.o.look || m.look;
      if (m.exposed && this.o.look === undefined) {
        // the bake arrives exposed: let metering adapt only a little around it
        const l = typeof look === 'string' || !look ? { preset: look || 'neutral' } : { ...look };
        const r = TUNING.exposureRangeEV;
        if (l.exposure === undefined || typeof l.exposure === 'object') l.exposure = { min: r[0], max: r[1], ...(l.exposure || {}) };
        look = l;
      }
      if (this.o.look !== false && look) desc.look = look;
        impl.setEnvironment(desc);
      } else {
        this.saved ||= { env: { sunDir: env.sunDir.clone(), sunColor: env.sunColor.clone(), sunIntensity: env.sunIntensity, sky: env.sky, ground: env.ground, indoor: env.indoor, exposure: env.exposure },
          environment: E.scene.environment, environmentIntensity: E.scene.environmentIntensity, background: E.scene.background, backgroundIntensity: E.scene.backgroundIntensity };
        if (sun) { env.sunDir.copy(sunDir); env.sunColor.setRGB(...sun.color); env.sunIntensity = sun.intensity; } else env.sunIntensity = 0;
        env.indoor = !!m.indoor;
        if (m.sky) { env.sky = m.sky.up; env.ground = m.sky.down; } else { env.sky = [m.avg, m.avg, m.avg]; env.ground = [m.avg * 0.5, m.avg * 0.5, m.avg * 0.5]; }
        if (!E.embedded) {
          if (this.envRT) { E.scene.environment = this.envRT.texture; E.scene.environmentIntensity = 1; }
          this.bg?.dispose(); this.bg = null;
          if (L.sky && m.sky.visible !== false) { const B = L.backdrop || L.sky; this.bg = equirect(B.rgb, B.width, B.height); E.scene.background = this.bg; E.scene.backgroundIntensity = 1; }
          else E.scene.background = new THREE.Color(0, 0, 0);
        }
        if (E.embedded && sun && this.o.hostSun !== false) this.hostSun(sun, sunDir);
      }
    }
    if (!this.shading) {
      this.installVolume(this.pickVolume());
      for (const p of L.probes) { const h = impl.addProbe?.({ pos: this.toWorld(p.pos).toArray(), box: p.box && this.worldBox(p.box), data: p.data, ...pick(p, ['blend', 'intensity']) }); if (h) this.handles.push(h); }
      for (const r of m.reflectors || []) { const h = impl.addReflector?.(r); if (h) this.handles.push(h); }
      for (const f of m.fogVolumes || []) { const h = impl.addVolume?.(f); if (h) this.handles.push(h); }
    }
    // lights: live ones always, baked ones (specular only) on the engine path within budget
    const list = (m.lights || []).map(l => ({ ...l, pos: this.toWorld(l.pos).toArray(), ...(l.dir ? { dir: this.dirToWorld(l.dir).toArray() } : {}) }));
    const weight = l => l.intensity * luminance(...l.color) * (l.priority || 1) * (l.type === 'area' ? l.size[0] * l.size[1] : 1);
    const budget = this.api.tier.liveLights * (this.shading ? 0 : 4);
    const chosen = new Set(list.filter(l => l.baked && l.specular !== 0).sort((a, b) => weight(b) - weight(a)).slice(0, budget));
    for (const l of list) {
      const rec = { ...l, handle: null };
      if (this.api.options.lights !== false && (!l.baked || chosen.has(l))) {
        rec.handle = impl.addLight ? impl.addLight(l) : !l.baked ? this.nativeLight(l) : null;
        if (rec.handle) this.handles.push(rec.handle);
      }
      this.lights.push(rec);
    }
  }
  worldBox(b) { const x = box3(b).applyMatrix4(this.root.matrixWorld); return [x.min.x, x.min.y, x.min.z, x.max.x, x.max.y, x.max.z]; }
  installVolume(V) {
    if (!V || !this.engine.impl?.setIrradiance) return;
    this.vol = V;
    this.engine.impl.setIrradiance({ min: this.toWorld(V.min).toArray(), step: V.step, dims: V.dims, sh: V.sh, vis: V.sky, sun: this.L.hasSun ? V.sun : undefined, occ: V.occ, intensity: this.intensity, fade: 2 });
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
    this.engine.scene.add(s, s.target); this.handles.push(s, s.target);
  }

  // ---- per frame
  update(dt) {
    const cam = this.engine.camera; if (!cam) return;
    const p = cam.getWorldPosition(_v).applyMatrix4(this.inv), bias = this.api.tier.lodBias, fov = cam.fov ? Math.tan(cam.fov * Math.PI / 360) : 0.5;
    for (const part of this.parts) {
      if (part.detail > this.engine.q.level) continue;
      const g = part.mesh.geometry, n = lodCount(g), s = part.sphere;
      const d = Math.max(0.01, p.distanceTo(s.center) - (part.radius ? s.radius * 0.5 : s.radius));
      if (this.o.stream && !part.radius) part.mesh.visible = d < (this.o.stream === true ? TUNING.streamRadiusM : this.o.stream);
      if (n < 2) continue;
      const frac = (part.radius || s.radius) / (d * fov);
      let l = 0; while (l < TUNING.lodScreenFrac.length && frac < TUNING.lodScreenFrac[l]) l++;
      l = Math.min(n - 1, l + (bias && frac < 1 ? bias : 0));
      if (l !== g.userData.lod) { setLod(g, l); g.clearGroups(); }
    }
    if (this.L.field.volumes.length > 1) {
      const V = this.L.field.volumeAt(p.x, p.y, p.z);
      if (this.shading) { if (V !== this.shading.vol) this.shading.setField(this.L.field, V, { sun: this.L.hasSun ? this.dirToWorld(this.L.meta.sun.dir).toArray() : null, level: this.shading.u.klK2.value.x, ownEnv: !!this.envRT }); }
      else if (V !== this.vol) this.installVolume(V);
    }
  }
  setTier(q) { for (const p of this.parts) p.mesh.visible = p.detail <= q.level; }

  // ---- public
  mark(name) { const m = this.marks[name]; return m ? { ...m, position: this.toWorld(m.pos), yaw: (m.yaw || 0) + this.root.rotation.y } : null; }
  object(tag) { return this.tags[tag] || null; }
  show(tag, on = true) { if (this.tags[tag]) this.tags[tag].visible = on; }
  sample(pos, out, opts) { return this.api.sampleIn(this, pos, out, opts); }
  setIntensity(k) {
    this.intensity = k; this.L.field.gain = k;
    if (this.shading) this.shading.setGain(k);
    else { this.installVolume(this.vol); for (const m of this.mats.values()) { const b = this.bakeFor(m.userData.klLit); if (b) m.userData.kit?.setBake?.({ ...b, intensity: k }); } }
  }
  setGroup(name, k) {
    this.L.field.groups[name] = k; this.refreshEmit();
    for (const l of this.lights) if (l.group === name && l.handle) { if (l.handle.set) l.handle.set({ intensity: l.intensity * k }); else l.handle.intensity = l.intensity * k; }
  }
  async setVariant(name) {
    if (name === this.variant) return this;
    if (!this.man.variants[name]) throw new Error(`light: set ${this.id} has no variant ${name}`);
    const L = await this.lighting(name); if (this.dead) return this;
    const prev = this.variant, old = this.L;
    this.L = L; this.variant = name;
    this.applyField();
    let i = 0;
    for (const ch of this.geo.meta.chunks) { const n = ch.mesh.groups.length; if (ch.lit === 'vertex' && L.vlight) setVertexLight(this.parts[i].mesh.geometry, L.vlight, ch.v0); i += n; }
    this.refreshEmit();
    const stale = new Map();
    for (const [key, m] of [...this.mats]) {
      const b = this.bakeFor(m.userData.klLit);
      if (!b) continue;
      if (this.shading) this.shading.bind(m, b, m.userData.klX);
      else if (m.userData.kit?.setBake) m.userData.kit.setBake(b);
      else { const [i, lit, c] = key.split('|'); this.mats.delete(key); stale.set(m, this.material(+i, lit, c === 'true')); }
    }
    for (const p of this.parts) if (stale.has(p.mesh.material)) p.mesh.material = stale.get(p.mesh.material);
    this.applyWorld();
    this.engine.impl?.invalidate?.();
    if (!this.o.keepVariants) { this.cache.delete(prev); old.dispose(); }
    return this;
  }
  stats() {
    let tris = 0, calls = 0, tex = this.L.bytes;
    for (const p of this.parts) if (p.mesh.visible) { calls++; tris += p.mesh.geometry.drawRange.count / 3 * (p.mesh.count || 1); }
    for (const t of Object.values(this.tex)) if (t?.image) tex += t.image.width * t.image.height * 5.33;
    return { calls, tris, texMB: +(tex / 1048576).toFixed(1), geoMB: +(this.geoBytes / 1048576).toFixed(2), probes: this.L.field.volumes.reduce((s, v) => s + v.n, 0), lights: this.lights.length, live: this.lights.filter(l => l.handle).length };
  }
  dispose() {
    if (this.dead) return; this.dead = true;
    this.clearWorld();
    for (const h of this.fx) (h.stop || h.dispose || h.remove)?.call(h);
    if (!this.shading) this.engine.impl?.setIrradiance?.(null);
    if (this.saved) {
      const s = this.saved, e = this.engine.env; e.sunDir.copy(s.env.sunDir); e.sunColor.copy(s.env.sunColor);
      Object.assign(e, { sunIntensity: s.env.sunIntensity, sky: s.env.sky, ground: s.env.ground, indoor: s.env.indoor, exposure: s.env.exposure });
      Object.assign(this.engine.scene, { environment: s.environment, environmentIntensity: s.environmentIntensity, background: s.background, backgroundIntensity: s.backgroundIntensity });
    }
    this.shading?.dispose(); this.envRT?.dispose(); this.bg?.dispose();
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
