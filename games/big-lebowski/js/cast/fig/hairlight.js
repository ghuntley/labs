// Shading of strand grooms (strands.js). Spliced into the character material by shaders.js.
import { TUNING as T } from './tuning.js';
const f = v => (+v).toFixed(3);

export const STRAND_VPARS = `attribute vec4 aHair; attribute vec4 aHair2; attribute vec3 aTan; varying vec4 vHair; varying vec4 vHair2; varying vec3 vTan;`;
export const STRAND_VMAIN = `vHair = aHair; vHair2 = aHair2;`;
export const STRAND_VPOST = `vTan = cSafe((modelViewMatrix * vec4(
#ifdef USE_SKINNING
mat3(skinMatrix) * aTan
#else
aTan
#endif
, 0.0)).xyz, vec3(0.0, 1.0, 0.0));`;

// tHair: depth in the lock, strand id, lean across the card, coverage. vHair: occlusion, random, tint, opacity. vHair2: along, across, lod.
export const STRAND_PARS = `varying vec4 vHair; varying vec4 vHair2; varying vec3 vTan; uniform sampler2D tHair; uniform vec3 uHairC; uniform vec3 uHairC2; uniform vec4 uHairP; uniform vec4 uHairQ;
float cSid = 0.5; float cDepth = 0.5; float cEdge = 0.0;
#ifdef C_PROBE
uniform vec3 uHostSun;
#endif`;

export const STRAND_SURF = `
vec4 ht = texture2D(tHair, vCUv);
vec2 tsz = vec2(textureSize(tHair, 0)); vec2 ddx = dFdx(vCUv * tsz), ddy = dFdy(vCUv * tsz);
float mip = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8)));
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
vec3 V0 = normalize(vViewPosition);
vec3 n0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
float a = ht.a * vHair.w * uHairQ.w;
// mips thin the strands out
a = min(1.0, a * (1.0 + min(mip, 5.0) * 0.1));
// a card seen edge on would show as a hard line
vec3 gn = cSafe(cross(sx, sy), n0);
float facing = abs(dot(gn, V0));
a *= mix(${f(T.hairEdge)}, 1.0, smoothstep(0.04, 0.3, facing));
float cut = uHairP.w;
#if defined(C_TAA) && defined(GFX_TEMPORAL)
  // coverage by a threshold that moves every frame, for temporal antialiasing to gather
  if (gfxT.y > 0.5 ? a <= gfxDither(gl_FragCoord.xy + floor(vHair.y * 255.0) * 3.0) * 0.96 + 0.02 : a < cut) discard;
#elif defined(C_HAIRPASS2)
  if (a >= cut || a < 0.03) discard;
  diffuseColor.a = clamp(a / min(cut, 0.85), 0.0, 1.0);
#else
  float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy + vHair.y * 37.0, vec2(0.06711056, 0.00583715))));
  if (a < cut + (cut < 0.6 ? (dith - 0.5) * 0.3 : 0.0)) discard;
#endif
float along = vHair2.x;
// cards kept beneath single fibres sit in their shade
float under = step(0.95, vHair2.z);
cDepth = ht.r; cSid = fract(ht.g + vHair.y * 0.731);
// strands of the second colour are scattered through the first, more of them where the tint is high
float pick = smoothstep(cSid - 0.12, cSid + 0.12, vHair.z * uHairP.z);
vec3 hc = mix(uHairC, uHairC2, pick);
hc += vec3(0.006, 0.005, 0.0045);
float vary = (fract(cSid * 7.13) - 0.5) * 0.4 * uHairQ.z + (vHair.y - 0.5) * 0.2 * uHairQ.z;
hc *= max(0.3, 1.0 + vary) * mix(1.0 - uHairQ.x, 1.08, smoothstep(0.0, 0.6, along));
float ao = vHair.x * mix(0.7, 1.15, mix(cDepth, 0.45, under * 0.7)) * (1.0 - 0.1 * under);
cAO = clamp(ao, 0.0, 1.0);
// light that has bounced among many strands comes out deeper in colour
diffuseColor.rgb = hc * mix(0.8, 1.15, mix(cDepth, 0.5, under * 0.7));
cEdge = 1.0 - smoothstep(0.3, 0.95, ht.a);
roughnessFactor = uHairP.x;
cSpecMax = ${f(T.hairSpecMax)};
cSpec = 0.0;
// lean of single strands across the card
vec3 r1 = cross(sy, gn), r2 = cross(gn, sx);
vec2 s0 = dFdx(vCUv), s1 = dFdy(vCUv);
vec3 across = cSafe(r1 * s0.x + r2 * s1.x, vec3(1.0, 0.0, 0.0)) * sign(dot(sx, r1) + 1e-20);
cTan = cSafe(vTan + across * (ht.b - 0.5) * 0.5, vec3(0.0, 1.0, 0.0));
cAniso = uHairP.y * mix(0.5, 1.3, cDepth) * (1.0 - 0.6 * under);
cShift = (fract(cSid * 3.71) - 0.5) * 0.22 + (vHair.y - 0.5) * 0.06;
`;

