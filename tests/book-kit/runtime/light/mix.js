// Moves baked light at runtime: crossfades between variants, live light groups and flicker.
// Works on the data both shading paths read, so it behaves the same on every backend.
import { LOG } from './format.js';
import { dataTex, equirect, half } from './textures.js';
import { Volume } from './volume.js';
import { TUNING } from './tuning.js';
import { smooth, clamp } from '../core/util.js';

const lerp = (a, b, t) => a + (b - a) * t;
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ------------------------------------------------------------------ lightmap texels
export function lut(b) {
  const o = new Float32Array(256), s = b.scale ?? 1;
  for (let i = 0; i < 256; i++) { const c = i / 255; o[i] = b.encoding === 'sqrt' ? c * c * s : b.encoding === 'linear' ? c * s : LOG[i] * s; }
  return o;
}
export function decodeMap(b) {
  const d = b.map.image.data, n = d.length / 4, L = lut(b), o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { o[i * 3] = L[d[i * 4]]; o[i * 3 + 1] = L[d[i * 4 + 1]]; o[i * 3 + 2] = L[d[i * 4 + 2]]; }
  return o;
}
function top(a) { let m = 1e-4; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }

const QN = 8191, Q = Uint8Array.from({ length: QN + 1 }, (_, i) => Math.round(Math.sqrt(i / QN) * 255));
const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
// a + (b - a) * t written into a sqrt-encoded RGBA8 image, for texels [i0, i1).
function encodeMix(a, b, t, out, scale, i0 = 0, i1 = out.length / 4) {
  const s = QN / scale, kb = s * t, ka = s - kb;
  for (let i = i0, j = i0 * 3, q = i0 * 4; i < i1; i++, j += 3, q += 4) {
    let v = (a[j] * ka + b[j] * kb) | 0; out[q] = Q[v > QN ? QN : v];
    v = (a[j + 1] * ka + b[j + 1] * kb) | 0; out[q + 1] = Q[v > QN ? QN : v];
    v = (a[j + 2] * ka + b[j + 2] * kb) | 0; out[q + 2] = Q[v > QN ? QN : v];
  }
}
const encode = (E, out, scale) => encodeMix(E, E, 0, out, scale);

function resample(src, w, h, W, H, c) {
  if (w === W && h === H) return src;
  const o = new src.constructor(W * H * c);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (Math.min(h - 1, (y * h / H) | 0) * w + Math.min(w - 1, (x * w / W) | 0)) * c, j = (y * W + x) * c;
    for (let k = 0; k < c; k++) o[j + k] = src[i + k];
  }
  return o;
}

// World position under each texel of a coarse copy of the lightmap, for applying group gains.
// parts: [{ pos, uv, index, matrix? }] with lightmap UVs.
export function texelPositions(parts, size = TUNING.groupGridPx) {
  const P = new Float32Array(size * size * 3), hit = new Uint8Array(size * size);
  for (const { pos, uv, index, matrix } of parts) {
    const n = index ? index.length : pos.length / 3, e = matrix?.elements;
    const W = i => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; return e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z]; };
    for (let t = 0; t + 2 < n; t += 3) {
      const a = index ? index[t] : t, b = index ? index[t + 1] : t + 1, c = index ? index[t + 2] : t + 2;
      if (uv[a * 2] < 0) continue;
      const ax = uv[a * 2] * size, ay = uv[a * 2 + 1] * size, bx = uv[b * 2] * size, by = uv[b * 2 + 1] * size, cx = uv[c * 2] * size, cy = uv[c * 2 + 1] * size;
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(size - 1, Math.floor(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(size - 1, Math.floor(Math.max(ay, by, cy)));
      const A = W(a), B = W(b), C = W(c);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let u = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / den, v = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / den, w = 1 - u - v;
        const inside = u >= 0 && v >= 0 && w >= 0, i = y * size + x;
        if (hit[i] === 2 || (!inside && (hit[i] || Math.min(u, v, w) < -0.5))) continue;
        u = clamp(u); v = clamp(v); w = clamp(w); const s = u + v + w || 1;
        for (let k = 0; k < 3; k++) P[i * 3 + k] = (A[k] * u + B[k] * v + C[k] * w) / s;
        hit[i] = inside ? 2 : 1;
      }
    }
  }
  // spread into the gutters
  for (let pass = 0; pass < 6; pass++) {
    const was = hit.slice();
    for (let i = 0; i < size * size; i++) {
      if (was[i]) continue;
      const j = [i - 1, i + 1, i - size, i + size].find(q => q >= 0 && q < was.length && was[q]);
      if (j !== undefined) { P.copyWithin(i * 3, j * 3, j * 3 + 3); hit[i] = 1; }
    }
  }
  return { P, hit, size };
}

