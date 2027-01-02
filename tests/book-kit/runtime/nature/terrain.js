// Terrain handle: height sources, chunked LOD geometry, material masks and queries.
import * as THREE from '../three.js';
import { TUNING } from './tuning.js';
import { Field, decodeTerrain, maskAt, coverAt, shapeFn, analyse, shadowCeiling, boxBlur, RELIEF } from './heightfield.js';
import { biomeOf, SLOTS, GROUND_FALLBACK } from './biomes.js';
import { arrayTex, groundPixels } from './assets.js';
import { macroNoise, fbmField, stretch } from './noise.js';
import { clamp, lerp, smooth, D2R, R2D, makeNoise, region, regions, spline, rgb, dataTex } from './util.js';

const toSrgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

// ------------------------------------------------------------------ layer textures
async function loadLayers(ctx, specs, extra = []) {
  const size = Math.min(ctx.tier.terrainTex, ctx.engine.q.tex || 1024), px = size * size;
  extra = extra.filter(e => e && ctx.assets.info(e)?.kind === 'ground');
  const ids = [...new Set([...specs.map(s => s.id), ...extra])], n = ids.length;
  const A = new Uint8Array(px * 4 * n), B = new Uint8Array(px * 4 * n), layers = [];
  const got = await Promise.all(ids.map(id => groundPixels(ctx.engine, ctx.assets, id, size)));
  let fill = null; const done = new Set();
  const far = [];
  [...specs, ...extra.map(id => ({ id }))].forEach((s, slot) => {
    const l = ids.indexOf(s.id), g = got[l], fb = GROUND_FALLBACK[s.id] || GROUND_FALLBACK.soil, o = l * px * 4;
    const avg = g?.info?.avg || fb[0];
    if (done.has(l)) { /* shared */ } else if (g) {
      for (let i = 0; i < px; i++) {
        const k = i * 4, d = o + k;
        A[d] = g.a[k]; A[d + 1] = g.a[k + 1]; A[d + 2] = g.a[k + 2]; A[d + 3] = g.h ? g.h[k] : 128;
        B[d] = g.n ? g.n[k] : 128; B[d + 1] = g.n ? g.n[k + 1] : 128; B[d + 2] = g.n ? g.n[k + 2] : 200; B[d + 3] = g.h ? g.h[k + 1] : 255;
      }
    } else {
      fill ||= [stretch(fbmField(size, 8, 5, 21, 0.6)), stretch(fbmField(size, 16, 4, 22, 0.6))];
      const c = avg.map(toSrgb);
      for (let i = 0; i < px; i++) {
        const d = o + i * 4, v = fill[l & 1][i], m = 0.75 + 0.5 * v;
        A[d] = Math.min(255, c[0] * m * 255); A[d + 1] = Math.min(255, c[1] * m * 255); A[d + 2] = Math.min(255, c[2] * m * 255); A[d + 3] = v * 255;
        const x = i % size, y = (i / size) | 0, f = fill[l & 1];
        B[d] = 128 + (f[y * size + (x + size - 1) % size] - f[y * size + (x + 1) % size]) * 600; B[d + 1] = 128 + (f[((y + 1) % size) * size + x] - f[((y + size - 1) % size) * size + x]) * 600; B[d + 2] = 215; B[d + 3] = 160 + v * 95;
      }
    }
    done.add(l);
    let tint = rgb(s.tint);
    if (s.color) { const t = rgb(s.color); tint = tint.map((v, i) => v * t[i] / Math.max(1e-3, avg[i])); }
    (slot < specs.length ? layers : far).push({ slot: SLOTS[slot] || 'aerial', layer: l, id: s.id, tint, avg: avg.map((v, i) => v * tint[i]), sizeM: s.sizeM ?? g?.info?.sizeM ?? 3, depthM: s.depthM ?? g?.info?.depthM ?? 0.06,
      rough: s.rough ?? 0, surface: s.surface || g?.info?.surface || fb[1], rotate: (g?.info?.tile || 'hex') === 'hex' ? 1 : 0, loaded: !!g, cliff: !!g?.info?.cliff, crowns: g?.info?.aux === 'crowns' });
  });
  ctx.assets.trim();
  const aniso = ctx.engine.q.aniso || 4;
  return { layers, aerial: far, a: arrayTex(A, size, size, n, { srgb: true, aniso }), n: arrayTex(B, size, size, n, { aniso }), bytes: px * 4 * n * 2 * 1.33 };
}

