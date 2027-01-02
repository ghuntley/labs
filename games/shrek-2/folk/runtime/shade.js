// Character shading on top of MeshStandardMaterial: one uber surface for skin, cloth, leather,
// metal, hair and fur, driven by a per-vertex class and baked maps. Also carries body effects.
import * as THREE from '../../vendor/three.module.min.js';

// class: [detail layer, tiles per metre, normal strength, tone strength,  wrap, sheen, metal, spec,  sss, aniso, fuzz, 0]
// Order matches CLS in tests/shrek-2/folk/lib/surf.py.
export const CLASSES = [
  /* skin    */[0, 14, 0.24, 0.06, 0.26, 0.05, 0, 0.8, 1.0, 0, 0.3],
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
  /* strand  */[3, 1, 0.0, 0.0, 0.45, 0.0, 0, 1.0, 0.3, 1.0, 0.2],
  /* tooth   */[9, 4, 0.02, 0.02, 0.35, 0.0, 0, 0.9, 0.5, 0, 0],
  /* tear    */[9, 4, 0.0, 0.0, 0.5, 0.0, 0, 1.6, 0.8, 0, 0],
  /* wet     */[0, 12, 0.25, 0.06, 0.5, 0.0, 0, 0.9, 0.8, 0, 0],
];
const NCLS = CLASSES.length;

// Shared lighting knobs. gfx (or a stage) may drive these through cast.light.
export const LIGHT = {
  uRim: { value: new THREE.Color(0.30, 0.27, 0.24) },     // rim colour * strength
  uFill: { value: new THREE.Color(0.03, 0.03, 0.033) },   // frontal fill that keeps faces readable
  uSss: { value: 1 },
  uTime: { value: 0 },
  uExposure: { value: 1 },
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
    uFxA: v4(),  // glow, sparkle, morph, dissolve
    uFxB: v4(),  // wet, mud, soot, flour
    uFxC: v4(),  // flash, ghost, frost, gold
    uFxD: v4(),  // shadow, bubbles, blush, tears
    uGlow: { value: new THREE.Color(o.glow || '#ffd890') },
    uMorph: { value: new THREE.Color('#e6c8ff') },
    uSkin: { value: new THREE.Color(o.sss || '#ff5a36') },
    uBody: { value: new THREE.Vector4(o.height || 1.8, o.seed || 0, 0, 0) },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uCreaseA: v4(),  // brow up L/R, frown L/R
    uCreaseB: v4(),  // smile L/R, sneer, chin
    uSway: v4(),     // lag of loose hair in model space, and wind
  };
}

const VERT_PARS = /* glsl */`
attribute vec4 aSurf; attribute vec2 aDuv; attribute vec4 aTan; attribute vec4 aDye; flat varying vec3 vDye;
varying vec4 vSurf; varying vec2 vCUv; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN; varying vec4 vTan; flat varying float vCls;
uniform vec4 uFxA; uniform vec4 uFxD; uniform vec4 uBody; uniform float uTime;
#ifdef CAST_FUR
uniform vec4 uFur; varying float vShell;
#endif
#ifdef CAST_GROOM
attribute vec4 aAux; varying vec4 vAux; uniform vec4 uSway;
#endif
#ifdef CAST_CREASE
attribute vec4 aAux; uniform vec4 uCreaseA, uCreaseB; varying vec3 vDrive;
#endif
`;
const VERT_MAIN = /* glsl */`
vDye = aDye.xyz; vSurf = aSurf; vCls = floor(aSurf.x * 255.0 + 0.5); vCUv = uv; vDuv = aDuv; vRest = position; vRestN = normal;
#ifdef CAST_GROOM
vAux = aAux;
#endif
#ifdef CAST_CREASE
{
  // aAux picks what drives each channel of the crease map here: x chin over raised brow, y sneer over frown, z side, w overall
  float up = mix(uCreaseA.y, uCreaseA.x, aAux.z), dn = mix(uCreaseA.w, uCreaseA.z, aAux.z), sm = mix(uCreaseB.y, uCreaseB.x, aAux.z);
  vDrive = vec3(mix(up, uCreaseB.w, aAux.x), mix(dn, uCreaseB.z, aAux.y), sm) * aAux.w;
}
#endif
#ifdef USE_SKINNING
  vTan = vec4(normalize(mat3(modelViewMatrix) * mat3(skinMatrix) * aTan.xyz + 1e-6), aTan.w);
#else
  vTan = vec4(normalize(mat3(modelViewMatrix) * aTan.xyz + 1e-6), aTan.w);
#endif
`;
const VERT_POS = /* glsl */`
#ifdef CAST_GROOM
if (aSurf.z > 0.0) {
  // loose ends trail the head and stir in the air
  float sw = aSurf.z * aSurf.z; float ph = aSurf.w * 40.0 + dot(position, vec3(23.0, 17.0, 29.0));
  vec3 air = vec3(sin(uTime * 2.3 + ph), sin(uTime * 1.7 + ph * 1.3) * 0.5, cos(uTime * 2.9 + ph * 0.7));
  transformed += (uSway.xyz + air * uSway.w) * sw;
}
#endif
#ifdef CAST_FUR
  vShell = (float(gl_InstanceID) + 1.0) / uFur.y;
  float fl = aSurf.z * uFur.x;
  transformed += normal * fl * vShell + vec3(0.0, -0.5, -0.3) * fl * vShell * vShell * uFur.w;
#endif
if (uFxA.z > 0.0) { float w = sin(position.y * 18.0 / uBody.x - uTime * 9.0) * 0.5 + 0.5; transformed += normal * uFxA.z * uFxA.z * 0.012 * uBody.x * w; }
if (uFxD.y > 0.0) transformed += normal * uFxD.y * 0.02 * uBody.x * sin(dot(position, vec3(31.0, 23.0, 17.0)) / uBody.x + uTime * 5.0);
`;

