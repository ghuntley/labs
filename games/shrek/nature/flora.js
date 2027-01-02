// Plant models and instanced scattering with distance-based detail.
import * as THREE from '../vendor/three.module.min.js';
import { readPack, decodePart } from './pack.js';
import { random, hash, clamp } from '../engine/math.js';
import { regionBox, regionDist, fbm, waterLevel } from './field.js';
import { TUNE } from './tune.js';

export const TREES = new Set(['oak', 'elm', 'sycamore', 'willow', 'swamp_tree', 'birch', 'pine', 'redwood', 'dead_tree', 'cypress', 'sapling', 'grove', 'grove_fir', 'grove_marsh']);
const ALIAS = { tree: 'oak', sunflower: 'sunflowers', flower: 'flowers', wildflowers: 'flowers', mushroom: 'mushrooms', toadstool: 'toadstools', lilypad: 'lilypads', lily: 'lilypads', rock: 'rocks', reed: 'reeds', cattails: 'cattail', ferns: 'fern', bushes: 'bush', red_bush: 'bush_red', giant_tree: 'redwood', sequoia: 'redwood', plane: 'sycamore', beech: 'sycamore', crops: 'cabbage', crop: 'cabbage', haystack: 'stook', sheaf: 'stook', bluebell: 'bluebells', dandelion: 'dandelions', vine: 'vines', moss: 'moss_hanging', cliff: 'slab', outcrop: 'slab', spires: 'spire', crag: 'spire', crags: 'spire', treeline: 'grove', fir: 'pine', spruce: 'pine' };
// behaviour per kind: [class, footprint radius, default per 100 m², habitat]
const INFO = {
  oak: ['tree', 1.2, .5], elm: ['tree', 1, .5], sycamore: ['tree', 1.4, .35], willow: ['tree', 1.2, .4, 'bank'], swamp_tree: ['tree', 1.6, .4, 'wet'], birch: ['tree', .6, .6], pine: ['tree', .8, .7], redwood: ['tree', 2.5, .2], dead_tree: ['tree', .8, .3], cypress: ['tree', .8, .5], sapling: ['tree', .4, 1], grove: ['tree', 6, .1], grove_fir: ['tree', 6, .1], grove_marsh: ['tree', 6, .1],
  bush: ['bush', .8, 2], bush_red: ['bush', .8, 1.5], bush_flower: ['bush', .8, 1], hedge: ['bush', 1, 1], bramble: ['bush', .9, 1],
  fern: ['plant', .4, 8], grass: ['plant', .2, 60], tall_grass: ['plant', .3, 20], reeds: ['plant', .3, 15, 'shore'], cattail: ['plant', .3, 8, 'shore'],
  flowers: ['plant', .2, 10], bluebells: ['plant', .2, 10], dandelions: ['plant', .2, 6], clover: ['plant', .3, 8], mushrooms: ['still', .2, 2], toadstools: ['still', .2, 1],
  lilypads: ['still', .8, 6, 'water'], ivy: ['still', .5, 1], vines: ['hang', .5, 1], moss_hanging: ['hang', .5, 1], roots: ['still', 1.2, 1],
  sunflowers: ['crop', .5, 75], wheat: ['crop', .3, 110], corn: ['crop', .35, 70], cabbage: ['crop', .3, 80], pumpkin: ['still', .5, 20], stook: ['still', .6, 1],
  boulder: ['rock', 1.6, .4], rocks: ['rock', .8, 1], pebbles: ['rock', .4, 4], spire: ['rock', 2, .4], slab: ['rock', 3, .2],
  log: ['rock', 1.5, .3], stump: ['rock', .6, .4], branch: ['rock', .6, .6], fallen_leaves: ['still', .5, 6], twigs: ['rock', .3, 3],
};
export const kindOf = k => (INFO[k] ? k : ALIAS[k] || null);
export const infoOf = k => { const i = INFO[kindOf(k)]; return i && { cls: i[0], r: i[1], per: i[2], habitat: i[3] || 'land' }; };
export const KINDS = Object.keys(INFO);

const ROCKS = ['boulder', 'rocks', 'pebbles', 'spire', 'slab'];
const isRock = part => part === 'rock' || part === 'cliff' || part === 'basalt';
export const tintOf = (part, o) => (part === 'leaf' || part === 'solid' ? o.tint : isRock(part) ? o.rockTint || o.tint : o.barkTint);

