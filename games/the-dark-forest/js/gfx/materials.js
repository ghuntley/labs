// Shared physically based surfaces.
// Vertex colour carries tint and its alpha baked occlusion. `_n` maps pack normal x, y and roughness;
// `_h` maps pack height, cavity occlusion and a bare-metal mask.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';
import { SURFACES } from '../areas/index.js';
import './cascades.js';

const C = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPane: C(0.5, 0.6, 0.8), uLamp: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uGrime: { value: null }, uLeafTint: C(1, 1, 1), uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: C(1, 1, 1),
  uBounce: C(0.05, 0.04, 0.03), uRimW: C(0, 0, 0),
  uAge: { value: new THREE.Vector4(0.5, 0, 0, 1) }, // weathering, moss, floor height, grime near the floor
};
// pom: 0 flat, 1 a short march, 2 full relief with clipped silhouettes, 3 adds self-shadowing
export const settings = { detail: true, pom: 2, level: 'high', q: null, mobile: false };

// rough, metal, normal, weathering, relief (fraction of a tile), edge wear, imperfections, worn colour
const BARE = [0.62, 0.63, 0.65], PALE = [0.5, 0.47, 0.42], RAW = [0.42, 0.28, 0.16];
const SURF = {
  hull: [0.85, 0.25, 1, 0.6, 0.012, 1, 1, BARE], deck: [0.85, 0.3, 1, 0.6, 0.012, 0.8, 1, BARE],
  padded: [1, 0, 1, 0.25, 0.02, 0, 0.3],
  rust: [0.9, 0.35, 1, 0.8, 0.012, 0.8, 0.6, BARE], plate: [0.75, 0.6, 1, 0.6, 0.012, 0.8, 1, BARE], corrugated: [0.8, 0.5, 1.1, 0.7, 0.02, 0.8, 0.7, BARE],
  tiles: [0.5, 0, 0.9, 0.35, 0.01, 0.4, 0.9, PALE], terrazzo: [0.55, 0, 0.6, 0.35, 0.004, 0.4, 0.9, PALE], greytiles: [0.65, 0, 0.9, 0.5, 0.008, 0.5, 0.8, PALE],
  greybrick: [1, 0, 1.1, 0.9, 0.02, 0.7, 0.3, PALE], rooftile: [0.9, 0, 1.1, 0.8, 0.03, 0.5, 0.3, PALE], parquet: [0.65, 0, 0.8, 0.4, 0.005, 0.5, 0.8, RAW],
  sand: [1, 0, 1, 0.4, 0.015, 0, 0], snow: [0.9, 0, 1, 0.2, 0.015, 0, 0], cracked: [1, 0, 1.1, 0.6, 0.025, 0, 0], regolith: [1, 0, 1.1, 0.6, 0.025, 0, 0], mud: [0.65, 0, 1.1, 0.6, 0.025, 0, 0],
  metal: [0.8, 0.6, 0.8, 0.5, 0.004, 1, 1, BARE],
  marble: [0.55, 0, 0.5, 0.3, 0.003, 0.4, 0.8, PALE], wood: [0.75, 0, 0.7, 0.35, 0, 0.7, 0.6, RAW], darkwood: [0.6, 0, 0.7, 0.35, 0, 0.8, 0.6, RAW], floor: [0.7, 0, 0.8, 0.5, 0.006, 0.5, 0.8, RAW],
  planks: [0.95, 0, 1, 0.9, 0.014, 0.7, 0.4, RAW], siding: [0.9, 0, 1, 0.6, 0.012, 0.6, 0.4, RAW], oldsiding: [1, 0, 1, 1, 0.014, 0.6, 0.4, RAW],
  plaster: [1, 0, 0.6, 0.45, 0, 0.5, 0.4, PALE], oldplaster: [1, 0, 1, 1, 0.008, 0.7, 0.4, PALE], smooth: [0.55, 0, 0.25, 0.3, 0, 0.5, 1, PALE], concrete: [1, 0, 1, 0.9, 0.005, 0.8, 0.5, PALE],
  checker: [0.5, 0, 0.6, 0.35, 0.004, 0.4, 0.9, PALE], granite: [0.8, 0, 1, 0.6, 0.006, 0.6, 0.6, PALE], paving: [1, 0, 1, 1, 0.015, 0.6, 0.5, PALE], asphalt: [1, 0, 1, 0.8, 0.006, 0.3, 0.5],
  stone: [1, 0, 1.1, 1, 0.04, 0.7, 0.3, PALE], fieldstone: [1, 0, 1.1, 1, 0.04, 0.7, 0.3, PALE], brick: [1, 0, 1, 1, 0.018, 0.7, 0.3, [0.5, 0.3, 0.22]], blocks: [0.95, 0, 1, 0.7, 0.015, 0.7, 0.3, PALE],
  facade: [1, 0, 1, 0.8, 0.01, 0.6, 0.4, PALE], shingle: [1, 0, 1, 0.9, 0.02, 0.5, 0.3, PALE],
  rock: [1, 0, 1.1, 1, 0.04, 0.5, 0.2, PALE], cragrock: [1, 0, 1.1, 0.7, 0.03, 0.5, 0.2, PALE], bark: [1, 0, 1.2, 0.6, 0.035, 0, 0], pinebark: [1, 0, 1.2, 0.6, 0.035, 0, 0],
  grass: [1, 0, 1, 0.6, 0.02, 0, 0], soil: [1, 0, 1, 0.6, 0.02, 0, 0],
  linen: [1, 0, 1, 0.2, 0, 0, 0.2], velvet: [1, 0, 1, 0.2, 0, 0, 0.2], carpet: [1, 0, 1, 0.4, 0.008, 0, 0.2], leather: [0.7, 0, 1, 0.3, 0.006, 0.6, 0.6, RAW], fur: [1, 0, 1.4, 0.4, 0, 0, 0],
};
const RELIEF = new Set('floor planks oldplaster stone fieldstone brick siding oldsiding shingle needles leaves grass drygrass soil pinebark bark rock cragrock concrete paving facade blocks checker granite marble metal asphalt carpet leather knit hull deck padded rust plate corrugated tiles terrazzo greytiles greybrick rooftile parquet sand snow cracked regolith mud'.split(' '));
const DOUBLE = new Set(['linen', 'velvet', 'fur']);
const SCATTER = { snow: [0.4, 0.5, 0.7], ice: [0.3, 0.55, 0.8], marble: [0.25, 0.2, 0.16], linen: [0.3, 0.3, 0.3], velvet: [0.3, 0.2, 0.2], fur: [0.3, 0.28, 0.25], leather: [0.15, 0.07, 0.04], padded: [0.12, 0.12, 0.12], wax: [0.8, 0.55, 0.25], flesh: [0.8, 0.4, 0.2] };
// Surfaces cut into panels by seams, in metres between seams.
const SEAMS = { smooth: 2.4, concrete: 3.6, metal: 2, marble: 2.4 };
// Surfaces with no strict pattern, whose repeats can be hidden by shifting patches of them about.
const LOOSE = new Set('plaster oldplaster concrete asphalt soil sand snow mud cracked regolith rock cragrock grass drygrass leaves needles carpet linen velvet leather fur bark marble smooth'.split(' '));
export const hasRelief = n => (SURF[n]?.[4] || 0) >= 0.01;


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


