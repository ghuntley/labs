// Texture coordinates for detail surfaces, worked out when a model loads so the files need not carry them.
// Each triangle is projected along its dominant axis. Vertices shared across a change of axis are split.
import * as THREE from '../../../vendor/three.module.min.js';

// Flat copy of an attribute as numbers, whatever its storage.
function flat(a, n) {
  const out = new Float32Array(a.count * n);
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === n) { out.set(a.array.subarray(0, out.length)); return out; }
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a.getComponent(i, c);
  return out;
}

// Copy an attribute through a remap, keeping its storage type.
function remap(a, src, count) {
  const n = a.itemSize, A = a.array.constructor, out = new A(count * n);
  const data = a.isInterleavedBufferAttribute ? a.data.array : a.array, st = a.isInterleavedBufferAttribute ? a.data.stride : n, off = a.isInterleavedBufferAttribute ? a.offset : 0;
  for (let i = 0; i < count; i++) { const s = src[i] * st + off; for (let c = 0; c < n; c++) out[i * n + c] = data[s + c]; }
  return new THREE.BufferAttribute(out, n, a.normalized);
}

// Which pair of axes feeds (u, v) for each projection.
// v runs downward in the image, as it does in the exported models.
const AX = [[2, 1], [0, 2], [0, 1]];

// scale: repeats per metre. grain: run v along the longer side of each face.
export function projectUV(g, scale = 1, grain = false) {
  if (g.attributes.uv || !g.index || !g.attributes.position || !g.attributes.normal) return g;
  const nv = g.attributes.position.count, P = flat(g.attributes.position, 3), N = flat(g.attributes.normal, 3);
  const I = g.index.array, nt = I.length / 3;
  const side = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1;
    // lean on the shading normals, which keeps chamfers with a neighbouring face
    x = x / l + 0.1 * (N[a] + N[b] + N[c]); y = y / l + 0.1 * (N[a + 1] + N[b + 1] + N[c + 1]); z = z / l + 0.1 * (N[a + 2] + N[b + 2] + N[c + 2]);
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    side[t] = ax >= ay && ax >= az ? (x > 0 ? 1 : 0) : ay >= az ? (y > 0 ? 3 : 2) : (z > 0 ? 5 : 4);
  }

  // Faces of a box do not share vertices, so each island of shared vertices is one face.
  let turn = null;
  if (grain) {
    const up = new Int32Array(nv); for (let i = 0; i < nv; i++) up[i] = i;
    const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    for (let t = 0; t < nt; t++) { const a = find(I[t * 3]); up[find(I[t * 3 + 1])] = a; up[find(I[t * 3 + 2])] = a; }
    const lo = new Float32Array(nv * 3).fill(Infinity), hi = new Float32Array(nv * 3).fill(-Infinity);
    for (let i = 0; i < nv; i++) { const r = (up[i] = find(i)) * 3; for (let c = 0; c < 3; c++) { const v = P[i * 3 + c]; if (v < lo[r + c]) lo[r + c] = v; if (v > hi[r + c]) hi[r + c] = v; } }
    turn = new Uint8Array(nt);
    for (let t = 0; t < nt; t++) { const r = up[I[t * 3]] * 3, [iu, iv] = AX[side[t] >> 1]; if (hi[r + iu] - lo[r + iu] > (hi[r + iv] - lo[r + iv]) * 1.3) turn[t] = 1; }
  }

  const key = new Int8Array(nv).fill(-1), extra = new Map(), src = [];
  const J = I.slice();
  for (let t = 0; t < nt; t++) {
    const k = side[t] * 2 + (turn ? turn[t] : 0);
    for (let j = 0; j < 3; j++) {
      const i = I[t * 3 + j];
      if (key[i] < 0) key[i] = k;
      else if (key[i] !== k) {
        const id = i * 12 + k; let m = extra.get(id);
        if (m === undefined) { m = nv + src.length / 2; extra.set(id, m); src.push(i, k); }
        J[t * 3 + j] = m;
      }
    }
  }
  const ne = src.length / 2, count = nv + ne, uv = new Float32Array(count * 2);
  const put = (o, i, k) => {
    if (k < 0) return;
    const s = k >> 1, ax = s >> 1, sg = s & 1 ? 1 : -1, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let u, v;
    if (ax === 0) { u = -z * sg; v = -y; } else if (ax === 1) { u = x; v = z; } else { u = x * sg; v = -y; }
    if (k & 1) { const w = u; u = -v; v = w; }
    uv[o * 2] = u * scale; uv[o * 2 + 1] = v * scale;
  };
  for (let i = 0; i < nv; i++) put(i, i, key[i]);
  if (ne) {
    const map = new Uint32Array(count);
    for (let i = 0; i < nv; i++) map[i] = i;
    for (let e = 0; e < ne; e++) { map[nv + e] = src[e * 2]; put(nv + e, src[e * 2], src[e * 2 + 1]); }
    for (const name in g.attributes) g.setAttribute(name, remap(g.attributes[name], map, count));
    g.setIndex(new THREE.BufferAttribute(count > 65535 && J instanceof Uint16Array ? Uint32Array.from(J) : J, 1));
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
