// Pure helpers shared by terrain, grass, clutter and dressing. No three.js, so they run in node.
import { clamp, smooth, fbm2, noise2, rng, hash } from '../core/math.js';
import { distToPath } from '../core/kit.js';
import { TERRAIN } from './tuning.js';

export const seedOf = (s, d = 1) => (s === undefined || s === null ? d : typeof s === 'number' ? (Math.floor(Math.abs(s) * (Number.isInteger(s) ? 1 : 1000)) || d) : hash(s));
export const rand = (s, d) => rng(seedOf(s, d));
export const n01 = (x, z, seed = 0, oct = 3) => clamp(fbm2(x, z, oct, seed) * 1.25 + 0.5);
export { noise2, fbm2, distToPath };

// [x0, z0, x1, z1] from any of the usual spellings.
export function rectOf(o = {}, dflt = [-20, -20, 20, 20]) {
  let b = o.bounds || o.area || o.rect || o.box;
  if (b && !Array.isArray(b) && b.min) b = b.min.length > 2 ? [b.min[0], b.min[2], b.max[0], b.max[2]] : [b.min[0], b.min[1], b.max[0], b.max[1]];
  if (Array.isArray(b)) {
    if (b.length >= 6) b = [b[0], b[2], b[3], b[5]];
    if (b.length >= 4) return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
  }
  const c = o.center || o.centre || o.pos || o.at || [0, 0], [cx, cz] = xz(c);
  if (o.radius || o.r) { const r = o.radius || o.r; return [cx - r, cz - r, cx + r, cz + r]; }
  if (o.size) { const [w, d] = Array.isArray(o.size) ? (o.size.length > 2 ? [o.size[0], o.size[2]] : o.size) : [o.size, o.size]; return [cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2]; }
  return dflt;
}
export const xz = p => (p.length === 2 ? [p[0], p[1]] : [p[0], p[2]]);

// A height function from `height` (function or number) and `y`.
export function heightFn(o = {}) {
  const h = o.height ?? o.ground ?? o.terrain;
  if (typeof h === 'function') return h;
  if (h?.isObject3D && h.userData.heightAt) return h.userData.heightAt;
  const y = typeof h === 'number' ? h : o.y ?? 0;
  const f = () => y; f.flat = y; return f;
}

// ------------------------------------------------------------------ keep-out shapes
// Each entry: [x, z, r] | [x0, z0, x1, z1] | a list of path points |
// { pos|at|center, r|radius } | { bounds } | { path, width } | (x, z) => truthy.
export function keepOutFn(list, defR = 2) {
  if (!list) return () => false;
  if (typeof list === 'function') return (x, z) => !!list(x, z);
  if (!Array.isArray(list)) list = [list];
  if (typeof list[0] === 'number') list = [list];
  const C = [], B = [], P = [], F = [];
  for (const k of list) {
    if (!k) continue;
    if (typeof k === 'function') F.push(k);
    else if (Array.isArray(k)) {
      if (Array.isArray(k[0])) P.push([k, defR]);
      else if (k.length === 4 || k.length === 6) B.push(rectOf({ bounds: k }));
      else if (k.length === 5) C.push([k[0], k[2], k[4]]);
      else C.push([k[0], k[1], k[2] ?? defR]);
    } else if (k.path || k.pts || k.points) P.push([k.path || k.pts || k.points, (k.width ?? k.w ?? defR * 2) / 2]);
    else if (k.bounds || k.rect || k.box || k.min) B.push(rectOf(k.min ? { bounds: k } : k.box?.length === 6 && !k.bounds ? { bounds: [k.box[0] - k.box[3] / 2, k.box[2] - k.box[5] / 2, k.box[0] + k.box[3] / 2, k.box[2] + k.box[5] / 2] } : k));
    else { const c = k.pos || k.at || k.center || k.centre || [k.x || 0, k.z || 0]; const [x, z] = xz(c); C.push([x, z, k.r ?? k.radius ?? defR]); }
  }
  return (x, z, pad = 0) => {
    for (const [cx, cz, r] of C) if ((x - cx) ** 2 + (z - cz) ** 2 < (r + pad) ** 2) return true;
    for (const b of B) if (x > b[0] - pad && x < b[2] + pad && z > b[1] - pad && z < b[3] + pad) return true;
    for (const [p, r] of P) if (distToPath(x, z, p) < r + pad) return true;
    for (const f of F) if (f(x, z, pad)) return true;
    return false;
  };
}

