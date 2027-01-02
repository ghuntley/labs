// Geometry decoding. Written by py/kitgeo.py; also reads the plain interchange layout in CONTRACT.md.
//
//   const g = loadGeometry(await assets.pack('build/chair.bin'));          // THREE.BufferGeometry
//   const g = loadGeometry(pack, { lod: 1, mesh: pack.meta.meshes.wall });
//   g.userData.groups -> [{ material, params }]   g.groups[i].materialIndex indexes that list
//
// Attributes: pos->position nrm->normal uv->uv uv1->uv1 col->color tan->tangent mask->mask
// joints->skinIndex weights->skinWeight. Extra attributes keep their names.
//
// The meshoptimizer stream decoders below are adapted from meshoptimizer
// (https://github.com/zeux/meshoptimizer), MIT License, Copyright (c) 2016-2026 Arseny Kapoulkine.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files (the "Software"), to deal in the Software without restriction,
// including without limitation the rights to use, copy, modify, merge, publish, distribute,
// sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions: The above copyright notice and this
// permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.

import * as THREE from '../three.js';

export const ATTRIBUTES = { pos: 'position', nrm: 'normal', uv: 'uv', uv1: 'uv1', col: 'color', tan: 'tangent', mask: 'mask', joints: 'skinIndex', weights: 'skinWeight' };
const SIZE = { pos: 3, nrm: 3, uv: 2, uv1: 2, col: 4, tan: 4, mask: 4, joints: 4, weights: 4 };
const NORMALIZED = new Set(['col', 'mask', 'weights']);
const TYPES = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };
const RESERVED = new Set(['kind', 'v', 'groups', 'lods', 'lodGroups', 'lodErr', 'bounds', 'sockets', 'codec', 'morphs', 'side']);

// ------------------------------------------------------------------ meshoptimizer streams
const MODES = [[0, 2, 4, 8], [0, 1, 2, 4], [1, 2, 4, 8]];
const scratch = new Uint8Array(8192 + 256);

function decodeVerts(src, count, stride) {
  const out = new Uint8Array(count * stride);
  const ver = src[0] & 15;
  if ((src[0] & 0xf0) !== 0xa0 || ver > 1) throw new Error('geo: bad vertex stream');
  const block = Math.min(((8192 / stride) | 0) & ~15, 256), tail = ver ? stride + stride / 4 : stride, t0 = src.length - tail;
  const last = src.slice(t0, t0 + stride), chan = ver ? src.subarray(t0 + stride) : null, D = scratch;
  let p = 1;
  for (let base = 0; base < count; base += block) {
    const n = Math.min(count - base, block), groups = (n + 15) >> 4, hb = (groups + 3) >> 2, ctl = p;
    if (ver) p += stride >> 2;
    for (let b = 0; b < stride; b++) {
      const o = b * 256, c = ver ? (src[ctl + (b >> 2)] >> ((b & 3) << 1)) & 3 : 0;
      if (c === 2) { D.fill(0, o, o + n); continue; }
      if (c === 3) { D.set(src.subarray(p, p + n), o); p += n; continue; }
      const h = p, modes = MODES[ver ? c + 1 : 0]; p += hb;
      for (let g = 0; g < groups; g++) {
        const bits = modes[(src[h + (g >> 2)] >> ((g & 3) << 1)) & 3];
        let q = o + g * 16; const s = p;
        if (bits === 0) D.fill(0, q, q + 16);
        else if (bits === 1) { p += 2; for (let i = 0; i < 16; i++) D[q + i] = (src[s + (i >> 3)] >> (i & 7)) & 1 ? src[p++] : 0; }
        else if (bits === 2) {
          p += 4;
          for (let i = 0; i < 4; i++) { const v = src[s + i]; for (let sh = 6; sh >= 0; sh -= 2) { const d = (v >> sh) & 3; D[q++] = d === 3 ? src[p++] : d; } }
        } else if (bits === 4) {
          p += 8;
          for (let i = 0; i < 8; i++) { const v = src[s + i], a = v >> 4, d = v & 15; D[q++] = a === 15 ? src[p++] : a; D[q++] = d === 15 ? src[p++] : d; }
        } else { D.set(src.subarray(p, p + 16), q); p += 16; }
      }
    }
    const start = base * stride;
    for (let b = 0; b < stride; b += 4) {
      const mode = ver ? chan[b >> 2] & 3 : 0, o = b * 256;
      if (mode === 0) {
        for (let j = 0; j < 4; j++) {
          let v = last[b + j]; const r = o + j * 256;
          for (let i = 0, w = start + b + j; i < n; i++, w += stride) { const d = D[r + i]; v = (v + ((d >> 1) ^ -(d & 1))) & 255; out[w] = v; }
          last[b + j] = v;
        }
      } else if (mode === 1) {
        for (let j = 0; j < 4; j += 2) {
          let v = last[b + j] | (last[b + j + 1] << 8); const r = o + j * 256;
          for (let i = 0, w = start + b + j; i < n; i++, w += stride) {
            const d = D[r + i] | (D[r + 256 + i] << 8); v = (v + ((d >> 1) ^ -(d & 1))) & 0xffff; out[w] = v & 255; out[w + 1] = v >> 8;
          }
          last[b + j] = v & 255; last[b + j + 1] = v >> 8;
        }
      } else {
        const rot = chan[b >> 2] >> 4; let v = last[b] | (last[b + 1] << 8) | (last[b + 2] << 16) | (last[b + 3] << 24);
        for (let i = 0, w = start + b; i < n; i++, w += stride) {
          const d = D[o + i] | (D[o + 256 + i] << 8) | (D[o + 512 + i] << 16) | (D[o + 768 + i] << 24);
          v ^= (d >>> rot) | (d << ((32 - rot) & 31));
          out[w] = v; out[w + 1] = v >> 8; out[w + 2] = v >> 16; out[w + 3] = v >> 24;
        }
        last[b] = v; last[b + 1] = v >> 8; last[b + 2] = v >> 16; last[b + 3] = v >> 24;
      }
    }
  }
  return out;
}