const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2D uSurfMap; uniform sampler2D uMaskMap; uniform sampler2D uClass; uniform sampler2DArray uDetail;
uniform vec4 uFxA, uFxB, uFxC, uFxD, uBody; uniform vec3 uGlow, uMorph, uSkin, uRim, uFill, uTint; uniform float uSss, uTime, uExposure, uHasMask, uNrm;
flat varying vec3 vDye; uniform vec4 uDye[NDYE];
varying vec4 vSurf; varying vec2 vCUv; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN; varying vec4 vTan; flat varying float vCls;
#ifdef CAST_FUR
uniform vec4 uFur; varying float vShell;
#endif
#ifdef CAST_GROOM
uniform sampler2D uStrands; uniform vec4 uGroom; uniform vec4 uGroomDye; varying vec4 vAux;
#endif
#ifdef CAST_CREASE
uniform sampler2D uCreaseMap; uniform vec4 uCreaseK; uniform vec3 uCreaseR; varying vec3 vDrive;
float cCr(vec2 q) { return dot(texture2D(uCreaseMap, q).rgb - 0.502, vDrive) * 2.0; }
#endif
float cWrap, cSheen, cSss, cAniso, cFuzz, cTrans, cCls, cSpec; vec3 cScatter, cStrand, cRaw; float cShadow;
float cIsSkin = 0.0, cShift = 0.0, cHair = 0.0, cOcc = 1.0, cCav = 1.0; vec3 cSoftN;
// Recolouring: mode 0 scales each channel (skin), mode 1 keeps only the baked shading (cloth, hair).
vec3 cDye(vec3 c, float i, float w) {
  if (w <= 0.002 || i < 0.5) return vec3(0.0);
  vec4 d = uDye[int(i + 0.5)];
  if (d.a > 1.5) return c * w;
  return (d.a < 0.5 ? c * d.rgb : d.rgb * dot(c, vec3(0.2126, 0.7152, 0.0722))) * w;
}
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 cTri(vec3 p, vec3 n, float s) { // cheap two-tap blend of the grime layer
  vec3 a = abs(n); vec2 uv = a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; vec2 uv2 = a.x > a.z ? p.xy : p.zy;
  return mix(texture(uDetail, vec3(uv * s, 9.0)).rgb, texture(uDetail, vec3(uv2 * s + 0.37, 9.0)).rgb, 0.35);
}
`;

const FRAG_LIGHT = /* glsl */`
float cGGX(float a, float nh, float nl, float nv) { return V_GGX_SmithCorrelated(a, nl, nv) * D_GGX(a, nh); }
void RE_Direct_Cast(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction);
  vec3 lc = directLight.color;
  float lam = saturate(nl);
  vec3 irr = lam * lc;
  if (cIsSkin > 0.5) {
    // Skin: each channel scatters its own distance. Red sees a softer normal and reaches furthest past the
    // terminator, which leaves a narrow warm band there while the lit side keeps its form.
    float ns = dot(cSoftN, directLight.direction);
    vec3 sc = cScatter / max(max(cScatter.r, cScatter.g), max(cScatter.b, 1e-3));
    vec3 w = (vec3(0.06) + sc * 0.42) * cSss * cWrap * 4.5;
    vec3 n3 = vec3(mix(nl, ns, 0.75 * sc.r), mix(nl, ns, 0.75 * sc.g), mix(nl, ns, 0.75 * sc.b));
    vec3 dif = saturate((n3 + w) / (1.0 + w));
    dif = dif * (0.55 + 0.45 * dif) / (1.0 + w * 0.25);
    dif = mix(vec3(lam), dif, saturate(cSss));
    // light also creeps a little way into cast shadow
    vec3 bleed = max(cRaw - lc, 0.0) * sc * 0.10 * cSss * smoothstep(-0.1, 0.5, ns) * cOcc;
    reflectedLight.directDiffuse += (lc * dif + bleed) * BRDF_Lambert(material.diffuseColor);
    if (lam > 0.0) {
      // two lobes: a broad sheen and a tighter glint from the oily film on top
      vec3 H = normalize(directLight.direction + geometryViewDir);
      float nh = saturate(dot(geometryNormal, H)), nv = saturate(dot(geometryNormal, geometryViewDir)), vh = saturate(dot(geometryViewDir, H));
      float r = material.roughness, a1 = max(r * r * 0.62, 0.02), a2 = min(r * r * 1.35, 1.0);
      float D = mix(cGGX(a1, nh, lam, nv), cGGX(a2, nh, lam, nv), 0.8);
      reflectedLight.directSpecular += irr * F_Schlick(material.specularColor, material.specularF90, vh) * min(D, 60.0) * cCav;
    }
  } else if (cHair > 0.5) {
    // Hair: soft wrapped diffuse, a pale primary lobe and a broader tinted one, both shifted per strand.
    float ns = dot(cSoftN, directLight.direction);
    float dif = saturate((mix(nl, ns, 0.5) + cWrap) / (1.0 + cWrap)); dif *= dif * (1.6 - 0.6 * dif);
    reflectedLight.directDiffuse += lc * dif * BRDF_Lambert(material.diffuseColor);
    vec3 H = normalize(directLight.direction + geometryViewDir);
    vec3 T1 = normalize(cStrand + cSoftN * (0.10 + cShift)), T2 = normalize(cStrand + cSoftN * (-0.16 + cShift * 1.5));
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float r = material.roughness;
    float s1 = pow(sqrt(max(0.0, 1.0 - a1 * a1)), mix(220.0, 50.0, r)), s2 = pow(sqrt(max(0.0, 1.0 - a2 * a2)), mix(50.0, 12.0, r));
    float vis = smoothstep(-0.25, 0.35, ns) * cOcc;
    float fr = 0.6 + 0.8 * pow(1.0 - saturate(dot(directLight.direction, H)), 3.0);
    vec3 dc = material.diffuseColor; float mx = max(max(dc.r, dc.g), max(dc.b, 0.01));
    vec3 tint = mix(dc, dc / mx * sqrt(mx) * 0.35, 0.4);
    reflectedLight.directSpecular += lc * vis * cAniso * cSpec * (s1 * 0.035 * fr * mix(vec3(1.0), dc / mx, 0.3) + s2 * tint * 0.4 * (0.75 + 0.5 * fract(cShift * 37.0)));
    // back light glows through the outer strands
    float bk = pow(saturate(dot(geometryViewDir, -directLight.direction)), 4.0);
    reflectedLight.directDiffuse += lc * bk * cTrans * tint * 0.2;
  } else {
    // wrapped, tinted diffuse for scattering media
    vec3 w = vec3(cWrap) * (vec3(1.0) + cScatter * cSss * 1.6);
    vec3 wr = saturate((vec3(nl) + w) / (1.0 + w));
    wr = mix(wr * wr * (3.0 - 2.0 * wr), wr, 0.5);
    vec3 dif = mix(vec3(lam), wr / (1.0 + w * 0.35), step(0.001, cWrap));
    reflectedLight.directDiffuse += lc * dif * BRDF_Lambert(material.diffuseColor);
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
  }
  // light bleeding through thin parts (ears, cloth edges, fingers)
  if (cTrans > 0.0 && cHair < 0.5) {
    vec3 th = normalize(directLight.direction + geometryNormal * 0.4);
    float t = pow(saturate(dot(geometryViewDir, -th)), 3.0) * 0.8 + saturate(-nl) * 0.25;
    reflectedLight.directDiffuse += cRaw * mix(0.6, 1.0, cShadow) * t * cTrans * cScatter * material.diffuseColor * 0.35;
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
vec4 sm = texture2D(uSurfMap, vCUv), cMk = texture2D(uMaskMap, vCUv);
float cMask = cMk.r;
{ float wa = vDye.x > 0.5 ? cMk.g : 0.0, wb = vDye.y > 0.5 ? cMk.b : 0.0; vec3 c0 = diffuseColor.rgb;
  float ws = max(1.0, wa + wb); wa /= ws; wb /= ws;
  diffuseColor.rgb = c0 * (1.0 - wa - wb) + cDye(c0, vDye.x, wa) + cDye(c0, vDye.y, wb); }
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
#ifdef CAST_GROOM
vec3 gs = texture2D(uStrands, vCUv).rgb;
{
  // keep thin strands from dissolving in the smaller mips
  vec2 tx = vCUv * 1024.0; float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))));
  float cov = saturate(gs.r * (1.0 + lod * 0.28)) * uGroom.w;
  #ifdef CAST_FRINGE
  if (cov < 0.04 || cov >= uGroom.z) discard;
  diffuseColor.a = saturate(cov / uGroom.z) * 0.85;
  #else
  if (cov < uGroom.z) discard;
  #endif
}
#endif
#if defined(CAST_LOW) || defined(CAST_GROOM)
  vec4 dt = vec4(0.5, 0.5, 0.5, 0.5);
