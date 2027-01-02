// Character materials: three.js PBR extended with skin scattering, hair anisotropy,
// per-vertex cloth response and the renderer's baked room light.
import * as THREE from '../../gfx/three.js';
import { EXPOSURE, EXPOSURE_PARS } from './exposure.js';
import { TUNING as T } from './tuning.js';
import { LENS_PARS, LENS_SURF, LENS_DIRECT, LENS_LIGHT } from './lens.js';
import { SKIN_PARS, SKIN_PRE, SKIN_LIGHT, skinHook } from './skinlight.js';
import { IND_PARS, INDIRECT } from '../../gfx/materials.js';
import { HOST_U } from './host.js';
import { STRAND_VPARS, STRAND_VMAIN, STRAND_VPOST, STRAND_PARS, STRAND_SURF, STRAND_DIRECT, STRAND_LIGHT, FIBRE_KIND_VPARS, FIBRE_VMAIN, FIBRE_VPOST, FIBRE_SURF } from './hairlight.js';
import { FUR_VPARS, FUR_VMAIN, FUR_VPOST, FUR_PARS, FUR_SURF } from './fur.js';
import { WEAR_VPARS, WEAR_VMAIN, WEAR_PARS, WEAR_SURF, PROP_VPARS, PROP_PARS, PROP_SURF } from './surface.js';

export const FX_SLOTS = ['ash', 'paint', 'grime', 'glow', 'dissolve', 'wet', 'mud', 'sweat', 'mouthseal', 'flash', 'ghost', 'dust', 'frost', 'coat', 'soot', 'x2'];

const COMMON = /* glsl */`
uniform vec4 uFx[4];
uniform vec4 uFxT; // time, height, seed, flash scale
uniform vec3 uGlow;
uniform sampler2D uCNoise;
varying vec4 vRestP; varying vec4 vRestQ;
#define vRest vRestP.xyz
#define vCUv vec2(vRestP.w, vRestQ.w)
#define vRestN vRestQ.xyz
#define FX(i) uFx[i / 4][i % 4]
`;

const NOISE = /* glsl */`
vec3 cSafe(vec3 v, vec3 alt){ float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : alt; }
float cHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cHash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash3(i), cHash3(i + vec3(1,0,0)), f.x), mix(cHash3(i + vec3(0,1,0)), cHash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cHash3(i + vec3(0,0,1)), cHash3(i + vec3(1,0,1)), f.x), mix(cHash3(i + vec3(0,1,1)), cHash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec4 cTex(vec3 p, vec3 n, float s){ vec3 w = abs(n) + 0.001; w *= w; w *= w; w /= (w.x + w.y + w.z);
  return texture2D(uCNoise, p.zy * s) * w.x + texture2D(uCNoise, p.xz * s) * w.y + texture2D(uCNoise, p.xy * s) * w.z; }
`;

const FALLBACK_ENV = /* glsl */`
vec3 cEnv(vec3 r, float rough){
  float y = r.y;
  vec3 sky = mix(vec3(0.30, 0.34, 0.33), vec3(0.75, 0.82, 0.80), smoothstep(0.0, 0.8, y));
  vec3 gnd = mix(vec3(0.10, 0.11, 0.10), vec3(0.03), smoothstep(0.0, -0.6, y));
  float s = 0.02 + rough * 0.6;
  vec3 c = mix(gnd, sky, smoothstep(-s, s, y));
  float a = atan(r.z, r.x);
  float win = smoothstep(0.55 - rough, 0.75, sin(a * 5.0) * 0.5 + 0.5) * smoothstep(0.05, 0.2, y) * smoothstep(0.75, 0.5, y);
  return c + win * (1.0 - rough) * 1.2;
}
`;

const FRAG_HEAD = /* glsl */`
float cAO = 1.0; float cCoat = 0.0; float cCoatR = 0.1; vec3 cSheen = vec3(0.0); float cSheenR = 0.5;
float cSSS = 0.0; float cSpec = 1.0; vec3 cN = vec3(0.0, 0.0, 1.0); vec3 cEmit = vec3(0.0); float cAniso = 0.0; vec3 cTan = vec3(0.0, 1.0, 0.0);
float cShift = 0.0; vec3 cNg = vec3(0.0, 0.0, 1.0); float cRefl = 0.0; float cAlphaCut = 0.0; vec3 cBump = vec3(0.0); float cSpecMax = 1.0;
vec3 cNs = vec3(0.0, 0.0, 1.0); vec3 cNd = vec3(0.0, 0.0, 1.0); float cCurv = 0.3; vec3 cIrisN = vec3(0.0, 0.0, 1.0); float cCaus = 0.0;
vec4 cHandN = vec4(0.0); vec2 cHandUv = vec2(0.0); float cWrap = 1.0; float cFuzz = 0.0;
float cLip = 0.0; float cTear = 0.0; float cOcc = 1.0; float cIris = 0.0; float cGain = 1.0; vec3 cGlint = vec3(0.0);
${EXPOSURE_PARS}
${SKIN_PARS}
`;

const FX_SURFACE = /* glsl */`
#ifdef C_FX
{
  float t = uFxT.x; float hN = vRest.y / uFxT.y;
  vec4 nz = cTex(vRest + uFxT.z, vRestN, 2.2);
  vec4 nf = cTex(vRest + uFxT.z, vRestN, 9.0);
  float up = clamp(vRestN.y * 0.5 + 0.5, 0.0, 1.0), fwd = clamp(vRestN.z * 0.5 + 0.5, 0.0, 1.0);
  // wet
  float wet = FX(5);
  if (wet > 0.0) {
    float streak = cTex(vRest * vec3(6.0, 0.6, 6.0) + vec3(0.0, t * 0.05, 0.0), vRestN, 3.0).g;
    float w = clamp(wet * (0.75 + 0.5 * streak), 0.0, 1.0);
    #ifdef C_SKIN
      diffuseColor.rgb *= mix(1.0, 0.92, w);
      float drop = smoothstep(0.62, 0.85, nf.b) * w;
      cN.xy += (nf.rg - 0.5) * 0.2 * drop;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.4), w * 0.7);
      cCoat = max(cCoat, w * 0.12 + drop * 0.2); cCoatR = mix(cCoatR, 0.25, w);
    #else
      float absorb = smoothstep(0.45, 0.8, roughnessFactor);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6), w * (1.0 - metalnessFactor) * smoothstep(0.3, 0.8, roughnessFactor));
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, mix(0.36, 0.55, absorb)), w * 0.7);
      cCoat = max(cCoat, w * mix(0.3, 0.12, absorb) * (0.6 + 0.8 * streak)); cCoatR = mix(cCoatR, mix(0.2, 0.32, absorb), w);
    #endif
    cSheen *= 1.0 - w * 0.7;
  }
  // sweat
  float sw = FX(7);
  if (sw > 0.0) {
    #ifdef C_SKIN
      vec4 beads = cTex(vRest, vRestN, 22.0);
      float b = smoothstep(0.62, 0.8, beads.b) * sw;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.38), sw * (0.6 + 0.4 * nz.r));
      cCoat = max(cCoat, sw * 0.2 + b * 0.25); cCoatR = 0.22;
      cN.xy += (beads.rg - 0.5) * b * 0.4;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 0.93, 0.92), sw * 0.6);
    #else
      float patchy = smoothstep(0.75 - sw * 0.5, 0.95 - sw * 0.4, nz.r + (1.0 - cAO) * 0.6);
      diffuseColor.rgb *= 1.0 - 0.35 * patchy * sw;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.5), patchy * sw * 0.6);
    #endif
  }
#if !defined(C_EYE) && !defined(C_LENS) && !defined(C_MOUTH)
  // ash blown onto the front of the body
  float ash = max(FX(0), FX(11));
  if (ash > 0.0) {
    float m = smoothstep(1.25 - ash * 0.8, 1.75 - ash * 0.8, nz.r * 0.45 + nf.g * 0.3 + fwd * 0.55 + up * 0.2 + smoothstep(0.4, 0.9, hN) * 0.25);
    float fleck = smoothstep(0.7, 0.85, cTex(vRest, vRestN, 30.0).b) * ash * fwd;
    vec3 grey = vec3(0.30, 0.29, 0.28) * (0.7 + 0.6 * nf.r);
    float k = clamp(m * 0.6 + fleck * 0.45, 0.0, 0.75) * (1.0 - cIn);
    diffuseColor.rgb = mix(diffuseColor.rgb, grey, k);
    roughnessFactor = mix(roughnessFactor, 0.95, k); cSSS *= 1.0 - k; cSpec *= 1.0 - k * 0.7; cCoat *= 1.0 - k; cAniso *= 1.0 - k;
    cSheen = mix(cSheen, vec3(0.2), k * 0.5); cGuard = 1.0 - 0.6 * k;
  }
  // spattered paint
  float pt = FX(1);
  if (pt > 0.0) {
    vec4 sp = cTex(vRest + 3.1, vRestN, 7.0), sp2 = cTex(vRest + 7.7, vRestN, 16.0);
    float m = max(smoothstep(0.86 - pt * 0.3, 0.9 - pt * 0.3, sp.b + (nz.r - 0.5) * 0.5), smoothstep(0.88 - pt * 0.25, 0.92 - pt * 0.25, sp2.b + (nz.g - 0.5) * 0.5)) * (1.0 - cIn);
    vec3 pc = mix(vec3(0.55, 0.05, 0.04), mix(vec3(0.05, 0.15, 0.5), vec3(0.7, 0.5, 0.05), step(0.5, sp2.g)), step(0.45, sp.r));
    diffuseColor.rgb = mix(diffuseColor.rgb, pc, m); roughnessFactor = mix(roughnessFactor, 0.4, m); cSSS *= 1.0 - m; cGuard = 1.0 - m;
  }
  // grime and soot
  float gr = max(FX(2), FX(14));
  if (gr > 0.0) {
    float m = smoothstep(0.9 - gr * 0.7, 1.2 - gr * 0.6, nz.r * 0.6 + nf.g * 0.3 + (1.0 - cAO) * 0.6) * (1.0 - cIn);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.35, 0.32, 0.3), m * 0.85); roughnessFactor = mix(roughnessFactor, 0.85, m * 0.6);
  }
  // mud from the ground up
  float mud = FX(6);
  if (mud > 0.0) {
    float m = smoothstep(mud * 0.6, mud * 0.3, hN + (nz.r - 0.5) * 0.3 + (nf.g - 0.5) * 0.1);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.08, 0.05) * (0.7 + 0.6 * nf.r), m * 0.9); roughnessFactor = mix(roughnessFactor, 0.7, m); cSSS *= 1.0 - m;
  }
#endif
}
#endif
`;

