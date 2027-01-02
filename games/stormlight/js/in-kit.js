// Surfaces, artwork and modelled shapes for interiors: swept mouldings, arches, vaults, turned columns and draped cloth.
import * as THREE from './three.js';
import { image, pack } from './assets.js';
import { Batch, lib, surface, variant, model } from './models.js';
import { FAR } from '../core/relief.js';

// ------------------------------------------------------------------ surfaces
const texCache = {};
function tex(name, srgb, clamp) {
  return (texCache[name] ||= image('indoors/' + name).then(img => {
    let src = img; const max = (lib.maxTex || 1024) * 2;
    if (Math.max(img.width, img.height) > max) { const k = max / Math.max(img.width, img.height), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
    const t = new THREE.Texture(src); t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = lib.aniso || 4; t.needsUpdate = true; t.flipY = false; return t;
  }));
}
const WOOD = { wear: 0.6, wearC: [1.35, 1.28, 1.2], age: 0.3, imp: 0.5, grow: 0, cav: 0.4, polish: 1 };
const STONE = { wear: 0.5, wearC: [1.15, 1.13, 1.1], age: 0.35, imp: 0.5, grow: 0, cav: 0.45 };
// name -> [metres per tile, relief depth, options]
const SURF = {
  timber: [1.4, 0.004, { ...WOOD, rough: 1.4 }],
  parquet: [3.4, 0.006, { ...WOOD, imp: 0.15, age: 0.1, base: -50, rough: 3, matte: 0.25 }],
  boards: [2.4, 0.012, { ...WOOD, imp: 0.2, age: 0.15, base: -50, rough: 2.5, matte: 0.25 }],
  plaster: [3, 0.006, { ...STONE, wear: 0.3, cav: 0.2, matte: 0.4 }],
  flags: [3.6, 0.02, { ...STONE, imp: 0.3, age: 0.2, base: -50, rough: 1.3, matte: 0.4 }],
  blocks: [3, 0.04, { ...STONE, age: 0.6, matte: 0.4 }],
  marble: [2.5, 0, { ...STONE, wear: 0.3, imp: 0.8, polish: 1, rough: 1.3, sss: [0.2, 0.15, 0.1] }],
  inlay: [5, 0.008, { ...STONE, base: -50, rough: 1.6, imp: 0.6, matte: 0.5 }],
  strata: [9, 0.01, { ...STONE, wear: 0.3, age: 0.3, cav: 0.2, rough: 1.5, matte: 0.5 }],
  art: [8, 0, { wear: 0, age: 0.1, imp: 0.3, grow: 0, rough: 1.1, clamp: 1, side: 2 }],
  weave: [10, 0, { wear: 0, age: 0.15, imp: 0.2, grow: 0, matte: 0.3, clamp: 1, side: 2, sss: [0.3, 0.27, 0.25], through: 0.3 }],
  art2: [8, 0, { wear: 0, age: 0.1, imp: 0.3, grow: 0, rough: 1.1, matte: 0.5, clamp: 1, side: 2 }],
  books: [2, 0.03, { wear: 0, age: 0.2, imp: 0.3, grow: 0, cav: 0.5, cut: false }],
  medallion: [8, 0, { wear: 0, age: 0.1, imp: 0.7, grow: 0, base: -50, rough: 1.3, matte: 0.6, clamp: 1 }],
};
// mean colour of each, for the light traced through a room
const AVG = { art: [0.425, 0.375, 0.311], art2: [0.356, 0.283, 0.22], blocks: [0.605, 0.555, 0.491], boards: [0.491, 0.343, 0.215], books: [0.354, 0.263, 0.195], flags: [0.556, 0.503, 0.428], inlay: [0.687, 0.632, 0.568], marble: [0.829, 0.807, 0.778], medallion: [0.413, 0.381, 0.324], parquet: [0.498, 0.395, 0.291], plaster: [0.687, 0.668, 0.63], strata: [0.668, 0.538, 0.43], timber: [0.644, 0.523, 0.386], weave: [0.34, 0.255, 0.176] };
const albedo = (m, n) => { m.userData.albedo = new THREE.Color().setRGB(...AVG[n], THREE.SRGBColorSpace).multiply(m.color).toArray(); };
export const mats = {};
/** Loads the interior surfaces a scene needs. They live for the whole session. */
export async function loadSurfaces(names) {
  await Promise.all(names.map(async n => {
    if (mats[n]) return;
    if (n === 'views') { mats.views = await tex('views', true, true); return; }
    if (n === 'gilt') { const m = variant('gold', { rough: 0.42, metal: 0.85, age: 0.5, wear: 0.6 }); m.color.set('#a88c62'); keep(n, m); return; }
    if (n === 'bronze') { const m = variant('gold', { rough: 0.45, metal: 0.85, age: 0.5 }); m.color.set('#8a6a4c'); keep(n, m); return; }
    if (n === 'glaze') { const m = variant('plain', { rough: 0.22, grain: 1, wear: 0.2, age: 0.2 }); m.normalScale.setScalar(0.15); keep(n, m); return; }
    if (n === 'leather') { const m = variant('plain', { rough: 0.5, wear: 0.6, age: 0.3 }); keep(n, m); return; }
    const [tile, depth, o] = SURF[n], { clamp, ...opt } = o;
    const [a, nr, h] = await Promise.all([tex(n, true, clamp), tex(n + '_n', false, clamp), depth ? tex(n + '_h', false, clamp) : null]);
    if (mats[n]) return;
    const m = surface(a, nr, { ...opt, h, depth, tile, form: true }); m.userData.tile = tile; albedo(m, n); keep(n, m);
  }));
}
function keep(n, m) { m.name = 'in:' + n; lib.mats[m.name] = m; mats[n] = m; }
// ------------------------------------------------------------------ furniture modelled in Blender
let FURN = null;
export async function loadFurniture() {
  await loadSurfaces(['timber', 'marble', 'gilt', 'glaze', 'leather']);
  FURN ||= await pack('indoors/props');
  if (!mats.dressed) { const m = variant('marble', { rough: 2.2, matte: 0.5 }); keep('dressed', m); }
  if (!mats.joinery) { const m = variant('in:timber', { rough: 1.2 }); m.color.setScalar(1.9); albedo(m, 'timber'); keep('joinery', m); }
}
const FSWAP = { wood: 'joinery', marble: 'marble', gold: 'gilt', moss: 'glaze', bark: 'leather', roof: 'dressed' };
/** Bounds of a piece of furniture: [x0, y0, z0, w, h, d]. */
export const bounds = n => (FURN?.models['in_' + n] || lib.P.models[n]).slice(4);
function furniture(n) {
  const key = 'in_' + n; if (!FURN?.models[key]) return null;
  if (lib.models[key]) return lib.models[key];
  const P = lib.P; lib.P = FURN; let M; try { M = model(key); } finally { lib.P = P; }
  // fine timber is mapped at its own scale; cloth that keeps its colour is set apart
  const k = lib.mats.wood.userData.tile / mats.timber.userData.tile, km = lib.mats.marble.userData.tile / mats.marble.userData.tile, wi = P.mats.indexOf('wood'), mi = P.mats.indexOf('marble');
  for (let i = 0; i < M.nv; i++) { const q = M.mat[i] === wi ? k : M.mat[i] === mi ? km : 1; M.uv[i * 2] *= q; M.uv[i * 2 + 1] *= q; }
  M.own = M.part.some(v => v === 1); M.swap = Object.fromEntries(Object.entries(FSWAP).map(([a, b]) => [a, mats[b]]));
  return M;
}
export const matOf = m => (typeof m === 'string' ? mats[m] || lib.mats[m] : m);

/** Cells of the artwork sheets: [material, u0, v0, u1, v1, aspect]. */
const cell = (m, i, cols, rows, aspect, pad = 0.004) => { const u = (i % cols) / cols, v = Math.floor(i / cols) / rows; return { m, u0: u + pad, v0: v + pad, u1: u + 1 / cols - pad, v1: v + 1 / rows - pad, aspect }; };
const px = (x, y, w, h, aspect) => ({ m: 'art2', u0: (x + 6) / 2048, v0: (y + 6) / 2048, u1: (x + w - 6) / 2048, v1: (y + h - 6) / 2048, aspect });
export const ART = {
  land: [0, 1, 2, 3].map(i => cell('art', i, 4, 4, 4 / 3)), port: [4, 5, 6, 7].map(i => cell('art', i, 4, 4, 3 / 4)),
  map: cell('art', 8, 4, 4, 1), fresco: cell('art', 9, 4, 4, 1), rose: cell('art', 10, 4, 4, 1), relief: cell('art', 11, 4, 4, 1),
  sketch: cell('art', 12, 4, 4, 1), damask: cell('art', 13, 4, 4, 1), kilim: cell('art', 14, 4, 4, 1), drawers: cell('art', 15, 4, 4, 1),
  rug: [0, 1, 2, 3].map(i => cell('weave', i, 4, 2, 0.73)), tap: [4, 5, 6, 7].map(i => cell('weave', i, 4, 2, 0.73)),
  ...Object.fromEntries(['radiants', 'plains', 'mosaic', 'void', 'king', 'scholar', 'battle', 'garden'].map((n, i) => [n, cell('art2', i, 4, 4, 1)])),
  rug2: [0, 1, 2, 3].map(i => px(i * 512, 1024, 512, 640, 0.75)),
  flag: [0, 2, 1, 3].map(i => ({ ...px((i % 2) * 1024, 1664 + (i >> 1) * 192, 1024, 192, 0.44), turned: true })),
  medallion: { m: 'medallion', u0: 0, v0: 0, u1: 1, v1: 1, aspect: 1 },
};
/** A part of a cell, in 0..1. */
export const crop = (c, a, b, d, e) => ({ ...c, u0: c.u0 + (c.u1 - c.u0) * a, u1: c.u0 + (c.u1 - c.u0) * d, v0: c.v0 + (c.v1 - c.v0) * b, v1: c.v0 + (c.v1 - c.v0) * e, aspect: (c.aspect * (d - a)) / (e - b) });
/** Which of the four woven colourways (blue, red, green, plum) suits a tint. */
export function colourway(c) {
  const h = {}; new THREE.Color(c).getHSL(h); const d = h.h * 360;
  return d < 22 || d >= 345 ? 1 : d < 70 ? 3 : d < 190 ? 2 : d < 270 ? 0 : 3;
}

// ------------------------------------------------------------------ colour
const cc = new Map();
export const col = c => { if (c?.isColor) return c; let k = cc.get(c); if (!k) cc.set(c, (k = new THREE.Color(c))); return k; };
export const shade = (c, k) => col(c).clone().multiplyScalar(k);
export const mix = (a, b, t) => col(a).clone().lerp(col(b), t);

// ------------------------------------------------------------------ shapes
/**
 * Builds into a Batch in a local frame: x to the right, y up, z toward the viewer.
 * `K.at(x, y, z, ry)` returns a child frame.
 */
export class Kit {
  constructor(B, f = { x: 0, y: 0, z: 0, c: 1, s: 0, ry: 0 }, root) { this.B = B; this.f = f; this.root = root || this; if (!root) { this.q = 2; this.swap = {}; this.ao = 1; this.lim = -0.03; } }
  at(x = 0, y = 0, z = 0, ry = 0) { const [wx, wy, wz] = this.w(x, y, z), r = this.f.ry + ry; return new Kit(this.B, { x: wx, y: wy, z: wz, c: Math.cos(r), s: Math.sin(r), ry: r }, this.root); }
  into(B) { return new Kit(B, this.f, this.root); }
  w(x, y, z) { const f = this.f; return [f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c]; }
  get fine() { return this.root.q > 1; }
  seg(n) { return this.root.q > 1 ? n : Math.max(3, Math.round(n * 0.55)); }

  /** A bevelled box standing on y. */
  box(m, w, h, d, x, y, z, c = '#ffffff', o) { const [wx, wy, wz] = this.w(x, y, z); this.B.box(matOf(m), w, h, d, wx, wy, wz, col(c), this.f.ry + (o?.ry || 0), o); return this; }
  /** A Blender model. */
  put(name, x = 0, y = 0, z = 0, ry = 0, s = 1, tint = null, swap) {
    const [wx, wy, wz] = this.w(x, y, z), r = this.f.ry + ry, M = furniture(name), t = tint && col(tint);
    if (!M) { const sw = this.root.swap; this.B.add(name, wx, wy, wz, r, s, t, null, swap ? { ...sw, ...swap } : sw); return this; }
    const sw = swap ? { ...M.swap, ...swap } : M.swap;
    if (!M.own) { this.B.add(M, wx, wy, wz, r, s, t, null, sw); return this; }
    this.B.add(M, wx, wy, wz, r, s, t, (v, m) => m.part[v] !== 1, sw); const n = this.B.placed.length;
    this.B.add(M, wx, wy, wz, r, s, null, (v, m) => m.part[v] === 1, sw); this.B.placed.length = n; return this;
  }

  /**
   * A sheet through a grid of points. fn(i, j) gives [x, y, z, u, v, ao] with u, v in metres (or raw with o.raw).
   * Faces point along (i direction) x (j direction) unless o.flip.
   */
  grid(m, ni, nj, fn, c = '#ffffff', o = {}) {
    const mat = matOf(m), b = this.B.get(mat), t = o.raw ? 1 : 1 / (o.tile || mat.userData.tile || 2), C = col(c), base = b.n, f = this.f, N = (ni + 1) * (nj + 1);
    const P = new Float32Array(N * 3), V = [];
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) { const p = fn(i, j), k = j * (ni + 1) + i; V.push(p); P[k * 3] = f.x + p[0] * f.c + p[2] * f.s; P[k * 3 + 1] = f.y + p[1]; P[k * 3 + 2] = f.z - p[0] * f.s + p[2] * f.c; }
    const A = new Float32Array(N * 3), W1 = ni + 1, sg = o.flip ? -1 : 1;
    const tri = (a, bb, d) => { const ux = P[bb * 3] - P[a * 3], uy = P[bb * 3 + 1] - P[a * 3 + 1], uz = P[bb * 3 + 2] - P[a * 3 + 2], vx = P[d * 3] - P[a * 3], vy = P[d * 3 + 1] - P[a * 3 + 1], vz = P[d * 3 + 2] - P[a * 3 + 2];
      const nx = (uy * vz - uz * vy) * sg, ny = (uz * vx - ux * vz) * sg, nz = (ux * vy - uy * vx) * sg; for (const q of [a, bb, d]) { A[q * 3] += nx; A[q * 3 + 1] += ny; A[q * 3 + 2] += nz; } };
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const a = j * W1 + i; tri(a, a + 1, a + W1 + 1); tri(a, a + W1 + 1, a + W1); if (o.flip) b.idx.push(base + a, base + a + W1 + 1, base + a + 1, base + a, base + a + W1, base + a + W1 + 1); else b.idx.push(base + a, base + a + 1, base + a + W1 + 1, base + a, base + a + W1 + 1, base + a + W1); }
    if (o.wrap) for (let j = 0; j <= nj; j++) { const a = j * W1, d = a + ni; for (let q = 0; q < 3; q++) A[a * 3 + q] = A[d * 3 + q] = A[a * 3 + q] + A[d * 3 + q]; }
    const lim = o.lim ?? this.root.lim, ao0 = o.ao ?? this.root.ao, ou = o.ou || 0, ov = o.ov || 0;
    for (let k = 0; k < N; k++) {
      const p = V[k], l = Math.hypot(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]) || 1, s = p[6] ?? 1;
      b.pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); b.nor.push(A[k * 3] / l, A[k * 3 + 1] / l, A[k * 3 + 2] / l);
      b.col.push(C.r * s, C.g * s, C.b * s, (p[5] ?? 1) * ao0); b.uv.push((p[3] + ou) * t, (p[4] + ov) * t);
      b.edge.push(FAR, FAR, FAR, FAR); b.form.push(0, 0, lim, 0);
    }
    b.n += N; return this;
  }
  /** Flat quad from origin o spanning vectors u (right) and v (up). */
  quad(m, o, u, v, c, opt = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), r = opt.cell;
    return this.grid(m, opt.n || 1, opt.n || 1, (i, j) => { const a = i / (opt.n || 1), b = j / (opt.n || 1);
      return [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b, r ? r.u0 + (r.u1 - r.u0) * a : a * lu, r ? r.v1 + (r.v0 - r.v1) * b : -b * lv, opt.aoAt ? opt.aoAt(a, b) : 1]; }, c, r ? { ...opt, raw: true } : opt);
  }
  /** Upright rectangle in the xy plane facing +z, centred on x, standing on y. */
  face(m, x, y, z, w, h, c, opt) { return this.quad(m, [x - w / 2, y, z], [w, 0, 0], [0, h, 0], c, opt); }
  pic(cl, x, y, z, w, h, c = '#ffffff', opt = {}) { return this.face(cl.m, x, y, z, w, h, c, { ...opt, cell: cl }); }
  /** Level rectangle facing up, centred on x, z. */
  floor(m, x, y, z, w, d, c, opt = {}) { const [wx, , wz] = this.w(x, 0, z); return this.quad(m, [x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], c, opt.cell ? opt : { ou: wx, ov: wz, ...opt }); }

  /**
   * Sweeps a profile along a path in the xy plane. path: [[x, y], ...]. prof: [[out, z], ...] where `out` runs to the
   * left of the direction of travel. For a frame around an opening, go clockwise and list the profile from the opening outward.
   */
  sweep(m, path, prof, c = '#ffffff', o = {}) {
    const n = path.length, z0 = o.z || 0, closed = !!o.closed, P = closed ? [...path, path[0]] : path, N = P.length;
    const nrm = [], len = [0];
    for (let i = 0; i < N; i++) {
      const a = P[i > 0 ? i - 1 : closed ? n - 1 : 0], b = P[i < N - 1 ? i + 1 : closed ? 1 : N - 1], p = P[i];
      let ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la) { ax /= la; ay /= la; } if (lb) { bx /= lb; by /= lb; } if (!la) { ax = bx; ay = by; } if (!lb) { bx = ax; by = ay; }
      let mx = -(ay + by), my = ax + bx; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k = 1 / Math.max(0.4, mx * -ay + my * ax); nrm.push([mx * k, my * k]);
      if (i) len.push(len[i - 1] + la);
    }
    // split the profile at sharp corners
    const runs = []; let cur = [0]; const acc = [0];
    for (let i = 1; i < prof.length; i++) {
      acc.push(acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); cur.push(i);
      if (i < prof.length - 1) { const [p, q, r] = [prof[i - 1], prof[i], prof[i + 1]], ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - q[0], vy = r[1] - q[1];
        if ((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1) < 0.75) { runs.push(cur); cur = [i]; } }
    }
    runs.push(cur);
    // path corners that are sharp get split too
    const segs = []; let s0 = 0;
    for (let i = 1; i < N - 1; i++) { const [p, q, r] = [P[i - 1], P[i], P[i + 1]], ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - q[0], vy = r[1] - q[1];
      if ((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1) < 0.8) { segs.push([s0, i]); s0 = i; } }
    segs.push([s0, N - 1]);
    const zmax = Math.max(...prof.map(p => p[1]), 1e-3);
    for (const [i0, i1] of segs) for (const r of runs) this.grid(m, i1 - i0, r.length - 1, (i, j) => {
      const k = i0 + i, q = prof[r[j]], [px, py] = P[k], [nx, ny] = nrm[k];
      return [px + nx * q[0], py + ny * q[0], z0 + q[1], o.across ? acc[r[j]] : len[k], o.across ? len[k] : acc[r[j]], q[2] ?? 0.7 + 0.3 * Math.min(1, Math.max(0, q[1] / zmax))];
    }, c, { lim: -0.01, ...o });
    return this;
  }
  /** A level moulding along the wall from x0 to x1. prof: [[z, y], ...] listed from the bottom up. */
  run(m, x0, x1, y, prof, c, o = {}) { return this.sweep(m, [[x0, y], [x1, y]], prof.map(p => [p[1], p[0], p[2]]), c, o); }

  /** Turned solid about the y axis. prof: [[r, y], ...] from the bottom up. o.flute = [count, depth]. */
  lathe(m, prof, x, y, z, c = '#ffffff', o = {}) {
    const n = o.n || this.seg(o.flute ? o.flute[0] * 4 : 16), a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, full = a1 - a0 > 6.28, sx = o.sx || 1, sz = o.sz || 1;
    const R = Math.max(...prof.map(p => p[0])), acc = [0]; for (let i = 1; i < prof.length; i++) acc.push(acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    let s0 = 0; const runs = [];
    for (let i = 1; i < prof.length - 1; i++) { const [p, q, r] = [prof[i - 1], prof[i], prof[i + 1]], ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - q[0], vy = r[1] - q[1];
      if ((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1) < 0.7) { runs.push([s0, i]); s0 = i; } }
    runs.push([s0, prof.length - 1]);
    for (const [j0, j1] of runs) this.grid(m, n, j1 - j0, (i, j) => {
      const p = prof[j0 + j], a = a0 + ((a1 - a0) * i) / n; let r = p[0], ao = p[2] ?? 1;
      if (o.flute && (p[3] ?? 1)) { const g = 0.5 + 0.5 * Math.cos(a * o.flute[0]); r -= o.flute[1] * g * (p[3] ?? 1); ao *= 1 - 0.3 * g * (p[3] ?? 1); }
      if (o.twist) r *= 1 + o.twist[1] * Math.cos(a * o.twist[0] + p[1] * o.twist[2]);
      return [x + Math.sin(a) * r * sx, y + p[1], z + Math.cos(a) * r * sz, a * R, o.world ? -(y + p[1]) : -acc[j0 + j], ao];
    }, c, { wrap: full, lim: -0.02, ou: o.world ? x : 0, ...o });
    return this;
  }
  /** A tube through 3D points. */
  tube(m, pts, r, c = '#ffffff', o = {}) {
    const n = o.n || this.seg(8), N = pts.length, V = pts.map(p => new THREE.Vector3(...p)), T = [], Nn = [], Bn = [], len = [0];
    let up = new THREE.Vector3(...(o.up || [0, 1, 0]));
    for (let i = 0; i < N; i++) {
      const t = V[Math.min(N - 1, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize(); if (Math.abs(t.dot(up)) > 0.95) up = new THREE.Vector3(1, 0, 0);
      const a = new THREE.Vector3().crossVectors(t, up).normalize(), b = new THREE.Vector3().crossVectors(a, t); T.push(t); Nn.push(a); Bn.push(b); up = b; if (i) len.push(len[i - 1] + V[i].distanceTo(V[i - 1]));
    }
    const sq = o.sq || 1;
    return this.grid(m, n, N - 1, (i, j) => { const a = (i / n) * Math.PI * 2, rr = typeof r === 'function' ? r(j / (N - 1)) : r, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr * sq, p = V[j], A = Nn[j], B = Bn[j];
      return [p.x + A.x * ca + B.x * sa, p.y + A.y * ca + B.y * sa, p.z + A.z * ca + B.z * sa, a * rr, len[j], 1]; }, c, { wrap: true, lim: -0.005, ...o });
  }
  /** A flat-faced slab from a polygon [[x, y], ...] (anticlockwise), from z0 to z1. */
  slab(m, poly, z0, z1, c = '#ffffff', o = {}) {
    const pts = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(pts, []), mat = matOf(m), b = this.B.get(mat), t = 1 / (o.tile || mat.userData.tile || 2), C = col(c), f = this.f, r = o.cell;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const cap = (z, s) => { const base = b.n; for (const p of pts) { b.pos.push(...this.w(p.x, p.y, z)); b.nor.push(f.s * s, 0, f.c * s); b.col.push(C.r, C.g, C.b, o.ao ?? 1);
      if (r) b.uv.push(r.u0 + ((r.u1 - r.u0) * (p.x - x0)) / (x1 - x0), r.v1 + ((r.v0 - r.v1) * (p.y - y0)) / (y1 - y0)); else b.uv.push((p.x + (o.ou || 0)) * t, -p.y * t);
      b.edge.push(FAR, FAR, FAR, FAR); b.form.push(0, 0, o.lim ?? -0.02, 0); }
      for (const [i, j, k] of tris) s > 0 ? b.idx.push(base + i, base + j, base + k) : b.idx.push(base + i, base + k, base + j); b.n += pts.length; };
    cap(z1, 1); if (o.back) cap(z0, -1);
    if (z1 - z0 > 1e-4 && !o.flat) { let acc = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], l = p.distanceTo(q), a0 = acc; acc += l; if (o.skip?.(p, q)) continue;
      this.grid(m, 1, 1, (ii, jj) => { const e = ii ? q : p; return [e.x, e.y, jj ? z1 : z0, a0 + ii * l, jj ? z1 : z0, jj ? 1 : 0.75]; }, c, { lim: -0.01 }); } }
    return this;
  }
  /** A disc or ring facing +z. */
  disc(m, x, y, z, r, c = '#ffffff', o = {}) {
    const n = o.n || this.seg(32), r0 = o.r0 || 0, cl = o.cell, k = o.k || 1;
    return this.grid(m, n, 1, (i, j) => { const a = (i / n) * Math.PI * 2, rr = j ? r : r0, px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      return [x + px, y + py, z, cl ? cl.u0 + (cl.u1 - cl.u0) * (0.5 + (px / r) * 0.5 * k) : px, cl ? cl.v0 + (cl.v1 - cl.v0) * (0.5 - (py / r) * 0.5 * k) : -py, 1]; }, c, { ...o, raw: !!cl, flip: true });
  }
  /** A disc or ring lying on the floor. */
  ring(m, x, y, z, r, c = '#ffffff', o = {}) {
    const n = o.n || this.seg(48), r0 = o.r0 || 0, cl = o.cell, k = o.k || 1;
    return this.grid(m, n, 1, (i, j) => { const a = (i / n) * Math.PI * 2, rr = j ? r : r0, px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
      return [x + px, y, z + pz, cl ? cl.u0 + (cl.u1 - cl.u0) * (0.5 + (px / r) * 0.5 * k) : x + px, cl ? cl.v0 + (cl.v1 - cl.v0) * (0.5 + (pz / r) * 0.5 * k) : z + pz, 1]; }, c, { ...o, raw: !!cl });
  }
}

