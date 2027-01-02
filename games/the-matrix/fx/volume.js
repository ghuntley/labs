// Ray-marched fire and smoke.
// Simulated 3D sequences (tests/the-matrix/fx/art/build_volumes.py) are placed as instances inside a
// group. Every frame the instances are composed into one grid, the grid is lit (sun shadow, sky
// occlusion, glow from the flames), marched at reduced resolution and laid over the scene.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { PREMUL, fxFlags } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';
import { decodeImage, targetWorks, halfTexture } from './compat.js';
import { clamp, smooth } from './util.js';
import { Passes, passMat, target2d, target3d, mainPass, pending, jitterPhase, IGN_GLSL } from './offscreen.js';
import { protect } from './grade.js';
import { hotTable, HOT_N, HOT_LO, HOT_HI } from './blackbody.js';

export const VOLUME_SEQS = ['burst', 'ground', 'fuel'];
const MAXI = 16, SO = 0.1, SI = 0.2, GH = 12, GD = 3;

// Shading of burning gas, in element units (about the radius of one body). Mirrors MODEL in build_volumes.py.
export const LOOK = {
  sw: 0.012, sheet: 1, cap: 6, tail: 0.06, tk: 8, body: 1.5, ab: 8,      // flame front and interior
  ext: 25, clear: 0.85, clearAt: 0.8,                                  // smoke
  gain: 1, glow: 0.35, contrast: 0.8, cover: 1, knee: 1.8, scontrast: 0.6,             // exposure of the emission; `knee` holds highlights back
  soot: [0.05, 0.048, 0.046], amb: 1, sun: 1, shadow: 0.8,             // light on smoke
  detail: 0.02, lace: 0.4, freq: 0.8, erode: 0.5, warp: 0.12, l0: 0.45, l1: 1.0, crev: 0.6, rimv: 0.5, sheet2: 0, at2: 0.1, pow: 1, // sub-grid detail
  det: 0.45, detB: 0.3, detF: 0.7, detS: 0.3, detE: 0.5, detRate: 14, // fine structure laid over the marched image
  fold: 0, foldAt: 0.5, patch: 0.3, relief: 3, soft: 0, halo: 0,                                                // cool gas inside the body turns to dark soot
  tint: null, tintK: 0,                                                // replaces the fire colour (cold bursts)
};

const ENC = /* glsl */`
const float SO = ${SO.toFixed(3)}, SI = ${SI.toFixed(3)};
vec3 dec(vec4 c) { return vec3(c.r * (SO + SI) - SO, c.g * c.g * ${GH.toFixed(1)}, c.b * c.b * ${GD.toFixed(1)}); }
vec4 enc(vec3 v, float a) { return vec4((v.x + SO) / (SO + SI), sqrt(max(v.y, 0.0) / ${GH.toFixed(1)}), sqrt(max(v.z, 0.0) / ${GD.toFixed(1)}), a); }
`;

const ATLAS = i => /* glsl */`
uniform highp sampler2D tA${i}; uniform highp sampler2D tH${i}; uniform highp sampler3D tF${i};
uniform vec4 uA${i};  // dims, cols
uniform vec4 uB${i};  // 1/w, 1/h, hmax, dmax
uniform vec4 uC${i};  // fmax, frames, flow depth, half a texel of the small sheet
vec3 tap${i}(vec2 p, float s) {
  float row = floor((s + 0.5) / uA${i}.w); vec2 o = vec2(s - row * uA${i}.w, row) * uA${i}.xy;
  // heat and smoke are kept at a fraction of the size
  vec2 h = clamp(p, vec2(uC${i}.w), uA${i}.xy - uC${i}.w);
  return vec3(textureLod(tA${i}, (o + p) * uB${i}.xy, 0.0).r, textureLod(tH${i}, (o + h) * uB${i}.xy, 0.0).rg);
}
vec3 frame${i}(vec3 q, float f) {
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return vec3(-SO, 0.0, 0.0);
  vec3 p = clamp(q * uA${i}.xyz, vec3(0.5), uA${i}.xyz - 0.5) ; p.z -= 0.5;
  float z0 = floor(p.z), z1 = min(z0 + 1.0, uA${i}.z - 1.0), b = f * uA${i}.z;
  vec3 c = mix(tap${i}(p.xy, b + z0), tap${i}(p.xy, b + z1), p.z - z0);
  return vec3(c.r * (SO + SI) - SO, c.g * c.g * uB${i}.z, c.b * c.b * uB${i}.w);
}
vec3 flow${i}(vec3 q, float f) {
  q = clamp(q, 0.0, 1.0); q.z = (f + clamp(q.z, 0.5 / uC${i}.z, 1.0 - 0.5 / uC${i}.z)) / uC${i}.y;
  return (textureLod(tF${i}, q, 0.0).xyz * 2.0 - 1.0) * uC${i}.x;
}`;

const COMPOSE = /* glsl */`
uniform float uZ; uniform vec3 uLo; uniform vec3 uSize; uniform int uN; uniform highp sampler3D tN;
uniform vec4 iM[MAXI * 3]; uniform vec4 iA[MAXI]; uniform vec4 iAs[MAXI]; uniform vec4 iB[MAXI]; uniform vec4 iBs[MAXI];
uniform vec4 iF[MAXI]; uniform vec4 iFs[MAXI]; uniform vec4 iP[MAXI]; uniform vec4 iQ[MAXI];
uniform vec4 uClipB; // softness of the box faces, floor fade, merge, 0
uniform vec4 uWall;  // half width, ceiling, softness, 1/unit
${ENC}
${ATLAS(0)}
${ATLAS(1)}
void main() {
  vec4 g = vec4(uLo + vec3(vUv, uZ) * uSize, 1.0);
  float S = -SO, H = 0.0, D = 0.0;
  for (int i = 0; i < MAXI; i++) {
    if (i >= uN) break;
    vec3 e = vec3(dot(iM[i * 3], g), dot(iM[i * 3 + 1], g), dot(iM[i * 3 + 2], g));
    vec3 fq = (e - iF[i].xyz) * iFs[i].xyz;
    if (any(lessThan(fq, vec3(0.0))) || any(greaterThan(fq, vec3(1.0)))) continue;
    float fa = iA[i].w, fb = iB[i].w, t = iBs[i].w; vec3 v;
    if (iAs[i].w < 0.5) { vec3 fl = flow0(fq, fa); v = mix(frame0((e - fl * t - iA[i].xyz) * iAs[i].xyz, fa), frame0((e + fl * (1.0 - t) - iB[i].xyz) * iBs[i].xyz, fb), t); }
    else { vec3 fl = flow1(fq, fa); v = mix(frame1((e - fl * t - iA[i].xyz) * iAs[i].xyz, fa), frame1((e + fl * (1.0 - t) - iB[i].xyz) * iBs[i].xyz, fb), t); }
    // iP: heat, smoke, erode, char     iQ: heat cut, seed, breakup, smoke erode
    vec4 P = iP[i], Q = iQ[i];
    float s = v.x, h = v.y * P.x, d = v.z * P.y;
    float body = smoothstep(-0.03, 0.06, v.x);
    d = max(d, body * P.w);
    if (Q.z > 0.0) { // pockets: only some regions keep burning
      vec3 nq = e * 0.4 + Q.y * vec3(0.37, 0.61, 0.13);
      vec3 nz = textureLod(tN, nq, 0.0).rgb;
      float n = nz.b * 0.75 + nz.r * 0.25;
      float keep = smoothstep(Q.z - 0.12, Q.z + 0.12, n);
      h *= keep * (1.0 + 0.5 * Q.z); s -= (1.0 - keep) * 0.08;
    }
    h = max(h - Q.x, 0.0);
    d = max(d - Q.w, 0.0) / max(1.0 - Q.w * 0.6, 0.3);
    float inside = smoothstep(-SO, -SO * 0.5, s);
    s = mix(-SO, clamp((s - P.z) * iF[i].w, -SO, SI), inside);
    // instances merge; the hotter front wins where they overlap
    float w = smoothstep(-SO, 0.05, s) + 1e-4;
    float k = uClipB.z, m = clamp(0.5 + 0.5 * (s - S) / k, 0.0, 1.0);
    H = max(H, h * min(1.0, w * 4.0));
    S = mix(S, s, m) + k * m * (1.0 - m) * step(-SO + 0.001, S);
    D = max(D, d) + 0.25 * min(D, d);
  }
  vec3 q = vec3(vUv, uZ), ed = min(q, 1.0 - q); ed.y = mix(min(q.y, 1.0 - q.y), 1.0 - q.y, uClipB.y);
  float edge = smoothstep(0.0, uClipB.x, min(ed.x, min(ed.y, ed.z)));
  if (uWall.w > 0.0) { // walls and a ceiling hold the gas back along a ragged line
    vec3 r = textureLod(tN, g.xyz * uWall.w * 0.45, 0.0).rgb;
    float wd = min(uWall.x - abs(g.x), uWall.y - g.y) * uWall.w - max(r.b * 0.6 + r.r * 0.4 - 0.25, 0.0) * 0.9;
    float k = smoothstep(0.0, uWall.z, wd);
    S = mix(-SO, S, k); D *= k; H *= 0.6 + 0.4 * k;
  }
  gl_FragColor = enc(vec3(mix(-SO, S, edge), H, D * edge), 1.0);
}`;

