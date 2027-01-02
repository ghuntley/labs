// Skinning and surface shading for crowd bodies, as extensions of three's standard material.
import * as THREE from '../vendor/three.module.min.js';

export const ROW = 72;          // first texel after the bone matrices
export const ROW_W = 88;
export const LOOK = 64;         // floats of appearance per person
export const SLOT_BITS = 13;    // vertices per body or head < 8192
export const GEO_W = 1024;      // vertices per row of the geometry store (two texels each)

// Texels after the bones: 0 top, 1 legs, 2 accent, 3 hair dye, 4 card colour + body layer,
// 5 gloss, direct, ambient, seed, 6 (first vertex, fade) x 2, 7 head's first vertex x 2, head layer, card layer,
// 8 tint of the body's skin + eye height, 9 tint of the head's skin + eye depth, 10 shape of the face,
// 11 lids, smile, brows, jaw, 12 eye yaw and pitch, half the distance between the eyes, lopsidedness.

// Every body and head lives in one texture. A vertex id carries the draw slot above SLOT_BITS + 1,
// whether it belongs to the head in bit SLOT_BITS, and the vertex within that mesh below, so any mix
// is drawn in one call. Slot = row * 2 + k.
export const VPARS = /* glsl */`
uniform highp sampler2D tPose;
uniform highp usampler2D tGeo;
vec4 cT(int x, int y) { return texelFetch(tPose, ivec2(x, y), 0); }
vec4 cUnpack(uint v) { return vec4(uvec4(v, v >> 8u, v >> 16u, v >> 24u) & 255u); }
float cBump(float x, float c, float w) { float t = clamp(1.0 - abs(x - c) / w, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// Reshape a face a little, so that one head serves several people. q is relative to the point between the eyes.
vec3 cShape(vec3 p, vec4 s, float ey, float ez) {
  vec3 q = p - vec3(0.0, ey, ez);
  float on = smoothstep(-0.165, -0.125, q.y) * step(abs(q.x), 0.2);
  float front = smoothstep(-0.09, -0.03, q.z);
  float jaw = cBump(q.y, -0.085, 0.06) * front;
  float cheek = cBump(q.y, -0.03, 0.04) * front;
  float nose = cBump(q.x, 0.0, 0.028) * cBump(q.y, -0.03, 0.035) * smoothstep(0.0, 0.03, q.z);
  float chin = cBump(q.y, -0.115, 0.04) * cBump(q.x, 0.0, 0.06) * front;
  vec3 d = vec3(q.x * (s.x * jaw + s.y * cheek), -s.w * chin, s.z * nose + s.w * 0.4 * chin);
  return p + d * on;
}
vec3 cRotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 cRotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
// Lids, mouth, brows and jaw. e: lids closed, smile, brows raised, jaw open.
vec3 cExpress(vec3 p, vec4 f0, vec4 f1, vec4 e, vec3 eye, float lop) {
  float sd = p.x < 0.0 ? -1.0 : 1.0, k = 1.0 + lop * sd;
  vec3 c = vec3(eye.x * sd, eye.yz);
  float smile = max(e.y, 0.0) * k, frown = max(-e.y, 0.0);
  float lid = clamp(e.x + smile * 0.12, -0.3, 1.0);
  if (f0.x + f0.y > 0.0) p = c + cRotX(p - c, (f0.x * 0.42 - f0.y * 0.1) * lid - f0.y * 0.08 * smile);
  p += vec3(sd * 0.0035, 0.0065, -0.003) * f0.z * smile + vec3(-sd * 0.001, -0.004, 0.0) * f0.z * frown;
  p += vec3(0.0, 0.004, 0.002) * f1.z * smile;
  p.y += (f0.w * 0.006 + f1.x * 0.005) * e.z * k;
  p.x -= sd * 0.002 * f0.w * max(-e.z, 0.0);
  if (f1.y > 0.0 && e.w != 0.0) { vec3 j = vec3(0.0, eye.y - 0.066, eye.z - 0.068); p = mix(p, j + cRotX(p - j, e.w * 0.1), f1.y); }
  p.y += f1.w * (0.0025 * max(e.w, 0.0) + 0.001 * smile);
  return p;
}
`;
const VOUT = /* glsl */`
varying vec3 vCUv; varying vec4 vCEx; varying float vCFade; varying vec3 vCRest; varying vec3 vCTan;
flat varying vec4 vCTop; flat varying vec4 vCLegs; flat varying vec4 vCAcc; flat varying vec4 vCPar; flat varying vec4 vCSkin;
`;
export const skin = (n, full = true) => /* glsl */`
int cId = gl_VertexID >> ${SLOT_BITS}, cSlot = cId >> 1, cRow = cSlot >> 1;
bool cIsHead = (cId & 1) == 1;
vec4 cS4 = cT(${ROW + 6}, cRow), cH4 = cT(${ROW + 7}, cRow);
vec2 cSl = (cSlot & 1) == 0 ? cS4.xy : cS4.zw;
float cBase = cIsHead ? ((cSlot & 1) == 0 ? cH4.x : cH4.y) : cSl.x;
int cVi = int(cBase + 0.5) + (gl_VertexID & ${(1 << SLOT_BITS) - 1});
ivec2 cGa = ivec2((cVi & ${GEO_W - 1}) * 2, cVi >> 10);
uvec4 g0 = texelFetch(tGeo, cGa, 0), g1 = texelFetch(tGeo, cGa + ivec2(1, 0), 0);
vec4 cP = vec4(vec3(ivec3(int(g0.x << 16u) >> 16, int(g0.x) >> 16, int(g0.y << 16u) >> 16)) / 16000.0, 1.0);
vec4 cK0 = cT(${ROW + 8}, cRow), cK1 = cT(${ROW + 9}, cRow);
vec3 cRest = cP.xyz - vec3(0.0, cK0.w, cK1.w);
vec3 cGaze = vec3(0.0);
if (cIsHead) {
  vec4 cG = cT(${ROW + 12}, cRow); vec3 cEye = vec3(cG.z, cK0.w, cK1.w);
  if ((g0.z >> 24u) == 4u) { vec3 c = vec3(cP.x < 0.0 ? -cEye.x : cEye.x, cEye.yz); cP.xyz = c + cRotY(cRotX(cP.xyz - c, cG.y), cG.x); cGaze = vec3(cG.xy, 1.0); }
  else if ((g1.z | g1.w) != 0u) cP.xyz = cExpress(cP.xyz, cUnpack(g1.z) / 255.0, cUnpack(g1.w) / 255.0, cT(${ROW + 11}, cRow), cEye, cG.w);
  cP.xyz = cShape(cP.xyz, cT(${ROW + 10}, cRow), cK0.w, cK1.w);
}
vec4 aJ = cUnpack(g1.x), aW = cUnpack(g1.y) / 255.0;
int cJ = int(aJ.x) * 3;
vec4 cM0 = cT(cJ, cRow) * aW.x, cM1 = cT(cJ + 1, cRow) * aW.x, cM2 = cT(cJ + 2, cRow) * aW.x;
${['y', 'z', 'w'].slice(0, n - 1).map(c => `if (aW.${c} > 0.0) { cJ = int(aJ.${c}) * 3; cM0 += cT(cJ, cRow) * aW.${c}; cM1 += cT(cJ + 1, cRow) * aW.${c}; cM2 += cT(cJ + 2, cRow) * aW.${c}; }`).join('\n')}
${n < 4 ? `{ float cS = 1.0 / max(${['aW.x', 'aW.y', 'aW.z'].slice(0, n).join(' + ')}, 1e-3); cM0 *= cS; cM1 *= cS; cM2 *= cS; }` : ''}
vec3 cW = vec3(dot(cM0, cP), dot(cM1, cP), dot(cM2, cP));
${full ? `vec3 aNrm = vec3(ivec3(int(g0.z << 24u) >> 24, int(g0.z << 16u) >> 24, int(g0.z << 8u) >> 24)) / 127.0;
if (cGaze.z > 0.0) aNrm = cRotY(cRotX(aNrm, cGaze.x), cGaze.y);
float cPart = float(g0.z >> 24u), cEx = float(g0.y >> 16u);
vec2 aUv = vec2(float(g0.w & 65535u), float(g0.w >> 16u)) / 65535.0;` : ''}
`;