export async function loadShared() {
  noiseTexture();
  if (!U.uGrime.value) U.uGrime.value = await tex('tex/grime.webp', { srgb: false });
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = `#include <common>
varying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform sampler2D uGrime; uniform vec3 uSunV; uniform vec3 uSunC;
uniform vec3 uBounce; uniform vec3 uRimW; uniform vec4 uAge;
vec3 gSSS = vec3(0.); float gSelf = 1.;
`;

// Light that enters a surface and leaves it elsewhere: a softened terminator and a glow through thin parts.
export const SCATTER_GLSL = `
void RE_Direct_Scatter(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R) {
  RE_Direct_Physical(L, P, N, V, CN, M, R);
  if (gSSS.r + gSSS.g + gSSS.b > 0.) {
    float nl = dot(N, L.direction);
    float wrapL = saturate((nl + .6) / 1.6) - saturate(nl);
    vec3 H = normalize(L.direction + N * .35);
    float through = pow(saturate(dot(V, -H)), 5.) * .6 + saturate(-nl) * .08;
    R.directDiffuse += L.color * M.diffuseContribution * gSSS * (max(wrapL, 0.) * .9 + through) * RECIPROCAL_PI * 1.6;
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Scatter
`;
export const BOUNCE_GLSL = `{
  vec3 upV = viewMatrix[1].xyz;
  float down = .5 - .5 * dot(geometryNormal, upV);
  irradiance += uBounce * (down * down * 1.6 + .12);
}`;
export const lightsChunk = () => THREE.ShaderChunk.lights_fragment_begin.replaceAll('directLight.color *= gFieldSun;', 'directLight.color *= gFieldSun;\n\t\tdirectLight.color *= gSelf;');

// Patch a standard material with world position, baked occlusion, packed normals, bounce, rim and scattering.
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = texture2D(normalMap, vNormalMapUv).xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (o.brdf || SCATTER_GLSL))
      .replace('#include <lights_fragment_begin>', (o.pre || '') + '\n' + lightsChunk() + '\n' + BOUNCE_GLSL)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + (o.indirect || ''))
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.light || ''}
        { float rimF = pow(1. - saturate(dot(normal, geometryViewDir)), 4.); reflectedLight.indirectDiffuse += uRimW * rimF * (.35 + .65*saturate(dot(normal, uSunV)*.5+.5)) * vAO * mix(.3, 1., gSunVis); }`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const cache = new Map();
// Surfaces described by the areas: tiled ones join the shared set, the rest carry their own maps.
const OWN = {};
for (const [n, s] of Object.entries(SURFACES)) {
  OWN[n] = s;
  if (s.kind !== 'tile') continue;
  ALBEDO[n] = s.albedo || [0.3, 0.3, 0.3];
  SURF[n] = [s.rough ?? 1, s.metal ?? 0, s.normal ?? 1, s.wear ?? 0.6, s.depth ?? 0, s.edge ?? 0.4, s.imp ?? 0.4, s.worn];
  if (s.h !== false) RELIEF.add(n);
  if (s.double) DOUBLE.add(n);
  if (s.sss) SCATTER[n] = s.sss;
  if (s.seam) SEAMS[n] = s.seam;
}
const dirOf = n => (OWN[n]?.dir ? OWN[n].dir : 'tex') + '/' + (OWN[n]?.file || n);
export const texPath = dirOf;
// Surfaces built in code by an area: name -> async () => material.
const CUSTOM = {};
export function defineSurfaces(map) { Object.assign(CUSTOM, map); }
export function defineSurface(n, s) { OWN[n] = s; }
export const surfaceSpec = n => OWN[n];
export const known = n => n in ALBEDO || n in OWN || n in CUSTOM;
export const isTex = n => n in ALBEDO;
export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

// ------------------------------------------------------------------ the full surface
const SURF_HEAD = `
uniform vec4 uS;   // relief depth, weathering, edge wear, imperfections
uniform vec4 uS2;  // seam spacing, metal mask, bevel width, has relief map
uniform vec3 uWorn, uSSS; uniform sampler2D tH;
varying vec4 vEdge;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
`;

function surfMap(pom, loose) {
  const steps = [0, 6, 20, 32][pom];
  return `
  vec2 uv0 = vMapUv, puv = uv0;
  vec3 gN = normalize(vNormal);
  #ifdef DOUBLE_SIDED
  gN *= gl_FrontFacing ? 1. : -1.;
  #endif
  vec3 vp = -vViewPosition, V = normalize(vViewPosition);
  float camD = length(vViewPosition);
  vec3 dpx = dFdx(vp), dpy = dFdy(vp); vec2 dux = dFdx(uv0), duy = dFdy(uv0);
  // metres travelled per unit of u and v
  float det = dux.x*duy.y - duy.x*dux.y; det = abs(det) < 1e-12 ? 1e-12 : det;
  vec3 Tu = (dpx*duy.y - dpy*dux.y)/det, Tv = (dpy*dux.x - dpx*duy.x)/det;
  float lu = max(length(Tu), 1e-4), lv = max(length(Tv), 1e-4);
  vec3 tU = Tu/lu, tV = Tv/lv;
  // how each edge distance changes across the face
  bool curved = vEdge.x > 700.;
  vec4 ex = dFdx(vEdge), ey = dFdy(vEdge);
  vec3 cx = cross(dpy, gN), cy = cross(gN, dpx); float cd = dot(dpx, cx); cd = abs(cd) < 1e-14 ? 1e-14 : cd;
  vec3 eG = vec3(0.); float eD = 500., eW = 500.;
  if (!curved) {
    eW = min(min(vEdge.x + vEdge.y, vEdge.z + vEdge.w), 500.);
    vec4 E4 = vEdge;
    if (E4.x < eD) { eD = E4.x; eG = (cx*ex.x + cy*ey.x)/cd; }
    if (E4.y < eD) { eD = E4.y; eG = (cx*ex.y + cy*ey.y)/cd; }
    if (E4.z < eD) { eD = E4.z; eG = (cx*ex.z + cy*ey.z)/cd; }
    if (E4.w < eD) { eD = E4.w; eG = (cx*ex.w + cy*ey.w)/cd; }
    eG = normalize(eG + 1e-9);
  }
  // on curved surfaces the relief falls away along the view ray
  float curv = ${pom > 1 ? 'clamp(max(dot(dFdx(gN), dpx)/max(dot(dpx,dpx),1e-10), dot(dFdy(gN), dpy)/max(dot(dpy,dpy),1e-10)), 0., 20.)' : '0.'};
  float wpx = max(length(fwidth(vW)), 1e-4);
  vec3 rel = vec3(1., 1., 0.); float hitZ = 0., depthM = 0.;
  vec2 tsz = vec2(textureSize(tH, 0)); float lod = max(0., .5*log2(max(dot(dux,dux), dot(duy,duy))*tsz.x*tsz.x));
  ${steps ? `
  float fadeR = (1. - smoothstep(2.5, 4.5, lod)) * step(1e-5, uS.x);
  if (fadeR > .01) {
    depthM = min(uS.x * lu, .25) * fadeR;
    float ndv = max(dot(gN, V), .12);
    vec3 lat = -(V - gN*dot(gN, V)) / ndv;           // sideways travel per metre of depth
    lat *= min(1., 5. / max(length(lat), 1e-3));
    vec2 duv = vec2(dot(lat, tU)/lu, dot(lat, tV)/lv) * depthM;
    float n = mix(${(steps).toFixed(1)}, ${(Math.max(3, steps / 3)).toFixed(1)}, ndv);
    float dz = 1./n, z = 0., prev = 0., h = 1. - textureLod(tH, uv0, lod).r, ph = h;
    float bend = curved ? curv * .5 * dot(lat, lat) * depthM : 0.;
    bool hit = h <= 0.;
    for (int i = 0; i < ${steps}; i++) {
      if (hit) break;
      prev = z; ph = h; z += dz;
      float zz = z - bend*z*z;
      ${pom > 1 ? 'if (zz < 0.) break;' : ''}
      h = 1. - textureLod(tH, uv0 + duv*z, lod).r;
      hit = h <= zz;
    }
    ${pom > 1 ? 'if (!hit && bend > .5) discard;' : ''}
    ${pom > 1 ? `for (int i = 0; i < 4; i++) { // refine
      float m = .5*(prev+z); float hm = 1. - textureLod(tH, uv0 + duv*m, lod).r;
      if (hm <= m - bend*m*m) { z = m; h = hm; } else { prev = m; ph = hm; }
    }` : ''}
    float a1 = h - (z - bend*z*z), a0 = ph - (prev - bend*prev*prev);
    hitZ = clamp(mix(prev, z, saturate(a0 / max(a0 - a1, 1e-5))), 0., 1.);
    vec3 off = lat * depthM * hitZ;
    ${pom > 1 ? `if (!curved) { // leaving through a side that faces away cuts the silhouette
      vec4 E4 = vEdge;
      for (int i = 0; i < 4; i++) {
        if (E4[i] > 400.) continue;
        vec3 g = normalize((cx*ex[i] + cy*ey[i])/cd + 1e-9);
        float e1 = E4[i] + dot(g, off);
        if (e1 < 0.) {
          if (dot(-g, V) < .05) discard;
          off -= g*e1;
        }
      }
    }` : ''}
    puv = uv0 + vec2(dot(off, tU)/lu, dot(off, tV)/lv);
    ${pom > 2 ? `float ndl = dot(gN, uSunV);
    if (ndl > .05 && hitZ > .05) {
      vec3 sl = (uSunV - gN*ndl)/max(ndl, .2); sl *= min(1., 4./max(length(sl),1e-3));
      vec2 suv = vec2(dot(sl, tU)/lu, dot(sl, tV)/lv) * depthM; float occ = 0.;
      for (int i = 1; i <= 8; i++) { float t = float(i)/8.*hitZ; float hs = 1. - textureLod(tH, puv + suv*t, lod+1.).r; occ = max(occ, ((hitZ - t) - hs) * (1. - float(i)/10.)); }
      gSelf = 1. - saturate(occ*6.)*.75*fadeR;
    }` : ''}
  }` : ''}
  ${loose ? `// two shifted copies of the tile trade places across the surface
  float tk = textureLod(uNoise, uv0*.071 + .37, 0.).r*7.;
  float ti = floor(tk), tf = fract(tk);
  vec2 oA = sin(vec2(3., 7.)*ti), oB = sin(vec2(3., 7.)*(ti+1.));
  vec4 cA = textureGrad(map, puv+oA, dux, duy), cB = textureGrad(map, puv+oB, dux, duy);
  float tw = smoothstep(.25, .75, tf - .1*dot(cA.rgb-cB.rgb, vec3(1.)));
  if (uS2.w > .5) rel = mix(textureGrad(tH, puv+oA, dux, duy).rgb, textureGrad(tH, puv+oB, dux, duy).rgb, tw);
  diffuseColor *= mix(cA, cB, tw);` : `if (uS2.w > .5) rel = textureGrad(tH, puv, dux, duy).rgb;
  diffuseColor *= textureGrad(map, puv, dux, duy);`}
  `;
}

const SURF_COLOR = `
  vec3 wN = inverseTransformDirection(gN, viewMatrix);
  vec3 an = abs(wN);
  vec2 wq = an.y > max(an.x, an.z) ? vW.xz : an.x > an.z ? vW.zy : vW.xy;
  float vert = 1. - smoothstep(.5, .8, an.y);
  vec3 g1 = texture2D(uGrime, wq*.37 + .13).rgb, g2 = texture2D(uGrime, wq*1.31).rgb;
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, wq*.21).g, w3 = texture2D(uNoise, wq*2.3).b;
  float age = uS.y * (.4 + uAge.x*1.2);
  // panel seams on broad, plain surfaces
  float seam = 0.; vec2 seamG = vec2(0.);
  if (uS2.x > 0. && !curved && eW > uS2.x * .8) {
    vec2 cell = vec2(uS2.x, uS2.x*.75), sp = wq/cell; sp.x += mod(floor(sp.y), 2.)*.5;
    vec2 f = (fract(sp)-.5)*cell, dd = cell*.5 - abs(f); float px = wpx;
    float d = min(dd.x, dd.y), wdt = .0018;
    seam = (1.-smoothstep(wdt, wdt+px*1.2+.002, d)) * (1.-smoothstep(.015,.06,px)) * .7;
    seamG = (dd.x < dd.y ? vec2(sign(f.x),0.) : vec2(0.,sign(f.y))) * (1.-smoothstep(0., .02+px, d)) * (1.-smoothstep(.02,.08,px));
    diffuseColor.rgb *= (.975 + .05*h21(floor(sp))) * (1. - seam*.35);
  }
  // weathering: broad staining, streaks down walls, dirt in hollows and along the floor
  float low = (1.-smoothstep(0., .9 + w2*.6, vW.y - uAge.z)) * uAge.w;
  float hollow = saturate((1.-rel.g)*1.6 + (1.-vAO)*1.2 + seam*.5);
  // rain runs down from the top of a wall; hands and feet soil what they reach
  float under = curved ? 0. : (1.-smoothstep(0., 1.2 + w2, min(vEdge.w, 50.))) * vert;
  float reach = (1.-smoothstep(.1, .5, abs(vW.y - uAge.z - 1.1))) * vert * uAge.w;
  float grime = saturate((g1.b*vert*(.25 + .6*under) + low*.55*vert + hollow*.45 + reach*g1.r*.25 + smoothstep(.6,.85,w1)*.25) * age);
  diffuseColor.rgb *= mix(1., (.88 + .24*w1) * (.94 + .12*w2), min(age, 1.));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.58,.54,.5), grime*.65);
  float moss = uAge.y * saturate(smoothstep(.45,.7, w1*.6 + w2*.5 + hollow*.4 + max(wN.y,0.)*.15 + low*.3) * uS.y) ;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07,.1,.025)*(.6+.8*w3), moss*.8);
  // edge wear: paint and polish rubbed off exposed corners
  float ew = min(.008 + .022*w3 + .012*w2, eW*.18);
  float worn = (1.-smoothstep(ew*.3, ew, eD + (g2.g-.2)*.006)) * uS.z * smoothstep(.35,.7, w3*.6+w2*.6);
  worn = saturate(worn*1.2) * (1.-smoothstep(12., 30., camD));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.5, uWorn, .6)*(.8+.4*w3), worn*.6);
  // imperfections
  float smudge = g1.r*uS.w, scratch = g2.g*uS.w*(1.-smoothstep(6.,16.,camD));
  diffuseColor.rgb *= 1. + scratch*.12 - smudge*.05;
  diffuseColor.rgb *= 1. - uWet*.35;
