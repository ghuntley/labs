// Water shading for the gl backend.
import * as THREE from '../../three.gl.js';
import { NOISE } from './common.js';
import { SKY_COMMON } from './sky.js';
import { macroNoise } from '../noise.js';
import { TUNING } from '../tuning.js';

const COMMON = /* glsl */`
uniform vec4 uWv[NW];      // dir x, dir z, k, amp
uniform vec4 uWv2[NW];     // omega, phase, steep, 0
uniform vec4 uWT;          // time, level, wave height, damp depth
uniform vec4 uWEye;        // eye xyz, below surface
uniform highp sampler2D uWDepth;
uniform vec4 uWD0, uWD1;   // x0 z0 1/size, regions (uWD0.w) / has far (uWD1.w)
uniform vec4 uWAbs;        // absorb rgb, fallback depth
uniform vec4 uWSca;        // scatter rgb, F0
uniform vec4 uWP;          // foam, surf, detail strength, 1/detailM
uniform vec4 uWP2;         // wind dir xz, scum, ice
uniform vec4 uWMask;       // cx cz radius, globe wobble
uniform vec3 uWGlow;
${NOISE}

vec4 wDepth(vec2 p) {
#ifdef W_DEPTH
  vec2 u = (p - uWD0.xy) * uWD0.z; float e = min(min(u.x, u.y), min(1.0 - u.x, 1.0 - u.y));
  float sc = 1.0 / uWD0.w;
  vec4 a = textureLod(uWDepth, vec2(clamp(u.x, 0.002, 0.998) * sc, clamp(u.y, 0.002, 0.998)), 0.0);
  if (uWD1.w > 0.5 && e < 0.05) {
    vec2 v = (p - uWD1.xy) * uWD1.z; float f = min(min(v.x, v.y), min(1.0 - v.x, 1.0 - v.y));
    vec4 b = textureLod(uWDepth, vec2(sc + clamp(v.x, 0.002, 0.998) * sc, clamp(v.y, 0.002, 0.998)), 0.0);
    b.x = mix(max(b.x, 40.0), b.x, smoothstep(0.0, 0.03, f)); b.y = mix(2000.0, b.y, smoothstep(0.0, 0.03, f));
    return mix(b, a, smoothstep(0.0, 0.05, e));
  }
  return a;
#else
  return vec4(uWAbs.w, 2000.0, 0.0, 0.0);
#endif
}
float wDamp(float d) { return smoothstep(0.0, uWT.w, d); }

// Breakers rolling in parallel to the shore. Returns height 0..1 and, in y, the breaking front.
vec2 wSurf(vec2 p, vec4 D, float nz) {
  float reach = 25.0 + 40.0 * uWT.z, lim = 0.8 + uWT.z * 2.2;
  float zone = (1.0 - smoothstep(reach * 0.4, reach, D.y)) * (1.0 - smoothstep(lim, lim * 2.5, D.x)) * uWP.y;
  if (zone <= 0.0) return vec2(0.0);
  float L = 12.0 + 16.0 * uWT.z;
  float u = D.y / L + uWT.x * 0.1 + nz * 1.6, ph = fract(u);
  float set = 0.45 + 0.55 * nHash(vec2(floor(u), 3.0));
  float prof = smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.15, 0.9, ph));
  // waves break only once the water is shallow enough
  float brk = smoothstep(0.04, 0.14, ph) * (1.0 - smoothstep(0.14, 0.6, ph)) * (1.0 - smoothstep(lim * 0.5, lim * 1.3, D.x + (nz - 0.5)));
  return vec2(prof, brk) * zone * set;
}
`;

