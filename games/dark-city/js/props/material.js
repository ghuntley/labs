// The one surface shader every prop shares. Each vertex names a row of the surface table, which picks a
// tileable PBR layer or the atlas and says how that surface shines, wears and gathers dirt.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { LAYERS, COLS, SURF, NAMES } from './meta.js';
import { TUNE } from './tuning.js';
import { CLASSES, CLASS_NAMES } from './baked.js';
import { createPages } from './pages.js';

const C = Object.fromEntries(COLS.map((c, i) => [c, i]));
// Baked classes follow the shared surfaces in the table, marked by layer -2.
export const BAKED0 = SURF.length;
const ROWS = [...SURF, ...CLASSES.map(([layer, tile, k, sheen, sss, coat, emit, glow, cut]) => {
  const r = { layer: -2, tile, rough: 0.5, metal: layer, bump: k, depth: 0, wear: 0, kind: 0, vary: 0, tone: 0, sheen, sss, imp: 0, grime: 0, emit, glow, seams: 0, coat, clip: cut };
  return COLS.map(c => r[c]);
})];
export const surf = i => { const r = ROWS[i]; return Object.fromEntries(COLS.map((c, j) => [c, r[j]])); };
export const isAtlas = i => ROWS[i][C.layer] === -1;
export const isGlow = i => ROWS[i][C.glow] > 0;
export const emitOf = i => ROWS[i][C.emit];
export const nameOf = i => NAMES[i] || CLASS_NAMES[i - BAKED0];

// Per tier: layer size, atlas size, relief steps, relief reach in metres, self-shadow taps.
// `bake` scales the maps of baked models; `pages` is how many pages they may fill before older ones are given up.
const TIERS = [null,
  { layer: 256, atlas: 1024, steps: 0, reach: 0, shadow: 0, bake: 1, pages: 1, detail: 0 },
  { layer: 256, atlas: 1024, steps: 10, reach: 6, shadow: 0, bake: 0.5, pages: 3, detail: 0 },
  { layer: 512, atlas: 2048, steps: 18, reach: 10, shadow: 4, rich: true, bake: 1, pages: 4, detail: 3.5 },
  { layer: 512, atlas: 2048, steps: 26, reach: 14, shadow: 6, rich: true, bake: 1, pages: 6, detail: 5 }];

async function pixels(path, w, h) {
  const t = await assets.texture(path, { srgb: false, flip: false, mips: false, max: 8192 });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.drawImage(t.image, 0, 0, w, h);
  assets.release(t);
  const d = g.getImageData(0, 0, w, h).data; c.width = c.height = 0;
  return d;
}