// ------------------------------------------------------------------ profiles and outlines
/** Moulding profiles for `sweep`, [out, z], w wide and d deep. */
export const PROF = {
  frame: (w, d) => [[0, 0], [0, d * 0.55], [w * 0.12, d * 0.7], [w * 0.3, d * 0.72], [w * 0.42, d * 0.6], [w * 0.55, d * 0.85], [w * 0.75, d], [w * 0.92, d * 0.95], [w, d * 0.7], [w, 0]],
  bead: (w, d) => [[0, 0], [w * 0.1, d * 0.7], [w * 0.3, d], [w * 0.7, d], [w * 0.9, d * 0.7], [w, 0]],
  step: (w, d) => [[0, 0], [0, d * 0.45], [w * 0.35, d * 0.45], [w * 0.4, d * 0.75], [w * 0.65, d * 0.75], [w * 0.7, d], [w * 0.95, d], [w, d * 0.9], [w, 0]],
  ogee: (w, d) => [[0, 0], [0, d * 0.3], [w * 0.2, d * 0.35], [w * 0.4, d * 0.5], [w * 0.6, d * 0.8], [w * 0.8, d], [w, d], [w, 0]],
  plain: (w, d) => [[0, 0], [0, d * 0.85], [w * 0.1, d], [w * 0.9, d], [w, d * 0.85], [w, 0]],
};
/** Level mouldings for `run`, [z, y] from the bottom up. */
export const RUN = {
  skirt: (h, d) => [[d, 0], [d, h * 0.7], [d * 0.85, h * 0.78], [d * 0.6, h * 0.8], [d * 0.5, h * 0.92], [d * 0.3, h], [0, h]],
  rail: (h, d) => [[0, 0], [d * 0.4, h * 0.1], [d * 0.6, h * 0.35], [d, h * 0.5], [d, h * 0.8], [d * 0.8, h], [0, h]],
  cornice: (h, d) => [[0, 0], [d * 0.15, 0], [d * 0.18, h * 0.12], [d * 0.25, h * 0.15], [d * 0.28, h * 0.3], [d * 0.4, h * 0.45], [d * 0.6, h * 0.58], [d * 0.8, h * 0.65], [d * 0.85, h * 0.72], [d * 0.85, h * 0.8], [d, h * 0.85], [d, h], [0, h]],
  cove: (h, d) => { const p = [[0, 0]]; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; p.push([d * (1 - Math.cos(a)) + 0.02, h * Math.sin(a)]); } p.push([0, h]); return p; },
};
/** Outline of an arch head from the left springing to the right. kind: round, point, flat, seg. */
export function archPts(w, rise, kind = 'round', n = 16) {
  const r = w / 2, out = [];
  if (kind === 'flat') return [[-r, 0], [r, 0]];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (kind === 'point') { // two arcs meeting at the crown
      const R = (r * r + rise * rise) / (2 * r), top = Math.acos((R - r) / R), s = t < 0.5 ? -1 : 1, u = t < 0.5 ? t * 2 : (1 - t) * 2, a = u * top;
      out.push([s * (r - R + R * Math.cos(a)), R * Math.sin(a)]);
    } else if (kind === 'ogee') { const a = t * Math.PI, x = -Math.cos(a); out.push([x * r, rise * (Math.sin(a) * 0.8 + 0.2 * (1 - Math.abs(x)) ** 3)]); }
    else { const a = t * Math.PI; out.push([-Math.cos(a) * r, Math.sin(a) * rise]); }
  }
  return out;
}
/** Clockwise outline of an opening w wide whose straight sides are h tall, for `sweep`. */
export function opening(x, y, w, h, rise, kind = 'round', n = 16) {
  const head = archPts(w, rise, kind, n).map(p => [x + p[0], y + h + p[1]]);
  return h > 0 ? [[x - w / 2, y], ...head, [x + w / 2, y]] : head;
}
export const rect = (x, y, w, h) => [[x - w / 2, y], [x - w / 2, y + h], [x + w / 2, y + h], [x + w / 2, y]];
/** Height of an arch head above its springing at offset x. */
export function archY(pts, x) { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); } return 0; }

