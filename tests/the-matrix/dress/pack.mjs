// Pack the kit modelled by build_kit.py into a meshopt-compressed GLB and write its manifest.
//   npm i --prefix /tmp/gt meshoptimizer
//   node tests/the-matrix/dress/pack.mjs [/tmp/mx-dress-kit.bin]
// Each prop is one node. Attributes: POSITION, NORMAL, TEXCOORD_0 (tile units, v up),
// COLOR_0 (sRGB tint, occlusion) and _SURF (atlas cell, roughness, metalness, wear << 1 | tintable).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

let enc;
for (const p of [process.env.MESHOPT, 'meshoptimizer', '/tmp/gt/node_modules/meshoptimizer/index.js'].filter(Boolean)) {
  try { enc = (await import(p.startsWith('/') ? pathToFileURL(p).href : p)).MeshoptEncoder; break; } catch {}
}
if (!enc) { console.error('meshoptimizer missing: npm i --prefix /tmp/gt meshoptimizer'); process.exit(1); }
await enc.ready;

const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
const buf = readFileSync(process.argv[2] || '/tmp/mx-dress-kit.bin');
const jl = buf.readUInt32LE(0), head = JSON.parse(buf.subarray(4, 4 + jl).toString());
const body = buf.buffer.slice(buf.byteOffset + 4 + jl, buf.byteOffset + buf.length);

const J = { asset: { version: '2.0', generator: 'the-matrix dress kit' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [],
  materials: [{ name: 'dress_kit', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }] };
const chunks = []; let size = 0, fb = 0;
function view(data, count, stride, mode, filter) {
  const c = enc.encodeGltfBuffer(data, count, stride, mode);
  const ext = { buffer: 0, byteOffset: size, byteLength: c.length, byteStride: stride, count, mode };
  if (filter) ext.filter = filter;
  J.bufferViews.push({ buffer: 1, byteOffset: fb, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target: mode === 'ATTRIBUTES' ? 34962 : 34963, extensions: { EXT_meshopt_compression: ext } });
  const pad = (4 - (c.length % 4)) % 4; chunks.push(Buffer.from(c), Buffer.alloc(pad)); size += c.length + pad; fb += Math.ceil((count * stride) / 4) * 4;
  return J.bufferViews.length - 1;
}
const acc = o => J.accessors.push(o) - 1;
const r3 = v => Math.round(v * 1000) / 1000;
const man = {};
for (const h of head) {
  const idx = new Uint32Array(body.slice(h.idx, h.idx + h.i * 4));
  const [remap, n] = enc.reorderMesh(idx, true, false);
  const re = (A, off, k, K = k) => { const s = new A(body, off, h.n * k), o = new A(n * K); for (let i = 0; i < h.n; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < k; c++) o[remap[i] * K + c] = s[i * k + c]; return o; };
  const at = {
    POSITION: acc({ bufferView: view(enc.encodeFilterExp(re(Float32Array, h.pos, 3), n, 12, 14, 'SharedComponent'), n, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: n, type: 'VEC3', min: h.lo.map(v => v - 0.002), max: h.hi.map(v => v + 0.002) }),
    NORMAL: acc({ bufferView: view(enc.encodeFilterOct(re(Float32Array, h.nor, 3, 4), n, 4, 8), n, 4, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5120, normalized: true, count: n, type: 'VEC3' }),
    TEXCOORD_0: acc({ bufferView: view(enc.encodeFilterExp(re(Float32Array, h.uv, 2), n, 8, 12, 'SharedVector'), n, 8, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: n, type: 'VEC2' }),
    COLOR_0: acc({ bufferView: view(re(Uint8Array, h.col, 4), n, 4, 'ATTRIBUTES'), componentType: 5121, normalized: true, count: n, type: 'VEC4' }),
    _SURF: acc({ bufferView: view(re(Uint8Array, h.srf, 4), n, 4, 'ATTRIBUTES'), componentType: 5121, normalized: false, count: n, type: 'VEC4' }),
  };
  const big = n > 65535, I = big ? idx : Uint16Array.from(idx);
  const ind = acc({ bufferView: view(new Uint8Array(I.buffer), idx.length, big ? 4 : 2, 'TRIANGLES'), componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
  J.meshes.push({ name: h.name, primitives: [{ attributes: at, indices: ind, material: 0 }] });
  J.scenes[0].nodes.push(J.nodes.push({ name: h.name, mesh: J.meshes.length - 1 }) - 1);
  if (h.name.endsWith('@lo')) { man[h.name.slice(0, -3)].lo = h.i / 3; continue; }
  const { lod, settle, center, ao, sink, free, ...meta } = h.meta;
  man[h.name] = { ...meta, b: [...h.lo, ...h.hi].map(r3), tris: h.i / 3 };
}
J.buffers = [{ byteLength: size }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }];
J.extensionsUsed = J.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(chunks), hd = Buffer.alloc(20), bh = Buffer.alloc(8);
hd.writeUInt32LE(0x46546c67, 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(28 + js.length + bin.length, 8); hd.writeUInt32LE(js.length, 12); hd.writeUInt32LE(0x4e4f534a, 16);
bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(`${GAME}/assets/dress/kit.glb`, Buffer.concat([hd, js, bh, bin]));
writeFileSync(`${GAME}/dress/kitmanifest.js`, '// Generated by tests/the-matrix/dress/pack.mjs. Do not edit.\n// b: bounds [x0,y0,z0,x1,y1,z1]; on: mounting surface; lo: triangles of the reduced model.\nexport const PROPS = {\n' +
  Object.entries(man).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},\n`).join('') + '};\n');
console.log(`kit.glb: ${Object.keys(man).length} props, ${(bin.length / 1024) | 0} KiB`);
