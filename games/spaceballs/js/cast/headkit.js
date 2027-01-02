// Decoding of the principal heads built by tests/spaceballs/cast/head/build.py, and blending of their facial shapes.
// No three.js here, so that tests can run it.
import { interleave } from '../core/pack.js';

// Which head each body wears.
export const HEADS = { starr: 'starr', starr_guard: 'starr', starr_prince: 'starr', vespa: 'vespa', vespa_jacket: 'vespa', vespa_night: 'vespa' };
export const SKIN = 0, EYE = 1, MOUTH = 2, LASH = 3, JEWEL = 4, YOKE = 5;
const UNIT = 1 / 16000;

export function unzig(a, ch, T = Int16Array) {
  const n = a.length / 2, per = n / ch, out = new T(n);
  for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < per; i++) { const j = c * per + i, z = a[j] | (a[n + j] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; out[i * ch + c] = v; } }
  return out;
}
const floats = (a, k, o) => { const f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] * k + (o ? o[i % 3] : 0); return f; };

function shapes(pk, m) {
  const I = unzig(pk.u8(m.si), 1, Uint16Array), P = interleave(pk.i8(m.sp), 3), N = interleave(pk.i8(m.sn), 3), out = {};
  let o = 0;
  for (const [name, n, r, nr] of m.sh) { const i = I.subarray(o, o + n); for (let q = 1; q < n; q++) i[q] += i[q - 1]; out[name] = { i, p: P.subarray(o * 3, (o + n) * 3), n: N.subarray(o * 3, (o + n) * 3), r: r / 127, nr: nr / 31 }; o += n; }
  return out;
}

export function decodeKit(pk) {
  const m = pk.meta, n = m.n, kind = pk.u8(m.kind), uv = floats(unzig(pk.u8(m.uv), 2), 1 / 32767), ex = pk.i16(m.ex);
  // per vertex: for eyes the direction from the centre and the side; for the rest the shared masks
  const aux = pk.u8(m.aux), A = new Float32Array(n * 4);
  for (let i = 0, e = 0; i < n; i++) {
    if ((kind[i] & 7) === EYE) { A.set([ex[e * 3] / 20000, ex[e * 3 + 1] / 20000, ex[e * 3 + 2] / 20000, kind[i] & 8 ? -1 : 1], i * 4); e++; }
    else for (let c = 0; c < 4; c++) A[i * 4 + c] = aux[c * n + i] / 255;
  }
  const names = m.sh.map(s => s[0]);
  return { n, kind, uv, aux: A, hi: unzig(pk.u8(m.hi), 1, Uint16Array), lo: unzig(pk.u8(m.lo), 1, Uint16Array), nhi: m.nhi, names, at: Object.fromEntries(names.map((s, i) => [s, i])), shapes: shapes(pk, m), wr: m.wr, tiles: m.tiles };
}

export function decodeHead(pk) {
  const m = pk.meta, h = { m, pos: floats(unzig(pk.u8(m.p), 3), UNIT, m.o), nor: floats(interleave(pk.i8(m.nr), 3), 1 / 127), j: interleave(pk.u8(m.j), 4), w: interleave(pk.u8(m.w), 4),
    a: interleave(pk.u8(m.a), 2), shapes: shapes(pk, m), fit: {} };
  for (const b in m.fit) { const f = m.fit[b]; h.fit[b] = { n: f.n, cut: pk.i8(f.cut), tint: f.tint, even: f.even, mi: unzig(pk.u8(f.mi), 1, Uint16Array), mn: interleave(pk.i8(f.mn), 3), ma: pk.u8(f.ma), md: floats(interleave(pk.i8(f.md), 3), 0.01 / 127), yoke: f.yoke && { pos: floats(unzig(pk.u8(f.yoke.p), 3), UNIT, m.o), nor: floats(interleave(pk.i8(f.yoke.nr), 3), 1 / 127), j: interleave(pk.u8(f.yoke.j), 4), w: interleave(pk.u8(f.yoke.w), 4), a: interleave(pk.u8(f.yoke.a), 2), i: unzig(pk.u8(f.yoke.i), 1, Uint16Array) } }; }
  if (m.jewel) h.jewel = { pos: floats(unzig(pk.u8(m.jewel.p), 3), UNIT, m.o), nor: floats(interleave(pk.i8(m.jewel.nr), 3), 1 / 127), c: floats(interleave(pk.u8(m.jewel.c), 3), 1 / 255), i: unzig(pk.u8(m.jewel.i), 1, Uint16Array) };
  return h;
}
export const decodeGrooms = pk => Object.fromEntries(Object.entries(pk.meta.hair).map(([k, v]) => [k, decodeHair(pk, v, pk.meta.o)]));
function decodeHair(pk, v, o) {
  const pos = r => floats(unzig(pk.u8(r), 3), UNIT, o), nor = r => floats(interleave(pk.i8(r), 3), 1 / 127), u = (r, k = 1 / 255) => floats(pk.u8(r), k);
  const c = v.cap;
  return { ...v, layers: v.layers.map(L => ({ ...L, pos: pos(L.p), occ: u(L.occ), width: u(L.w, 0.0005), tile: pk.u8(L.tile), tint: u(L.tint), flag: pk.u8(L.flag), rank: pk.u8(L.rank) })),
    cap: c && { pos: pos(c.p), nor: nor(c.nr), tan: nor(c.t), uv: floats(interleave(pk.u8(c.uv), 2), 1 / 255), d: floats(interleave(pk.u8(c.d), 2), 1 / 255), idx: unzig(pk.u8(c.i), 1, Uint16Array) } };
}

// Adds the weighted shapes to the rest positions and normals.
export function blendShapes(list, W, scale, P0, N0, P, N) {
  P.set(P0); N.set(N0);
  for (let k = 0; k < list.length; k++) {
    const w = W[k]; if (w > -0.004 && w < 0.004) continue;
    const s = list[k]; if (!s) continue;
    const I = s.i, D = s.p, E = s.n, a = w * s.r * scale, b = w * s.nr;
    for (let q = 0, c = 0; q < I.length; q++, c += 3) {
      const v = I[q] * 3;
      P[v] += D[c] * a; P[v + 1] += D[c + 1] * a; P[v + 2] += D[c + 2] * a;
      N[v] += E[c] * b; N[v + 1] += E[c + 1] * b; N[v + 2] += E[c + 2] * b;
    }
  }
}

// The triangles of a body that remain once its old head is gone.
export function keepTris(idx, cut) {
  const out = new idx.constructor(idx.length); let n = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if ((cut[a] > 0 && cut[b] > 0 && cut[c] > 0) || cut[a] === 127 || cut[b] === 127 || cut[c] === 127) continue;
    out[n++] = a; out[n++] = b; out[n++] = c;
  }
  return out.subarray(0, n);
}
