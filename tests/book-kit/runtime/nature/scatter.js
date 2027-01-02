// Places plants and rocks over terrain and draws them as instanced LOD batches and impostors.
import * as THREE from '../three.js';
import { TUNING } from './tuning.js';
import { biomeOf } from './biomes.js';
import { coverageMips } from './mips.js';
import { createGrass } from './grass.js';
import { clamp, lerp, smooth, D2R, rng, hash, makeNoise, regions, rgb, dataTex } from './util.js';

const SEASONS = { spring: [0, 0.6, 0, 0], summer: [0, 0, 0, 0], autumn: [1, 0, 0, 0], winter: [0, 0, 0.5, 0] };
const EVERGREEN = /spruce|fir|pine|juniper|pinyon|cypress|gorse|saguaro|sage|redwood/;

function pickWeighted(ids, r) {
  if (typeof ids === 'string') return ids;
  if (Array.isArray(ids)) return ids[(r() * ids.length) | 0];
  let tot = 0; for (const k in ids) tot += ids[k];
  let x = r() * tot; for (const k in ids) { x -= ids[k]; if (x <= 0) return k; }
  return Object.keys(ids)[0];
}
const idsOf = l => (l.id ? [l.id] : typeof l.ids === 'string' ? [l.ids] : Array.isArray(l.ids) ? l.ids : Object.keys(l.ids || {}));

// Forest cover field for a terrain and biome.
export function coverField(land, desc, biome) {
  if (typeof desc.cover === 'function') return desc.cover;
  if (land.coverAt && desc.cover === undefined) return land.coverAt;
  const c = desc.cover ?? biome.cover ?? 0.5, N = makeNoise((desc.seed ?? 1) * 13 + 5), S = desc.coverScaleM || 260;
  if (c <= 0) return () => 0;
  const tl = land.rules?.treeLineM;
  return (x, z) => {
    let v = 0.5 + N.fbm(x / S, z / S, 4) * 1.1 + (c - 0.5) * 0.9;
    if (land.control) { const C = land.control.near.inside(x, z) || !land.control.far ? land.control.near : land.control.far; v += (C.get(3, 2, x, z) - 0.5) * 0.25; }
    let k = smooth(0.42, 0.58, v);
    if (tl !== undefined) k *= 1 - smooth(tl - 150, tl + 50, land.heightAt(x, z) + N(x / 200, z / 200) * 120);
    return k;
  };
}

