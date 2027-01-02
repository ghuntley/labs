// How gl materials receive the engine's lighting.
//   lit(engine, materialOrParams, hooks)  extends a three.js lit material with GLSL hooks.
//   kitShader(engine, params)             a ShaderMaterial with the lighting library prepended.
import * as THREE from '../../three.gl.js';
import { G, DATA_W, CLUSTER_BASE, OBJ_BASE, OBJ_TEXELS, MAX_OBJ, ENV_LEVELS, COMMON, FRAGMENT_LIB, VERTEX_LIB } from './glsl.js';
import { rgb, resolveBake } from '../../core/descriptors.js';
import { MAX_KEYS } from '../../core/lighting.js';
import { hash } from '../../core/util.js';

export const GLSL = { common: COMMON, fragment: FRAGMENT_LIB, vertex: VERTEX_LIB };
export const STATE = Symbol('kitState');
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];

// ------------------------------------------------------------------ shared state
export function blankTexture(r = 0, g = 0, b = 0, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t;
}
export function createContext(engine, mode = 'kit') {
  const g = new Float32Array(G.COUNT * 4);
  const rows = CLUSTER_BASE / DATA_W + 64;
  const data = new Float32Array(DATA_W * rows * 4);
  const tex = new THREE.DataTexture(data, DATA_W, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.name = 'kit:data';
  const vol = new THREE.Data3DTexture(new Uint16Array(16), 4, 1, 1); vol.type = THREE.HalfFloatType; vol.format = THREE.RGBAFormat; vol.needsUpdate = true;
  const black = blankTexture(), white = blankTexture(255, 255, 255, 255);
  // Same format as the screen targets they stand in for, so drivers do not rebuild shaders when those arrive.
  const half = v => { const t = new THREE.DataTexture(new Uint16Array(4).fill(THREE.DataUtils.toHalfFloat(v)), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const hwhite = half(1), hblack = half(0);
  const U = {
    kitG: { value: g }, kitData: { value: tex }, kitVol: { value: vol }, kitShadowMap: { value: null }, kitEnvTex: { value: black },
    kitEnvL: { value: new Float32Array(ENV_LEVELS * 4) }, kitScreenTex: { value: hwhite }, kitPrevVP: { value: new THREE.Matrix4() },
    kitReflTex: { value: black }, kitReflMat: { value: new THREE.Matrix4() }, kitHistTex: { value: hblack },
    kitDepthTex: { value: white }, kitColorTex: { value: black }, kitViewProj: { value: new THREE.Matrix4() }, kitSunMaskTex: { value: white }, kitSunMaskMat: { value: new THREE.Matrix4() },
  };
  const ctx = {
    engine, mode, g, U, data, tex, blank: { vol, black, white, hwhite, hblack }, features: { q: engine.q.level, shadows: 0, taps: 4, env: false, volume: true, screen: false, planar: false, ssr: 0, taa: false },
    key: '', materials: new Set(), units: 16, slots: new Array(MAX_OBJ).fill(null), sunMask: false,
    set(i, x = 0, y = 0, z = 0, w = 0) { const o = i * 4; g[o] = x; g[o + 1] = y; g[o + 2] = z; g[o + 3] = w; },
    get: i => g.subarray(i * 4, i * 4 + 4),
    put(i, x = 0, y = 0, z = 0, w = 0) { const o = i * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; },
    flush() { tex.needsUpdate = true; },
    allocSlot() { let i = ctx.slots.indexOf(null); if (i < 0) return 0; ctx.slots[i] = true; return i + 1; },
    freeSlot(s) { if (s > 0) ctx.slots[s - 1] = null; },
    writeSample(s, smp) {
      if (!s) return; const o = OBJ_BASE + (s - 1) * OBJ_TEXELS, h = smp.sh;
      for (let i = 0; i < 4; i++) ctx.put(o + i, h[i * 3], h[i * 3 + 1], h[i * 3 + 2], 0);
      const keys = (smp.keys || []).slice(0, MAX_KEYS);
      // In host mode an engine-made sample would double the host's own lights, so it is ignored there too.
      ctx.put(o + 4, smp.sun ?? 1, smp.spec ?? 1, keys.length, smp.live ? 1 : 0);
      if (smp.rim) ctx.put(o + 5, smp.rim[0], smp.rim[1], smp.rim[2], 1); else ctx.put(o + 5);
      keys.forEach((k, i) => { const d = k.dir.isVector3 ? k.dir.toArray() : k.dir, l = Math.hypot(d[0], d[1], d[2]) || 1, c = rgb(k.col); ctx.put(o + 6 + i * 2, d[0] / l, d[1] / l, d[2] / l, 0); ctx.put(o + 7 + i * 2, c[0], c[1], c[2], 0); });
      ctx.dirty = true;
    },
    setFeatures(f) {
      Object.assign(ctx.features, f);
      const key = JSON.stringify(ctx.features) + (ctx.sunMask ? 'm' : '') + (ctx.cutaway ? 'c' : '') + ctx.mode;
      if (key === ctx.key) return; ctx.key = key;
      for (const m of ctx.materials) refresh(m);
    },
    dispose() { tex.dispose(); vol.dispose(); black.dispose(); white.dispose(); hwhite.dispose(); hblack.dispose(); ctx.materials.clear(); },
  };
  ctx.set(G.TIME, 0, 0, 1, 0); ctx.set(G.MISC, 0, 0, 64, 0); ctx.set(G.SCREEN, 1, 1, 0.1, 1000); ctx.set(G.CONTACT, -1, 0, 1, 0); ctx.set(G.REFL2, 1, 1);
  ctx.set(G.GRID, 0, 0, 0, 1); ctx.set(G.GRIDN, 1, 1, 1, 1); ctx.set(G.VOL1, 1, 1, 1, 0); ctx.set(G.VOL2, 1, 1, 1, 0); ctx.set(G.SUN, 0, 1, 0, 0);
  ctx.set(G.FOG2, 0, 0, 0, 8); ctx.set(G.CHARKEY, 0, 1, 0, 0); ctx.set(G.ENV, 1, 0, 0, ENV_LEVELS - 1);
  ctx.setFeatures({});
  return ctx;
}

// ------------------------------------------------------------------ defines
function definesFor(ctx, st, m) {
  const f = ctx.features, h = st.hooks, d = { KIT_Q: f.q };
  const host = ctx.mode === 'host' && !st.custom;
  if (ctx.mode === 'host') d.KIT_HOST = '';
  if (f.taa) d.KIT_TAA = '';
  if (h.character) d.KIT_CHAR = '';
  if (h.assist === false) d.KIT_NOASSIST = '';
  if (f.debug && !st.custom) d.KIT_DEBUG = '';
  if (h.backLight) d.KIT_BACKLIGHT = '';
  if (m.blending === THREE.AdditiveBlending) d.KIT_ADDITIVE = '';
  let used = 1 + (h.samplers ?? Object.values(st.uniforms || {}).filter(u => u?.value?.isTexture).length) + (st.bridge || host ? 1 : 0);
  for (const k of MAPS) if (m[k]) used++;
  if (m.isMeshPhysicalMaterial) used++;
  const b = st.bake;
  if (b) {
    d.KIT_BAKED = ''; used += (b.map ? 1 : 0) + (b.dirMap ? 1 : 0) + (b.sunMap ? 1 : 0);
    if (b.sunMap) d.KIT_BAKE_SUNMAP = '';
    if (b.vertex) d.KIT_BAKE_V = ''; else { d.KIT_BAKE_ENC = b.encoding; d.KIT_BAKE_CH = b.channel; }
    if (b.hasDir) d.KIT_BAKE_DIR = ''; if (b.hasSun) d.KIT_BAKE_SUN = '';
  } else if (m.lightMap && !st.custom) d.KIT_BAKED = '';
  const take = n => (used + n <= ctx.units ? ((used += n), true) : false);
  if (h.scene && take(2)) d.KIT_SCENE = '';
  if (h.dither) d.KIT_DITHER = '';
  if (ctx.cutaway && !m.transparent && !h.character && h.cutaway !== false && !(st.custom && !h.cutaway)) d.KIT_CUT = '';
  if (st.vpbr) d.KIT_VPBR = '';
  if (st.vao) d.KIT_VAO = '';
  if (st.vemit) d.KIT_VEMIT = '';
  if (h.depth) d.KIT_DEPTH = '';
  if (st.custom && h.lights === false) return d;
  if (f.volume && take(1)) d.KIT_VOLUME = '';
  if (!host) {
    if (f.shadows && take(1)) { d.KIT_SHADOWS = ''; d.KIT_TAPS = f.taps; }
    if (ctx.sunMask && take(1)) d.KIT_SUNMASK = '';
  }
  if (f.env && (!host || f.hostEnv || h.env) && take(1)) d.KIT_ENV = '';
  if (!host && f.q > 0) {
    const refl = h.reflections !== false && !h.character;
    if (f.screen && !m.transparent && take(1)) d.KIT_SCREEN = '';
    if (refl && f.planar && take(1)) d.KIT_PLANAR = '';
    if (refl && f.ssr && d.KIT_SCREEN !== undefined && take(1)) d.KIT_SSR = f.ssr;
  }
  return d;
}
function refresh(m) {
  const st = m[STATE]; if (!st) return;
  const d = { ...(m.defines || {}) };
  for (const k in d) if (k.startsWith('KIT_')) delete d[k];
  m.defines = Object.assign(d, st.hooks.defines || {}, definesFor(st.ctx, st, m));
  st.rev++; m.needsUpdate = true;
}

// ------------------------------------------------------------------ shader assembly
const sub = (src, a, b) => { if (!src.includes(a)) { console.warn('kit: shader anchor missing:', a); return src; } return src.replace(a, () => b); };

const BAKE_V_PARS = `
#ifdef KIT_BAKED
#ifdef KIT_BAKE_V
attribute vec4 bakeLight; varying vec4 vKitBake;
#ifdef KIT_BAKE_DIR
attribute vec3 bakeDir; varying vec3 vKitBakeD;
#endif
#elif defined(KIT_BAKE_CH)
#if KIT_BAKE_CH == 1
#ifndef USE_UV1
attribute vec2 uv1;
#endif
#define KIT_BAKE_UV uv1
#elif KIT_BAKE_CH == 2
#ifndef USE_UV2
attribute vec2 uv2;
#endif
#define KIT_BAKE_UV uv2
#elif KIT_BAKE_CH == 3
#ifndef USE_UV3
attribute vec2 uv3;
#endif
#define KIT_BAKE_UV uv3
#else
#define KIT_BAKE_UV uv
#endif
varying vec2 vKitBakeUv;
#endif
#endif
`;
const BAKE_V = `
#ifdef KIT_BAKE_V
vKitBake = bakeLight;
#ifdef KIT_BAKE_DIR
vKitBakeD = bakeDir;
#endif
#elif defined(KIT_BAKE_CH)
vKitBakeUv = KIT_BAKE_UV;
#endif
`;
const BAKE_F_PARS = `
#ifdef KIT_BAKED
uniform vec4 kitBakeP;
#ifdef KIT_BAKE_V
varying vec4 vKitBake;
#ifdef KIT_BAKE_DIR
varying vec3 vKitBakeD;
#endif
#elif defined(KIT_BAKE_CH)
varying vec2 vKitBakeUv; uniform sampler2D kitBakeMap;
#ifdef KIT_BAKE_SUNMAP
uniform sampler2D kitBakeSunMap;
#endif
#ifdef KIT_BAKE_DIR
uniform sampler2D kitBakeDirMap;
#endif
vec3 kitDecodeBake(vec4 c){
#if KIT_BAKE_ENC == 1
  return c.rgb * c.rgb * kitBakeP.x;
#elif KIT_BAKE_ENC == 2
  return (exp2(c.rgb * 14.0) - 1.0) / 256.0 * kitBakeP.x;
#elif KIT_BAKE_ENC == 3
  return c.rgb * c.a * kitBakeP.x;
#else
  return c.rgb * kitBakeP.x;
#endif
}
#endif
void kit_readBake(inout KitSurface s){
  s.baked = 1.0; kit_bakeAO = kitBakeP.y;
#ifdef KIT_BAKE_V
  s.bakeE = vKitBake.rgb * kitBakeP.x;
#ifdef KIT_BAKE_DIR
  s.bakeD = vKitBakeD;
#endif
#ifdef KIT_BAKE_SUN
  s.sunVis = vKitBake.a;
#endif
#elif defined(KIT_BAKE_CH)
  s.bakeE = kitDecodeBake(texture(kitBakeMap, vKitBakeUv));
#ifdef KIT_BAKE_DIR
  vec4 bd = texture(kitBakeDirMap, vKitBakeUv); s.bakeD = bd.xyz * 2.0 - 1.0;
#if defined(KIT_BAKE_SUN) && !defined(KIT_BAKE_SUNMAP)
  s.sunVis = bd.a;
#endif
#endif
#ifdef KIT_BAKE_SUNMAP
  s.sunVis = texture(kitBakeSunMap, vKitBakeUv).r;
#endif
#endif
}
#endif
`;

const VPBR_V_PARS = `
#ifdef KIT_VPBR
attribute vec4 kitPbr; varying vec4 vKitPbr;
#endif
#ifdef KIT_VAO
varying float vKitAo;
#endif
`;
const VPBR_V = `
#ifdef KIT_VPBR
vKitPbr = kitPbr;
#endif
#ifdef KIT_VAO
#ifdef USE_COLOR_ALPHA
vKitAo = color.a;
#else
vKitAo = 1.0;
#endif
#endif
`;
const VPBR_F_PARS = `
#ifdef KIT_VPBR
varying vec4 vKitPbr;
#endif
#ifdef KIT_VAO
varying float vKitAo;
#endif
#if defined(KIT_VPBR) || defined(KIT_VEMIT)
uniform vec4 kitVP; // emission gain, roughness scale, metalness scale, share of albedo kept under emission
#endif
`;
function vertexCode(src, h, varyings, depth) {
  let pars = '', body = '', pre = '';
  const needLib = !!(h.vertex || h.world || h.vertexLib);
  if (needLib) pars += '#define KIT_VERTEX\n' + (depth ? '#define KIT_SHADOWPASS\n' : '') + VERTEX_LIB;
  if (varyings) { pars += '\nvarying vec2 vKitUv; varying vec3 vKitWorld; varying vec3 vKitLocal;\n' + (depth ? '' : BAKE_V_PARS + VPBR_V_PARS); }
  if (h.vertexPars) pars += '\n' + h.vertexPars + '\n';
  if (!pars) return src;
  if (!src.includes('#include <project_vertex>')) return src;
  src = sub(src, '#include <common>', '#include <common>\n' + pars);
  if (depth && h.vertex) pre = '#ifndef USE_DISPLACEMENTMAP\n#include <beginnormal_vertex>\n#include <morphnormal_vertex>\n#include <skinnormal_vertex>\n#endif\n';
  if (h.vertex) body += `{\n${h.vertex}\n}\n`;
  if (varyings) body += 'vKitUv = uv; vKitLocal = transformed;\n' + (depth ? '' : BAKE_V + VPBR_V);
  let proj = THREE.ShaderChunk.project_vertex;
  if (h.vao && !depth) src = src.replace('#include <color_vertex>', '#include <color_vertex>\n#if defined( USE_COLOR_ALPHA )\nvColor.a = 1.0;\n#endif');
  if (h.world || varyings) {
    proj = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
#endif
vec4 kitWP = modelMatrix * mvPosition;
${h.world ? `{ vec4 worldPosition = kitWP;\n${h.world}\nkitWP = worldPosition; }` : ''}
${varyings ? 'vKitWorld = kitWP.xyz;' : ''}
mvPosition = viewMatrix * kitWP;
gl_Position = projectionMatrix * mvPosition;
`;
    if (h.world) src = src.replace('#include <worldpos_vertex>', THREE.ShaderChunk.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', 'worldPosition = kitWP;'));
  }
  return sub(src, '#include <project_vertex>', pre + body + proj);
}

const hookFns = h => `
void kit_hookDirect(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular){
${h.direct || 'kitBRDF(s, l, diffuse, specular);'}
}
void kit_hookIndirect(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular){
${h.indirect || 'kitAmbient(s, i, diffuse, specular);'}
}
void kit_hookSurface(inout KitSurface s){
${h.surface || ''}
}
#ifdef KIT_DEPTH
void kit_hookDepth(KitSurface s, inout vec3 P){
${h.depth || ''}
}
#endif
void kit_hookOutput(KitSurface s, inout vec3 color, inout float alpha){
${h.output || ''}
}
`;

const SETUP = `
kit_begin();
mat3 kitV2W = transpose(mat3(viewMatrix));
vec3 kitP = cameraPosition + kitV2W * (-vViewPosition);
#ifdef KIT_VARYINGS
kitP = vKitWorld;
#endif
#ifdef KIT_CUT
kitApplyCutaway(kitP);
#endif
#ifdef STANDARD
KitSurface kitS = kitSurface(kitP, normalize(kitV2W * normal), diffuseColor.rgb, roughnessFactor, metalnessFactor);
kitS.rough = clamp(roughnessFactor + geometryRoughness, 0.03, 1.0);
#ifdef IOR
kitS.specular = material.specularColor.g / 0.04;
#endif
#ifdef USE_CLEARCOAT
kit_lobe.xy = vec2(material.clearcoat, material.clearcoatRoughness);
#endif
#ifdef USE_SHEEN
kit_sheen = vec4(material.sheenColor, material.sheenRoughness);
#endif
#elif defined(KIT_PHONG)
KitSurface kitS = kitSurface(kitP, normalize(kitV2W * normal), diffuseColor.rgb, clamp(sqrt(2.0 / (shininess + 2.0)), 0.1, 1.0), 0.0);
kitS.specular = clamp(max(specular.r, max(specular.g, specular.b)) * 12.0, 0.0, 2.0) * specularStrength;
#else
KitSurface kitS = kitSurface(kitP, normalize(kitV2W * normal), diffuseColor.rgb, 0.9, 0.0);
kitS.specular = 0.5;
#endif
kitS.Ng = normalize(kitV2W * nonPerturbedNormal);
kitS.V = isOrthographic ? kitV2W[2] : normalize(cameraPosition - kitP);
kitS.alpha = diffuseColor.a; kitS.emissive = totalEmissiveRadiance * kitGlow();
#ifdef USE_AOMAP
kitS.ao = (texture2D(aoMap, vAoMapUv).r - 1.0) * aoMapIntensity + 1.0;
#endif
#ifdef KIT_LOBES
kit_lobe.zw = kitLobes.xy; kitS.thickness = kitLobes.z;
#endif
#ifdef KIT_VAO
kitS.ao *= vKitAo;
#endif
#ifdef KIT_VPBR
kitS.rough = clamp(vKitPbr.x * kitVP.y, 0.03, 1.0); kitS.metal = clamp(vKitPbr.y * kitVP.z, 0.0, 1.0);
kitS.emissive += kitS.albedo * vKitPbr.z * kitVP.x * kitGlow(); kitS.albedo *= mix(1.0, kitVP.w, clamp(vKitPbr.z, 0.0, 1.0));
kitS.ao *= 1.0 - clamp(vKitPbr.w, 0.0, 1.0);
#elif defined(KIT_VEMIT)
kitS.emissive += kitS.albedo * kitVP.x * kitGlow(); kitS.albedo *= kitVP.w;
#endif
#ifdef KIT_BAKED
kit_readBake(kitS);
#if defined(USE_LIGHTMAP) && !defined(KIT_BAKE_V) && !defined(KIT_BAKE_CH)
kitS.bakeE = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
#endif
#endif
kit_hookSurface(kitS);
kitS.N = kitNorm(kitS.N); kitS.rough = clamp(kitS.rough, 0.03, 1.0);
#ifdef KIT_DITHER
if (kitS.alpha < kitNoise()) discard;
kitS.alpha = 1.0;
#endif
#ifdef KIT_DEPTH
{ vec3 dp = kitS.P; kit_hookDepth(kitS, dp); kitS.P = dp; vec4 dc = kitViewProj * vec4(dp, 1.0); gl_FragDepth = clamp(dc.z / dc.w * 0.5 + 0.5, 0.0, 1.0); }
#endif
`;

const MAIN_KIT = `
${SETUP}
{
  vec3 kd, ks; kitShadeSplit(kitS, kd, ks);
  reflectedLight.directDiffuse = kd; reflectedLight.directSpecular = ks;
}
totalEmissiveRadiance = kitS.emissive; diffuseColor.a = kitS.alpha;
vec3 geometryNormal = mat3(viewMatrix) * kitS.N;
vec3 geometryViewDir = mat3(viewMatrix) * kitS.V;
vec3 geometryPosition = -vViewPosition;
vec3 geometryClearcoatNormal = geometryNormal;
`;

const DEBUG = `
#ifdef KIT_DEBUG
{ int dv = int(KG_MISC.y + 0.5); float ex = 1.0 / max(KG_TIME.z, 1e-3);
  if (dv == 1) outgoingLight = kitS.albedo * ex * 0.8;
  else if (dv == 2) outgoingLight = (kitS.N * 0.5 + 0.5) * ex * 0.8;
  else if (dv == 3) outgoingLight = vec3(kitS.rough) * ex * 0.8;
  else if (dv == 4) { KitSurface q = kitS; q.albedo = vec3(0.5); q.metal = 0.0; q.specular = 0.0; q.emissive = vec3(0.0); outgoingLight = kitShade(q); }
  else if (dv == 5) outgoingLight = kit_dbgE * KIT_INV_PI * 0.5;
  else if (dv == 6) { float a = kitS.ao * kit_scr.r; outgoingLight = vec3(0.18 * pow(a * 2.0, 2.6)) * ex; }
  else if (dv == 7) outgoingLight = vec3(0.18 * pow(kitSunShadow(kitS.P, kitS.Ng) * 2.0, 2.6)) * ex;
  else if (dv == 8) { kit_cascade = -1.0; kit_sunShadow2(kitS.P, kitS.Ng); outgoingLight = (kit_cascade < 0.0 ? vec3(0.2) : kit_cascade < 0.5 ? vec3(1,0.2,0.2) : kit_cascade < 1.5 ? vec3(0.2,1,0.2) : kit_cascade < 2.5 ? vec3(0.2,0.4,1) : vec3(1,1,0.2)) * ex * 0.5; }
  else if (dv == 9) { int n = kitLightCount(kitS.P), c = 0; for (int i = 0; i < n; i++) { if (kit_lightIndex(i) < 0) break; c++; } outgoingLight = mix(vec3(0,0,0.3), vec3(1,0.1,0), float(c) / 12.0) * ex; }
}
#endif
`;

// Host lighting: three's loop feeds the hooks.
const HOST_PARS = `
KitSurface kitS;
void kit_hostDirect(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial pm, inout ReflectedLight rl){
  if (!dl.visible) return;
  KitLight l = kit_noLight();
  l.L = normalize(dl.direction * mat3(viewMatrix)); l.color = dl.color; l.unshadowed = dl.color; l.type = KIT_POINT; l.dist = 5.0;
  if (dot(l.L, KG_SUN.xyz) > 0.999) { l.type = KIT_SUN; l.dist = 1e4; l.shadow = kitS.sunVis * ((kit_obj > 0 && !kit_objLive) ? kit_o0.x : 1.0); l.color *= l.shadow; }
  else if (kitS.baked > 0.5 && kit_hostBaked > 0.5) l.diffuse = 0.0;
  kit_hookDirect(kitS, l, rl.directDiffuse, rl.directSpecular);
}
#undef RE_Direct
#define RE_Direct kit_hostDirect
`;
const HOST_END = `
{
  bool own = kit_obj > 0 && !kit_objLive;
  if (own) { int n = kitLightCount(kitS.P); for (int i = 0; i < KIT_N(4); i++) { if (i >= kit_nKeys) break; KitLight l; kit_evalKey(i, l); kit_hookDirect(kitS, l, reflectedLight.directDiffuse, reflectedLight.directSpecular); } }
  KitIndirect ki = kitGatherIndirect(kitS);
  bool field = own || kitS.baked > 0.5 || kit_inVol > 0.5;
  if (!field) { ki.E = irradiance; ki.dir = vec3(0.0); }
  #ifndef KIT_ENV
  vec3 hr = radiance;
  if (field) {
    float hl = kitLum(irradiance), ol = kitLum(ki.E);
    hr = hl > 1e-4 ? hr * clamp(ol / hl, 0.0, 4.0) : ki.radiance;
    if (kitLum(radiance) <= 1e-5) hr = ki.radiance;
  }
  ki.radiance = hr * (kit_obj > 0 ? kit_o0.y : 1.0);
  #endif
  kit_hookIndirect(kitS, ki, reflectedLight.indirectDiffuse, reflectedLight.indirectSpecular);
  if (kit_char && kit_obj > 0) { vec4 o = kitFetch(kit_obj + 5); if (o.w > 0.5) reflectedLight.indirectSpecular += o.rgb * pow(1.0 - kitSat(dot(kitS.Ng, kitS.V)), 4.0) * KIT_INV_PI * 2.0 * (0.35 + 0.65 * kitS.albedo); }
}
totalEmissiveRadiance = kitS.emissive; diffuseColor.a = kitS.alpha;
`;

// Materials carrying somebody else's lighting patch keep three's structure; kit lights enter through RE_Direct.
const BRIDGE_PARS = `
KitSurface kitS; KitIndirect kitI;
void kit_bridge(KitLight l, vec3 gp, vec3 gn, vec3 gv, vec3 gc, PhysicalMaterial pm, inout ReflectedLight rl){
  IncidentLight dl; dl.direction = mat3(viewMatrix) * l.L; dl.visible = true;
  if (l.diffuse == l.specular) { dl.color = l.color * l.diffuse; RE_Direct(dl, gp, gn, gv, gc, pm, rl); return; }
  ReflectedLight t = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0)); dl.color = l.color;
  RE_Direct(dl, gp, gn, gv, gc, pm, t);
  rl.directDiffuse += t.directDiffuse * l.diffuse; rl.directSpecular += t.directSpecular * l.specular;
}
`;
const BRIDGE_DIRECT = `
{
  kitS.N = normalize(kitV2W * geometryNormal); kitS.albedo = material.diffuseColor; kitS.rough = material.roughness; kitS.metal = metalnessFactor;
  kitBeginSurface(kitS);
  #define KIT_CALL(l) kit_bridge(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight)
  if (KG_SUNC.r + KG_SUNC.g + KG_SUNC.b > 0.0) { KitLight l = kitSun(kitS.P, kitS.Ng); l.color *= kitS.sunVis; KIT_CALL(l); }
  if (KG_SUN2C.r + KG_SUN2C.g + KG_SUN2C.b > 0.0) { KitLight l = kit_noLight(); l.L = KG_SUN2.xyz; l.color = KG_SUN2C.rgb; KIT_CALL(l); }
  int kn = kitLightCount(kitS.P);
  for (int ki = 0; ki < KIT_N(24); ki++) { if (ki >= kn) break; KitLight l; if (!kitGetLight(ki, kitS.P, kitS.N, l)) { if (l.type < 0) break; continue; } KIT_CALL(l); }
  kitI = kitGatherIndirect(kitS);
}
`;
const BRIDGE_IND = `
#ifdef RE_IndirectDiffuse
irradiance += kitI.E * kit_scr.r;
#endif
#ifdef RE_IndirectSpecular
radiance += kitI.radiance * kitI.specOcc;
#endif
#ifdef USE_CLEARCOAT
clearcoatRadiance += kitI.radiance;
#endif
`;
const IND_MARK = '#if defined( RE_IndirectDiffuse )';
function bridgeCode(src, lib) {
  const C = THREE.ShaderChunk;
  let begin = C.lights_fragment_begin, at = src.indexOf('#include <lights_fragment_begin>');
  const ms = 'material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;';
  const msFix = ms + '\nmaterial.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / max(material.dfg.x + material.dfg.y, 0.05) - 1.0 );';
  const setup = SETUP.replace('KitSurface kitS =', 'kitS =');
  if (at >= 0) src = src.replace('#include <lights_fragment_begin>', () => setup + begin.replace(ms, msFix).replace(IND_MARK, BRIDGE_DIRECT + IND_MARK));
  else {
    const g = src.indexOf('vec3 geometryPosition'), i = src.indexOf(IND_MARK, g);
    if (g < 0 || i < 0) return null;
    src = (src.slice(0, g) + setup + src.slice(g, i) + BRIDGE_DIRECT + src.slice(i)).replace(ms, msFix);
  }
  // declarations go right before main so that a replaced RE_Direct is the one called
  const mm = /void\s+main\s*\(\s*\)\s*\{/.exec(src); if (!mm) return null;
  src = src.slice(0, mm.index) + lib + BRIDGE_PARS + src.slice(mm.index);
  if (src.includes('#include <lights_fragment_maps>')) src = src.replace('#include <lights_fragment_maps>', () => C.lights_fragment_maps + BRIDGE_IND);
  else { const e = src.indexOf('#include <lights_fragment_end>'); const e2 = e >= 0 ? e : src.indexOf('RE_IndirectDiffuse( irradiance'); if (e2 < 0) return null; const cut = e >= 0 ? e : src.lastIndexOf(IND_MARK, e2); src = src.slice(0, cut) + BRIDGE_IND + src.slice(cut); }
  const fog = '\n#ifdef KIT_ADDITIVE\noutgoingLight *= 1.0 - kitFog(kitS.P).a;\n#else\noutgoingLight = kitApplyFog(clamp(outgoingLight, vec3(0.0), vec3(256.0)), kitS.P);\n#endif\n';
  if (src.includes('#include <opaque_fragment>')) src = src.replace('#include <opaque_fragment>', fog + '#include <opaque_fragment>');
  else src = src.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = kitApplyFog(gl_FragColor.rgb, kitS.P);\n#include <tonemapping_fragment>');
  return src.replace('#include <fog_fragment>', '');
}
const touchesLight = (src, stock) => {
  for (const c of ['lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end', 'lights_physical_pars_fragment', 'aomap_fragment']) if (!src.includes(`#include <${c}>`)) return true;
  const seg = t => t.slice(t.indexOf('#include <lights_physical_fragment>'), t.indexOf('#include <aomap_fragment>') + 30);
  const pre = t => t.slice(t.indexOf('#include <lights_physical_pars_fragment>'), t.indexOf('void main'));
  return seg(src) !== seg(stock) || /RE_Direct|RE_Indirect/.test(pre(src));
};

function fragmentCode(src, st, m, stock) {
  const h = st.hooks, host = st.ctx.mode === 'host';
  let lib = FRAGMENT_LIB + BAKE_F_PARS + VPBR_F_PARS;
  if (st.varyings) lib = '#define KIT_VARYINGS\nvarying vec2 vKitUv; varying vec3 vKitWorld; varying vec3 vKitLocal;\n' + lib;
  if (m.isMeshPhongMaterial) lib = '#define KIT_PHONG\n' + lib;
  if (h.depth) lib += '\nuniform mat4 kitViewProj;\n';
  if (st.lobes) lib += '\n#define KIT_LOBES\nuniform vec4 kitLobes;\n';
  lib += '\n' + (h.pars || '') + '\n' + hookFns(h);
  const out = '\nkit_hookOutput(kitS, outgoingLight, diffuseColor.a);\n';
  if (host) {
    src = sub(src, '#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + lib + 'float kit_hostBaked = ' + (h.hostLightsBaked ? '1.0' : '0.0') + ';\n' + HOST_PARS);
    const setup = SETUP.replace('KitSurface kitS =', 'kitS =') + '\nnormal = mat3(viewMatrix) * kitS.N;\nkitBeginSurface(kitS);\n';
    src = sub(src, '#include <lights_fragment_begin>', setup + THREE.ShaderChunk.lights_fragment_begin);
    src = sub(src, '#include <lights_fragment_end>', HOST_END);
    src = src.replace('#include <aomap_fragment>', '');
    return sub(src, '#include <opaque_fragment>', out + '#include <opaque_fragment>');
  }
  if (st.inner && m.isMeshStandardMaterial && stock && (h.bridge ?? touchesLight(src, stock))) { const b = bridgeCode(src, '#define KIT_BACKLIGHT\n' + lib); if (b) return b; }
  if (!src.includes('#include <lights_fragment_begin>')) return src;
  const anchor = ['#include <lights_physical_pars_fragment>', '#include <lights_lambert_pars_fragment>', '#include <lights_phong_pars_fragment>', '#include <lights_toon_pars_fragment>'].find(a => src.includes(a));
  if (!anchor) return src;
  src = sub(src, anchor, anchor + '\n' + lib);
  // clearcoat and sheen are folded into the kit lobes
  src = src.replace(/#ifdef USE_SHEEN\s*outgoingLight = outgoingLight \+ sheenSpecularDirect \+ sheenSpecularIndirect;\s*#endif/, '')
    .replace(/#ifdef USE_CLEARCOAT\s*float dotNVcc[\s\S]*?#endif/, '');
  src = sub(src, '#include <lights_fragment_begin>', MAIN_KIT);
  src = src.replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <aomap_fragment>', '');
  src = sub(src, '#include <opaque_fragment>', out + DEBUG + 'outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(256.0));\n' + (h.fog === false ? '' : '#ifdef KIT_ADDITIVE\noutgoingLight *= 1.0 - kitFog(kitS.P).a;\n#else\noutgoingLight = kitApplyFog(outgoingLight, kitS.P);\n#endif\n') + (h.keepAlpha ? 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);' : '#include <opaque_fragment>'));
  return src.replace('#include <fog_fragment>', '');
}

// ------------------------------------------------------------------ material params
const COLOR_KEYS = ['color', 'emissive', 'specular', 'sheenColor', 'attenuationColor', 'specularColor'];
const PHYSICAL = ['clearcoat', 'sheen', 'transmission', 'ior', 'iridescence', 'anisotropy', 'specularIntensity', 'thickness'];
const ALIAS = { rough: 'roughness', metal: 'metalness', double: 'side' };

export function toColor(v) { const c = rgb(v); return new THREE.Color().setRGB(c[0], c[1], c[2]); }

const SIDES = { front: THREE.FrontSide, back: THREE.BackSide, double: THREE.DoubleSide };
export function makeStandard(p = {}) {
  if (p.coat !== undefined && p.clearcoat === undefined) p = { ...p, clearcoat: p.coat, clearcoatRoughness: p.coatRough ?? 0.1 };
  const phys = p.physical || PHYSICAL.some(k => p[k] !== undefined && p[k] !== 0 && !(k === 'thickness' && !p.transmission));
  const m = phys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  if (phys) { m.roughness = 0.7; m.metalness = 0; }
  for (let [k, v] of Object.entries(p)) {
    if (v === undefined) continue;
    if (k === 'double' || k === 'doubleSide' || k === 'doubleSided') { if (v) m.side = THREE.DoubleSide; continue; }
    if (k === 'side' && typeof v === 'string') { m.side = SIDES[v] ?? THREE.FrontSide; continue; }
    if (k === 'ormMap') { if (v?.isTexture) { m.aoMap = m.roughnessMap = m.metalnessMap = v; if (p.roughness === undefined) m.roughness = 1; if (p.metalness === undefined) m.metalness = 1; } continue; }
    if ((k === 'map' || k.endsWith('Map')) && v && !v.isTexture) continue;
    if (k === 'thickness' && !p.transmission) continue;
    k = ALIAS[k] && p[ALIAS[k]] === undefined ? ALIAS[k] : k;
    if (k === 'uniforms' || k === 'defines' || !(k in m) || typeof m[k] === 'function' || k.startsWith('is') || k === 'id' || k === 'type' || k === 'version') continue;
    if (COLOR_KEYS.includes(k)) m[k].copy(toColor(v));
    else if (m[k]?.isVector2) Array.isArray(v) ? m[k].fromArray(v) : typeof v === 'number' ? m[k].set(v, v) : m[k].copy(v);
    else if (k === 'userData') Object.assign(m.userData, v);
    else m[k] = v;
  }
  if (p.opacity !== undefined && p.opacity < 1 && p.transparent === undefined) m.transparent = true;
  if (p.avg) m.userData.avg = rgb(p.avg);
  if (p.normalMap?.isTexture && p.normalMap.flipY === false && p.normalScale === undefined && p.normalMap.userData?.kit) m.normalScale.set(1, -1); // glTF-style UVs, as GLTFLoader does
  return m;
}

function setUniform(u, v) {
  const c = u.value;
  if (c?.isColor) c.copy(toColor(v));
  else if (c?.isVector2 || c?.isVector3 || c?.isVector4) Array.isArray(v) || ArrayBuffer.isView(v) ? c.fromArray(v) : c.copy(v);
  else u.value = v;
}

function attachKit(m, st) {
  const prev = m.userData.kit || {};
  const kit = {
    ...prev,
    set(name, v) {
      const un = st.hooks.params?.[name] || name;
      if (st.uniforms[un]) { setUniform(st.uniforms[un], v); return kit; }
      if (name === 'bakeIntensity' || name === 'bakeScale') { if (st.bake) { st.bake[name === 'bakeScale' ? 'scale' : 'intensity'] = v; st.own.kitBakeP.value.x = st.bake.scale * st.bake.intensity; } return kit; }
      if ((name === 'vertexEmissive' || name === 'glow') && st.own.kitVP) { st.own.kitVP.value.x = v; return kit; }
      if (name === 'translucency' || name === 'sss') { if (st.own.kitLobes) st.own.kitLobes.value.x = v; return kit; }
      const k = ALIAS[name] || name;
      if (COLOR_KEYS.includes(k) && m[k]) m[k].copy(toColor(v)); else if (k in m) m[k] = v;
      return kit;
    },
    get(name) { const un = st.hooks.params?.[name] || name; return st.uniforms[un] ? st.uniforms[un].value : m[ALIAS[name] || name]; },
    uniforms: st.uniforms,
    dispose() { m.dispose(); },
    setLight(s) {
      if (!s) { st.ctx.freeSlot(st.slot); st.slot = 0; return kit; }
      if (!st.slot) st.slot = st.ctx.allocSlot();
      st.ctx.writeSample(st.slot, s); return kit;
    },
    // Changing only scale or intensity updates in place.
    setBake(b) {
      const n = resolveBake(b), o = st.bake;
      if (n && o && ['map', 'dirMap', 'sunMap', 'encoding', 'channel', 'vertex', 'hasDir', 'hasSun'].every(k => n[k] === o[k])) { st.bake = n; st.bakeSrc = b; st.own.kitBakeP.value.set(n.scale * n.intensity, n.ao, 0, 0); return kit; }
      st.bakeSrc = b; applyBake(m, st, b); refresh(m); return kit;
    },
  };
  // Non-enumerable so that Material.clone() and toJSON() skip it.
  Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
  return kit;
}
function applyBake(m, st, b) {
  st.bake = resolveBake(b);
  for (const k of ['kitBakeMap', 'kitBakeDirMap', 'kitBakeSunMap', 'kitBakeP']) delete st.own[k];
  if (st.bake) {
    st.own.kitBakeP = { value: new THREE.Vector4(st.bake.scale * st.bake.intensity, st.bake.ao, 0, 0) };
    if (st.bake.sunMap) st.own.kitBakeSunMap = { value: st.bake.sunMap };
    if (st.bake.map) st.own.kitBakeMap = { value: st.bake.map };
    if (st.bake.dirMap) st.own.kitBakeDirMap = { value: st.bake.dirMap };
    st.varyings = true;
  } else if (m.lightMap) st.own.kitBakeP = { value: new THREE.Vector4(1, 0.5, 0, 0) };
}

export function contextOf(engine) {
  const c = engine?.impl?.kitContext || engine?.kitContext;
  if (!c) throw new Error('kit: this engine has no gl lighting context');
  return c;
}

const base = THREE.Material.prototype;
function track(m, st) {
  m[STATE] = st; st.ctx.materials.add(m);
  m.addEventListener('dispose', () => { st.ctx.materials.delete(m); st.ctx.freeSlot(st.slot); st.slot = 0; st.depth?.dispose(); });
}

export function litWith(ctx, material, hooks = {}) {
  const params = material?.isMaterial ? {} : material || {};
  const m = material?.isMaterial ? material : makeStandard(params);
  if (m[STATE]) { if (m[STATE].auto && !hooks.auto) unwrap(m); else return m; }
  const h = { ...hooks };
  if (params.character && h.character === undefined) h.character = true;
  const tr = +(params.translucency ?? params.sss ?? params.through ?? 0) || 0, wrap = params.wrap ?? 0;
  if (tr > 0 && h.backLight === undefined) h.backLight = true;
  const st = { ctx, hooks: h, rev: 0, slot: 0, own: {}, uniforms: h.uniforms || {}, custom: false, auto: !!h.auto, flags: 0 };
  // per-vertex surface values for merged geometry
  const vp = h.vertexPbr ?? params.vertexPbr, ve = h.vertexEmissive ?? params.vertexEmissive;
  st.vpbr = !!vp; st.vemit = !vp && ve !== undefined && ve !== false; st.vao = !!(h.vertexAO ?? params.vertexAO);
  if (st.vao) { h.vao = true; m.vertexColors = true; }
  if (st.vpbr || st.vemit) {
    const o = typeof vp === 'object' && vp ? vp : {};
    st.own.kitVP = { value: new THREE.Vector4(ve === true ? 1 : ve ?? o.emissive ?? 1, o.roughness ?? 1, o.metalness ?? 1, o.keep ?? params.keepAlbedo ?? (st.vemit ? 0 : 1)) };
  }
  if (h.cutaway ?? params.cutaway) st.flags |= 4; else if ((h.cutaway ?? params.cutaway) === false) { st.flags |= 8; h.cutaway = false; }
  if (tr > 0 || wrap > 0) { st.lobes = true; st.own.kitLobes = { value: new THREE.Vector4(tr, wrap, params.thickness ?? 0.5, 0) }; }
  if ((params.receiveShadow ?? h.receiveShadow) === false) st.flags |= 2;
  st.varyings = !!(st.vpbr || st.vao || h.varyings || h.surface || h.pars || h.vertex || h.world || h.vertexPars || h.direct || h.indirect || h.output);
  st.bakeSrc = h.bake || params.bake; applyBake(m, st, st.bakeSrc);
  const src = ['vertexPars', 'vertex', 'world', 'pars', 'surface', 'direct', 'indirect', 'output', 'depth'].map(k => h[k] || '').join('|');
  st.hash = (h.key || '') + ':' + hash(src) + (st.lobes ? 'L' : '') + (st.varyings ? 'V' : '') + (h.fog === false ? 'F' : '') + (h.keepAlpha ? 'A' : '') + (h.hostLightsBaked ? 'B' : '') + (st.vao ? 'O' : '');
  st.bridge = m.onBeforeCompile !== base.onBeforeCompile;
  wrapCompile(m, st);
  const clone = m.clone; st.clone = clone;
  m.clone = function () { const c = clone.call(this); if (st.inner) c.onBeforeCompile = st.inner; if (st.auto) return c; const n = litWith(ctx, c, { ...h, bake: st.bakeSrc }); if (st.lobes && !n[STATE].lobes) { n[STATE].lobes = true; n[STATE].own.kitLobes = { value: st.own.kitLobes.value.clone() }; n[STATE].hash = st.hash; } n[STATE].flags = st.flags; const c2 = n[STATE]; if (st.vpbr || st.vemit || st.vao) { c2.vpbr = st.vpbr; c2.vemit = st.vemit; c2.vao = st.vao; c2.varyings = st.varyings; c2.hash = st.hash; if (st.own.kitVP) c2.own.kitVP = { value: st.own.kitVP.value.clone() }; refresh(n); } return n; };
  track(m, st); attachKit(m, st); refresh(m);
  return m;
}
function wrapCompile(m, st, chained) {
  const h = st.hooks, ctx = st.ctx;
  const inner = chained || (m.onBeforeCompile !== base.onBeforeCompile ? m.onBeforeCompile : null);
  const innerKey = inner ? (m.customProgramCacheKey === st.keyFn ? '' : m.customProgramCacheKey.call(m)) : '';
  st.inner = inner; st.bridge = !!inner;
  st.fn = m.onBeforeCompile = function (sh, r) {
    if (sh.kitBusy) return;
    const stock = sh.fragmentShader;
    if (inner) { sh.kitBusy = true; try { inner.call(this, sh, r); } finally { sh.kitBusy = false; } }
    Object.assign(sh.uniforms, ctx.U, st.own, st.uniforms);
    sh.vertexShader = vertexCode(sh.vertexShader, h, st.varyings, false);
    sh.fragmentShader = fragmentCode(sh.fragmentShader, st, this, inner ? stock : null);
    h.compile?.(sh, r);
  };
  let busy = false; const keyFn = m.customProgramCacheKey;
  st.keyFn = m.customProgramCacheKey = function () { let k = innerKey; if (chained && !busy && keyFn !== base.customProgramCacheKey) { busy = true; try { k = keyFn.call(this); } finally { busy = false; } } return `kit|${ctx.mode}|${st.hash}|${k}`; };
}
// Someone replaced onBeforeCompile after the material was adopted: run theirs first.
export function rewrap(m) { const st = m[STATE]; if (!st || st.custom || !st.fn || m.onBeforeCompile === st.fn) return; wrapCompile(m, st, m.onBeforeCompile); refresh(m); }
function unwrap(m) { const st = m[STATE]; m.onBeforeCompile = st.inner || base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; m.clone = st.clone; drop(m, st); }
function drop(m, st) { st.ctx.materials.delete(m); st.ctx.freeSlot(st.slot); delete m[STATE]; delete m.userData.kit; }

export const lit = (engine, material, hooks) => litWith(contextOf(engine), material, hooks);

// Depth material carrying a family's vertex animation and cut-out.
export function depthFor(m) {
  const st = m[STATE], h = st.hooks;
  if (!(h.vertex || h.world || h.shadow)) return null;
  if (st.depth) return st.depth;
  const d = new THREE.MeshDepthMaterial();
  d.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, st.ctx.U, st.uniforms);
    sh.vertexShader = vertexCode(sh.vertexShader, h, true, true);
    if (h.shadow) sh.fragmentShader = sub(sub(sh.fragmentShader, '#include <common>', `#include <common>\n#define KIT_SHADOWPASS\nvarying vec2 vKitUv; varying vec3 vKitWorld; varying vec3 vKitLocal;\n${COMMON}\n${h.shadowPars || ''}`),
      '#include <alphatest_fragment>', `#include <alphatest_fragment>\n{ float alpha = diffuseColor.a;\n${h.shadow}\n}`);
  };
  d.customProgramCacheKey = () => 'kitdepth|' + st.hash + hash((h.shadow || '') + (h.shadowPars || ''));
  d.defines = { ...(h.defines || {}), KIT_Q: st.ctx.features.q };
  return (st.depth = d);
}

// Unlit built-ins only need the fog.
export function fogWith(ctx, m) {
  if (m[STATE] || ctx.mode === 'host') return m;
  const st = { ctx, hooks: { auto: true, lights: false }, rev: 0, slot: 0, own: {}, uniforms: {}, custom: true, unlit: true, flags: 0 };
  const inner = m.onBeforeCompile !== base.onBeforeCompile ? m.onBeforeCompile : null, innerKey = inner ? m.customProgramCacheKey() : '';
  const fogOnly = FRAGMENT_LIB.slice(FRAGMENT_LIB.indexOf('// ---- atmosphere'), FRAGMENT_LIB.indexOf('// ---- copies'));
  m.onBeforeCompile = function (sh, r) {
    if (inner) inner.call(this, sh, r);
    Object.assign(sh.uniforms, ctx.U);
    if (!sh.vertexShader.includes('#include <fog_vertex>') || !sh.fragmentShader.includes('#include <fog_fragment>')) return;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitFogW;').replace('#include <fog_vertex>', 'vKitFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitFogW;\n' + COMMON + fogOnly)
      .replace('#include <fog_fragment>', m.fog === false ? '' : '#ifdef KIT_ADDITIVE\ngl_FragColor.rgb *= 1.0 - kitFog(vKitFogW).a;\n#else\ngl_FragColor.rgb = kitApplyFog(gl_FragColor.rgb, vKitFogW);\n#endif');
  };
  m.customProgramCacheKey = () => 'kitfog|' + innerKey;
  track(m, st); refresh(m);
  return m;
}

const SHADER_OPTS = ['assist', 'cutaway', 'scene', 'lights', 'character', 'backLight', 'reflections', 'samplers', 'params', 'hooks', 'receiveShadow', 'castShadow'];
export function shaderWith(ctx, p) {
  const o = { ...p }, h = {};
  for (const k of SHADER_OPTS) { if (k in o) h[k] = o[k]; delete o[k]; }
  const user = o.uniforms || {};
  let fs = o.fragmentShader || 'void main(){ gl_FragColor = vec4(1.0); }', vs = o.vertexShader || 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const hostOut = !!ctx.embedded;
  let lib = FRAGMENT_LIB;
  if (hostOut) {
    // Drawn by a host renderer: follow its tone mapping and output colour space.
    lib = lib.replace('return KG_MISC.x > 0.5 ? kit_aces(c) : c;', `
#ifdef TONE_MAPPING
c = toneMapping(c);
#endif
return linearToOutputTexel(vec4(c, 1.0)).rgb;`);
  }
  const hooks = h.hooks ? hookFns(h.hooks) : hookFns({});
  fs = fs.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void kit_main()') + '\nvoid main(){ kit_begin(); kit_main(); }\n';
  const m = new THREE.ShaderMaterial({ ...o, uniforms: { ...ctx.U, ...user }, vertexShader: '#define KIT_VERTEX\n' + VERTEX_LIB + '\n' + vs, fragmentShader: lib + '\n' + (h.hooks?.pars || '') + hooks + '\n' + fs });
  const st = { ctx, hooks: h, rev: 0, slot: 0, own: {}, uniforms: user, custom: true, flags: (h.receiveShadow === false ? 2 : 0) | (h.cutaway ? 4 : 0) };
  track(m, st); attachKit(m, st); refresh(m);
  return m;
}
export const kitShader = (engine, p) => shaderWith(contextOf(engine), p);