`;
const SURF_ROUGH = `
  #ifdef USE_NORMALMAP
  #ifdef LOOSE
  nT = mix(textureGrad(normalMap, puv+oA, dux, duy).xyz, textureGrad(normalMap, puv+oB, dux, duy).xyz, tw);
  #else
  nT = textureGrad(normalMap, puv, dux, duy).xyz;
  #endif
  roughnessFactor = roughness * nT.b;
  #endif
  roughnessFactor += (smudge-.3)*.2*uS.w + scratch*.1 + grime*.2 + moss*.3 - worn*.15 - reach*.08*uS.w;`;
const SURF_METAL = `metalnessFactor = mix(metalnessFactor, 1., max(rel.b*uS2.y, worn*step(.1, metalnessFactor))); metalnessFactor *= 1.-grime*.6;`;
const SURF_NORMAL = `
  #ifdef USE_NORMALMAP
  vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
  normal = normalize(tbn * mapN);
  #endif
  if (uS2.x > 0. && dot(seamG, seamG) > 0.) {
    vec3 sw = an.y > max(an.x, an.z) ? vec3(seamG.x,0.,seamG.y) : an.x > an.z ? vec3(0.,seamG.y,seamG.x) : vec3(seamG,0.);
    normal = normalize(normal + mat3(viewMatrix)*sw*.35);
  }
  normal = normalize(normal + (tU*scratch - tV*scratch*.7)*.08);
  // a narrow rounding along every hard edge
  float bev = 1. - smoothstep(0., min(max(uS2.z, wpx*1.5), eW*.3), eD);
  if (bev > 0.) normal = normalize(mix(normal, normalize(gN - eG), bev*.85));
  // where normals vary within a pixel, widen the highlight so that it does not sparkle
  { vec3 dnx = dFdx(normal), dny = dFdy(normal); float vr = min(.25*(dot(dnx,dnx)+dot(dny,dny)), .18); roughnessFactor = sqrt(saturate(roughnessFactor*roughnessFactor + vr)); }`;
const SURF_LIGHT = `
  float cav = mix(1., rel.g, .8) * (1.-seam*.5);
  reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= cav; reflectedLight.directDiffuse *= mix(1., cav, .4);`;

function surface(mat, name, o) {
  const pom = o.h && o.depth > 0 ? settings.pom : 0;
  const v3 = a => ({ value: new THREE.Vector3(...a) });
  const loose = settings.detail && LOOSE.has(name) && mat.map !== white;
  return patch(mat, `surf${pom}${o.h ? 'h' : ''}${loose ? 'l' : ''}`, {
    uniforms: { uS: { value: new THREE.Vector4(o.depth, o.wear, o.edge, o.imp) }, uS2: { value: new THREE.Vector4(o.seam || 0, o.metal ? 1 : 0, 0.012, o.h ? 1 : 0) },
      uWorn: v3(o.worn || PALE), uSSS: v3(SCATTER[name] || [0, 0, 0]), tH: { value: o.h || U.uNoise.value } },
    vhead: '\nattribute vec4 edge; varying vec4 vEdge;', vbegin: 'vEdge = edge;',
    fhead: (loose ? '#define LOOSE\n' : '') + SURF_HEAD, map: surfMap(pom, loose), color: SURF_COLOR, rough: SURF_ROUGH, metal: SURF_METAL, normal: SURF_NORMAL, light: SURF_LIGHT, pre: 'gSSS = uSSS;',
  });
}

function unlit(key, frag, uniforms, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vQ;').replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp4 = vec4(transformed,1.);
#ifdef USE_INSTANCING
wp4 = instanceMatrix*wp4;
#endif
vW = (modelMatrix*wp4).xyz; vQ = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uLamp, uTime, uRain; uniform vec3 uPane; uniform sampler2D uNoise; varying vec3 vW; varying vec2 vQ;').replace('#include <color_fragment>', frag);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

let white;
const blank = () => { if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; } return white; };
const plain = (name, o) => surface(new THREE.MeshStandardMaterial({ vertexColors: true, map: blank(), roughness: o.rough, metalness: o.metal || 0, color: o.color ?? 0xffffff }), name, { depth: 0, wear: 0.4, edge: 0.6, imp: 0.8, ...o });

export function material(name) {
  if (!cache.has(name)) cache.set(name, make(name).then(m => { m.name = name; return m; }).catch(e => { cache.delete(name); throw e; }));
  return cache.get(name);
}

async function make(name) {
  const base = { vertexColors: true };
  await loadShared();
  if (CUSTOM[name]) { const m = await CUSTOM[name](name); m.userData.spec ||= OWN[name] || {}; return m; }
  if (OWN[name] && OWN[name].kind !== 'tile' && OWN[name].kind !== 'custom') return baked(name, OWN[name]);
  if (OWN[name]?.kind === 'custom') throw new Error(`surface ${name} has no builder`);
  if (isTex(name)) {
    const [r, m, n, wear = 1, depth = 0, edge = 0.4, imp = 0.3, worn] = SURF[name] || [1, 0, 1, 1], f = dirOf(name);
    const [map, nmap, h] = await Promise.all([tex(`${f}.webp`), settings.detail ? tex(`${f}_n.webp`, { srgb: false }) : null,
      settings.detail && RELIEF.has(name) ? tex(`${f}_h.webp`, { srgb: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? r : Math.min(1, 0.35 + r * 0.6), metalness: m, normalScale: new THREE.Vector2(n, n), side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide });
    mat.color.setScalar(OWN[name]?.gain ?? gainFor(name));
    return surface(mat, name, { h, depth: DOUBLE.has(name) ? 0 : depth, wear, edge, imp, worn, metal: m > 0, seam: SEAMS[name] });
  }
  if (name.startsWith('scan')) { // scanned objects sharing an atlas
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: false }), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false, repeat: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.color.setScalar(1.15);
    return patch(mat, 'scan', { color: 'diffuseColor.rgb *= 1. - uWet*.35;' });
  }
  switch (name) {
    case 'glow': return unlit('glow', 'diffuseColor.rgb *= vColor.rgb * 3. * uGlow;');
    case 'lamp': return unlit('lamp', 'diffuseColor.rgb *= vColor.rgb * (.3 + 1.5*uLamp) * (.9 + .1*sin((vW.x+vW.z)*400.));');
    case 'pane': return unlit('pane', `{ vec2 q = vQ; vec2 w = vec2(vW.x+vW.z, vW.y);
      float n = texture2D(uNoise, w*.35).r, n2 = texture2D(uNoise, w*1.7).g, n3 = texture2D(uNoise, vec2(w.x*.9, 3.1)).b;
      float hills = (1.-smoothstep(-.02,.02,q.y - (.3 + (n3-.5)*.5)));
      float trees = smoothstep(.52, .6, n*.7 + n2*.35 + (.55-q.y)*.6);
      float cl = texture2D(uNoise, vec2(w.x*.2 + uTime*(.01+uRain*.08), w.y*.5)).g;
      vec3 c = uPane * mix(1.25 - q.y*.5, .55, hills) * (.8+.4*cl);
      c = mix(c, uPane*.16*(.7+.6*n2), trees);
      if (uRain > 0.) { // rain running down the glass
        vec2 g = vec2(w.x*40., w.y*3.); float col = floor(g.x); float h = fract(sin(col*91.7)*4375.5);
        float run = fract(g.y*.5 + uTime*(.6+h) + h*7.); float drop = (1.-smoothstep(0.,.08,abs(fract(g.x)-.5)*.3)) * smoothstep(.0, .05, run) * (1.-smoothstep(.05,.4,run)) * step(.5, h);
        c += uPane*drop*.8 + uPane*.1*step(.93, fract(sin(dot(floor(w*60.), vec2(12.9,78.2)))*43758.5));
      }
      diffuseColor.rgb = c; }`);
    case 'glass': return plain('glass', { rough: 0.08, metal: 0.8, wear: 0.1, edge: 0, imp: 1 });
    case 'chrome': return plain('chrome', { rough: 0.16, metal: 1, wear: 0.15, edge: 0.3, imp: 0.5, worn: [0.8, 0.8, 0.82] });
    case 'ice': return plain('ice', { rough: 0.12, wear: 0.1, edge: 0, imp: 1.2 });
    case 'clear': { // see-through glass: reflections strengthen toward grazing angles
      const mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide });
      return patch(mat, 'clear', { rough: 'roughnessFactor += texture2D(uGrime, vW.xy*1.3+vW.z).r*.12;',
        out: `{ float f = pow(1.-saturate(abs(dot(normal, normalize(vViewPosition)))), 4.); diffuseColor.a = clamp(.1 + f*.7 + dot(reflectedLight.directSpecular, vec3(.3))*.5, 0., .9); outgoingLight = outgoingLight*.6 + diffuseColor.rgb*.08; }` });
    }
    case 'petal': // thin leaves, lit through from behind
      return patch(new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide, roughness: 0.55 }), 'petal', { fhead: 'uniform vec3 uLeafTint;', color: 'diffuseColor.rgb *= uLeafTint;', pre: 'gSSS = vec3(.8, 1., .5);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 2.); reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (.04 + .22*back) * vAO * gSunVis; }` });
    case 'mirror': return plain('mirror', { rough: 0.05, metal: 1, wear: 0.1, edge: 0, imp: 0.6 });
    case 'shell': return plain('shell', { rough: 0.42, metal: 0.05, wear: 0.25, edge: 0.5, imp: 0.8, seam: 2.6, worn: [0.6, 0.6, 0.62] });
    case 'gloss': return plain('gloss', { rough: 0.32, metal: 0.05, wear: 0.3, edge: 0.5, imp: 0.9, worn: [0.55, 0.55, 0.55] });
    case 'steel': return plain('steel', { rough: 0.34, metal: 1, wear: 0.4, edge: 0.8, imp: 1.2, worn: [0.8, 0.8, 0.82] });
    case 'flesh': return plain('flesh', { rough: 0.45, wear: 0.2, edge: 0, imp: 0.3 });
    case 'wax': return plain('wax', { rough: 0.4, wear: 0, edge: 0, imp: 0.2 });
    case 'globe': { const map = await tex('tex/earth.webp', { clampV: true }); return patch(new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.4 }), 'globe', { color: 'diffuseColor.rgb = mix(diffuseColor.rgb*2.2, vec3(.6,.5,.35), .25);' }); }
    case 'quilt': case 'wallpaper': case 'curtain': case 'rug': {
      const map = await tex(`tex/${name}.webp`, { repeat: name !== 'rug' });
      const o = { ...base, map, roughness: 0.92 };
      if (name === 'curtain') o.side = THREE.DoubleSide;
      if (name === 'rug') Object.assign(o, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      return patch(new THREE.MeshStandardMaterial(o), 'flat' + name, name === 'curtain' ? { pre: 'gSSS = vec3(.4);' } : {});
    }
    case 'screen': {
      const map = await tex('tex/screen.webp', { repeat: false });
      return unlit('screen', '{ float scan = .9 + .1*sin(vQ.y*600. + uTime*4.); diffuseColor.rgb *= vColor.rgb * 1.5 * scan * (.95 + .05*sin(uTime*13.)); }', {}, { map });
    }
    case 'panel': case 'windows': {
      const [map, em] = await Promise.all([tex(`tex/${name}.webp`), tex(`tex/${name}_e.webp`)]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: name === 'panel' ? 2.2 : 1.2, roughness: 0.55, metalness: 0.2 });
      return patch(mat, name, name === 'panel' ? { light: 'totalEmissiveRadiance *= .55 + .6*step(.45, texture2D(uNoise, floor(vW.xy*6.)*.013 + floor(uTime*3.)*.071).r);' } : { uniforms: {}, light: 'totalEmissiveRadiance *= uGlow;' , fhead: 'uniform float uGlow;' });
    }
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 });
      mat.shadowSide = THREE.DoubleSide; mat.color.setScalar(1.25); mat.defines.SUN_THROUGH = '.7';
      return patch(mat, 'leaf', {
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.1, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        map: `{ vec4 tx = texture2D(map, vMapUv);
          vec2 dx = dFdx(vMapUv*2048.), dy = dFdy(vMapUv*2048.); float lod = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))));
          tx.a *= 1. + lod*.22; // keep distant crowns full
          diffuseColor *= tx; }`,
        color: 'diffuseColor.rgb *= uLeafTint * (.85 + .3*texture2D(uNoise, vW.xz*.05+vW.y*.03).r);',
        normal: 'normal = normalize(vNormal);',
        pre: 'gSSS = vec3(.9, 1., .5);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          float wrapL = saturate(dot(normal, uSunV)*.5+.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * (back*.16 + .04*wrapL) * gSunVis; }`,
      });
    }
    case 'cloth2': {
      const map = await tex('tex/linen.webp');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth2', {
        vbegin: 'transformed += normal * sin(uTime*1.7 + position.x*3. + position.y*2. + position.z*2.) * .025;', pre: 'gSSS = vec3(.5);' });
    }
    default: return plain('plain', { rough: 0.7, wear: 0.6, edge: 0.5, imp: 0.5 });
  }
}

