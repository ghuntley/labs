// Surface library. Scanned PBR sets with relief, wear and weathering, plus one vertex-described material for modelled props.
import * as THREE from 'three';
import { MATS, RELIEF } from './manifest.js';
import { loadTex, useTex } from './assets.js';
import { patch, shared, FINITE_GLSL } from './atmos.js';
import { env, lit, reliefPars, RELIEF_MARCH, reliefFinish, reliefNormal, RELIEF_AO, RELIEF_VS_PARS, RELIEF_VS, GRAIN_GLSL } from './relief.js';

export const lib = { tex: {}, noise: null, wear: null, grain: null, q: { detail: 1 } };
const mats = new Map();

export async function loadMats(names) {
  for (const n of names) { useTex(`mat/${n}.webp`); useTex(`mat/${n}_n.webp`); useTex(`mat/${n}_h.webp`); }
  await Promise.all([...new Set(names)].filter(n => MATS[n] && (!lib.tex[n] || (lib.q.detail && !lib.tex[n].m))).map(async n => {
    const d = lib.q.detail;
    const [c, m, h] = await Promise.all([loadTex(`mat/${n}.webp`, { srgb: true, repeat: true }), d ? loadTex(`mat/${n}_n.webp`, { repeat: true }) : null, d && RELIEF[n] ? loadTex(`mat/${n}_h.webp`, { repeat: true }) : null]);
    lib.tex[n] = { c, m, h };
  }));
}
export const tile = n => 1 / (MATS[n]?.[0] || 2);

const FIN = '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, vec3(0.0));';
const SAFE_N = `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
vec3 normal = dot(vNormal, vNormal) > 1e-10 ? normalize(vNormal) : vec3(0.0, 0.0, 1.0);
#ifdef DOUBLE_SIDED
normal *= faceDirection;
#endif
#ifdef FLIP_SIDED
normal = -normal;
#endif
vec3 nonPerturbedNormal = normal;`;
const TBN = `mat3 tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv);
#ifdef DOUBLE_SIDED
tbn[0] *= -1.0; tbn[1] *= -1.0;
#endif`;
const NM = `vec3 nrmTex = texture2D(normalMap, vNormalMapUv).xyz; vec3 mapN = vec3(nrmTex.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05)); mapN.xy *= normalScale;
{ vec3 pn = tbn * mapN; if (dot(pn, pn) > 1e-8) normal = normalize(pn); }`;

/** Common patching for packed normal+roughness maps. Every surface takes bounced and scattered light. */
export function surface(mat, key, extra, o) {
  return patch(mat, 's' + key, sh => {
    sh.uniforms.uTime = shared.uTime; sh.uniforms.tNoise = { value: lib.noise };
    Object.assign(sh.uniforms, env); if (o?.rim) sh.uniforms.uRimDir = shared.uRimDir;
    sh.fragmentShader = lit(sh.fragmentShader, o)
      .replace('#include <common>', `#include <common>\n${FINITE_GLSL}\nuniform float uTime; uniform sampler2D tNoise;`)
      .replace('#include <dithering_fragment>', FIN);
    if (mat.normalMap) sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', SAFE_N + '\n' + TBN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(texture2D(roughnessMap, vRoughnessMapUv).b * roughness, 0.06, 1.0);')
      .replace('#include <normal_fragment_maps>', NM);
    else sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', SAFE_N);
    extra?.(sh);
  });
}

