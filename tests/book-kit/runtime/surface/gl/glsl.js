// GLSL of the surface family. Everything here is in world space and independent of the lighting
// that consumes it. `sfEval()` fills the globals `sf*`; adapters in index.js hand them on.
//
// sfG  0 time, metres per pixel at 1 m, relief scale, debug view
//      1 wear, dirt, dust, streak scales
//      2 wet, snow, rain, moss of the environment
//      3 ground height, imperfection scale, macro scale, weather default
//      4 dirt colour, spare
//      5 dust colour, environment dust
//      6 projection z terms for depth output (m10, m14, m11, m15)
// sfM  0 tint.rgb, roughness shift          1 uv scale xy, offset zw
//      2 cos, sin of rotation, normal, ao   3 depth, reach, shadow, metal override
//      4 wear, dirt, streak, dust           5 imperfect, macro, style, chip
//      6 under.rgb, has under               7 under rough, under metal, porous, mossy
//      8 wet, puddles, rain, snow           9 moss, weather, maskB, const metal
//     10 height quantiles                  11 mean height, seed, metal in aux, ground override
//     12 emissive.rgb, has emission map    13 mean albedo, loaded
//     14 dirt colour, has                  15 dust colour, has
//     16 sheen, scatter, world scale, cut allowed
//     17 layer tint, layer amount          18 layer uv scale xy, by, sharpness
//     19 layer rough shift, metal, mean height, metal in aux
//     20 mean roughness, depth offset reach, cut reach, bevel
//     21 nominal depth (kept when relief is off), rustiness of exposed metal, flank unrolling, cells rotate
//     22 bays per tile (0 = plain tiling), three cuts across v (2 = unused)
//        or, for courses: bands per tile, blocks per band (0 = slide freely), stagger of odd bands, tone variation
//     21.w 1 when stochastic cells rotate
//     18 holds layer uv per base uv

import { f, v3 } from './common.js';
import { reliefPars, shadowPars } from './relief.js';
export const NG = 7, NM = 23;

export function vertexPars(o) {
  return /* glsl */`
attribute vec4 mask;
${o.kit ? '' : 'varying vec2 vSfUv; varying vec3 vSfW;'} varying vec3 vSfN; varying vec4 vSfMask;
${o.lite ? '' : `attribute vec4 relief0; attribute vec4 relief1; attribute vec4 relief2;
varying vec4 vSf0; varying vec4 vSf1; varying vec4 vSf2;`}
${o.local ? 'varying vec3 vSfL; varying vec3 vSfLN;' : ''}
${o.vcol ? '#if !defined( USE_COLOR ) && !defined( USE_COLOR_ALPHA )\nattribute vec3 color;\n#endif\nvarying vec3 vSfC;' : ''}
`;
}

export const vertexMain = o => /* glsl */`
{
  mat4 sfMW = modelMatrix;
  #ifdef USE_BATCHING
  sfMW = modelMatrix * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
  sfMW = modelMatrix * instanceMatrix;
  #endif
  mat3 sfR = mat3(sfMW);
  ${o.kit ? '' : 'vSfW = (sfMW * vec4(transformed, 1.0)).xyz;'}
  vec3 sfS = max(vec3(length(sfR[0]), length(sfR[1]), length(sfR[2])), vec3(1e-6));
  vSfN = normalize(sfR * (objectNormal / (sfS * sfS)));
  ${o.kit ? '' : 'vSfUv = uv;'} vSfMask = mask;
  ${o.vcol ? 'vSfC = color.rgb;' : ''}
  ${o.local ? `vSfL = transformed * sfS; vSfLN = objectNormal;
  #ifdef USE_INSTANCING
  vSfL += fract(sin(vec3(float(gl_InstanceID) + 1.0) * vec3(12.9898, 78.233, 37.719)) * 43758.5453) * 13.0;
  #endif` : ''}
  ${o.lite ? '' : `
  float sfK = (sfS.x + sfS.y + sfS.z) / 3.0;
  vSf0 = relief0; vSf1 = relief1; vSf2 = relief2;
  if (relief2.w == 0.0 || (relief2 == vec4(0.0, 0.0, 0.0, 1.0) && relief0 == vec4(0.0, 0.0, 0.0, 1.0))) vSf2 = vec4(30.0, 30.0, 30.0, 0.0);
  else {
    vSf2.xyz = mix(relief2.xyz * sfK, relief2.xyz, step(29.0, relief2.xyz));
    if (relief2.w < 0.0) {
      mat3 S = mat3(relief0.x, relief0.w, relief1.x, relief0.w, relief0.y, relief1.y, relief1.x, relief1.y, relief0.z);
      mat3 Q = mat3(sfR[0] / sfS.x, sfR[1] / sfS.y, sfR[2] / sfS.z);
      S = Q * S * transpose(Q) / sfK;
      vSf0 = vec4(S[0][0], S[1][1], S[2][2], S[0][1]); vSf1 = vec4(S[0][2], S[1][2], relief1.z, relief1.w / sfK); vSf2.w = -1.0 - max(-1.0 - relief2.w, 0.0) * sfK;
    } else { vSf0 = mix(relief0 * sfK, relief0, step(29.0, relief0)); vSf2.w = relief2.w * sfK; }
  }`}
}`;

const COMMON = /* glsl */`
uniform vec4 sfG[${NG}];
uniform vec4 sfM[${NM}];
uniform sampler2D sfA;
varying vec3 vSfN; varying vec4 vSfMask;
float sfJit = -1.0;

vec3 sfAlb, sfN, sfNg, sfP, sfEmit; float sfRough, sfMetal, sfAO, sfAlpha, sfTravel, sfSpec, sfWaterK;
float sfLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float sfSat(float x){ return clamp(x, 0.0, 1.0); }
vec3 sfNorm(vec3 v, vec3 d){ float l = dot(v, v); return l > 1e-20 ? v * inversesqrt(l) : d; }
vec2 sfHash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
mat2 sfRot(){ return mat2(sfM[2].x, sfM[2].y, -sfM[2].y, sfM[2].x); }
vec2 sfTile(vec2 uv){ return sfRot() * ((uv + sfM[1].zw) * sfM[1].xy); }
`;

// ---------------------------------------------------------------- min tier
const VARY = o => (o.kit ? '#define vSfUv vKitUv\n#define vSfW vKitWorld\n' : 'varying vec2 vSfUv; varying vec3 vSfW;\n');

export function litePars(o) {
  return VARY(o) + COMMON + (o.vcol ? 'varying vec3 vSfC;\n' : '') + /* glsl */`
void sfEval(vec3 V, float face){
  sfNg = sfNorm(vSfN, vec3(0.0, 1.0, 0.0)) * face; sfN = sfNg; sfP = vSfW;
  ${o.tri ? `vec3 an = abs(sfNg); vec2 uv = (an.y > max(an.x, an.z) ? vSfW.xz : an.x > an.z ? vec2(vSfW.z, -vSfW.y) : vec2(vSfW.x, -vSfW.y)) * sfM[16].z;` : 'vec2 uv = sfTile(vSfUv);'}
  vec4 a = texture2D(sfA, uv);
  sfAlb = mix(sfM[13].rgb, a.rgb * sfM[0].rgb, sfM[13].w);
  ${o.vcol ? 'sfAlb *= vSfC;' : ''}
  sfAlpha = ${o.alpha ? 'a.a' : '1.0'};
  ${o.alpha ? 'if (sfAlpha < 0.5) discard;' : ''}
  float wk = sfM[9].y < 0.0 ? sfG[3].w : sfM[9].y;
  float wet = max(sfM[8].x, sfG[2].x * wk), snow = max(sfM[8].w, sfG[2].y * wk) * smoothstep(0.4, 0.8, sfNg.y);
  sfAlb *= (1.0 - 0.25 * vSfMask.g * sfM[4].y) * mix(1.0, 0.6, wet * sfM[7].z);
  sfAlb = mix(sfAlb, vec3(0.82, 0.85, 0.9), snow);
  sfRough = mix(clamp(sfM[20].x + sfM[0].w, 0.05, 1.0), 0.3, wet * 0.7);
  sfMetal = sfM[3].w >= 0.0 ? sfM[3].w : sfM[9].w;
  sfAO = vSfMask.a; sfEmit = sfM[12].w > 0.5 ? vec3(0.0) : sfAlb * sfM[12].rgb;
  sfTravel = 0.0; sfSpec = 1.0; sfWaterK = 0.0;
}
float sfShadow(vec3 L){ return 1.0; }
`;
}


// ---------------------------------------------------------------- full
export function fullPars(T, K, o) {
  const L = T.level, stoch = o.stoch && T.stochastic > 0 ? 1 : 0, hi = L >= 2;
  return VARY(o) + COMMON + /* glsl */`