// A surface with maps of its own, usually baked from a detailed model.
// s: { map, nrm (normal x, y, roughness), orm (occlusion, roughness, metal), emit, emitK, emitC, color, rough, metal,
//      normal, alpha, opacity, double, repeat, sss, coat, coatRough, sheen, unlit, glow, lamp, shadow, wear, env }
async function baked(name, s) {
  const det = settings.detail, o = { repeat: !!s.repeat }, d = { ...o, srgb: false };
  const [map, nrm, orm, emit] = await Promise.all([s.map && tex(s.map, o), det && s.nrm ? tex(s.nrm, d) : null, det && s.orm ? tex(s.orm, d) : null, s.emit ? tex(s.emit, o) : null]);
  const col = Array.isArray(s.color) ? new THREE.Color(...s.color) : new THREE.Color(s.color ?? 0xffffff);
  const side = s.double ? THREE.DoubleSide : THREE.FrontSide, common = { vertexColors: true, map: map || null, side, color: col };
  if (s.alpha) common.alphaTest = s.alpha;
  if (s.opacity !== undefined) Object.assign(common, { transparent: true, opacity: s.opacity, depthWrite: false });
  if (s.unlit) {
    const m = unlit('bakedU' + (s.lamp ? 'l' : ''), `diffuseColor.rgb *= vColor.rgb * uK * ${s.lamp ? '(.15 + 1.2*uLamp)' : 'uGlow'};`, { uK: { value: s.unlit === true ? 1 : s.unlit } }, common);
    const f = m.onBeforeCompile; m.onBeforeCompile = sh => { f(sh); sh.fragmentShader = 'uniform float uK;\n' + sh.fragmentShader; };
    m.userData.spec = s; return m;
  }
  const P = { ...common, normalMap: nrm || null, roughness: s.rough ?? (nrm || orm ? 1 : 0.6), metalness: s.metal ?? (orm ? 1 : 0) };
  if (nrm) P.normalScale = new THREE.Vector2(s.normal ?? 1, s.normal ?? 1);
  if (emit || s.emitC) Object.assign(P, { emissiveMap: emit || null, emissive: new THREE.Color(...(Array.isArray(s.emitC) ? s.emitC : [1, 1, 1])), emissiveIntensity: s.emitK ?? 1 });
  if (s.env !== undefined) P.envMapIntensity = s.env;
  let mat;
  if (det && (s.coat || s.sheen)) { mat = new THREE.MeshPhysicalMaterial(P); if (s.coat) { mat.clearcoat = s.coat; mat.clearcoatRoughness = s.coatRough ?? 0.1; } if (s.sheen) { mat.sheen = s.sheen; mat.sheenRoughness = 0.5; mat.sheenColor.set(0.5, 0.5, 0.5); } }
  else mat = new THREE.MeshStandardMaterial(P);
  if (s.alpha) mat.shadowSide = THREE.DoubleSide;
  if (s.leaf) mat.defines.SUN_THROUGH = '.7';
  const key = `baked${orm ? 'o' : ''}${s.sss ? 's' : ''}${s.lamp ? 'l' : ''}${s.leaf ? 'f' : ''}${s.wear ? 'w' : ''}`;
  patch(mat, key, {
    uniforms: { tOrm: { value: orm || U.uNoise.value }, uSSS: { value: new THREE.Vector3(...(s.sss || [0, 0, 0])) }, uWear: { value: s.wear || 0 } },
    vhead: '\nvarying vec2 vB;', vbegin: 'vB = uv;' + (s.leaf ? `{ vec3 ip = vec3(0.);
      #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
      #endif
      float ph = ip.x*.3 + ip.z*.2 + position.x*.7; float k = uWind * clamp(position.y*.1, 0., 1.2);
      transformed.x += sin(uTime*1.3+ph)*.1*k + sin(uTime*4.1+ph*3.+position.z)*.02*k; transformed.z += cos(uTime*1.1+ph)*.07*k; }` : ''),
    fhead: 'uniform sampler2D tOrm; uniform vec3 uSSS, uLeafTint; uniform float uGlow, uLamp, uWear; varying vec2 vB;',
    map: s.leaf && map ? `{ vec4 tx = texture2D(map, vMapUv); vec2 sz = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv*sz), dy = dFdy(vMapUv*sz);
      tx.a *= 1. + max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))))*.2; diffuseColor *= tx; }` : undefined,
    color: `vec3 orm = ${orm ? 'texture2D(tOrm, vB).rgb' : 'vec3(1.)'}; diffuseColor.rgb *= 1. - uWet*.3;${s.leaf ? ' diffuseColor.rgb *= uLeafTint;' : ''}${s.wear ? ' float bw = texture2D(uNoise, vW.xz*.21+vW.y*.17).g; diffuseColor.rgb *= mix(1., .8+.4*bw, uWear);' : ''}`,
    rough: orm ? 'roughnessFactor = roughness * orm.g;' : '',
    metal: orm ? 'metalnessFactor *= orm.b;' : '',
    normal: s.leaf && !nrm ? 'normal = normalize(vNormal);' : undefined,
    pre: s.sss ? 'gSSS = uSSS;' : s.leaf ? 'gSSS = vec3(.9, 1., .5);' : '',
    light: `reflectedLight.indirectDiffuse *= orm.r; reflectedLight.indirectSpecular *= orm.r; reflectedLight.directDiffuse *= mix(1., orm.r, .3);
      totalEmissiveRadiance *= ${s.lamp ? 'uLamp' : 'uGlow'};${s.leaf ? '{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.); reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * (back*.16 + .04*saturate(dot(normal, uSunV)*.5+.5)) * gSunVis; }' : ''}`,
  });
  mat.userData.spec = s;
  return mat;
}
export { surface, plain, unlit, baked };
