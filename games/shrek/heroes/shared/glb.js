// Reads the cast's .glb files: meshopt-compressed geometry, skeleton, sparse shape keys and metadata.
import { MeshoptDecoder } from '../../vendor/addons/libs/meshopt_decoder.module.js';

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

export async function readGlb(buf) {
  await MeshoptDecoder.ready;
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
  const jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bin = new Uint8Array(buf, 28 + jl, dv.getUint32(20 + jl, true));
  const views = J.bufferViews.map(v => {
    const e = v.extensions?.EXT_meshopt_compression;
    if (!e) return bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
    return out;
  });
  const acc = i => { const a = J.accessors[i], b = views[a.bufferView]; return new TYPES[a.componentType](b.buffer, b.byteOffset, b.byteLength / TYPES[a.componentType].BYTES_PER_ELEMENT); };
  const meta = J.extras.cast, { lo, ext } = meta;

  const bones = [], parent = {};
  const joints = J.skins?.[0]?.joints || [];
  joints.forEach(i => (J.nodes[i].children || []).forEach(c => { parent[c] = i; }));
  const index = {};
  joints.forEach((i, k) => {
    const n = J.nodes[i], p = parent[i] === undefined ? -1 : joints.indexOf(parent[i]), t = n.translation || [0, 0, 0];
    const w = p < 0 ? [...t] : t.map((v, c) => v + bones[p].world[c]);
    bones.push({ name: n.name, parent: p, pos: t, world: w }); index[n.name] = k;
  });

  const parts = meta.parts.map((p, i) => {
    const prim = J.meshes[i].primitives[0], A = prim.attributes, n = p.nv;
    const q = acc(A.POSITION), nq = acc(A.NORMAL), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), k = ext / 65535;
    for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { pos[v * 3 + c] = lo[c] + q[v * 4 + c] * k; nrm[v * 3 + c] = nq[v * 4 + c] / 127; }
    const part = { ...p, pos, nrm, col: acc(A.COLOR_0), uv: acc(A.TEXCOORD_0), surf: acc(A._SURF), index: acc(prim.indices),
      joints: A.JOINTS_0 !== undefined ? acc(A.JOINTS_0) : null, weights: A.WEIGHTS_0 !== undefined ? acc(A.WEIGHTS_0) : null,
      uv1: A.TEXCOORD_1 !== undefined ? acc(A.TEXCOORD_1) : null, shapes: {} };
    if (p.shapes) {
      const b = views[p.morph], d = new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2); let o = 0;
      for (const [name, cnt, sc] of p.shapes) {
        const idx = new Uint16Array(cnt), del = new Float32Array(cnt * 3); let at = 0;
        for (let j = 0; j < cnt; j++, o += 4) { at += d[o + 3]; idx[j] = at; del[j * 3] = d[o] * sc; del[j * 3 + 1] = d[o + 1] * sc; del[j * 3 + 2] = d[o + 2] * sc; }
        part.shapes[name] = { idx, del };
      }
    }
    return part;
  });
  return { name: meta.name, meta, bones, index, parts };
}