// Reads group gains at many places, looking the grid up once.
function gainReader(field) {
  if (field.volumes.length !== 1) return (x, y, z) => field.groupGain(x, y, z);
  const V = field.volumes[0]; if (!V.shares) return () => 1;
  const g = field.gainGrid(V);
  return (x, y, z) => V.at(g, x, y, z);
}
function applyGains(field, G, E, w, h) {
  if (!G || !field.grouped) return null;
  const S = G.size, g = new Float32Array(S * S).fill(1), o = new Float32Array(E.length), at = gainReader(field);
  for (let i = 0; i < S * S; i++) if (G.hit[i]) g[i] = at(G.P[i * 3], G.P[i * 3 + 1], G.P[i * 3 + 2]);
  const col = Int32Array.from({ length: w }, (_, x) => (x * S / w) | 0);
  for (let y = 0, i = 0; y < h; y++) {
    const r = ((y * S / h) | 0) * S;
    for (let x = 0; x < w; x++, i += 3) { const k = g[r + col[x]]; o[i] = E[i] * k; o[i + 1] = E[i + 1] * k; o[i + 2] = E[i + 2] * k; }
  }
  return o;
}

// ------------------------------------------------------------------ volumes
const sameGrid = (a, b) => a.n === b.n && a.dims.every((d, i) => d === b.dims[i]) && a.min.every((m, i) => Math.abs(m - b.min[i]) < 1e-3);
function mixInto(out, a, b, t) { for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }

function volumeMixer(A, B, from, to) {
  const src = A.field.shOf(from), dst = B.field.shOf(to);
  let s = src, si = from.ind, sd = from.dir, sky = from.sky, sun = A.hasSun ? from.sun : new Float32Array(from.n).fill(1);
  const dsun = B.hasSun ? to.sun : new Float32Array(to.n).fill(1);
  if (!sameGrid(from, to)) {
    // different grids: read the old volume at the new probes
    const n = to.n, [nx, ny] = to.dims, tmp = new Float32Array(12);
    s = new Float32Array(n * 12); si = new Float32Array(n * 12); sd = new Float32Array(n * 12); sky = new Float32Array(n); sun = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      from.locate(to.min[0] + (i % nx) * to.step[0], to.min[1] + (((i / nx) | 0) % ny) * to.step[1], to.min[2] + ((i / (nx * ny)) | 0) * to.step[2]);
      s.set(from.gather(src, tmp), i * 12); si.set(from.gather(from.ind, tmp), i * 12); sd.set(from.gather(from.dir, tmp), i * 12);
      sky[i] = from.scalar(from.sky); sun[i] = A.hasSun ? from.scalar(from.sun) : 1;
    }
  }
  const V = new Volume({ ...to, sh: new Float32Array(dst.length), ind: new Float32Array(dst.length), dir: new Float32Array(dst.length), sky: new Float32Array(to.n), sun: new Float32Array(to.n), hasDir: true, shares: null, mutable: true, _lin: null, _linI: null });
  V.step_ = (t, split) => { mixInto(V.sh, s, dst, t); if (split) { mixInto(V.ind, si, to.ind, t); mixInto(V.dir, sd, to.dir, t); } mixInto(V.sky, sky, to.sky, t); mixInto(V.sun, sun, dsun, t); return V; };
  return V;
}

