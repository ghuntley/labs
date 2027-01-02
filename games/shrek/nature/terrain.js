// Terrain mesh on the simulation lattice, splat-blended PBR layers with relief, and backdrop hills.
import * as THREE from '../vendor/three.module.min.js';
import { LIBRARY } from '../gfx/library.js';
import { clamp } from '../engine/math.js';
import { fbm, noise, smooth, regionMask, regionBox } from './field.js';
import { TUNE } from './tune.js';

export const SURF_LIB = { grass: 'grass', dirt: 'dirt', mud: 'mud', stone: 'rock', leaves: 'forest_floor', sand: 'sand', wood: 'wood_plank', straw: 'straw', water: 'mud' };
const libOf = id => (LIBRARY[id] ? id : SURF_LIB[id] || 'dirt');

// Ground palettes. layers: base, alt (noise patches), path, shore, rock.
export const GROUNDS = {
  meadow: { layers: ['grass', 'grass', 'path', 'mud', 'rock'], tint: ['#d8e8c0', '#f0e8b8', '#e8e0d8', '#ffffff', '#ffffff'], alt: .45 },
  swamp: { layers: ['grass', 'moss', 'dirt', 'mud', 'rock'], tint: ['#c8c8a0', '#d0d0a0', '#d8c8b0', '#e0d8c8', '#b0b0a0'], alt: .5, bank: 1.1, wet: .5 },
  forest: { layers: ['grass', 'forest_floor', 'path', 'mud', 'rock'], tint: ['#e0e8c0', '#e8e0d0', [1.25, 1.2, 1.1], '#ffffff', '#e8e8e8'], alt: .3, underTrees: 'alt' },
  woods: { layers: ['grass', 'forest_floor', 'path', 'mud', 'moss'], tint: ['#e0e8c0', '#d8d0c0', '#d8d0c8', '#ffffff', '#d0d8b0'], alt: .25, underTrees: 'alt' },
  farmland: { layers: ['grass', 'grass', 'dirt', 'mud', 'rock'], tint: ['#e8e8c0', '#f8e8b0', [1.3, 1.1, 1.05], '#ffffff', '#ffffff'], alt: .5 },
  sunflowers: { layers: ['dirt', 'dirt', 'dirt', 'mud', 'rock'], tint: ['#e8c0b0', '#c8a090', [1.3, 1.1, 1.05], '#ffffff', '#ffffff'], alt: .5 },
  volcanic: { layers: ['scorched', 'basalt', 'gravel', 'lava_crust', 'basalt'], tint: [[1.3, 1.3, 1.5], [1.6, 1.6, 1.8], '#a09ca8', '#ffffff', [1.6, 1.6, 1.8]], alt: .5, slope: .16 },
  ash: { layers: ['sand', 'gravel', 'path', 'sand', 'cliff'], tint: ['#b0a898', '#a09890', '#c0b8a8', '#a09888', '#8a8480'], alt: .45 },
  rocky: { layers: ['gravel', 'grass', 'path', 'sand', 'cliff'], tint: ['#e0d8d0', '#d8d8b0', '#ffffff', '#ffffff', '#e0e0e0'], alt: .5 },
};

const arrays = new Map();
function pixels(img, n) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n); return g.getImageData(0, 0, n, n).data;
}
// One texture array pair per distinct layer set.
export async function layerArrays(R, ids) {
  const n = R.q.level >= 3 ? 1024 : 512, key = ids.join() + n;
  if (arrays.has(key)) { const e = arrays.get(key); e.used = true; return e.p; }
  const p = (async () => {
    const es = await Promise.all(ids.map(id => R.lib.textures(id).promise));
    const mk = (src, size, srgb) => {
      const data = new Uint8Array(size * size * 4 * ids.length);
      es.forEach((e, i) => { const im = e[src].value.image; if (im.data) { for (let k = 0; k < size * size; k++) data.set(im.data.subarray(0, 4), (i * size * size + k) * 4); } else data.set(pixels(im, size), i * size * size * 4); });
      const t = new THREE.DataArrayTexture(data, size, size, ids.length);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = R.q.level >= 3 ? 8 : 2; t.needsUpdate = true;
      return t;
    };
    return { col: mk('col', n, true), dat: mk('dat', Math.min(n, 512), false) };
  })();
  arrays.set(key, { p, used: true });
  return p;
}
export function trimArrays() { for (const [k, e] of arrays) { if (e.used) { e.used = false; continue; } e.p.then(a => { a.col.dispose(); a.dat.dispose(); }); arrays.delete(k); } }

