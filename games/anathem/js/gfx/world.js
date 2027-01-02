// Turns a layout into merged, lit geometry: kit pieces, terrain, water, air.
import * as THREE from './three.js';
import { kit, tex } from './assets.js';
import { material, groundMaterial, G, patch, shaped } from './materials.js';
import { analyse, corner, covered, Probes, DEPTH, FAR } from '../../core/relief.js';
import { rng, hash, smooth, clamp } from '../../core/util.js';
import { decalSheet, bevelBox, mouldings, plan, contactTexture } from './dress.js';

const SCALE = { ashlar: 3, block: 3, flag: 3, cobble: 2.5, marble: 2.5, mosaic: 3, rock: 5, basalt: 4, planks: 2.5, wood: 1.5, slate: 3, tiles: 3, brick: 3, rust: 2, concrete: 4, plaster: 3, cloth: 1, panel: 4, wall: 3, rubble: 3, gravel: 2, asphalt: 4, grass: 3, snow: 4 };
const DECALS = ['dial', 'chalk', 'stained', 'proof', 'window', 'screen', 'sign', 'fresco', 'page', 'lattice', 'stars', 'rug', 'tile', 'hull', 'facade', 'glyph'];
const NOCAST = new Set(['glow', 'lit', 'glass', 'water']);
// Metal on small fittings stays plain; only broad panels are plated.
const PLATED = new Set(['machine', 'bulkhead', 'trussdeck', 'crawler', 'sledge', 'console', 'reactor', 'valve', 'mirror', 'blockhouse', 'casino', 'shack', 'drummon', 'hedron', 'orbstack', 'capsule', 'cornerstone', 'monyafeek']);

// ---------------------------------------------------------------- value noise
function vnoise(seed) {
  const H = (x, y) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
  return (x, y, o = 4) => { let a = 0.5, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * n(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; a *= 0.5; } return s / t; };
}

export function terrainFn(L) {
  const g = L.ground, n = vnoise(hash(L.id)), n2 = vnoise(hash(L.id) + 1);
  const height = (x, z) => {
    const d = Math.hypot(x, z); let y = 0;
    const k = smooth(g.flat, g.flat + (g.size > 1000 ? 500 : 260), d);
    if (g.hills) {
      let e = n(x * 0.004 + 5, z * 0.004, 5);
      if (g.peaks) { const r = 1 - Math.abs(n(x * 0.006, z * 0.006, 5) * 2 - 1); e = e * 0.5 + r * r * 0.9; }
      if (g.mesa) e = smooth(0.45, 0.55, e) * 0.8 + e * 0.3;
      y = (e - 0.25) * g.hills * 1.6 * k * k + (n2(x * 0.05, z * 0.05, 2) - 0.5) * 1.5 * smooth(g.flat * 0.7, g.flat * 1.5, d);
      y = Math.max(y, -2 * k);
    }
    if (g.river !== undefined) y -= 4 * (1 - smooth(5, 11, Math.abs(z - g.river - Math.sin(x * 0.02) * 6 * smooth(20, 80, Math.abs(x)))));
    if (g.shore !== undefined) { const s = smooth(g.shore, g.shore - 3, z) * (1 - smooth(500, 700, -z) ) ; const bay = 1 - smooth(250, 400, Math.abs(x)); y = y * (1 - s * bay) - 8 * s * bay; }
    if (g.crater) { y += 9 * smooth(g.crater + 2, g.crater + 6, d) + (n(x * 0.02, z * 0.02) - 0.4) * 14 * smooth(60, 150, d) - 30 * smooth(250, 400, d); }
    if (g.volcano) { const [vx, vz] = g.volcano, vd = Math.hypot(x - vx, z - vz), R = 300; if (vd < R) { const t = 1 - vd / R; let c = 260 * Math.pow(t, 1.7); const ridge = n(Math.atan2(z - vz, x - vx) * 5 + 20, vd * 0.012, 4); c *= 0.8 + 0.4 * ridge; if (vd < 28) c = 260 * Math.pow(1 - 28 / R, 1.7) - (28 - vd) * 1.5; y = Math.max(y, c - 10); } }
    if (g.island) { y = -12 * smooth(g.island - 3, g.island + 14, d) + (n(x * 0.1, z * 0.1, 2) - 0.5) * smooth(g.island - 6, g.island, d); const rim = smooth(g.rim * 0.55, g.rim * 1.1, d + (n(x * 0.01, z * 0.01, 3) - 0.5) * 120); y += rim * (35 + 70 * n(x * 0.012 + 4, z * 0.012, 5)); }
    return y + (g.y || 0);
  };
  const mix = (x, z, y, slope) => {
    let m = smooth(0.5, 0.68, n2(x * 0.06, z * 0.06, 3)) * 0.8;
    const d = Math.hypot(x, z);
    if (g.path) m = Math.max(m * 0.7, 1 - smooth(1.5, 3.5, Math.abs(x - Math.sin(z * 0.08) * 3 * (L.id === 'gate' ? 0 : 1)) ) ) * (L.id === 'wilds' ? 0.6 : 1);
    if (L.id === 'gate') m = Math.max(1 - smooth(3, 4.5, Math.abs(x)), smooth(0.6, 0.75, n2(x * 0.06, z * 0.06, 3)) * 0.3);
    if (g.plaza) m = Math.max(1 - smooth(g.plaza, g.plaza + 1.5, d), (1 - smooth(1.5, 3, Math.abs(x))) , smooth(0.62, 0.8, n2(x * 0.06, z * 0.06, 3)) * 0.4);
    if (g.crater) m = clamp(m + smooth(g.crater - 8, g.crater, d) * 0.8 - smooth(g.crater + 6, g.crater + 20, d), 0, 1);
    if (g.island) m = smooth(0.45, 0.6, n2(x * 0.08, z * 0.08, 3));
    return clamp(m + slope * 2 * (g.plaza || L.id === 'gate' ? 0 : 1), 0, 1);
  };
  return { height, mix, n };
}

