// The shared surface shader for fleet models and set dressing.
// One draw call carries every surface of a model: each vertex names a layer of a texture array and its own
// roughness, metalness, emission, wear and grime. The shader adds parallax occlusion relief with silhouette
// cutting, worn and rounded edges, weathering, imperfections, baked occlusion, bounce, rim and scattering.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import * as GFX from '../gfx/materials.js';
import { image, cfg, tex } from '../app/assets.js';
import { LAYERS } from './layers.js';

const GU = GFX.U || {};
const shared = (k, v) => GU[k] || { value: v };
export const SU = {
  sTime: shared('uTime', 0),
  sSunV: shared('uSunV', new THREE.Vector3(0, 1, 0)),
  sSunC: shared('uSunC', new THREE.Color(1, 1, 1)),
  sBounce: shared('uBounce', new THREE.Color(0.05, 0.05, 0.05)),
  sRim: shared('uRimC', new THREE.Color(0.1, 0.1, 0.1)),
  sGlow: shared('uGlow', 1),
  sFlash: { value: 1 },
};
export const tier = () => { const s = GFX.settings || { detail: true, maps: true, pom: 2 }; return { detail: !!s.detail, maps: !!s.maps, pom: s.pom || 0 }; };
export const tierId = () => { const t = tier(); return `${+t.detail}${+t.maps}${t.pom}`; };

// Relief depth (share of one tile), normal strength, silhouette cutting, for each layer.
export const RELIEF = {
  paint: [0, 0.6], hull: [0.012, 1], greeble: [0.035, 1.1, 1], brushed: [0, 0.5], siding: [0.004, 0.7], vent: [0.03, 1], tread: [0.01, 1],
  windows: [0.008, 1], plaid: [0, 0.8], tapestry: [0, 0.7], fur: [0, 0.7], scales: [0.02, 1, 1], rubber: [0, 0.6], tyre: [0.03, 1],
  cloth: [0, 0.8], leather: [0, 0.8], stone: [0.02, 1, 1], chisel: [0.015, 1.1], wood: [0, 0.7], rust: [0.008, 1],
};

function pixels(im, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
function arrayTex(im, meta, size, srgb) {
  const { cols, rows } = meta, n = Object.keys(meta.layers).length, src = pixels(im, cols * size, rows * size);
  const out = new Uint8Array(size * size * 4 * n), W = cols * size * 4;
  for (let i = 0; i < n; i++) {
    const ox = (i % cols) * size * 4, oy = Math.floor(i / cols) * size;
    // flip so +v runs up the image
    for (let y = 0; y < size; y++) { const s = (oy + size - 1 - y) * W + ox; out.set(src.subarray(s, s + size * 4), (i * size + y) * size * 4); }
  }
  const t = new THREE.DataArrayTexture(out, size, size, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = cfg.aniso || 1; t.needsUpdate = true;
  return t;
}

const packs = new Map();
let wearTex = null;
function wear() {
  return (wearTex ||= image('fleet/wear.webp').then(im => {
    const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
  }));
}
// Load a layer pack: base path without suffix, its generated table and relief overrides.
export function loadPack(base = 'fleet/surf', meta = LAYERS, relief = RELIEF) {
  const T = tier(), size = !T.maps ? 64 : T.detail ? meta.size : meta.size / 2, key = base + size;
  if (!packs.has(key)) packs.set(key, (async () => {
    const [a, n, r, w] = await Promise.all([image(base + '_a.webp'), T.maps ? image(base + '_n.webp') : null, T.maps ? image(base + '_r.webp') : null, T.maps ? wear() : null]);
    const names = Object.keys(meta.layers), table = names.map(k => { const [i, gain] = meta.layers[k], [d, b, cut] = relief[k] || RELIEF[k] || [0, 1]; return [i, new THREE.Vector4(gain, d, b, cut || 0)]; }).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    const flat = (v) => { const t = new THREE.DataArrayTexture(new Uint8Array(v), 1, 1, 1); t.needsUpdate = true; return t; };
    return {
      base, meta, n: names.length, id: Object.fromEntries(names.map(k => [k, meta.layers[k][0]])),
      u: { tA: { value: arrayTex(a, meta, size, true) }, tN: { value: n ? arrayTex(n, meta, size, false) : flat([128, 128, 255, 255]) }, tR: { value: r ? arrayTex(r, meta, size / 2, false) : flat([128, 0, 0, 255]) }, tW: { value: w }, uL: { value: table } },
    };
  })().catch(e => { packs.delete(key); throw e; }));
  return packs.get(key);
}

// The atlas of scanned props that belongs to one model.
export async function loadScans(path, info) {
  if (!info) return null;
  const T = tier();
  const [a, n] = await Promise.all([tex(path + '_sa.webp', { repeat: false }), T.maps ? tex(path + '_sn.webp', { srgb: false, repeat: false }) : null]);
  return { a, n, cut: !!info.cut };
}

// Shadow caster for models with cut-out foliage.
export function cutDepth(scan) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = sh => {
    sh.uniforms.tSA = { value: scan.a };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx; varying vec3 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = vec3(uv * .125, aFx.w);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSA; varying vec3 vCut;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCut.z > 8.5 && texture2D(tSA, vCut.xy).a < .4) discard;');
  };
  m.customProgramCacheKey = () => 'wcutdepth';
  return m;
}

