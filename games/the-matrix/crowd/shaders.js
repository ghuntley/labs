// Skinning and surface shading for crowd bodies, as extensions of three's standard material.
import * as THREE from '../vendor/three.module.min.js';

export const ROW = 72;          // first texel after the bone matrices
export const ROW_W = 80;
export const SLOT_BITS = 13;    // vertices per body < 8192
export const GEO_W = 1024;      // vertices per row of the geometry store (two texels each)

// Every body lives in one texture. A vertex id carries the draw slot above SLOT_BITS and the
// vertex within the body below, so any mix of bodies is drawn in one call.
// Slot = row * 2 + k; texel ROW+6 of the row holds (first vertex, fade) for k = 0 and k = 1.
export const VPARS = /* glsl */`
uniform highp sampler2D tPose;
uniform highp usampler2D tGeo;
vec4 cT(int x, int y) { return texelFetch(tPose, ivec2(x, y), 0); }
vec4 cUnpack(uint v) { return vec4(uvec4(v, v >> 8u, v >> 16u, v >> 24u) & 255u); }
`;
const VOUT = /* glsl */`
varying vec3 vCUv; varying vec4 vCEx; varying float vCFade;
flat varying vec4 vCTop; flat varying vec4 vCLegs; flat varying vec4 vCAcc; flat varying vec4 vCPar;
`;
export const skin = (n, full = true) => /* glsl */`
int cSlot = gl_VertexID >> ${SLOT_BITS}, cRow = cSlot >> 1;
vec4 cS4 = cT(${ROW + 6}, cRow);
vec2 cSl = (cSlot & 1) == 0 ? cS4.xy : cS4.zw;
int cVi = int(cSl.x + 0.5) + (gl_VertexID & ${(1 << 13) - 1});
ivec2 cGa = ivec2((cVi & ${GEO_W - 1}) * 2, cVi >> 10);
uvec4 g0 = texelFetch(tGeo, cGa, 0), g1 = texelFetch(tGeo, cGa + ivec2(1, 0), 0);
vec4 cP = vec4(vec3(ivec3(int(g0.x << 16u) >> 16, int(g0.x) >> 16, int(g0.y << 16u) >> 16)) / 16000.0, 1.0);
vec4 aJ = cUnpack(g1.x), aW = cUnpack(g1.y) / 255.0;
int cJ = int(aJ.x) * 3;
vec4 cM0 = cT(cJ, cRow) * aW.x, cM1 = cT(cJ + 1, cRow) * aW.x, cM2 = cT(cJ + 2, cRow) * aW.x;
${['y', 'z', 'w'].slice(0, n - 1).map(c => `if (aW.${c} > 0.0) { cJ = int(aJ.${c}) * 3; cM0 += cT(cJ, cRow) * aW.${c}; cM1 += cT(cJ + 1, cRow) * aW.${c}; cM2 += cT(cJ + 2, cRow) * aW.${c}; }`).join('\n')}
${n < 4 ? `{ float cS = 1.0 / max(${['aW.x', 'aW.y', 'aW.z'].slice(0, n).join(' + ')}, 1e-3); cM0 *= cS; cM1 *= cS; cM2 *= cS; }` : ''}
vec3 cW = vec3(dot(cM0, cP), dot(cM1, cP), dot(cM2, cP));
${full ? `vec3 aNrm = vec3(ivec3(int(g0.z << 24u) >> 24, int(g0.z << 16u) >> 24, int(g0.z << 8u) >> 24)) / 127.0;
float cPart = float(g0.z >> 24u), cEx = float(g0.y >> 16u);
vec2 aUv = vec2(float(g0.w & 65535u), float(g0.w >> 16u)) / 65535.0;` : ''}
`;