// ---------------------------------------------------------------- geometry accumulation
class Batch {
  constructor(shape = false) { this.parts = new Map(); this.shape = shape; this.placed = []; }
  get(mat) { let b = this.parts.get(mat); if (!b) this.parts.set(mat, b = { chunks: [], nv: 0, ni: 0, shaped: false }); return b; }
  add(mat, pos, nrm, uv, col, idx, rel = null) { const b = this.get(mat), c = { pos, nrm, uv, col, idx, rel, mat }; b.chunks.push(c); b.nv += pos.length / 3; b.ni += idx.length; if (rel) b.shaped = true; return c; }
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function matrixOf(it) {
  _e.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); _q.setFromEuler(_e);
  const s = it.s ?? 1; Array.isArray(s) ? _s.set(...s) : _s.setScalar(s);
  return _m.compose(_p.set(it.x, it.y, it.z), _q, _s);
}

const SOFT = new Set(['leaf', 'glow', 'glass', 'lit', 'water', 'decal', 'grime']);
const solid = m => !SOFT.has(m);
const shapes = new Map();
// The relief analysis of a mesh, remembered between scenes.
function shapeOf(key, pc, ground = true) {
  let R = key && shapes.get(key); if (R) return R;
  const mat = new Array(pc.index.length / 3); for (const g of pc.groups) mat.fill(g.mat, g.start / 3, (g.start + g.count) / 3);
  R = analyse({ pos: pc.pos, nrm: pc.nrm, index: pc.index, mat }, { solid, ground });
  // corners that agree on their edges may share a vertex
  R.sig = new Array(R.nt); const ids = new Map();
  for (let t = 0; t < R.nt; t++) {
    const k = R.kind[t] === 1 ? `${R.facet[t]}:${R.pick[t * 4]},${R.pick[t * 4 + 1]},${R.pick[t * 4 + 2]},${R.pick[t * 4 + 3]}` : R.kind[t] === 2 ? 'c' + Math.round(Math.log2(R.limit[t] + 1e-3) * 2) : 'n';
    let i = ids.get(k); if (i === undefined) ids.set(k, i = ids.size); R.sig[t] = i;
  }
  R.nsig = ids.size; R.used = new Map();
  for (let i = 0; i < R.pick.length; i++) { const k = R.pick[i]; if (k >= 0 && (DEPTH[mat[i >> 2]] || 0) >= 0.012) R.used.set(k >> 1, DEPTH[mat[i >> 2]]); }
  if (key) shapes.set(key, R);
  return R;
}

// Splits the triangles of one group so each carries its own relief data.
function carve(pc, g, R, opt) {
  let L = (R.cut ||= new Map()).get(g.start);
  if (!L) {
    const map = new Map(), src = [], tri = [], idx = new Uint32Array(g.count);
    for (let i = 0; i < g.count; i++) {
      const t = ((g.start + i) / 3) | 0, v = pc.index[g.start + i], key = v * R.nsig + R.sig[t]; let o = map.get(key);
      if (o === undefined) { map.set(key, o = src.length); src.push(v); tri.push(t); }
      idx[i] = o;
    }
    R.cut.set(g.start, L = { src, tri, idx, base: null });
  }
  const fill = o2 => {
    const rel = new Float32Array(L.src.length * 8), p = [0, 0, 0];
    for (let o = 0; o < L.src.length; o++) {
      const v = L.src[o], t = L.tri[o]; p[0] = pc.pos[v * 3]; p[1] = pc.pos[v * 3 + 1]; p[2] = pc.pos[v * 3 + 2];
      corner(R, t, v, p, rel, o * 8, { ...o2, ref: pc.index[t * 3] });
    }
    return rel;
  };
  L.base ||= fill({ scale: 1 });
  const rel = L.base.slice(), s = opt.scale, e = opt.e;
  for (let o = 0; o < L.src.length; o++) {
    const i = o * 8, t = L.tri[o];
    if (R.kind[t] === 1) {
      for (let k = 0; k < 4; k++) {
        const c = R.pick[t * 4 + k]; if (c < 0) continue;
        if (opt.off.has(c >> 1)) { rel[i + k] = FAR; rel[i + 7] &= ~(1 << k); } else rel[i + k] = Math.min(FAR, rel[i + k] * s);
      }
      rel[i + 4] *= s;
    } else if (R.kind[t] === 2) {
      const x = rel[i], y = rel[i + 1], z = rel[i + 2], a = e[0] * x + e[4] * y + e[8] * z, b = e[1] * x + e[5] * y + e[9] * z, c = e[2] * x + e[6] * y + e[10] * z, l = Math.hypot(a, b, c) || 1;
      rel[i] = a / l; rel[i + 1] = b / l; rel[i + 2] = c / l; rel[i + 3] /= s; rel[i + 4] *= s; rel[i + 5] /= s;
    }
  }
  return { src: L.src, idx: L.idx, rel };
}

