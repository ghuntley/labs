// Applies a relight bake to a host's own meshes, leaving them in place.
import * as THREE from '../three.js';
import { meshKeys, skipReason, readAttr } from './capture.js';
import { decodeBind, decodeRefs } from './format.js';
import { loadManifest, loadLighting, fetchPack } from './set.js';
import { evalSH } from '../core/lighting.js';

const UV = 'klUv';

// Copy of a host geometry with vertices split along lightmap seams.
export function rebind(T, g, e) {
  const out = new T.BufferGeometry(), n = e.count;
  for (const [k, a] of Object.entries(g.attributes)) {
    const s = a.itemSize;
    if (!a.isInterleavedBufferAttribute && a.array) {
      const d = new a.array.constructor(n * s);
      for (let i = 0; i < n; i++) { const f = e.remap[i] * s; for (let j = 0; j < s; j++) d[i * s + j] = a.array[f + j]; }
      out.setAttribute(k, new T.BufferAttribute(d, s, a.normalized));
    } else {
      const src = readAttr(a, s), d = new Float32Array(n * s);
      for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) d[i * s + j] = src[e.remap[i] * s + j];
      out.setAttribute(k, new T.BufferAttribute(d, s));
    }
  }
  const uv = Float32Array.from(e.uv);
  if (e.split !== undefined) uv.fill(-1, e.split * 2);
  out.setAttribute(UV, new T.BufferAttribute(uv, 2));
  out.setIndex(new T.BufferAttribute(n < 65536 ? Uint16Array.from(e.index) : Uint32Array.from(e.index), 1));
  for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  out.setDrawRange(g.drawRange.start, g.drawRange.count);
  if (!g.boundingSphere) g.computeBoundingSphere();
  out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox;
  out.userData = g.userData; out.name = g.name;
  return out;
}

