// Materials for built scenery: scanned PBR surfaces and plain finishes, each
// with relief marched per pixel, imperfections, weathering and worn edges.
import * as THREE from 'three';
import { tex } from './assets.js';
import { patch, pars } from './atmos.js';
import { painted, relief } from './paint.js';
import { pomGLSL } from './pom.js';
import { finish, loadFinish, FINISH_GLSL, LAYER } from './finish.js';

// name: [metres per repeat, relief in cm, stuff, lowest roughness, gain]
const SCANS = {
  sand: [6, 8, 'ground', 0.85], gravel: [2, 5, 'ground', 0.85], regolith: [4, 9, 'ground', 0.9], desert: [5, 8, 'ground', 0.85], snow: [5, 7, 'ground', 0.7], asphalt: [5, 3, 'stone', 0.8],
  rock: [3, 14, 'rock', 0.75, 1.05], tiger: [2.5, 10, 'rock', 0.7, 1.1], basalt: [2.5, 6, 'stone', 0.75, 1.2],
  concrete: [4, 1.5, 'stone', 0.7], cinder: [2.5, 3, 'stone', 0.8], brick: [2.5, 4, 'stone', 0.8], plaster: [3, 0.8, 'plaster', 0.8],
  deck: [1.6, 1.5, 'metal', 0.45, 1.15], metal: [3, 1.5, 'metal', 0.42], paintmetal: [2.5, 0.6, 'metal', 0.45], corrugated: [2.5, 5, 'metal', 0.5], grate: [1.2, 3, 'metal', 0.45],
  rust: [2.5, 1.5, 'metal', 0.7], shutter: [2.5, 4, 'metal', 0.5],
  rubber: [2, 1, 'stone', 0.7, 1.3], ceiling: [2.4, 1, 'plaster', 0.9], checker: [2.4, 0.8, 'polish', 0.35, 1.3], tiles: [2, 0.8, 'polish', 0.4], whitetile: [1.6, 0.8, 'polish', 0.3],
  marble: [3.5, 0.6, 'polish', 0.34], lino: [2.5, 0.4, 'stone', 0.5],
  laminate: [2.5, 0.6, 'wood', 0.5], walnut: [1.5, 0.5, 'wood', 0.5, 1.2], panel: [2.2, 3, 'wood', 0.55], plywood: [2, 0.8, 'wood', 0.7, 1.3], oak: [2.5, 1, 'wood', 0.5],
  carpet: [2, 1, 'cloth', 0.95, 1.2], leather: [1, 0.8, 'cloth', 0.45], linen: [1, 0.8, 'cloth', 0.9],
};
// Authored sheets (tests/project-hail-mary/art/sheets.py): [metres across, relief in cm, stuff, gain, emission, atlas].
// h_<name> holds height, metalness and emission. An atlas is mapped by whoever uses it.
const SHEETS = { cabin: [3.2, 3.5, 'built', 1, 3, 1], flooring: [2, 1.2, 'built', 1.1, 0], xenocast: [3, 3, 'built', 1.15, 0], xenoset: [2.4, 1.6, 'built', 1.1, 0, 1] };
export const addSheets = o => { for (const k in o) { SHEETS[k] = o[k]; reg(k); } };
const col = i => Object.fromEntries(Object.entries(SCANS).filter(e => e[1][i] !== undefined).map(([k, v]) => [k, v[i]]));
export const SCALE = col(0);
const DEPTH = col(1), STUFF = col(2), ROUGH = col(3), GAIN = col(4);
const METAL = { metal: 0.45, deck: 0.5, grate: 0.5, corrugated: 0.5 };
// natural ground: a second, rotated sample hides the repeat
const WILD = new Set(['sand', 'gravel', 'regolith', 'desert', 'snow', 'rock', 'tiger', 'asphalt', 'concrete']);
// ageing, metal-like wear, imperfection in the sheen, natural ground
const KIND = { built: [0.5, 0.4, 0.8, 0], ground: [0.3, 0, 0.3, 1], rock: [0.5, 0, 0.2, 0.6], stone: [1, 0, 0.5, 0], polish: [0.45, 0, 1, 0], plaster: [0.7, 0, 0.4, 0], wood: [0.7, 0, 0.9, 0], metal: [1, 1, 1, 0], cloth: [0.3, 0, 0.2, 0] };
// light creeping under the surface
const SSS = { marble: [0.35, 0.3, 0.25], snow: [0.3, 0.4, 0.55], carpet: [0.2, 0.2, 0.22], linen: [0.3, 0.28, 0.25], leather: [0.25, 0.1, 0.08], sand: [0.15, 0.1, 0.06], tiger: [0.15, 0.1, 0.06] };
const SEAM = { concrete: 2.4, metal: 1.2, paintmetal: 1.0 };
function reg(k) { const [rep, d, st, g] = SHEETS[k]; SCALE[k] = rep; DEPTH[k] = d; STUFF[k] = st; GAIN[k] = g || 1; }
Object.keys(SHEETS).forEach(reg);
/** Depth of a scan's relief as a share of one repeat. */
export const depthOf = n => (DEPTH[n] || 0) / 100 / (SCALE[n] || 1);
export const stuffOf = key => { const [n, k] = key.split(':'); return SCALE[n] ? STUFF[n] : n === 'pic' ? 'pic' : n[0] === '#' ? ({ metal: 'metal', alloy: 'metal', cast: 'metal', gold: 'metal', chrome: 'metal', hull: 'metal', cloth: 'cloth', rock: 'rock', xeno: 'rock' }[k] || 'paint') : n; };