// A panorama texture that blends a into b in place, a band of rows at a time.
export function panoMixer(a, b) {
  const ref = b || a, w = ref.width, h = ref.height;
  const get = p => p ? resample(p.rgb, p.width, p.height, w, h, 3) : new Float32Array(w * h * 3);
  const A = get(a), B = get(b), tex = equirect(null, w, h), d = tex.image.data;
  const write = (t, u0 = 0, u1 = 1) => {
    const y1 = u1 >= 1 ? h : Math.floor(h * u1);
    for (let y = Math.floor(h * u0); y < y1; y++) for (let x = 0, s = y * w * 3, o = (h - 1 - y) * w * 4; x < w; x++, s += 3, o += 4) {
      d[o] = half(A[s] + (B[s] - A[s]) * t); d[o + 1] = half(A[s + 1] + (B[s + 1] - A[s + 1]) * t); d[o + 2] = half(A[s + 2] + (B[s + 2] - A[s + 2]) * t);
    }
    if (u1 >= 1) tex.needsUpdate = true;
  };
  write(0);
  return { tex, write, texels: w * h };
}
// A smaller copy of a panorama, for steps where a backend has to reconvert it.
export function shrinkPano(p, max) {
  if (!p || p.width <= max) return p;
  const f = Math.ceil(p.width / max), w = Math.floor(p.width / f), h = Math.floor(p.height / f), o = new Float32Array(w * h * 3), k = 1 / (f * f);
  for (let y = 0; y < h * f; y++) for (let x = 0; x < w * f; x++) {
    const s = (y * p.width + x) * 3, q = (((y / f) | 0) * w + ((x / f) | 0)) * 3;
    o[q] += p.rgb[s] * k; o[q + 1] += p.rgb[s + 1] * k; o[q + 2] += p.rgb[s + 2] * k;
  }
  return { width: w, height: h, rgb: o };
}

export function mixPano(a, b, t, out) {
  if (!a || !b) { const p = a || b; if (!p) return null; const k = a ? 1 - t : t; out ||= { width: p.width, height: p.height, rgb: new Float32Array(p.rgb.length) }; for (let i = 0; i < p.rgb.length; i++) out.rgb[i] = p.rgb[i] * k; return out; }
  const src = resample(a.rgb, a.width, a.height, b.width, b.height, 3);
  out ||= { width: b.width, height: b.height, rgb: new Float32Array(b.rgb.length) };
  mixInto(out.rgb, src, b.rgb, t);
  return out;
}

// ------------------------------------------------------------------ the surface light currently shown
/**
 * Holds what surfaces display for one set. `host` supplies:
 *   grid()            -> texelPositions() or null
 *   vertices()        -> [{ light: BufferAttribute, dir: BufferAttribute, v0, at, count, pos(i, out) }]
 *   show(bake)        bind a lightmap descriptor (or null)
 *   showVolume(V, i, hasSun)
 *   volumeIndex()     which volume is installed
 */
export class Mixer {
  constructor(host) { this.host = host; this.L = null; this.fade = null; this.work = null; this.shown = null; }

  // A scratch lightmap that can be rewritten every few frames.
  scratch(ref, other, scale) {
    const w = ref.map.image.width, h = ref.map.image.height, dm = ref.dirMap || other?.dirMap;
    const hasSun = !!(ref.hasSun || other?.hasSun), directional = ref.directional !== false && !!dm;
    let W = this.work;
    const H = this.host.stable?.();
    if (H && H.encoding === 'sqrt' && H.hasSun === hasSun && H.map.image.width === w && H.map.image.height === h && !!H.dirMap === !!dm) {
      this.drop(); H.scale = scale;
      return (this.work = { w, h, bake: H, shared: true });
    }
    if (!W || W.shared || W.w !== w || W.h !== h || W.bake.hasSun !== hasSun || !!W.bake.dirMap !== !!dm) {
      this.drop();
      const map = dataTex({ w, h, data: new Uint8Array(w * h * 4).fill(255) });
      const dirMap = dm ? dataTex({ w: dm.image.width, h: dm.image.height, data: new Uint8Array(dm.image.width * dm.image.height * 4).fill(128) }) : null;
      W = this.work = { w, h, bake: { map, dirMap, encoding: 'sqrt', scale, channel: ref.channel ?? 1, vertex: false, hasSun, ao: ref.ao ?? 0.5, directional, bytes: 0 } };
    }
    W.bake.scale = scale;
    return W;
  }
  drop() { if (this.work && !this.work.shared) { this.work.bake.map.dispose(); this.work.bake.dirMap?.dispose(); } this.work = null; }
  show(b) { this.shown = b; this.host.show(b); }

