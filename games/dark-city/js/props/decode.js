// Unpacks the meshes written by tests/dark-city/props/build.py.
import * as THREE from '../vendor/three.js';
import { isAtlas, isGlow, emitOf } from './material.js';

const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

// Returns plain arrays for one draw group of one part.
export function decode(pack, rec, pi, g, pivot, age) {
  const k = `${rec.k}.${pi}${g}`, V = pack.v, P = V[k + 'p'], N = V[k + 'n'], U = V[k + 'u'], C = V[k + 'c'], A = V[k + 'a'], E = V[k + 'e'], I = V[k + 'i'];
  const n = P.length / 3, [lx, ly, lz] = rec.lo, [sx, sy, sz] = rec.sc;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  const srf = new Float32Array(n * 4), edge = new Float32Array(n * 4), tint = new Uint8Array(n);
  let x = 0, y = 0, z = 0, u = 0, v = 0, anyTint = false;
  for (let i = 0; i < n; i++) {
    x = (x + P[i]) & 0xffff; y = (y + P[n + i]) & 0xffff; z = (z + P[2 * n + i]) & 0xffff;
    u = (u + U[i]) & 0xffff; v = (v + U[n + i]) & 0xffff;
    pos[i * 3] = lx + x * sx - pivot[0]; pos[i * 3 + 1] = ly + y * sy - pivot[1]; pos[i * 3 + 2] = lz + z * sz - pivot[2];
    nor[i * 3] = N[i] / 127; nor[i * 3 + 1] = N[n + i] / 127; nor[i * 3 + 2] = N[2 * n + i] / 127;
    const s = C[3 * n + i] & 127, us = isAtlas(s) ? 1 / 65535 : 1 / 2048;
    if (C[3 * n + i] > 127) { tint[i] = 1; anyTint = true; }
    uv[i * 2] = u * us; uv[i * 2 + 1] = v * us;
    col[i * 3] = LIN[C[i]]; col[i * 3 + 1] = LIN[C[n + i]]; col[i * 3 + 2] = LIN[C[2 * n + i]];
    const L = A[n + i];
    srf[i * 4] = s; srf[i * 4 + 1] = A[i] / 255; srf[i * 4 + 2] = L >= 128 ? ((L - 128) / 127) * 0.03 : -(L / 127) * 0.03 - 1e-4; srf[i * 4 + 3] = age;
    if (E) for (let j = 0; j < 4; j++) edge[i * 4 + j] = E[j * n + i] / 2000; else edge.fill(16, i * 4, i * 4 + 4);
  }
  let idx = I;
  if (I instanceof Uint16Array) { idx = new Uint16Array(I.length); let a = 0; for (let i = 0; i < I.length; i++) idx[i] = a = (a + I[i]) & 0xffff; }
  return { g, n, pos, nor, uv, col, srf, edge, idx, tint: anyTint ? tint : null };
}

// Splits the triangles that `on` switches into a group of their own.
export function splitGlow(a, simple) {
  if (a.g !== 'o') return [a];
  const lit = simple ? i => emitOf(i) > 0 : isGlow;
  let any = false; for (let i = 0; i < a.n; i++) if (lit(a.srf[i * 4])) { any = true; break; }
  if (!any) return [a];
  const parts = [[], []];
  for (let i = 0; i < a.idx.length; i += 3) parts[lit(a.srf[a.idx[i] * 4]) ? 1 : 0].push(a.idx[i], a.idx[i + 1], a.idx[i + 2]);
  return parts.map((l, j) => l.length && subset(a, l, j ? 'e' : 'o')).filter(Boolean);
}

function subset(a, list, g) {
  const map = new Int32Array(a.n).fill(-1); let n = 0;
  const idx = new (a.n > 65535 ? Uint32Array : Uint16Array)(list.length);
  list.forEach((v, i) => { if (map[v] < 0) map[v] = n++; idx[i] = map[v]; });
  const o = { g, n, idx, tint: a.tint && new Uint8Array(n), baked: a.baked };
  for (const [k, w] of ATTR) { o[k] = new Float32Array(n * w); for (let i = 0; i < a.n; i++) if (map[i] >= 0) for (let j = 0; j < w; j++) o[k][map[i] * w + j] = a[k][i * w + j]; }
  if (a.tint) for (let i = 0; i < a.n; i++) if (map[i] >= 0) o.tint[map[i]] = a.tint[i];
  return o;
}
const ATTR = [['pos', 3], ['nor', 3], ['uv', 2], ['col', 3], ['srf', 4], ['edge', 4]];
const NAME = { pos: 'position', nor: 'normal', uv: 'uv', col: 'color', srf: 'pSurf', edge: 'pEdge' };