export const STRAND_DIRECT = `
  vec3 T = cSafe(cTan, vec3(0.0, 1.0, 0.0));
  vec3 H = cSafe(L + V, N);
  #if defined(C_BEARD) && defined(C_PROBE) && NUM_DIR_LIGHT_SHADOWS > 0
  // the sun's shadow is looked up clear of the head, so the side of the face turned away is shaded here
  if (dot(L, normalize((viewMatrix * vec4(uHostSun, 0.0)).xyz)) > 0.98) Lc *= mix(0.15, 1.0, smoothstep(-0.3, 0.2, nl));
  #endif
  vec3 alb = material.diffuseColor;
  float tl = dot(T, L), sinTL = sqrt(max(0.0, 1.0 - tl * tl));
  // diffuse: each fibre is a cylinder, and the mass as a whole turns from the light
  float mass = saturate(nl * 0.65 + 0.35);
  float dif = mix(sinTL, mass, 0.6) * (0.25 + 0.75 * mass);
  float occ = mix(1.0, cAO, 0.6);
  vec3 deep = pow(max(alb, vec3(1e-3)), vec3((1.0 - occ) * 0.3));
  reflectedLight.directDiffuse += Lc * dif * occ * deep * BRDF_Lambert(alb) * ${f(T.hairDiffuse)};
  // light passing forward through the fibres
  float tt = pow(saturate(dot(-V, L)), 4.0) * (0.35 + 0.65 * cEdge) * uHairQ.y;
  reflectedLight.directDiffuse += Lc * tt * sinTL * alb * (0.4 + alb) * cAO * ${f(T.hairThrough)};
  // two highlights: a white one off the cuticle, shifted toward the root, and a broader tinted one from inside the fibre
  float rg = material.roughness;
  vec3 T1 = cSafe(T + N * (cShift - 0.1), T), T2 = cSafe(T + N * (cShift * 1.5 + 0.14), T);
  float d1 = dot(T1, H), d2 = dot(T2, H);
  float e1 = mix(220.0, 40.0, rg), e2 = mix(70.0, 14.0, rg);
  float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), e1) * (e1 + 2.0) * 0.02;
  float s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), e2) * (e2 + 2.0) * 0.03;
  float glint = 0.4 + 1.6 * smoothstep(0.55, 0.95, fract(cSid * 5.37));
  float fr = 0.046 + 0.954 * pow(1.0 - saturate(dot(L, H)), 5.0);
  float vis = smoothstep(-0.1, 0.5, nl) * cAO;
  reflectedLight.directSpecular += cLimit(Lc * vis * cAniso * specK * (s1 * fr * ${f(T.hairSpec)} + s2 * glint * alb * ${f(T.hairSpec2)}), cSpecMax);
`;

// After the lights: occlusion, and the sheen and rim that ambient light leaves on hair.
export const STRAND_LIGHT = `
{
  vec3 N = geometryNormal, V = geometryViewDir, alb = material.diffuseColor;
  vec3 amb = reflectedLight.indirectDiffuse / max(alb, vec3(1e-3));
  vec3 deep = pow(max(alb, vec3(1e-3)), vec3((1.0 - cAO) * 0.3));
  reflectedLight.indirectDiffuse *= cAO * deep * ${f(T.hairAmbient)};
  vec3 T = cSafe(cTan, vec3(0.0, 1.0, 0.0));
  #ifdef C_PROBE
  vec3 K = normalize(mix(vec3(-0.4, 0.75, 0.5), cSafe(vLKey.xyz, vec3(0.0, 1.0, 0.0)), 0.7));
  #else
  vec3 K = normalize(vec3(-0.4, 0.75, 0.5));
  #endif
  vec3 H = normalize(K + V);
  vec3 T1 = cSafe(T + N * (cShift - 0.1), T), T2 = cSafe(T + N * (cShift * 1.5 + 0.14), T);
  float d1 = dot(T1, H), d2 = dot(T2, H);
  float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), mix(90.0, 20.0, material.roughness));
  float s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), mix(30.0, 8.0, material.roughness));
  float vis = smoothstep(-0.2, 0.6, dot(N, K)) * cAO;
  reflectedLight.directSpecular += amb * vis * cAniso * (s1 * 0.05 + s2 * alb * 0.5) * ${f(T.hairSheen)};
  // fibres at the outline catch the light around them
  float fr = pow(1.0 - saturate(dot(N, V)), 3.0);
  reflectedLight.indirectDiffuse += amb * fr * (alb + 0.02) * cAO * (0.4 + 0.6 * cEdge) * uHairQ.y * ${f(T.hairFuzz)};
  // brown hair under firelight does not turn to pure orange
  vec3 o = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;
  float mx = max(o.r, max(o.g, o.b)), mn = min(o.r, min(o.g, o.b)), sat = (mx - mn) / max(mx, 1e-6);
  if (sat > ${f(T.hairSatMax)}) {
    float k = ${f(T.hairSatMax)} / sat;
    reflectedLight.indirectDiffuse = mix(vec3(cLum(reflectedLight.indirectDiffuse)), reflectedLight.indirectDiffuse, k);
    reflectedLight.directDiffuse = mix(vec3(cLum(reflectedLight.directDiffuse)), reflectedLight.directDiffuse, k);
  }
}
`;