// Shared reading of the composed grid.
const FIELD = /* glsl */`
uniform highp sampler3D tG; uniform vec4 uM0; uniform vec4 uM1; uniform vec4 uM2;
${ENC}
// uM0: sw, sheet, cap, tail    uM1: tk, body, ab, ext    uM2: clear, clearAt, fold, foldAt
float smokeOf(vec3 v) {
  float d = v.z * (1.0 - uM2.x * smoothstep(0.0, uM2.y, v.y * smoothstep(-uM0.x, uM0.x, v.x)));
  if (uM2.z > 0.0) d = max(d, uM2.z * smoothstep(-0.02, 0.05, v.x) * (1.0 - smoothstep(uM2.w * 0.4, uM2.w * 1.3, v.y)));
  return d;
}
`;

const LIGHT = /* glsl */`
uniform float uZ; uniform vec3 uSun; uniform vec3 uUp; uniform vec3 uInv; uniform vec4 uL;
${FIELD}
// uInv: 1 / grid size in element units.  uL: shadow strength, glow radius, cell, 0
float occ(vec3 p) { vec3 v = dec(textureLod(tG, p, 0.0)); return smokeOf(v) * uM1.w + smoothstep(-0.02, 0.04, v.x) * min(v.y * 2.0, 1.0) * uM1.z * 0.5; }
float depthTo(vec3 p, vec3 dir, float st, int n) {
  float od = 0.0;
  for (int i = 0; i < 8; i++) { if (i >= n) break; p += dir * st * uInv; if (any(greaterThan(abs(p - 0.5), vec3(0.5)))) break; od += occ(p) * st; st *= 1.45; }
  return od * uL.x;
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float od = depthTo(p, uSun, 0.05, 8);
  float sun = 0.75 * exp(-od) + 0.25 * exp(-od * 0.25);
  float up = depthTo(p, uUp, 0.08, 5);
  // openness around the point
  float r = 0.16, o = 0.0, gl = 0.0, mx = 0.0;
  vec3 c = dec(textureLod(tG, p, 0.0));
  gl += c.y * smoothstep(-0.02, 0.03, c.x);
  for (int i = 0; i < 6; i++) {
    vec3 d = i == 0 ? vec3(1, 0, 0) : i == 1 ? vec3(-1, 0, 0) : i == 2 ? vec3(0, 1, 0) : i == 3 ? vec3(0, -1, 0) : i == 4 ? vec3(0, 0, 1) : vec3(0, 0, -1);
    vec3 a = dec(textureLod(tG, p + d * r * uInv, 0.0));
    vec3 b = dec(textureLod(tG, p + (d.zxy * 0.8 + d * 0.6) * uL.y * uInv, 0.0));
    o += a.z; gl += a.y * smoothstep(-0.02, 0.03, a.x) + 0.6 * b.y * smoothstep(-0.02, 0.03, b.x);
    vec3 n = dec(textureLod(tG, p + d * uL.z * uInv, 0.0)); mx = max(mx, max(n.z, n.x + 0.06));
  }
  mx = max(mx, max(c.z, c.x + 0.06));
  float sky = (0.25 + 0.75 * exp(-up * 0.6)) * (0.35 + 0.65 * exp(-o * 0.6));
  gl = gl / 10.6;
  gl_FragColor = vec4(sun, sky, sqrt(clamp(gl / 3.0, 0.0, 1.0)), clamp(mx * 8.0, 0.0, 1.0));
}`;

const MARCH = /* glsl */`
in vec2 vUv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
uniform highp sampler3D tL; uniform highp sampler3D tN;
uniform mat4 uInvVP; uniform mat4 uToG; uniform vec3 uEye; uniform vec3 uLo; uniform vec3 uSize; uniform vec3 uFwd;
uniform vec4 uStep;   // step (m), max steps, jitter phase, 1/unit
uniform vec4 uD0;     // detail, lace, freq, erode
uniform vec4 uD1;     // detail drift xyz, expansion
uniform vec4 uD2;     // expansion centre, time
uniform vec4 uE;      // gain, glow, opacity, near fade
uniform vec4 uK;      // local light position (group), 1/range
uniform vec4 uK2; uniform vec4 uX; uniform vec4 uY; uniform vec4 uHot; uniform vec4 uHot2; uniform vec4 uRel;     // sun weight, ambient weight, soft depth, 0
${GRAB_GLSL}
${FIELD}
${IGN_GLSL}
float erf1(float x) { float a = abs(x), t = 1.0 / (1.0 + 0.47047 * a); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-a * a); return sign(x) * y; }
// Mean of a gaussian band of width w around the front, over a segment where the distance runs a..b.
float band(float a, float b, float w) {
  a /= w; b /= w; float d = b - a;
  if (abs(d) < 0.02) { float m = 0.5 * (a + b); return exp(-m * m); }
  return 0.886227 * (erf1(b) - erf1(a)) / d;
}
void main() {
  vec4 far = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 wd = normalize(far.xyz / far.w - uEye);
  vec3 ro = (uToG * vec4(uEye, 1.0)).xyz, rd = normalize(mat3(uToG) * wd);
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-6);
  vec3 ta = (uLo - ro) * inv, tb = (uLo + uSize - ro) * inv, t0v = min(ta, tb), t1v = max(ta, tb);
  float t0 = max(max(t0v.x, t0v.y), max(t0v.z, 0.0)), t1 = min(t1v.x, min(t1v.y, t1v.z));
  float scene = 1e9;
  if (uGrab.w > 0.5) { scene = fxSceneDepth(vUv) / max(dot(wd, uFwd), 1e-3); t1 = min(t1, scene); }
  if (t1 <= t0) { o0 = vec4(0.0); o1 = vec4(0.0); return; }
  float len = t1 - t0, st = max(uStep.x, len / uStep.y);
  float t = t0 + st * fxIgn(gl_FragCoord.xy + uStep.z);
  float U = uStep.w, su = st * U;
  float T = 1.0, E = 0.0, L1 = 0.0, L2 = 0.0, prev = -SO, Z = 0.0, ZW = 0.0; bool had = false;
  float kk = 1.0 / (uM0.x * 1.7725);
  vec3 isz = 1.0 / uSize;
  for (int i = 0; i < 160; i++) {
    if (t >= t1 || T < 0.015) break;
    vec3 g = ro + rd * t, p = (g - uLo) * isz;
    vec4 l = textureLod(tL, p, 0.0);
    if (l.a < 0.004) { t += st * 2.0; had = false; continue; }
    vec3 v = dec(textureLod(tG, p, 0.0));
    // detail carried along with the flow
    vec3 c = (g - uD2.xyz) * U;
    vec3 nc = (c / uD1.w - uD1.xyz) * uD0.z;
    vec3 n = textureLod(tN, nc, 0.0).rgb;
    vec3 n2 = textureLod(tN, nc * 2.3 + (n - 0.5) * uX.x, 0.0).rgb;
    float s = v.x + ((n.r - 0.5) * 1.2 + (n2.r - 0.5) * 0.8 + (n2.b - 0.5) * 0.6) * uD0.x * smoothstep(-SO, -SO * 0.4, v.x);
    if (!had) { prev = s; had = true; }
    float sw = uM0.x, inn = smoothstep(-sw, sw * 1.5, s);
    float lace = mix(n.g, n2.g, 0.5);
    float h = v.y * mix(1.0, uX.y + uX.z * lace * lace * 2.0 + uX.w * (0.5 - n2.r), uD0.y);
    float hv = v.y;
    if (uK2.w > 0.0 || uHot.w > 0.0) {
      // broad regions burn hotter or cooler than their neighbours
      float m = 1.0;
      if (uK2.w > 0.0) m *= max(1.0 + uK2.w * (textureLod(tN, nc * 0.37 + 0.31, 0.0).b - 0.5) * 3.0, 0.15);
      if (uHot.w > 0.0) { vec3 o = (g - uHot.xyz) * uHot2.xyz; m *= mix(uHot2.w, uHot.w, exp(-dot(o, o))); }
      h *= m; hv *= m;
    }
    h = max(h, 0.0);
    if (uM2.z > 0.0) h *= smoothstep(uM2.w * 0.3, uM2.w * 1.2, hv);
    float e = 0.0;
    if (h > 0.001 && (s > -3.0 * sw || prev > -3.0 * sw)) {
      float m = 0.5 * (prev + s), hh = max(0.5 * abs(s - prev), su / uM0.z);
      float sh = band(m - hh, m + hh, sw) * kk * uM0.y * mix(1.0, 0.2 + 1.6 * n2.b, uY.x);
      float sh2 = uY.y > 0.0 ? band(m - hh - uY.z, m + hh - uY.z, sw * 1.5) * kk / 1.5 * uY.y : 0.0;
      e = (sh + sh2 + inn * (uM1.x * exp(-max(s, 0.0) / uM0.w) + uM1.y)) * pow(h, uY.w);
    }
    prev = s;
    float d = smokeOf(vec3(v.x, hv, v.z));
    d = max(d - uD0.w * (0.62 - n.r) * 0.9 * (1.0 - smoothstep(0.3, 1.2, d)), 0.0) * (1.0 + uD0.w * 0.5);
    float fade = smoothstep(0.0, uE.w, t) * clamp((scene - t) / uK2.z, 0.0, 1.0);
    float xs = d * uM1.w * fade, xf = uM1.z * inn * min(v.y * 2.0, 1.0) * fade, xt = xs + xf;
    float seg = min(su, (t1 - t) * U + su * 0.5);
    float al = 1.0 - exp(-xt * seg), w = xt > 1e-5 ? al / xt : seg;
    float ce = T * e * fade * w; E += ce;
    float zw = ce + T * al; Z += zw * (t - t0); ZW += zw;
    if (xs > 1e-5) {
      float q = T * al * xs / xt;
      // relief of the billows the coarse light grid cannot hold
      float rel = 0.7 + 0.6 * n.r;
      if (uRel.w > 0.0 && T > 0.1) {
        float ahead = dec(textureLod(tG, p + uRel.xyz * isz, 0.0)).z;
        rel *= clamp(1.0 + (v.z - ahead) * uRel.w, 0.35, 1.9);
      }
      L1 += q * (l.r * uK2.x + l.g * uK2.y) * rel;
      float gl = l.b * l.b * 3.0;
      E += q * gl * gl * 1.6 * uE.y * (0.5 + n.r);
      if (uK.w > 0.0) { vec3 dl = (g - uK.xyz) * uK.w; L2 += q * rel / (1.0 + dot(dl, dl) * 6.0) * (0.4 + 0.6 * l.g); }
    }
    T *= 1.0 - al;
    t += st;
  }
  o0 = vec4(E * uE.x, L1, L2, 1.0 - T) * uE.z;
  o1 = vec4(ZW > 1e-5 ? t0 + Z / ZW : 0.0, min(ZW * 4.0, 1.0), 0.0, 1.0);
}`;

