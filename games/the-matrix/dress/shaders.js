// The two materials everything is drawn with. Both extend MeshStandardMaterial so they receive
// the renderer's lights, shadows, bounce light and reflections.
import * as THREE from '../vendor/three.module.min.js';
import { KIT } from './catalog.js';
import { TUNE } from './tuning.js';

const f = v => (+v).toFixed(4);
const inc = n => `#include <${n}>`;
const after = (s, n, code) => s.replace(inc(n), () => inc(n) + '\n' + code);
const swap = (s, n, code) => s.replace(inc(n), () => code);

// The renderer's shared uniforms, declared early. Guarded by its own macro so either order works.
let COMMON = null;
async function common() {
  if (COMMON !== null) return COMMON;
  try { COMMON = (await import('../gfx/shaders.js')).COMMON || ''; } catch { COMMON = ''; }
  return COMMON;
}
export const prepareShaders = common;
const head = () => (COMMON ? `#ifdef MX\n${COMMON}\n#define DR_MX\n#endif\n` : '');

function own(m, key, fn) {
  m.onBeforeCompile = fn;
  m.customProgramCacheKey = () => 'dress:' + key;
  // These surfaces carry their own wear and grime, and atlases take no parallax.
  m.userData.pom = false; m.userData.finish = false; m.userData.dress = true; m.userData.character = false;
  return m;
}

// Holds loud hues and bright whites to the film's restrained palette. k is 0..1.
const MUTE = /* glsl */`
vec3 drMute(vec3 c, float k){
  if (k <= 0.0) return c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 g = sqrt(max(c, vec3(0.0)));
  float hi = max(g.r, max(g.g, g.b)), ch = hi - min(g.r, min(g.g, g.b));
  float loud = smoothstep(${f(TUNE.muteSat[0])}, ${f(TUNE.muteSat[1])}, ch / max(hi, 0.001)) * smoothstep(0.06, 0.18, ch);
  c = mix(c, vec3(l), k * mix(${f(TUNE.muteChroma[0])}, ${f(TUNE.muteChroma[1])}, loud));
  if (l > ${f(TUNE.muteKnee)}) c *= mix(1.0, (${f(TUNE.muteKnee)} + (l - ${f(TUNE.muteKnee)}) * ${f(TUNE.muteSlope)}) / l, k);
  return c;
}
`;

// ------------------------------------------------------------------ clutter
const INNER = 1 - 2 * KIT.gutter;

