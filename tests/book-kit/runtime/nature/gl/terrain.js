// Layered terrain material.
import * as THREE from '../../three.gl.js';
import { NOISE, WEATHER } from './common.js';
import { TUNING } from '../tuning.js';

const PARS = /* glsl */`
uniform highp sampler2DArray uTA, uTN, uTC;
uniform sampler2D uTN0;
uniform vec4 uNear, uFar;          // x0, z0, 1/size, blend
uniform vec4 uLay[8];              // tint rgb, 1/sizeM
uniform vec4 uLay2[8];             // depth, rotate, rough override, porous
uniform vec3 uAvg[8];
uniform vec4 uRule;                // rock cos lo, rock cos hi, macro, strata
uniform vec4 uRule2;               // strata freq, pom fade, water level, has water
uniform vec3 uDry, uCanopy, uGrass;
uniform vec4 uGrassP;              // radius, amount, canopy start, canopy amount
uniform vec4 uWaterA;              // absorb rgb, caustics
uniform vec4 uMiscT;               // far canopy, time, 0, 0
${NOISE}${WEATHER}

vec4 ctl(vec2 uv, float l) { return texture(uTC, vec3(uv, l)); }

struct TS { vec3 a; float h; vec3 n; float r; float ao; };

vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// One planar sample with offset variation. Returns tangent normal in the plane's (u, -v) frame.
void tap(int l, vec2 uv, vec2 dx, vec2 dy, float v, out vec4 A, out vec4 B) {
  float L = float(l);
#if NT_ANTI
  float k = v * 8.0, i = floor(k), f = fract(k);
  vec2 o1 = sin(vec2(3.0, 7.0) * i), o2 = sin(vec2(3.0, 7.0) * (i + 1.0));
  vec4 a1 = textureGrad(uTA, vec3(uv + o1, L), dx, dy), a2 = textureGrad(uTA, vec3(uv + o2, L), dx, dy);
  float w = smoothstep(0.3, 0.7, f + (a2.a - a1.a) * 0.5);
  A = mix(a1, a2, w);
  B = w < 0.02 ? textureGrad(uTN, vec3(uv + o1, L), dx, dy) : w > 0.98 ? textureGrad(uTN, vec3(uv + o2, L), dx, dy) : mix(textureGrad(uTN, vec3(uv + o1, L), dx, dy), textureGrad(uTN, vec3(uv + o2, L), dx, dy), w);
#else
  A = textureGrad(uTA, vec3(uv, L), dx, dy);
  B = textureGrad(uTN, vec3(uv, L), dx, dy);
#endif
}

// Samples layer l at world P. nrm output is a world-space perturbation added to N.
TS layerAt(int l, vec3 P, vec3 dPx, vec3 dPy, vec3 N, float v, float farK, bool tri) {
  TS o; float s = uLay[l].w; vec4 A, B; vec3 pert;
#if NT_TRI
  if (tri) {
    vec3 w = pow(abs(N), vec3(6.0)); w /= (w.x + w.y + w.z);
    A = vec4(0.0); B = vec4(0.0); pert = vec3(0.0); float ws = 0.0;
    vec4 a, b;
    if (w.x > 0.08) { float sg = N.x < 0.0 ? 1.0 : -1.0; vec2 m = vec2(sg, -1.0) * s; tap(l, P.zy * m, dPx.zy * m, dPy.zy * m, v, a, b); A += a * w.x; B += b * w.x; vec2 t = b.xy * 2.0 - 1.0; pert += vec3(0.0, t.y, t.x * sg) * w.x; ws += w.x; }
    if (w.z > 0.08) { float sg = N.z < 0.0 ? -1.0 : 1.0; vec2 m = vec2(sg, -1.0) * s; tap(l, P.xy * m, dPx.xy * m, dPy.xy * m, v, a, b); A += a * w.z; B += b * w.z; vec2 t = b.xy * 2.0 - 1.0; pert += vec3(t.x * sg, t.y, 0.0) * w.z; ws += w.z; }
    if (w.y > 0.08) { tap(l, P.xz * s, dPx.xz * s, dPy.xz * s, v, a, b); A += a * w.y; B += b * w.y; vec2 t = b.xy * 2.0 - 1.0; pert += vec3(t.x, 0.0, -t.y) * w.y; ws += w.y; }
    A /= ws; B /= ws; pert /= ws;
  } else
#endif
  {
    tap(l, P.xz * s, dPx.xz * s, dPy.xz * s, v, A, B);
    vec2 t = B.xy * 2.0 - 1.0; pert = vec3(t.x, 0.0, -t.y);
  }
#if NT_FAR
  if (farK > 0.01) {
    // a much larger copy carries structure into the distance
    float s2 = s * 0.137; vec4 a2, b2; vec3 p2;
    vec2 q, qx, qy; int ax = 0;
    if (tri && abs(N.y) < 0.75) { if (abs(N.x) > abs(N.z)) { ax = 1; q = P.zy; qx = dPx.zy; qy = dPy.zy; } else { ax = 2; q = P.xy; qx = dPx.xy; qy = dPy.xy; } q.y = -q.y; qx.y = -qx.y; qy.y = -qy.y; }
    else { q = P.xz; qx = dPx.xz; qy = dPy.xz; }
    a2 = textureGrad(uTA, vec3(q * s2 + 0.31, float(l)), qx * s2, qy * s2); b2 = textureGrad(uTN, vec3(q * s2 + 0.31, float(l)), qx * s2, qy * s2);
    vec2 t = b2.xy * 2.0 - 1.0; p2 = ax == 0 ? vec3(t.x, 0.0, -t.y) : ax == 1 ? vec3(0.0, t.y, t.x) : vec3(t.x, t.y, 0.0);
    A = mix(A, a2, farK * 0.75); B = mix(B, b2, farK * 0.75); pert = mix(pert, p2 * 1.3, farK * 0.8);
  }
#endif
  o.a = A.rgb * uLay[l].rgb; o.h = A.a; o.n = pert; o.r = uLay2[l].z > 0.0 ? uLay2[l].z : B.z; o.ao = B.a;
  return o;
}

float caustic(vec2 p, float t) {
  vec2 i = p; float c = 1.0;
  for (int n = 0; n < 3; n++) { float tt = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); }
  c = 1.17 - pow(c / 3.0, 1.4); return pow(abs(c), 8.0);
}
`;