const FX_POST = /* glsl */`
#ifdef C_FX
{
  float fr1 = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  float gl = FX(3);
  if (gl > 0.0) outgoingLight += uGlow * gl * (0.1 + 1.2 * fr1 * fr1);
}
#endif
`;

// The renderer's baked room light, read at the hips and head of each figure (host.js).
const HOST_PARS = IND_PARS + `
uniform vec4 uWear; uniform float uAmb; uniform vec3 uRim; uniform vec3 uFill; uniform vec4 uHostK;
uniform vec4 uHE0; uniform vec4 uHE1; uniform vec3 uHL;
`;
const HOST_INDIRECT = `
vec3 gP = cameraPosition + (-vViewPosition) * mat3(viewMatrix); vec3 gL = uHL; float gAO = 1.0;
vec3 gE = mix(uHE0.rgb, uHE1.rgb, saturate((gP.y - uHE0.w) / max(uHE1.w - uHE0.w, 0.1))) + uFill * PI * (uWear.y > 0.5 ? 1.0 : 0.0);
${INDIRECT}
if (uWear.y < 0.5) irradiance += uFill * PI * (0.6 + 0.4 * geometryNormal.y);
`;
// Rim light on cloth and hair, strongest on the side the key comes from.
const HOST_RIM = `
{
  vec3 hV = normalize(vViewPosition);
  float fr = pow(1.0 - saturate(dot(cNg, hV)), 3.0);
  vec3 wN = inverseTransformDirection(cNg, viewMatrix);
  float side = uWear.y > 0.5 ? 0.5 + 0.8 * saturate(dot(wN, uHL) + 0.3) : 1.0;
  vec3 rimC = (uRim * fr * side * (0.25 + material.diffuseColor) + gE * RECIPROCAL_PI * fr * fr * 0.3 * side * (0.25 + material.diffuseColor)) * uHostK.y * cAO;
  #ifdef C_HAIR
  rimC *= 0.6;
  #endif
  reflectedLight.indirectDiffuse += rimC;
}
`;

