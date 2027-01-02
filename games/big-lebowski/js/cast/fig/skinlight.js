// How skin and eyes take the light of a scene.
// The light reaching each face is measured once, at one point in front of it, so a single exposure gain and
// colour balance apply to the whole face and its modelling survives. Where that light is flat, part of it is
// gathered into a soft key whose shadows over brow, nose and lips are baked (tests/big-lebowski/art/cast_build/skin.py).
import { TUNING as T } from './tuning.js';

const f = v => (+v).toFixed(3);
const REF = 0.32; // luminance of fair skin

const COMMON = /* glsl */`
float cLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Per lamp: leaves ordinary light alone and eases very hot light toward a ceiling.
float cLampK(vec3 c){
  float x = cLum(c) * 0.3183 * uExp.x / max(uSkinG.x * ${f(T.skinLamp)}, 1e-3);
  if (x <= 1.0 || uSkinG.z <= 0.0) return 1.0;
  float e = x - 1.0; return mix(1.0, (1.0 + e / (1.0 + e * 0.8)) / x, uSkinG.z);
}
// Gain that draws brightness x toward the target.
float cLevel(float x){
  float r = max(x, 1e-5) / uSkinG.x;
  float k = r > 1.0 ? uSkinG.y : ${f(T.skinLift)};
  return clamp(pow(r, -k), 0.08, uEyeG.w);
}
// Gain that takes most of a strong cast out of light c, keeping its brightness.
vec3 cBalance(vec3 c){
  float l = cLum(c); if (l < 1e-6) return vec3(1.0);
  vec3 ch = c / l;
  float cast_ = max(ch.r, max(ch.g, ch.b)) - min(ch.r, min(ch.g, ch.b));
  float amt = uSkinG.w * mix(0.6, 1.0, smoothstep(0.1, 1.0, cast_));
  vec3 g = pow(clamp(1.0 / max(ch, vec3(0.12)), 0.35, 3.5), vec3(min(amt, 1.0)));
  return g / max(cLum(ch * g), 1e-3);
}
`;

const VARY = `varying vec4 vLGain;
#ifdef C_STRAND
varying vec4 vLKey;
#endif
#ifndef C_HAIR
varying vec4 vLAmb; varying vec4 vLDir;
#ifndef C_LENS
varying vec4 vLKey;
#ifndef C_EYE
varying vec4 vLMix; // left and right key weights, exposure of the baked keys; z with vLDir.w: light from behind (x, z in view space times strength)
#endif
#endif
#endif`;

const PROBE_PARS = /* glsl */`
#ifdef USE_SKINNING
#define C_PROBE
uniform vec4 uAnchor, uLG0, uLG1, uLA, uLK, uLM, uLD, uLB, uLRaw;
uniform vec3 uHostSun;
${VARY}
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
float cVis(vec3 p){
  vec3 L = uHostSun;
  vec3 a = normalize(cross(L, abs(L.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))) * 0.15, b = cross(L, a);
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 o = (i == 0 ? a : i == 1 ? -a : i == 2 ? b : -b);
    vec4 c = directionalShadowMatrix[0] * vec4(p + L * 0.35 + o, 1.0); c.xyz /= c.w;
    if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) { s += 1.0; continue; }
    s += step(c.z - 0.0005, unpackRGBAToDepth(textureLod(directionalShadowMap[0], c.xy, 0.0)));
  }
  return s * 0.25;
}
#else
float cVis(vec3 p){ return 1.0; }
#endif
#endif
`;