// Target albedo for scanned sets that are too dark or too tinted as shot: [r, g, b, keep]
// The result is the texture scaled so its mean lands on that colour; keep mixes back the original hue.
const GRADE = {
  grass: [0.075, 0.12, 0.03], forest: [0.11, 0.085, 0.045], dirt: [0.16, 0.11, 0.07], mud: [0.11, 0.085, 0.06], leaves: [0.2, 0.1, 0.04],
  rock: [0.2, 0.18, 0.16], darkrock: [0.05, 0.05, 0.055], meadow: [0.08, 0.11, 0.035], moss: [0.12, 0.14, 0.08], cliff: [0.26, 0.2, 0.15],
  concrete: [0.3, 0.29, 0.27], cfloor: [0.16, 0.16, 0.16], plaster: [0.6, 0.57, 0.52], panel: [0.16, 0.08, 0.035], planks: [0.16, 0.12, 0.09],
  plate: [0.16, 0.16, 0.17], facade: [0.25, 0.25, 0.25], sandstone: [0.4, 0.32, 0.22], marble: [0.6, 0.57, 0.52], carpet: [0.3, 0.3, 0.3],
  castle: [0.24, 0.22, 0.19], dungeon: [0.22, 0.2, 0.17], flag: [0.18, 0.16, 0.14], brick: [0.24, 0.12, 0.09], bark: [0.12, 0.1, 0.08],
  roof: [0.14, 0.14, 0.15], asphalt: [0.09, 0.09, 0.09], leather: [0.12, 0.06, 0.03], corrugated: [0.2, 0.1, 0.06], burned: [0.1, 0.085, 0.075],
  rust: [0.2, 0.12, 0.08], snow: [0.75, 0.78, 0.82], snowroad: [0.3, 0.3, 0.32], moon: [0.2, 0.2, 0.2],
};
export const grade = n => { const g = GRADE[n], m = MATS[n]?.[1]; return g && m ? g.map((v, i) => v / Math.max(m[i], 0.004)) : [1, 1, 1]; };
const abs = (n, c) => c.map((v, i) => v / Math.max(MATS[n][1][i], 0.004));
// Named looks over the scanned sets: [set, target albedo, roughness scale, metalness]
const LOOKS = Object.fromEntries(Object.entries({
  onyx: ['castle', [0.04, 0.04, 0.05], 0.42, 0.3],
  gold: ['marble', [0.9, 0.6, 0.2], 0.5, 1],
  goldwall: ['panel', [0.7, 0.45, 0.15], 0.6, 0.8],
  redsiding: ['siding', [0.4, 0.07, 0.05], 1, 0],
  orange: ['carpet', [0.36, 0.12, 0.035], 1, 0],
  mustard: ['carpet', [0.45, 0.3, 0.06], 1, 0],
  wallmustard: ['plaster', [0.6, 0.42, 0.1], 1, 0],
  ivory: ['marble', [0.72, 0.7, 0.64], 0.7, 0],
  blackstone: ['castle', [0.05, 0.05, 0.06], 0.7, 0.2],
  darkstone: ['dungeon', [0.1, 0.1, 0.11], 1, 0],
  steel: ['plate', [0.3, 0.31, 0.33], 0.8, 0.8],
  chrome: ['plate', [0.7, 0.72, 0.76], 0.3, 1],
  darkmetal: ['plate', [0.08, 0.085, 0.1], 0.8, 0.7],
  redcloth: ['velvet', [0.4, 0.03, 0.03], 1, 0],
  bluecloth: ['cloth', [0.06, 0.12, 0.35], 1, 0],
  greencloth: ['velvet', [0.05, 0.2, 0.08], 1, 0],
  hedge: ['moss', [0.04, 0.1, 0.025], 1, 0],
  ice: ['marble', [0.45, 0.6, 0.8], 0.4, 0.1],
  greycarpet: ['carpet', [0.16, 0.16, 0.18], 1, 0],
  bluecarpet: ['carpet', [0.06, 0.1, 0.25], 1, 0],
  redcarpet: ['carpet', [0.22, 0.025, 0.025], 1, 0],
  whitestone: ['sandstone', [0.6, 0.6, 0.6], 1, 0],
  slate: ['roof', [0.1, 0.11, 0.14], 0.8, 0],
  polished: ['cfloor', [0.12, 0.12, 0.13], 0.35, 0.2],
  wetroad: ['asphalt', [0.05, 0.05, 0.055], 0.3, 0.3],
  blackmarble: ['marble', [0.04, 0.04, 0.05], 0.35, 0.2],
  white: ['plaster', [0.75, 0.75, 0.75], 0.8, 0],
  trim: ['wood', [0.08, 0.05, 0.03], 0.8, 0],
  thatch: ['leaves', [0.25, 0.18, 0.08], 1, 0],
  clean: ['plaster', [0.62, 0.64, 0.68], 0.7, 0],
  vinyl: ['cfloor', [0.2, 0.21, 0.23], 0.5, 0],
  cosmic: ['carpet', [0.3, 0.3, 0.3], 1, 0],
  checker: ['marble', [0.6, 0.6, 0.6], 0.5, 0],
  pulp: ['plaster', [0.3, 0.27, 0.23], 1, 0],
}).map(([k, [n, c, r, m]]) => [k, [n, abs(n, c), r, m]]));
export const setOf = n => LOOKS[n]?.[0] || n;

