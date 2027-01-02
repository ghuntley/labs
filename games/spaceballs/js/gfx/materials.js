// Shared physically based (PBR) surfaces.
// Scanned sets carry albedo with occlusion, a packed normal + roughness map and a height map traced with
// silhouette parallax occlusion mapping. Every surface also takes imperfections, weathering, edge wear,
// rounded micro-bevels, bounce and rim light. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { adopt } from './seams.js';
import { tex } from '../app/assets.js';
import { ALBEDO } from './baked.js';
import { ALBEDO2 } from './baked2.js';
import { LIB, FINISH, canon, texOf, baseOf } from './library.js';

// Every textured surface and its mean albedo. `sand` now wears the wind-rippled dune; the old beach scan is `beachsand`.
Object.assign(ALBEDO, ALBEDO2);
for (const [n, s] of Object.entries(LIB)) if (s.tex) ALBEDO[n] = ALBEDO2[s.tex];
ALBEDO.beachsand = ALBEDO.sand;

const V4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
const C3 = (a = 0, b = 0, c = 0) => ({ value: new THREE.Color(a, b, c) });
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: C3(1, 1, 1), uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: C3(1, 1, 1),
  uWear: { value: null }, uGrain: { value: null },
  uPom: V4(16, 30, 6, 1),      // march steps, reach in metres, shadow steps, silhouette cutting
  uEnv: V4(0, 1, 1, 0),        // ground height, how exposed to weather, age, how freshly kept
  uBounce: C3(), uRimC: C3(), uDust: C3(0.3, 0.27, 0.22),
  uRoomA: V4(), uRoomB: V4(),  // interior box: low and high corners
  uRoomC: V4(),                // x: how far highlights on floors are held back, y: key light lost near the ceiling, z: how strongly the key gathers in pools, w: spacing of those pools
  uWash: C3(),                 // coloured light thrown over the whole set by effects
};
// Light kept for faces: rim and fill from the look, and a soft key beside the camera while people talk.
export const look = { rim: C3(0.1, 0.1, 0.12), fill: C3(0.05, 0.05, 0.05), key: C3(), keyDir: { value: new THREE.Vector3(-0.55, 0.45, 0.7).normalize() } };
// detail: full shading; maps: normal maps; pom: 0 off .. 3 full
export const settings = { detail: true, maps: true, pom: 2, msaa: false, mirror: 0 };

// roughness scale, metalness, normal strength
const SURF = {
  marble: [0.5, 0, 0.6], tiles: [0.7, 0, 1], wood: [0.7, 0, 0.8], deck: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1], rust: [1, 0.3, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.9, 0, 1], snow: [0.9, 0, 0.6], mud: [0.7, 0, 1], leather: [0.85, 0, 0.9], slate: [0.85, 0, 1],
};
// Depth of relief as a share of one texture repeat. Surfaces not listed are smooth.
export const RELIEF = {
  sand: 0.006, gravel: 0.012, grass: 0.008, dirt: 0.01, mud: 0.01, ash: 0.01, rock: 0.03, cliff: 0.025, snow: 0.008, bark: 0.025, cobble: 0.014,
  blocks: 0.022, castle: 0.03, flag: 0.012, tiles: 0.003, brick: 0.016, adobe: 0.008, roof: 0.025, slate: 0.012, thatch: 0.02, planks: 0.005,
  deck: 0.006, concrete: 0.003, metal: 0.005, rust: 0.005, iron: 0.015, cracked: 0.01, pale: 0.01, old: 0.025,
};
// Relief that reads at a glance on the surfaces this picture leans on.
Object.assign(RELIEF, { beachsand: 0.006, rock: 0.045, cliff: 0.03, brick: 0.026, blocks: 0.026, metal: 0.008, sand: 0.014, planks: 0.008, pale: 0.016, cracked: 0.014 });
for (const [n, s] of Object.entries(LIB)) if (s.depth) RELIEF[n] = s.depth;
// Legacy surfaces retargeted for this film: which maps they wear, how much of their own colour survives (`sat`)
// and the hue and level they are brought to (`to`, `lift`).
export const RETARGET = {
  sand: { tex: 'dune', gain: [0.6, 0.64, 0.7], span: [0.17, 0.85], cut: true },
  beachsand: { tex: 'sand', gain: [1.14, 1.14, 1.14] },
  metal: { sat: 0.2, to: [0.96, 1, 1.06], lift: 2.1 },
  wood: { sat: 0.5, to: [1.6, 0.82, 0.42], lift: 1.3 },
  deck: { sat: 0.6, to: [1.5, 0.86, 0.5], lift: 1.1 },
  marble: { sat: 0.4, to: [1.06, 1, 0.92], lift: 1.25 },
  concrete: { sat: 0.4, to: [1, 1, 1], lift: 1 },
  plaster: { sat: 0.5, to: [1.04, 1, 0.95], lift: 1.5 },
  leather: { sat: 0.6, to: [1.6, 0.82, 0.5], lift: 1.4 },
};
export const mapsOf = n => RETARGET[n]?.tex || texOf(n);
const lum = a => a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
// Per-channel gain applied to a surface's colour map.
export function gainOf(n) {
  n = canon(n); const s = LIB[n];
  if (s) {
    const a = ALBEDO[n];
    // neutral surfaces: the tint is the colour you get. Gaps and cavities keep some of their darkness.
    const k = s.base !== undefined ? Math.min(2.6, 0.8 / lum(a)) * (s.gain ?? 1) : (s.gain ?? 1);
    return [k, k, k];
  }
  const a = ALBEDO[n]; if (!a) return [1, 1, 1];
  const R = RETARGET[n];
  if (R?.tex) return R.gain;
  const k = Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / lum(a))));
  if (!R) return [k, k, k];
  const l = lum(a);
  // pull the desaturated mean onto the wanted hue
  return a.map((c, i) => { const d = l + (c - l) * R.sat; return k * R.lift * (l * R.to[i]) / Math.max(d, 1e-3); });
}
export const hasRelief = n => settings.pom > 0 && canon(n) in RELIEF;
// Surfaces that are built up from measured geometry (edges, curvature).
const UNMEASURED = ['glow', 'leaf', 'sail', 'cloth2', 'glass', 'crystal', 'glassClear', 'light', 'neon', 'blink', 'screen', 'scrub', 'drape', 'holo'];
export const measured = n => settings.maps && !UNMEASURED.includes(canon(n));