// Two texture arrays carry every layer: colour with roughness in alpha, and normal, height and cavity.
// The shared grime map rides along as one more layer of the second, which keeps the sampler count low.
async function layers(S, aniso) {
  const cols = 6, rows = Math.ceil(LAYERS / cols), W = S * cols, H = S * rows, n = S * S * 4;
  const [c, nm, r, g] = await Promise.all([pixels('props/layers_c.webp', W, H), pixels('props/layers_n.webp', W, H), pixels('props/layers_r.webp', W, H), pixels('props/grime.webp', S, S)]);
  const A = new Uint8Array(n * LAYERS), B = new Uint8Array(n * (LAYERS + 1));
  const u = a => new Uint32Array(a.buffer, a.byteOffset, a.length / 4), c32 = u(c), n32 = u(nm), a32 = u(A), b32 = u(B);
  for (let l = 0; l < LAYERS; l++) {
    const x = (l % cols) * S, y = Math.floor(l / cols) * S;
    for (let j = 0; j < S; j++) {
      const a = (y + S - 1 - j) * W + x, o = (l * S + j) * S;
      a32.set(c32.subarray(a, a + S), o); b32.set(n32.subarray(a, a + S), o);
      for (let i = 0; i < S; i++) { A[(o + i) * 4 + 3] = r[(a + i) * 4]; B[(o + i) * 4 + 3] = r[(a + i) * 4 + 1]; }
    }
  }
  B.set(g, n * LAYERS);
  return [array(A, S, LAYERS, true, aniso), array(B, S, LAYERS + 1, false, aniso)];
}
function array(out, S, count, srgb, aniso) {
  const t = new THREE.DataArrayTexture(out, S, S, count);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function table() {
  const rows = [['layer', 'tile', 'rough', 'metal'], ['bump', 'depth', 'wear', 'kind'], ['vary', 'tone', 'sheen', 'sss'], ['imp', 'grime', 'emit', 'glow'], ['seams', 'coat', 'clip', null]];
  const d = new Float32Array(ROWS.length * rows.length * 4);
  ROWS.forEach((r, i) => rows.forEach((row, j) => row.forEach((c, k) => { d[(i * rows.length + j) * 4 + k] = !c ? 0 : c === 'tile' ? 1 / r[C[c]] : r[C[c]]; })));
  const t = new THREE.DataTexture(d, rows.length, ROWS.length, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}

// Inserts code beside the first anchor found, leaving the anchor itself in place for other patches.
function put(src, anchors, code, before = false) {
  for (const a of [].concat(anchors)) {
    const k = a.startsWith('#') || a.includes(' ') || a.includes(';') ? a : `#include <${a}>`;
    const i = src.indexOf(k);
    if (i >= 0) return before ? src.slice(0, i) + code + '\n' + src.slice(i) : src.slice(0, i + k.length) + '\n' + code + '\n' + src.slice(i + k.length);
  }
  console.warn('props: shader anchor missing', anchors);
  return src;
}

// The surface's row of the table is read per vertex and handed on flat.
const VARY = `varying float vPBare; varying vec2 vPUv; varying vec4 vPSurf; varying vec4 vPEdge; varying vec3 vPObj;
flat varying vec4 pA; flat varying vec4 pB; flat varying vec4 pC; flat varying vec4 pD; flat varying vec4 pE;`;
const VHEAD = `
attribute vec4 pSurf; attribute vec4 pEdge; uniform highp sampler2D tPTab;
${VARY}
`;
// Geometry stripped of these attributes (debris cut from a prop) falls back to plain timber.
const VMAIN = `vPUv = uv; vPSurf = pSurf; vPEdge = pEdge; vPObj = position;
bool pBare = pSurf.w <= 0.0; if (pBare) { vPSurf = vec4(0.0, 1.0, 0.01, 1.0); vPEdge = vec4(16.0); }
vPBare = pBare ? 1.0 : 0.0;
{ int i = int(vPSurf.x + 0.5); pA = texelFetch(tPTab, ivec2(0, i), 0); pB = texelFetch(tPTab, ivec2(1, i), 0); pC = texelFetch(tPTab, ivec2(2, i), 0); pD = texelFetch(tPTab, ivec2(3, i), 0); pE = texelFetch(tPTab, ivec2(4, i), 0); }`;
const GRIME = `vec3 pGrime(vec2 q) { return texture(tPNor, vec3(q, ${LAYERS}.0)).rgb; }`;

const FHEAD = (T, cut) => `
uniform highp sampler2DArray tPCol; uniform highp sampler2DArray tPNor;
uniform highp sampler2DArray tPPgC; uniform highp sampler2DArray tPPgN;
${cut ? 'uniform sampler2D tPAtl;' : ''}
uniform vec4 uPTune3; // detail, baked occlusion, baked occlusion of direct light, recolouring
uniform vec4 uPTune; // relief, wear, grime, glow
uniform vec4 uPTune2; // occlusion, occlusion of direct light, rim, time
uniform float uPOn;
${VARY}
${GRIME}
float pIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float pLayer; vec2 pGx; vec2 pGy;
float pHeight(vec2 q) { return pLayer < 0.0 ? 0.5 : textureGrad(tPNor, vec3(q, pLayer), pGx, pGy).b; }
`;

const surface = (T, cut) => `
pLayer = pA.x; bool pAtl = pLayer < 0.0; bool pBaked = pLayer < -1.5;
vec3 pTint = vec3(1.0);
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
pTint = vColor.rgb;
#endif
if (vPBare > 0.5) pTint = diffuse;
vec2 pUv0 = vPUv * pA.y; pGx = dFdx(pUv0); pGy = dFdy(pUv0);
vec3 pP = -vViewPosition; float pDist = length(pP); vec3 pV = -pP / max(pDist, 1e-5);
vec3 pN = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
vec3 pdx = dFdx(pP), pdy = dFdy(pP);
vec3 pr1 = cross(pdy, pN), pr2 = cross(pN, pdx); float pdet = dot(pdx, pr1);
pdet = abs(pdet) < 1e-14 ? 1e-14 : pdet;
vec3 pgu = (pr1 * pGx.x + pr2 * pGy.x) / pdet, pgv = (pr1 * pGx.y + pr2 * pGy.y) / pdet;
vec2 pgs = max(vec2(length(pgu), length(pgv)), vec2(1e-4)); vec3 pT = pgu / pgs.x, pB_ = pgv / pgs.y;
float pAA = max(length(pdx) + length(pdy), 1e-5);
bool pRound = !pBaked && vPEdge.x < -0.0004; bool pSq = !pBaked && vPSurf.z >= 0.0;
float pAge = vPSurf.w;
vec2 pUv = pUv0; vec2 pOff = vec2(0.0); float pHit = 0.0; float pDep = 0.0;
vec4 pTex = vec4(1.0); vec4 pNm = vec4(0.5); vec3 pCol; float pRough, pMetal, pCav;
float pH = 0.5, pCrest = 0.5; vec2 pMap; float pCoat = pE.y; vec3 pBev = vec3(0.0); float pAO = vPSurf.y;
vec3 pWN = inverseTransformDirection(pN, viewMatrix);
vec3 pG = vec3(0.5); vec3 pGlow; float pEmit = pD.z * (pD.w > 0.5 ? uPOn : 1.0) * uPTune.w;
float pDirect = uPTune2.y * 0.7; vec2 pRx = dFdx(vPUv), pRy = dFdy(vPUv);
if (pBaked) {
${baked(T, cut)}
} else {
${T.steps && !cut ? `
pDep = pAtl ? 0.0 : min(pB.y * uPTune.x, abs(vPSurf.z)) * (1.0 - smoothstep(${(T.reach * 0.6).toFixed(1)}, ${T.reach.toFixed(1)}, pDist));
if (pDep > ${(T.steps > 12 ? 0.0012 : 0.004).toFixed(4)}) {
  float cv = max(dot(pN, pV), 0.0); vec2 dir = -vec2(dot(pV, pT), dot(pV, pB_));
  float n = floor(mix(${T.steps.toFixed(1)}, ${Math.ceil(T.steps * 0.4).toFixed(1)}, cv)); float jit = pIgn(gl_FragCoord.xy) * 0.6;
  bool clips = pE.z > 0.5 && pSq && pDep > 0.004 && ${TUNE.silhouette ? 'true' : 'false'};
  if (pRound) {
    // follow the ray through the shell of a cylinder
    bool alongU = vPEdge.z > 0.5; float Rc = -vPEdge.x; float du = alongU ? dir.y : dir.x, dv = alongU ? dir.x : dir.y;
    float pl = max(length(vec2(du, cv)), 1e-3), c2 = cv / pl, s2 = du / pl;
    float inner = Rc - pDep, disc = inner * inner - Rc * Rc * s2 * s2; bool exits = disc < 0.0;
    float sEnd = min(exits ? 2.0 * Rc * c2 : Rc * c2 - sqrt(disc), pDep * 8.0);
    float st = sEnd / n, s = st * jit, prev = 0.0, gap = 1.0; bool hit = false;
    for (int i = 0; i <= ${T.steps}; i++) {
      vec2 c = vec2(s * s2, Rc - s * c2); float d = Rc - length(c); vec2 q = vec2(Rc * atan(c.x, c.y), dv * s / pl);
      if (alongU) q = q.yx;
      float h = (1.0 - pHeight(pUv0 + q * pgs)) * pDep;
      if (d >= h) { s = mix(prev, s, i == 0 ? 1.0 : gap / max(gap + d - h, 1e-7)); hit = true; break; }
      gap = h - d; prev = s; s += st; if (s > sEnd + st) break;
    }
    vec2 c = vec2(s * s2, Rc - s * c2); pHit = max(Rc - length(c), 0.0); pOff = vec2(Rc * atan(c.x, c.y), dv * s / pl);
    if (alongU) pOff = pOff.yx;
    if (!hit && exits && clips) discard;
  } else {
    vec2 slope = dir / max(cv, 0.25); float st = pDep / n, d = st * jit, prev = 0.0, gap = 1.0;
    for (int i = 0; i <= ${T.steps}; i++) {
      float h = (1.0 - pHeight(pUv0 + slope * d * pgs)) * pDep;
      if (d >= h) { d = mix(prev, d, i == 0 ? 1.0 : gap / max(gap + d - h, 1e-7)); break; }
      gap = h - d; prev = d; d += st;
    }
    pHit = min(d, pDep); pOff = slope * pHit;
    if (clips) { vec4 room = vPEdge - vec4(-pOff.x, pOff.x, -pOff.y, pOff.y); if (min(min(room.x, room.y), min(room.z, room.w)) < -0.0003) discard; }
  }
  pUv = pUv0 + pOff * pgs;
} else pDep = 0.0;` : ''}
if (pAtl) { vec3 q = vec3(pUv, 0.0); pTex = textureGrad(tPPgC, q, pGx, pGy); pNm = textureGrad(tPPgN, q, pGx, pGy); pCol = pTex.rgb * pTint; pRough = pTex.a; pMetal = pNm.a; pCav = pNm.b; pNm.b = 0.5;
  ${cut ? 'pTex.a = textureGrad(tPAtl, pUv, pGx, pGy).a;' : ''} }
else { vec3 q = vec3(pUv, pLayer); pTex = textureGrad(tPCol, q, pGx, pGy); pNm = textureGrad(tPNor, q, pGx, pGy);
  pCol = pTint * max(mix(vec3(1.0), pTex.rgb * 4.0, pC.y), 0.0); pRough = pA.z + (pTex.a - 0.5) * pC.x * 1.6; pMetal = pA.w;
  pCav = mix(1.0, pNm.a, saturate(pB.x * 1.3)); } // smooth finishes have no hollows to speak of
${cut ? 'if (pTex.a < 0.45) discard;' : ''}
pH = pNm.b; pCrest = pH;
pMap = (pNm.xy * 2.0 - 1.0) * pB.x;
float pUp = smoothstep(0.6, 0.95, pWN.y);
vec2 pM = pAtl ? (vPObj.xy + vPObj.z * vec2(0.71, 0.37)) : pUv / pgs;
pG = pGrime(pM * 1.3 + 0.37);
vec3 pG2 = pGrime(pM * 0.31 + 0.11);
pGlow = pCol * pEmit;
if (pD.z > 0.0) {
  // light through cloth and opal glass is strongest face on; embers glow in their hollows
  float facing = saturate(dot(pN, pV));
  if (!pAtl && pC.w > 0.5) pGlow *= 0.55 + 0.6 * facing;
  if (!pAtl && pC.y > 0.9) pGlow *= smoothstep(0.55, 0.15, pH) * 1.6;
  if (pAtl) pGlow *= 1.0 - pMetal;
  pCol *= mix(0.85, pD.z > 2.0 ? 0.3 : 0.6, saturate(pEmit));
}
{
  float imp = pD.x, near = 1.0 - smoothstep(3.0, 9.0, pDist), gloss = 1.0 - smoothstep(0.3, 0.8, pRough);
  // smudges and hairline scratches
  float scr = pG.g * near * imp;
  pRough += ((pG.r - 0.5) * 0.16 + (pG2.r - 0.5) * 0.12) * imp * (0.5 + gloss) + scr * 0.2 * gloss;
  pCol *= 1.0 + (pG2.r - 0.5) * 0.14 * imp * pAge + scr * 0.08 * gloss;
  // dust on upward faces, grime in hollows and about the feet
  float wx = pD.y * uPTune.z * pAge;
  float dust = pUp * wx * smoothstep(0.4, 0.95, pG2.r * 0.8 + pG.r * 0.3) * 0.45;
  pCol = mix(pCol, vec3(0.3, 0.28, 0.25), dust * 0.4); pRough = mix(pRough, 0.92, dust * 0.7); pMetal *= 1.0 - dust * 0.6; pCoat *= 1.0 - dust;
  float foot = (1.0 - smoothstep(0.0, 0.12 + pG2.r * 0.2, vPObj.y)) * step(-0.001, vPObj.y) * (1.0 - pUp);
  float grime = saturate(((1.0 - pAO) * 1.2 + (1.0 - pCav) * 0.9) * wx * (0.6 + pG2.r * 0.8) + foot * wx * 0.4);
  pCol = mix(pCol, pCol * vec3(0.6, 0.54, 0.46), grime * 0.7); pRough = mix(pRough, 0.9, grime * 0.45 * (1.0 - pMetal * 0.5));
  if (pMetal > 0.5) { pCol *= 1.0 - grime * 0.35; pRough += grime * 0.2; }
  // worn edges
  float kind = pB.w, wear = pB.z * uPTune.y * pAge, w = 0.0;
  if (pRound) w = vPEdge.y;
  else {
    vec4 e = max(vPEdge - vec4(-pOff.x, pOff.x, -pOff.y, pOff.y), 0.0);
    float ed = min(min(e.x, e.y), min(e.z, e.w));
    if (ed < 0.1) {
      float ext = min(vPEdge.x + vPEdge.y, vPEdge.z + vPEdge.w);
      float wdt = clamp(ext * 0.08, 0.0015, 0.01) * (0.5 + 0.6 * pAge);
      w = 1.0 - ed / wdt;
      if (pSq) { // a square arris is rounded in the shading
        float bw = clamp(ext * 0.08, 0.0015, 0.008);
        vec4 b = 1.0 - smoothstep(vec4(0.0), vec4(max(bw, pAA)), e);
        pBev = (pT * (b.y - b.x) + pB_ * (b.w - b.z)) * 0.8 * saturate(bw * 2.5 / pAA);
      }
    }
    if (pE.x > 0.0) { // joints between boards and panels
      vec2 ext = vec2(vPEdge.x + vPEdge.y, vPEdge.z + vPEdge.w);
      if (ext.x < 15.0 && ext.y < 15.0 && ext.y > pE.x * 1.6 && ext.x > 0.2) {
        bool boards = pE.x < 0.3;
        vec2 cnt = max(floor(ext / pE.x + 0.5), 1.0); if (boards) cnt.x = 1.0;
        vec2 cell = ext / cnt, q = (vec2(vPEdge.x, vPEdge.z) + pOff) / cell;
        vec2 f = (fract(q + 0.5) - 0.5) * cell, inn = step(0.5, q) * step(q, cnt - 0.5);
        float sw = 0.0012; vec2 g = (1.0 - smoothstep(vec2(sw), vec2(sw + pAA), abs(f))) * inn * saturate(sw * 4.0 / pAA + 0.25);
        float seam = max(g.x, g.y);
        pCol *= 1.0 - 0.65 * seam; pCav *= 1.0 - 0.6 * seam; pMap -= sign(f) * g * 0.7;
        pCol *= 0.93 + 0.14 * fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
      }
    }
  }
  if (w > 0.0 && wear > 0.0) {
    float chip = pGrime(pM * 2.3).b * 0.6 + pG.b * 0.4;
    w = saturate(wear) * smoothstep(0.0, kind > 5.5 || (kind > 1.5 && kind < 2.5) ? 0.12 : 0.4, w * (0.7 + 0.5 * wear) - (1.0 - chip) * 1.25 + (pCrest - 0.5) * 0.4);
    if (kind < 0.5) { pCol = mix(pCol, pCol * 1.5 + 0.025, w * 0.7); pRough = mix(pRough, pRough + 0.12, w); }
    else if (kind < 1.5) { pCol = mix(pCol, mix(pCol * 1.7 + 0.02, vec3(0.3, 0.19, 0.1), 0.55) * (0.75 + 0.5 * chip), w * 0.8); pRough = mix(pRough, 0.72, w); pCoat *= 1.0 - w; }
    else if (kind < 2.5) { pCol = mix(pCol, vec3(0.36, 0.35, 0.34), w * 0.8); pMetal = mix(pMetal, 1.0, w); pRough = mix(pRough, 0.4, w); }
    else if (kind < 3.5) { pCol = mix(pCol, min(pCol * 1.4 + 0.03, vec3(1.0)), w); pRough = mix(pRough, 0.16, w); }
    else if (kind < 4.5) { pCol = mix(pCol, pCol * 1.35 + 0.03, w * 0.5); }
    else if (kind > 5.5) { pCol = mix(pCol, vec3(0.035, 0.03, 0.03), w); pRough = mix(pRough, 0.6, w); pCoat *= 1.0 - w; }
  }
  float lmax = max(pCol.r, max(pCol.g, pCol.b));
  if (lmax > 0.75 && pMetal < 0.5) pCol *= (0.75 + 0.2 * (1.0 - exp(-(lmax - 0.75) / 0.2))) / lmax;
}
}
diffuseColor.rgb = pCol;
`;

// Surfaces with maps of their own. Wear and dirt are in the maps; up close a shared grain is laid over them.
const baked = (T, cut) => `
  vec2 gx = pRx, gy = pRy;
  #ifdef G_TAA
  float bias = exp2(G_LODBIAS); gx *= bias; gy *= bias;
  #endif
  // the frame the maps were baked in: gradients of u and v laid flat on the surface
  float sg = dot(pdx, pr1) < 0.0 ? -1.0 : 1.0;
  vec3 gu = (pr1 * pRx.x + pr2 * pRy.x) * sg, gv = (pr1 * pRx.y + pr2 * pRy.y) * sg;
  float lu = max(max(abs(gu.x), abs(gu.y)), abs(gu.z)), lv = max(max(abs(gv.x), abs(gv.y)), abs(gv.z));
  pT = lu > 0.0 ? normalize(gu / lu) : vec3(0.0); pB_ = lv > 0.0 ? normalize(gv / lv) : vec3(0.0);
  vec3 q = vec3(vPUv, floor(vPEdge.x + 0.5));
  pTex = textureGrad(tPPgC, q, gx, gy); pNm = textureGrad(tPPgN, q, gx, gy);
  pCol = pTex.rgb; pRough = pTex.a; pAO = pNm.b; pMetal = pNm.a; pCav = 1.0;
  ${cut ? `pMetal = 0.0;
  #ifdef G_TAA
  if (!gCover(pNm.a, 0.45)) discard;
  #else
  if (pNm.a < 0.45) discard;
  #endif` : ''}
  pMap = pNm.xy * 2.0 - 1.0;
  if (vPEdge.z > 0.5) {
    float l = dot(pCol, vec3(0.2126, 0.7152, 0.0722)) / vPSurf.z;
    pCol = pTint * min(l, 3.0);
    pCol = mix(pTex.rgb, pCol, uPTune3.w);
  } else pCol *= pTint;
  ${T.detail && !cut ? `float near = (1.0 - smoothstep(${(T.detail * 0.4).toFixed(2)}, ${T.detail.toFixed(2)}, pDist)) * pB.x * uPTune3.x;
  if (near > 0.01 && pA.w >= 0.0) {
    float k = vPEdge.y * pA.y; vec3 d = vec3(vPUv * k, pA.w);
    vec4 dc = textureGrad(tPCol, d, gx * k, gy * k); vec4 dn = textureGrad(tPNor, d, gx * k, gy * k);
    pMap += (dn.xy * 2.0 - 1.0) * near;
    pCol *= mix(1.0, clamp(dot(dc.rgb, vec3(0.333)) * 4.0, 0.6, 1.5), near * 0.6);
    pRough += (dc.a - 0.5) * 0.25 * near;
  }` : ''}
  pG.r = 0.5 + (pRough - 0.4) * 0.5;
  pCoat *= 1.0 - smoothstep(0.35, 0.6, pRough);
  pGlow = pCol * pEmit;
  if (pD.z > 0.0) {
    float facing = saturate(dot(pN, pV));
    if (pC.w > 0.5) pGlow *= 0.55 + 0.6 * facing;
    pGlow *= (1.0 - pMetal) * mix(0.6, 1.0, pAO);
    pCol *= mix(0.85, pD.z > 2.0 ? 0.3 : 0.6, saturate(pEmit));
  }
  float lmax = max(pCol.r, max(pCol.g, pCol.b));
  if (lmax > 0.8 && pMetal < 0.5) pCol *= (0.8 + 0.15 * (1.0 - exp(-(lmax - 0.8) / 0.15))) / lmax;
  pAO = mix(1.0, pAO, uPTune3.y); pDirect = uPTune3.z;
`;

// Wraps whatever direct lighting the renderer installed: relief shadows itself, light scatters under the
// surface and cloth catches a soft sheen.
const direct = (T, host) => `
vec3 pSSS = vec3(0.0); float pTrans = 0.0; float pSheen = 0.0; vec3 pSheenC = vec3(0.0);
float pSD = 0.0; float pSHit = 0.0; vec2 pSUv; vec2 pSgs; vec3 pST; vec3 pSB; vec3 pSN; int pSCount = 0;
void RE_Direct_Props(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  IncidentLight l = directLight;
  ${T.shadow && TUNE.selfShadow ? `if (pSD > 0.003 && pSCount < 3 && dot(l.color, l.color) > 1e-4) {
    float cl = dot(l.direction, pSN);
    if (cl > 0.03) { pSCount++;
      vec2 sl = vec2(dot(l.direction, pST), dot(l.direction, pSB)) / max(cl, 0.2); float occ = 0.0, st = pSHit / ${T.shadow.toFixed(1)};
      for (int i = 1; i <= ${T.shadow}; i++) { float r = st * float(i); float h = (1.0 - pHeight(pSUv + sl * r * pSgs)) * pSD;
        occ = max(occ, ((pSHit - r) - h) / pSD * (1.0 - float(i) / ${(T.shadow + 2).toFixed(1)})); }
      l.color *= 1.0 - saturate(occ * 5.0) * 0.8; } }` : ''}
  ${host ? 'gDirect' : 'RE_Direct'}(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, l.direction);
  if (pTrans > 0.0) {
    vec3 wrap = max(saturate((vec3(nl) + pSSS) / ((1.0 + pSSS) * (1.0 + pSSS))) - saturate(nl), 0.0);
    vec3 Hh = normalize(l.direction + geometryNormal * 0.4);
    float tr = pow(saturate(dot(geometryViewDir, -Hh)), 4.0) * 0.6 + saturate(-nl) * 0.2;
    reflectedLight.directDiffuse += directLight.color * (wrap + tr * pTrans) * material.diffuseColor * RECIPROCAL_PI;
  }
  if (pSheen > 0.0) {
    vec3 Hh = normalize(l.direction + geometryViewDir); float s = 1.0 - saturate(dot(geometryNormal, Hh));
    reflectedLight.directDiffuse += l.color * saturate(nl) * pSheenC * (s * s * s * s) * 1.2 * RECIPROCAL_PI;
  }
}
${host ? '' : '#undef RE_Direct'}
#define ${host ? 'gDirect' : 'RE_Direct'} RE_Direct_Props
`;

const LIGHT = `
{ float dull = mix(1.0, 0.55, pC.z);
  material.specularColor *= dull; material.specularF90 *= dull;
  #ifdef USE_CLEARCOAT
  material.clearcoat = pCoat; material.clearcoatRoughness = clamp(0.08 + (pG.r - 0.3) * 0.2, 0.05, 0.4);
  #endif
  if (pC.w > 0.0) { pSSS = vec3(0.5, 0.32, 0.2) * pC.w; pTrans = pC.w * (pC.z > 0.0 || pA.z > 0.4 ? 0.6 : 0.12); }
  pSheen = pC.z; pSheenC = (pCol * 1.6 + 0.03) * pC.z;
  if (!pRound) { pSD = pDep; pSHit = pHit; pSUv = pUv; pSgs = pgs; pST = pT; pSB = pB_; pSN = pN; } }
`;

// Under the game's renderer, occlusion and rim light go through its own channels.
const HOSTED = `
{ gAO *= (pBaked ? pAO : mix(1.0, pAO, uPTune2.x)) * mix(1.0, pCav, pB.y > 0.004 ? 0.8 : 0.45); gRimK = uPTune2.z * (1.0 + pSheen) * (1.0 - pMetal); }
`;
const HOSTED_AFTER = `
{ float d = mix(1.0, (pBaked ? pAO : mix(1.0, pAO, uPTune2.x)) * mix(1.0, pCav, 0.5), pDirect);
  reflectedLight.directDiffuse *= d; reflectedLight.directSpecular *= d;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect *= d;
  #endif
  float fr = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
  vec3 amb = reflectedLight.indirectDiffuse / max(material.diffuseColor, vec3(0.02));
  reflectedLight.indirectDiffuse += min(amb, vec3(4.0)) * fr * pSheenC * 0.5; }
`;

const OCCLUDE = `
{ float ao = (pBaked ? pAO : mix(1.0, pAO, uPTune2.x)) * mix(1.0, pCav, pB.y > 0.004 ? 0.8 : 0.45);
  reflectedLight.indirectDiffuse *= ao;
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(nv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao);
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= ao; clearcoatSpecularDirect *= mix(1.0, pAO, uPTune2.y);
  #endif
  float d = mix(1.0, ao, pBaked ? pDirect : uPTune2.y);
  reflectedLight.directDiffuse *= d; reflectedLight.directSpecular *= d;
  // cloth and outlines pick up a little of the surrounding light
  float fr = pow(1.0 - nv, 3.0);
  vec3 amb = reflectedLight.indirectDiffuse / max(material.diffuseColor, vec3(0.02));
  reflectedLight.indirectDiffuse += min(amb, vec3(4.0)) * fr * (pSheenC * 0.5 + (pCol + 0.02) * uPTune2.z * (1.0 - pMetal)); }
`;

export async function createMaterials(R) {
  const level = R.q?.level ?? 2, T = TIERS[Math.min(level, 4)];
  const owned = [], keep = x => (owned.push(x), x);
  const extend = (m, key, fn) => {
    if (R.extend) { const r = R.extend(m, key, fn, { shadow: false, reserve: 5 }); return r || m; }
    m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m;
  };
  const shadows = (R.q?.shadows ?? 1) > 0;
  const api = { level, shadows, owned, dispose() { owned.forEach(o => (o.isTexture ? assets.release(o) : o.dispose())); owned.length = 0; } };

  if (!T) { // flat colours for software rendering
    const flat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const lit = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    const glass = keep(new THREE.MeshBasicMaterial({ color: 0x8090a0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    const mirror = keep(new THREE.MeshLambertMaterial({ color: 0x8890a0 }));
    flat.name = 'props';
    return Object.assign(api, { simple: true, get: g => (g === 'e' ? lit : g === 'm' ? mirror : 'gfw'.includes(g) ? glass : flat), glow: on => (on > 0.5 ? lit : flat), tick() {} });
  }

  const aniso = Math.min(level > 2 ? 8 : 4, R.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const tx = (p, o) => assets.texture('props/' + p, o).then(t => { t.anisotropy = aniso; return keep(t); });
  const [[col, nor], atl, pages] = await Promise.all([
    layers(T.layer, aniso).then(a => a.map(keep)),
    tx('atlas.webp', { max: T.atlas / 2 }),
    createPages(R, { size: T.atlas, first: 1, start: 1, max: T.pages, aniso, legacy: ['props/atlas.webp', 'props/atlas_n.webp', 'props/atlas_m.webp'] }).then(keep)]);
  const U = v => ({ value: v });
  const shared = { tPCol: U(col), tPNor: U(nor), tPAtl: U(atl), tPPgC: pages.uA, tPPgN: pages.uB, tPTab: U(keep(table())),
    uPTune: U(new THREE.Vector4()), uPTune2: U(new THREE.Vector4()), uPTune3: U(new THREE.Vector4()) };
  const tick = (t = 0) => {
    pages.flush();
    shared.uPTune3.value.set(TUNE.detailScale, TUNE.bakedAO, TUNE.bakedAODirect, TUNE.recolor);
    shared.uPTune.value.set(TUNE.relief ? TUNE.reliefScale : 0, TUNE.wearScale, TUNE.grimeScale, TUNE.glowScale);
    shared.uPTune2.value.set(TUNE.aoStrength, TUNE.aoDirect, TUNE.rim, t);
  };
  tick();

  const make = (cut, on) => {
    // `color` is ignored by the shader; the renderer's bounce bake reads it as the average albedo
    const P = { vertexColors: true, roughness: 0.6, metalness: 0, color: new THREE.Color(0.16, 0.12, 0.09) };
    if (cut) P.side = THREE.DoubleSide;
    const m = T.rich && !cut ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: 1, clearcoatRoughness: 0.1 }) : new THREE.MeshStandardMaterial(P);
    m.name = cut ? 'props_cutout' : 'props';
    m.userData.props = true;
    const uOn = U(on);
    const out = extend(m, `props${cut ? 'c' : 'o'}${level}${TUNE.silhouette ? 's' : ''}${TUNE.selfShadow ? 'h' : ''}`, s => {
      if (s.shadowPass) return;
      Object.assign(s.uniforms, shared, { uPOn: uOn });
      s.vertexShader = put(put(s.vertexShader, 'common', VHEAD), ['begin_vertex', 'project_vertex'], VMAIN, false);
      let f = s.fragmentShader;
      const host = f.includes('void gDirect(') && f.includes('float gAO') && f.includes('float gRimK');
      f = put(f, 'common', FHEAD(T, cut));
      const wrap = direct(cut ? { shadow: 0 } : T, host);
      if (host) { // after the end of the renderer's own lighting function
        let i = f.indexOf('{', f.indexOf('void gDirect(')), depth = 0;
        for (; i < f.length; i++) { if (f[i] === '{') depth++; else if (f[i] === '}' && !--depth) break; }
        f = f.slice(0, i + 1) + '\n' + wrap + '\n' + f.slice(i + 1);
      } else f = put(f, ['lights_physical_pars_fragment'], wrap);
      f = put(f, ['color_fragment', 'alphamap_fragment'], surface(T, cut));
      f = put(f, 'roughnessmap_fragment', 'roughnessFactor = clamp(pRough, 0.05, 1.0);');
      f = put(f, 'metalnessmap_fragment', 'metalnessFactor = pMetal;');
      f = put(f, 'normal_fragment_maps', `{ vec3 mn = vec3(pMap, sqrt(max(0.05, 1.0 - dot(pMap, pMap)))); normal = normalize(pT * mn.x + pB_ * mn.y + pN * mn.z + pBev); }`);
      f = put(f, 'emissivemap_fragment', 'totalEmissiveRadiance += pGlow;');
      f = put(f, 'lights_physical_fragment', LIGHT);
      if (host) { f = put(f, 'lights_fragment_begin', HOSTED, true); f = put(f, ['aomap_fragment', 'lights_fragment_end'], HOSTED_AFTER); }
      else f = put(f, ['aomap_fragment', 'lights_fragment_end'], OCCLUDE);
      s.fragmentShader = f;
    });
    out.userData.props = true;
    return keep(out);
  };

  const glass = (kind) => {
    const o = { g: [0.1, 0.06, 0.0], f: [0.62, 0.45, 0.5], w: [0.22, 0.04, 0.12] }[kind];
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o[1], metalness: 0, transparent: true, depthWrite: false, side: kind === 'w' ? THREE.FrontSide : THREE.DoubleSide });
    m.name = 'props_glass_' + kind; m.userData.props = true; m.userData.noShadow = true; m.forceSinglePass = true;
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    return keep(extend(m, 'propsglass' + kind, s => {
      if (s.shadowPass) return;
      s.uniforms.tPNor = shared.tPNor;
      s.vertexShader = put(put(s.vertexShader, 'common', 'varying vec3 vPObj;'), 'begin_vertex', 'vPObj = position;');
      let f = put(s.fragmentShader, 'common', 'uniform highp sampler2DArray tPNor; varying vec3 vPObj;' + GRIME);
      f = put(f, 'color_fragment', `vec3 gTint = diffuseColor.rgb; vec3 gG = pGrime((vPObj.xy + vPObj.zy * 0.7) * 2.1);
        float gDirt = smoothstep(0.55, 1.0, gG.r); float gBody = ${o[0].toFixed(2)} + (1.0 - dot(gTint, vec3(0.333))) * 0.35;
        diffuseColor.rgb = gTint * (${o[2].toFixed(2)} + gBody * 0.6 + gDirt * 0.1);`);
      f = put(f, 'roughnessmap_fragment', `roughnessFactor = ${o[1].toFixed(2)} + gDirt * 0.15 + gG.g * 0.1;`);
      if (kind !== 'g') f = put(f, 'normal_fragment_maps', `normal = normalize(normal + (pGrime((vPObj.xz + vPObj.y) * ${kind === 'w' ? '1.5' : '9.0'}) - 0.5) * ${kind === 'w' ? '0.12' : '0.5'});`);
      f = f.replace('#include <opaque_fragment>', `{ float F = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        gl_FragColor = vec4(totalDiffuse + totalSpecular + totalEmissiveRadiance, clamp(F + gBody + gDirt * 0.08, 0.0, 0.95)); }`);
      f = f.replace('#include <premultiplied_alpha_fragment>', '');
      f = f.replace('#include <fog_fragment>', 'vec3 pPre = gl_FragColor.rgb;\n#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(pPre, gl_FragColor.rgb, gl_FragColor.a);\n#endif');
      s.fragmentShader = f;
    }));
  };

  const mats = { o: make(false, 1), c: make(true, 1), g: glass('g'), f: glass('f'), w: glass('w') };
  // cut-out leaves and grilles cast their own shapes
  const depth = keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atl, alphaTest: 0.45, side: THREE.DoubleSide }));
  const dist = keep(new THREE.MeshDistanceMaterial({ map: atl, alphaTest: 0.45, side: THREE.DoubleSide }));
  // one pair serves both kinds: baked cut-outs keep their coverage in the pages
  const clip = (m, key) => {
    m.onBeforeCompile = s => {
      s.uniforms.tPPgN = shared.tPPgN;
      s.vertexShader = put(put(s.vertexShader, 'common', 'attribute vec4 pSurf; attribute vec4 pEdge; varying vec4 vPCut;'), 'begin_vertex', `vPCut = vec4(uv, floor(pEdge.x + 0.5), pSurf.x > ${(BAKED0 - 0.5).toFixed(1)} ? 1.0 : 0.0);`);
      s.fragmentShader = put(put(s.fragmentShader, 'common', 'uniform highp sampler2DArray tPPgN; varying vec4 vPCut;'), 'alphatest_fragment', 'if (vPCut.w > 0.5) diffuseColor.a = texture(tPPgN, vPCut.xyz).a;', true);
    };
    m.customProgramCacheKey = () => key; return m;
  };
  clip(depth, 'propsdepth'); clip(dist, 'propsdist');
  let mirror = null;
  try { mirror = R.material?.('mirror'); } catch { mirror = null; }
  if (!mirror || mirror.metalness === 0) mirror = keep(new THREE.MeshStandardMaterial({ color: 0xb8c0c4, roughness: 0.06, metalness: 1 }));
  mats.m = mirror;
  const levels = new Map([[8, mats.o]]);
  return Object.assign(api, {
    simple: false, tick, uniforms: shared, depth, dist, pages, bakeScale: T.bake,
    get: g => mats[g] || mats.o,
    // switchable light comes in a few shared steps of brightness
    glow(on) {
      const k = Math.max(0, Math.min(16, Math.round(on * 8)));
      if (!levels.has(k)) levels.set(k, make(false, k / 8));
      return levels.get(k);
    },
  });
}