export function inPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = xz(pts[i]), [bx, bz] = xz(pts[j]);
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

// ------------------------------------------------------------------ heightfield
// Samples height(x, z) on a grid. Missing samples (null) are marked as holes.
export class Field {
  constructor(b, height, nx, nz = nx) {
    this.b = b; this.nx = nx; this.nz = nz; this.fn = height;
    const [x0, z0, x1, z1] = b; this.dx = (x1 - x0) / nx; this.dz = (z1 - z0) / nz;
    const W = nx + 1, H = new Float32Array(W * (nz + 1)), hole = new Uint8Array(H.length);
    let lo = Infinity, hi = -Infinity, holes = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const k = j * W + i, y = height(x0 + i * this.dx, z0 + j * this.dz);
      if (y === null || y === undefined || !Number.isFinite(y)) { hole[k] = 1; holes++; continue; }
      H[k] = y; if (y < lo) lo = y; if (y > hi) hi = y;
    }
    if (lo === Infinity) lo = hi = 0;
    if (holes) { // fill holes from neighbours so edge normals stay sane
      const done = Uint8Array.from(hole, v => 1 - v);
      for (let pass = 0; pass < 4; pass++) {
        const next = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
          const k = j * W + i; if (done[k]) continue; let s = 0, n = 0;
          for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + c; if (ii < 0 || jj < 0 || ii > nx || jj > nz) continue; const q = jj * W + ii; if (done[q]) { s += H[q]; n++; } }
          if (n) next.push(k, s / n);
        }
        for (let q = 0; q < next.length; q += 2) { H[next[q]] = next[q + 1]; done[next[q]] = 1; }
      }
      for (let k = 0; k < H.length; k++) if (!done[k]) H[k] = lo;
    }
    Object.assign(this, { H, hole: holes ? hole : null, lo, hi, W });
  }
  get(i, j) { return this.H[clamp(j, 0, this.nz) * this.W + clamp(i, 0, this.nx)]; }
  // Height on the triangulated surface (same split as the mesh).
  at(x, z) {
    const u = clamp((x - this.b[0]) / this.dx, 0, this.nx - 1e-6), v = clamp((z - this.b[1]) / this.dz, 0, this.nz - 1e-6);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * this.W + i, H = this.H;
    const a = H[k], b = H[k + 1], c = H[k + this.W], d = H[k + this.W + 1];
    return fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
  }
  normal(x, z, e = Math.max(this.dx, this.dz)) {
    const nx = this.at(x - e, z) - this.at(x + e, z), nz = this.at(x, z - e) - this.at(x, z + e), ny = 2 * e, l = Math.hypot(nx, ny, nz);
    return [nx / l, ny / l, nz / l];
  }
  slope(x, z) { return Math.acos(clamp(this.normal(x, z)[1], -1, 1)) * 180 / Math.PI; }
  // Per-vertex openness: below 1 in hollows.
  cavity() {
    const { nx, nz, W, H } = this, out = new Float32Array(H.length), step = Math.max(this.dx, this.dz);
    const r1 = Math.max(1, Math.round(3 / step)), r2 = Math.max(2, Math.round(10 / step));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const h = H[j * W + i]; let occ = 0;
      for (const r of [r1, r2]) {
        const avg = (this.get(i + r, j) + this.get(i - r, j) + this.get(i, j + r) + this.get(i, j - r)) / 4;
        occ += clamp((avg - h) / (r * step) * 2.5, -0.5, 1);
      }
      out[j * W + i] = clamp(1 - occ * TERRAIN.cavityK, 0.45, 1.15);
    }
    return out;
  }
}

// ------------------------------------------------------------------ terrain layers
const NATURAL = { grass: ['meadow', 'dirt', 'mud'], meadow: ['grass', 'dirt', 'mud'], dirt: ['grass', 'gravel', 'mud'], mud: ['dirt', 'moss', 'mud'], forest_floor: ['moss', 'dirt', 'mud'], autumn_leaves: ['forest_floor', 'dirt', 'mud'],
  moss: ['forest_floor', 'dirt', 'mud'], sand: ['sand', 'gravel', 'sand_wet'], sand_wet: ['sand', 'gravel', 'sand_wet'], gravel: ['dirt', 'gravel', 'mud'], snow: ['snow', 'rock', 'rock'], ash: ['dirt', 'rock', 'mud'], rock: ['moss', 'gravel', 'rock'], cliff: ['rock', 'gravel', 'rock'] };
