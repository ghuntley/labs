// Finer surfaces for close-ups on desktop. Each triangle is split in four and the new points are lifted onto the
// curve the normals describe (Phong tessellation), so outlines stay round without any more data to load.
import * as THREE from '../../gfx/three.js';
import { packNormals, withLods } from './assemble.js';

/**
 * Split the triangles of `T` (indices into render vertices) chosen by `pick(a, b, c)`.
 * `weld[i]` names the point render vertex i stands on, so that both sides of a seam split alike.
 * Returns { n, edges: [a, b, ...] render vertices of each new point, from: index of the first new vertex, tris }.
 */
export function split(T, nv, weld, pick) {
  const key = (a, b) => { const x = weld[a], y = weld[b]; return x < y ? x * 65536 + y : y * 65536 + x; };
  const cut = new Set();
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i], b = T[i + 1], c = T[i + 2];
    if (!pick || pick(a, b, c)) { cut.add(key(a, b)); cut.add(key(b, c)); cut.add(key(c, a)); }
  }
  const mid = new Map(), edges = [], tris = [];
  const at = (a, b) => {
    if (!cut.has(key(a, b))) return -1;
    const k = a < b ? a * 65536 + b : b * 65536 + a; let m = mid.get(k);
    if (m === undefined) { m = nv + edges.length / 2; mid.set(k, m); edges.push(Math.min(a, b), Math.max(a, b)); }
    return m;
  };
  for (let i = 0; i < T.length; i += 3) {
    let a = T[i], b = T[i + 1], c = T[i + 2], ab = at(a, b), bc = at(b, c), ca = at(c, a);
    const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
    if (n === 0) tris.push(a, b, c);
    else if (n === 3) tris.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    else if (n === 1) {
      if (bc >= 0) [a, b, c, ab] = [b, c, a, bc]; else if (ca >= 0) [a, b, c, ab] = [c, a, b, ca];
      tris.push(a, ab, c, ab, b, c);
    } else {
      if (ab < 0) [a, b, c, ab, bc] = [b, c, a, bc, ca]; else if (bc < 0) [a, b, c, ab, bc] = [c, a, b, ca, ab];
      tris.push(ab, b, bc, a, ab, bc, a, bc, c);
    }
  }
  const total = nv + edges.length / 2;
  return { from: nv, n: total, edges: Uint32Array.from(edges), tris: total > 65535 ? Uint32Array.from(tris) : Uint16Array.from(tris) };
}

/** Place the new points. P and N hold the original vertices and have room for the new ones. */
export function lift(S, P, N, k = 0.6) {
  const E = S.edges;
  for (let i = 0, o = S.from * 3; i < E.length; i += 2, o += 3) {
    const a = E[i] * 3, b = E[i + 1] * 3;
    const dx = (P[b] - P[a]) * 0.5, dy = (P[b + 1] - P[a + 1]) * 0.5, dz = (P[b + 2] - P[a + 2]) * 0.5;
    const da = dx * N[a] + dy * N[a + 1] + dz * N[a + 2], db = dx * N[b] + dy * N[b + 1] + dz * N[b + 2];
    // sharp creases stay creases
    const flat = N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2], w = flat < 0.3 ? 0 : 0.5 * k;
    P[o] = P[a] + dx + (N[b] * db - N[a] * da) * w; P[o + 1] = P[a + 1] + dy + (N[b + 1] * db - N[a + 1] * da) * w; P[o + 2] = P[a + 2] + dz + (N[b + 2] * db - N[a + 2] * da) * w;
    const x = N[a] + N[b], y = N[a + 1] + N[b + 1], z = N[a + 2] + N[b + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
    N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
  }
}

/** Carry an attribute over to the new points: averaged, or taken from the nearer end when `copy`. */
export function carry(S, A, k, copy = false) {
  const out = new A.constructor(S.n * k); out.set(A.subarray(0, S.from * k));
  const E = S.edges, int = !(A instanceof Float32Array);
  for (let i = 0, o = S.from * k; i < E.length; i += 2, o += k) for (let c = 0; c < k; c++) {
    const a = A[E[i] * k + c]; out[o + c] = copy ? a : int ? Math.round((a + A[E[i + 1] * k + c]) / 2) : (a + A[E[i + 1] * k + c]) / 2;
  }
  return out;
}