/** Mean albedo of a look, in linear light. */
export const albedo = n => { const set = setOf(n), m = MATS[set]?.[1]; if (!m) return [0.2, 0.2, 0.2]; const t = LOOKS[n]?.[1] || grade(n); return m.map((v, i) => v * t[i]); };

// How each kind of surface ages. fin: imperfections, scratches, weathering, edge wear. fin2: moss, wetness, dust, scatter.
// worn: colour under a worn edge (-1 lightens the surface) and the shift in roughness.
const KIND = {
  stone: { fin: [0.5, 0, 1, 0.8], fin2: [1, 1, 1, 0], worn: [-1, 0, 0, 0.05] },
  ground: { fin: [0.3, 0, 0.4, 0.3], fin2: [0.6, 1, 1, 0], worn: [-1, 0, 0, 0] },
  wood: { fin: [0.7, 0.5, 0.8, 0.8], fin2: [0.35, 0.8, 1, 0], worn: [-1, 0, 0, 0.1] },
  paint: { fin: [0.7, 0.4, 0.8, 1], fin2: [0.3, 0.7, 1, 0], worn: [0.2, 0.15, 0.1, 0.2] },
  plaster: { fin: [0.6, 0.2, 0.7, 0.7], fin2: [0.4, 0.6, 1, 0], worn: [0.32, 0.3, 0.27, 0.1] },
  polish: { fin: [0.45, 0.5, 0.2, 0.4], fin2: [0.1, 0.8, 0.5, 0], worn: [-1, 0, 0, 0.15] },
  metal: { fin: [1, 1, 0.6, 1], fin2: [0, 0.6, 0.8, 0], worn: [0.62, 0.62, 0.64, -0.2] },
  rust: { fin: [0.6, 0.5, 1, 0.7], fin2: [0.2, 0.8, 1, 0], worn: [0.4, 0.38, 0.36, -0.3] },
  soft: { fin: [0.4, 0, 0.5, 0.3], fin2: [0, 0, 0.5, 0], worn: [-1, 0, 0, 0] },
  gilt: { fin: [0.8, 0.6, 0.4, 0.6], fin2: [0, 0.3, 0.4, 0], worn: [-1, 0, 0, -0.1] },
};
const KINDS = {
  stone: 'castle dungeon flag sandstone brick stonewall concrete rock darkrock cliff roof',
  ground: 'grass forest dirt mud leaves gravel moon snow sand burned moss meadow asphalt snowroad paving cobble bark',
  wood: 'panel floor planks wood oldwood siding', paint: 'clapboard redsiding container', plaster: 'plaster white wallmustard pulp facade',
  polish: 'marble mosaic tiles cfloor ivory blackstone blackmarble polished checker vinyl clean onyx', metal: 'plate steel chrome darkmetal tin',
  rust: 'rust corrugated', soft: 'carpet cloth velvet leather', gilt: 'gold goldwall',
};
const kindOf = {}; for (const k in KINDS) for (const n of KINDS[k].split(' ')) kindOf[n] = k;
// Recessed panel seams: width, height, stagger, groove depth in metres.
const SEAMS = { clean: [1.5, 3, 0, 0.012], vinyl: [1, 1, 0, 0.004], onyx: [1.6, 0.8, 0.5, 0.03], checker: [0.75, 0.75, 0, 0.004], concrete: [2.4, 1.2, 0, 0.012], cfloor: [4, 4, 0, 0.012], polished: [3, 3, 0, 0.008], chrome: [2, 2, 0.5, 0.008], ivory: [2.4, 1.2, 0.5, 0.006], blackmarble: [1.5, 1.5, 0, 0.006] };
// Light passing into the surface: strength and tint.
const SSS = { marble: [0.5, 1, 0.8, 0.6], ivory: [0.5, 1, 0.85, 0.7], snow: [1, 0.6, 0.8, 1.2], ice: [1.4, 0.5, 0.8, 1.3], cloth: [1.2, 1, 0.9, 0.8], velvet: [0.5, 1, 0.7, 0.6], leaves: [0.8, 1.1, 0.8, 0.4], moss: [0.6, 0.8, 1.1, 0.4], grass: [0.5, 0.8, 1.1, 0.4], leather: [0.3, 1, 0.5, 0.3] };
const pick = (T, n) => T[n] ?? T[setOf(n)];

