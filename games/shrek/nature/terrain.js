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
  swamp: { layers: ['grass', 'moss', 'dirt', 'mud', 'rock'], tint: ['#d0e8b0', [1.1, 1.25, .9], [1.35, 1.3, 1.2], '#e8e0d0', '#b0b0a0'], alt: .4, bank: .55, wet: .3 },
  forest: { layers: ['grass', 'forest_floor', 'path', 'mud', 'rock'], tint: ['#e0e8c0', '#e8e0d0', [1.25, 1.2, 1.1], '#ffffff', '#e8e8e8'], alt: .3, underTrees: 'alt' },
  woods: { layers: ['grass', 'forest_floor', 'path', 'mud', 'moss'], tint: ['#e0e8c0', '#d8d0c0', '#d8d0c8', '#ffffff', '#d0d8b0'], alt: .25, underTrees: 'alt' },
  farmland: { layers: ['grass', 'grass', 'dirt', 'mud', 'rock'], tint: ['#e8e8c0', '#f8e8b0', [1.3, 1.1, 1.05], '#ffffff', '#ffffff'], alt: .5 },
  sunflowers: { layers: ['dirt', 'dirt', 'dirt', 'mud', 'rock'], tint: ['#e8c0b0', '#c8a090', [1.3, 1.1, 1.05], '#ffffff', '#ffffff'], alt: .5 },
  volcanic: { layers: ['scorched', 'basalt', 'gravel', 'lava_crust', 'basalt'], tint: [[1.1, 1.15, 1.4], [1.4, 1.45, 1.7], '#8a8894', '#ffffff', [1.4, 1.45, 1.7]], alt: .5, slope: .14, grey: .6, strata: 1 },
  ash: { layers: ['sand', 'gravel', 'sand', 'sand', 'cliff'], tint: [[1.1, 1.1, 1.15], [1.5, 1.5, 1.55], [1.25, 1.25, 1.3], '#a8a8a8', '#8a8a90'], alt: .4, grey: .85, strata: .8 },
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
    for (const k of ['slope', 'bank', 'wet', 'underTrees', 'scale', 'grey', 'strata']) if (g[k] !== undefined) G[k] = g[k];
    if (g.patches !== undefined) G.alt = g.patches;
  }
  // a path that names its own surface
  const brooks = (def.water || []).filter(w => w.path && /stream|river/.test(w.kind || ''));
  if (brooks.length && !(g && g.shore) && G.layers[3] === 'mud') { G.layers[3] = 'gravel'; G.tint[3] = [1.5, 1.4, 1.25]; G.bank = .35; }
  const ps = (def.terrain?.shapes || []).find(s => s.path && s.paint !== false && s.surface && s.surface !== 'dirt' && !(brooks.length && s.y !== undefined));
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
  const grassy = G.layers.map(id => (id === 'grass' ? 1 : id === 'moss' ? .5 : 0));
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
    tGrey: { value: G.grey || 0 }, tStrata: { value: lvl >= 1 ? G.strata || 0 : 0 }, tBox: { value: new THREE.Vector4(field.x0, field.z0, 1 / field.w, 1 / field.d) },
    tL: { value: G.layers.map(id => { const e = LIBRARY[id]; return new THREE.Vector4(1 / (e.tile * 1.3 * sc), e.relief * 1.3 * sc, e.rough[0], e.rough[1]); }) },
    tTint: { value: G.tint.map(c => (Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c))) },
  };
  m.userData.albedo = new THREE.Color(LIBRARY[G.layers[0]].avg).getHex();
  const pom = lvl >= 3 && R.tune.on.pom;
  R.shade(m, `terrain${L}`, sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray tCol, tDat; uniform sampler2D tA, tB, tI; uniform vec4 tBox; uniform vec4 tL[${L}]; uniform vec3 tTint[${L}]; uniform float tGrey, tStrata;`)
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
      float gb = exp2(GFX_LODBIAS); vec2 gx = dFdx(tp) * gb, gy = dFdy(tp) * gb;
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
      c0 = mix(c0, vec3(gLuma(c0)) * tTint[i0] / max(gLuma(tTint[i0]), 1e-3), tGrey);
      float wet = max(inf.r, gAmb.w);
      float pool = smoothstep(.55, .2, d0.b + (1. - wet) * .6);
      c0 *= mix(1., .55, wet * .8);
      r0 = mix(r0, mix(.35, .08, pool), wet);
      diffuseColor.rgb = c0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(r0, .06, 1.);')
      .replace('#include <normal_fragment_maps>', `{
        vec2 nm = (d0.xy * 2. - 1.) * (1. - pool * wet * .8) * mix(1.1, .5, farK);
        vec3 pert = wT * nm.x - wB * nm.y;
        gSelf = tSelf; gEdgeK = smoothstep(.4, .9, d0.b) * .6; gEmberK = .35; gOcc = (1. - inf.g * .55) * (.75 + .25 * d0.b) * (1. - (inf.a - .25) * .8);
        if (tStrata > 0.) {
          float steep = (1. - smoothstep(.6, .92, tWN.y)) * tStrata; vec3 sn = tWN;
          float sh = gStrata(gWP, sn, steep, .7, tDist);
          pert += (sn - tWN) * .7; diffuseColor.rgb *= mix(1., .65 + .8 * sh, steep);
          gEdgeK = mix(gEdgeK, smoothstep(.3, .8, sh), steep); gEmberK = mix(.35, 1., steep); gOcc *= mix(1., .7 + .3 * sh, steep);
        }
        normal = normalize(tN + mat3(viewMatrix) * pert);
      }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.directDiffuse *= (.8 + .2 * d0.b) * (1. - inf.g * .25);
      if (gMisc.w > 0. && gWP.y < gWater.x) {
        float dd = gWater.x - gWP.y; vec2 p = gWP.xz * .22 + (texture(gNoise, gWP.xz * .3 + gSun.w * .02).rg - .5) * .08;
        float a = texture(gNoise, p + gSun.w * vec2(.02, .012)).b, b = texture(gNoise, p * 1.31 - gSun.w * vec2(.015, .02)).b;
        float cs = smoothstep(.55, .85, a) * .6 + smoothstep(.55, .85, b) * .6;
        reflectedLight.directDiffuse += diffuseColor.rgb * gSunRaw * cs * cs * gMisc.w * exp(-dd * .6) * smoothstep(0., .15, dd) * .5;
      }`);
  }, uni);
  return { m, dispose() { m.dispose(); tA.dispose(); tB.dispose(); tI.dispose(); } };
}

// Chunked grid exactly on the simulation lattice.
// tol: metres of error allowed; smooth chunks then use a coarser lattice, with skirts hiding the seams.
export function terrainGeometry(T, step0 = 1, chunk = 64, tol = 0) {
  const H = T.bake(), out = [], nx = T.nx, nz = T.nz;
  const hAt = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const err = (ci, cj, s) => {
    let e = 0; const h = s >> 1;
    for (let j = cj; j < Math.min(nz - 1, cj + chunk * step0); j += s) for (let i = ci; i < Math.min(nx - 1, ci + chunk * step0); i += s)
      e = Math.max(e, Math.abs(hAt(i + h, j + h) - (hAt(i + s, j) + hAt(i, j + s)) / 2), Math.abs(hAt(i + h, j) - (hAt(i, j) + hAt(i + s, j)) / 2), Math.abs(hAt(i, j + h) - (hAt(i, j) + hAt(i, j + s)) / 2));
    return e;
  };
  for (let cj = 0; cj < nz - 1; cj += chunk * step0) for (let ci = 0; ci < nx - 1; ci += chunk * step0) {
    let step = step0, skirt = 0;
    if (tol > 0) { while (step < step0 * 4 && err(ci, cj, step * 2) < tol) step *= 2; skirt = Math.max(.3, tol * 6); }
    const span = chunk * step0 / step;
    const w = Math.min(span, Math.ceil((nx - 1 - ci) / step)), d = Math.min(span, Math.ceil((nz - 1 - cj) / step));
    const pos = new Float32Array((w + 1) * (d + 1) * 3), nrm = new Float32Array(pos.length), idx = [];
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const I = Math.min(nx - 1, ci + i * step), J = Math.min(nz - 1, cj + j * step), o = (j * (w + 1) + i) * 3;
      pos[o] = T.x0 + I * T.cell; pos[o + 1] = hAt(I, J); pos[o + 2] = T.z0 + J * T.cell;
      const dx = hAt(I - step, J) - hAt(I + step, J), dz = hAt(I, J - step) - hAt(I, J + step), dy = 2 * T.cell * step, l = Math.hypot(dx, dy, dz);
      nrm[o] = dx / l; nrm[o + 1] = dy / l; nrm[o + 2] = dz / l;
      if (i < w && j < d) { const a = j * (w + 1) + i, b = a + w + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    let P = pos, N = nrm;
    if (skirt) {
      const ring = []; for (let i = 0; i < w; i++) ring.push(i); for (let j = 0; j < d; j++) ring.push(j * (w + 1) + w); for (let i = w; i > 0; i--) ring.push(d * (w + 1) + i); for (let j = d; j > 0; j--) ring.push(j * (w + 1));
      const n0 = pos.length / 3; P = new Float32Array(pos.length + ring.length * 3); N = new Float32Array(P.length); P.set(pos); N.set(nrm);
      ring.forEach((a, k) => {
        const o = (n0 + k) * 3; P.set(pos.subarray(a * 3, a * 3 + 3), o); P[o + 1] -= skirt; N.set(nrm.subarray(a * 3, a * 3 + 3), o);
        const k2 = (k + 1) % ring.length, b = ring[k2]; idx.push(a, b, n0 + k, b, n0 + k2, n0 + k);
      });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
    out.push(g);
  }
  return out;
}

export async function buildTerrain(R, field, G, o = {}) {
  const T = field.T, maps = splat(field, G, o.seed || 1), arr = await layerArrays(R, G.layers);
  const M = terrainMaterial(R, field, G, maps, arr), root = new THREE.Group(); root.name = 'terrain';
  const cells = T.nx * T.nz, budget = [6000, 20000, 40000, 70000, 90000][R.q.level];
  const step = Math.max(1, Math.round(Math.sqrt(cells / budget)));
  // gentle ground casts no shadow worth drawing
  for (const g of terrainGeometry(T, step, 64, [.3, .12, .08, .05, .03][R.q.level])) {
    const m = new THREE.Mesh(g, M.m); m.receiveShadow = true; m.userData.noGi = true; m.matrixAutoUpdate = false; root.add(m);
    const b = g.boundingBox, steep = b.max.y - b.min.y > (b.max.x - b.min.x) * .25;
    if (o.shadows === true || (R.q.level >= 3 && o.shadows !== false && steep)) m.castShadow = true;
  }
  root.userData.dispose = () => { M.dispose(); root.children.forEach(c => c.geometry.dispose()); };
  return root;
}

// ------------------------------------------------------------------ backdrop
export const BACKDROPS = {
  hills: { h: 60, col: '#3e5a24', col2: '#56682c', rock: '#7a7468', wood: '#2c4418', rough: .3, trees: 1, far: 160 },
  mountains: { h: 160, col: '#4a5a34', col2: '#6a6a50', rock: '#77737a', wood: '#2e4220', rough: .8, trees: .6, far: 420, snow: 1 },
  forest: { h: 45, col: '#34481e', col2: '#4a5a26', rock: '#6a645a', wood: '#26381a', rough: .4, trees: 1.6, far: 120 },
  swamp: { h: 30, col: '#2e3e1a', col2: '#46522a', rock: '#5a5448', wood: '#22321a', rough: .3, trees: 1.5, far: 90 },
  volcanic: { h: 80, col: '#2e2c34', col2: '#45414c', rock: '#26242c', rough: 1, trees: 0, far: 260, crag: 1 },
  dunes: { h: 40, col: '#a8a29a', col2: '#c0bab0', rock: '#4a484c', rough: .6, trees: 0, far: 240, crag: .6, peak: 1 },
};

// Sharp-crested multifractal, 0..1.
function ridged(x, z, seed, oct = 5) {
  let s = 0, a = .5, f = 1, w = 1, t = 0;
  for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x * f + i * 7.1, z * f - i * 3.3, seed + i)); n *= n; n *= w; w = clamp(n * 1.8); s += n * a; t += a; a *= .5; f *= 2.1; }
  return s / t;
}

// Rolling land from the terrain edge to the horizon. Returns { mesh, height(x, z), wood(x, z) }.
export function buildBackdrop(R, field, spec, o = {}) {
  const B = { ...(BACKDROPS[typeof spec === 'string' ? spec : spec?.kind || 'hills'] || BACKDROPS.hills), ...(typeof spec === 'object' ? spec : {}) };
  if (B.height) B.h = B.height; if (B.color) { B.col = B.color; B.col2 = B.color2 || B.color; B.wood = B.color; }
  const cx = field.x0 + field.w / 2, cz = field.z0 + field.d / 2, hx = field.w / 2, hz = field.d / 2, seed = B.seed || o.seed || 3;
  const edgeH = (x, z) => (o.edge !== undefined ? o.edge : field.height(clamp(x, field.x0, field.x0 + field.w), clamp(z, field.z0, field.z0 + field.d)));
  const away = (x, z) => Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(z - cz) - hz));
  const tk = typeof B.trees === 'number' ? B.trees : B.trees === false ? 0 : 1;
  // where woodland covers the hills
  const wood = (x, z) => (tk > 0 ? smooth(-.05, .15, fbm(x / 70, z / 70, seed + 4, 3) + (tk - 1) * .25 + .02) : 0);
  const pk = B.peak ? (typeof B.peak === 'number' && B.peak !== 1 ? B.peak : .6) : null;
  const peakAt = pk !== null ? [cx + Math.sin(pk) * (hx + 900), cz + Math.cos(pk) * (hz + 900)] : null;
  const height = (x, z) => {
    const d = away(x, z);
    let n = fbm(x / 260, z / 260, seed, 4) + .35, h;
    if (B.crag) {
      const r = ridged(x / 240, z / 240, seed + 5, 5), r2 = ridged(x / 800, z / 800, seed + 9, 5);
      const soft = Math.max(-.1, n) * B.h * smooth(0, 220, d) * 1.2;
      h = soft * (1 - B.crag * .6) + Math.max(0, r - .25) * B.h * 2.6 * B.crag * smooth(10, 260, d) + fbm(x / 50, z / 50, seed + 1, 2) * 3 * smooth(0, 40, d);
      h += Math.max(0, r2 - .3) * B.far * 2.4 * smooth(250, 1000, d);
      if (peakAt) {
        // a lone volcano on the horizon
        const q = Math.hypot(x - peakAt[0], z - peakAt[1]) / 650;
        if (q < 1) h += (Math.pow(1 - Math.max(q, .07), 2.2) * 620 - Math.max(0, .07 - q) * 900) * (.85 + .3 * ridged(Math.atan2(x - peakAt[0], z - peakAt[1]) * 4, q * 2, seed, 3));
      }
    } else {
      if (B.rough > .5) { const r = ridged(x / 220, z / 220, seed + 5, 4); n = n * (1 - B.rough * .6) + r * r * B.rough * 1.3; }
      h = Math.max(-.1, n) * B.h * smooth(0, 220, d) * 1.6 + fbm(x / 50, z / 50, seed + 1, 2) * 4 * smooth(0, 40, d);
      h += (B.rough > .5 ? Math.max(0, ridged(x / 800, z / 800, seed + 9, 5) - .3) * 1.6 : Math.max(0, fbm(x / 700, z / 700, seed + 9, 4) + .25)) * B.far * smooth(300, 1100, d) * (B.spiky ? 1 + Math.max(0, noise(x / 90, z / 90, seed)) : 1);
    }
    for (const f of B.flat || []) h *= smooth(0, 1, clamp((Math.hypot(x - f[0], z - f[1]) - f[2]) / (f[3] || 80)));
    if (B.open !== undefined) { const a = Math.atan2(x - cx, z - cz) - B.open, k = Math.cos(a); h *= 1 - .85 * smooth(.5, .95, k); }
    const e = edgeH(x, z), base = B.base ?? e;
    return e + (base - e) * smooth(0, 80, d) + h - (d <= 0 ? 1.5 : .3 * (1 - smooth(0, 10, d)));
  };
  const rough = B.crag || B.rough > .5 ? 1.7 : 1;
  const seg = Math.round([64, 96, 128, 160, 200][R.q.level] * rough), rings = Math.round([12, 16, 22, 28, 34][R.q.level] * (rough > 1 ? 1.4 : 1));
  const nv = (seg + 1) * (rings + 1), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), wd = new Float32Array(nv), idx = [];
  const c1 = new THREE.Color(B.col), c2 = new THREE.Color(B.col2), cr = new THREE.Color(B.rock), cw = new THREE.Color(B.wood || B.col), cs = new THREE.Color('#e8ecf0'), c = new THREE.Color();
  const maxR = 2600;
  for (let j = 0, v = 0; j <= rings; j++) for (let i = 0; i <= seg; i++, v++) {
    const a = (i % seg) / seg * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a), t = j / rings;
    const k = 1 / Math.max(Math.abs(sx) / hx, Math.abs(sz) / hz), r0 = k * .985, r = r0 + (maxR - r0) * t ** 2.2;
    // start on the rectangle and relax to a circle
    const x = cx + sx * r, z = cz + sz * r, y = j === 0 ? edgeH(x, z) - .4 : height(x, z);
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    // normals from the height function itself, so coarse cells still shade smoothly
    const e = 4 + (r - r0) * .02, dx = height(x - e, z) - height(x + e, z), dz = height(x, z - e) - height(x, z + e), l = Math.hypot(dx, 2 * e, dz);
    nrm[v * 3] = dx / l; nrm[v * 3 + 1] = 2 * e / l; nrm[v * 3 + 2] = dz / l;
    const ny = 2 * e / l, w = wood(x, z) * smooth(.6, .8, ny) * smooth(0, 30, r - r0);
    wd[v] = w;
    c.copy(c1).lerp(c2, clamp(.5 + fbm(x / 120, z / 120, seed + 2, 3) * 1.5)).lerp(cw, w * .8);
    c.lerp(cr, smooth(.82, .62, ny));
    if (B.snow) c.lerp(cs, smooth(B.far * .55, B.far * .8, y + noise(x / 60, z / 60, 1) * 40) * smooth(.5, .8, ny));
    col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aWood', new THREE.BufferAttribute(wd, 1)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  const kind = B.crag ? 'c' : tk > 0 ? 'w' : 'n';
  R.shade(m, 'backdrop' + kind, sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWood; varying float vWood;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = aWood;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWood;').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 bN = inverseTransformDirection(normalize(vNormal), viewMatrix);
      float bn = texture2D(gNoise, gWP.xz * .004).r, bf = texture2D(gNoise, gWP.xz * .03).g;
      vec3 bP = vec3(0.);
      ${kind === 'c' ? `// gullies running down the faces and broken strata across them
      float steep = 1. - smoothstep(.65, .95, bN.y);
      vec3 sn = bN; float sh = gStrata(gWP, sn, steep * .8, .06, length(vViewPosition));
      diffuseColor.rgb *= (.7 + .6 * bn) * mix(1., .6 + 1. * sh, steep);
      bP = (sn - bN) + vec3(bf - .5, 0., bn - .5) * .3;
      gEdgeK = smoothstep(.35, .8, sh) * steep; gEmberK = .6; gOcc = mix(1., .6 + .4 * sh, steep);`
      : `diffuseColor.rgb *= .75 + .4 * bn + .25 * (bf - .5);
      bP = vec3(bf - .5, 0., bn - .5) * .5;
      ${kind === 'w' ? `// woodland reads as a mass of rounded crowns
      vec2 cq = gWP.xz * .011; float t1 = texture2D(gNoise, cq).b, t2 = texture2D(gNoise, cq + vec2(.012, 0.)).b, t3 = texture2D(gNoise, cq + vec2(0., .012)).b;
      float crown = 1. - smoothstep(.1, .7, t1);
      diffuseColor.rgb *= mix(1., .55 + .8 * crown * (.7 + .6 * bf), vWood);
      bP = mix(bP, vec3(t2 - t1, 0., t3 - t1) * 5., vWood);` : ''}`}`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * bP);');
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'backdrop'; mesh.userData.noGi = true; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
  mesh.userData.dispose = () => { g.dispose(); m.dispose(); };
  return { mesh, height, wood, spec: B };
}
