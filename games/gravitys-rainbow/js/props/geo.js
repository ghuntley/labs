// Reads the compact prop geometry written by tests/gravitys-rainbow/art/props/bake.py.
import * as THREE from '../gfx/three.js';

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function planes(b, o, n, k, out, f) {
  for (let c = 0; c < k; c++) {
    let v = 0; const lo = o + c * n, hi = o + (k + c) * n;
    for (let i = 0; i < n; i++) { v = (v + (b[lo + i] | (b[hi + i] << 8))) & 0xffff; out[i * k + c] = f(v, c); }
  }
  return out;
}

// -> { name: [BufferGeometry per LOD] } sharing vertex buffers
export async function decode(buf) {
  const u = new Uint8Array(buf), hl = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + hl)));
  const b = await inflate(u.subarray(8 + hl)), sb = new Int8Array(b.buffer, b.byteOffset, b.length), res = {};
  for (const m of head.meshes) {
    const n = m.nv, A = {};
    A.position = new THREE.BufferAttribute(planes(b, m.p, n, 3, new Float32Array(n * 3), (v, c) => m.lo[c] + v * m.st), 3);
    const N = new Float32Array(n * 3);
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) N[i * 3 + c] = sb[m.n + c * n + i] / 127;
    A.normal = new THREE.BufferAttribute(N, 3);
    A.uv = new THREE.BufferAttribute(planes(b, m.uv, n, 2, new Float32Array(n * 2), (v, c) => m.ulo[c] + v * m.ust), 2);
    if (m.k) {
      const J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        let rest = 1;
        for (let c = 0; c < m.k; c++) { J[i * 4 + c] = b[m.j + c * n + i]; if (c) { const w = b[m.w + (c - 1) * n + i] / 255; W[i * 4 + c] = w; rest -= w; } }
        W[i * 4] = Math.max(0, rest);
      }
      A.skinIndex = new THREE.BufferAttribute(J, 4); A.skinWeight = new THREE.BufferAttribute(W, 4);
    }
    if (m.x !== undefined) {
      const X = new Float32Array(n * 4);
      for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) X[i * 4 + c] = b[m.x + c * n + i] / 255;
      A._x = new THREE.BufferAttribute(X, 4);
    }
    let sphere, box;
    res[m.name] = m.i.map(([o, cnt, nb]) => {
      const I = n < 65536 ? new Uint16Array(cnt) : new Uint32Array(cnt); let v = 0;
      for (let i = 0; i < cnt; i++) {
        let z = b[o + i] | (b[o + cnt + i] << 8);
        if (nb === 4) z = (z | (b[o + 2 * cnt + i] << 16) | (b[o + 3 * cnt + i] << 24)) >>> 0;
        v += (z >>> 1) ^ -(z & 1); I[i] = v;
      }
      const g = new THREE.BufferGeometry();
      for (const k in A) g.setAttribute(k, A[k]);
      g.setIndex(new THREE.BufferAttribute(I, 1));
      if (!sphere) { g.computeBoundingSphere(); g.computeBoundingBox(); sphere = g.boundingSphere; box = g.boundingBox; }
      else { g.boundingSphere = sphere.clone(); g.boundingBox = box.clone(); }
      return g;
    });
  }
  return res;
}
