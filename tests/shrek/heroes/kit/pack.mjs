// Adds simplified index ranges for lower LODs and applies EXT_meshopt_compression.
// node pack.mjs in.glb out.glb
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire((process.env.CAST_WORK || '/tmp/cast') + '/node/');
const { MeshoptEncoder, MeshoptSimplifier } = await import(req.resolve('meshoptimizer'));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const src = readFileSync(process.argv[2]);
const jl = src.readUInt32LE(12), J = JSON.parse(src.subarray(20, 20 + jl).toString());
const bin = src.subarray(28 + jl);
const raw = J.bufferViews.map(v => new Uint8Array(bin.buffer.slice(bin.byteOffset + v.byteOffset, bin.byteOffset + v.byteOffset + v.byteLength)));
const cast = J.extras.cast;
const report = [];

cast.parts.forEach((p, i) => {
  const prim = J.meshes[i].primitives[0], ia = J.accessors[prim.indices], big = ia.componentType === 5125;
  const idx = Uint32Array.from(big ? new Uint32Array(raw[ia.bufferView].buffer) : new Uint16Array(raw[ia.bufferView].buffer));
  const q = new Uint16Array(raw[J.accessors[prim.attributes.POSITION].bufferView].buffer);
  const pos = new Float32Array(p.nv * 3); for (let k = 0; k < p.nv; k++) for (let c = 0; c < 3; c++) pos[k * 3 + c] = q[k * 4 + c] / 65535;
  const col = raw[J.accessors[prim.attributes.COLOR_0].bufferView], nq = new Int8Array(raw[J.accessors[prim.attributes.NORMAL].bufferView].buffer);
  const uv1 = prim.attributes.TEXCOORD_1 !== undefined ? new Uint16Array(raw[J.accessors[prim.attributes.TEXCOORD_1].bufferView].buffer) : null, NA = uv1 ? 8 : 6;
  const att = new Float32Array(p.nv * NA);
  for (let k = 0; k < p.nv; k++) { for (let c = 0; c < 3; c++) { att[k * NA + c] = col[k * 4 + c] / 255; att[k * NA + 3 + c] = nq[k * 4 + c] / 127; } if (uv1) { att[k * NA + 6] = uv1[k * 2] / 65535; att[k * NA + 7] = uv1[k * 2 + 1] / 65535; } }
  const levels = [idx], ranges = [[0, idx.length]]; let total = idx.length;
  for (const a of p.levels || []) {
    const b = raw[J.accessors[a].bufferView].buffer, s = Uint32Array.from(big ? new Uint32Array(b) : new Uint16Array(b));
    levels.push(s); ranges.push([total, s.length]); total += s.length;
  }
  if (p.levels) { p.lods = []; delete p.levels; }
  (p.lods || []).forEach((r, l) => {
    const target = Math.max(36, Math.floor(idx.length * r / 3) * 3);
    let [s] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, att, NA, uv1 ? [0.6, 0.6, 0.6, 0.3, 0.3, 0.3, 4, 4] : [0.6, 0.6, 0.6, 0.3, 0.3, 0.3], null, target, l ? 0.08 : 0.03, p.lock ? ['LockBorder', 'Prune'] : uv1 && !l ? ['Prune'] : ['Prune', 'Permissive']);
    if (s.length > target * 1.6 && l > 0 && !p.lock) [s] = MeshoptSimplifier.simplifySloppy ? MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, 0.1) : [s];
    if (s.length < 3) s = levels[levels.length - 1];
    levels.push(s); ranges.push([total, s.length]); total += s.length;
  });
  // Order triangles (and, without shape keys, vertices) for the codec. reorderMesh rewrites indices in place
  // with a table of its own, so only level 0 may define the vertex order.
  const [remap0] = MeshoptEncoder.reorderMesh(levels[0] = Uint32Array.from(idx), true, true);
  const remap = new Uint32Array(p.nv).fill(0xffffffff); remap.set(remap0);
  if (p.nmov || p.keepOrder) {
    const back = new Uint32Array(p.nv); for (let k = 0; k < p.nv; k++) if (remap[k] !== 0xffffffff) back[remap[k]] = k;
    for (let k = 0; k < levels[0].length; k++) levels[0][k] = back[levels[0][k]];
  } else {
    let next = 0; for (let k = 0; k < p.nv; k++) if (remap[k] !== 0xffffffff) next++;
    for (let k = 0; k < p.nv; k++) if (remap[k] === 0xffffffff) remap[k] = next++;
    for (const k in prim.attributes) {
      const vi = J.accessors[prim.attributes[k]].bufferView, st = J.bufferViews[vi].extras.stride, src = raw[vi], dst = new Uint8Array(src.length);
      for (let v = 0; v < p.nv; v++) dst.set(src.subarray(v * st, v * st + st), remap[v] * st);
      raw[vi] = dst;
    }
    for (let l = 1; l < levels.length; l++) levels[l] = Uint32Array.from(levels[l], i => remap[i]);
  }
  const all = big ? new Uint32Array(total) : new Uint16Array(total); levels.forEach((s, l) => all.set(s, ranges[l][0]));
  raw[ia.bufferView] = new Uint8Array(all.buffer); ia.count = total; J.bufferViews[ia.bufferView].byteLength = all.byteLength;
  p.lods = ranges; report.push(ranges.map(r => r[1] / 3).join('/'));
});

