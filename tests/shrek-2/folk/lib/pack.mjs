// Packs raw part buffers written by pack.py into a meshopt-compressed GLB.
// node pack.mjs <dir>/manifest.json <out.glb>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const req = createRequire(import.meta.url);
let mo;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/pw/node_modules/meshoptimizer'].filter(Boolean)) {
  try { mo = await import(pathToFileURL(req.resolve(p)).href); break; } catch {}
}
if (!mo) { console.error('npm i --prefix /tmp/pw meshoptimizer'); process.exit(1); }
const { MeshoptEncoder: E, MeshoptSimplifier: S } = mo;
await E.ready; await S.ready;

const [src, out] = process.argv.slice(2);
const man = JSON.parse(readFileSync(src, 'utf8')), dir = dirname(src);
const blob = readFileSync(join(dir, man.bin));
const TA = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, i16: Int16Array, u8: Uint8Array, i8: Int8Array };
const CT = { f32: 5126, u32: 5125, u16: 5123, i16: 5122, u8: 5121, i8: 5120 };
const TY = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4' };
const get = r => { const T = TA[r.t], n = r.n * r.c; return new T(blob.buffer.slice(blob.byteOffset + r.o, blob.byteOffset + r.o + n * T.BYTES_PER_ELEMENT)); };