const SURF = /* glsl */`
vec3 P = s.P; float dist = length(cameraPosition - P);
vec3 dPx = dFdx(P), dPy = dFdy(P);
vec2 un = (P.xz - uNear.xy) * uNear.z, uf = (P.xz - uFar.xy) * uFar.z;
vec2 e2 = min(un, 1.0 - un); float inN = uNear.w > 0.0 ? smoothstep(0.0, uNear.w, min(e2.x, e2.y)) : 1.0;
vec4 c0, c1, c2, c3;
if (inN >= 1.0) { c0 = ctl(un, 0.0); c1 = ctl(un, 1.0); c2 = ctl(un, 2.0); c3 = ctl(un, 3.0); }
else {
  c0 = ctl(uf, 4.0); c1 = ctl(uf, 5.0); c2 = ctl(uf, 6.0); c3 = ctl(uf, 7.0);
  if (inN > 0.0) { c0 = mix(c0, ctl(un, 0.0), inN); c1 = mix(c1, ctl(un, 1.0), inN); c2 = mix(c2, ctl(un, 2.0), inN); c3 = mix(c3, ctl(un, 3.0), inN); }
}
#ifdef NT_HOLES
if (inN > 0.5 && c3.a > 0.5) discard;
#endif
vec2 nxz = c2.xy * 2.0 - 1.0; vec3 Nc = vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.02)), nxz.y);
vec3 N = normalize(mix(Nc, s.Ng, 0.25 * (1.0 - smoothstep(20.0, 80.0, dist))));

vec4 m1 = texture(uTN0, P.xz / ${TUNING.terrainMacroM.toFixed(1)});
vec4 m2 = texture(uTN0, P.xz / 730.0 + 0.37);
vec4 m3 = texture(uTN0, P.xz / 11.0 + 0.71);
float brk = (m3.r - 0.5) * 0.5 + (m1.g - 0.5) * 0.5;

// weights
float W[8];
float rock = max(c0.g, 1.0 - smoothstep(uRule.y, uRule.x, N.y + brk * 0.12));
float canopy = c3.r;
float alt = nSat(c0.r + brk * 0.5 * (1.0 - abs(c0.r * 2.0 - 1.0)));
float rem = 1.0;
float snow = nSat(c1.g * 1.2 - 0.1 + brk * 0.6 * step(0.01, c1.g));
float wsnow = max(kitSnow(), uWeatherN.z);
if (wsnow > 0.0) snow = max(snow, nSnowMask(wsnow, N.y, m3.g * 0.6 + m1.r * 0.4));
#define TAKE(i, v) { float t_ = nSat(v); W[i] = rem * t_; rem *= 1.0 - t_; }
TAKE(5, snow)
TAKE(2, rock)
TAKE(3, c0.b + brk * 0.5 * step(0.01, c0.b))
TAKE(4, c1.r + brk * 0.5 * step(0.01, c1.r))
TAKE(6, c0.a + brk * 0.4 * step(0.01, c0.a))
TAKE(7, smoothstep(0.25, 0.75, canopy + brk * 0.4))
TAKE(1, alt)
W[0] = rem;

int i0 = 0, i1 = 0; float w0 = -1.0, w1 = -1.0;
for (int i = 0; i < 8; i++) { if (W[i] > w0) { w1 = w0; i1 = i0; w0 = W[i]; i0 = i; } else if (W[i] > w1) { w1 = W[i]; i1 = i; } }

float farK = smoothstep(25.0, 160.0, dist);
float v = m1.b * 0.7 + m3.b * 0.3;

#if NT_POM > 0
if (dist < uRule2.y && i0 != 2) {
  float fade = 1.0 - smoothstep(uRule2.y * 0.5, uRule2.y, dist);
  float sc = uLay[i0].w, dep = uLay2[i0].x * fade;
  vec2 dir = -s.V.xz / max(s.V.y, 0.25) * dep;
  float k = v * 8.0, ii = floor(k); vec2 off = fract(k) < 0.5 ? sin(vec2(3.0, 7.0) * ii) : sin(vec2(3.0, 7.0) * (ii + 1.0));
  float st = 1.0 / float(NT_POM), d = 0.0, prev = 0.0, hd = 0.0, ph = 0.0;
  for (int i = 0; i < NT_POM; i++) {
    hd = 1.0 - textureGrad(uTA, vec3((P.xz + dir * d) * sc + off, float(i0)), dPx.xz * sc, dPy.xz * sc).a;
    if (d >= hd) break; prev = d; ph = hd; d += st;
  }
  float a = hd - d, b = ph - prev; d = mix(d, prev, nSat(a / min(a - b, -1e-4)));
  P.xz += dir * d;
}
#endif

TS A = layerAt(i0, P, dPx, dPy, N, v, farK, i0 == 2 || i0 == 6);
float bl = 0.0; float rockW = i0 == 2 ? 1.0 : 0.0, grassW = i0 <= 1 ? 1.0 : 0.0, snowW = i0 == 5 ? 1.0 : 0.0;
float porous = uLay2[i0].w;
if (w1 > 0.02) {
  TS B = layerAt(i1, P, dPx, dPy, N, v, farK, i1 == 2 || i1 == 6);
  float ha = A.h + w0 * 1.2, hb = B.h + w1 * 1.2, mx = max(ha, hb) - 0.25;
  float ka = max(ha - mx, 0.0), kb = max(hb - mx, 0.0) * smoothstep(0.02, 0.15, w1);
  bl = kb / max(ka + kb, 1e-4);
  A.a = mix(A.a, B.a, bl); A.n = mix(A.n, B.n, bl); A.r = mix(A.r, B.r, bl); A.ao = mix(A.ao, B.ao, bl); A.h = mix(A.h, B.h, bl);
  rockW = mix(rockW, i1 == 2 ? 1.0 : 0.0, bl); grassW = mix(grassW, i1 <= 1 ? 1.0 : 0.0, bl); snowW = mix(snowW, i1 == 5 ? 1.0 : 0.0, bl);
  porous = mix(porous, uLay2[i1].w, bl);
}
vec3 alb = A.a;

// macro variation
float mac = uRule.z;
alb *= mix(1.0, 0.72 + 0.56 * (m1.r * 0.5 + m2.r * 0.5), mac);
float dry = nSat((1.0 - c3.b) * 0.8 + (m2.g - 0.5) * 0.9 + (m1.g - 0.5) * 0.5);
alb *= mix(vec3(1.0), uDry, dry * grassW * mac);
alb *= 1.0 - 0.25 * smoothstep(0.5, 0.9, c3.g) * (1.0 - snowW);

// sedimentary bands
if (uRule.w > 0.0) {
  float y = (P.y + (m2.b - 0.5) * 30.0 + (m1.r - 0.5) * 3.0) * uRule2.x;
  float b1 = texture(uTN0, vec2(0.13, y * 0.05)).r, b2 = texture(uTN0, vec2(0.61, y * 0.23)).g, b3 = texture(uTN0, vec2(0.4, y * 0.011)).b;
  vec3 band = mix(vec3(0.72, 0.62, 0.58), vec3(1.25, 1.18, 1.08), b1) * mix(vec3(0.9), vec3(1.1), b2);
  band = mix(band, band * vec3(1.15, 1.2, 1.25), smoothstep(0.6, 0.8, b3));
  // varnish streaks down the faces
  float streak = texture(uTN0, vec2((P.x + P.z) * 0.02, P.y * 0.002)).b;
  band *= mix(1.0, 0.7 + 0.5 * streak, 0.7);
  alb *= mix(vec3(1.0), band, uRule.w * (rockW + 0.25 * (1.0 - rockW)));
}

// grass underlay so the ground matches the blades beyond their range
if (uGrassP.y > 0.0) {
  float g = c1.a * grassW * uGrassP.y * (1.0 - canopy * 0.7);
  vec3 gc = uGrass * mix(vec3(1.0), uDry * 1.3, dry) * (0.75 + 0.5 * m3.g) * mix(1.0, 0.8 + 0.4 * m1.r, mac);
  float k = smoothstep(uGrassP.x * 0.5, uGrassP.x, dist);
  alb = mix(alb, gc * (0.6 + 0.8 * nSat(nLum(A.a) / max(nLum(uAvg[0]), 1e-3) * 0.5)), g * mix(0.45, 0.85, k));
  A.r = mix(A.r, 0.9, g * k);
}

// distant forest canopy painted on the ground
vec3 pert = A.n;
float fc = canopy * smoothstep(uGrassP.z * 0.7, uGrassP.z, dist) * uGrassP.w;
if (fc > 0.01) {
  vec2 q = P.xz / 160.0; vec4 t1 = texture(uTN0, q), t2 = texture(uTN0, q + vec2(0.004, 0.003));
  vec4 t3 = texture(uTN0, P.xz / 900.0);
  float crown = 1.0 - t1.a;
  vec3 cc = uCanopy * (0.55 + 0.9 * crown) * (0.8 + 0.4 * t3.r) * mix(vec3(1.0), vec3(1.3, 1.1, 0.8), t3.g * 0.5);
  float k = smoothstep(0.2, 0.6, fc + (t1.b - 0.5) * 0.5);
  alb = mix(alb, cc, k); A.r = mix(A.r, 0.95, k); A.ao = mix(A.ao, 0.5 + 0.5 * crown, k);
  pert = mix(pert, vec3(t1.a - t2.a, 0.0, t1.g - t2.g) * 6.0, k);
}

// weather
float wet = max(max(c1.b, kitWet()), uWeatherN.y) * (1.0 - snowW);
if (uWeatherN.x > 0.0) alb = mix(alb, vec3(0.32, 0.25, 0.18), uWeatherN.x * smoothstep(0.5, 0.95, N.y) * (0.5 + 0.5 * m3.r) * 0.7);
if (wet > 0.0) {
  nWet(alb, A.r, wet, porous);
  float puddle = smoothstep(0.55, 0.75, wet * (1.0 - A.h) * 1.3 + (m1.a - 0.5) * 0.4) * smoothstep(0.93, 0.99, N.y) * step(0.01, kitWet() + uWeatherN.y);
  A.r = mix(A.r, 0.04, puddle); pert *= 1.0 - puddle; alb *= 1.0 - 0.3 * puddle;
}

s.Ng = N;
s.N = normalize(N + pert * (1.0 - 0.5 * farK * (1.0 - rockW)));
s.albedo = alb; s.rough = clamp(A.r, 0.05, 1.0);
float occ = mix(1.0, c2.b, 0.9) * (1.0 - 0.55 * canopy * (1.0 - fc));
s.ao = A.ao * occ;
s.specular = mix(0.8, 0.5, grassW);
// baked far shadow; near the camera the cascades own it
float sv = c2.a;
#ifdef KIT_SHADOWS
sv = mix(1.0, sv, uMiscT.z > 0.0 ? smoothstep(uMiscT.z * 0.6, uMiscT.z, dist) : 1.0);
#endif
s.sunVis = sv * mix(1.0, 0.35, canopy * smoothstep(60.0, 160.0, dist) * (1.0 - fc));

// under water: caustics and absorption of sunlight
if (uRule2.w > 0.5 && P.y < uRule2.z) {
  float dep = uRule2.z - P.y;
  s.custom0 = vec4(exp(-uWaterA.rgb * dep * 1.5), 1.0);
  s.rough = max(s.rough, 0.6);
#if NT_CAUSTIC
  if (uWaterA.a > 0.0 && dist < 120.0) {
    vec2 q = mod(P.xz * 1.3, 6.28318) - 250.0;
    float c = caustic(q, kitTime() * 0.6) ;
    s.custom0.rgb *= 1.0 + c * uWaterA.a * 2.5 * smoothstep(0.0, 0.6, dep) * exp(-dep * 0.25);
  }
#endif
}
#if NT_SPARKLE
if (snowW > 0.5 && dist < 40.0) { vec3 cell = floor(P * 90.0); float g = nHash3(cell + floor(s.V * 20.0)); s.custom1.x = step(0.996, g) * snowW * (1.0 - dist / 40.0); }
#endif
`;