const VS = /* glsl */`
${COMMON}
uniform sampler2D uWNz;
attribute vec4 wFlow;
varying vec3 vWP; varying vec4 vWI; varying vec4 vWF; varying vec3 vWN;
void main() {
  vWF = wFlow; vWN = vec3(0.0, 1.0, 0.0);
#ifdef W_GLOBE
  vec3 n = normalize(position); float t = uWT.x;
  float w = sin(n.x * 3.1 + t * 1.3) * sin(n.y * 2.7 - t * 1.1) * sin(n.z * 3.3 + t * 0.9) + 0.4 * sin(dot(n, vec3(5.0, 7.0, 4.0)) + t * 2.1);
  vec4 wp = modelMatrix * vec4(n * (1.0 + w * uWMask.w), 1.0);
  vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * n); vWI = vec4(0.0);
#else
#ifdef W_RIVER
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; vWI = vec4(p.xz, 0.0, 1.0);
#else
  vec2 xz = position.xz;
#ifdef W_FOLLOW
  float lift = clamp(abs(uWEye.y - uWT.y) / 12.0, 1.0, 6.0);
  xz = uWEye.xz + xz * mix(lift, 1.0, smoothstep(200.0, 3000.0, length(xz)));
  float cell = position.y * lift;
#else
  xz = (modelMatrix * vec4(position.x, 0.0, position.z, 1.0)).xz; float cell = position.y;
#endif
  vec4 D = wDepth(xz);
  float k = wDamp(D.x);
  vec3 o = vec3(0.0);
  for (int i = 0; i < NW; i++) {
    vec4 w = uWv[i], q = uWv2[i];
    float a = w.w * k * (1.0 - smoothstep(1.2, 3.0, w.z * cell));
    float th = w.z * dot(w.xy, xz) - q.x * uWT.x + q.y;
    o.xz += w.xy * (cos(th) * a * q.z); o.y += sin(th) * a;
  }
  if (uWP.y > 0.0) { float nz = textureLod(uWNz, xz / 160.0, 0.0).r; o.y += wSurf(xz, D, nz).x * uWT.z * 0.7 * smoothstep(-0.2, 0.8, D.x); }
  vec3 p = vec3(xz.x + o.x, uWT.y + o.y, xz.y + o.z);
  vWI = vec4(xz, o.y, k);
#endif
  vWP = p;
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
}`;

