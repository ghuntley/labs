// Reading the cast's packed meshes and textures (written by tests/the-dark-forest/people/build).
import * as THREE from '../../gfx/three.js';
import { pack, image, forget, cfg } from '../../gfx/assets.js';

// Undoes the delta coding of geo.py's Pack.
export function unzip(pk) {
  for (const k in pk.z || {}) {
    const a = pk.v[k], d = pk.z[k], isz = a.BYTES_PER_ELEMENT, n = a.length / d;
    const src = new Uint8Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));
    const U = isz === 1 ? Uint8Array : isz === 2 ? Uint16Array : Uint32Array, out = new U(a.buffer, a.byteOffset, a.length), mask = isz === 1 ? 255 : isz === 2 ? 65535 : 0xffffffff;
    for (let c = 0; c < d; c++) {
      let acc = 0;
      for (let i = 0; i < n; i++) {
        let z = 0;
        for (let b = 0; b < isz; b++) z |= src[(b * d + c) * n + i] << (8 * b);
        acc = (acc + ((z >>> 1) ^ -(z & 1))) & mask;
        out[i * d + c] = acc;
      }
    }
  }
  pk.z = null;
  return pk;
}
export const load = async name => unzip(await pack(`cast/${name}`));
export const f32 = (a, s) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; };

export function normals(P, T, N = new Float32Array(P.length)) {
  N.fill(0);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[b], vy = P[c + 1] - P[b + 1], vz = P[c + 2] - P[b + 2];
    const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  return unit(N);
}
// Degenerate normals become +Y, so that no shader normalises zero.
export function unit(N) {
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]);
    if (l > 1e-16 && l < Infinity) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else { N[i] = 0; N[i + 1] = 1; N[i + 2] = 0; }
  }
  return N;
}
export function expand(src, A, k, out = new A.constructor(src.length * k), o = 0) {
  for (let i = 0; i < src.length; i++) { const s = src[i] * k, d = (o + i) * k; for (let c = 0; c < k; c++) out[d + c] = A[s + c]; }
  return out;
}
const morph = (v, k, s) => ({ idx: v[k + '.i'], d: f32(v[k + '.d'], s) });

let KIT = null;
export function kit() { return KIT ||= load('kit/kit.bin').then(decodeKit).catch(e => { KIT = null; throw e; }); }

export function decodeKit(pk) {
  const v = pk.v;
  const part = (n, count) => {
    const src = v[n + 'src'], lods = [0, 1, 2].map(i => v[`${n}t${i}`]);
    return { src, uv: f32(v[n + 'uv'], 1 / 65535), lods, wl: lods.map(t => Uint16Array.from(t, i => src[i])), j: v[n + 'j'], w: v[n + 'w'], att: v[n + 'att'], n: count };
  };
  const K = { ...pk, v: null, bi: Object.fromEntries(pk.bones.map((b, i) => [b, i])),
    fpos: f32(v.fpos, pk.ps), blend: f32(v.blend, 1 / 255), bverts: v.bverts, nfix: f32(v.nfix, 1 / 150),
    head: part('h', pk.face.nskin), mouth: part('m', pk.face.nmouth), body: part('b', pk.nbody),
    lash: { uv: f32(v.luv, 1 / 65535), tri: v.lt, kind: v.lkind }, cage: v.cage, hcage: v.hcage, nzone: v.nzone, morphs: {}, forms: {} };
  for (const k in pk.morphs) { const [s, top, bot, jaw] = pk.morphs[k]; K.morphs[k] = { ...morph(v, 'x.' + k, s), top, bot, jaw }; }
  let ref = null;
  for (const [name, f] of Object.entries(pk.forms)) {
    const pos = f32(v['f.' + name], pk.qs);
    if (!ref) ref = pos; else for (let i = 0; i < pos.length; i++) pos[i] += ref[i];
    K.forms[name] = { ...f, name, pos, neck: f32(v['n.' + name], pk.qs) };
  }
  K.faceTris = K.head.wl.map((t, l) => Uint16Array.from([...t, ...K.mouth.wl[l]]));
  // teeth take light as one curved row
  const F = K.face, A = K.arch = new Float32Array(F.nmouth * 4);
  for (let i = 0; i < F.nmouth; i++) {
    const o = (F.nskin + i) * 3, x = K.fpos[o] * 0.7, z = Math.max(K.fpos[o + 2] - 0.085, 0) + 0.02, l = Math.hypot(x, z);
    A.set([x / l, 0.1, z / l, 0.7], i * 4);
  }
  for (let i = 0; i < K.mouth.src.length; i++) if (K.mouth.uv[i * 2 + 1] < 0.25) A[(K.mouth.src[i] - F.nskin) * 4 + 3] = 0.4;
  return K;
}

