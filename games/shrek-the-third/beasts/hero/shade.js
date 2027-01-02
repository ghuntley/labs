// Hero shading on top of MeshStandardMaterial: one uber surface for skin, cloth, leather, metal, hair and fur,
// driven by a per-vertex class and baked maps. Inside the game it runs through R.shade (gfx/shade.js), which
// supplies shadows, local lights, bounce, rim, fill and fog. Adapted from the Shrek 2 cast runtime.
import * as THREE from '../../vendor/three.module.min.js';
import { scatterLut, SKIN_PARS, SKIN_LIGHT } from './skin.js';
import { FIBRE_VERT_PARS, FIBRE_VERT } from './fibres.js';
import { COVER, coverMode, STRAND_VERT_PARS, STRAND_VERT, STRAND_PARS, STRAND_SURF, STRAND_NORMAL, STRAND_LIGHT } from './strands.js';

// class: [detail layer, tiles per metre, normal strength, tone strength,  wrap, sheen, metal, spec,  sss, aniso, fuzz, 0]
// Order matches CLS in tests/shrek-the-third/beasts/hero/surf.py.
export const CLASSES = [
  /* skin    */[0, 12, 0.16, 0.06, 0.30, 0.06, 0, 0.7, 1.0, 0, 0.2],
  /* cloth   */[1, 14, 0.55, 0.22, 0.25, 0.35, 0, 0.35, 0.1, 0, 0.3],
  /* velvet  */[14, 10, 0.25, 0.12, 0.30, 0.7, 0, 0.15, 0.1, 0, 0.8],
  /* silk    */[11, 12, 0.25, 0.08, 0.25, 0.55, 0, 0.9, 0.15, 0.6, 0.2],
  /* leather */[2, 7, 0.6, 0.25, 0.15, 0.10, 0, 0.9, 0, 0, 0],
  /* metal   */[5, 5, 0.35, 0.15, 0.0, 0.0, 1, 1.0, 0, 0, 0],
  /* hair    */[3, 7, 0.5, 0.40, 0.40, 0.08, 0, 0.35, 0.25, 0.6, 0.1],
  /* fur     */[4, 11, 0.45, 0.22, 0.45, 0.30, 0, 0.15, 0.3, 0.15, 0.6],
  /* gloss   */[9, 4, 0.05, 0.03, 0.15, 0.0, 0, 1.2, 0.1, 0, 0],
  /* mouth   */[0, 12, 0.2, 0.05, 0.50, 0.0, 0, 1.0, 0.8, 0, 0],
  /* felt    */[14, 9, 0.5, 0.2, 0.35, 0.45, 0, 0.25, 0.1, 0, 0.5],
  /* foliage */[2, 6, 0.4, 0.2, 0.50, 0.1, 0, 0.7, 0.8, 0, 0],
  /* gem     */[5, 8, 0.2, 0.05, 0.3, 0.0, 0.4, 1.6, 0.5, 0, 0],
  /* brow    */[3, 22, 0.9, 0.5, 0.35, 0.2, 0, 0.3, 0.1, 0.4, 0.3],
  /* croc    */[6, 6, 0.9, 0.5, 0.15, 0.08, 0, 0.6, 0, 0, 0],
  /* knit    */[7, 12, 0.9, 0.35, 0.35, 0.45, 0, 0.2, 0.1, 0, 0.5],
  /* mail    */[10, 9, 1.2, 0.8, 0.1, 0.0, 1, 1.0, 0, 0, 0],
  /* feather */[15, 10, 0.6, 0.25, 0.55, 0.5, 0, 0.4, 0.6, 0.5, 0.5],
  /* glow    */[9, 4, 0.1, 0.1, 0.5, 0.3, 0, 0.8, 0.5, 0, 0],
  /* horn    */[11, 8, 0.3, 0.15, 0.3, 0.05, 0, 0.9, 0.4, 0, 0],
  /* lash    */[3, 30, 0.3, 0.2, 0.4, 0.1, 0, 0.3, 0, 0, 0],
  /* brocade */[8, 5, 0.6, 0.15, 0.25, 0.6, 0, 0.8, 0.1, 0.3, 0.2],
  /* straw   */[12, 6, 0.8, 0.3, 0.25, 0.35, 0, 0.35, 0.1, 0, 0.3],
  /* lip     */[0, 16, 0.3, 0.08, 0.5, 0.05, 0, 1.0, 1.0, 0, 0],
  /* card    */[3, 1, 0.3, 0.35, 0.40, 0.08, 0, 0.35, 0.25, 0.6, 0.1],
  /* plume   */[15, 1, 0.3, 0.2, 0.6, 0.5, 0, 0.3, 0.6, 0.3, 0.5],
  /* lace    */[1, 1, 0.2, 0.1, 0.4, 0.4, 0, 0.3, 0.2, 0, 0.3],
  /* tooth   */[9, 30, 0.04, 0.03, 0.35, 0.0, 0, 1.1, 0.5, 0, 0],
];
const NCLS = CLASSES.length;