const DIRECT = /* glsl */`
if (s.custom0.a > 0.0) l.color *= s.custom0.rgb;
kitBRDF(s, l, diffuse, specular);
specular += l.color * s.custom1.x * 2.0;
`;
const INDIRECT = /* glsl */`
if (s.custom0.a > 0.0) { i.E *= min(s.custom0.rgb, vec3(1.0)); i.radiance *= 0.2; }
kitAmbient(s, i, diffuse, specular);
`;

const POROUS = { sand: 1, dirt: 1, mud: 0.8, gravel: 0.8, rock: 0.6, grass: 0.3, leaves: 0.5, snow: 0, ice: 0 };

export function terrainMaterial(ctx, o) {
  const Q = ctx.tier, L = o.tex.layers, R = o.rules, lvl = ctx.engine.q.level;
  const v4 = (a, b, c, d) => new THREE.Vector4(a, b, c, d), v3 = a => new THREE.Vector3(...a);
  const cosd = d => Math.cos(d * Math.PI / 180);
  const U = Object.assign(o.uniforms, {
    uTA: { value: o.tex.a }, uTN: { value: o.tex.n }, uTC: { value: o.ctlTex }, uTN0: { value: o.noise },
    uNear: { value: v4(o.near.x0, o.near.z0, 1 / o.near.size, o.hasFar ? 0.04 : 0) }, uFar: { value: v4(o.far.x0, o.far.z0, 1 / o.far.size, 0) },
    uLay: { value: L.map(l => v4(...l.tint, 1 / l.sizeM)) },
    uLay2: { value: L.map(l => v4(l.depthM, l.rotate, l.rough, POROUS[l.surface] ?? 0.7)) },
    uAvg: { value: L.map(l => v3(l.avg)) },
    uRule: { value: v4(cosd(R.rockSlopeDeg[0]), cosd(R.rockSlopeDeg[1]), R.macro, R.strata || 0) },
    uRule2: { value: v4(1 / (R.strataM || 8), TUNING.terrainPomFadeM, o.water ?? -1e5, o.water !== undefined ? 1 : 0) },
    uDry: { value: v3(R.dryTint || [1, 1, 1]) }, uCanopy: { value: v3(o.biome.canopyColor || [0.04, 0.06, 0.02]) },
    uGrass: o.uniforms.uGrass || { value: v3(o.biome.grass?.color || L[0].avg) },
    uGrassP: o.uniforms.uGrassP || { value: v4(30, 0, 1e6, 0) },
    uWaterA: o.uniforms.uWaterA || { value: v4(0.4, 0.08, 0.05, 0) },
    uMiscT: { value: v4(0, 0, ctx.bridge.fb?.cascades ? 150 : 0, 0) },
    uWeatherN: ctx.shared.uWeatherN,
  });
  const defines = { NT_ANTI: Q.antiTile, NT_TRI: Q.triplanar, NT_FAR: lvl >= 1 ? 1 : 0, NT_POM: Q.pom, NT_CAUSTIC: Q.caustics, NT_SPARKLE: lvl >= 2 ? 1 : 0 };
  if (o.holes) defines.NT_HOLES = 1;
  const m = ctx.bridge.lit({ key: `terrain${lvl}${o.holes ? 'h' : ''}`, defines, uniforms: U, pars: PARS, surface: SURF, direct: DIRECT, indirect: INDIRECT, samplers: 4, avg: L[0].avg, reflections: true });
  m.userData.setWater = w => { U.uRule2.value.z = w.level; U.uRule2.value.w = 1; U.uWaterA.value.set(...w.absorb, w.caustics ? 1 : 0); };
  m.userData.update = () => { U.uRule.value.set(cosd(R.rockSlopeDeg[0]), cosd(R.rockSlopeDeg[1]), R.macro, R.strata || 0); };
  return m;
}