// Per-pixel noise that changes every frame under temporal antialiasing, and a cut-out test to match.
export const NOISE = /* glsl */`
#ifdef MX_TAA_ON
float cIgn(vec2 p) { return mxDither(p); }
bool cCover(float a, float cut, float w) { return mxCover(clamp((a - cut) / w + 0.5, 0.0, 1.0), 0.5, gl_FragCoord.xy); }
#define C_BIAS , MX_LODBIAS
#else
float cIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
bool cCover(float a, float cut, float w) { return a >= cut; }
#define C_BIAS
#endif
`;

// Keep the photographed shading and replace the hue. Lifting dark cloth would magnify its noise,
// so contrast eases off the further a garment is lifted.
export const DYE = /* glsl */`
vec3 cDye(vec3 c, float l, vec4 t, float m) {
  if (t.a <= 0.0 || m <= 0.004) return c;
  float r = (l + 0.002) / (t.a + 0.002);
  float lift = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722)) / t.a;
  float g = mix(1.0, 0.6, clamp(log2(max(lift, 1.0)) * 0.35, 0.0, 1.0));
  r = min(pow(r, g), 3.0);
  return mix(c, min(t.rgb * r, vec3(0.95)), m);
}
`;

const FPARS = /* glsl */`
uniform highp sampler2DArray tCol;
#ifndef C_CARDS
uniform highp sampler2DArray tMask;
#endif
#ifdef C_MAPS
uniform highp sampler2DArray tDat;
#endif
uniform vec4 cLook;   // x: wetness, y: sheen, z: rim boost, w: exposure-relative gain
uniform vec4 cBack;   // backlight colour and strength
uniform vec3 cBackDir;
varying vec3 vCUv; varying vec4 vCEx; varying float vCFade; varying vec3 vCRest; varying vec3 vCTan;
flat varying vec4 vCTop; flat varying vec4 vCLegs; flat varying vec4 vCAcc; flat varying vec4 vCPar; flat varying vec4 vCSkin;
float cLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 cLin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
${NOISE}
${DYE}
mat3 cFrame(vec3 p, vec3 N, vec2 uv) {
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)); float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return mat3(T * k, B * k, N);
}
// surface state shared with the lighting below
float gSkin = 0.0, gHair = 0.0, gCloth = 0.0, gEye = 0.0, gThin = 0.0, gOcc = 1.0, gShift = 0.0, gMouth = 0.0;
vec3 gNg = vec3(0.0, 0.0, 1.0), gTan = vec3(0.0, 1.0, 0.0);
#ifdef C_FINE
vec3 cHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// gradient noise, roughly -1..1
float cNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  #define CG(o) dot(cHash3(i + o) * 2.0 - 1.0, f - o)
  return 1.6 * mix(mix(mix(CG(vec3(0, 0, 0)), CG(vec3(1, 0, 0)), u.x), mix(CG(vec3(0, 1, 0)), CG(vec3(1, 1, 0)), u.x), u.y),
                   mix(mix(CG(vec3(0, 0, 1)), CG(vec3(1, 0, 1)), u.x), mix(CG(vec3(0, 1, 1)), CG(vec3(1, 1, 1)), u.x), u.y), u.z);
}
#endif
`;