// Neighbourhood averages of the marched image, for local contrast and a steady depth.
const BLUR = /* glsl */`
uniform sampler2D tV; uniform highp sampler2D tZ; uniform vec4 uR; uniform vec4 uS;
// uR: rectangle. uS: step xy, first pass, 0
vec4 tap(vec2 uv) {
  uv = clamp(uv, uR.xy, uR.zw); vec4 v = textureLod(tV, uv, 0.0);
  if (uS.z < 0.5) return v;
  vec2 z = textureLod(tZ, uv, 0.0).rg;
  return vec4(log(1.0 + 2.0 * v.r), v.a > 0.02 ? v.g / v.a * z.y : 0.0, z.x * z.y, z.y);
}
void main() {
  vec4 a = tap(vUv) * 0.24;
  a += (tap(vUv + uS.xy) + tap(vUv - uS.xy)) * 0.2;
  a += (tap(vUv + uS.xy * 2.2) + tap(vUv - uS.xy * 2.2)) * 0.12;
  a += (tap(vUv + uS.xy * 3.6) + tap(vUv - uS.xy * 3.6)) * 0.06;
  gl_FragColor = a;
}`;

const COMP_VS = 'uniform vec4 uRect; varying vec2 vUv; void main() { vUv = mix(uRect.xy, uRect.zw, position.xy * 0.5 + 0.5); gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0); }';
const COMP_FS = /* glsl */`
uniform sampler2D tV; uniform sampler2D tHot; uniform sampler2D tB; uniform vec4 uPx4; uniform vec4 uC; uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uTint; uniform vec4 uFogC;
uniform float uFireGain; uniform float uExposure; uniform vec4 uRect; uniform vec4 uC2;
uniform sampler2D tDet; uniform mat4 uInvVP; uniform mat4 uToG; uniform vec3 uEye; uniform vec4 uDet; uniform vec4 uDet2; uniform vec3 uRight; uniform vec3 uUpV;
uniform vec4 uBody[MAXI]; uniform vec4 uBody2[MAXI]; uniform int uNB;
varying vec2 vUv;
${GRAB_GLSL}
${OUT_GLSL}
vec3 hot(float e) { float x = (log2(max(e, 1e-4)) - (${HOT_LO.toFixed(1)})) / ${(HOT_HI - HOT_LO).toFixed(1)}; return textureLod(tHot, vec2((clamp(x, 0.0, 1.0) * ${(HOT_N - 1).toFixed(1)} + 0.5) / ${HOT_N.toFixed(1)}, 0.5), 0.0).rgb * smoothstep(0.0, 0.02, e); }
vec4 tapV(vec2 uv) { return textureLod(tV, clamp(uv, uRect.xy + uPx4.xy, uRect.zw - uPx4.xy), 0.0); }
vec3 detF(vec2 uv, float f, float lod) {
  f = mod(floor(f + 0.5), 32.0); float row = floor((f + 0.5) / 8.0);
  float pad = exp2(ceil(lod)) / 512.0; vec2 c = clamp(fract(uv), pad, 1.0 - pad);
  return textureLod(tDet, (vec2(f - row * 8.0, row) + c) / vec2(8.0, 4.0), lod).rgb - 0.5;
}
vec3 detAt(vec2 uv, float f, float lod) {
  float i = floor(f), t = f - i;
  return mix(detF(uv, i, lod), detF(uv, i + 1.0, lod), t) * 5.0 / sqrt(t * t + (1.0 - t) * (1.0 - t));
}
vec3 bodyDet(vec4 b, vec4 c, vec3 ro, vec3 rd) {
  // on the plane through the body that faces the camera
  vec3 fw = cross(uUpV, uRight); float z = max(dot(b.xyz - ro, fw), 0.2);
  vec3 m = ro + rd * (z / max(dot(rd, fw), 0.05)) - b.xyz;
  vec2 p = vec2(dot(m, uRight), -dot(m, uUpV)) * c.z;
  float lod = clamp(log2(max(z * uDet2.w * c.z * 256.0, 1.0)), 0.0, 4.0);
  return detAt(p * vec2(c.x < 0.0 ? -1.0 : 1.0, 1.0) + c.xy, uDet2.z + c.w, lod);
}
vec4 upV(vec2 uv, float z) {
  if (uGrab.w < 0.5) return tapV(uv);
  // depth-aware upsample
  vec2 f = uv * uPx4.zw - 0.5, b = floor(f), w = f - b;
  vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(mod(float(i), 2.0), floor(float(i) / 2.0)), c = (b + o + 0.5) * uPx4.xy;
    float k = (o.x > 0.5 ? w.x : 1.0 - w.x) * (o.y > 0.5 ? w.y : 1.0 - w.y) + 1e-3;
    float dz = abs(fxSceneDepth(c) - z) / max(z, 0.1);
    k *= 1.0 / (1.0 + dz * dz * 400.0) + 1e-3;
    acc += tapV(c) * k; ws += k;
  }
  return acc / ws;
}
void main() {
  // uC: contrast, cover, tint mix, fog     uC2: knee, smoke contrast, soften, halo
  vec2 uv = vUv;
  vec4 B = textureLod(tB, uv, 0.0);
  float zs = uGrab.w > 0.5 ? fxSceneDepth(uv) : 1e9;
  vec3 dt = vec3(0.0);
  if (uDet.x + uDet.w > 0.0 && B.w > 0.002) {
    // Fine structure rides on the nearest bodies, each carrying its own patch of it.
    vec4 far = uInvVP * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 wd = normalize(far.xyz / far.w - uEye);
    vec3 ro = (uToG * vec4(uEye, 1.0)).xyz, rd = mat3(uToG) * wd;
    vec3 g = ro + rd * (B.z / B.w);
    vec2 w2 = vec2(0.0); vec4 b0 = vec4(0.0), b1 = vec4(0.0), c0 = vec4(0.0), c1 = vec4(0.0);
    for (int i = 0; i < MAXI; i++) {
      if (i >= uNB) break;
      vec4 b = uBody[i]; vec3 o = g - b.xyz; float w = exp(-dot(o, o) * b.w * b.w * 3.0);
      if (w > w2.x) { w2 = vec2(w, w2.x); b1 = b0; c1 = c0; b0 = b; c0 = uBody2[i]; }
      else if (w > w2.y) { w2.y = w; b1 = b; c1 = uBody2[i]; }
    }
    w2.y = max(w2.y - w2.x * 0.3, 0.0) * 1.43;
    float ws = dot(w2, w2);
    if (ws > 1e-10) {
      dt = bodyDet(b0, c0, ro, rd) * w2.x;
      if (w2.y > 0.0) dt += bodyDet(b1, c1, ro, rd) * w2.y;
      dt /= sqrt(ws);
    }
  }
  vec4 v = upV(uv, zs);
  float e = v.r, a = clamp(v.a, 0.0, 1.0);
  // light scattered in the air around a fierce core
  float halo = 0.0;
  if (uC2.w > 0.0) {
    vec2 in2 = min(uv - uRect.xy, uRect.zw - uv) / max(uRect.zw - uRect.xy, vec2(1e-3));
    halo = (exp(B.x) - 1.0) * 0.5 * uC2.w * smoothstep(0.0, 0.12, min(in2.x, in2.y));
  }
  if (e + a + halo < 0.002) discard;
  if (uC.x > 0.0 && e > 0.005) {
    float l = log(1.0 + 2.0 * e);
    e = max(exp(l + uC.x * clamp(l - B.x, -1.2, 1.2)) - 1.0, 0.0) * 0.5;
  }
  e = mix(e, (exp(B.x) - 1.0) * 0.5, uC2.z * step(0.002, a + e));
  float lit = a > 0.01 ? v.g / a : 0.0;
  if (uC2.y > 0.0 && a > 0.05) v.g = max(lit + uC2.y * (lit - B.y / max(B.w, 0.05)), 0.0) * a;
  // the fringe of a flame tears into tongues; its heart only ripples
  float fringe = (1.0 - smoothstep(0.1, 0.9, B.x)) * uDet2.x;
  float dm = dt.x * uDet.x + dt.z * uDet.y;
  e *= exp(clamp(dm * (1.0 + fringe * 2.0) - fringe * 0.35, -3.0, 2.0));
  float rel = clamp(1.0 + dt.y * uDet.w, 0.3, 2.0);
  v.g *= rel; v.b *= rel;
  // thin smoke frays
  if (a < 0.98) { float od = -log(1.0 - a) * exp(clamp(dt.y * uDet.w * 0.9, -1.0, 1.0)); float a2 = 1.0 - exp(-od); float k = a2 / max(a, 1e-3); v.gb *= k; a = a2; }
  if (uC2.x > 0.0 && e > uC2.x) e = uC2.x + (e - uC2.x) / (1.0 + (e - uC2.x) * 0.8);
  float gain = uFireGain;
  #ifdef uExposure
  gain *= fxExpK().y;
  #endif
  float t = 1.0 - exp(-e);
  e += halo;
  vec3 em = hot(e);
  if (uC.z > 0.0) em = mix(em, uTint * 2.2 * (1.0 - exp(-e)) + vec3(max(e - 2.0, 0.0)) * 0.25, uC.z);
  em *= gain * (1.0 - uC.w * 0.7);
  float cover = smoothstep(0.02, 0.3, t) * uC.y;
  vec3 smoke = v.g * uColA + v.b * uColB;
  smoke = mix(smoke, uFogC.rgb * a, uC.w);
  float alpha = a + (1.0 - a) * cover;
  vec3 rgb = smoke * (1.0 - cover) + em;
  #if defined( TONE_MAPPING )
  float mm = clamp(max(alpha, 0.5), 0.0, 1.0); gl_FragColor = vec4(fxOut(rgb / mm) * mm, alpha);
  #else
  gl_FragColor = vec4(rgb, alpha);
  #endif
}`;