export const UNPACK = 'vec3 unpackN(vec2 t){ vec2 n = t * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }\n';
let NOISE = null;
const texs = {};

export async function loadSurfaces(names) {
  const [nz] = await Promise.all([tex('noise.webp', { srgb: false }), loadFinish()]);
  NOISE = nz;
  await Promise.all([...new Set(names)].filter(n => (SCALE[n] || SHEETS[n]) && !texs[n]).map(async n => { texs[n] = await Promise.all([tex(`t_${n}.webp`), tex(`n_${n}.webp`, { srgb: false }), tex(`h_${n}.webp`, { srgb: false })]); }));
}
export const surfTex = n => texs[n];
export const noiseTex = () => NOISE;

// ------------------------------------------------------------------ shader
const VERT_PARS = `attribute vec4 aQ, aEdge, aAux; varying vec4 vEdge; flat varying vec4 vAux; varying vec3 vFA, vFN; varying vec2 vKUv;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n`;
const VERT_MAIN = `
vEdge = aEdge; vAux = aAux; vKUv = uv;
mat3 kMV = mat3(modelViewMatrix);
if (aAux.x > 0.5 && aAux.x < 2.5) { vFA = kMV * qrot(aQ, vec3(1.0, 0.0, 0.0)); vFN = kMV * qrot(aQ, vec3(0.0, 0.0, 1.0)); }
else { vFA = kMV * aQ.xyz; vFN = vec3(0.0); }`;

const ROT = 'mat2(0.8, 0.6, -0.6, 0.8)';
const HEIGHT = `
uniform sampler2D tH; uniform vec4 uRel; // depth per repeat, metres per repeat, seam depth (m), base layer
uniform vec4 uKind, uFin; uniform vec3 uSSS; uniform sampler2D tNoise;
float gLod = 0.0, gMix = 0.0, gSeam = 0.0, gBase = 1.0, gSeamW = 0.01;
// joints between panels: 0 in the groove, 1 on the plate. m in metres.
float seamD(vec2 m, out vec2 id) {
  vec2 sz = vec2(gSeam * 1.5, gSeam);
  float row = floor(m.y / sz.y); m.x += mod(row, 2.0) * sz.x * 0.5;
  id = floor(m / sz); vec2 f = (fract(m / sz)) * sz;
  vec2 d = min(f, sz - f);
  // some plates are split again
  float hsh = hash12(id + 7.1);
  float cut = hsh > 0.6 ? abs(f.x - sz.x * 0.5) : hsh < 0.2 ? abs(f.y - sz.y * 0.5) : 1e3;
  return min(min(d.x, d.y), cut);
}
float seamH(vec2 uv) { vec2 id; return smoothstep(gSeamW * 0.35, gSeamW * 1.6, seamD(uv * uRel.y, id)); }
float baseH(vec2 uv) {
#if defined(K_SCAN) || defined(K_SHEET)
  float h = textureLod(tH, uv, gLod).r;
  #ifdef K_WILD
  if (gMix > 0.01) h = mix(h, textureLod(tH, ${ROT} * uv * 0.61 + 0.37, max(gLod - 0.7, 0.0)).r, gMix);
  #endif
  return h;
#elif defined(K_PIC)
  return textureLod(tH, uv, gLod).r;
#else
  return textureLod(tRelief, vec3(uv, uRel.w), gLod).b;
#endif
}
float pomH(vec2 uv) { float h = 1.0 - (1.0 - baseH(uv)) * gBase; return gSeam > 0.0 ? min(h, seamH(uv)) : h; }
`;