// Shared lighting knobs. gfx (or a stage) may drive these through cast.light.
export const LIGHT = {
  uRim: { value: new THREE.Color(0.30, 0.27, 0.24) },     // rim colour * strength
  uCFill: { value: new THREE.Color(0.03, 0.03, 0.033) },   // frontal fill that keeps faces readable
  uCSss: { value: 1 },
  uCTime: { value: 0 },
};

let classTex = null, detailTex = null;
function classTexture() {
  if (classTex) return classTex;
  const d = new Float32Array(NCLS * 3 * 4);
  CLASSES.forEach((c, i) => { for (let k = 0; k < 12; k++) d[(Math.floor(k / 4) * NCLS + i) * 4 + (k % 4)] = c[k] || 0; });
  classTex = new THREE.DataTexture(d, NCLS, 3, THREE.RGBAFormat, THREE.FloatType); classTex.needsUpdate = true; return classTex;
}

// detail.webp: layers stacked vertically, R height, G tone, B mask -> RGBA (nx, ny, tone, mask) + we fold height into normals.
export function setDetail(img) {
  if (detailTex) return detailTex;
  const w = img.width, n = Math.round(img.height / w);
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, img.height);
  cv.width = w; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const src = cx.getImageData(0, 0, w, img.height).data, out = new Uint8Array(w * w * 4 * n);
  for (let l = 0; l < n; l++) {
    const o = l * w * w * 4, H = (x, y) => src[o + (((y + w) % w) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = o + (y * w + x) * 4;
      if (l === 13 || l === 9) { out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2]; out[i + 3] = src[i]; continue; }
      const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2;
      out[i] = 127.5 - Math.max(-1, Math.min(1, dx)) * 127; out[i + 1] = 127.5 - Math.max(-1, Math.min(1, dy)) * 127;
      out[i + 2] = src[i + 1]; out[i + 3] = l === 8 || l === 6 || l === 10 || l === 5 || l === 12 ? src[i + 2] : src[i];
    }
  }
  detailTex = new THREE.DataArrayTexture(out, w, w, n);
  detailTex.format = THREE.RGBAFormat; detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.magFilter = THREE.LinearFilter; detailTex.minFilter = THREE.LinearMipmapLinearFilter; detailTex.generateMipmaps = true; detailTex.anisotropy = 4; detailTex.needsUpdate = true;
  return detailTex;
}
export function detail() {
  if (detailTex) return detailTex;
  const d = new Uint8Array(4 * 16 * 4); for (let i = 0; i < 64; i++) d.set([128, 128, 128, 128], i * 4);
  const t = new THREE.DataArrayTexture(d, 2, 2, 16); t.needsUpdate = true; return t;
}

// Per-figure effect uniforms, shared by all of a figure's materials.
export function figureUniforms(o = {}) {
  const v4 = () => ({ value: new THREE.Vector4() });
  return {
    uFxA: v4(),  // glow, sparkle, magic, -
    uFxB: v4(),  // wet, mud, soot, stink
    uFxC: v4(),  // flash, ghost, frizz (metres), gloweyes
    uFxD: v4(),  // blush over all skin, -, blush, tears
    uGlow: { value: new THREE.Color(o.glow || '#ffd890') },
    uSkin: { value: new THREE.Color(o.sss || '#ff5a36') },
    uBody: { value: new THREE.Vector4(o.height || 1.8, o.seed || 0, 0, 0) },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };
}

const VERT_PARS = /* glsl */`
attribute vec4 aSurf; attribute vec2 aDuv; attribute vec4 aTan;
varying vec4 vSurf; varying vec2 vCUv; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN; varying vec4 vTan; flat varying float vCls;
uniform vec4 uFxC; uniform vec4 uBody;
#ifdef CAST_FUR
uniform vec4 uFur; varying float vShell;
#endif
`;
const VERT_MAIN = /* glsl */`
vSurf = aSurf; vCls = floor(aSurf.x * 255.0 + 0.5); vCUv = uv; vDuv = aDuv; vRest = position; vRestN = normal;
#ifdef USE_SKINNING
  vTan = vec4(normalize(mat3(modelViewMatrix) * mat3(skinMatrix) * aTan.xyz + 1e-6), aTan.w);
#else
  vTan = vec4(normalize(mat3(modelViewMatrix) * aTan.xyz + 1e-6), aTan.w);
#endif
`;
const VERT_POS = /* glsl */`
#ifdef CAST_FUR
  vShell = (float(gl_InstanceID) + 1.0) / uFur.y;
  float fl = aSurf.z * uFur.x;
  transformed += normal * fl * vShell + vec3(0.0, -0.5, -0.3) * fl * vShell * vShell * uFur.w;
#endif
if (uFxC.z > 0.0) { // frizz: fur and hair stand on end in smooth lumps, so shared vertices stay together
  float fk = vCls == 7.0 ? 1.0 : (vCls == 6.0 || vCls == 24.0) ? 0.6 : 0.0;
  vec3 q = position / uBody.x * 38.0; float lump = sin(q.x + sin(q.y * 1.3)) * sin(q.y * 1.1 + q.z) * sin(q.z * 1.2 + q.x * 0.7);
  transformed += normal * uFxC.z * fk * (0.55 + 0.6 * lump);
  #ifdef CAST_FUR
  transformed += normal * uFxC.z * 1.2 * aSurf.z * vShell;
  #endif
}
`;

