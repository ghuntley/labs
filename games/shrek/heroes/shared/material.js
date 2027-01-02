// Character shading: one physically based material whose response is chosen per vertex by surface class.
import * as THREE from '../../vendor/three.module.min.js';

export const LAYERS = ['skin', 'cloth', 'linen', 'velvet', 'leather', 'croc', 'metal', 'hammered', 'hair', 'fur', 'scale', 'wood', 'pores', 'membrane', 'mail', 'brocade',
  'straw', 'cookie', 'rope', 'horn', 'knit', 'plaid', 'lace', 'mud', 'feather', 'stone', 'grime', 'hide'];
const Ly = Object.fromEntries(LAYERS.map((n, i) => [n, i]));

// name: [layer, tiles per metre, bump, albedo breakup, roughness, metalness, scatter, sheen, mode]
// mode: 0 plain, 1 skin, 2 hair, 3 cloth, 4 metal, 5 pattern (second colour), 6 scales, 7 glow, 8 wet, 9 membrane
// 10 dragon hide (vS.x softens the tiled relief), 11 the same for a face (vS.x fades relief and sheen), 12 wing membrane (vS.x thinness)
export const CLASSES = {
  skin: ['skin', 14, 0.25, 0.04, 0.5, 0, 1, 0.1, 1],
  cloth: ['cloth', 10, 0.5, 0.12, 0.88, 0, 0, 0.4, 3],
  linen: ['linen', 9, 0.6, 0.14, 0.92, 0, 0, 0.3, 3],
  velvet: ['velvet', 5, 0.4, 0.14, 0.8, 0, 0, 1.3, 3],
  leather: ['leather', 6, 0.7, 0.18, 0.55, 0, 0, 0.1, 0],
  croc: ['croc', 7, 1.0, 0.45, 0.55, 0, 0, 0.05, 0],
  metal: ['metal', 3, 0.6, 0.2, 0.36, 1, 0, 0, 4],
  gold: ['hammered', 8, 0.35, 0.12, 0.28, 1, 0, 0, 4],
  hair: ['hair', 7, 0.9, 0.4, 0.42, 0, 0.2, 0.3, 2],
  fur: ['fur', 7, 1.0, 0.3, 0.85, 0, 0.25, 0.9, 2],
  scale: ['scale', 3, 1.1, 0.4, 0.42, 0, 0.35, 0.2, 6],
  wood: ['wood', 4, 0.6, 0.3, 0.6, 0, 0, 0, 0],
  mouth: ['pores', 20, 0.3, 0.1, 0.3, 0, 0.6, 0, 8],
  teeth: ['pores', 30, 0.1, 0.04, 0.25, 0, 0.4, 0, 8],
  gloss: ['pores', 10, 0.05, 0.03, 0.18, 0, 0.2, 0, 8],
  membrane: ['membrane', 1.5, 0.7, 0.3, 0.55, 0, 1, 0.1, 9],
  mail: ['mail', 9, 1.4, 0.8, 0.42, 1, 0, 0, 4],
  brocade: ['brocade', 7, 0.8, 0.1, 0.7, 0, 0, 0.8, 5],
  silk: ['velvet', 6, 0.25, 0.06, 0.4, 0, 0.1, 1.0, 3],
  straw: ['straw', 6, 1.1, 0.4, 0.8, 0, 0.1, 0.2, 0],
  cookie: ['cookie', 14, 1.0, 0.3, 0.85, 0, 0.3, 0.1, 0],
  rope: ['rope', 12, 1.2, 0.4, 0.9, 0, 0, 0.2, 0],
  glow: ['pores', 6, 0.1, 0.05, 0.4, 0, 0, 0, 7],
  horn: ['horn', 8, 0.6, 0.25, 0.42, 0, 0.25, 0, 0],
  plain: ['pores', 8, 0.15, 0.05, 0.6, 0, 0, 0.1, 0],
  knit: ['knit', 8, 1.2, 0.3, 0.95, 0, 0, 0.6, 3],
  plaid: ['plaid', 5, 0.6, 0.1, 0.9, 0, 0, 0.4, 5],
  lace: ['lace', 8, 0.8, 0.3, 0.7, 0, 0.3, 0.5, 3],
  mud: ['mud', 4, 1.0, 0.3, 0.3, 0, 0, 0, 8],
  feather: ['feather', 10, 0.9, 0.3, 0.6, 0, 0.2, 0.6, 2],
  satin: ['hair', 10, 0.5, 0.25, 0.3, 0, 0.1, 0.3, 2],
  stone: ['stone', 4, 1.0, 0.35, 0.85, 0, 0, 0, 0],
};
export const CLASS_NAMES = Object.keys(CLASSES);
const NC = 32;