const VHEAD = `
attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aFx; attribute vec4 aEdge;
varying vec4 vCol; varying vec4 vMat; varying vec4 vFx; varying vec4 vEdge; varying vec2 vSUv; varying vec3 vO; varying vec3 vON; varying vec3 vW;
uniform vec4 uL[NL]; uniform float uChan[8];
`;
const VMAIN = `
vCol = vec4(aCol.rgb * aCol.rgb * (aCol.rgb * .3 + .7), aCol.a);
#ifdef USE_INSTANCING_COLOR
vCol.rgb *= instanceColor;
#endif
int li = int(aMat.x + .5);
vMat = vec4(aMat.x, aMat.y / 255., aMat.z / 255., aMat.w / 255. * 8.);
vFx = vec4(aFx.x / 255., aFx.y / 255., uChan[int(aFx.z + .5)], aFx.w);
vEdge = aEdge; vSUv = uv; vO = position; vON = normal;
`;
const VWORLD = `
{ vec4 wp = vec4(transformed, 1.);
#ifdef USE_INSTANCING
wp = instanceMatrix * wp;
#endif
vW = (modelMatrix * wp).xyz; }
`;

// Share of baked light here, also when the renderer has not been installed.
export const GI = '#ifdef SB_LIGHT\n#define sGi sbGi\n#else\n#define sGi 0.\n#endif';

const FHEAD = (steps, shade) => `
precision highp sampler2DArray;
uniform sampler2DArray tA, tN, tR; uniform sampler2D tW; uniform vec4 uL[NL];
uniform float sTime, sGlow, sFlash; uniform vec3 sSunV, sSunC, sBounce, sRim;
uniform vec4 uK;      // unit scale, wear gain, grime gain, emission gain
uniform vec4 uK2;     // damage, ambient gain, relief gain, rim gain
uniform vec4 uK3;     // ground height, ground grime, dust, direct-light occlusion
uniform vec3 uTint, uDustC, uAmb, uHeat;
varying vec4 vCol; varying vec4 vMat; varying vec4 vFx; varying vec4 vEdge; varying vec2 vSUv; varying vec3 vO; varying vec3 vON; varying vec3 vW;
float sssK = 0.;
${GI}
#ifdef SSCAN
uniform sampler2D tSA, tSN;
#endif
float sHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
#if ${steps} > 0
float sH(vec2 p, float l, vec2 dx, vec2 dy){ return textureGrad(tN, vec3(p, l), dx, dy).b; }
vec4 sMarch(vec2 uv, float l, vec2 go, float steps, vec2 dx, vec2 dy){
  float dt = 1. / steps, t = 0., prev = 0., gap = 1. - sH(uv, l, dx, dy), before = gap;
  if (gap <= .01) return vec4(uv, 0., 1.);
  for (int i = 0; i < ${steps}; i++) {
    if (float(i) >= steps) break;
    prev = t; before = gap; t += dt;
    gap = (1. - sH(uv + go * t, l, dx, dy)) - t;
    if (gap <= 0.) {
      float a = prev, b = t, ga = before, gb = gap;
      #if ${steps} > 8
      for (int k = 0; k < 2; k++) { float m = (a + b) * .5, g = (1. - sH(uv + go * m, l, dx, dy)) - m; if (g > 0.) { a = m; ga = g; } else { b = m; gb = g; } }
      #endif
      t = mix(a, b, clamp(ga / max(ga - gb, 1e-5), 0., 1.));
      return vec4(uv + go * t, t, 1.);
    }
  }
  return vec4(uv + go, 1., 1.);
}
#endif
`;

