// Plant models and instanced scattering with distance-based detail.
import * as THREE from '../vendor/three.module.min.js';
import { readPack, decodePart } from './pack.js';
import { random, hash, clamp } from '../engine/math.js';
import { regionBox, regionDist, fbm, waterLevel } from './field.js';
import { TUNE } from './tune.js';

export const TREES = new Set(['oak', 'elm', 'sycamore', 'willow', 'swamp_tree', 'birch', 'pine', 'redwood', 'dead_tree', 'cypress', 'sapling']);
const ALIAS = { tree: 'oak', sunflower: 'sunflowers', flower: 'flowers', wildflowers: 'flowers', mushroom: 'mushrooms', toadstool: 'toadstools', lilypad: 'lilypads', lily: 'lilypads', rock: 'rocks', reed: 'reeds', cattails: 'cattail', ferns: 'fern', bushes: 'bush', red_bush: 'bush_red', giant_tree: 'redwood', sequoia: 'redwood', plane: 'sycamore', beech: 'sycamore', crops: 'cabbage', crop: 'cabbage', haystack: 'stook', sheaf: 'stook', bluebell: 'bluebells', dandelion: 'dandelions', vine: 'vines', moss: 'moss_hanging', cliff: 'slab', outcrop: 'slab', spires: 'spire', fir: 'pine', spruce: 'pine' };
// behaviour per kind: [class, footprint radius, default per 100 m², habitat]
const INFO = {
  oak: ['tree', 1.2, .5], elm: ['tree', 1, .5], sycamore: ['tree', 1.4, .35], willow: ['tree', 1.2, .4, 'bank'], swamp_tree: ['tree', 1.6, .4, 'wet'], birch: ['tree', .6, .6], pine: ['tree', .8, .7], redwood: ['tree', 2.5, .2], dead_tree: ['tree', .8, .3], cypress: ['tree', .8, .5], sapling: ['tree', .4, 1],
  bush: ['bush', .8, 2], bush_red: ['bush', .8, 1.5], bush_flower: ['bush', .8, 1], hedge: ['bush', 1, 1], bramble: ['bush', .9, 1],
  fern: ['plant', .4, 8], grass: ['plant', .2, 60], tall_grass: ['plant', .3, 20], reeds: ['plant', .3, 15, 'shore'], cattail: ['plant', .3, 8, 'shore'],
  flowers: ['plant', .2, 10], bluebells: ['plant', .2, 10], dandelions: ['plant', .2, 6], clover: ['plant', .3, 8], mushrooms: ['still', .2, 2], toadstools: ['still', .2, 1],
  lilypads: ['still', .8, 6, 'water'], ivy: ['still', .5, 1], vines: ['hang', .5, 1], moss_hanging: ['hang', .5, 1], roots: ['still', 1.2, 1],
  sunflowers: ['crop', .3, 110], wheat: ['crop', .3, 110], corn: ['crop', .35, 70], cabbage: ['crop', .3, 80], pumpkin: ['still', .5, 20], stook: ['still', .6, 1],
  boulder: ['rock', 1.6, .4], rocks: ['rock', .8, 1], pebbles: ['rock', .4, 4], spire: ['rock', 2, .4], slab: ['rock', 3, .2],
  log: ['rock', 1.5, .3], stump: ['rock', .6, .4], branch: ['rock', .6, .6], fallen_leaves: ['still', .5, 6], twigs: ['rock', .3, 3],
};
export const kindOf = k => (INFO[k] ? k : ALIAS[k] || null);
export const infoOf = k => { const i = INFO[kindOf(k)]; return i && { cls: i[0], r: i[1], per: i[2], habitat: i[3] || 'land' }; };
export const KINDS = Object.keys(INFO);