// ---------------------------------------------------------------- per-kind surface code
const KINDS = {
  skin: {
    vpars: `attribute vec3 aHead; attribute vec2 aScalp; varying vec4 vHeadS;
#ifdef C_OWN
varying float vCurv;
#endif`,
    vmain: `vHeadS = vec4(aHead, aScalp.x);
#ifdef C_OWN
vCurv = aScalp.y;
#endif`,
    fpars: `varying vec4 vHeadS;
#ifdef C_OWN
varying float vCurv;
#endif
#define vHead vHeadS.xyz
#define vScalp vHeadS.w
float cBlob(vec3 p, vec3 c, vec3 r){ vec3 q = (vec3(abs(p.x), p.yz) - c) / r; return exp(-dot(q, q)); }
uniform sampler2D tAlb; uniform highp sampler2DArray tHead; uniform highp sampler2DArray tPore;
uniform vec3 uSkinAvg, uTint, uHairC, uBeardC, uBrowC, uLipC, uEyeC, uShadowC, uWr;
uniform vec4 uBrowSel, uBrowP; // brow row, brow lift, per-style scalp, blush
uniform vec4 uGroom;  // scalp, beard, goatee, moustache
uniform vec4 uGroom2; // receding, bald crown, 1 when the albedo is this person's own
#ifdef C_OWN
uniform sampler2D tOwnN, tOwnS; // normal xy, cavity; roughness, hair in the albedo, occlusion
#endif
uniform vec4 uMake;   // lip, eyeliner, age, flush
uniform vec4 uMake2;  // eyeshadow, lids closed, definition, bare chest
uniform vec4 uSkinP;  // roughness bias, pore strength, oil, grime
`,
    surf: `
vec2 uv = vCUv;
vec3 alb = texture2D(tAlb, uv).rgb * uTint;
vec4 mk = texture(tHead, vec3(uv, 0.0)), nr = texture(tHead, vec3(uv, 1.0)), g1 = texture(tHead, vec3(uv, 2.0));
vec4 g3 = texture(tHead, vec3(uv, 3.0)), wr = texture(tHead, vec3(uv, 4.0));
vec4 pr = texture(tPore, vec3(uv * 30.0, 0.0)), pr2 = texture(tPore, vec3(uv * 11.0 + 0.37, 0.0));
float own = uGroom2.z, cav = 1.0, fuzz = 0.0;
#ifdef C_OWN
vec3 on_ = texture2D(tOwnN, uv).rgb, os_ = texture2D(tOwnS, uv).rgb;
nr.xy = on_.xy; cav = on_.z; mk.g = os_.x; fuzz = os_.y; mk.r = os_.z;
// light spreading under the skin sees a softer relief
vec2 softN = texture2D(tOwnN, uv, 2.5).xy;
cCurv = vCurv;
#endif
// mk.b: 0 inside the head, 0.4..0.6 how freely light spreads under the skin, above that how thin the flesh is
float spread = clamp((mk.b - 0.4) * 5.0, 0.0, 1.0), thin = clamp((mk.b - 0.6) * 2.5, 0.0, 1.0);
vec3 avg = uTint * uSkinAvg;
float deep = 1.0 - smoothstep(0.08, 0.25, cLum(avg));
float seal = FX(8);
float lipM = g3.r * (1.0 - seal); cLip = lipM;
alb = mix(alb, avg, g3.r * seal);
alb *= 1.0 + (pr2.b - 0.5) * 0.06 * (1.0 - own);
alb = mix(alb, alb * vec3(1.08, 0.86, 0.84), uMake.w * (0.85 - spread * 0.15));
float frontF = smoothstep(0.05, 0.09, vHead.z);
float cheekZ = cBlob(vHead, vec3(0.040, 0.272, 0.11), vec3(0.024, 0.020, 0.05)) * frontF;
float noseZ = cBlob(vHead, vec3(0.0, 0.268, 0.14), vec3(0.018, 0.016, 0.03)) * frontF;
float sockZ = cBlob(vHead, vec3(0.031, 0.302, 0.11), vec3(0.022, 0.014, 0.04)) * frontF;
alb = mix(alb, alb * vec3(1.05, 0.82, 0.82), uBrowP.w * clamp(cheekZ * 1.1 + 0.4 * noseZ, 0.0, 1.0));
// lipstick keeps the shading of the lips beneath
float lipShade = clamp(cLum(alb) / max(cLum(avg) * 0.55, 1e-3), 0.5, 1.3);
alb = mix(alb, uLipC * lipShade * (0.9 + 0.2 * pr2.b), lipM * uMake.x);
float shut = uMake2.y;
float lidZone = g3.b;
alb = mix(alb, mix(alb * uShadowC * 2.0, uShadowC, 0.5) * (0.85 + 0.3 * pr2.b), lidZone * uMake2.x * (1.0 - 0.4 * shut));
alb = mix(alb, uEyeC, g3.g * uMake.y);
// brows live in a frontal projection
vec2 bu = vec2((vHead.x + 0.07) / 0.14, (vHead.y - uBrowP.y - 0.300) / 0.035);
float brow = 0.0; float blod = clamp(log2(max(length(fwidth(vHead.xy)) * 7000.0, 1.0)), 0.0, 5.0);
if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.0 && bu.y < 1.0 && vHead.z > 0.07) brow = dot(textureLod(tHead, vec3(bu.x, 1.0 - (uBrowP.x + 1.0 - bu.y) * 0.25, 5.0), blod), uBrowSel);
float scalpM = uBrowP.z > 0.5 ? smoothstep(0.0, 1.0, vScalp + (pr.a - 0.5) * 0.5 * vScalp * (1.0 - vScalp) * 2.0) : mix(mix(g1.r, g3.a, uGroom2.x), wr.a, uGroom2.y);
float scalp = clamp(scalpM * uGroom.x, 0.0, 1.0);
float beard = clamp(max(max(g1.g * uGroom.y, g1.b * uGroom.z), g1.a * uGroom.w), 0.0, 1.0);
beard = clamp(beard * (0.8 + 0.6 * pr.a * (1.0 - beard)), 0.0, 1.0);
alb = mix(alb, mix(alb * 0.5, uHairC, uBrowP.z > 0.5 ? 0.92 : 0.8), scalp);
alb = mix(alb, mix(alb * vec3(0.55, 0.54, 0.56), uBeardC + 0.008, 0.72), beard * 0.92);
alb = mix(alb, mix(uBrowC, alb * 0.25, 0.25), clamp(brow, 0.0, 1.0) * 0.92);
float hairM = max(scalp, beard);
float wrk = clamp(dot(wr.rgb, uWr * vec3(0.7, 0.6, 0.6) + uMake.z * vec3(0.5, 0.6, 0.7)), 0.0, 1.0);
#ifdef C_OWN
// an expression deepens the creases this face already has
wrk *= (0.7 + 3.0 * (1.0 - cav)) * (1.0 - fuzz);
// and blood rises in skin that is drawn tight
alb = mix(alb, alb * vec3(1.04, 0.95, 0.94), clamp(wrk, 0.0, 1.0) * 0.6);
#endif
alb *= 1.0 - vec3(0.10, 0.14, 0.14) * min(wrk, 1.2);
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 6.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
diffuseColor.rgb = alb;
cAO = mk.r * (1.0 - 0.3 * scalp * uBrowP.z);
// where a low neckline bares the join between head and body, the head's shading eases into the body's
if (uMake2.w > 0.0) cAO = mix(cAO, 0.97, uMake2.w * (1.0 - smoothstep(0.004, 0.05, vHead.y - (0.0723 + 3.5 * vHead.x * vHead.x - 0.13 * vHead.z))));
// a closed lid is a smooth dome: the shading baked for the open eye lets go of it
float lidOpen = 1.0 - shut * smoothstep(0.1, 0.6, lidZone);
cAO = mix(0.85, cAO, lidOpen);
cBaked = vec3(nr.b, nr.a, mk.a) * 2.4;
cFaceK = smoothstep(0.135, 0.195, vHead.y);
cBakeK = lidOpen * cFaceK;
cShapeK = mix(uMake2.z, 1.0, uMake2.w * (1.0 - cFaceK));
// inside the mouth: warm flesh that darkens with depth
float inMouth = (1.0 - smoothstep(0.1, 0.35, mk.b)) * (1.0 - smoothstep(0.04, 0.05, abs(vHead.x))) * (1.0 - smoothstep(0.025, 0.035, abs(vHead.y - 0.235)));
if (inMouth > 0.0) {
  float dp = smoothstep(0.075, 0.125, vHead.z + abs(vHead.x) * 0.6);
  vec3 flesh = mix(vec3(0.035, 0.008, 0.007), mix(avg * vec3(0.6, 0.3, 0.28), vec3(0.16, 0.04, 0.035), 0.6), dp);
  diffuseColor.rgb = mix(diffuseColor.rgb, flesh, inMouth);
  cAO = mix(cAO, 0.3 + 0.3 * dp, inMouth);
  cShapeK *= 1.0 - inMouth; cIn = inMouth;
}
float nearEye = 1.0 - smoothstep(0.012, 0.02, abs(vHead.y - 0.302));
#ifdef C_OWN
float rgh = mix(mk.g, max(mk.g, 0.45), shut * nearEye);
float pk = uSkinP.y * (0.5 + 0.5 * clamp(noseZ + cheekZ, 0.0, 1.0)) * (1.0 - 0.6 * sockZ) * (1.0 - lipM) * smoothstep(0.2, 0.4, mk.b) * (1.0 - fuzz);
float mcav = 1.0, mrough = (pr.r - 0.5) * 0.08;
#ifdef C_FINE
{
  // open pores on nose and cheeks, finer crossed furrows elsewhere; two scales hide the repeat
  vec4 m0 = texture(tPore, vec3(uv * 22.0, 1.0)), m1 = texture(tPore, vec3(mat2(0.8, 0.6, -0.6, 0.8) * uv * 17.0, 2.0));
  float open_ = clamp(noseZ * 1.3 + cheekZ + 0.35 * cBlob(vHead, vec3(0.0, 0.345, 0.11), vec3(0.04, 0.02, 0.06)), 0.0, 1.0);
  vec2 n1 = mat2(0.8, -0.6, 0.6, 0.8) * (m1.xy * 2.0 - 1.0);
  vec2 mn = mix(n1 * 0.7, m0.xy * 2.0 - 1.0, open_);
  pr.xy = mn * 0.5 + 0.5;
  mcav = mix(1.0, mix(m1.z, m0.z, open_), clamp(pk * 1.5, 0.0, 1.0));
  mrough = (m0.a - 0.5) * 0.08 + (m1.a - 0.5) * 0.06 * pk + (1.0 - mcav) * 0.3;
  diffuseColor.rgb *= mix(1.0, mcav, 0.25) * (0.98 + 0.04 * m0.a);
}
#endif
roughnessFactor = clamp(rgh + uSkinP.x + mrough + hairM * 0.3 - lipM * uMake.x * 0.12, 0.15, 1.0);
cAO *= mix(1.0, cav, 0.5);
#else
float rgh = mix(max(mk.g, 0.44), mk.g, max(nearEye * (1.0 - shut), lipM));
roughnessFactor = clamp(rgh + uSkinP.x + (pr2.b - 0.5) * 0.08 + (pr.r - 0.5) * 0.1 + hairM * 0.3 + brow * 0.3 - lipM * uMake.x * 0.12 + deep * 0.03, 0.15, 1.0);
float pk = uSkinP.y * (0.5 + 0.5 * clamp(noseZ + cheekZ, 0.0, 1.0)) * (1.0 - 0.8 * sockZ) * (1.0 - lipM) * smoothstep(0.2, 0.4, mk.b) * (1.0 - 0.3 * deep);
#endif
// relief of the wrinkles, from screen derivatives scaled to metres
vec2 wsl = vec2(dFdx(wrk), dFdy(wrk)) / max(length(fwidth(vHead)), 1e-5) * 0.00025;
cN = normalize(vec3((nr.xy * 2.0 - 1.0) * (1.0 - seal * g3.r) * lidOpen + (pr.xy * 2.0 - 1.0) * pk + clamp(wsl, -0.5, 0.5), 1.0));
#ifdef C_OWN
cNs = normalize(vec3((softN * 2.0 - 1.0) * lidOpen * 0.8 + clamp(wsl, -0.5, 0.5) * 0.6, 1.0));
#endif
cSSS = (0.5 + 0.5 * spread) * smoothstep(0.1, 0.4, mk.b) * (1.0 - hairM * 0.8); cThin = thin * (1.0 - scalp) * mix(1.0, 0.6, deep) * mix(0.5, 1.0, smoothstep(0.05, 0.065, abs(vHead.x))); cSpec = mix(0.75, 0.7, deep) * (1.0 - 0.6 * hairM) * (1.0 - 0.5 * brow) * smoothstep(0.3, 0.8, mk.r) * (1.0 - inMouth);
cCoat = uSkinP.z; cCoatR = 0.35;
cSheen = avg * 0.12 * (1.0 - hairM) * (1.0 - inMouth); cSheenR = 0.5;
#ifdef C_OWN
// pores and creases hold back the highlight; hair in the picture scatters nothing
cSpec = ${T.skinSpec.toFixed(2)} * (1.0 - 0.6 * hairM) * (1.0 - 0.75 * fuzz) * smoothstep(0.3, 0.8, mk.r) * (1.0 - inMouth) * cav * cav * mcav;
cSSS *= 1.0 - 0.7 * fuzz; cFuzz = fuzz;
// skin shaded by hair, and the folds round the eyes, let little light through
cThin *= (1.0 - fuzz) * smoothstep(0.45, 0.85, mk.r) * (1.0 - sockZ) * 0.7;
cCurv *= 1.0 - 0.6 * sockZ;
// the fine down on skin catches light at grazing angles
cSheen = mix(avg, vec3(0.6), 0.4) * 0.14 * (1.0 - hairM) * (1.0 - inMouth) * (1.0 - lipM) * (1.0 - fuzz); cSheenR = 0.4;
#endif
`,
  },
  body: {
    vpars: `attribute vec2 aAO; varying vec2 vAO;
#ifdef C_HANDS
attribute vec4 aHand; varying vec4 vHand;
#endif`, vmain: `vAO = aAO;
#ifdef C_HANDS
vHand = aHand;
#endif`,
    fpars: `varying vec2 vAO;
#ifdef C_HANDS
varying vec4 vHand; uniform sampler2D tHand, tHandN; // back of the hand on the left, palm on the right
#endif
uniform sampler2D tBody, tBodyN; uniform highp sampler2DArray tPore; uniform vec3 uTint; uniform vec4 uSkinP; uniform vec4 uBodyP;`,
    surf: `
vec3 bm = texture2D(tBody, vCUv).rgb; // r: shade, g: redness, b: nails
vec4 pr = texture(tPore, vec3(vCUv * 70.0, 0.0)), pr2 = texture(tPore, vec3(vCUv * 20.0, 0.0));
vec3 alb = uTint * (bm.r * 1.25) * (0.97 + 0.06 * pr2.b);
alb *= mix(vec3(1.0), vec3(1.06, 0.86, 0.84), bm.g);
alb = mix(alb, alb * vec3(1.12, 1.05, 1.08) + 0.03, bm.b);
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 5.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
diffuseColor.rgb = alb;
cAO = vAO.x;
float deep = 1.0 - smoothstep(0.08, 0.25, cLum(uTint));
roughnessFactor = clamp(0.56 + uSkinP.x - bm.b * 0.2 + (pr2.b - 0.5) * 0.06, 0.15, 1.0);
vec3 nm = texture2D(tBodyN, vCUv).xyz * 2.0 - 1.0;
cN = normalize(vec3(nm.xy * uBodyP.x + (pr.xy * 2.0 - 1.0) * uSkinP.y * 0.5, 1.0));
cSSS = 0.5 + 0.4 * vAO.y; cThin = vAO.y * mix(1.0, 0.6, deep); cSpec = mix(0.75, 0.6, deep); cCoat = uSkinP.z; cCoatR = 0.35;
cSheen = uTint * 0.12; cSheenR = 0.5;
#ifdef C_HANDS
{
  vec2 hu = vec2(clamp(vHand.x, 0.002, 0.998) * 0.5, vHand.y), pu = hu + vec2(0.5, 0.0);
  float back = smoothstep(0.38, 0.62, vHand.z), hk = vHand.w * uBodyP.y;
  vec3 hc = mix(texture2D(tHand, pu).rgb, texture2D(tHand, hu).rgb, back) * 2.0;
  vec3 hb = texture2D(tHandN, hu).rgb, hp = texture2D(tHandN, pu).rgb;
  float nail = smoothstep(0.6, 0.95, hb.z) * back;
  float hr = mix(hp.z, min(hb.z, 0.5), back) * 2.0;
  vec4 m1 = texture(tPore, vec3(vHand.xy * vec2(7.0, 9.3), 2.0));
  vec2 hn = mix(hp.xy, hb.xy, back) * 2.0 - 1.0 + (m1.xy * 2.0 - 1.0) * 0.15 * (1.0 - nail);
  // the same tone as the arm it joins; nails are a little paler than the skin around them
  vec3 skinC = uTint * hc * mix(vec3(1.0), vec3(1.06, 0.86, 0.84), 0.3);
  vec3 nailC = mix(skinC, vec3(cLum(uTint)) * vec3(1.35, 1.0, 1.0), 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(skinC, nailC, nail) * mix(1.0, m1.z, 0.2), hk);
  roughnessFactor = mix(roughnessFactor, clamp(mix(hr + (m1.a - 0.5) * 0.08, 0.32, nail) + uSkinP.x, 0.15, 1.0), hk);
  cHandN = vec4(hn, hk, 0.0); cHandUv = vHand.xy;
  cSpec = mix(cSpec, mix(0.85, 1.2, nail), hk); cSSS *= 1.0 - 0.6 * nail * hk; cThin *= 1.0 - 0.5 * nail * hk;
  cSheen *= 1.0 - nail * hk;
}
#endif
`,
  },
  wear: { vpars: WEAR_VPARS, vmain: WEAR_VMAIN, fpars: WEAR_PARS, surf: WEAR_SURF },
  hair: {
    vpars: `attribute vec4 aHair; attribute vec3 aTan; varying vec4 vHair; varying vec3 vTan;`,
    vmain: `vHair = aHair;`,
    vpost: `vTan = cSafe((modelViewMatrix * vec4(
#ifdef USE_SKINNING
mat3(skinMatrix) * aTan
#else
aTan
#endif
, 0.0)).xyz, vec3(0.0, 1.0, 0.0));`,
    fpars: `varying vec4 vHair; varying vec3 vTan; uniform sampler2D tHair; uniform vec3 uHairC; uniform vec3 uHairC2; uniform vec4 uHairP;`,
    surf: `
vec4 ht = texture2D(tHair, vCUv);
float a = ht.a * vHair.w;
// keep coverage in the distance where mips thin the strands out
vec2 tsz = vec2(textureSize(tHair, 0)); vec2 ddx = dFdx(vCUv * tsz), ddy = dFdy(vCUv * tsz);
float mip = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8)));
bool softH = uHairP.w > 0.6;
#ifdef C_GROOM
// groomed hair: a baked shell above a strip of strand cards
bool card = vCUv.y < 0.2;
if (card) a = min(1.0, a * (1.0 + mip * 0.12));
#ifndef C_BEARD
else if (softH) {
  // the outline of the shell thins out at grazing angles
  float nv = abs(dot(cSafe(vNormal, vec3(0.0, 0.0, 1.0)), normalize(vViewPosition)));
  a *= mix(0.25, 1.0, smoothstep(0.0, 0.32, nv + (ht.r - 0.5) * 0.25));
}
#endif
#else
a = min(1.0, a * (1.0 + mip * 0.12));
#endif
#ifdef C_HAIRPASS2
  if (a >= uHairP.w || a < 0.02) discard;
#ifdef C_BEARD
  diffuseColor.a = pow(clamp(a / 0.8, 0.0, 1.0), 1.15); // a cut-off above 1 blends the whole beard in this one pass
#else
  diffuseColor.a = pow(clamp(a / uHairP.w, 0.0, 1.0), 1.15);
#endif
#else
  // dithered cut-off turns a soft coverage ramp into fine strands
  float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (a < uHairP.w + (dith - 0.5) * (softH ? 0.0 : 0.36)) discard;
#endif
float along = vHair.x;
float hi = ht.r;
vec3 hc = mix(uHairC, uHairC2, vHair.z * uHairP.z);
// even black hair returns some light, which lets its shape read
hc += vec3(0.010, 0.0085, 0.0075);
hc *= (0.35 + 1.3 * hi) * mix(0.5, 1.25, along) * (0.9 + 0.2 * vHair.y);
diffuseColor.rgb = hc;
cAO = mix(0.4, 1.0, along) * (0.65 + 0.5 * hi);
roughnessFactor = uHairP.x;
cSpecMax = 0.35;
cAniso = uHairP.y * (0.6 + 0.8 * hi) * smoothstep(0.2, 0.9, a); cTan = cSafe(vTan, vec3(0.0, 1.0, 0.0)); cShift = (hi - 0.5) * 0.3 + (vHair.y - 0.5) * 0.03;
cSpec = 0.0;
// relief from the strand intensity
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 n0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
vec3 r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1);
vec3 grad = sign(det) * (dFdx(hi) * r1 + dFdy(hi) * r2);
cBump = grad / max(abs(det), 1e-10) * 0.00015;
`,
  },
};