uniform sampler2D sfT, sfH, sfD, sfNoise;
varying vec4 vSf0; varying vec4 vSf1; varying vec4 vSf2;
${o.local ? 'varying vec3 vSfL; varying vec3 vSfLN;' : ''}
${o.vcol ? 'varying vec3 vSfC;' : ''}
${o.emit ? 'uniform sampler2D sfE;' : ''}
${o.layer ? 'uniform sampler2D sfA2, sfT2, sfH2;' : ''}

vec3 sfJu = vec3(0.0), sfJv = vec3(0.0), sfN0 = vec3(0.0, 1.0, 0.0), sfBend = vec3(0.0);
vec2 sfUv = vec2(0.0), sfDx = vec2(0.0), sfDy = vec2(0.0);
float sfDepth = 0.0, sfHit = 1.0, sfLod = 0.0, sfAmt = 0.0, sfShK = 0.0, sfLevel = -1.0;
vec4 sfE0 = vec4(30.0);
vec3 sfDbg = vec3(0.0);

vec2 sfMap(vec3 d){ return vec2(dot(sfJu, d), dot(sfJv, d)); }
// Height below which this share of the surface lies.
float sfLevelOf(float s){
  vec4 q = sfM[10];
  if (s <= 0.0) return -1.0;
  if (s < 0.1) return q.x * s * 10.0;
  if (s < 0.35) return mix(q.x, q.y, (s - 0.1) * 4.0);
  if (s < 0.65) return mix(q.y, q.z, (s - 0.35) * 3.3333);
  if (s < 0.95) return mix(q.z, q.w, (s - 0.65) * 3.3333);
  return mix(q.w, 1.1, sfSat((s - 0.95) * 20.0));
}
vec3 sfUnpack(vec2 t){ vec2 xy = t * 2.0 - 1.0; return vec3(xy, sqrt(max(1.0 - dot(xy, xy), 0.02))); }
vec2 sfPlane(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y); }

${stoch ? `// Hex tiling (after Mikkelsen 2022), keeping the two strongest cells.
mat2 sfRa = mat2(1.0), sfRb = mat2(1.0); vec2 sfOa = vec2(0.0), sfOb = vec2(0.0); float sfWb = 0.0;
void sfCell(vec2 id, out mat2 R, out vec2 O){
  float a = sfHash2(id + sfM[11].y * 91.7).x * 6.2831853 * sfM[21].w, c = cos(a), s = sin(a); R = mat2(c, s, -s, c);
  O = sfHash2(id * 1.37 + 17.3 + sfM[11].y * 7.0);
}
void sfHex(vec2 uv){
  vec2 sk = mat2(1.0, 0.0, -0.57735027, 1.15470054) * (uv * ${f(K.hexCells * 1.6)});
  vec2 b = floor(sk); vec3 t = vec3(fract(sk), 0.0); t.z = 1.0 - t.x - t.y;
  float s = step(0.0, -t.z), s2 = 2.0 * s - 1.0;
  vec3 w = vec3(-t.z * s2, s - t.y * s2, s - t.x * s2);
  vec2 i1 = b + vec2(s, s), i2 = b + vec2(s, 1.0 - s), i3 = b + vec2(1.0 - s, s), q;
  if (w.y > w.x) { w.xy = w.yx; q = i1; i1 = i2; i2 = q; }
  if (w.z > w.x) { w.xz = w.zx; q = i1; i1 = i3; i3 = q; }
  if (w.z > w.y) { w.yz = w.zy; q = i2; i2 = i3; i3 = q; }
  sfCell(i1, sfRa, sfOa); sfCell(i2, sfRb, sfOb);
  // Removing the third share keeps the result continuous when the two weaker cells trade places.
  float wa = w.x - w.z, wb = w.y - w.z;
  sfWb = 0.5 * smoothstep(0.2, 0.5, wb / max(wa + wb, 1e-4));
}
float sfHexMix(float ha, float hb){ return sfWb <= 0.0 ? 0.0 : sfSat(0.5 + (sfWb - 0.5) * 2.2 + (hb - ha) * 1.6 * smoothstep(0.0, 0.2, sfWb)); }
float sfRawH(vec2 uv, float lod){
  float a = textureLod(sfH, sfRa * uv + sfOa, lod).r;
  ${T.stochastic > 1 ? 'if (sfWb > 0.02) { float b = textureLod(sfH, sfRb * uv + sfOb, lod).r; return mix(a, b, sfHexMix(a, b)); }' : ''}
  return a;
}
` : o.courses ? `// Masonry laid on an exact grid. Every block, or every band of blocks, is dealt afresh from the tile,
// cut along the middle of its joints, so no repeat shows.
// -> offset to add to uv, and a random pair for the block
vec4 sfDeal(vec2 uv){
  vec4 L = sfM[22];
  float row = floor(uv.y * L.x);
  if (L.y < 0.5) {
    vec2 h = sfHash2(vec2(row, 17.0) + sfM[11].y * 57.0);
    return vec4(h.x, (floor(h.y * L.x) - mod(row, L.x)) / L.x, 0.5, 0.5);
  }
  float st = mod(row, 2.0) * L.z, col = floor(uv.x * L.y - st);
  vec2 h = sfHash2(vec2(col, row) + sfM[11].y * 57.0);
  vec2 g = sfHash2(vec2(col, row) * 1.31 + 41.7 + sfM[11].y * 13.0);
  float r2 = floor(h.x * L.x), c2 = floor(h.y * L.y);
  return vec4((c2 + mod(r2, 2.0) * L.z - col - st) / L.y, (r2 - mod(row, L.x)) / L.x, g);
}
float sfRawH(vec2 uv, float lod){ return textureLod(sfH, uv + sfDeal(uv).xy, lod).r; }
` : `// Interchangeable bays of a panelled wall, reshuffled cell by cell. Cells meet on structural seams.
vec2 sfBay(vec2 uv){
  float n = sfM[22].x, b = floor(uv.x * n), v = fract(uv.y);
  float row = step(sfM[22].y, v) + step(sfM[22].z, v) + step(sfM[22].w, v);
  vec2 id = vec2(b, floor(uv.y) * 4.0 + row) + sfM[11].y * 57.0;
  vec2 h = sfHash2(id);
  // the main field favours the first, plainer bay so that the busier ones read as accents
  float pick = row == 1.0 ? (h.x < 0.62 ? 0.0 : 1.0 + floor(fract(h.x * 13.7) * (n - 1.0))) : floor(h.x * n);
  return vec2((pick - mod(b, n)) / n, h.y);
}
float sfRawH(vec2 uv, float lod){ if (sfM[22].x > 0.5) uv.x += sfBay(uv).x; return textureLod(sfH, uv, lod).r; }
`}