function addPiece(batch, pc, it) {
  const m = matrixOf(it).clone(), e = m.elements; _n.getNormalMatrix(m); const ne = _n.elements.slice();
  const tint = it.tint !== undefined ? _c.set(it.tint) : null, tr = tint ? tint.r : 1, tg = tint ? tint.g : 1, tb = tint ? tint.b : 1;
  const remap = new Int32Array(pc.nv);
  const R = batch.shape && !it.far && !it.small && pc.groups.some(g => shaped(it.swap?.[g.mat] || g.mat)) ? shapeOf(pc.name, pc) : null;
  const sc = Array.isArray(it.s) ? (it.s[0] + it.s[1] + it.s[2]) / 3 : it.s ?? 1;
  const placed = R && { pc, R, m, scale: sc, chunks: [], opt: { scale: sc, off: new Set(), e } };
  if (placed) batch.placed.push(placed);
  for (const g of pc.groups) {
    let mat = it.swap?.[g.mat] || g.mat;
    if (mat === 'metal' && !PLATED.has(pc.name)) mat = 'iron';
    let idx, src, rel = null;
    if (R && shaped(mat)) ({ src, idx, rel } = carve(pc, g, R, placed.opt));
    else {
      remap.fill(-1); src = []; idx = new Uint32Array(g.count);
      for (let i = 0; i < g.count; i++) { const v = pc.index[g.start + i]; if (remap[v] < 0) { remap[v] = src.length; src.push(v); } idx[i] = remap[v]; }
    }
    const nv = src.length, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 4);
    const only = it.k === 'banner' || it.k === 'mobe' || it.k === 'canopy' ? (it.k === 'banner' ? 'cloth' : it.k === 'mobe' ? 'plain' : 'glow') : null;
    const T = !only || only === g.mat;
    for (let o = 0; o < nv; o++) {
      const v = src[o];
      const x = pc.pos[v * 3], y = pc.pos[v * 3 + 1], z = pc.pos[v * 3 + 2];
      pos[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = pc.nrm[v * 3], b = pc.nrm[v * 3 + 1], c = pc.nrm[v * 3 + 2];
      let nx = ne[0] * a + ne[3] * b + ne[6] * c, ny = ne[1] * a + ne[4] * b + ne[7] * c, nz = ne[2] * a + ne[5] * b + ne[8] * c; const l = Math.hypot(nx, ny, nz) || 1;
      nrm[o * 3] = nx / l; nrm[o * 3 + 1] = ny / l; nrm[o * 3 + 2] = nz / l;
      uv[o * 2] = pc.uv[v * 2]; uv[o * 2 + 1] = pc.uv[v * 2 + 1];
      col[o * 4] = pc.col[v * 4] / 127 * (T ? tr : 1); col[o * 4 + 1] = pc.col[v * 4 + 1] / 127 * (T ? tg : 1); col[o * 4 + 2] = pc.col[v * 4 + 2] / 127 * (T ? tb : 1); col[o * 4 + 3] = pc.col[v * 4 + 3] / 255;
    }
    const c = batch.add(mat, pos, nrm, uv, col, idx, rel);
    if (rel) placed.chunks.push({ c, g });
  }
}

// Where two placed things meet, the edges between them are no longer outer edges.
function joinSeams(batch, floor) {
  if (!batch.shape) return;
  const G = new Probes(1.5), owner = new Map(), boxes = [];
  batch.placed.forEach((P, i) => { P.id = i; for (const { c } of P.chunks) owner.set(c, i); });
  const groups = new Map(); let n = batch.placed.length;
  for (const [mat, b] of batch.parts) if (solid(mat)) for (const c of b.chunks) { const id = owner.get(c) ?? n++; (groups.get(id) || groups.set(id, []).get(id)).push(c); }
  for (const [id, cs] of groups) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const c of cs) {
      for (let i = 0; i < c.pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = c.pos[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      for (let i = 0; i < c.idx.length; i += 3) G.add(c.pos, c.idx[i], c.idx[i + 1], c.idx[i + 2], id);
    }
    boxes.push({ id, lo, hi });
  }
  const v = new THREE.Vector3(); let cur;
  const pt = a => v.fromArray(a).applyMatrix4(cur.m).toArray(), dir = a => v.fromArray(a).transformDirection(cur.m).toArray();
  const byId = new Map(boxes.map(b => [b.id, b]));
  for (const P of batch.placed) {
    cur = P; const me = byId.get(P.id); if (!me) continue;
    const others = boxes.filter(b => b !== me && [0, 1, 2].every(k => b.lo[k] < me.hi[k] + 0.2 && b.hi[k] > me.lo[k] - 0.2));
    for (const [id, d] of P.R.used) {
      const E = P.R.edges[id], a = pt(E.pa), b = pt(E.pb), out = dir(E.out);
      const near = others.filter(o => [0, 1, 2].every(k => o.lo[k] < Math.max(a[k], b[k]) + 0.15 && o.hi[k] > Math.min(a[k], b[k]) - 0.15));
      const low = floor !== null && Math.min(a[1], b[1]) < floor + 0.06;
      if (!near.length && !low) continue;
      const nn = dir(E.n);
      for (const s of E.len * P.scale > 1.5 ? [0.2, 0.5, 0.8] : [0.5]) {
        const m = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
        if ((low && m[1] < floor + 0.06 && (out[1] < -0.3 || nn[1] < -0.5)) || (near.some(o => [0, 1, 2].every(k => m[k] > o.lo[k] - 0.15 && m[k] < o.hi[k] + 0.15)) && covered(G, m, nn, out, d, P.id))) { P.opt.off.add(id); break; }
      }
    }
    if (P.opt.off.size) for (const { c, g } of P.chunks) c.rel = carve(P.pc, g, P.R, P.opt).rel;
  }
}