KINDS.eye = {
  vpars: `attribute vec3 aEye; attribute float aSide; varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeF; varying vec3 vEyeX; uniform mat3 uEyeRotL; uniform mat3 uEyeRotR; uniform vec4 uEyeP;`,
  vmain: `vEye = aEye;
// behind closed lids the eyeball draws back so it cannot show through
transformed -= normalize(aEye) * (0.0018 * smoothstep(0.5, 1.0, uEyeP.y));`,
  vpost: `{
  mat3 er = aSide > 0.0 ? uEyeRotL : uEyeRotR;
  mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vEyeV = normalize((cameraPosition - wp) * sm);
  vEyeH = vec4(er * aEye, aSide);
  mat3 toV = mat3(viewMatrix) * sm;
  vEyeF = toV * vec3(0.0, 0.0, 1.0); vEyeX = toV * vec3(1.0, 0.0, 0.0);
}`,
  // uEyeP: pupil, closure, brightness of the white, drop of the iris. uLids: inner x, outer x, top, bottom of the opening.
  // uEyeQ: veins, wetness.
  fpars: `varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeF; varying vec3 vEyeX; uniform sampler2D tEye; uniform vec3 uIris; uniform vec4 uEyeP; uniform vec4 uLids; uniform vec4 uEyeQ;`,
  surf: `
vec3 e = normalize(vEye); vec3 v = normalize(vEyeV);
const float IR = 0.415; // iris radius / eyeball radius
vec2 ec = e.xy - vec2(0.0, uEyeP.w);
float r0 = length(ec);
float aa = max(fwidth(r0), 0.004);
// refract through the cornea, a cap tighter than the eyeball, and meet the dished iris behind it
vec3 cn = normalize(vec3(ec * 1.5, e.z));
vec3 rd = refract(-v, cn, 1.0 / 1.376);
float dish = 0.07 * (1.0 - smoothstep(0.0, IR, r0));
float zp = sqrt(1.0 - IR * IR) - 0.03 - dish;
float tt = (zp - e.z) / min(rd.z, -0.1);
vec2 ip = ec + rd.xy * clamp(tt, 0.0, 0.4);
float front = step(0.0, e.z);
float soft = max(0.035, aa);
float irisM = (1.0 - smoothstep(IR - soft, IR + soft * 0.8, r0)) * front;
vec2 q = ip / IR; float r = length(q);
float pupil = uEyeP.x;
// remap so the pupil can dilate: texture pupil at 0.34 of iris radius
float rr = r < pupil ? r / pupil * 0.34 : 0.34 + (r - pupil) / (1.0 - pupil) * 0.66;
vec2 qd = q / max(r, 1e-4); qd.x *= vEyeH.w;
vec3 it = texture2D(tEye, 0.5 + qd * min(rr, 1.0) * 0.25).rgb;
vec3 inner = mix(uIris, uIris * vec3(1.35, 1.1, 0.8) + vec3(0.012, 0.008, 0.003), 0.5);
vec3 iris = mix(uIris, inner, it.g) * mix(1.0, it.r * 2.0, 0.8);
iris *= 1.0 - 0.65 * smoothstep(0.72, 1.0, r); // limbal ring
// the rim of the cornea shades the iris just inside it
iris *= 1.0 - 0.3 * smoothstep(0.6, 1.0, r0 / IR) * smoothstep(-0.2, 0.6, ec.y / IR);
float pw = max(pupil * 0.14, aa / IR);
iris *= smoothstep(pupil - pw, pupil + pw, r);
// light gathered by the cornea brightens the side of the iris away from it
vec3 eF = cSafe(vEyeF, vec3(0.0, 0.0, 1.0)), eX = cSafe(vEyeX, vec3(1.0, 0.0, 0.0)), eY = cross(eF, eX);
vec3 radial = eX * q.x + eY * q.y;
cIrisN = cSafe(eF - radial * 0.9, eF);
cCaus = smoothstep(0.3, 0.75, r) * (1.0 - smoothstep(0.85, 1.0, r));
#ifdef C_PROBE
vec3 kd = cSafe(vLKey.xyz, vec3(0.0, 1.0, 0.0));
#else
vec3 kd = normalize(vec3(-0.3, 0.8, 0.5));
#endif
float caus = saturate(-dot(radial, kd) * 1.6) * cCaus;
iris *= 0.85 + 0.7 * caus * ${T.eyeCaustic.toFixed(2)} * 1.5;

// the opening, fixed in head space
vec3 h = normalize(vEyeH.xyz); float hx = h.x * vEyeH.w;
float u = clamp((hx - uLids.x) / (uLids.y - uLids.x), 0.0, 1.0);
float uc = clamp(-uLids.x / (uLids.y - uLids.x), 0.1, 0.9);
float arc = u < uc ? sin(1.5708 * u / uc) : sin(1.5708 * (1.0 - u) / (1.0 - uc));
arc = pow(max(arc, 0.0), 0.7);
float mid = mix(uLids.w, uLids.z, 0.25);
float top = mix(mid, uLids.z, arc), bot = mix(mid, uLids.w, arc);
float dTop = top - h.y, dBot = h.y - bot;
float edge = min(u, 1.0 - u);
// the upper lid and its lashes shade the eye; the corners sit deep
float occ = mix(0.32, 1.0, smoothstep(-0.02, 0.3, dTop)) * mix(0.75, 1.0, smoothstep(-0.02, 0.1, dBot));
// the film of tears along the lower lid
float tq = (dBot - 0.025) / max(0.022, aa); cTear = exp(-tq * tq) * smoothstep(0.1, 0.3, edge) * (1.0 - smoothstep(0.03, 0.1, aa)) * uEyeQ.y;
occ *= mix(0.5, 1.0, smoothstep(0.0, 0.32, edge));

vec3 st = texture2D(tEye, 0.5 + e.xy * 0.5).rgb;
vec3 scl = vec3(0.50, 0.455, 0.425) * uEyeP.z;
scl = mix(scl * vec3(0.86, 0.88, 0.95), scl, smoothstep(IR, IR * 1.4, r0));
scl *= 1.0 - 0.25 * smoothstep(IR * 1.2, 0.95, r0);
float corner = 1.0 - smoothstep(0.0, 0.38, edge);
scl = mix(scl, vec3(0.40, 0.25, 0.22) * uEyeP.z, clamp(corner * 0.5 + st.b * 0.3 * uEyeQ.x + smoothstep(0.6, 0.95, r0) * 0.25, 0.0, 0.7));
scl = mix(scl, vec3(0.32, 0.16, 0.14) * uEyeP.z, (1.0 - smoothstep(0.02, 0.12, u)) * 0.75); // caruncle
vec3 col = mix(scl, iris, irisM);
diffuseColor.rgb = max(col * (occ + (1.0 - occ) * vec3(0.10, 0.06, 0.05)), vec3(0.006));
cAO = 1.0; cOcc = occ; cIris = irisM;
roughnessFactor = 0.5; cSpec = 0.0; cSSS = 0.5;
`,
};