// ---------------------------------------------------------------- single fibres
// aHair2: along, side of the ribbon, width in hundredths of a millimetre, depth in the lock.
export const FIBRE_MOVE = `
#ifdef C_FOLLOW
{ int sl = int(uv.x + 0.5); transformed += texelFetch(tFollow, ivec2(sl % 256, sl / 256), 0).xyz; }
#endif`;
export const FIBRE_VPARS = `attribute vec4 aHair; attribute vec4 aHair2; attribute vec3 aTan; uniform vec4 uView; uniform float uThick;
#ifdef C_FOLLOW
uniform highp sampler2D tFollow;
#endif`;
// Widen the centre line across the view, never below about a pixel; what is added is taken back out of the coverage.
export const FIBRE_EXPAND = `
vec3 fT = (modelViewMatrix * vec4(mat3(skinMatrix) * aTan, 0.0)).xyz;
fT = dot(fT, fT) > 1e-12 ? normalize(fT) : vec3(0.0, 1.0, 0.0);
vec3 fS = cross(fT, normalize(-mvPosition.xyz)); fS = dot(fS, fS) > 1e-10 ? normalize(fS) : vec3(1.0, 0.0, 0.0);
float fPx = max(-mvPosition.z, 0.01) * 2.0 / (projectionMatrix[1][1] * uView.x);
float fW = aHair2.z * 2.55 * 0.001 * uThick, fD = max(fW, fPx * uView.y);
#ifdef C_HAIRPASS2
fD = max(fW * 1.3, fPx * uView.y * 1.3);
#endif
mvPosition.xyz += fS * (aHair2.y - 0.5) * fD;
gl_Position = projectionMatrix * mvPosition;`;

export const FIBRE_KIND_VPARS = FIBRE_VPARS + `\nvarying vec4 vHair; varying vec4 vHair2; varying vec3 vTan;`;
export const FIBRE_VMAIN = FIBRE_MOVE + `\nvHair = aHair; vHair2 = aHair2;`;
export const FIBRE_VPOST = `{${FIBRE_EXPAND}\nvTan = fT;
#ifdef C_HAIRPASS2
vHair.w *= clamp(fW * 1.3 / fD, 0.0, 1.0);
#elif defined(C_TAA)
vHair.w *= clamp(fW / fD, 0.0, 1.0);
#endif
}`;

export const FIBRE_SURF = `
float a = vHair.w * uHairQ.w;
vec2 fc = gl_FragCoord.xy + floor(vHair.y * 255.0) * vec2(7.0, 13.0);
#if defined(C_HAIRPASS2)
  // the fringe, blended over what lies behind with a soft edge across each fibre
  diffuseColor.a = clamp(a * (1.0 - 0.6 * smoothstep(0.15, 0.5, abs(vHair2.y - 0.5))), 0.0, 1.0);
  if (diffuseColor.a < 0.04) discard;
#elif defined(GFX_TEMPORAL)
  if (gfxT.y > 0.5) { if (a <= gfxDither(fc)) discard; }
  else if (a < 0.3 + 0.5 * fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))))) discard;
#else
  // solid fibres: partial coverage in the depth buffer would trouble the screen-space occlusion
  if (a < 0.35 + 0.4 * fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))))) discard;
#endif
float along = vHair2.x;
cDepth = vHair2.w; cSid = vHair.y;
vec3 hc = mix(uHairC, uHairC2, vHair.z * uHairP.z);
hc += vec3(0.006, 0.005, 0.0045);
float vary = (fract(cSid * 7.13) - 0.5) * 0.5 * uHairQ.z;
hc *= max(0.3, 1.0 + vary) * mix(1.0 - uHairQ.x, 1.08, smoothstep(0.0, 0.6, along));
cAO = clamp(vHair.x * mix(0.8, 1.1, cDepth), 0.0, 1.0);
diffuseColor.rgb = hc * mix(0.88, 1.1, cDepth);
cEdge = smoothstep(0.5, 1.0, vHair.x);
roughnessFactor = uHairP.x;
cSpecMax = ${f(T.hairSpecMax)};
cSpec = 0.0;
cTan = cSafe(vTan, vec3(0.0, 1.0, 0.0));
cAniso = uHairP.y * mix(0.5, 1.3, cDepth);
cShift = (fract(cSid * 3.71) - 0.5) * 0.22;
`;
