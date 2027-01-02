// Layered terrain material.
import * as THREE from '../../three.gl.js';
import { NOISE, WEATHER } from './common.js';
import { TUNING } from '../tuning.js';

const PARS = /* glsl */`
uniform highp sampler2DArray uTA, uTN, uTC;
uniform sampler2D uTN0;
uniform vec4 uNear, uFar;          // x0, z0, 1/size, blend
uniform vec4 uLay[8];              // tint rgb, 1/sizeM
uniform vec4 uLay2[8];             // depth, array layer, rough override, porous
uniform vec3 uAvg[8];
uniform vec4 uRule;                // rock cos lo, rock cos hi, macro, strata
uniform vec4 uRule2;               // strata freq, pom fade, water level, has water
uniform vec3 uDry, uCanopy, uGrass;
uniform vec4 uGrassP;              // radius, amount, canopy start, canopy amount
uniform vec4 uWaterA;              // absorb rgb, caustics
uniform vec4 uAer;                 // rock layer, 1/size, ground layer, 1/size (-1 = none)
uniform vec3 uAerA, uAerB;         // 1 / mean albedo
uniform vec4 uGDry;                // dry grass rgb, dryness
uniform float uShadowR;
uniform vec4 uCliff;               // relief depth / size, bump, ledge cover, contrast
uniform vec4 uForm;                // formation tint rgb, height where it begins
uniform vec4 uForm2;               // formation blend width, macro tone, scrub amount, scrub scale
uniform vec3 uScrub, uCrownA;
uniform vec4 uCrown;               // layer, 1/forest size, scrub start, 1/scrub size
${NOISE}${WEATHER}

vec4 ctl(vec2 uv, float l) { return texture(uTC, vec3(uv, l)); }

struct TS { vec3 a; float h; vec3 n; float r; float ao; };

vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// One planar sample with offset variation. Returns tangent normal in the plane's (u, -v) frame.
void tap(int l, vec2 uv, vec2 dx, vec2 dy, float v, out vec4 A, out vec4 B) {
  float L = uLay2[l].y;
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
    float s2 = s * (tri ? 0.29 : 0.137); vec4 a2, b2; vec3 p2;
    if (tri && abs(N.y) < 0.9) {
      float wx = smoothstep(0.35, 0.65, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4)); vec2 m = vec2(s2, -s2);
      vec4 ax_ = textureGrad(uTA, vec3(P.zy * m + 0.31, uLay2[l].y), dPx.zy * m, dPy.zy * m), az_ = textureGrad(uTA, vec3(P.xy * m + 0.31, uLay2[l].y), dPx.xy * m, dPy.xy * m);
      vec4 bx_ = textureGrad(uTN, vec3(P.zy * m + 0.31, uLay2[l].y), dPx.zy * m, dPy.zy * m), bz_ = textureGrad(uTN, vec3(P.xy * m + 0.31, uLay2[l].y), dPx.xy * m, dPy.xy * m);
      a2 = mix(az_, ax_, wx); b2 = mix(bz_, bx_, wx);
      vec2 tx = bx_.xy * 2.0 - 1.0, tz = bz_.xy * 2.0 - 1.0; p2 = mix(vec3(tz.x, tz.y, 0.0), vec3(0.0, tx.y, tx.x), wx);
    } else {
      a2 = textureGrad(uTA, vec3(P.xz * s2 + 0.31, uLay2[l].y), dPx.xz * s2, dPy.xz * s2); b2 = textureGrad(uTN, vec3(P.xz * s2 + 0.31, uLay2[l].y), dPx.xz * s2, dPy.xz * s2);
      vec2 t = b2.xy * 2.0 - 1.0; p2 = vec3(t.x, 0.0, -t.y);
    }
    if (tri) { A.rgb = mix(A.rgb, A.rgb * 0.45 + a2.rgb * 0.55 + (a2.rgb - A.rgb) * 0.3, farK); A.a = mix(A.a, a2.a, farK * 0.5); B = mix(B, b2, farK * 0.5); pert = pert * (1.0 - 0.4 * farK) + p2 * 1.2 * farK; }
    else { A = mix(A, a2, farK * 0.75); B = mix(B, b2, farK * 0.75); pert = mix(pert, p2 * 1.3, farK * 0.8); }
  }
#endif
  o.a = A.rgb * uLay[l].rgb; o.h = A.a; o.n = pert; o.r = uLay2[l].z > 0.0 ? uLay2[l].z : B.z; o.ao = B.a;
  return o;
}

#if NT_CLIFF
// One projection of the cliff wall texture. Returns albedo and height; pert in tangent space; sh = self shadow.
void cliffTap(vec2 uv, vec2 dx, vec2 dy, vec3 Lt, float L, out vec4 A, out vec3 T, out float ao, out float sh) {
  A = textureGrad(uTA, vec3(uv, L), dx, dy);
  vec4 B = textureGrad(uTN, vec3(uv, L), dx, dy);
  vec2 t = B.xy * 2.0 - 1.0; T = vec3(t.x, -t.y, sqrt(max(1.0 - dot(t, t), 0.05))); ao = B.a; sh = 1.0;
#if NT_CLIFF > 1
  if (Lt.z > 0.02) {
    // march toward the sun through the wall's relief
    float k = uCliff.x / max(Lt.z, 0.15); float occ = 0.0;
    for (int i = 1; i <= 5; i++) {
      float d = float(i * i) * 0.0016 + 0.002;
      float h = textureGrad(uTA, vec3(uv + Lt.xy * d, L), dx * 2.0, dy * 2.0).a;
      occ = max(occ, ((h - A.a) * k - d) / (d * 0.5 + 0.002));
    }
    sh = 1.0 - nSat(occ) * 0.85;
  }
#endif
}
// Biplanar cliff sample. uv runs right and down as seen from outside.
void cliffAt(vec3 P, vec3 dPx, vec3 dPy, vec3 N, float sc, vec2 o, vec3 Ls, out vec4 A, out vec3 pert, out float ao, out float sh) {
  float L = uAer.x;
  vec2 w = abs(N.xz) + 1e-4; w = w * w; w = w * w; w /= w.x + w.y;
  A = vec4(0.0); pert = vec3(0.0); ao = 0.0; sh = 0.0; float ws = 0.0;
  vec4 a; vec3 t; float q, s;
  if (w.x > 0.1) {
    float sg = N.x > 0.0 ? -1.0 : 1.0; vec2 m = vec2(sg, -1.0) * sc;
    cliffTap(P.zy * m + o, dPx.zy * m, dPy.zy * m, vec3(Ls.z * sg, -Ls.y, abs(Ls.x) * step(0.0, Ls.x * N.x)), L, a, t, q, s);
    A += a * w.x; pert += vec3(0.0, -t.y, t.x * sg) * w.x; ao += q * w.x; sh += s * w.x; ws += w.x;
  }
  if (w.y > 0.1) {
    float sg = N.z > 0.0 ? 1.0 : -1.0; vec2 m = vec2(sg, -1.0) * sc;
    cliffTap(P.xy * m + o + 0.37, dPx.xy * m, dPy.xy * m, vec3(Ls.x * sg, -Ls.y, abs(Ls.z) * step(0.0, Ls.z * N.z)), L, a, t, q, s);
    A += a * w.y; pert += vec3(t.x * sg, -t.y, 0.0) * w.y; ao += q * w.y; sh += s * w.y; ws += w.y;
  }
  A /= ws; pert /= ws; ao /= ws; sh /= ws;
}
#endif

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
TAKE(3, c0.b * (0.75 + 0.5 * m3.g) + brk * 0.7 * step(0.01, c0.b))
TAKE(4, c1.r + brk * 0.5 * step(0.01, c1.r))
TAKE(6, c0.a + brk * 0.4 * step(0.01, c0.a))
TAKE(7, smoothstep(0.35, 0.85, canopy + brk * 0.5))
TAKE(1, alt)
W[0] = rem;

int i0 = 0, i1 = 0; float w0 = -1.0, w1 = -1.0;
for (int i = 0; i < 8; i++) { if (W[i] > w0) { w1 = w0; i1 = i0; w0 = W[i]; i0 = i; } else if (W[i] > w1) { w1 = W[i]; i1 = i; } }

float farK = smoothstep(30.0, 220.0, dist);
float v = m1.b * 0.7 + m3.b * 0.3;

#if NT_POM > 0
if (dist < uRule2.y && i0 != 2) {
  float fade = 1.0 - smoothstep(uRule2.y * 0.5, uRule2.y, dist);
  float sc = uLay[i0].w, dep = uLay2[i0].x * fade;
  vec2 dir = -s.V.xz / max(s.V.y, 0.25) * dep;
  float k = v * 8.0, ii = floor(k); vec2 off = fract(k) < 0.5 ? sin(vec2(3.0, 7.0) * ii) : sin(vec2(3.0, 7.0) * (ii + 1.0));
  float st = 1.0 / float(NT_POM), d = 0.0, prev = 0.0, hd = 0.0, ph = 0.0;
  for (int i = 0; i < NT_POM; i++) {
    hd = 1.0 - textureGrad(uTA, vec3((P.xz + dir * d) * sc + off, uLay2[i0].y), dPx.xz * sc, dPy.xz * sc).a;
    if (d >= hd) break; prev = d; ph = hd; d += st;
  }
  float a = hd - d, b = ph - prev; d = mix(d, prev, nSat(a / min(a - b, -1e-4)));
  P.xz += dir * d;
}
#endif

bool steep = N.y < 0.85;
TS A = layerAt(i0, P, dPx, dPy, N, v, farK, i0 == 2 || i0 == 6 || steep);
float bl = 0.0; float rockW = i0 == 2 ? 1.0 : 0.0, grassW = i0 <= 1 ? 1.0 : 0.0, snowW = i0 == 5 ? 1.0 : 0.0;
float porous = uLay2[i0].w;
if (w1 > 0.02) {
  TS B = layerAt(i1, P, dPx, dPy, N, v, farK, i1 == 2 || i1 == 6 || steep);
  float ha = A.h + w0 * 1.2, hb = B.h + w1 * 1.2, mx = max(ha, hb) - 0.25;
  float ka = max(ha - mx, 0.0), kb = max(hb - mx, 0.0) * smoothstep(0.02, 0.15, w1);
  bl = kb / max(ka + kb, 1e-4);
  A.a = mix(A.a, B.a, bl); A.n = mix(A.n, B.n, bl); A.r = mix(A.r, B.r, bl); A.ao = mix(A.ao, B.ao, bl); A.h = mix(A.h, B.h, bl);
  rockW = mix(rockW, i1 == 2 ? 1.0 : 0.0, bl); grassW = mix(grassW, i1 <= 1 ? 1.0 : 0.0, bl); snowW = mix(snowW, i1 == 5 ? 1.0 : 0.0, bl);
  porous = mix(porous, uLay2[i1].w, bl);
}
vec3 alb = A.a;
if (uAvg[5].g < 0.5) alb = mix(alb, vec3(0.8, 0.83, 0.88) * (0.9 + 0.1 * A.h), snowW);

// macro variation
float mac = uRule.z;
alb *= mix(1.0, 0.72 + 0.56 * (m1.r * 0.5 + m2.r * 0.5), mac);
float dry = nSat((1.0 - c3.b) * 0.8 + (m2.g - 0.5) * 0.9 + (m1.g - 0.5) * 0.5);
alb *= mix(vec3(1.0), uDry, dry * grassW * mac);
alb *= 1.0 - 0.15 * smoothstep(0.5, 0.9, c3.g) * (1.0 - snowW);

// sedimentary bands
if (uRule.w > 0.0) {
  float y = (P.y + (m2.b - 0.5) * 30.0 + (m1.r - 0.5) * 3.0) * uRule2.x;
  float b1 = texture(uTN0, vec2(0.13, y * 0.05)).r, b2 = texture(uTN0, vec2(0.61, y * 0.23)).g, b3 = texture(uTN0, vec2(0.4, y * 0.011)).b;
  b1 = smoothstep(0.3, 0.7, b1);
  vec3 band = mix(vec3(0.7, 0.58, 0.54), vec3(1.22, 1.15, 1.06), b1) * mix(vec3(0.88), vec3(1.12), b2);
  band = mix(band, band * vec3(1.1, 1.22, 1.3), smoothstep(0.6, 0.75, b3));
  // varnish streaks down the faces
  float sx_ = abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4);
  float streak = mix(texture(uTN0, vec2(P.x * 0.012, P.y * 0.0015)).b, texture(uTN0, vec2(P.z * 0.012 + 0.5, P.y * 0.0015)).b, sx_);
  band *= mix(1.0, 0.65 + 0.55 * streak, 0.8);
#if NT_CLIFF
  alb *= mix(vec3(1.0), band, uRule.w * (0.5 * rockW + 0.15 * (1.0 - rockW)));
#else
  alb *= mix(vec3(1.0), band, uRule.w * (rockW + 0.2 * (1.0 - rockW)));
#endif
}

vec3 pert = A.n;
float relief = 0.0, cliffSh = 1.0;

#if NT_CLIFF
// landscape-scale walls take over from the close rock texture
float wallK = rockW * smoothstep(8.0, 60.0, dist) * (1.0 - smoothstep(0.72, 0.9, N.y));
if (wallK > 0.01) {
  vec3 Ls = kitSunDir();
  vec4 a1; vec3 p1; float o1, s1;
  float big = smoothstep(250.0, 1400.0, dist);
  cliffAt(P, dPx, dPy, N, uAer.y, vec2(0.0), Ls, a1, p1, o1, s1);
  if (big > 0.01) {
    vec4 a2; vec3 p2; float o2, s2;
    cliffAt(P, dPx, dPy, N, uAer.y * 0.31, vec2(0.53, 0.21), Ls, a2, p2, o2, s2);
    float k = big * 0.65;
    a1 = mix(a1, a2, k); p1 = mix(p1, p2 * 1.2 + p1 * 0.5, k); o1 = mix(o1, o2, k); s1 = mix(s1, s2, k);
  }
  vec3 ratio = a1.rgb * uAerA;
  ratio = max(1.0 + (ratio - 1.0) * uCliff.w, 0.15);
  vec3 wall = uAvg[2] * ratio;
  // broad tonal drift across the massif
  wall *= 1.0 + (m2.r - 0.5) * uForm2.y + (m2.g - 0.5) * uForm2.y * vec3(0.3, 0.0, -0.3);
  if (uForm.w < 1e5) {
    float fk = smoothstep(uForm.w - uForm2.x, uForm.w + uForm2.x, P.y + (m2.b - 0.5) * uForm2.x * 3.0 + (a1.a - 0.5) * uForm2.x);
    wall *= mix(vec3(1.0), uForm.rgb, fk);
  }
  vec3 wn = normalize(N + p1 * uCliff.y);
  // soil and scrub lodge on ledges
  float ledge = smoothstep(0.45, 0.8, wn.y + (m1.g - 0.5) * 0.5 + (m3.b - 0.5) * 0.3) * uCliff.z;
  wall = mix(wall, uScrub * (0.6 + 0.8 * m3.r), ledge);
  alb = mix(alb, wall, wallK);
  pert = mix(pert, p1 * uCliff.y + pert * 0.3 * (1.0 - big), wallK);
  A.ao = mix(A.ao, o1, wallK); A.r = mix(A.r, 0.88, wallK);
  cliffSh = mix(1.0, s1, wallK);
  relief = (a1.a - 0.5) * wallK;
}
#endif

// aerial-scale structure for the middle and far distance
#if NT_AER
float aerK = smoothstep(12.0, 90.0, dist);
vec3 aerMod = vec3(1.0);
if (aerK > 0.01) {
  bool isRock = rockW > 0.5;
  float L = isRock ? uAer.x : uAer.z, sc = isRock ? uAer.y : uAer.w;
  float big = smoothstep(300.0, 1500.0, dist);
  vec4 a1, b1; vec3 p2;
#if NT_CLIFF
  if (isRock) {
    // gentler rock seen from above
    float s3 = uAer.y * 1.3;
    a1 = textureGrad(uTA, vec3(P.xz * s3, L), dPx.xz * s3, dPy.xz * s3); b1 = textureGrad(uTN, vec3(P.xz * s3, L), dPx.xz * s3, dPy.xz * s3);
    vec2 t = b1.xy * 2.0 - 1.0; p2 = vec3(t.x, 0.0, -t.y);
    aerK *= 1.0 - wallK;
  }
#else
  if (isRock) {
    aerK *= smoothstep(40.0, 250.0, dist);
    vec3 w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;
    float s3 = sc;
    vec4 ax1 = textureGrad(uTA, vec3(P.zy * vec2(s3, -s3), L), dPx.zy * s3, dPy.zy * s3), az1 = textureGrad(uTA, vec3(P.xy * vec2(s3, -s3), L), dPx.xy * s3, dPy.xy * s3), ay1 = textureGrad(uTA, vec3(P.xz * s3, L), dPx.xz * s3, dPy.xz * s3);
    vec4 bx = textureGrad(uTN, vec3(P.zy * vec2(s3, -s3), L), dPx.zy * s3, dPy.zy * s3), bz = textureGrad(uTN, vec3(P.xy * vec2(s3, -s3), L), dPx.xy * s3, dPy.xy * s3), by = textureGrad(uTN, vec3(P.xz * s3, L), dPx.xz * s3, dPy.xz * s3);
    a1 = ax1 * w.x + ay1 * w.y + az1 * w.z; b1 = bx * w.x + by * w.y + bz * w.z;
    vec2 tx = bx.xy * 2.0 - 1.0, ty = by.xy * 2.0 - 1.0, tz = bz.xy * 2.0 - 1.0;
    p2 = vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, -ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z;
    if (big > 0.01) {
      float s4 = sc * 0.23;
      vec4 a2 = textureGrad(uTA, vec3(P.zy * vec2(s4, -s4), L), dPx.zy * s4, dPy.zy * s4) * w.x + textureGrad(uTA, vec3(P.xz * s4, L), dPx.xz * s4, dPy.xz * s4) * w.y + textureGrad(uTA, vec3(P.xy * vec2(s4, -s4), L), dPx.xy * s4, dPy.xy * s4) * w.z;
      a1 = mix(a1, a2, big * 0.6);
    }
  }
#endif
  else {
    a1 = textureGrad(uTA, vec3(P.xz * sc, L), dPx.xz * sc, dPy.xz * sc); b1 = textureGrad(uTN, vec3(P.xz * sc, L), dPx.xz * sc, dPy.xz * sc);
    if (big > 0.01) {
      float s3 = sc * 0.21; mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
      a1 = mix(a1, textureGrad(uTA, vec3(R * P.xz * s3, L), dPx.xz * s3, dPy.xz * s3), big * 0.7); b1 = mix(b1, textureGrad(uTN, vec3(R * P.xz * s3, L), dPx.xz * s3, dPy.xz * s3), big * 0.7);
    }
    vec2 t = b1.xy * 2.0 - 1.0; p2 = vec3(t.x, 0.0, -t.y);
  }
  vec3 ratio = clamp(a1.rgb * (isRock ? uAerA : uAerB), 0.5, 1.8);
  aerMod = mix(vec3(1.0), mix(vec3(nLum(ratio)), ratio, 0.3), aerK * (isRock ? 0.6 * (1.0 - 0.5 * uRule.w) : 0.35) * (1.0 - snowW * 0.6));
  alb *= aerMod;
  pert += p2 * aerK * (isRock ? 1.1 : 0.7);
  A.ao *= mix(1.0, b1.a, aerK * 0.8);
  relief += (a1.a - 0.5) * aerK;
  // snow thins over ribs of rock
  if (snowW > 0.01 && c1.g < 0.98) { float bare = smoothstep(0.1, 0.35, relief + (1.0 - c1.g) * 0.6) * snowW; alb = mix(alb, uAvg[2] * aerMod, bare); }
}
#else
vec3 aerMod = vec3(1.0);
#endif

// grass underlay so the ground matches the blades beyond their range
float gk = 0.0;
if (uGrassP.y > 0.0) {
  float g = c1.a * grassW * uGrassP.y * (1.0 - canopy * 0.7);
  if (g > 0.01) {
    vec4 n1 = texture(uTN0, P.xz / 23.0), n2 = texture(uTN0, P.xz / 4.1);
    float dryK = nSat(uGDry.w + (0.5 - c3.b) * 0.5 + (n1.g - 0.5) * 0.45 + (m1.g - 0.5) * 0.5);
    vec3 gc = mix(uGrass, uGDry.rgb, smoothstep(0.1, 0.9, dryK));
    float k = smoothstep(uGrassP.x * 0.25, uGrassP.x * 0.9, dist);
    // clumps of the sward, fading to an average with distance
    float clump = (1.0 - n2.a) * 0.5 + n2.b * 0.5;
    float tex = 0.7 + 0.6 * nSat(nLum(A.a) / max(nLum(uAvg[0]), 1e-3) * 0.5);
    gc *= mix(0.88, 1.1, n1.r) * mix(0.82, 1.12, clump) * aerMod * mix(tex, 1.0, k * 0.6);
    gk = g * k;
    alb = mix(alb, gc * mix(0.62, 0.92, k), g * mix(0.6, 0.92, k));
    A.r = mix(A.r, 0.95, g);
    A.ao = mix(A.ao, mix(0.6, 0.95, clump), gk);
    pert = mix(pert, vec3(n2.r - 0.5, 0.0, n2.g - 0.5) * 0.7 + vec3(n1.b - 0.5, 0.0, n1.a - 0.5) * 0.4, gk * 0.7);
  }
}
s.custom1.y = gk;

#if NT_CROWNS
// vegetation beyond the reach of real plants: whole crowns appear as cover rises
{
  float fc = canopy * smoothstep(uGrassP.z * 0.7, uGrassP.z, dist) * uGrassP.w;
  float sc = 0.0;
  if (uForm2.z > 0.0) sc = uForm2.z * (1.0 - rockW * 0.9) * (1.0 - snowW) * (1.0 - c1.r) * (1.0 - c0.b) * (0.3 + 1.4 * nSat(c3.b * 0.6 + m1.g * 0.6 + m2.g * 0.4 - 0.3)) * smoothstep(uCrown.z * 0.6, uCrown.z, dist);
  bool forest = fc > sc;
  float amt = forest ? nSat(fc * 1.15) : nSat(sc);
  if (amt > 0.01) {
    float k = forest ? uCrown.y : uCrown.w;
    vec2 q = P.xz * k; vec2 gx = dPx.xz * k, gy = dPy.xz * k;
    vec4 ca = textureGrad(uTA, vec3(q, uCrown.x), gx, gy), cb = textureGrad(uTN, vec3(q, uCrown.x), gx, gy);
    float px = smoothstep(0.012, 0.05, max(length(gx), length(gy)));
    float cov = mix(1.0 - smoothstep(amt - 0.04, amt + 0.04, ca.a), amt * 0.85, px);
    if (forest) cov = max(cov, smoothstep(0.6, 1.0, amt));
    vec3 Ls = kitSunDir(); vec2 sd = Ls.xz / max(Ls.y, 0.3) * 0.018;
    float sa = textureGrad(uTA, vec3(q + sd, uCrown.x), gx, gy).a;
    float shade = (1.0 - smoothstep(amt - 0.04, amt + 0.04, sa)) * (1.0 - px);
    vec3 cc = (forest ? uCanopy : uScrub) * clamp(ca.rgb * uCrownA, 0.4, 1.8) * (0.8 + 0.4 * m2.r);
    cc *= mix(vec3(1.0), vec3(1.2, 1.08, 0.85), m2.g * 0.5);
    alb = mix(alb, cc, cov); A.r = mix(A.r, 0.95, cov); A.ao = mix(A.ao, cb.a, cov);
    vec2 t = cb.xy * 2.0 - 1.0;
    pert = mix(pert, vec3(t.x, 0.0, -t.y) * 1.3, cov);
    s.custom1.z = max(shade * (1.0 - cov) * 0.75, cov * (1.0 - cb.a) * 0.8);
    gk *= 1.0 - cov; s.custom1.y = gk;
  }
}
#else
// distant forest canopy painted on the ground
float fc = canopy * smoothstep(uGrassP.z * 0.7, uGrassP.z, dist) * uGrassP.w;
if (fc > 0.01) {
  vec2 q = P.xz / 130.0; vec4 t1 = texture(uTN0, q);
  vec2 sd = kitSunDir().xz * 0.012;
  float lit = nSat(0.5 + (texture(uTN0, q + sd).a - t1.a) * 3.0);
  vec4 t3 = texture(uTN0, P.xz / 900.0), t4 = texture(uTN0, P.xz / 400.0 + 0.2);
  float crown = 1.0 - t1.a;
  vec3 cc = uCanopy * (0.5 + 0.8 * crown) * (0.75 + 0.5 * t3.r) * mix(vec3(1.0), vec3(1.25, 1.1, 0.85), t3.g * 0.6) * mix(vec3(1.0), vec3(0.7, 0.85, 1.0), smoothstep(0.55, 0.7, t4.r));
  float k = smoothstep(0.25, 0.55, fc + (t1.b - 0.5) * 0.4 + (crown - 0.5) * 0.4);
  alb = mix(alb, cc, k); A.r = mix(A.r, 0.95, k); A.ao = mix(A.ao, 0.45 + 0.55 * crown, k);
  s.custom1.z = k * (1.0 - lit) * 0.7;
  pert = mix(pert, vec3(0.0), k);
}

#endif
float fcK = canopy * smoothstep(uGrassP.z * 0.7, uGrassP.z, dist) * uGrassP.w;

// weather
float wet = max(max(c1.b, kitWet()), uWeatherN.y) * (1.0 - snowW);
if (uWeatherN.x > 0.0) alb = mix(alb, vec3(0.32, 0.25, 0.18), uWeatherN.x * smoothstep(0.5, 0.95, N.y) * (0.5 + 0.5 * m3.r) * 0.7);
if (wet > 0.0) {
  nWet(alb, A.r, wet, porous);
  float puddle = smoothstep(0.55, 0.75, wet * (1.0 - A.h) * 1.3 + (m1.a - 0.5) * 0.4) * smoothstep(0.93, 0.99, N.y) * step(0.01, kitWet() + uWeatherN.y);
  A.r = mix(A.r, 0.04, puddle); pert *= 1.0 - puddle; alb *= 1.0 - 0.3 * puddle;
}

s.Ng = N;
s.N = normalize(N + pert * (1.0 - 0.3 * farK * (1.0 - rockW)));
s.albedo = alb; s.rough = clamp(A.r, 0.05, 1.0);
float occ = mix(1.0, c2.b, 0.9) * (1.0 - 0.45 * canopy * (1.0 - fcK));
s.ao = A.ao * occ;
s.specular = mix(0.8, 0.3, grassW);
// baked terrain shadow reaches beyond the cascades
s.sunVis = c2.a * cliffSh * mix(1.0, 0.35, canopy * smoothstep(uShadowR * 0.6, uShadowR, dist) * (1.0 - fcK)) * (1.0 - s.custom1.z);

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

// Crags pushed out of steep faces. Depends only on position, so chunk borders agree.
const CRAG_PARS = /* glsl */`
uniform vec4 uCrag;   // amplitude m, 1/scale, cos lo, cos hi
uniform vec3 uEye;
float cH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cH(i), cH(i + vec3(1, 0, 0)), f.x), mix(cH(i + vec3(0, 1, 0)), cH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cH(i + vec3(0, 0, 1)), cH(i + vec3(1, 0, 1)), f.x), mix(cH(i + vec3(0, 1, 1)), cH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const CRAG = /* glsl */`
{
  float k = (1.0 - smoothstep(uCrag.w, uCrag.z, nNrm.y)) * (1.0 - smoothstep(150.0, 350.0, distance(nPos, uEye)));
  if (k > 0.0) {
    vec3 q = nPos * uCrag.y * vec3(1.0, 0.8, 1.0);
    float a = cN(q) - 0.5, b = cN(q * 2.3 + 7.0) - 0.5;
    float d = a * 1.8 + b * 0.6;
    nPos += normalize(vec3(nNrm.x, nNrm.y * 0.3, nNrm.z)) * d * uCrag.x * k;
  }
}`;

const DIRECT = /* glsl */`
if (s.custom0.a > 0.0) l.color *= s.custom0.rgb;
if (s.custom1.y > 0.01) {
  // distant sward shades like the blades it replaces
  vec3 d0 = vec3(0.0), s0 = vec3(0.0); kitBRDF(s, l, d0, s0);
  float w = nSat((dot(s.N, l.L) + 0.4) / 1.4), VoL = nSat(dot(s.V, -l.L)); VoL *= VoL;
  vec3 gd = s.albedo * (w * w * 1.05 + vec3(1.3, 1.35, 0.5) * 0.5 * (0.5 - 0.5 * dot(s.N, l.L)) * (0.25 + 2.4 * VoL * VoL)) * l.color * (0.31831 * 0.9);
  diffuse += mix(d0, gd, s.custom1.y); specular += s0 * (1.0 - s.custom1.y * 0.7);
} else kitBRDF(s, l, diffuse, specular);
specular += l.color * s.custom1.x * 2.0;
`;
const INDIRECT = /* glsl */`
if (s.custom0.a > 0.0) { i.E *= min(s.custom0.rgb, vec3(1.0)); i.radiance *= 0.2; }
kitAmbient(s, i, diffuse, specular);
`;

const POROUS = { sand: 1, dirt: 1, mud: 0.8, gravel: 0.8, rock: 0.6, grass: 0.3, leaves: 0.5, snow: 0, ice: 0 };

export function terrainMaterial(ctx, o) {
  const Q = ctx.tier, L = o.tex.layers, R = o.rules, lvl = ctx.engine.q.level, aer = o.tex.aerial || [], cr = aer.find(l => l.crowns);
  const v4 = (a, b, c, d) => new THREE.Vector4(a, b, c, d), v3 = a => new THREE.Vector3(...a);
  const cosd = d => Math.cos(d * Math.PI / 180);
  const U = Object.assign(o.uniforms, {
    uTA: { value: o.tex.a }, uTN: { value: o.tex.n }, uTC: { value: o.ctlTex }, uTN0: { value: o.noise },
    uNear: { value: v4(o.near.x0, o.near.z0, 1 / o.near.size, o.hasFar ? 0.04 : 0) }, uFar: { value: v4(o.far.x0, o.far.z0, 1 / o.far.size, 0) },
    uLay: { value: L.map(l => v4(...l.tint, 1 / l.sizeM)) },
    uLay2: { value: L.map(l => v4(l.depthM, l.layer, l.rough, POROUS[l.surface] ?? 0.7)) },
    uAvg: { value: L.map(l => v3(l.avg)) },
    uRule: { value: v4(cosd(R.rockSlopeDeg[0]), cosd(R.rockSlopeDeg[1]), R.macro, R.strata || 0) },
    uRule2: { value: v4(1 / (R.strataM || 8), TUNING.terrainPomFadeM, o.water ?? -1e5, o.water !== undefined ? 1 : 0) },
    uDry: { value: v3(R.dryTint || [1, 1, 1]) }, uCanopy: { value: v3(o.biome.canopyColor || [0.04, 0.06, 0.02]) },
    uGrass: o.uniforms.uGrass || { value: v3(o.biome.grass?.color || L[0].avg) },
    uGDry: o.uniforms.uGDry || { value: v4(...(o.biome.grass?.dryColor || [0.2, 0.17, 0.07]), o.biome.grass?.dry ?? 0.25) },
    uAer: { value: aer.length ? v4(aer[0].layer, 1 / aer[0].sizeM, (aer[1] || aer[0]).layer, 1 / (aer[1] || aer[0]).sizeM) : v4(-1, 1, -1, 1) },
    uAerA: { value: v3(aer[0] ? aer[0].avg.map(c => 1 / c) : [1, 1, 1]) }, uAerB: { value: v3(aer[0] ? (aer[1] || aer[0]).avg.map(c => 1 / c) : [1, 1, 1]) },
    uShadowR: { value: lvl ? Q.shadowRangeM : 1 },
    uCliff: { value: v4(aer[0] ? aer[0].depthM / aer[0].sizeM : 0.05, R.cliffBump ?? 1.3, R.ledgeCover ?? 0.5, R.cliffContrast ?? 1.1) },
    uForm: { value: v4(...(R.capTint || [1, 1, 1]), R.capM ?? 1e6) },
    uForm2: { value: v4(R.capBlendM ?? 40, R.cliffTone ?? 0.5, R.scrub ?? 0, R.scrubM ?? 60) },
    uCrown: { value: v4(cr ? cr.layer : 0, 1 / (R.crownM ?? 220), R.scrubFromM ?? 90, 1 / (R.scrubM ?? 90)) }, uCrownA: { value: v3(cr ? cr.avg.map(c => 1 / c) : [1, 1, 1]) },
    uScrub: { value: v3(R.scrubColor || o.biome.canopyColor || [0.05, 0.07, 0.03]) },
    uCrag: { value: v4(R.cragM || 0, 1 / (R.cragScaleM || 14), cosd(R.rockSlopeDeg[0] + 4), cosd(R.rockSlopeDeg[1] + 14)) }, uEye: ctx.shared.uEye,
    uGrassP: o.uniforms.uGrassP || { value: v4(30, 0, 1e6, 0) },
    uWaterA: o.uniforms.uWaterA || { value: v4(0.4, 0.08, 0.05, 0) },
    uWeatherN: ctx.shared.uWeatherN,
  });
  const defines = { NT_ANTI: Q.antiTile, NT_TRI: Q.triplanar, NT_FAR: lvl >= 1 ? 1 : 0, NT_AER: aer.length ? 1 : 0, NT_CLIFF: aer[0]?.cliff ? (lvl >= 2 ? 2 : 1) : 0, NT_CROWNS: cr ? 1 : 0, NT_POM: Q.pom, NT_CAUSTIC: Q.caustics, NT_SPARKLE: lvl >= 2 ? 1 : 0 };
  if (o.holes) defines.NT_HOLES = 1;
  const crag = lvl >= 2 && R.cragM > 0;
  const m = ctx.bridge.lit({ key: `terrain${lvl}${o.holes ? 'h' : ''}${aer.length ? 'a' : ''}${defines.NT_CLIFF}${defines.NT_CROWNS}${crag ? 'c' : ''}`, defines, uniforms: U, pars: PARS, ...(crag ? { vpars: CRAG_PARS, world: CRAG } : {}), surface: SURF, direct: DIRECT, indirect: INDIRECT, samplers: 4, avg: L[0].avg, reflections: true });
  m.userData.setWater = w => { U.uRule2.value.z = w.level; U.uRule2.value.w = 1; U.uWaterA.value.set(...w.absorb, w.caustics ? 1 : 0); };
  m.userData.update = () => { U.uRule.value.set(cosd(R.rockSlopeDeg[0]), cosd(R.rockSlopeDeg[1]), R.macro, R.strata || 0); };
  return m;
}