KINDS.mouth = {
  fpars: `uniform sampler2D tMouth;`,
  surf: `diffuseColor.rgb = texture2D(tMouth, vCUv).rgb; roughnessFactor = 0.4; cAO = 0.95; cSpec = 0.25; cSSS = 1.0; cShapeK = 0.0; cIn = 1.0;`,
};
KINDS.lash = {
  vpars: `attribute float aKind; varying float vKind;`, vmain: `vKind = aKind;`,
  fpars: `varying float vKind; uniform sampler2D tLash; uniform vec3 uLashC; uniform float uLashA; uniform float uLashS;`,
  surf: `
float a = texture2D(tLash, vCUv).r * uLashA * (vKind > 0.5 ? 0.5 * (1.0 - uLashS) : 1.0 - 0.15 * uLashS);
diffuseColor = vec4(uLashC, clamp(a, 0.0, 1.0)); roughnessFactor = 0.9; cSpec = 0.0; if (diffuseColor.a < 0.03) discard;
cAO = 0.4;`,
};
KINDS.strand = { vpars: STRAND_VPARS, vmain: STRAND_VMAIN, vpost: STRAND_VPOST, fpars: STRAND_PARS, surf: STRAND_SURF };
KINDS.fibre = { vpars: FIBRE_KIND_VPARS, vmain: FIBRE_VMAIN, vpost: FIBRE_VPOST, fpars: STRAND_PARS, surf: FIBRE_SURF };
KINDS.lens = { fpars: LENS_PARS, surf: LENS_SURF };
KINDS.fur = { vpars: FUR_VPARS, vmain: FUR_VMAIN, vpost: FUR_VPOST, fpars: FUR_PARS, surf: FUR_SURF };
KINDS.plain = { vpars: PROP_VPARS, vmain: `vCol = aCol; vMat = aMat;`, fpars: PROP_PARS, surf: PROP_SURF };