export function noiseTexture() {
  if (U.uNoise.value) return U.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const chans = [0, 1, 2].map(c => [4, 8, 16, 32, 64].map(n => layer(c === 2 ? n * 2 : n)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    for (let c = 0; c < 3; c++) { let t = 0, a = 0.5, n = 0; for (const l of chans[c]) { t += l(x, y) * a; n += a; a *= 0.55; } d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, ((t / n - 0.5) * 1.8 + 0.5) * 255)); }
    d[(y * N + x) * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uNoise.value = t);
}


let layers = null;
export function loadLayers() {
  return (layers ||= Promise.all([tex('gfx/tex/wear.webp', { srgb: false }), tex('gfx/tex/grain.webp', { srgb: false })])
    .then(([w, g]) => { U.uWear.value = w; U.uGrain.value = g; }).catch(e => { layers = null; throw e; }));
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;\nuniform vec3 uBounce; uniform vec3 uRimC; uniform vec4 uPom; uniform vec4 uEnv;\nuniform vec4 uRoomA; uniform vec4 uRoomB; uniform vec4 uRoomC; uniform vec3 uWash;';

// Light that has bounced off the ground, and a rim that lifts forms off their background.
export const BOUNCE = `{
  vec3 bN = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.indirectDiffuse += material.diffuseContribution * uBounce * (.5 - .5 * bN.y);
}`;
const RIM = `{
  float rv = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
  float upright = 1. - smoothstep(.5, .9, abs(inverseTransformDirection(nonPerturbedNormal, viewMatrix).y));
  reflectedLight.indirectSpecular += uRimC * upright * rv * rv * rv * rv * (.35 + .65 * saturate(dot(normal, uSunV) * .5 + .5)) * (.3 + diffuseColor.rgb);
}`;

// Indoors the key light stands in for many fixtures: it gathers in soft pools and thins out near the ceiling.
const KEYPOOL = `float keyPool = 1.;
if (uRoomC.z > 0.) {
  vec3 lo = vW - uRoomA.xyz, hi = uRoomB.xyz - vW;
  vec3 inb = step(vec3(-.6), min(lo, hi));
  float inside = inb.x * inb.y * inb.z;
  vec2 cell = (vW.xz - (uRoomA.xz + uRoomB.xz) * .5) / uRoomC.w;
  vec2 f = abs(fract(cell + .5) - .5) * 2.;
  float pool = 1. - smoothstep(.1, 1.1, length(f));
  float up = saturate(lo.y / max(uRoomB.y - uRoomA.y, .1));
  float k = mix(1. - uRoomC.z, 1. + uRoomC.z * .6, pool) * (1. - uRoomC.y * smoothstep(.6, 1., up));
  keyPool = mix(1., k, inside);
}
`;
// The key of an interior stands in for broad fixtures, so its glint on a floor must not burn like the sun's.
const TAME = `if (uRoomC.x > 0.) {
  float fl = uRoomC.x * smoothstep(.7, .95, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
  vec3 sp = reflectedLight.directSpecular; float sl = max(sp.r, max(sp.g, sp.b));
  reflectedLight.directSpecular = sp * mix(1., .6 / (1. + sl * 1.2), fl);
  #ifdef USE_CLEARCOAT
  vec3 cp = clearcoatSpecularDirect; float cl = max(cp.r, max(cp.g, cp.b));
  clearcoatSpecularDirect = cp * mix(1., .6 / (1. + cl * 1.2), fl);
  #endif
}`;
// Subsurface scattering: light wraps past the terminator, tinted by what it travelled through, and shines through thin parts.
export const scatter = (tint, wrap, through) => `
float sssMask = 1.;
void RE_Direct_Scatter(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  vec3 w = vec3(${tint}) * ${wrap.toFixed(3)};
  vec3 wrapped = max(saturate((nl + w) / (1. + w)) - saturate(nl), 0.);
  float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .35))), 4.) * ${through.toFixed(3)};
  reflectedLight.directDiffuse += directLight.color * material.diffuseContribution * RECIPROCAL_PI * (wrapped + back * vec3(${tint})) * sssMask;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Scatter
`;

// March a view ray down through a height field. `go` is the travel in texture space over the full depth;
// `bend` lifts the ray back out as a curved surface falls away. Returns (uv, depth 0..1, hit).
export const MARCH = (steps, shade, height) => `
float pomH(vec2 p, vec2 dx, vec2 dy){ ${height} }
vec4 pomMarch(vec2 uv, vec2 go, float bend, float steps, vec2 dx, vec2 dy){
  // a ray that leaves again early spends all its steps on the stretch it travels
  float dt = (bend > 1. ? 1. / bend : 1.) / steps, t = 0., prev = 0., gap = 1. - pomH(uv, dx, dy), before = gap;
  if (gap <= .002) return vec4(uv, 0., 1.);
  for (int i = 0; i < ${steps}; i++) {
    if (float(i) >= steps) break;
    prev = t; before = gap; t += dt;
    float z = t - bend * t * t;
    if (z < 0.) return vec4(uv + go * t, 0., 0.);
    gap = (1. - pomH(uv + go * t, dx, dy)) - z;
    if (gap <= 0.) {
      float a = prev, b = t, ga = before, gb = gap;
      #if ${steps} > 8
      for (int k = 0; k < ${steps > 12 ? 3 : 1}; k++) { float m = (a + b) * .5, g = (1. - pomH(uv + go * m, dx, dy)) - (m - bend * m * m); if (g > 0.) { a = m; ga = g; } else { b = m; gb = g; } }
      #endif
      t = mix(a, b, clamp(ga / max(ga - gb, 1e-5), 0., 1.));
      return vec4(uv + go * t, t - bend * t * t, 1.);
    }
  }
  return vec4(uv + go * t, bend > 1. ? 0. : t, bend > 1. ? 0. : 1.);
}
float pomShade(vec2 uv, float z, vec2 toLight, float n, vec2 dx, vec2 dy){
  float lit = 1.;
  #if ${shade} > 0
  if (z > .03 && n > 0.) for (int i = 1; i <= ${shade}; i++) {
    if (float(i) > n) break;
    float s = float(i) / n * z;
    float over = z - s - (1. - pomH(uv + toLight * s, dx, dy));
    lit = min(lit, 1. - saturate(over * 7.) * (1. - float(i) / (n + 2.)));
  }
  #endif
  return lit;
}`;
export const POM_TIERS = [null, { steps: 6, reach: 10, shade: 0, cut: 0 }, { steps: 10, reach: 18, shade: 3, cut: 1 }, { steps: 20, reach: 36, shade: 6, cut: 1 }];
// Relief deep enough to break the outline of what it covers.
const cuts = n => (LIB[n] ? !!LIB[n].cut : RETARGET[n]?.cut ?? RELIEF[n] >= 0.015);
export const carved = n => hasRelief(n) && !!POM_TIERS[settings.pom].cut && cuts(canon(n));
export function setRelief(tier) { settings.pom = tier; easeRelief(1); }
// `k` below 1 trims the cost of relief when frames run slow.
export function easeRelief(k) {
  const t = POM_TIERS[settings.pom];
  if (t) U.uPom.value.set(Math.max(4, Math.round(t.steps * k)), t.reach * k, k < 0.8 ? 0 : t.shade, t.cut); else U.uPom.value.set(0, 0, 0, 0);
}

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', (o.raw ? '' : '#include <color_fragment>') + '\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        ${o.ntap || 'nT = texture2D(normalMap, vNormalMapUv).xyz;'}
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emit || ''))
      .replace('#include <aomap_fragment>', `${o.bare ? '' : BOUNCE + RIM + TAME}
        ${o.bare ? '' : 'reflectedLight.indirectSpecular *= mix(1., .45, smoothstep(.6, .95, roughnessFactor) * (1. - metalnessFactor));'}
        reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.bare ? '' : 'reflectedLight.indirectDiffuse += material.diffuseContribution * uWash * (.6 + .4 * normal.y);'}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    if (o.radiance) f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + o.radiance);
    if (o.sss) f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + o.sss);
    const sun = [o.sun, o.bare ? '' : 'keyPool'].filter(Boolean).join(' * ');
    if (sun) f = f.replace('#include <lights_fragment_begin>', (o.bare ? '' : KEYPOOL) + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ${sun};`));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  adopt(mat, 'gfx');
  return mat;
}