// drop the accessors that carried hand-made levels
{
  const used = new Set(); for (const m of J.meshes) for (const p of m.primitives) { used.add(p.indices); Object.values(p.attributes).forEach(a => used.add(a)); }
  for (const s of J.skins || []) used.add(s.inverseBindMatrices);
  if (used.size < J.accessors.length) {
    const amap = new Map(), vmap = new Map(), acc = [], views = [], bufs = [];
    const view = v => { if (!vmap.has(v)) { vmap.set(v, views.length); views.push(J.bufferViews[v]); bufs.push(raw[v]); } return vmap.get(v); };
    J.accessors.forEach((a, i) => { if (used.has(i)) { amap.set(i, acc.length); acc.push({ ...a, bufferView: view(a.bufferView) }); } });
    for (const m of J.meshes) for (const p of m.primitives) { p.indices = amap.get(p.indices); for (const k in p.attributes) p.attributes[k] = amap.get(p.attributes[k]); }
    for (const s of J.skins || []) s.inverseBindMatrices = amap.get(s.inverseBindMatrices);
    for (const p of cast.parts) if (p.morph !== undefined) p.morph = view(p.morph);
    J.accessors = acc; J.bufferViews = views; raw.splice(0, raw.length, ...bufs);
  }
}
const chunks = []; let off = 0, foff = 0;
J.bufferViews.forEach((v, i) => {
  const { mode, stride, exp } = v.extras; delete v.extras;
  let data = raw[i]; const count = data.byteLength / stride; let filter;
  if (exp) { data = MeshoptEncoder.encodeFilterExp(new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4), count, stride, exp, 'SharedVector'); filter = 'EXPONENTIAL'; }
  const enc = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode);
  v.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: enc.byteLength, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } };
  v.buffer = 1; v.byteOffset = foff; foff += Math.ceil(v.byteLength / 4) * 4;
  chunks.push(enc); off += enc.byteLength; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; }
});
J.buffers = [{ byteLength: off }, { byteLength: foff, extensions: { EXT_meshopt_compression: { fallback: true } } }];
J.extensionsUsed = [...(J.extensionsUsed || []), 'EXT_meshopt_compression']; J.extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
const head = Buffer.alloc(20); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + off, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
const bh = Buffer.alloc(8); bh.writeUInt32LE(off, 0); bh.writeUInt32LE(0x004E4942, 4);
writeFileSync(process.argv[3], Buffer.concat([head, js, bh, ...chunks]));
console.log(`${(off / 1024).toFixed(0)} KiB, tris ${report.join(' ')}`);
