// Shared physically based materials. Every surface goes through `patch`, which adds
// baked bounce light, weathering, settled snow, wetness, scattering, rim light and height fog.
import { THREE, tex } from './assets.js';
import { TEX } from '../texmeta.js';
import { RELIEF } from '../reliefmeta.js';
import { finishOf, painted, marches } from './finish.js';
import { RELIEF_HEAD, EDGES, SEAMS, marcher, cornerMarcher } from './relief.js';

export const G = {
  uTime: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uGlow: { value: 3 }, uLit: { value: 1.5 }, uWin: { value: new THREE.Color(1, 1, 1) },
  uNoise: { value: null }, uDetail: { value: null }, uBake: { value: 1 }, uFogH: { value: new THREE.Vector3(0, 0, 0) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) }, uSight: { value: 0 }, uWind: { value: 1 },
  // walls taken away so the camera can stand outside a room: n, s, e, w and the ceiling
  uCut: { value: new THREE.Vector4() }, uCutC: { value: 0 },
  // contact shade on the floor of a room or the ground outside
  uOcc: { value: null }, uOccBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uOccK: { value: 0 }, uOccY: { value: new THREE.Vector2(0, 0) },
  uRefl: { value: 0 }, uShade: { value: 1.2 }, uHero: { value: new THREE.Vector3(0, -99, 0) },
  // relief: the light that casts its shadows (w = 1 for a lamp at xyz), and overall strength
  uKey: { value: new THREE.Vector4(0, 1, 0, 0) }, uKeyOn: { value: 0 }, uLeak: { value: 1 }, uPomK: { value: 1 }, uZero: { value: 0 },
  uWear: { value: null }, uDetailN: { value: null },
  // age of the place, sunlight thrown back up off the ground, and the light that rims figures
  uAge: { value: 0.5 }, uBounce: { value: new THREE.Color(0, 0, 0) }, uRimC: { value: new THREE.Color(0, 0, 0) }, uKeyC: { value: new THREE.Color(0, 0, 0) },
};
export let tier = { detail: 2 };
const mats = new Map();
export function setTier(t) { tier = t; mats.clear(); if (G.uDetail.value && t.detail > built) pendingTex.push(initShared().catch(() => {})); }
let built = -1;

const lin = c => Math.pow(c, 2.2);
const DETAIL = ['wood', 'cloth', 'rust', 'plasterworn', 'brick', 'grass', 'noise', 'roof', 'sandstone', 'rubble', 'bark', 'plankwall'];
// Per detail layer: repeats per metre, strength of the colour, depth of relief in metres, strength of the normals.
const LAYERS = [[0.9, 0.6, 0.002, 0.5], [2.2, 0.35, 0.002, 0.6], [0.8, 0.22, 0.003, 0.35], [0.35, 0.9, 0.008, 0.7], [0.45, 0.9, 0.025, 1], [0.7, 0.8, 0.03, 0.8],
  [0.5, 0.9, 0, 0], [0.33, 0.9, 0.07, 1], [0.25, 0.9, 0.035, 1], [0.3, 0.9, 0.1, 1], [0.7, 0.9, 0.025, 1.1], [0.5, 0.9, 0.016, 1]];

function pixels(x, im, N) { x.clearRect(0, 0, N, N); x.drawImage(im, 0, 0, N, N); return x.getImageData(0, 0, N, N).data; }

export async function initShared() {
  [G.uNoise.value, G.uWear.value] = await Promise.all([tex('noise', { srgb: false }), tex('wear', { srgb: false }).catch(() => tex('noise', { srgb: false }))]);
  G.uOcc.value = G.uOcc.value || placeholder;
  const N = tier.detail ? 512 : 128, M = tier.detail > 1 ? 512 : 256, rich = tier.detail > 0; built = tier.detail;
  const data = new Uint8Array(N * N * 4 * DETAIL.length), nd = new Uint8Array(M * M * 4 * DETAIL.length);
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
  const load = (p, d) => (rich && d !== 'noise' ? tex(p + d, { srgb: false }).catch(() => null) : null);
  const [ims, hs, ns] = await Promise.all([Promise.all(DETAIL.map(d => tex(d === 'noise' ? 'noise' : 't_' + d))), Promise.all(DETAIL.map(d => load('h_', d))), Promise.all(DETAIL.map(d => load('n_', d)))]);
  ims.forEach((t, i) => {
    const px = pixels(x, t.image, N);
    let m = 0; for (let j = 0; j < px.length; j += 4) m += px[j] * .3 + px[j + 1] * .59 + px[j + 2] * .11; m /= N * N;
    for (let j = 0; j < px.length; j += 4) for (let k = 0; k < 3; k++) px[j + k] = Math.min(255, px[j + k] / m * 110);
    if (hs[i]) { const h = pixels(x, hs[i].image, N); for (let j = 0; j < px.length; j += 4) px[j + 3] = h[j]; }
    data.set(px, i * N * N * 4);
  });
  c.width = c.height = M;
  ns.forEach((t, i) => {
    const o = i * M * M * 4;
    if (!t) { for (let j = 0; j < M * M * 4; j += 4) { nd[o + j] = nd[o + j + 1] = 128; nd[o + j + 2] = 128; nd[o + j + 3] = 255; } return; }
    const px = pixels(x, t.image, M); let m = 0; for (let j = 0; j < px.length; j += 4) m += px[j + 2]; m /= M * M;
    for (let j = 0; j < px.length; j += 4) px[j + 2] = Math.max(0, Math.min(255, 128 + (px[j + 2] - m) * 1.5));
    nd.set(px, o);
  });
  const arr = (d, S) => {
    const a = new THREE.DataArrayTexture(d, S, S, DETAIL.length);
    a.wrapS = a.wrapT = THREE.RepeatWrapping; a.generateMipmaps = true; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter;
    a.anisotropy = 4; a.needsUpdate = true; return a;
  };
  G.uDetail.value?.dispose(); G.uDetailN.value?.dispose();
  G.uDetail.value = arr(data, N); G.uDetailN.value = arr(nd, M);
}

const COMMON = `
uniform float uTime, uSnow, uWet, uGlow, uLit, uBake, uSight, uWind, uCutC, uOccK, uRefl, uShade, uAge, uKeyOn, uLeak;
uniform vec3 uWin, uFogH, uSunDir, uSunCol, uHero, uBounce, uRimC, uKeyC; uniform vec4 uCut, uOccBox; uniform vec2 uOccY;
uniform sampler2D uNoise, uOcc, uWear;
varying vec3 vWPos; varying vec3 vWNrm;
`;
const FOG = `
#ifdef USE_FOG
  vec3 fv = vWPos - cameraPosition; float fd = length(fv); fv /= max(fd, 1e-3);
  float fogF = 1.0 - exp(-fogDensity * fogDensity * fd * fd);
  if (uFogH.y > 0.0) {
    float h0 = cameraPosition.y - uFogH.x, k = uFogH.z;
    float fh = uFogH.y * exp(-max(h0, 0.0) * k) * (abs(fv.y) > 1e-3 ? (1.0 - exp(-fd * fv.y * k)) / (fv.y * k) : fd);
    fogF = 1.0 - (1.0 - fogF) * exp(-max(fh, 0.0));
  }
  vec3 fc = fogColor + uSunCol * pow(max(dot(fv, uSunDir), 0.0), 8.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, clamp(fogF, 0.0, 1.0));
#endif`;