export async function createScatter(ctx, desc) {
  const { engine } = ctx, Q = ctx.tier;
  let land = desc.terrain;
  if (!land || !land.heightAt) {
    const f = desc.height || (() => 0), b = desc.bounds || [-100, -100, 100, 100];
    land = { heightAt: f, bounds: b, rules: {}, slopeAt: (x, z) => Math.atan(Math.hypot(f(x + 1, z) - f(x - 1, z), f(x, z + 1) - f(x, z - 1)) / 2) / D2R, normalAt: (x, z, o = new THREE.Vector3()) => o.set(f(x - 1, z) - f(x + 1, z), 2, f(x, z - 1) - f(x, z + 1)).normalize(), masksAt: (x, z, o = {}) => Object.assign(o, { alt: 0, rock: 0, path: 0, shore: 0, snow: 0, wet: 0, grass: 1, scree: 0, flow: 0, moisture: 0.5, ao: 1, canopy: 0 }), sunVisibility: () => 1 };
  }
  const biomeId = desc.biome || land.biome || 'temperate', biome = biomeOf(biomeId), seed = desc.seed ?? 1;
  const season = desc.season || biome.season || 'summer';
  const r = rng(seed * 977 + 1), N = makeNoise(seed + 101);
  const cover = coverField(land, desc, biome);
  const inc = desc.include ? regions(desc.include, 6) : null, exc = regions(desc.exclude, 4);
  const h = ctx.handle(desc, 'scatter');

  const camP = engine.camera.getWorldPosition(new THREE.Vector3());
  const focus = desc.focus ? new THREE.Vector3(desc.focus[0], 0, desc.focus[desc.focus.length - 1]) : camP;
  const lb = land.bounds, cx = desc.bounds ? (desc.bounds[0] + desc.bounds[2]) / 2 : clamp(focus.x, lb[0], lb[2]), cz = desc.bounds ? (desc.bounds[1] + desc.bounds[3]) / 2 : clamp(focus.z, lb[1], lb[3]);
  const range = Math.min(desc.rangeM ?? Q.treeRangeM, land.control?.far ? 1e9 : Math.max(lb[2] - lb[0], lb[3] - lb[1]));
  const area = desc.bounds || (land.control?.far ? [cx - range, cz - range, cx + range, cz + range] : lb);
  const smallR = desc.smallRangeM ?? Math.max(Q.smallRangeM * 1.6, 60);
  const smallArea = desc.smallBounds || [Math.max(area[0], cx - smallR), Math.max(area[1], cz - smallR), Math.min(area[2], cx + smallR), Math.min(area[3], cz + smallR)];

  // optional dressing layers only appear when their assets are installed
  const have = l => !l.optional || idsOf(l).every(id => ctx.assets.has(ctx.models.resolve(id, biomeId)));
  const layers = [...(desc.replace ? [] : [...(biome.trees || []).map(l => ({ ...l, big: true })), ...(biome.small || [])].filter(have)), ...(desc.layers || [])];
  const state = desc.state || 'live';
  const optFor = id => {
    const o = {};
    if (SEASONS[season] && season !== 'summer' && !EVERGREEN.test(id)) o.season = SEASONS[season];
    if ((season === 'winter' && !EVERGREEN.test(id)) || state === 'dead' || state === 'burnt') o.bare = true;
    return o;
  };
  const rockOpt = { cover: desc.moss ?? biome.moss ?? (biome.grass && biome.grass.density > 0.5 ? 0.25 : 0), strata: biome.rules?.strata ? 0.5 : 0 };
  const sets = new Map();
  const want = new Set([...layers.flatMap(idsOf), ...(desc.instances || []).map(i => i.id)]);
  await Promise.all([...want].map(async id => {
    const rid = ctx.models.resolve(id, biomeId), info = ctx.assets.info(rid);
    const isRock = info ? info.kind === 'rock' : /rock|boulder|slab|outcrop|cliff|hoodoo|stack/.test(id);
    sets.set(id, await ctx.models.load(rid, isRock ? rockOpt : optFor(id)));
  }));

  // ---------------------------------------------------------------- placement
  const inst = [], M = {}, grid = new Map(), GK = 8, _fn = new THREE.Vector3();
  const gk = (x, z) => ((Math.floor(x / GK) + 4096) * 8192 + Math.floor(z / GK) + 4096);
  const crowded = (x, z, d) => {
    const n = Math.ceil(d / GK);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = grid.get(gk(x + i * GK, z + j * GK)); if (c) for (const o of c) if ((o.x - x) ** 2 + (o.z - z) ** 2 < ((o.sp + d) / 2) ** 2) return true; }
    return false;
  };
  const tintG = rgb(desc.tint);
  function add(id, x, y, z, o = {}) {
    const S = sets.get(id); if (!S) return null;
    const v = o.variant ?? (r() * S.variants.length) | 0, V = S.variants[v % S.variants.length], sc = o.scale ?? 1;
    const k = 0.86 + r() * 0.26, hue = (r() - 0.5) * 0.16 + N(x / 90, z / 90) * 0.08;
    let tint = o.tint ? rgb(o.tint) : S.kind === 'rock' ? [k, k, k] : [k * (1 + hue), k, k * (1 - hue)];
    if (state === 'burnt') tint = [0.25, 0.22, 0.2];
    const it = { id, set: S, v: v % S.variants.length, x, y, z, scale: sc, yaw: o.yaw ?? r() * Math.PI * 2, radiusM: V.radiusM * sc, heightM: V.heightM * sc, tint: tint.map((c, i) => c * tintG[i]), align: o.align || 0, sp: o.sp || 0, lod: -1, reach: o.reach || 0 };
    inst.push(it); return it;
  }
  for (const i of desc.instances || []) {
    const it = add(i.id, i.x, i.y ?? land.heightAt(i.x, i.z) - (i.sink || 0), i.z, { ...i, yaw: i.yawDeg !== undefined ? i.yawDeg * D2R : sets.get(i.id)?.faced ? Math.atan2(cx - i.x, cz - i.z) + (r() - 0.5) * 0.8 : undefined, sp: 3 });
    if (it) { it.hero = i.hero ?? desc.instances.length <= 64; const k = gk(it.x, it.z); (grid.get(k) || grid.set(k, []).get(k)).push(it); }
  }

  const dens = (desc.density ?? 1) * Q.density;
  let trees = 0;
  // tree layers share the budget in proportion to their density
  const isBig = L => { const S0 = sets.get(idsOf(L)[0]); return !!S0 && (L.big ?? (S0.cls === 'tree' || S0.cls === 'formation')); };
  let shareLeft = layers.filter(isBig).reduce((a, L) => a + (L.perHa ?? 10) * (L.density ?? 1), 0);
  for (const L of layers) {
    const S0 = sets.get(idsOf(L)[0]); if (!S0) continue;
    const big = L.big ?? (S0.cls === 'tree' || S0.cls === 'formation');
    const lr0 = L.rangeM ? Math.min(L.rangeM, big ? range : smallR * 2.5) * (big ? 1 : 0.5 + 0.5 * Math.min(1, Q.density)) : 0;
    const A = L.bounds || (lr0 ? [Math.max(area[0], cx - lr0), Math.max(area[1], cz - lr0), Math.min(area[2], cx + lr0), Math.min(area[3], cz + lr0)] : big ? area : smallArea), perM = (L.perHa ?? 10) / 1e4 * dens * (L.density ?? 1);
    if (perM <= 0) continue;
    let limit = Q.maxTrees;
    if (big) { const w = (L.perHa ?? 10) * (L.density ?? 1); limit = trees + Math.ceil((Q.maxTrees - trees) * w / Math.max(w, shareLeft)); shareLeft -= w; }
    const where = L.where || 'any', [s0, s1] = L.scale || [0.8, 1.2], [a0, a1] = L.slopeDeg || [0, big ? 36 : 40];
    const lr = rng(hash(idsOf(L).join()) + seed), cl = L.cluster || 0, cs = L.clusterM || (big ? 180 : 25), off = lr() * 100;
    // candidates; beyond `thin` metres density drops and survivors grow
    const thin = L.thinM ?? (big ? Q.treeThinM : 1e9);
    const W = A[2] - A[0], Hh = A[3] - A[1];
    const keepAt = d => (d > thin ? Math.max(0.12, (thin / d) ** 1.3) : 1);
    const disc = big && !desc.bounds && !L.bounds && !lr0 && range > thin;
    // on a disc, draw radii from the thinned density so the near forest keeps its full count
    let cdf = null, count = Math.floor(W * Hh * perM), NB = 64;
    if (disc) {
      cdf = new Float64Array(NB + 1); let acc = 0;
      for (let i = 0; i < NB; i++) { const a = i / NB * range, b = (i + 1) / NB * range; acc += Math.PI * (b * b - a * a) * keepAt((a + b) / 2); cdf[i + 1] = acc; }
      count = Math.floor(acc * perM);
    }
    const cap = big ? Q.maxTrees * 8 : 40000; count = Math.min(count, cap);
    // when the budget is short, thin the far part harder so the near forest stays full
    let squeeze = 1;
    if (disc) { const est = count * (where === 'forest' ? Math.max(0.15, typeof desc.cover === 'number' ? desc.cover : biome.cover ?? 0.5) : where === 'open' ? 0.5 : 0.8) * 0.7; if (est > limit - trees) squeeze = (limit - trees) / est; }
    for (let n = 0; n < count; n++) {
      let x, z, d;
      if (disc) {
        const u = lr() * cdf[NB]; let lo = 0, hi = NB; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cdf[m] <= u) lo = m; else hi = m; }
        d = (lo + (u - cdf[lo]) / Math.max(1e-9, cdf[lo + 1] - cdf[lo])) / NB * range; const an = lr() * 6.2832; x = cx + Math.cos(an) * d; z = cz + Math.sin(an) * d;
      } else { x = A[0] + lr() * W; z = A[1] + lr() * Hh; d = Math.hypot(x - cx, z - cz); if (big && !desc.bounds && !L.bounds && d > range) continue; }
      const keep = keepAt(d), grow = Math.min(1.7, (1 / keep) ** 0.3);
      if (lr0 ? d > lr0 : !big && !L.bounds && !desc.smallBounds && d > smallR) continue;
      if (!disc && keep < 1 && lr() > keep) continue;
      if (squeeze < 1 && lr() > lerp(1, squeeze * 0.8, smooth(thin * 0.4, thin * 1.5, d))) continue;
      let p = 1;
      const cv = where === 'any' && !L.cover ? 1 : cover(x, z);
      if (where === 'forest') p = cv; else if (where === 'open') p = 1 - cv; else if (where === 'edge') p = clamp(1.4 - Math.abs(cv - 0.5) * 3.2); else if (where === 'under') p = smooth(0.1, 0.6, cv);
      if (L.cover) p *= cv;
      if (cl) p *= lerp(1, smooth(0.0, 0.35, N.fbm(x / cs + off, z / cs, 2) + 0.12), cl) * (1 + cl);
      if (inc) p *= inc(x, z);
      p *= 1 - exc(x, z);
      if (L.mask) p *= L.mask(x, z);
      if (lr() >= p) continue;
      const y = land.heightAt(x, z);
      if (L.altitudeM && (y < L.altitudeM[0] || y > L.altitudeM[1])) continue;
      if (land.waterLevelM !== undefined && y < land.waterLevelM + (L.aboveWaterM ?? (where === 'shore' ? -1.5 : 0.8))) continue;
      const sl = land.slopeAt(x, z); if (sl < a0 || sl > a1) continue;
      land.masksAt(x, z, M);
      if (L.avoidPaths !== false && M.path > 0.15) continue;
      if (where === 'shore' ? M.shore < 0.3 && !(land.waterLevelM !== undefined && y < land.waterLevelM + 4) : S0.kind !== 'rock' && where !== 'any' && M.shore > 0.5) continue;
      if (S0.kind !== 'rock' && (M.snow > 0.5 || (!big && where !== 'any' && where !== 'shore' && M.grass < 0.2 && M.canopy < 0.2 && biome.grass))) continue;
      if (L.moisture && (M.moisture < L.moisture[0] || M.moisture > L.moisture[1])) continue;
      const id = pickWeighted(L.id || L.ids, lr), S = sets.get(id), sc = lerp(s0, s1, lr() ** (L.skew || 1)) * grow * (where === 'forest' ? lerp(0.7, 1, cv) : 1);
      const vi = (lr() * S.variants.length) | 0, V = S.variants[vi], sp = (L.spacingM ?? V.radiusM * (S.kind === 'rock' ? 1.2 : 0.5)) * sc;
      if (big) { if (trees >= limit) break; if (crowded(x, z, sp)) continue; }
      let sink = (L.sink ?? (S.kind === 'rock' ? 0.15 : 0)) * V.heightM * sc + Math.tan(sl * D2R) * Math.min(V.radiusM, S.kind === 'rock' ? V.radiusM * 0.6 : 0.5) * sc;
      if (S.cls === 'formation') {   // seat on the lowest ground under the footprint
        let lo = y; const rr = V.radiusM * sc * 0.6;
        for (let k = 0; k < 6; k++) lo = Math.min(lo, land.heightAt(x + Math.cos(k * 1.047) * rr, z + Math.sin(k * 1.047) * rr));
        if (y - lo > V.heightM * sc * 0.6) continue;
        sink = (L.sink ?? 0.2) * V.heightM * sc + (y - lo) * 0.8;
      }
      let yaw = lr() * 6.2832;
      if (S.faced) {   // show the scanned face downhill, or toward the middle of the scene
        const n = land.normalAt(x, z, _fn); yaw = (sl > 8 ? Math.atan2(n.x, n.z) : Math.atan2(cx - x, cz - z)) + (yaw / 6.2832 - 0.5) * 1.2;
      }
      const it = add(id, x, y - sink, z, { scale: sc, align: L.align || 0, sp, yaw, variant: vi, reach: lr0 });
      if (big) { trees++; const k = gk(x, z); (grid.get(k) || grid.set(k, []).get(k)).push(it); }
    }
  }

  // canopy on the terrain
  if (land.setCanopy && desc.canopy !== false) {
    const list = inst.filter(i => i.set.cls === 'tree').map(i => ({ x: i.x, z: i.z, r: i.radiusM * 0.75, k: 0.55 }));
    const tl = land.rules.treeLineM ?? 1e9, far = ((biome.cover ?? 0) > 0.1 || desc.cover || land.coverAt) && layers.some(isBig), ck = biome.canopyK ?? 1;
    land.setCanopy(list, far && !desc.replace ? (x, z, C, k) => {
      const d = Math.hypot(x - cx, z - cz), w = desc.bounds ? 0 : smooth(Q.treeThinM, Q.treeThinM * 2.5, d); if (w <= 0) return 0;
      if (land.coverAt && desc.cover === undefined) return C.L[1][k * 4 + 1] > 100 ? 0 : cover(x, z) * w * ck;
      const ny = 1 - Math.hypot(C.L[2][k * 4] / 127.5 - 1, C.L[2][k * 4 + 1] / 127.5 - 1);
      if (C.h[k] > tl + 100 || C.L[1][k * 4 + 1] > 100 || C.L[1][k * 4] > 100) return 0;
      return cover(x, z) * w * ck * smooth(0.55, 0.75, ny);
    } : null);
    if (land.uniforms?.uGrassP) { land.uniforms.uGrassP.value.z = Math.min(range * 0.8, Q.treeThinM * 2.5); land.uniforms.uGrassP.value.w = 1; }
  }

  // ---------------------------------------------------------------- batches
  const batches = [], _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();
  const groups = new Map();
  for (const it of inst) {
    _q.setFromAxisAngle(UP, it.yaw);
    if (it.align) { land.normalAt(it.x, it.z, _n); _n.lerp(UP, 1 - it.align).normalize(); _q.premultiply(_q2.setFromUnitVectors(UP, _n)); }
    it.m = new Float32Array(_m.compose(_p.set(it.x, it.y, it.z), _q, _s.setScalar(it.scale)).elements);
    let g = groups.get(it.set); if (!g) groups.set(it.set, g = it.set.variants.map(() => [])); g[it.v].push(it);
  }

  // impostor atlas
  let imp = null; const useImp = desc.impostors !== false && ctx.bridge;
  if (useImp) {
    const list = [...groups.keys()].filter(S => S.impostor && !optFor(S.id).bare);
    if (list.length) imp = await buildImpostors(ctx, list, Q.impostorRes, SEASONS[season]);
    if (imp) h.root.add(imp.mesh);
  }

  const lodD = Q.lodDist;
  for (const [S, vs] of groups) vs.forEach((items, v) => {
    if (!items.length) return;
    const V = S.variants[v], size = Math.max(V.heightM, V.radiusM * 1.5);
    const k = S.cls === 'tree' ? clamp(size / 16, 0.5, 1.5) : clamp(size / 12, 0.12, 2.5);
    let dist = V.lods.map((_, i) => (lodD[Math.min(i, 2)] ?? 200) * k * (i > 2 ? 1.5 : 1));
    if (S.cls !== 'tree') { const far = S.cls === 'small' ? Math.max(Q.smallRangeM * clamp(size / 1.2, 0.6, 1.6), items[0].reach * 0.8) : Math.max(Q.smallRangeM * 2, size * 60 * (0.5 + Q.density * 0.5)); dist = V.lods.map((_, i) => (i === V.lods.length - 1 ? far : Math.min(far, Math.max(8, size * 9) * (i + 1) ** 1.6 * (0.4 + ctx.engine.q.level * 0.25)))); }
    else if (V.lods.length < 3) dist[dist.length - 1] = lodD[2] * k * (S.standIn ? 2 : 1);
    const B = { S, V, items, dist, imp: imp?.layer.get(S)?.[v] ?? -1, lods: [], tris: V.lods.map(p => p.reduce((a, q) => a + (q.tris || 0), 0)) };
    if (ctx.bridge) V.lods.forEach((parts, li) => {
      const cap = Math.max(1, Math.min(items.length, li === 0 && S.cls === 'tree' ? 400 : items.length));
      const ia = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); ia.setUsage(THREE.DynamicDrawUsage);
      const im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); im.setUsage(THREE.DynamicDrawUsage);
      const meshes = parts.map(p => {
        const g = new THREE.BufferGeometry(); g.attributes = { ...p.geometry.attributes, nInst: ia }; g.setIndex(p.geometry.index); g.boundingSphere = p.geometry.boundingSphere;
        const m = new THREE.InstancedMesh(g, p.material, cap); m.instanceMatrix = im; m.count = 0; m.frustumCulled = false; m.visible = false;
        m.castShadow = desc.shadows !== false && !!Q.treeShadow && (S.cls === 'tree' ? li < 2 || engine.q.level >= 3 : S.cls !== 'small' ? li < 2 : li === 0 && size > 1 && engine.q.level >= 3);
        m.receiveShadow = true; m.name = `${S.id}:${v}:${li}`; h.root.add(m); return m;
      });
      B.lods.push({ ia, im, meshes, cap, n: 0 });
    });
    B.caster = -1; B.lods.forEach((l, i) => { if (l.meshes[0]?.castShadow) B.caster = i; });
    for (const it of items) it.b = B;
    batches.push(B);
  });

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), lastP = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(), lastSun = new THREE.Vector3();
  let dirty = true, shadowLen = 1; const sunH = new THREE.Vector2();
  const shadowR = desc.shadowRangeM ?? (engine.q.level ? Q.shadowRangeM : 0);
  const budget = (desc.triBudget ?? Q.treeTris ?? 1e9); let lodK = 1;
  function sort(force) {
    if (!ctx.bridge) return;
    const cam = engine.camera; cam.updateMatrixWorld(); cam.getWorldPosition(camP);
    const sunMoved = lastSun.distanceToSquared(engine.env.sunDir) > 1e-3;
    if (!force && !dirty && !sunMoved && camP.distanceToSquared(lastP) < TUNING.scatterResortM ** 2 * 0.2 && Math.abs(cam.quaternion.dot(lastQ)) > 0.9995) return;
    if (sunMoved || force) {
      lastSun.copy(engine.env.sunDir);
      const lh = Math.hypot(lastSun.x, lastSun.z) || 1; sunH.set(lastSun.x / lh, lastSun.z / lh); shadowLen = lh / Math.max(0.12, lastSun.y);
      const reach = Math.min(30, 8 * lh / Math.max(0.15, lastSun.y)), sx = lastSun.x / lh * reach, sz = lastSun.z / lh * reach;
      const shade = !!(land.control && desc.canopy !== false);
      for (const it of inst) {
        it.sun = land.sunVisibility(it.x, it.y + it.heightM * 0.6, it.z);
        // beyond the shadow maps, neighbours toward the sun shade the crown
        it.far = it.sun;
        if (shade && it.set.cls === 'tree') { const C = land.control.near.inside(it.x, it.z) || !land.control.far ? land.control.near : land.control.far; const c = (C.get(3, 0, it.x + sx, it.z + sz) + C.get(3, 0, it.x + sx * 0.5, it.z + sz * 0.5)) / 2; it.far *= 1 - 0.5 * clamp(c * 1.4); }
      }
    }
    lastP.copy(camP); lastQ.copy(cam.quaternion); dirty = false;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // pull detail in when the view is over its triangle budget; the nearest level gives way last
    const full = force || engine.fixedStep;
    gather();
    if (full) {
      if (cost(1) <= budget) lodK = 1;
      else { let lo = 0.12, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (cost(m) > budget) hi = m; else lo = m; } lodK = lo; }
    } else {
      const used = cost(lodK);
      if (used > budget * 1.08 && lodK > 0.12) { lodK = Math.max(0.12, lodK * clamp((budget / used) ** 0.6, 0.9, 0.97)); dirty = true; }
      else if (used < budget * 0.75 && lodK < 1) { lodK = Math.min(1, lodK * 1.04); dirty = true; }
    }
    fill();
  }
  // candidates near enough to be drawn as meshes: distance and whether only their shadow shows
  const cand = [];
  function gather() {
    cand.length = 0;
    for (const B of batches) {
      const nl = B.lods.length, tree = B.S.cls === 'tree', reachD = B.dist[nl - 1] * 1.7;
      B.near = []; B.rest = [];
      for (const it of B.items) {
        if (it.dead) continue;
        const d = Math.hypot(it.x - camP.x, it.y + it.heightM / 2 - camP.y, it.z - camP.z);
        if (B.imp < 0 ? d > reachD && desc.lod === undefined : d > range * 1.3 + 200) { it.lod = nl; continue; }
        sph.center.set(it.x, it.y + it.heightM / 2, it.z); sph.radius = Math.max(it.radiusM, it.heightM * 0.6) + 2;
        it.d = d; it.vis = frustum.intersectsSphere(sph);
        if (!it.vis) {
          if (!(d < shadowR && d < reachD && (tree || B.S.cls !== 'small'))) continue;
          // only its shadow can be seen: keep it when the shadow can reach the view
          const reach = Math.min(80, it.heightM * shadowLen); let hit = false;
          for (let q = 1; q <= 3 && !hit; q++) { sph.center.set(it.x - sunH.x * reach * q / 3, it.y + it.heightM * 0.3, it.z - sunH.y * reach * q / 3); hit = frustum.intersectsSphere(sph); }
          if (!hit) continue;
        }
        if (d > reachD && desc.lod === undefined) { B.rest.push(it); it.lod = nl; } else { B.near.push(it); cand.push(it); }
      }
    }
  }
  function lodOf(it, k) {
    const B = it.b, nl = B.lods.length, hy = TUNING.lodHysteresis, k0 = Math.max(k ** 0.45, it.hero ? 1.5 : 0.5);
    let l = 0;
    while (l < nl && it.d > B.dist[l] * (l === 0 && nl > 1 ? k0 : l === nl - 1 && B.imp < 0 ? Math.max(k, 0.7) : k) * (it.lod === l ? 1 + hy : it.lod > l ? 1 - hy : 1)) l++;
    if (desc.lod !== undefined) l = Math.min(desc.lod, B.imp < 0 ? nl - 1 : nl);
    return l;
  }
  // unseen casters use the coarsest level that still casts
  const casterLod = (B, l, d) => (l > B.caster ? -1 : d < 30 ? Math.min(B.caster, Math.max(l, 1)) : B.caster);
  function cost(k) {
    let used = 0;
    for (const it of cand) { const B = it.b; let l = lodOf(it, k); if (l >= B.lods.length) continue; if (!it.vis) { l = casterLod(B, l, it.d); if (l < 0) continue; } used += B.tris[l] * (it.vis ? 1 : 0.5); }
    return used;
  }
  function fill() {
    let ni = 0;
    for (const B of batches) {
      for (const l of B.lods) l.n = 0;
      const nl = B.lods.length, tree = B.S.cls === 'tree';
      for (let pass = 0; pass < 2; pass++) for (const it of pass ? B.rest : B.near) {
        let l = pass ? nl : lodOf(it, lodK);
        while (l < nl && B.lods[l].n >= B.lods[l].cap) l++;
        it.lod = l;
        if (!it.vis) { if (l >= nl) continue; l = casterLod(B, l, it.d); if (l < 0) continue; }
        if (l < nl) {
          const L = B.lods[l], i = L.n++;
          L.im.array.set(it.m, i * 16); L.ia.array[i * 4] = it.tint[0] / 2; L.ia.array[i * 4 + 1] = it.tint[1] / 2; L.ia.array[i * 4 + 2] = it.tint[2] / 2; L.ia.array[i * 4 + 3] = tree && (l > B.caster || it.d > shadowR) ? it.far : it.sun;
        } else if (B.imp >= 0 && ni < imp.cap) {
          const a = imp.a.array, b = imp.b.array, c = imp.c.array;
          a[ni * 4] = it.x; a[ni * 4 + 1] = it.y; a[ni * 4 + 2] = it.z; a[ni * 4 + 3] = it.scale;
          b[ni * 4] = it.yaw; b[ni * 4 + 1] = B.imp; b[ni * 4 + 2] = it.far; b[ni * 4 + 3] = 1;
          c[ni * 3] = it.tint[0]; c[ni * 3 + 1] = it.tint[1]; c[ni * 3 + 2] = it.tint[2]; ni++;
        }
      }
      for (const L of B.lods) {
        for (const m of L.meshes) { m.count = L.n; m.visible = L.n > 0; }
        if (L.n) for (const [a, s] of [[L.im, 16], [L.ia, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, L.n * s); a.needsUpdate = true; }
      }
    }
    if (imp) { imp.mesh.geometry.instanceCount = ni; imp.mesh.visible = ni > 0; for (const a of [imp.a, imp.b, imp.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, ni) * a.itemSize); a.needsUpdate = true; } }
  }

  // grass
  let grass = null;
  const gd = desc.grass === false ? null : desc.grass || biome.grass ? { ...(biome.grass || {}), ...(typeof desc.grass === 'object' ? desc.grass : {}) } : null;
  if (gd && land.control && (biome.grass || typeof desc.grass === 'object')) grass = createGrass(ctx, land, { exclude: exc, ...gd, ...(gd.exclude && typeof gd.exclude !== 'function' ? { exclude: regions(gd.exclude, 4) } : {}) }, h.root);

  const pub = i => ({ id: i.id, x: i.x, y: i.y, z: i.z, scale: i.scale, yaw: i.yaw, radiusM: i.radiusM, heightM: i.heightM, variant: i.v });
  Object.assign(h, {
    get instances() { return inst.filter(i => !i.dead).map(pub); },
    get colliders() { return inst.filter(i => !i.dead && i.set.cls !== 'small').map(i => ({ x: i.x, y: i.y, z: i.z, radiusM: i.set.kind === 'rock' ? i.radiusM * 0.8 : Math.max(0.15, i.set.variants[i.v].trunkM * i.scale * 1.2), heightM: i.heightM, id: i.id })); },
    removeNear(x, z, rad) { let n = 0; for (const i of inst) if (!i.dead && Math.hypot(i.x - x, i.z - z) < rad) { i.dead = true; n++; } dirty = true; return n; },
    canopyAt: (x, z) => (land.masksAt ? land.masksAt(x, z, M).canopy : cover(x, z)),
    coverAt: cover, grass, _inst: inst,
    beforeRender() { sort(false); grass?.update(); },
    setTier() { dirty = true; grass?.rebuild(); },
    onDispose() {
      for (const B of batches) for (const L of B.lods) for (const m of L.meshes) { m.dispose(); }
      imp?.dispose(); grass?.dispose(); const i = ctx.scatters.indexOf(h); if (i >= 0) ctx.scatters.splice(i, 1);
    },
  });
  const st = h.stats; h.stats = () => ({ ...st(), instances: inst.length, trees, impostors: imp ? imp.mesh.geometry.instanceCount : 0, grass: grass?.count() || 0 });
  ctx.scatters.push(h);
  sort(true);
  return h;
}