void sfFetch(vec2 uv, vec2 dx, vec2 dy, out vec4 A, out vec4 N, out vec3 H){
${stoch ? `  vec2 ua = sfRa * uv + sfOa, ax = sfRa * dx, ay = sfRa * dy;
  A = textureGrad(sfA, ua, ax, ay); N = textureGrad(sfT, ua, ax, ay); H = textureGrad(sfH, ua, ax, ay).rgb;
  vec3 n = sfUnpack(N.xy); n.xy = vec2(n.x, -n.y) * sfRa; n.y = -n.y;   // row-vector product applies the inverse rotation
  if (sfWb > 0.02) {
    vec2 ub = sfRb * uv + sfOb, bx = sfRb * dx, by = sfRb * dy;
    vec4 B = textureGrad(sfA, ub, bx, by), M = textureGrad(sfT, ub, bx, by); vec3 G = textureGrad(sfH, ub, bx, by).rgb;
    vec3 m = sfUnpack(M.xy); m.xy = vec2(m.x, -m.y) * sfRb; m.y = -m.y;
    float w = sfHexMix(H.r, G.r);
    A = mix(A, B, w); N.zw = mix(N.zw, M.zw, w); H = mix(H, G, w); n = normalize(mix(n, m, w));
  }
  N.xy = n.xy;` : o.courses ? `  vec4 dl = sfDeal(uv); uv += dl.xy;
  A = textureGrad(sfA, uv, dx, dy); N = textureGrad(sfT, uv, dx, dy); H = textureGrad(sfH, uv, dx, dy).rgb;
  N.xy = N.xy * 2.0 - 1.0;
  // each dealt block takes its own firing, fading out before blocks shrink below a few pixels
  float vk = sfM[22].w * smoothstep(0.35, 0.6, H.r) * (1.0 - smoothstep(0.15, 0.5, max(length(dx), length(dy)) * sfM[22].x));
  vec2 gv = (dl.zw - 0.5) * 2.0 * vk;
  A.rgb *= (1.0 + gv.x) * (1.0 + gv.y * vec3(0.2, 0.08, -0.35));
  N.z += gv.y * 0.3;` : `  vec2 by = sfM[22].x > 0.5 ? sfBay(uv) : vec2(0.0, 0.5); uv.x += by.x;
  A = textureGrad(sfA, uv, dx, dy); N = textureGrad(sfT, uv, dx, dy); H = textureGrad(sfH, uv, dx, dy).rgb;
  N.xy = N.xy * 2.0 - 1.0;
  if (sfM[22].x > 0.5) { A.rgb *= 0.94 + 0.12 * by.y; N.z += (fract(by.y * 7.3) - 0.5) * 0.08; }`}
}

${o.pom ? reliefPars(T, K, o) : ''}
${shadowPars(T, K, o)}

${T.ripples ? `// Expanding rings from rain drops. Returns a slope in xz.
vec2 sfRings(vec2 p, float t, float k){
  vec2 acc = vec2(0.0);
  for (int i = 0; i < ${T.ripples + 1}; i++) {
    vec2 q = p / ${f(K.rippleM)} + float(i) * vec2(0.37, 0.71) * 3.1;
    vec2 id = floor(q), h = sfHash2(id + float(i) * 7.1);
    float ph = t * ${f(K.rippleHz)} * (0.8 + 0.4 * h.x) + h.y * 10.0, cyc = floor(ph), u = fract(ph);
    vec2 c = 0.25 + 0.5 * sfHash2(id + cyc * 1.31);
    vec2 d = fract(q) - c; float r = length(d);
    float x = (r - u * 0.45) * 28.0;
    float w = sin(x) * exp(-x * x * 0.08) * (1.0 - u) * (1.0 - u) * step(h.x * 0.9, k + 0.1);
    acc += d / max(r, 1e-3) * w;
  }
  return acc;
}` : ''}