  // Decodes a variant ahead of a fade.
  prepare(L) { const b = L.maps[0]; if (b) { b.linear ||= decodeMap(b); b.top ||= top(b.linear); } }
  // Linear light of a variant with its live groups applied.
  linear(L) {
    const b = L.maps[0]; if (!b) return null;
    const E = b.linear ||= decodeMap(b), w = b.map.image.width, h = b.map.image.height;
    return (L.field.grouped && applyGains(L.field, this.host.grid(), E, w, h)) || E;
  }
  vertexGains(L, part) {
    if (!L.field.grouped) return null;
    const k = new Float32Array(part.count), p = [0, 0, 0], at = gainReader(L.field);
    // neighbouring vertices usually share a cell of the volume
    let cx = NaN, cy = NaN, cz = NaN, v = 1;
    for (let i = 0; i < part.count; i++) {
      part.pos(i, p);
      const x = Math.round(p[0] * 8), y = Math.round(p[1] * 8), z = Math.round(p[2] * 8);
      if (x !== cx || y !== cy || z !== cz) { cx = x; cy = y; cz = z; v = at(x / 8, y / 8, z / 8); }
      k[i] = v;
    }
    return k;
  }
  writeVertices(L, from = null, t = 1, u0 = 0, u1 = 1) {
    const vl = L.vlight; if (!vl) return;
    for (const part of this.host.vertices()) {
      const a = part.light.array, d = part.dir.array, o = part.at || 0;
      const k = from ? part.k : this.vertexGains(L, part);
      const i1 = u1 >= 1 ? part.count : Math.floor(part.count * u1);
      const i0 = Math.floor(part.count * u0), VL = vl.light, VD = vl.dir, v0 = part.v0;
      if (from) {
        const A = part.a0, D = part.d0, fixed = vl.hasSun ? -1 : 1;
        for (let i = i0, s = (v0 + i0) * 4, q = (o + i0) * 4, j = i0 * 4; i < i1; i++, s += 4, q += 4, j += 4) {
          const g = k ? k[i] : 1;
          a[q] = A[j] + (VL[s] * g - A[j]) * t; a[q + 1] = A[j + 1] + (VL[s + 1] * g - A[j + 1]) * t; a[q + 2] = A[j + 2] + (VL[s + 2] * g - A[j + 2]) * t;
          a[q + 3] = A[j + 3] + ((fixed < 0 ? VL[s + 3] : 1) - A[j + 3]) * t;
        }
        for (let m = i0 * 3, r = (v0 + i0) * 3, u = (o + i0) * 3; m < i1 * 3; m++, r++, u++) d[u] = D[m] + (VD[r] - D[m]) * t;
      } else {
        for (let i = i0, s = (v0 + i0) * 4, q = (o + i0) * 4; i < i1; i++, s += 4, q += 4) {
          const g = k ? k[i] : 1;
          a[q] = VL[s] * g; a[q + 1] = VL[s + 1] * g; a[q + 2] = VL[s + 2] * g; a[q + 3] = VL[s + 3];
        }
        d.set(VD.subarray((v0 + i0) * 3, (v0 + i1) * 3), (o + i0) * 3);
      }
      if (u1 >= 1) part.light.needsUpdate = part.dir.needsUpdate = true;
    }
  }

  // Show one variant as it stands, with its group gains.
  settle(L) {
    this.L = L; this.now = null;
    const b = L.maps[0] || null;
    if (b && L.field.grouped && this.host.grid()) {
      const E = this.linear(L), W = this.scratch(b, null, Math.max(top(E), 1e-3));
      encode(E, W.bake.map.image.data, W.bake.scale); W.bake.map.needsUpdate = true;
      if (W.bake.dirMap && b.dirMap) { W.bake.dirMap.image.data.set(b.dirMap.image.data); W.bake.dirMap.needsUpdate = true; }
      this.now = E; this.show(W.bake);
    } else { this.show(b); this.drop(); }
    this.writeVertices(L);
    this.volume();
  }
  volume() {
    if (this.fade) { this.stepVolume(this.fade.t); return; }
    const i = this.host.volumeIndex(), V = this.L.field.volumes[i]; if (!V) return;
    const F = this.L.field;
    if (!F.grouped || !V.shares) { this.host.showVolume(V, i, this.L.hasSun); return; }
    const M = V.mod ||= new Volume({ ...V, sh: new Float32Array(V.sh.length), ind: new Float32Array(V.sh.length), dir: new Float32Array(V.sh.length), shares: null, mod: null, mutable: true, _lin: null, _linI: null });
    F.shOf(V, V.sh, M.sh); F.shOf(V, V.ind, M.ind); F.shOf(V, V.dir, M.dir);
    this.host.showVolume(M, i, this.L.hasSun);
  }
  stepVolume(t) {
    const f = this.fade, i = this.host.volumeIndex(), to = f.to.field.volumes[i]; if (!to) return;
    const from = f.from.field.volumes[Math.min(i, f.from.field.volumes.length - 1)];
    if (!from) { this.host.showVolume(to, i, f.to.hasSun); return; }
    const M = f.vols[i] ||= volumeMixer(f.from, f.to, from, to);
    this.host.showVolume(M.step_(t, this.host.split), i, f.from.hasSun || f.to.hasSun);
  }

