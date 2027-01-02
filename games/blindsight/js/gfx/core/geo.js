// Reads meshes written by tests/blindsight/core/bsgeo.py.
import * as THREE from '../three.js';

const NAMES = { pos: 'position', nrm: 'normal', uv: 'uv', uv1: 'uv1', tan: 'tangent', col: 'color', mask: 'mask', joints: 'skinIndex', weights: 'skinWeight' };
const NORM = new Set(['nrm', 'col', 'mask', 'weights']);

// Plain arrays under their interchange names: { n, attrs: {name: {array, size, normalized}}, index, desc }.
export function decodeMesh(pk, desc) {
  if (typeof desc === 'string') desc = pk.meshes[desc];
  desc ||= pk.mesh;
  const k = desc.key, attrs = {};
  for (const [name, [size, mode, a, b]] of Object.entries(desc.attrs)) {
    const src = pk.v[`${k}.${name}`];
    let array = src, normalized = false;
    if (mode === 'q') { array = new Float32Array(src.length); for (let i = 0; i < src.length; i++) { const c = i % size; array[i] = a[c] + src[i] * b[c]; } }
    else if (mode === 'n' || (mode !== 'i' && NORM.has(name) && !(src instanceof Float32Array))) normalized = true;
    attrs[name] = { array, size, normalized };
  }
  return { n: desc.n, attrs, index: pk.v[`${k}.idx`], desc };
}

// A BufferGeometry for one level of detail. Groups index desc.groups.
export function geometry(pk, desc, lod = 0, shared) {
  const m = shared || decodeMesh(pk, desc), d = m.desc, g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(m.attrs)) g.setAttribute(NAMES[name] || name, m.buf?.[name] || new THREE.BufferAttribute(a.array, a.size, a.normalized));
  m.buf ||= Object.fromEntries(Object.keys(m.attrs).map(n => [n, g.attributes[NAMES[n] || n]]));
  m.ibuf ||= new THREE.BufferAttribute(m.index, 1);
  g.setIndex(m.ibuf);
  const L = d.lods?.length ? d.lods[Math.min(lod, d.lods.length - 1)] : d.groups.map(q => [q.start, q.count]);
  L.forEach(([s, c], i) => { if (c) g.addGroup(s, c, i); });
  const b = d.bounds; g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  g.userData = { groups: d.groups, sockets: d.sockets || {}, meta: d.meta || {}, lods: d.lods?.length || 1, mesh: m };
  return g;
}

// One geometry per group, sharing nothing, for code that wants a single material per mesh.
export function split(pk, desc, lod = 0) {
  const m = decodeMesh(pk, desc), d = m.desc, L = d.lods?.length ? d.lods[Math.min(lod, d.lods.length - 1)] : d.groups.map(q => [q.start, q.count]);
  const out = [];
  L.forEach(([s, c], gi) => {
    if (!c) return;
    const map = new Int32Array(m.n).fill(-1), idx = new Uint32Array(c); let n = 0;
    for (let i = 0; i < c; i++) { const v = m.index[s + i]; if (map[v] < 0) map[v] = n++; idx[i] = map[v]; }
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(m.attrs)) {
      const arr = new a.array.constructor(n * a.size);
      for (let v = 0; v < m.n; v++) { const j = map[v]; if (j >= 0) for (let q = 0; q < a.size; q++) arr[j * a.size + q] = a.array[v * a.size + q]; }
      g.setAttribute(NAMES[name] || name, new THREE.BufferAttribute(arr, a.size, a.normalized));
    }
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : Uint16Array.from(idx), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    out.push({ geo: g, group: d.groups[gi] });
  });
  return out;
}