const CORNER = `
// One open edge of a face. Where the face beyond is hidden the relief cuts the outline;
// where both faces show, the relief eases off so that they meet cleanly.
void kCorner(float d, vec3 E, vec3 R, vec3 gu, vec3 gv, float D, inout float tExit, inout float taper) {
  float s = dot(R, E);
  if (s > 1e-3) tExit = min(tExit, max(d, 0.0) / s);
  if (D <= 0.0) return;
  if (uPomK.y > 0.5 && s > -0.12 && D > 0.01) pomSide(d, -s, vec2(dot(gu, E), dot(gv, E)), D * 1.2 + max(s, 0.0) * D * 6.0);
  float inner = 1.0 - smoothstep(-0.3, -0.05, s);
  taper = min(taper, mix(1.0, smoothstep(0.0, D * 2.5, d), inner));
}
`;

const MAIN = `
vec3 kP = -vViewPosition, kR = normalize(kP);
vec3 kN = normalize(vNormal);
#ifdef DOUBLE_SIDED
if (!gl_FrontFacing) kN = -kN;
#endif
vec3 kdp1 = dFdx(kP), kdp2 = dFdy(kP); vec2 kdu1 = dFdx(vKUv), kdu2 = dFdy(vKUv);
vec3 kgu, kgv; float kpx; pomFrame(kdp1, kdp2, kdu1, kdu2, kgu, kgv, kpx);
float kgl = length(kgu), kmode = vAux.x;
float kD = 0.0, kCurv = 0.0, kExit = 1e9, kEdge = 1e4;
vec3 kFN = kN, kFA = vec3(0.0), kFB = vec3(0.0);
bool kFramed = kmode > 0.5 && kmode < 2.5;
if (kgl > 1e-6 && kmode > 0.5) {
  float rep = 1.0 / kgl; // metres per repeat
  kD = uRel.x * rep * vAux.y;
  #if !defined(K_PIC) && !defined(K_FREE)
  if (rep < uRel.y * 0.2 || rep > uRel.y * 12.0) kD = 0.0; // a smeared seam in the mapping
  #endif
  if (vAux.z > 0.0 && uRel.z > 0.0) {
    gSeam = vAux.z * uRel.y / rep; gSeamW = 0.006 * max(1.0, vAux.z / 1.5);
    float sd = uRel.z * max(1.0, vAux.z / 1.5);
    if (sd > kD) { gBase = kD / sd; kD = sd; }
  }
}
if (kFramed) {
  kFA = normalize(vFA); kFN = normalize(vFN); kFB = cross(kFN, kFA);
  float kDm = kD * uPomK.x, kTaper = 1.0;
  if (kmode < 1.5) {
    kEdge = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
    if (kEdge < kDm * 8.0 + 0.05) for (int i = 0; i < 4; i++) {
      float d = vEdge[i]; if (d > 5e3) continue;
      vec3 E = i == 0 ? -kFA : i == 1 ? kFA : i == 2 ? -kFB : kFB;
      kCorner(d, E, kR, kgu, kgv, kDm, kExit, kTaper);
    }
  } else {
    vec2 lp = vEdge.xy, ld = vec2(dot(kR, kFA), dot(kR, kFB)); float rad = abs(vEdge.z);
    if (vEdge.w > 2.5) {
      float sides = floor(vEdge.w), ph = fract(vEdge.w) / 0.999 * 6.2831853, ap = rad * cos(3.14159265 / sides), st = 6.2831853 / sides;
      for (int i = 0; i < 8; i++) {
        if (float(i) >= sides) break;
        float a = ph + (float(i) + 0.5) * st; vec2 e = vec2(cos(a), sin(a)); float d = ap - dot(lp, e), s = dot(ld, e);
        kEdge = min(kEdge, d); if (vEdge.z > 0.0 && d < kDm * 8.0) kCorner(d, kFA * e.x + kFB * e.y, kR, kgu, kgv, kDm, kExit, kTaper);
      }
    } else {
      kEdge = rad - length(lp);
      if (vEdge.z > 0.0 && kEdge < kDm * 8.0 + 0.05) { vec2 e = lp / max(length(lp), 1e-4); kCorner(kEdge, kFA * e.x + kFB * e.y, kR, kgu, kgv, kDm, kExit, kTaper); }
    }
    if (vEdge.z < 0.0) { kExit = 1e9; kEdge = 1e4; }
  }
  kD *= kTaper;
} else if (kmode > 2.5) {
  vec3 T = kR - kN * dot(kR, kN); float tl = length(T);
  float al = tl > 1e-4 ? dot(T / tl, vFA) : 0.0; al = min(al * al, 1.0);
  kCurv = mix(vEdge.x, vEdge.y, al);
}
float kTexels = max(length(kdu1), length(kdu2)) * 0.5 + min(length(kdu1), length(kdu2)) * 0.5;
gLod = max(log2(max(kTexels * 256.0, 1e-6)), 0.0);
#ifdef K_WILD
gMix = smoothstep(0.35, 0.65, textureGrad(tNoise, vKUv * 0.071, kdu1 * 0.071, kdu2 * 0.071).g) * 0.7;
#endif
// on a chamfer the ray is followed in the frame of the face that owns it
vec3 kMN = kFramed ? kFN : kN;
#if LOOK_TIER > 0
// a chamfer whose face is turned away lies on the outline: let the relief behind it draw the edge
if (kFramed && dot(kR, kFN) > -0.02) { if (kEdge < 0.001 && uPomK.y > 0.5 && kD * uPomK.x > max(kpx * uPom.w * 2.0, 0.012)) discard; kD = 0.0; gSides = 0; }
#endif
Pom kp = pomMarch(vKUv, kR, kMN, kgu, kgv, kD, kpx, kCurv, kExit);
if (kp.miss > 0.5) discard;
vec2 kuv = kp.uv;
float kh = kp.on > 0.0 ? mix(0.75, 1.0 - kp.z / kp.D, kp.on) : 0.75;
`;