const FMAP = (steps, shade, cut) => `
int sLi = int(vMat.x + .5); float sL = float(sLi); vec4 LP = uL[sLi];
int kind = int(vFx.w + .5);
vec3 sP = -vViewPosition; float sDist = max(length(sP), 1e-4); vec3 sV = -sP / sDist; vec3 sN = normalize(vNormal);
#ifdef DOUBLE_SIDED
if (!gl_FrontFacing) sN = -sN;
#endif
vec2 sUv = vSUv, dux = dFdx(vSUv), duy = dFdy(vSUv);
vec3 dpx = dFdx(sP), dpy = dFdy(sP); vec4 dex = dFdx(vEdge), dey = dFdy(vEdge);
vec3 gN = cross(dpx, dpy); gN = dot(gN, gN) > 1e-30 ? normalize(gN) : sN;
vec3 r1 = cross(dpy, gN), r2 = cross(gN, dpx);
float gI = dot(dpx, r1); gI = abs(gI) > 1e-24 ? 1. / gI : 0.; r1 *= gI; r2 *= gI;
vec3 gU = r1 * dux.x + r2 * duy.x, gV = r1 * dux.y + r2 * duy.y;
float perM = sqrt(length(gU) * length(gV));
float sEdge = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
float faceW = min(vEdge.x + vEdge.y, vEdge.z + vEdge.w);
float pomLit = 1., pomZ = 0.;
#if ${steps} > 0
float D = LP.y * uK2.z / max(perM, 1e-6);
if (D > 0. && kind != 6) {
  float cs = dot(sN, sV);
  float shift = D * sqrt(max(1. - cs * cs, 0.)) / max(cs, .2) / max(min(length(dpx), length(dpy)), 1e-7);
  D *= smoothstep(1., 3., shift);
  if (D > 0. && cs > .03) {
    vec3 o = -(sV - sN * cs) / max(cs, .22) * D;
    vec2 go = vec2(dot(gU, o), dot(gV, o));
    float st = clamp(floor(shift * .6), 4., ${steps}.);
    vec4 hit = sMarch(sUv, sL, go, st, dux, duy);
    ${cut ? `if (LP.w > .5 && sEdge < length(o)) {
      float leave = 9.;
      for (int i = 0; i < 4; i++) { float rate = dot(r1 * dex[i] + r2 * dey[i], o); if (rate < -1e-6) leave = min(leave, vEdge[i] / -rate); }
      if (hit.z > leave) discard;
    }` : ''}
    sUv = hit.xy; pomZ = hit.z;
    #if ${shade} > 0
    float ls = dot(sN, sSunV);
    if (ls > .05 && pomZ > .04 && shift > 3.) {
      vec3 lo = (sSunV - sN * ls) / max(ls, .2) * D; vec2 tl = vec2(dot(gU, lo), dot(gV, lo));
      for (int i = 1; i <= ${shade}; i++) { float s = float(i) / ${shade}. * pomZ; float over = pomZ - s - (1. - sH(sUv + tl * s, sL, dux, duy)); pomLit = min(pomLit, 1. - clamp(over * 6., 0., 1.) * (1. - float(i) / ${shade + 2}.)); }
      pomLit = mix(.4, 1., pomLit);
    }
    #endif
  }
}
#endif
vec3 alb = vec3(1.), nT = vec3(.5, .5, 1.), rT = vec3(.5, 0., 0.), vTint = vCol.rgb;
#ifdef SSCAN
if (kind >= 8) {
  vec2 auv = sUv * .125, adx = dux * .125, ady = duy * .125;
  vec4 sa = textureGrad(tSA, auv, adx, ady); alb = sa.rgb; vTint = vec3(1.);
  #ifdef SCUT
  #ifdef SB_LIGHT
  if (kind == 9 && sa.a < .45 + (sbDither() - .5) * .3) discard;
  #else
  if (kind == 9 && sa.a < .45) discard;
  #endif
  #endif
  #ifdef SMAPS
  vec3 sn = textureGrad(tSN, auv, adx, ady).rgb; nT.xy = sn.xy; rT.x = sn.z;
  #endif
  LP.z = 1.;
} else
#endif
{
  alb = textureGrad(tA, vec3(sUv, sL), dux, duy).rgb * LP.x;
  #ifdef SMAPS
  nT = textureGrad(tN, vec3(sUv, sL), dux, duy).rgb; rT = textureGrad(tR, vec3(sUv, sL), dux, duy).rgb;
  #endif
}
if (kind == 6 || kind == 7) { alb = vec3(1.); nT = vec3(.5, .5, 1.); rT.x = .5; rT.z = 0.; }
float sRough = vMat.y + (rT.x - .5), sMetal = vMat.z, sEmit = vMat.w * vFx.z * uK.w, sAO = vCol.a;
vec3 base = alb * vTint * uTint;
vec3 emis = vec3(0.);
float unitS = uK.x;
vec3 an = abs(vON); vec2 oUv = (an.x > an.y && an.x > an.z ? vO.zy : an.y > an.z ? vO.xz : vO.xy) / unitS;
vec3 wN = inverseTransformDirection(sN, viewMatrix);
float worn = 0.;
#ifdef SMAPS
vec3 wA = texture2D(tW, oUv * .23).rgb, wB = texture2D(tW, oUv * .91 + .37).rgb;
float nearK = 1. - smoothstep(8., 30., sDist / unitS);
float wS = texture2D(tW, vec2(oUv.x * .31, oUv.y * .12)).b;
#else
vec3 wA = vec3(.5, 0., 0.), wB = wA; float nearK = 0., wS = 0.;
#endif
`;

