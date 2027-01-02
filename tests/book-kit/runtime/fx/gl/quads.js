// Procedurally shaded quads: portals, plumes, rings, runes, telegraphs, and distortion.
// Parameter meaning per kind is fixed here and mirrored by the callers in ../recipes and ../layers.js.
import * as THREE from '../../three.gl.js';
import { PREMUL, SCENE_GLSL, OUT_GLSL, tag } from './common.js';
import { QF } from '../batches.js';

const VS = /* glsl */`
attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4; attribute vec4 i5;
varying vec2 vQ; varying vec4 vCol; varying vec4 vP; varying vec4 vA; varying vec4 vB; varying vec3 vView; varying vec2 vSize;
void main() {
  vec3 wp = i0.xyz + i1.xyz * position.x + i2.xyz * position.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vQ = position.xy; vCol = i3; vP = vec4(i0.w, i1.w, i2.w, -mv.z); vA = i4; vB = i5;
  float lr = max(length(i1.xyz), 1e-5), lu = max(length(i2.xyz), 1e-5);
  vec3 R = i1.xyz / lr, U = i2.xyz / lu, N = cross(R, U), V = cameraPosition - wp;
  vView = vec3(dot(V, R), dot(V, U), dot(V, N)); vSize = vec2(lr, lu);
  gl_Position = projectionMatrix * mv;
}`;
const VARY = /* glsl */`
uniform sampler2D uNoise; uniform sampler2D uNoise2; uniform sampler2D uRunes; uniform float uTime; uniform vec4 uFog;
varying vec2 vQ; varying vec4 vCol; varying vec4 vP; varying vec4 vA; varying vec4 vB; varying vec3 vView; varying vec2 vSize;
#define TAU 6.2831853
vec4 nz(vec2 p) { return texture2D(uNoise, p); }
vec4 nz2(vec2 p) { return texture2D(uNoise2, p); }
vec4 nzL(vec2 p) { return textureLod(uNoise, p, 1.0); }
vec4 nz2L(vec2 p) { return textureLod(uNoise2, p, 1.0); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float line(float d, float w) { float aa = max(fwidth(d), 1e-4); return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
float band(float d, float w) { float x = d / w; return exp(-x * x); }
`;

