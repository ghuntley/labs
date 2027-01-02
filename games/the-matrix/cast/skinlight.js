// How skin and eyes take the light of a scene.
// The light reaching each face is measured once, at one point in front of it, so a single exposure gain and
// colour balance apply to the whole face and its modelling survives. Where that light is flat, part of it is
// gathered into a soft key whose shadows over brow, nose and lips are baked (tests/the-matrix/cast/build/skin.py).
import * as THREE from '../vendor/three.module.min.js';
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

// Each kind carries only what it reads, to stay well inside the 15 varyings WebGL2 guarantees.
const VARY = `varying vec4 vLGain;
#ifndef C_HAIR
varying vec4 vLAmb; varying vec4 vLDir;
#ifndef C_LENS
varying vec4 vLKey;
#ifndef C_EYE
varying vec4 vLMix; // left and right key weights, exposure of the baked keys; z with vLDir.w: light from behind (x, z in view space times strength)
#endif
#endif
#endif`;
const VARY_V = VARY + `
#ifdef C_HAIR
vec4 vLAmb, vLDir;
#endif
#if defined(C_HAIR) || defined(C_LENS)
vec4 vLKey;
#endif
#if defined(C_HAIR) || defined(C_LENS) || defined(C_EYE)
vec4 vLMix;
#endif`;

/** Pulls the renderer's light lookup code out of its shader chunks, or returns null if it is not what we expect. */
function rendererCode() {
  const C = THREE.ShaderChunk, P = C.lights_pars_begin, M = C.lights_fragment_maps;
  const cut = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return null; const j = s.indexOf(b, i); return j < 0 ? null : s.slice(i, j); };
  const common = cut(P, '#ifndef MX_COMMON', 'uniform highp sampler2D mxLights;');
  const lights = cut(P, 'uniform highp sampler2D mxLights;', 'float mxSunVis');
  const shadow = cut(P, 'uniform highp sampler2DShadow mxShadow;', 'float mxPcf(');
  const need = ['MX_KEY0', 'MX_KEY1', 'MX_RIM', 'MX_GI0', 'MX_GI1', 'MX_GI3', 'MX_AMB0', 'MX_AMB1', 'MX_SUN', 'MX_SUNC', 'MX_LIGHTS'];
  if (!common || !lights || !shadow || !need.every(n => common.includes(`#define ${n} `))) return null;
  if (!['mxCell(', 'mxCellFetch(', 'mxAttenL(', 'mxLd(', 'mxGIFetch(', 'mxGIEval(', 'uniform vec4 mxObj'].every(n => lights.includes(n))) return null;
  if (!['mxShCoord(', 'mxShTap('].every(n => shadow.includes(n)) || !M.includes('if (mxChar) {\n      // camera-relative key and rim')) return null;
  const stride = /mxSh\[t \* (\d+) \+ 5\]/.exec(P)?.[1];
  if (!stride) return null;
  let maps = M.replace('if (mxChar) {\n      // camera-relative key and rim', 'if (false) {\n      // camera-relative key and rim');
  // Newer renderers add their rim light to skin as well. Take it aside and lay it on in SKIN_LIGHT.
  const rd = /reflectedLight\.directDiffuse \+= (rimC \* [\d.]+);/, rs = /reflectedLight\.directSpecular \+= (rimC \* [\d.]+);/;
  const rim = rd.test(maps) && rs.test(maps);
  if (rim) maps = '#define C_RIM\n' + maps.replace(rd, 'cRimD += $1;').replace(rs, 'cRimS += $1;');
  return { common, lights: lights.replace(/uniform vec4 mxObj;/, ''), shadow, stride, maps };
}

let hooked = null;
/** The pieces that tie skin lighting to the renderer in use, or null outside it. */
export function skinHook() {
  const src = THREE.ShaderChunk.lights_pars_begin;
  if (hooked && hooked.src === src) return hooked.h;
  const R = rendererCode();
  hooked = { src, h: R && { maps: R.maps, vpars: probePars(R), vmain: PROBE_MAIN } };
  return hooked.h;
}