export function createFlora(R, foliage) {
  const packs = {}, geos = new Map();
  const packOf = k => (TREES.has(k) ? 'trees' : ROCKS.includes(k) ? 'rocks' : 'plants');
  const loading = {};
  const load = names => Promise.all([foliage.load(), ...[...new Set(names)].map(n => (loading[n] ||= R.assets.bytes(`assets/nature/${n}.bin`).then(readPack).then(p => {
    const kinds = {};
    for (const id in p.meta) { const [k, v, l] = id.split('.'); ((kinds[k] ||= [])[v] ||= [])[l] = p.meta[id]; }
    packs[n] = { ...p, kinds };
  })))]);
  const need = kinds => load(kinds.map(kindOf).filter(Boolean).map(packOf));
  const variants = k => packs[packOf(k)]?.kinds[k];

  function geometry(k, v, l) {
    const id = `${k}.${v}.${l}`; if (geos.has(id)) return geos.get(id);
    const P = packs[packOf(k)], meta = P.kinds[k][v][l];
    const parts = meta.parts.map(pp => {
      const d = decodePart(P.body, pp), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(d.col, 3)); g.setAttribute('aWind', new THREE.BufferAttribute(d.wind, 4, true)); g.setIndex(new THREE.BufferAttribute(d.index, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      return { mat: d.mat, g };
    });
    const e = { parts, meta }; geos.set(id, e); return e;
  }
  function material(k, part, o = {}) {
    const I = infoOf(k), cull = o.cull || 0, mode = o.mode;
    if (part === 'leaf') return foliage.leaf(I.cls === 'rock' ? 'still' : I.cls, { cull, tint: o.tint, mode });
    if (part === 'solid') return foliage.leaf('still', { solid: true, cull, tint: o.tint, mode });
    const rock = isRock(part), id = rock && o.mat ? o.mat : part;
    return foliage.bark(id, I.cls === 'tree' ? 'tree' : 'still', { moss: o.moss ?? (rock && id === 'rock' ? .25 : 0), tint: tintOf(part, o), mode, crag: k === 'spire' });
  }
  const casts = (k, l) => {
    const c = infoOf(k).cls, q = R.q.level; if (q < 1) return false;
    if (c === 'tree') return l < 2 || (q >= 2 && k !== 'sapling');
    if (k === 'pebbles' || k === 'twigs' || k === 'fallen_leaves' || k === 'lilypads' || k === 'clover' || /mushroom|cabbage/.test(k)) return false;
    if (c === 'plant') return q >= 3 && l === 0 && /reeds|cattail|fern/.test(k);
    return l === 0 || ((c === 'rock' || c === 'bush' || c === 'crop') && q >= 3) || q >= 4;
  };

  // A single plant as its own object.
  function single(kind, o = {}) {
    const k = kindOf(kind) || 'bush', V = variants(k), g = new THREE.Group(); g.name = k;
    if (!V) { need([k]).then(() => { const s = single(k, o); g.add(...s.children); Object.assign(g.userData, s.userData); }); g.scale.setScalar(o.scale || 1); return g; }
    const v = Math.abs(Math.floor(o.variant ?? o.seed ?? 0)) % V.length, l = Math.min(o.lod ?? (R.q.level < 1 ? 1 : 0), V[v].length - 1), G = geometry(k, v, l);
    for (const p of G.parts) { const M = material(k, p.mat, o), m = new THREE.Mesh(p.g, M.mat); if (M.depth) m.customDepthMaterial = M.depth; m.castShadow = o.shadow ?? (R.q.level >= 1); m.receiveShadow = true; g.add(m); }
    g.scale.setScalar(o.scale || 1); if (o.yaw) g.rotation.y = o.yaw;
    Object.assign(g.userData, { kind: k, height: G.meta.hi[1], radius: G.meta.r || infoOf(k).r });
    return g;
  }
  return { load, need, variants, geometry, material, single, casts, has: k => !!variants(k), trim() { for (const e of geos.values()) for (const p of e.parts) p.g.dispose(); } };
}

// ------------------------------------------------------------------ placement (pure)
// spec: { kind, area|ring|disc|path|poly|points, count|density, scale, ... }
export function place(spec, field, o = {}) {
  const k = kindOf(spec.kind); if (!k) return [];
  const I = infoOf(k), r = random(spec.seed ?? hash(k + JSON.stringify(spec.area || spec.ring || spec.disc || spec.path || spec.count || 0))), out = [];
  const [s0, s1] = Array.isArray(spec.scale) ? spec.scale : spec.scale ? [spec.scale * .9, spec.scale * 1.1] : k === 'sunflowers' || I.cls === 'crop' ? [.9, 1.1] : [.8, 1.25];
  const big = I.cls === 'tree' || (I.cls === 'rock' && I.r > 1), hab = spec.habitat || I.habitat;
  const q = o.density ?? 1;
  const heightAt = (x, z) => {
    if (hab === 'water') { for (const w of field.waters) { const y = waterLevel(w, x, z, field.T); if (y !== null) return y; } return spec.y ?? field.height(x, z); }
    return (o.heightAt || field.height.bind(field))(x, z);
  };
  const emit = (x, y, z, yaw, s) => {
    const sink = spec.sink ?? (I.cls === 'tree' ? .15 * s : I.cls === 'rock' && k !== 'pebbles' ? I.r * .12 * s : .02);
    out.push({ x, y: y - sink + (spec.up || 0), z, yaw: yaw ?? (spec.yaw !== undefined ? spec.yaw + (r() - .5) * (spec.jitter ?? (I.cls === 'crop' ? .5 : 0)) : r() * 6.283), s, v: spec.variant ?? Math.floor(r() * 997), t: r(), tilt: spec.tilt ?? (I.cls === 'rock' ? .12 : I.cls === 'tree' ? .04 : .08) });
  };
  if (spec.points) {
    for (const p of spec.points) {
      const P = Array.isArray(p) ? p : p.at, x = P[0], z = P.length === 2 ? P[1] : P[2];
      const y = P.length >= 3 ? P[1] : spec.y ?? heightAt(x, z);
      emit(x, y, z, p.yaw ?? (P.length > 3 ? P[3] : undefined), p.scale ?? (P.length > 4 ? P[4] : Array.isArray(spec.scale) ? r.range(s0, s1) : spec.scale || 1));
      if (P.length >= 3) out[out.length - 1].y = y + (spec.up || 0);
    }
    return out;
  }
  const box = regionBox(spec, o.box || [field.x0, field.z0, field.x0 + field.w, field.z0 + field.d]);
  let area = (box[2] - box[0]) * (box[3] - box[1]);
  if (spec.ring) area = Math.PI * (spec.ring[3] ** 2 - spec.ring[2] ** 2); else if (spec.disc) area = Math.PI * spec.disc[2] ** 2;
  else if (spec.path) { let l = 0; for (let i = 1; i < spec.path.length; i++) l += Math.hypot(spec.path[i][0] - spec.path[i - 1][0], spec.path[i][1] - spec.path[i - 1][1]); area = l * (spec.width || 3); }
  const thin = big ? Math.max(q, .6) : I.cls === 'bush' ? Math.max(q, .4) : q;
  let n = spec.count !== undefined ? spec.count * (spec.exact ? 1 : big ? 1 : Math.max(.25, Math.min(1, q * 1.2))) : area / 100 * I.per * (spec.density ?? 1) * thin;
  n = Math.min(Math.round(n), o.max || 6000);
  if (n <= 0) return out;
  const gap = spec.spacing ?? (big ? I.r * 2.2 * s1 + (I.cls === 'tree' ? 1.5 : 0) : I.cls === 'bush' ? I.r * 1.3 : 0);
  const taken = o.taken, avoid = (spec.avoid || []).map(a => (Array.isArray(a) ? (a.length === 3 ? { disc: a } : { area: a }) : a));
  const rows = spec.rows ?? (I.cls === 'crop' && k !== 'wheat' ? Math.sqrt(100 / (I.per * (spec.density ?? 1))) / Math.sqrt(Math.max(.3, thin)) : 0);
  const ok = (x, z, s) => {
    for (const a of avoid) if (regionDist(a, x, z) < 0) return false;
    if (spec.where && !spec.where(x, z)) return false;
    if (o.outside && !field.inside(x, z)) return true;
    const dep = field.depth(x, z);
    if (!spec.anywhere) {
      if (hab === 'land' && dep > (spec.wade ?? -.05)) return false;
      if (hab === 'wet' && (dep > 1.2 || dep < -(spec.reach ?? 1e9))) return false;
      if (hab === 'bank' && (dep > .1 || dep < -(spec.reach ?? (spec.count || spec.area || spec.ring || spec.disc ? 1e9 : 3)))) return false;
      if (hab === 'shore' && (dep > .6 || dep < -(spec.reach ?? .5))) return false;
      if (hab === 'water' && (dep < .25 || dep > (spec.maxDepth ?? 4))) return false;
      if (field.slope(x, z) > (spec.slope ?? (I.cls === 'rock' ? .6 : .35))) return false;
      if (spec.on === 'grass' && field.grass && field.at(field.grass, x, z) < .5) return false;
    }
    if (spec.clump && fbm(x / (spec.clumpSize || 12), z / (spec.clumpSize || 12), 17 + (spec.seed || 0), 2) < (spec.clump - .5) * .8) return false;
    if (!field.free(x, z, I.r * s * (big ? 1 : .5), { anywhere: spec.anywhere, onPath: spec.onPath, pathGap: spec.pathGap ?? (big ? I.r * s + 1 : I.cls === 'bush' ? 1 : .1), markGap: spec.markGap ?? (big ? 3 : I.cls === 'bush' || I.cls === 'crop' ? 1.5 : 0), tall: big ? 6 : 1.5 })) return false;
    if (taken && gap && !taken.free(x, z, gap)) return false;
    return true;
  };
  const tryAt = (x, z, yaw) => { const s = r.range(s0, s1); if (!ok(x, z, s)) return false; emit(x, spec.y ?? heightAt(x, z), z, yaw, s); if (taken && gap) taken.add(x, z, gap); return true; };

  if (spec.path && (spec.every || spec.sides)) {
    // an avenue or border along a line
    const every = spec.every || 6, off = spec.offset ?? (spec.width || 3) / 2 + I.r; let acc = 0, next = every / 2;
    for (let i = 1; i < spec.path.length; i++) {
      const [ax, az] = [spec.path[i - 1][0], spec.path[i - 1].at(-1)], [bx, bz] = [spec.path[i][0], spec.path[i].at(-1)], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
      for (; next <= acc + l; next += every) for (const sd of spec.sides === 'left' ? [1] : spec.sides === 'right' ? [-1] : spec.sides === 'mid' ? [0] : [1, -1]) {
        const t = next - acc + (r() - .5) * (spec.scatter || 0), w = off + (r() - .5) * (spec.scatter || 0);
        tryAt(ax + dx * t + dz * w * sd, az + dz * t - dx * w * sd, spec.align ? Math.atan2(dx, dz) + (spec.turn || 0) : undefined);
      }
      acc += l;
    }
    return out;
  }
  if (rows) {
    const sp = Math.max(rows, Math.sqrt(area / (o.max || 6000)));
    for (let z = box[1] + sp / 2; z < box[3]; z += sp) for (let x = box[0] + sp / 2; x < box[2]; x += sp * (spec.along || .8)) {
      const px = x + (r() - .5) * sp * .4, pz = z + (r() - .5) * sp * .3; if (regionDist(spec, px, pz) <= 0) tryAt(px, pz);
    }
    return out;
  }
  const pick = () => {
    if (spec.ring) { const [cx, cz, a, b] = spec.ring, t = r() * 6.283, d = Math.sqrt(r.range(a * a, b * b)); return [cx + Math.cos(t) * d, cz + Math.sin(t) * d]; }
    if (spec.path) { const i = 1 + Math.floor(r() * (spec.path.length - 1)), A = spec.path[i - 1], B = spec.path[i], t = r(), w = (r() - .5) * (spec.width || 3), dx = B[0] - A[0], dz = B.at(-1) - A.at(-1), l = Math.hypot(dx, dz) || 1; return [A[0] + dx * t - dz / l * w, A.at(-1) + dz * t + dx / l * w]; }
    for (let i = 0; i < 20; i++) { const x = r.range(box[0], box[2]), z = r.range(box[1], box[3]); if (regionDist(spec, x, z) <= 0) return [x, z]; }
    return null;
  };
  // shore and water plants over a wide box: sample from the matching cells instead
  let cells = null;
  if ((hab === 'shore' || hab === 'water' || (hab === 'bank' && spec.reach)) && !spec.anywhere) {
    cells = []; field.each(box, 0, (c, x, z) => { const d = field.wet[c]; if (regionDist(spec, x, z) <= 0 && (hab === 'water' ? d > .25 : hab === 'shore' ? d < .6 && d > -(spec.reach ?? .5) : d < .1 && d > -spec.reach)) cells.push(x, z); });
    if (!cells.length) return out;
    if (spec.count === undefined) n = Math.min(o.max || 6000, Math.round(cells.length / 2 * field.cell * field.cell / 100 * I.per * (spec.density ?? 1) * thin));
  }
  for (let tries = n * (big ? 12 : 4); out.length < n && tries-- > 0;) {
    let p; if (cells) { const c = Math.floor(r() * cells.length / 2) * 2; p = [cells[c] + (r() - .5) * field.cell, cells[c + 1] + (r() - .5) * field.cell]; } else p = pick();
    if (p) tryAt(p[0], p[1]);
  }
  return out;
}

export function occupancy(cell = 8) {
  const m = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  return {
    add(x, z, g) { const k = key(Math.floor(x / cell), Math.floor(z / cell)); (m.get(k) || m.set(k, []).get(k)).push(x, z, g); },
    free(x, z, g) { const i = Math.floor(x / cell), j = Math.floor(z / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = m.get(key(i + a, j + b)); if (l) for (let q = 0; q < l.length; q += 3) if (Math.hypot(l[q] - x, l[q + 1] - z) < (l[q + 2] + g) / 2) return false; } return true; },
  };
}

// ------------------------------------------------------------------ drawing
const colorOf = c => (c === undefined || c === null ? null : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c));