const FCOLOR = `
if (kind == 6) {
  emis = vCol.rgb * sEmit; base = vCol.rgb * .08; sRough = .35;
} else if (kind == 4 || kind == 5) {
  float ph = sHash(floor(vO.xz / unitS * 1.7) + floor(vO.y / unitS));
  float bl = kind == 4 ? step(.55, fract(sTime * (.6 + ph) + ph * 7.)) : .55 + .45 * sin(sTime * 3. + ph * 6.28);
  bl = mix(.8, bl, sFlash);
  emis = vCol.rgb * sEmit * bl; base = vCol.rgb * .1; sRough = .35;
} else {
  if (kind == 2) {
    #ifndef SMAPS
    rT.y = .15;
    #endif
    emis = mix(vec3(1., .82, .55), vCol.rgb, .35) * rT.y * sEmit;
    #ifdef LITCOL
    emis = alb * vCol.rgb * rT.y * sEmit;
    #endif
  } else emis = vCol.rgb * sEmit;
  float wearK = vFx.x * uK.y, grimeK = vFx.y * uK.z;
  #ifdef SMAPS
  // weathering: blotches, streaks down the sides, grime in cavities and near the ground
  float side = 1. - smoothstep(.4, .8, abs(wN.y)), up = smoothstep(.6, .95, wN.y);
  float blot = smoothstep(.45, .85, wA.r * .7 + wB.r * .3);
  float streak = wS * side;
  float low = uK3.y * (1. - smoothstep(0., (.5 + wA.r) * unitS, vW.y - uK3.x)) * side;
  float dirt = clamp((blot * .35 + streak * .45 + rT.z * .5 + (1. - sAO) * .5) * grimeK + low * grimeK, 0., 1.);
  base *= 1. - dirt * .4; base = mix(base, base * vec3(1., .93, .85), dirt);
  sRough += dirt * .25 + (wA.r - .5) * .18 * (.4 + grimeK);
  sMetal *= 1. - dirt * .5;
  float dust = up * uK3.z * grimeK * smoothstep(.3, .8, wA.r);
  base = mix(base, uDustC, dust * .5); sRough = mix(sRough, .9, dust); sMetal *= 1. - dust * .7;
  // edge wear
  float ww = clamp(faceW * .08, .006 * unitS, .07 * unitS);
  float en = (wB.r - .5) * 1.6 + (wA.r - .5) * 1.2 + wB.g * .8;
  worn = smoothstep(ww, ww * .2, sEdge + en * ww) * wearK;
  worn = clamp(worn * 1.4, 0., 1.);
  float scr = wB.g * wearK * nearK * smoothstep(.4, .7, wA.r);
  if (kind == 1) { worn = 0.; scr = 0.; }
  else if (sMetal > .5) { base = mix(base, base * 1.35 + .05, worn * .7) + scr * .06; sRough = mix(sRough, .25, worn) + scr * .2; }
  else if (wearK > .01) {
    vec3 under = mix(base * 1.3 + .04, vec3(.42, .42, .43), step(.3, vFx.x));
    base = mix(base, under, worn * .85) + scr * .05;
    sMetal = mix(sMetal, .85, worn * step(.3, vFx.x)); sRough = mix(sRough, .35, worn) + scr * .15;
  }
  #endif
  if (uK2.x > 0.) {
    float sc = smoothstep(.95 - uK2.x * .6, 1.35 - uK2.x * .6, wA.r * .6 + wB.r * .4 + wS * .3 + (1. - nT.b) * .15);
    base = mix(base, vec3(.03, .026, .022), sc * .85); sRough = mix(sRough, .9, sc); sMetal *= 1. - sc; emis *= 1. - sc;
    emis += uHeat * sc * smoothstep(.55, .9, wB.r + rT.z * .5) * (.6 + .4 * sin(sTime * 5. + wA.r * 30.));
  }
}
sRough = clamp(sRough, .05, 1.);
diffuseColor.rgb = base;
sssK = kind == 1 || kind == 9 ? 1. : 0.;
`;