const KIT_VPARS = /* glsl */`
attribute vec4 drCol;
attribute vec4 drSurf; // cell + 64 * restraint in thirds, roughness, metalness, wear
attribute vec4 drItem;
uniform vec4 drView; // camera xyz, distance scale
varying vec4 vDrCol;
varying vec4 vDrSurf;
varying vec2 vDrUv;
varying vec2 vDrUp;    // facing up, restraint
vec3 drLin(vec3 c){ return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
const KIT_VERT = /* glsl */`
vDrCol = vec4(drLin(drCol.rgb), drCol.a);
float drCell = floor(drSurf.x * 255.0 + 0.5), drM = floor(drCell / 64.0);
vDrSurf = vec4(drCell - drM * 64.0, drSurf.yzw);
vDrUv = uv;
vDrUp = vec2(normalize(mat3(modelMatrix) * objectNormal).y, drM / 3.0);
if (drItem.w > 0.0) {
  float drD = distance(drItem.xyz, drView.xyz), drR = drItem.w * drView.w;
  float drK = 1.0 - smoothstep(drR * ${f(1 - TUNE.fadeShare)}, drR, drD);
  transformed = drItem.xyz + (transformed - drItem.xyz) * drK;
}
`;
const KIT_FPARS = /* glsl */`
varying vec4 vDrCol;
varying vec4 vDrSurf;
varying vec2 vDrUv;
varying vec2 vDrUp;
uniform vec4 drLook; // grime, wear, wet, occlusion
uniform vec4 drTint; // rgb multiplier, bump
float drAO = 1.0;
` + MUTE;
const KIT_SAMPLE = /* glsl */`
vec3 drN; float drH;
{
  float cell = floor(vDrSurf.x + 0.5);
  bool tile = cell < ${f(KIT.surf - 0.5)};
  vec2 c = vec2(mod(cell, ${f(KIT.grid)}), floor(cell / ${f(KIT.grid)}));
  vec2 t = tile ? fract(vDrUv) : clamp(vDrUv, 0.002, 0.998);
  float k = ${f(INNER / KIT.grid)};
  vec2 auv = (c + ${f(KIT.gutter)} + vec2(t.x, 1.0 - t.y) * ${f(INNER)}) / ${f(KIT.grid)};
  vec2 dx = dFdx(vDrUv) * k, dy = dFdy(vDrUv) * k;
  // keep the footprint inside the gutter
  float lim = ${f(KIT.gutter / KIT.grid * 1.5)};
  float gl = max(length(dx), length(dy));
  if (gl > lim) { dx *= lim / gl; dy *= lim / gl; }
  vec3 tc = textureGrad(map, auv, dx, dy).rgb;
  vec3 tn = textureGrad(normalMap, auv, dx, dy).rgb;
  vec3 to = textureGrad(roughnessMap, auv, dx, dy).rgb;
  drN = vec3(tn.xy * 2.0 - 1.0, 1.0); drH = tn.z;
  vec3 alb; float rgh, met;
  if (tile) {
    alb = vDrCol.rgb * min(tc * 4.0, vec3(2.6));
    rgh = vDrSurf.y + (to.g - 0.5) * 0.9;
    met = vDrSurf.z;
    // chipped edges
    float w = vDrSurf.w * drLook.y;
    if (w > 0.01) {
      float chip = smoothstep(0.5, 0.75, w * 0.85 + (drH - 0.5) * 0.9 + (to.g - 0.5) * 0.6);
      bool painted = abs(cell - 1.0) < 0.5 || abs(cell - 21.0) < 0.5 || abs(cell - 18.0) < 0.5;
      if (painted) { chip *= 0.75; alb = mix(alb, vec3(0.30, 0.29, 0.28), chip); met = mix(met, 1.0, chip); rgh = mix(rgh, 0.42, chip); }
      else { alb = mix(alb, min(alb * 1.45 + 0.03, vec3(0.8)), chip * 0.7); rgh = mix(rgh, met > 0.5 ? rgh * 0.7 : min(rgh + 0.1, 1.0), chip); }
    }
  } else {
    alb = vDrCol.rgb * tc; rgh = to.g * vDrSurf.y; met = to.b * vDrSurf.z;
  }
  alb = drMute(alb, vDrUp.y * (1.0 - 0.7 * met));
  // in grimy places clean whites and loud colours are dulled
  float age = clamp(drLook.x * 1.6, 0.0, 0.8);
  float lumA = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  alb = mix(alb, vec3(lumA), age * 0.35 * (1.0 - met));
  alb *= 1.0 - age * 0.5 * smoothstep(0.1, 0.6, lumA) * (1.0 - met);
  float ao = mix(1.0, vDrCol.a, drLook.w) * to.r;
  // grime gathers in creases and recesses
  float g = clamp(drLook.x * ((1.0 - ao) * 1.1 + (tile ? (0.5 - drH) * 0.6 : 0.0) + 0.15), 0.0, 0.7);
  alb = mix(alb, alb * vec3(0.5, 0.46, 0.4), g);
  rgh = mix(rgh, 0.9, g * 0.6); met *= 1.0 - g * 0.6;
  float wet = drLook.z;
  #ifdef DR_MX
  wet = max(wet, MX_TIME.y);
  #endif
  if (wet > 0.001) {
    float wk = wet * mix(0.55, 1.0, smoothstep(-0.5, 0.3, vDrUp.x));
    float por = (1.0 - met) * smoothstep(0.3, 0.9, rgh);
    alb *= mix(1.0, 0.55, wk * por);
    rgh = mix(rgh, min(rgh, mix(0.14, 0.3, por)), wk);
  }
  diffuseColor.rgb *= alb * drTint.rgb;
  drAO = ao;
  drRgh = clamp(rgh, 0.05, 1.0); drMet = clamp(met, 0.0, 1.0);
  drN.xy *= drTint.w;
}
`;
const KIT_NORMAL = /* glsl */`
{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(vDrUv), s1 = dFdy(vDrUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det > 1e-30 ? inversesqrt(det) : 0.0;
  drN.z = sqrt(max(1.0 - dot(drN.xy, drN.xy), 0.05));
  normal = normalize(mat3(T * sc, B * sc, normal) * drN);
}
`;
const KIT_AO = /* glsl */`
reflectedLight.indirectDiffuse *= drAO;
reflectedLight.directDiffuse *= mix(1.0, drAO, 0.3);
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), drAO, material.roughness);
`;

export function kitMaterial(tex, look = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex.c, normalMap: tex.n, roughnessMap: tex.o, roughness: 0.6, metalness: 0 });
  m.name = 'dress_kit';
  const U = {
    drView: { value: new THREE.Vector4(0, 0, 0, 1) },
    drLook: { value: new THREE.Vector4(look.grime ?? TUNE.grime, look.wear ?? TUNE.wear, look.wet ?? 0, TUNE.aoStrength) },
    drTint: { value: new THREE.Vector4(...(look.tint || [1, 1, 1]), look.bump ?? TUNE.bump) },
  };
  m.userData.surface = 'metal';
  Object.defineProperty(m, 'dressU', { value: U });
  return own(m, 'kit', sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = after(after(sh.vertexShader, 'common', KIT_VPARS), 'begin_vertex', KIT_VERT);
    let s = after(sh.fragmentShader, 'common', head() + KIT_FPARS);
    s = swap(s, 'map_fragment', 'float drRgh, drMet;\n' + KIT_SAMPLE);
    s = swap(s, 'roughnessmap_fragment', 'float roughnessFactor = drRgh;');
    s = swap(s, 'metalnessmap_fragment', 'float metalnessFactor = drMet;');
    s = swap(s, 'normal_fragment_begin', '#define MX_NOTBN\n' + inc('normal_fragment_begin'));
    s = swap(s, 'normal_fragment_maps', KIT_NORMAL);
    s = swap(s, 'aomap_fragment', KIT_AO);
    sh.fragmentShader = s;
  });
}

// Shadow pass that follows the same shrinking.
export function kitDepth(m) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    sh.uniforms.drView = m.dressU.drView;
    sh.vertexShader = after(after(sh.vertexShader, 'common', 'attribute vec4 drItem; uniform vec4 drView;'), 'begin_vertex', `