export function geometry(a, simple, col = a.col) {
  const g = new THREE.BufferGeometry();
  for (const [k, w] of ATTR) {
    if (simple && k !== 'pos' && k !== 'nor' && k !== 'col') continue;
    g.setAttribute(NAME[k], new THREE.BufferAttribute(k === 'col' ? col : a[k], w));
  }
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// A copy of the colours with the marked surfaces recoloured, keeping their shading.
export function recolor(a, color, k = 1) {
  const out = a.col.slice(); let mean = 0, cnt = 0;
  if (a.baked) {
    for (let i = 0; i < a.n; i++) {
      const j = i * 3;
      if (color && a.tint?.[i]) { out[j] = color.r * k; out[j + 1] = color.g * k; out[j + 2] = color.b * k; } else out[j] = out[j + 1] = out[j + 2] = k;
    }
    return out;
  }
  if (a.tint && color) {
    for (let i = 0; i < a.n; i++) if (a.tint[i]) { mean += a.col[i * 3] * 0.3 + a.col[i * 3 + 1] * 0.6 + a.col[i * 3 + 2] * 0.1; cnt++; }
    mean = Math.max(mean / cnt, 1e-3);
  }
  for (let i = 0; i < a.n; i++) {
    const j = i * 3;
    if (cnt && a.tint[i]) { const s = Math.min(1.6, (a.col[j] * 0.3 + a.col[j + 1] * 0.6 + a.col[j + 2] * 0.1) / mean) * k; out[j] = color.r * s; out[j + 1] = color.g * s; out[j + 2] = color.b * s; }
    else if (!cnt && k !== 1 && !isAtlas(a.srf[i * 4])) { out[j] *= k; out[j + 1] *= k; out[j + 2] *= k; }
  }
  return out;
}

// Merges placed copies into one set of arrays per group.
export function merge(list) {
  const by = {};
  for (const it of list) (by[it.a.g] ||= []).push(it);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  return Object.entries(by).map(([g, L]) => {
    const n = L.reduce((s, it) => s + it.a.n, 0), ni = L.reduce((s, it) => s + it.a.idx.length, 0);
    const o = { g, n, idx: new (n > 65535 ? Uint32Array : Uint16Array)(ni), tint: null };
    for (const [k, w] of ATTR) o[k] = new Float32Array(n * w);
    let b = 0, c = 0;
    for (const { a, m, k = 1 } of L) {
      nm.getNormalMatrix(m);
      for (const [key, w] of ATTR) o[key].set(a[key], b * w);
      for (let i = b; i < b + a.n; i++) {
        v.fromArray(o.pos, i * 3).applyMatrix4(m).toArray(o.pos, i * 3);
        v.fromArray(o.nor, i * 3).applyMatrix3(nm).normalize().toArray(o.nor, i * 3);
        if (k !== 1) { o.col[i * 3] *= k; o.col[i * 3 + 1] *= k; o.col[i * 3 + 2] *= k; }
      }
      for (let i = 0; i < a.idx.length; i++) o.idx[c + i] = a.idx[i] + b;
      b += a.n; c += a.idx.length;
    }
    return o;
  });
}

// ---- baked models, written by tests/dark-city/props/v2/ship.py
function unq(P, n, rec, pivot) {
  const pos = new Float32Array(n * 3), [lx, ly, lz] = rec.lo, [sx, sy, sz] = rec.sc.map(v => v * 65535 / rec.qz[0]); let x = 0, y = 0, z = 0;
  for (let i = 0; i < n; i++) {
    x = (x + P[i]) & 0xffff; y = (y + P[n + i]) & 0xffff; z = (z + P[2 * n + i]) & 0xffff;
    pos[i * 3] = lx + x * sx - pivot[0]; pos[i * 3 + 1] = ly + y * sy - pivot[1]; pos[i * 3 + 2] = lz + z * sz - pivot[2];
  }
  return pos;
}
function unidx(I) {
  if (!(I instanceof Uint16Array)) return I;
  const idx = new Uint16Array(I.length); let a = 0; for (let i = 0; i < I.length; i++) idx[i] = a = (a + I[i]) & 0xffff; return idx;
}
// A baked model reused under another id, turned about Y and shifted: [ry, x, y, z, meta].
const mover = ([ry, x, y, z]) => { const c = Math.cos(ry), s = Math.sin(ry); return { d: p => [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]], p: p => [c * p[0] + s * p[2] + x, p[1] + y, -s * p[0] + c * p[2] + z] }; };
export function moved(rec, mv) {
  const M = mover(mv), r4 = p => p.map(v => +v.toFixed(4)), hi = rec.lo.map((c, i) => c + rec.sc[i] * 65535);
  const a = M.p(rec.lo), b = M.p(hi), o = { ...rec, ...mv[4], lo2: a.map((v, i) => Math.min(v, b[i])), hi2: a.map((v, i) => Math.max(v, b[i])) };
  o.parts = rec.parts.map(p => { const q = { ...p, p: r4(M.p(p.p)) }; for (const k of ['rot', 'turn', 'move', 'spin']) if (p[k]) q[k] = r4(M.d(p[k])); return q; });
  if (rec.at) o.at = Object.fromEntries(Object.entries(rec.at).map(([k, p]) => [k, r4(M.p(p))]));
  if (rec.light) o.light = { ...rec.light, pos: r4(M.p(rec.light.pos)) };
  delete o.seats; delete o.contact;
  return o;
}
// `slot` is where the model's maps sit among the pages; `base` the first surface row of the baked classes.
// Baked vertices carry: pSurf = (row, 1, mean luminance when recolourable, 1), pEdge = (page, metres per unit of uv, recolouring, 0).
export function decodeBaked(rec, tag, pi, g, pivot, slot, base, simple, mv) {
  const V = rec.v, k = `a${pi}${g}`, P = V[k + 'p'], N = V[k + 'n'], n = P.length / 3, I = V[`${tag}${pi}${g}i`], [, uq, nq] = rec.qz;
  const pos = unq(P, n, rec, mv ? [0, 0, 0] : pivot), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  const srf = new Float32Array(n * 4), edge = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { nor[i * 3] = N[i] / nq; nor[i * 3 + 1] = N[n + i] / nq; nor[i * 3 + 2] = N[2 * n + i] / nq; }
  if (mv) {
    const c = Math.cos(mv[0]), s = Math.sin(mv[0]);
    for (let i = 0; i < n * 3; i += 3) {
      const x = pos[i], z = pos[i + 2], nx = nor[i], nz = nor[i + 2];
      pos[i] = c * x + s * z + mv[1] - pivot[0]; pos[i + 1] += mv[2] - pivot[1]; pos[i + 2] = -s * x + c * z + mv[3] - pivot[2];
      nor[i] = c * nx + s * nz; nor[i + 2] = -s * nx + c * nz;
    }
  }
  const C = V[k + 'c'];
  if (g !== 'o' && g !== 'c') {
    const th = V[k + 't'];
    for (let i = 0; i < n; i++) {
      col[i * 3] = LIN[C[i]]; col[i * 3 + 1] = LIN[C[n + i]]; col[i * 3 + 2] = LIN[C[2 * n + i]];
      uv[i * 2] = th ? th[i] / 2000 : 0; uv[i * 2 + 1] = th ? 1 : 0;
      srf[i * 4 + 1] = 1; srf[i * 4 + 3] = 1; edge.fill(16, i * 4, i * 4 + 4);
    }
    return { g, n, pos, nor, uv, col, srf, edge, idx: unidx(I), tint: null };
  }
  const U = V[k + 'u'], S = V[k + 's'], tint = new Uint8Array(n); let u = 0, v = 0, any = false;
  const G = rec.grp.map(([c, t, r, gg, b]) => ({ row: base + c, t, r, g: gg, b, l: Math.max(r * 0.2126 + gg * 0.7152 + b * 0.0722, 0.004) }));
  const mpu = slot ? rec.mpu / slot.k : 1;
  for (let i = 0; i < n; i++) {
    u = (u + U[i]) & 0xffff; v = (v + U[n + i]) & 0xffff;
    const q = G[S[i]];
    if (q.t) { tint[i] = 1; any = true; }
    srf[i * 4] = q.row; srf[i * 4 + 1] = 1; srf[i * 4 + 2] = q.l; srf[i * 4 + 3] = 1;
    if (simple || !slot) {
      if (C) { col[i * 3] = LIN[C[i]]; col[i * 3 + 1] = LIN[C[n + i]]; col[i * 3 + 2] = LIN[C[2 * n + i]]; } else { col[i * 3] = q.r; col[i * 3 + 1] = q.g; col[i * 3 + 2] = q.b; }
      continue;
    }
    uv[i * 2] = slot.u + (u / uq) * slot.k; uv[i * 2 + 1] = slot.v + (v / uq) * slot.k;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
    edge[i * 4] = slot.layer; edge[i * 4 + 1] = mpu;
  }
  const a = { g, n, pos, nor, uv, col, srf, edge, idx: unidx(I), tint: any ? tint : null, baked: !simple && !!slot };
  return tag === 'a' ? a : subset(a, a.idx, g);
}
// The edge channel of a recoloured copy, which switches recolouring on for the marked vertices.
export function recolorEdge(a) {
  const e = a.edge.slice(); for (let i = 0; i < a.n; i++) if (a.tint[i]) e[i * 4 + 2] = 1; return e;
}