const FCOL = /* glsl */`
#ifdef C_FADE
if (vCFade != 0.0) { float n = cIgn(gl_FragCoord.xy); if (vCFade > 0.0 ? n > vCFade : n < 1.0 + vCFade) discard; }
#endif
vec4 cTx = texture(tCol, vCUv C_BIAS);
vec3 cAlb; float cRg = 0.8; vec2 cN = vec2(0.0);
float cAo = vCEx.x;
#ifdef C_CARDS
{
  // coverage thins out in lower mips; lift it back
  vec2 tx = vCUv.xy * vec2(textureSize(tCol, 0).xy);
  vec2 dx = dFdx(tx), dy = dFdy(tx);
  float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float cov = cTx.g * (1.0 + mip * 0.3);
  if (!cCover(cov, 0.4, 0.5)) discard;
  float sh = cTx.r * cTx.r * 4.0;
  cAlb = vCTop.rgb * sh;
  gShift = (cTx.r - 0.5) * 0.8;
  cRg = 0.5; gHair = 1.0;
}
#else
{
  cAlb = cLin(cTx.rgb);
  vec3 mk = texture(tMask, vCUv).rgb;
  float l = cLum(cAlb);
  bool head = vCEx.z > 0.5;
  gSkin = vCEx.y;
  #ifdef C_MAPS
  vec3 dt = texture(tDat, vCUv C_BIAS).rgb;
  cN = dt.xy - 0.502; cRg = dt.z;
  #endif
  if (head) {
    if (vCEx.z > 4.5) {
      // inside the mouth
      gSkin = 0.0; cRg = 0.4; cN = vec2(0.0); cAlb *= cAo * 1.3; gMouth = 1.0;
    } else if (vCEx.z > 3.5) {
      // the eye: wet, and shaded by the lids above
      gEye = 1.0; gSkin = 0.0; cRg = 0.08; cN = vec2(0.0);
      float lid = 1.0 - smoothstep(-0.004, 0.005, vCRest.y);
      cAlb *= mix(0.22, 0.62, lid);
    } else {
      gSkin = mk.r; gThin = mk.g; gHair = mk.b;
      cAlb = cDye(cAlb, l, vCAcc, mk.b);
      cAlb *= mix(vec3(1.0), vCSkin.rgb, gSkin);
      #ifndef C_MAPS
      cRg = mix(0.6, 0.5, gSkin);
      #endif
      gShift = clamp((l / max(cLum(vCTop.rgb), 0.01) - 1.0) * 0.3, -0.3, 0.3);
    }
  } else {
    cAlb = cDye(cAlb, l, vCTop, mk.r);
    cAlb = cDye(cAlb, l, vCLegs, mk.g);
    cAlb = cDye(cAlb, l, vCAcc, mk.b);
    gCloth = clamp(mk.r + mk.g + mk.b, 0.0, 1.0);
    gSkin *= 1.0 - gCloth;
    cAlb *= mix(vec3(1.0), vCSkin.rgb, gSkin);
    #ifndef C_MAPS
    cRg = mix(0.8, 0.5, gSkin);
    #endif
    cRg = mix(cRg, 0.36, vCPar.x * gCloth);
  }
  // rain darkens cloth and slicks every surface
  cAlb *= 1.0 - 0.35 * cLook.x * (1.0 - gSkin) * (1.0 - gEye);
  cRg = mix(cRg, 0.3, cLook.x * 0.7 * (1.0 - gEye));
}
#endif
gOcc = cAo;
diffuseColor.rgb = cAlb * mix(1.0, cAo, 0.3);
`;
const FNRM = /* glsl */`
#include <normal_fragment_maps>
gNg = normal;
gTan = normalize(vCTan - normal * dot(vCTan, normal) + vec3(0.0, 1e-4, 0.0));
#if defined(C_MAPS) && !defined(C_CARDS)
{
  vec2 uvn = vec2(vCUv.x, -vCUv.y);
  mat3 tbn = cFrame(-vViewPosition, normal, uvn);
  vec3 mn = vec3(cN, sqrt(max(1.0 - dot(cN, cN), 0.05)));
  normal = normalize(tbn * mn);
  #ifdef C_FINE
  // pores, only where they are large enough on screen to resolve
  float px = length(fwidth(vCRest));
  float fine = gSkin * (1.0 - smoothstep(0.0006, 0.0022, px));
  if (fine > 0.01) {
    vec3 q = vCRest * 420.0;
    vec3 g = vec3(cNoise(q), cNoise(q + 17.3), cNoise(q * 0.37 + 5.1));
    normal = normalize(normal + (tbn[0] * g.x + tbn[1] * g.y) * 0.07 * fine);
    roughnessFactor = clamp(roughnessFactor + (g.z * 0.08 + g.x * 0.04) * fine, 0.25, 1.0);
  }
  #endif
}
#endif
`;
const FMAT = /* glsl */`
#include <lights_physical_fragment>
// skin reflects a little less than the default dielectric; hair and cloth less still head-on
material.specularColor = mix(material.specularColor, vec3(0.028), gSkin);
material.specularColor = mix(material.specularColor, vec3(0.025), gEye);
material.specularColor *= 1.0 - 0.5 * gCloth * (1.0 - vCPar.x) - 0.6 * gHair;
material.specularF90 *= 1.0 - 0.6 * gHair - 0.4 * gCloth * (1.0 - vCPar.x);
`;