export function decodeHead(pk, K) {
  return pk.head ? { ...pk.head, d: f32(pk.v.hd, K.hs), blink: morph(pk.v, 'blink', pk.head.blink) } : null;
}

export function faceNormals(K, P, N, l = 0) {
  normals(P, K.faceTris[l], N);
  const f = K.nfix;
  if (l === 0) for (let i = 0; i < f.length; i += 3) {
    const x = N[i] + f[i], y = N[i + 1] + f[i + 1], z = N[i + 2] + f[i + 2], n = Math.sqrt(x * x + y * y + z * z) || 1;
    N[i] = x / n; N[i + 1] = y / n; N[i + 2] = z / n;
  }
  const A = K.arch;
  for (let i = 0, j = K.face.nskin * 3; i < A.length; i += 4, j += 3) {
    const w = A[i + 3], x = N[j] + (A[i] - N[j]) * w, y = N[j + 1] + (A[i + 1] - N[j + 1]) * w, z = N[j + 2] + (A[i + 2] - N[j + 2]) * w, n = Math.sqrt(x * x + y * y + z * z) || 1;
    N[j] = x / n; N[j + 1] = y / n; N[j + 2] = z / n;
  }
  return N;
}

// Face vertices of a head seated on a form, in that form's bind space.
export function facePositions(K, form, head) {
  const n = K.face.n, P = new Float32Array(n * 3), s = form.s, o = form.off;
  for (let i = 0; i < n * 3; i += 3) for (let c = 0; c < 3; c++) P[i + c] = (K.fpos[i + c] + head.d[i + c]) * s + o[c];
  for (let k = 0; k < K.bverts.length; k++) {
    const i = K.bverts[k], w = K.blend[i];
    for (let c = 0; c < 3; c++) P[i * 3 + c] = form.neck[k * 3 + c] + (P[i * 3 + c] - form.neck[k * 3 + c]) * w;
  }
  return P;
}

const lodList = (v, p) => { const L = []; for (let i = 0; i < 3; i++) L.push(v[p + i] || L[i - 1]); return L; };

export function decodeWear(pk, name) {
  const v = pk.v, src = new Uint16Array(pk.n + v.dup.length);
  for (let i = 0; i < pk.n; i++) src[i] = i;
  src.set(v.dup, pk.n);
  const lods = lodList(v, 't');
  return { ...pk, v: null, name, pos: f32(v.pos, pk.qs), src, uv: f32(v.uv, 1 / 65532), lods, wl: lods.map(t => t.map(i => src[i])), slot: v.slot, j: v.j, w: v.w, att: v.att, hide: v.hide, nhide: v.nhide };
}

