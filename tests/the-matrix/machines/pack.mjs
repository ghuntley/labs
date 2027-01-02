// Writes the meshes bake.py collected as a GLB with EXT_meshopt_compression.
//   npm i --prefix /tmp/gt meshoptimizer
//   node pack.mjs <dir with man.json> <out.glb>
// A mesh whose extras carry `simplify: {ratio, error}` is reduced first, keeping its UVs.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

let mo;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/gt/node_modules/meshoptimizer/index.js'].filter(Boolean)) {
  try { mo = await import(p.startsWith('/') ? pathToFileURL(p).href : p); break; } catch {}
}
if (!mo) { console.error('meshoptimizer missing: npm i --prefix /tmp/gt meshoptimizer'); process.exit(1); }
const { MeshoptEncoder: enc, MeshoptSimplifier: simp } = mo;
await enc.ready; await simp.ready;

const [dir, dst] = process.argv.slice(2);
const man = JSON.parse(readFileSync(`${dir}/man.json`, 'utf8'));
const { posBits = 14, uvBits = 14, nBits = 8 } = man.opts || {};
const read = (f, T) => { const b = readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

const chunks = [], views = [], accs = []; let size = 0, fb = 0;
function view(data, count, stride, mode, filter, target) {
  const c = enc.encodeGltfBuffer(data, count, stride, mode);
  const ext = { buffer: 0, byteOffset: size, byteLength: c.length, byteStride: stride, count, mode };
  if (filter) ext.filter = filter;
  views.push({ buffer: 1, byteOffset: fb, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: ext } });
  const pad = (4 - c.length % 4) % 4; chunks.push(Buffer.from(c), Buffer.alloc(pad)); size += c.length + pad; fb += Math.ceil(count * stride / 4) * 4;
  return views.length - 1;
}
const acc = o => accs.push(o) - 1;
const J = { asset: { version: '2.0', generator: 'machines/pack.mjs' }, scene: 0, scenes: [{ nodes: [], extras: man.meta }], nodes: [], meshes: [], materials: [{ name: 'machine' }] };

man.meshes.forEach((m, i) => {
  const P = read(`${dir}/${i}.v`, Float32Array), N = read(`${dir}/${i}.n`, Float32Array), U = read(`${dir}/${i}.uv`, Float32Array), X = read(`${dir}/${i}.aux`, Uint8Array);
  let idx = read(`${dir}/${i}.f`, Uint32Array);
  const ex = { ...m.extras };
  if (ex.simplify) {
    const { ratio = 0.5, error = 0.02, tris, flags = ['Prune'] } = ex.simplify; delete ex.simplify;
    const A = new Float32Array(m.nv * 5);
    for (let v = 0; v < m.nv; v++) { A.set([N[v * 3], N[v * 3 + 1], N[v * 3 + 2], U[v * 2], U[v * 2 + 1]], v * 5); }
    const target = Math.floor((tris ? tris * 3 : idx.length * ratio) / 3) * 3;
    const before = idx.length / 3;
    [idx] = simp.simplifyWithAttributes(idx, P, 3, A, 5, [0.4, 0.4, 0.4, 4, 4], null, target, error, flags);
    console.log(`  ${m.name}: ${before} -> ${idx.length / 3} tris`);
  } else console.log(`  ${m.name}: ${idx.length / 3} tris`);
  const [remap, count] = enc.reorderMesh(idx, true, true);
  const re = (src, n, o = n) => { const r = new src.constructor(count * o); for (let v = 0; v < m.nv; v++) if (remap[v] !== 0xffffffff) for (let c = 0; c < n; c++) r[remap[v] * o + c] = src[v * n + c]; return r; };
  const pos = re(P, 3), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let v = 0; v < count; v++) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], pos[v * 3 + c]); max[c] = Math.max(max[c], pos[v * 3 + c]); }
  const at = {};
  at.POSITION = acc({ bufferView: view(enc.encodeFilterExp(pos, count, 12, posBits, 'SharedComponent'), count, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count, type: 'VEC3', min: min.map(v => v - 0.01), max: max.map(v => v + 0.01) });
  at.NORMAL = acc({ bufferView: view(enc.encodeFilterOct(re(N, 3, 4), count, 4, nBits), count, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962), componentType: 5120, normalized: true, count, type: 'VEC3' });
  const uv = re(U, 2), q = new Uint16Array(count * 2), lv = (1 << uvBits) - 1;
  let inRange = true; for (let k = 0; k < uv.length; k++) if (uv[k] < -1e-4 || uv[k] > 1.0001) { inRange = false; break; }
  if (inRange) {
    for (let k = 0; k < uv.length; k++) q[k] = Math.round(Math.round(Math.min(1, Math.max(0, uv[k])) * lv) / lv * 65535);
    at.TEXCOORD_0 = acc({ bufferView: view(new Uint8Array(q.buffer), count, 4, 'ATTRIBUTES', null, 34962), componentType: 5123, normalized: true, count, type: 'VEC2' });
  } else at.TEXCOORD_0 = acc({ bufferView: view(enc.encodeFilterExp(uv, count, 8, uvBits, 'SharedVector'), count, 8, 'ATTRIBUTES', 'EXPONENTIAL', 34962), componentType: 5126, count, type: 'VEC2' });
  at._AUX = acc({ bufferView: view(re(X, 4), count, 4, 'ATTRIBUTES', null, 34962), componentType: 5121, normalized: false, count, type: 'VEC4' });
  const big = count > 65535, I = big ? idx : Uint16Array.from(idx);
  const ind = acc({ bufferView: view(new Uint8Array(I.buffer, I.byteOffset, I.byteLength), idx.length, big ? 4 : 2, 'TRIANGLES', null, 34963), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
  J.meshes.push({ name: m.name, primitives: [{ attributes: at, indices: ind, material: 0 }] });
  J.nodes.push({ name: m.name, mesh: i, ...(Object.keys(ex).length ? { extras: ex } : {}) }); J.scenes[0].nodes.push(i);
});
J.accessors = accs; J.bufferViews = views;
J.buffers = [{ byteLength: size }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }];
J.extensionsUsed = J.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
const body = Buffer.concat(chunks), head = Buffer.alloc(20), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + body.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
bh.writeUInt32LE(body.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(dst, Buffer.concat([head, js, bh, body]));
console.log(`packed ${dst} ${((28 + js.length + body.length) / 1024) | 0} KiB`);