// Keep separately stored channels in compact sheets: shape alone, heat and smoke together.
const JOIN = /* glsl */`uniform sampler2D tS; uniform sampler2D tD;
void main() { gl_FragColor = vec4(textureLod(tS, vUv, 0.0).r, textureLod(tD, vUv, 0.0).r, 0.0, 1.0); }`;

const UNPACK = /* glsl */`uniform sampler2D tS; uniform float uZ; uniform vec3 uN;
void main() { float s = floor(uZ * uN.x), row = floor((s + 0.5) / uN.y); gl_FragColor = vec4(textureLod(tS, (vec2(s - row * uN.y, row) + vUv) / uN.yz, 0.0).rgb, 1.0); }`;

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const arr4 = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
const U1 = v => ({ value: v });

async function sheet(assets, path) {
  const buf = await assets.buffer(path);
  const img = await decodeImage(buf, 'image/webp');
  assets.release?.(path);
  const t = new THREE.Texture(img); t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; t.userData.keepGpu = true;
  return t;
}

// Stand-in metadata so recipes can run without a GPU.
const DRY = { dims: [8, 8, 8], burn: 0.6, anchor: 0, frames: [0, 0.5, 1].map(t => ({ t, box: [-1.2, -1.2, -1.2, 1.2, 1.2, 1.2], e: 1 - t, g: 1 })) };