const FS = /* glsl */`
${COMMON}
#ifdef W_SKY
${SKY_COMMON}
uniform sampler2D uPano; uniform vec4 uPanoMix;
#endif
uniform sampler2D uWTex, uWNz;
uniform vec4 uRip[8];
uniform mat4 uWProj;
varying vec3 vWP; varying vec4 vWI; varying vec4 vWF; varying vec3 vWN;

vec3 wSky(vec3 R, float rough) {
#ifdef W_SKY
  vec3 d = normalize(vec3(R.x, max(R.y, 0.01), R.z));
  vec3 c = clearSky(d);
  if (uPanoMix.y > 0.5) { vec4 cl = textureLod(uPano, panoUv(d), 0.0); c = c * cl.a + cl.rgb; }
  return rough > 0.15 ? mix(c, kitEnv(d, rough), smoothstep(0.15, 0.4, rough)) : c;
#else
  return kitEnv(normalize(vec3(R.x, max(R.y, 0.02), R.z)), rough);
#endif
}

// detail slopes in world xz, travelling along the wind
vec4 wDetail(vec2 p, float s, float sp, float rot) {
  vec2 d = vec2(uWP2.x * cos(rot) - uWP2.y * sin(rot), uWP2.x * sin(rot) + uWP2.y * cos(rot));
  mat2 m = mat2(d.x, -d.y, d.y, d.x);
  vec2 uv = m * p * s - vec2(uWT.x * sp * s, 0.0);
  vec4 t = texture(uWTex, uv);
  vec2 g = (t.xy - 0.5) * 2.0;
  return vec4(g * m, t.zw);
}

float wFresnel(float c, float f0) { float m = 1.0 - nSat(c), m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }

vec3 wSpec(vec3 N, vec3 V, vec3 L, float a) {
  vec3 H = normalize(V + L); float NoL = nSat(dot(N, L)), NoV = max(dot(N, V), 0.02);
  return vec3(wFresnel(dot(V, H), uWSca.w) * kitD_GGX(nSat(dot(N, H)), a) * kitV_Smith(NoV, max(NoL, 0.02), a) * NoL);
}

#if W_SSR > 0
vec4 wSSR(vec3 o, vec3 d) {
  float st = 0.6 + 0.03 * length(o - cameraPosition), t = st * (0.5 + kitNoise()), prev = 0.0;
  for (int i = 0; i < W_SSR; i++) {
    vec4 c = uWProj * viewMatrix * vec4(o + d * t, 1.0);
    if (c.w <= 0.0) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float dz = c.w - kitSceneDepth(uv);
    if (dz > 0.0 && dz < max(1.0, st * 2.0)) {
      float a = prev, b = t;
      for (int k = 0; k < 4; k++) { float m = 0.5 * (a + b); vec4 cm = uWProj * viewMatrix * vec4(o + d * m, 1.0); vec2 um = cm.xy / cm.w * 0.5 + 0.5; if (cm.w > kitSceneDepth(um)) { b = m; uv = um; } else a = m; }
      vec2 e = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - uv);
      return vec4(min(kitSceneColor(uv, 1.0), vec3(16.0)), e.x * e.y);
    }
    prev = t; t += st; st *= 1.35;
  }
  return vec4(0.0);
}
#endif

void main() {
  vec3 P = vWP, toE = cameraPosition - P; float dist = length(toE); vec3 V = toE / dist;
  vec3 L = kitSunDir();
  KitSurface S = kitSurface(P, vec3(0.0, 1.0, 0.0), vec3(0.0), 0.1, 0.0); kitBeginSurface(S);
  KitLight sun = kitSun(P + vec3(0.0, 0.05, 0.0), vec3(0.0, 1.0, 0.0));
  vec3 Eamb = kitIrradiance(P, vec3(0.0, 1.0, 0.0));
  vec3 Ein = Eamb + sun.color * max(L.y, 0.0);
  bool scene = kitHasScene();
  vec2 suv = kitScreenUv();

#ifdef W_GLOBE
  vec3 N = normalize(vWN);
  vec3 q = N * 0.6 + uWT.x * 0.03;
  vec2 g = (texture(uWTex, q.xy).xy - 0.5) + (texture(uWTex, q.zy + 0.3).xy - 0.5);
  N = normalize(N + vec3(g.x, g.y, g.x - g.y) * 0.5 * uWP.z);
  float F = wFresnel(dot(N, V), uWSca.w);
  vec3 R = reflect(-V, N);
  vec3 refl = kitReflection(P, R, 0.05);
  float thick = uWMask.z * 2.0 * nSat(dot(normalize(vWN), V));
  vec3 T = exp(-uWAbs.rgb * thick * 2.0);
  vec3 body = uWSca.rgb * Ein * 0.3183 * (1.0 - T) + uWGlow;
  vec3 spec = min(wSpec(N, V, L, 0.03) * sun.color, vec3(30.0));
  if (scene) {
    vec3 nv = mat3(viewMatrix) * N;
    vec3 bg = kitSceneColor(suv - nv.xy * 0.08 * nSat(1.0 / (1.0 + dist * 0.2)), 0.0);
    gl_FragColor = kitFinish(mix(bg * T + body, refl, F) + spec, 1.0, P);
  } else {
    float a = 1.0 - (1.0 - F) * nLum(T);
    vec4 o = kitFinish((body * (1.0 - F) + refl * F + spec) / max(a, 0.05), a, P);
    gl_FragColor = vec4(o.rgb * a, a);
  }
#else
  if (uWMask.z > 0.0 && distance(P.xz, uWMask.xy) > uWMask.z) discard;
  vec2 xz = vWI.xy;
  vec4 D = wDepth(xz);
#ifdef W_RIVER
  D = vec4(vWF.z, 100.0, 0.0, 0.0);
#endif
  vec4 nz = texture(uWNz, xz / 160.0), nz2 = texture(uWNz, xz / 37.0 + 0.4);
  float foot = length(fwidth(xz));

  // swell
  vec3 n = vec3(0.0, 1.0, 0.0); float jac = 0.0, lost = 0.0;
  vec4 nz3 = texture(uWNz, xz / 420.0 + 0.13);
  for (int i = 0; i < NW; i++) {
    vec4 w = uWv[i], q = uWv2[i];
    float keep = 1.0 - smoothstep(0.5, 2.0, w.z * foot);
    // wave groups: each train swells and fades in patches
    float grp = 0.5 + abs(fract(nz3[i & 3] + float(i >> 2) * 0.37) * 2.0 - 1.0);
    float wa = w.z * w.w * vWI.w * grp;
    lost += wa * wa * (1.0 - keep);
    float th = w.z * dot(w.xy, xz) - q.x * uWT.x + q.y + (nz3.r - 0.5) * 3.0, c = cos(th) * wa * keep, s = sin(th) * wa * keep * q.z;
    n.xz -= w.xy * c; n.y -= s; jac += s;
  }
  vec2 surf = uWP.y > 0.0 ? wSurf(xz, D, nz.r) : vec2(0.0);
  n.xz += D.zw * (surf.y - 0.3 * surf.x) * 0.5;

  // ripples
  float ds = uWP.z * mix(0.55, 1.25, nz.g * 0.6 + nz2.r * 0.4) * mix(0.35, 1.0, smoothstep(0.0, 1.5, D.x));
  vec4 d1, d2;
#ifdef W_RIVER
  vec2 fl = vWF.xy; float ph0 = fract(uWT.x * 0.4), ph1 = fract(uWT.x * 0.4 + 0.5), bw = abs(ph0 * 2.0 - 1.0);
  vec2 o0 = fl * ph0 * 2.5, o1 = fl * ph1 * 2.5 + 3.7;
  vec4 t0 = texture(uWTex, (xz - o0) * uWP.w), t1 = texture(uWTex, (xz - o1) * uWP.w);
  d1 = mix(t0, t1, bw); d1.xy = (d1.xy - 0.5) * 2.0;
  vec4 t2 = texture(uWTex, (xz - o0 * 1.3) * uWP.w * 2.7 + 0.2), t3 = texture(uWTex, (xz - o1 * 1.3) * uWP.w * 2.7 + 0.6);
  d2 = mix(t2, t3, bw); d2.xy = (d2.xy - 0.5) * 2.0;
  ds *= 1.0 + vWF.w * 10.0;
#else
  d1 = wDetail(xz + (nz.rg - 0.5) * 2.0, uWP.w, 0.9, 0.0);
  d2 = wDetail(xz, uWP.w * 3.1, 0.5, 0.7);
#if KIT_Q >= 2
  vec4 d3 = wDetail(xz, uWP.w * 0.23, 2.2, -0.4);
  n.xz -= d3.xy * ds * 0.8;
#endif
#endif
  n.xz -= (d1.xy + d2.xy * 0.6) * ds;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRip[i]; if (r.w <= 0.0) break;
    vec2 dv = xz - r.xy; float l = length(dv), age = uWT.x - r.z, x = l - age * 1.6;
    float env = exp(-x * x * 3.0) * (1.0 - age / ${TUNING.rippleLifeS.toFixed(1)}) * r.w;
    n.xz += dv / max(l, 1e-3) * cos(x * 14.0) * env * 0.5;
  }
  if (kitRain() > 0.0 && dist < 30.0) {
    vec2 cellp = xz * 3.0, id = floor(cellp), f = fract(cellp) - 0.5; float hh = nHash(id), ph = fract(uWT.x * 1.3 + hh);
    vec2 dv = f - (vec2(hh, nHash(id + 3.1)) - 0.5) * 0.4; float l = length(dv);
    n.xz += dv / max(l, 1e-3) * sin((l - ph * 0.4) * 60.0) * (1.0 - ph) * exp(-abs(l - ph * 0.4) * 20.0) * kitRain() * 0.6;
  }
  float far = smoothstep(20.0, 1500.0, dist);
  vec3 N = normalize(vec3(n.x, max(n.y, 0.3), n.z));
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), far * 0.35));

  float scum = 0.0, ice = 0.0;
  if (uWP2.z > 0.0) scum = smoothstep(0.0, 0.15, nz2.g * 0.6 + nz.r * 0.4 + d1.w * 0.15 - (1.05 - uWP2.z) + (1.0 - smoothstep(0.0, 0.6, D.x)) * 0.3);
  if (uWP2.w > 0.0) ice = smoothstep(0.0, 0.08, nz2.a * 0.3 + nz2.r * 0.4 + nz.b * 0.3 + (1.0 - smoothstep(0.0, 30.0, D.y)) * 0.4 - (1.2 - uWP2.w * 1.3));
  N = normalize(mix(N, vec3(0.0, 1.0, 0.0), max(scum, ice) * 0.85));

  vec3 body0 = uWSca.rgb * (Eamb * 0.8 + sun.color * (0.25 + 0.75 * max(L.y, 0.0)) * 0.8) * 0.3183 + uWGlow;

  // seen from below
  if (uWEye.w > 0.5) {
    vec3 Nb = -N; float c = nSat(dot(Nb, V));
    float win = smoothstep(0.6, 0.72, c);
    vec3 up = wSky(refract(-V, Nb, 1.33) + vec3(0.0, 0.01, 0.0), 0.1);
    if (scene) { if (kitSceneDepth(suv) < 20000.0) up = kitSceneColor(suv + N.xz * 0.05, 0.0); discard; }
    vec3 col = mix(body0 * 0.8, up, win);
    vec3 Tb = exp(-(uWAbs.rgb + 0.03) * dist);
    gl_FragColor = vec4(kit_out(mix(body0 * 1.6, col, Tb)), 1.0); return;
  }

  // keep normals facing the eye
  float nv = dot(N, V); if (nv < 0.03) N = normalize(N + V * (0.03 - nv));
  float NoV = nSat(dot(N, V));
  float sig = sqrt(lost * 0.5) + 0.12 * uWP.z * smoothstep(10.0, 300.0, dist);   // unresolved slope
  float rough = clamp(0.05 + sig * 0.9 + 0.04 * uWP.z, 0.03, 0.5);
  // on a rough sea the facets facing the eye dominate at grazing angles
  float F = wFresnel(max(NoV, sig * 0.9 + 0.02 * uWP.z), uWSca.w);
  F = min(F, mix(1.0, 0.55, nSat(sig * 4.0 + uWP.z * 0.25)));

  // thickness along the view ray
  float vz = kitViewDepth(P), thick, vdepth = D.x + vWI.z, contact = vdepth;
  vec3 bg = vec3(0.0);
  if (scene) {
    float sz = kitSceneDepth(suv);
    thick = max(sz - vz, 0.0) * dist / max(vz, 1e-3);
    contact = min(thick * max(V.y, 0.05), max(vdepth, 0.0) + 0.5);
#ifndef W_DEPTH
    vdepth = thick * max(V.y, 0.05);
#endif
    vec2 off = (mat3(viewMatrix) * vec3(N.x, 0.0, N.z)).xy * 0.25 * nSat(thick * 0.4) / (1.0 + dist * 0.05);
    vec2 ruv = suv + off;
    float rz = kitSceneDepth(ruv);
    if (rz < vz) ruv = suv; else thick = (rz - vz) * dist / max(vz, 1e-3);
    bg = kitSceneColor(ruv, nSat(thick * 0.05) * 2.0);
    if (sz > 20000.0) thick = 1e4;
  } else thick = max(vdepth, 0.0) / max(V.y * 0.75 + 0.25, 0.2);

  vec3 T = exp(-uWAbs.rgb * thick);
  // light reaching the bed was already filtered by the terrain shader; soften the rest
  vec3 ins = body0 * (1.0 - T);
  // sunlight through crests
  float crest = nSat(vWI.y / max(uWT.z, 0.05) * 0.9 + 0.2) * nSat(uWT.z * 1.5);
  float thru = pow(nSat(dot(V, -normalize(vec3(L.x, L.y * 0.3, L.z)))), 4.0);
  vec3 sss = (uWSca.rgb * 2.5 + exp(-uWAbs.rgb * 3.0) * 0.04) * sun.color * 0.3183 * (crest * (0.25 + 2.5 * thru) * nSat(1.0 - NoV));
  ins += sss * (1.0 - T.g * 0.7);

  // reflection
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.01 + sig * 0.6; R = normalize(R);
  vec3 refl = wSky(R, rough);
  float pw = 0.0;
#ifdef KIT_PLANAR
  vec4 pr = kitPlanarReflection(vec3(P.x, uWT.y, P.z), normalize(vec3(N.x, N.y * 1.5, N.z)), rough * 0.8);
  refl = mix(refl, pr.rgb, pr.a); pw = pr.a;
#endif
#if W_SSR > 0
  if (pw < 0.5 && scene) { vec4 sr = wSSR(P + vec3(0.0, 0.05, 0.0), R); refl = mix(refl, sr.rgb, sr.a * (1.0 - pw)); }
#endif
  float a = max(rough * rough * 1.6, 0.012);
  vec3 spec = min(wSpec(N, V, L, a) * sun.color, vec3(24.0 / max(kitExposure(), 0.2)));
#if KIT_Q >= 1
  int nl = kitLightCount(P);
  for (int i = 0; i < 8; i++) { if (i >= nl) break; KitLight l; if (!kitGetLight(i, P, N, l)) { if (l.type < 0) break; continue; } spec += min(wSpec(N, V, l.L, max(a, 0.05)) * l.color, vec3(20.0)); ins += uWSca.rgb * l.color * 0.3183 * nSat(l.L.y); }
#endif

  // foam
  float foam = 0.0;
  if (uWP.x > 0.0) {
    float pat = d1.w * 0.55 + d2.w * 0.45;
    float amt = smoothstep(0.5, 1.0, jac + (nz2.b - 0.5) * 0.4 + (d1.z - 0.5) * 0.5) * smoothstep(0.6, 2.2, uWT.z) * 0.7;
    float shore = 1.0 - smoothstep(0.0, ${TUNING.shoreFoamM.toFixed(2)} * (0.25 + uWT.z * 0.5), contact);
    amt = max(amt, shore * (0.6 + 0.3 * sin(uWT.x * 0.8 + nz.r * 12.0)) * mix(0.5, 1.0, uWP.y));
    amt = max(amt, surf.y * smoothstep(0.15, 0.8, nz2.g + 0.2) * 1.3);
    amt = max(amt, (1.0 - smoothstep(0.0, 14.0 * uWT.z + 3.0, D.y)) * uWP.y * 0.4 * smoothstep(0.2, 0.9, nz2.r));
    if (scene) amt = max(amt, (1.0 - smoothstep(0.0, 0.12 + uWT.z * 0.3, thick * max(V.y, 0.1))) * 0.75);
#ifdef W_RIVER
    amt = max(amt, smoothstep(0.03, 0.2, vWF.w) * 0.9 + smoothstep(2.5, 5.0, length(vWF.xy)) * 0.4);
#endif
    amt = nSat(amt * uWP.x);
    foam = smoothstep(1.0 - amt, 1.25 - amt, pat) * smoothstep(0.0, 0.2, amt) * (0.55 + 0.45 * amt);
    foam = mix(foam, amt * 0.6, smoothstep(150.0, 800.0, dist));
  }
  vec3 lit = (Eamb + sun.color * nSat(dot(normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.6)), L) * 0.8 + 0.2)) * 0.3183;
  vec3 top = vec3(0.0); float cover = foam;
  top = vec3(0.82, 0.85, 0.86) * lit;
  if (scum > 0.0) { top = mix(top, vec3(0.07, 0.09, 0.025) * (0.6 + 0.8 * d2.w) * lit, scum); cover = max(cover, scum); }
  if (ice > 0.0) { top = mix(top, mix(vec3(0.45, 0.6, 0.68), vec3(0.8, 0.84, 0.9), smoothstep(0.4, 0.8, nz2.g + d1.w * 0.3)) * lit, ice); cover = max(cover, ice); }

  float edge = smoothstep(0.0, 0.06 + dist * 0.002, scene ? thick : max(vdepth, 0.0) + (uWD0.w > 0.0 ? 0.0 : 1.0));
  vec4 fog = kitFog(P);
  if (scene) {
    vec3 col = mix(bg * T + ins, refl, F) + spec;
    col = mix(col, top, cover);
    col = mix(col, fog.rgb, fog.a);
    gl_FragColor = vec4(kit_out(col) * edge, edge);
  } else {
    float al = 1.0 - (1.0 - F) * nLum(T);
    vec3 col = ins * (1.0 - F) + refl * F + spec;
    col = mix(col, top, cover); al = mix(al, 1.0, cover);
    col = col * (1.0 - fog.a) + fog.rgb * fog.a * al;
    gl_FragColor = vec4(kit_out(col / max(al, 1e-3)) * al * edge, al * edge);
  }
#endif
}`;

