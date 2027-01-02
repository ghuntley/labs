// Decoded character kit: shared topology, morphs, body and head shapes.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';

function accumulate(P, T, N) {
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2];
    const vx = P[c] - P[b], vy = P[c + 1] - P[b + 1], vz = P[c + 2] - P[b + 2];
    const nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
    N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
  }
}

/** Force every vec3 to unit length; degenerate ones become +Y so no shader ever normalises zero. */
export function unitVectors(N, nv = N.length / 3) {
  for (let i = 0; i < nv * 3; i += 3) {
    const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]);
    if (l > 1e-14 && l < Infinity) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else { N[i] = 0; N[i + 1] = 1; N[i + 2] = 0; }
  }
  return N;
}

export function computeNormals(P, T, N, nv) {
  N.fill(0); accumulate(P, T, N);
  return unitVectors(N, nv);
}

/**
 * Triangles to derive normals from so that every vertex any LOD draws gets one.
 * LODs are simplified independently, so a coarse LOD can use vertices the fine one dropped.
 * Returns `base` plus the triangles of `others` that touch vertices `base` leaves out.
 */
export function coverTris(base, others, nv) {
  const seen = new Uint8Array(nv), out = [];
  for (let i = 0; i < base.length; i++) seen[base[i]] = 1;
  for (const t of others) {
    const add = [];
    for (let i = 0; i < t.length; i += 3) if (!seen[t[i]] || !seen[t[i + 1]] || !seen[t[i + 2]]) add.push(t[i], t[i + 1], t[i + 2]);
    for (const v of add) { seen[v] = 1; out.push(v); }
  }
  if (!out.length) return base;
  const all = new base.constructor(base.length + out.length); all.set(base); all.set(out, base.length);
  return all;
}

/** Same guarantee for a ready-made geometry. */
export function fixNormals(g) {
  const a = g.attributes.normal; if (!a) return g;
  const N = new Float32Array(a.count * 3); let dirty = false;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), l = Math.hypot(x, y, z);
    N[i * 3] = x; N[i * 3 + 1] = y; N[i * 3 + 2] = z;
    if (!(l > 0.5 && l < 1.5)) dirty = true;
  }
  if (!dirty) return g;
  const P = new Float32Array(a.count * 3), p = g.attributes.position; for (let i = 0; i < a.count; i++) { P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); }
  const F = new Float32Array(N.length); accumulate(P, g.index ? g.index.array : Array.from({ length: a.count }, (_, i) => i), F);
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (!(l > 0.5 && l < 1.5)) { N[i] = F[i]; N[i + 1] = F[i + 1]; N[i + 2] = F[i + 2]; } }
  g.setAttribute('normal', new THREE.BufferAttribute(unitVectors(N), 3));
  return g;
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
  const nfs = M.nfs || 1 / 127;
  for (const [name, h] of Object.entries(M.heads)) {
    const H = K.heads[name] = { ...h, name, d: pk.f32(h.d, M.hs), blink: morph(pk, h.blink), nfix: null };
    // decoded when the head is first worn
    if (h.nfix) Object.defineProperty(H, 'nfix', { configurable: true, get() { const a = pk.f32(h.nfix, nfs); Object.defineProperty(H, 'nfix', { value: a }); return a; } });
  }
  K.bodyAO = V(M.body.ao);
  K.lidmove = M.lidmove || {}; K.nfix = M.head.nfix ? pk.f32(M.head.nfix, nfs) : null;
  K.body.nt = coverTris(K.body.wl[0], K.body.wl.slice(1), K.body.n);
  // normals for the face at each LOD, covering every vertex that LOD (or the next one shown) may draw
  const both = l => Uint16Array.from([...K.head.wl[l], ...K.mouth.wl[l]]);
  K.faceLods = K.head.wl.map((_, l) => coverTris(both(l), K.head.wl.map((_, m) => both(m)).filter((_, m) => m !== l), K.face.n));
  K.faceTris = K.faceLods[0];
  return K;
}

/** For each vertex of the mouth, the outward direction of the dental arch there, leaning forward. */
function archNormals(K) {
  const F = K.face, P = F.pos, o = F.nskin * 3, A = new Float32Array(F.nmouth * 4);
  for (let i = 0; i < A.length / 4; i++) {
    const x = P[o + i * 3] * 0.7, z = Math.max(P[o + i * 3 + 2] - 0.085, 0) + 0.02, l = Math.hypot(x, z);
    A[i * 4] = x / l; A[i * 4 + 1] = 0.1; A[i * 4 + 2] = z / l; A[i * 4 + 3] = 0.8;
  }
  // the tongue, which sits in the lower strip of the texture, keeps more of its own shape
  const M = K.mouth; for (let i = 0; i < M.src.length; i++) if (M.uv[i * 2 + 1] < 0.25) A[(M.src[i] - F.nskin) * 4 + 3] = 0.5;
  return A;
}

/** Normals of the face, carrying the smoothness of the full-resolution head they were reduced from. */
export function faceNormals(K, P, N, head) {
  computeNormals(P, K.faceTris, N, K.face.n);
  const f = head?.nfix || K.nfix;
  if (f) for (let i = 0; i < f.length; i += 3) {
    const x = N[i] + f[i], y = N[i + 1] + f[i + 1], z = N[i + 2] + f[i + 2], l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-6) { N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  }
  // Teeth take light as one curved row. Lit facet by facet, each would stand out as a separate block.
  const A = K.arch ||= archNormals(K);
  for (let i = 0, j = K.face.nskin * 3; i < A.length; i += 4, j += 3) {
    const w = A[i + 3], x = N[j] + (A[i] - N[j]) * w, y = N[j + 1] + (A[i + 1] - N[j + 1]) * w, z = N[j + 2] + (A[i + 2] - N[j + 2]) * w, l = Math.sqrt(x * x + y * y + z * z) || 1;
    N[j] = x / l; N[j + 1] = y / l; N[j + 2] = z / l;
  }
  return N;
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