// Light on skin, hair, eyes and cloth.
const FBRDF = /* glsl */`
void cDirect(const in IncidentLight directLight, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, Lc = directLight.color;
  float nl = dot(N, L), ng = dot(gNg, L), s = saturate(nl);
  vec3 alb = material.diffuseColor * RECIPROCAL_PI;
  if (gEye > 0.5) {
    reflectedLight.directDiffuse += Lc * saturate(ng * 0.5 + 0.3) * 0.8 * alb;
    vec3 H = normalize(L + V); float nh = saturate(dot(N, H));
    reflectedLight.directSpecular += Lc * (pow(nh, 600.0) * 3.0 + pow(nh, 80.0) * 0.04) * smoothstep(-0.1, 0.3, ng);
    return;
  }
  // the soft wrap the renderer gives every character
  float wr = saturate((nl + 0.25) / 1.25);
  vec3 dif = vec3(mix(s, wr * wr, 0.6));
  vec3 spec = vec3(0.0);
  if (gSkin > 0.01) {
    // light travels under the skin, red furthest, and blurs fine relief on the way
    vec3 w = vec3(0.42, 0.17, 0.10) * (1.0 + gThin * 0.8);
    vec3 nn = vec3(mix(nl, ng, 0.7), mix(nl, ng, 0.35), mix(nl, ng, 0.1));
    vec3 sc = saturate((nn + w) / (1.0 + w));
    sc = mix(sc, sc * sc * (3.0 - 2.0 * sc), 0.5) / (1.0 + w * 0.45);
    dif = mix(dif, sc, gSkin);
    // through ears and nostrils
    float thru = pow(saturate(dot(V, -normalize(L + gNg * 0.4))), 3.0) * gThin;
    dif += vec3(1.0, 0.28, 0.12) * thru * 0.8;
    if (s > 0.0) {
      PhysicalMaterial m2 = material; m2.roughness = max(material.roughness * 0.75, 0.3);
      spec = min((0.85 * BRDF_GGX(L, V, N, material) + 0.15 * BRDF_GGX(L, V, N, m2)) * s, vec3(0.5)) * 0.8 * gSkin;
    }
  }
  float other = 1.0 - gSkin;
  if (gHair > 0.01) {
    float hw = saturate(ng * 0.6 + 0.4);
    dif = mix(dif, vec3(hw * hw * 1.25), gHair);
    vec3 H = normalize(L + V);
    vec3 T1 = normalize(gTan + N * (gShift - 0.1)), T2 = normalize(gTan + N * (gShift + 0.15));
    float d1 = dot(T1, H), d2 = dot(T2, H);
    float s1 = pow(sqrt(max(1.0 - d1 * d1, 0.0)), 60.0), s2 = pow(sqrt(max(1.0 - d2 * d2, 0.0)), 18.0);
    float vis = smoothstep(-0.25, 0.45, ng) * gOcc;
    spec += (s1 * 0.012 + s2 * 0.16 * (material.diffuseColor + 0.01)) * vis * gHair;
    other = max(other - gHair, 0.0);
  }
  if (other > 0.01 && s > 0.0) {
    spec += BRDF_GGX(L, V, N, material) * s * other * (1.0 - gMouth);
    // fibres standing off woven cloth catch light at grazing angles
    float nv = saturate(dot(N, V)), fz = 1.0 - nv;
    dif += gCloth * (1.0 - vCPar.x) * fz * fz * fz * s * 0.8;
  }
  reflectedLight.directDiffuse += Lc * dif * alb;
  reflectedLight.directSpecular += Lc * min(spec, vec3(8.0));
}
#undef RE_Direct
#define RE_Direct cDirect
`;