function decodeTris(src, count) {
  if (src[0] !== 0xe1) throw new Error('geo: bad index stream');
  const out = new Uint32Array(count), E = new Uint32Array(32), V = new Uint32Array(16), tris = count / 3, aux = src.length - 16;
  let p = 1 + tris, next = 0, last = 0, eo = 0, vo = 0, w = 0;
  const free = () => { let v = 0, s = 0, b; do { b = src[p++]; v |= (b & 127) << s; s += 7; } while (b & 128); return (last = (last + ((v >>> 1) ^ -(v & 1))) >>> 0); };
  const vf = i => V[(vo - 1 - i) & 15], pv = v => { V[vo] = v; vo = (vo + 1) & 15; };
  const pe = (a, b) => { E[eo] = a; E[eo + 1] = b; eo = (eo + 2) & 31; };
  for (let t = 0; t < tris; t++) {
    const code = src[1 + t], hi = code >> 4, lo = code & 15; let a, b, c;
    if (hi < 15) {
      const e = (eo - 2 - hi * 2) & 31; a = E[e]; b = E[e + 1];
      if (lo === 0) pv(c = next++);
      else if (lo < 13) c = vf(lo);
      else if (lo === 13) pv(c = last = (last - 1) >>> 0);
      else if (lo === 14) pv(c = last = (last + 1) >>> 0);
      else pv(c = free());
      pe(c, b); pe(a, c);
    } else if (lo < 14) {
      const e = src[aux + lo], z = e >> 4, y = e & 15;
      a = next++; b = z ? vf(z - 1) : next++; c = y ? vf(y - 1) : next++;
      pv(a); if (!z) pv(b); if (!y) pv(c);
      pe(b, a); pe(c, b); pe(a, c);
    } else {
      const e = src[p++], z = e >> 4, y = e & 15;
      if (!e) next = 0;
      a = lo === 14 ? next++ : free();
      b = !z ? next++ : z === 15 ? free() : vf(z - 1);
      c = !y ? next++ : y === 15 ? free() : vf(y - 1);
      pv(a); if (!z || z === 15) pv(b); if (!y || y === 15) pv(c);
      pe(b, a); pe(c, b); pe(a, c);
    }
    out[w++] = a; out[w++] = b; out[w++] = c;
  }
  return out;
}