function classTable(over = {}) {
  const a = [], b = [], c = [];
  for (let i = 0; i < NC; i++) {
    const n = CLASS_NAMES[i] || 'plain', [l, s, bump, alb, r, m, sss, sheen, mode] = [...CLASSES[n]];
    const o = { layer: l, scale: s, bump, alb, rough: r, metal: m, sss, sheen, mode, ...(over[n] || {}) };
    a.push(new THREE.Vector4(Ly[o.layer], o.scale, o.bump, o.alb)); b.push(new THREE.Vector4(o.rough, o.metal, o.sss, o.sheen)); c.push(new THREE.Vector4(o.mode, o.rv ?? 0.15, o.glow ?? 2.5, o.fill ?? (n === 'teeth' ? 0.6 : 0)));
  }
  return { a, b, c };
}

let detail = null, detailReady = null;
function blankDetail() {
  const d = new Uint8Array(4 * LAYERS.length).map((_, i) => [128, 128, 128, 255][i % 4]);
  const t = new THREE.DataArrayTexture(d, 1, 1, LAYERS.length); t.needsUpdate = true; return t;
}
const shared = { uDetail: { value: blankDetail() }, uTime: { value: 0 } };
export const sharedUniforms = shared;

// Loads the shared detail layers. Safe to call often.
export function loadDetail(R) {
  if (detailReady) return detailReady;
  if (typeof document === 'undefined' || !R?.assets || (R.q?.level ?? 3) === 0) return (detailReady = Promise.resolve());
  detailReady = (async () => {
    const buf = await R.assets.bytes('assets/heroes/detail.webp');
    const bmp = await createImageBitmap(new Blob([buf], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const n = bmp.width, cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, bmp.height) : Object.assign(document.createElement('canvas'), { width: n, height: bmp.height });
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0);
    const px = cx.getImageData(0, 0, n, bmp.height).data;
    detail = new THREE.DataArrayTexture(new Uint8Array(px.buffer), n, n, Math.floor(bmp.height / n));
    detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.magFilter = THREE.LinearFilter; detail.minFilter = THREE.LinearMipmapLinearFilter;
    detail.generateMipmaps = true; detail.anisotropy = 4; detail.needsUpdate = true;
    shared.uDetail.value = detail;
  })().catch(e => console.warn('cast detail', e));
  return detailReady;
}

const VERT_PARS = /* glsl */`
attribute vec4 cCol; attribute vec4 cSurf;
varying vec4 vC; varying vec4 vS; varying vec3 vBind; varying vec3 vBindN; varying vec2 vCUv;
flat varying float vClass;
#if defined(C_ATLAS) || defined(C_CARDS)
attribute vec2 uv1; varying vec2 vUv1;
#endif
uniform vec4 uTint[8];
#ifdef C_SHELL
uniform vec4 uShell; varying float vFur;
#endif
`;
const VERT_MAIN = /* glsl */`
vC = vec4(pow(cCol.rgb, vec3(2.2)), cCol.a);
int slot = int(cSurf.w + 0.5);
if (slot > 0 && slot < 8) { vec4 t = uTint[slot]; vC.rgb = mix(vC.rgb, vC.rgb * t.rgb, t.a); }
vClass = mod(cSurf.x, 64.0);
vS = vec4(cSurf.y / 255.0, cSurf.z / 255.0, step(63.5, mod(cSurf.x, 128.0)), step(127.5, cSurf.x));
vBind = position; vBindN = normal; vCUv = uv;
#if defined(C_ATLAS) || defined(C_CARDS)
vUv1 = uv1;
#endif
`;