const PROBE_MAIN = /* glsl */`
#ifdef C_PROBE
{
  float vis = 0.0;
  if (uLG0 != uLG1) vis = cVis((modelMatrix * bindMatrixInverse * getBoneMatrix(uAnchor.w) * bindMatrix * vec4(uAnchor.xyz, 1.0)).xyz);
  vec4 g = mix(uLG0, uLG1, vis);
  #if defined(C_HAIR)
  float lv = mix(uLRaw.x, uLRaw.y, vis);
  #ifdef C_STRAND
  g.rgb = pow(max(lv, 0.05), ${f(T.strandFollow)}) * mix(vec3(1.0), g.rgb / uLRaw.z / max(lv, 0.05), 0.6);
  vLKey = uLK;
  #else
  g.rgb = pow(max(lv, 0.05), ${f(T.hairFollow)}) * mix(vec3(1.0), g.rgb / uLRaw.z / max(lv, 0.05), 0.5);
  #endif
  #else
  #if defined(C_LENS)
  g.rgb = vec3(mix(uLRaw.x, uLRaw.y, vis) * mix(1.0, uLRaw.z, 0.5));
  #elif defined(C_EYE)
  g.rgb /= sqrt(uLRaw.z);
  #endif
  vec2 bk = mix(uLB.xy, uLB.zw, vis);
  vLAmb = vec4(uLA.rgb, mix(uLA.w, uLRaw.w, vis));
  vLDir = vec4(vec3(mix(uLD.x, uLD.y, vis)), bk.y);
  #ifndef C_LENS
  vLKey = vec4(uLK.xyz, mix(uLD.z, uLD.w, vis));
  #ifndef C_EYE
  vLMix = vec4(uLM.xy, bk.x, uLM.w);
  #endif
  #endif
  #endif
  vLGain = g;
}
#endif
`;
const HOOK = { vpars: PROBE_PARS, vmain: PROBE_MAIN };
export function skinHook() { return HOOK; }
export const SKIN_PARS = /* glsl */`
${COMMON}
float cGuard = 1.0; float cHere = 0.0; float cMetal = 0.0; float cShapeK = 1.0; float cFaceK = 1.0; float cIn = 0.0;
float cThin = 0.0; vec3 cThru = vec3(0.0);
// Light passing through thin flesh. L points to the light; red travels furthest.
vec3 cThrough(vec3 L, vec3 V, vec3 N, float thin){
  vec3 H = normalize(L + N * 0.4);
  float fwd = pow(saturate(dot(V, -H)), 2.0);
  float back = saturate(-dot(N, L) * 0.9 + 0.1);
  float t = (fwd * 1.1 + back * 0.3) * thin;
  return t * mix(vec3(1.0, 0.16, 0.07), vec3(1.0, 0.36, 0.2), thin * thin);
}
// A band of warmth along the edge of a shadow, where red light creeps past it under the skin.
vec3 cBleed(float nl, float k){ float b = (nl - 0.02) / 0.22; return vec3(1.0, 0.32, 0.18) * exp(-b * b) * k; }
// Lambert's law blurred by diffusion of width w, as light is under skin.
vec3 cDiffuse(vec3 x, vec3 w){ vec3 q = x / max(w, vec3(0.02)); return max(w, vec3(0.02)) * (max(q, 0.0) + log(1.0 + exp(-abs(q)))); }
vec3 cBaked = vec3(1.0); float cBakeK = 0.0; vec3 cAlb = vec3(0.5); vec3 cKeyV = vec3(-0.55, 0.6, 0.58); float cModel = 1.0;
// Occlusion that lets red through, as light bouncing inside skin does.
vec3 cSkinAO(float a){ return max(vec3(a), ((a * (2.0404 * vec3(0.9, 0.5, 0.4) - 0.3324) + (-4.7951 * vec3(0.9, 0.5, 0.4) + 0.6417)) * a + (2.7552 * vec3(0.9, 0.5, 0.4) + 0.6903)) * a); }
// Shading by the soft key: shadows on skin run warm.
vec3 cWarm(float m){
  if (m >= 1.0) return vec3(m);
  float b = (m - 0.62) / 0.25;
  #ifdef C_OWN
  return pow(vec3(max(m, 0.0)), mix(vec3(0.9, 1.02, 1.05), vec3(1.0), cFuzz)) + vec3(1.0, 0.3, 0.15) * exp(-b * b) * ${f(T.skinBleed)} * 0.5 * cSSS * cWrap;
  #else
  return pow(vec3(max(m, 0.0)), vec3(0.82, 1.04, 1.1)) + vec3(1.0, 0.3, 0.15) * exp(-b * b) * ${f(T.skinBleed)} * cSSS;
  #endif
}
#ifdef C_PROBE
${VARY}
uniform vec4 uTone; uniform vec3 uHostRim;
#endif
`;

// Before lighting: gather irradiance on white, and put the albedo back afterwards.
export const SKIN_PRE = /* glsl */`
#if defined(C_SKIN) || defined(C_EYE)
cAlb = material.diffuseColor; material.diffuseColor = vec3(1.0);
#endif
`;