// Uniforms per figure: uAnchor = centre of the face in bind space, head bone; uTone = rgb skin albedo, w share of shaping.
export function skinUniforms(anchor, bone, tone, shape = 1) {
  return { uAnchor: { value: new THREE.Vector4(anchor.x, anchor.y, anchor.z, bone) }, uTone: { value: new THREE.Vector4(tone.r, tone.g, tone.b, shape) } };
}

const probePars = R => /* glsl */`
#if defined(MX) && !defined(MX_LITE) && defined(USE_SKINNING)
#define C_PROBE
${R.common}
${R.lights}
#ifdef MX_SHADOW
${R.shadow}
#endif
uniform vec3 uExp; uniform vec4 uSkinG; uniform vec4 uSkinC; uniform vec4 uEyeG;
uniform vec4 uAnchor; uniform vec4 uTone;
${VARY_V}
${COMMON}
// Share of one light that lands on the visible face, on average.
float cFaceW(float c){ float t = clamp(c * 0.5 + 0.5, 0.0, 1.0); return 0.03 + 0.77 * t * t * (1.4 - 0.4 * t); }
#ifdef MX_SHADOW
float cVis(int t, vec3 p, vec3 L){
  vec3 a = normalize(cross(L, abs(L.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))) * 0.12, b = cross(L, a);
  vec4 r = mxSh[t * ${R.stride} + 4]; float bias = mxSh[t * ${R.stride} + 5].x, s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 o = (i == 0 ? a : i == 1 ? -a : i == 2 ? b : -b);
    vec3 c = mxShCoord(t, p + o);
    s += (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) ? 1.0 : mxShTap(r, c.xy, c.z - bias);
  }
  return s * 0.25;
}
#endif
#endif
`;