// Fur shells: each layer is pushed out along the normal by the fur length stored per vertex, and combed down and back.
const SHELL_VERT = /* glsl */`
vFur = cSurf.y / 255.0;
transformed += objectNormal * uShell.x * uShell.y * vFur;
`;
const SHELL_BEND = /* glsl */`
transformed += vec3(0.0, -0.45, -0.35) * uShell.x * uShell.x * uShell.y * vFur;
`;
const SHELL_FRAG = /* glsl */`
if (vFur < 0.04) discard;
{
  vec3 fp = vBind * uShell.z; vec3 fi = floor(fp), ff = fract(fp) - 0.5;
  float r1 = cHash(fi), r2 = cHash(fi + 7.1), r3 = cHash(fi + 3.7);
  float len = 0.4 + 0.6 * r1;
  vec3 off = (vec3(r2, r3, r1) - 0.5) * 0.35;
  float rad = 0.8 * (1.0 - uShell.x / len) + 0.1;
  float cov = saturate((rad - length(ff - off)) * 4.0) * step(uShell.x, len) * smoothstep(0.04, 0.4, vFur);
  // far away the strands merge into an even veil
  float px = length(fwidth(fp));
  cov = mix(cov, (1.0 - uShell.x) * 0.7 * vFur, smoothstep(0.5, 1.5, px));
  if (cov < 0.05) discard;
  diffuseColor.a = cov * (1.0 - 0.5 * uShell.x);
  cShellTone = mix(0.9, 1.06, uShell.x) * (0.95 + 0.1 * r2);
}
`;

export const NOISE = /* glsl */`
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash(i), cHash(i + vec3(1, 0, 0)), f.x), mix(cHash(i + vec3(0, 1, 0)), cHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cHash(i + vec3(0, 0, 1)), cHash(i + vec3(1, 0, 1)), f.x), mix(cHash(i + vec3(0, 1, 1)), cHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uDetail;
uniform vec4 uCA[${NC}]; uniform vec4 uCB[${NC}]; uniform vec4 uCC[${NC}];
uniform vec4 uFx1;   // mud soot wet flash
uniform vec4 uFx2;   // sparkle magic blush fade
uniform vec4 uFx3;   // shadow tears glow time
uniform vec3 uScatter; uniform vec3 uAccent; uniform vec3 uBlush; uniform vec4 uBody; // x: 1/height, y: rim, z: detail scale, w: seed
uniform float uTime; uniform float uGlow;
varying vec4 vC; varying vec4 vS; varying vec3 vBind; varying vec3 vBindN; varying vec2 vCUv;
flat varying float vClass;
#ifdef C_ATLAS
uniform sampler2D uAtlas; uniform sampler2D uAtlasN; varying vec2 vUv1;
#endif
#ifdef C_CARDS
uniform sampler2D uCards; varying vec2 vUv1;
#endif
#ifdef C_SHELL
uniform vec4 uShell; varying float vFur;
#endif
float cShellTone = 1.0;
float cTrans = 0.0, cFilm = 0.0;
float cSss, cThin, cSheen, cHair, cIrid, cSpec; vec3 cScatterCol; vec3 cTan; vec3 cGeoN;

${NOISE}
mat3 cFrame(vec3 p, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, n);
}
`;