// ------------------------------------------------------------------ control maps
// Eight RGBA layers per terrain: [splat0, splat1, light, extra] for near, then far.
// splat0: alt, rock bias, path, scree    splat1: shore, snow, wet, grass
// light: normal x, normal z, ao, sun visibility    extra: canopy, flow, moisture, hole/scorch
class Control {
  constructor(field, res) {
    this.f = field; this.res = res; this.size = field.x1 - field.x0; this.x0 = field.x0; this.z0 = field.z0; this.texel = this.size / res;
    this.h = new Float32Array(res * res); this.L = [0, 1, 2, 3].map(() => new Uint8Array(res * res * 4));
    this.ceil = new Float32Array(res * res).fill(-1e9);
  }
  X(i) { return this.x0 + (i + 0.5) * this.texel; }
  Z(j) { return this.z0 + (j + 0.5) * this.texel; }
  get(l, c, x, z) {
    const r = this.res, fx = clamp((x - this.x0) / this.texel - 0.5, 0, r - 1.001), fz = clamp((z - this.z0) / this.texel - 0.5, 0, r - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, d = this.L[l], k = (j * r + i) * 4 + c, s = r * 4;
    return ((d[k] * (1 - u) + d[k + 4] * u) * (1 - v) + (d[k + s] * (1 - u) + d[k + s + 4] * u) * v) / 255;
  }
  ceilAt(x, z) { const r = this.res; return this.ceil[clamp(((z - this.z0) / this.texel) | 0, 0, r - 1) * r + clamp(((x - this.x0) / this.texel) | 0, 0, r - 1)]; }
  inside(x, z) { return x >= this.x0 && z >= this.z0 && x <= this.x0 + this.size && z <= this.z0 + this.size; }
}

export async function createTerrain(ctx, desc) {
  const { engine, assets } = ctx, Q = ctx.tier;
  const biome = biomeOf(desc.biome), seed = desc.seed ?? 1, N = makeNoise(seed * 7 + 3);
  const rules = { rockSlopeDeg: [34, 46], screeSlopeDeg: [28, 38], altAmount: 0.4, macro: 1, strata: 0, strataM: 8, shoreM: TUNING.shoreBandM * 1.5, moisture: 0, ...biome.rules, ...(desc.rules || {}) };
  const offset = desc.offset || [0, 0, 0];

  // ---------------------------------------------------------------- height sources
  const loadPack = async id => { if (!id) return null; if (id.arrays) return decodeTerrain(id, offset); const rel = assets.info(id)?.file || (id.endsWith('.bin') ? id : `terrain/${id}.bin`); if (!assets.has(id) && !id.endsWith('.bin')) return null; const p = await assets.pack(rel); return p ? decodeTerrain(p, offset) : null; };
  let near = await loadPack(desc.pack);
  const farD = desc.far === false ? null : { ...(typeof desc.far === 'object' ? desc.far : {}) };
  let far = farD ? await loadPack(farD.pack || near?.meta.far) : null;
  const water = desc.waterLevelM ?? (near?.meta.waterLevelM !== undefined ? near.meta.waterLevelM + offset[1] : undefined);
  let exact = null, bounds = desc.bounds;
  if (desc.height) exact = desc.height;
  else if (desc.grid) { const g = desc.grid; const G = new Field(g.nx, g.nz, g.cellM, g.x0 ?? 0, g.z0 ?? 0, g.data); exact = (x, z) => G.at(x, z); bounds ||= G.bounds; }
  bounds ||= near ? near.bounds : [-128, -128, 128, 128];
  const cx = (bounds[0] + bounds[2]) / 2, cz = (bounds[1] + bounds[3]) / 2, span = Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
  const inB = (x, z) => x >= bounds[0] && x <= bounds[2] && z >= bounds[1] && z <= bounds[3];
  const outD = (x, z) => Math.hypot(Math.max(bounds[0] - x, 0, x - bounds[2]), Math.max(bounds[1] - z, 0, z - bounds[3]));

  const shape = desc.shape || biome.shape || 'hills';
  let base;
  if (exact) base = exact;
  else if (near) base = (x, z) => near.cubic(x, z);
  else { const f = shapeFn(shape, { size: Math.max(span, desc.shapeSizeM || 600), relief: desc.reliefM, seed }); const b0 = desc.baseM || 0; base = (x, z) => f(x - cx, z - cz) + b0; }

  // paths and clearings
  const paths = (desc.paths || []).map(p => ({ ...p, R: region({ points: p.points, widthM: p.widthM ?? 3, featherM: p.featherM ?? TUNING.pathFeatherM, smooth: p.smooth }) }));
  const clears = (desc.clearings || []).map(c => ({ ...c, R: region(c, 3) }));
  const holes = regions(desc.holes, 0.5);
  const modify = !exact || desc.modify;
  let shaped = base;
  if (modify && (paths.some(p => p.flatten) || clears.some(c => c.flatten))) {
    const mods = [];
    for (const c of clears) if (c.flatten && c.R.box) { const b = c.R.box, y = c.y ?? base((b[0] + b[2]) / 2, (b[1] + b[3]) / 2), k = c.flatten === true ? 1 : c.flatten, f = c.blendM ?? 6; mods.push((x, z, h) => lerp(h, y, k * (1 - smooth(0, f, c.R.dist(x, z))))); }
    for (const p of paths) if (p.flatten) {
      const P = spline(p.points, 4), w = (p.widthM ?? 3) / 2, k = p.flatten === true ? 1 : p.flatten;
      let Y = P.map(q => base(q[0], q[1])); for (let it = 0; it < 6; it++) Y = Y.map((y, i) => (Y[Math.max(0, i - 1)] + y * 2 + Y[Math.min(Y.length - 1, i + 1)]) / 4);
      const b = p.R.box;
      mods.push((x, z, h) => {
        if (x < b[0] - 8 || z < b[1] - 8 || x > b[2] + 8 || z > b[3] + 8) return h;
        let best = 1e9, y = h;
        for (let i = 1; i < P.length; i++) { const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; y = lerp(Y[i - 1], Y[i], t); } }
        return lerp(h, y - 0.05, k * (1 - smooth(w * 0.8, w + 5, best)));
      });
    }
    shaped = (x, z) => { let h = base(x, z); for (const m of mods) h = m(x, z, h); return h; };
  }

