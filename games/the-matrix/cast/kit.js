// Decoded character kit: shared topology, morphs, body and head shapes.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';

export function computeNormals(P, T, N, nv) {
  N.fill(0);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2];
    const vx = P[c] - P[b], vy = P[c + 1] - P[b + 1], vz = P[c + 2] - P[b + 2];
    const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
    N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
  }
  for (let i = 0; i < nv * 3; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
  }
  return N;
}

export function expand(src, A, k, out) {
  out ||= new A.constructor(src.length * k);
  for (let i = 0; i < src.length; i++) { const s = src[i] * k, d = i * k; for (let c = 0; c < k; c++) out[d + c] = A[s + c]; }
  return out;
}

function morph(pk, m) { return m && { idx: pk.view(m[0]), d: pk.f32(m[1], m[2]) }; }

export async function loadKit(buf) {
  const pk = await unpack(buf), M = pk.meta, V = pk.view;
  const part = p => {
    const src = V(p.src), lods = p.lods.map(V);
    return { src, uv: pk.f32(p.uv, 1 / 65535), lods, wl: lods.map(t => Uint16Array.from(t, i => src[i])), j: p.j && V(p.j), w: p.w && V(p.w), n: p.n };
  };
  const K = {
    bones: M.bones, parents: M.parents, ncanon: M.ncanon, helpers: M.helpers, bi: Object.fromEntries(M.bones.map((b, i) => [b, i])),
    face: { ...M.face, pos: pk.f32(M.face.pos, M.face.ps), blend: pk.f32(M.face.blend, 1 / 255), bverts: V(M.face.bverts) },
    head: part(M.head), mouth: part(M.mouth), body: part(M.body),
    lash: { uv: pk.f32(M.lash.uv, 1 / 65535), tri: V(M.lash.tri), kind: V(M.lash.kind) },
    seam: V(M.seam), eyes0: M.eyes0, skins: M.skins, morphs: {}, bodies: {}, heads: {}, meta: M,
  };
  for (const k in M.morphs) K.morphs[k] = morph(pk, M.morphs[k]);
  let ref;
  for (const [name, b] of Object.entries(M.bodies)) {
    let pos;
    if (b.pos) pos = ref = pk.f32(b.pos, M.qs);
    else { pos = pk.f32(b.d, M.qs); for (let i = 0; i < pos.length; i++) pos[i] += ref[i]; }
    K.bodies[name] = { ...b, name, pos, neck: pk.f32(b.neck, M.qs), jt: b.jt.map(a => new THREE.Vector3(...a)), jb: b.jb.map(a => new THREE.Vector3(...a)), qb: b.qb.map(a => new THREE.Quaternion(...a)) };
  }
  for (const [name, h] of Object.entries(M.heads)) K.heads[name] = { ...h, name, d: pk.f32(h.d, M.hs), blink: morph(pk, h.blink) };
  K.bodyAO = V(M.body.ao);
  K.faceTris = Uint16Array.from([...K.head.wl[0], ...K.mouth.wl[0]]);
  return K;
}

/** Face vertices of a head on a body, in bind space (unscaled). */
export function facePositions(K, body, head) {
  const F = K.face, n = F.n, P = new Float32Array(n * 3), s = body.s, o = body.off;
  for (let i = 0; i < n * 3; i += 3) for (let c = 0; c < 3; c++) P[i + c] = (F.pos[i + c] + head.d[i + c]) * s + o[c];
  for (let k = 0; k < F.bverts.length; k++) {
    const i = F.bverts[k], w = F.blend[i];
    for (let c = 0; c < 3; c++) P[i * 3 + c] = body.neck[k * 3 + c] + (P[i * 3 + c] - body.neck[k * 3 + c]) * w;
  }
  return P;
}