const PROBE_MAIN = /* glsl */`
#ifdef C_PROBE
{
  mat4 hm = modelMatrix * bindMatrixInverse * getBoneMatrix(uAnchor.w) * bindMatrix;
  vec3 P = (hm * vec4(uAnchor.xyz, 1.0)).xyz;
  mat3 H = mat3(normalize(hm[0].xyz), normalize(hm[1].xyz), normalize(hm[2].xyz));
  vec3 toCam = normalize(cameraPosition - P);
  // meter what the camera sees of the face, leaning on where the face points
  vec3 F = normalize(mix(H[2], toCam, 0.5) + H[2] * 0.01);
  vec3 Q = P + F * 0.08;
  // share of our colour balance, level correction and shaping that the renderer's shot lighting leaves us
  vec3 keep = vec3(1.0); float rigW = 0.0;
  #ifdef MX_SHOTRIG
  rigW = mxShotBegin(P); keep = mxSkinKeep();
  #endif

  vec3 amb = mix(MX_AMB1.rgb, MX_AMB0.rgb, F.y * 0.5 + 0.5), dom = vec3(0.0);
  #ifdef MX_ENV0
  if (MX_ENV0.w > 0.0) { // shaped by a photographed environment
    vec3 es = max(vec3(MX_ENV0.w + dot(MX_ENV0.xyz, F), MX_ENV1.w + dot(MX_ENV1.xyz, F), MX_ENV2.w + dot(MX_ENV2.xyz, F)), vec3(0.2));
    dom = MX_ENV1.xyz / MX_ENV1.w * cLum(amb) * (MX_GI1.w > 0.5 ? MX_AMB0.w : 1.0) * 0.3183;
    amb *= es;
  }
  #endif
  if (MX_GI1.w > 0.5) {
    vec4 gr, gg, gb; mxGIFetch(Q, gr, gg, gb);
    amb = mxGIEval(gr, gg, gb, F) * MX_GI0.w * MX_GI3.rgb + amb * MX_AMB0.w;
    dom += gg.yzw * MX_GI0.w * 0.3183;
  }
  #ifdef MX_SHOTRIG
  amb = mxShotAmb(amb, F); dom *= mix(1.0, MX_SHOT2.z, rigW);
  #endif
  amb *= 0.3183;

  vec3 dir = vec3(0.0), dsum = vec3(0.0), bsum = vec3(0.0); float dtot = 0.0, bL = 0.0;
  if (MX_SUNC.r + MX_SUNC.g + MX_SUNC.b > 0.0) {
    vec3 L = MX_SUN.xyz, c = MX_SUNC.rgb;
    #ifdef MX_SHOTRIG
    c *= mxShotSun();
    #endif
    #ifdef MX_SHADOW
    int cnt = int(MX_SUN.w);
    for (int i = 0; i < 3; i++) {
      if (i >= cnt) break;
      vec3 s = mxShCoord(i, P);
      if (max(abs(s.x - 0.5), abs(s.y - 0.5)) < 0.48 && s.z < 1.0) { c *= mix(1.0, cVis(i, P + L * 0.22, L), MX_SUNC.w); break; }
    }
    #endif
    c *= cLampK(c) * 0.3183;
    float l = cLum(c); dir += c * cFaceW(dot(L, F)); dsum += L * l; dtot += l;
    float bw = (1.0 - smoothstep(-0.3, 0.5, dot(L, toCam))); bsum += L * l * bw; bL += l * bw;
  }
  int cell = MX_LIGHTS.x > 0.5 ? mxCell(Q) : -1;
  if (cell >= 0) {
    int n4 = int(MX_LIGHTS.y) * 4; vec4 ids = vec4(0.0);
    for (int j = 0; j < n4; j++) {
      if ((j & 3) == 0) ids = mxCellFetch(cell + (j >> 2));
      float fid = ids.x; ids = ids.yzwx;
      if (fid < 0.5) break;
      int li = int(fid) - 1;
      vec4 A = mxLd(li, 0); vec3 Lw = A.xyz - Q; float d2 = dot(Lw, Lw);
      if (d2 > A.w * A.w) continue;
      vec4 B = mxLd(li, 1); int fl = int(B.w + 0.5);
      if ((fl & 10) != 0) continue; // world-only lights, and flashes, which keep their punch
      vec4 C = mxLd(li, 2), D = mxLd(li, 3);
      vec3 L = Lw * inversesqrt(max(d2, 1e-6));
      float att = mxAttenL(li, d2, A.w, max(D.y, 0.4));
      if (C.w > -1.5) att *= smoothstep(C.w, D.x, dot(-L, C.xyz));
      if (att <= 0.0) continue;
      bool own = false;
      #ifdef MX_SHOTRIG
      own = mxShotOwn(li);
      #endif
      #ifdef MX_SHADOW
      if (fl >= 16 && !own) att *= cVis((fl >> 4) - 1, P + L * min(0.25, sqrt(d2) * 0.5), L);
      #endif
      vec3 c = B.rgb * att; c *= (own ? 1.0 : cLampK(c)) * 0.3183;
      float l = cLum(c); dir += c * cFaceW(dot(L, F)); dsum += L * l; dtot += l;
      float bw = (1.0 - smoothstep(-0.3, 0.5, dot(L, toCam))); bsum += L * l * bw; bL += l * bw;
    }
  }
  #ifdef MX_SHOTRIG
  if (rigW > 0.0) { float rl = cLum(MX_SHOT6.rgb) * 0.5 * rigW; bsum += MX_SHOT5.xyz * rl; bL += rl; }
  #endif
  float aL = cLum(amb), dL = cLum(dir);
  // the renderer's fill for characters
  float lvl = clamp((aL + dL) * 3.1416, MX_KEY1.w, MX_KEY1.w * 6.0) * 0.3183;
  vec3 fill = MX_KEY1.rgb * lvl * ${f(T.skinFill)};
  #ifdef MX_SHOTRIG
  fill *= mix(1.0, MX_SHOT3.w, rigW);
  #endif
  float fL = cLum(fill);

  // how flat the light is: ambient-heavy, or lamps from every side, or straight from the camera
  float coh = dtot > 1e-6 ? length(dsum) / dtot : 0.0;
  vec3 dm = dtot > 1e-6 ? dsum / max(length(dsum), 1e-6) : F;
  float frontal = smoothstep(0.75, 0.97, dot(dm, toCam));
  float shaped = dL * smoothstep(0.3, 0.8, coh) * (1.0 - 0.6 * frontal);
  float flatK = 1.0 - shaped / max(aL + dL + fL, 1e-6);
  float shapeK = uSkinC.w * uTone.w * mix(${f(T.skinShapeLit)}, 1.0, smoothstep(0.2, 0.75, flatK)) * keep.z;

  // Which side the soft key comes from: the scene's own light where that is clearly to one side,
  // otherwise the side turned away from the camera (short lighting), otherwise the renderer's key.
  vec3 camK = MX_KEY0.xyz * mat3(viewMatrix);
  vec3 own = dsum * 0.8 + dom * 0.8;
  float tot = aL + dtot + 1e-5;
  float cx = dot(toCam, H[0]);
  float side = 2.0 * dot(own, H[0]) / tot - 1.2 * cx + 0.5 * dot(camK, H[0]) - 0.05;
  float s = clamp(side * 4.0, -1.0, 1.0);
  vec3 w = vec3(max(s, 0.0), max(-s, 0.0), 1.0 - abs(s));
  vec3 Kh = normalize(vec3(0.75, 0.65, 0.62) * w.x + vec3(-0.75, 0.65, 0.62) * w.y + vec3(0.0, 0.9, 0.6) * w.z);
  vec3 K = normalize(mat3(viewMatrix) * (H * Kh));
  // mean of the baked response over what the camera sees, so turning the head does not change exposure
  float seen = dot(w, vec3(1.17 + 0.75 * cx, 1.17 - 0.75 * cx, 1.2 - 0.3 * cx * cx));

  vec3 ref = amb + dir + fill;
  vec3 bal = mix(vec3(1.0), cBalance(ref), keep.x);
  float x = cLum(ref) * ${f(REF)} * uExp.x;
  float lv = pow(max(cLevel(x), 1e-3), keep.y);
  #if defined(MX_SHOTRIG) && defined(MX_SKIN2)
  if (lv > 1.0) lv = pow(lv, 1.0 - clamp(MX_SKIN2.z, 0.0, 1.0)); // faces follow a lowered key down
  #endif
  // darker skin is given a little more light, as a cinematographer would
  float tone = max(cLum(uTone.rgb), 0.03);
  float even = clamp(pow(${f(REF)} / tone, ${f(T.skinEven)}), 0.9, 2.2);
  #if defined(C_EYE)
  vec3 g = bal * mix(vec3(1.0), uEyeG.rgb, keep.x) * lv * mix(1.0, even, 0.5);
  #elif defined(C_LENS)
  vec3 g = vec3(lv) * mix(1.0, even, 0.5);
  #elif defined(C_HAIR)
  vec3 g = vec3(pow(lv, ${f(T.hairFollow)})) * mix(vec3(1.0), bal, 0.5);
  #else
  vec3 g = bal * mix(vec3(1.0), uSkinC.rgb, keep.x) * lv * even;
  #endif
  g = mix(vec3(1.0), g, uSkinG.z);
  vLGain = vec4(g, shapeK);
  vLAmb = vec4(amb, cLum(ref));
  vLKey = vec4(K, lvl);
  float bl = length(bsum);
  // held in proportion to the light on the face, so a hot lamp behind does not set the ears alight
  float bk = bL > 1e-6 ? bL / (1.0 + bL / max(cLum(ref) * 3.0, 1e-4)) : 0.0;
  vec3 back = bl > 1e-6 ? mat3(viewMatrix) * (bsum / bl) : vec3(0.0);
  // carried as a level direction; a lamp straight overhead still counts for most of its strength
  float hz = length(back.xz);
  back = (hz > 1e-3 ? back / hz : vec3(0.0, 0.0, -1.0)) * bk * mix(0.6, 1.0, smoothstep(0.1, 0.6, hz));
  vLMix = vec4(w.xy, back.x, 1.0 / mix(1.0, seen, 0.8));
  vLDir = vec4(fill, back.z);
}
#endif
`;