/** Skin weights of the new points, blended from both ends. */
export function carrySkin(S, J, W) {
  const j = new J.constructor(S.n * 4), w = new W.constructor(S.n * 4); j.set(J.subarray(0, S.from * 4)); w.set(W.subarray(0, S.from * 4));
  const E = S.edges, ids = [0, 0, 0, 0, 0, 0, 0, 0], ws = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0, o = S.from * 4; i < E.length; i += 2, o += 4) {
    let n = 0;
    for (let e = 0; e < 2; e++) for (let c = 0; c < 4; c++) {
      const s = E[i + e] * 4 + c, v = W[s]; if (!v) continue;
      let q = 0; while (q < n && ids[q] !== J[s]) q++;
      if (q === n) { ids[n] = J[s]; ws[n++] = 0; } ws[q] += v;
    }
    let tot = 0;
    for (let c = 0; c < 4; c++) {
      let best = -1; for (let q = 0; q < n; q++) if (ws[q] > 0 && (best < 0 || ws[q] > ws[best])) best = q;
      if (best < 0) break; j[o + c] = ids[best]; w[o + c] = Math.round(ws[best] / 2); tot += w[o + c]; ws[best] = 0;
    }
    w[o] = Math.max(0, Math.min(255, w[o] + 255 - tot));
  }
  return [j, w];
}

/** Weld render vertices that share a position. */
export function weldBy(P, n) {
  const map = new Map(), out = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 20000)},${Math.round(P[i * 3 + 1] * 20000)},${Math.round(P[i * 3 + 2] * 20000)}`;
    let v = map.get(k); if (v === undefined) map.set(k, (v = i)); out[i] = v;
  }
  return out;
}

const unpackN = a => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i); o[i * 3 + 1] = a.getY(i); o[i * 3 + 2] = a.getZ(i); } return o; };

/** A copy of a skinned part whose finest LOD is split where pick(P, a, b, c) says. `keep` lists attributes that must not be averaged. */
export function refine(part, pick, { k = 0.6, keep = [] } = {}) {
  const g = part.geo, A = g.attributes, P0 = A.position.array, nv = P0.length / 3;
  if (nv > 60000) return part;
  const S = split(part.lods[0].array, nv, weldBy(P0, nv), (a, b, c) => pick(P0, a, b, c, g));
  if (S.n === nv) return part;
  const P = carry(S, P0, 3), N = carry(S, unpackN(A.normal), 3); lift(S, P, N, k);
  const out = new THREE.BufferGeometry(), [J, W] = carrySkin(S, A.skinIndex.array, A.skinWeight.array);
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', packNormals(N));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  for (const name in A) if (!out.attributes[name]) out.setAttribute(name, new THREE.BufferAttribute(carry(S, A[name].array, A[name].itemSize, keep.includes(name)), A[name].itemSize, A[name].normalized));
  return { ...withLods(out, [S.tris, ...part.lods.slice(1).map(l => Uint32Array.from(l.array))]), coarse: part };
}

/** How sharply the surface bends at each vertex, 0 flat .. 1 tight (about a centimetre radius). */
export function curvature(P, N, T, nv) {
  const acc = new Float32Array(nv), cnt = new Float32Array(nv);
  for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3; e++) {
    const a = T[i + e], b = T[i + ((e + 1) % 3)]; if (a >= nv || b >= nv) continue;
    const x = a * 3, y = b * 3, d = Math.hypot(P[x] - P[y], P[x + 1] - P[y + 1], P[x + 2] - P[y + 2]); if (d < 1e-5) continue;
    const c = Math.hypot(N[x] - N[y], N[x + 1] - N[y + 1], N[x + 2] - N[y + 2]) / d;
    acc[a] += c; cnt[a]++; acc[b] += c; cnt[b]++;
  }
  for (let i = 0; i < nv; i++) acc[i] = cnt[i] ? Math.min(1, acc[i] / cnt[i] / 100) : 0;
  for (let it = 0; it < 3; it++) {
    const s = Float32Array.from(acc), n = new Float32Array(nv).fill(1);
    for (let i = 0; i < T.length; i += 3) for (let e = 0; e < 3; e++) { const a = T[i + e], b = T[i + ((e + 1) % 3)]; if (a < nv && b < nv) { s[a] += acc[b]; n[a]++; } }
    for (let i = 0; i < nv; i++) acc[i] = s[i] / n[i];
  }
  return acc;
}