// Replaces RE_Direct so every light, shadowed or not, gets scattering, sheen and hair response.
const DIRECT = /* glsl */`
void RE_Direct_Cast(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, L.direction), sat = saturate(nl);
  vec3 irr = sat * L.color;
  if (cSss > 0.0) {
    // wrapped, per-channel diffuse on a softened normal approximates light bleeding through skin
    float g = dot(normalize(mix(N, cGeoN, 0.6)), L.direction);
    vec3 w = vec3(0.5, 0.22, 0.14) * cSss * cScatterCol * 1.6 + 0.08 * cSss;
    vec3 d = saturate((vec3(g) + w) / (1.0 + w)); d = d * d * (3.0 - 2.0 * d) * 0.5 + d * 0.5;
    o.directDiffuse += d * L.color * BRDF_Lambert(m.diffuseColor) * (1.0 - 0.1 * cSss);
    if (cThin > 0.0) {
      vec3 H = normalize(L.direction + N * 0.4);
      float tr = pow(saturate(dot(V, -H)), 3.0) * 0.8 + saturate(-nl) * 0.35;
      o.directDiffuse += tr * cThin * L.color * m.diffuseColor * cScatterCol * 0.6;
    }
  } else o.directDiffuse += irr * BRDF_Lambert(m.diffuseColor);
  if (cHair > 0.0) {
    vec3 H = normalize(L.direction + V);
    vec3 T1 = normalize(cTan + N * 0.08), T2 = normalize(cTan - N * 0.12);
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float s1 = pow(sqrt(max(0.0, 1.0 - a1 * a1)), mix(160.0, 20.0, m.roughness)), s2 = pow(sqrt(max(0.0, 1.0 - a2 * a2)), 24.0);
    float vis = smoothstep(-0.1, 0.4, nl) * (1.0 - m.roughness);
    o.directSpecular += (s1 * 0.10 + s2 * m.diffuseColor * 0.5) * vis * L.color * cHair;
    o.directSpecular += irr * BRDF_GGX(L.direction, V, N, m) * (1.0 - cHair * 0.7);
  } else if (cIrid > 1.5) {
    // thin-film sheen on the tops of scales
    float vh = saturate(dot(V, normalize(L.direction + V)));
    vec3 film = 0.55 + 0.45 * cos(6.2832 * (vh * 0.9 + cFilm + vec3(0.0, 0.12, 0.3)));
    o.directSpecular += irr * BRDF_GGX(L.direction, V, N, m) * cSpec * mix(vec3(1.0), film * vec3(1.5, 0.9, 1.4), 0.6 * (cIrid - 2.0));
  } else o.directSpecular += irr * BRDF_GGX(L.direction, V, N, m) * cSpec;
  if (cTrans > 0.0) {
    // light passing through a membrane from behind
    float back = saturate(-nl * 0.8 + 0.2), thru = pow(saturate(dot(V, -L.direction)), 4.0);
    o.directDiffuse += (back * 0.55 + thru * 0.6) * cTrans * L.color * BRDF_Lambert(m.diffuseColor) * cScatterCol;
  }
  if (cSheen > 0.0) {
    float f = pow(1.0 - saturate(dot(N, V)), 4.0);
    o.directDiffuse += f * cSheen * saturate(nl * 0.6 + 0.4) * L.color * (m.diffuseColor * 0.8 + 0.04) * 0.35;
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const SURF = /* glsl */`
int ci = int(vClass + 0.5);
vec4 ca = uCA[ci], cb = uCB[ci], cc = uCC[ci];
int mode = int(cc.x + 0.5);
vec3 albedo = vC.rgb; float cAO = vC.a;
#ifdef C_CARDS
vec4 cd = texture2D(uCards, vUv1);
// keep coverage in the distance as mips average the strands away
float cMip = max(0.0, 0.5 * log2(max(dot(dFdx(vUv1 * vec2(1024.0, 512.0)), dFdx(vUv1 * vec2(1024.0, 512.0))), 1e-6)));
float cAlpha = cd.a * (1.0 + cMip * 0.25);
#ifdef C_SOFT
if (cAlpha < 0.04) discard;
diffuseColor.a = saturate(cAlpha * 1.15);
#else
if (cAlpha < 0.4) discard;
#endif
albedo *= 0.55 + cd.r * 0.9;
#endif
#ifdef C_SHELL
${SHELL_FRAG}
albedo *= cShellTone;
#endif
float cRough = cb.x, cMetal = cb.y;
vec3 bp = vBind * uBody.z;
// detail coordinates: authored, or projected along the dominant bind axis
vec2 duv = vCUv * uBody.z;
vec3 an = abs(vBindN);
vec3 dpx = dFdx(bp), dpy = dFdy(bp); vec2 gx, gy;
if (vS.z > 0.5) {
  if (an.x > an.y && an.x > an.z) { duv = bp.zy; gx = dpx.zy; gy = dpy.zy; }
  else if (an.y > an.z) { duv = bp.xz; gx = dpx.xz; gy = dpy.xz; }
  else { duv = bp.xy; gx = dpx.xy; gy = dpy.xy; }
} else { gx = dFdx(duv); gy = dFdy(duv); }
#if defined(C_DETAIL) && !defined(C_CARDS)
vec3 dt = textureGrad(uDetail, vec3(duv * ca.y, ca.x), gx * ca.y, gy * ca.y).xyz;
#else
vec3 dt = vec3(0.5);
#endif
float h = dt.z - 0.5; vec2 dn = (dt.xy * 2.0 - 1.0) * ca.z;
#ifdef C_ATLAS
float baked = step(0.5, vS.w);
vec4 at = texture2D(uAtlas, vUv1); albedo = mix(albedo, at.rgb, baked);
vec3 an3 = texture2D(uAtlasN, vUv1).xyz;
#endif
albedo *= 1.0 + h * 2.0 * ca.w;
cRough = clamp(cRough - h * cc.y * 2.0, 0.05, 1.0);
#ifdef C_ATLAS
cRough = clamp(cRough + (an3.z - 0.5) * baked, 0.05, 1.0);
#endif
cSss = cb.z; cThin = 0.0; cSheen = cb.w; cHair = 0.0; cIrid = 0.0; cSpec = 1.0;
#ifdef C_SHEER
cSss = 0.8; cSpec = 0.3;
#endif
cScatterCol = uScatter;
if (mode == 1) {
  cSss = cb.z; cThin = vS.x;
  albedo = mix(albedo, albedo * uBlush, vS.y * uFx2.z);
} else if (mode == 2) { cHair = 1.0 - smoothstep(0.6, 0.9, cb.x) * 0.8; cScatterCol = vec3(1.0, 0.8, 0.7); }
else if (mode == 4) { cMetal *= smoothstep(-0.5, -0.1, h) * 0.3 + 0.7; cRough += (1.0 - cAO) * 0.3; albedo *= mix(0.6, 1.0, cAO); }
else if (mode == 5) { float pm = smoothstep(0.45, 0.7, dt.z); if (ci == 26) pm = dt.z; albedo = mix(albedo, ci == 26 ? albedo * 0.55 : uAccent, pm * (ci == 26 ? 0.7 : 0.9)); if (ci == 17) { cMetal = pm * 0.5; cRough = mix(cRough, 0.4, pm); } }
else if (mode == 6) { cIrid = 1.0; cThin = vS.x * 0.5; cSss = cb.z; }
else if (mode == 8) { cSpec = 1.2; }
else if (mode == 9) { cThin = 0.6 + vS.x; cSss = 0.8; cScatterCol = vec3(1.2, 0.6, 0.6); }
else if (mode == 10 || mode == 11) {
  float relief = 1.0 - vS.x; dn *= relief; albedo /= 1.0 + h * 2.0 * ca.w;
  float crev = smoothstep(0.1, -0.45, h) * relief;
  albedo *= 1.0 + h * 2.0 * ca.w * relief; albedo = mix(albedo, albedo * vec3(0.62, 0.5, 0.62), crev * 0.6);
  float film = mode == 10 ? relief : 0.6;
#ifdef C_ATLAS
  cRough = cb.x + (an3.z - 0.5) * baked;
#else
  cRough = cb.x;
#endif
  cRough = clamp(cRough + crev * 0.3 - max(h, 0.0) * 0.2 * relief + (mode == 10 ? vS.x * 0.15 : 0.0), 0.1, 1.0);
  cAO *= 1.0 - crev * 0.3; cIrid = 2.0 + film; cFilm = cNoise(vBind * 1.7) * 0.8 + h * relief; cSpec = (1.0 - crev * 0.7) * mix(0.6, 1.0, film);
}
else if (mode == 12) { cTrans = vS.x * (1.0 - max(h, 0.0)); cSss = 0.5; cScatterCol = vec3(1.6, 0.75, 0.6); cSpec = 0.6; }
#ifdef C_DETAIL
if (mode == 1 || mode == 3 || mode == 0 || mode == 4) { float macro = cNoise(bp * 14.0 + uBody.w) - 0.5; cRough = clamp(cRough + macro * 0.12, 0.05, 1.0); albedo *= 1.0 + macro * 0.08; }
#endif
`;

export const FX = /* glsl */`
float hy = vBind.y * uBody.x;
if (uFx1.x + uFx1.y + uFx2.x + uFx2.y > 0.001) {
  vec3 q = vBind * uBody.x * 7.0;
  float nz = cNoise(q) * 0.65 + cNoise(q * 3.1) * 0.35;
  if (uFx1.x > 0.001) {
    float m = smoothstep(0.0, 0.08, uFx1.x * 1.25 - (nz * 0.75 + hy * 0.55) + 0.05);
    albedo = mix(albedo, vec3(0.11, 0.065, 0.035) * (0.7 + 0.6 * nz), m); cRough = mix(cRough, 0.35 + 0.3 * nz, m); cMetal *= 1.0 - m; cSss *= 1.0 - m; cSheen *= 1.0 - m; cHair *= 1.0 - m;
    dn += (vec2(nz, fract(nz * 7.0)) - 0.5) * m * 0.8;
  }
  if (uFx1.y > 0.001) {
    float m = smoothstep(0.0, 0.3, uFx1.y * 1.3 - nz * 0.8 - (mode == 8 ? 0.6 : 0.0));
    albedo = mix(albedo, vec3(0.025, 0.022, 0.02) + albedo * 0.06, m * 0.92); cRough = mix(cRough, 0.95, m); cMetal *= 1.0 - m * 0.8; cSss *= 1.0 - m; cSheen *= 1.0 - m;
  }
}
if (uFx1.z > 0.001) { albedo *= mix(1.0, 0.55, uFx1.z); cRough = mix(cRough, 0.12, uFx1.z * 0.85); cSheen *= 1.0 - uFx1.z; }
`;

const NORMAL = /* glsl */`
cGeoN = normal;
{
  mat3 fr = cFrame(-vViewPosition, normal, duv);
  cTan = dot(fr[1], fr[1]) > 0.0 ? normalize(fr[1]) : normalize(cross(normal, vec3(0.0, 0.0, 1.0)) + 1e-4);
  #ifdef C_ATLAS
  mat3 fa = cFrame(-vViewPosition, normal, vUv1);
  vec2 a2 = (an3.xy * 2.0 - 1.0) * baked; normal = normalize(normal + fa[0] * a2.x + fa[1] * a2.y);
  #endif
  #ifdef C_CARDS
  cTan = normalize(cTan + fr[0] * (cd.g - 0.5) * 0.3);
  #endif
  normal = normalize(normal + fr[0] * dn.x + fr[1] * dn.y);
}
`;

export const EMIT = /* glsl */`
{
  vec3 V0 = normalize(vViewPosition); float fr0 = 1.0 - saturate(dot(normal, V0));
  if (mode == 7) totalEmissiveRadiance += albedo * cc.z;
  if (cIrid > 1.5) { vec3 ir = 0.5 + 0.5 * cos(6.2832 * (fr0 * 0.8 + cFilm + vec3(0.0, 0.15, 0.35))); diffuseColor.rgb *= mix(vec3(1.0), 0.75 + ir * vec3(0.6, 0.35, 0.7), (0.15 + 0.5 * fr0) * (cIrid - 2.0)); }
  else if (cIrid > 0.0) { vec3 ir = 0.5 + 0.5 * cos(6.2832 * (fr0 * 1.2 + h + vec3(0.0, 0.33, 0.67))); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.6 + ir * 0.9), 0.35 * fr0 + 0.1); }
  if (uFx2.x > 0.001) {
    vec3 q = vBind * uBody.x * 60.0; vec3 id = floor(q); float r = cHash(id);
    float tw = pow(0.5 + 0.5 * sin(uTime * (3.0 + r * 5.0) + r * 40.0), 6.0) * step(1.0 - 0.12 * uFx2.x, r);
    float s = smoothstep(0.5, 0.0, length(fract(q) - 0.5));
    totalEmissiveRadiance += vec3(1.0, 0.85, 0.5) * tw * s * 6.0 + vec3(0.5, 0.4, 0.2) * fr0 * fr0 * uFx2.x * 0.6;
  }
  if (uFx2.y > 0.001) {
    float sw = cNoise(vec3(vBind.x * 5.0, vBind.y * 3.0 - uTime * 2.0, vBind.z * 5.0) * uBody.x * 1.8);
    totalEmissiveRadiance += mix(vec3(1.0, 0.7, 0.25), vec3(0.7, 0.9, 1.0), sw) * uFx2.y * (fr0 * fr0 * 2.5 + smoothstep(0.55, 0.8, sw) * 1.5 + 0.15);
  }
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.9) * uFx1.w * (0.35 + fr0 * 0.8);
  totalEmissiveRadiance += albedo * uFx3.z;