// Resolve the ground description of a set.
export function groundOf(def, biome) {
  const nat = def.nature || {}, g = nat.ground ?? def.terrain?.ground ?? def.terrain?.palette;
  let G = { ...(GROUNDS[typeof g === 'string' ? g : g?.palette || biome?.ground || 'meadow'] || GROUNDS.meadow) };
  G.layers = [...G.layers]; G.tint = [...G.tint];
  const surf = def.terrain?.surface;
  if (!g && !biome && surf && surf !== 'grass') { G.layers[0] = G.layers[1] = libOf(surf); G.tint[0] = G.tint[1] = '#ffffff'; }
  if (g && typeof g === 'object') {
    ['base', 'alt', 'path', 'shore', 'rock'].forEach((k, i) => { const v = g[k]; if (v && (typeof v === 'string' || v.mat)) { G.layers[i] = libOf(v.mat || v); G.tint[i] = v.tint || '#ffffff'; } });
    for (const k of ['slope', 'bank', 'wet', 'underTrees', 'scale']) if (g[k] !== undefined) G[k] = g[k];
    if (g.patches !== undefined) G.alt = g.patches;
  }
  // a path that names its own surface
  const ps = (def.terrain?.shapes || []).find(s => s.path && s.surface && s.surface !== 'dirt');
  if (ps && !(g && g.path)) { G.layers[2] = libOf(ps.mat || ps.surface); G.tint[2] = '#ffffff'; }
  const pm = (def.terrain?.shapes || []).find(s => s.path && s.mat); if (pm) { G.layers[2] = libOf(pm.mat); G.tint[2] = '#ffffff'; }
  // extra painted materials take over the least needed slot
  G.paint = [];
  for (const p of [...(nat.paint || []), ...(g?.paint || []), ...(def.terrain?.paint || [])]) {
    let i = ['base', 'alt', 'path', 'shore', 'rock'].indexOf(p.layer);
    if (i < 0 && p.mat) {
      const id = libOf(p.mat); i = G.layers.indexOf(id);
      if (i < 0 || p.tint) { i = G.layers.length < 8 ? G.layers.length : 7; G.layers[i] = id; G.tint[i] = p.tint || '#ffffff'; }
    }
    if (i >= 0) G.paint.push({ ...p, i });
  }
  return G;
}