export const SKIN_LIGHT = /* glsl */`
{
  vec3 ind = reflectedLight.indirectDiffuse, dir = reflectedLight.directDiffuse;   // irradiance / pi
  vec3 N = geometryNormal, V = geometryViewDir;
  vec3 g = vec3(1.0);
  vec3 thru = vec3(0.0);
  #ifdef C_PROBE
  {
    g = vLGain.rgb;
    float shapeK = vLGain.w * cShapeK;
    vec3 amb = vLAmb.rgb, fill = vLDir.rgb; cKeyV = vLKey.xyz;
    float here = vLAmb.w;
    // response to the soft key, 1 on average over the face
    float live = clamp((dot(N, cKeyV) + 0.15) / 1.15, 0.0, 1.0) / 0.5;
    #ifdef C_EYE
    float baked = live;
    #else
    #ifdef C_OWN
    float baked = dot(cBaked, vec3(vLMix.xy, max(1.0 - vLMix.x - vLMix.y, 0.0))) * vLMix.w * clamp(1.0 + 1.5 * dot(mix(N, cNd, 0.5) - cNg, cKeyV), 0.6, 1.5);
    #else
    float baked = dot(cBaked, vec3(vLMix.xy, max(1.0 - vLMix.x - vLMix.y, 0.0))) * vLMix.w * clamp(1.0 + 1.6 * dot(N - cNg, cKeyV), 0.5, 1.6);
    #endif
    #endif
    float m = mix(live, baked, cBakeK);
    m = clamp(1.0 + (m - 1.0) * ${f(T.skinContrast)}, 0.12, 2.2);
    cModel = m;
    #if defined(C_EYE)
    // eyes sit in the shade of the brow and take an even share of the light on the face
    vec3 tot = amb + fill;
    ind = tot * mix(0.95, 0.6 + 0.4 * min(live, 1.6), 0.5);
    dir *= 0.9;
    #elif defined(C_MOUTH)
    // inside the mouth the light is soft and even, a share of what falls on the face
    vec3 hueM = (amb + fill + dir) / max(cLum(amb + fill + dir), 1e-5);
    ind = here * hueM * ${f(T.mouthLight)} * (0.8 + 0.2 * min(live, 1.6));
    dir *= 0.15;
    #else
    // the body takes a gentler share of the same shaping, and the neck eases into it
    vec3 bInd = ind * mix(vec3(1.0), cWarm(mix(1.0, min(live, 2.0), 0.5)), shapeK) + fill * (0.3 + 0.7 * min(live, 2.0));
    #ifdef C_BODY
    ind = bInd;
    #else
    vec3 wm = cWarm(m);
    ind = mix(bInd, mix(ind, amb * wm, shapeK) + fill * mix(vec3(1.0), wm, max(shapeK, 0.6)), cFaceK);
    dir *= mix(vec3(1.0), cWarm(min(m, 1.8)), shapeK * ${f(T.skinShapeDir)} * cFaceK);
    #endif
    #endif
    #ifdef C_SKIN
    float fr = pow(1.0 - saturate(dot(cNg, V)), 3.0);
    vec3 rimD = normalize(vec3(-cKeyV.x, 0.5, -0.6));
    float rs = saturate(dot(cNg, rimD) * 0.7 + 0.4);
    dir += uHostRim * vLKey.w * fr * rs * ${f(T.skinRim)} * cAO * (1.0 - cIn);
    if (cThin > 0.01) {
      // light from behind shines through ears, nostrils and fingers; the rim and the surroundings add a little
      vec2 bh = vec2(vLMix.z, vLDir.w); float bk = length(bh);
      if (bk > 1e-6) cThru += cThrough(normalize(vec3(bh.x / bk, 0.25, bh.y / bk)), V, cNg, cThin) * bk;
      cThru += cThrough(rimD, V, cNg, cThin) * cLum(uHostRim) * vLKey.w * 1.2;
      cThru += cThrough(cKeyV, V, cNg, cThin) * cLum(amb + fill) * 0.5 * shapeK;
      cThru += vec3(1.0, 0.3, 0.18) * cThin * cThin * cLum(amb) * 0.08;
    }
    // a soft sheen from the key, so skin lit by ambient light alone still has a surface
    vec3 Hh = normalize(cKeyV + V);
    float nh = saturate(dot(N, Hh)), rg = material.roughness;
    // two lobes, as for direct light
    float sp = (0.8 * pow(nh, mix(60.0, 10.0, rg)) + 0.2 * pow(nh, mix(160.0, 30.0, rg)) * 1.8) * mix(1.6, 0.5, rg);
    #ifdef C_OWN
    // broad sources leave a wide sheen and a brighter core; grazing angles mirror more of the room
    float nvS = saturate(dot(N, V)), frS = 0.028 + 0.5 * pow(1.0 - nvS, 5.0);
    float lobe = (0.75 * pow(nh, mix(50.0, 8.0, rg)) + 0.25 * pow(nh, mix(220.0, 40.0, rg)) * 2.2) * mix(1.8, 0.5, rg);
    reflectedLight.directSpecular += (amb + fill) * cSpec * cAO * (1.0 - cIn) * (lobe * ${f(T.skinSheenOwn)} * max(shapeK, 0.35) * smoothstep(0.5, 1.4, m) + frS * ${f(T.skinGrazing)} * (1.0 - rg) * saturate(m));
    #else
    reflectedLight.directSpecular += (amb + fill) * sp * cSpec * ${f(T.skinSheen)} * shapeK * smoothstep(0.6, 1.5, m) * cAO * (1.0 - cIn);
    #endif
    #endif
    #ifdef C_OWN
    // shade under hair stays neutral
    vec3 sao = mix(cSkinAO(cAO), vec3(cAO), 0.4 + 0.6 * cFuzz);
    ind *= sao; dir *= mix(vec3(1.0), sao, 0.5);
    #else
    ind *= cSkinAO(cAO);
    dir *= mix(vec3(1.0), cSkinAO(cAO), 0.5);
    #endif
    thru = cThru * ${f(T.skinThrough)} * mix(0.6, 1.0, cAO) * (1.0 - cIn);
    #ifdef C_OWN
    thru = mix(thru, vec3(thru.r) * vec3(1.0, 0.5, 0.35), 0.4);
    thru /= 1.0 + thru.r / max(here * 0.8, 1e-4);
    #else
    thru /= 1.0 + thru.r / max(here * 2.5, 1e-4);
    #endif
    // blood and the like keep more of the scene's colour
    float gl = cLum(g);
    g = mix(vec3(gl), g, cGuard);
    // last gentle limit per pixel, for a hand held nearer a lamp than the face
    float px = cLum((ind + dir + thru) * g) * ${f(REF)} * uExp.x / uSkinG.x;
    g *= mix(1.0, pow(max(px / 2.6, 1.0), -0.6), uSkinG.z);
    cHere = here * cLum(g);
  }
  #else
  ind *= cSkinAO(cAO);
  dir *= mix(vec3(1.0), cSkinAO(cAO), 0.45);
  dir += cThru * ${f(T.skinThrough)} * mix(0.5, 1.0, cAO) * (1.0 - cIn);
  if (uSkinG.z > 0.0) {
    vec3 t = ind + dir;
    g = mix(vec3(1.0), cBalance(t) * uSkinC.rgb * cLevel(cLum(t) * ${f(REF)} * uExp.x), uSkinG.z * 0.7);
  }
  cHere = cLum((ind + dir) * g);
  #endif
  g = mix(g, vec3(1.0), cMetal);
  material.diffuseColor = cAlb;
  reflectedLight.indirectDiffuse = ind * cAlb * g;
  reflectedLight.directDiffuse = dir * cAlb * g;
  #ifdef C_SKIN
  // skin never turns to pure orange; judged against how saturated this skin is by nature
  if (uSkinG.z > 0.0) {
    vec3 o = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;
    float mx = max(o.r, max(o.g, o.b)), mn = min(o.r, min(o.g, o.b));
    float amx = max(cAlb.r, max(cAlb.g, cAlb.b)), amn = min(cAlb.r, min(cAlb.g, cAlb.b));
    float sat = (mx - mn) / max(mx, 1e-6), own = (amx - amn) / max(amx, 1e-6);
    float cap = min(max(${f(T.skinSatMax)}, own + 0.06), 0.95);
    if (sat > cap) {
      float k = mix(1.0, cap / sat, uSkinG.z * cGuard);
      reflectedLight.indirectDiffuse = mix(vec3(cLum(reflectedLight.indirectDiffuse)), reflectedLight.indirectDiffuse, k);
      reflectedLight.directDiffuse = mix(vec3(cLum(reflectedLight.directDiffuse)), reflectedLight.directDiffuse, k);
    }
  }
  #ifdef C_PROBE
  // light that came through flesh is redder than lit skin ever is, and depends less on its surface colour
  reflectedLight.directDiffuse += thru * mix(cAlb, vec3(cLum(cAlb)) * vec3(1.5, 0.9, 0.7), 0.5) * cLum(g);
  #endif
  #endif
  float sg0 = mix(1.0, clamp(cLum(g), 0.15, 2.5), 0.85);
  reflectedLight.directSpecular *= sg0; reflectedLight.indirectSpecular *= sg0;
  cGain = sg0;
}
`;