const G = { asset: { version: '2.0', generator: 'shrek-2 folk pack' }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: [], extras: man.extras || {} }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = []; let size = 0, fb = 0;
const pad = () => { while (size % 4) { chunks.push(new Uint8Array(1)); size++; } };
function view(raw, count, stride, mode, target) {
  const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  const enc = E.encodeGltfBuffer(bytes, count, stride, mode, 0);
  pad(); chunks.push(enc);
  const bv = { buffer: 1, byteOffset: fb, byteLength: bytes.byteLength, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: size, byteLength: enc.byteLength, byteStride: stride, count, mode } } };
  if (mode === 'ATTRIBUTES') bv.byteStride = stride;
  if (target) bv.target = target;
  size += enc.byteLength; fb += Math.ceil(bytes.byteLength / 4) * 4;
  G.bufferViews.push(bv); return G.bufferViews.length - 1;
}
function acc(arr, t, c, o = {}) {
  const n = arr.length / c, a = { bufferView: view(arr, n, c * arr.BYTES_PER_ELEMENT, 'ATTRIBUTES', o.target ?? 34962), componentType: CT[t], count: n, type: TY[c] };
  if (o.norm) a.normalized = true;
  if (o.minmax) { a.min = Array(c).fill(Infinity); a.max = Array(c).fill(-Infinity); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { a.min[k] = Math.min(a.min[k], arr[i * c + k]); a.max[k] = Math.max(a.max[k], arr[i * c + k]); } }
  G.accessors.push(a); return G.accessors.length - 1;
}
function iacc(idx, nv) {
  const big = nv > 65535, arr = big ? new Uint32Array(idx) : new Uint16Array(idx);
  G.accessors.push({ bufferView: view(arr, arr.length, big ? 4 : 2, 'TRIANGLES', 34963), componentType: big ? 5125 : 5123, count: arr.length, type: 'SCALAR' });
  return G.accessors.length - 1;
}
const stats = {};
for (const p of man.parts) {
  const s0 = size;
  let nv = p.nv; const A = {}; for (const k in p.attr) A[k] = { ...p.attr[k], d: get(p.attr[k]) };
  let idx = get(p.idx);
  const lods = [];
  // LODs share the vertex buffer
  for (const l of p.lods || []) {
    if (l.idx) { lods.push(Uint32Array.from(get(l.idx))); continue; }
    const target = Math.floor(idx.length * l.ratio / 3) * 3;
    let r;
    const from = l.src ? get(l.src) : idx;
    if (p.lock) r = S.simplifyWithAttributes(from, A.POSITION.d, 3, new Float32Array(nv), 1, [0], get(p.lock), target, l.err || 0.05, l.flags || []);
    else r = S.simplify(from, A.POSITION.d, 3, target, l.err || 0.05, l.flags || []);
    lods.push(Uint32Array.from(r[0]));
  }
  // reorder for locality (only when nothing else indexes vertices)
  const [remap, nu] = E.reorderMesh(idx, true, false);
  if (!p.keepOrder) {
    // vertices unused by lod0 but used by others: keep them all if any dropped
    // vertices no triangle uses are dropped
    if (lods.every(l => l.every(i => remap[i] !== 0xffffffff))) {
      for (const k in A) { const { d, c } = A[k], o = new d.constructor(nu * c); for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) for (let j = 0; j < c; j++) o[remap[i] * c + j] = d[i * c + j]; A[k].d = o; }
      for (const l of lods) for (let i = 0; i < l.length; i++) l[i] = remap[l[i]];
      p.remap = remap; nv = nu;
    } else idx = get(p.idx);
  } else idx = get(p.idx);

  const prim = { attributes: {}, indices: 0, extras: { ...p.extras } }, ex = prim.extras;
  // positions: 16-bit grid over the part box, stored as 4 x i16
  const P = A.POSITION.d, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6), q = ext / (p.bits ? 2 ** p.bits - 1 : 16383);
  const Q = new Uint16Array(nv * 4);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) Q[i * 4 + k] = Math.round((P[i * 3 + k] - lo[k]) / q);
  ex.q = [lo[0], lo[1], lo[2], q];
  { const a = acc(Q, 'u16', 4); G.accessors[a].type = 'VEC3'; G.accessors[a].min = [0, 0, 0]; G.accessors[a].max = [0, 1, 2].map(k => Math.round((hi[k] - lo[k]) / q)); prim.attributes.POSITION = a; }
  const N4 = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) N4.set(A.NORMAL.d.subarray(i * 3, i * 3 + 3), i * 4);
  prim.attributes.NORMAL = acc(new Int8Array(E.encodeFilterOct(N4, nv, 4, 8).slice().buffer), 'i8', 4, { norm: true });
  { const bv = G.bufferViews[G.accessors[prim.attributes.NORMAL].bufferView]; bv.extensions.EXT_meshopt_compression.filter = 'OCTAHEDRAL'; G.accessors[prim.attributes.NORMAL].type = 'VEC3'; }
  for (const k in A) {
    if (k === 'POSITION' || k === 'NORMAL') continue;
    const { d, c, t, norm } = A[k];
    if (c === 3 && t !== 'f32') throw new Error('pad ' + k);
    prim.attributes[k] = acc(d, t, c, { norm });
  }
  prim.indices = iacc(idx, nv);
  // ordering triangles for the vertex cache also shrinks them
  for (const l of lods) if (l.length) { const [rm, nu2] = E.reorderMesh(l, true, false), back = new Uint32Array(nu2); for (let i = 0; i < rm.length; i++) if (rm[i] !== 0xffffffff) back[rm[i]] = i; for (let i = 0; i < l.length; i++) l[i] = back[l[i]]; }
  if (lods.length) ex.lods = lods.map(l => iacc(l, nv));
  // sparse morphs: delta-coded u16 indices and i8x4 offsets scaled per shape
  if (p.morphs) {
    ex.morphs = []; const ind = [], del = []; let off = 0;
    for (const m of p.morphs) {
      const I = get(m.i), D = get(m.d); let mx = 1e-9; for (const v of D) mx = Math.max(mx, Math.abs(v));
      const sc = mx / (man.mq || 127), list = Array.from(I, (v, i) => [p.remap ? p.remap[v] : v, i]).filter(e => e[0] !== 0xffffffff).sort((a, b) => a[0] - b[0]);
      let prev = 0;
      for (const [v, i] of list) { ind.push(v - prev, 0); del.push(Math.round(D[i * 3] / sc), Math.round(D[i * 3 + 1] / sc), Math.round(D[i * 3 + 2] / sc), 0); prev = v; }
      ex.morphs.push([m.name, off, list.length, sc]); off += list.length;
    }
    if (off) { ex.morphIdx = acc(new Uint16Array(ind), 'u16', 2, { target: 0 }); ex.morphData = acc(new Int8Array(del), 'i8', 4, { target: 0 }); }
  }
  G.meshes.push({ name: p.name, primitives: [prim] });
  G.nodes.push({ name: p.name, mesh: G.meshes.length - 1, translation: lo, scale: [q, q, q] });
  G.scenes[0].nodes.push(G.nodes.length - 1);
  stats[p.name] = `${(idx.length / 3) | 0}t ${(nv)}v ${(size - s0) >> 10}K` + (lods.length ? ' lods ' + lods.map(l => l.length / 3).join('/') : '');
}
pad();
G.buffers = [{ byteLength: size }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }];
let js = Buffer.from(JSON.stringify(G)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 32)]);
const head = Buffer.alloc(12), c0 = Buffer.alloc(8), c1 = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + size, 8);
c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4e4f534a, 4); c1.writeUInt32LE(size, 0); c1.writeUInt32LE(0x004e4942, 4);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([head, c0, js, c1, ...chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))]));
console.log(out.split('/').pop(), (size / 1024).toFixed(0) + 'K', JSON.stringify(stats));