// Hair cards are stored as centre lines and spread into ribbons here.
export function decodeHair(pk, name, tiles) {
  const v = pk.v, hdr = v.cards || new Uint8Array(0), nc = hdr.length / 8;
  const cp = nc ? f32(v.cp, pk.hq) : null, cn = v.cn;
  const sp = v.sp ? f32(v.sp, pk.hq) : new Float32Array(0), ns = sp.length / 3, st = ns ? lodList(v, 'st') : [[], [], []];
  let nv = ns, nt = st[0].length;
  for (let c = 0; c < nc; c++) { const K = hdr[c * 8], C = hdr[c * 8 + 2]; nv += K * C; nt += (K - 1) * (C - 1) * 6; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), att = new Uint8Array(nv * 4);
  const root = new Uint32Array(nv), idx = new Uint32Array(nt);
  pos.set(sp); idx.set(st[0]);
  for (let i = 0; i < ns; i++) {
    uv[i * 2] = v.suv[i * 2] / 65532; uv[i * 2 + 1] = v.suv[i * 2 + 1] / 65532;
    for (let a = 0; a < 3; a++) { tan[i * 3 + a] = v.stn[i * 6 + a] / 120; nor[i * 3 + a] = v.stn[i * 6 + 3 + a] / 120; }
    att.set([v.sa[i * 2], 128, 0, v.sa[i * 2 + 1]], i * 4); root[i] = i;
  }
  const spans = []; let o = ns, io = st[0].length, p0 = 0;
  for (let c = 0; c < nc; c++) {
    const h = c * 8, K = hdr[h], T = tiles[hdr[h + 1]], C = hdr[h + 2], rnd = hdr[h + 4], bend = hdr[h + 5] / 255, a0 = hdr[h + 6] / 255, fade = hdr[h + 7] / 255, start = io;
    for (let k = 0; k < K; k++) {
      const i = p0 + k, a = (p0 + Math.max(0, k - 1)) * 3, b = (p0 + Math.min(K - 1, k + 1)) * 3;
      let tx = cp[b] - cp[a], ty = cp[b + 1] - cp[a + 1], tz = cp[b + 2] - cp[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const nx = (cn[i * 4] - 64) / 60, ny = (cn[i * 4 + 1] - 64) / 60, nz = (cn[i * 4 + 2] - 64) / 60, w = cn[i * 4 + 3] * 0.0004;
      let sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx; l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const bx = sy * tz - sz * ty, by = sz * tx - sx * tz, bz = sx * ty - sy * tx;
      const s = k / (K - 1), al = a0 + (1 - a0) * s, alpha = 1 - fade * Math.max(0, 1 - s / 0.2);
      for (let j = 0; j < C; j++) {
        const u = j / (C - 1), q = u - 0.5, d = q * q * 4 * bend * w, e = o + k * C + j;
        pos[e * 3] = cp[i * 3] + sx * q * w - bx * d; pos[e * 3 + 1] = cp[i * 3 + 1] + sy * q * w - by * d; pos[e * 3 + 2] = cp[i * 3 + 2] + sz * q * w - bz * d;
        tan[e * 3] = tx; tan[e * 3 + 1] = ty; tan[e * 3 + 2] = tz; nor[e * 3] = nx; nor[e * 3 + 1] = ny; nor[e * 3 + 2] = nz;
        uv[e * 2] = T[0] + u * (T[2] - T[0]); uv[e * 2 + 1] = T[3] - s * (T[3] - T[1]);
        att[e * 4] = al * 255; att[e * 4 + 1] = rnd; att[e * 4 + 2] = 255; att[e * 4 + 3] = alpha * 255; root[e] = o;
      }
    }
    for (let k = 0; k < K - 1; k++) for (let j = 0; j < C - 1; j++) { const e = o + k * C + j; idx.set([e, e + 1, e + C + 1, e, e + C + 1, e + C], io); io += 6; }
    spans.push([start, io, pk.solid ? (hdr[h + 3] ? 0.2 + ((c * 0.6180339887) % 1) * 0.8 + hdr[h + 3] * 0.12 : 0) : ((c * 0.6180339887) % 1) + hdr[h + 3] * 0.15]);
    o += K * C; p0 += K;
  }
  const sorted = spans.map(s => s[2]).sort((a, b) => a - b);
  const lod = (keep, l) => {
    const lim = sorted[Math.floor(sorted.length * keep)] ?? 9, kept = spans.filter(s => s[2] < lim), S = st[l];
    const out = new Uint32Array(S.length + kept.reduce((n, s) => n + s[1] - s[0], 0)); out.set(S); let q = S.length;
    for (const s of kept) { out.set(idx.subarray(s[0], s[1]), q); q += s[1] - s[0]; }
    return out;
  };
  const keep = pk.keep || (pk.solid ? [0.55, 0.3] : ns ? [0.4, 0.1] : [0.55, 0.3]);
  return { ...pk, v: null, name, n: nv, pos, nor, tan, uv, att, root, lods: [idx, lod(keep[0], 1), lod(keep[1], 2)] };
}

// ------------------------------------------------------------------ binding to nearby points
export class Grid {
  constructor(P, cell = 0.04) {
    this.P = P; this.cell = cell; const n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n * 3; i++) { const a = i % 3; if (P[i] < lo[a]) lo[a] = P[i]; if (P[i] > hi[a]) hi[a] = P[i]; }
    this.o = lo; this.d = lo.map((l, a) => Math.floor((hi[a] - l) / cell) + 1);
    const [nx, ny, nz] = this.d, cnt = new Int32Array(nx * ny * nz + 1), id = new Int32Array(n);
    for (let i = 0; i < n; i++) { id[i] = (this.c(P[i * 3 + 2], 2) * ny + this.c(P[i * 3 + 1], 1)) * nx + this.c(P[i * 3], 0); cnt[id[i] + 1]++; }
    for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
    this.start = cnt; this.items = new Int32Array(n); const fill = cnt.slice();
    for (let i = 0; i < n; i++) this.items[fill[id[i]]++] = i;
    this.bi = new Int32Array(8); this.bd = new Float32Array(8);
  }
  c(v, a) { const i = Math.floor((v - this.o[a]) / this.cell); return i < 0 ? 0 : i >= this.d[a] ? this.d[a] - 1 : i; }
  knn(x, y, z, k) {
    const { bi, bd, P, items, start, cell, o } = this, [nx, ny, nz] = this.d, cx = this.c(x, 0), cy = this.c(y, 1), cz = this.c(z, 2);
    let found = 0; bd.fill(1e9);
    const out = Math.max(0, o[0] - x, x - o[0] - nx * cell, o[1] - y, y - o[1] - ny * cell, o[2] - z, z - o[2] - nz * cell);
    for (let r = 0; r < 80; r++) {
      for (let k3 = cz - r; k3 <= cz + r; k3++) { if (k3 < 0 || k3 >= nz) continue;
        for (let j = cy - r; j <= cy + r; j++) { if (j < 0 || j >= ny) continue;
          const edge = Math.abs(k3 - cz) === r || Math.abs(j - cy) === r;
          for (let i = cx - r; i <= cx + r; i += edge || r === 0 ? 1 : 2 * r) { if (i < 0 || i >= nx) continue;
            const c = (k3 * ny + j) * nx + i;
            for (let q = start[c]; q < start[c + 1]; q++) {
              const v = items[q], dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
              if (d >= bd[k - 1]) continue;
              let m = k - 1; while (m > 0 && bd[m - 1] > d) { bd[m] = bd[m - 1]; bi[m] = bi[m - 1]; m--; }
              bd[m] = d; bi[m] = v; found++;
            } } } }
      const lim = r * cell + out;
      if (found >= k && bd[k - 1] <= lim * lim) break;
      if (r > nx + ny + nz) break;
    }
    for (let i = 0; i < k; i++) { if (bd[i] >= 1e9) { bi[i] = bi[0]; bd[i] = bd[0]; } bd[i] = Math.sqrt(bd[i]); }
    return this;
  }
}
export function bindTo(grid, P, soft = 0.01, spread = 0.5) {
  const n = P.length / 3, bi = new Uint16Array(n * 4), bw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const { bi: I, bd: D } = grid.knn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 4), s = soft + D[0] * spread; let t = 0;
    for (let j = 0; j < 4; j++) { bi[i * 4 + j] = I[j]; t += bw[i * 4 + j] = 1 / ((D[j] + s) ** 2); }
    for (let j = 0; j < 4; j++) bw[i * 4 + j] /= t;
  }
  return { bi, bw };
}
export function nearest(grid, P) { const o = new Uint16Array(P.length / 3); for (let i = 0; i < o.length; i++) o[i] = grid.knn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 1).bi[0]; return o; }

// ------------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function pixels(im, w, h, sy = 0, sh = im.height) {
  const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, sy, im.width, sh, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
export function arrayTex(data, n, layers, repeat) {
  const t = new THREE.DataArrayTexture(data, n, n, layers);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = cfg.aniso; t.needsUpdate = true;
  return t;
}
// A vertical strip of square tiles.
export async function strip(name, n) {
  const im = await image(`cast/${name}`), s = im.width, L = Math.round(im.height / s), data = new Uint8Array(n * n * 4 * L);
  for (let i = 0; i < L; i++) data.set(pixels(im, n, n, i * s, s), i * n * n * 4);
  return arrayTex(data, n, L, true);
}
export { forget };