if (uGlow > 0.001) totalEmissiveRadiance += vec3(1.0, 0.35, 0.06) * uGlow * (ci == 12 ? 3.0 : mode == 6 || ci == 23 ? vS.y * (1.2 - h) * 0.8 : mode == 10 || mode == 11 ? vS.y * (0.5 - h) * 1.6 : 0.0);
}
`;

const LIGHT_END = /* glsl */`
{
  float occ = cAO;
  // teeth sit in the shadow of the lips; a little fill keeps them readable
  if (cc.w > 0.0) reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse * 1.6 + albedo * 0.03) * cc.w;
  reflectedLight.indirectDiffuse *= occ * mix(vec3(1.0), vec3(1.0) + cScatterCol * 0.25 * (1.0 - occ), cSss);
  reflectedLight.directDiffuse *= mix(1.0, occ, 0.45);
  reflectedLight.directSpecular *= mix(1.0, occ, 0.7);
  float nv = saturate(dot(normal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(nv + occ, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + occ) * cSpec * (1.0 - cHair * 0.5);
  if (cTrans > 0.0) reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * cTrans * 0.5 * cScatterCol;
  float rim = pow(1.0 - nv, 3.0);
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * rim * (cSheen * 1.2) + (reflectedLight.indirectDiffuse + 0.02) * rim * uBody.y * occ;
  #ifdef C_SHEER
  // tulle: thin face-on, denser at grazing angles; vS.x is its opacity, vS.y adds embroidered lace
  vec2 lq = vCUv * 28.0; lq.x += 0.5 * mod(floor(lq.y), 2.0); vec2 lf = fract(lq) - 0.5;
  float lace = smoothstep(0.08, 0.0, abs(length(lf) - 0.22 - 0.07 * cos(atan(lf.y, lf.x) * 6.0))) + smoothstep(0.1, 0.05, length(lf));
  diffuseColor.a = saturate(vS.x + (1.0 - vS.x) * pow(1.0 - nv, 2.5) * 0.7 + saturate(lace) * vS.y * 0.6);
  reflectedLight.indirectDiffuse += albedo * 0.04;
  #endif
}
`;

export const OUT = /* glsl */`
if (uFx3.x > 0.001) outgoingLight = mix(outgoingLight, vec3(0.004, 0.004, 0.006), uFx3.x);
`;
export const FADE = /* glsl */`
if (uFx2.w > 0.001) { float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dth < uFx2.w) discard; }
`;

export function inject(src, tag, code, before = false) {
  if (!src.includes(tag)) { console.warn('cast shader: missing', tag); return src; }
  return src.replace(tag, before ? code + '\n' + tag : tag + '\n' + code);
}

// Installs a shader patch that survives later wrapping by the renderer.
export function patch(R, mat, key, uniforms, fn, opts = {}) {
  const apply = (sh, r) => { Object.assign(sh.uniforms, uniforms); fn(sh, r); };
  mat.onBeforeCompile = apply; mat.customProgramCacheKey = () => key;
  mat.userData.cast = true;
  let out = mat;
  if (R?.surface && opts.adopt !== false) {
    try { out = R.surface(mat, { character: true, finish: false, ...opts }) || mat; } catch (e) { console.warn('cast surface', e); out = mat; }
    if (out.onBeforeCompile !== apply) {
      const theirs = out.onBeforeCompile, theirKey = out.customProgramCacheKey;
      // If the renderer dropped our hook instead of chaining it, run ours first.
      out.onBeforeCompile = function (sh, r) { theirs.call(this, sh, r); if (!sh.uniforms.uFx1 && !sh.fragmentShader.includes('cPatched')) apply(sh, r); };
      out.customProgramCacheKey = function () { return key + '|' + theirKey.call(this); };
    }
  }
  return out;
}

export function figureUniforms(o = {}) {
  const tints = Array.from({ length: 8 }, (_, i) => { const t = o.tints?.[i]; return t ? new THREE.Vector4(t[0], t[1], t[2], t[3] ?? 1) : new THREE.Vector4(1, 1, 1, 0); });
  return {
    uFx1: { value: new THREE.Vector4(0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4(0, 0, 0, 0) }, uFx3: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlow: { value: 0 },
    uTint: { value: tints },
    uScatter: { value: new THREE.Color(...(o.scatter || [1.0, 0.42, 0.3])) },
    uAccent: { value: new THREE.Color(o.accent ?? 0xc8a040) },
    uBlush: { value: new THREE.Color(...(o.blush || [1.25, 0.55, 0.5])) },
    uBody: { value: new THREE.Vector4(1 / (o.height || 1.8), o.rim ?? 0.25, o.detail ?? 1, o.seed || 0) },
  };
}

let cardsReady = null;
export const cardsUniform = { value: null };
export function loadCards(R) {
  if (cardsReady) return cardsReady;
  if (typeof document === 'undefined' || !R?.assets?.texture) return Promise.resolve(null);
  return (cardsReady = R.assets.texture('assets/heroes/cards.webp', { srgb: false, flipY: false }).then(t => (cardsUniform.value = t)).catch(e => { console.warn('cast cards', e); return null; }));
}

const tables = new Map();
// o: { classes: {name: {...}}, side, atlas: {map, normal}, cards, sheer, rig: { key, uniforms, vertex(src) } }
export function bodyMaterial(R, U, o = {}) {
  const lvl = R?.q?.level ?? 3, det = lvl >= 1;
  const tk = JSON.stringify(o.classes || {}); if (!tables.has(tk)) tables.set(tk, classTable(o.classes));
  const T = tables.get(tk);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: o.cards || o.sheer ? THREE.DoubleSide : o.side ?? THREE.FrontSide });
  if (o.cards === 'soft' || o.sheer || o.shell) Object.assign(mat, { transparent: true, depthWrite: false });
  mat.name = 'cast_body';
  const uni = { ...U, uDetail: shared.uDetail, uTime: shared.uTime, uCA: { value: T.a }, uCB: { value: T.b }, uCC: { value: T.c } };
  if (o.atlas) { uni.uAtlas = { value: o.atlas.map }; uni.uAtlasN = { value: o.atlas.normal }; }
  if (o.cards) uni.uCards = cardsUniform;
  if (o.shell) uni.uShell = { value: new THREE.Vector4(0, o.shell.len, o.shell.density, 0) };
  if (o.rig) Object.assign(uni, o.rig.uniforms);
  const K = o.skin; if (K) Object.assign(uni, K.uniforms);
  const defs = (o.shell ? '#define C_SHELL\n' : '') + (det ? '#define C_DETAIL\n' : '') + (o.atlas ? '#define C_ATLAS\n' : '') + (o.cards ? '#define C_CARDS\n' : '') + (o.cards === 'soft' ? '#define C_SOFT\n' : '') + (o.sheer ? '#define C_SHEER\n' : '') + '#define cPatched 1\n';
  const out = patch(R, mat, `cast1|${det ? 1 : 0}|${o.atlas ? 1 : 0}|${o.cards || ''}${o.sheer ? 's' : ''}${o.shell ? 'f' : ''}${o.rig ? '|' + o.rig.key : ''}${K ? '|' + K.key : ''}`, uni, sh => {
    sh.vertexShader = defs + inject(inject(sh.vertexShader, '#include <common>', VERT_PARS), '#include <begin_vertex>', VERT_MAIN + (o.shell ? SHELL_VERT : ''));
    if (o.shell) sh.vertexShader = inject(sh.vertexShader, '#include <skinning_vertex>', SHELL_BEND);
    if (o.rig) sh.vertexShader = o.rig.vertex(sh.vertexShader);
    let f = sh.fragmentShader;
    f = inject(f, '#include <common>', FRAG_PARS + (K ? K.pars : ''));
    f = inject(f, '#include <lights_physical_pars_fragment>', DIRECT + (K ? K.direct : ''));
    f = inject(f, '#include <clipping_planes_fragment>', FADE);
    f = inject(f, '#include <color_fragment>', SURF + (K ? K.surf : '') + FX + 'diffuseColor.rgb = albedo;');
    f = inject(f, '#include <roughnessmap_fragment>', 'roughnessFactor = cRough;');
    f = inject(f, '#include <metalnessmap_fragment>', 'metalnessFactor = cMetal;');
    // cards keep the normal of the mass they cover on both faces
    if (o.cards) f = inject(f, '#include <normal_fragment_begin>', 'normal = normalize(vNormal); nonPerturbedNormal = normal;');
    f = inject(f, '#include <normal_fragment_maps>', NORMAL + (K ? K.normal : ''));
    if (K) f = inject(f, '#include <lights_fragment_begin>', K.pre, true);
    f = inject(f, '#include <emissivemap_fragment>', EMIT);
    f = inject(f, '#include <aomap_fragment>', (K ? K.end : '') + LIGHT_END);
    f = inject(f, '#include <opaque_fragment>', OUT, true);
    sh.fragmentShader = defs + f;
  });
  if (o.shell) out.userData.shell = uni.uShell.value;
  return out;
}