// Bake blend weights. Returns two RGBA byte maps over up to 8 layers plus an info map.
export function splat(field, G, seed = 1) {
  const { nx, nz } = field, N = nx * nz, L = G.layers.length, W = new Float32Array(N * L), info = new Uint8Array(N * 4);
  const slope0 = G.slope ?? .2, shore = G.bank ?? .6, T = field.T;
  const boxes = G.paint.map(p => regionBox(p, [-1e9, -1e9, 1e9, 1e9]));
  const grassy = G.layers.map(id => (id === 'grass' ? 1 : id === 'moss' ? .35 : 0));
  field.grass = new Float32Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i, x = field.cx(i), z = field.cz(j), o = c * L;
    const n1 = fbm(x / 14, z / 14, seed, 3), n2 = noise(x / 3, z / 3, seed + 7);
    const w = new Array(L).fill(0); w[0] = 1;
    const over = (k, a) => { if (a <= 0) return; a = Math.min(1, a); for (let q = 0; q < L; q++) w[q] *= 1 - a; w[k] += a; };
    let alt = smooth(.5 - G.alt * .5 - .1, .5 - G.alt * .5 + .25, .5 + n1 * .9) * (G.alt > 0 ? 1 : 0);
    if (G.underTrees) alt = Math.max(alt * .6, smooth(.6, 1, field.shade[c] + n2 * .3 + n1 * .4));
    over(1, alt);
    const dep = field.wet[c];
    over(3, smooth(-shore - .3, -shore * .3, dep + n2 * .25 + n1 * .3));
    if (T) { const s = field.slope(x, z); over(4, smooth(slope0, slope0 + .12, s + n2 * .05)); }
    over(2, smooth(.7, -.5, field.path[c] + n2 * .45 + n1 * .3));
    G.paint.forEach((p, k) => {
      const b = boxes[k], e = p.edge ?? 1.5; if (x < b[0] - e - 1 || z < b[1] - e - 1 || x > b[2] + e + 1 || z > b[3] + e + 1) return;
      over(p.i, regionMask(p, x + n2 * (p.rough ?? .6), z + n1 * (p.rough ?? .6), e) * (p.k ?? 1));
    });
    let gr = 0; for (let q = 0; q < L; q++) { W[o + q] = w[q]; gr += w[q] * grassy[q]; }
    field.grass[c] = gr * (1 - field.block[c]) * smooth(.05, -.15, dep);
    // info: r wetness, g canopy shade, b macro variation, a cavity
    const wet = Math.max(smooth(-shore, 0, dep) * .9, (G.wet || 0) * smooth(.0, .4, n1 + n2 * .3));
    let cav = 0;
    if (T && i > 1 && j > 1 && i < nx - 2 && j < nz - 2) { const h = field.h, s = 2; cav = clamp(((h[c - s] + h[c + s] + h[c - s * nx] + h[c + s * nx]) / 4 - h[c]) / (field.cell * s) * 2, -.5, 1) * .5 + .25; } else cav = .25;
    info[c * 4] = wet * 255; info[c * 4 + 1] = clamp(field.shade[c] * .8 + field.block[c] * .5) * 255; info[c * 4 + 2] = clamp(.5 + fbm(x / 40, z / 40, seed + 3, 2)) * 255; info[c * 4 + 3] = cav * 255;
  }
  field.weights = W; field.nl = L;
  const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4);
  for (let c = 0; c < N; c++) for (let q = 0; q < L; q++) (q < 4 ? A : B)[c * 4 + (q & 3)] = W[c * L + q] * 255;
  return { A, B, info };
}

const dataTex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