export function createFlora(R, foliage) {
  const packs = {}, geos = new Map();
  const packOf = k => (TREES.has(k) ? 'trees' : ['boulder', 'rocks', 'pebbles', 'spire', 'slab'].includes(k) ? 'rocks' : 'plants');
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
    const I = infoOf(k), cull = o.cull || 0;
    if (part === 'leaf') return foliage.leaf(I.cls === 'rock' ? 'still' : I.cls, { cull, tint: o.tint });
    if (part === 'solid') return foliage.leaf('still', { solid: true, cull, tint: o.tint });
    const rock = part === 'rock' || part === 'cliff' || part === 'basalt';
    const id = rock && o.mat ? o.mat : part;
    return foliage.bark(id, I.cls === 'tree' ? 'tree' : 'still', { moss: o.moss ?? (rock && id === 'rock' ? .25 : 0), tint: rock ? o.rockTint || o.tint : o.barkTint });
  }
  const casts = (k, l) => { const c = infoOf(k).cls; if (R.q.level < 1) return false; if (c === 'tree') return l < 2 || (R.q.level >= 3 && k !== 'sapling'); if (k === 'pebbles' || k === 'twigs' || k === 'fallen_leaves' || k === 'lilypads' || k === 'clover') return false; if (c === 'plant') return R.q.level >= 3 && l === 0 && /reeds|cattail|fern/.test(k); if (/mushroom|cabbage/.test(k)) return false; return l === 0 || (c === 'rock' || c === 'bush') && R.q.level >= 3 || R.q.level >= 4; };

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

// ------------------------------------------------------------------ instancing
// Groups instances by kind and variant. As the camera moves, instances change detail level and those out of view drop out.
export class Grove {
  constructor(R, flora) {
    this.R = R; this.flora = flora; this.root = new THREE.Group(); this.root.name = 'flora'; this.sets = new Map();
    this.last = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.t = 0; this.k = [1, 1];
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.v = new THREE.Vector3();
  }

  add(kind, items, o = {}) {
    const k = kindOf(kind), V = k && this.flora.variants(k); if (!V || !items.length) return;
    const I = infoOf(k), lvl = this.R.q.level, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const fixed = o.lod;
    for (const it of items) {
      const v = Math.abs(it.v) % V.length, key = [k, v, o.tint, o.moss, o.mat, o.rockTint, o.barkTint, fixed, o.shadow, o.far].join('|');
      let S = this.sets.get(key);
      if (!S) {
        const nl = V[v].length, tree = I.cls === 'tree', M = V[v][0];
        const d0 = tree ? TUNE.treeLodM[lvl] * (k === 'redwood' ? 1.2 : k === 'sapling' ? .6 : 1) : TUNE.plantLodM[lvl] * (I.r > 1.5 ? 1.6 : I.cls === 'crop' ? .7 : 1);
        const d1 = tree ? TUNE.treeFarM[lvl] : d0 * 2.2;
        const cull = o.far || tree || k === 'spire' || k === 'slab' ? 1e9 : TUNE.plantCullM[lvl] * (I.cls === 'crop' ? 1.5 : I.r > 1 ? 1.8 : I.r < .35 && I.cls !== 'crop' ? .6 : 1) * (o.range || 1);
        const tris = V[v].map(L => L.parts.reduce((n, P) => n + P.ni / 3, 0));
        const rad = Math.hypot(M.hi[0] - M.lo[0], M.hi[1] - M.lo[1], M.hi[2] - M.lo[2]) / 2, cy = (M.hi[1] + M.lo[1]) / 2;
        this.sets.set(key, S = { k, v, o, nl, items: [], d: [d0, d1], cull, lods: [], tree, tris, rad, cy, h: M.hi[1], fade: !tree && I.cls !== 'rock' && cull < 1e8 ? cull : 0, cast: o.shadow ?? this.flora.casts(k, 0) });
      }
      const tl = it.tilt || 0;
      e.set((it.t - .5) * tl, it.yaw, (((it.t * 7.13) % 1) - .5) * tl, 'YXZ');
      m4.compose(p.set(it.x, it.y, it.z), q.setFromEuler(e), s.set(it.s, it.s * (it.sy || 1), it.s));
      const vary = o.vary ?? (I.cls === 'rock' ? .15 : .22), a = it.t, b = (it.t * 13.7) % 1;
      c.setRGB(1 - vary * a * .6 + (I.cls === 'rock' ? 0 : (b - .5) * vary * .5), 1 - vary * a * .5, 1 - vary * a * .6 - (I.cls === 'rock' ? 0 : (b - .5) * vary * .6));
      S.items.push({ x: it.x, y: it.y, z: it.z, m: Float32Array.from(m4.elements), c: [c.r, c.g, c.b], lod: -2, s: it.s });
    }
  }