const SCAN = `
#ifdef K_WILD
vec2 kuv2 = ${ROT} * kuv * 0.61 + 0.37;
vec4 kalb = mix(textureGrad(map, kuv, kdu1, kdu2), textureGrad(map, kuv2, ${ROT} * kdu1 * 0.61, ${ROT} * kdu2 * 0.61), gMix);
#else
vec4 kalb = textureGrad(map, kuv, kdu1, kdu2);
#endif
vec3 knr = textureGrad(normalMap, kuv, kdu1, kdu2).xyz;
#ifdef K_WILD
if (gMix > 0.01) { vec3 n2 = textureGrad(normalMap, kuv2, ${ROT} * kdu1 * 0.61, ${ROT} * kdu2 * 0.61).xyz; n2.xy = ((n2.xy * 2.0 - 1.0) * ${ROT}) * 0.5 + 0.5; knr = mix(knr, n2, gMix); }
#endif
Surf ks = Surf(diffuse * kalb.rgb, max(roughness, knr.b * uFin.x), metalness);
vec3 kmapN = unpackN(knr.xy); kmapN.xy *= normalScale;
`;
const PIC = `
vec4 kalb = textureGrad(map, kuv, kdu1, kdu2);
vec4 knr = textureGrad(normalMap, kuv, kdu1, kdu2);
Surf ks = Surf(diffuse * kalb.rgb, roughness * knr.b, metalness * knr.a);
vec3 kmapN = unpackN(knr.xy);
`;
const SHEET = `
vec4 kalb = textureGrad(map, kuv, kdu1, kdu2);
vec3 knr = textureGrad(normalMap, kuv, kdu1, kdu2).xyz, khm = textureGrad(tH, kuv, kdu1, kdu2).xyz;
Surf ks = Surf(diffuse * kalb.rgb, knr.b, khm.g);
vec3 kmapN = unpackN(knr.xy); kmapN.xy *= normalScale;
`;
const FLAT = `
vec3 knr = textureGrad(tRelief, vec3(kuv, uRel.w), kdu1, kdu2).xyz;
Surf ks = Surf(diffuse * (1.0 + (knr.b - 0.5) * uFin.y), roughness, metalness);
vec3 kmapN = reliefN(knr.xy, uFin.z);
`;

