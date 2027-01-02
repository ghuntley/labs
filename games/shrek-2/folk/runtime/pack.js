// Reads the meshopt-compressed GLB packs written by tests/shrek-2/folk/lib/pack.mjs.
import { MeshoptDecoder } from '../../vendor/addons/libs/meshopt_decoder.module.js';

const CT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array, 5121: Uint8Array, 5120: Int8Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export async function readPack(buf) {
  await MeshoptDecoder.ready;
  const dv = new DataView(buf), jl = dv.getUint32(12, true);
  const G = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bin = new Uint8Array(buf, 28 + jl, dv.getUint32(20 + jl, true));
  const views = G.bufferViews.map(bv => {
    const e = bv.extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter);
    return { out, stride: e.byteStride };
  });
  const acc = i => { const a = G.accessors[i], v = views[a.bufferView], T = CT[a.componentType]; return { d: new T(v.out.buffer, 0, v.out.byteLength / T.BYTES_PER_ELEMENT), n: a.count, c: NC[a.type], s: v.stride / T.BYTES_PER_ELEMENT }; };
  const pack = { ...(G.scenes[0].extras || {}), parts: {} };
  for (const mesh of G.meshes) {
    const pr = mesh.primitives[0], ex = pr.extras || {}, at = pr.attributes;
    const P = acc(at.POSITION), N = acc(at.NORMAL), n = P.n, [qx, qy, qz, q] = ex.q;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = qx + P.d[i * 4] * q; pos[i * 3 + 1] = qy + P.d[i * 4 + 1] * q; pos[i * 3 + 2] = qz + P.d[i * 4 + 2] * q;
      const x = N.d[i * 4], y = N.d[i * 4 + 1], z = N.d[i * 4 + 2], l = 1 / (Math.hypot(x, y, z) || 1);
      nrm[i * 3] = x * l; nrm[i * 3 + 1] = y * l; nrm[i * 3 + 2] = z * l;
    }
    const part = { name: mesh.name, n, pos, nrm, uv: acc(at.TEXCOORD_0).d, joints: acc(at.JOINTS_0).d, weights: acc(at.WEIGHTS_0).d, surf: acc(at._SURF).d,
      duv: at._DUV !== undefined ? acc(at._DUV).d : null, dye: at._DYE !== undefined ? acc(at._DYE).d : null, aux: at._AUX !== undefined ? acc(at._AUX).d : null, index: acc(pr.indices).d, lods: (ex.lods || []).map(i => acc(i).d), bones: ex.joints, kind: ex.kind, ex, pack, morphs: null };
    if (ex.morphs && ex.morphData !== undefined) {
      const D = acc(ex.morphData).d, X = acc(ex.morphIdx).d; part.morphs = {};
      for (const [name, off, cnt, sc] of ex.morphs) {
        const idx = new Uint32Array(cnt), d = new Float32Array(cnt * 3); let v = 0;
        for (let i = 0; i < cnt; i++) { const o = (off + i) * 4; v += X[(off + i) * 2]; idx[i] = v; d[i * 3] = D[o] * sc; d[i * 3 + 1] = D[o + 1] * sc; d[i * 3 + 2] = D[o + 2] * sc; }
        part.morphs[name] = { idx, d };
      }
    }
    pack.parts[mesh.name] = part;
  }
  return pack;
}

// Same construction as tangents() in tests/shrek-2/folk/lib/surf.py.
export function tangents(pos, nrm, uv, index, n) {
  const T = new Float32Array(n * 3), B = new Float32Array(n * 3), out = new Float32Array(n * 4);
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f], b = index[f + 1], c = index[f + 2];
    const e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2];
    const e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
    const u1 = uv[b * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], u2 = uv[c * 2] - uv[a * 2], v2 = uv[c * 2 + 1] - uv[a * 2 + 1];
    const det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-14) continue; const r = 1 / det;
    const tx = (e1x * v2 - e2x * v1) * r, ty = (e1y * v2 - e2y * v1) * r, tz = (e1z * v2 - e2z * v1) * r;
    const bx = (e2x * u1 - e1x * u2) * r, by = (e2y * u1 - e1y * u2) * r, bz = (e2z * u1 - e1z * u2) * r;
    for (let k = 0; k < 3; k++) { const i = index[f + k] * 3; T[i] += tx; T[i + 1] += ty; T[i + 2] += tz; B[i] += bx; B[i + 1] += by; B[i + 2] += bz; }
  }
  for (let i = 0; i < n; i++) {
    const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2]; let x = T[i * 3], y = T[i * 3 + 1], z = T[i * 3 + 2];
    const d = nx * x + ny * y + nz * z; x -= nx * d; y -= ny * d; z -= nz * d; let l = Math.hypot(x, y, z);
    if (l < 1e-12) { x = ny * 0.1 - nz; y = nz * 0.3 - nx * 0.1; z = nx - ny * 0.3; l = Math.hypot(x, y, z) || 1; }
    x /= l; y /= l; z /= l;
    const cx = ny * z - nz * y, cy = nz * x - nx * z, cz = nx * y - ny * x;
    out[i * 4] = x; out[i * 4 + 1] = y; out[i * 4 + 2] = z; out[i * 4 + 3] = cx * B[i * 3] + cy * B[i * 3 + 1] + cz * B[i * 3 + 2] < 0 ? -1 : 1;
  }
  return out;
}