export function parseSeq(name, j) {
  const F = j.frames, n = F.length;
  return { name, n, dims: j.dims, cols: j.cols || 1, burn: j.burn || 0.5, anchor: !!j.anchor, hmax: j.hmax || 4, dmax: j.dmax || 1.5, fmax: j.fmax || 0.1, fdims: j.fdims || [2, 2, 2],
    t: F.map(f => f.t), box: F.map(f => f.box), r: F.map(f => f.r || 0), e: F.map(f => f.e || 0), g: F.map(f => f.g || 1), peak: Math.max(1e-3, ...F.map(f => f.e || 0)) };
}
export function frameAt(S, t) {
  if (t <= 0) return 0; if (t >= 1) return S.n - 1;
  let lo = 0, hi = S.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S.t[m] <= t) lo = m; else hi = m; }
  return lo + (t - S.t[lo]) / Math.max(S.t[hi] - S.t[lo], 1e-6);
}
function flowTexture(j) {
  const [x, y, z] = j.fdims, n = j.frames.length, bin = atob(j.flow), d = new Uint8Array(x * y * z * n * 4);
  for (let i = 0, m = x * y * z * n; i < m; i++) for (let c = 0; c < 3; c++) { const b = bin.charCodeAt(i * 3 + c); d[i * 4 + c] = clamp(Math.round(127.5 + (b > 127 ? b - 256 : b)), 0, 255); }
  const t = new THREE.Data3DTexture(d, x, y, z * n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const UPV = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

class Group {
  constructor(sys, o) {
    this.sys = sys; this.o = o; this.look = { ...LOOK, ...(o.look || {}) };
    this.pos = [...o.pos]; this.unit = o.unit || 2; this.age = 0; this.life = o.life || 0; this.items = []; this.dead = false;
    this.basis = new THREE.Matrix4();
    if (o.basis) { const [x, y, z] = o.basis; this.basis.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)); }
    else if (o.yaw) this.basis.makeRotationY(o.yaw);
    this.basis.setPosition(...this.pos); this.inv = this.basis.clone().invert();
    this.drift = o.drift || [0, 0.25, 0]; this.centre = o.centre || [0, 0, 0]; this.expand = o.expand ?? 0.3;
    this.opacity = 1; this.energy = 0; this.lo = [0, 0, 0]; this.hi = [1, 1, 1]; this.res = o.res || 1; this.floor = !!o.floor;
    this.bounds = o.bounds || null; this.light = null; this.lightK = o.light || 0; this.lightCol = o.lightColor || [1, 0.5, 0.18]; this.lightRange = o.lightRange || this.unit * 8;
    this.sunDir = o.sunDir || null; this.wall = o.wall || null; this.heart = o.heart || null; this.glowAt = o.glowAt || null; this.glowCol = o.glowColor || [1, 1, 1];
    this.tick = o.tick || null; this.lc = [0, 0, 0]; this.keep = !!o.keep; this.aspect = o.aspect; this.glowRange = o.glowRange; this.hidden = false;
  }
  // World <-> group space.
  toWorld(p) { return _v.fromArray(p).applyMatrix4(this.basis).toArray(); }
  dirToLocal(d) { return _v.fromArray(d).transformDirection(this.inv).toArray(); }

  // One body. Sizes are metres per element unit; `s` or [x, y, z].
  add(o) {
    const S = this.sys.seq(o.seq || 'burst'); if (!S) return null;
    const s3 = v => (Array.isArray(v) ? v : [v, v, v]);
    const s1 = s3(o.s1 ?? o.s ?? this.unit), s0 = s3(o.s0 ?? o.s ?? s1);
    const it = { S, p: [...(o.pos || [0, 0, 0])], v: [...(o.v || [0, 0, 0])], drag: o.drag ?? 2, grav: o.grav ?? 0, age: -(o.delay || 0), life: o.life || 3,
      s0, s1, grow: o.grow ?? 3, rot: o.rot || [0, this.sys.ctx.rng() * 6.283, 0], spin: o.spin || 0, flip: o.flip ?? (this.sys.ctx.rng() < 0.5 ? -1 : 1),
      from: o.from ?? 0, to: o.to ?? 1, warp: o.warp ?? 1, heat: o.heat ?? 1, cool: o.cool ?? 0, smoke: o.smoke ?? 1, char: o.char ?? 0, char1: o.char1 ?? o.char ?? 0,
      erode: o.erode ?? 0, die: o.die ?? 0.25, fin: o.fin ?? 0, fout: o.fout ?? 0.3, breakup: o.breakup ?? 0, breakup1: o.breakup1 ?? o.breakup ?? 0, cut: o.cut ?? 0,
      bkAt: o.bkAt || null, chAt: o.chAt || null, native: o.native ?? 0, seed: this.sys.ctx.rng() * 10, loop: o.loop || 0, fn: o.fn || null, heatFn: o.heatFn || null, floorY: o.floorY ?? -Infinity };
    if (o.burn) { const b = clamp((S.burn - it.from) / Math.max(it.to - it.from, 0.01), 0.05, 0.95); it.warp = Math.log(b) / Math.log(clamp(o.burn, 0.05, 0.95)); }
    // `up` leans the body's own vertical toward a direction
    if (o.up) { it.quat = new THREE.Quaternion().setFromUnitVectors(UPV, _v.fromArray(o.up).normalize()).multiply(_q.setFromAxisAngle(UPV, it.rot[1])); }
    if (o.quat) it.quat = o.quat;
    this.items.push(it); this.life = Math.max(this.life, (o.delay || 0) + it.life);
    return it;
  }

  update(dt) {
    this.age += dt; let E = 0; const c = [0, 0, 0];
    if (this.tick) this.tick(this, dt, this.age);
    for (const it of this.items) {
      it.age += dt; it.on = false;
      if (it.age < 0 || it.age >= it.life) continue;
      const k = Math.exp(-it.drag * dt);
      for (let i = 0; i < 3; i++) { it.v[i] *= k; if (i === 1) it.v[i] -= it.grav * dt; it.p[i] += it.v[i] * dt; }
      if (it.p[1] < it.floorY) { it.p[1] = it.floorY; if (it.v[1] < 0) it.v[1] = 0; }
      const u = it.age / it.life; if (it.fn) it.fn(it, u, dt);
      const S = it.S, w = it.loop ? (it.age / it.loop + it.seed) % 1 : it.warp === 1 ? u : u ** it.warp;
      const f = frameAt(S, it.from + (it.to - it.from) * w), i0 = Math.min(S.n - 2, Math.floor(f)), t = f - i0;
      const g = it.grow > 0 ? (1 - Math.exp(-it.grow * u)) / (1 - Math.exp(-it.grow)) : u;
      const nat = it.native ? (S.g[i0] + (S.g[i0 + 1] - S.g[i0]) * t) ** it.native : 1;
      it.sc = [0, 1, 2].map(i => (it.s0[i] + (it.s1[i] - it.s0[i]) * g) * nat);
      const fin = it.fin > 0 ? smooth(0, it.fin, u) : 1, out = smooth(1 - it.fout, 1, u), die = it.die > 0 ? smooth(1 - it.die, 1, u) : 0;
      it.f0 = i0; it.ft = t;
      it.h = it.heat * Math.max(0, 1 - it.cool * u) * (it.heatFn ? it.heatFn(it.age, u) : 1) * fin * (1 - die * 0.8);
      it.er = it.erode + die * 0.12 + (1 - fin) * 0.1;
      it.ct = it.cut + die * 0.8;
      it.sm = it.smoke * fin; it.se = out * 0.9;
      // char and breakup run over the body's life, or over a span given in seconds
      it.ch = (it.char + (it.char1 - it.char) * (it.chAt ? smooth(it.chAt[0], it.chAt[1], it.age) : u)) * fin;
      it.bk = it.breakup + (it.breakup1 - it.breakup) * (it.bkAt ? smooth(it.bkAt[0], it.bkAt[1], it.age) : u);
      it.on = true;
      const en = (S.e[i0] + (S.e[i0 + 1] - S.e[i0]) * t) / S.peak * it.h * (1 - it.bk * 0.7) * ((it.sc[0] + it.sc[1] + it.sc[2]) / 3 / this.unit) ** 2;
      E += en; for (let i = 0; i < 3; i++) c[i] += (it.p[i] + (S.anchor && i === 1 ? it.sc[1] : 0)) * en;
    }
    this.energy = E;
    if (this.keep && this.items.length > 24) this.items = this.items.filter(it => it.age < it.life);
    if (E > 1e-4) this.lc = c.map(v => v / E);
    if (this.lightK > 0) {
      const p = this.toWorld(this.lightAt || this.lc);
      if (!this.light) { this.light = this.sys.ctx.light.hold(p, this.lightCol, 0, this.lightRange); this.light.own = this; }
      const fl = 0.88 + 0.12 * Math.sin(this.age * 23) * Math.sin(this.age * 13.7);
      this.light.p = p; this.light.c = this.lightCol; this.light.I = this.lightK * Math.min(1.6, E) ** 0.7 * fl * this.opacity;
    }
    return this.keep ? false : this.age >= this.life;
  }
  dispose() { if (this.dead) return; this.dead = true; this.light?.remove(); this.light = null; this.extra?.remove(); this.extra = null; this.sys.release(this); }
}

export class FireVolumes {
  constructor(ctx) {
    this.ctx = ctx; this.R = ctx.R; this.r = ctx.R.renderer; this.seqs = new Map(); this.loading = new Map(); this.groups = []; this.slots = []; this.burning = 0;
    this.dry = false; this.failed = false; this.gpu = null;
    // Render targets do not survive a lost context: start over once it is back.
    this.onBack = () => { this.drop(); };
    this.r?.domElement?.addEventListener?.('webglcontextrestored', this.onBack, false);
  }
  get enabled() {
    const c = this.ctx, q = c.q || {};
    if (this.dry) return true;
    return !!(this.r && c.caps.hdr && c.on('volumes') && !this.failed && !c.tex.fallback && this.R.assets?.json && !q.handheld && c.detail >= TUNE.volumeMinDetail);
  }
  seq(n) { return this.seqs.get(n) || (this.dry ? (this.seqs.set(n, parseSeq(n, { ...DRY, anchor: n === 'ground' })), this.seqs.get(n)) : null); }
  has(names = VOLUME_SEQS) { return names.every(n => this.seq(n)); }

  load(names = VOLUME_SEQS) {
    if (!this.enabled || this.dry) return Promise.resolve();
    const A = this.R.assets;
    const one = n => {
      if (this.seqs.has(n)) return null;
      if (!this.loading.has(n)) {
        const gen = this.gen || 0, base = `assets/fx/vol_${n}`;
        const p = A.json(base + '.json').then(async j => {
          A.release?.(base + '.json');
          const parts = await Promise.all(['', '_h', '_d'].map(s => sheet(A, base + s + '.webp')));
          const free = () => { for (const t of parts) { t.dispose(); t.image.close?.(); } };
          if (gen !== (this.gen || 0)) { free(); return; }
          const S = parseSeq(n, j); S.w = parts[0].image.width; S.h = parts[0].image.height; S.split = j.split || 2;
          if (S.w > this.ctx.caps.maxTex || S.h > this.ctx.caps.maxTex) { free(); throw new Error('sheet too large'); }
          S.flow = flowTexture(j);
          const P = this.loader ||= new Passes(this.r);
          const pack = (a, b, format) => {
            const rt = target2d(a.image.width, a.image.height, { type: THREE.UnsignedByteType, format });
            const m = passMat(JOIN, { tS: U1(a), tD: U1(b) });
            P.begin(); try { P.draw(m, rt); } finally { P.end(); }
            m.dispose(); return rt;
          };
          S.rt = pack(parts[0], parts[0], THREE.RedFormat); S.rt2 = pack(parts[1], parts[2], THREE.RGFormat);
          free(); S.tex = S.rt.texture; S.tex2 = S.rt2.texture;
          this.seqs.set(n, S);
        }).catch(e => { console.warn('fx: volume ' + n + ' unavailable', e); this.failed = true; }).finally(() => { if (gen === (this.gen || 0)) this.loading.delete(n); });
        this.loading.set(n, pending(this.ctx, p));
      }
      return this.loading.get(n);
    };
    if (!this.noiseP) {
      const gen = this.gen0 || 0;
      this.noiseP = pending(this.ctx, Promise.all([sheet(A, 'assets/fx/vol_noise.webp'), sheet(A, 'assets/fx/vol_detail.webp').catch(() => null)]).then(([t, d]) => {
        if (gen !== (this.gen0 || 0)) return;
        this.noiseSheet = t;
        if (d) { d.generateMipmaps = true; d.minFilter = THREE.LinearMipmapLinearFilter; d.needsUpdate = true; this.det = d; }
      }).catch(e => { console.warn('fx: volume noise unavailable', e); this.failed = true; }));
    }
    return pending(this.ctx, Promise.all([this.noiseP, ...names.map(one)]).then(() => { if (this.enabled) try { this.init(); this.warm(); } catch (e) { this.fail(e); } }));
  }
  fail(e) { this.failed = true; console.warn('fx: volumes off', e); this.clear(true); }