const AFTER = `
#ifdef USE_COLOR
ks.c *= vColor.rgb;
#endif
vec3 kW = worldAt(), kWN = toWorld(kN);
#ifdef K_SCAN
float kmac = textureLod(tNoise, kW.xz * 0.045 + kW.y * 0.03, 0.0).r; ks.c *= uFin.y + uFin.z * kmac;
#endif
vec3 kT = kgl > 1e-6 ? normalize(kgu - kN * dot(kgu, kN)) : vec3(1.0, 0.0, 0.0);
vec3 kB = kgl > 1e-6 ? normalize(kgv - kN * dot(kgv, kN)) : vec3(0.0, 1.0, 0.0);
if (gSeam > 0.0) {
  vec2 m = kuv * uRel.y, id, id2; float d = seamD(m, id), e = gSeamW;
  float vis = 1.0 - smoothstep(e * 1.5, e * 6.0, kpx);
  float g = (1.0 - smoothstep(e * 0.35, e * 1.6 + kpx, d)) * vis;
  vec2 sl = vec2(seamD(m + vec2(e, 0.0), id2) - d, seamD(m + vec2(0.0, e), id2) - d) / e;
  kmapN.xy -= clamp(sl, -1.0, 1.0) * (1.0 - smoothstep(e, e * 2.5, d)) * 0.6 * vis;
  ks.c *= (1.0 - 0.6 * g) * (1.0 + (hash12(id) - 0.5) * 0.1 * uFin.w);
  ks.r = clamp(ks.r + (hash12(id + 3.3) - 0.5) * 0.12 * uFin.w + g * 0.3, 0.05, 1.0);
  if (vis > 0.3) kEdge = min(kEdge, max(d - e, 0.0) * 2.0);
  kh = min(kh, 1.0 - g);
}
#if LOOK_TIER > 0
ageSurf(ks, kW, kWN, kh, vAux.w > 0.0 ? kEdge / max(vAux.w, 0.05) : 1e4, uKind, kpx);
#endif
#ifdef K_SHEET
ks.c = mix(ks.c, ks.c * 0.3, khm.b);
#endif
diffuseColor.rgb = ks.c;
`;

const NORMALS = `
if (kgl > 1e-6) {
  kmapN.xy *= 1.0 - gPool * 0.9;
  normal = normalize(kT * kmapN.x + kB * kmapN.y + kN * max(kmapN.z, 0.05));
}
if (kp.on > 0.0) {
  gSunVis = pomShadow(kp, toView(uSunDir), kMN, kgu, kgv);
  gOcc = mix(1.0, 0.68 + 0.32 * smoothstep(0.0, 0.8, kh), kp.on * uFin.w);
}
gSSS = uSSS + gSnow * vec3(0.2, 0.3, 0.45);
`;

function kitShader(sh, tier, U, defs, body, emit) {
  Object.assign(sh.uniforms, U, finish, { tNoise: { value: NOISE } });
  sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_MAIN);
  pars(sh, defs + 'varying vec4 vEdge; flat varying vec4 vAux; varying vec3 vFA, vFN; varying vec2 vKUv;\n' + UNPACK + FINISH_GLSL + pomGLSL(HEIGHT, tier) + CORNER);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <map_fragment>', () => MAIN + body + AFTER)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ks.r;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = ks.m;')
    .replace('#include <normal_fragment_maps>', NORMALS)
    .replace('#include <emissivemap_fragment>', emit || '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= kalb.rgb;\n#endif');
}

const v4 = a => ({ value: new THREE.Vector4(...a) });
const mats = new Map();