function decodeSeq(src, count) {
  if (src[0] !== 0xd1) throw new Error('geo: bad index sequence');
  const out = new Uint32Array(count), last = new Uint32Array(2); let p = 1;
  for (let i = 0; i < count; i++) {
    let v = 0, s = 0, b; do { b = src[p++]; v += (b & 127) * 2 ** s; s += 7; } while (b & 128);
    const k = v % 2, d = Math.floor(v / 2);
    out[i] = last[k] += (d >>> 1) ^ -(d & 1);
  }
  return out;
}

function decodeDelta(src, n, k, T) {
  const size = T.BYTES_PER_ELEMENT, U = size === 1 ? Uint8Array : size === 2 ? Uint16Array : Uint32Array, u = new U(n * k);
  for (let c = 0; c < k; c++) {
    let v = 0; const o = c * n * size;
    for (let i = 0; i < n; i++) {
      let z = src[o + i];
      if (size > 1) z |= src[o + n + i] << 8;
      if (size > 2) z = (z | (src[o + 2 * n + i] << 16) | (src[o + 3 * n + i] << 24)) >>> 0;
      v = (v + ((z >>> 1) ^ -(z & 1))) | 0; u[i * k + c] = v;
    }
  }
  return new T(u.buffer);
}

// ------------------------------------------------------------------ attributes
function readVerts(buf, d, n) {
  const T = TYPES[d.t], k = d.k;
  if (d.e === 'c') { const o = new T(n * k); for (let i = 0; i < n * k; i++) o[i] = d.c[i % k]; return o; }
  const src = buf.subarray(d.o, d.o + d.l);
  if (d.e === 'r') return new T(src.slice().buffer, 0, n * k);
  if (d.e === 'd') return decodeDelta(src, n, k, T);
  const size = k * T.BYTES_PER_ELEMENT, stride = (size + 3) & ~3, raw = decodeVerts(src, n, stride);
  if (size === stride) return new T(raw.buffer);
  const o = new Uint8Array(n * size);
  for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) o[i * size + j] = raw[i * stride + j];
  return new T(o.buffer);
}
function readIndex(buf, d, n) {
  const src = buf.subarray(d.o, d.o + d.l);
  if (d.e === 't') return decodeTris(src, n);
  if (d.e === 's') return decodeSeq(src, n);
  if (d.e === 'd') return decodeDelta(src, n, 1, Uint32Array);
  return new Uint32Array(src.slice().buffer, 0, n);
}
function dequant(q, d, n) {
  if (d.f) {
    const w = d.f === 'tan' ? 4 : 3, k = d.k, o = new Float32Array(n * w), inv = 1 / d.s;
    for (let i = 0; i < n; i++) {
      let x = q[i * k] * inv, y = q[i * k + 1] * inv; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { x += x >= 0 ? z : -z; y += y >= 0 ? z : -z; }
      const l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      o[i * w] = x * l; o[i * w + 1] = y * l; o[i * w + 2] = z * l;
      if (w === 4) o[i * w + 3] = q[i * k + 2];
    }
    return [o, w];
  }
  if (d.s === undefined) return [q, d.k];
  const k = d.k, o = new Float32Array(n * k);
  for (let c = 0; c < k; c++) {
    const b = Array.isArray(d.b) ? d.b[c] : d.b, s = Array.isArray(d.s) ? d.s[c] : d.s;
    for (let i = c; i < n * k; i += k) o[i] = b + q[i] * s;
  }
  return [o, k];
}