const FS = /* glsl */`
${VARY}
${SCENE_GLSL}
${OUT_GLSL}
vec3 hot(vec3 c, float e) { // energy that keeps its hue and only whitens at the very core
  float pk = max(c.r, max(c.g, c.b));
  vec3 n = c / max(pk, 1e-4);
  return c * e + mix(n * n, vec3(1.0), 0.55) * pk * pow(max(e - 1.2, 0.0), 1.5) * 0.5;
}
// portal. p0 time, p1 openness. A: seed, aspect, depth, swirl. B: second colour, cover.
vec4 portal(vec2 q, out vec3 body, out vec3 glow) {
  float t = vP.y, open = vP.z, seed = vA.x;
  vec2 p = q * 1.35; // the rim sits at r = 1
  float r = length(p), ang = atan(p.y, p.x);
  vec3 c1 = vCol.rgb, c2 = vB.rgb;
  float R0 = max(open, 0.02);
  vec2 dir = p / max(r, 1e-4);
  // ragged rim
  float n1 = nz(dir * 0.35 + vec2(t * 0.07, seed)).r, n2 = nz(dir * 1.1 + vec2(-t * 0.25, seed + 0.3)).g;
  float rr = r / R0 + (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.06;
  float inside = smoothstep(1.01, 0.97, rr);
  // tunnel behind the surface
  vec3 V = normalize(vView + vec3(0.0, 0.0, 1e-4)); vec2 par = V.xy / max(abs(V.z), 0.35);
  par.y *= vA.y;
  vec3 inner = vec3(0.0);
  #if DETAIL > 2
  const int N = 6;
  #elif DETAIL > 0
  const int N = 4;
  #else
  const int N = 2;
  #endif
  if (inside > 0.0) for (int i = 0; i < N; i++) {
    float z = float(i) / float(N);
    vec2 s = p / R0 - par * z * vA.z * 0.7;
    float sr = length(s), wallR = 1.0 - z * 0.6;
    vec2 w = rot(t * (0.4 + z * 0.5) * vA.w + sr * 2.5 - z * 1.5) * s / max(wallR, 0.3);
    float f = nz(w * 0.5 + seed + z * 3.1).r;
    float fil = nz2(w * 0.55 + z * 1.7 + seed).r;
    float wall = smoothstep(wallR * 0.35, wallR, sr) * smoothstep(wallR * 1.25, wallR, sr);
    vec3 col = mix(c1, c2, smoothstep(0.0, 0.8, z));
    inner += col * (wall * (smoothstep(0.45, 0.8, f) * 0.7 + fil * fil * fil * 1.6)) * (1.0 - z * 0.6) * (2.4 / float(N));
  }
  vec2 deep = p / R0 - par * vA.z * 0.7;
  float neb = nz(rot(t * 0.05) * deep * 0.6 + seed).r;
  inner += c2 * (exp(-dot(deep, deep) * 6.0) * 0.35 + smoothstep(0.45, 0.8, neb) * 0.12);
  vec2 sg = deep * 16.0; vec2 sc = floor(sg); float sh = fract(sin(dot(sc, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 so = vec2(fract(sh * 13.1), fract(sh * 71.7)) * 0.6 + 0.2;
  inner += mix(c2, vec3(max(c2.r, max(c2.g, c2.b))), 0.6) * step(0.9, sh) * smoothstep(0.1, 0.0, length(fract(sg) - so)) * (0.5 + 0.5 * sin(t * 3.0 + sh * 90.0)) * 1.2;
  // filaments racing round the rim
  float a2 = ang / TAU;
  vec2 sp = vec2(a2 * 2.0 - t * 0.35 * vA.w + rr * 0.8, rr * 1.5);
  float sw = nz2L(vec2(sp.x, rr * 0.8 + seed)).g, sw2 = nz2(rot(t * 0.8 * vA.w + r * 3.5) * p * 0.6 - seed).r;
  float surf = smoothstep(0.55, 1.0, rr) * (smoothstep(0.5, 0.85, sw) * 0.8 + sw2 * sw2 * sw2 * 1.8);
  float rim = band(rr - 1.0, 0.018) * (1.0 + 2.5 * n2) + band(rr - 1.0, 0.07) * 0.45;
  // flames torn off the rim and swept round
  vec2 o = vec2(a2 * 3.0 - t * 0.3 * vA.w - (rr - 1.0) * 1.5, (rr - 1.0) * 1.2 - t * 0.5);
  float lick = nzL(o + seed).r * 0.65 + nzL(o * vec2(2.0, 2.3) + 0.4).g * 0.35;
  float out_ = max(rr - 1.0, 0.0);
  float outer = step(1.0, rr) * smoothstep(0.42 + out_ * 1.6, 0.75 + out_ * 1.6, lick) * 2.0;
  float halo = exp(-abs(rr - 1.0) * 7.0) * 0.15;
  float edge = smoothstep(1.0, 0.85, length(q));
  glow = (inner * inside + hot(c1, surf * inside + rim + outer) + c1 * halo) * edge;
  body = c2 * 0.01;
  return vec4(0.0, 0.0, 0.0, inside * vB.a);
}

// plume. q.y -1 nozzle .. 1 tail. p0 time, p1 throttle. A: seed, diamonds, nozzle share of width, flare. B: second colour, core.
vec4 plume(vec2 q, out vec3 body, out vec3 glow) {
  float t = vP.y, th = vP.z, y = q.y * 0.5 + 0.5, seed = vA.x, nzW = vA.z, cells = vA.y;
  // flow-stretched turbulence
  vec2 f = vec2(q.x * 0.9 + seed, y * 0.35 - t * 1.8);
  float n = nz2(f).g, n2 = nz(vec2(q.x * 0.6 + seed, y * 0.8 - t * 2.6)).r, n3 = nz(vec2(q.x * 2.2 - seed, y * 1.6 - t * 4.0)).g;
  float ph = y * cells * TAU, cell = cells > 0.0 ? cos(ph) : 0.0, decay = exp(-y * 3.0);
  // jet boundary: slight swell, pinched by shock cells, closing toward the tail
  float w = nzW * (0.95 + vA.w * 0.5 * sqrt(y)) * (1.0 - 0.12 * cell * decay) * (1.0 - 0.7 * smoothstep(0.15, 1.0, y));
  float x = (q.x + (n2 - 0.5) * 0.3 * y * y * nzW * 2.0) / max(w, 1e-3), d = abs(x);
  float turb = ((n - 0.5) * 0.9 + (n2 - 0.5) * 0.8 + (n3 - 0.5) * 0.5) * (0.15 + y);
  // chord through a cylinder gives the jet volume
  float chord = sqrt(max(1.0 - d * d, 0.0));
  float len = clamp(1.05 - y * 1.1 + turb * 0.6, 0.0, 1.2);
  float sheath = (chord * chord * 0.9 + exp(-d * d * 1.5) * 0.25) * len * (0.4 + 0.6 * len);
  float lip = exp(-(d - 0.85) * (d - 0.85) * 30.0) * exp(-y * 5.0) * 0.5;
  float core = exp(-d * d * (5.0 + y * 10.0)) * clamp(1.0 - y * 2.4 + turb * 0.5, 0.0, 1.0);
  float u = fract(y * cells + 0.5) - 0.5; // diamond at each node
  float dia = cells > 0.0 ? smoothstep(1.0, 0.2, abs(u) * 2.6 + d * 2.2) * exp(-y * 4.0) * smoothstep(0.03, 0.1, y) : 0.0;
  float fil = smoothstep(0.5, 0.85, n) * chord * len * 0.8;
  float mouth = exp(-y * 18.0) * chord;
  float edge = smoothstep(1.0, 0.55, abs(q.x)) * smoothstep(1.0, 0.8, y) * smoothstep(0.0, 0.01, y);
  float halo = exp(-abs(q.x) / max(nzW, 0.05) * 1.3) * exp(-y * 3.0) * 0.3;
  vec3 c1 = vCol.rgb, c2 = vB.rgb;
  vec3 sc = mix(c1, c2, smoothstep(0.15, 0.7, y + turb * 0.3));
  glow = (sc * (sheath * 1.2 + fil + halo) + c1 * lip + hot(mix(c1, sc, 0.5), core * core * vB.a * 1.8 + dia * 2.6 + mouth * 1.2)) * edge * th;
  body = vec3(0.0);
  return vec4(0.0, 0.0, 0.0, clamp(sheath, 0.0, 1.0) * 0.45 * edge * th);
}

// ring. p0 progress, p1 width. A: seed, noise, fill, crisp.
vec4 ring(vec2 q, out vec3 body, out vec3 glow) {
  if (vA.w > 0.5) { // marker ring: crisp band with its outer edge at the radius, keylined like a telegraph
    float r = length(q) / 0.8, aa = max(fwidth(r), 1e-4), w = max(vP.z, aa * 1.5), d = abs(r - (1.0 - w * 0.5)) - w * 0.5;
    float core = 1.0 - smoothstep(-aa, aa, d), halo = exp(-max(d, 0.0) / (w * 1.5 + 0.02)) * smoothstep(1.25, 1.05, r);
    float fill = (1.0 - smoothstep(1.0 - aa, 1.0, r)) * vA.z * (0.4 + 0.6 * r * r);
    glow = hot(vCol.rgb, core * 1.5) + vCol.rgb * (halo * 0.25 + fill * 0.5);
    body = vCol.rgb * 0.25 * core;
    float key = (1.0 - smoothstep(w * 0.6, w * 0.6 + aa * 1.5, d)) * (1.0 - core);
    return vec4(0.0, 0.0, 0.0, clamp(core * 0.5 + key * 0.4 + fill * 0.3, 0.0, 0.9));
  }
  float r = length(q) / 0.9; vec2 dir = q / max(length(q), 1e-4);
  float n = nz(dir * 0.6 + vA.x + r * 0.3).r, n2 = nz(dir * 1.7 + vA.x * 1.3).g;
  float rr = r + (n - 0.5) * vA.y * 0.25;
  float w = max(vP.z, 0.01);
  float front = smoothstep(1.0 + w * 0.3, 1.0, rr) * exp(-max(1.0 - rr, 0.0) / w);
  float brk = mix(1.0, smoothstep(0.35 + vP.y * 0.25, 0.75, n2 * 0.6 + n * 0.5), vA.y);
  float fill = smoothstep(0.0, 1.0, rr) * step(rr, 1.0) * vA.z * (0.5 + n);
  glow = hot(vCol.rgb, front * brk * 1.3) + vCol.rgb * fill;
  glow *= smoothstep(1.0, 0.95, length(q));
  body = vec3(0.0); return vec4(0.0);
}

// runes. p0 time, p1 reveal. A: seed, spin, glow, style.
float runeBand(float r, float a, float r0, float r1, float reps, float off) {
  float v = (r - r0) / (r1 - r0); if (v < 0.0 || v > 1.0) return 0.0;
  return textureLod(uRunes, vec2(a / TAU * reps + off, 1.0 - v), 0.5).r;
}
float poly(vec2 p, float n, float rad) { float a = atan(p.x, p.y) + 3.14159, s = TAU / n; return cos(floor(0.5 + a / s) * s - a) * length(p) - rad; }
vec4 runes(vec2 q, out vec3 body, out vec3 glow) {
  vec2 p = q * 1.15; float r = length(p), a = atan(p.y, p.x), t = vP.y * vA.y, seed = vA.x;
  float w = 0.006;
  float L = line(r - 1.0, w * 1.6) + line(r - 0.965, w * 0.6) + line(r - 0.82, w) + line(r - 0.79, w * 0.5) + line(r - 0.42, w) + line(r - 0.3, w * 0.6);
  L += runeBand(r, a, 0.835, 0.955, 2.0, t * 0.02 + seed);
  L += runeBand(r, -a, 0.315, 0.405, 1.0, t * 0.04 + seed * 0.3);
  vec2 s = rot(t * 0.15) * p;
  L += line(poly(s, 3.0, 0.395), w) + line(poly(-s, 3.0, 0.395), w);
  vec2 s2 = rot(-t * 0.25) * p;
  L += (line(poly(s2, 3.0, 0.14), w * 0.8) + line(r - 0.1, w * 0.6) + line(poly(rot(1.047) * s2, 3.0, 0.14), w * 0.8)) * 0.8;
  // nodes at the star points
  float sa = atan(s.y, s.x), k = TAU / 6.0; float na = mod(sa + k * 0.5 + 0.5236, k) - k * 0.5;
  vec2 np = vec2(cos(na), sin(na)) * r - vec2(0.79, 0.0);
  L += line(length(np) - 0.07, w) + smoothstep(0.03, 0.015, length(np));
  // ticks
  float tk = abs(fract((a - t * 0.1) / TAU * 72.0) - 0.5);
  L += step(tk, 0.12) * step(0.74, r) * step(r, 0.775) * 0.7;
  float sweep = fract(a / TAU + 0.5 + seed);
  float rev = smoothstep(sweep, sweep + 0.08, vP.z * 1.1);
  float pulse = 0.75 + 0.35 * sin(vP.y * 2.0 - r * 8.0) + 0.6 * band(fract(sweep - vP.y * 0.2) - 0.5, 0.06);
  float halo = (band(r - 0.9, 0.1) * 0.12 + band(r - 0.36, 0.08) * 0.08) * vA.z;
  float grain = 0.7 + 0.6 * nz(p * 1.5 + seed).g;
  glow = (hot(vCol.rgb, min(L, 1.2) * pulse * grain) + vCol.rgb * halo) * rev * smoothstep(1.15, 1.0, r);
  body = vec3(0.0); return vec4(0.0, 0.0, 0.0, 0.25 * smoothstep(1.05, 0.95, r) * rev);
}

// telegraph. p0 progress, p1 shape (0 circle 1 ring 2 cone 3 line 4 rect). A: inner or half angle, style, time, aspect.
vec4 telegraph(vec2 q, out vec3 body, out vec3 glow) {
  int sh = int(vP.z + 0.5), st = int(vA.y + 0.5); float pr = vP.x, t = vA.z;
  vec2 m = q * vSize; // metres
  float d, along, S = vSize.x;
  if (sh == 0) { d = length(m) - S * 0.98; along = length(m) / S; }
  else if (sh == 1) { float r = length(m); d = max(r - S * 0.98, vA.x - r); along = (r - vA.x) / max(S - vA.x, 1e-3); }
  else if (sh == 2) { vec2 c = m + vec2(0.0, vSize.y); float r = length(c), an = abs(atan(c.x, c.y)); d = max(r - vSize.y * 1.98, (an - vA.x) * r); along = r / (vSize.y * 2.0); }
  else { vec2 e = abs(m) - vSize * 0.99; d = max(e.x, e.y); along = sh == 3 ? q.y * 0.5 + 0.5 : 1.0 + d / min(vSize.x, vSize.y); }
  float aa = max(fwidth(d), 1e-4), inside = 1.0 - smoothstep(-aa, aa, d);
  float bw = clamp(min(vSize.x, vSize.y) * 0.025, 0.025, 0.12);
  float border = inside * (1.0 - smoothstep(bw, bw + aa, -d));
  float inner = inside * exp(d / (bw * 8.0));
  float filled = inside * (1.0 - smoothstep(pr - 0.01, pr + 0.01, along)) * step(0.001, pr);
  float lead = inside * band(along - pr, 0.012) * step(0.001, pr) * step(pr, 0.999);
  float pat = 0.0;
  if (st == 0) pat = step(0.5, fract((m.x + m.y) * 1.6 - t * 0.8)) * 0.5;                       // danger hatching
  else if (st == 1) pat = band(fract(along * 4.0 - t * 0.5) - 0.5, 0.08) * 0.6;                 // ally pulses
  else if (st == 2) pat = band(fract(along * 3.0 + t * 0.6) - 0.5, 0.1) * 0.7;                  // objective
  else if (st == 3) pat = nz2(m * 0.15 + t * 0.03).r * 0.8;                                     // arcane
  else { vec2 g = abs(fract(m * 2.0) - 0.5); pat = smoothstep(0.44, 0.5, max(g.x, g.y)) * 0.6 + band(fract(along - t * 0.7) - 0.5, 0.05); }
  if (sh == 3) pat = smoothstep(0.3, 0.5, abs(fract((m.y - abs(m.x) * 0.8) * 0.8 - t * 1.2) - 0.5) * 2.0 - 0.4) * 0.6;
  // A dark keyline and a tinted body keep the shape legible on snow; the glow carries it at night.
  float key = inside * (1.0 - smoothstep(bw * 2.2, bw * 2.2 + aa, -d)) * (1.0 - border);
  float e = border * 1.4 + inner * 0.3 + filled * (0.1 + pat * 0.25) + lead * 1.0;
  glow = hot(vCol.rgb, e) * (1.0 - key * 0.8);
  float pk = max(vCol.r, max(vCol.g, max(vCol.b, 1e-3)));
  body = vCol.rgb / pk * (pk * 0.25) * (1.0 - key);
  return vec4(0.0, 0.0, 0.0, inside * clamp(0.16 + filled * (0.22 + pat * 0.15) + border * 0.6 + key * 0.55 + inner * 0.15, 0.0, 0.9));
}

// orb. p0 time, p1 charge. A: seed, turbulence, core size.
vec4 orb(vec2 q, out vec3 body, out vec3 glow) {
  float r = length(q), t = vP.y, cr = max(vA.z, 0.05);
  vec2 w = rot(t * 1.5 + r * 4.0) * q;
  float n = nz(w * 0.8 + vA.x).r, f = nz2(rot(-t * 2.0) * q * 0.9 + vA.x).r;
  float rr = r / cr + (n - 0.5) * vA.y;
  float core = exp(-rr * rr * 2.0) * 2.5;
  float shell = band(rr - 1.0, 0.25) * (0.4 + f * 1.6);
  float halo = exp(-r * 4.0) * 0.6 + f * f * exp(-max(r - cr, 0.0) * 7.0) * vA.y;
  glow = (hot(vCol.rgb, core + shell) + vCol.rgb * halo) * smoothstep(1.0, 0.6, r) * vP.z;
  body = vec3(0.0); return vec4(0.0);
}

// flare. p0 strength, p1 streak length.
vec4 flare(vec2 q, out vec3 body, out vec3 glow) {
  float r = length(q);
  float s = exp(-abs(q.y) * 60.0) * pow(max(1.0 - abs(q.x), 0.0), 2.0) * vP.z;
  float c = exp(-r * 9.0) * 1.5 + exp(-r * 30.0) * 3.0;
  glow = hot(vCol.rgb, c + s) * smoothstep(1.0, 0.7, r) * vP.y;
  body = vec3(0.0); return vec4(0.0);
}

// ripple. p0 progress, p1 count.
vec4 ripple(vec2 q, out vec3 body, out vec3 glow) {
  float r = length(q) / 0.95, u = vP.y;
  float x = (r - u) * 30.0;
  float w = sin(x) * exp(-abs(x + 4.0) * 0.25) * (1.0 - u);
  float lit = max(w, 0.0) * (0.6 + 0.4 * dot(q / max(length(q), 1e-3), vec2(0.6, 0.8)));
  glow = vCol.rgb * lit * smoothstep(1.0, 0.9, r);
  body = vec3(0.0); return vec4(0.0, 0.0, 0.0, max(-w, 0.0) * 0.25 * smoothstep(1.0, 0.9, r));
}

// column of light. q.y -1 base. p0 time, p1 softness. A: seed, speed, streaks, taper.
vec4 column(vec2 q, out vec3 body, out vec3 glow) {
  float y = q.y * 0.5 + 0.5, t = vP.y * vA.y;
  float x = q.x / max(1.0 - vA.w * y, 0.1);
  float s = nz2(vec2(x * 0.6 + vA.x, y * 0.25 - t * 0.3)).g, s2 = nz(vec2(x * 1.3 - vA.x, y * 0.6 - t * 0.5)).r;
  float prof = exp(-x * x * 3.5) * smoothstep(1.0, 0.7, abs(q.x));
  float e = prof * mix(0.6, smoothstep(0.3, 0.8, s) * 1.4 + (s2 - 0.4), vA.z) * pow(max(1.0 - y, 0.0), 1.3) * smoothstep(0.0, 0.04, y);
  e += exp(-x * x * 12.0) * (1.0 - y) * (1.0 - vP.z);
  glow = hot(vCol.rgb, e);
  body = vec3(0.0); return vec4(0.0);
}

// ember bed. p0 time, p1 heat. A: seed.
vec4 coals(vec2 q, out vec3 body, out vec3 glow) {
  float r = length(q), t = vP.y;
  vec2 p = q * 0.9 + vA.x;
  float n = nz(p * 0.7).r, c = nz(p * 1.3).b, cr = nz2(p * 1.1).b, c2 = nz(p * 2.9 + 0.3).b;
  float mask = smoothstep(1.0, 0.45, r + (n - 0.5) * 0.6);
  float breathe = nz(p * 0.5 + vec2(t * 0.05, t * 0.03)).r;
  float h = clamp((c * 0.8 + c2 * 0.5) * (breathe * 1.8 - 0.2) + cr * 0.5, 0.0, 1.5) * mask * vP.z;
  glow = vCol.rgb * h * h * 1.5 + vec3(1.0, 0.55, 0.15) * max(vCol.r, 0.0) * pow(max(h - 0.7, 0.0), 2.0);
  body = vec3(0.012, 0.01, 0.009) * (0.5 + c2);
  return vec4(0.0, 0.0, 0.0, mask * 0.9);
}

void main() {
  int k = int(vP.x + 0.5); vec3 body = vec3(0.0), glow = vec3(0.0); vec4 o;
  if (k == 10) o = portal(vQ, body, glow);
  else if (k == 11) o = telegraph(vQ, body, glow);
  else if (k == 12) o = plume(vQ, body, glow);
  else if (k == 13) o = ring(vQ, body, glow);
  else if (k == 14) o = runes(vQ, body, glow);
  else if (k == 15) o = orb(vQ, body, glow);
  else if (k == 16) o = flare(vQ, body, glow);
  else if (k == 17) o = ripple(vQ, body, glow);
  else if (k == 18) o = column(vQ, body, glow);
  else o = coals(vQ, body, glow);
  float a = vCol.a;
  #ifndef DECAL
  a *= fxSoft(vP.w, min(vSize.x, vSize.y) * 0.15 + 0.02);
  #endif
  float fog = uFog.a > 0.0 ? 1.0 - exp(-uFog.a * vP.w) : 0.0;
  gl_FragColor = fxOut(mix(body, uFog.rgb, fog), clamp(o.a * a, 0.0, 1.0), glow * a * (1.0 - fog * 0.75));
}`;