  // distant land
  const farR = farD ? farD.radiusM ?? (far ? (far.x1 - far.x0) / 2 : TUNING.terrainFarRadiusM) : 0;
  let outer;
  if (far) outer = (x, z) => far.cubic(x, z);
  else if (farD?.height) outer = farD.height;
  else if (farD) {
    // continue the edge outward and raise ranges behind it
    const fs = farD.shape || biome.far || 'mountains', H = farD.heightM ?? (RELIEF[fs] ?? 0.1) * Math.min(farR, 8000) * 1.2, blend = farD.blendM ?? Math.max(TUNING.terrainFarBlendM, span * 0.5);
    const f = shapeFn(fs === 'valley' || fs === 'canyon' || fs === 'coast' ? 'mountains' : fs, { size: Math.min(farR, 6000) * 1.2, relief: H, seed: seed + 11 });
    let mean = 0; const E = 32, ring = [];
    for (let i = 0; i < E; i++) { const a = i / E * Math.PI * 2, x = clamp(cx + Math.cos(a) * span, bounds[0], bounds[2]), z = clamp(cz + Math.sin(a) * span, bounds[1], bounds[3]); ring.push(base(x, z)); mean += ring[i] / E; }
    const open = farD.open, oa = open ? open.azimuthDeg * D2R : 0, ow = open ? (open.widthDeg ?? 60) * D2R / 2 : 0;
    const sea = shape === 'coast' || shape === 'island' || water !== undefined && mean < water;
    outer = (x, z) => {
      const ex = clamp(x, bounds[0], bounds[2]), ez = clamp(z, bounds[1], bounds[3]), d = Math.hypot(x - ex, z - ez);
      const e = base(ex, ez);
      // widen the footprint of the edge sample with distance
      let k = smooth(0, blend, d), g = smooth(blend * 0.3, blend + farR * 0.35, d);
      if (open) { let da = Math.abs(Math.atan2(x - cx, z - cz) - oa) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da; g *= smooth(ow * 0.5, ow * 1.3, da); }
      if (sea || (water !== undefined && e < water + 1)) g *= smooth(water - 2, water + 10, e);
      const roll = N.fbm(x / 300, z / 300, 3) * 12 * k;
      return lerp(e, Math.max(mean, water ?? -1e9) * 0.5 + e * 0.5, k) + (water !== undefined && e < water ? 0 : roll + Math.max(0, f(x, z)) * g);
    };
  } else outer = (x, z) => base(clamp(x, bounds[0], bounds[2]), clamp(z, bounds[1], bounds[3]));

  const inner = near && !exact ? near.bounds : bounds;
  const seam = far && near ? Math.min(40, span * 0.05) : 0;
  const heightAt = exact && !modify
    ? (x, z) => (inB(x, z) ? exact(x, z) : outer(x, z))
    : (x, z) => {
      const e = Math.min(x - inner[0], z - inner[1], inner[2] - x, inner[3] - z);
      if (e < 0) return farD || far ? outer(x, z) : shaped(clamp(x, inner[0], inner[2]), clamp(z, inner[1], inner[3]));
      const h = shaped(x, z);
      return seam && e < seam ? lerp(outer(x, z), h, smooth(0, seam, e)) : h;
    };

  // ---------------------------------------------------------------- control maps
  const res = Q.splatRes;
  const nearBox = near && !exact ? near.bounds : [cx - span / 2, cz - span / 2, cx + span / 2, cz + span / 2];
  const sampleField = (box, n, f) => Field.cover(box, n, f);
  const hn = Math.min(res, exact ? 257 : 513);
  const nearH = near && !exact && shaped === base ? near : sampleField(nearBox, Math.min(hn, 513) | 1, heightAt);
  if (!nearH.masks) { const A = analyse(sampleField(nearBox, Math.min(128, res), (x, z) => nearH.at(x, z))); nearH.masks = A.masks; }
  if (near?.cover && !exact && desc.landCover !== false) nearH.cover = near.cover; else if (desc.landCover === false) nearH.cover = null;
  let farH = null;
  if (farD) {
    const fbox = far ? far.bounds : [cx - farR, cz - farR, cx + farR, cz + farR];
    farH = far || sampleField(fbox, 257, heightAt);
    if (!farH.masks) farH.masks = analyse(sampleField(fbox, 128, (x, z) => farH.at(x, z))).masks;
    if (!far && !farD.height) { const o = outer; outer = (x, z) => (outD(x, z) < farH.cell * 3 ? o(x, z) : farH.cubic(x, z)); }
  }