/** Depth of a look's relief in metres, and whether its silhouette is carved by the shader or bevelled in the mesh. */
export function reliefOf(n) {
  const set = setOf(n), seam = SEAMS[n];
  let d = RELIEF[set] || 0;
  if (seam) d = Math.max(seam[3], d * 0.25);
  if (n === 'hedge' || n === 'pulp' || n === 'cosmic') d = 0;
  if (n === 'gold' || n === 'ice') d = 0.002;
  return { d, carve: d >= 0.02 };
}

const CLEAN = {
  clean: '', vinyl: '',
  pulp: 'c *= 0.8 + 0.4 * texture2D(tNoise, p * 1.7).r;',
  // polished black stone in great courses, faintly banded
  onyx: `vec2 q = p / vec2(1.6, 0.8); q.x += floor(q.y) * 0.5; vec2 e = (0.5 - abs(fract(q) - 0.5)) * vec2(1.6, 0.8); float id = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
  float band = sin(p.y * 2.3 + nz * 7.0 + id * 6.0) * 0.5 + 0.5;
  c = mix(c, textureGrad(map, gUv, gDx, gDy).rgb, 0.25) * (0.75 + 0.5 * id) * (0.9 + 0.25 * smoothstep(0.7, 1.0, band));`,
  checker: 'vec2 q = p / 0.75; vec2 w = fwidth(q) + 0.001; vec2 i = 2.0 * (abs(fract((q - 0.5 * w) * 0.5) - 0.5) - abs(fract((q + 0.5 * w) * 0.5) - 0.5)) / w; c = mix(vec3(0.43, 0.33, 0.19), textureGrad(map, gUv * 1.3, gDx, gDy).rgb, 0.5); c *= mix(vec3(0.7, 0.8, 1.1), vec3(0.12, 0.12, 0.16), 0.5 - 0.5 * i.x * i.y);',
  // eighties arcade carpet: confetti on midnight blue
  cosmic: `vec2 q = p / 0.5; vec2 id = floor(q), f = fract(q) - 0.5; float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(h * 91.7);
  float an = h * 6.283; f = mat2(cos(an), sin(an), -sin(an), cos(an)) * (f + (vec2(h2, fract(h * 37.1)) - 0.5) * 0.3); float k = aa * 2.0 + 0.01;
  float d = h2 < 0.3 ? abs(length(f) - 0.16) - 0.035 : h2 < 0.55 ? max(abs(f.x) * 0.866 + f.y * 0.5, -f.y) - 0.1 : h2 < 0.8 ? max(abs(f.y + sin(f.x * 18.0) * 0.06) - 0.03, abs(f.x) - 0.25) : length(f) - 0.07;
  vec3 hue = 0.5 + 0.5 * cos(6.283 * (floor(h * 5.0) / 5.0 + vec3(0.0, 0.33, 0.67)));
  c = mix(vec3(0.012, 0.012, 0.04), hue * 0.22, smoothstep(k, -k, d) * step(0.25, fract(h * 13.3)) * (1.0 - smoothstep(0.1, 0.4, aa))) * (0.8 + 0.4 * fine) * vec3(${MATS.carpet[1].map(v => v.toFixed(3)).join(',')}) / 0.3;`,
};
// Without relief the seams are only painted on.
const painted = ([w, h, st]) => `{ vec2 sz = vec2(${w.toFixed(2)}, ${h.toFixed(2)}); vec2 q = p / sz; q.x += floor(q.y) * ${st.toFixed(2)}; vec2 e = (0.5 - abs(fract(q) - 0.5)) * sz; c *= mix(0.55, 1.0, smoothstep(0.006, 0.02 + aa, min(e.x, e.y))); }`;

