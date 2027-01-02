// Loads authored sets and model libraries written by tests/blindsight/core/bsgeo.py.
import * as THREE from '../three.js';
import { pack, release } from '../assets.js';
import { decodeMesh, geometry, split } from './geo.js';
import { resolve, prepare, isLegacy, free, hold, clone } from './material.js';
import { hub } from './hub.js';

const descOf = (pk, g) => { const d = pk.materials?.[g.material] ?? g.material; return g.params ? { ...(typeof d === 'string' ? { surface: d } : d), ...g.params } : d; };
const noShadow = d => typeof d === 'object' && ['emissive', 'unlit', 'glass', 'decal', 'backdrop'].includes(d.kind);
export const lodFor = (n, bias = 0) => Math.max(0, Math.min(n - 1, [3, 2, 1, 0, 0][hub.level] + bias));

// Builds the meshes of one descriptor. Returns [{ mesh, desc }].
async function meshes(pk, md, { scope, lod = 0, count = 0, tint } = {}) {
  const out = [], descs = md.groups.map(g => descOf(pk, g));
  const mats = await Promise.all(descs.map(d => (d.kind === 'occluder' ? null : resolve(d, scope))));
  const make = (g, m) => (count ? new THREE.InstancedMesh(g, m, count) : new THREE.Mesh(g, m));
  if (descs.some(isLegacy)) {
    for (const { geo, group } of split(pk, md, lod)) {
      const i = md.groups.indexOf(group); if (!mats[i]) continue;
      let d = descs[i]; if (tint && isLegacy(d)) d = { ...(typeof d === 'string' ? { surface: d } : d), tint };
      out.push({ mesh: make(prepare(geo, d), mats[i]), desc: d });
    }
  } else if (mats.some(Boolean)) {
    const g = geometry(pk, md, lod);
    if (mats.length === 1) { g.clearGroups(); const L = md.lods?.[Math.min(lod, md.lods.length - 1)]?.[0]; if (L) g.setDrawRange(L[0], L[1]); out.push({ mesh: make(g, mats[0]), desc: descs[0] }); }
    else out.push({ mesh: make(g, mats.map(m => m || new THREE.MeshBasicMaterial({ visible: false }))), desc: descs.find(d => d.kind !== 'occluder'), descs });
  }
  for (const o of out) { o.mesh.castShadow = !noShadow(o.desc); o.mesh.receiveShadow = true; }
  return out;
}

// A model from a library, in the shape kit.js hands out: { name, parts: [{ name, geo, mat }], box, sockets, meta }.
export async function loadModel(file, name, o = {}) {
  const pk = await pack(file), md = pk.meshes[name];
  if (!md) throw new Error(`No model ${name} in ${file}`);
  const lod = o.lod ?? lodFor(md.lods?.length || 1), parts = [];
  for (const { geo, group } of split(pk, md, lod)) {
    const d = descOf(pk, group); if (d.kind === 'occluder') continue;
    parts.push({ name: isLegacy(d) ? (d.surface || d) : `${file}:${group.material}${group.params ? JSON.stringify(group.params) : ''}`, geo: prepare(geo, d), mat: await resolve(d), own: !isLegacy(d), cast: !noShadow(d) });
  }
  const b = md.bounds;
  return { name, parts, box: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])), sockets: md.sockets || {}, meta: md.meta || {} };
}

// Applies a variant over a set description.
export function variantOf(pk, name) {
  const v = pk.variants?.[name] || {};
  const lights = (v.lights || pk.lights || []).map(l => {
    const k = typeof v.lightScale === 'number' ? v.lightScale : v.lightScale?.[l.group || ''] ?? 1;
    return { ...l, intensity: l.intensity * k, ...(v.set?.[l.id] || {}) };
  }).filter(l => l.intensity > 0);
  return { name, ...v, lights, sun: v.sun !== undefined ? v.sun : pk.sun, sky: v.sky !== undefined ? v.sky : pk.sky, look: { ...pk.look, ...v.look }, data: { ...pk.data, ...v.data } };
}

const hex = c => new THREE.Color(c[0], c[1], c[2]).getHex();

// Loads a set. Returns a handle for Scenery (see CONTRACT.md, "Sets").
// o: { variant, lit: path of the bake (default: hub.services.light decides), keep, replace }
export async function loadSet(file, o = {}) {
  const pk = await pack(file), V = variantOf(pk, o.variant), scope = new Set();
  const root = new THREE.Group(); root.name = pk.id;
  const tagged = {}, pieces = [], M = new THREE.Matrix4();
  const hide = new Set(V.hide || []), show = new Set(V.show || []);
  await Promise.all(pk.pieces.map(async (p, i) => {
    if ((p.detail || 0) > hub.level || p.lit === 'occluder') return;
    if (p.only && !p.only.includes(o.variant) && !show.has(p.tag)) return;
    if (p.tag && hide.has(p.tag)) return;
    const md = pk.meshes[p.mesh], list = await meshes(pk, md, { scope, lod: lodFor(md.lods?.length || 1, o.lodBias || 0), count: p.matrices?.length || 0, tint: p.tint });
    let parent = root;
    if (p.tag) { parent = tagged[p.tag] ||= new THREE.Group(); parent.name = p.tag; if (!parent.parent) root.add(parent); }
    for (const { mesh, desc, descs } of list) {
      if (p.matrices) { p.matrices.forEach((m, k) => mesh.setMatrixAt(k, M.fromArray(m))); mesh.computeBoundingSphere(); }
      else if (p.matrix) { mesh.matrixAutoUpdate = false; mesh.matrix.fromArray(p.matrix); mesh.matrixWorldNeedsUpdate = true; }
      if (p.shadow === false || p.cast === false) mesh.castShadow = false;
      mesh.userData.piece = i; parent.add(mesh); pieces.push({ mesh, p, i, desc, descs });
    }
  }));
  hold(scope);
  const lights = V.lights.map(l => ({ ...l, pos: new THREE.Vector3(...l.pos), color: hex(l.color), rgb: l.color, i: l.intensity, range: l.range || 12 }));
  const h = {
    id: pk.id, file, pk, variant: V, root, tagged, pieces, lights, marks: pk.marks || {}, data: V.data, look: V.look, fx: [...(pk.fx || []), ...(V.fx || [])],
    replace: o.replace ?? pk.data?.replace ?? 'all', keep: o.keep ?? pk.data?.keep,
    object: t => tagged[t],
    dispose() { root.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); h.bake?.dispose?.(); if (o.free !== false) { free(scope); release(file); } },
  };
  const L = hub.services.light;
  if (L?.apply && o.lit !== false) h.bake = await L.apply(h, { ...o, clone });
  return h;
}
export { decodeMesh };