function vertexLight(T, g, e, vl) {
  const n = g.attributes.position.count;
  let a = g.attributes.bakeLight, d = g.attributes.bakeDir;
  if (!a) { g.setAttribute('bakeLight', a = new T.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('bakeDir', d = new T.BufferAttribute(new Float32Array(n * 3), 3)); }
  const at = e.split ?? 0, cnt = e.vn ?? n;
  a.array.set(vl.light.subarray(e.v0 * 4, (e.v0 + cnt) * 4), at * 4); d.array.set(vl.dir.subarray(e.v0 * 3, (e.v0 + cnt) * 3), at * 3);
  a.needsUpdate = d.needsUpdate = true;
}

/**
 * opts: variant, intensity, direct 'replace'|'keep'|k, ambient 'replace'|'add'|k, reflections, specular, localSpec,
 *       sun 'auto'|'baked'|'off', key, filter(obj), three (host THREE namespace), patch(shader, material), early,
 *       into { attr, scale } write irradiance into the host's own vertex attribute instead of patching shaders,
 *       volume (true: also light unmatched meshes from the volume), inPlace (patch shared materials instead of copies)
 */
export async function relight(api, dir, root, o = {}) {
  const man = await loadManifest(dir), engine = api.engine, gl = api.gl;
  let variant = o.variant || man.default;
  if (!man.variants[variant]) throw new Error(`light: ${man.id} has no variant ${variant}`);
  const T = o.three || THREE;
  const bindPk = await fetchPack(dir + man.variants[variant].geo), refs = decodeRefs(bindPk);
  const L0 = await loadLighting(dir, man.variants[variant].light, api.tier, refs);
  const bind = decodeBind(bindPk);
  const b = man.bounds;
  const h = {
    id: man.id, variant, variants: Object.keys(man.variants), root, man, L: L0, moved: false, intensity: o.intensity ?? 1,
    bounds: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])),
    marks: man.marks || {}, colliders: man.colliders || [], cameras: man.cameras || {}, portals: man.portals || [], data: man.data || {}, lights: [],
    exposure: L0.meta.ref || 1, bound: [], report: { lightmap: 0, hybrid: 0, vertex: 0, volume: 0, missing: 0, skipped: 0 },
  };
  const useOwn = !!gl && (api.own || o.shading !== 'engine');
  const mats = new Map();

  if (useOwn && !o.into) {
    h.shading = new gl.Shading(engine, api.tier, {
      direct: o.direct === 'keep' ? 1 : typeof o.direct === 'number' ? o.direct : 0,
      ambient: o.ambient === 'add' ? 1 : typeof o.ambient === 'number' ? o.ambient : 0,
      localSpec: o.localSpec ?? (o.direct === 'keep' ? 1 : 0.5), reflections: o.reflections ?? 1, specular: o.specular ?? 0.5,
      directional: o.directional ?? 1, sun: o.sun || 'auto', maxBoost: o.maxBoost ?? 1.5, chunks: T.ShaderChunk,
      hook: o.patch, hookKey: o.patch ? String(o.patch).length + man.id : '', early: !!o.early, debug: !!api.options.debug, offset: o.offset,
      volumeDirect: o.direct === 'keep' ? 0 : 1,
    });
  }
  const field = () => {
    const L = h.L; L.field.gain = h.intensity; h.lights = (L.meta.lights || []).map(l => ({ ...l, handle: null })); h.exposure = L.meta.ref || 1;
    const c = engine.camera.getWorldPosition(new THREE.Vector3()), V = L.field.volumeAt(c.x, c.y, c.z);
    if (h.shading) { h.shading.setField(L.field, V, { sun: L.hasSun ? L.meta.sun.dir : null, level: L.meta.avg }); h.shading.setGain(h.intensity); }
    else if (!useOwn && V) engine.impl?.setIrradiance?.({ min: V.min, step: V.step, dims: V.dims, sh: o.direct === 'keep' ? V.ind : V.sh, vis: V.sky, sun: L.hasSun ? V.sun : undefined, occ: V.occ, intensity: h.intensity, fade: 2 });
  };
  field();

  const matFor = (m, mode) => {
    if (!gl.patchable(m) || m.userData?.kitSkip) return null;
    const k = m.uuid + mode;
    if (!mats.has(k)) {
      const c = o.inPlace ? m : gl.cloneMaterial(m);
      const bake = mode === 'volume' ? null : mode === 'vertex' ? { vertex: true, hasSun: h.L.vlight.hasSun } : h.L.maps[0];
      const x = mode === 'volume' || mode === 'vertex' ? {} : { uv: UV, hybrid: mode === 'hybrid' };
      h.shading.bind(c, bake, x); mats.set(k, { src: m, c, mode, x });
    }
    return mats.get(k).c;
  };

  // Writes baked irradiance into an attribute the host shader already reads.
  const writeInto = rec => {
    const { attr, scale = 1 } = o.into, g = rec.mesh.geometry, n = g.attributes.position.count, vl = h.L.vlight;
    const d = new Float32Array(n * 3), k = scale * h.intensity;
    if (rec.e?.lit === 'vertex' && vl) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) d[i * 3 + c] = vl.light[(rec.e.v0 + i) * 4 + c] * k;
    else {
      const P = readAttr(g.attributes.position, 3), N = g.attributes.normal ? readAttr(g.attributes.normal, 3) : null, sh = new Float32Array(12), p = new THREE.Vector3(), q = new THREE.Vector3(), out = [0, 0, 0];
      const nm = new THREE.Matrix3().getNormalMatrix(rec.mesh.matrixWorld);
      for (let i = 0; i < n; i++) {
        p.fromArray(P, i * 3).applyMatrix4(rec.mesh.matrixWorld); if (N) q.fromArray(N, i * 3).applyMatrix3(nm).normalize(); else q.set(0, 1, 0);
        p.addScaledVector(q, 0.2);
        const V = h.L.field.volumeAt(p.x, p.y, p.z); if (!V) break;
        V.locate(p.x, p.y, p.z).gather(V.sh, sh); evalSH(sh, q.x, q.y, q.z, out);
        for (let c = 0; c < 3; c++) d[i * 3 + c] = out[c] * k;
      }
    }
    g.setAttribute(attr, new T.BufferAttribute(d, 3));
  };

  const keys = meshKeys(root, o.key), found = new Set();
  // a mesh that moved slightly or was renamed in its parents still matches on its fingerprint when unique
  const loose = new Map();
  for (const k of bind.keys()) { const f = k.split('#')[1]; if (f) loose.set(f, loose.has(f) ? null : k); }

  const hiddenUp = m => { for (let p = m; p && p !== root.parent; p = p.parent) if (!p.visible) return true; return false; };
  for (const [mesh, key] of keys) {
    let e = bind.get(key);
    if (!e) { const f = loose.get(key.split('#')[1]); if (f && !found.has(f)) e = bind.get(f); }
    const g = mesh.geometry;
    if (e && e.n !== g.attributes.position.count) e = null;
    if (e?.lit === 'lightmap' && e.ni !== (g.index ? g.index.count : g.attributes.position.count - g.attributes.position.count % 3)) e = null;
    const how = o.filter?.(mesh);
    if (how === false || how === 'skip') continue;
    if (!e && (skipReason(mesh) || (!o.hidden && hiddenUp(mesh)) || o.volume === false)) { h.report.skipped++; continue; }
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const rec = { mesh, e, geometry: g, material: mesh.material };
    if (e) found.add(e.key);
    if (o.into) {
      if (!g.attributes[o.into.attr]) continue;
      rec.attr = g.attributes[o.into.attr]; writeInto(rec); h.bound.push(rec); h.report[e ? 'vertex' : 'volume']++; continue;
    }
    const mode = !e ? 'volume' : e.lit === 'vertex' ? 'vertex' : e.split !== undefined ? 'hybrid' : 'lightmap';
    if (h.shading) {
      if (mode === 'volume' && list.every(m => !m || (m.transparent && m.opacity < 0.5) || m.blending === 2)) { h.report.skipped++; continue; }
      const next = list.map(m => matFor(m, mode));
      if (next.every(m => !m)) { h.report.skipped++; continue; }
      if (e?.lit === 'lightmap') { mesh.geometry = rec.own = rebind(T, g, e); }
      else if (e) { mesh.geometry = rec.own = g.clone(); }
      if (e && e.v0 !== undefined && h.L.vlight) vertexLight(T, mesh.geometry, e, h.L.vlight);
      mesh.material = Array.isArray(mesh.material) ? next.map((m, i) => m || list[i]) : next[0];
    } else {
      // engine path: only materials that accept a bake descriptor
      const kit = list.filter(m => m?.userData.kit?.setBake);
      if (!e || !kit.length || mode === 'hybrid') { h.report.volume++; continue; }
      if (mode === 'lightmap') { mesh.geometry = rec.own = rebind(T, g, e); rec.own.setAttribute('uv1', rec.own.attributes[UV]); }
      else { mesh.geometry = rec.own = g.clone(); vertexLight(T, rec.own, e, h.L.vlight); }
      for (const m of kit) m.userData.kit.setBake(mode === 'lightmap' ? h.L.maps[0] : { vertex: true, hasSun: h.L.vlight.hasSun });
    }
    h.report[mode]++; h.bound.push(rec);
  }
  h.report.missing = bind.size - found.size;
  if (h.report.missing) console.warn(`light: ${h.report.missing} of ${bind.size} baked meshes of ${man.id} were not found; they fall back to the volume`);

  Object.assign(h, {
    sample: (p, out, opts) => api.sampleIn(h, p, out, opts),
    mark: n => man.marks?.[n] ? { ...man.marks[n], position: new THREE.Vector3().fromArray(man.marks[n].pos) } : null,
    object: () => null, show() {},
    setIntensity(k) { h.intensity = k; h.L.field.gain = k; if (h.shading) h.shading.setGain(k); else if (o.into) h.bound.forEach(writeInto); else field(); },
    setMix(k) { h.shading?.setMix(k); },
    setGroup(n, k) { h.L.field.groups[n] = k; },
    async setVariant(name) {
      if (name === h.variant) return h;
      const L = await loadLighting(dir, man.variants[name].light, api.tier, refs), old = h.L;
      h.L = L; h.variant = name; field();
      for (const r of h.bound) { if (o.into) writeInto(r); else if (r.e && r.e.v0 !== undefined && L.vlight && r.own) vertexLight(T, r.own, r.e, L.vlight); }
      for (const m of mats.values()) if (m.mode !== 'volume') h.shading.bind(m.c, m.mode === 'vertex' ? { vertex: true, hasSun: L.vlight.hasSun } : L.maps[0], m.x);
      old.dispose(); return h;
    },
    update() {
      if (h.shading && h.L.field.volumes.length > 1) { const c = engine.camera.position; if (h.L.field.volumeAt(c.x, c.y, c.z) !== h.shading.vol) field(); }
    },
    stats: () => ({ ...h.report, calls: 0, tris: 0, texMB: +(h.L.bytes / 1048576).toFixed(1), probes: h.L.field.volumes.reduce((s, v) => s + v.n, 0) }),
    dispose() {
      if (h.dead) return; h.dead = true;
      for (const r of h.bound) {
        if (r.attr) r.mesh.geometry.setAttribute(o.into.attr, r.attr);
        r.mesh.geometry = r.geometry; r.mesh.material = r.material; r.own?.dispose();
      }
      h.shading?.dispose();
      if (!o.inPlace) for (const m of mats.values()) m.c.dispose();
      if (!useOwn) engine.impl?.setIrradiance?.(null);
      h.L.dispose(); api.drop(h);
    },
  });
  return api.adopt(h);
}