// plain finishes: roughness, metalness, relief layer, depth (share of a 1.5 m repeat), tint swing, normal strength, seam pitch, kind
const PLAIN = {
  matte: [0.85, 0, LAYER.paint, 0.004, 0.25, 0.7, 0, [0.8, 0, 0.6, 0]],
  satin: [0.45, 0, LAYER.paint, 0.002, 0.12, 0.35, 1.0, [0.6, 0.5, 1, 0]],
  gloss: [0.18, 0.1, LAYER.polish, 0.001, 0.05, 0.25, 1.6, [0.3, 0.3, 0.8, 0]],
  metal: [0.32, 1, LAYER.brushed, 0.003, 0.2, 0.5, 0.9, [0.7, 1, 1, 0]],
  gold: [0.28, 1, LAYER.brushed, 0.002, 0.15, 0.4, 0, [0.5, 1, 0.8, 0]],
  cloth: [0.95, 0, LAYER.weave, 0.006, 0.3, 0.8, 0, [0.4, 0, 0.3, 0]],
  chrome: [0.08, 1, LAYER.polish, 0, 0, 0.08, 0, [0.1, 1, 0.5, 0]],
  hull: [0.5, 0.3, LAYER.brushed, 0.003, 0.2, 0.5, 0.9, [0.8, 1, 1, 0]],
  plastic: [0.4, 0, LAYER.paint, 0.002, 0.06, 0.3, 0.8, [0.35, 0, 0.8, 0]],
  enamel: [0.42, 0.05, LAYER.paint, 0.0015, 0.08, 0.3, 0, [0.5, 0.6, 0.9, 0]],
  alloy: [0.4, 0.7, LAYER.brushed, 0.002, 0.15, 0.4, 0, [0.6, 1, 1, 0]],
  smooth: [0.4, 0, LAYER.paint, 0.001, 0.05, 0.2, 0, [0.3, 0, 0.8, 0]],
  top: [0.55, 0, LAYER.polish, 0.0006, 0.06, 0.12, 0, [0.25, 0.2, 0.6, 0]],
  steel: [0.35, 1, LAYER.brushed, 0.002, 0.15, 0.4, 0, [0.5, 1, 1, 0]],
  wood: [0.6, 0, LAYER.wood, 0.005, 0.4, 0.7, 0, [0.6, 0, 0.8, 0]],
  rock: [0.85, 0, LAYER.rock, 0.05, 0.6, 1.1, 0, [0.5, 0, 0.3, 0.5]],
  cast: [0.45, 0.4, LAYER.stone, 0.004, 0.3, 0.5, 0, [0.5, 0.6, 0.8, 0]],
  xeno: [0.55, 0.35, LAYER.stone, 0.02, 0.5, 1.0, 0, [0.6, 0.5, 0.8, 0]],
  quilt: [0.9, 0, LAYER.cloth, 0.012, 0.3, 0.9, 0, [0.3, 0, 0.3, 0]],
};
export const PLAIN_REPEAT = 1.5;
const isPlain = n => n[0] === '#';

/** How the kit should prepare geometry for a surface: metres of relief, seam pitch, metres per uv repeat. */
export function reliefOf(key) {
  const [n, k] = key.split(':');
  if (SHEETS[n]) return { depth: DEPTH[n] / 100, seam: 0, rep: SCALE[n] };
  if (SCALE[n]) return { depth: (DEPTH[n] || 1) / 100, seam: SEAM[n] || 0, rep: SCALE[n] };
  if (isPlain(n)) { const P = PLAIN[k] || PLAIN.matte; return { depth: Math.max(P[3] * PLAIN_REPEAT, P[6] ? 0.012 : 0.004), seam: P[6], rep: PLAIN_REPEAT }; }
  if (n === 'pic') return { depth: 0.01, seam: 0, rep: 0 };
  return null;
}