  // Begin moving from what is shown to `L` over `seconds`. `extra(t)` runs on every step; resolves when done.
  // `pano` is an optional panoMixer that follows along.
  start(from, to, seconds, extra, pano = null) {
    const A = from.maps[0], B = to.maps[0];
    const f = this.fade = { from, to, time: 0, dur: seconds, t: 0, acc: 1, vols: [], extra, pano };
    f.done = new Promise(r => { f.resolve = r; });
    if (A && B) {
      const w = B.map.image.width, h = B.map.image.height;
      f.a = resample(this.now || this.linear(from), A.map.image.width, A.map.image.height, w, h, 3);
      f.b = this.linear(to); f.e = true;
      const scale = Math.max(this.now ? top(f.a) : (A.top ||= top(f.a)), to.field.grouped ? top(f.b) : (B.top ||= top(f.b)));
      const da = A.dirMap, db = B.dirMap, keepA = da && da.image.data.slice();
      const W = this.scratch(B, A, scale);
      if (W.bake.dirMap) {
        const { width: dw, height: dh } = W.bake.dirMap.image, get = (m, d, sun) => {
          const o = d ? Uint8Array.from(resample(d, m.image.width, m.image.height, dw, dh, 4)) : new Uint8Array(dw * dh * 4).fill(128);
          if (!sun) for (let i = 3; i < o.length; i += 4) o[i] = 255;
          return o;
        };
        f.da = get(da, keepA, A.hasSun); f.db = get(db, db?.image.data, B.hasSun);
        f.da32 = new Uint32Array(f.da.buffer, f.da.byteOffset, f.da.length >> 2); f.db32 = new Uint32Array(f.db.buffer, f.db.byteOffset, f.db.length >> 2);
      }
    }
    if (to.vlight) for (const part of this.host.vertices()) {
      const o = part.at || 0;
      part.a0 = part.light.array.slice(o * 4, (o + part.count) * 4); part.d0 = part.dir.array.slice(o * 3, (o + part.count) * 3);
      if (!from.vlight?.hasSun) for (let i = 3; i < part.a0.length; i += 4) part.a0[i] = 1;
      part.k = this.vertexGains(to, part);
    }
    to.field.mix = { from: from.field, t: 0 };
    this.L = to;
    const work = (f.e ? f.a.length / 3 : 0) + (to.vlight?.n || 0) * 2 + (pano ? pano.texels * 0.5 : 0);
    Object.assign(f, { slice: 0, n: 0, dirNow: true, cost: Math.max(1, Math.min(10, Math.ceil(work / TUNING.fadeWorkPerFrame))) });
    f.pano = null; this.apply(0); f.pano = pano;
    if (f.e) this.show(this.work.bake); else this.show(B || null);
    return f.done;
  }
  // Rewrites the share [u0, u1) of the surfaces. Textures are uploaded when the last share is done.
  apply(t, u0 = 0, u1 = 1) {
    const f = this.fade, last = u1 >= 1; f.t = t;
    if (f.e) {
      const W = this.work, n = W.w * W.h, cut = (u, m) => u >= 1 ? m : Math.floor(m * u);
      encodeMix(f.a, f.b, t, W.bake.map.image.data, W.bake.scale, cut(u0, n), cut(u1, n));
      if (last) W.bake.map.needsUpdate = true;
      if (f.da && f.dirNow) {
        const o = W.bake.dirMap.image.data, A = f.da, B = f.db, k = (t * 256) | 0, j = 256 - k, e = cut(u1, o.length >> 2), s0 = cut(u0, o.length >> 2);
        if (little && f.da32) {
          // two channels at a time
          const O = new Uint32Array(o.buffer, o.byteOffset, o.length >> 2), P = f.da32, R = f.db32;
          for (let i = s0; i < e; i++) {
            const x = P[i], y = R[i];
            const lo = ((((x & 0xff00ff) * j + (y & 0xff00ff) * k) >>> 8) & 0xff00ff), hi = ((((x >>> 8) & 0xff00ff) * j + ((y >>> 8) & 0xff00ff) * k) & 0xff00ff00);
            O[i] = lo | hi;
          }
        } else for (let i = s0 * 4; i < e * 4; i++) o[i] = (A[i] * j + B[i] * k) >> 8;
        if (last) W.bake.dirMap.needsUpdate = true;
      }
    }
    if (f.from.vlight) this.writeVertices(f.to, f.from, t, u0, u1);
    if (f.pano && (f.dirNow || f.cost <= 4)) f.pano.write(t, u0, u1);
    if (last) this.stepVolume(t);
  }
  update(dt) {
    const f = this.fade; if (!f) return;
    f.time += dt; f.acc += dt;
    if (f.time >= f.dur) { this.finish(); return; }
    const t = smooth(0, 1, f.time / f.dur);
    f.to.field.mix.t = t;
    f.extra?.(t, false);
    // large bakes are rewritten a slice per frame
    if (f.slice === 0) {
      if (f.acc < TUNING.fadeStepS) return;
      f.acc = 0; f.pass = t; f.dirNow = f.n++ % (f.cost > 3 ? 2 : 3) === 0;
      f.slices = dt > 0.1 ? 1 : f.cost;
    }
    const u0 = f.slice / f.slices; f.slice++;
    this.apply(f.pass, u0, f.slice / f.slices);
    if (f.slice >= f.slices) { f.slice = 0; f.extra?.(f.pass, true); }
  }
  finish() {
    const f = this.fade; if (!f) return;
    this.fade = null; f.to.field.mix = null;
    for (const p of this.host.vertices()) { p.a0 = p.d0 = p.k = null; }
    this.settle(f.to);
    f.end?.();
    f.resolve();
  }
  dispose() { if (this.fade) { this.fade.to.field.mix = null; this.fade.free?.(); this.fade.resolve(); this.fade = null; } this.drop(); }
}