// Custom diffuse and specular for skin and hair. Used by RE_Direct and by the renderer's clustered lights.
const DIRECT = /* glsl */`
void cDirect(vec3 L, vec3 Lc, vec3 N, vec3 V, PhysicalMaterial material, inout ReflectedLight reflectedLight, float specK){
  float nl = dot(N, L);
#if defined(C_SKIN) || defined(C_EYE)
  Lc *= cLampK(Lc);
#endif
#if defined(C_SKIN) && defined(C_OWN)
  float ng = dot(cNg, L), nd = dot(cNd, L);
  // Pre-integrated scattering: light diffuses further round a tight curve, and red furthest.
  // Each channel sees the relief blurred by as much as that colour travels.
  vec3 w = vec3(0.20, 0.11, 0.08) * (0.5 + 0.9 * cCurv) * (0.5 + 0.7 * cSSS) * ${T.skinScatter.toFixed(2)} * cWrap;
  vec3 nn = vec3(mix(nd, ng, 0.5), nd, mix(nl, nd, 0.4));
  vec3 sc = cDiffuse(nn, w);
  // keep the lit side from dimming, and let the tail die away well inside the shadow
  sc *= (1.0 + w * 0.2) * smoothstep(-0.6, -0.1, ng);
  reflectedLight.directDiffuse += Lc * mix(vec3(saturate(nl)), sc + cBleed(ng, ${T.skinBleed.toFixed(3)} * 0.3 * cSSS * cWrap), step(0.01, cSSS)) * BRDF_Lambert(material.diffuseColor);
  #ifndef C_PROBE
  if (cThin > 0.01) cThru += Lc * 0.3183 * cThrough(L, V, cNg, cThin);
  #endif
  float sv = saturate(nl) * cSpec * specK * smoothstep(-0.05, 0.25, ng);
  if (sv > 0.0) reflectedLight.directSpecular += cLimit(Lc * sv * (0.85 * BRDF_GGX(L, V, N, material) + 0.15 * BRDF_GGX(L, V, N, cMat2)), cSpecMax);
#elif defined(C_SKIN)
  float ng = dot(cNg, L);
  vec3 w = vec3(0.40, 0.17, 0.11) * (0.6 + 0.8 * cSSS) * ${T.skinScatter.toFixed(2)};
  vec3 nn = vec3(mix(nl, ng, 0.7), mix(nl, ng, 0.35), mix(nl, ng, 0.15));
  vec3 sc = saturate((nn + w) / (1.0 + w));
  sc = sc * sc * (3.0 - 2.0 * sc) * 0.4 + sc * 0.6;
  reflectedLight.directDiffuse += Lc * mix(vec3(saturate(nl)), sc / (1.0 + w * 0.5) + cBleed(ng, ${T.skinBleed.toFixed(3)} * cSSS), step(0.01, cSSS)) * BRDF_Lambert(material.diffuseColor);
  #ifndef C_PROBE
  if (cThin > 0.01) cThru += Lc * 0.3183 * cThrough(L, V, cNg, cThin);
  #endif
  // two lobes: a broad sheen and a tighter one from the oil on the surface
  float sv = saturate(nl) * cSpec * specK;
  if (sv > 0.0) reflectedLight.directSpecular += cLimit(Lc * sv * (0.85 * BRDF_GGX(L, V, N, material) + 0.15 * BRDF_GGX(L, V, N, cMat2)) * 0.85, cSpecMax);
#elif defined(C_EYE)
  float ng = dot(cNg, L);
  // the cornea gathers light onto the far side of the iris, which is dished like a bowl
  float ni = dot(cIrisN, L);
  float lit = mix(saturate(ng * 0.6 + 0.4) * 0.8, saturate(ni * 0.7 + 0.35) * 0.85 + cCaus * saturate(ni) * ${T.eyeCaustic.toFixed(2)}, cIris);
  reflectedLight.directDiffuse += Lc * lit * BRDF_Lambert(material.diffuseColor);
  vec3 Nc = normalize(N + (N - V * dot(N, V)) * 0.6 * cIris);
  vec3 H = cSafe(L + V, N); float nh = saturate(dot(Nc, H));
  cGlint += Lc * (pow(nh, 1400.0) * 8.0 + pow(nh, 120.0) * 0.08) * specK * step(0.0, ng);
#elif defined(C_LENS)
${LENS_DIRECT}
#elif defined(C_STRAND)
${STRAND_DIRECT}
#elif defined(C_HAIR)
  vec3 T = cSafe(cTan - N * dot(cTan, N) * 0.5, vec3(0.0, 1.0, 0.0));
  vec3 H = cSafe(L + V, N);
  float wrapd = saturate(nl * 0.6 + 0.4);
  reflectedLight.directDiffuse += Lc * wrapd * wrapd * BRDF_Lambert(material.diffuseColor) * 1.3;
  vec3 T1 = cSafe(T + N * (cShift - 0.08), T), T2 = cSafe(T + N * (cShift + 0.12), T);
  float d1 = dot(T1, H), d2 = dot(T2, H);
  float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), mix(140.0, 30.0, material.roughness));
  float s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), mix(60.0, 12.0, material.roughness));
  float vis = smoothstep(-0.2, 0.4, nl) * cAO;
  reflectedLight.directSpecular += cLimit(Lc * vis * cAniso * specK * (s1 * 0.035 + s2 * 0.3 * (material.diffuseColor + 0.015)), cSpecMax);
#endif
}
`;