if (drItem.w > 0.0) { float drR = drItem.w * drView.w; transformed = drItem.xyz + (transformed - drItem.xyz) * (1.0 - smoothstep(drR * ${f(1 - TUNE.fadeShare)}, drR, distance(drItem.xyz, drView.xyz))); }`);
  };
  d.customProgramCacheKey = () => 'dress:depth';
  return d;
}

// ------------------------------------------------------------------ decals
// One premultiplied pass covers three kinds of mark:
//   0 paint  lit colour laid over the surface
//   1 stain  darkens what is already drawn, so the surface keeps its own texture and light
//   2 gloss  a stain with a sheen on top
const DEC_VPARS = /* glsl */`
attribute vec4 drTan;   // tangent, handedness
attribute vec4 drCol;   // tint, opacity
attribute vec4 drPar;   // kind + 4 * restraint in thirds, metal or gloss, relief, sink in metres
attribute vec4 drBase;  // albedo under the mark, fade distance / 255
uniform vec4 drView;
uniform vec4 drPom;     // fade distance, reach per metre, on
varying vec4 vDrTan;
varying vec4 vDrCol;
varying vec4 vDrPar;
varying vec4 vDrBase;
varying float vDrMute;
vec3 drLin(vec3 c){ return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
const DEC_VERT = /* glsl */`
vDrTan = vec4(normalize(normalMatrix * drTan.xyz), drTan.w);
vDrCol = vec4(drLin(drCol.rgb), drCol.a);
float drM = floor((drPar.x + 0.5) / 4.0);
vDrPar = vec4(drPar.x - drM * 4.0, drPar.yzw); vDrMute = drM / 3.0;
float drFade = drBase.a * 255.0 * drView.w;
vDrBase = vec4(drLin(drBase.rgb), drFade > 0.0 ? 1.0 - smoothstep(drFade * 0.7, drFade, distance((modelMatrix * vec4(transformed, 1.0)).xyz, drView.xyz)) : 1.0);
`;
// Over parallax relief the visible surface lies below the polygon. Slide the mark to where that
// sunken point projects, keeping the depth of the polygon itself.
const DEC_PROJ = /* glsl */`
if (drPar.w > 0.0 && drPom.z > 0.0) {
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz, wn = normalize(mat3(modelMatrix) * objectNormal);
  vec3 D = wp - cameraPosition; float dl = length(D); D /= max(dl, 1e-4);
  float c = -dot(D, wn);
  float reach = clamp(drPar.w * drPom.y, min(5.0, drPom.x), drPom.x);
  float amt = (1.0 - smoothstep(reach * 0.6, reach, dl)) * drPom.z;
  if (c > 0.02 && amt > 0.0) {
    vec3 side = D + wn * c;
    vec3 q = wp + side * (drPar.w * amt / max(c, 0.1429));
    vec4 cp = projectionMatrix * viewMatrix * vec4(q, 1.0);
    gl_Position = vec4(cp.xy, gl_Position.z / gl_Position.w * cp.w, cp.w);
  }
}
`;
const DEC_FPARS = /* glsl */`
varying vec4 vDrTan;
varying vec4 vDrCol;
varying vec4 vDrPar;
varying vec4 vDrBase;
varying float vDrMute;
uniform vec4 drLook; // opacity, wet, bump, spare
` + MUTE;
const DEC_SAMPLE = /* glsl */`
vec4 drC = texture2D(map, vMapUv);
float drA = drC.a * vDrCol.a * vDrBase.a * drLook.x;
vec3 drT = texture2D(normalMap, vMapUv).xyz;
if (drA < 0.004) discard;
float drKind = floor(vDrPar.x + 0.5);
vec3 drMul = drC.rgb * vDrCol.rgb;
float drRgh = drT.z, drMet = 0.0;
if (drKind < 0.5) {
  diffuseColor.rgb = drMute(drMul, vDrMute); drMet = vDrPar.y;
  float wet = drLook.y;
  #ifdef DR_MX
  wet = max(wet, MX_TIME.y);
  #endif
  if (wet > 0.001) {
    float por = (1.0 - drMet) * smoothstep(0.3, 0.9, drRgh);
    diffuseColor.rgb *= mix(1.0, 0.55, wet * por * 0.8);
    drRgh = mix(drRgh, min(drRgh, 0.22), wet * 0.8);
  }
} else {
  diffuseColor.rgb = vDrBase.rgb;
  if (drKind < 1.5) drRgh = 1.0;
}
`;
const DEC_NORMAL = /* glsl */`
vec3 drN0 = normal;
{
  vec2 nxy = (drT.xy * 2.0 - 1.0) * drLook.z;
  vec3 T = vDrTan.xyz - normal * dot(vDrTan.xyz, normal);
  T = dot(T, T) > 1e-8 ? normalize(T) : normalize(cross(normal, abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 B = cross(normal, T) * vDrTan.w;
  normal = normalize(T * nxy.x + B * nxy.y + normal * sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
}
`;
const DEC_OUT = /* glsl */`
vec3 drDif = totalDiffuse, drSpc = totalSpecular;
if (drKind < 0.5) {
  gl_FragColor = vec4(clamp(outgoingLight, 0.0, 200.0) * drA, drA);
} else {
  vec3 k = mix(vec3(1.0), drMul, drA);
  float lift = 0.0;
  if (vDrPar.z > 0.0) {
    // How much brighter or darker the bent normal is than the flat one.
    vec3 n0 = inverseTransformDirection(drN0, viewMatrix), n1 = inverseTransformDirection(normal, viewMatrix);
    vec3 L = normalize(vec3(0.35, 1.0, 0.25) + n0 * 0.6);
    float sunW = 0.0;
    #if defined(DR_MX) && defined(MX_GEO)
    sunW = clamp(mxLum(MX_SUNC.rgb) * mxSunVis * saturate(dot(n0, MX_SUN.xyz) + 0.2), 0.0, 1.0);
    L = normalize(mix(L, MX_SUN.xyz, sunW));
    #endif
    float r = (0.35 + max(dot(n1, L), 0.0)) / (0.35 + max(dot(n0, L), 0.0)) - 1.0;
    r = clamp(r * vDrPar.z * drA * 1.4, -0.7, 0.35);
    if (r < 0.0) k *= 1.0 + r; else lift = r;
  }
  float lo = min(k.r, min(k.g, k.b));
  vec3 add = drDif * (k - lo + lift);
  if (drKind > 1.5) add += drSpc * drA * vDrPar.y;
  gl_FragColor = vec4(clamp(add, 0.0, 200.0), 1.0 - lo);
}
`;
const DEC_FOG = /* glsl */`
#if defined(MX_FOG_ON)
  #ifdef MX_LITE
  { vec4 fg = mxFogLite(vMxFogD); gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - fg.a) + fg.rgb * fg.a * gl_FragColor.a; }
  #else
  if (MX_FOG0.x > 0.0) { vec4 fg = mxFog(vMxFogW); gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - fg.a) + fg.rgb * fg.a * gl_FragColor.a; }
  #endif
#elif defined(USE_FOG)
  #ifdef FOG_EXP2
  float drF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
  float drF = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - drF) + fogColor * drF * gl_FragColor.a;
#endif
`;

export function decalMaterial(tex, look = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex.c, normalMap: tex.n, roughnessMap: tex.n, roughness: 0.8, metalness: 0,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // the destination alpha carries the renderer's character mask
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.name = 'dress_decal_' + tex.name;
  const U = {
    drView: { value: new THREE.Vector4(0, 0, 0, 1) },
    drLook: { value: new THREE.Vector4(look.opacity ?? 1, look.wet ?? 0, look.bump ?? 1, 0) },
    drPom: { value: new THREE.Vector4(look.pomFade || 12, TUNE.pomReachPerM / TUNE.pomSink, look.pomFade ? 1 : 0, 0) },
  };
  Object.defineProperty(m, 'dressU', { value: U });
  return own(m, 'decal', sh => {
    Object.assign(sh.uniforms, U);
    let v = after(sh.vertexShader, 'common', DEC_VPARS);
    v = after(v, 'begin_vertex', DEC_VERT);
    v = after(v, 'project_vertex', DEC_PROJ);
    sh.vertexShader = v;
    let s = after(sh.fragmentShader, 'common', head() + DEC_FPARS);
    s = swap(s, 'map_fragment', DEC_SAMPLE);
    s = swap(s, 'roughnessmap_fragment', 'float roughnessFactor = drRgh;');
    s = swap(s, 'metalnessmap_fragment', 'float metalnessFactor = drMet;');
    s = swap(s, 'normal_fragment_begin', '#define MX_NOTBN\n' + inc('normal_fragment_begin'));
    s = swap(s, 'normal_fragment_maps', DEC_NORMAL);
    s = swap(s, 'opaque_fragment', DEC_OUT);
    s = swap(s, 'fog_fragment', DEC_FOG);
    sh.fragmentShader = s;
  });
}