function layout(d, total) {
  let groups = (d.groups || []).map(g => ({ start: g.start, count: g.count, material: g.material ?? 'standard', params: g.params || {}, lod: g.lod }));
  let lods = (d.lods || []).map(l => [l[0], l[1]]);
  if (groups.some(g => g.lod != null) || (lods.length > 1 && lods[0][0] === 0 && !d.lodGroups && groups.some(g => g.start >= lods[0][1]))) {
    // groups tagged per level: fold them onto the materials of level 0
    const level = g => g.lod ?? Math.max(0, lods.findIndex(([s, c]) => g.start >= s && g.start < s + c));
    const key = g => g.material + '|' + JSON.stringify(g.params), n = Math.max(lods.length, ...groups.map(g => level(g) + 1));
    const base = groups.filter(g => level(g) === 0), keys = base.map(key), L = [], G = [base.map(g => [g.start, g.count])];
    for (let i = 0; i < n; i++) {
      const gs = groups.filter(g => level(g) === i);
      let r = lods[i];
      if (!r) { const s = gs.length ? Math.min(...gs.map(g => g.start)) : 0; r = [s, gs.reduce((m, g) => Math.max(m, g.start + g.count), s) - s]; }
      L.push(r);
      if (!i) continue;
      const row = base.map(() => [r[0], 0]), used = new Set();
      gs.forEach((g, j) => {
        let q = keys.findIndex((k, x) => k === key(g) && !used.has(x));
        if (q < 0 && j < base.length && !used.has(j)) q = j;
        if (q >= 0) { used.add(q); row[q] = [g.start, g.count]; }
      });
      G.push(row);
    }
    return { groups: base.map(({ lod, ...g }) => g), lods: L, lodGroups: G };
  }
  groups = groups.map(({ lod, ...g }) => g);
  const end = groups.reduce((m, g) => Math.max(m, g.start + g.count), 0);
  if (!lods.length) lods = [[0, end || total]];
  else if (end > 0 && lods[0][0] >= end) lods.unshift([0, end]);
  if (!groups.length) groups = [{ start: lods[0][0], count: lods[0][1], material: 'standard', params: {} }];
  let lg = d.lodGroups;
  if (lg && lg.length === lods.length - 1) lg = [null, ...lg];
  const lodGroups = lods.map((l, i) => i === 0 ? groups.map(g => [g.start, g.count]) : lg ? lg[i] : groups.length === 1 ? [l] : null);
  return { groups, lods, lodGroups };
}

const pick = (pack, mesh) => mesh == null ? pack.meta : typeof mesh === 'string' ? pack.meta.meshes[mesh] : mesh;

// Decoded arrays under their interchange names.
// -> { n, attrs: {pos, nrm, uv, ...}, size: {pos: 3, ...}, index, groups, lods, lodGroups, lodErr, bounds, sockets, morphs, meta }
export function decodeGeometry(pack, mesh) {
  const d = pick(pack, mesh);
  if (!d) throw new Error(`geo: no mesh ${mesh}`);
  const attrs = {}, size = {}, morphs = {}, normalized = {}; let index, n;
  if (d.codec) {
    const c = d.codec, a = pack.arrays[c.buf], buf = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); n = c.n;
    for (const k in c.a) { [attrs[k], size[k]] = dequant(readVerts(buf, c.a[k], n), c.a[k], n); if (c.a[k].nz) normalized[k] = true; }
    index = readIndex(buf, c.i, c.ni);
    for (const r of c.m || []) {
      const sel = r.i ? readIndex(buf, r.i, r.n) : null, m = morphs[r.name] = {};
      for (const ch of ['pos', 'nrm']) if (r[ch]) {
        const [v] = dequant(readVerts(buf, r[ch], r.n), r[ch], r.n);
        if (!sel) { m[ch] = v; continue; }
        const full = m[ch] = new Float32Array(n * 3);
        for (let i = 0; i < r.n; i++) full.set(v.subarray(i * 3, i * 3 + 3), sel[i] * 3);
      }
    }
  } else {
    const A = pack.arrays; if (!A.pos) throw new Error('geo: pack holds no mesh');
    n = A.pos.length / 3;
    for (const k in A) {
      if (k === 'idx' || k.startsWith('morph.')) continue;
      const s = SIZE[k] || pack.stride?.[k] || 1;
      if (!SIZE[k] && (s > 4 || A[k].length !== n * s || d.side?.includes(k))) continue;
      attrs[k] = A[k].slice(); size[k] = s;   // copies: packs are cached and callers may edit
    }
    index = A.idx ? Uint32Array.from(A.idx) : Uint32Array.from({ length: n }, (_, i) => i);
    for (const name of d.morphs || []) {
      morphs[name] = {};
      for (const ch of ['pos', 'nrm']) if (A[`morph.${ch}.${name}`]) morphs[name][ch] = A[`morph.${ch}.${name}`].slice();
    }
  }
  const L = layout(d, index.length);
  // Lower levels given without per-group ranges: assign triangles by the vertices they use.
  if (L.lodGroups.includes(null)) {
    const owner = new Int32Array(n).fill(-1);
    L.groups.forEach((g, i) => { for (let j = g.start; j < g.start + g.count; j++) owner[index[j]] = i; });
    L.lods.forEach(([s, c], l) => {
      if (L.lodGroups[l]) return;
      const bins = L.groups.map(() => []);
      for (let j = s; j < s + c; j += 3) bins[Math.max(0, owner[index[j]], owner[index[j + 1]], owner[index[j + 2]])].push(index[j], index[j + 1], index[j + 2]);
      let at = s; L.lodGroups[l] = bins.map(b => { index.set(b, at); const r = [at, b.length]; at += b.length; return r; });
    });
  }
  const meta = {}; for (const k in d) if (!RESERVED.has(k)) meta[k] = d[k];
  return { n, attrs, size, normalized, index, ...L, lodErr: d.lodErr || null, bounds: d.bounds || null, sockets: d.sockets || {}, morphs, meta };
}