// Highlights from very bright practical lights are rolled off so glossy cloth and wet skin keep their shape.
// Limits are in exposed units (1.0 is a bright white in the final picture).
const LIMIT = /* glsl */`
vec3 cLimit(vec3 s, float k){ k *= vExp.z / vExp.x; float l = max(max(s.r, s.g), s.b); return l > 1e-6 ? s * (k * (1.0 - exp(-l / k)) / l) : s; }
// Gain that eases irradiance above a knee toward a ceiling, leaving ordinary lighting untouched.
float cShoulder(float e, float knee, float top){ if (e <= knee) return 1.0; float r = top - knee; return (knee + r * (1.0 - exp(-(e - knee) / r))) / e; }
`;
const CUSTOM = '#if defined(C_SKIN) || defined(C_EYE) || defined(C_HAIR) || defined(C_LENS)';
let patched = null;
function lightChunks() {
  const C = THREE.ShaderChunk;
  if (patched && patched.src === C.lights_fragment_begin && patched.src2 === C.lights_physical_pars_fragment) return patched;
  let pars = C.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    `${CUSTOM}\ncDirect(directLight.direction, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight, 1.0);\n#else\nreflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n#endif`);
  pars = pars.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'reflectedLight.directSpecular += cLimit(irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ), cSpecMax);')
    .replace('clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );', 'clearcoatSpecularDirect += cLimit(ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ), cSpecMax);');
  pars = pars.replace('vec3 clearcoatSpecularDirect', 'PhysicalMaterial cMat2;\nvec3 clearcoatSpecularDirect').replace('void RE_Direct_Physical(', DIRECT + 'void RE_Direct_Physical(');
  return (patched = { src: C.lights_fragment_begin, src2: C.lights_physical_pars_fragment, pars, skin: skinHook() });
}

function inject(src, key, code, after = true) {
  if (!src.includes(key)) { console.warn('cast shader: missing', key); return src; }
  return src.replace(key, after ? key + '\n' + code : code + '\n' + key);
}

export function makeFx(height, seed, noise) {
  return {
    uFx: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
    uFxT: { value: new THREE.Vector4(0, height, (seed % 97) * 0.37, 1) },
    uGlow: { value: new THREE.Color(1.0, 0.8, 0.6) },
    uCNoise: { value: noise },
  };
}