const cache = new Map();
export const isTex = n => canon(n) in ALBEDO;
// Every surface name material() knows.
export const MATERIALS = [...new Set([...Object.keys(ALBEDO), ...Object.keys(FINISH), 'plain', 'glow', 'glass', 'gloss', 'steel', 'chrome', 'crystal', 'leaf', 'cloth2', 'sail', 'glassClear', 'light', 'neon', 'blink', 'screen', 'scrub', 'drape', 'holo'])];
export { baseOf };

// Surfaces are built for one quality; a change applies from the next scene on.
export const tierKey = () => `${+settings.detail}${+settings.maps}${settings.pom}`;
export function material(name) {
  name = canon(name);
  const k = name + '|' + tierKey();
  if (!cache.has(k)) cache.set(k, make(name).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= 1. + (w1 - .5) * .44 * min(uEnv.z, 1.);
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

const WEATHER2 = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= 1. + (w1 - .5) * .44 * min(uEnv.z, 1.) * uS3.y;
  diffuseColor.rgb *= 1. + (w2 - .5) * .2 * uS3.y;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

// Layered surfaces (clear coat, sheen) cost more, so lighter settings keep the single layer.
const layered = (o, more) => (settings.detail ? new THREE.MeshPhysicalMaterial({ ...o, ...more }) : new THREE.MeshStandardMaterial(o));

// The full surface: relief, imperfections, weathering, worn and rounded edges, panel seams.
// s: { depth, wear, age, flaw, bevel, seam, grain, bump, metal, scan }
function surface(mat, key, s, hmap) {
  const tier = hmap && s.depth > 0 ? POM_TIERS[settings.pom] : null, full = settings.detail;
  const cut = !!(tier?.cut && (s.cut ?? s.depth >= 0.015)), mask = !!(s.mask && hmap), emit = !!(mask && s.emit);
  const defs = `${tier ? '#define POM' : ''}\n${cut ? '#define CUT' : ''}\n${full ? '#define FULL' : ''}\n${s.scan ? '#define SCAN' : ''}\n${s.seam ? '#define SEAM' : ''}\n${mask ? '#define MASK' : ''}\n${emit ? '#define EMIT' : ''}\n${s.glint && full ? '#define GLINT' : ''}\n`;
  mat.userData.relief = !!tier;
  const flags = `${cut ? 'c' : ''}${full ? 'f' : ''}${mask ? 'k' : ''}${emit ? 'e' : ''}${s.glint ? 'g' : ''}${s.mirror ? 'M' : ''}`;
  RECIPES.set(mat, { key, s, hmap });
  return patch(mat, `${key}${tier ? settings.pom : 0}${flags}`, {
    uniforms: { tH: { value: hmap || null }, uSpan: { value: new THREE.Vector2(...(s.span ? [s.span[0], 1 / (s.span[1] - s.span[0])] : [0, 1])) }, uKept: { value: s.kept ? 1 : 0 }, uS: V4(s.depth || 0, s.wear, s.age, s.flaw), uS2: V4(s.bevel, s.seam || 1, s.grain || 1, s.bump || 0),
      uS3: V4(s.sat ?? 1, s.mottle ?? 1, s.emit || 0, s.blink || 0), ...(s.mirror ? MIRROR : {}) },
    vhead: '\nattribute vec4 aEdge; attribute vec4 aSurf; varying vec4 vEdge; varying vec4 vSurf; varying vec3 vO; varying vec3 vON;',
    vbegin: `vEdge = aEdge; vSurf = aSurf; vO = position; vON = normal;
#ifdef USE_INSTANCING
{ float iS = max(length(instanceMatrix[0].xyz), 1e-4); vEdge *= iS; vSurf = vec4(aSurf.xy / iS, aSurf.zw * iS); }
#endif
`,
    fhead: `\n${defs}
      varying vec4 vEdge; varying vec4 vSurf; varying vec3 vO; varying vec3 vON;
      uniform sampler2D tH, uWear, uGrain; uniform vec4 uS, uS2, uS3; uniform vec3 uDust; uniform float uKept;
      ${emit ? 'uniform float uGlow;' : ''}
      ${s.mirror ? MIRROR_HEAD : ''}
      ${tier ? 'uniform vec2 uSpan;' + MARCH(tier.steps, tier.shade, 'return clamp((textureGrad(tH, p, dx, dy).r - uSpan.x) * uSpan.y, 0., 1.);') : ''}`,
    map: `
      vec3 sP = -vViewPosition; float sDist = max(length(sP), 1e-4); vec3 sV = -sP / sDist; vec3 sN = normalize(vNormal);
      vec3 dpx = dFdx(sP), dpy = dFdy(sP); vec4 dex = dFdx(vEdge), dey = dFdy(vEdge);
      vec3 gN = cross(dpx, dpy); gN = dot(gN, gN) > 1e-30 ? normalize(gN) : sN; vec3 r1 = cross(dpy, gN), r2 = cross(gN, dpx);
      float gI = dot(dpx, r1); gI = abs(gI) > 1e-20 ? 1. / gI : 0.; r1 *= gI; r2 *= gI;
      float sEdge = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
      vec3 an = abs(vON); vec2 oUv = an.x > an.y && an.x > an.z ? vO.zy : an.y > an.z ? vO.xz : vO.xy;
      float pomLit = 1., pomZ = 0.;
      #ifdef SCAN
      vec2 sUv = vMapUv, dux = dFdx(vMapUv), duy = dFdy(vMapUv);
      #ifdef POM
      {
        vec3 gu = r1 * dux.x + r2 * duy.x, gv = r1 * dux.y + r2 * duy.y;
        float perM = sqrt(length(gu) * length(gv));            // texture repeats per metre
        float cs = dot(sN, sV);
        float reach = uPom.y * clamp(.4 / max(perM, 1e-3), .6, 2.5);
        float D = min(uS.x / max(perM, 1e-4), vSurf.z) * (1. - smoothstep(reach * .6, reach, sDist));
        // how far the relief shifts across the screen, in pixels
        float shift = D * sqrt(max(1. - cs * cs, 0.)) / max(cs, .2) / max(min(length(dpx), length(dpy)), 1e-6);
        bool rim = false;
        #ifdef CUT
        rim = cs <= .02 && cs > -.3 && uPom.w > 0. && vSurf.x + vSurf.y > .01;   // the last sliver of a curved outline is carved too
        #endif
        if (D > 1e-4 && (cs > .02 || rim) && uPom.x > 0. && shift > .75) {
          vec3 o = -(sV - sN * cs) / max(cs, vSurf.x + vSurf.y > .01 ? ${s.glint ? '.2' : '.12'} : .2) * D;        // travel over the full depth
          vec2 go = vec2(dot(gu, o), dot(gv, o));
          float ol = length(o), gl = length(go);
          float bend = 0.;
          if (gl > 1e-6) { vec2 q = go * go / (gl * gl); bend = .5 * (vSurf.x * q.x + vSurf.y * q.y) * ol * ol / D; }
          float leave = 9.;
          #ifdef CUT
          if (uPom.w > 0. && sEdge < ol) for (int i = 0; i < 4; i++) {
            float rate = dot(r1 * dex[i] + r2 * dey[i], o);
            if (rate < -1e-5) leave = min(leave, vEdge[i] / -rate);
          }
          #else
          bend = min(bend, .5);
          #endif
          float steps = clamp(floor(shift * .7), 4., max(3., floor(mix(uPom.x, uPom.x * .4, cs))));
          vec4 hit = pomMarch(sUv, go, bend, steps, dux, duy);
          #ifdef CUT
          if (uPom.w > 0. && (hit.w < .5 || hit.z > leave)) discard;
          #endif
          sUv = hit.xy; pomZ = hit.z;
          float ls = dot(sN, uSunV);
          if (ls > .05 && uPom.z > 0. && shift > 2.) {
            vec3 lo = (uSunV - sN * ls) / max(ls, .15) * D;
            pomLit = mix(.45, 1., pomShade(sUv, pomZ, vec2(dot(gu, lo), dot(gv, lo)), uPom.z, dux, duy));
          }
        }
      }
      #endif
      vec4 scanC = textureGrad(map, sUv, dux, duy);
      scanC.rgb = mix(vec3(dot(scanC.rgb, vec3(.3, .6, .1))), scanC.rgb, uS3.x);
      vec3 sMask = vec3(1., 0., 0.);
      #ifdef MASK
      sMask = textureGrad(tH, sUv, dux, duy).rgb;
      #endif
      // kept places show less of the scan's own stains
      if (uEnv.w * uKept > 0.) { vec3 avg = textureLod(map, sUv, 12.).rgb; scanC.rgb = mix(avg, scanC.rgb, .55) * clamp(vec3(.42) / max(avg, vec3(.05)), 1., 2.4); }
      #ifdef EMIT
      float sEmit = smoothstep(.12, .5, sMask.b) * sMask.b;
      diffuseColor.rgb *= mix(scanC.rgb, scanC.rgb / max(diffuse, vec3(.05)), sEmit);
      #else
      diffuseColor *= scanC;
      #endif
      #endif
      vec2 wUv = oUv * .45 + vW.xz * .013;
      vec3 wearT = texture2D(uWear, wUv).rgb;
      float smudge = texture2D(uWear, oUv.yx * .17 + .31).r;
      vec3 grainT = texture2D(uGrain, oUv * uS2.z).rgb;
    `,
    ntap: 'nT = textureGrad(normalMap, sUv, dux, duy).xyz;',
    color: `${s.scan ? WEATHER2 : 'diffuseColor.rgb *= .96 + .08 * grainT.b;'}
      ${emit ? 'diffuseColor.rgb = mix(diffuseColor.rgb, scanC.rgb, sEmit);' : ''}
      vec3 wN = inverseTransformDirection(sN, viewMatrix);
      float age = uS.z * uEnv.z, up = smoothstep(.6, .95, wN.y), side = 1. - smoothstep(.3, .7, abs(wN.y));
      // weathering: rain streaks down walls, grime rising from the ground, dust settling on top
      float streak = 0.;
      #ifdef FULL
      streak = texture2D(uWear, vec2((vW.x + vW.z) * .23, vW.y * .11)).b * side * age * uEnv.y;
      #endif
      float low = (1. - smoothstep(0., 1.1 + wearT.r, vW.y - uEnv.x)) * side * age;
      float grime = saturate((wearT.r - .4) * 1.2) * uS.w;
      float dust = up * age * smoothstep(.3, .9, smudge * .7 + wearT.r * .3 + .1 * uEnv.y) * .4;
      diffuseColor.rgb *= 1. - .22 * streak - .3 * low - .1 * grime;
      diffuseColor.rgb = mix(diffuseColor.rgb, uDust, dust * .35);
      // edge wear, broken up by noise
      float worn = 0.;
      if (sEdge < .5) {
        float ww = clamp(vSurf.w * .06, .012, .09);
        worn = smoothstep(ww, 0., sEdge + (grainT.b - .5) * ww * 1.6 + (wearT.r - .5) * ww) * uS.y;
        if (vSurf.w <= 0.) worn = uS.y * .6 * smoothstep(.3, .6, wearT.r);
      }
      float scr = wearT.g * uS.w * (1. - smoothstep(6., 18., sDist));
      ${s.metal ? 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .06, worn * .7) + scr * .05;'
        : s.chip ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .31, .3), worn * .8) + scr * .04;'
        : 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .025, worn * .6);'}
      // panel seams
      float seam = 0.; vec2 seamN = vec2(0.);
      #ifdef SEAM
      float px = max(length(fwidth(oUv)) * .7, 1e-4);
      if (vSurf.w > uS2.y * .8) {
        vec2 cell = vec2(uS2.y * 1.6, uS2.y); vec2 q = oUv / cell; q.x += floor(q.y) * .5;
        vec2 f = (fract(q) - .5) * cell, e = cell * .5 - abs(f);
        float d = min(e.x, e.y), w = max(.004 * uS2.y, px);
        float fade = (1. - smoothstep(.02, .08, px / uS2.y)) * smoothstep(.02, .1, sEdge);
        seam = (1. - smoothstep(w * .5, w * 1.5, d)) * fade;
        float lip = (1. - smoothstep(w, w * 3., d)) * fade;
        seamN = (e.x < e.y ? vec2(sign(f.x), 0.) : vec2(0., sign(f.y))) * lip;
        float id = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= (1. - .4 * seam) * mix(1., .97 + .06 * id, fade);
      }
      #endif
    `,
    rough: `roughnessFactor += ((smudge - .45) * .16 + (wearT.r - .45) * .08 + (grainT.b - .5) * .06) * uS.w + scr * .15 + dust * .25 + low * .1 - streak * .08;
      roughnessFactor = mix(roughnessFactor, ${s.metal || s.chip ? '.3' : 'min(1., roughnessFactor + .1)'}, worn);
      roughnessFactor = mix(roughnessFactor, .8, seam);`,
    metal: (mask ? 'metalnessFactor = sMask.g;' : '') + (s.chip ? 'metalnessFactor = mix(metalnessFactor, .9, worn * .8);' : s.metal ? 'metalnessFactor *= 1. - dust * .6 - grime * .25;' : ''),
    emit: emit ? `{
      float on = 1.;
      if (uS3.z > 0. && uS3.w > 0.) { vec2 cell = floor(sUv * 24.); float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        on = h < .55 ? 1. : mix(.15, 1., step(.4, fract(uTime * (.3 + h * 1.7) + h * 7.))); }
      totalEmissiveRadiance += scanC.rgb * sEmit * uS3.z * uGlow * on;
      diffuseColor.rgb *= 1. - sEmit * .7;
    }` : '',
    normal: `
      #ifdef USE_NORMALMAP
      vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
      normal = normalize(tbn * mapN);
      #endif
      {
        // micro relief and rounded edges, as slopes in view space
        vec3 ox = r1 * dFdx(oUv.x) + r2 * dFdy(oUv.x), oy = r1 * dFdx(oUv.y) + r2 * dFdy(oUv.y);
        ox /= max(length(ox), 1e-6); oy /= max(length(oy), 1e-6);
        vec2 g2 = (grainT.xy * 2. - 1.) * uS2.w / (1. + sDist * .15) + seamN * .5;
        normal = normalize(normal + ox * g2.x + oy * g2.y);
        float bw = min(uS2.x * clamp(vSurf.w * 2., .4, 3.), vSurf.w * .2);
        if (sEdge < bw) {
          vec3 tilt = vec3(0.);
          for (int i = 0; i < 4; i++) {
            float k = 1. - saturate(vEdge[i] / bw);
            if (k > 0.) { vec3 g = r1 * dex[i] + r2 * dey[i]; tilt -= g / max(length(g), 1e-6) * k * k; }
          }
          normal = normalize(normal + tilt * .9);
        }
      }`,
    sun: tier?.shade ? 'pomLit' : '',
    light: (s.mirror ? 'if (uMirror.x > 0.) { reflectedLight.directSpecular *= .5;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect *= .5;\n#endif\n}' : '') + (tier ? 'reflectedLight.indirectDiffuse *= 1. - pomZ * .25; reflectedLight.indirectSpecular *= 1. - pomZ * .4;' : '') + (s.soft ? 'reflectedLight.directSpecular *= .35;' : '')
      + `
#ifdef GLINT
      { vec3 gc = floor(vW * 180.); float gh = fract(sin(dot(gc, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 gn = normalize(normal + (fract(gh * vec3(13.1, 71.7, 39.3)) - .5) * 1.2);
        reflectedLight.directSpecular += uSunC * step(.93, gh) * pow(saturate(dot(reflect(-sV, gn), uSunV)), 60.) * 1.5 * (1. - smoothstep(3., 10., sDist)) * pomLit; }
      #endif`,
    radiance: s.mirror ? MIRROR_GLSL : '',
    sss: s.sss,
  });
}

// A planar reflection laid into glossy floors. The renderer fills these in when a set asks for one.
export const MIRROR = { tMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirror: V4() }; // x strength, y plane height, z blur
const MIRROR_HEAD = 'uniform sampler2D tMirror; uniform mat4 uMirrorM; uniform vec4 uMirror;';
const MIRROR_GLSL = `#if defined( RE_IndirectSpecular )
if (uMirror.x > 0. && abs(vW.y - uMirror.y) < .06) {
  vec4 mc = uMirrorM * vec4(vW, 1.); vec2 muv = mc.xy / mc.w;
  vec3 dn = normal - nonPerturbedNormal; muv += dn.xy * .08;
  float lod = uMirror.z + roughnessFactor * 9.;
  vec3 mr = min(textureLod(tMirror, muv, lod).rgb, vec3(6.));
  float up = smoothstep(.7, .95, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
  float k = uMirror.x * up * (1. - smoothstep(.45, .8, roughnessFactor));
  radiance = mix(radiance, mr, k);
  #ifdef USE_CLEARCOAT
  clearcoatRadiance = mix(clearcoatRadiance, mr, k);
  #endif
}
#endif`;

// The same surface, taking the planar reflection.
const RECIPES = new WeakMap(); // kept off userData, which cloning would serialize
export async function mirrored(name) {
  const m = await material(name), d = RECIPES.get(m);
  if (!d) return m;
  const c = m.clone(); c.userData = { mirrored: true };
  return surface(c, d.key, { ...d.s, mirror: true }, d.hmap);
}

const KIND = {
  paint: { chip: true, wear: 0.7, age: 0.6, flaw: 0.6, bevel: 0.015, grain: 1.2, bump: 0.03, mottle: 0.5 },
  metal: { metal: true, wear: 0.8, age: 0.6, flaw: 0.7, bevel: 0.015, grain: 1.5, bump: 0.03, mottle: 0.5 },
  hard: { wear: 0.4, age: 0.4, flaw: 0.5, bevel: 0.015, grain: 1, bump: 0.04, mottle: 0.35 },
  wood: { wear: 0.4, age: 0.4, flaw: 0.5, bevel: 0.012, grain: 1, bump: 0.03, mottle: 0.4 },
  gloss: { wear: 0.2, age: 0.25, flaw: 0.6, bevel: 0.012, grain: 1, bump: 0.015, mottle: 0.2 },
  soft: { soft: true, wear: 0, age: 0.2, flaw: 0.4, bevel: 0, grain: 1, bump: 0, mottle: 0.4 },
  stone: { wear: 0.6, age: 0.8, flaw: 0.45, bevel: 0.02, grain: 0.8, bump: 0.1, mottle: 0.8 },
};

const s0 = L => (L.base === undefined ? [0.15, 0.15, 0.15] : [0.3, 0.3, 0.3]);
async function libSurface(name, L) {
  const f = texOf(name), n = L.n ?? 1, K = KIND[L.kind] || KIND.hard;
  const wantH = settings.maps && (hasRelief(name) || L.mask);
  const [map, nmap, hmap] = await Promise.all([tex(`gfx/tex/${f}.webp`), settings.maps ? tex(`gfx/tex/${f}_n.webp`, { srgb: false }) : null, wantH ? tex(`gfx/tex/${f}_h.webp`, { srgb: false }) : null]);
  const o = { vertexColors: true, map, normalMap: nmap, roughness: (L.r ?? 1) * (nmap ? 1 : 0.7), metalness: L.m ?? 0, normalScale: new THREE.Vector2(n, n) };
  const more = K.soft ? { sheen: L.sheen ?? 0.5, sheenRoughness: L.sheen ? 0.4 : 0.7, sheenColor: new THREE.Color(...(L.sheen ? [0.6, 0.5, 0.5] : s0(L))) }
    : L.coat ? { clearcoat: L.coat, clearcoatRoughness: 0.18 } : L.aniso ? { anisotropy: L.aniso } : null;
  const mat = more ? layered(o, more) : new THREE.MeshStandardMaterial(o);
  mat.color.setRGB(...gainOf(name));
  if (!settings.maps) {
    if (!L.emit) return patch(mat, 'lib0');
    return patch(mat, 'lib0e', { uniforms: { uE: { value: L.emit } }, fhead: '\nuniform float uE; uniform float uGlow;', emit: 'totalEmissiveRadiance += diffuseColor.rgb * smoothstep(.45, .8, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) * uE * .6 * uGlow;' });
  }
  const sss = K.soft ? scatter('1.,.9,.8', 0.4, 0.3) : L.sss ? scatter('1.,.8,.7', 0.25, 0.1) : undefined;
  const key = 'lib' + (K.chip ? 'p' : K.metal ? 'm' : K.soft ? 's' : L.sss ? 't' : 'h');
  return surface(mat, key, { ...K, scan: true, depth: L.depth || 0, span: L.span, cut: !!L.cut, mask: !!L.mask, emit: L.emit, blink: L.blink, glint: !!L.glint,
    wear: L.wear ?? K.wear, age: L.age ?? K.age, flaw: L.flaw ?? K.flaw, mottle: L.glint ? 0.4 : L.flaw ? 0.25 : K.mottle, sss }, hmap);
}

function finish(name, F) {
  const o = { vertexColors: true, roughness: F.r, metalness: F.m };
  const mat = F.coat ? layered(o, { clearcoat: F.coat, clearcoatRoughness: 0.1 }) : new THREE.MeshStandardMaterial(o);
  if (!settings.maps) return patch(mat, 'fin0');
  const metal = F.m > 0.5;
  const key = F.sss ? 'fin' + F.sss : metal ? 'finm' : F.chip ? 'finc' : 'fin';
  return surface(mat, key, { metal, chip: !!F.chip, wear: F.wear ?? 0.6, age: 0.4, flaw: 0.7, bevel: 0.015, grain: 1.5, bump: F.bump ?? 0.03, seam: F.seam,
    sss: F.sss === 2 ? scatter('1.,.7,.45', 0.6, 0.8) : F.sss ? scatter('1.,.85,.75', 0.25, 0.1) : undefined });
}

async function make(name) {
  const base = { vertexColors: true };
  if (settings.maps) await loadLayers();
  if (LIB[name]) return libSurface(name, LIB[name]);
  if (FINISH[name]) return finish(name, FINISH[name]);
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1], f = mapsOf(name), R = RETARGET[name] || {};
    const [map, nmap, hmap] = await Promise.all([tex(`gfx/tex/${f}.webp`), settings.maps ? tex(`gfx/tex/${f}_n.webp`, { srgb: false }) : null, hasRelief(name) ? tex(`gfx/tex/${f}_h.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const o = { ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: name === 'metal' ? 0.55 : m, normalScale: new THREE.Vector2(n, n) };
    const soft = name === 'cloth';
    const mat = soft ? layered(o, { sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.5, 0.5, 0.5) }) : new THREE.MeshStandardMaterial(o);
    mat.color.setRGB(...gainOf(name));
    if (!settings.maps) return patch(mat, 'surf0', { color: WEATHER });
    const smooth = !(name in RELIEF);
    return surface(mat, soft ? 'cloth' : m ? 'scanm' : name === 'marble' || name === 'snow' ? 'scans' : 'scan', {
      sat: R.sat, span: R.span, cut: R.cut, glint: name === 'sand', mottle: name === 'sand' ? 0.4 : 1,
      scan: true, kept: ['plaster', 'tiles', 'marble'].includes(name), depth: RELIEF[name] || 0, metal: m > 0, wear: soft ? 0 : m ? 0.8 : 0.6, age: soft ? 0.2 : smooth ? 0.4 : 0.8,
      flaw: smooth ? 0.8 : 0.45, bevel: soft ? 0 : 0.02, grain: 0.8, bump: smooth && !soft ? 0.025 : 0.1,
      sss: soft ? scatter('1.,.9,.8', 0.4, 0.3) : name === 'marble' || name === 'snow' ? scatter('1.,.8,.7', 0.25, 0.1) : undefined,
    }, hmap);
  }
  const hard = (mat, key, s) => (settings.maps ? surface(mat, key, { wear: 0.8, age: 0.6, flaw: 0.8, bevel: 0.015, grain: 1.2, bump: 0.08, ...s }) : patch(mat, key + '0'));
  switch (name) {
    case 'glow': {
      // lamps and lit panels: light leaves through the emissive channel
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.4, metalness: 0 }), 'glow', {
        bare: true, uniforms: { uGlow: U.uGlow }, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = vec3(0.);',
        emit: 'totalEmissiveRadiance = lamp * 4. * uGlow;',
      });
    }
    case 'light': // backlit panels and diffusers: softer than glow, brighter at the middle of each face
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, metalness: 0 }), 'light', {
        bare: true, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = lamp * .2;',
        emit: `{ float fr = saturate(dot(normal, normalize(vViewPosition)));
          float mott = .9 + .2 * texture2D(uNoise, vW.xy * .8 + vW.z * .6).r;
          totalEmissiveRadiance = lamp * (.9 + .7 * fr) * mott * uGlow; }` });
    case 'neon':
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0 }), 'neon', {
        bare: true, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = vec3(0.);',
        emit: `{ float fr = saturate(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance = mix(lamp, vec3(max(lamp.r, max(lamp.g, lamp.b))), fr * fr * fr * .55) * (2.5 + 4. * fr) * uGlow; }` });
    case 'blink': // running lights; each place keeps its own rhythm
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.4, metalness: 0 }), 'blink', {
        bare: true, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = lamp * .1;',
        emit: `{ vec3 c = floor(vW * 1.7); float h = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float ph = fract(uTime * (.4 + h * .8) + h * 3.);
          totalEmissiveRadiance = lamp * (.15 + 4. * smoothstep(0., .05, ph) * smoothstep(.6, .45, ph)) * uGlow; }` });
    case 'screen': // a lit display with scan lines and drifting readouts
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.2, metalness: 0 }), 'screen', {
        bare: true, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = vec3(.01);',
        emit: `{ vec3 wn = abs(inverseTransformDirection(normal, viewMatrix)); vec2 q = wn.y > .7 ? vW.xz : wn.x > wn.z ? vW.zy : vW.xy;
          float row = floor(q.y * 40.); float h = fract(sin(row * 91.7 + floor(uTime * .7 + fract(row * .37) * 9.)) * 43758.5453);
          float bar = step(fract(q.x * 1.3 + h), .3 + h * .6) * step(.35, fract(q.y * 40.));
          float scan = .8 + .2 * sin(q.y * 600.);
          totalEmissiveRadiance = lamp * (.25 + bar * 1.3 + .3 * texture2D(uNoise, q * .5 + uTime * .02).g) * scan * uGlow; }` });
    case 'glassClear': { // see-through glazing that still catches reflections
      const g = patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.25, depthWrite: false, envMapIntensity: 1.5, side: THREE.DoubleSide }), 'glassClear', {
        bare: true,
        out: `{ float fr = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 4.);
          float sm = texture2D(uNoise, vW.xy * .7 + vW.z * .5).r;
          outgoingLight = outgoingLight * .3 + reflectedLight.indirectSpecular * 1.5 + reflectedLight.directSpecular;
          diffuseColor.a = clamp(.12 + fr * .7 + sm * .08, 0., .95); }` });
      return g;
    }
    case 'holo':
      return new THREE.ShaderMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uGlow: U.uGlow },
        vertexShader: 'varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vC=color.rgb; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vY=(modelMatrix*vec4(position,1.)).y; gl_Position=projectionMatrix*mv; }',
        fragmentShader: `uniform float uTime, uGlow; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vY;
          void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float s=.6+.4*sin(vY*160.-uTime*4.); float band=smoothstep(.9,1.,fract(vY*.5-uTime*.4));
            gl_FragColor=vec4(vC*(.25+f*1.6+band*.8)*s*(.9+.1*sin(uTime*31.))*uGlow,1.); }` });
    case 'scrub': // dry desert brush: sways a little and lets the sun through
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), 'scrub', {
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x * .7 + ip.z * .5 + position.x * .9; float k = uWind * .025;
          transformed.x += sin(uTime * 1.7 + ph) * k + sin(uTime * 5.3 + ph * 3.) * k * .3; transformed.z += cos(uTime * 1.3 + ph) * k * .7; }`,
        color: 'diffuseColor.rgb *= .75 + .5 * texture2D(uNoise, vW.xz * 3. + vW.y * 2.).b;',
        light: 'reflectedLight.directSpecular *= .3; reflectedLight.indirectSpecular *= .4;',
        sss: scatter('1.,.85,.5', 0.5, 0.9) });
    case 'drape': { // heavy hanging cloth, seen from both sides
      const [map, nmap] = await Promise.all([tex('gfx/tex/fabric.webp'), settings.maps ? tex('gfx/tex/fabric_n.webp', { srgb: false }) : null]);
      const mat = layered({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1 : 0.9 }, { sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.6, 0.6, 0.6) });
      mat.color.setScalar(2);
      return patch(mat, 'drape', { light: 'reflectedLight.directSpecular *= .3;', sss: scatter('1.,.85,.7', 0.5, 0.6) });
    }
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });
    case 'gloss': return hard(layered({ ...base, roughness: settings.detail ? 0.34 : 0.28, metalness: 0.1 }, { clearcoat: 0.6, clearcoatRoughness: 0.14 }), 'gloss', { chip: true, wear: 0.5, age: 0.4, flaw: 0.6, seam: 2, bump: 0.02 });
    case 'steel': return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.34, metalness: 1 }), 'steel', { metal: true, flaw: 0.8, seam: 1.5, bump: 0.03, grain: 2 });
    case 'chrome': return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.16, metalness: 1, envMapIntensity: 1.5 }), 'chrome', { metal: true, wear: 0.3, age: 0.1, flaw: 0.5, bump: 0.015 });
    case 'crystal': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.15, metalness: 0.3 }), 'crystal', {
      out: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.);
        float veins = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.3)*.02 + vec2(0., uTime*.01)).r;
        outgoingLight = outgoingLight*.6 + diffuseColor.rgb * (.08 + .9*fr + veins*veins*.9); }` });
    case 'leaf': {
      const [map, nmap] = await Promise.all([tex('gfx/tex/foliage.webp', { repeat: false }), settings.maps ? tex('gfx/tex/foliage_n.webp', { srgb: false, repeat: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
      mat.shadowSide = THREE.DoubleSide;
      return patch(mat, 'leaf' + (nmap ? 'n' : ''), {
        uniforms: { uLeafTint: U.uLeafTint },
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: '\nuniform vec3 uLeafTint;',
        color: 'diffuseColor.rgb *= uLeafTint;',
        normal: `normal = normalize(vNormal);
          #ifdef USE_NORMALMAP
          normal = normalize(tbn * vec3((nT.xy * 2. - 1.) * .7, 1.));
          #endif`,
        light: 'reflectedLight.directSpecular *= .2; reflectedLight.indirectSpecular *= .25;',
        sss: scatter('.75,1.,.35', 0.5, 1.4),
      });
    }
    case 'cloth2': case 'sail': {
      const [map, nmap] = await Promise.all([tex('gfx/tex/cloth.webp'), settings.maps ? tex('gfx/tex/cloth_n.webp', { srgb: false }) : null]);
      return patch(layered({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1 : 0.9 }, { sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.45, 0.45, 0.45) }), 'sail', {
        vbegin: 'transformed += normal * sin(uTime*2.3 + position.x*.8 + position.y*.6 + position.z*.5) * .04 * uWind;',
        light: 'reflectedLight.directSpecular *= .4;',
        sss: scatter('1.,.85,.7', 0.5, 0.8) });
    }
    default: return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7, metalness: 0 }), 'plain', { wear: 0.6, age: 0.7, flaw: 0.7, bump: 0.15 });
  }
}