function applyLod(g, level) {
  const u = g.userData, l = Math.max(0, Math.min(u.lods.length - 1, level | 0));
  u.lod = l; g.clearGroups();
  u.lodGroups[l].forEach(([s, c], i) => { if (c > 0) g.addGroup(s, c, i); });
  g.setDrawRange(u.lods[l][0], u.lods[l][1]);
  return g;
}

// pack: result of readPack/assets.pack, or of decodeGeometry.
// opts.lod   level to draw (clamped)
// opts.mesh  descriptor (or name in meta.meshes) of a mesh embedded in a larger pack
// opts.morphs  false to skip morph targets
// opts.normalize  names of extra integer attributes to expose as 0..1
export function loadGeometry(pack, opts = {}) {
  const D = pack.attrs ? pack : decodeGeometry(pack, opts.mesh), g = new THREE.BufferGeometry();
  for (const k in D.attrs) {
    const a = D.attrs[k], norm = (NORMALIZED.has(k) || D.normalized[k] || opts.normalize?.includes(k)) && !(a instanceof Float32Array);
    g.setAttribute(ATTRIBUTES[k] || k, new THREE.BufferAttribute(a, D.size[k], norm));
  }
  g.setIndex(new THREE.BufferAttribute(D.n < 65536 ? Uint16Array.from(D.index) : D.index, 1));
  if (!D.attrs.nrm) g.computeVertexNormals();
  if (opts.morphs !== false) for (const name in D.morphs) {
    const m = D.morphs[name]; g.morphTargetsRelative = true;
    for (const [ch, to] of [['pos', 'position'], ['nrm', 'normal']]) {
      if (!m[ch]) continue;
      const at = new THREE.BufferAttribute(m[ch], 3); at.name = name; (g.morphAttributes[to] ||= []).push(at);
    }
  }
  if (D.bounds) {
    const b = D.bounds; g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])).expandByScalar(1e-3);
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  } else { g.computeBoundingBox(); g.computeBoundingSphere(); }
  g.userData = { groups: D.groups.map(({ material, params }) => ({ material, params })), lods: D.lods, lodGroups: D.lodGroups, lodErr: D.lodErr, sockets: D.sockets, meta: D.meta, lod: 0 };
  return applyLod(g, opts.lod || 0);
}

// Switch the level a geometry draws.
export const setLod = applyLod;
export const lodCount = g => g.userData.lods?.length || 1;

// A second geometry that shares vertex and index buffers but draws another level.
export function lodGeometry(g, level) {
  const o = new THREE.BufferGeometry();
  for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
  o.setIndex(g.index); o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = g.morphTargetsRelative;
  o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; o.userData = { ...g.userData };
  return applyLod(o, level);
}

// Build a THREE.LOD. `make(geometry)` returns the Object3D for one level; distances in metres.
export function makeLOD(g, make, distances) {
  const lod = new THREE.LOD(), r = g.boundingSphere?.radius || 1;
  for (let i = 0; i < lodCount(g); i++) lod.addLevel(make(i ? lodGeometry(g, i) : g, i), distances?.[i] ?? (i ? r * 6 * 2.2 ** (i - 1) : 0));
  return lod;
}