function colourOf(n, set, flat) {
  const mean = `vec3(${MATS[set][1].map(v => v.toFixed(3)).join(',')})`;
  if (CLEAN[n] !== undefined) return ['c' + n, `{ vec2 p = gUv * ${MATS[set][0].toFixed(2)}; float nz = texture2D(tNoise, p * 0.37).g, fine = texture2D(tNoise, p * 3.1).b;
  vec3 c = mix(${mean}, textureGrad(map, gUv, gDx, gDy).rgb, 0.15) * (0.93 + 0.14 * nz) * (0.96 + 0.08 * fine); float aa = max(fwidth(p.x), fwidth(p.y)) + 0.002;
  ${CLEAN[n]}
  ${flat && SEAMS[n] ? painted(SEAMS[n]) : ''}
  diffuseColor.rgb *= c; }`];
  if (set === 'carpet') { // the scan is harsh; calm it into a plush pile, with a woven lattice for the grand rooms
    const woven = n === 'redcarpet';
    return ['carpet' + (woven ? 1 : 0), `{ vec3 tx = texture2D(map, gUv * 1.6).rgb; float pile = texture2D(tNoise, gUv * 9.0).g, wear = texture2D(tNoise, gUv * 0.21).r;
  vec3 c = mix(vec3(${MATS.carpet[1][0].toFixed(3)}), tx, 0.3) * (0.88 + 0.24 * pile) * (0.85 + 0.3 * wear);
  ${woven ? `vec2 g = gUv * 3.0; g = mat2(0.7071, 0.7071, -0.7071, 0.7071) * g; vec2 f = abs(fract(g) - 0.5); float aa = fwidth(g.x) * 1.5 + 0.005;
  float lat = smoothstep(0.03 + aa, 0.03 - aa, 0.5 - max(f.x, f.y)), dot_ = smoothstep(0.12 + aa, 0.12 - aa, f.x + f.y), ring = smoothstep(0.02 + aa, 0.02 - aa, abs(f.x + f.y - 0.24));
  c *= 1.0 - 0.3 * lat; c = mix(c, c * vec3(1.3, 5.0, 1.2), max(dot_, ring * 0.7) * 0.55);` : ''}
  diffuseColor.rgb *= c; }`];
  }
  return ['w', 'diffuseColor *= textureGrad(map, gUv, gDx, gDy);'];
}

let flatH = null;
const flatHeight = () => { if (!flatH) { flatH = new THREE.DataTexture(new Uint8Array([255, 255, 128, 255]), 1, 1); flatH.needsUpdate = true; } return flatH; };

export function mat(n) {
  if (mats.has(n)) return mats.get(n);
  let m;
  if (n === 'prop') m = propMat();
  else if (n === 'glass') m = patch(new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.45, depthWrite: false }), 'glass');
  else if (n === 'glow') m = glowMat();
  else {
    const [set, tint, r = 1, me = 0] = LOOKS[n] || [n, grade(n)];
    const t = lib.tex[set];
    if (!t) return mat('prop');
    m = new THREE.MeshStandardMaterial({ map: t.c, vertexColors: true, roughness: r, metalness: me, color: new THREE.Color(...tint) });
    const steps = t.m && lib.wear ? lib.q.pom || 0 : 0;
    if (t.m) { m.normalMap = t.m; m.roughnessMap = t.m; }
    else m.roughness = 0.8 * r;
    if (CLEAN[n] !== undefined) m.normalScale.setScalar(n === 'onyx' ? 0.35 : 0.25); else if (set === 'carpet') m.normalScale.setScalar(0.5);
    const [key, col] = colourOf(n, set, !steps);
    if (!steps) surface(m, key, sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `vec2 gUv = vMapUv, gDx = dFdx(vMapUv), gDy = dFdy(vMapUv);\n${col}`); });
    else {
      const K = KIND[pick(kindOf, n) || 'stone'], { d, carve } = reliefOf(n), seam = SEAMS[n], sss = pick(SSS, n) || [0, 1, 1, 1], h = t.h || flatHeight();
      const shadow = !!lib.q.selfShadow, cheap = steps < 12, V4 = a => ({ value: new THREE.Vector4(...a) });
      const fin2 = [...K.fin2]; fin2[3] = sss[0]; if (n === 'wetroad') fin2[1] = 1.3;
      const U = { tH: { value: h }, tWear: { value: lib.wear }, uRel: V4([d, MATS[set][0], carve ? 1 : 0, h.image.width]), uFin: V4(K.fin), uFin2: V4(fin2), uSeam: V4(seam || [1, 1, 0, 0]), uWorn: V4(K.worn), uSSS: { value: new THREE.Vector3(sss[1], sss[2], sss[3]) } };
      surface(m, `r${key}${seam ? 's' : ''}${steps}${shadow ? 'h' : ''}`, sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RELIEF_VS_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${RELIEF_VS}`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${reliefPars(steps, shadow, !!seam)}`)
          .replace('#include <map_fragment>', RELIEF_MARCH + col)
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + reliefFinish(!!seam, cheap))
          .replace('float roughnessFactor = clamp(texture2D(roughnessMap, vRoughnessMapUv).b * roughness, 0.06, 1.0);', 'float roughnessFactor = roughness;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
          .replace(NM, reliefNormal(!!seam))
          .replace('#include <aomap_fragment>', RELIEF_AO);
      }, { rim: true });
    }
  }
  mats.set(n, m); return m;
}
export const hasMat = n => n === 'prop' || n === 'glass' || n === 'glow' || !!MATS[setOf(n)];