export const SKIN_PARS = /* glsl */`
${COMMON}
float cGuard = 1.0; float cHere = 0.0; float cMetal = 0.0; float cShapeK = 1.0; float cFaceK = 1.0; float cIn = 0.0;
float cThin = 0.0; vec3 cThru = vec3(0.0); vec3 cRimD = vec3(0.0), cRimS = vec3(0.0);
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
vec3 cBaked = vec3(1.0); float cBakeK = 0.0; vec3 cAlb = vec3(0.5); vec3 cKeyV = vec3(-0.55, 0.6, 0.58); float cModel = 1.0;
// Occlusion that lets red through, as light bouncing inside skin does.
vec3 cSkinAO(float a){ return max(vec3(a), ((a * (2.0404 * vec3(0.9, 0.5, 0.4) - 0.3324) + (-4.7951 * vec3(0.9, 0.5, 0.4) + 0.6417)) * a + (2.7552 * vec3(0.9, 0.5, 0.4) + 0.6903)) * a); }
// Shading by the soft key: shadows on skin run warm.
vec3 cWarm(float m){
  if (m >= 1.0) return vec3(m);
  float b = (m - 0.62) / 0.25;
  return pow(vec3(max(m, 0.0)), vec3(0.82, 1.04, 1.1)) + vec3(1.0, 0.3, 0.15) * exp(-b * b) * ${f(T.skinBleed)} * cSSS;
}
#ifdef C_PROBE
${VARY}
uniform vec4 uTone;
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
    float baked = dot(cBaked, vec3(vLMix.xy, max(1.0 - vLMix.x - vLMix.y, 0.0))) * vLMix.w * clamp(1.0 + 1.6 * dot(N - cNg, cKeyV), 0.5, 1.6);
    #endif
    float m = mix(live, baked, cBakeK);
    m = clamp(1.0 + (m - 1.0) * ${f(T.skinContrast)}, 0.12, 2.2);
    cModel = m;
    #if defined(C_EYE)
    // eyes sit in the shade of the brow and take an even share of the light on the face
    vec3 tot = amb + fill;
    ind = tot * mix(0.95, 0.7 + 0.4 * min(live, 1.6), 0.5);
    // and some of the light on the face always finds its way in, as from an eye light
    ind += max(vec3(0.0), here * 0.45 * (tot + dir + 1e-5) / max(cLum(tot + dir + 1e-5), 1e-5) - (ind + dir) * 0.8);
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
    if (cIn > 0.0 && vHead.y < 0.252) { // the lining of the mouth shares the even light on the teeth
      vec3 hueI = (amb + fill + dir + 1e-5) / max(cLum(amb + fill + dir + 1e-5), 1e-5);
      ind = mix(ind, max(ind, here * hueI * ${f(T.mouthLight)} * 1.6), cIn);
    }
    #endif
    #endif
    #ifdef C_SKIN
    #ifdef C_RIM
    vec3 rimD = normalize(vec3(-MX_KEY0.x * 1.4, 0.6, -0.5));
    // The renderer's rim, held nearer the outline and in proportion to the light on the face.
    // Its sheen takes some of the skin's colour, so that dark skin does not turn chalky.
    float rimK = ${f(T.skinRim)} * cAO * (1.0 - cIn);
    float edgeK = 1.0 - saturate(dot(cNg, V));
    vec3 rimL = cRimD * rimK * mix(0.85, 1.4, edgeK * edgeK);
    float rimMax = max(here, vLKey.w) * 6.0, rimX = cLum(rimL);
    rimL *= 1.0 / (1.0 + rimX / rimMax);
    dir += rimL;
    vec3 hue = cAlb / max(cLum(cAlb), 1e-3);
    float toneK = clamp(sqrt(cLum(cAlb) / ${f(REF)}), 0.7, 1.1);
    reflectedLight.directSpecular += cRimS * mix(vec3(1.0), hue, 0.3) * rimK * toneK * cCav * mix(0.6, 1.0, saturate(cSpec)) * mix(0.7, 1.25, edgeK * edgeK) / (1.0 + rimX / rimMax);
    #else
    float fr = pow(1.0 - saturate(dot(cNg, V)), 3.0);
    vec3 rimD = normalize(vec3(-cKeyV.x, 0.5, -0.6));
    float rs = saturate(dot(cNg, rimD) * 0.7 + 0.4);
    dir += MX_RIM.rgb * vLKey.w * fr * rs * ${f(T.skinRim)} * cAO * (1.0 - cIn);
    #endif
    if (cThin > 0.01) {
      // light from behind shines through ears, nostrils and fingers; the rim and the surroundings add a little
      vec2 bh = vec2(vLMix.z, vLDir.w); float bk = length(bh);
      if (bk > 1e-6) cThru += cThrough(normalize(vec3(bh.x / bk, 0.25, bh.y / bk)), V, cNg, cThin) * bk;
      float rimLeft = 1.0;
      #ifdef MX_SHOTRIG
      rimLeft = mix(1.0, MX_SHOT3.w, mxShotW);
      #endif
      cThru += cThrough(rimD, V, cNg, cThin) * cLum(MX_RIM.rgb) * vLKey.w * 1.2 * rimLeft;
      cThru += cThrough(cKeyV, V, cNg, cThin) * cLum(amb + fill) * 0.5 * shapeK;
      cThru += vec3(1.0, 0.3, 0.18) * cThin * cThin * cLum(amb) * 0.08;
    }
    // a soft sheen from the key, so skin lit by ambient light alone still has a surface
    float rg = material.roughness;
    // the same two lobes, widened for a source this broad
    float sp = cSkinSpec(cKeyV, V, N, max(rg, 0.40)) * 9.0;
    reflectedLight.directSpecular += (amb + fill) * min(sp, 4.0) * cSpec * ${f(T.skinSheen)} * shapeK * smoothstep(0.6, 1.5, m) * cAO * (1.0 - cIn);
    float fz = 1.0 - saturate(dot(cNg, V)); fz *= fz;
    ind += (amb + fill) * fz * fz * cFuzz * 1.5;
    #endif
    ind *= cSkinAO(cAO);
    dir *= mix(vec3(1.0), cSkinAO(cAO), 0.5);
    thru = cThru * ${f(T.skinThrough)} * mix(0.6, 1.0, cAO) * (1.0 - cIn);
    thru /= 1.0 + thru.r / max(here * 2.5, 1e-4);
    // blood and the like keep more of the scene's colour
    float gl = cLum(g);
    g = mix(vec3(gl), g, cGuard);
    // last gentle limit per pixel, for a hand held nearer a lamp than the face
    float px = cLum((ind + dir + thru) * g) * ${f(REF)} * uExp.x / uSkinG.x;
    float lim = uSkinG.z;
    #ifdef MX_SHOTRIG
    lim *= mxSkinKeep().y;
    #endif
    g *= mix(1.0, pow(max(px / 2.6, 1.0), -0.6), lim);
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
      float k = uSkinG.z * cGuard;
      #if defined(MX_SHOTRIG) && defined(C_PROBE)
      k *= mix(0.4, 1.0, mxSkinKeep().x);
      #endif
      k = mix(1.0, cap / sat, k);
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
