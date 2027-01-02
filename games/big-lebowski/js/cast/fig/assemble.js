// Builds shared geometry for one recipe on one body.
import * as THREE from '../../gfx/three.js';
import { computeNormals, expand } from './kit.js';
import { refine } from './subdiv.js';

const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);

export function seamNormals(K, body, FP) {
  const B = K.body, N = computeNormals(body.pos, B.nt, new Float32Array(body.pos.length), B.n), H = computeNormals(FP, K.faceTris, new Float32Array(FP.length), K.face.n);
  const s = K.seam, out = new Float32Array(s.length / 2 * 3);
  for (let i = 0; i < s.length / 2; i++) {
    const a = s[i * 2] * 3, b = s[i * 2 + 1] * 3; let x = N[a] + H[b], y = N[a + 1] + H[b + 1], z = N[a + 2] + H[b + 2]; const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = N[a] = x / l; out[i * 3 + 1] = N[a + 1] = y / l; out[i * 3 + 2] = N[a + 2] = z / l;
  }
  return { N, seamN: out };
}

/** Per body vertex: occlusion, and how thin the flesh is (fingers most, the edge of the hand a little). */
function bodyShade(K) {
  if (K.bodyShade) return K.bodyShade;
  const B = K.body, thin = K.bones.map(n => (/^(index|middle|ring|pinky|thumb)[23]/.test(n) ? 0.8 : /^(index|middle|ring|pinky)1/.test(n) ? 0.6 : /^thumb1/.test(n) ? 0.25 : /^hand/.test(n) ? 0.12 : /^toe/.test(n) ? 0.4 : 0));
  const o = K.bodyShade = new Uint8Array(B.n * 2);
  for (let i = 0; i < B.n; i++) {
    let t = 0; for (let a = 0; a < 4; a++) t += (thin[B.j[i * 4 + a]] || 0) * B.w[i * 4 + a];
    o[i * 2] = K.bodyAO[i]; o[i * 2 + 1] = Math.min(255, t);
  }
  return o;
}

/** How far skin around the neck and shoulders draws in under a garment cut closer than the body. */
export function tuckAt(x, y, sh) {
  const a = Math.abs(x) / sh.x, t = Math.min(1, Math.max(0, (a - 0.42) / 0.3)), u = Math.min(1, Math.max(0, (y / sh.y - 0.67) / 0.1));
  const far = Math.min(1, Math.max(0, (1.9 - a) / 0.3)); // forearms and hands stay as they are
  return t * t * (3 - 2 * t) * u * far;
}

/** Draw skin positions (scaled by k) in along their normals. */
export function tuckSkin(P, N, sh, k, tuck) {
  for (let i = 0; i < P.length; i += 3) {
    const d = tuck * k * tuckAt(P[i] / k, P[i + 1] / k, sh);
    if (d > 0) for (let a = 0; a < 3; a++) P[i + a] -= N[i + a] * d;
  }
  return P;
}
/** The same for the base of the neck on the head mesh. */
export function tuckNeck(P, n, sh, k, tuck) {
  for (let i = 0; i < n * 3; i += 3) {
    const d = tuck * tuckAt(P[i] / k, P[i + 1] / k, sh); if (d <= 0) continue;
    P[i] -= Math.sign(P[i]) * d * 0.5 * k; P[i + 1] -= d * 0.8 * k; P[i + 2] = sh.z * k + (P[i + 2] - sh.z * k) * (1 - d * 6);
  }
  return P;
}