  const used = { snow: rules.snowLineM !== undefined || desc.snowLayer || desc.paint || desc.splat, shore: water !== undefined || desc.paint || desc.splat || desc.shoreLayer, path: paths.length || clears.length || desc.paint || desc.splat || desc.pathLayer };
  const specs = SLOTS.map(s => { const k = used[s] === false && !desc.layers?.[s] ? (s === 'path' ? 'floor' : 'base') : s; const v = desc.layers?.[k] ?? biome.layers[k] ?? biome.layers.base; return typeof v === 'string' ? { id: v } : v; });
  const aerial = (desc.aerial || biome.aerial || ['rock_aerial', 'ground_aerial']).map((id, i) => (assets.has(id) ? id : i ? 'ground_aerial' : 'rock_aerial')).slice(0, 2);
  if (aerial.length === 2 && aerial.every(id => assets.has(id))) aerial.push('crowns_aerial');
  const tex = ctx.bridge ? await loadLayers(ctx, specs, engine.q.level >= 1 ? aerial : []) : { layers: specs.map((s, i) => ({ slot: SLOTS[i], id: s.id, avg: (GROUND_FALLBACK[s.id] || GROUND_FALLBACK.soil)[0], surface: (GROUND_FALLBACK[s.id] || GROUND_FALLBACK.soil)[1], sizeM: 3 })), bytes: 0 };
  const grassy = l => (tex.layers[l].surface === 'grass' ? 1 : 0);

  const splatIn = desc.splat;
  const M = { alt: 0, rock: 0, path: 0, shore: 0, snow: 0, wet: 0, grass: 0, scree: 0, flow: 0, moisture: 0, ao: 1, canopy: 0 };
  function evalMasks(F, x, z, y, slope, isNear, o) {
    const flow = maskAt(F, 0, x, z), sed = maskAt(F, 2, x, z), ao = maskAt(F, 3, x, z);
    let moist = maskAt(F, 1, x, z); if (rules.moisture) moist = lerp(moist, rules.moisture, 0.6);
    const n1 = N.fbm(x / 60, z / 60, 3), n2 = N.fbm(x / 400 + 9, z / 400, 3), n3 = N(x / 9, z / 9);
    o.flow = flow; o.moisture = moist; o.ao = ao; o.canopy = 0;
    const a = rules.altAmount;
    o.alt = a <= 0 ? 0 : smooth(0.5 - a * 0.5 - 0.12, 0.5 - a * 0.5 + 0.12, 0.5 + n1 * 0.55 + n2 * 0.4 + (0.5 - moist) * 0.5 + sed * 0.3 - 0.1);
    o.rock = 0;
    if (F.cover) { o.alt = clamp(coverAt(F, 2, x, z) * (rules.altScale ?? 1)); o.rock = coverAt(F, 1, x, z); o.scree = coverAt(F, 3, x, z); }
    else o.scree = clamp(smooth(rules.screeSlopeDeg[0], rules.screeSlopeDeg[1], slope + n1 * 6) * 0.9 + smooth(0.55, 0.9, flow) * (rules.flowScree ?? 0.5) + (rules.strata ? sed * 0.5 : 0));
    o.path = 0; o.shore = 0; o.wet = 0; o.snow = 0;
    if (water !== undefined) {
      const dy = y - water, band = rules.shoreM * (0.7 + 0.6 * (n1 + 0.5));
      o.shore = 1 - smooth(band * 0.6, band, dy + n3 * 0.3);
      o.wet = (1 - smooth(0.05, Math.min(0.9, band * 0.4), dy + n3 * 0.15)) * 0.8;
    }
    if (rules.snowLineM !== undefined) o.snow = smooth(rules.snowLineM - 120, rules.snowLineM + 120, y + n2 * 220 + n1 * 90 + smooth(0.3, 0.8, flow) * 260 + (1 - ao) * 300 - Math.max(0, slope - 25) * 12) * (1 - smooth(40, 54, slope + n1 * 8));
    let g = 1;
    if (isNear) {
      for (const p of paths) { const v = p.R.at(x + n3 * 0.6, z - n3 * 0.5); if (v > 0) { const k = v * (p.wear ?? 1); if (p.layer && p.layer !== 'path' && p.layer in o) o[p.layer] = Math.max(o[p.layer], k); else o.path = Math.max(o.path, k); } }
      for (const c of clears) { const v = c.R.at(x, z); if (v > 0) { if (c.layer) { const s = c.layer in o ? c.layer : 'path'; o[s] = Math.max(o[s], v); } if (c.grass !== undefined) g = lerp(g, c.grass, v); } }
      if (splatIn) {
        const i = clamp(((x - bounds[0]) / (bounds[2] - bounds[0]) * splatIn.nx) | 0, 0, splatIn.nx - 1), j = clamp(((z - bounds[1]) / (bounds[3] - bounds[1]) * splatIn.nz) | 0, 0, splatIn.nz - 1), C = splatIn.channels.length;
        splatIn.channels.forEach((c, q) => { o[c] = splatIn.data[(j * splatIn.nx + i) * C + q] / 255; });
      }
      for (const oc of desc.occluders || []) { const d = Math.hypot(x - oc.x, z - oc.z) / (oc.radiusM || 2); if (d < 1.6) o.ao *= 1 - (oc.k ?? 0.5) * (1 - smooth(0.5, 1.6, d)); }
    }
    const rk = Math.max(o.rock, smooth(rules.rockSlopeDeg[0], rules.rockSlopeDeg[1], slope));
    o.grass = g * lerp(grassy(0), grassy(1) * 0.7, o.alt) * (1 - rk) * (1 - o.scree) * (1 - smooth(0.2, 0.7, o.path)) * (1 - o.shore) * (1 - o.snow);
    if (rules.treeLineM !== undefined) o.grass *= 1 - smooth(rules.treeLineM, rules.treeLineM + 250, y) * 0.8;
    if (desc.paint) desc.paint(x, z, o);
    return o;
  }