// read at compile time: the renderer extends this chunk when it starts
const flight = () => THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color *= cSun;');
const FPRE = /* glsl */`
float cSun = mix(1.0, cAo, 0.4 + 0.6 * gMouth);
float cFill = vCPar.z;
#ifdef C_OWN
// Fill added to lift a crowd arrives from above and one side, so that it models faces and does not flatten them.
vec3 cUp = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));
#ifdef MX_KEY0
vec3 cKey = normalize(vec3(MX_KEY0.x, 0.6, 0.5) + cUp * 0.5);
#else
vec3 cKey = normalize(vec3(0.4, 0.6, 0.5) + cUp * 0.5);
#endif
float cForm = dot(normal, cKey);
cFill = cFill > 1.0 ? 1.0 + (cFill - 1.0) * clamp(1.15 + cForm * 0.9, 0.6, 1.9) : cFill;
cFill *= 1.0 + gSkin * clamp(cForm - 0.25, -0.8, 0.6) * 0.2;
#endif
#ifdef MX
mxAmb = cAo * cFill;
#endif
`;
// The renderer's rim for characters is broad on hair and shoulders; crowds take less of it.
const RIM = /reflectedLight\.directSpecular \+= (rimC \* \([^;]*material\.roughness[^;]*\));/;
const fmaps = () => {
  const c = THREE.ShaderChunk.lights_fragment_maps;
  return RIM.test(c) ? c.replace(RIM, 'reflectedLight.directSpecular += $1 * mix(mix(0.8, 0.85, gSkin), 0.3, gHair) * (1.0 - gEye - gMouth);') : '#include <lights_fragment_maps>';
};
const FPOST = /* glsl */`
#include <aomap_fragment>
#if !defined(MX) || defined(MX_LITE)
reflectedLight.indirectDiffuse *= cAo * cFill; reflectedLight.indirectSpecular *= cAo * cFill;
#endif
// per-person share of the scene's light
reflectedLight.directDiffuse *= vCPar.y; reflectedLight.directSpecular *= vCPar.y;
{
  vec3 V = normalize(vViewPosition);
  float nv = saturate(dot(normal, V)), rim = 1.0 - nv;
  float lit = cLum(reflectedLight.directDiffuse) / max(cLum(material.diffuseColor), 0.03);
  float amb = cLum(reflectedLight.indirectDiffuse) / max(cLum(material.diffuseColor), 0.03);
  // occluded skin keeps a warm bounce
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.12, 0.97, 0.93), saturate(gSkin * (1.0 - cAo) * 2.0));
  #ifndef C_OWN
  reflectedLight.directDiffuse += material.diffuseColor * vec3(0.16, 0.035, 0.015) * gSkin * (lit * 0.5 + amb * 0.6) * (0.4 + rim);
  reflectedLight.indirectSpecular += reflectedLight.indirectDiffuse * gHair * 0.15;
  #else
  // fine down on the skin softens its edge; strands pick up the sky along their length
  reflectedLight.indirectDiffuse += material.diffuseColor * rim * rim * rim * gSkin * amb * 0.12;
  reflectedLight.indirectSpecular += (material.diffuseColor * 0.5 + 0.004) * gHair * amb * 0.2 * saturate(dot(gNg, normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))) * 0.5 + 0.5);
  // a catchlight from the surroundings keeps eyes alive
  if (gEye > 0.5) {
    vec3 R = reflect(-V, normal);
    float sky = smoothstep(0.1, 0.7, (transpose(mat3(viewMatrix)) * R).y);
    reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * 0.8 + (amb + lit * 0.3) * (0.01 + 0.07 * sky) * (1.0 - smoothstep(0.0, 0.006, vCRest.y));
  }
  #endif
  // soft sheen of woven cloth toward the silhouette
  float sh = rim * rim * rim * gCloth * cLook.y * (1.0 - vCPar.x);
  reflectedLight.indirectDiffuse += (material.diffuseColor * 0.8 + 0.01) * sh * (amb + lit * 0.25);
  if (cBack.w > 0.0) {
    vec3 bd = normalize((viewMatrix * vec4(cBackDir, 0.0)).xyz);
    float edge = 1.0 - saturate(dot(nonPerturbedNormal, V));
    float k = saturate(dot(nonPerturbedNormal, bd) * 0.7 + 0.3) * edge * edge * edge * cBack.w * cAo;
    reflectedLight.directDiffuse += cBack.rgb * k * (material.diffuseColor * 1.2 + 0.05);
  }
}
`;