void sfEval(vec3 V, float face){
  vec3 P = vSfW; float dist = length(P - cameraPosition);
  vec3 D = -V;
  sfN0 = sfNorm(vSfN, vec3(0.0, 1.0, 0.0)) * face; sfNg = sfN0; sfP = P; sfTravel = 0.0; sfAlpha = 1.0; sfSpec = 1.0; sfWaterK = 0.0;
  vec3 q0 = dFdx(P), q1 = dFdy(P);
  float px = max(length(q0), length(q1));
  ${o.local ? 'vec3 Q = vSfL, QN = sfNorm(vSfLN, sfN0) * face;' : 'vec3 Q = P, QN = sfN0;'}
  vec3 g0 = dFdx(Q), g1 = dFdy(Q);

  // ---- mapping
  ${o.tri ? `
  vec3 tw = pow(abs(QN), vec3(6.0)); tw /= max(tw.x + tw.y + tw.z, 1e-5);
  // dominant axis first, second axis for the blend
  vec3 sg = vec3(QN.x < 0.0 ? -1.0 : 1.0, QN.y < 0.0 ? -1.0 : 1.0, QN.z < 0.0 ? -1.0 : 1.0);
  vec3 ax0 = vec3(0.0, 0.0, -sg.x), ay0 = vec3(0.0, -1.0, 0.0);
  vec3 ax1 = vec3(1.0, 0.0, 0.0), ay1 = vec3(0.0, 0.0, sg.y);
  vec3 ax2 = vec3(sg.z, 0.0, 0.0), ay2 = vec3(0.0, -1.0, 0.0);
  vec3 tu, tv, su, sv; float w2;
  if (tw.x >= tw.y && tw.x >= tw.z) { tu = ax0; tv = ay0; if (tw.y > tw.z) { su = ax1; sv = ay1; w2 = tw.y / (tw.x + tw.y); } else { su = ax2; sv = ay2; w2 = tw.z / (tw.x + tw.z); } }
  else if (tw.y >= tw.z) { tu = ax1; tv = ay1; if (tw.x > tw.z) { su = ax0; sv = ay0; w2 = tw.x / (tw.x + tw.y); } else { su = ax2; sv = ay2; w2 = tw.z / (tw.z + tw.y); } }
  else { tu = ax2; tv = ay2; if (tw.x > tw.y) { su = ax0; sv = ay0; w2 = tw.x / (tw.x + tw.z); } else { su = ax1; sv = ay1; w2 = tw.y / (tw.y + tw.z); } }
  float ts = sfM[16].z;
  vec2 uv0 = vec2(dot(Q, tu), dot(Q, tv)) * ts + sfM[1].zw * ts;
  vec2 uvB = vec2(dot(Q, su), dot(Q, sv)) * ts + sfM[1].zw * ts;
  sfDx = vec2(dot(g0, tu), dot(g0, tv)) * ts; sfDy = vec2(dot(g1, tu), dot(g1, tv)) * ts;
  vec2 bdx = vec2(dot(g0, su), dot(g0, sv)) * ts, bdy = vec2(dot(g1, su), dot(g1, sv)) * ts;
  ` : `
  vec2 uv0 = sfTile(vSfUv);
  sfDx = dFdx(uv0); sfDy = dFdy(uv0);`}
  sfUv = uv0;

  // dual basis: world gradient of any quantity from its screen derivatives
  vec3 r0 = cross(q1, sfN0), r1 = cross(sfN0, q0);
  float det = dot(q0, r0);
  bool frameOk = abs(det) > 1e-24;
  if (frameOk) { r0 /= det; r1 /= det; } else { r0 = r1 = vec3(0.0); }
  sfJu = r0 * sfDx.x + r1 * sfDy.x; sfJv = r0 * sfDx.y + r1 * sfDy.y;
  vec3 T0 = sfNorm(sfJu, sfNorm(cross(sfN0, vec3(0.0, 0.0, 1.0)), vec3(1.0, 0.0, 0.0)));
  vec3 B0 = sfNorm(-sfJv, cross(sfN0, T0));

  // ---- geometry facts
  bool geo = vSf2.w != 0.0, flatG = vSf2.w > 0.0, roundG = vSf2.w < 0.0;
  vec4 ex = dFdx(vSf0), ey = dFdy(vSf0);
  vec3 n0d = dFdx(sfN0), n1d = dFdy(sfN0);
  if (flatG) sfE0 = vSf0;

  // ---- broad noise and weather, needed before the march
  vec2 pl = sfPlane(Q, QN) + sfM[11].y * vec2(31.7, 17.3), pdx = sfPlane(g0, QN), pdy = sfPlane(g1, QN);
  const float SM = ${f(1 / K.macroM)}, SD = ${f(1 / K.midM)}, SF = ${f(1 / K.detailM)};
  const mat2 RM = mat2(0.8, 0.6, -0.6, 0.8);
  vec3 zm = textureGrad(sfNoise, RM * pl * SM, RM * pdx * SM, RM * pdy * SM).rgb;
  ${hi ? 'vec3 zd = textureGrad(sfNoise, pl * SD + 0.37, pdx * SD, pdy * SD).rgb;' : 'vec3 zd = zm.gbr;'}

  float wk = sfM[9].y < 0.0 ? sfG[3].w : sfM[9].y;
  int mb = int(sfM[9].z + 0.5); float mB = vSfMask.b;
  float wet = max(max(sfM[8].x, sfG[2].x * wk), mb == 0 ? mB : 0.0);
  float snow = max(max(sfM[8].w, sfG[2].y * wk), mb == 2 ? mB : 0.0);
  float moss = max(max(sfM[9].x, sfG[2].w * wk), mb == 1 ? mB : 0.0);
  float up = sfN0.y;

  float cover = 0.0, shore = -1.0, deepK = smoothstep(0.006, 0.02, sfM[21].x);
  float hollow = 0.5, lobes = 0.5, flatK = 0.0;
  if (wet > 0.01) {
    // Where water stands: broad hollows of the ground, sampled in world xz so puddles ignore UV seams.
    vec2 wq = P.xz + sfM[11].y * 13.1;
    const float PS = ${f(1 / K.puddleM)};
    // the same on every tier, so puddles stay where they are when quality changes
    vec2 warp = textureGrad(sfNoise, wq * 0.13 + 0.5, g0.xz * 0.13, g1.xz * 0.13).gr - 0.5;
    // slabs fall one way, so standing water tends to lie in long, gently curving pools
    const mat2 RP = mat2(0.62, 0.9, -0.46, 1.2);
    float basin = textureGrad(sfNoise, RP * (wq + warp * 0.35) * PS, RP * g0.xz * PS + vec2(0.02, 0.0), RP * g1.xz * PS + vec2(0.0, 0.02)).r;
    // smaller dips bend the outline into lobes
    const float LS = PS * 2.2;
    vec3 lb = textureGrad(sfNoise, (wq + warp * 0.3) * LS + 0.71, g0.xz * LS + vec2(0.02, 0.0), g1.xz * LS + vec2(0.0, 0.02)).rgb;
    float fineL = textureGrad(sfNoise, wq * PS * 0.8 + 0.23, g0.xz * PS * 0.8 + vec2(0.015, 0.0), g1.xz * PS * 0.8 + vec2(0.0, 0.015)).g;
    lobes = mix(lb.r, fineL, 0.3);
    hollow = basin;
    basin += (lb.r - 0.5) * 0.14 + (fineL - 0.5) * 0.035;
    float gate = smoothstep(0.93, 0.99, up) * sfSat(sfM[8].y);
    flatK = gate;
    float fillK = smoothstep(0.15, 1.0, wet) * sfM[8].y;
    shore = ((basin - mix(0.98, 0.68, sfSat(fillK))) * 1.6) * gate - (1.0 - gate);   // > 0 inside a puddle
    if (mb == 0 && mB > 0.0) shore = max(shore, (mB - 0.6) * gate);
    // deep relief holds water in its joints well before puddles form
    float joints = deepK * 0.3 * smoothstep(0.2, 0.8, wet) * smoothstep(0.2, 0.7, zd.g + (basin - 0.5)) * gate;
    cover = sfSat(max(joints, smoothstep(mix(-0.01, -0.12, deepK), mix(0.03, 0.10, deepK), shore)));
    sfLevel = sfLevelOf(cover);
  }
  float snowK = 0.0;
  if (snow > 0.01) {
    snowK = sfSat((snow * 1.5 - 0.25) + (zm.g - 0.5) * 0.5 + (zd.r - 0.5) * 0.3) * smoothstep(0.35, 0.8, up + (zd.g - 0.5) * 0.25);
    snowK *= smoothstep(0.0, 0.1, snow);
  }

  ${stoch ? 'sfHex(uv0);' : ''}

  // ---- relief
  ${o.pom ? `if (frameOk && sfM[13].w > 0.5) {
    sfX = T0 - sfN0 * dot(T0, sfN0); sfX = sfNorm(sfX, vec3(1.0, 0.0, 0.0)); sfY = cross(sfN0, sfX);
    float allow = 0.0;
    if (roundG) {
      mat3 S = mat3(vSf0.x, vSf0.w, vSf1.x, vSf0.w, vSf0.y, vSf1.y, vSf1.x, vSf1.y, vSf0.z) * face;
      vec3 Sx = S * sfX, Sy = S * sfY;
      sfKt = vec3(dot(sfX, Sx), dot(sfX, Sy), dot(sfY, Sy));
      sfKn = max(vSf1.w * face, 0.0); allow = vSf1.z;
      if (sfKn <= 0.0) sfKt = vec3(0.0);
    } else if (!geo) {
      // unprepared geometry: estimate the curvature tensor from how the normal turns
      mat3 S = mat3(n0d.x * r0 + n1d.x * r1, n0d.y * r0 + n1d.y * r1, n0d.z * r0 + n1d.z * r1);
      S = transpose(S);
      float kxx = dot(sfX, S * sfX), kyy = dot(sfY, S * sfY), kxy = 0.5 * (dot(sfX, S * sfY) + dot(sfY, S * sfX));
      float km = 0.5 * (kxx + kyy) + length(vec2(0.5 * (kxx - kyy), kxy));
      if (km > 0.2 && km < 40.0) { sfKt = vec3(kxx, kxy, kyy); sfKn = km; }
    }
    ${o.cut ? `if (flatG) {
      sfEr = (ex * dot(r0, D) + ey * dot(r1, D));
    }` : ''}
    float keepL = sfLevel;
    if (snowK > 0.0) sfLevel = max(sfLevel, sfLevelOf(snowK * snowK));
    sfRelief(D, dist, vec2(textureSize(sfH, 0)), allow);
    sfLevel = keepL;
    ${o.cut ? `if (sfGone) discard;
    if (sfRound > 0.0) sfBend -= r0 * dot(sfArris, ex) + r1 * dot(sfArris, ey);` : ''}
    if (cover > 0.0) sfShK *= 1.0 - smoothstep(0.3, 0.9, cover);
    sfShK *= 1.0 - snowK;
  }` : ''}

  // ---- fetch
  vec4 A, Nm; vec3 H;
  sfFetch(sfUv, sfDx, sfDy, A, Nm, H);
  ${o.flank ? `if (sfFlankK > 0.01) {
    float iso = min(length(sfDx), length(sfDy));
    vec2 fx = vec2(iso, 0.0), fy = vec2(0.0, iso);
    ${stoch ? 'vec2 cu = sfRa * sfCuv + sfOa, cv = sfRa * sfCuv2 + sfOa, ci = sfRa * sfTin + sfOa;' : o.courses ? 'vec2 dof = sfDeal(sfUv).xy, cu = sfCuv + dof, cv = sfCuv2 + dof, ci = sfTin + dof;' : 'vec2 cu = sfCuv, cv = sfCuv2, ci = sfTin;'}
    float tl = max(sfLod + 2.0, 2.5);
    vec3 c1 = vec3(0.0), n1 = vec3(0.0); float r1f = 0.0;
    if (sfCw < 0.97) {
      vec3 t = textureGrad(sfT, cu, fx, fy).xyz, lo = textureLod(sfA, cu, tl).rgb;
      c1 += (textureGrad(sfA, cu, fx, fy).rgb / max(lo, vec3(0.01))) * (1.0 - sfCw);
      n1.xy += (t.xy - textureLod(sfT, cu, tl).xy) * 2.0 * (1.0 - sfCw); r1f += t.z * (1.0 - sfCw);
    }
    if (sfCw > 0.03) {
      vec3 t = textureGrad(sfT, cv, fx, fy).xyz, lo = textureLod(sfA, cv, tl).rgb;
      c1 += (textureGrad(sfA, cv, fx, fy).rgb / max(lo, vec3(0.01))) * sfCw;
      n1.xy += (t.xy - textureLod(sfT, cv, tl).xy) * 2.0 * sfCw; r1f += t.z * sfCw;
    }
    float tw = sfCw < 0.03 ? 1.0 - sfCw : sfCw > 0.97 ? sfCw : 1.0;
    c1 /= tw; n1.xy /= tw; r1f /= tw;
    // tone from just inside the face above, grain from the sheared lookups
    float foot = 1.0 - smoothstep(sfM[10].x, mix(sfM[10].x, sfM[10].z, 0.45), sfHit);
    vec3 tone = mix(textureLod(sfA, ${stoch ? 'sfRa * sfUv + sfOa' : o.courses ? 'sfUv + dof' : 'sfUv'}, tl + 0.5).rgb, textureLod(sfA, ci, tl).rgb, mix(0.85, 0.35, foot));
    ${o.courses ? 'tone *= 1.0 + (sfDeal(sfUv).z - 0.5) * 2.0 * sfM[22].w * (1.0 - foot);' : ''}
    vec2 fine = n1.xy;
    ${stoch ? 'fine = vec2(fine.x, -fine.y) * sfRa; fine.y = -fine.y;' : ''}
    vec3 gw = -(sfX * sfFlank.x + sfY * sfFlank.y);
    vec2 gs = vec2(dot(gw, T0), dot(gw, B0));
    vec2 fn = gs * inversesqrt(1.0 + dot(gs, gs)) + fine * 1.1;
    A.rgb = mix(A.rgb, tone * clamp(c1, 0.65, 1.5), sfFlankK);
    Nm.xy = mix(Nm.xy, fn, sfFlankK * mix(0.5, 0.9, smoothstep(0.3, 1.0, length(sfFlank)))); Nm.z = mix(Nm.z, r1f, sfFlankK * 0.7);
  }` : ''}
  ${o.alpha ? 'sfAlpha = A.a; if (A.a < 0.5) discard;' : ''}
  vec3 tn = vec3(Nm.xy * sfM[2].z, 0.0); tn.z = sqrt(max(1.0 - dot(Nm.xy, Nm.xy), 0.02));
  sfNg = sfNorm(sfN0 + sfBend, sfN0);
  vec3 N = sfNorm(T0 * tn.x + B0 * tn.y + sfNg * tn.z, sfNg);
  ${o.tri && hi ? `if (w2 > 0.03) {
    vec4 A2 = textureGrad(sfA, uvB, bdx, bdy), M2 = textureGrad(sfT, uvB, bdx, bdy); vec3 H2 = textureGrad(sfH, uvB, bdx, bdy).rgb;
    float w = sfSat((w2 - 0.5) * 3.0 + 0.5 + (H2.r - H.r) * 1.5 * (1.0 - abs(w2 * 2.0 - 1.0)));
    w *= smoothstep(0.03, 0.15, w2);
    vec3 m = sfUnpack(M2.xy); m.xy *= sfM[2].z;
    vec3 Tb = sfNorm(r0 * bdx.x + r1 * bdy.x, T0), Bb = -sfNorm(r0 * bdx.y + r1 * bdy.y, B0);
    N = normalize(mix(N, normalize(Tb * m.x + Bb * m.y + sfNg * m.z), w));
    A = mix(A, A2, w); Nm.z = mix(Nm.z, M2.z, w); H = mix(H, H2, w);
  }` : ''}

  bool mmap = sfM[11].z > 0.5;
  float h = H.r, ao = mix(1.0, H.g, sfM[2].w);
  float metal = sfM[3].w >= 0.0 ? sfM[3].w : mmap ? H.b : sfM[9].w;
  float rel = h - sfM[11].x;
  float cav = mmap ? sfSat((1.0 - H.g) * 1.8 - 0.1) : max(H.b * 0.8, sfSat((1.0 - H.g) * 1.6 - 0.15));
  vec3 col = A.rgb * (mmap ? mix(sfM[0].rgb, vec3(1.0), H.b * step(sfM[9].w, 0.6)) : sfM[0].rgb);
  float rough = Nm.z + sfM[0].w;
  if (sfM[13].w < 0.5) { col = sfM[13].rgb; rough = sfM[20].x + sfM[0].w; metal = sfM[3].w < 0.0 ? sfM[9].w : sfM[3].w; N = sfNg; ao = 1.0; cav = 0.0; h = 0.5; rel = 0.0; }
  ${o.vcol ? 'col *= vSfC;' : ''}

  // ---- second layer, blended by height
  ${o.layer ? `{
    int by = int(sfM[18].z + 0.5);
    float amt = sfM[17].w, nz = (zm.g - 0.5) * 0.6 + (zd.r - 0.5) * 0.4;
    float w = by == 0 ? mB * mix(0.5, 1.5, amt) : by == 1 ? amt * 1.6 - 0.6 + (N.y - 0.6) * 1.5 + nz : by == 2 ? amt * 1.4 - 0.5 + cav * 0.8 + nz * 0.6 : by == 4 ? amt * 1.6 - 0.6 + (0.6 - up) * 1.5 + nz : amt + nz;
    vec2 sc2 = sfM[18].xy, u2 = sfUv * sc2;
    if (w > 0.01) {
      vec3 H2 = textureGrad(sfH2, u2, sfDx * sc2, sfDy * sc2).rgb;
      float sh = mix(0.5, 0.06, sfM[18].w);
      float b = sfSat(((w * 2.0 - 1.0) * 1.2 + (H2.r - h)) / sh * 0.5 + 0.5) * smoothstep(0.0, 0.08, w);
      b = max(b, smoothstep(0.92, 1.0, w));
      if (b > 0.0) {
        vec3 c2 = textureGrad(sfA2, u2, sfDx * sc2, sfDy * sc2).rgb * sfM[17].rgb;
        vec3 t2 = textureGrad(sfT2, u2, sfDx * sc2, sfDy * sc2).rgb;
        vec3 m2 = sfUnpack(t2.xy);
        col = mix(col, c2, b); rough = mix(rough, t2.z + sfM[19].x, b);
        metal = mix(metal, sfM[19].w > 0.5 ? H2.b : sfM[19].y, b);
        ao = mix(ao, H2.g, b); N = normalize(mix(N, normalize(T0 * m2.x + B0 * m2.y + sfNg * m2.z), b));
        cav *= 1.0 - b * 0.7; h = mix(h, H2.r, b);
      }
    }
  }` : ''}

  // ---- macro variation
  float macro = sfM[5].y * sfG[3].z;
  float mv = (zm.r - 0.5) * 0.7 + (zd.g - 0.5) * 0.3 + (zm.b - 0.5) * 0.15;
  col *= 1.0 + mv * 0.55 * macro;
  col = mix(col, col * vec3(1.06, 1.0, 0.92), (zm.g - 0.5) * macro);
  col = max(col, 0.0);
  rough += (zd.r - 0.5) * 0.12 * macro + (zm.g - 0.5) * 0.1 * macro;

  // ---- ageing by cause
  float wear = sfM[4].x * sfG[1].x, dirt = sfM[4].y * sfG[1].y, streak = sfM[4].z * sfG[1].w;
  float dust = max(sfM[4].w * sfG[1].z + sfG[5].w * wk, mb == 4 ? mB : 0.0);
  float imp = sfM[5].x * sfG[3].y;
  float fade = 1.0 - smoothstep(${f(T.ageM * 0.6)}, ${f(T.ageM)}, dist);
  float groundY = sfM[11].w > -1e4 ? sfM[11].w : sfG[3].x;
  float above = geo && vSf2.y < 29.0 ? vSf2.y : P.y - groundY;
  float below = geo ? vSf2.z : 30.0;
  float corner = flatG ? vSf2.x : 30.0, width = flatG ? vSf2.w : 2.0;
  float wall = smoothstep(0.35, 0.75, 1.0 - abs(up));
  vec2 lo2 = min(sfE0.xy, sfE0.zw), hi2 = max(sfE0.xy, sfE0.zw);
  float edge = min(lo2.x, lo2.y), edge2 = min(max(lo2.x, lo2.y), min(hi2.x, hi2.y));
  if (roundG) { float ra = -1.0 - vSf2.w; edge = min(ra, vSf2.x); edge2 = max(ra, vSf2.x); width = clamp((ra + vSf2.x) * 2.0, 0.1, 2.0); }
  float lum = sfLum(col);
  float porous = sfM[7].z * (1.0 - metal);
  vec3 dt = vec3(0.0, 0.0, 0.5);
  if (fade > 0.0 && imp + wear + dirt + dust + moss + snow > 0.001) dt = textureGrad(sfD, pl * SF, pdx * SF, pdy * SF).rgb;
  float bump = 0.0;

  // imperfections live in roughness
  if (imp > 0.001 && fade > 0.0) {
    float gloss = max(1.0 - smoothstep(0.2, 0.75, rough), metal * 0.7);
    float k = imp * fade;
    float sm = smoothstep(0.08, 0.85, dt.r) * (0.35 + 0.9 * zd.g) * k * gloss;
    rough += sm * 0.16 + (dt.b - 0.5) * 0.06 * k;
    col *= 1.0 - sm * 0.05 * metal;
    ${hi ? `float sc = sfSat(dt.g * 1.3) * smoothstep(0.45, 0.8, zd.r) * k * gloss * (1.0 - smoothstep(3.0, 10.0, dist));
    rough = mix(rough, rough > 0.35 ? rough - 0.12 : rough + 0.18, sc);
    col = mix(col, min(col * 1.25 + 0.015, vec3(1.0)), sc * 0.25);` : ''}
  }

  // edge wear
  float worn = 0.0;
  if (wear > 0.001) {
    float k = min(wear, 1.5), style = sfM[5].z;
    bool hardChip = style < 0.5 && sfM[6].w > 0.5;
    // span across this face: on a narrow rim the wear of both edges must not swallow the face
    float span = min(width, edge + edge2 < 20.0 ? max(edge + edge2, 0.004) : width);
    float wdt = clamp(width * ${f(K.wearShare)}, ${f(K.wearMinM)}, ${f(K.wearMaxM)}) * (0.6 + 1.1 * k);
    wdt = min(wdt, max(span * 0.35, 0.003));
    float curv = roundG ? vSf1.w : 0.0;
    // a chamfer strip carries no gradient: it is exposed, but less than the arris itself
    bool chamfer = flatG && vSf0.x == 0.0 && vSf0.y > 29.0 && vSf2.w < 0.03;
    float other = max(vSfMask.r, smoothstep(25.0, 90.0, curv) * 0.6);
    // knocks land where hands, boots and loads pass
    float reachK = 0.85 + 0.35 * max(1.0 - smoothstep(0.1, 0.5, abs(above)), 1.0 - smoothstep(0.2, 0.6, abs(above - 1.1)));
    float tops = smoothstep(0.6, 1.3, k) * sfSat(rel * 3.0) * 0.5 * (mmap || sfM[21].x > 0.004 ? 1.0 : 0.0);
    // stray knocks on open faces of heavily worn paint
    float knock = hardChip && sfM[7].y > 0.5 ? smoothstep(0.6, 1.4, k) * 0.12 : 0.0;
    float rub = max((1.0 - sfSat(edge / (wdt * 4.0))), vSfMask.r * 0.6) * min(k, 1.0);
    if (edge < wdt * 2.2 || other + tops + knock > 0.001) {
      // an oblique projection keeps chips continuous around a corner
      const vec3 OA = vec3(0.7887, -0.2113, -0.5774), OB = vec3(-0.2113, 0.7887, -0.5774);
      vec2 op = vec2(dot(Q, OA), dot(Q, OB)) + sfM[11].y * 9.1, ox = vec2(dot(g0, OA), dot(g0, OB)), oy = vec2(dot(g1, OA), dot(g1, OB));
      vec3 pz = textureGrad(sfNoise, op * 0.7, ox * 0.7, oy * 0.7).rgb;
      float fs = hardChip ? 2.2 : 1.1;
      // the fine pattern lies flat on each face, so flakes keep their shape
      vec2 fp = pl + 0.41, fdx = pdx, fdy = pdy;
      ${hi ? `float fine = textureGrad(sfD, fp * fs, fdx * fs, fdy * fs).b, grit = 0.5;
      if (hardChip) {
        grit = textureGrad(sfD, fp.yx * fs * 3.1 + 0.3, fdx.yx * fs * 3.1, fdy.yx * fs * 3.1).b;
        fine = sfSat(0.5 + ((fine - 0.5) * 0.8 + (grit - 0.5) * 0.35) * 1.2);
      }` : 'float fine = dt.b, grit = pz.b;'}
      float both = (1.0 - sfSat(edge2 / (wdt * 2.5))) * step(wdt * 4.0, span);
      // most of an edge survives; damage gathers in stretches, and the worst stretches bite deepest
      float gate = smoothstep(0.8 - 0.6 * k, 1.1 - 0.6 * k, pz.g * 0.75 + pz.r * 0.35 + both * 0.3);
      float bite = wdt * mix(0.3, hardChip ? 1.35 : 1.7, gate * gate);
      float e = max(chamfer ? 0.3 + 0.5 * pz.b : 1.0 - sfSat(edge / bite), other);
      float v = max(max(e * reachK, tops) * mix(0.35, 1.1, gate), knock * smoothstep(0.75, 1.0, pz.r)) + both * 0.15 + rel * 0.3;
      float th = 1.0 - v * (0.6 + 0.4 * k);
      bool soft = style > 0.5 && style < 1.5;
      float aa = (soft ? 0.25 : hardChip ? 0.015 : 0.1) + min(px * 8.0, 0.4);
      worn = smoothstep(th - aa, th + aa, fine) * smoothstep(0.02, 0.2, v);
      worn *= mix(1.0, 0.6, smoothstep(0.5, 2.0, px / wdt));
      if (mmap) worn *= 1.0 - H.b;
      vec3 wc; float wr, wm = metal, amt = 1.0;
      if (sfM[6].w > 0.5) {
        wc = sfM[6].rgb * (0.8 + 0.3 * pz.b); wr = sfM[7].x + dt.r * 0.12 + (pz.b - 0.5) * 0.2 - dt.g * 0.15; wm = sfM[7].y;
        if (wm > 0.5) {
          // Bare steel outdoors rusts within days. Only a thin line on the arris, in stretches that are
          // handled, stays rubbed bright.
          float fresh = (1.0 - smoothstep(0.0, 0.35, edge / wdt)) * smoothstep(0.35, 0.7, pz.r) * 0.65;
          float age2 = sfM[21].y * 1.05 - 0.15 + (zd.r - 0.5) * 0.6 + (pz.b - 0.5) * 0.5 + (grit - 0.5) * 0.25 - fresh;
          float old = smoothstep(0.35, 0.55, age2) * step(0.01, sfM[21].y);
          float hue = sfSat(pz.b * 0.6 + (fine - 0.5) * 0.5 + (grit - 0.5) * 0.35 + 0.15);
          vec3 oxide = mix(${v3(K.rustDark)}, ${v3(K.rustColor)}, smoothstep(0.15, 0.6, hue));
          oxide = mix(oxide, ${v3(K.rustBright)}, smoothstep(0.6, 1.0, hue));
          oxide *= 0.85 + 0.3 * grit;
          wc = mix(wc * 0.85, oxide, old);
          wr = mix(wr, 0.82 + (grit - 0.5) * 0.2, old); wm = mix(wm, 0.0, old);
          bump += (grit - 0.5) * 0.0006 * old * worn;
        }
      }
      else if (metal > 0.5) { wc = min(col * 1.2 + 0.06, vec3(0.95)); wr = max(rough * 0.7, 0.18); amt = 0.8; }
      else if (style > 1.5) { wc = mix(col, vec3(lum), 0.3) * 1.3 + 0.015; wr = max(rough, 0.85); amt = 0.65; }
      else { wc = lum > 0.4 ? col * 0.82 : col * 1.4 + vec3(0.02, 0.016, 0.01); wr = rough > 0.5 ? rough - 0.1 : rough + 0.12; amt = 0.7; }
      if (hardChip) {
        // primer shows in a thin lip around each chip, and the broken paint edge casts a hairline shadow
        float lip = smoothstep(th - 0.06 - aa, th - 0.03, fine) * smoothstep(0.1, 0.3, v) * (1.0 - worn);
        float rusty = sfM[7].y > 0.5 ? sfM[21].y : 0.0;
        vec3 primer = mix(col * 0.6, ${v3(K.rustDark)}, 0.8 * rusty);
        // scuffed, chalky paint around the damage, stained by rust that creeps out under the film
        float scuff = smoothstep(th - 0.35, th - 0.05, fine) * smoothstep(0.05, 0.3, v) * (1.0 - worn);
        col = mix(col, mix(col, vec3(lum), 0.4) * 1.25 + 0.01, scuff * 0.35); rough += scuff * 0.12;
        float stain = smoothstep(th - 0.22, th, fine) * smoothstep(0.1, 0.4, v) * rusty * (0.5 + 0.5 * pz.g);
        col = mix(col, mix(col, ${v3(K.rustColor)}, 0.6), stain * 0.4); rough += stain * 0.1;
        col = mix(col, primer, lip * 0.7); rough = mix(rough, 0.7, lip * 0.7);
        bump -= (worn + lip * 0.4) * 0.0005;
      } else if (!soft) bump -= worn * 0.0008;
      col = mix(col, wc, worn * amt); rough = mix(rough, wr, worn * amt); metal = mix(metal, wm, worn * amt);
    }
    col *= 1.0 + rub * (lum > 0.4 ? -0.05 : 0.12) * (1.0 - worn);
    rough -= rub * 0.08 * (1.0 - worn);
    if (hardChip && sfM[21].y > 0.3) {
      // weathered paint chalks unevenly: paler, greyer and duller in broad patches
      float chalk = smoothstep(0.35, 0.95, zd.g * 0.6 + zm.r * 0.5 + (dt.r - 0.2) * 0.4) * sfSat(k * 1.2) * (1.0 - worn);
      col = mix(col, mix(col, vec3(lum), 0.35) * 1.3 + 0.012, chalk * 0.5);
      rough += chalk * 0.15;
    }
  }

  // dirt: in cavities and corners, splashed up from the ground, washed down from ledges
  float grime = 0.0;
  vec3 dcol = sfM[14].w > 0.5 ? sfM[14].rgb : sfG[4].rgb;
  if (dirt + streak > 0.001) {
    float grounded = wall * step(-0.5, above);
    float rise = ${f(K.riseM)} * (0.45 + 1.1 * zm.g) * (0.6 + 0.8 * min(dirt, 1.2));
    float base = (1.0 - smoothstep(0.0, rise, above + (zd.g - 0.5) * 0.35 + (dt.b - 0.5) * 0.08)) * grounded;
    base *= base;
    float crn = max(1.0 - smoothstep(0.0, ${f(K.cornerM)} * (0.4 + 1.2 * zd.r), corner), vSfMask.g);
    float run = 0.0;
    ${hi ? `if (streak > 0.001 && wall > 0.01) {
      vec2 ss = vec2(0.9, 0.11);
      float s1 = textureGrad(sfNoise, pl * ss + 0.21, pdx * ss, pdy * ss).g;
      float s2 = textureGrad(sfNoise, pl * ss * vec2(2.7, 1.3) + 0.6, pdx * ss * 2.0, pdy * ss * 2.0).b;
      float len = ${f(K.streakM)} * (0.3 + 1.4 * s1 * s1 + 0.4 * zm.r);
      float from = below < 29.0 ? 1.0 - smoothstep(0.0, len, below) : smoothstep(0.55, 0.85, zm.g) * 0.6;
      run = from * smoothstep(0.45, 0.85, s1 * 0.7 + s2 * 0.4) * smoothstep(0.35, 0.7, zm.r + 0.1) * wall * streak;
    }` : ''}
    float settle = cav * (0.45 + 0.9 * zd.g);
    grime = sfSat(dirt * (settle * 0.9 + crn * 1.1 + base * 1.3 + smoothstep(0.6, 1.0, zm.g) * 0.25) + run * 1.1);
    grime = min(grime * (0.8 + 0.4 * dt.b), 0.85);
    vec3 dc = mix(col * 0.45, dcol, 0.35 + 0.4 * sfSat(grime - 0.3));
    col = mix(col, sfM[14].w > 0.5 ? dcol : dc, grime * 0.85);
    rough = mix(rough, max(rough, 0.8), grime * 0.7);
    metal *= 1.0 - grime * 0.75;
  }

  // dust on what faces up
  if (dust > 0.001) {
    vec3 ucol = sfM[15].w > 0.5 ? sfM[15].rgb : sfG[5].rgb;
    float face_up = smoothstep(0.5, 0.95, mix(up, N.y, 0.5));
    float trod = mix(0.5, 1.0, smoothstep(0.05, 0.5, abs(P.y - groundY)));
    float crn = max(1.0 - smoothstep(0.0, 0.3, corner), vSfMask.g);
    float m = sfSat(dust * face_up * trod * (0.35 + 0.7 * zd.r * (0.6 + 0.8 * zm.r) + cav * 0.8 + crn * 0.8)) * (1.0 - wet);
    m = min(m, 0.8);
    col = mix(col, ucol * (0.85 + 0.3 * dt.b), m * 0.6);
    rough = mix(rough, 0.92, m * 0.7); metal *= 1.0 - m * 0.8;
  }

  // moss takes hold in damp crevices, on top faces and at the foot of walls
  if (moss > 0.001) {
    float aff = max(sfM[7].w, mb == 1 ? mB : 0.0);
    float foot = (1.0 - smoothstep(0.0, 0.8, above)) * wall * step(-0.5, above);
    float site = cav * 0.55 - rel * 0.8 + smoothstep(0.2, 0.9, up) * 0.3 + foot * 0.35 + vSfMask.g * 0.4 + (zm.r - 0.5) * 0.7 + (zd.g - 0.5) * 0.5 + (dt.b - 0.5) * 0.25;
    float m = smoothstep(0.0, 0.18, site + moss * 1.1 - 0.75) * sfSat(aff * 1.3) * smoothstep(0.0, 0.15, moss);
    vec3 mc = ${v3(K.mossColor)} * (0.55 + 0.9 * dt.b) * mix(vec3(1.0), vec3(1.35, 1.1, 0.7), zd.r);
    col = mix(col, mc, m); rough = mix(rough, 0.95, m); metal *= 1.0 - m;
    N = normalize(mix(N, sfNg, m * 0.4)); bump += m * (0.002 + 0.003 * dt.b);
    porous = mix(porous, 0.6, m);
  }
  sfDbg = vec3(worn, grime, cav);

  // ---- water
  if (wet > 0.001) {
    // Ground dries from its high spots down. Below full wetness the raised parts lighten gradually and a
    // soaked halo holds on around every hollow.
    float patchy = (hollow - 0.5) * 0.7 + (lobes - 0.5) * 0.12 + (zd.b - 0.5) * 0.04 - rel * 0.04 + cav * 0.03;
    float front = (wet - 0.55) * 1.7 + patchy;
    float dry = smoothstep(-0.3, 0.3, front);
    float even = sfSat(wet * 1.3 - 0.1 + (zd.g - 0.5) * 0.3 + cav * 0.25);
    float w = mix(even, max(dry * 0.92, 0.6 * smoothstep(0.2, 0.8, wet)), flatK * (1.0 - deepK * 0.6));
    w = max(w, smoothstep(0.85, 1.0, wet));
    w = max(w, smoothstep(-0.28, -0.06, shore + (lobes - 0.5) * 0.08));
    w *= smoothstep(0.0, 0.15, wet);
    w *= mix(0.7, 1.0, smoothstep(-0.2, 0.6, up));
    // soaked pores darken and saturate (Lagarde)
    float por = porous * mix(0.7, 1.0, smoothstep(0.3, 0.8, rough));
    vec3 soaked = pow(max(col, vec3(1e-4)), vec3(1.0 + 0.15 * por)) * mix(1.0, 0.45, por);
    soaked = max(mix(vec3(sfLum(soaked)), soaked, 1.0 + 0.25 * por), 0.0);
    col = mix(col, soaked, w);
    float film = smoothstep(0.25, 1.0, w);
    // porous ground drinks the film and stays satin; sealed ground keeps a sheen
    float soakedR = mix(${f(K.wetRough)}, ${f(K.wetRough + 0.34)}, por) + (zd.g - 0.5) * 0.1 + (Nm.z - sfM[20].x) * 0.6 - cav * 0.12;
    rough = mix(rough, min(rough, soakedR), film * mix(0.55, 1.0, smoothstep(0.0, 0.8, up)));
    sfSpec = mix(1.0, 0.6, film * por);
    // glossy margin of saturated ground around each puddle
    float margin = smoothstep(-0.07, 0.0, shore + (zd.g - 0.5) * 0.03);
    rough = mix(rough, min(rough, 0.24), margin * 0.7);
    sfSpec = mix(sfSpec, 0.8, margin);
    N = normalize(mix(N, sfNg, margin * 0.5 * (1.0 - deepK)));
    if (cover > 0.0 || shore > -0.1) {
      float band = 0.015 + (sfM[10].w - sfM[10].x) * 0.06;
      float inDeep = max(smoothstep(-band, band, sfLevel - H.r), smoothstep(0.93, 1.0, cover)) * smoothstep(0.0, 0.05, cover);
      // on shallow ground the outline follows the basin, nibbled by the grain of the surface
      float edgeN = shore + (sfM[11].x - H.r) * 0.025 + (zd.b - 0.5) * 0.012;
      float inFlat = smoothstep(0.0, 0.02 + px * 0.4, edgeN);
      float pool = mix(inFlat, inDeep, deepK);
      float rim = smoothstep(-0.25, 0.0, sfLevel - H.r) * smoothstep(0.0, 0.1, cover) * deepK;
      rough = mix(rough, min(rough, 0.14), rim * 0.7);
      float deep = mix(sfSat(shore * 6.0), sfSat((sfLevel - H.r) * 3.0 + cover * 0.5), deepK);
      col *= mix(1.0, 0.82, pool * (0.3 + 0.7 * deep));
      rough = mix(rough, ${f(K.waterRough)}, pool);
      metal *= 1.0 - pool;
      vec3 wn = vec3(0.0, 1.0, 0.0);
      ${T.ripples ? `float rain = sfM[8].z < 0.0 ? sfG[2].z : sfM[8].z;
      if (rain > 0.01 && pool > 0.01) { vec2 rr = sfRings(P.xz, sfG[0].x, rain) * 0.35 * rain * (1.0 - smoothstep(8.0, 25.0, dist)); wn = normalize(vec3(rr.x, 1.0, rr.y)); }` : ''}
      N = normalize(mix(N, wn, pool));
      ao = mix(ao, 1.0, pool * 0.6);
      sfWaterK = pool; sfSpec = mix(sfSpec, 0.5, pool);   // water reflects 2% head on
      bump *= 1.0 - pool;
    }
  }

  // ---- snow
  if (snowK > 0.001) {
    // snow settles on the tops first and bridges the gaps as it deepens
    float m = sfSat(smoothstep(1.0 - snowK * 1.3, 1.25 - snowK * 1.3, h * 0.6 + 0.4 * zd.g + (dt.b - 0.5) * 0.15 + (N.y - up)));
    m = max(m, smoothstep(0.75, 1.0, snowK));
    col = mix(col, ${v3(K.snowColor)} * (0.94 + 0.08 * zd.b), m);
    rough = mix(rough, 0.6 + 0.2 * dt.b, m); metal *= 1.0 - m;
    N = normalize(mix(N, normalize(sfNg + (vec3(zd.g, 0.5, zd.b) - 0.5) * 0.25), m * 0.8));
    ao = mix(ao, 1.0, m * 0.6); sfSpec = mix(sfSpec, 1.0, m);
    ${L >= 3 ? `vec2 gl = sfHash2(floor(P.xz * 400.0) + floor(V.xz * 20.0)); rough = mix(rough, 0.15, m * step(0.985, gl.x) * (1.0 - smoothstep(2.0, 8.0, dist)));` : ''}
  }

  // ---- shading bevel on sharp convex edges, and relief from chips and moss
  ${hi ? `if (flatG && edge < 0.05 && sfM[20].w > 0.0) {
    float bw = max(${f(K.bevelM)} * sfM[20].w, px * 1.5);
    vec4 kk = (1.0 - smoothstep(vec4(0.0), vec4(bw), vSf0)) * step(abs(ex) + abs(ey), vec4(1.0));
    vec3 b = -(r0 * dot(kk, ex) + r1 * dot(kk, ey));
    N = normalize(N + b * 0.8 * (1.0 - smoothstep(0.01, 0.04, px)) * (1.0 - sfAmt * 0.7));
  }
  {
    vec2 dh = clamp(vec2(dFdx(bump), dFdy(bump)), -0.002, 0.002);
    vec3 gb = r0 * dh.x + r1 * dh.y;
    float gl2 = length(gb); if (gl2 > 1.0) gb /= gl2;
    N = normalize(N - gb * 0.6);
  }` : ''}

  // specular antialiasing from the spread of normals in the pixel
  ${hi ? `{ vec3 du = dFdx(N), dv = dFdy(N); float var = min(0.25 * (dot(du, du) + dot(dv, dv)), 0.18); float a2 = rough * rough; rough = sqrt(sqrt(sfSat(a2 * a2 + var))); }` : ''}

  sfAlb = col; sfRough = clamp(rough, 0.03, 1.0); sfMetal = sfSat(metal); sfN = N;
  sfAO = ao * vSfMask.a;
  sfP = P + D * sfTravel;
  ${o.emit ? `sfEmit = textureGrad(sfE, sfUv${stoch ? '' : o.courses ? ' + sfDeal(sfUv).xy' : ' + vec2(sfM[22].x > 0.5 ? sfBay(sfUv).x : 0.0, 0.0)'}, sfDx, sfDy).rgb * sfM[12].rgb;` : 'sfEmit = A.rgb * sfM[12].rgb;'}
}
`;
}