export const isNatural = id => !!NATURAL[id];
export const isGreen = id => id === 'grass' || id === 'meadow' || id === 'moss';

const ROCK = { mat: 'rock', slope: [(TERRAIN.rockFromDeg + TERRAIN.rockFullDeg) / 2, 90], slopeSoft: TERRAIN.rockFullDeg - TERRAIN.rockFromDeg, scale: 1.6 };
// Ready-made stacks. `water` adds a shore.
export const PRESETS = {
  meadow: [{ mat: 'grass' }, { mat: 'meadow', noise: { cover: 0.5, scale: 18, soft: 0.2 }, amount: 0.85 }, { mat: 'dirt', noise: 0.1, noiseScale: 9, amount: 0.7 }, ROCK],
  grass: [{ mat: 'grass' }, { mat: 'meadow', noise: 0.35, noiseScale: 16, amount: 0.6 }, ROCK],
  forest: [{ mat: 'forest_floor' }, { mat: 'moss', tint: '#4a6a2a', noise: { cover: 0.35, scale: 10, soft: 0.15 }, amount: 0.75 }, { mat: 'grass', tint: '#56702e', noise: { cover: 0.25, scale: 20, soft: 0.15 }, amount: 0.7 }, ROCK],
  autumn: [{ mat: 'autumn_leaves' }, { mat: 'forest_floor', noise: { cover: 0.4, scale: 10, soft: 0.15 }, amount: 0.85 }, { mat: 'grass', tint: '#8a8a3a', noise: 0.25, noiseScale: 18, amount: 0.8 }, ROCK],
  swamp: [{ mat: 'mud' }, { mat: 'dirt', noise: 0.5, noiseScale: 10, amount: 0.8 }, { mat: 'moss', noise: 0.35, noiseScale: 8, amount: 0.8 }, ROCK],
  beach: [{ mat: 'sand' }, { mat: 'grass', tint: '#8a9a50', noise: 0.2, noiseScale: 14, amount: 0.7 }, ROCK],
  mountain: [{ mat: 'grass' }, { mat: 'gravel', slope: [18, 90], slopeSoft: 8, amount: 0.7 }, { ...ROCK, slope: [28, 90] }, { mat: 'cliff', slope: [48, 90], slopeSoft: 10 }],
  snow: [{ mat: 'snow' }, { mat: 'rock', slope: [36, 90], slopeSoft: 10, scale: 1.6 }],
  dirt: [{ mat: 'dirt' }, { mat: 'gravel', noise: 0.3, noiseScale: 10, amount: 0.6 }, { mat: 'grass', noise: 0.25, noiseScale: 14, amount: 0.8 }, ROCK],
  garden: [{ mat: 'grass' }, { mat: 'meadow', noise: 0.25, noiseScale: 12, amount: 0.4 }, ROCK],
  village: [{ mat: 'grass' }, { mat: 'meadow', noise: { cover: 0.4, scale: 16, soft: 0.2 }, amount: 0.6 }, { mat: 'dirt', noise: 0.22, noiseScale: 12, amount: 0.85 }, ROCK],
};

function autoLayers(mat, o) {
  const N = NATURAL[mat]; if (!N || o.auto === false) return [{ mat }];
  const L = [{ mat }];
  // kept gentle: whoever asked for one surface should still mostly see that surface
  if (N[0] !== mat) L.push({ mat: N[0], noise: { cover: 0.4, scale: 16, soft: 0.2 }, amount: isGreen(mat) === isGreen(N[0]) ? 0.6 : 0.4 });
  if (o.flat !== true && mat !== 'rock' && mat !== 'cliff') {
    if (N[1] !== mat && mat !== 'snow') L.push({ mat: N[1], slope: [20, 90], slopeSoft: 10, amount: 0.6 });
    L.push({ ...ROCK });
  }
  return L;
}

const RULES = ['mask', 'fn', 'weight', 'where', 'at', 'slope', 'minSlope', 'maxSlope', 'steep', 'height', 'y', 'above', 'below', 'min', 'max', 'altitude', 'elevation', 'path', 'paths', 'circle', 'circles', 'disc', 'spot', 'spots', 'rect', 'rects', 'bounds', 'area', 'poly', 'polygon', 'noise', 'patches', 'patch', 'cover', 'coverage', 'shore', 'image', 'map', 'splat'];
const hasRule = l => RULES.some(k => l[k] !== undefined) || typeof l.amount === 'function';