function terrainMaterial(R, field, G, maps, arr) {
  const L = G.layers.length, lvl = R.q.level;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const tA = dataTex(maps.A, field.nx, field.nz), tB = dataTex(maps.B, field.nx, field.nz), tI = dataTex(maps.info, field.nx, field.nz);
  const sc = G.scale || 1;
  const uni = {
    tCol: { value: arr.col }, tDat: { value: arr.dat }, tA: { value: tA }, tB: { value: tB }, tI: { value: tI },
    tBox: { value: new THREE.Vector4(field.x0, field.z0, 1 / field.w, 1 / field.d) },
    tL: { value: G.layers.map(id => { const e = LIBRARY[id]; return new THREE.Vector4(1 / (e.tile * 1.3 * sc), e.relief * 1.3 * sc, e.rough[0], e.rough[1]); }) },
    tTint: { value: G.tint.map(c => (Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c))) },
  };
  m.userData.albedo = new THREE.Color(LIBRARY[G.layers[0]].avg).getHex();
  const pom = lvl >= 3 && R.tune.on.pom;
  R.shade(m, `terrain${L}`, sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray tCol, tDat; uniform sampler2D tA, tB, tI; uniform vec4 tBox; uniform vec4 tL[${L}]; uniform vec3 tTint[${L}];`)
      .replace('#include <map_fragment>', `
      vec2 fuv = (gWP.xz - tBox.xy) * tBox.zw;
      vec4 wa = texture2D(tA, fuv), inf = texture2D(tI, fuv);
      float tw[8]; tw[0] = wa.x; tw[1] = wa.y; tw[2] = wa.z; tw[3] = wa.w;
      ${L > 4 ? 'vec4 wb = texture2D(tB, fuv); tw[4] = wb.x; tw[5] = wb.y; tw[6] = wb.z; tw[7] = wb.w;' : 'tw[4] = max(0., 1. - wa.x - wa.y - wa.z - wa.w); tw[5] = tw[6] = tw[7] = 0.;'}
      // the two strongest layers
      int i0 = 0, i1 = 0; float w0 = -1., w1 = -1.;
      for (int i = 0; i < ${L}; i++) { if (tw[i] > w0) { w1 = w0; i1 = i0; w0 = tw[i]; i0 = i; } else if (tw[i] > w1) { w1 = tw[i]; i1 = i; } }
      vec3 tN = normalize(vNormal); vec3 tWN = inverseTransformDirection(tN, viewMatrix);
      float tDist = length(vViewPosition);
      // steep ground is projected from the side
      vec3 an = abs(tWN); bool sideP = an.y < .72;
      vec2 tp = sideP ? (an.x > an.z ? gWP.zy : gWP.xy) : gWP.xz;
      vec3 wT = sideP ? (an.x > an.z ? vec3(0., 0., 1.) : vec3(1., 0., 0.)) : vec3(1., 0., 0.), wB = sideP ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
      vec2 gx = dFdx(tp), gy = dFdy(tp);
      vec4 nz1 = texture2D(gNoise, gWP.xz * .021), nz2 = texture2D(gNoise, gWP.xz * .13);
      // anti-tiling: each region of the world shifts the texture
      float ak = nz1.r * 8.; float ai = floor(ak), af = smoothstep(.35, .65, fract(ak));
      vec2 oa = sin(vec2(3., 7.) * ai), ob = sin(vec2(3., 7.) * (ai + 1.));
      vec4 L0 = tL[i0], L1 = tL[i1];
      vec2 uv0 = tp * L0.x, uv1 = tp * L1.x;
      float near = 1. - smoothstep(${(TUNE.terrainPomM * .5).toFixed(1)}, ${TUNE.terrainPomM.toFixed(1)}, tDist);
      float tSelf = 1.;
      ${pom ? `if (near > .01 && !sideP) {
        vec3 V = normalize(cameraPosition - gWP); vec2 off = af < .5 ? oa : ob;
        vec2 dir = -V.xz / max(V.y, .25) * L0.y * L0.x * near;
        float n = floor(mix(14., 6., V.y)), lay = 1. / n, cur = 0.; vec2 st = dir * lay, p = uv0 + off;
        vec2 hx = gx * L0.x * 1.5, hy = gy * L0.x * 1.5;
        float d = 1. - textureGrad(tDat, vec3(p, float(i0)), hx, hy).b;
        for (int i = 0; i < 14; i++) { if (cur >= d || float(i) >= n) break; p += st; cur += lay; d = 1. - textureGrad(tDat, vec3(p, float(i0)), hx, hy).b; }
        float aft = d - cur, bef = (1. - textureGrad(tDat, vec3(p - st, float(i0)), hx, hy).b) - cur + lay;
        float k = cur > 0. ? clamp(aft / min(aft - bef, -1e-4), 0., 1.) : 0.;
        vec2 shift = (p - st * k - off - uv0) / L0.x; uv0 += shift * L0.x; uv1 += shift * L1.x;
        float h = 1. - (cur - k * lay);
        if (gSun.y > .05) { vec2 ld = gSun.xz / max(gSun.y, .2) * L0.y * L0.x * near; float occ = 0.;
          for (int i = 1; i <= 5; i++) { float t = float(i) / 5. * (1. - h); occ = max(occ, (textureGrad(tDat, vec3(uv0 + off + ld * t, float(i0)), hx, hy).b - h - t) * (1. - float(i) / 7.)); }
          tSelf = 1. - smoothstep(0., .3, occ) * .6 * near; }
      }` : ''}
      vec3 c0, d0;
      ${lvl >= 2 ? `
      c0 = textureGrad(tCol, vec3(uv0 + oa, float(i0)), gx * L0.x, gy * L0.x).rgb; d0 = textureGrad(tDat, vec3(uv0 + oa, float(i0)), gx * L0.x, gy * L0.x).rgb;
      if (af > .01) { c0 = mix(c0, textureGrad(tCol, vec3(uv0 + ob, float(i0)), gx * L0.x, gy * L0.x).rgb, af); d0 = mix(d0, textureGrad(tDat, vec3(uv0 + ob, float(i0)), gx * L0.x, gy * L0.x).rgb, af); }`
      : `c0 = textureGrad(tCol, vec3(uv0, float(i0)), gx * L0.x, gy * L0.x).rgb; d0 = textureGrad(tDat, vec3(uv0, float(i0)), gx * L0.x, gy * L0.x).rgb;`}
      c0 *= tTint[i0]; float r0 = L0.z + L0.w * (d0.b - .5);
      if (w1 > .02) {
        vec3 c1 = textureGrad(tCol, vec3(uv1 + oa, float(i1)), gx * L1.x, gy * L1.x).rgb * tTint[i1]; vec3 d1 = textureGrad(tDat, vec3(uv1 + oa, float(i1)), gx * L1.x, gy * L1.x).rgb;
        // height-aware blend: the taller relief pokes through first
        float b = w1 / (w0 + w1), hb = clamp((b - .5) * 2.2 + (d1.b - d0.b) * .9 + (nz2.g - .5) * .5 + .5, 0., 1.);
        hb = mix(hb, b, .25) * smoothstep(.02, .2, w1);
        c0 = mix(c0, c1, hb); d0 = mix(d0, d1, hb); r0 = mix(r0, L1.z + L1.w * (d1.b - .5), hb);
      }
      // far away, fold in a broader sampling to hide repetition
      float farK = smoothstep(15., 60., tDist);
      ${lvl >= 2 ? 'if (farK > 0.) c0 = mix(c0, c0 * (.6 + .8 * gLuma(textureGrad(tCol, vec3(uv0 * .23, float(i0)), gx * L0.x * .23, gy * L0.x * .23).rgb) / max(gLuma(textureLod(tCol, vec3(uv0, float(i0)), 9.).rgb), .02)), farK * .5);' : ''}
      c0 *= .78 + .44 * nz1.g; c0 *= mix(vec3(1.08, 1.03, .86), vec3(.9, 1., 1.05), inf.b);
      float wet = max(inf.r, gAmb.w);
      float pool = smoothstep(.55, .2, d0.b + (1. - wet) * .6);
      c0 *= mix(1., .55, wet * .8);
      r0 = mix(r0, mix(.35, .08, pool), wet);
      diffuseColor.rgb = c0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(r0, .06, 1.);')
      .replace('#include <normal_fragment_maps>', `{
        vec2 nm = (d0.xy * 2. - 1.) * (1. - pool * wet * .8) * mix(1.1, .5, farK);
        vec3 pert = wT * nm.x - wB * nm.y;
        normal = normalize(tN + mat3(viewMatrix) * pert);
        gSelf = tSelf; gOcc = (1. - inf.g * .55) * (.75 + .25 * d0.b) * (1. - (inf.a - .25) * .8);
      }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.directDiffuse *= (.8 + .2 * d0.b) * (1. - inf.g * .25);
      if (gMisc.w > 0. && gWP.y < gWater.x) {
        float dd = gWater.x - gWP.y; vec2 p = gWP.xz * .4;
        float a = texture(gNoise, p + gSun.w * vec2(.03, .02)).b, b = texture(gNoise, p * 1.37 - gSun.w * vec2(.022, .031)).b;
        reflectedLight.directDiffuse += diffuseColor.rgb * gSunRaw * smoothstep(.75, 1.05, a + b) * gMisc.w * exp(-dd * .7) * smoothstep(0., .15, dd) * .6;
      }`);
  }, uni);
  return { m, dispose() { m.dispose(); tA.dispose(); tB.dispose(); tI.dispose(); } };
}