const FNORMAL = `
{
  vec3 tU = gU - sN * dot(gU, sN), tV = gV - sN * dot(gV, sN);
  float lu = length(tU), lv = length(tV);
  if (lu > 1e-12 && lv > 1e-12) {
    tU /= lu; tV /= lv;
    vec2 mn = (nT.xy * 2. - 1.) * LP.z;
    normal = normalize(normal + tU * mn.x + tV * mn.y);
  }
  #ifdef SMAPS
  // rounded micro bevels along hard edges
  float bw = min(.012 * unitS, faceW * .15);
  if (sEdge < bw && kind != 6) {
    vec3 tilt = vec3(0.);
    for (int i = 0; i < 4; i++) { float k = 1. - clamp(vEdge[i] / bw, 0., 1.); if (k > 0.) { vec3 g = r1 * dex[i] + r2 * dey[i]; tilt -= g / max(length(g), 1e-9) * k * k; } }
    normal = normalize(normal + tilt * .8);
  }
  #endif
}
`;

const FSSS = `
void RE_Direct_S(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  if (sssK > 0.) {
    float nl = dot(geometryNormal, directLight.direction);
    vec3 w = vec3(.5, .4, .35);
    vec3 wrapped = max(saturate((nl + w) / (1. + w)) - saturate(nl), 0.);
    float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .35))), 4.) * .35;
    reflectedLight.directDiffuse += directLight.color * material.diffuseContribution * RECIPROCAL_PI * (wrapped + back);
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_S
`;

const FLIGHT = `
{
  float occ = sAO * (1. - pomZ * .3) * (1. - rT.z * .3);
  float ambK = mix(uK2.y, 1., sGi);
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ambK + material.diffuseContribution * (sBounce * (.5 - .5 * wN.y) + uAmb * (.75 + .25 * wN.y) * (1. - sGi));
  reflectedLight.indirectSpecular *= ambK;
  float rv = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
  float rim = rv * rv * rv * rv;
  reflectedLight.indirectSpecular += sRim * uK2.w * rim * (.35 + .65 * saturate(dot(normal, sSunV) * .5 + .5)) * (.3 + diffuseColor.rgb);
  if (kind == 1) { reflectedLight.indirectDiffuse += material.diffuseContribution * rv * rv * .25 * (sSunC * .3 + .2); reflectedLight.directSpecular *= .5; }
  if (kind == 3) {
    // a lacquer coat over the paint
    float fr = .04 + .96 * pow(rv, 5.);
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
    reflectedLight.indirectSpecular += min(getIBLRadiance(geometryViewDir, nonPerturbedNormal, .1), vec3(2.)) * fr * .8 * (1. - worn);
    #endif
    vec3 hv = normalize(sSunV + normalize(vViewPosition));
    reflectedLight.directSpecular += sSunC * pow(saturate(dot(nonPerturbedNormal, hv)), 400.) * 2. * (1. - worn);
  }
  if (kind == 7) {
    reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(1.5)) * (.35 + rv);
    reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(6.));
  }
  reflectedLight.indirectSpecular *= mix(1., .5, smoothstep(.6, .95, roughnessFactor) * (1. - metalnessFactor));
  reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ;
  float dk = mix(1., sAO, uK3.w);
  reflectedLight.directDiffuse *= dk; reflectedLight.directSpecular *= dk;
}
`;