/** Scanned surface. key 'name' or 'name:#tint' or 'name:#tint:wet'. Plain colours: '#rrggbb:kind'. Returns null for kinds made elsewhere. */
export function surfaceMat(key) {
  if (mats.has(key)) return mats.get(key);
  const [name, tint, extra] = key.split(':');
  let m = null;
  if (SHEETS[name] && texs[name]) { // name[:tint[:emission]]
    const [a, n, h] = texs[name], [rep, d, st, g, em] = SHEETS[name], e = extra !== undefined ? +extra : em || 0;
    const U = { tH: { value: h }, uRel: v4([d / 100 / rep, rep, 0, 0]), uKind: v4(KIND[st]), uFin: v4([1, 1, 0, 0.8]), uSSS: { value: new THREE.Vector3(...(SSS[name] || [0, 0, 0])) } };
    m = new THREE.MeshStandardMaterial({ map: a, normalMap: n, color: new THREE.Color(tint || 0xffffff).multiplyScalar(g || 1), normalScale: new THREE.Vector2(1, 1), emissive: new THREE.Color(1, 1, 1), emissiveIntensity: e, vertexColors: true });
    m.userData.sheet = true;
    const free = !!SHEETS[name][5];
    patch(m, free ? 'sheetf' : 'sheet', (sh, r, tier) => kitShader(sh, tier, U, '#define K_SHEET\n' + (free ? '#define K_FREE\n' : ''), SHEET, 'totalEmissiveRadiance *= kalb.rgb * khm.b;'), { sss: true });
  } else if (SCALE[name] && texs[name]) {
    const [a, n, h] = texs[name], wild = WILD.has(name), wet = extra === 'wet';
    const U = { tH: { value: h }, uRel: v4([depthOf(name), SCALE[name], SEAM[name] ? 0.015 : 0, 0]), uKind: v4(KIND[STUFF[name]]),
      uFin: v4([wet ? 0.45 : 0.95, wild ? 0.74 : 0.86, wild ? 0.52 : 0.28, 1]), uSSS: { value: new THREE.Vector3(...(SSS[name] || [0, 0, 0])) } };
    m = new THREE.MeshStandardMaterial({ map: a, normalMap: n, color: new THREE.Color(tint || 0xffffff).multiplyScalar(GAIN[name] || 1), roughness: wet ? 0.3 : ROUGH[name] || 0.7, normalScale: new THREE.Vector2(0.9, 0.9), metalness: METAL[name] || 0, vertexColors: true });
    patch(m, wild ? 'wild' : 'surf', (sh, r, tier) => kitShader(sh, tier, U, '#define K_SCAN\n' + (wild ? '#define K_WILD\n' : ''), SCAN), { sss: true });
  } else if (name === 'pic') { // pic:name[:tint[:glow]]
    const glow = +(key.split(':')[3] || 0), t = painted(tint), n = relief(tint), col = new THREE.Color(extra || '#ffffff'), R = n.userData;
    const o = { map: t, normalMap: n, roughness: 1, metalness: 1, side: THREE.DoubleSide };
    const U = { tH: { value: R.height }, uRel: v4([R.depth, 1, 0, 0]), uKind: v4(glow ? [0, 0, 0.3, 0] : R.kind), uFin: v4([1, 1, 0, 0.6]), uSSS: { value: new THREE.Vector3(...(R.cloth ? [0.25, 0.2, 0.18] : [0, 0, 0])) } };
    m = new THREE.MeshStandardMaterial(glow ? { ...o, color: col.clone().multiplyScalar(0.12), emissive: col, emissiveMap: t, emissiveIntensity: glow * 0.95 } : { ...o, color: col, vertexColors: true });
    patch(m, 'pic', (sh, r, tier) => kitShader(sh, tier, U, '#define K_PIC\n', PIC), { sss: true });
  } else if (!['glow', 'glass', 'field', 'water'].includes(name) && !SCALE[name]) {
    const kind = tint || 'matte', P = PLAIN[kind] || PLAIN.matte;
    const U = { tH: { value: null }, uRel: v4([P[3], PLAIN_REPEAT, P[6] ? 0.012 : 0, P[2]]), uKind: v4(P[7]), uFin: v4([1, P[4], P[5], 1]), uSSS: { value: new THREE.Vector3(...(kind === 'cloth' || kind === 'quilt' ? [0.3, 0.25, 0.22] : kind === 'plastic' ? [0.15, 0.15, 0.15] : [0, 0, 0])) } };
    m = new THREE.MeshStandardMaterial({ color: name, roughness: P[0], metalness: P[1], vertexColors: true, side: extra === '2' ? THREE.DoubleSide : THREE.FrontSide });
    patch(m, 'flat', (sh, r, tier) => kitShader(sh, tier, U, '', FLAT), { sss: true });
  }
  if (m) { m.userData.shared = true; mats.set(key, m); }
  return m;
}