// Chunked grid exactly on the simulation lattice.
export function terrainGeometry(T, step = 1, chunk = 64) {
  const H = T.bake(), out = [], nx = T.nx, nz = T.nz;
  const hAt = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let cj = 0; cj < nz - 1; cj += chunk * step) for (let ci = 0; ci < nx - 1; ci += chunk * step) {
    const w = Math.min(chunk, Math.ceil((nx - 1 - ci) / step)), d = Math.min(chunk, Math.ceil((nz - 1 - cj) / step));
    const pos = new Float32Array((w + 1) * (d + 1) * 3), nrm = new Float32Array(pos.length), idx = [];
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = Math.min(nx - 1, ci + i * step), J = Math.min(nz - 1, cj + j * step), o = (j * (w + 1) + i) * 3;
      pos[o] = T.x0 + I * T.cell; pos[o + 1] = hAt(I, J); pos[o + 2] = T.z0 + J * T.cell;
      const dx = hAt(I - step, J) - hAt(I + step, J), dz = hAt(I, J - step) - hAt(I, J + step), dy = 2 * T.cell * step, l = Math.hypot(dx, dy, dz);
      nrm[o] = dx / l; nrm[o + 1] = dy / l; nrm[o + 2] = dz / l;
      if (i < w && j < d) { const a = j * (w + 1) + i, b = a + w + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
    out.push(g);
  }
  return out;
}

