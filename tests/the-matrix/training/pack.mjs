// Recompresses Blender GLBs with filtered meshopt streams. Positions and UVs stay 32-bit floats
// (exponential filter); normals become normalized bytes (KHR_mesh_quantization).
//   npm i --prefix /tmp/gp meshoptimizer && node tests/the-matrix/training/pack.mjs file.glb...
import { readFileSync, writeFileSync } from 'node:fs';
const { MeshoptEncoder: Enc, MeshoptDecoder: Dec } = await import(process.env.MESHOPT || '/tmp/gp/node_modules/meshoptimizer/index.js');
await Enc.ready; await Dec.ready;
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, SZ = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

const bits = (a, tol, lo) => Math.max(lo, Math.min(22, Math.ceil(Math.log2(Math.max(...a.min.map(Math.abs), ...a.max.map(Math.abs), 1e-3) / tol))));
const ext = d => { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return { min: [0], max: [m] }; };

for (const file of process.argv.slice(2)) {
  const buf = readFileSync(file), jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl));
  if (J.asset.extras?.packed) continue;
  const bin = new Uint8Array(buf.buffer, buf.byteOffset + 28 + jl, buf.readUInt32LE(20 + jl));
  const views = J.bufferViews.map(v => {
    const e = v.extensions?.EXT_meshopt_compression;
    if (!e) return bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const out = new Uint8Array(e.count * e.byteStride);
    Dec.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
    return out;
  });
  const read = i => { const a = J.accessors[i], n = NC[a.type], s = SZ[a.componentType], v = views[a.bufferView], st = J.bufferViews[a.bufferView].byteStride || n * s; const o = new Uint8Array(a.count * n * s); for (let k = 0; k < a.count; k++) o.set(v.subarray((a.byteOffset || 0) + k * st, (a.byteOffset || 0) + k * st + n * s), k * n * s); return o; };
  const chunks = [], nv = [], na = []; let off = 0, foff = 0;
  const push = (data) => { const o = off; chunks.push(data); off += data.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } return o; };
  const add = (acc, raw, count, stride, mode, filter, target) => {
    const enc = Enc.encodeGltfBuffer(raw, count, stride, mode, 0), o = push(enc);
    const e = { buffer: 0, byteOffset: o, byteLength: enc.length, byteStride: stride, mode, count }; if (filter) e.filter = filter;
    const v = { buffer: 1, byteOffset: foff, byteLength: count * stride, target, extensions: { EXT_meshopt_compression: e } }; if (mode === 'ATTRIBUTES') v.byteStride = stride;
    foff += Math.ceil(count * stride / 4) * 4; nv.push(v); na.push({ ...acc, bufferView: nv.length - 1 }); return na.length - 1;
  };
  for (const mesh of J.meshes) for (const p of mesh.primitives) {
    // Vertex colours travel only with materials that ask for them.
    const mx = J.materials?.[p.material]?.extras; if (p.attributes.COLOR_0 !== undefined && !mx?.vcol) delete p.attributes.COLOR_0;
    const ia = J.accessors[p.indices], ir = read(p.indices);
    const idx = Uint32Array.from(ia.componentType === 5125 ? new Uint32Array(ir.buffer) : ia.componentType === 5123 ? new Uint16Array(ir.buffer) : ir);
    const [remap, count] = Enc.reorderMesh(idx, true, true);
    const attrs = {};
    for (const [k, i] of Object.entries(p.attributes)) {
      const a = J.accessors[i];
      if (k === 'COLOR_0') {
        const n = NC[a.type], raw = read(i), src = a.componentType === 5126 ? new Float32Array(raw.buffer) : a.componentType === 5123 ? new Uint16Array(raw.buffer) : raw, sc = a.componentType === 5126 ? 255 : a.componentType === 5123 ? 255 / 65535 : 1;
        const dst = new Uint8Array(count * 4).fill(255);
        for (let q = 0; q < remap.length; q++) if (remap[q] !== 0xffffffff) for (let c = 0; c < 3; c++) dst[remap[q] * 4 + c] = Math.max(0, Math.min(255, Math.round(src[q * n + c] * sc)));
        attrs[k] = add({ componentType: 5121, normalized: true, count, type: 'VEC4' }, dst, count, 4, 'ATTRIBUTES', null, 34962); continue;
      }
      if (a.componentType !== 5126) throw new Error('unexpected ' + k);
      const n = NC[a.type], src = new Float32Array(read(i).buffer), dst = new Float32Array(count * n);
      for (let q = 0; q < remap.length; q++) if (remap[q] !== 0xffffffff) for (let c = 0; c < n; c++) dst[remap[q] * n + c] = src[q * n + c];
      if (k === 'NORMAL') {
        // The octahedral filter reads four floats per vertex.
        const v4 = new Float32Array(count * 4); for (let q = 0; q < count; q++) { v4[q * 4] = dst[q * 3]; v4[q * 4 + 1] = dst[q * 3 + 1]; v4[q * 4 + 2] = dst[q * 3 + 2]; }
        attrs[k] = add({ componentType: 5120, normalized: true, count, type: 'VEC3' }, Enc.encodeFilterOct(v4, count, 4, 8), count, 4, 'ATTRIBUTES', 'OCTAHEDRAL', 34962);
      }
      else if (k === 'POSITION') attrs[k] = add({ componentType: 5126, count, type: 'VEC3', min: a.min, max: a.max }, Enc.encodeFilterExp(dst, count, 12, bits(a, 0.001, 12), 'SharedComponent'), count, 12, 'ATTRIBUTES', 'EXPONENTIAL', 34962);
      else attrs[k] = add({ componentType: 5126, count, type: a.type }, Enc.encodeFilterExp(dst, count, n * 4, bits(ext(dst), mx?.fineuv ? 0.0001 : 0.004, 10), 'SharedComponent'), count, n * 4, 'ATTRIBUTES', 'EXPONENTIAL', 34962);
    }
    p.attributes = attrs;
    const big = count > 65535, I = big ? idx : Uint16Array.from(idx);
    p.indices = add({ componentType: big ? 5125 : 5123, count: idx.length, type: 'SCALAR' }, new Uint8Array(I.buffer), idx.length, big ? 4 : 2, 'TRIANGLES', null, 34963);
  }
  for (const im of J.images || []) if (im.bufferView !== undefined) { const d = views[im.bufferView]; nv.push({ buffer: 0, byteOffset: push(d), byteLength: d.length }); im.bufferView = nv.length - 1; }
  J.bufferViews = nv; J.accessors = na;
  J.buffers = [{ byteLength: off }, { byteLength: foff, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  for (const key of ['extensionsUsed', 'extensionsRequired']) J[key] = [...new Set([...(J[key] || []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
  J.asset.extras = { packed: 1 };
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + off, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16);
  const h2 = Buffer.alloc(8); h2.writeUInt32LE(off, 0); h2.write('BIN\0', 4);
  const out = Buffer.concat([h, js, h2, ...chunks]); writeFileSync(file, out);
  console.log(`${file}: ${(buf.length / 1024) | 0} -> ${(out.length / 1024) | 0} KiB`);
}