/**
 * o: {bones, maps, cards, fade, depth, own, fine}
 * own: light skin, hair and eyes with the model above. fine: add pores up close.
 */
export function bodyMaterial(U, o) {
  const key = `crowd-body-${o.bones}${o.maps || 0}${o.cards ? 'c' : ''}${o.fade ? 'f' : ''}${o.depth ? 'd' : ''}${o.own ? 'o' : ''}${o.fine ? 'p' : ''}`;
  let m;
  if (o.depth) m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  else {
    m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: o.cards ? THREE.DoubleSide : THREE.FrontSide });
    m.defines = { ...(m.defines || {}) };
    if (o.maps) m.defines.C_MAPS = o.maps;
    if (o.cards) m.defines.C_CARDS = '';
    if (o.fade) m.defines.C_FADE = '';
    if (o.own) m.defines.C_OWN = '';
    if (o.fine) m.defines.C_FINE = '';
  }
  m.name = 'crowd'; m.userData.finish = false; m.userData.character = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS + (o.depth ? '' : VOUT));
    if (o.depth) v = v.replace('#include <begin_vertex>', skin(o.bones, false) + 'vec3 transformed = cW;');
    else {
      v = v.replace('#include <beginnormal_vertex>', skin(o.bones) + 'vec3 objectNormal = normalize(vec3(dot(cM0.xyz, aNrm), dot(cM1.xyz, aNrm), dot(cM2.xyz, aNrm)));')
        .replace('#include <begin_vertex>', `vec3 transformed = cW;
vec4 cCard = cT(${ROW + 4}, cRow);
bool cHd = cPart > 0.5;
vCFade = cSl.y; vCRest = cRest;
vCEx = vec4(mod(cEx, 128.0) / 127.0, floor(cEx / 128.0) / 127.0, cPart, 0.0);
vCPar = cT(${ROW + 5}, cRow);
// hair falls from the crown
vec3 cFall = normalize(cRest - vec3(0.0, 0.16, -0.07) + vec3(0.0, -0.08, 0.0));
vCTan = mat3(viewMatrix) * vec3(dot(cM0.xyz, cFall), dot(cM1.xyz, cFall), dot(cM2.xyz, cFall));
#ifdef C_CARDS
vCUv = vec3(aUv, cH4.w); vCTop = cCard; vCLegs = vCAcc = vCSkin = vec4(0.0);
#else
vCUv = vec3(aUv, cHd ? cH4.z : cCard.w);
vCTop = cHd ? cCard : cT(${ROW}, cRow); vCLegs = cT(${ROW + 1}, cRow); vCAcc = cT(cHd ? ${ROW + 3} : ${ROW + 2}, cRow);
vCSkin = cHd ? cK1 : cK0;
#endif`);
    }
    // Geometry without a normal attribute is flat shaded by default; normals come from the vertex store here.
    sh.vertexShader = '#undef FLAT_SHADED\n' + v;
    if (!o.depth) {
      let f = '#undef FLAT_SHADED\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS)
        .replace('#include <color_fragment>', FCOL)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRg;')
        .replace('#include <normal_fragment_maps>', FNRM)
        .replace('#include <lights_physical_fragment>', FMAT)
        .replace('#include <lights_fragment_begin>', () => FPRE + flight())
        .replace('#include <lights_fragment_maps>', fmaps)
        .replace('#include <aomap_fragment>', FPOST);
      if (o.own) f = f.replace('#include <lights_physical_pars_fragment>', () => THREE.ShaderChunk.lights_physical_pars_fragment + FBRDF);
      // hair cards are lit with the normal of the head beneath, from either side
      if (o.cards) f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
      sh.fragmentShader = f;
    }
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** Motion vectors for a batch: the same skinning, read once more from last frame's poses. */
export function bodyVelocity(U, bones, prev) {
  const old = skin(bones, false).split('int cJ = int(aJ.x) * 3;')[1].replace(/cT\(/g, 'cO(');
  return {
    uniforms: { tPose: U.tPose, tGeo: U.tGeo, tPrev: prev },
    vertexShader: `#include <common>\n${VPARS}\nuniform highp sampler2D tPrev;\nvec4 cO(int x, int y) { return texelFetch(tPrev, ivec2(x, y), 0); }\nvoid main(){\n${skin(bones, false)}\nvec3 transformed = cW;\n#include <project_vertex>\n}`,
    prev: `int cJ = int(aJ.x) * 3;${old}transformed = cW;`,
  };
}