#else
  vec4 dt = texture(uDetail, vec3(duv, cA.x));
#endif
cWrap = cB.x; cSheen = cB.y; float cMetal = cB.z; cSpec = cB.w; cSss = cC.x * uSss; cAniso = cC.y; cFuzz = cC.z;
bool isSkin = ci == 0 || ci == 23 || ci == 9 || ci == 30;
cTrans = isSkin ? vSurf.z : (ci == 11 || ci == 17 || ci == 25 ? 0.5 : (ci == 1 || ci == 3 ? 0.12 : 0.0));
cTrans *= uSss;
cScatter = isSkin || ci == 28 || ci == 29 ? uSkin : (ci == 7 || ci == 6 || ci == 24 ? vec3(1.0, 0.6, 0.4) : vec3(0.9, 0.8, 0.7));
#ifndef CAST_LOW
if (ci == 0 || ci == 23) cIsSkin = 1.0;
#endif
vec3 alb = diffuseColor.rgb * uTint;
alb *= 1.0 + (dt.b - 0.5) * 2.0 * cA.w;
float rgh = sm.b;
float cH = dt.a;
if (ci == 21) { // brocade: woven motif catches light; mask channel carries metallic thread
  alb = mix(alb, alb * 1.35 + 0.02, cH * 0.8); rgh = mix(rgh, rgh * 0.6, cH); cMetal = cMask * cH; cSheen *= 1.0 - cH * 0.5;
} else if (ci == 5 || ci == 16) { float pol = ci == 5 ? 1.0 - vSurf.z : 1.0; rgh += (cH - 0.2) * 0.12 * pol; cA.z *= pol; if (ci == 5) cMetal = 1.0 - cMask * 0.8; }
else if (ci == 6 || ci == 7 || ci == 13 || ci == 20 || ci == 24) { }
else if (isSkin) { alb = mix(alb, alb * vec3(1.12, 0.72, 0.68), uFxD.z * cMask); }
else if (ci < 27) { cMetal = max(cMetal, cMask); }
if (ci == 14) rgh = mix(0.85, rgh, cH);
rgh = clamp(rgh + (dt.b - 0.5) * 0.25 * (1.0 - cSss * 0.5), 0.06, 1.0);
float cAo = vSurf.y;
#if !defined(CAST_LOW) && !defined(CAST_GROOM)
if (ci == 0) {
  // pores break up the highlight; broader patches vary how oily the skin is
  vec4 dt2 = texture(uDetail, vec3(duv * 0.23 + 0.31, 0.0));
  rgh = clamp(rgh + (0.55 - dt.a) * 0.22 + (dt2.b - 0.5) * 0.22, 0.2, 0.95);
  cCav = mix(0.55, 1.0, smoothstep(0.2, 0.7, dt.a));
  alb *= 1.0 + (dt2.b - 0.5) * vec3(0.02, -0.05, -0.05);
  cA.z *= smoothstep(0.75, 0.4, rgh) * 0.6 + 0.5;
}
#endif
#ifdef CAST_GROOM
{
  // vAux: colour and gloss. vDuv runs across and along the card.
  vec3 base = vAux.rgb * vAux.rgb;
  if (uGroomDye.w > 0.0 && vAux.a > 0.02) base = uGroomDye.rgb * dot(base, vec3(0.2126, 0.7152, 0.0722)) * uGroomDye.w;
  float tone = gs.g - 0.5, dep = gs.b;
  alb = base * (1.0 + tone * uGroom.y) * mix(0.68, 1.12, dep) * uTint;
  alb *= mix(vec3(1.0), vec3(1.08, 1.0, 0.92), saturate(tone * 2.0));
  rgh = mix(0.75, 0.25, vAux.a);
  cHair = vAux.a > 0.02 ? 1.0 : 0.0; cAniso = uGroom.x * vAux.a; cSpec = 1.0;
  cShift = tone * 0.25 + (vSurf.w - 0.5) * 0.08;
  cOcc = mix(0.5, 1.0, dep) * mix(0.3, 1.0, cAo);
  cTrans = cHair * smoothstep(0.3, 1.0, vDuv.y) * cAo;
  if (cHair < 0.5) { cAniso = 0.0; cSpec = 0.2; cSss = 0.0; cWrap = 0.5; rgh = 0.7; }
}
#endif
#ifdef CAST_CREASE
vec2 cCrG = vec2(0.0);
if (ci == 0 && dot(vDrive, vec3(1.0)) > 0.01) {
  // creases deepen with expression
  vec2 q = (vCUv - uCreaseR.xy) * uCreaseR.z;
  if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
    float e = 2.5 / 512.0, cCrease = cCr(q);
    cCrG = vec2(cCr(q + vec2(e, 0.0)) - cCrease, cCr(q + vec2(0.0, e)) - cCrease) * uCreaseK.y;
    alb *= 1.0 + clamp(cCrease, -1.0, 0.5) * vec3(0.07, 0.11, 0.11) * uCreaseK.w;
  }
}
#endif
#if !defined(CAST_FUR) && !defined(CAST_LOW)
if (ci == 7 && uBody.z > 0.0) alb *= 1.0 - 0.15 * vSurf.z * uBody.z;
#endif
`;

const FRAG_FX = /* glsl */`
#ifdef CAST_GROOM
vec3 cEmis = vec3(0.0);
#else
vec3 cEmis = alb * vSurf.w * 4.0;
#endif
float hN = vRest.y / uBody.x;
if (vSurf.z > 0.0 && (ci == 1 || ci == 2 || ci == 3 || ci == 21 || ci == 8)) {
  // sequins and glitter: tiny facets that flash as the view moves
  vec3 q = vRest * 260.0; vec3 ce = floor(q); float hh = cHash(ce); vec3 vv = normalize(vViewPosition);
  float tw = pow(max(0.0, sin(hh * 400.0 + dot(vv, vec3(9.0, 7.0, 5.0)) * 3.0 + uTime * (1.0 + hh * 2.0))), 10.0);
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
    float drip = smoothstep(0.72, 0.9, texture(uDetail, vec3(vRest.x * 3.0 + vRest.z * 2.0, vRest.y * 0.6 + uTime * 0.15, 9.0)).r); rgh -= drip * 0.1 * k; }
  if (uFxB.y > 0.0) { float m = uFxB.y * 1.25 - hN * 0.9 + (g.r - 0.5) * 1.3 + g.b * 0.35; m = smoothstep(0.35, 0.5, m) ;
    alb = mix(alb, vec3(0.16, 0.095, 0.045) * (0.6 + 0.8 * g2.r), m); rgh = mix(rgh, 0.35 + 0.4 * g.g, m); cMetal *= 1.0 - m; cSheen *= 1.0 - m; cSss *= 1.0 - m; }
  if (uFxB.z > 0.0) { float m = smoothstep(0.2, 0.7, uFxB.z * 1.1 + (g.r - 0.5) * 0.9 - 0.1); alb = mix(alb, vec3(0.025, 0.022, 0.02) + alb * 0.06, m * 0.92); rgh = mix(rgh, 0.95, m); cMetal *= 1.0 - m * 0.8; cSss *= 1.0 - m; }
  if (uFxB.w > 0.0) { float m = smoothstep(0.25, 0.65, uFxB.w * 0.95 + (g.r - 0.5) * 0.8 + (up - 0.5) * 0.5 + (g2.g - 0.5) * 0.4); alb = mix(alb, vec3(0.86, 0.84, 0.8), m * 0.93); rgh = mix(rgh, 1.0, m); cMetal *= 1.0 - m; cSheen = mix(cSheen, 0.5, m); }
  if (uFxC.z > 0.0) { float m = smoothstep(0.3, 0.6, uFxC.z * 0.9 + (g.r - 0.5) * 0.9 + (up - 0.5) * 0.4 + g2.b * 0.3);
    alb = mix(alb, mix(vec3(0.55, 0.72, 0.9), vec3(0.9, 0.96, 1.0), g2.r), m * 0.85); rgh = mix(rgh, 0.25 + g2.g * 0.4, m); cSpec = mix(cSpec, 1.4, m); cEmis += vec3(0.1, 0.2, 0.35) * m * g2.b; }
  if (uFxC.w > 0.0) { float l = dot(alb, vec3(0.3, 0.6, 0.1)); alb = mix(alb, vec3(1.0, 0.72, 0.28) * (0.55 + l * 0.9), uFxC.w); cMetal = mix(cMetal, 1.0, uFxC.w); rgh = mix(rgh, 0.28, uFxC.w); cSss *= 1.0 - uFxC.w; cWrap *= 1.0 - uFxC.w; cAniso *= 1.0 - uFxC.w; }
  if (uFxA.w > 0.0) { float n = g.r * 0.75 + g2.r * 0.25 + (1.0 - hN) * 0.25; float th = uFxA.w * 1.35 - 0.05; if (n < th) discard; cEmis += uGlow * smoothstep(0.09, 0.0, n - th) * 5.0; }
  if (uFxD.y > 0.0) { vec3 q = vRest * 26.0 / uBody.x; vec3 ce = floor(q); float hh = cHash(ce); vec3 f = fract(q) - 0.5; float r = length(f);
    float th = uFxD.y * 1.5 - 0.25 + (hN - 0.5) * 0.3; if (hh < th) discard;
    float e = smoothstep(0.35, 0.0, hh - th); vec3 irid = 0.5 + 0.5 * cos(6.283 * (hh * 3.0 + r * 1.5 + vec3(0.0, 0.33, 0.67)));
    alb = mix(alb, irid, e * 0.7); cEmis += irid * e * (0.6 + smoothstep(0.25, 0.45, r) * 1.5); rgh = mix(rgh, 0.1, e); }
  if (uFxA.y > 0.0) { vec3 q = vRest * 90.0 / max(uBody.x, 0.8); vec3 ce = floor(q); float hh = cHash(ce); float tw = pow(max(0.0, sin(uTime * 5.0 + hh * 90.0)), 12.0) * step(0.72, hh);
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
  vec3 n0 = normal; cSoftN = n0;
  normal = normalize(T * nxy.x + B * nxy.y + n0 * sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
  // frame of the detail coordinates from derivatives
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(vDuv), duy = dFdy(vDuv);
  vec3 px = cross(dpy, n0), py = cross(n0, dpx);
  vec3 Td = px * dux.x + py * duy.x, Bd = px * dux.y + py * duy.y;
  float inv = inversesqrt(max(max(dot(Td, Td), dot(Bd, Bd)), 1e-20)); Td *= inv; Bd *= inv;
  cStrand = dot(Bd, Bd) > 1e-8 ? normalize(Bd) : B;
  #ifdef CAST_CREASE
  normal = normalize(normal - (T * clamp(cCrG.x, -0.6, 0.6) + B * clamp(cCrG.y, -0.6, 0.6)));
  #endif
  if (cIsSkin > 0.5) cSoftN = normalize(mix(n0, normal, 0.35));
  #ifdef CAST_GROOM
  cStrand = normalize(B - n0 * dot(B, n0) + 1e-5);
  normal = normalize(n0 + T * ((vDuv.x - 0.5) * 0.3 + (gs.g - 0.5) * 0.2));
  #elif !defined(CAST_LOW)
  vec2 dxy2 = (dt.xy * 2.0 - 1.0) * cA.z;
  normal = normalize(normal + (Td * dxy2.x + Bd * dxy2.y) * 0.9);
  #endif
}
`;

const FRAG_MAT = /* glsl */`
material.specularColor = mix(vec3(0.04) * cSpec * (isSkin ? 0.75 : 1.0), diffuseColor.rgb, metalnessFactor);
if (cHair > 0.5) material.specularColor = vec3(0.03) * cAniso;
material.specularF90 = mix(clamp(cSpec, 0.0, 1.0) * (cSheen > 0.3 && !isSkin ? 0.4 : 1.0), 1.0, metalnessFactor);
`;

const FRAG_AO = /* glsl */`
{
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  vec3 aoc = mix(vec3(cAo), pow(vec3(cAo), vec3(1.0) - cScatter * 0.45), cSss);   // warm, lifted occlusion in skin
  reflectedLight.indirectDiffuse *= aoc;
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * cSheen * pow(1.0 - nv, 3.0) * 1.5;
  reflectedLight.directDiffuse *= mix(1.0, cAo, cHair > 0.5 ? 0.8 : 0.45);
  reflectedLight.directSpecular *= mix(1.0, cAo, 0.6);
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, cAo, material.roughness);
  #ifndef CAST_HOST
  float rim = pow(1.0 - nv, 3.5) * (0.35 + 0.65 * saturate(dot(geometryNormal, normalize(vec3(0.3, 0.8, -0.2))) * 0.5 + 0.6));
  reflectedLight.indirectDiffuse += uRim * rim * (0.25 + material.diffuseColor) * cAo * (1.0 + cFuzz * 0.5) * (cIsSkin > 0.5 ? 0.6 : 1.0);
  reflectedLight.indirectDiffuse += uFill * material.diffuseColor * (0.4 + 0.6 * nv) * cAo;
  #endif
  if (ci == 9) { reflectedLight.directDiffuse *= 0.6; reflectedLight.directSpecular *= 0.5; }
  if (cIsSkin > 0.5) reflectedLight.indirectSpecular *= 0.8 * cCav;
  if (ci == 28 || ci == 30) {
    // inside the mouth: lips and cheeks keep most light out
    float cav = cAo * cAo; reflectedLight.directDiffuse *= mix(0.4, 1.0, cav); reflectedLight.directSpecular *= cav * 0.6; reflectedLight.indirectDiffuse *= mix(0.7, 1.6, cAo); reflectedLight.indirectSpecular *= cav * 0.6;
  }
  if (ci == 29) { reflectedLight.directSpecular *= 1.5; reflectedLight.indirectSpecular *= 1.2; }
}
totalEmissiveRadiance += cEmis;
`;
// Runs after every light, including the host renderer's rim and fill.
const FRAG_POST = /* glsl */`
if (uFxC.x > 0.0) totalEmissiveRadiance += vec3(1.0, 0.92, 0.85) * uFxC.x * (0.55 + pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0));
#ifdef CAST_FX
{
  float nv = saturate(dot(normal, normalize(vViewPosition))); float fr = pow(1.0 - nv, 2.0);
  totalEmissiveRadiance += uGlow * uFxA.x * (0.25 + fr * 1.6 + 0.25 * alb);
  if (uFxA.z > 0.0) {
    float m = uFxA.z; vec3 g = cTri(vRest + vec3(0.0, -uTime * 0.4, 0.0), vRestN, 3.0 / uBody.x);
    float band = 0.5 + 0.5 * sin(hN * 40.0 - uTime * 14.0 + g.r * 8.0);
    vec3 col = mix(uMorph, vec3(1.0, 0.95, 0.85), band * 0.6) + 0.25 * cos(6.283 * (g.r + hN + vec3(0.0, 0.33, 0.67)));
    float cover = smoothstep(0.0, 1.0, m * 1.6 - 0.6 + g.r * 0.6 + fr * 0.5);
    reflectedLight.directDiffuse *= 1.0 - cover * 0.8; reflectedLight.indirectDiffuse *= 1.0 - cover * 0.8;
    totalEmissiveRadiance += col * (cover * (0.8 + 1.6 * m) + fr * m * 2.0 + band * m * 0.3);
  }
  if (uFxC.y > 0.0) { float k = uFxC.y; reflectedLight.directDiffuse *= 1.0 - k * 0.8; reflectedLight.indirectDiffuse *= 1.0 - k * 0.7; reflectedLight.directSpecular *= 1.0 - k;
    totalEmissiveRadiance += vec3(0.35, 0.6, 1.0) * k * (0.12 + fr * 1.4) * (0.6 + 0.8 * dot(alb, vec3(0.33))); diffuseColor.a = mix(1.0, 0.25 + fr * 0.6, k); }
  if (uFxD.x > 0.0) { float k = 1.0 - uFxD.x * 0.97; reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k; totalEmissiveRadiance *= k; }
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
  let s = src.replace(/getDirectionalLightInfo\(\s*directionalLight,\s*directLight\s*\);/, m => m + ' cRaw = directLight.color; cShadow = 1.0;');
  s = s.replace(/getPointLightInfo\(\s*pointLight,\s*geometryPosition,\s*directLight\s*\);/, m => m + ' cRaw = directLight.color; cShadow = 1.0;');
  s = s.replace(/getSpotLightInfo\(\s*spotLight,\s*geometryPosition,\s*directLight\s*\);/, m => m + ' cRaw = directLight.color; cShadow = 1.0;');
  return s.replace(/RE_Direct\(/g, 'cShadow = saturate(dot(directLight.color, vec3(0.333)) / max(dot(cRaw, vec3(0.333)), 1e-4)); RE_Direct(');
}

let flat = null;
const flatSurf = () => flat || (flat = Object.assign(new THREE.DataTexture(new Uint8Array([128, 128, 160, 0]), 1, 1), { needsUpdate: true }));

export const NDYE = 16;
const NO_DYE = new Float32Array(NDYE * 4).fill(2);
const _t = new THREE.Color(), _r = new THREE.Color();
// table: [[slot, ref, mode], ...] (index 0 unused); want: { slot: colour }
export function dyeTable(table, want) {
  const out = new Float32Array(NDYE * 4);
  for (let i = 0; i < NDYE; i++) {
    const e = table?.[i], to = e && want?.[e[0]];
    if (!to) { out[i * 4 + 3] = 2; continue; }
    _t.set(to); _r.set(e[1]);
    if (e[2] === 0) out.set([_t.r / Math.max(_r.r, 0.004), _t.g / Math.max(_r.g, 0.004), _t.b / Math.max(_r.b, 0.004), 0], i * 4);
    else { const l = 1 / Math.max(_r.r * 0.2126 + _r.g * 0.7152 + _r.b * 0.0722, 0.004); out.set([_t.r * l, _t.g * l, _t.b * l, 1], i * 4); }
  }
  return out;
}

// o: { map, surf, mask, fx (bool), low, fur: [len, shells, density, droop], side, U }
export function castMaterial(o) {
  const m = new THREE.MeshStandardMaterial({ map: o.map || null, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  m.name = 'folk';
  const U = { ...LIGHT, ...o.U, uSurfMap: { value: o.surf || flatSurf() }, uClass: { value: classTexture() }, uDetail: { value: detail() }, uHasMask: { value: o.mask ? 1 : 0 }, uMaskMap: { value: o.mask || flatSurf() }, uNrm: { value: o.nrm ?? 1 }, uDye: { value: o.dye || NO_DYE } };
  if (o.fur) U.uFur = { value: new THREE.Vector4(...o.fur) };
  if (o.groom) { const g = o.groom; U.uGroomDye = { value: groomDye(g) }; U.uStrands = { value: g.map }; U.uGroom = { value: new THREE.Vector4(g.shine ?? 1, g.tone ?? 0.7, g.cut ?? 0.5, g.cover ?? 1) }; }
  if (o.crease) { U.uCreaseMap = { value: o.crease.map }; U.uCreaseK = { value: new THREE.Vector4(...o.crease.k) }; U.uCreaseR = { value: new THREE.Vector3(...(Array.isArray(o.crease.rect) ? o.crease.rect : [0, 0, 1])) }; }
  if (o.fringe) { m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; m.userData.clear = true; }
  m.defines = { ...(m.defines || {}) };
  if (o.fx) m.defines.CAST_FX = ''; if (o.low) m.defines.CAST_LOW = ''; if (o.fur) m.defines.CAST_FUR = ''; if (o.card) m.defines.CAST_CARD = ''; m.defines.NDYE = NDYE;
  if (o.groom) m.defines.CAST_GROOM = ''; if (o.fringe) m.defines.CAST_FRINGE = ''; if (o.crease) m.defines.CAST_CREASE = '';
  m.userData.cast = U; m.userData.kind = 'character'; m.userData.character = true; m.userData.castPost = FRAG_POST; m.userData.castPre = 's2Occ = mix(1.0, cAo, 0.6); if (cIsSkin > 0.5) s2RimK *= 0.6; if (ci == 28 || ci == 30) { s2RimK = 0.0; s2FillK *= cAo * cAo; } if (cHair > 0.5) { s2Occ = mix(1.0, cAo, 0.85); s2RimK *= 0.4; } else if (ci == 27) s2RimK *= 0.2;';
  const key = `folk2|${o.fx ? 1 : 0}${o.low ? 1 : 0}${o.fur ? 1 : 0}${o.card ? 1 : 0}${o.groom ? 1 : 0}${o.fringe ? 1 : 0}${o.crease ? 1 : 0}`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_POS)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_MAIN);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_LIGHT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_SURF + FRAG_FUR + FRAG_FX)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMetal;')
      // cards carry authored volume normals on both sides, also for the host renderer's shadows and rim
      .replace('#include <normal_fragment_begin>', o.card || o.groom ? THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/, '') : '#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + FRAG_MAT)
      .replace('#include <lights_fragment_begin>', 'cRaw = vec3(0.0); cShadow = 1.0;\n' + patchLights(THREE.ShaderChunk.lights_fragment_begin))
      .replace('#include <aomap_fragment>', FRAG_AO + (m.userData.hosted ? '#include <aomap_fragment>\n' : FRAG_POST));
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key + (m.userData.hosted ? 'h' : '');
  return m;
}

// Groomed hair baked in a reference colour takes the figure's hair dye.
function groomDye(g) {
  if (!g.ref || !g.to) return new THREE.Vector4(0, 0, 0, 0);
  _t.set(g.to); _r.set(g.ref);
  return new THREE.Vector4(_t.r, _t.g, _t.b, 1 / Math.max(_r.r * 0.2126 + _r.g * 0.7152 + _r.b * 0.0722, 0.004));
}

// Shadow caster for groomed hair, cut to the same strands.
let gDepth = null;
export function groomDepth(map) {
  if (gDepth) return gDepth;
  gDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  gDepth.onBeforeCompile = sh => {
    sh.uniforms.uStrands = { value: map };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uStrands; varying vec2 vGUv;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(uStrands, vGUv).r < 0.6) discard;');
  };
  gDepth.customProgramCacheKey = () => 'folkgroomdepth';
  return gDepth;
}