export async function buildTerrain(R, field, G, o = {}) {
  const T = field.T, maps = splat(field, G, o.seed || 1), arr = await layerArrays(R, G.layers);
  const M = terrainMaterial(R, field, G, maps, arr), root = new THREE.Group(); root.name = 'terrain';
  const cells = T.nx * T.nz, budget = [6000, 20000, 40000, 70000, 90000][R.q.level];
  const step = Math.max(1, Math.round(Math.sqrt(cells / budget)));
  for (const g of terrainGeometry(T, step)) { const m = new THREE.Mesh(g, M.m); m.receiveShadow = true; m.castShadow = R.q.level >= 3 && o.shadows !== false; m.userData.noGi = true; m.matrixAutoUpdate = false; root.add(m); }
  root.userData.dispose = () => { M.dispose(); root.children.forEach(c => c.geometry.dispose()); };
  return root;
}

// ------------------------------------------------------------------ backdrop
export const BACKDROPS = {
  hills: { h: 60, col: '#3e5a24', col2: '#56682c', rock: '#7a7468', rough: .3, trees: 1, far: 160 },
  mountains: { h: 160, col: '#4a5a34', col2: '#6a6a50', rock: '#77737a', rough: .8, trees: .6, far: 420, snow: 1 },
  forest: { h: 45, col: '#34481e', col2: '#4a5a26', rock: '#6a645a', rough: .4, trees: 1.6, far: 120 },
  swamp: { h: 30, col: '#3a4420', col2: '#55552c', rock: '#5a5448', rough: .3, trees: 1.5, far: 90 },
  volcanic: { h: 70, col: '#34303a', col2: '#4a444e', rock: '#2c2a32', rough: .8, trees: 0, far: 220 },
  dunes: { h: 40, col: '#8a8070', col2: '#a09480', rock: '#6a645e', rough: .5, trees: 0, far: 200 },
};