// Slope thresholds in degrees. Values given as fractions (0..1) or radians are converted.
function slopeDeg(v, all) {
  if (v === null || v === undefined) return v;
  const vals = all.filter(x => typeof x === 'number' && x > 0 && Number.isFinite(x));
  if (vals.length && vals.every(x => x <= 1) && vals.some(x => x < 1)) return Math.acos(1 - v) * 180 / Math.PI; // 1 - normal.y
  if (vals.length && vals.every(x => x <= 1.6)) return v * 180 / Math.PI;
  return v;
}

// Normalises whatever the caller passed into a list of layer records.
export function layersOf(o = {}, resolve = id => id) {
  const R = id => resolve(id) || 'grass';
  let src = o.layers || o.materials || o.mats;
  const preset = o.preset || o.biome || (typeof src === 'string' ? src : null);
  if (typeof src === 'string') src = null;
  if (src && !Array.isArray(src) && typeof src === 'object') src = Object.entries(src).map(([mat, v]) => (typeof v === 'function' ? { mat, mask: v } : typeof v === 'number' ? { mat, noise: v } : { mat, ...v }));
  let L;
  const base = typeof o.mat === 'string' ? o.mat : typeof o.material === 'string' ? o.material : null;
  if (src?.length) {
    L = src.map(l => (typeof l === 'string' ? { mat: l } : Array.isArray(l) ? { mat: l[0], mask: l[1] } : { ...l, mat: l.mat || l.material || l.id || l.kind || l.type || l.name || l.tex || 'grass' }));
    if (base && hasRule(L[0]) && !o.splat && !o.paint && !o.weights) L.unshift({ mat: base });
    // bare names after the first get sensible places
    const bare = L.slice(1).every(l => !hasRule(l));
    if (bare && L.length > 1 && !o.splat && !o.paint && !o.weights && typeof o.mat !== 'function') {
      L.slice(1).forEach((l, i) => {
        const id = R(l.mat);
        if (id === 'rock' || id === 'cliff' || id === 'stone_rough') Object.assign(l, { slope: ROCK.slope, slopeSoft: ROCK.slopeSoft });
        else if ((id === 'sand' || id === 'sand_wet' || id === 'mud') && o.water != null) l.shore = id === 'sand' ? 1.6 : 0.8;
        else Object.assign(l, { noise: 0.35, noiseScale: 14 - i * 3, amount: l.amount ?? 0.85 });
      });
    }
  } else if (preset && PRESETS[preset]) L = PRESETS[preset].map(l => ({ ...l }));
  else if (typeof o.mat === 'function' || (!base && (typeof o.paint === 'function' || typeof o.weights === 'function'))) L = [];
  else L = autoLayers(R(base || 'grass'), o);
  if (L[0]) { for (const k of ['tint', 'scale', 'rough', 'wet', 'moss']) if (o[k] !== undefined && L[0][k] === undefined) L[0][k] = o[k]; }
  // automatic shore
  if (o.water != null && !src?.length && o.auto !== false && o.shore !== false && L[0] && NATURAL[R(L[0].mat)]) {
    const sh = typeof o.shore === 'string' ? o.shore : preset === 'beach' ? 'sand_wet' : NATURAL[R(L[0].mat)][2];
    if (preset === 'beach') L.splice(1, 0, { mat: 'grass', tint: '#8a9a50', above: o.water + 3, heightSoft: 1.5, noise: 0.6, amount: 0.8 }), L.splice(2, 1);
    const at = L.findIndex(l => l.slope);
    L.splice(at < 0 ? L.length : at, 0, { mat: sh, shore: TERRAIN.shoreM, wet: 0.5 });
  }
  for (const p of [].concat(o.paths || [], o.path ? [o.path] : [])) {
    const q = Array.isArray(p) ? { path: p } : { ...p, path: p.path || p.pts || p.points };
    L.push({ mat: o.pathMat || 'dirt', ...q });
  }
  return L.slice(0, TERRAIN.maxLayers).map((l, i) => ({ ...l, id: R(l.mat), i }));
}