// Keep the photographed shading and replace the hue. Lifting dark cloth would magnify its noise,
// so contrast eases off the further a garment is lifted.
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
uniform highp sampler2DArray tCol; uniform highp sampler2DArray tMask;
#ifdef C_MAPS
uniform highp sampler2DArray tDat;
#endif
uniform vec4 cLook;   // x: wetness, y: sheen, z: rim boost, w: exposure-relative gain
uniform vec4 cBack;   // backlight colour and strength
uniform vec3 cBackDir;
varying vec3 vCUv; varying vec4 vCEx; varying float vCFade;
flat varying vec4 vCTop; flat varying vec4 vCLegs; flat varying vec4 vCAcc; flat varying vec4 vCPar;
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
`;

const FCOL = /* glsl */`
#ifdef C_FADE
if (vCFade != 0.0) { float n = cIgn(gl_FragCoord.xy); if (vCFade > 0.0 ? n > vCFade : n < 1.0 + vCFade) discard; }
#endif
vec4 cTx = texture(tCol, vCUv C_BIAS);
vec3 cAlb; float cRg = 0.8, cCloth = 0.0, cSkin = vCEx.y, cHair = 0.0; vec2 cN = vec2(0.0);
#ifdef C_CARDS
{
  // coverage thins out in lower mips; lift it back
  vec2 tx = vCUv.xy * vec2(textureSize(tCol, 0).xy);
  vec2 dx = dFdx(tx), dy = dFdy(tx);
  float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float cov = cTx.g * (1.0 + mip * 0.3);
  if (!cCover(cov, 0.4, 0.35)) discard;
  float sh = cTx.r * cTx.r * 4.0, wm = (cTx.b - 0.5) * 0.6;
  cAlb = vCTop.rgb * sh * vec3(1.0 + wm, 1.0, 1.0 - wm);
  cRg = 0.62; cHair = 1.0; cSkin = 0.0;
}
#else
{
  cAlb = cLin(cTx.rgb);
  vec3 mk = texture(tMask, vCUv).rgb;
  float l = cLum(cAlb);
  cAlb = cDye(cAlb, l, vCTop, mk.r);
  cAlb = cDye(cAlb, l, vCLegs, mk.g);
  cAlb = cDye(cAlb, l, vCAcc, mk.b);
  bool head = vCEx.z > 0.5;
  cCloth = head ? 0.0 : clamp(mk.r + mk.g + mk.b, 0.0, 1.0);
  cHair = head ? mk.b : 0.0;
  #ifdef C_MAPS
  vec3 dt = texture(tDat, vCUv C_BIAS).rgb;
  cN = (dt.xy - 0.502) * 1.0; cRg = dt.z;
  #else
  cRg = mix(0.8, 0.55, cSkin);
  #endif
  cRg = mix(cRg, 0.36, vCPar.x * cCloth);
  // rain darkens cloth and slicks every surface
  cAlb *= 1.0 - 0.35 * cLook.x * (1.0 - cSkin);
  cRg = mix(cRg, 0.3, cLook.x * 0.7);
}
#endif
float cAo = vCEx.x;
diffuseColor.rgb = cAlb * mix(1.0, cAo, 0.35);
`;
const FNRM = /* glsl */`
#include <normal_fragment_maps>
#if defined(C_MAPS) && !defined(C_CARDS)
{
  vec2 uvn = vec2(vCUv.x, -vCUv.y);
  mat3 tbn = cFrame(-vViewPosition, normal, uvn);
  vec3 mn = vec3(cN, sqrt(max(1.0 - dot(cN, cN), 0.05)));
  normal = normalize(tbn * mn);
}
#endif
`;
// read at compile time: the renderer extends this chunk when it starts
const flight = () => THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color *= cSun;');
const FPRE = /* glsl */`
float cSun = mix(1.0, cAo, 0.4);
#ifdef MX
mxAmb = cAo * vCPar.z;
#endif
`;
const FPOST = /* glsl */`
#include <aomap_fragment>
#if !defined(MX) || defined(MX_LITE)
reflectedLight.indirectDiffuse *= cAo * vCPar.z; reflectedLight.indirectSpecular *= cAo * vCPar.z;
#endif
// per-person share of the scene's light
reflectedLight.directDiffuse *= vCPar.y; reflectedLight.directSpecular *= vCPar.y;
{
  vec3 V = normalize(vViewPosition);
  float nv = saturate(dot(normal, V)), rim = 1.0 - nv;
  float lit = cLum(reflectedLight.directDiffuse) / max(cLum(material.diffuseColor), 0.03);
  float amb = cLum(reflectedLight.indirectDiffuse) / max(cLum(material.diffuseColor), 0.03);
  // light bleeding through skin warms the terminator
  reflectedLight.directDiffuse += material.diffuseColor * vec3(0.16, 0.035, 0.015) * cSkin * (lit * 0.5 + amb * 0.6) * (0.4 + rim);
  // soft sheen of woven cloth toward the silhouette
  float sh = rim * rim * rim * cCloth * cLook.y * (1.0 - vCPar.x);
  reflectedLight.indirectDiffuse += (material.diffuseColor * 0.8 + 0.02) * sh * (amb + lit * 0.3);
  // hair catches a broad highlight
  reflectedLight.indirectSpecular += reflectedLight.indirectDiffuse * cHair * 0.15;
  if (cBack.w > 0.0) {
    vec3 bd = normalize((viewMatrix * vec4(cBackDir, 0.0)).xyz);
    float edge = 1.0 - saturate(dot(nonPerturbedNormal, V));
    float k = saturate(dot(nonPerturbedNormal, bd) * 0.7 + 0.3) * edge * edge * edge * cBack.w * cAo;
    reflectedLight.directDiffuse += cBack.rgb * k * (material.diffuseColor * 1.2 + 0.05);
  }
}
`;

/**
 * o: {bones, maps, cards, fade, depth}
 */
export function bodyMaterial(U, o) {
  const key = `crowd-body-${o.bones}${o.maps}${o.cards ? 'c' : ''}${o.fade ? 'f' : ''}${o.depth ? 'd' : ''}`;
  let m;
  if (o.depth) m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  else {
    m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: o.cards ? THREE.DoubleSide : THREE.FrontSide });
    m.defines = { ...(m.defines || {}) };
    if (o.maps) m.defines.C_MAPS = o.maps;
    if (o.cards) m.defines.C_CARDS = '';
    if (o.fade) m.defines.C_FADE = '';
  }
  m.name = 'crowd'; m.userData.finish = false; m.userData.character = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS + (o.depth ? '' : VOUT));
    if (o.depth) v = v.replace('#include <begin_vertex>', skin(Math.min(o.bones, 2), false) + 'vec3 transformed = cW;');
    else {
      v = v.replace('#include <beginnormal_vertex>', skin(o.bones) + 'vec3 objectNormal = normalize(vec3(dot(cM0.xyz, aNrm), dot(cM1.xyz, aNrm), dot(cM2.xyz, aNrm)));')
        .replace('#include <begin_vertex>', `vec3 transformed = cW;
vec4 cCard = cT(${ROW + 4}, cRow);
vCUv = vec3(aUv, cCard.w); vCFade = cSl.y;
vCEx = vec4(mod(cEx, 128.0) / 127.0, floor(cEx / 128.0) / 127.0, cPart, cP.y);
vCPar = cT(${ROW + 5}, cRow);
#ifdef C_CARDS
vCTop = cCard; vCLegs = vCAcc = vec4(0.0);
#else
vCTop = cT(${ROW}, cRow); vCLegs = cT(${ROW + 1}, cRow); vCAcc = cT(cPart > 0.5 ? ${ROW + 3} : ${ROW + 2}, cRow);
#endif`);
    }
    // Geometry without a normal attribute is flat shaded by default; normals come from the vertex store here.
    sh.vertexShader = '#undef FLAT_SHADED\n' + v;
    if (!o.depth) {
      let f = '#undef FLAT_SHADED\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS)
        .replace('#include <color_fragment>', FCOL)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRg;')
        .replace('#include <normal_fragment_maps>', FNRM)
        .replace('#include <lights_fragment_begin>', () => FPRE + flight())
        .replace('#include <aomap_fragment>', FPOST);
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