// Rolling land from the terrain edge to the horizon. Returns { mesh, height(x, z) }.
export function buildBackdrop(R, field, spec, o = {}) {
  const B = { ...(BACKDROPS[typeof spec === 'string' ? spec : spec?.kind || 'hills'] || BACKDROPS.hills), ...(typeof spec === 'object' ? spec : {}) };
  if (B.height) B.h = B.height; if (B.color) { B.col = B.color; B.col2 = B.color2 || B.color; }
  const cx = field.x0 + field.w / 2, cz = field.z0 + field.d / 2, hx = field.w / 2, hz = field.d / 2, seed = B.seed || o.seed || 3;
  const edgeH = (x, z) => (o.edge !== undefined ? o.edge : field.height(clamp(x, field.x0, field.x0 + field.w), clamp(z, field.z0, field.z0 + field.d)));
  const height = (x, z) => {
    const dx = Math.max(0, Math.abs(x - cx) - hx), dz = Math.max(0, Math.abs(z - cz) - hz), d = Math.hypot(dx, dz);
    let n = fbm(x / 260, z / 260, seed, 4) + .35;
    if (B.rough > .5) { const r = 1 - Math.abs(fbm(x / 180, z / 180, seed + 5, 4) * 1.8); n = n * (1 - B.rough * .6) + r * r * B.rough * .7; }
    let h = Math.max(-.1, n) * B.h * smooth(0, 220, d) * 1.6 + fbm(x / 50, z / 50, seed + 1, 2) * 4 * smooth(0, 40, d);
    h += Math.max(0, fbm(x / 700, z / 700, seed + 9, 4) + .25) * B.far * smooth(300, 1100, d) * (B.spiky ? 1 + Math.max(0, noise(x / 90, z / 90, seed)) : 1);
    for (const f of B.flat || []) h *= smooth(0, 1, clamp((Math.hypot(x - f[0], z - f[1]) - f[2]) / (f[3] || 80)));
    if (B.open !== undefined) { const a = Math.atan2(x - cx, z - cz) - B.open, k = Math.cos(a); h *= 1 - .85 * smooth(.5, .95, k); }
    const e = edgeH(x, z), base = B.base ?? e;
    return e + (base - e) * smooth(0, 80, d) + h - (d <= 0 ? 1.5 : .3 * (1 - smooth(0, 10, d)));
  };
  const seg = [48, 72, 96, 128, 160][R.q.level], rings = [10, 14, 18, 24, 28][R.q.level];
  const pos = [], col = [], idx = [], c1 = new THREE.Color(B.col), c2 = new THREE.Color(B.col2), cr = new THREE.Color(B.rock), cs = new THREE.Color('#e8ecf0'), c = new THREE.Color();
  const maxR = 2600;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a), t = j / rings;
    const k = 1 / Math.max(Math.abs(sx) / hx, Math.abs(sz) / hz), r0 = k * .985, r = r0 + (maxR - r0) * t ** 2.6;
    // start on the rectangle and relax to a circle
    const x = cx + sx * r, z = cz + sz * r, y = j === 0 ? edgeH(x, z) - .4 : height(x, z);
    pos.push(x, y, z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let i = 0; i < N.count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    c.copy(c1).lerp(c2, clamp(.5 + fbm(x / 120, z / 120, seed + 2, 3) * 1.5));
    c.lerp(cr, smooth(.82, .62, N.getY(i)));
    if (B.snow) c.lerp(cs, smooth(B.far * .55, B.far * .8, y + noise(x / 60, z / 60, 1) * 40) * smooth(.5, .8, N.getY(i)));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  R.shade(m, 'backdrop' + (B.trees ? 1 : 0), sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float bn = texture2D(gNoise, gWP.xz * .004).r, bf = texture2D(gNoise, gWP.xz * .03).g, bc = texture2D(gNoise, gWP.xz * .012).b;
      diffuseColor.rgb *= .7 + .45 * bn + .25 * (bf - .5) ${B.trees ? '- .25 * smoothstep(.3, .8, bc)' : ''};`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (mat3(viewMatrix) * vec3(bf - .5, 0., bn - .5)) * .5);');
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'backdrop'; mesh.userData.noGi = true; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
  mesh.userData.dispose = () => { g.dispose(); m.dispose(); };
  return { mesh, height, spec: B };
}