  build() {
    const lvl = this.R.q.level;
    for (const S of this.sets.values()) {
      if (S.lods.length) continue;
      const minL = Math.min(S.nl - 1, S.o.lod ?? (lvl === 0 ? (S.tree ? 2 : 1) : 0));
      S.minL = minL; S.maxL = S.o.lod !== undefined ? minL : S.nl - 1;
      for (let l = 0; l < S.nl; l++) {
        if (l < S.minL || l > S.maxL) { S.lods.push([]); continue; }
        const G = this.flora.geometry(S.k, S.v, l), cap = S.items.length;
        S.lods.push(G.parts.map(p => {
          const M = this.flora.material(S.k, p.mat, { ...S.o, cull: S.fade }), im = new THREE.InstancedMesh(p.g, M.mat, cap);
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
          if (M.depth) im.customDepthMaterial = M.depth;
          im.castShadow = S.o.shadow ?? this.flora.casts(S.k, l); im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.visible = false;
          im.userData.giWeight = p.mat === 'leaf' ? .3 : 1; if (!S.tree && infoOf(S.k).r < 1 || S.o.far) im.userData.noGi = true;
          im.name = `${S.k}.${l}`; this.root.add(im); return im;
        }));
      }
    }
    this.last.set(1e9, 0, 0);
  }

  // For baking bounce light every instance must be present once.
  fillAll() { for (const S of this.sets.values()) { const l = S.maxL; this.write(S, () => l); } this.last.set(1e9, 0, 0); }
  write(S, pick) {
    const n = S.lods.map(() => 0);
    for (const it of S.items) { const l = pick(it); it.lod = l; if (l < 0) continue; const i = n[l]++; for (const im of S.lods[l]) { im.instanceMatrix.array.set(it.m, i * 16); im.instanceColor.array.set(it.c, i * 3); } }
    S.lods.forEach((L, l) => { for (const im of L) { im.count = n[l]; im.visible = n[l] > 0; if (n[l]) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n[l] * 16); im.instanceMatrix.needsUpdate = true; im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, n[l] * 3); im.instanceColor.needsUpdate = true; } } });
  }
  seen(S, it, d) {
    const sp = this.sph; sp.center.set(it.x, it.y + S.cy * it.s, it.z); sp.radius = S.rad * it.s + TUNE.cullMarginM + d * .12;
    if (this.fr.intersectsSphere(sp)) return true;
    if (!S.cast || d > 60) return false;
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
      const g = S.tree ? 0 : 1, k = this.k[g]; let dirty = false;
      for (const it of S.items) {
        const d = Math.hypot(it.x - p.x, (it.y - p.y) * .7, it.z - p.z) / (S.tree ? 1 : Math.max(.7, Math.min(1.5, it.s)));
        let l = -1;
        if (d <= S.cull && this.seen(S, it, d)) {
          l = d < S.d[0] * k * (it.lod > 0 ? 1 - h : 1 + (it.lod === 0 ? h : 0)) ? 0 : d < S.d[1] * k * (it.lod > 1 ? 1 - h : 1 + (it.lod === 1 ? h : 0)) ? 1 : 2;
          l = clamp(l, S.minL, S.maxL);
          if (l < S.maxL) cost[g] += S.tris[l];
        }
        it.next = l; if (l !== it.lod) dirty = true;
      }
      if (dirty) this.write(S, it => it.next);
    }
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
  stats() { const o = {}; for (const S of this.sets.values()) S.lods.forEach((L, l) => { if (L[0]?.count) o[`${S.k}.${l}`] = (o[`${S.k}.${l}`] || 0) + L[0].count * S.tris[l]; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); }
  dispose() { for (const S of this.sets.values()) for (const L of S.lods) for (const im of L) im.dispose(); this.sets.clear(); this.root.removeFromParent(); this.root.clear(); }
}