const TIERS = [[0, 0, 0], [6, 0, 0], [10, 3, 0], [16, 4, 1]];

// A material for one pack. o: { unit, wear, grime, emit, amb, ambC, relief, rim, ground, low, dust, dustC, dao, side, cut, extra }
// `extra` lets sets splice in more GLSL: { key, uniforms, vhead, vmain, fhead, color, light, out, defs }.
export function surface(pack, o = {}) {
  const T = tier(), [steps, shade, cut0] = TIERS[o.pom ?? T.pom] || TIERS[0], cut = cut0 && o.cut !== false;
  const x = o.extra || {};
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  const u = {
    ...SU, ...pack.u,
    uChan: { value: new Array(8).fill(1) },
    uK: { value: new THREE.Vector4(o.unit ?? 1, o.wear ?? 1, o.grime ?? 1, o.emit ?? 1) },
    uK2: { value: new THREE.Vector4(0, o.amb ?? 1, o.relief ?? 1, o.rim ?? 1) },
    uK3: { value: new THREE.Vector4(o.ground ?? 0, o.low ?? 0, o.dust ?? 0.3, o.dao ?? 0.4) },
    uTint: { value: new THREE.Color(1, 1, 1) }, uDustC: { value: new THREE.Color(o.dustC ?? 0x8a7a68) }, uAmb: { value: new THREE.Color(o.ambC ?? 0) }, uHeat: { value: new THREE.Color(0, 0, 0) },
    ...(x.uniforms || {}),
  };
  mat.userData.u = u; mat.userData.relief = steps > 0; mat.userData.chan = u.uChan.value;
  const sc = o.scan;
  if (sc?.cut) mat.userData.depth = cutDepth(sc);
  if (sc) { u.tSA = { value: sc.a }; u.tSN = { value: sc.n || sc.a }; }
  const defs = `#define NL ${pack.n}\n${T.maps ? '#define SMAPS' : ''}\n${T.detail ? '#define SFULL' : ''}\n${sc ? '#define SSCAN' : ''}\n${sc?.cut ? '#define SCUT' : ''}\n${x.defs || ''}\n`;
  const key = `wsurf${pack.n}|${tierId()}|${steps}${shade}${+!!cut}|${sc ? (sc.cut ? 'c' : 's') : ''}|${x.key || ''}`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + defs + VHEAD + (x.vhead || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMAIN + (x.vmain || ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + VWORLD);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + defs + FHEAD(steps, shade) + (x.fhead || ''))
      .replace('#include <map_fragment>', FMAP(steps, shade, cut) + (x.map || ''))
      .replace('#include <color_fragment>', FCOLOR + (x.color || ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', FNORMAL + (x.normal || ''))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += emis * sGlow;')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FSSS)
      .replace('#include <aomap_fragment>', FLIGHT + (x.light || ''))
      .replace('#include <opaque_fragment>', (x.out || '') + '\n#include <opaque_fragment>');
    if (shade) f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= pomLit;'));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  adopt(mat, 'surf');
  return mat;
}

// Build a BufferGeometry in the layout the shader reads.
export function geometry({ P, N, UV, C, A, F, E, I }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true));
  g.setAttribute('aMat', new THREE.BufferAttribute(A, 4, false));
  g.setAttribute('aFx', new THREE.BufferAttribute(F, 4, false));
  g.setAttribute('aEdge', new THREE.BufferAttribute(E, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