export function waterMaterial(ctx, o) {
  const { engine, bridge } = ctx, Q = ctx.tier, lvl = engine.q.level;
  const NW = o.river || o.globe ? 1 : Math.max(o.waves.length, Math.min(Q.waterWaves, o.W.waveM < 0.1 ? 6 : 99));
  const v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  const U = {
    uWv: { value: Array.from({ length: NW }, () => new THREE.Vector4()) }, uWv2: { value: Array.from({ length: NW }, () => new THREE.Vector4()) },
    uWT: v4(), uWEye: v4(), uWDepth: { value: o.dtex }, uWD0: v4(0, 0, 1, 0), uWD1: v4(0, 0, 1, 0),
    uWAbs: v4(), uWSca: v4(), uWP: v4(), uWP2: v4(), uWMask: v4(...(o.mask || [0, 0, 0]), 0), uWGlow: { value: new THREE.Vector3() },
    uWTex: { value: o.detail }, uWNz: { value: macroNoise() }, uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uWProj: { value: new THREE.Matrix4() },
  };
  if (o.field) {
    const [a, b] = o.field.maps; U.uWD0.value.set(a.x0, a.z0, 1 / a.size, o.field.maps.length);
    if (b) U.uWD1.value.set(b.x0, b.z0, 1 / b.size, 1);
  }
  const defines = { NW, W_SSR: 0 };
  if (o.field) defines.W_DEPTH = 1;
  if (o.follow) defines.W_FOLLOW = 1;
  if (o.river) defines.W_RIVER = 1;
  if (o.globe) defines.W_GLOBE = 1;
  const view = ctx.sky?.view;
  if (view && !o.globe) {
    defines.W_SKY = 1;
    for (const k of ['uSkyLut', 'uLutDir', 'uLutE', 'uLutSize', 'uNight', 'uGlow', 'uPano', 'uPanoMix']) U[k] = view.U[k];
  }
  const mode = o.W.reflections ?? 'auto';
  const refract = !!Q.waterRefract || (lvl >= 1 && !!bridge.features.post && o.W.refract !== false);
  if (refract && mode !== 'sky' && lvl >= 2 && (o.river || mode === 'ssr')) defines.W_SSR = lvl >= 3 ? 20 : 12;
  if (mode === 'ssr') defines.W_SSR = 20;

  const update = (W, waves, level) => {
    for (let i = 0; i < NW; i++) {
      const c = o.river || o.globe ? null : waves[i];
      if (c) { U.uWv.value[i].set(c.dx, c.dz, c.k, c.amp); U.uWv2.value[i].set(c.omega, c.phase, c.steep, 0); } else { U.uWv.value[i].set(1, 0, 1, 0); U.uWv2.value[i].set(0, 0, 0, 0); }
    }
    U.uWT.value.set(U.uWT.value.x, level, W.waveM, Math.max(0.3, W.waveM * 2.5));
    U.uWAbs.value.set(...W.absorb, o.fallbackDepth);
    U.uWSca.value.set(...W.scatter, ((W.ior - 1) / (W.ior + 1)) ** 2);
    U.uWP.value.set(W.foam, o.field ? W.surf * Math.min(1, W.waveM * 2) : 0, W.detail, 1 / W.detailM);
    const a = W.windDeg * Math.PI / 180; U.uWP2.value.set(Math.sin(a), Math.cos(a), W.scum, W.ice);
    U.uWGlow.value.fromArray(W.glow);
    if (o.globe) U.uWMask.value.set(0, 0, o.radius, (W.wobble ?? 1) * 0.06);
  };
  update(o.W, o.waves, o.level);

  const m = bridge.shader({
    vertexShader: VS, fragmentShader: FS, uniforms: U, defines, scene: refract, reflections: mode !== 'sky' && mode !== 'ssr', samplers: 5,
    transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  m.name = 'nature:water'; m.userData.avg = o.W.scatter;
  m.userData.U = U; m.userData.update = update;
  m.userData.frame = (t, eye, ripples, sky, below) => {
    U.uWT.value.x = t; U.uWEye.value.set(eye.x, eye.y, eye.z, below ? 1 : 0);
    U.uWProj.value.copy(engine.camera.projectionMatrix);
    for (let i = 0; i < 8; i++) { const r = ripples[i]; if (r) U.uRip.value[i].set(r.x, r.z, r.t, r.s); else U.uRip.value[i].w = 0; }
  };
  return m;
}

// Fog in front of the camera while it is under the surface.
export function underwaterMesh(ctx, water) {
  const W = water.userData.U;
  const U = { uWAbs: W.uWAbs, uWSca: W.uWSca, uWGlow: W.uWGlow, uUnder: { value: new THREE.Vector4() } };
  const scene = !!ctx.bridge.features.post;
  const m = ctx.bridge.shader({
    uniforms: U, scene, reflections: false, samplers: 0, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec3 vRay; void main(){ vec4 v = inverse(projectionMatrix) * vec4(position.xy, 0.5, 1.0); vRay = transpose(mat3(viewMatrix)) * (v.xyz / -v.z); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec4 uWAbs, uWSca, uUnder; uniform vec3 uWGlow; varying vec3 vRay;
void main(){
  vec3 d = normalize(vRay); float rl = length(vRay);
  vec3 L = kitSunDir(); vec3 E = kitIrradiance(cameraPosition, vec3(0.0, 1.0, 0.0)) + kitSunColor() * max(L.y, 0.0);
  vec3 down = exp(-uWAbs.rgb * uUnder.x);
  vec3 fogc = uWSca.rgb * E * 0.3183 * 1.6 * down * (0.6 + 0.8 * (d.y * 0.5 + 0.5)) + uWGlow;
  fogc += kitSunColor() * down * 0.02 * pow(max(dot(d, L), 0.0), 8.0);
  float len = 60.0;
  if (kitHasScene()) len = min(kitSceneDepth(kitScreenUv()) * rl, 400.0);
  float ex = d.y > 0.0 ? uUnder.x / d.y : 1e5;
  vec3 T = exp(-(uWAbs.rgb + 0.03) * min(len, ex));
  if (kitHasScene()) {
    vec3 bg = kitSceneColor(kitScreenUv(), 0.0);
    if (ex < len) { vec2 q = cameraPosition.xz + d.xz * ex; float w = sin(q.x * 2.1 + kitTime()) * sin(q.y * 1.7 - kitTime() * 1.3) * 0.04; bg = mix(fogc * 0.8, bg, smoothstep(0.6, 0.72, d.y + w)); }
    gl_FragColor = vec4(kit_out(bg * T + fogc * (1.0 - T)), 1.0);
  }
  else { float a = 1.0 - dot(T, vec3(0.333)); gl_FragColor = vec4(kit_out(fogc) * a, a); }
}`,
  });
  const g = new THREE.PlaneGeometry(2, 2), mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.userData.kit = { noShadow: true, noReflect: true, noGI: true };
  mesh.userData.update = (eye, level) => { U.uUnder.value.x = Math.max(0, level - eye.y); };
  mesh.userData.dispose = () => { g.dispose(); m.dispose(); };
  return mesh;
}