const range = (v, lo, hi, soft) => (lo == null || lo === -Infinity ? 1 : smooth((v - lo) / soft + 0.5)) * (hi == null || hi === Infinity ? 1 : smooth((hi - v) / soft + 0.5));
const pair = (v, open) => (typeof v === 'number' ? [v, open] : Array.isArray(v) ? [v[0] ?? null, v[1] ?? null] : v && typeof v === 'object' ? [v.min ?? v.from ?? null, v.max ?? v.to ?? null] : [null, null]);

// Compiles a layer's rules into (x, z, y, slopeDeg) -> 0..1.
export function ruleOf(l, o = {}) {
  const seed = seedOf(o.seed, 7) + l.i * 31, parts = [];
  const soft = l.soft ?? l.blend ?? l.fade ?? l.edge ?? l.falloff;
  const fn = [l.mask, l.fn, l.weight, l.where, l.at, l.amount, l.cover].find(f => typeof f === 'function');
  if (fn) parts.push((x, z, y, s) => +fn(x, z, y, s) || 0);
  // slope
  let sl = l.slope ?? (l.steep !== undefined ? [l.steep === true ? TERRAIN.rockFromDeg : l.steep, null] : undefined);
  if (l.minSlope !== undefined || l.maxSlope !== undefined) sl = [l.minSlope ?? null, l.maxSlope ?? null];
  if (sl !== undefined) {
    let [a, b] = pair(sl, null); const all = [a, b]; a = slopeDeg(a, all); b = slopeDeg(b, all);
    const w = l.slopeSoft ?? (typeof soft === 'number' && soft > 1 ? soft : TERRAIN.slopeSoftDeg);
    if (a != null && a <= 0) a = null; if (b != null && b >= 89) b = null;
    parts.push((x, z, y, s) => (a != null && s < a - w) || (b != null && s > b + w) ? 0 : range(s + noise2(x * 0.15, z * 0.15, seed) * w * 0.5, a, b, w));
  }
  // height
  let hr = l.height ?? l.altitude ?? l.elevation ?? (typeof l.y === 'number' || Array.isArray(l.y) ? l.y : undefined);
  if (l.above !== undefined || l.below !== undefined || l.min !== undefined || l.max !== undefined) hr = [l.above ?? l.min ?? null, l.below ?? l.max ?? null];
  if (hr !== undefined && typeof hr !== 'function') {
    const [a, b] = pair(hr, null), w = l.heightSoft ?? (typeof soft === 'number' && sl === undefined ? soft : TERRAIN.heightSoftM);
    parts.push((x, z, y) => range(y + noise2(x * 0.1, z * 0.1, seed + 1) * w * 0.6, a, b, w));
  }
  if (l.shore !== undefined) {
    const wl = o.water ?? 0, up = l.shore === true ? TERRAIN.shoreM : l.shore;
    parts.push((x, z, y) => smooth((wl + up - y + noise2(x * 0.2, z * 0.2, seed + 2) * up * 0.4) / Math.max(0.3, up * 0.6) + 0.5));
  }
  // painted shapes add together
  const w = l.edge ?? (typeof soft === 'number' ? soft : TERRAIN.edgeSoftM), rough = l.wobble ?? l.jitter ?? Math.min(1, w * 0.8), reach = w + rough * 1.6;
  const shapes = [];
  const paths = [].concat(l.paths || [], l.path ? [l.path] : []);
  for (const p of paths) { const pts = Array.isArray(p) ? p : p.pts || p.points || p.path, hw = ((p.width ?? p.w ?? l.width ?? l.w ?? 3)) / 2; if (pts?.length > 1) { const P = pts.map(xz), bb = [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))], m = hw + reach; shapes.push((x, z) => (x < bb[0] - m || z < bb[1] - m || x > bb[2] + m || z > bb[3] + m ? Infinity : distToPath(x, z, P) - hw)); } }
  for (const c of [].concat(l.circles || [], l.spots || [], l.circle ? [l.circle] : [], l.disc ? [l.disc] : [], l.spot ? [l.spot] : [])) {
    const [cx, cz, r] = Array.isArray(c) ? (c.length === 4 ? [c[0], c[2], c[3]] : c) : [c.x ?? c.pos?.[0], c.z ?? c.pos?.[c.pos.length - 1], c.r ?? c.radius];
    shapes.push((x, z) => Math.hypot(x - cx, z - cz) - (r ?? 5));
  }
  for (const r of [].concat(l.rects || [], l.rect ? [l.rect] : [], l.bounds ? [l.bounds] : [], Array.isArray(l.area) && typeof l.area[0] === 'number' ? [l.area] : [])) {
    const [x0, z0, x1, z1] = rectOf({ bounds: r });
    shapes.push((x, z) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz); });
  }
  const poly = l.poly || l.polygon || (Array.isArray(l.area) && Array.isArray(l.area[0]) ? l.area : null);
  if (poly?.length > 2) { const ring = [...poly, poly[0]]; shapes.push((x, z) => distToPath(x, z, ring) * (inPoly(x, z, poly) ? -1 : 1)); }
  if (shapes.length) parts.push((x, z) => { let d = Infinity; for (const s of shapes) d = Math.min(d, s(x, z)); if (d > reach) return 0; if (d < -reach) return 1; return smooth(0.5 - (d + (rough ? fbm2(x * 0.35, z * 0.35, 2, seed + 3) * rough * 1.6 : 0)) / Math.max(0.05, w)); });
  // noise patches
  const nz = l.noise ?? l.patches ?? l.patch ?? l.coverage ?? (typeof l.cover === 'number' ? l.cover : undefined);
  if (nz !== undefined && nz !== false) {
    const cfg = typeof nz === 'object' ? nz : {}, cov = clamp(typeof nz === 'number' ? nz : cfg.cover ?? cfg.amount ?? cfg.coverage ?? 0.4), sc = 1 / (l.noiseScale ?? cfg.scale ?? cfg.size ?? l.patchSize ?? 14);
    const t = 0.5 + Math.sign(0.5 - cov) * Math.abs(0.5 - cov) ** 1.25 * 1.05, e = cfg.soft ?? 0.08;
    parts.push((x, z) => smooth((n01(x * sc, z * sc, seed + 4) - t) / (e * 2) + 0.5));
  }
  const img = l.image || l.map || l.splat;
  if (img?.data) parts.push((x, z) => sampleImage(img, o.bounds, x, z, l.channel ?? 0));
  const k = typeof l.amount === 'number' ? l.amount : typeof l.opacity === 'number' ? l.opacity : typeof l.strength === 'number' ? l.strength : typeof l.weight === 'number' ? l.weight : 1;
  const inv = !!l.invert;
  if (!parts.length) return () => k;
  return (x, z, y, s) => { let v = 1; for (const p of parts) { v *= clamp(p(x, z, y, s)); if (v <= 0.002) { v = 0; break; } } return (inv ? 1 - v : v) * k; };
}

