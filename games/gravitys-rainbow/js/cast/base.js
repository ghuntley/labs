// Decoded shared geometry: topology, facial shapes, bodies and heads, and small mesh helpers.
import * as THREE from '../gfx/three.js';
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


export const attr = (a, k, norm = false) => new THREE.BufferAttribute(a, k, norm);

export async function loadBase(buf) {
  const pk = await unpack(buf), M = pk.meta, V = pk.view;
  const part = p => {
    const src = V(p.src), lods = p.lods.map(V);
    return { src, uv: pk.f32(p.uv, 1 / 65535), lods, wl: lods.map(t => Uint16Array.from(t, i => src[i])), j: p.j && V(p.j), w: p.w && V(p.w), n: p.n };
  };
  const K = {
    bones: M.bones, parents: M.parents, ncanon: M.ncanon, helpers: M.helpers, kit: M.kit, bi: Object.fromEntries(M.bones.map((b, i) => [b, i])),
    face: { ...M.face, pos: pk.f32(M.face.pos, M.face.ps), blend: pk.f32(M.face.blend, 1 / 255), bverts: V(M.face.bverts) },
    head: part(M.head), mouth: part(M.mouth), hands: part(M.hands),
    lash: { uv: pk.f32(M.lash.uv, 1 / 65535), tri: V(M.lash.tri), kind: V(M.lash.kind) },
    eyes0: M.eyes0, eyeR: M.eyeR, hs: M.hs, nfs: M.nfs, lidmove: M.lidmove || {}, morphs: {}, bodies: {}, heads: {}, parts: {},
  };
  K.mouth.steel = V(M.mouth.steel); K.hands.thin = V(M.hands.thin);
  for (const k in M.morphs) K.morphs[k] = morph(pk, M.morphs[k]);
  K.faceInfo = { shapes: new Set([...Object.keys(K.morphs), 'eyeBlinkL', 'eyeBlinkR']), jaw: M.jaw, correctives: M.correctives, kind: 'human' };
  for (const [name, b] of Object.entries(M.bodies)) {
    K.bodies[name] = { ...b, name, hands: pk.f32(b.hands, M.qs), cage: pk.f32(b.cage, M.qs), neck: pk.f32(b.neck, M.qs),
      jt: b.jt.map(a => new THREE.Vector3(...a)), jb: b.jb.map(a => new THREE.Vector3(...a)), qb: b.qb.map(a => new THREE.Quaternion(...a)) };
  }
  K.hands.nt = coverTris(K.hands.wl[0], K.hands.wl.slice(1), K.hands.n);
  // normals for the face at each LOD, covering every vertex that LOD may draw
  const both = l => Uint16Array.from([...K.head.wl[l], ...K.mouth.wl[l]]);
  K.faceLods = K.head.wl.map((_, l) => coverTris(both(l), K.head.wl.map((_, m) => both(m)).filter((_, m) => m > l), K.face.n));
  return K;
}

export async function loadHead(K, name, buf) {
  const pk = await unpack(buf), h = pk.meta;
  return (K.heads[name] = { ...h, name, d: pk.f32(h.d, K.hs), nfix: pk.f32(h.nfix, K.nfs), blink: { eyeBlinkL: morph(pk, h.blink.eyeBlinkL), eyeBlinkR: morph(pk, h.blink.eyeBlinkR) } });
}

/** For each vertex of the mouth, the outward direction of the dental arch there, leaning forward. */
function archNormals(K) {
  const F = K.face, P = F.pos, o = F.nskin * 3, A = new Float32Array(F.nmouth * 4);
  for (let i = 0; i < A.length / 4; i++) {
    const x = P[o + i * 3] * 0.7, z = Math.max(P[o + i * 3 + 2] - 0.085, 0) + 0.02, l = Math.hypot(x, z);
    A[i * 4] = x / l; A[i * 4 + 1] = 0.1; A[i * 4 + 2] = z / l; A[i * 4 + 3] = 0.8;
  }
  // the tongue, in the lower strip of the texture, keeps more of its own shape
  const M = K.mouth; for (let i = 0; i < M.src.length; i++) if (M.uv[i * 2 + 1] > 0.75) A[(M.src[i] - F.nskin) * 4 + 3] = 0.5;
  return A;
}

/** Normals of the face, carrying the smoothness of the full-resolution head they were reduced from. */
export function faceNormals(K, P, N, head, lod = 0) {
  computeNormals(P, K.faceLods[lod], N, K.face.n);
  const f = head.nfix;
  for (let i = 0; i < f.length; i += 3) {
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
    const i = F.bverts[k], w = F.blend[k];
    for (let c = 0; c < 3; c++) P[i * 3 + c] = body.neck[k * 3 + c] + (P[i * 3 + c] - body.neck[k * 3 + c]) * w;
  }
  return P;
}

export function packUV(uv) {
  const o = new Uint16Array(uv.length);
  for (let i = 0; i < uv.length; i++) o[i] = Math.round(Math.min(1, Math.max(0, uv[i])) * 65535);
  return attr(o, 2, true);
}

/** All LODs in one index buffer, so that switching is a draw range. */
export function lodIndex(lods) {
  const uniq = [...new Set(lods)], at = new Map(); let n = 0;
  for (const a of uniq) { at.set(a, n); n += a.length; }
  const all = new (uniq[0].constructor)(n); for (const a of uniq) all.set(a, at.get(a));
  return { index: attr(all, 1), range: lods.map(a => [at.get(a), a.length]) };
}
export function useLod(geo, L, n) { const r = L.range[Math.min(n, L.range.length - 1)]; if (geo.index !== L.index) geo.setIndex(L.index); geo.setDrawRange(r[0], r[1]); }

/** Keep only the vertices the given index lists use, and none of the LODs finer than `from`. */
export function compact(g, lods, from = 0) {
  if (from > 0) lods = lods.map((t, l) => (l < from ? lods[from] : t));
  const nv = g.attributes.position.count, map = new Int32Array(nv).fill(-1); let n = 0;
  for (const t of lods) for (let i = 0; i < t.length; i++) if (map[t[i]] < 0) map[t[i]] = n++;
  let keep = null;
  if (n < nv) {
    keep = new Uint32Array(n);
    for (let i = 0; i < nv; i++) if (map[i] >= 0) keep[map[i]] = i;
    for (const k in g.attributes) {
      const a = g.attributes[k], s = a.itemSize, src = a.array, out = new src.constructor(n * s);
      for (let d = 0; d < n; d++) { const i = keep[d]; for (let c = 0; c < s; c++) out[d * s + c] = src[i * s + c]; }
      g.setAttribute(k, attr(out, s, a.normalized));
    }
    const done = new Map();
    lods = lods.map(t => { if (!done.has(t)) done.set(t, t.map(i => map[i])); return done.get(t); });
  }
  const L = lodIndex(lods); useLod(g, L, 0);
  return { geo: g, L, keep };
}

/** A wrapper over shared geometry, so that each figure picks its own LOD. */
export function share(part) {
  const g = new THREE.BufferGeometry();
  for (const k in part.geo.attributes) g.setAttribute(k, part.geo.attributes[k]);
  useLod(g, part.L, 0); (part.users ||= []).push(g);
  return g;
}
/** three.js frees buffers only through a geometry it has drawn. */
export function freeShared(part) {
  for (const w of part.users || []) { for (const k in part.geo.attributes) w.setAttribute(k, part.geo.attributes[k]); w.setIndex(part.L.index); w.dispose(); }
  part.users = []; part.geo.dispose();
}