// ------------------------------------------------------------------ windows
/** Glass that shows a distant view, shifted with the eye so that it seems to lie far outside. */
export class Glass {
  constructor(W) { this.W = W; this.p = []; this.n = []; this.uv = []; this.c = []; this.cl = []; this.i = []; }
  /** Fills an outline (anticlockwise or clockwise fan-able polygon) in frame K. */
  add(K, poly, z, view, tint, o = {}) {
    const pts = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const base = this.p.length / 3, C = col(tint), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = K.f;
    for (const p of pts) { this.p.push(...K.w(p.x, p.y, z)); this.n.push(f.s, 0, f.c); this.uv.push(p.x - cx, p.y - cy); this.c.push(C.r, C.g, C.b); this.cl.push((view % 2) * 0.5, Math.floor(view / 2) * 0.5, o.shift || 0, o.lead ?? 0); }
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) this.i.push(base + i, base + j, base + k);
  }
  build() {
    if (!this.i.length) return;
    const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('uv', A(this.uv, 2)); g.setAttribute('color', A(this.c, 3)); g.setAttribute('aCell', A(this.cl, 4)); g.setIndex(this.i);
    const u = { tV: { value: mats.views }, uK: { value: new THREE.Color(1, 1, 1) }, uNight: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: u,
      vertexShader: `attribute vec4 aCell; attribute vec3 color; varying vec2 vP; varying vec4 vCell; varying vec3 vC; varying vec3 vE;
        void main(){ vP = uv; vCell = aCell; vC = color; vec3 e = cameraPosition - position; vec3 r = vec3(normal.z, 0.0, -normal.x); vE = vec3(dot(e, r), e.y, dot(e, normal)); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tV; uniform vec3 uK; uniform float uNight; varying vec2 vP; varying vec4 vCell; varying vec3 vC; varying vec3 vE;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
        void main(){
          vec3 e = normalize(vE); vec2 look = -e.xy/max(e.z, 0.25);
          // leaded quarries, each bending the view a little
          float lead = 0.0; vec2 jit = vec2(0.0);
          if (vCell.w > 0.0) { vec2 q = vec2(vP.x*1.25 + vP.y, vP.y - vP.x*1.25)*vCell.w; vec2 id = floor(q), f = abs(fract(q) - 0.5);
            float w = fwidth(q.x) + fwidth(q.y); lead = smoothstep(0.47 - w, 0.47 + w*0.5, max(f.x, f.y))*(1.0 - smoothstep(0.15, 0.5, w)); jit = (vec2(h(id), h(id + 7.0)) - 0.5)*0.012; }
          vec2 t = vec2(0.5 + vCell.z + look.x*0.22 + vP.x*0.07, 0.52 - look.y*0.3 - vP.y*0.09) + jit;
          t = clamp(t, 0.01, 0.99);
          vec3 c = texture2D(tV, vCell.xy + t*0.5).rgb;
          float l = dot(c, vec3(0.3, 0.59, 0.11));
          c = mix(c, vec3(l)*vec3(0.5, 0.65, 1.0), uNight*0.8);
          c *= vC*uK;
          float fr = pow(1.0 - clamp(e.z, 0.0, 1.0), 4.0);
          c += vec3(0.10, 0.08, 0.06)*fr;
          c *= 1.0 - lead*0.85;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const o = new THREE.Mesh(g, m), W = this.W; o.matrixAutoUpdate = false; o.name = 'glass';
    let seen; o.onBeforeRender = () => { if (seen === W.mood) return; seen = W.mood; const [k, n, t] = SKY[W.mood] || [1.5, 0, [1, 1, 1]]; u.uK.value.setRGB(t[0] * k, t[1] * k, t[2] * k); u.uNight.value = n;
      // follow the light the room is given through its windows
      if (W.pane) { const c = W.pane.color, top = Math.max(c.r, c.g, c.b, 1e-3); u.uK.value.copy(c).multiplyScalar(1 / top).lerp(WHITE, 0.5).multiplyScalar(Math.max(0.2, (1.6 * top) / 3.5)); } };
    W.add(o);
  }
}
const WHITE = new THREE.Color(1, 1, 1);
const SKY = { day: [1.5, 0, [1, 1, 1]], dawn: [1.2, 0.1, [1.1, 0.85, 0.75]], dusk: [1.0, 0.2, [1.2, 0.8, 0.6]], night: [0.16, 1, [0.8, 0.9, 1.2]], festive: [0.2, 1, [0.9, 0.9, 1.2]], overcast: [1.1, 0.4, [0.95, 0.97, 1]], rain: [0.8, 0.5, [0.85, 0.9, 1]],
  highstorm: [0.5, 0.6, [0.8, 0.9, 1.1]], everstorm: [0.6, 0.6, [1.4, 0.6, 0.5]], fire: [0.8, 0.5, [1.5, 0.7, 0.4]], gloom: [0.6, 0.6, [0.85, 0.9, 1]], radiant: [1.8, 0, [1.1, 1, 0.9]] };

export { Batch };