export function sampleImage(img, b, x, z, ch = 0) {
  const W = img.width, H = img.height, d = img.data, n = img.channels || Math.round(d.length / (W * H)) || 4;
  const u = clamp((x - b[0]) / (b[2] - b[0])) * (W - 1), v = clamp((z - b[1]) / (b[3] - b[1])) * (H - 1);
  const i = Math.min(W - 2, Math.floor(u)), j = Math.min(H - 2, Math.floor(v)), fu = u - i, fv = v - j, k = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 1 / 255 : 1;
  const g = (a, c) => d[(c * W + a) * n + Math.min(ch, n - 1)];
  return ((g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv) * k;
}

// Bakes layer weights over the field. Returns { layers, w: Float32Array(n*n*L), n }.
export function bakeSplat(o, field, n, resolve = id => id) {
  const b = field.b, ctx = { ...o, bounds: b };
  let L = layersOf({ ...o, flat: field.hi - field.lo < 0.5 }, resolve);
  const paint = typeof o.paint === 'function' ? o.paint : typeof o.mat === 'function' ? o.mat : typeof o.weights === 'function' ? o.weights : null;
  const W = TERRAIN.maxLayers, tmp = new Float32Array(n * n * W);
  const pos = (i, j) => [b[0] + ((i + 0.5) / n) * (b[2] - b[0]), b[1] + ((j + 0.5) / n) * (b[3] - b[1])];
  const e = Math.max(field.dx, field.dz, 0.5);
  const slopeAt = (x, z) => Math.atan(Math.hypot(field.at(x + e, z) - field.at(x - e, z), field.at(x, z + e) - field.at(x, z - e)) / (2 * e)) * 180 / Math.PI;
  const splat = o.splat?.data ? o.splat : null;
  let painted = false;
  if (paint || splat) {
    painted = true;
    const index = new Map(L.map((l, i) => [l.id, i]));
    const given = L.length;
    const idx = id => { const r = resolve(id) || 'grass'; if (!index.has(r)) { if (L.length >= W) return 0; index.set(r, L.length); L.push({ mat: r, id: r, i: L.length }); } return index.get(r); };
    const rules = L.map(l => (hasRule(l) ? ruleOf(l, ctx) : null));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [x, z] = pos(i, j), y = field.at(x, z), s = slopeAt(x, z), q = (j * n + i) * W;
      let v = splat ? null : paint(x, z, y, s);
      if (splat) { for (let k = 0; k < given; k++) tmp[q + k] = sampleImage(splat, b, x, z, k); }
      else if (typeof v === 'string') tmp[q + idx(v)] = 1;
      else if (typeof v === 'number') tmp[q + clamp(Math.round(v), 0, Math.max(0, given - 1))] = 1;
      else if (v && v.length !== undefined) for (let k = 0; k < Math.min(v.length, given); k++) tmp[q + k] = Math.max(0, v[k] || 0);
      else if (v && typeof v === 'object') for (const k in v) tmp[q + idx(k)] += Math.max(0, v[k] || 0);
      else tmp[q] = 1;
      let sum = 0; for (let k = 0; k < W; k++) sum += tmp[q + k];
      if (sum <= 1e-5) tmp[q] = 1; else for (let k = 0; k < W; k++) tmp[q + k] /= sum;
      for (let k = 1; k < given; k++) if (rules[k]) { const a = rules[k](x, z, y, s); if (a > 0) { for (let m = 0; m < W; m++) tmp[q + m] *= 1 - a; tmp[q + k] += a; } }
    }
    if (!L.length) L.push({ mat: 'grass', id: 'grass', i: 0 });
  } else {
    const rules = L.map((l, i) => (i ? ruleOf(l, ctx) : null));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = (j * n + i) * W; tmp[q] = 1;
      if (L.length < 2) continue;
      const [x, z] = pos(i, j), y = field.at(x, z), s = slopeAt(x, z);
      for (let k = 1; k < L.length; k++) { const a = rules[k](x, z, y, s); if (a > 0.002) { for (let m = 0; m < k; m++) tmp[q + m] *= 1 - a; tmp[q + k] = a; } }
    }
  }
  // soften the stair steps left by id painting
  if (painted && !splat && o.soften !== false) blur(tmp, n, W, Math.max(1, Math.round(0.6 / ((b[2] - b[0]) / n))));
  // drop layers that never show
  const keep = L.map((l, k) => { for (let q = k; q < tmp.length; q += W) if (tmp[q] > 0.02) return true; return false; });
  if (!keep.some(Boolean)) keep[0] = true;
  const map = []; L.forEach((l, k) => { if (keep[k]) map.push(k); });
  const M = map.length, w = new Float32Array(n * n * M);
  for (let p = 0; p < n * n; p++) { let s = 0; for (let k = 0; k < M; k++) s += (w[p * M + k] = tmp[p * W + map[k]]); if (s > 0) for (let k = 0; k < M; k++) w[p * M + k] /= s; else w[p * M] = 1; }
  const layers = map.map((k, i) => ({ ...L[k], i }));
  const S = { layers, w, n, M, b };
  S.weights = (x, z) => { const i = clamp(Math.floor(((x - b[0]) / (b[2] - b[0])) * n), 0, n - 1), j = clamp(Math.floor(((z - b[1]) / (b[3] - b[1])) * n), 0, n - 1); return w.subarray((j * n + i) * M, (j * n + i + 1) * M); };
  S.matAt = (x, z) => { const v = S.weights(x, z); let bi = 0; for (let k = 1; k < M; k++) if (v[k] > v[bi]) bi = k; return layers[bi].id; };
  S.cover = (x, z, test) => { const v = S.weights(x, z); let s = 0; for (let k = 0; k < M; k++) if (test(layers[k].id, layers[k])) s += v[k]; return s; };
  return S;
}

function blur(a, n, W, r) {
  r = Math.min(r, 4); const t = new Float32Array(a.length);
  const pass = (src, dst, sx, sy) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < W; k++) { let s = 0; for (let d = -r; d <= r; d++) { const ii = clamp(i + d * sx, 0, n - 1), jj = clamp(j + d * sy, 0, n - 1); s += src[(jj * n + ii) * W + k]; } dst[(j * n + i) * W + k] = s / (2 * r + 1); } };
  pass(a, t, 1, 0); pass(t, a, 0, 1);
}