  function buildControl(F, r, isNear) {
    const C = new Control(F, r), t = C.texel, h = C.h;
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) h[j * r + i] = F.at(C.X(i), C.Z(j));
    const [s0, s1, li, ex] = C.L;
    // masks are evaluated on a coarser grid when large, except paths
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) {
      const k = j * r + i, q = k * 4;
      const dx = (h[j * r + Math.min(r - 1, i + 1)] - h[j * r + Math.max(0, i - 1)]) / (2 * t), dz = (h[Math.min(r - 1, j + 1) * r + i] - h[Math.max(0, j - 1) * r + i]) / (2 * t);
      const il = 1 / Math.hypot(dx, 1, dz), slope = Math.atan(Math.hypot(dx, dz)) * R2D, x = C.X(i), z = C.Z(j);
      evalMasks(F, x, z, h[k], slope, isNear, M);
      s0[q] = clamp(M.alt) * 255; s0[q + 1] = clamp(M.rock) * 255; s0[q + 2] = clamp(M.path) * 255; s0[q + 3] = clamp(M.scree) * 255;
      s1[q] = clamp(M.shore) * 255; s1[q + 1] = clamp(M.snow) * 255; s1[q + 2] = clamp(M.wet) * 255; s1[q + 3] = clamp(M.grass) * 255;
      li[q] = (-dx * il * 0.5 + 0.5) * 255; li[q + 1] = (-dz * il * 0.5 + 0.5) * 255; li[q + 2] = clamp(M.ao) * 255; li[q + 3] = 255;
      ex[q] = clamp(M.canopy) * 255; ex[q + 1] = flow8(M.flow); ex[q + 2] = clamp(M.moisture) * 255; ex[q + 3] = isNear && desc.holes ? holes(x, z) * 255 : 0;
    }
    return C;
  }
  const flow8 = v => clamp(v) * 255;
  const cNear = buildControl(nearH, res, true), cFar = farH ? buildControl(farH, res, false) : null;
  const ctlAt = (x, z) => (cNear.inside(x, z) || !cFar ? cNear : cFar);

  let ctlTex = null;
  const ctlData = ctx.bridge ? new Uint8Array(res * res * 4 * 8) : null;
  function upload() {
    if (!ctlData) return;
    [cNear, cFar || cNear].forEach((C, c) => C.L.forEach((L, l) => ctlData.set(L, (c * 4 + l) * res * res * 4)));
    if (!ctlTex) ctlTex = arrayTex(ctlData, res, res, 8, { repeat: false, mips: true, aniso: 1 }); else ctlTex.needsUpdate = true;
  }

  // far sun shadows
  let bakedSun = null;
  function bakeSun(force) {
    const s = engine.env.sunDir;
    if (!Q.farShadow || desc.farShadow === false) return false;
    if (!force && bakedSun && bakedSun.angleTo(s) < TUNING.terrainShadowRebakeDeg * D2R) return false;
    bakedSun = s.clone(); const sun = s.toArray();
    const run = (C, outerC) => {
      // work at <= 512 and upsample
      const r = Math.min(res, 512), st = res / r, hh = st === 1 ? C.h : Float32Array.from({ length: r * r }, (_, k) => C.h[Math.floor((k / r | 0) * st) * res + Math.floor((k % r) * st)]);
      const ceil = shadowCeiling(hh, r, C.texel * st, C.x0, C.z0, sun, undefined, outerC ? (x, z) => outerC.ceilAt(x, z) : null, outerC ? C.texel * st * 4 : 0);
      const vis = new Float32Array(r * r), soft = C.texel * st * 0.6 + 0.3;
      for (let k = 0; k < r * r; k++) vis[k] = 1 - smooth(soft * 0.5, soft * 2.5, ceil[k] - hh[k]);
      const vb = boxBlur(vis, r, 1);
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const k = ((j / st) | 0) * r + ((i / st) | 0); C.L[2][(j * res + i) * 4 + 3] = vb[k] * 255; C.ceil[j * res + i] = ceil[k]; }
    };
    if (cFar) run(cFar, null);
    run(cNear, cFar);
    return true;
  }
  bakeSun(true); upload();

  // height texture for grass and water
  const hr = Math.min(512, Math.max(128, res / 2 | 0)), hd = new Float32Array(hr * hr);
  let hmin = Infinity, hmax = -Infinity;
  for (let j = 0; j < hr; j++) for (let i = 0; i < hr; i++) { const v = heightAt(cNear.x0 + (i + 0.5) / hr * cNear.size, cNear.z0 + (j + 0.5) / hr * cNear.size); hd[j * hr + i] = v; if (v < hmin) hmin = v; if (v > hmax) hmax = v; }
  const hTex = dataTex(hd, hr, hr, { format: THREE.RedFormat, type: THREE.FloatType, linear: false });

  // ---------------------------------------------------------------- handle
  const h = ctx.handle(desc, 'terrain');
  const eps = Math.max(0.25, (near?.cell || 0.5));
  const normalAt = (x, z, out = new THREE.Vector3()) => out.set(heightAt(x - eps, z) - heightAt(x + eps, z), 2 * eps, heightAt(x, z - eps) - heightAt(x, z + eps)).normalize();
  const slopeAt = (x, z) => Math.acos(clamp(normalAt(x, z, _n).y, -1, 1)) * R2D, _n = new THREE.Vector3();
  const masksAt = (x, z, o = {}) => {
    const C = ctlAt(x, z);
    o.alt = C.get(0, 0, x, z); o.path = C.get(0, 2, x, z); o.scree = C.get(0, 3, x, z);
    o.rock = Math.max(C.get(0, 1, x, z), smooth(rules.rockSlopeDeg[0], rules.rockSlopeDeg[1], slopeAt(x, z)));
    o.shore = C.get(1, 0, x, z); o.snow = C.get(1, 1, x, z); o.wet = C.get(1, 2, x, z); o.grass = C.get(1, 3, x, z);
    o.ao = C.get(2, 2, x, z); o.canopy = C.get(3, 0, x, z); o.flow = C.get(3, 1, x, z); o.moisture = C.get(3, 2, x, z);
    return o;
  };
  const _m = {};
  const surfaceAt = (x, z) => {
    const m = masksAt(x, z, _m), L = tex.layers;
    const s = m.snow > 0.5 || engine.env.snow > 0.6 ? 5 : m.rock > 0.5 ? 2 : m.path > 0.5 ? 3 : m.shore > 0.5 ? 4 : m.scree > 0.5 ? 6 : m.canopy > 0.5 ? 7 : m.alt > 0.5 ? 1 : 0;
    return L[s].surface;
  };

  // ---------------------------------------------------------------- geometry
  let mat = null, chunks = new Map(), G = Q.terrainGrid, cell0 = desc.cellM ?? Q.terrainCellM;
  const world = farD ? Math.max(farR * 2, span) : span;
  const wcx = far ? (far.x0 + far.x1) / 2 : cx, wcz = far ? (far.z0 + far.z1) / 2 : cz;
  let levels, root, index;
  const group = new THREE.Group(); h.root.add(group);
  // selected chunks are merged into a few meshes, one per sector around the camera
  let merged = new Map(), active = 0;
  function setupLod() {
    for (const m of merged.values()) { m.geometry.dispose(); group.remove(m); } merged = new Map(); chunks = new Map();
    G = ctx.tier.terrainGrid; cell0 = desc.cellM ?? ctx.tier.terrainCellM;
    levels = Math.max(0, Math.ceil(Math.log2(world / (G * cell0)))); root = G * cell0 * 2 ** levels;
    index = gridIndex(G);
  }
  function gridIndex(n) {
    const I = [], w = n + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i + j) & 1) I.push(a, c, b, b, c, d); else I.push(a, c, d, a, d, b); }
    const ring = edgeRing(n), base = w * w;
    for (let e = 0; e < ring.length; e++) { const a = ring[e], b = ring[(e + 1) % ring.length], c = base + e, d = base + (e + 1) % ring.length; I.push(a, b, c, b, d, c); }
    return new Uint16Array(I);
  }
  function edgeRing(n) { const w = n + 1, r = []; for (let i = 0; i < n; i++) r.push(i); for (let j = 0; j < n; j++) r.push(j * w + n); for (let i = n; i > 0; i--) r.push(n * w + i); for (let j = n; j > 0; j--) r.push(j * w); return r; }

  const srcFor = cell => (x, z) => {
    // coarse chunks read the cached grids
    if (cell < 4 || (exact && inB(x, z))) return heightAt(x, z);
    if (nearH.inside(x, z)) return nearH.at(x, z);
    return farH ? farH.at(x, z) : heightAt(x, z);
  };
  function buildChunk(l, ix, iz) {
    const size = G * cell0 * 2 ** l, cell = size / G, x0 = wcx - root / 2 + ix * size, z0 = wcz - root / 2 + iz * size, w = G + 1, W = G + 3;
    const f = srcFor(cell), H = new Float32Array(W * W);
    const lim = farD ? null : bounds;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = f(x0 + (i - 1) * cell, z0 + (j - 1) * cell);
    const ring = edgeRing(G), nv = w * w + ring.length, P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 3, q = (j + 1) * W + i + 1; let x = x0 + i * cell, z = z0 + j * cell, y = H[q];
      if (lim && !inB(x, z)) { x = clamp(x, lim[0], lim[2]); z = clamp(z, lim[1], lim[3]); y = heightAt(x, z); }
      P[k] = x; P[k + 1] = y; P[k + 2] = z; if (y < lo) lo = y; if (y > hi) hi = y;
      const nx = H[q - 1] - H[q + 1], nz = H[q - W] - H[q + W], ny = 2 * cell, il = 1 / Math.hypot(nx, ny, nz);
      Nn[k] = nx * il; Nn[k + 1] = ny * il; Nn[k + 2] = nz * il;
    }
    const drop = cell * 1.5 + 0.2;
    ring.forEach((v, e) => { const k = (w * w + e) * 3; P[k] = P[v * 3]; P[k + 1] = P[v * 3 + 1] - drop; P[k + 2] = P[v * 3 + 2]; Nn[k] = Nn[v * 3]; Nn[k + 1] = Nn[v * 3 + 1]; Nn[k + 2] = Nn[v * 3 + 2]; });
    return { P, N: Nn, box: new THREE.Box3(new THREE.Vector3(x0, lo - drop, z0), new THREE.Vector3(x0 + size, hi, z0 + size)), cast: (desc.castShadow ?? hi - lo > size * 0.08) && size < 300, used: 0, l, ix, iz };
  }
  function mergeChunks(list) {
    const nv = list[0].P.length / 3, ni = index.length, P = new Float32Array(nv * 3 * list.length), Nn = new Float32Array(P.length);
    const I = nv * list.length < 65536 ? new Uint16Array(ni * list.length) : new Uint32Array(ni * list.length), box = new THREE.Box3();
    list.forEach((c, k) => { P.set(c.P, k * nv * 3); Nn.set(c.N, k * nv * 3); const o = k * nv, b = k * ni; for (let i = 0; i < ni; i++) I[b + i] = index[i] + o; box.union(c.box); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = desc.receiveShadow ?? true; m.castShadow = list[0].cast;
    m.userData.kit = { static: true }; m.name = 'terrain-chunk';
    return m;
  }
  // height range per node for distance tests
  const ranges = new Map();
  function nodeRange(l, ix, iz) {
    const key = l * 1e10 + ix * 1e5 + iz; let r = ranges.get(key); if (r) return r;
    const size = G * cell0 * 2 ** l, x0 = wcx - root / 2 + ix * size, z0 = wcz - root / 2 + iz * size; let lo = Infinity, hi = -Infinity;
    const F = farH && !(nearH.inside(x0, z0) && nearH.inside(x0 + size, z0 + size)) ? farH : nearH;
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const y = F.at(x0 + i * size / 4, z0 + j * size / 4); if (y < lo) lo = y; if (y > hi) hi = y; }
    ranges.set(key, r = [lo, hi]); return r;
  }
  const camP = new THREE.Vector3(), lastP = new THREE.Vector3(1e9, 0, 0); let tick = 0;
  function select(force) {
    if (!mat) return;
    engine.camera.getWorldPosition(camP);
    if (!force && camP.distanceToSquared(lastP) < cell0 * cell0 * 4) return;
    lastP.copy(camP); tick++;
    const K = ctx.tier.terrainRange; let budget = force || engine.fixedStep ? 1e9 : 6;
    const want = [];
    const visit = (l, ix, iz) => {
      const size = G * cell0 * 2 ** l, x0 = wcx - root / 2 + ix * size, z0 = wcz - root / 2 + iz * size;
      if (!farD && (x0 > bounds[2] || z0 > bounds[3] || x0 + size < bounds[0] || z0 + size < bounds[1])) return;
      if (l > 0) {
        const [lo, hi] = nodeRange(l, ix, iz);
        const d = Math.hypot(Math.max(x0 - camP.x, 0, camP.x - x0 - size), Math.max(lo - camP.y, 0, camP.y - hi), Math.max(z0 - camP.z, 0, camP.z - z0 - size));
        if (d < size * K * 0.5) { for (let c = 0; c < 4; c++) visit(l - 1, ix * 2 + (c & 1), iz * 2 + (c >> 1)); return; }
      }
      want.push([l, ix, iz]);
    };
    visit(levels, 0, 0);
    const missing = want.filter(([l, ix, iz]) => !chunks.has(l * 1e10 + ix * 1e5 + iz));
    for (const [l, ix, iz] of missing) { if (budget-- <= 0) break; const m = buildChunk(l, ix, iz); m.used = tick; chunks.set(l * 1e10 + ix * 1e5 + iz, m); }
    if (budget < 0) { lastP.x = 1e9; return; }   // keep the old set until the new one is complete
    // group by the quadtree ancestor a few levels up, so groups stay stable while the camera moves
    const sets = new Map(), up = 2;
    for (const [l, ix, iz] of want) {
      const c = chunks.get(l * 1e10 + ix * 1e5 + iz); c.used = tick;
      const key = `${Math.min(levels, l + up)}:${ix >> up}:${iz >> up}:${c.cast ? 1 : 0}`;
      (sets.get(key) || sets.set(key, []).get(key)).push(c);
    }
    active = want.length;
    const next = new Map();
    for (const [key, list] of sets) {
      const sig = key + '|' + list.map(c => `${c.l}.${c.ix}.${c.iz}`).join();
      let m = merged.get(sig);
      if (m) merged.delete(sig); else { m = mergeChunks(list); group.add(m); }
      next.set(sig, m);
    }
    for (const m of merged.values()) { group.remove(m); m.geometry.dispose(); }
    merged = next;
    if (chunks.size > want.length * 2 + 40) for (const [k, c] of chunks) if (tick - c.used > 20) chunks.delete(k);
  }

  const uniforms = {};
  function makeMaterial() {
    if (!ctx.bridge) return;
    mat?.dispose();
    mat = ctx.gfx.terrainMaterial(ctx, { tex, ctlTex, near: cNear, far: cFar || cNear, hasFar: !!cFar, rules, biome, water, noise: macroNoise(), holes: !!desc.holes, uniforms, desc });
    for (const c of merged.values()) c.material = mat;
  }
  makeMaterial(); setupLod();

  let ctlDirty = false;
  Object.assign(h, {
    bounds, biome: desc.biome || 'temperate', rules, layers: tex.layers, waterLevelM: water, seed,
    heightAt, normalAt, slopeAt, masksAt, surfaceAt,
    heightTexture: { texture: hTex, bounds: [cNear.x0, cNear.z0, cNear.x0 + cNear.size, cNear.z0 + cNear.size], minM: hmin, maxM: hmax, res: hr },
    control: { near: cNear, far: cFar, texture: ctlTex, dirty() { ctlDirty = true; } },
    uniforms,
    // forest cover baked into the pack, or null when the pack has none
    coverAt: nearH.cover || farH?.cover ? (x, z) => { const F = nearH.inside(x, z) || !farH ? nearH : farH; return F.cover ? coverAt(F, 0, x, z) : 0; } : null,
    meta: near?.meta || null,
    raycast(o, d, maxM = 2000) {
      const O = o.isVector3 ? o : new THREE.Vector3(...o), D = (d.isVector3 ? d.clone() : new THREE.Vector3(...d)).normalize();
      let t = 0, prev = 0;
      while (t < maxM) {
        const x = O.x + D.x * t, y = O.y + D.y * t, z = O.z + D.z * t, dy = y - heightAt(x, z);
        if (dy < 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (O.y + D.y * m < heightAt(O.x + D.x * m, O.z + D.z * m)) b = m; else a = m; } return { point: O.clone().addScaledVector(D, b), distance: b }; }
        prev = t; t += Math.max(0.1 + t * 0.01, dy * 0.5);
      }
      return null;
    },
    sunVisibility(x, y, z) {
      if (!bakedSun) return 1;
      const C = ctlAt(x, z); return 1 - smooth(0.5, 3 + C.texel, C.ceilAt(x, z) - y);
    },
    // Writes forest cover into the control maps. fn(x, z) -> 0..1 or a list of {x, z, r}.
    setCanopy(list, farFn) {
      for (const C of [cNear, cFar]) {
        if (!C) continue; const r = C.res, acc = new Float32Array(r * r);
        for (const t of list) {
          const rad = Math.max(t.r, C.texel * 0.75), ci = (t.x - C.x0) / C.texel, cj = (t.z - C.z0) / C.texel, n = Math.ceil(rad / C.texel), w = Math.min(1, (t.r / rad) ** 2) * (t.k ?? 1);
          for (let j = Math.max(0, (cj - n) | 0); j <= Math.min(r - 1, cj + n); j++) for (let i = Math.max(0, (ci - n) | 0); i <= Math.min(r - 1, ci + n); i++) { const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * C.texel / rad; if (d < 1) acc[j * r + i] += w * (1 - d * d) * 1.2; }
        }
        const b = boxBlur(acc, r, Math.max(1, Math.round(2 / C.texel)));
        for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) { const k = j * r + i; let v = b[k]; if (farFn) v = Math.max(v, farFn(C.X(i), C.Z(j), C, k)); C.L[3][k * 4] = clamp(v) * 255; }
      }
      ctlDirty = true;
    },
    stamp({ x, z, radiusM = 2, kind = 'scorch', k = 1 }) {
      const C = cNear, r = C.res, n = Math.ceil(radiusM / C.texel) + 1, ci = ((x - C.x0) / C.texel) | 0, cj = ((z - C.z0) / C.texel) | 0;
      for (let j = Math.max(0, cj - n); j <= Math.min(r - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(r - 1, ci + n); i++) {
        const v = k * (1 - smooth(0.4, 1, Math.hypot(C.X(i) - x, C.Z(j) - z) / radiusM)); if (v <= 0) continue; const q = (j * r + i) * 4, up = (l, c) => { C.L[l][q + c] = Math.max(C.L[l][q + c], v * 255); };
        if (kind === 'snow') up(1, 1); else if (kind === 'mud') { up(0, 2); up(1, 2); } else if (kind === 'scorch') { up(0, 2); C.L[2][q + 2] *= 1 - v * 0.6; } else if (kind === 'track') up(0, 2);
        C.L[1][q + 3] *= 1 - v;
      }
      ctlDirty = true;
    },
    refresh() { ranges.clear(); setupLod(); select(true); },
    set(p) { Object.assign(desc, p); if (p.rules) Object.assign(rules, p.rules); mat?.userData.update?.(p); return h; },
    setWater(w) { mat?.userData.setWater?.(w); },
    beforeRender() { if (bakeSun(false)) ctlDirty = true; if (ctlDirty) { upload(); ctlDirty = false; } select(false); },
    setTier() { makeMaterial(); setupLod(); ranges.clear(); select(true); },
    onDispose() { for (const c of merged.values()) c.geometry.dispose(); mat?.dispose(); tex.a?.dispose(); tex.n?.dispose(); ctlTex?.dispose(); hTex.dispose(); if (ctx.land === h) ctx.land = null; },
  });
  const st = h.stats; h.stats = () => ({ ...st(), texMB: +((tex.bytes + (ctlData ? ctlData.length * 1.33 : 0) + hd.byteLength) / 1e6).toFixed(1), chunks: active });
  ctx.land = h;
  select(true);
  return h;
}
