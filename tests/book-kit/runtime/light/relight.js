// Applies a relight bake to a host's own meshes, leaving them in place.
import * as THREE from '../three.js';
import { meshKeys, skipReason, readAttr } from './capture.js';
import { decodeBind, decodeRefs } from './format.js';
import { loadManifest, loadLighting, fetchPack, facts, kitBake } from './set.js';
import { Mixer, texelPositions, lerp3, flickers, stepFlicker } from './mix.js';
import { TUNING } from './tuning.js';
import { evalField as evalSH, linearSH } from './volume.js';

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
 *       volume (true: also light unmatched meshes from the volume), inPlace (patch shared materials instead of copies),
 *       mode 'auto'|'full'|'volume' ('volume' ignores geometry keys and lights every mesh from the volume; also keys:false),
 *       active (false: load suspended), watch (volume mode: pick up meshes added later)
 */
export async function relight(api, dir, root, o = {}) {
  const man = await loadManifest(dir), engine = api.engine, gl = api.gl;
  const check = v => { if (!man.variants[v]) throw new Error(`light: ${man.id} has no variant ${v}; it has ${Object.keys(man.variants).join(', ')}`); };
  const variant = o.variant || man.default; check(variant);
  const T = o.three || THREE;
  let volOnly = o.mode === 'volume' || o.keys === false || o.volumeOnly === true || !!man.volumeOnly;
  let bindPk = volOnly ? null : await fetchPack(dir + man.variants[variant].geo);
  let refs = bindPk && decodeRefs(bindPk);
  const bindFor = v => bindPk ? decodeBind(bindPk, v) : new Map();
  let bind = bindFor(variant);
  const scoped = !!bindPk?.meta.entries.some(e => e.variants);

  const find = (keys, table) => {
    const out = new Map(), found = new Set(), loose = new Map();
    // a mesh that moved slightly or was renamed in its parents still matches on its fingerprint when unique
    for (const k of table.keys()) { const f = k.split('#')[1]; if (f) loose.set(f, loose.has(f) ? null : k); }
    for (const [mesh, key] of keys) {
      let e = table.get(key), k = key;
      if (!e) { const f = loose.get(key.split('#')[1]); if (f && !found.has(f)) { e = table.get(f); k = f; } }
      if (!e || found.has(k)) continue;
      const g = mesh.geometry, n = g.attributes.position.count;
      if (e.n !== n) continue;
      if (e.lit === 'lightmap' && e.ni !== (g.index ? g.index.count : n - n % 3)) continue;
      found.add(k); out.set(mesh, e);
    }
    return out;
  };
  // geometry that no longer matches (another detail tier) falls back to the volume without downloading lightmaps
  if (!volOnly && (o.mode || 'auto') === 'auto' && bind.size && !find(meshKeys(root, o.key), bind).size) {
    console.warn(`light: none of the ${bind.size} baked meshes of ${man.id} match this geometry; lighting from the volume`);
    volOnly = true; bindPk = refs = null; bind = new Map();
  }
  const load = v => loadLighting(dir, man.variants[v].light, api.tier, refs, { surfaces: !volOnly, probes: o.probes === true });
  const L0 = await load(variant);
  const b = man.bounds;
  let on = o.active !== false, ticket = 0, dirty = false, vi = 0, flick = [], time = 0, watchT = 0, grid, vparts = [];
  const groups = {};
  const h = {
    id: man.id, variant, variants: Object.keys(man.variants), root, man, L: L0, o, dir, moved: false, intensity: o.intensity ?? 1, mode: volOnly ? 'volume' : 'full',
    bounds: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])),
    lights: [], exposure: L0.meta.ref || 1, bound: [], report: {},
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
  const bakeOf = (mode, L = h.L, map = mixer.shown) => mode === 'volume' ? null : mode === 'vertex' ? (L.vlight ? { vertex: true, hasSun: L.vlight.hasSun || !!mixer.fade?.from.vlight?.hasSun } : null) : map;
  const showVolume = (V, i, hasSun) => {
    if (h.shading) h.shading.setVolume(V, hasSun);
    else if (!useOwn && on && api.owner === h) engine.impl?.setIrradiance?.({ min: V.min, step: V.step, dims: V.dims, sh: linearSH(V, o.direct !== 'keep'), vis: V.sky, sun: hasSun ? V.sun : undefined, occ: V.occ, intensity: h.intensity, fade: o.volumeFade ?? 2 });
  };
  const mixer = new Mixer({
    grid: () => grid !== undefined ? grid : (grid = (ps => ps.length ? texelPositions(ps) : null)(h.bound.filter(r => r.e?.lit === 'lightmap').map(r => ({ pos: readAttr(r.own.attributes.position, 3), uv: r.own.attributes[UV].array, index: r.own.index.array, matrix: r.mesh.matrixWorld })))),
    vertices: () => vparts,
    show: map => { for (const m of mats.values()) if (m.mode === 'lightmap' || m.mode === 'hybrid') { if (h.shading) h.shading.bind(m.c, map, map ? m.x : {}); else kitBake(m.c, map); } },
    showVolume, split: o.direct === 'keep',
    volumeIndex: () => Math.max(0, Math.min(vi, h.L.field.volumes.length - 1)),
  });

  const pickVolume = () => { const c = engine.camera.getWorldPosition(new THREE.Vector3()), vs = h.L.field.volumes; return Math.max(0, vs.indexOf(h.L.field.volumeAt(c.x, c.y, c.z))); };
  const field = (sun = h.L.hasSun ? h.L.meta.sun.dir : null) => {
    const L = h.L; L.field.gain = h.intensity; L.field.groups = groups;
    vi = pickVolume();
    if (h.shading) { h.shading.setField(L.field, L.field.volumes[vi], { sun, level: L.meta.avg }); h.shading.setGain(h.intensity); }
  };
  const facts_ = () => {
    const F = facts(man, h.L, h.variant);
    Object.assign(h, { marks: F.marks, colliders: F.colliders, cameras: F.cameras, portals: F.portals, data: F.data, exposure: h.L.meta.ref || 1 });
    h.lights = (h.L.meta.lights || []).map(l => ({ ...l, handle: null }));
    flick = o.flicker === false ? [] : flickers(h.L);
  };
  field(); facts_();
  mixer.L = L0; mixer.shown = L0.maps[0] || null;
  const enter = () => { if (!useOwn && !o.into) { api.claim(h); mixer.volume(); } };
  const leave = () => { if (!useOwn && !o.into) api.release(h); };

  const matFor = (m, mode) => {
    if (!gl.patchable(m) || m.userData?.kitSkip) return null;
    const k = m.uuid + mode;
    if (!mats.has(k)) {
      const c = o.inPlace ? m : gl.cloneMaterial(m), bake = bakeOf(mode);
      const x = mode === 'volume' || mode === 'vertex' ? {} : { uv: UV, hybrid: mode === 'hybrid' };
      h.shading.bind(c, bake, bake ? x : {}); mats.set(k, { src: m, c, mode, x });
    }
    return mats.get(k).c;
  };

  // Writes baked irradiance into an attribute the host shader already reads.
  const writeInto = (rec, L = h.L, target = null) => {
    const { attr, scale = 1 } = o.into, g = rec.mesh.geometry, n = g.attributes.position.count, vl = L.vlight;
    const d = target || new Float32Array(n * 3), k = scale * h.intensity, F = L.field, grouped = F.grouped;
    const P = readAttr(g.attributes.position, 3), N = g.attributes.normal ? readAttr(g.attributes.normal, 3) : null, sh = new Float32Array(12), p = new THREE.Vector3(), q = new THREE.Vector3(), out = [0, 0, 0];
    const nm = new THREE.Matrix3().getNormalMatrix(rec.mesh.matrixWorld), own = rec.e?.lit === 'vertex' && vl;
    for (let i = 0; i < n; i++) {
      if (own && !grouped) { for (let c = 0; c < 3; c++) d[i * 3 + c] = vl.light[(rec.e.v0 + i) * 4 + c] * k; continue; }
      p.fromArray(P, i * 3).applyMatrix4(rec.mesh.matrixWorld); if (N) q.fromArray(N, i * 3).applyMatrix3(nm).normalize(); else q.set(0, 1, 0);
      p.addScaledVector(q, 0.2);
      const f = k * (grouped ? F.groupGain(p.x, p.y, p.z) : 1);
      if (own) { for (let c = 0; c < 3; c++) d[i * 3 + c] = vl.light[(rec.e.v0 + i) * 4 + c] * f; continue; }
      const V = F.volumeAt(p.x, p.y, p.z); if (!V) break;
      V.locate(p.x, p.y, p.z).gather(V.sh, sh); evalSH(sh, q.x, q.y, q.z, out);
      for (let c = 0; c < 3; c++) d[i * 3 + c] = out[c] * f;
    }
    if (!target) { rec.mine = new T.BufferAttribute(d, 3); if (on) g.setAttribute(attr, rec.mine); }
    return d;
  };

  const hiddenUp = m => { for (let p = m; p && p !== root.parent; p = p.parent) if (!p.visible) return true; return false; };
  const seen = new Set();
  const attach = (mesh, e) => {
    seen.add(mesh);
    const g = mesh.geometry, how = o.filter?.(mesh);
    if (how === false || how === 'skip') return;
    if (!e && (skipReason(mesh) || (!o.hidden && !volOnly && hiddenUp(mesh)) || o.volume === false)) { h.report.skipped++; return; }
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const rec = { mesh, e, geometry: g, material: mesh.material };
    if (o.into) {
      if (!g.attributes[o.into.attr]) return;
      rec.attr = g.attributes[o.into.attr]; writeInto(rec); h.bound.push(rec); h.report[e ? 'vertex' : 'volume']++; return;
    }
    const mode = !e ? 'volume' : e.lit === 'vertex' ? 'vertex' : e.split !== undefined ? 'hybrid' : 'lightmap';
    const vl = h.L.vlight || (e?.v0 !== undefined ? { light: new Float32Array((e.v0 + (e.vn ?? e.n)) * 4), dir: new Float32Array((e.v0 + (e.vn ?? e.n)) * 3) } : null);
    if (h.shading) {
      if (mode === 'volume' && list.every(m => !m || (m.transparent && m.opacity < 0.5) || m.blending === 2)) { h.report.skipped++; return; }
      const next = list.map(m => matFor(m, mode));
      if (next.every(m => !m)) { h.report.skipped++; return; }
      if (e?.lit === 'lightmap') mesh.geometry = rec.own = rebind(T, g, e);
      else if (e) mesh.geometry = rec.own = g.clone();
      rec.lit = Array.isArray(mesh.material) ? next.map((m, i) => m || list[i]) : next[0];
      mesh.material = rec.lit;
    } else {
      // engine path: only materials that accept a bake descriptor
      const kit = list.filter(m => m?.userData.kit?.setBake);
      if (!e || !kit.length || mode === 'hybrid') { h.report.volume++; return; }
      if (mode === 'lightmap') { mesh.geometry = rec.own = rebind(T, g, e); rec.own.setAttribute('uv1', rec.own.attributes[UV]); }
      else mesh.geometry = rec.own = g.clone();
      rec.kit = kit; rec.mode = mode;
      for (const m of kit) { mats.set(m.uuid + mode, { src: m, c: m, mode }); kitBake(m, bakeOf(mode)); }
    }
    if (e && e.v0 !== undefined && vl) {
      vertexLight(T, mesh.geometry, e, vl);
      const G = mesh.geometry, at = e.split ?? 0, count = e.vn ?? e.n, P = readAttr(G.attributes.position, 3), M = mesh.matrixWorld, v = new THREE.Vector3();
      vparts.push({ light: G.attributes.bakeLight, dir: G.attributes.bakeDir, v0: e.v0, at, count, pos: (i, out) => { v.fromArray(P, (at + i) * 3).applyMatrix4(M); out[0] = v.x; out[1] = v.y; out[2] = v.z; return out; } });
    }
    h.report[mode]++; h.bound.push(rec);
  };
  const put = (r, lit) => {
    if (r.attr) { r.mesh.geometry.setAttribute(o.into.attr, lit ? r.mine : r.attr); return; }
    if (r.own) r.mesh.geometry = lit ? r.own : r.geometry;
    if (r.lit && o.inPlace) { for (const m of mats.values()) if ([].concat(r.lit).includes(m.c)) { if (lit) { const bk = bakeOf(m.mode); h.shading.bind(m.c, bk, bk ? m.x : {}); } else h.shading.release(m.c); } }
    else if (r.lit) r.mesh.material = lit ? r.lit : r.material;
    if (r.kit) for (const m of r.kit) kitBake(m, lit ? bakeOf(r.mode) : null);
  };
  const unbind = () => {
    for (const r of h.bound) { put(r, false); r.own?.dispose(); }
    h.bound = []; vparts = []; grid = undefined; seen.clear();
  };
  const walk = fn => { const go = m => { if (m.isMesh && m.geometry?.attributes?.position && !seen.has(m)) fn(m); for (const c of m.children) go(c); }; go(root); };
  const bindAll = (quiet = false) => {
    h.report = { lightmap: 0, hybrid: 0, vertex: 0, volume: 0, missing: 0, skipped: 0 };
    root.updateMatrixWorld(true);
    if (volOnly) walk(m => attach(m, null));
    else {
      const keys = meshKeys(root, o.key), hit = find(keys, bind);
      for (const mesh of keys.keys()) attach(mesh, hit.get(mesh) || null);
      h.report.missing = bind.size - hit.size;
      if (h.report.missing && !quiet) console.warn(`light: ${h.report.missing} of ${bind.size} baked meshes of ${man.id} were not found; they fall back to the volume`);
    }
    if (h.L.field.grouped) mixer.settle(h.L);
    if (!on) for (const r of h.bound) put(r, false);
  };
  bindAll(); enter();

  const rebindVertex = (L, hasSun) => { for (const m of mats.values()) if (m.mode === 'vertex') { const bk = L.vlight ? { vertex: true, hasSun } : null; if (h.shading) h.shading.bind(m.c, bk, m.x); else kitBake(m.c, bk); } };
  const rescope = (name, fading) => {
    if (!scoped) return;
    const next = bindFor(name), same = next.size === bind.size && [...next].every(([k, e]) => bind.get(k)?.key === e.key);
    bind = next;
    // meshes the host has not swapped yet read the volume until refresh()
    if (!same) { unbind(); bindAll(fading); }
  };

  Object.defineProperties(h, {
    active: { get: () => on, set: v => { if (v) h.resume(); else h.suspend(); }, enumerable: true },
    fading: { get: () => !!mixer.fade || flick.length > 0 },
    liveGroups: { get: () => h.L.field.live },
  });
  Object.assign(h, {
    groups,
    reclaim: () => mixer.volume(),
    sample: (p, out, opts) => api.sampleIn(h, p, out, opts),
    mark: n => h.marks[n] ? { ...h.marks[n], position: new THREE.Vector3().fromArray(h.marks[n].pos) } : null,
    object: () => null, show() {},
    setIntensity(k) {
      h.intensity = k; h.L.field.gain = k;
      if (h.shading) h.shading.setGain(k); else if (o.into) h.bound.forEach(r => writeInto(r));
      else { mixer.volume(); for (const m of mats.values()) { const bk = bakeOf(m.mode); if (bk) kitBake(m.c, { ...bk, intensity: k }); } }
    },
    setMix(k) { h.shading?.setMix(k); },
    setGroup(n, k) { groups[n] = Math.max(0, +k || 0); if (h.L.field.live.includes(n)) dirty = true; api.touch(); },
    // Re-reads the host meshes, after the host rebuilt or added geometry.
    refresh() { mixer.finish(); unbind(); bindAll(); return h; },
    suspend() { if (!on || h.dead) return h; mixer.finish(); on = false; for (const r of h.bound) put(r, false); leave(); api.park(h); return h; },
    resume() { if (on || h.dead) return h; on = true; for (const r of h.bound) put(r, true); api.unpark(h); enter(); return h; },
    async setVariant(name, opt = {}) {
      check(name);
      const fade = Math.max(0, +(typeof opt === 'number' ? opt : opt?.fade) || 0), my = ++ticket;
      if (name === h.variant) { if (mixer.fade) { if (fade) await mixer.fade.done; else mixer.finish(); } return h; }
      const L = await load(name);
      if (h.dead || my !== ticket) { L.dispose(); return h; }
      mixer.finish();
      const A = h.L;
      L.field.gain = h.intensity; L.field.groups = groups;
      h.L = L; h.variant = name;
      rescope(name, fade > 0 && on); facts_();
      if (fade > 0 && on) {
        const sa = A.hasSun ? A.meta.sun.dir : null, sb = L.hasSun ? L.meta.sun.dir : null;
        field(sb || sa);
        rebindVertex(L, !!(A.vlight?.hasSun || L.vlight?.hasSun));
        if (o.into) for (const r of h.bound) { r.a0 = r.mine.array.slice(); r.b0 = writeInto(r, L, new Float32Array(r.a0.length)); }
        const done = mixer.start(A, L, fade, (t, heavy) => {
          if (h.shading && sa && sb) { const u = h.shading.u.klSun.value, d = new THREE.Vector3(...lerp3(sa, sb, t)).normalize(); u.x = d.x; u.y = d.y; u.z = d.z; }
          if (!heavy) return;
          h.exposure = (A.meta.ref || 1) + ((L.meta.ref || 1) - (A.meta.ref || 1)) * t;
          if (h.shading) h.shading.u.klK2.value.x = Math.max(A.meta.avg + (L.meta.avg - A.meta.avg) * t, 1e-3);
          if (o.into) for (const r of h.bound) { const d = r.mine.array; for (let i = 0; i < d.length; i++) d[i] = r.a0[i] + (r.b0[i] - r.a0[i]) * t; r.mine.needsUpdate = true; }
        });
        mixer.fade.end = () => {
          field(); rebindVertex(L, !!L.vlight?.hasSun); h.exposure = L.meta.ref || 1;
          if (L.field.grouped) mixer.volume();
          if (o.into) for (const r of h.bound) { r.mine.array.set(r.b0); r.mine.needsUpdate = true; r.a0 = r.b0 = null; }
          api.touch(); A.dispose();
        };
        await done;
        return h;
      }
      field(); rebindVertex(L, !!L.vlight?.hasSun); mixer.settle(L);
      if (o.into) h.bound.forEach(r => writeInto(r));
      api.touch(true); A.dispose();
      return h;
    },
    update(dt = 0) {
      if (!on) return;
      time += dt; mixer.update(dt);
      if (dirty && !mixer.fade) { dirty = false; if (o.into) h.bound.forEach(r => writeInto(r)); else mixer.settle(h.L); }
      if (flick.length && h.shading) { const c = engine.comfort?.flash; h.shading.setGain(h.intensity * stepFlicker(flick, h.L, time, c === undefined ? 1 : +c || 0, o.flicker ?? TUNING.flickerDepth)); }
      if (h.L.field.volumes.length > 1 && pickVolume() !== vi) { field(); mixer.volume(); }
      if ((o.watch ?? volOnly) && (watchT += dt) > TUNING.watchEveryS) { watchT = 0; walk(m => attach(m, null)); }
    },
    stats: () => ({ ...h.report, mode: h.mode, calls: 0, tris: 0, texMB: +(h.L.bytes / 1048576).toFixed(2), downloadKB: man.variants[h.variant]?.kb, probes: h.L.field.volumes.reduce((s, v) => s + v.n, 0) }),
    dispose() {
      if (h.dead) return; h.dead = true;
      mixer.dispose(); unbind();
      h.shading?.dispose();
      if (h.shading && !o.inPlace) for (const m of mats.values()) m.c.dispose();
      leave();
      h.L.dispose(); api.drop(h);
    },
  });
  return api.adopt(h);
}