// Direct light, with the relief's own shadows on the key light and light carried beneath the surface.
const DIRECT = THREE.ShaderChunk.lights_fragment_begin
  .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); gIsKey = uKey.w > 0.5 ? 1.0 : 0.0; gRaw = directLight.color;')
  .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); gIsKey = uKey.w > 0.5 ? 0.0 : 1.0; gRaw = directLight.color;')
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); gIsKey = 0.0; gRaw = directLight.color;');
const SCATTER = `
void RE_Direct_S5(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  IncidentLight L = directLight;
  L.color *= mix(1.0, gKeyVis, gIsKey);
  RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #ifdef S5_SSS
  if (gSss > 0.0) {
    float nl = dot(geometryNormal, L.direction);
    // each colour wraps a different way past the terminator
    vec3 w = gSssC * 0.6 * gSss;
    vec3 wrapped = max((vec3(nl) + w) / ((1.0 + w) * (1.0 + w)), 0.0);
    vec3 extra = max(wrapped - vec3(max(nl, 0.0)), 0.0);
    // shadow maps swallow the terminator, so lend it some of the open light
    vec3 lit = mix(L.color, gRaw, 0.2 * uLeak * gSss * (1.0 - smoothstep(0.0, 0.5, nl)));
    reflectedLight.directDiffuse += extra * lit * material.diffuseColor * RECIPROCAL_PI * 1.3;
    vec3 through = normalize(L.direction + geometryNormal * 0.4);
    float back = pow(max(dot(geometryViewDir, -through), 0.0), 6.0) * gThin;
    reflectedLight.directDiffuse += back * gSssC * mix(L.color, gRaw, 0.2 * uLeak) * material.diffuseColor * RECIPROCAL_PI * gSss;
  }
  #endif
  #ifdef S5_SHEEN
  if (gSheen > 0.0) { float nl = max(dot(geometryNormal, L.direction), 0.0); float f = pow(1.0 - max(dot(geometryNormal, geometryViewDir), 0.0), 4.0);
    reflectedLight.directDiffuse += L.color * f * (nl * 0.7 + 0.3 * max(dot(geometryNormal, L.direction) + 0.5, 0.0)) * gSheen * (material.diffuseColor * 0.6 + 0.03) * RECIPROCAL_PI; }
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_S5
`;
// A rim of light that lifts figures off the background, strongest on the side the key light comes from.
const RIM = `{
  vec3 rv = normalize(vViewPosition), rn = normalize(mix(nonPerturbedNormal, normal, 0.35));
  float rf = smoothstep(0.45, 1.0, 1.0 - max(dot(rn, rv), 0.0)); rf *= rf;
  vec3 rw = inverseTransformDirection(rn, viewMatrix);
  float up = smoothstep(-0.2, 0.5, rw.y);
  vec3 kd = uKey.w > 0.5 ? normalize(uKey.xyz - vWPos) : uKey.xyz;
  float side = 0.35 + 0.65 * smoothstep(-0.3, 0.6, dot(rw, kd));
  vec3 src = uRimC * uKeyOn + (uFillC + uFillB * 0.5) * 0.22;
  reflectedLight.directDiffuse += src * rf * up * side * (0.3 + mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.5) * 1.3) * gRimK * uBake;
}`;

/**
 * o: { key, bake, vhead, vmain, fhead, albedo, rough, normal, emit, weather, uniforms, relief, sss, sheen, rim, occ, post }
 */