// Light models are baked into one world-space mesh per material; changing what shows only rewrites indices.
class Batch {
  constructor(M, shadow) { this.M = M; this.shadow = shadow; this.members = []; this.nv = 0; this.ni = 0; this.dirty = true; }
  add(g, it, col, k) { const e = { g, it, col, k, base: this.nv, on: false }; this.nv += g.attributes.position.count; this.ni += g.index.count; this.members.push(e); return e; }
  build(name) {
    const nv = this.nv, pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), wind = new Uint8Array(nv * 4), root = new Float32Array(nv * 3), ik = new Float32Array(nv * 4);
    for (const { g, it, col: c, k, base } of this.members) {
      const A = g.attributes, P = A.position.array, N = A.normal.array, C = A.color.array, m = it.m, n = A.position.count;
      for (let i = 0; i < n; i++) {
        const s = i * 3, o = (base + i) * 3, x = P[s], y = P[s + 1], z = P[s + 2];
        pos[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; pos[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; pos[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        const a = N[s], b = N[s + 1], d = N[s + 2], nx = m[0] * a + m[4] * b + m[8] * d, ny = m[1] * a + m[5] * b + m[9] * d, nz = m[2] * a + m[6] * b + m[10] * d, l = 1 / (Math.hypot(nx, ny, nz) || 1);
        nrm[o] = nx * l * 127; nrm[o + 1] = ny * l * 127; nrm[o + 2] = nz * l * 127;
        col[o] = C[s] * c[0]; col[o + 1] = C[s + 1] * c[1]; col[o + 2] = C[s + 2] * c[2];
        root[o] = m[12]; root[o + 1] = m[13]; root[o + 2] = m[14];
        const q = (base + i) * 4; ik[q] = k[0]; ik[q + 1] = k[1]; ik[q + 2] = k[2]; ik[q + 3] = k[3];
      }
      uv.set(A.uv.array, base * 2); wind.set(A.aWind.array, base * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aWind', new THREE.BufferAttribute(wind, 4, true));
    g.setAttribute('aRoot', new THREE.BufferAttribute(root, 3)); g.setAttribute('iK', new THREE.BufferAttribute(ik, 4));
    g.userData.prepared = true;
    this.index = new THREE.BufferAttribute(new Uint32Array(this.ni), 1); this.index.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.index); g.setDrawRange(0, 0);
    const mesh = this.mesh = new THREE.Mesh(g, this.M.mat); mesh.name = name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true;
    mesh.castShadow = this.shadow; if (this.M.depth) mesh.customDepthMaterial = this.M.depth;
    return mesh;
  }
  flush() {
    if (!this.dirty) return; this.dirty = false;
    const I = this.index.array; let n = 0;
    for (const e of this.members) { if (!e.on) continue; const src = e.g.index.array, b = e.base; for (let i = 0; i < src.length; i++) I[n++] = src[i] + b; }
    this.mesh.geometry.setDrawRange(0, n); this.count = n;
    this.mesh.visible = n > 0 && !this.shadow;
    if (n) { this.index.clearUpdateRanges(); this.index.addUpdateRange(0, n); this.index.needsUpdate = true; }
  }
}

// Groups instances by kind and variant. As the camera moves, instances change detail level and those out of view drop out.
// Shadows come from a separate, coarser set of casters, so off-screen trees cost nothing in the main pass.
export class Grove {
  constructor(R, flora) {
    this.R = R; this.flora = flora; this.root = new THREE.Group(); this.root.name = 'flora'; this.sets = new Map();
    this.last = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.t = 0; this.k = [1, 1];
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.v = new THREE.Vector3();
    this.batches = new Map(); this.all = []; this.casters = []; this.near = []; this.merged = 0;
    this.proxy = !!R.onShadow;
    if (this.proxy) this.off = [R.onShadow(on => { for (const m of this.casters) m.visible = on && m.userData.n > 0; })];
    if (R.onReflect) (this.off ||= []).push(R.onReflect(on => { for (const m of this.near) m.visible = !on && (m.isInstancedMesh ? m.count : m.userData.n) > 0; }));
  }

  add(kind, items, o = {}) {
    const k = kindOf(kind), V = k && this.flora.variants(k); if (!V || !items.length) return;
    const I = infoOf(k), lvl = this.R.q.level, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const fixed = o.lod;
    for (const it of items) {
      const v = Math.abs(it.v) % V.length, key = [k, v, o.tint, o.moss, o.mat, o.rockTint, o.barkTint, fixed, o.shadow, o.far, o.range].join('|');
      let S = this.sets.get(key);
      if (!S) {
        const nl = V[v].length, tree = I.cls === 'tree', M = V[v][0], crop = I.cls === 'crop';
        const d0 = tree ? TUNE.treeLodM[lvl] * (k === 'redwood' ? 1.2 : k === 'sapling' ? .6 : 1) : k === 'spire' ? TUNE.treeLodM[lvl] * 1.3 : TUNE.plantLodM[lvl] * (I.r > 1.5 ? 1.6 : k === 'sunflowers' ? .8 : crop ? .7 : 1);
        const d1 = tree || k === 'spire' ? TUNE.treeFarM[lvl] * (tree ? 1 : 1.3) : d0 * (k === 'sunflowers' ? 2.6 : 2.2);
        const cull = o.far || tree || k === 'spire' || k === 'slab' ? 1e9 : TUNE.plantCullM[lvl] * (crop ? 1.6 : I.r > 1 ? 1.8 : I.r < .35 ? .6 : 1) * (o.range || 1);
        const tris = V[v].map(L => L.parts.reduce((n, P) => n + P.ni / 3, 0));
        const rad = Math.hypot(M.hi[0] - M.lo[0], M.hi[1] - M.lo[1], M.hi[2] - M.lo[2]) / 2, cy = (M.hi[1] + M.lo[1]) / 2;
        this.sets.set(key, S = { k, v, o, nl, items: [], d: [d0, d1], cull, lods: [], tree, big: tree || k === 'spire', cls: I.cls, tris, rad, cy, h: M.hi[1], fade: !tree && I.cls !== 'rock' && cull < 1e8 ? cull : 0, cast: o.shadow ?? this.flora.casts(k, 0), tints: {} });
      }
      const tl = it.tilt || 0;
      e.set((it.t - .5) * tl, it.yaw, (((it.t * 7.13) % 1) - .5) * tl, 'YXZ');
      m4.compose(p.set(it.x, it.y, it.z), q.setFromEuler(e), s.set(it.s, it.s * (it.sy || 1), it.s));
      const vary = o.vary ?? (I.cls === 'rock' ? .15 : .22), a = it.t, b = (it.t * 13.7) % 1;
      c.setRGB(1 - vary * a * .6 + (I.cls === 'rock' ? 0 : (b - .5) * vary * .5), 1 - vary * a * .5, 1 - vary * a * .6 - (I.cls === 'rock' ? 0 : (b - .5) * vary * .6));
      S.items.push({ x: it.x, y: it.y, z: it.z, m: Float32Array.from(m4.elements), c: [c.r, c.g, c.b], lod: -2, sh: -1, s: it.s });
    }
  }

  colOf(S, part, it) {
    if (!(part in S.tints)) S.tints[part] = colorOf(tintOf(part, S.o));
    const t = S.tints[part]; return t ? [it.c[0] * t.r, it.c[1] * t.g, it.c[2] * t.b] : it.c;
  }

  batch(S, p, shadow, gi) {
    const small = !shadow && S.small;
    const M = this.flora.material(S.k, p.mat, { ...S.o, cull: S.fade, mode: 'merged' });
    const key = `${shadow ? (M.depth ? M.depth.uuid : 'solid') : M.mat.uuid}|${shadow ? 1 : 0}|${gi ? 1 : 0}|${small ? 1 : 0}`;
    let B = this.batches.get(key);
    if (!B || B.mesh) { B = new Batch(M, shadow); B.gi = gi; B.small = small; B.leaf = p.mat === 'leaf'; this.batches.set(key, B); this.all.push(B); }
    return { B, k: M.k };
  }

  instanced(S, p, l, shadow) {
    const M = this.flora.material(S.k, p.mat, { ...S.o, cull: S.fade, mode: 'inst' }), cap = S.items.length;
    let g = p.g;
    if (p.mat === 'leaf' || p.mat === 'solid') {
      g = new THREE.BufferGeometry(); for (const a in p.g.attributes) g.setAttribute(a, p.g.attributes[a]); g.setIndex(p.g.index); g.boundingSphere = p.g.boundingSphere; g.boundingBox = p.g.boundingBox;
      const ik = new Float32Array(cap * 4); for (let i = 0; i < cap; i++) ik.set(M.k, i * 4);
      g.setAttribute('iK', new THREE.InstancedBufferAttribute(ik, 4));
    }
    const im = new THREE.InstancedMesh(g, M.mat, cap);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (M.depth) im.customDepthMaterial = M.depth; im.userData.velocity = false;
    im.castShadow = shadow ?? (S.o.shadow ?? this.flora.casts(S.k, l)); im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.visible = false;
    if (!(p.mat in S.tints)) S.tints[p.mat] = colorOf(tintOf(p.mat, S.o));
    im.userData.tint = S.tints[p.mat];
    im.name = `${S.k}.${l}`; this.root.add(im); return im;
  }

  build() {
    const lvl = this.R.q.level, cap = TUNE.mergeBudget[lvl];
    const fresh = [...this.sets.values()].filter(S => !S.lods.length);
    for (const S of fresh) {
      const minL = Math.min(S.nl - 1, S.o.lod ?? (lvl === 0 ? (S.tree ? 2 : 1) : 0));
      S.minL = minL; S.maxL = S.o.lod !== undefined ? minL : S.nl - 1;
      S.gi = !((!S.tree && infoOf(S.k).r < 1) || S.o.far); S.small = !S.tree && S.cls !== 'crop' && S.cls !== 'bush' && (S.cls !== 'rock' || infoOf(S.k).r < 1.5);
    }
    // cheapest and most numerous first
    const order = fresh.flatMap(S => { const r = []; for (let l = S.minL; l <= S.maxL; l++) r.push([S, l]); return r; }).sort((a, b) => (b[1] === b[0].maxL) - (a[1] === a[0].maxL) || a[0].tris[a[1]] - b[0].tris[b[1]]);
    for (const [S, l] of order) {
      const cost = S.tris[l] * S.items.length;
      if (S.tris[l] <= TUNE.mergeTris && this.merged + cost <= cap) { this.merged += cost; (S.merge ||= new Set()).add(l); }
    }
    for (const S of fresh) {
      for (let l = 0; l < S.nl; l++) {
        if (l < S.minL || l > S.maxL) { S.lods.push({ ims: [], n: 0 }); continue; }
        const G = this.flora.geometry(S.k, S.v, l);
        if (S.merge?.has(l)) {
          const L = { ims: [], n: 0, parts: G.parts.map(p => ({ p, ...this.batch(S, p, false, S.gi && l === S.maxL) })) };
          for (const it of S.items) (it.e ||= [])[l] = L.parts.map(({ p, B, k }) => { const e = B.add(p.g, it, this.colOf(S, p.mat, it), k); e.B = B; return e; });
          S.lods.push(L);
        } else {
          const ims = G.parts.map(p => { const im = this.instanced(S, p, l, this.proxy ? false : undefined); im.userData.giWeight = p.mat === 'leaf' ? .3 : 1; if (!S.gi) im.userData.noGi = true; return im; });
          if (S.small) this.near.push(...ims);
          S.lods.push({ ims, n: 0 });
        }
      }
      // casters: one level coarser up close, the coarsest beyond
      if (this.proxy && S.cast && !S.o.far) {
        const far = S.tree || S.cls === 'rock' ? S.nl - 1 : Math.min(S.nl - 1, 1), near = S.big ? Math.min(S.nl - 1, 1) : S.cls === 'crop' ? Math.min(S.nl - 1, 1) : Math.min(S.nl - 1, S.minL);
        S.casters = [...new Set([near, far])].map(l => {
          const G = this.flora.geometry(S.k, S.v, l);
          if (S.tris[l] <= TUNE.mergeTris && S.tris[l] * S.items.length < 60e3 && (this.mergedSh = (this.mergedSh || 0) + S.tris[l] * S.items.length) < cap) {
            const parts = G.parts.map(p => ({ p, ...this.batch(S, p, true, false) }));
            return { l, of: S.items.map(it => parts.map(({ p, B, k }) => { const e = B.add(p.g, it, it.c, k); e.B = B; return e; })) };
          }
          return { l, ims: G.parts.map(p => { const im = this.instanced(S, p, l, true); im.userData.noGi = true; im.userData.n = 0; this.casters.push(im); return im; }) };
        });
        S.items.forEach((it, i) => (it.i = i));
      }
    }
    for (const B of this.all) {
      if (B.mesh) continue;
      const m = B.build(B.shadow ? 'casters' : 'batch');
      if (B.gi) m.userData.giWeight = B.leaf ? .3 : 1; else m.userData.noGi = true;
      if (B.shadow) { m.userData.n = 0; this.casters.push(m); } else if (B.small) this.near.push(m);
      this.root.add(m);
    }
    this.last.set(1e9, 0, 0);
  }

  // For baking bounce light every instance must be present once.
  fillAll() { for (const S of this.sets.values()) this.write(S, () => S.maxL); this.flush(); this.last.set(1e9, 0, 0); }
  flush() { for (const B of this.all) { B.flush(); B.mesh.userData.n = B.count; } }
  write(S, pick) {
    const n = S.lods.map(() => 0);
    for (const it of S.items) {
      const l = pick(it), was = it.lod; it.lod = l;
      if (was !== l && it.e) {
        if (was >= 0 && it.e[was]) for (const e of it.e[was]) { e.on = false; e.B.dirty = true; }
        if (l >= 0 && it.e[l]) for (const e of it.e[l]) { e.on = true; e.B.dirty = true; }
      }
      if (l < 0) continue; const i = n[l]++;
      for (const im of S.lods[l].ims) {
        im.instanceMatrix.array.set(it.m, i * 16); const t = im.userData.tint, C = im.instanceColor.array;
        if (t) { C[i * 3] = it.c[0] * t.r; C[i * 3 + 1] = it.c[1] * t.g; C[i * 3 + 2] = it.c[2] * t.b; } else C.set(it.c, i * 3);
      }
    }
    S.lods.forEach((L, l) => { L.n = n[l]; for (const im of L.ims) { im.count = n[l]; im.visible = n[l] > 0; if (n[l]) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n[l] * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, n[l] * 3); im.instanceColor.needsUpdate = true; } } });
  }
  writeCasters(S, cx, cz) {
    const lvl = this.R.q.level, reach = (S.tree || (S.cls === 'rock' && S.h > 4) ? TUNE.shadowTreeM[lvl] : TUNE.shadowPlantM[lvl]), split = TUNE.treeLodM[lvl] * .8;
    const n = S.casters.map(() => 0);
    for (const it of S.items) {
      const d = Math.hypot(it.x - cx, it.z - cz) - S.rad * it.s * .5;
      const c = d > reach ? -1 : d < split || S.casters.length === 1 ? 0 : 1;
      if (c !== it.sh) {
        if (it.sh >= 0) for (const e of S.casters[it.sh].of?.[it.i] || []) { e.on = false; e.B.dirty = true; }
        if (c >= 0) for (const e of S.casters[c].of?.[it.i] || []) { e.on = true; e.B.dirty = true; }
        it.sh = c;
      }
      if (c >= 0) { const i = n[c]++; for (const im of S.casters[c].ims || []) im.instanceMatrix.array.set(it.m, i * 16); }
    }
    S.casters.forEach((C, c) => { for (const im of C.ims || []) { im.count = im.userData.n = n[c]; im.visible = false; if (n[c]) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n[c] * 16); im.instanceMatrix.needsUpdate = true; } } });
  }
  seen(S, it, d) {
    const sp = this.sph; sp.center.set(it.x, it.y + S.cy * it.s, it.z); sp.radius = S.rad * it.s + TUNE.cullMarginM + d * .12;
    if (this.fr.intersectsSphere(sp)) return true;
    if (this.proxy || !S.cast || d > 60) return false;
    // out of view, but its shadow may fall into view
    const L = this.R.lightDir, len = Math.min(TUNE.shadowReachM * 2, S.h * it.s / Math.max(.3, L.y));
    sp.center.addScaledVector(L, -len * .6); sp.radius += len * .3;
    return this.fr.intersectsSphere(sp);
  }
  update(dt, cam, force) {
    this.t -= dt; const p = cam.position, moved = p.distanceToSquared(this.last);
    cam.getWorldDirection(this.v); const turn = 1 - this.v.dot(this.dir);
    const jump = moved > 100 || turn > .3;
    if (!force && !jump && (this.t > 0 || (moved < .5 && turn < .004))) return;
    this.t = TUNE.lodEverySec; this.last.copy(p); this.dir.copy(this.v);
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const h = TUNE.lodHysteresis, lvl = this.R.q.level, cost = [0, 0];
    for (const S of this.sets.values()) {
      const g = S.big ? 0 : 1, k = this.k[g]; let dirty = false;
      for (const it of S.items) {
        // big instances keep their detail further away
        const d = Math.hypot(it.x - p.x, (it.y - p.y) * .7, it.z - p.z) / (S.tree ? clamp(Math.sqrt(it.s), .8, 1.6) : S.big ? clamp(it.s, .8, 2.5) : clamp(it.s, .7, 1.5));
        let l = -1;
        if (d <= S.cull && this.seen(S, it, d)) {
          l = d < S.d[0] * k * (it.lod > 0 ? 1 - h : 1 + (it.lod === 0 ? h : 0)) ? 0 : d < S.d[1] * k * (it.lod > 1 ? 1 - h : 1 + (it.lod === 1 ? h : 0)) ? 1 : 2;
          l = clamp(l, S.minL, S.maxL);
          if (l < S.maxL) cost[g] += S.tris[l];
        }
        it.next = l; if (l !== it.lod) dirty = true;
      }
      if (dirty) this.write(S, it => it.next);
      if (S.casters) this.writeCasters(S, p.x + this.v.x * 12, p.z + this.v.z * 12);
    }
    this.flush();
    // pull detail in when a dense view runs over budget
    const cap = [TUNE.treeBudget[lvl], TUNE.plantBudget[lvl]];
    let again = false;
    for (let g = 0; g < 2; g++) {
      if (!cap[g]) continue;
      const was = this.k[g];
      if (cost[g] > cap[g] * 1.1) this.k[g] = Math.max(.35, was * Math.max(.6, Math.sqrt(cap[g] / cost[g])));
      else if (cost[g] < cap[g] * .6 && was < 1) this.k[g] = Math.min(1, was * 1.15);
      if (this.k[g] !== was) { again = true; this.dir.multiplyScalar(.99); }
    }
    if (again && (jump || force) && (this.depth = (this.depth || 0) + 1) < 4) { this.update(0, cam, true); this.depth = 0; }
    else if (this.depth >= 4) this.depth = 0;
  }
  stats() { const o = {}; for (const S of this.sets.values()) S.lods.forEach((L, l) => { if (L.n) o[`${S.k}.${l}`] = (o[`${S.k}.${l}`] || 0) + L.n * S.tris[l]; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); }
  dispose() {
    for (const f of this.off || []) f();
    this.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    for (const B of this.all) B.mesh?.geometry.dispose();
    this.all = []; this.sets.clear(); this.batches.clear(); this.casters = []; this.near = []; this.root.removeFromParent(); this.root.clear();
  }
}