// prop vertices: color rgb, aPrm = (roughness, metalness, emissive, ao), aGrain = (kind of grain, convexity),
// aBox and aHalf = place inside the box or cylinder the vertex belongs to, and its half extents.
function propMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  const lvl = lib.q.detail && lib.grain ? (lib.q.pom >= 12 ? 2 : 1) : 0;
  return surface(m, 'prop' + lvl, sh => {
    sh.uniforms.tGrain = { value: lib.grain }; sh.uniforms.tWear = { value: lib.wear };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPrm; attribute vec2 aGrain; attribute vec3 aBox, aHalf; varying vec4 vPrm; varying vec3 vObj; varying vec3 vON; varying vec2 vGrain; varying vec3 vBox; varying vec3 vHalf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPrm = aPrm; vObj = position; vON = normal; vGrain = vec2(aGrain.x, aGrain.y / 255.0); vBox = aBox; vHalf = aHalf;');
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vPrm; varying vec3 vObj; varying vec3 vON; varying vec2 vGrain; varying vec3 vBox, vHalf;\n${lvl ? GRAIN_GLSL : ''}`);
    if (!lvl) fs = fs.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPrm.x, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPrm.y;');
    else fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
float lit_ = step(0.01, vPrm.z), gR = vPrm.x, gM = vPrm.y; vec3 gBump = vec3(0.0);
{
  int kd = int(vGrain.x + 0.5);
  vec3 on = normalize(vON + 1e-5), c = diffuseColor.rgb;
  vec3 bw = abs(on); bw *= bw; bw *= bw; bw /= bw.x + bw.y + bw.z;
  vec2 q = bw.x > bw.y && bw.x > bw.z ? vObj.zy : bw.y > bw.z ? vObj.xz : vObj.xy;
  vec3 wn = inverseTransformDirection(normalize(vNormal + 1e-5), viewMatrix);
  vec3 w1 = texture2D(tWear, q * 1.7).rgb, w2 = texture2D(tWear, (vObj.xy + vObj.z * vec2(0.6, 0.3)) * 0.23 + 0.4).rgb;
  vec3 ox = dFdx(vObj), oy = dFdy(vObj); float foot = length(ox) + length(oy);
  if (kd > 0) {
    vec4 G = GRAIN[kd]; // tiles per metre, bump, tone, roughness swing
    vec3 g;
    ${lvl > 1 ? `vec3 ga = textureGrad(tGrain, vec3(vObj.zy * G.x, float(kd - 1)), ox.zy * G.x, oy.zy * G.x).rgb, gb = textureGrad(tGrain, vec3(vObj.xz * G.x, float(kd - 1)), ox.xz * G.x, oy.xz * G.x).rgb, gc = textureGrad(tGrain, vec3(vObj.xy * G.x, float(kd - 1)), ox.xy * G.x, oy.xy * G.x).rgb;
    g = ga * bw.x + gb * bw.y + gc * bw.z;
    gBump = vec3(0.0, 0.5 - ga.y, ga.x - 0.5) * bw.x + vec3(gb.x - 0.5, 0.0, 0.5 - gb.y) * bw.y + vec3(gc.x - 0.5, 0.5 - gc.y, 0.0) * bw.z;`
    : `bool bx = bw.x > bw.y && bw.x > bw.z, by = bw.y > bw.z; g = textureGrad(tGrain, vec3(q * G.x, float(kd - 1)), (bx ? ox.zy : by ? ox.xz : ox.xy) * G.x, (bx ? oy.zy : by ? oy.xz : oy.xy) * G.x).rgb; vec2 gn = vec2(g.x - 0.5, 0.5 - g.y);
    gBump = bw.x > bw.y && bw.x > bw.z ? vec3(0.0, gn.y, gn.x) : bw.y > bw.z ? vec3(gn.x, 0.0, gn.y) : vec3(gn, 0.0);`}
    gBump *= G.y * 6.0;
    float tone = (g.z - 0.5) * 5.0;
    c *= max(0.2, 1.0 + tone * G.z); gR -= tone * G.w;
    if (kd == 4) { gSSS = 0.5; gSSSCol = vec3(1.0, 0.8, 0.7); } else if (kd == 5) { gSSS = 0.25; gSSSCol = vec3(1.0, 0.5, 0.3); }
  }
  float age = 0.35 + uAge.x * 0.9, hard = kd == 4 || kd == 5 || kd == 0 ? 0.0 : 1.0;
  float smudge = (w1.r - 0.5) * 1.5 + (w2.r - 0.5) * 1.3;
  gR += smudge * 0.1 * (1.2 - gR * 0.6); c *= 1.0 + smudge * 0.1;
  float scr = w1.g * hard * smoothstep(0.4, 0.7, w2.b) * (1.0 - smoothstep(0.003, 0.012, foot)) * age;
  gR += scr * 0.25; c = mix(c, c * 1.6 + 0.03, scr * 0.45);
  // grime gathers where the model is occluded
  float dirt = saturate(((1.0 - vPrm.w) * 1.3 + (w2.r - 0.5) * 0.8 + (w1.b - 0.5) * 0.4 - 0.15) * age);
  c = mix(c, c * 0.6 + uGrime * 0.2, dirt * 0.6); gR += dirt * 0.2; gM *= 1.0 - dirt * 0.5;
  // edges rub through
  float near = vGrain.y * 0.7;
  if (vHalf.x > 0.0) {
    vec3 e = max(vHalf - abs(vBox), 0.0); float ed, sz;
    if (vHalf.z > 0.0) { ed = max(min(e.x, e.y), min(max(e.x, e.y), e.z)); sz = max(min(vHalf.x, vHalf.y), min(max(vHalf.x, vHalf.y), vHalf.z)); }
    else { ed = max(max(vHalf.x - length(vBox.xz), 0.0), e.y); sz = min(vHalf.x, vHalf.y * 2.0); }
    float wd = clamp(sz * 0.12, 0.004, 0.04);
    near = (1.0 - smoothstep(wd * 0.2, wd * (0.8 + w1.b * 1.4), ed)) * (1.0 - smoothstep(wd, wd * 4.0, foot));
  }
  float chip = smoothstep(0.35, 0.75, near + (w1.b - 0.5) * 1.6 + (w2.r - 0.5) * 0.6) * smoothstep(0.0, 0.3, near) * hard * min(age, 1.0) * smoothstep(0.45, 0.75, vPrm.w);
  if (kd == 2 || kd == 6) { c = mix(c, vec3(0.6, 0.6, 0.62), chip * 0.7); gR -= chip * 0.2; gM = max(gM, chip); }
  else if (kd == 7) { c = mix(c, vPrm.y > 0.1 ? vec3(0.36, 0.35, 0.34) : c * 1.3 + 0.05, chip * 0.55); gR -= chip * 0.1; if (vPrm.y > 0.1) gM = max(gM, chip * 0.8); }
  else { c = mix(c, c * 1.5 + 0.03, chip * 0.7); gR += chip * 0.1; }
  if (uAge.w > 0.0) { float dm = smoothstep(0.55, 0.75, w2.r * 0.5 + w1.b * 0.5 + (uAge.w - 0.5) * 0.7) * smoothstep(0.6, 0.9, wn.y) * min(uAge.w * 2.0, 0.9); c = mix(c, uDust, dm); gR = mix(gR, 0.95, dm); gM *= 1.0 - dm; }
  if (uAge.z > 0.0) { float wm = uAge.z * (0.4 + 0.6 * saturate(wn.y)); c *= 1.0 - wm * 0.3; gR = mix(gR, 0.2, wm * 0.7); }
  diffuseColor.rgb = mix(c, diffuseColor.rgb, lit_); gBump *= 1.0 - lit_;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'normal = bumpTo(normal, vObj, gBump);');
    sh.fragmentShader = fs
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vPrm.z * 8.0;')
      .replace('#include <aomap_fragment>', `{ float ao = vPrm.w; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix(ao, 1.0, 0.25); reflectedLight.directDiffuse *= mix(1.0, ao, 0.5); reflectedLight.directSpecular *= mix(1.0, ao, 0.6); }`);
  }, { rim: lvl > 0 });
}

function glowMat() {
  return new THREE.MeshBasicMaterial({ vertexColors: true });
}

export function clearMats() { for (const m of mats.values()) m.dispose(); mats.clear(); }