// Simple generated solids with world-scaled UVs, subdivided so baked light has vertices to live on.
// Solids made of several parts are gathered first so that their shared edges are known.
let gather = null;
function addGeo(batch, mat, geo, it, { ao = 1, keepUv = false } = {}) {
  const m = matrixOf({ ...it, s: 1 }); geo.applyMatrix4(m);
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, nv = P.count, sc = SCALE[mat] || 2;
  const uv = new Float32Array(nv * 2), col = new Float32Array(nv * 4); _c.set(it.tint ?? 0xffffff);
  for (let i = 0; i < nv; i++) {
    if (keepUv) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
    else { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (ay > ax && ay > az) { uv[i * 2] = x / sc; uv[i * 2 + 1] = -z / sc; } else if (it.k === '#cyl' && it.n > 8) { uv[i * 2] = U.getX(i) * Math.max(1, Math.round(it.r * 6.283 / sc)); uv[i * 2 + 1] = y / sc; }
      else { uv[i * 2] = (ax > az ? z : x) / sc; uv[i * 2 + 1] = y / sc; } }
    col.set([_c.r, _c.g, _c.b, typeof ao === 'function' ? ao(P.getX(i), P.getY(i), P.getZ(i)) : ao], i * 4);
  }
  const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: nv }, (_, i) => i);
  if (gather && batch.shape && shaped(mat)) { gather.push({ mat, pos: P.array, nrm: N.array, uv, col, idx }); return; }
  batch.add(mat, P.array, N.array, uv, col, idx);
}
function release(batch, parts) {
  if (!parts.length) return;
  let nv = 0, ni = 0; for (const p of parts) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pc = { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), index: new Uint32Array(ni), groups: [] }, uv = new Float32Array(nv * 2), col = new Float32Array(nv * 4);
  let o = 0, io = 0;
  for (const p of parts) {
    pc.pos.set(p.pos, o * 3); pc.nrm.set(p.nrm, o * 3); uv.set(p.uv, o * 2); col.set(p.col, o * 4);
    for (let i = 0; i < p.idx.length; i++) pc.index[io + i] = p.idx[i] + o;
    pc.groups.push({ mat: p.mat, start: io, count: p.idx.length }); o += p.pos.length / 3; io += p.idx.length;
  }
  const R = shapeOf(null, pc, false), P = { pc, R, m: new THREE.Matrix4(), scale: 1, chunks: [], opt: { scale: 1, off: new Set(), e: new THREE.Matrix4().elements } };
  batch.placed.push(P);
  for (const g of pc.groups) {
    const { src, idx, rel } = carve(pc, g, R, P.opt), n = src.length, A = new Float32Array(n * 3), B = new Float32Array(n * 3), C = new Float32Array(n * 2), D = new Float32Array(n * 4);
    src.forEach((v, i) => { for (let k = 0; k < 3; k++) { A[i * 3 + k] = pc.pos[v * 3 + k]; B[i * 3 + k] = pc.nrm[v * 3 + k]; } for (let k = 0; k < 2; k++) C[i * 2 + k] = uv[v * 2 + k]; for (let k = 0; k < 4; k++) D[i * 4 + k] = col[v * 4 + k]; });
    P.chunks.push({ c: batch.add(g.mat, A, B, C, D, idx, rel), g });
  }
}

function disc(r, y, n, rings, inner = 0, down = false) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = inner + (r - inner) * j / rings; pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr); nrm.push(0, down ? -1 : 1, 0); uv.push(0, 0); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; down ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