  // Whether an effect may use volumes now. When they are missing, loading starts for next time.
  use(o, names = VOLUME_SEQS) {
    if (o?.volume === false || !this.enabled || !this.ctx.on('particles')) return false;
    if (this.live >= TUNE.maxVolumeGroups) { const old = this.groups.find(g => !g.owner && g.age > g.life * 0.5); if (!old) return false; old.dispose(); this.groups = this.groups.filter(g => !g.dead); }
    if (this.has(names) && (this.dry || this.gpu)) return true;
    this.load(names);
    return false;
  }

  group(o) { const g = new Group(this, o); this.groups.push(g); return g; }

  init() {
    if (this.gpu || !this.noiseSheet) return;
    const P = new Passes(this.r), hi = this.ctx.detail >= 4;
    const field = { tG: U1(null), uM0: v4(), uM1: v4(), uM2: v4() };
    const C = { uZ: U1(0), uLo: v3(), uSize: v3(1, 1, 1), uN: U1(0), tN: U1(null), iM: arr4(MAXI * 3), iA: arr4(MAXI), iAs: arr4(MAXI), iB: arr4(MAXI), iBs: arr4(MAXI), iF: arr4(MAXI), iFs: arr4(MAXI), iP: arr4(MAXI), iQ: arr4(MAXI), uClipB: v4(0.04, 0, 0.03, 0), uWall: v4() };
    for (const i of [0, 1]) Object.assign(C, { ['tA' + i]: U1(null), ['tH' + i]: U1(null), ['tF' + i]: U1(null), ['uA' + i]: v4(1, 1, 1, 1), ['uB' + i]: v4(1, 1, 1, 1), ['uC' + i]: v4(0, 1, 1, 0) });
    const L = { ...field, uZ: U1(0), uSun: v3(0, 1, 0), uUp: v3(0, 1, 0), uInv: v3(), uL: v4() };
    const G = this.ctx.grab.uniforms;
    const M = { ...field, ...G, tL: U1(null), tN: U1(null), uInvVP: U1(new THREE.Matrix4()), uToG: U1(new THREE.Matrix4()), uEye: v3(), uLo: C.uLo, uSize: C.uSize, uFwd: v3(), uStep: v4(), uD0: v4(), uD1: v4(), uD2: v4(), uE: v4(), uK: v4(), uK2: v4(), uX: v4(), uY: v4(), uHot: v4(), uHot2: v4(), uRel: v4() };
    const noise = target3d(64, 64, 64, { wrap: THREE.RepeatWrapping });
    if (!targetWorks(this.r, noise)) { noise.dispose(); throw new Error('3D targets unsupported'); }
    const un = passMat(UNPACK, { tS: U1(this.noiseSheet), uZ: U1(0), uN: v3(64, 8, 8) });
    P.begin(); try { P.slices(un, noise); } finally { P.end(); }
    un.dispose(); this.noiseSheet.dispose(); this.noiseSheet.image?.close?.();
    C.tN.value = M.tN.value = noise.texture;
    this.gpu = { P, C, L, M, field, noise, hi, compose: passMat(COMPOSE, C, { defines: { MAXI } }), light: passMat(LIGHT, L), march: passMat(MARCH, M, { glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: MARCH }), rt: null, hot: null, hotFor: null };
    const Bl = this.gpu.B = { tV: U1(null), tZ: U1(null), uR: v4(), uS: v4() }; this.gpu.blur = passMat(BLUR, Bl);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); this.gpu.geo = geo;
  }

  hot() {
    const g = this.gpu, ramp = this.ctx.light.ramp;
    if (g.hotFor !== ramp) {
      const d = new Float32Array(HOT_N * 4), L = this.ctx.light, gf = L.gradeFn, pk = L.fireGrade?.want || 0;
      const fn = gf ? (r, gg, b) => { const o = [...gf(r, gg, b)]; return pk > 0 ? protect(r, gg, b, o, pk) : o; } : null;
      hotTable(ramp, fn).forEach((c, i) => d.set([c[0], c[1], c[2], 1], i * 4));
      g.hot?.dispose(); g.hot = halfTexture(d, HOT_N, 1); g.hotFor = ramp;
    }
    return g.hot;
  }

  slot(grp) {
    let s = this.slots.find(s => !s.grp);
    if (!s) {
      const U = { ...this.ctx.grab.uniforms, tV: U1(null), tHot: U1(null), uPx4: v4(), uC: v4(), uColA: v3(), uColB: v3(), uTint: v3(1, 1, 1), uFogC: v4(), uFireGain: U1(1), uExposure: this.ctx.light.uniforms.uExposure, uRect: v4(0, 0, 1, 1), tB: U1(null), uC2: v4(), uRight: v3(), uUpV: v3(), uBody: arr4(MAXI), uBody2: arr4(MAXI), uNB: U1(0), tDet: U1(null), uInvVP: U1(new THREE.Matrix4()), uToG: U1(new THREE.Matrix4()), uEye: v3(), uDet: v4(), uDet2: v4() };
      const mat = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, vertexShader: COMP_VS, fragmentShader: COMP_FS, uniforms: U, defines: { MAXI } });
      this.ctx.exposure?.bind(mat);
      const mesh = fxFlags(new THREE.Mesh(this.gpu.geo, mat)); mesh.frustumCulled = false; mesh.name = 'fx:volume3d'; mesh.matrixAutoUpdate = false; mesh.userData.noReflect = true; mesh.userData.reactive = true;
      s = { U, mat, mesh, grid: null, lgrid: null, grp: null, stamp: -1 };
      mesh.onBeforeRender = (r, scene, cam, geo) => {
        let ok = false;
        if (s.grp && mainPass(this.ctx, r, scene, cam)) {
          try { this.ctx.grab.grab(r, cam, false, true); ok = this.render(s, cam); } catch (e) { this.fail(e); if (this.ctx.strict) throw e; }
        }
        if (!ok) { geo.setDrawRange(0, 0); s.skip = true; }
        mat.uniformsNeedUpdate = true;
      };
      mesh.onAfterRender = (r, scene, cam, geo) => { if (s.skip) { geo.setDrawRange(0, Infinity); s.skip = false; } };
      this.ctx.group.add(mesh); this.slots.push(s);
    }
    s.grp = grp; grp.slot = s; s.stamp = -1; s.mesh.visible = true; return s;
  }
  release(grp) { const s = grp.slot; if (s) { s.grp = null; s.mesh.visible = false; grp.slot = null; } }

  grids(s, grp) {
    // Spend a fixed number of voxels, shaped to the group's proportions.
    const budget = (this.gpu.hi ? TUNE.volumeVoxels * 1.6 : TUNE.volumeVoxels) * grp.res;
    const ext = grp.bounds ? [0, 1, 2].map(i => grp.bounds[i + 3] - grp.bounds[i]) : grp.aspect || [1, 1, 1];
    const k = Math.cbrt(budget / (ext[0] * ext[1] * ext[2]));
    const d = ext.map(v => clamp(Math.round(v * k / 4) * 4, 24, 192));
    if (!s.grid || s.dims.some((v, i) => v !== d[i])) {
      s.grid?.dispose(); s.lgrid?.dispose();
      s.grid = target3d(...d); s.lgrid = target3d(...d.map(v => v >> 1)); s.dims = d;
    }
  }

  update(dt) {
    this.burning = 0;
    if (!this.groups.length) return;
    for (const g of [...this.groups]) {
      if (g.owner && !g.owner.parent) { if (g.slot) this.release(g); continue; }
      if (g.update(dt)) { g.dispose(); continue; }
      if (g.energy > 0.01 && !(g.look.tintK > 0.5)) this.burning++;
      if (this.gpu && !g.slot) { const s = this.slot(g); this.grids(s, g); }
    }
    this.groups = this.groups.filter(g => !g.dead);
    // far groups first
    const cp = this.ctx.camPos, d = g => Math.hypot(g.pos[0] - cp[0], g.pos[1] - cp[1], g.pos[2] - cp[2]);
    [...this.groups].sort((a, b) => d(b) - d(a)).forEach((g, i) => { if (g.slot) g.slot.mesh.renderOrder = (g.o.order ?? 9.5) + i * 0.01; });
  }

  // Fill instance uniforms and fit the grid. Returns the number of live instances.
  fill(g) {
    const C = this.gpu.C, used = [], live = g.shown = []; let n = 0;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const it of g.items) {
      if (!it.on || n >= MAXI) continue;
      const S = it.S; let si = used.indexOf(S); if (si < 0) { if (used.length > 1) continue; si = used.push(S) - 1; }
      if (it.quat) _q.copy(it.quat); else _q.setFromEuler(_e.set(it.rot[0], it.rot[1] + it.spin * it.age, it.rot[2], 'YXZ'));
      _m.compose(_p.fromArray(it.p), _q, _s.set(it.sc[0] * it.flip, it.sc[1], it.sc[2]));
      const A = S.box[it.f0], B = S.box[it.f0 + 1], F = [0, 1, 2].map(i => Math.min(A[i], B[i])).concat([3, 4, 5].map(i => Math.max(A[i], B[i])));
      const l3 = [1e9, 1e9, 1e9], h3 = [-1e9, -1e9, -1e9];
      for (let c = 0; c < 8; c++) { _v.set(F[c & 1 ? 3 : 0], F[c & 2 ? 4 : 1], F[c & 4 ? 5 : 2]).applyMatrix4(_m); for (let i = 0; i < 3; i++) { const v = _v.getComponent(i); if (v < l3[i]) l3[i] = v; if (v > h3[i]) h3[i] = v; } }
      const mid = _v.set((F[0] + F[3]) / 2, (F[1] + F[4]) / 2, (F[2] + F[5]) / 2).applyMatrix4(_m).toArray(), rr = Math.max(S.r[it.f0], S.r[it.f0 + 1]);
      const mean = Math.cbrt(it.sc[0] * it.sc[1] * it.sc[2]);
      if (rr > 0) { const el = _m.elements; for (let i = 0; i < 3; i++) { const x = rr * Math.hypot(el[i], el[4 + i], el[8 + i]); l3[i] = Math.max(l3[i], mid[i] - x); h3[i] = Math.min(h3[i], mid[i] + x); } }
      for (let i = 0; i < 3; i++) { if (l3[i] < lo[i]) lo[i] = l3[i]; if (h3[i] > hi[i]) hi[i] = h3[i]; }
      it.mid = mid; it.rad = (rr || 1.1) * mean;
      const e = _m.invert().elements;
      for (let r = 0; r < 3; r++) C.iM.value[n * 3 + r].set(e[r], e[4 + r], e[8 + r], e[12 + r]);
      C.iA.value[n].set(A[0], A[1], A[2], it.f0); C.iAs.value[n].set(1 / (A[3] - A[0]), 1 / (A[4] - A[1]), 1 / (A[5] - A[2]), si);
      C.iB.value[n].set(B[0], B[1], B[2], it.f0 + 1); C.iBs.value[n].set(1 / (B[3] - B[0]), 1 / (B[4] - B[1]), 1 / (B[5] - B[2]), it.ft);
      // distances are kept in the group's unit so bodies of different sizes shade alike
      C.iF.value[n].set(F[0], F[1], F[2], clamp(mean / g.unit, 0.6, 1.6)); C.iFs.value[n].set(1 / (F[3] - F[0]), 1 / (F[4] - F[1]), 1 / (F[5] - F[2]), 0);
      C.iP.value[n].set(it.h, it.sm, it.er, it.ch); C.iQ.value[n].set(it.ct, it.seed, it.bk, it.se); live[n] = it;
      n++;
    }
    used.forEach((S, i) => {
      C['tA' + i].value = S.tex; C['tH' + i].value = S.tex2; C['tF' + i].value = S.flow; C['uA' + i].value.set(S.dims[0], S.dims[1], S.dims[2], S.cols);
      C['uB' + i].value.set(1 / S.w, 1 / S.h, S.hmax, S.dmax); C['uC' + i].value.set(S.fmax, S.n, S.fdims[2], S.split * 0.5);
    });
    if (used.length === 1) { C.tA1.value = C.tA0.value; C.tH1.value = C.tH0.value; C.tF1.value = C.tF0.value; }
    if (!n) return 0;
    if (g.bounds) for (let i = 0; i < 3; i++) { lo[i] = Math.max(lo[i], g.bounds[i]); hi[i] = Math.min(hi[i], g.bounds[i + 3]); }
    if (g.floor) lo[1] = Math.max(lo[1], g.bounds ? g.bounds[1] : 0);
    for (let i = 0; i < 3; i++) if (hi[i] - lo[i] < 0.05) return 0;
    g.lo = lo; g.hi = hi;
    C.uN.value = n; C.uLo.value.fromArray(lo); C.uSize.value.set(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    C.uClipB.value.set(0.03, g.floor ? 1 : 0, g.o.merge ?? 0.03, 0);
    if (g.wall) C.uWall.value.set(g.wall[0], g.wall[1], g.wall[2] ?? 0.5, 1 / g.unit); else C.uWall.value.set(0, 0, 0, 0);
    return n;
  }

  render(s, cam) {
    const g = s.grp, G = this.gpu, ctx = this.ctx, K = g.look, P = G.P, grab = ctx.grab, Lt = ctx.light;
    const W = grab.w || 1280, H = grab.h || 720;
    // a fixed budget of rays, whatever the size of the frame
    const scale = clamp(Math.sqrt((G.hi ? TUNE.volumeRays * 1.8 : TUNE.volumeRays) / (W * H)), 0.3, 1);
    const rw = Math.max(16, Math.round(W * scale)), rh = Math.max(16, Math.round(H * scale));
    if (!G.rt || G.rt.width !== rw || G.rt.height !== rh) {
      G.rt?.dispose(); G.b0?.dispose(); G.b1?.dispose();
      G.rt = target2d(rw, rh, { count: 2 }); G.rt.textures[1].minFilter = G.rt.textures[1].magFilter = THREE.NearestFilter;
      G.b0 = target2d(rw / 2, rh / 2); G.b1 = target2d(rw / 2, rh / 2);
    }
    const fresh = s.stamp !== ctx.frame;
    if (fresh) { s.n = this.fill(g); }
    else { G.C.uLo.value.fromArray(g.lo); G.C.uSize.value.set(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2]); }
    if (!s.n) return false;

    // screen rectangle of the box
    const vp = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    let x0 = 1, y0 = 1, x1 = -1, y1 = -1, behind = false;
    for (let c = 0; c < 8; c++) {
      _v.set(c & 1 ? g.hi[0] : g.lo[0], c & 2 ? g.hi[1] : g.lo[1], c & 4 ? g.hi[2] : g.lo[2]).applyMatrix4(g.basis).applyMatrix4(cam.matrixWorldInverse);
      if (_v.z > -cam.near) { behind = true; break; }
      _v.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
    }
    if (behind) { x0 = y0 = -1; x1 = y1 = 1; }
    const px0 = clamp(Math.floor((x0 * 0.5 + 0.5) * rw) - 2, 0, rw), px1 = clamp(Math.ceil((x1 * 0.5 + 0.5) * rw) + 2, 0, rw);
    const py0 = clamp(Math.floor((y0 * 0.5 + 0.5) * rh) - 2, 0, rh), py1 = clamp(Math.ceil((y1 * 0.5 + 0.5) * rh) + 2, 0, rh);
    if (px1 - px0 < 2 || py1 - py0 < 2) return false;

    const F = G.field, size = G.C.uSize.value, u = g.unit;
    F.tG.value = s.grid.texture;
    F.uM0.value.set(K.sw, K.sheet, K.cap, K.tail); F.uM1.value.set(K.tk, K.body, K.ab, K.ext); F.uM2.value.set(K.clear, K.clearAt, K.fold, K.foldAt);
    const cell = Math.cbrt(size.x * size.y * size.z / (s.dims[0] * s.dims[1] * s.dims[2]));
    P.begin();
    try {
      if (fresh) {
        P.slices(G.compose, s.grid);
        const L = G.L; L.uSun.value.fromArray(g.dirToLocal(g.sunDir || Lt.sunDir)); L.uUp.value.fromArray(g.dirToLocal([0, 1, 0]));
        L.uInv.value.set(u / size.x, u / size.y, u / size.z); L.uL.value.set(K.shadow * 0.5, 0.4, cell * 2 / u, 0);
        P.slices(G.light, s.lgrid); s.stamp = ctx.frame;
      }
      const M = G.M, e = cam.matrixWorld.elements;
      M.tL.value = s.lgrid.texture; M.uInvVP.value.copy(vp).invert(); M.uToG.value.copy(g.inv);
      M.uEye.value.set(e[12], e[13], e[14]); M.uFwd.value.set(-e[8], -e[9], -e[10]);
      const steps = G.hi ? TUNE.volumeSteps * 1.4 : TUNE.volumeSteps;
      M.uStep.value.set(cell * 0.8, steps, jitterPhase(ctx), 1 / u);
      M.uD0.value.set(K.detail, K.lace, K.freq, K.erode); M.uX.value.set(K.warp, K.l0, K.l1, K.crev); M.uY.value.set(K.rimv, K.sheet2, K.at2, K.pow);
      const a = g.age; M.uD1.value.set(g.drift[0] * a, g.drift[1] * a, g.drift[2] * a, 1 + g.expand * (1 - Math.exp(-a * 1.5)));
      M.uD2.value.set(g.centre[0], g.centre[1], g.centre[2], a);
      M.uE.value.set(K.gain, K.glow, g.opacity, Math.max(0.3, u * 0.15));
      // light on smoke: sun and sky share one tint, weighted by their strength
      const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
      const amb = [0, 1, 2].map(i => (Lt.sky[i] * 0.75 + Lt.ground[i] * 0.25) * K.amb), sun = Lt.sun.map(v => v * K.sun * 1.4);
      const la = lum(amb), ls = lum(sun), tot = Math.max(la + ls, 1e-5);
      s.U.uColA.value.set(...[0, 1, 2].map(i => (amb[i] + sun[i]) * K.soot[i]));
      M.uK2.value.set(ls / tot, la / tot, Math.max(0.05, u * 0.08), K.patch);
      _v.fromArray(g.dirToLocal(g.sunDir || Lt.sunDir)).add(_p.fromArray(g.dirToLocal([0, 1, 0])).multiplyScalar(0.5)).normalize().multiplyScalar(Math.max(cell * 1.5, u * 0.06));
      M.uRel.value.set(_v.x, _v.y, _v.z, K.relief);
      const hc = g.heart; // {pos, size, peak, rest}: a hotter heart inside the mass
      if (hc) { M.uHot.value.set(hc.pos[0], hc.pos[1], hc.pos[2], hc.peak); M.uHot2.value.set(1 / hc.size[0], 1 / hc.size[1], 1 / hc.size[2], hc.rest); } else M.uHot.value.set(0, 0, 0, 0);
      // one coloured light from outside or inside the cloud
      let gl = g.glowAt, gc = g.glowCol, gr = g.glowRange || u * 2;
      if (!gl) { const l = Lt.active.find(l => l.w > 100 && !(g.light && l.p === g.light.p)); if (l && Math.hypot(l.p[0] - g.pos[0], l.p[1] - g.pos[1], l.p[2] - g.pos[2]) < l.range + u * 2) { gl = _v.fromArray(l.p).applyMatrix4(g.inv).toArray(); gr = Math.max(l.range * 0.5, 1); gc = l.c.map(v => Math.min(v / (gr * gr) * 0.6, 2 * Lt.exposure)); } }
      if (gl) { M.uK.value.set(gl[0], gl[1], gl[2], 1 / gr); s.U.uColB.value.set(gc[0] * Math.max(K.soot[0], 0.1), gc[1] * Math.max(K.soot[1], 0.1), gc[2] * Math.max(K.soot[2], 0.1)); }
      else { M.uK.value.set(0, 0, 0, 0); s.U.uColB.value.set(0, 0, 0); }
      const rt = G.rt; rt.scissor.set(px0, py0, px1 - px0, py1 - py0); rt.scissorTest = true;
      P.draw(G.march, rt); rt.scissorTest = false;
      // spread of the averaging follows the size of a body on screen
      const B = G.B, dist0 = Math.max(M.uEye.value.distanceTo(_v.setFromMatrixPosition(g.basis)), u), px = u / dist0 / (ctx.uPx.value || 0.001) * scale;
      const sp = clamp(px * 0.035 * (K.spread || 1), 1, 10) / 2, b0 = G.b0, b1 = G.b1;
      B.uR.value.set((px0 + 0.5) / rw, (py0 + 0.5) / rh, (px1 - 0.5) / rw, (py1 - 0.5) / rh);
      for (const b of [b0, b1]) { b.scissor.set(Math.floor(px0 / 2), Math.floor(py0 / 2), Math.ceil((px1 - px0) / 2) + 1, Math.ceil((py1 - py0) / 2) + 1); b.scissorTest = true; }
      B.tV.value = rt.texture; B.tZ.value = rt.textures[1]; B.uS.value.set(sp / b0.width, 0, 1, 0); P.draw(G.blur, b0);
      B.tV.value = b0.texture; B.uS.value.set(0, sp / b0.height, 0, 0); P.draw(G.blur, b1);
    } finally { P.end(); }

    const U = s.U;
    U.tV.value = G.rt.texture; U.tB.value = G.b1.texture; U.tDet.value = this.det || null; U.uInvVP.value.copy(G.M.uInvVP.value); U.uToG.value.copy(g.inv); U.uEye.value.copy(G.M.uEye.value);
    const ce = cam.matrixWorld.elements;
    U.uRight.value.set(ce[0], ce[1], ce[2]).transformDirection(g.inv); U.uUpV.value.set(ce[4], ce[5], ce[6]).transformDirection(g.inv);
    const on = this.det ? 1 : 0;
    U.uDet.value.set(K.det * on, K.detB * on, K.detF, K.detS * on);
    U.uDet2.value.set(K.detE * on, 0, (g.age * K.detRate) % 32, ctx.uPx.value || 0.001);
    g.shown.forEach((it, i) => {
      const s = Math.cbrt(it.sc[0] * it.sc[1] * it.sc[2]), f = (it.seed * 0.618) % 1;
      U.uBody.value[i].set(it.mid[0], it.mid[1], it.mid[2], 1 / Math.max(it.rad * 0.8, 0.05));
      // detail grows with its body, though not all the way
      U.uBody2.value[i].set((0.1 + f) * it.flip, (it.seed * 0.377) % 1, K.detF / Math.sqrt(s * u), it.seed * 3.1);
    });
    U.uNB.value = g.shown.length;
    U.uC2.value.set(K.knee, K.scontrast, K.soft, K.halo);
    U.tHot.value = this.hot(); U.uPx4.value.set(1 / rw, 1 / rh, rw, rh); U.uRect.value.set(px0 / rw, py0 / rh, px1 / rw, py1 / rh);
    const dist = Math.hypot(g.pos[0] - ctx.camPos[0], g.pos[1] - ctx.camPos[1], g.pos[2] - ctx.camPos[2]);
    const fog = Lt.fogDensity > 0 ? (Lt.fogExp ? Math.min(1 - Math.exp(-Lt.fogDensity * Math.max(0, dist - Lt.fog2[2])), Lt.fog2[3]) : 1 - Math.exp(-((Lt.fogDensity * dist) ** 2))) : 0;
    U.uC.value.set(K.contrast, K.cover, K.tint ? K.tintK : 0, fog * (K.fog ?? 0.6));
    if (K.tint) U.uTint.value.fromArray(K.tint);
    U.uFogC.value.set(Lt.fog[0], Lt.fog[1], Lt.fog[2], 0);
    U.uFireGain.value = (TUNE.fireGain ?? 1) * (Lt.fireExp || Lt.exposure) * TUNE.emissiveGain;
    return true;
  }

  // Compile the passes ahead of the first blast.
  warm() {
    const G = this.gpu; if (!G || G.warm || !this.r.compile || !this.seqs.size) return; G.warm = true;
    const g = this.group({ pos: [0, -5000, 0], unit: 1, res: 0.05 }); g.add({ seq: [...this.seqs.keys()][0], life: 1 }); g.update(0.1);
    const s = this.slot(g); this.grids(s, g);
    try {
      const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(0, -5000, 5); cam.updateMatrixWorld();
      const keep = this.ctx.grab.uniforms.uGrab.value.w; this.ctx.grab.uniforms.uGrab.value.w = 0;
      this.render(s, cam); this.ctx.grab.uniforms.uGrab.value.w = keep;
      for (const m of [G.compose, G.light, G.march, G.blur]) { const pr = this.r.properties?.get(m)?.currentProgram; if (pr?.diagnostics && pr.diagnostics.runnable === false) throw new Error('volume shader failed'); }
    } finally { g.dispose(); this.groups = this.groups.filter(x => x !== g); s.grid.dispose(); s.lgrid.dispose(); s.grid = s.lgrid = null; }
  }

  // Groups owned by emitters end with their emitter.
  clear(all) { for (const g of this.groups) if (all || !g.owner) g.dispose(); this.groups = this.groups.filter(g => !g.dead); this.burning = 0; }
  get live() { let n = 0; for (const g of this.groups) if (!g.owner) n++; return n; }
  freeSlots() { for (const s of this.slots) { s.grid?.dispose(); s.lgrid?.dispose(); s.mat.dispose(); s.mesh.removeFromParent(); } this.slots = []; }
  freeTargets() { const G = this.gpu; if (G) for (const k of ['rt', 'b0', 'b1']) { G[k]?.dispose(); G[k] = null; } }
  trim() {
    this.clear(true); this.freeSlots();
    for (const S of this.seqs.values()) { S.rt?.dispose(); S.rt2?.dispose(); S.flow?.dispose(); }
    this.seqs.clear(); this.gen = (this.gen || 0) + 1; this.loading.clear();
    this.freeTargets();
  }
  drop() {
    this.trim(); const G = this.gpu; this.gen0 = (this.gen0 || 0) + 1; this.noiseP = null; this.noiseSheet = null;
    this.det?.dispose(); this.det?.image?.close?.(); this.det = null; this.loader?.dispose(); this.loader = null;
    if (!G) return;
    for (const k of ['compose', 'light', 'march', 'blur', 'noise', 'hot', 'geo', 'P']) G[k]?.dispose(); this.gpu = null;
  }
  dispose() { this.drop(); this.r?.domElement?.removeEventListener?.('webglcontextrestored', this.onBack, false); }
}