const DFS = /* glsl */`
${VARY}
${SCENE_GLSL}
void main() {
  if (uDepth.w < 0.5) discard;
  int k = int(vP.x + 0.5); vec2 q = vQ; float r = length(q); vec2 off = vec2(0.0); float m = 0.0;
  float s = vCol.a;
  if (k == 0) { // haze. p1 aspect. A: seed, speed, freq
    vec2 e = vec2(q.x, q.y / max(vP.z, 0.3) * 1.0);
    float y = q.y * 0.5 + 0.5;
    vec2 uv = vec2(q.x * 0.7, q.y * 0.7 * max(vP.z, 0.5)) * max(vA.z, 0.2) + vec2(vA.x, -uTime * 0.9 * vA.y);
    vec2 n = vec2(nz(uv).r, nz(uv * 1.3 + 0.37).g) - 0.5;
    m = smoothstep(1.0, 0.2, length(vec2(e.x * (1.0 + y * 0.5), q.y))) ;
    off = n * 0.05;
  } else if (k == 1) { // wave. p1 width
    float w = max(vP.z, 0.03) * 1.5, x = (r - 0.85) / w;
    m = exp(-x * x * 2.0) * smoothstep(1.0, 0.95, r);
    off = q / max(r, 1e-3) * (-x) * 0.03;
  } else if (k == 2) { m = smoothstep(1.0, 0.0, r); off = -q * 0.08 * m; }
  else { m = smoothstep(1.0, 0.1, r); off = vec2(-q.y, q.x) * 0.06; }
  m *= s * fxSoft(vP.w, 0.3);
  if (m < 0.003) discard;
  // keep the displacement proportional to the quad's size on screen
  float sc = clamp(vSize.x / max(vP.w, 0.1), 0.05, 1.0);
  vec2 uv = fxUv(), d = off * m * sc * vec2(uView.x / uView.y, 1.0);
  vec2 su = clamp(uv + d, 0.001, 0.999);
  if (uDepth.z > 0.5 && fxDepthAt(su) < vP.w - 0.5) su = uv; // never drag foreground in
  gl_FragColor = vec4(textureLod(uSceneColor, su, 0.0).rgb, clamp(m * 4.0, 0.0, 1.0));
}`;

export class QuadBatch {
  constructor(U, src, { order = 22, kind = 'fx', detail = 3 } = {}) {
    this.src = src;
    this.mat = kind === 'distort'
      ? new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: DFS, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false })
      : new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: FS, uniforms: U, defines: { DETAIL: detail, ...(kind === 'decal' ? { DECAL: 1 } : {}) },
        ...(kind === 'decal' ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 } : {}) });
    this.mat.name = 'fx-quads-' + kind;
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.bind();
    this.mesh = tag(new THREE.Mesh(this.geo, this.mat), order); this.mesh.name = 'fx:' + kind; this.mesh.visible = false;
  }
  bind() {
    this.ib = new THREE.InstancedInterleavedBuffer(this.src.buf, QF, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 6; i++) this.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4));
  }
  flush() {
    if (this.ib.array !== this.src.buf) { this.geo.dispose(); this.bind(); }
    const n = this.src.n; this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, n * QF); this.ib.needsUpdate = true; }
  }
  get tris() { return this.mesh.visible ? this.src.n * 2 : 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