function primitive(batch, it, L, fine) {
  gather = it.plain ? null : []; try { solidOf(batch, it, L, fine); } finally { const g = gather; gather = null; if (g) release(batch, g); }
}
function solidOf(batch, it, L, fine) {
  const seg = (len, max = 24) => clamp(Math.ceil(len / (fine ? 1.5 : 4)), 1, max);
  const edgeAO = (x, y, z) => { const R = L.room; if (!R) return 1; const d = R.r ? R.r - Math.hypot(x, z) : Math.min(R.w - Math.abs(x), R.d - Math.abs(z)); return 0.55 + 0.45 * smooth(0, 3, d); };
  if (it.k === '#box') {
    const big = it.w * it.d > 30 || it.w * it.h > 30 || it.d * it.h > 30;
    const thin = Math.min(it.w, it.h, it.d);
    let g;
    if (!big && fine && !it.plain && thin >= 0.06 && it.mat !== 'glow' && it.mat !== 'water') g = bevelBox(it.w, it.h, it.d, clamp(thin * 0.08, 0.012, 0.05));
    else { g = new THREE.BoxGeometry(it.w, it.h, it.d, big ? seg(it.w) : 1, big ? seg(it.h, 8) : 1, big ? seg(it.d) : 1); g.translate(0, it.h / 2, 0); }
    addGeo(batch, it.mat, g, it, { ao: it.floor ? edgeAO : 1 });
  } else if (it.k === '#cyl') {
    const n = it.n || 16;
    if (it.ring) {
      addGeo(batch, it.mat, disc(it.r, it.h, n, 1, it.ring), it); addGeo(batch, it.mat, disc(it.r, 0, n, 1, it.ring, true), it);
      const w = new THREE.CylinderGeometry(it.ring, it.ring, it.h, n, 1, true); flip(w); w.translate(0, it.h / 2, 0); addGeo(batch, it.mat, w, it);
      const o = new THREE.CylinderGeometry(it.r, it.r, it.h, n, 1, true); o.translate(0, it.h / 2, 0); addGeo(batch, it.mat, o, it);
    } else if (it.h < 1 && it.r > 2 && !it.rx) {
      addGeo(batch, it.mat, disc(it.r, it.roof ? 0 : it.h, n, it.r > 5 ? (fine ? 12 : 5) : 2, 0, !!it.roof), it, { ao: it.floor ? edgeAO : 1 });
      if (!it.roof && it.h > 0.2) { const o = new THREE.CylinderGeometry(it.r, it.r, it.h, n, 1, true); o.translate(0, it.h / 2, 0); addGeo(batch, it.mat, o, it); }
    } else {
      let g = new THREE.CylinderGeometry(it.r, it.r, it.h, n, it.h > 6 && !it.rx ? 6 : 1); if (n <= 8) { g = g.toNonIndexed(); g.computeVertexNormals(); }
      g.translate(0, it.h / 2, 0); addGeo(batch, it.mat, g, it);
    }
  } else if (it.k === '#ball') addGeo(batch, it.mat, new THREE.SphereGeometry(it.r, 24, 16), it);
  else if (it.k === '#gable') {
    const s = new THREE.Shape([new THREE.Vector2(-it.w / 2, 0), new THREE.Vector2(it.w / 2, 0), new THREE.Vector2(0, it.h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: it.d, bevelEnabled: false }); g.translate(0, 0, -it.d / 2); addGeo(batch, it.mat, g, it);
  } else if (it.k === '#decal') {
    const i = DECALS.indexOf(it.name), u0 = (i % 4) / 4, v0 = 1 - ((i >> 2) + 1) / 4, g = new THREE.PlaneGeometry(it.w, it.h), U = g.attributes.uv;
    for (let k = 0; k < 4; k++) U.setXY(k, u0 + 0.004 + U.getX(k) * 0.242, v0 + 0.004 + U.getY(k) * 0.242);
    addGeo(batch, it.lit ? 'lit' : 'decal', g, it, { keepUv: true });
  } else if (it.k === '#dome') {
    const top = it.oculus ? Math.asin(it.oculus / it.r) : 0;
    const g = new THREE.SphereGeometry(it.r, 48, 12, 0, Math.PI * 2, top, Math.PI / 2 - top); g.scale(1, it.h / it.r, 1); flip(g);
    addGeo(batch, it.mat, g, { ...it, tint: it.tint ?? 0xd8ccb8 });
    for (let i = 0; i < it.n; i++) {
      const a = (i + 0.5) / it.n * Math.PI * 2, pts = [];
      for (let j = 0; j <= 10; j++) { const t = Math.PI / 2 - (Math.PI / 2 - Math.max(top, 0.05)) * j / 10; pts.push(new THREE.Vector3(Math.sin(a) * Math.sin(t) * (it.r - 0.3), Math.cos(t) * (it.h - 0.2), Math.cos(a) * Math.sin(t) * (it.r - 0.3))); }
      addGeo(batch, 'ashlar', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.28, 5), it);
    }
    if (it.oculus) { const t = new THREE.TorusGeometry(it.oculus, 0.35, 6, 32); t.rotateX(Math.PI / 2); t.translate(0, Math.cos(top) * it.h, 0); addGeo(batch, 'brass', t, it); }
  }
}
function flip(g) {
  const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 2]; I[i + 2] = t; }
  const N = g.attributes.normal.array; for (let i = 0; i < N.length; i++) N[i] *= -1;
}

function bakeLights(pos, nrm, lights) {
  const n = pos.length / 3, out = new Float32Array(n * 3);
  const ls = lights.map(l => ({ ...l, c: new THREE.Color(l.color) }));
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let r = 0, g = 0, b = 0;
    for (const l of ls) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.range * l.range; if (d2 > R2) continue;
      const d = Math.sqrt(d2) + 1e-3, nd = Math.max(0, (dx * nrm[i * 3] + dy * nrm[i * 3 + 1] + dz * nrm[i * 3 + 2]) / d) * 0.8 + 0.2;
      const f = (1 - d2 / R2) ** 2 / (1 + d2 * 0.12) * nd * l.i * 1.6; r += l.c.r * f; g += l.c.g * f; b += l.c.b * f;
    }
    out[i * 3] = r; out[i * 3 + 1] = g; out[i * 3 + 2] = b;
  }
  return out;
}

