// Compresses a GLB written by kit.py with EXT_meshopt_compression.
// Positions and UVs stay (filtered) floats so node transforms and metre UVs are preserved.
// Colours are stored as sqrt(linear) in 8 bits; view/kit.js squares them back.
//   npm i --prefix /tmp/gt meshoptimizer
//   node pack.mjs in.glb out.glb [posBits] [uvBits]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

let enc;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/gt/node_modules/meshoptimizer/index.js'].filter(Boolean)) {
  try { enc = (await import(p.startsWith('/') ? pathToFileURL(p).href : p)).MeshoptEncoder; break; } catch {}
}
if (!enc) { console.error('meshoptimizer missing: npm i --prefix /tmp/gt meshoptimizer'); process.exit(1); }
await enc.ready;

const [src, dst, pb = 16, ub = 14] = process.argv.slice(2);
const buf = readFileSync(src), jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl).toString());
const bin = buf.subarray(28 + jl);
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = J.accessors[i], v = J.bufferViews[a.bufferView], A = CT[a.componentType], n = NC[a.type];
  const off = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), stride = (v.byteStride || n * A.BYTES_PER_ELEMENT) / A.BYTES_PER_ELEMENT;
  const raw = new A(bin.buffer.slice(off, off + (stride * (a.count - 1) + n) * A.BYTES_PER_ELEMENT));
  const out = new Float32Array(a.count * n), k = a.normalized ? 1 / ({ 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType]) : 1;
  for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) out[e * n + c] = raw[e * stride + c] * k;
  return { d: out, n, count: a.count };
}
const chunks = [], views = [], accs = []; let size = 0, fb = 0;
function view(data, count, stride, mode, filter, target) {
  const c = enc.encodeGltfBuffer(data, count, stride, mode);
  const ext = { buffer: 0, byteOffset: size, byteLength: c.length, byteStride: stride, count, mode };
  if (filter) ext.filter = filter;
  views.push({ buffer: 1, byteOffset: fb, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: ext } });
  const pad = (4 - c.length % 4) % 4; chunks.push(Buffer.from(c), Buffer.alloc(pad)); size += c.length + pad; fb += Math.ceil(count * stride / 4) * 4;
  return views.length - 1;
}
const acc = (o) => accs.push(o) - 1;
for (const m of J.meshes || []) for (const p of m.primitives) {
  const M = J.materials?.[p.material] || {}, mat = M.name || '';
  // Every lit material keeps its UVs: palette colours carry shared breakup maps.
  const needUV = /^(lib_|tx_)/.test(mat) || /^pal_(matte|satin|gloss|metal|chrome|rough|cloth)/.test(mat), needC = true;
  const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL);
  const U = needUV && p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null;
  const C = needC && p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null;
  const idx = Uint32Array.from(read(p.indices).d);
  // weld vertices that agree after quantisation
  const seen = new Map(), same = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    let k = `${Math.round(P.d[i * 3] * 2000)},${Math.round(P.d[i * 3 + 1] * 2000)},${Math.round(P.d[i * 3 + 2] * 2000)}|${Math.round(N.d[i * 3] * 60)},${Math.round(N.d[i * 3 + 1] * 60)},${Math.round(N.d[i * 3 + 2] * 60)}`;
    if (U) k += `|${Math.round(U.d[i * 2] * 2000)},${Math.round(U.d[i * 2 + 1] * 2000)}`;
    if (C) for (let c = 0; c < 3; c++) k += ',' + Math.round(Math.sqrt(C.d[i * C.n + c]) * 255);
    const f = seen.get(k); if (f === undefined) { seen.set(k, i); same[i] = i; } else same[i] = f;
  }
  for (let i = 0; i < idx.length; i++) idx[i] = same[idx[i]];
  const [remap, count] = enc.reorderMesh(idx, true, true);
  const re = (A, n = A.n, fill = 0) => { const o = new Float32Array(count * n).fill(fill); for (let i = 0; i < A.count; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < Math.min(n, A.n); c++) o[remap[i] * n + c] = A.d[i * A.n + c]; return o; };
  const pos = re(P), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], pos[i * 3 + c]); max[c] = Math.max(max[c], pos[i * 3 + c]); }
  const at = {};
  at.POSITION = acc({ bufferView: view(enc.encodeFilterExp(pos, count, 12, +pb, 'SharedComponent'), count, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count, type: 'VEC3', min: min.map(v => v - 0.01), max: max.map(v => v + 0.01) });
  at.NORMAL = acc({ bufferView: view(enc.encodeFilterOct(re(N, 4), count, 4, 7), count, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962), componentType: 5120, normalized: true, count, type: 'VEC3' });
  if (U) at.TEXCOORD_0 = acc({ bufferView: view(enc.encodeFilterExp(re(U), count, 8, +ub, 'SharedVector'), count, 8, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count, type: 'VEC2' });
  if (C) {
    const c = re(C, 4, 1), q = new Uint8Array(count * 4);
    for (let i = 0; i < q.length; i++) q[i] = i % 4 === 3 ? 255 : Math.round(Math.sqrt(Math.min(1, Math.max(0, c[i]))) * 255);
    at.COLOR_0 = acc({ bufferView: view(q, count, 4, 'ATTRIBUTES', null, 34962), componentType: 5121, normalized: true, count, type: 'VEC4' });
  }
  const big = count > 65535, I = big ? idx : Uint16Array.from(idx);
  p.attributes = at;
  p.indices = acc({ bufferView: view(new Uint8Array(I.buffer), idx.length, big ? 4 : 2, 'TRIANGLES', null, 34963), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
}
J.asset.extras = { gammaColor: 1 };
J.accessors = accs; J.bufferViews = views;
J.buffers = [{ byteLength: size }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }];
J.extensionsUsed = [...new Set([...(J.extensionsUsed || []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
J.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
const body = Buffer.concat(chunks), head = Buffer.alloc(20), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + body.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
bh.writeUInt32LE(body.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(dst, Buffer.concat([head, js, bh, body]));
console.log(`packed ${dst} ${(buf.length / 1024) | 0} -> ${((28 + js.length + body.length) / 1024) | 0} KiB`);