/** Builds a patched standard material. o: {fx, uniforms, defines, params, physical, finish} */
export function castMaterial(kind, o = {}) {
  const K = kind === 'hair' && o.defines?.C_STRAND ? (o.defines.C_FIBRE ? KINDS.fibre : KINDS.strand) : KINDS[kind];
  const phys = o.physical !== false;
  const params = { roughness: 0.5, metalness: 0, ...(o.params || {}) };
  const m = phys ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(1, 1, 1) }) : new THREE.MeshStandardMaterial(params);
  const U = { ...HOST_U, ...EXPOSURE, ...(o.fx || {}), ...(o.uniforms || {}) };
  m.userData.u = U; m.userData.kind = kind;
  const defs = { ...(o.defines || {}) };
  if (kind === 'skin' || kind === 'body' || kind === 'mouth') defs.C_SKIN = 1;
  if (kind === 'skin') defs.C_HEAD = 1;
  if (kind === 'body') defs.C_BODY = 1;
  if (kind === 'mouth') defs.C_MOUTH = 1;
  if (kind === 'eye') defs.C_EYE = 1;
  if (kind === 'lash') defs.C_LASH = 1;
  if (kind === 'hair' || kind === 'fur') defs.C_HAIR = 1;
  if (kind === 'lens') defs.C_LENS = 1;
  if (kind === 'wear') defs.C_WEAR = 1;
  if (o.fxOn) defs.C_FX = 1;
  if (kind === 'wear' || kind === 'plain') defs.C_FIN = U.tMarks ? o.finish || 0 : 0;
  m.defines = { ...(m.defines || {}), ...defs };
  const key = 'cast:' + kind + ':' + Object.keys(defs).sort().map(k => (k === 'C_FIN' ? k + defs[k] : k)).join(',');
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = inject(v, '#include <common>', COMMON + NOISE + (K.vpars || ''));
    v = inject(v, '#include <begin_vertex>', `vRestP = vec4(position, uv.x); vRestQ = vec4(normal, uv.y);\n${K.vmain || ''}`);
    if (K.vpost) v = inject(v, '#include <project_vertex>', K.vpost);
    // strands look up shadows from outside their own mass; the shading among them is baked
    if (defs.C_STRAND) v = inject(v, '#include <worldpos_vertex>', `#ifdef USE_SHADOWMAP
worldPosition.xyz += inverseTransformDirection(transformedNormal, viewMatrix) * ${defs.C_BEARD ? '0.03' : '0.06'};
#ifdef C_PROBE
worldPosition.xyz += uHostSun * ${defs.C_BEARD ? '0.12' : '0.2'};
#endif
#endif`);
    f = inject(f, '#include <common>', COMMON + NOISE + FALLBACK_ENV + FRAG_HEAD + LIMIT + (K.fpars || '') + `
mat3 cTBN(vec3 p, vec3 N, vec2 uv){ vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x; vec3 B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det); return mat3(T * sc, B * sc, N); }`);
    const LC = lightChunks();
    f = f.replace('#include <lights_physical_pars_fragment>', () => LC.pars + HOST_PARS);
    if ((defs.C_SKIN || defs.C_EYE || defs.C_HAIR || defs.C_LENS) && U.uAnchor) {
      v = inject(v, '#include <clipping_planes_pars_vertex>', '#include <packing>\n' + LC.skin.vpars);
      v = inject(v, '#include <project_vertex>', LC.skin.vmain);
      f = '#define C_PROBE\n' + f;
    }
    f = f.replace('#include <map_fragment>', '');
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n{\n${K.surf}\n}\n${FX_SURFACE}`);
    f = f.replace('#include <normal_fragment_maps>', `{
#ifdef C_HAIR
  normal = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
  nonPerturbedNormal = normal; cNg = normal;
  normal = cSafe(normal - cBump / max(1.0, length(cBump) * 2.0), cNg);
#else
  cNg = normal; mat3 tb = cTBN(-vViewPosition, normal, vCUv);
  normal = cSafe(tb * cN, cNg);
  #ifdef C_HANDS
  vec3 hN = cSafe(cTBN(-vViewPosition, cNg, cHandUv) * normalize(vec3(cHandN.xy, 1.0)), cNg);
  normal = cSafe(mix(normal, hN, cHandN.z), cNg);
  #endif
  #ifdef C_OWN
  cNd = cSafe(tb * cNs, cNg);
  #endif
  normal = cSafe(normal - cBump / max(1.0, length(cBump) * 2.0), normal);
#endif
}`);
    // a degenerate vertex normal must never reach normalize()
    v = inject(v, '#include <beginnormal_vertex>', 'objectNormal = cSafe(objectNormal, vec3(0.0, 1.0, 0.0));');
    f = f.replace('#include <clearcoat_normal_fragment_maps>', `#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.4));\n#endif`);
    f = inject(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += cEmit;');
    f = inject(f, '#include <lights_physical_fragment>', SKIN_PRE + `
material.specularColor *= cSpec; material.specularF90 *= cSpec;
#if defined(C_SKIN)
cSpecMax = ${T.skinSpecMax.toFixed(2)};
#endif
cSpecMax = mix(cSpecMax, ${T.metalSpecMax.toFixed(2)}, metalnessFactor);
#if defined(C_EYE)
cSpecMax = 2.5;
#elif defined(C_LENS)
cSpecMax = 2.0;
#endif
${CUSTOM}
cMat2 = material; cMat2.roughness = max(0.2, material.roughness * 0.7);
#ifdef C_OWN
cMat2.roughness = max(0.18, material.roughness * 0.65);
#endif
#endif
#ifdef USE_CLEARCOAT
material.clearcoat = saturate(cCoat); material.clearcoatRoughness = min(max(cCoatR, 0.0525) + geometryRoughness, 1.0);
#endif
#ifdef USE_SHEEN
material.sheenColor = cSheen; material.sheenRoughness = cSheenR;
#endif`);
    f = inject(f, '#include <lights_fragment_end>', `
${HOST_INDIRECT}
${THREE.ShaderChunk.lights_fragment_end}
#if !defined(USE_ENVMAP)
if (cRefl > 0.0) {
  vec3 rv = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
  float nv = saturate(dot(normal, geometryViewDir));
  vec3 F = material.specularColor + (1.0 - material.specularColor) * pow(1.0 - nv, 5.0);
  reflectedLight.indirectSpecular += cEnv(rv, material.roughness) * F * cRefl * (0.4 + 0.6 * cAO) + cEnv(rv, 0.05) * cCoat * (0.04 + 0.5 * pow(1.0 - nv, 5.0)) * cRefl;
}
#endif
#if defined(C_SKIN) || defined(C_EYE)
${SKIN_LIGHT}
#elif defined(C_LENS)
${LENS_LIGHT}
#elif defined(C_LASH)
// lashes are dark strands: no fill or rim from the renderer
reflectedLight.indirectDiffuse *= 0.3; reflectedLight.directDiffuse *= 0.3; reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);
#else
#ifdef C_STRAND
${STRAND_LIGHT}
#else
reflectedLight.indirectDiffuse *= cAO * ${T.clothLift.toFixed(2)};
reflectedLight.directDiffuse *= mix(1.0, cAO, 0.35);
#endif
${HOST_RIM}
#ifdef C_PROBE
reflectedLight.indirectDiffuse *= vLGain.rgb; reflectedLight.directDiffuse *= vLGain.rgb;
cGain = cLum(vLGain.rgb); reflectedLight.directSpecular *= cGain; reflectedLight.indirectSpecular *= cGain;
#endif
#endif
#ifndef C_STRAND
reflectedLight.directSpecular *= mix(1.0, cAO, 0.6);
#endif
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), cAO, material.roughness);
{
  // A character standing in a hot practical light keeps its modelling instead of clipping.
  vec3 dd = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float alb = max(max(material.diffuseColor.r, max(material.diffuseColor.g, material.diffuseColor.b)), 0.25);
  float irr = max(dd.r, max(dd.g, dd.b)) / alb * vExp.x;
  float gain = mix(1.0, cShoulder(irr, ${T.lightKnee.toFixed(2)}, ${T.lightCeiling.toFixed(2)}), vExp.y);
  reflectedLight.directDiffuse *= gain; reflectedLight.indirectDiffuse *= gain;
#if defined(C_WEAR)
  if (uSkinG.z > 0.0) {
    float ref = dot(dd * gain, vec3(0.2126, 0.7152, 0.0722)) * vExp.x;
    float cg = mix(1.0, pow(max(ref / (uSkinG.x * 1.55), 1.0), -${T.clothCompress.toFixed(2)}), uSkinG.z);
    reflectedLight.directDiffuse *= cg; reflectedLight.indirectDiffuse *= cg;
  }
#endif
  // all specular lobes share one budget
  vec3 sp = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= cAO * cGain; clearcoatSpecularDirect *= mix(1.0, cAO, 0.6) * material.clearcoat * cGain;
  sp += clearcoatSpecularDirect + clearcoatSpecularIndirect;
  #endif
  float l0 = max(max(sp.r, sp.g), sp.b); vec3 sl = cLimit(sp, cSpecMax * 1.8);
  float sg = l0 > 1e-6 ? max(max(sl.r, sl.g), sl.b) / l0 : 1.0;
  reflectedLight.directSpecular *= sg; reflectedLight.indirectSpecular *= sg;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect *= sg / max(material.clearcoat, 1e-3); clearcoatSpecularIndirect *= sg / max(material.clearcoat, 1e-3);
  #endif
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= cAO * gain * cGain; sheenSpecularDirect = cLimit(sheenSpecularDirect * gain * cGain, 0.6);
  #endif
}
#if defined(C_EYE)
{
  // The wet surface of the eye: highlights from the lamps, a small soft window of light that is always there,
  // and a faint mirror of the surroundings. All scale with the light on the face.
  vec3 N = geometryNormal, V = geometryViewDir;
  float here = cHere;
  // the cornea curves more tightly than the eyeball, which pulls highlights in over the iris
  vec3 Nc = normalize(N + (N - V * dot(N, V)) * 0.6 * cIris);
  vec3 R = reflect(-V, Nc);
  vec3 W = normalize(vec3(clamp(cKeyV.x, -0.6, 0.6) * 0.8, 0.42, 0.85));
  // angular distance from the window; widened and dimmed together when it is smaller than a pixel
  float d = length(R - W), foot = length(fwidth(R));
  const float rad = 0.06;
  float rr = max(rad, foot * 0.9);
  float win = (1.0 - smoothstep(rr * 0.55, rr * 1.15, d)) * (rad * rad) / (rr * rr);
  float glow = exp(-d * d * 6.0);
  float fr = 0.025 + 0.4 * pow(1.0 - saturate(dot(N, V)), 5.0);
  float env = smoothstep(-0.3, 0.8, R.y);
  float vis = smoothstep(0.2, 0.7, cOcc);
  vec3 gl = cLimit(cGlint, 0.6) * cGain * (1.0 - smoothstep(0.1, 0.4, foot));
  vec3 tint = mix(vec3(1.0), uEyeG.rgb, uSkinG.z);
  // a second, fainter light on the other side
  float d2 = length(R - normalize(vec3(-W.x, 0.15, 0.9))), r2 = max(0.04, foot * 0.9);
  float win2 = (1.0 - smoothstep(r2 * 0.5, r2 * 1.2, d2)) * 0.0016 / (r2 * r2);
  // what the wet surface mirrors of the room, held in proportion to the light on the face
  vec3 seen = roomRadiance(gP, V, Nc, 0.08); float sl = cLum(seen);
  #ifdef C_PROBE
  float lvl = max(vLAmb.w, 1e-4);
  #else
  float lvl = max(here, 1e-4);
  #endif
  float rel = sl / lvl; rel = rel / (1.0 + rel * 0.5) * 1.5;
  vec3 mirror = sl > 1e-5 ? mix(vec3(env), seen / sl * rel, 0.75) : vec3(env);
  // the upper lid hides the top of the reflection
  float lidShade = mix(0.35, 1.0, smoothstep(0.9, 0.3, R.y));
  reflectedLight.directSpecular = tint * (gl * vis + here * vis * ((win + 0.3 * win2) * ${T.eyeGlint.toFixed(2)} * (0.3 + 0.7 * cIris) + glow * 0.06 + fr * mirror * 1.6 * lidShade * ${T.eyeMirror.toFixed(2)} * uEyeQ.y) + here * cTear * 0.14);
  reflectedLight.indirectSpecular = vec3(0.0);
}
#elif defined(C_MOUTH)
#endif`);
    f = f.replace('#include <lights_fragment_end>', '');
    f = inject(f, '#include <opaque_fragment>', FX_POST, false);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  return m;
}