const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2D uSurfMap; uniform sampler2D uMaskMap; uniform sampler2D uClass; uniform sampler2DArray uDetail;
uniform vec4 uFxA, uFxB, uFxC, uFxD, uBody; uniform vec3 uGlow, uSkin, uRim, uCFill, uTint; uniform float uCSss, uCTime, uHasMask, uNrm;
varying vec4 vSurf; varying vec2 vCUv; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN; varying vec4 vTan; flat varying float vCls;
#ifdef CAST_FUR
uniform vec4 uFur; varying float vShell;
#endif
float cWrap, cSheen, cSss, cAniso, cFuzz, cTrans, cCls, cSpec; vec3 cScatter, cStrand, cRaw; float cShadow;
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 cTri(vec3 p, vec3 n, float s) { // cheap two-tap blend of the grime layer
  vec3 a = abs(n); vec2 uv = a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; vec2 uv2 = a.x > a.z ? p.xy : p.zy;
  return mix(texture(uDetail, vec3(uv * s, 9.0)).rgb, texture(uDetail, vec3(uv2 * s + 0.37, 9.0)).rgb, 0.35);
}
` + SKIN_PARS + STRAND_PARS;

const FRAG_LIGHT = /* glsl */`
void RE_Direct_Cast(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction);
  vec3 lc = directLight.color;
  ${SKIN_LIGHT}${STRAND_LIGHT}  // wrapped, tinted diffuse for scattering media
  float lam = saturate(nl);
  vec3 w = vec3(cWrap) * (vec3(1.0) + cScatter * cSss * 1.6);
  vec3 wr = saturate((vec3(nl) + w) / (1.0 + w));
  wr = mix(wr * wr * (3.0 - 2.0 * wr), wr, 0.5);
  vec3 dif = mix(vec3(lam), wr / (1.0 + w * 0.35), step(0.001, cWrap));
  reflectedLight.directDiffuse += lc * dif * BRDF_Lambert(material.diffuseColor);
  // light bleeding through thin parts (ears, cloth edges, fingers)
  if (cTrans > 0.0) {
    vec3 th = normalize(directLight.direction + geometryNormal * 0.4);
    float t = pow(saturate(dot(geometryViewDir, -th)), 3.0) * 0.8 + saturate(-nl) * 0.25;
    reflectedLight.directDiffuse += cRaw * mix(0.35, 1.0, cShadow) * t * cTrans * cScatter * material.diffuseColor * 0.35;
  }
  vec3 irr = lam * lc;
  if (cAniso > 0.0) {
    vec3 H = normalize(directLight.direction + geometryViewDir);
    vec3 T1 = normalize(cStrand + geometryNormal * 0.12), T2 = normalize(cStrand - geometryNormal * 0.18);
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float s1 = pow(sqrt(max(0.0, 1.0 - a1 * a1)), 90.0), s2 = pow(sqrt(max(0.0, 1.0 - a2 * a2)), 22.0);
    float vis = smoothstep(-0.1, 0.4, nl);
    reflectedLight.directSpecular += lc * vis * cAniso * (s1 * 0.08 * cSpec + s2 * 0.30 * material.diffuseColor + s2 * 0.005);
    reflectedLight.directSpecular += irr * (1.0 - cAniso * 0.8) * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  } else {
    reflectedLight.directSpecular += irr * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  }
  if (cSheen > 0.0) {
    float nv = saturate(dot(geometryNormal, geometryViewDir));
    float rim = pow(1.0 - nv, mix(4.0, 2.2, cFuzz));
    reflectedLight.directDiffuse += lc * rim * cSheen * saturate(nl * 0.6 + 0.4) * mix(vec3(0.25), material.diffuseColor * 1.6 + 0.04, 0.75) * 0.9;
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const FRAG_SURF = /* glsl */`
int ci = int(vCls + 0.5); cCls = vCls;
vec4 cA = texelFetch(uClass, ivec2(ci, 0), 0), cB = texelFetch(uClass, ivec2(ci, 1), 0), cC = texelFetch(uClass, ivec2(ci, 2), 0);
vec4 sm = texture2D(uSurfMap, vCUv);
vec3 cM3 = uHasMask > 0.5 ? texture2D(uMaskMap, vCUv).rgb : vec3(0.0, 1.0, 0.5);
float cMask = cM3.r;
vec2 duv = vDuv * cA.y;
float cCut = 1.0;
#ifdef CAST_CARD
{
  // procedural cut-outs: vDuv runs 0..1 across and along each card; vSurf.z varies the pattern
  vec2 l = vDuv; float id = floor(vSurf.z * 255.0 + 0.5); float sd = cHash(vec3(id, 3.0, 7.0));
  if (ci == 24) { // hair or fur clump
    float n = 40.0; float x = l.x * n + sin(l.y * 5.0 + sd * 6.0) * 0.8; float i = floor(x); float h = cHash(vec3(i, id, 1.0)), h2 = cHash(vec3(floor(x / 5.0), id, 5.0));
    float edge = abs(l.x - 0.5) * 2.0; float len = (0.5 + 0.3 * h + 0.2 * h2) * (1.0 - edge * edge * 0.6);
    float st = h * 0.25 + edge * 0.2;
    float wdt = mix(0.95, 0.25, smoothstep(0.2, 1.0, l.y / len)) * (0.6 + 0.6 * h2);
    float f = abs(fract(x) - 0.5) * 2.0;
    float fw = fwidth(x);
    cCut = step(f, wdt) * step(l.y, len) * step(st, l.y + 0.08);
    // far away, fall back to a dithered coverage so cards do not shimmer
    if (fw > 0.7) { float g5 = cHash(vec3(floor(x / 6.0), id, 9.0)); cCut = step(l.y, (0.45 + 0.4 * g5) * (1.0 - edge * edge * 0.7)) * step(st * 0.5, l.y + 0.05) * step(abs(fract(x / 6.0) - 0.5) * 2.0, 1.1 - l.y); }
    duv = vec2(l.x * 0.5 + sd, l.y * 2.0);
  } else if (ci == 25) { // feather
    float x = abs(l.x - 0.5) * 2.0; float env = sin(3.14159 * pow(clamp(l.y, 0.0, 1.0), 0.7)) ;
    float b = (l.y * 46.0 - x * 9.0); float i = floor(b); float h = cHash(vec3(i, id, sign(l.x - 0.5)));
    float len = env * (0.7 + 0.3 * h) * (0.85 + 0.15 * sin(l.y * 23.0 + sd * 9.0));
    float f = abs(fract(b) - 0.5) * 2.0; float wdt = mix(1.3, 0.45, smoothstep(0.2, 1.0, x / max(len, 0.01)));
    cCut = max(step(x, len) * step(f, wdt), step(x, 0.035) * step(l.y, 0.97));
    duv = l * 2.0;
  } else if (ci == 26) { // lace trim: vDuv in repeats
    vec2 r = vec2(fract(vDuv.x), vDuv.y); vec2 c = vec2(r.x - 0.5, r.y - 0.45);
    float sc = length(vec2(c.x, max(c.y, 0.0) * 0.9)); float a = atan(c.y, c.x); float rr = length(c);
    float holes = step(0.5, fract(rr * 7.0)) * step(0.35, abs(sin(a * 6.0)));
    cCut = step(sc, 0.5) * (1.0 - holes * step(0.12, rr) * step(rr, 0.4) * 0.9) ;
    cCut = max(cCut, step(r.y, 0.12)); duv = vDuv;
  }
  if (cCut < 0.5) discard;
}
#endif
#ifdef CAST_LOW
  vec4 dt = vec4(0.5, 0.5, 0.5, 0.5);
#else
  vec4 dt = texture(uDetail, vec3(duv, cA.x));
#endif
cWrap = cB.x; cSheen = cB.y; float cMetal = cB.z; cSpec = cB.w; cSss = cC.x * uCSss; cAniso = cC.y; cFuzz = cC.z;
bool isSkin = ci == 0 || ci == 23 || ci == 9;
cTrans = isSkin ? vSurf.z : (ci == 11 || ci == 17 || ci == 25 ? 0.5 : (ci == 1 || ci == 3 ? 0.12 : 0.0));
cTrans *= uCSss;
cScatter = isSkin ? uSkin : (ci == 7 || ci == 6 || ci == 24 ? vec3(1.0, 0.6, 0.4) : vec3(0.9, 0.8, 0.7));
vec3 alb = diffuseColor.rgb * uTint;
alb *= 1.0 + (dt.b - 0.5) * 2.0 * cA.w;
float rgh = sm.b;
float cH = dt.a;
if (ci == 21) { // brocade: woven motif catches light; mask channel carries metallic thread
  alb = mix(alb, alb * 1.35 + 0.02, cH * 0.8); rgh = mix(rgh, rgh * 0.6, cH); cMetal = cMask * cH; cSheen *= 1.0 - cH * 0.5;
} else if (ci == 5 || ci == 16) { float pol = ci == 5 ? 1.0 - vSurf.z : 1.0; rgh += (cH - 0.2) * 0.12 * pol; cA.z *= pol; if (ci == 5) cMetal = 1.0 - cMask * 0.8; }
else if (ci == 6 || ci == 7 || ci == 13 || ci == 20 || ci == 24) { }
else if (isSkin) { alb = mix(alb, alb * vec3(1.2, 0.62, 0.6), uFxD.z * max(cMask, 0.25 * uFxD.x)); }
else { cMetal = max(cMetal, cMask); }
if (ci == 14) rgh = mix(0.85, rgh, cH);
rgh = clamp(rgh + (dt.b - 0.5) * 0.25 * (1.0 - cSss * 0.5), 0.06, 1.0);
float cAo = vSurf.y;
vec2 cMicroN = vec2(0.0);
#ifdef CAST_SKIN
cSkinOn = ci == 0 ? 1.0 : 0.0; cCav = cM3.g; cPore = cM3.b; cCurv = vSurf.w;
cSw = uSkin / max(max(uSkin.r, uSkin.g), max(uSkin.b, 1e-3)); cSw = cSw * cSw * 0.8;
if (ci == 0) {
  cSpec = 1.0; cFuzz = 0.2; cSheen = 0.0;
  #ifndef CAST_LOW
  // two scales of pores and furrows, faded out before they shimmer
  vec2 mu = vDuv * uSkinP.w; float e = 1.0 / 512.0;
  vec3 m0 = texture2D(uMicro, mu).rgb;
  float mx = texture2D(uMicro, mu + vec2(e, 0.0)).r, my = texture2D(uMicro, mu + vec2(0.0, e)).r;
  vec3 m1 = texture2D(uMicro, mu * 0.31 + 0.37).rgb;
  float foot = length(fwidth(mu)) * 512.0, near_ = 1.0 - smoothstep(1.5, 5.0, foot);
  float k = cPore * uSkinP.z;
  cMicroN = -vec2(mx - m0.r, my - m0.r) * 3.0 * k * near_;
  float pit = saturate((0.72 - m0.r) * 2.5) * k;
  alb *= 1.0 + ((m1.g - 0.5) * 0.06 + (m0.b - 0.5) * 0.06) * (0.4 + cPore);
  alb *= 1.0 - pit * 0.06 * near_;
  // relief too fine to resolve widens the highlight instead
  rgh = clamp(rgh + (m1.g - 0.5) * 0.12 + pit * 0.25 * near_ + 0.06 * k * (1.0 - near_), 0.12, 1.0);
  cCav *= 1.0 - pit * 0.5 * near_;
  #endif
  cA.z = 0.0;
}
#endif
${STRAND_SURF}#if !defined(CAST_FUR) && !defined(CAST_LOW)
if (ci == 7 && uBody.z > 0.0) alb *= 1.0 - 0.15 * vSurf.z * uBody.z;
#endif
`;

const FRAG_FX = /* glsl */`
vec3 cEmis = ci == 0 ? vec3(0.0) : alb * vSurf.w * 4.0;   // skin keeps curvature in that channel
#ifdef CAST_STRAND
cEmis = vec3(0.0);
#endif
float hN = vRest.y / uBody.x;
if (vSurf.z > 0.0 && (ci == 1 || ci == 2 || ci == 3 || ci == 21 || ci == 8)) {
  // sequins and glitter: tiny facets that flash as the view moves
  vec3 q = vRest * 260.0; vec3 ce = floor(q); float hh = cHash(ce); vec3 vv = normalize(vViewPosition);
  float tw = pow(max(0.0, sin(hh * 400.0 + dot(vv, vec3(9.0, 7.0, 5.0)) * 3.0 + uCTime * (1.0 + hh * 2.0))), 10.0);
  float s = smoothstep(0.55, 0.1, length(fract(q) - 0.5)) * step(0.45, hh);
  float far = clamp(length(fwidth(q)) * 0.8, 0.0, 1.0);
  float gl = mix(tw * s, 0.04, far) * vSurf.z;
  alb *= 1.0 + (hh - 0.5) * 0.35 * vSurf.z * (1.0 - far);
  cEmis += (alb * 1.5 + 0.15) * gl * 3.0 * vSurf.y; rgh = mix(rgh, 0.25, vSurf.z * 0.6 * (1.0 - far));
}
#ifdef CAST_FX
{
  vec3 g = cTri(vRest + uBody.y, vRestN, 2.2 / max(uBody.x, 0.6));
  vec3 g2 = cTri(vRest.zxy + 3.1, vRestN, 7.0 / max(uBody.x, 0.6));
  float up = vRestN.y * 0.5 + 0.5;
  if (uFxB.x > 0.0) { float k = uFxB.x; alb *= mix(1.0, isSkin ? 0.9 : 0.55, k * (1.0 - cMetal)); rgh = mix(rgh, 0.12 + g2.g * 0.15, k); cSheen *= 1.0 - k; cSpec = mix(cSpec, 1.3, k);
    float drip = smoothstep(0.72, 0.9, texture(uDetail, vec3(vRest.x * 3.0 + vRest.z * 2.0, vRest.y * 0.6 + uCTime * 0.15, 9.0)).r); rgh -= drip * 0.1 * k; }
  if (uFxB.y > 0.0) { float m = uFxB.y * 1.25 - hN * 0.9 + (g.r - 0.5) * 1.3 + g.b * 0.35; m = smoothstep(0.35, 0.5, m) ;
    alb = mix(alb, vec3(0.16, 0.095, 0.045) * (0.6 + 0.8 * g2.r), m); rgh = mix(rgh, 0.35 + 0.4 * g.g, m); cMetal *= 1.0 - m; cSheen *= 1.0 - m; cSss *= 1.0 - m; }
  if (uFxB.z > 0.0) { float m = smoothstep(0.2, 0.7, uFxB.z * 1.1 + (g.r - 0.5) * 0.9 - 0.1); alb = mix(alb, vec3(0.025, 0.022, 0.02) + alb * 0.06, m * 0.92); rgh = mix(rgh, 0.95, m); cMetal *= 1.0 - m * 0.8; cSss *= 1.0 - m; }
  if (uFxB.w > 0.0) alb = mix(alb, alb * vec3(0.8, 1.1, 0.5), uFxB.w * 0.5);
  if (uFxC.y > 0.0) { // ghost: dithered translucency, as on the rest of the cast
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uFxC.y * 0.55) discard;
    alb = mix(alb, vec3(0.55, 0.75, 0.9), uFxC.y * 0.7);
  }
  if (uFxA.y > 0.0) { vec3 q = vRest * 90.0 / max(uBody.x, 0.8); vec3 ce = floor(q); float hh = cHash(ce); float tw = pow(max(0.0, sin(uCTime * 5.0 + hh * 90.0)), 12.0) * step(0.72, hh);
    float s = smoothstep(0.5, 0.05, length(fract(q) - 0.5)); cEmis += mix(uGlow, vec3(1.0), 0.5) * tw * s * 14.0 * uFxA.y; }
}
#endif
diffuseColor.rgb = alb;
`;

const FRAG_NORMAL = /* glsl */`
{
  vec3 T = normalize(vTan.xyz - normal * dot(normal, vTan.xyz)); vec3 B = cross(normal, T) * vTan.w;
  vec2 nxy = (sm.xy * 2.0 - 1.0) * uNrm;
  #ifdef DOUBLE_SIDED
  nxy *= faceDirection;
  #endif
  #ifdef CAST_CARD
  normal *= faceDirection;   // cards carry authored volume normals on both sides
  #endif
  vec3 n0 = normal;
  normal = normalize(T * nxy.x + B * nxy.y + n0 * sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
  // frame of the detail coordinates from derivatives
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(vDuv), duy = dFdy(vDuv);
  vec3 px = cross(dpy, n0), py = cross(n0, dpx);
  vec3 Td = px * dux.x + py * duy.x, Bd = px * dux.y + py * duy.y;
  float inv = inversesqrt(max(max(dot(Td, Td), dot(Bd, Bd)), 1e-20)); Td *= inv; Bd *= inv;
  cStrand = dot(Bd, Bd) > 1e-8 ? normalize(Bd) : B;
  #ifdef CAST_SKIN
  cN0 = normalize(mix(n0, normal, 0.25)); cNd = normal;
  normal = normalize(normal + Td * cMicroN.x + Bd * cMicroN.y);
  #endif
  #ifndef CAST_LOW
  vec2 dxy2 = (dt.xy * 2.0 - 1.0) * cA.z;
  normal = normalize(normal + (Td * dxy2.x + Bd * dxy2.y) * 0.9);
  #endif
  ${STRAND_NORMAL}}
`;

const FRAG_MAT = /* glsl */`
material.specularColor = mix(vec3(0.04) * cSpec * (isSkin ? 0.75 : 1.0), diffuseColor.rgb, metalnessFactor);
material.specularF90 = mix(clamp(cSpec, 0.0, 1.0) * (cSheen > 0.3 && !isSkin ? 0.4 : 1.0), 1.0, metalnessFactor);
#ifdef CAST_SKIN
if (ci == 0) { material.specularColor = vec3(0.028) * uSkinP.y * cCav; material.specularF90 = 0.8 * cCav; }
#endif
#ifdef CAST_STRAND
material.specularColor = vec3(0.02) * cGloss; material.specularF90 = 0.25 * cGloss;
#endif
`;

// Hands per-surface values to the shared lighting.
const FRAG_S3 = /* glsl */`
gSss = 0.0; gSheen = 0.0; gThin = 0.0;
if (isSkin) { gBounce = 0.8; gRim *= 0.7; }
#ifdef CAST_SKIN
if (ci == 0) { gAO = mix(1.0, cCav, 0.4); gFill *= mix(0.75, 1.0, cAo); }
#endif
if (ci == 6 || ci == 7 || ci == 24) gRim *= 1.25;
#ifdef CAST_STRAND
gRim *= 0.8 * cAo; gAO = mix(1.0, cAo, 0.6);
#ifdef CAST_SOFT
gRim *= 0.3;
#endif
#endif
if (ci == 12) gCoat = 0.6;
if (ci == 9 || ci == 20 || ci == 27) gRim = 0.0;
if (ci == 9 || ci == 27) { gFill *= cAo * 0.6; gBounce *= 0.4; }
#ifdef CAST_FX
if (uFxB.x > 0.0) gCoat = max(gCoat, uFxB.x * 0.6);
#endif
`;

const FRAG_AO = /* glsl */`
{
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  vec3 aoc = mix(vec3(cAo), pow(vec3(cAo), vec3(1.0) - cScatter * 0.45), cSss);   // warm, lifted occlusion in skin
  reflectedLight.indirectDiffuse *= aoc;
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * cSheen * pow(1.0 - nv, 3.0) * 1.5;
  reflectedLight.directDiffuse *= mix(1.0, cAo, 0.45);
  reflectedLight.directSpecular *= mix(1.0, cAo, 0.6);
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, cAo, material.roughness);
  #ifdef CAST_SKIN
  if (ci == 0) {
    reflectedLight.indirectDiffuse *= mix(vec3(cCav), vec3(1.0), 0.55 + 0.3 * cSw);
  }
  #endif
  #ifdef CAST_HOST
  #ifndef CAST_SKIN
  reflectedLight.indirectDiffuse += material.diffuseColor * cScatter * uAmb * 0.06 * cSss * cAo;
  #endif
  #else
  float rim = pow(1.0 - nv, 3.5) * (0.35 + 0.65 * saturate(dot(geometryNormal, normalize(vec3(0.3, 0.8, -0.2))) * 0.5 + 0.6));
  reflectedLight.indirectDiffuse += uRim * rim * (0.25 + material.diffuseColor) * cAo * (1.0 + cFuzz * 0.5);
  reflectedLight.indirectDiffuse += uCFill * material.diffuseColor * (0.4 + 0.6 * nv) * cAo;
  #endif
  if (ci == 9) { reflectedLight.directDiffuse *= 0.6; reflectedLight.directSpecular *= 0.5; }
  if (ci == 27) { reflectedLight.directDiffuse *= mix(0.55, 0.95, cAo); reflectedLight.directSpecular *= cAo; reflectedLight.indirectSpecular *= cAo; }
}
totalEmissiveRadiance += cEmis;
`;
// Runs after every light, including the host renderer's rim and fill.
const FRAG_POST = /* glsl */`
#ifdef CAST_FX
{
  float nv = saturate(dot(normal, normalize(vViewPosition))); float fr = pow(1.0 - nv, 2.5);
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.9) * uFxC.x * 1.2;
  if (uFxA.x > 0.0) totalEmissiveRadiance += uGlow * uFxA.x * (0.12 + fr * 1.6);
  if (uFxA.z > 0.0) { vec3 q = floor(vRest / uBody.x * 40.0); float tw = step(0.93, cHash(q + floor(uCTime * 8.0))); vec3 mc = 0.5 + 0.5 * cos(uCTime * 3.0 + hN * 8.0 + vec3(0.0, 2.0, 4.0)); totalEmissiveRadiance += uFxA.z * (mix(vec3(0.6, 0.4, 1.0), mc, 0.5) * (0.2 + fr * 2.0) + tw * 3.0); }
  if (uFxC.y > 0.0) totalEmissiveRadiance += vec3(0.3, 0.55, 0.8) * uFxC.y * (0.15 + fr * 1.5);
  if (uFxB.w > 0.0) totalEmissiveRadiance += vec3(0.25, 0.4, 0.05) * uFxB.w * fr;
}
#endif
`;

const FRAG_FUR = /* glsl */`
#ifdef CAST_FUR
{
  if (vSurf.z < 0.04) discard;
  vec4 fn = texture(uDetail, vec3(vDuv * uFur.z, 13.0));
  float hgt = fn.r * (0.6 + 0.7 * fn.b);
  float a = hgt - vShell * 0.8;
  if (a < 0.0) discard;
  alb *= mix(0.80, 1.10, vShell) * (0.92 + 0.16 * fn.g);
  cAniso = 0.0;
}
#endif
`;

function patchLights(src) {
  // remember unshadowed light so scattering can cross the terminator
  let s = src.replace(/get\w+LightInfo\([^;]*directLight\s*\);/g, m => m + ' cRaw = directLight.color; cShadow = 1.0;');
  s = s.replace('directLight.color = uLC[i].rgb * att;', 'directLight.color = uLC[i].rgb * att; cRaw = directLight.color; cShadow = 1.0;');
  return s.replace(/RE_Direct\(/g, 'cShadow = saturate(dot(directLight.color, vec3(0.333)) / max(dot(cRaw, vec3(0.333)), 1e-4)); RE_Direct(');
}

let flat = null;
const flatSurf = () => flat || (flat = Object.assign(new THREE.DataTexture(new Uint8Array([128, 128, 160, 0]), 1, 1), { needsUpdate: true }));

// Chains shader edits after whatever R.shade installed. `edit(sh, hosted)` rewrites sh.vertexShader and sh.fragmentShader.
export function host(R, m, U, key, edit, o = {}) {
  m.userData.cast = U; m.userData.kind = 'character';
  if (R?.shade) { try { m = R.shade(m, { kind: 'character', character: true, wear: 0, grime: 0, sss: 0, sheen: 0, thin: 0, ...o }) || m; } catch (e) { console.warn('hero shade', e); } }
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m), hasPrev = prev && prev !== THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (hasPrev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    edit(sh, sh.fragmentShader.includes('gSssC') && sh.fragmentShader.includes('#include <emissivemap_fragment>'));
  };
  m.customProgramCacheKey = () => 'hero1' + key + (hasPrev && prevKey ? prevKey() : '');
  return m;
}
export const sub = (src, a, b) => src.replace(a, () => b);
// Runs `code` once every light, including the host's rim and fill, has been gathered.
export function afterLights(f, code) {
  const at = /vec3\s+totalDiffuse\s*=/;
  return at.test(f) ? f.replace(at, m => code + '\n' + m) : sub(f, '#include <aomap_fragment>', '#include <aomap_fragment>\n' + code);
}
// Replaces the direct lighting function and tracks unshadowed light in cRaw and cShadow.
export function ownLights(f, hosted, fn, pars, pre = 'cRaw = vec3(0.0); cShadow = 1.0;\n') {
  f = sub(f, '#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + pars);
  if (hosted) {
    f = f.replace(/#define RE_Direct \w+\s*(?![\s\S]*#define RE_Direct )/, m => (m.includes(fn) ? m : `#define RE_Direct ${fn}\n`));
    const a = f.indexOf('vec3 geometryPosition = - vViewPosition;'), b = f.indexOf('#include <lights_fragment_maps>');
    if (a >= 0 && b > a) f = f.slice(0, a) + pre + patchLights(f.slice(a, b)) + f.slice(b);
    return f;
  }
  return sub(f, '#include <lights_fragment_begin>', pre + patchLights(THREE.ShaderChunk.lights_fragment_begin));
}

// o: { R, map, surf, mask, low, fur: [len, shells, density, droop], side, U, skin: { micro, p }, strand: { map, soft, p } }
export function castMaterial(o) {
  const S = o.strand, K = o.skin;
  const m = new THREE.MeshStandardMaterial({ map: o.map || null, roughness: 1, metalness: 0, side: S ? THREE.DoubleSide : o.side ?? THREE.FrontSide });
  m.name = S ? 'hero_strands' : 'hero';
  const U = { ...LIGHT, ...o.U, uSurfMap: { value: o.surf || flatSurf() }, uClass: { value: classTexture() }, uDetail: { value: detail() }, uHasMask: { value: o.mask ? 1 : 0 }, uMaskMap: { value: o.mask || flatSurf() }, uNrm: { value: o.nrm ?? 1 } };
  if (o.fur) U.uFur = { value: new THREE.Vector4(...o.fur) };
  m.defines = { ...(m.defines || {}) };
  if (o.low) m.defines.CAST_LOW = ''; if (o.fur) m.defines.CAST_FUR = ''; if (o.card) m.defines.CAST_CARD = '';
  if (K) { m.defines.CAST_SKIN = ''; Object.assign(U, { uLut: { value: scatterLut() }, uMicro: { value: K.micro || flatSurf() }, uSkinP: { value: new THREE.Vector4(...K.p) } }); }
  if (S) {
    m.defines.CAST_STRAND = ''; Object.assign(U, COVER, { uStrands: { value: S.map || flatSurf() }, uHair: { value: new THREE.Vector4(...S.p) } });
    if (S.fibre) { m.defines.CAST_FIBRE = ''; U.uFibre = { value: new THREE.Vector4(S.fibre, 720, 1, 0) }; }
    if (S.soft) { m.defines.CAST_SOFT = ''; m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
    else if (coverMode(o.R) === 1) m.alphaToCoverage = true;
  }
  const key = `b${o.low ? 1 : 0}${o.fur ? 1 : 0}${o.card ? 1 : 0}${K ? 1 : 0}${S ? (S.soft ? 2 : S.fibre ? 3 : 1) : 0}`;
  return host(o.R, m, U, key, (sh, hosted) => {
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = sub(v, '#include <common>', '#include <common>\n' + VERT_PARS + (S ? STRAND_VERT_PARS : '') + (S?.fibre ? FIBRE_VERT_PARS : ''));
    if (S?.fibre) v = v.replace(/gl_Position\s*=\s*projectionMatrix\s*\*\s*mvPosition;|#include <project_vertex>/, s => s + '\n' + FIBRE_VERT);
    v = sub(v, '#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_POS + (S ? STRAND_VERT : ''));
    v = sub(v, '#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_MAIN);
    f = sub(f, '#include <common>', '#include <common>\n' + (hosted ? '#define CAST_HOST\n' : '') + FRAG_PARS);
    f = sub(f, '#include <color_fragment>', '#include <color_fragment>\n' + FRAG_SURF + FRAG_FUR + FRAG_FX);
    f = sub(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rgh;');
    f = sub(f, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cMetal;');
    f = sub(f, '#include <normal_fragment_maps>', FRAG_NORMAL);
    f = sub(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + FRAG_MAT);
    f = ownLights(f, hosted, 'RE_Direct_Cast', FRAG_LIGHT);   // the host's own lobes are off; ours must be defined after them
    if (hosted) f = sub(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_S3);
    f = sub(f, '#include <aomap_fragment>', FRAG_AO + '#include <aomap_fragment>\n');
    f = afterLights(f, FRAG_POST);
    sh.vertexShader = v; sh.fragmentShader = f;
  });
}