export function skinGeometry(K, body, k, hidden, N, from = 0, tuck = 0, hands = null) {
  const B = K.body, P = body.pos.map(v => v * k);
  if (tuck) tuckSkin(P, N, body.jb[K.bi.upperArmL], k, tuck);
  const lods = B.wl.map((wt, l) => {
    if (l < from) return null;
    if (!hidden) return B.lods[l];
    const out = [], t = B.lods[l];
    for (let i = 0; i < wt.length; i += 3) if (!(hidden[wt[i]] && hidden[wt[i + 1]] && hidden[wt[i + 2]])) out.push(t[i], t[i + 1], t[i + 2]);
    return Uint16Array.from(out);
  });
  if (!lods[from].length) return null;
  for (let l = 0; l < from; l++) lods[l] = lods[from];
  // compact to used vertices
  const map = new Int32Array(B.src.length).fill(-1); let n = 0;
  for (const t of lods) for (const i of t) if (map[i] < 0) map[i] = n++;
  const src = new Uint16Array(n), uv = new Float32Array(n * 2);
  for (let i = 0; i < map.length; i++) if (map[i] >= 0) { src[map[i]] = B.src[i]; uv[map[i] * 2] = B.uv[i * 2]; uv[map[i] * 2 + 1] = B.uv[i * 2 + 1]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(expand(src, P, 3), 3)); g.setAttribute('normal', packNormals(expand(src, N, 3))); g.setAttribute('uv', packUV(uv));
  g.setAttribute('skinIndex', attr(expand(src, B.j, 4), 4)); g.setAttribute('skinWeight', attr(expand(src, B.w, 4), 4, true));
  g.setAttribute('aAO', attr(expand(src, bodyShade(K), 2), 2, true));
  if (hands) g.setAttribute('aHand', attr(expand(src, hands, 4), 4, true));
  const made = new Map();
  const part = withLods(g, lods.map(t => { if (!made.has(t)) made.set(t, t.map(i => map[i])); return made.get(t); }));
  if (!hands) return part;
  // hands get a finer, rounder surface
  const H = g.attributes.aHand.array;
  return refine(part, (P, a, b, c) => H[a * 4 + 3] > 20000 && H[b * 4 + 3] > 20000 && H[c * 4 + 3] > 20000, { k: 0.7 });
}

/** Unit vectors packed into signed bytes. */
export function packNormals(N) {
  const n = N.length / 3, o = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) o[i * 4 + a] = Math.round(N[i * 3 + a] * 127);
  return attr(o, 4, true);
}
export function packUV(uv) {
  const o = new Uint16Array(uv.length);
  for (let i = 0; i < uv.length; i++) o[i] = Math.round(Math.min(1, Math.max(0, uv[i])) * 65535);
  return attr(o, 2, true);
}

/** Keep only the vertices the given index lists use, and none of the LODs finer than `from`. */
export function compact(g, lods, from = 0) {
  if (from > 0) lods = lods.map((t, l) => (l < from ? lods[from] : t));
  const nv = g.attributes.position.count, map = new Int32Array(nv).fill(-1); let n = 0;
  for (const t of lods) for (let i = 0; i < t.length; i++) if (map[t[i]] < 0) map[t[i]] = n++;
  if (n < nv) {
    for (const k in g.attributes) {
      const a = g.attributes[k], s = a.itemSize, src = a.array, out = new src.constructor(n * s);
      for (let i = 0; i < nv; i++) { const d = map[i]; if (d >= 0) for (let c = 0; c < s; c++) out[d * s + c] = src[i * s + c]; }
      g.setAttribute(k, attr(out, s, a.normalized));
    }
    const done = new Map();
    lods = lods.map(t => { if (!done.has(t)) done.set(t, t.map(i => map[i])); return done.get(t); });
  }
  return withLods(g, lods);
}

/** All LODs in one index buffer, so that switching is a draw range and one dispose frees them all. */
export function lodIndex(lods) {
  const uniq = [...new Set(lods.map(l => l.array || l))], at = new Map(); let n = 0;
  for (const a of uniq) { at.set(a, n); n += a.length; }
  const all = new (uniq[0].constructor)(n); for (const a of uniq) all.set(a, at.get(a));
  const views = new Map(); for (const a of uniq) views.set(a, attr(all.subarray(at.get(a), at.get(a) + a.length), 1));
  return { index: attr(all, 1), idx: lods.map(l => views.get(l.array || l)), range: lods.map(l => { const a = l.array || l; return [at.get(a), a.length]; }) };
}
export function useLod(geo, L, n) { const r = L.range[Math.min(n, L.range.length - 1)]; if (geo.index !== L.index) geo.setIndex(L.index); geo.setDrawRange(r[0], r[1]); }
export function withLods(geo, lods) { const L = lodIndex(lods); geo.setIndex(L.index); return { geo, lods: L.idx, L }; }

/** three.js frees buffers only through a geometry it has drawn, so remember those. */
export function freeShared(part) {
  for (const w of part.drawn || []) { for (const k in part.geo.attributes) w.setAttribute(k, part.geo.attributes[k]); w.setIndex(part.L.index); w.dispose(); }
  part.drawn = [];
}