// ------------------------------------------------------------------ flicker
const hash1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash1(i) * (1 - u) + hash1(i + 1) * u; };
// Same curves as core/lightlist.js, so the bounce moves with the light.
export function flickerAt(kind, t, seed = 0) {
  if (!kind) return 1;
  if (typeof kind === 'function') return Math.max(0, +kind(t) || 0);
  const x = t + seed * 17.31;
  if (typeof kind === 'number') return 1 - kind * noise1(x * 8);
  switch (kind) {
    case 'fire': return 0.72 + 0.3 * noise1(x * 7) + 0.14 * noise1(x * 17) - 0.07;
    case 'candle': return 0.86 + 0.16 * noise1(x * 5) + 0.08 * noise1(x * 13) - 0.04;
    case 'fluorescent': { const b = Math.floor(x * 1.3); return hash1(b + seed) > 0.86 ? (hash1(Math.floor(x * 14)) > 0.5 ? 1 : 0.25) : 1; }
    case 'pulse': return 0.6 + 0.4 * Math.sin(x * 3);
    default: return 1;
  }
}
const MEAN = { fire: 0.87, candle: 0.94, fluorescent: 0.95, pulse: 0.6 };

// The flickering groups of a variant and how much of its bake each one owns.
export function flickers(L) {
  const out = new Map();
  for (const l of L.meta.lights || []) {
    if (!l.flicker || !l.group) continue;
    let f = out.get(l.group);
    if (!f) {
      let sum = 0, wsum = 0;
      for (const V of L.field.volumes) { const a = V.shares?.[l.group]; if (!a) continue; for (let i = 0; i < V.n; i++) { const w = V.sh[i * 12 + 1] + 1e-6; sum += a[i] * w; wsum += w; } }
      out.set(l.group, f = { group: l.group, kind: l.flicker, rate: l.rate || 1, share: wsum ? sum / wsum : 0, mean: MEAN[l.flicker] ?? (typeof l.flicker === 'number' ? 1 - l.flicker / 2 : 1), lights: [], seed: out.size + 1 });
    }
    f.lights.push(l);
  }
  return [...out.values()];
}

// Advances flicker; returns the gain for the whole bake.
export function stepFlicker(list, L, time, comfort = 1, depth = TUNING.flickerDepth) {
  let gain = 1;
  for (const f of list) {
    let k = 0, n = 0;
    for (const l of f.lights) {
      const h = l.handle;
      if (h && h.power !== undefined && h.intensity > 0 && h.power > 0) { k += h.power / h.intensity; n++; }
      if (n >= 4) break;
    }
    if (n) k /= n;
    else { k = flickerAt(f.kind, time * f.rate, f.seed); k = 1 + (k - 1) * (f.kind === 'fluorescent' ? comfort : 0.3 + 0.7 * comfort); }
    const rel = k / f.mean;
    L.field.flick[f.group] = rel;
    gain += f.share * (rel - 1) * depth * (L.field.groups[f.group] ?? 1);
    f.k = rel;
  }
  return Math.max(0, gain);
}