async function buildImpostors(ctx, sets, res, season) {
  const frames = [], layer = new Map(), imgs = [];
  await Promise.all(sets.map(async S => { S._imp = await Promise.all(S.impostor.files.map(f => ctx.assets.pixels(f))); }));
  for (const S of sets) {
    const [a, n] = S._imp; if (!a || !n) continue;
    const ids = [];
    S.impostor.frames.forEach((fr, v) => { ids.push(frames.length); const v2 = S.variants[0].lods[0].find(p => p.kind === 'leaf')?.v2; frames.push({ ...fr, gain: S.impostor.gain ?? (v2 ? TUNING.canopyAlbedoGain : undefined), v2 }); imgs.push({ a, n, v, nv: S.impostor.frames.length }); });
    layer.set(S, ids);
  }
  if (!frames.length) return null;
  const size = res * 4, L = frames.length;
  let cols = 1; while (cols * cols < L) cols *= 2;
  let rows = 1; while (cols * rows < L) rows *= 2;
  const AW = cols * size, AH = rows * size, ad = new Uint8Array(AW * AH * 4), nd = new Uint8Array(AW * AH);
  const blit = (img, v, nv, dst, k, div = 1) => {
    const size = res * 4 / div, AW = cols * size;
    const sw = img.w, shh = img.h / nv, ox = (k % cols) * size, oy = Math.floor(k / cols) * size;
    for (let y = 0; y < size; y++) { const sy = Math.floor(v * shh + (y + 0.5) / size * shh) * sw; for (let x = 0; x < size; x++) { const s = (sy + Math.floor((x + 0.5) / size * sw)) * 4, d = ((oy + y) * AW + ox + x) * 4; dst[d] = img.data[s]; dst[d + 1] = img.data[s + 1]; dst[d + 2] = img.data[s + 2]; dst[d + 3] = img.data[s + 3]; } }
  };
  imgs.forEach((i, k) => { blit(i.a, i.v, i.nv, ad, k); blit(i.n, i.v, i.nv, nd, k, 2); });
  const mips = coverageMips(ad, AW, AH);
  const A = dataTex(mips[0].data, AW, AH, { srgb: true }); A.mipmaps = mips; A.minFilter = THREE.LinearMipmapLinearFilter; A.generateMipmaps = false;
  const Nt = dataTex(nd, AW / 2, AH / 2, { mips: true });
  for (const S of sets) delete S._imp;
  const bytes = AW * AH * 4 * 1.66; ctx.assets.trim(); ctx.texBytes += bytes;
  const cap = ctx.tier.maxTrees + 500;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = s => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const a = mk(4), b = mk(4), c = mk(3); g.setAttribute('iA', a); g.setAttribute('iB', b); g.setAttribute('iC', c); g.instanceCount = 0;
  const mat = ctx.gfx.impostorMaterial(ctx, { a: A, n: Nt, frames, grid: [cols, rows], season, avg: sets[0].avg, oct: sets[0].impostor.enc === 'oct' });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'nature-impostors'; mesh.userData.kit = { noShadow: true };
  return { mesh, a, b, c, cap, layer, dispose() { g.dispose(); mat.dispose(); A.dispose(); Nt.dispose(); ctx.texBytes -= bytes; } };
}