export function patch(mat, o) {
  const rich = tier.detail > 0, dir = o.bake && rich, occ = o.bake || (o.occ && rich);
  if (tier.detail < 2) o = { ...o, sheen: false };
  const direct = o.sss || o.sheen || o.keyShadow;
  const head = `#define S5_ON\n${o.sss ? '#define S5_SSS\n' : ''}${o.sheen ? '#define S5_SHEEN\n' : ''}`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, o.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON}${o.bake ? 'attribute vec3 bake; attribute float cut; varying vec3 vBake;' : ''}${dir ? 'attribute vec3 bdir; varying vec3 vBDir;' : ''}\n${o.vhead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vbegin || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
        #endif
        vWPos = (modelMatrix * wp).xyz; vWNrm = normalize(mat3(modelMatrix) * wn); }
        ${o.bake ? 'vBake = bake;' : ''} ${dir ? 'vBDir = bdir;' : ''}
        ${o.vmain || ''}
        ${o.bake ? `if (cut > 0.5) { float c = cut < 1.5 ? uCut.x : cut < 2.5 ? uCut.y : cut < 3.5 ? uCut.z : cut < 4.5 ? uCut.w : uCutC; if (c > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${head}${COMMON}\nfloat gPud = 0.0; float gRefl = 0.0; float gRough = -1.0; float gMetal = -1.0; float gAO = 1.0; vec3 gEmit = vec3(0.0);
        float gIsKey = 0.0; vec3 gRaw = vec3(0.0); float gKeyVis = 1.0, gDirVis = 1.0, gSss = 0.0, gThin = 0.0, gSheen = 0.0, gRimK = 1.0; vec3 gSssC = vec3(1.0, 0.35, 0.2);
        ${o.bake ? 'varying vec3 vBake;' : ''}${dir ? 'varying vec3 vBDir;' : ''}\n${RELIEF_HEAD}\n${o.fhead || ''}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${direct ? SCATTER : ''}`)
      .replace('#include <lights_fragment_begin>', direct ? DIRECT : '#include <lights_fragment_begin>')
      .replace('#include <map_fragment>', o.map ?? '#include <map_fragment>')
      .replace('#include <color_fragment>', `${o.color ?? '#include <color_fragment>'}\n${o.albedo || ''}
        ${o.weather ? `
        if (uSnow > 0.0) { float sn = texture2D(uNoise, vWPos.xz * 0.21).r; float s = smoothstep(0.55, 0.8, vWNrm.y + (sn - 0.5) * 0.5 + (gCav - 1.0) * -0.4) * uSnow;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), s); gRough = mix(gRough < 0.0 ? roughness : gRough, 0.75, s); gMetal = mix(max(gMetal, 0.0), 0.0, s); }
        if (uWet > 0.0) { float wn = texture2D(uNoise, vWPos.xz * 0.07).g; float up = smoothstep(0.7, 0.95, vWNrm.y);
          float pud = smoothstep(0.52, 0.6, wn + (1.0 - gCav) * 0.2) * up * uWet; float w = uWet * (0.5 + 0.5 * up);
          diffuseColor.rgb *= mix(1.0, 0.55, w); gRough = mix(mix(gRough < 0.0 ? roughness : gRough, 0.35, w), 0.04, pud); gPud = pud; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nif (gRough >= 0.0) roughnessFactor = gRough;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nif (gMetal >= 0.0) metalnessFactor = gMetal;`)
      .replace('#include <normal_fragment_maps>', `${o.normal ?? '#include <normal_fragment_maps>'}\n${o.relief ? 'normal = normalize(normal + mat3(viewMatrix) * gTilt);' : ''}\n${o.weather ? 'normal = normalize(mix(normal, nonPerturbedNormal, gPud));' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmit;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        ${dir ? `{ // baked light keeps its main direction, so that relief shows indoors
          vec3 bw = inverseTransformDirection(normal, viewMatrix), bg = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
          float rel = clamp(1.0 + 2.0 * (dot(bw, vBDir) - dot(bg, vBDir)), 0.35, 1.9);
          irradiance += vBake * uBake * rel * gDirVis; }` : o.bake ? 'irradiance += vBake * uBake;' : ''}
        ${o.bake ? '' : '{ vec3 gw = inverseTransformDirection(normal, viewMatrix); irradiance += uBounce * (0.5 - 0.5 * gw.y) * uBake; }'}
        ${o.light || ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        ${occ ? `if (uOccK > 0.0) { vec2 ou = (vWPos.xz - uOccBox.xy) * uOccBox.zw; vec4 oc = texture2D(uOcc, ou);
          float oy = vWPos.y - (uOccY.x + oc.b * uOccY.y);
          float low = (1.0 - smoothstep(0.0, max(oc.g * 2.0, 0.05), oy)) * step(-0.5, oy); gAO *= 1.0 - (1.0 - oc.r) * low * uOccK; }` : ''}
        reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; reflectedLight.directDiffuse *= mix(1.0, gAO, 0.45); reflectedLight.directSpecular *= mix(1.0, gAO, 0.45);
        ${o.rim ? RIM : ''}${o.post || ''}`)
      .replace('#include <fog_fragment>', FOG + (o.refl ? `\nif (uRefl > 0.0) gl_FragColor.a = 1.0 - clamp(gRefl * uRefl, 0.0, 0.98);` : ''));
  };
  mat.customProgramCacheKey = () => o.key + (o.bake ? 'b' : '') + (o.weather ? 'w' : '') + (o.refl ? 'r' : '') + (rich ? 'd' : '') + (o.occ ? 'o' : '') + (o.sss ? 's' : '') + (o.keyShadow ? 'K' : '') + (o.sheen ? 'h' : '') + (o.rim ? 'm' : '');
  return mat;
}

const placeholder = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
const flatN = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 220, 255]), 1, 1); t.needsUpdate = true; return t; })();
export const pendingTex = [];
function bind(mat, slot, name, srgb) {
  const p = tex(name, { srgb }).then(t => { mat[slot] = t; }).catch(() => {});
  pendingTex.push(p); return p;
}

const PAPER = new Set(['floral', 'damask', 'stripe']); // painted wallpapers, with relief from art/relief.py
export const texScale = name => TEX[name]?.[0] ?? 1.6;
export const NO_EDGE = [1000, 1000, 1000, 1000], NO_AUX = [1, 0, 0, -1000];
const f1 = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** The finish a surface is built and shaded with. */
export const finish = (name, o = {}) => (o.paint ? painted(o.metal || 0) : o.metal > 0.3 ? { ...finishOf(name), ...painted(o.metal), seam: finishOf(name).seam } : finishOf(name));
export const reliefOf = name => RELIEF[name]?.[0] || 0;

// What shows through where an edge has worn.
const WORN = `
void worn(inout vec3 col, float kind, float w) {
  if (w <= 0.0) return;
  vec3 c = col; float l = dot(c, vec3(0.3, 0.59, 0.11));
  if (kind < 1.5) { col = mix(c, mix(c, vec3(l), 0.25) * 1.22 + 0.012, w); gRough = mix(gRough, 0.95, w); }
  else if (kind < 2.5) { col = mix(c, mix(c, vec3(l), 0.3) * 1.6 + vec3(0.05, 0.035, 0.02), w); gRough = mix(gRough, 0.7, w * 0.7); }
  else if (kind < 3.5) { col = mix(c, mix(vec3(0.16, 0.12, 0.09), c * 0.55, 0.4), w); gRough = mix(gRough, 0.85, w); }
  else if (kind < 4.5) { col = mix(c, mix(vec3(l), vec3(0.5, 0.49, 0.47), 0.7), w * 0.8); gRough = mix(gRough, 0.3, w); gMetal = mix(max(gMetal, 0.0), 1.0, w); }
  else { col = mix(c, min(c * 1.5 + 0.08, vec3(1.0)), w); gRough = mix(gRough, 0.22, w); }
}`;

/** Scanned surface. tint multiplies; `abs` recolours so the mean becomes `tint`. */
export function surface(name, { tint = '#ffffff', abs = false, rough = 1, bump = 1, grime = 0.25, weather = true, bake = true, metal = 0, side = THREE.FrontSide, emit = null, macro = 0.3, refl = 0, streak = 1, shell = false, caustic = 0, paint = false, seams = true } = {}) {
  const key = JSON.stringify([name, tint, abs, rough, bump, grime, weather, bake, metal, side, emit, macro, refl, streak, shell, caustic, paint, seams]);
  if (mats.has(key)) return mats.get(key);
  const col = new THREE.Color(tint);
  const meta = TEX[name] || (abs ? [1, 0.73, 0.73, 0.73] : null);
  if (abs && meta) col.setRGB(col.r / Math.max(lin(meta[1]), .02), col.g / Math.max(lin(meta[2]), .02), col.b / Math.max(lin(meta[3]), .02));
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal, map: placeholder, side, vertexColors: true });
  bind(m, 'map', 't_' + name, true);
  const hasN = (!!TEX[name] || PAPER.has(name)) && tier.detail > 0;
  if (hasN) { m.normalMap = flatN; m.normalScale.set(bump, bump); bind(m, 'normalMap', 'n_' + name, false); }
  if (emit) m.emissive = new THREE.Color(emit);
  if (shell) m.shadowSide = THREE.DoubleSide;
  const useRefl = tier.refl && (refl > 0 || weather);
  const uniforms = { uGrime: { value: new THREE.Vector4(grime, macro, refl, streak) }, uCaustic: { value: caustic } };
  const caus = caustic ? 'uniform float uCaustic; float caustic(vec2 p, float t){   vec2 q = p; float c = 0.0;   for (int i = 0; i < 3; i++) { float f = float(i); q += vec2(sin(q.y * 1.7 + t * (0.6 + f * 0.2)), cos(q.x * 1.9 - t * (0.5 + f * 0.25))) * 0.55; c += abs(sin(q.x * 2.3 + q.y * 1.3)); }   return pow(1.0 - c / 3.0, 4.0) * 1.6; }' : '';
  const light = caustic ? `{ vec2 cp = abs(vWNrm.y) > 0.6 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y + vWPos.x * 0.3);
      cp += texture2D(uNoise, cp * 0.1).rg * 1.5; float cc = caustic(cp * 2.2, uTime) + caustic(mat2(0.8, 0.6, -0.6, 0.8) * cp * 3.1 + 3.0, uTime * 1.3) * 0.6; irradiance += vec3(0.6, 0.95, 1.0) * cc * uCaustic * (abs(vWNrm.y) > 0.6 ? 1.0 : 0.3 + 0.2 * vWPos.y); }` : '';
  const reflN = useRefl ? `
      { float up = smoothstep(0.9, 0.98, vWNrm.y); float sm = 1.0 - smoothstep(0.1, 0.6, roughnessFactor);
        gRefl = up * max(uGrime.z * (0.8 + 0.2 * sm), max(gPud, uWet * 0.3)); }` : '';
  const grimeG = `
      vec2 gp = abs(vWNrm.y) > 0.6 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y);
      vec3 nz = texture2D(uNoise, gp * 0.045).rgb; float nz2 = texture2D(uNoise, gp * vec2(mix(0.3, 0.6, uGrime.w), mix(0.3, 0.08, uGrime.w))).b;
      diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uGrime.y * 1.6;
      diffuseColor.rgb *= 1.0 - uGrime.x * smoothstep(0.45, 0.8, nz.g * 0.6 + nz2 * 0.5);`;
  if (!hasN) {
    patch(m, { key: 'surf0' + (caustic ? 'c' : ''), bake, weather, refl: useRefl, uniforms, fhead: 'uniform vec4 uGrime;' + caus, light, albedo: grimeG, normal: reflN });
    mats.set(key, m); return m;
  }

  const F = finish(name, { paint, metal }), [depth, mean] = RELIEF[name] || [0, 0.5];
  const pom = !paint && marches(depth, tier), cut = pom && F.cut, q = tier;
  const seam = seams && F.seam ? F.seam : null;
  uniforms.uFin = { value: new THREE.Vector4(F.wear, F.wearK, F.gloss, F.age * (caustic ? 0 : 1)) };
  uniforms.uSeam = { value: new THREE.Vector4(seam ? seam[0] : 0, seam ? seam[1] : 0, seam ? F.seamK || 0 : 0, name.startsWith('snow') ? -F.sss : F.sss) };
  // depth as a share of one tile, so that rescaled textures keep their proportions
  uniforms.uRel = { value: new THREE.Vector4(depth * 1.25 / texScale(name), mean, Math.min(1, depth / 0.03), 0) };
  if (pom) { uniforms.tH = { value: placeholder }; pendingTex.push(tex('h_' + name, { srgb: false }).then(t => { uniforms.tH.value = t; uniforms.uRel.value.w = Math.log2(t.image.width); }).catch(() => {})); }
  m.defaultAttributeValues = { edge: NO_EDGE, eaux: NO_AUX };
  const back = side === THREE.BackSide;
  patch(m, {
    key: `surf${pom ? `${q.pom}.${q.pomShadow}.${q.pomFar}` : 0}${cut ? 'k' : ''}${caustic ? 'c' : ''}${back ? 'B' : ''}`, bake, weather, refl: useRefl, uniforms, light, relief: true, keyShadow: pom && q.pomShadow > 0, occ: true, sss: F.sss > 0,
    vhead: 'attribute vec4 edge; attribute vec4 eaux; varying vec4 vEdge; varying vec4 vAux;', vmain: 'vEdge = edge; vAux = eaux;',
    fhead: `uniform vec4 uGrime, uFin, uSeam, uRel; varying vec4 vEdge; varying vec4 vAux; vec2 gUV, gDx, gDy; vec3 gNT; float gM = 1.0, gLod = 0.0, gSc = 1.0; vec3 gU, gV; vec4 gEx, gEy;
      ${EDGES}${WORN}${SEAMS}${caus}
      ${pom ? 'uniform sampler2D tH;' + marcher('pom', 'textureLod(tH, q, gLod).r', q) + (cut && q.carve ? cornerMarcher('pom', q) : '') : ''}`,
    map: `{
      vec3 N = normalize(vWNrm) * ${back ? '-1.0' : '1.0'}; frame(N);
      gUV = vMapUv; gDx = dFdx(vMapUv); gDy = dFdy(vMapUv);
      vec3 Tu = gradOf(gDx.x, gDy.x), Tv = gradOf(gDx.y, gDy.y); gM = max(length(Tu), 1e-4); gU = Tu / gM; gV = Tv / max(length(Tv), 1e-4); gEx = dFdx(vEdge); gEy = dFdy(vEdge);
      ${pom ? `
      float dist = length(gRel); vec3 R = gRel / dist;
      float D = min(uRel.x / gM, vAux.x) * uPomK * (1.0 - smoothstep(${f1(q.pomFar * 0.6)}, ${f1(q.pomFar)}, dist));
      float vn = -dot(R, N);
      if (D > 0.0005 && vn > 0.0 && uRel.w > 0.0) {
        vec3 W = R * (D / max(vn, 0.1)); vec2 ab = across(W); vec2 duv = gDx * ab.x + gDy * ab.y;
        float span = length(W - N * dot(W, N)), px = span / gFoot;
        if (px > 0.75) {
          gLod = max(0.0, uRel.w + log2(max(length(gDx) * length(gDy), 1e-12)) * 0.5);
          int n = int(clamp(px * ${q.pom > 8 ? '0.9' : '0.6'}, ${q.pom > 8 ? '6.0' : '4.0'}, ${f1(q.pom)}));
          ${cut ? `vec4 de = gEx * ab.x + gEy * ab.y; float cb = floor(vAux.y + 0.5); vec4 cm = clipMask(mod(cb, 16.0));` : 'vec4 de = vec4(0.0), cm = vec4(0.0);'}
          float bend = 0.5 * vAux.z * span * span / D;
          // open ground sits about its mean height, so that it does not sink away from what stands on it
          float lift = ${cut ? '(vAux.y > 0.5 ? 0.0 : ' : '('}(1.0 - uRel.y) * 0.7 * step(vAux.z, 0.0));
          vec2 o = gUV - duv * lift; float h;
          float t;
          ${cut && q.carve ? `if (cb > 15.5 && any(lessThan(mix(vec4(1e3), min(vEdge, vEdge + de), cm), vec4(D)))) {
            gOut[0] = -gU; gOut[1] = gU; gOut[2] = -gV; gOut[3] = gV;
            float sc = max(vn, 0.1) / max(vn, 0.02);   // every face must follow the same true ray
            gSc = sc; t = pomK(vWPos, W * sc, o, duv * sc, n, vEdge, de * sc, cm, D, dither(), h);
          } else ` : ''}t = pom(o, duv, n, vEdge, de, cm, bend, ${q.pom > 8 ? 'dither()' : '0.5'}, h);
          if (t < 0.0) discard;
          gUV = o + duv * t * gSc; gH = h;
          ${cut && q.carve ? 'if (dot(gSideN, gSideN) > 0.5) { gUV = gSideUV; float fl = max(length(gDx), length(gDy)) * 0.7; gDx = vec2(fl, 0.0); gDy = vec2(0.0, fl); }' : ''}
          gCav = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.85, h), uRel.z);
          ${q.pomShadow ? `${cut && q.carve ? 'if (dot(gSideN, gSideN) > 0.5) {} else ' : ''}if (uKeyOn > 0.0 && t > 0.02) { vec3 L = keyDir(); float ln = dot(L, N);
            if (ln > 0.02) { vec2 lb = across(L * (D / max(ln, 0.12))); gKeyVis = mix(1.0, pomS(gUV, 1.0 - h, gDx * lb.x + gDy * lb.y), 0.85 * uKeyOn); } }
          ${bakeShade(bake)}` : ''}
        }
      }` : ''}
      ${cut && q.carve ? 'diffuseColor *= textureGrad(map, gUV, gDx, gDy); gNT = textureGrad(normalMap, gUV, gDx, gDy).xyz;' : 'diffuseColor *= texture(map, gUV); gNT = texture(normalMap, gUV).xyz;'}
    }`,
    albedo: `${grimeG}
      gRough = clamp(gNT.b * roughness, 0.05, 1.0);
      {
        vec2 mp = gUV / gM;   // metres across the surface
        float near = 1.0 - smoothstep(0.01, 0.05, gFoot);
        vec3 wr = texture2D(uWear, mp * 0.43).rgb; float broad = step(0.02, vAux.x); wr = mix(vec3(0.3, 0.0, 0.5), wr, broad);
        // smudges, polish and scratches break up every highlight
        float sm = (1.0 - gRough) * uFin.z;
        gRough = clamp(gRough + (wr.r - 0.3) * 0.22 * sm + wr.g * 0.1 * sm * near + (nz.b - 0.5) * 0.1 * uFin.z, 0.04, 1.0);
        diffuseColor.rgb *= 1.0 + (wr.r - 0.3) * 0.06 * uFin.z + wr.g * 0.03 * near * min(uFin.z, 1.0);
        // weathering: damp and splashed dirt at the foot of walls, dirt in the crevices, dust on ledges
        float age = uAge * uFin.w, wall = 1.0 - smoothstep(0.5, 0.8, abs(gGN.y)), hgt = vWPos.y - vAux.w;
        float foot = wall * (1.0 - smoothstep(0.0, 0.5 + nz.g * 0.9, hgt + (wr.b - 0.5) * 0.25)) * step(-0.2, hgt);
        float run = wall * smoothstep(0.55, 0.85, texture2D(uNoise, vec2(gp.x * 0.9, gp.y * 0.06)).g) * 0.5;
        float soil = clamp((foot * 0.8 + run * ${weather ? '0.8' : '0.35'}) * age, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.47, 0.4), soil);
        gRough = mix(gRough, 0.92, soil * 0.6);
        ${pom ? 'diffuseColor.rgb *= mix(1.0, 0.72 + 0.28 * gH, age * uRel.z); gAO *= gCav;' : ''}
        ${weather ? 'float dust = smoothstep(0.6, 0.95, gGN.y) * smoothstep(0.4, 0.8, nz.r) * age * 0.25 * step(0.3, hgt); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.29, 0.25), dust);' : ''}
        if (broad > 0.5 && uSeam.z > 0.0) { vec2 tl; float id; float s = seams(mp, uSeam.xy, uSeam.z < 0.5 ? 0.0015 : 0.006, gFoot, tl, id) * uSeam.z;
          diffuseColor.rgb *= (1.0 - 0.6 * s) * (1.0 + (id - 0.5) * 0.08 * uSeam.z); gRough = clamp(mix(gRough, 0.9, s) + (id - 0.5) * 0.1 * uSeam.z, 0.04, 1.0); gAO *= 1.0 - 0.5 * s;
          gTilt += (gU * tl.x + gV * tl.y) * 0.6 * uSeam.z; }
        // worn and rounded edges
        float ed = nearest(vEdge);
        if (ed < 0.2) {
          float ww = ${cut ? '0.03' : '(uFin.x < 1.5 ? 0.035 : 0.018)'} * (0.6 + 0.8 * uAge);
          float ch = textureLod(uWear, mp * 1.7 + 0.3, max(0.0, log2(gFoot * 870.0))).b;
          float w = (1.0 - smoothstep(ww * 0.3, ww, ed + (ch - 0.45) * ww * 2.2)) * uFin.y * (0.35 + 0.65 * uAge)${cut ? ' * 0.5' : ''};
          if (uFin.x > 0.5) worn(diffuseColor.rgb, uFin.x, clamp(w, 0.0, 1.0));
          ${cut ? '' : `gTilt += arris(vEdge, gEx, gEy, max((uFin.x < 1.5 ? 0.025 : 0.012), gFoot * 1.5)) * 0.8;`}
        }
        ${F.sss > 0 ? `gSss = abs(uSeam.w); gSssC = uSeam.w < 0.0 ? vec3(0.5, 0.75, 1.0) : vec3(0.8, 0.7, 0.6); gThin = uSeam.w < 0.0 ? 0.0 : 0.5;` : ''}
      }`,
    normal: `{ vec3 mapN = vec3(gNT.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale; normal = normalize(tbn * mapN);
      ${cut && q.carve ? 'if (dot(gSideN, gSideN) > 0.5) normal = normalize(mat3(viewMatrix) * (mat3(gSideU, gSideV, gSideN) * mapN));' : ''} }` + reflN,
  });
  mats.set(key, m); return m;
}
// Indoors the baked light is shadowed by the relief too.
const bakeShade = bake => (bake ? `else if (t > 0.02) { float bl = length(vBDir); if (bl > 0.1) { vec3 L = vBDir / bl; float ln = dot(L, N);
  if (ln > 0.05) { vec2 lb = across(L * (D / max(ln, 0.2))); gDirVis = mix(1.0, pomS(gUV, 1.0 - h, gDx * lb.x + gDy * lb.y), 0.6 * min(1.0, bl * 1.5)); } } }` : '');

/** Vertex-coloured material for Blender-built models. */
// Light gathered from the room around one person.
export const fillUniforms = () => ({ uFillD: { value: new THREE.Vector3(0, 1, 0) }, uFillC: { value: new THREE.Color(0, 0, 0) }, uFillB: { value: new THREE.Color(0, 0, 0) } });
export const FILL_HEAD = 'uniform vec3 uFillD, uFillC, uFillB;';
export const FILL = `{ vec3 fn = inverseTransformDirection(normal, viewMatrix); float fd = dot(fn, uFillD); float fw = fd * 0.5 + 0.5; vec3 fl = mix(uFillB, uFillC, fw * fw);
  #ifdef S5_SSS
  if (gSss > 0.0) { vec3 sw = clamp((vec3(fd) + 0.5 + gSssC * 0.6) / (1.5 + gSssC * 0.6), 0.0, 1.0); fl = mix(fl, mix(uFillB, uFillC, sw * sw), gSss); }
  #endif
  irradiance += fl; }`;

// Per surface class of art/edges.py: [kind of wear, wear, imperfections, ageing] and [scattering, sheen].
const CLASSES = [
  [2, 0.35, 0.4, 0.6], [3, 0.8, 0.8, 0.8], [4, 0.25, 1.0, 0.3], [4, 0.35, 1.0, 0.5], [5, 0.3, 1.0, 0.3], [4, 0.8, 1.0, 1.0], [5, 0.7, 0.9, 0.6], [0, 0, 0.3, 0.6],   // matte paint gloss carpaint chrome steel brass rubber
  [2, 0.8, 0.8, 0.7], [2, 0.7, 0.4, 1.0], [0, 0, 0.1, 0.5], [1, 0.7, 0.3, 1.0], [3, 0.6, 0.3, 1.0], [1, 0.6, 0.3, 1.0], [0, 0, 1.0, 0.2], [0, 0, 0, 0],               // wood plank cloth stone plaster brick glass skin
  [0, 0, 0, 0], [2, 0.7, 0.8, 0.5], [0, 0, 0, 0], [1, 0.3, 1.0, 0.3], [0, 0, 0.2, 0], [5, 0.6, 0.8, 1.0], [0, 0, 0.2, 0.3], [1, 0.4, 0.3, 1.0],                       // leaf leather glow ceramic snow copper hide roof
  [1, 0.4, 0.2, 0.8], [0, 0, 0.1, 0.5], [0, 0, 0, 0], [0, 0, 0.3, 0],                                                                                                  // rubble bark shade wax
];
const SOFT = { 10: [0.35, 0.8], 15: [1, 0], 16: [0.7, 0.2], 17: [0, 0.3], 20: [0.6, 0], 22: [0.5, 0.6], 26: [0.8, 0.3], 27: [1, 0] };
const v4 = a => `vec4(${a.map(f1).join(', ')})`;

export function kitMaterial({ bake = false, weather = true, side = THREE.FrontSide, spot = null, fill = null, batched = false } = {}) {
  const key = `kit${bake}${weather}${side}${spot}${batched}`;
  if (!fill && mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ side });
  const q = tier, rich = q.detail > 0, pom = !!q.pom && !fill;
  const kq = { pom: Math.min(q.pom || 0, q.pom > 16 ? 16 : q.pom > 8 ? 12 : 8), pomShadow: q.pomShadow ? Math.max(4, q.pomShadow - 4) : 0 };
  const far = (q.pomFar || 10) * 0.8;
  patch(m, {
    keyShadow: pom && kq.pomShadow > 0, key: `kit${q.detail}.${kq.pom}.${kq.pomShadow}.${far}${fill ? 'f' : ''}${batched ? 'B' : ''}`, bake, weather, relief: rich, occ: true, sss: rich, sheen: rich, rim: !!fill,
    uniforms: { vSpotO: { value: new THREE.Vector3(...(spot || [0, 0, 0])) }, ...fill }, light: fill ? FILL : '',
    vhead: `attribute vec4 kcol; attribute vec4 kmat; varying vec4 vK; varying vec4 vM; varying vec3 vLPos;
      ${rich ? `attribute vec4 kedge; attribute vec4 kaux; varying vec4 vEdge; flat varying vec4 vAux; ${batched ? 'attribute vec4 kfr;' : 'varying vec3 vAxX; varying vec3 vAxY;'}` : 'varying vec3 vLNrm;'}`,
    vmain: `vK = vec4(pow(kcol.rgb, vec3(2.2)), kcol.a); vM = kmat; vLPos = position; ${rich ? '' : 'vLNrm = normal;'}
      #ifdef USE_INSTANCING_COLOR
        vK.rgb *= instanceColor;
      #endif
      ${rich ? `vEdge = kedge * 65.534; vAux = floor(kaux * 255.0 + 0.5);
      ${batched ? `vLPos = kfr.xyz; vM.w = kfr.w;`
        : `mat3 km3 = mat3(modelMatrix);
      #ifdef USE_INSTANCING
        km3 = km3 * mat3(instanceMatrix);
      #endif
      vAxX = normalize(km3[0]); vAxY = normalize(km3[1]);`}` : ''}`,
    fhead: (fill ? FILL_HEAD : '') + `uniform mediump sampler2DArray uDetail; varying vec4 vK; varying vec4 vM; varying vec3 vLPos; ${rich ? '' : 'varying vec3 vLNrm;'} uniform vec3 vSpotO;
      ${rich ? `uniform mediump sampler2DArray uDetailN; varying vec4 vEdge; flat varying vec4 vAux;
      const vec4 LAY[12] = vec4[12](${LAYERS.map(v4).join(',')});
      const vec4 CLS[28] = vec4[28](${CLASSES.map(v4).join(',')});
      const vec2 SFT[28] = vec2[28](${CLASSES.map((_, i) => `vec2(${(SOFT[i] || [0, 0]).map(f1).join(',')})`).join(',')});
      ${EDGES}${WORN}${SEAMS}
      float gLayer = 0.0, gLod = 0.0; ${batched ? '' : 'varying vec3 vAxX; varying vec3 vAxY;'}
      ${pom ? marcher('pom', 'textureLod(uDetail, vec3(q, gLayer), gLod).a', kq, null) : ''}` : ''}`,
    color: `
      diffuseColor.rgb = vK.rgb; gRough = vM.x; gMetal = vM.y; gAO = vK.a;
      float kd = floor(vM.z * 255.0 + 0.5);
      ${rich ? `vec3 kN = normalize(vWNrm); frame(kN);
      ${batched ? 'vec3 vAxX = vec3(cos(vM.w), 0.0, -sin(vM.w)), vAxY = vec3(0.0, 1.0, 0.0);' : ''}
      vec3 axZ = cross(vAxX, vAxY);
      vec3 an = abs(vec3(dot(kN, vAxX), dot(kN, vAxY), dot(kN, axZ))); vec2 lp = an.y > an.x && an.y > an.z ? vLPos.xz : an.x > an.z ? vLPos.zy : vLPos.xy;
      ${pom ? 'vec2 ldx = dFdx(lp), ldy = dFdy(lp);' : ''} vec4 ex = dFdx(vEdge), ey = dFdy(vEdge);
      // the frame of the projection follows from its axes
      vec3 lU = an.y > an.x && an.y > an.z ? vec3(1.0, 0.0, 0.0) : an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), lV = an.y > an.x && an.y > an.z ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 U = normalize(vAxX * lU.x + vAxY * lU.y + axZ * lU.z), V = normalize(vAxX * lV.x + vAxY * lV.y + axZ * lV.z);
      gLayer = clamp(kd - 1.0, 0.0, 11.0); vec4 Ly = LAY[int(gLayer)]; vec2 duv = lp * Ly.x;
      float kfar = 1.0 - smoothstep(${q.detail > 1 ? '0.03, 0.06' : '0.015, 0.03'}, gFoot);
      vec3 wr = kfar > 0.0 ? textureLod(uWear, lp * 0.9, max(0.0, log2(gFoot * 460.0))).rgb : vec3(0.3, 0.0, 0.5);
      vec3 nz = textureLod(uNoise, lp * vec2(0.23, 0.11), max(0.0, log2(gFoot * 60.0))).rgb;
      ${weather && q.detail > 1 ? 'float streakN = textureLod(uNoise, lp * vec2(0.7, 0.05), max(0.0, log2(gFoot * 120.0))).g;' : 'float streakN = nz.r;'}` : ''}
      if (kd == 7.0) { gEmit = vK.rgb * uGlow; diffuseColor.rgb *= 0.2; }
      else if (kd == 16.0) { float sh = 0.75 + 0.25 * abs(dot(normalize(vNormal), normalize(vViewPosition))); gEmit = vK.rgb * uShade * sh; diffuseColor.rgb *= 0.5; gRough = 0.9; }
      else if (kd == 15.0) { vec3 sp = (vLPos + vSpotO) * 4.0; vec3 ci = floor(sp), cf = fract(sp); float d1 = 9.0, d2 = 9.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 o = vec3(i, j, k); vec3 h = fract(sin(vec3(dot(ci + o, vec3(127.1, 311.7, 74.7)), dot(ci + o, vec3(269.5, 183.3, 246.1)), dot(ci + o, vec3(113.5, 271.9, 124.6)))) * 43758.5);
          float d = length(o + h - cf); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        float edge = smoothstep(0.08, 0.2, d2 - d1) * smoothstep(0.6, 1.3, vLPos.y + vSpotO.y); diffuseColor.rgb = mix(vec3(0.85, 0.78, 0.6), vK.rgb, edge); }
      else if (kd == 14.0) { vec3 cell = floor(vWPos * vec3(0.45, 0.3, 0.45)); float h = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5);
        float inner = 0.65 + 0.7 * texture2D(uNoise, (vWPos.xy + vWPos.zy) * 0.35).g;
        gEmit = vK.rgb * uWin * uLit * inner * mix(vec3(1.0, 0.82, 0.62), vec3(0.9, 0.95, 1.05), step(0.8, h)) * (0.55 + 0.7 * h); diffuseColor.rgb = vec3(0.03); gRough = 0.12; }
      else if (kd == 13.0) { float r = texture2D(uNoise, vWPos.xy * 0.13 + vWPos.z * 0.07).r; float r2 = texture2D(uNoise, (vWPos.xy + vWPos.zy) * 0.4).g;
        diffuseColor.rgb = vec3(0.02, 0.025, 0.03) + r * 0.04 + smoothstep(0.6, 0.8, r2) * 0.05; gRough = 0.06 + r * 0.12; gMetal = 0.7; }
      ${rich ? `else {
        int ci = clamp(int(vAux.x + 0.5), 0, 27); vec4 C = CLS[ci]; vec2 S = SFT[ci]; float bits = vAux.w;
        bool turned = bits > 127.5; if (turned) bits -= 128.0; bool seamed = bits > 63.5; if (seamed) bits -= 64.0; bool chamfer = bits > 31.5; if (chamfer) bits -= 32.0; bool curved = bits > 15.5; if (curved) bits -= 16.0;
        float near = 1.0 - smoothstep(0.008, 0.04, gFoot), age = uAge * C.w * ${fill ? '0.3' : '1.0'};
        if (kd > 0.5) {
          ${pom ? 'vec2 ddx = ldx * Ly.x, ddy = ldy * Ly.x;' : ''}
          ${pom ? `if (Ly.z >= ${q.pom > 8 ? '0.012' : '0.02'} && kd != 6.0) {
            float dist = length(gRel); vec3 R = gRel / dist; float vn = -dot(R, kN);
            float D = min(Ly.z, vAux.y / 255.0 * 0.25) * uPomK * (1.0 - smoothstep(${f1(far * 0.6)}, ${f1(far)}, dist));
            if (curved && ci == 25 && D > 0.004 && vn < 0.1) discard;
            if (D > 0.001 && vn > 0.0) {
              vec3 W = R * (D / max(vn, curved ? 0.1 : 0.12)); vec2 ab = across(W); vec2 tw = ldx * ab.x * Ly.x + ldy * ab.y * Ly.x;
              float span = length(W - kN * dot(W, kN)), px = span / gFoot;
              if (px > 1.0) {
                gLod = max(0.0, 9.0 + log2(max(length(ddx) * length(ddy), 1e-12)) * 0.5);
                float cv = vAux.z / 255.0; cv = curved ? cv * cv * 40.0 : 0.0; if (ci != 25) cv *= smoothstep(0.8, 2.0, cv);
                // a trunk bends around its girth only
                if (ci == 25) { vec3 tg = normalize(W - kN * dot(W, kN) + 1e-6); cv *= 1.0 - tg.y * tg.y; }
                float bend = 0.5 * cv * span * span / D; if (curved) gLod = max(gLod, 2.0);
                int n = int(clamp(px * 0.8, 4.0, ${f1(kq.pom)})); float h;
                float t = pom(duv, tw, n, vEdge, ex * ab.x + ey * ab.y, clipMask(bits), bend, ${kq.pom > 8 ? 'dither()' : '0.5'}, h);
                if (t < 0.0) discard;
                duv += tw * t; gH = h; gCav = 0.6 + 0.4 * smoothstep(0.0, 0.85, h); gAO *= gCav;
                ${kq.pomShadow ? `if (uKeyOn > 0.0 && t > 0.02) { vec3 L = keyDir(); float ln = dot(L, kN);
                  if (ln > 0.02) { vec2 lb = across(L * (D / max(ln, 0.12))); gKeyVis = mix(1.0, pomS(duv, 1.0 - h, (ldx * lb.x + ldy * lb.y) * Ly.x), 0.8 * uKeyOn); } }` : ''}
              }
            }
          }` : ''}
          vec3 dt = texture(uDetail, vec3(duv, gLayer)).rgb * 2.3;
          float dl = dot(dt, vec3(0.333));
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(dl), dt, 0.5), Ly.y);
          vec3 dn = texture(uDetailN, vec3(duv, gLayer)).rgb;
          gRough = clamp(gRough + (1.0 - dl) * 0.1 + (dn.b - 0.5) * 0.35, 0.05, 1.0);
          vec2 nb = (dn.xy * 2.0 - 1.0) * Ly.w; gTilt += U * nb.x - V * nb.y;   // rows of the array run downward
        }
        if (C.z > 0.0) {
          float sm = (1.0 - gRough * 0.8) * C.z;
          gRough = clamp(gRough + ((wr.r - 0.3) * 0.2 + wr.g * 0.16 * near) * sm, 0.04, 1.0);
          diffuseColor.rgb *= 1.0 + ((wr.r - 0.3) * 0.07 + wr.g * 0.05 * near) * C.z;
          if (age > 0.0) {
            float wall = 1.0 - smoothstep(0.5, 0.8, abs(kN.y));
            float run = ${weather ? 'wall * smoothstep(0.55, 0.85, streakN) * 0.45' : '0.0'};
            float foot = wall * (1.0 - smoothstep(0.0, 0.25 + nz.g * ${weather ? '1.1' : '0.4'}, vLPos.y + (wr.b - 0.5) * 0.2)) * step(-0.5, vLPos.y) * ${weather ? '0.7' : '0.35'};
            float nook = (1.0 - vK.a) * 0.8;   // grime gathers where light seldom reaches
            float soil = clamp((foot + run + nook) * age, 0.0, 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.44), soil);
            gRough = mix(gRough, max(gRough, 0.85), soil * 0.7); gMetal *= 1.0 - soil * 0.5;
            ${weather ? `float dust = smoothstep(0.7, 0.95, kN.y) * smoothstep(0.35, 0.75, nz.r) * age * 0.3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.27, 0.23), dust); gRough = mix(gRough, 0.9, dust);` : ''}
            ${q.detail > 1 ? `if (ci == 5 || (ci == 1 && ${weather ? 'true' : 'false'})) { // rust blooms through old iron and paint
              float fine = nz.b * 0.6 + wr.b * 0.4;
              float rs = smoothstep(0.62, 0.95, nz.r * 0.55 + fine * 0.45 + nook * 0.25 + foot * 0.3 - 0.12) * smoothstep(0.3, 0.9, age) * (ci == 5 ? 0.6 : 0.3);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.065, 0.035) * (0.7 + 0.6 * fine), rs); gRough = mix(gRough, 0.9, rs); gMetal *= 1.0 - rs; }` : ''}
          }
          if (seamed) {
            float sz = vAux.z / 50.0; vec2 tl; float id; vec2 sp = lp; vec3 sU = U, sV = V;
            if (turned) { // rings and gores around the axis of a turned hull
              float rr = length(vLPos.xz), cnt = 16.0;
              sp = vec2((atan(vLPos.z, vLPos.x + 1e-6) / 6.2832 + 0.5) * cnt * sz * 1.6, vLPos.y - rr * 0.8);
              vec3 rad = normalize(vec3(kN.x, 0.0, kN.z) + 1e-5); sU = cross(rad, vec3(0.0, 1.0, 0.0)); sV = cross(kN, sU);
            }
            float s = seams(sp, vec2(sz * 1.6, sz), max(0.003, sz * 0.004), gFoot, tl, id);
            diffuseColor.rgb *= (1.0 - 0.65 * s) * (0.94 + 0.12 * id); gRough = clamp(mix(gRough, 0.8, s) + (id - 0.5) * 0.12, 0.04, 1.0); gAO *= 1.0 - 0.5 * s; gMetal *= 1.0 - 0.6 * s;
            gTilt += (sU * tl.x + sV * tl.y) * 0.6;
          }
          float ed = chamfer ? 0.004 : nearest(vEdge);
          if (ed < 0.15 && C.x > 0.5 && kfar > 0.0) {
            float size = clamp(vAux.y / 255.0 * 0.25 * 4.0, 0.02, 1.0);   // about the narrow side of the face
            float ww = clamp(size * 0.08, 0.005, C.x < 1.5 ? 0.06 : 0.02) * (0.6 + 0.8 * uAge);
            float ch = ww < 0.012 ? fract(wr.b * 2.0 + nz.b) : wr.b;
            float w = (1.0 - smoothstep(ww * 0.3, ww, ed + (ch - 0.45) * ww * 2.0)) * C.y * (0.35 + 0.65 * uAge) * kfar;
            worn(diffuseColor.rgb, C.x, clamp(w, 0.0, 1.0));
            if (!chamfer) gTilt += arris(vEdge, ex, ey, max(clamp(size * 0.05, 0.004, 0.03), gFoot * 1.5)) * 0.9;
          }
        }
        gSss = S.x; gSheen = S.y;
        if (S.x > 0.0) { gSssC = ci == 15 ? vec3(1.0, 0.45, 0.3) : ci == 20 ? vec3(0.5, 0.75, 1.0) : ci == 27 ? vec3(1.0, 0.6, 0.3) : ci == 16 ? vec3(0.7, 1.0, 0.4) : vec3(0.9, 0.75, 0.6);
          if (ci == 15 && vK.g > vK.r) gSssC = vec3(0.6, 1.0, 0.35);
          gThin = ci == 16 || ci == 26 ? 1.2 : ci == 10 ? 0.4 : ci == 20 ? 0.0 : 0.8; }
      }` : ''}`,
  });
  if (rich) m.defaultAttributeValues = { kedge: [0.9155, 0.9155, 0.9155, 0.9155], kaux: [0, 1, 0, 0] };
  if (!fill) mats.set(key, m); return m;
}

export function scanMaterial(page, { bake = false } = {}) {
  const key = `scan${page}${bake}`;
  if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ map: placeholder, roughnessMap: placeholder, aoMap: placeholder, metalnessMap: placeholder, vertexColors: true });
  bind(m, 'map', `scan${page}`, true);
  pendingTex.push(tex(`scana${page}`, { srgb: false }).then(t => { m.roughnessMap = m.metalnessMap = m.aoMap = t; }).catch(() => {}));
  const rich = tier.detail > 0;
  if (rich) { m.normalMap = flatN; bind(m, 'normalMap', `scann${page}`, false); }
  patch(m, { key: 'scan' + (rich ? 1 : 0), bake, weather: true, occ: true,
    albedo: rich ? `{ vec2 sp = vWPos.xy + vWPos.z * 0.7; vec3 wr = texture2D(uWear, sp * 1.1).rgb; vec3 arm = texture2D(roughnessMap, vRoughnessMapUv).rgb;
      gRough = clamp(arm.g + (wr.r - 0.3) * 0.18 * (1.0 - arm.g * 0.7) + wr.g * 0.08, 0.05, 1.0);
      float soil = clamp((1.0 - arm.r) * 1.5 * uAge + (wr.r - 0.4) * 0.2 * uAge, 0.0, 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.54, 0.46), soil); }` : '' });
  mats.set(key, m); return m;
}

export function plain(color, o = {}) {
  const key = 'plain' + color + JSON.stringify(o);
  if (mats.has(key)) return mats.get(key);
  const { weather, bake, ...rest } = o;
  const m = patch(new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...rest }), { key: 'plain', weather, bake });
  mats.set(key, m); return m;
}