function toGeometry(b, lights) {
  const pos = new Float32Array(b.nv * 3), nrm = new Float32Array(b.nv * 3), uv = new Float32Array(b.nv * 2), col = new Float32Array(b.nv * 4), idx = new (b.nv > 65535 ? Uint32Array : Uint16Array)(b.ni);
  let o = 0, io = 0;
  for (const c of b.chunks) { pos.set(c.pos, o * 3); nrm.set(c.nrm, o * 3); uv.set(c.uv, o * 2); col.set(c.col, o * 4); for (let i = 0; i < c.idx.length; i++) idx[io + i] = c.idx[i] + o; o += c.pos.length / 3; io += c.idx.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('bake', new THREE.BufferAttribute(bakeLights(pos, nrm, lights), 3));
  if (b.shaped) {
    const E = new Float32Array(b.nv * 4), S = new Float32Array(b.nv * 4); o = 0;
    for (const c of b.chunks) for (let i = 0; i < c.pos.length / 3; i++, o++) {
      if (c.rel) for (let k = 0; k < 4; k++) { E[o * 4 + k] = c.rel[i * 8 + k]; S[o * 4 + k] = c.rel[i * 8 + 4 + k]; }
      else { E.fill(FAR, o * 4, o * 4 + 4); S[o * 4] = 1; }
    }
    g.setAttribute('aEdge', new THREE.BufferAttribute(E, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(S, 4));
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

async function emit(batch, parent, lights, { cast = true, own } = {}) {
  await Promise.all([...batch.parts].map(async ([mat, b]) => {
    const m = new THREE.Mesh(toGeometry(b, lights), await material(mat));
    m.castShadow = cast && !NOCAST.has(mat) && mat !== 'grime'; if (mat === 'grime') m.renderOrder = 1; m.receiveShadow = !NOCAST.has(mat); m.matrixAutoUpdate = false; m.updateMatrix(); m.name = mat;
    parent.add(m); own?.push(m.geometry);
  }));
}

// A standalone object from one or more kit pieces.
export async function prop(list, lights = []) {
  const K = await kit(), b = new Batch(true), g = new THREE.Group();
  for (const it of [].concat(list)) { const o = { x: 0, y: 0, z: 0, ry: 0, s: 1, ...(typeof it === 'string' ? { k: it } : it) }; if (o.k[0] === '#') primitive(b, o, {}, false); else if (K[o.k]) addPiece(b, K[o.k], o); }
  await emit(b, g, lights); return g;
}
export function disposeTree(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); o.removeFromParent(); }

// ---------------------------------------------------------------- water, shafts, shells
async function water(w, L) {
  const nm = await tex('water_n', { srgb: false });
  const m = new THREE.MeshStandardMaterial({ color: w.color ?? 0x1c3440, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.92 });
  patch(m, 'water', { uniforms: { tW: { value: nm } }, fhead: 'uniform sampler2D tW;',
    fnormal: `vec2 q = vW.xz; float dist = length(vW - cameraPosition);
      vec2 a = texture2D(tW, q * .05 + uTime * vec2(.012, .007)).xy - .5, b = texture2D(tW, q * .13 - uTime * vec2(.01, .017)).xy - .5, c = texture2D(tW, q * .011 + uTime * .003).xy - .5;
      vec2 s = (a + b * .6 + c) * mix(.5, .12, smoothstep(20., 400., dist)); normal = normalize((viewMatrix * vec4(normalize(vec3(s.x, 1., s.y)), 0.)).xyz);`,
    flight: 'reflectedLight.indirectSpecular *= 1.6; float fr = pow(1. - saturate(dot(normal, geometryViewDir)), 4.); diffuseColor.a = mix(.75, 1., fr);' });
  const size = w.size || 1600, g = new THREE.PlaneGeometry(size, w.depth || size); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(0, w.y, w.z || 0); mesh.receiveShadow = true; return mesh;
}

function shaft(f, look) {
  let a, b, r0, r1;
  if (f.t === 'beam') { a = new THREE.Vector3(f.x, f.y, f.z); b = new THREE.Vector3(f.tx, f.ty, f.tz); r0 = f.r ? f.r * 0.8 : 0.05; r1 = f.r ? f.r * 1.3 : 0.35; }
  else {
    a = new THREE.Vector3(f.x, f.y, f.z); const d = G.uSunDir.value.clone().negate();
    const inward = new THREE.Vector3(f.dx, 0, f.dz).normalize();
    if (d.dot(inward) < 0.2) return null;
    b = a.clone().addScaledVector(d, a.y / -d.y); r0 = f.big ? 1.3 : 0.8; r1 = r0 * 1.5;
  }
  const len = a.distanceTo(b), g = new THREE.CylinderGeometry(r0, r1, len, 16, 1, true); g.translate(0, -len / 2, 0);
  const col = new THREE.Color(f.t === 'beam' ? 0xfff0d8 : look.sun).multiplyScalar((f.t === 'beam' ? 0.16 : 0.07) * (look.shaft ?? 1) * (f.r ? 0.6 : f.t === 'beam' ? 1.2 : 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uNoise: G.uNoise, col: { value: col } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 col; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); f = f * f * f; float l = smoothstep(0., .35, vUv.y) * (1. - smoothstep(.85, 1., vUv.y));
        float n = .6 + .8 * texture2D(uNoise, vec2(vUv.x * 2. + uTime * .01, vUv.y * .5 - uTime * .02)).r;
        gl_FragColor = vec4(col * f * l * n * smoothstep(1., 6., length(vV)), 1.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.clone().sub(a).normalize()); mesh.renderOrder = 5; return mesh;
}

function shell(look) {
  // Inside an orb of the Daban Urnud: land and water curving overhead around a fibre sun.
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: G.uTime, uNoise: G.uNoise, uFogCol: G.uFogCol, uSunDir: G.uSunDir, tint: { value: new THREE.Color(look.sun) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uFogCol, uSunDir, tint; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec2 uv = vec2(atan(d.z, d.x) / 6.2832, asin(clamp(d.y, -1., 1.)) / 3.1416);
        float n = texture2D(uNoise, uv * vec2(4., 2.)).r * .7 + texture2D(uNoise, uv * vec2(16., 8.)).g * .3, n2 = texture2D(uNoise, uv * vec2(40., 20.)).g;
        vec3 land = mix(vec3(.04, .12, .2) * (.7 + .6 * n2), mix(vec3(.08, .14, .06), vec3(.25, .22, .16), n2), smoothstep(.52, .55, n));
        land += step(.78, texture2D(uNoise, uv * vec2(60., 30.)).b) * smoothstep(.5, .56, n) * vec3(.5, .35, .15);
        vec2 gq = abs(fract(uv * vec2(48., 24.)) - .5); float rib = smoothstep(.47, .5, max(gq.x, gq.y));
        vec3 c = land * (.5 + .6 * tint) ; c = mix(c, vec3(.5) * tint, rib * .12);
        float s = max(dot(d, uSunDir), 0.); c += tint * (pow(s, 300.) * 30. + pow(s, 12.) * .5);
        c = mix(uFogCol, c, smoothstep(-.02, .5, d.y) * .85 + .1);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), m); mesh.renderOrder = -5; mesh.frustumCulled = false; return mesh;
}

// ---------------------------------------------------------------- build
export async function buildWorld(L, look, q) {
  const K = await kit(), root = new THREE.Group(), own = [], mats = [], dyn = [], tags = {};
  const fine = q.detail > 0;
  const T = L.ground ? terrainFn(L) : null;
  const near = new Batch(fine), sectors = new Map();
  const lights = L.lights, placed = [];
  for (const it0 of L.items) {
    let it = it0;
    if (T && !it.k.startsWith('#') && !L.high && Math.hypot(it.x, it.z) > 20) {
      const h = T.height(it.x, it.z);
      if (it.k !== 'boat' && it.k !== 'pier_w' && it.k !== 'bridge' && it.k !== 'waterwheel' && !(L.water && it.y < 0 && L.id !== 'hull')) it = { ...it, y: (L.id === 'orithena' ? 0 : it.y) + h - (it.far ? 4 : 0.1) };
      if (L.id === 'hull') it = { ...it0, y: it0.y + h + 1.5 - (it0.k === 'orbstack' ? h : 0) };
    }
    if (it.k[0] === '#') { primitive(near, it, L, fine); continue; }
    const pc = K[it.k]; if (!pc) { console.warn('no piece', it.k); continue; }
    if (it.dyn) {
      const g = await prop({ ...it, x: 0, y: 0, z: 0, ry: 0, rx: 0, rz: 0 }, []); g.position.set(it.x, it.y, it.z); g.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ');
      g.userData = it; root.add(g); dyn.push(g); if (it.tag) tags[it.tag] = g; g.traverse(c => c.geometry && own.push(c.geometry)); continue;
    }
    if (it.tag) { const g = await prop({ ...it, x: 0, y: 0, z: 0 }, []); g.position.set(it.x, it.y, it.z); root.add(g); tags[it.tag] = g; g.traverse(c => c.geometry && own.push(c.geometry)); continue; }
    const d = Math.hypot(it.x, it.z);
    if (it.far || d > 60) {
      if (!fine && !it.far && (hash(it.x + ',' + it.z) % 3)) continue;
      const key = Math.floor((Math.atan2(it.z, it.x) + Math.PI) / (Math.PI / 4)) % 8;
      if (!sectors.has(key)) sectors.set(key, new Batch()); addPiece(sectors.get(key), pc, it);
    } else { addPiece(near, pc, it); placed.push(it); }
  }
  joinSeams(near, L.space ? null : L.ground && !L.high ? (L.ground.y || 0) : 0);

  // dressing: mouldings, clutter, decals
  const litter = new Batch(); let dressed = null;
  if (q.dress) {
    for (const m of mouldings(L)) primitive(near, m, L, fine);
    const chunks = []; for (const [mat, b] of near.parts) if (mat !== 'leaf' && mat !== 'glow') chunks.push(...b.chunks);
    dressed = plan(L, look, q, chunks, [...placed, ...L.items.filter(i => i.k[0] === '#')], T);
    for (const it of dressed.items) {
      const pc = K[it.k]; if (!pc) { console.warn('no piece', it.k); continue; }
      addPiece(it.cast ? near : litter, pc, { ...it, small: true });
    }
    if (dressed.decals.length) { const s = decalSheet(dressed.decals, T && T.height); litter.add('grime', s.pos, s.nrm, s.uv, s.col, s.idx); }
  }
  let contact = null;
  if (q.detail && L.id !== 'orbit') {
    const chunks = []; for (const B of [near, litter]) for (const [mat, b] of B.parts) if (solid(mat)) chunks.push(...b.chunks);
    contact = contactTexture(L, chunks);
  }
  G.tContact.value = contact?.t || null; G.uContact.value.set(contact ? 0.5 / contact.half : 0, contact?.base || 0, contact ? (q.ao ? 0.6 : 0.85) : 0);
  await emit(near, root, lights, { own });
  await emit(litter, root, lights, { own, cast: false });
  for (const b of sectors.values()) await emit(b, root, [], { own, cast: false });

  if (T) {
    const g = L.ground, N = fine ? 150 : 64, half = g.size / (g.size > 1000 ? 2 : 1.2);
    const pos = new Float32Array((N + 1) * (N + 1) * 3), mixA = new Float32Array((N + 1) * (N + 1)), col = new Float32Array((N + 1) * (N + 1) * 4), idx = [];
    const warp = t => { const s = t * 2 - 1; return Math.sign(s) * (Math.abs(s) * 0.12 + Math.pow(Math.abs(s), 3) * 0.88) * half; };
    const slab = !L.high && L.items.find(i => i.floor && i.k === '#cyl'); // keep the ground from showing through a paved floor
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = warp(i / N), z = warp(j / N), k = j * (N + 1) + i; pos.set([x, T.height(x, z) - (slab && Math.hypot(x - slab.x, z - slab.z) < slab.r ? 0.3 : 0), z], k * 3); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const nr = geo.attributes.normal.array;
    for (let k = 0; k < mixA.length; k++) {
      const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], slope = 1 - nr[k * 3 + 1];
      mixA[k] = T.mix(x, z, y, slope);
      let r = 1, gg = 1, b = 1; const v = 0.85 + 0.3 * T.n(x * 0.02 + 9, z * 0.02, 2);
      if (g.volcano) { const vd = Math.hypot(x - g.volcano[0], z - g.volcano[1]); const t = 1 - smooth(150, 300, vd); r = 1 - t * 0.6; gg = 1 - t * 0.65; b = 1 - t * 0.65; if (y > 8 && vd > 250) { r = 0.6; gg = 0.8; b = 0.45; } }
      if (g.peaks && g.a !== 'snow') { const t = smooth(g.hills * 0.7, g.hills * 1.1, y - slope * 60), k = smooth(10, 40, y); r = 1 + k * 0.1 + t * 1.6; gg = 1 + t * 1.7; b = 1 + k * 0.4 + t * 2.2; }
      const st = smooth(0.25, 0.5, slope); if (!g.volcano && g.a !== 'snow' && g.a !== 'gravel') { r *= 1 - st * 0.1; gg *= 1 - st * 0.25; b *= 1 - st * 0.05; }
      col.set([r * v, gg * v, b * v, 1], k * 4);
    }
    geo.setAttribute('gmix', new THREE.BufferAttribute(mixA, 1)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(mixA.length * 2), 2));
    geo.setAttribute('bake', new THREE.BufferAttribute(bakeLights(pos, nr, lights), 3));
    const snowy = look.snow && g.a !== 'snow';
    const gm = await groundMaterial(snowy ? 'snow' : g.a, g.b, { sa: g.sa || 0.28, sb: g.b === 'flag' || g.b === 'cobble' ? 0.3 : 0.25, ta: snowy ? 0xffffff : g.ta ?? 0xffffff, tb: g.tb ?? 0xffffff });
    const mesh = new THREE.Mesh(geo, gm); mesh.receiveShadow = true; root.add(mesh); own.push(geo); mats.push(gm);
    if (g.river !== undefined) { const w = await water({ y: -1.8, color: 0x24403c, size: 1400, depth: 60, z: g.river }, L); root.add(w); own.push(w.geometry); mats.push(w.material); }
    if (g.volcano) { const w = await water({ y: -6, color: 0x18404c, size: 3000 }, L); root.add(w); own.push(w.geometry); mats.push(w.material); }
  }
  if (L.water) { const w = await water(L.water, L); root.add(w); own.push(w.geometry); mats.push(w.material); }
  if (L.shell) { const s = shell(look); root.add(s); own.push(s.geometry); mats.push(s.material); tags.shell = s; }

  // ground cover
  if (L.tufts && !(look.snow > 0.5)) {
    const r = rng(hash(L.id) + 3), b = new Batch(), n = Math.round(L.tufts.n * q.scatter * 1.6), R = L.tufts.r;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, av = L.tufts.avoid;
      if (av === 'cross' && (Math.abs(x) > 11.5 || Math.abs(z) > 11.5 || Math.abs(x) < 1.4 || Math.abs(z) < 1.4 || d < 5.2)) continue;
      if (av === 'road' && (Math.abs(x) < 8 || Math.abs(z + 4) < 4.5)) continue;
      if (av === 'orb' && d < 6.3) continue;
      if (av === 'path' && Math.abs(z) > 22) continue;
      const y = T ? T.height(x, z) : 0.03;
      if (T && (av === 'path' || av === 'plaza' || L.ground.path) && T.mix(x, z, y, 0) > 0.5) continue;
      if (T && T.n(x * 0.15, z * 0.15, 2) < 0.42) continue;
      const k = r.pick(L.tufts.kinds), v = 0.75 + r() * 0.5;
      addPiece(b, K[k], { k, x, y: y - 0.03, z, ry: r() * 6.28, s: 0.6 + r() * 0.9, tint: _c.setRGB(v, v, v * 0.9).getHex() });
    }
    const tg = new THREE.Group(); await emit(b, tg, lights, { own, cast: false }); root.add(tg);
  }
  if (look.shaft && q.detail) for (const f of L.fx) if (f.t === 'shaft' || f.t === 'beam') { const s = shaft(f, look); if (s) { root.add(s); own.push(s.geometry); mats.push(s.material); } }

  return {
    root, L, look, tags, dyn, T, dressed,
    update(dt, t, cam) {
      for (const g of dyn) { const u = g.userData; if (u.spin) g.rotateZ(u.spin * dt); if (u.spinY) g.rotateY(u.spinY * dt); if (u.k === 'pod') g.position.y = u.y + Math.sin(t * 0.7 + u.x) * 0.15; }
      if (tags.shell) tags.shell.position.copy(cam.position);
    },
    dispose() { root.removeFromParent(); own.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); if (contact) { if (G.tContact.value === contact.t) { G.tContact.value = null; G.uContact.value.z = 0; } contact.t.dispose(); } },
  };
}
