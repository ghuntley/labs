// The end of an Agent: golden fissures and shafts of light tear out of a body while the room
// around it falls dark, then the body bursts into a column of light and burning green shards.
// Everything here is authored in exposed light, so colours hold whatever the meter does.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { QuadBatch, PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';
import { HASH_GLSL } from './compat.js';
import { BodyRef, snapshot } from './figure.js';
import { bodySkin, dropCrackFields } from './cracks.js';
import { add, sub, mul, mix, unit, len, dist, dot, cross, clamp, smooth, easeOut, noise1 } from './util.js';

const UP = [0, 1, 0];

// ---------------------------------------------------------------- colour
const LIGHT = /* glsl */`
uniform float uExposure;
${SCENE_EXP_GLSL}
${OUT_GLSL}
float exGain() { return 1.0 / clamp(fxSceneExp(), 0.02, 50.0); }
// Ramps from a dim fringe to a white-hot heart. e is energy in exposed units.
vec3 exGold(float e) { vec3 c = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.68, 0.30), smoothstep(0.5, 3.5, e)); return mix(c, vec3(1.0, 0.86, 0.62), smoothstep(3.5, 9.0, e)) * e; }
vec3 exGreen(float e) { vec3 c = mix(vec3(0.0, 1.0, 0.0), vec3(0.55, 1.0, 0.02), smoothstep(1.3, 2.6, e)); return mix(c, vec3(0.9, 1.0, 0.35), smoothstep(2.8, 4.8, e)) * e; }
vec3 exPale(float e) { return mix(vec3(1.0, 0.50, 0.24), vec3(1.0, 0.82, 0.66), smoothstep(0.4, 4.0, e)) * e; }
vec3 exTint(vec3 c, float e) { return mix(c, mix(c, vec3(1.0), 0.55), smoothstep(1.0, 6.0, e)) * e; }
vec3 exRamp(float id, vec3 c, float e) {
  e = max(e, 0.0);
  if (id < 0.5) return exGold(e);
  if (id < 1.5) return exGreen(e);
  if (id < 2.5) return exPale(e);
  return exTint(c, e);
}
// Light laid over the frame with some coverage.
vec4 exOut(vec3 c, float cover) {
  c *= exGain();
  #if defined( TONE_MAPPING )
  return vec4(mix(fxAdd(c), fxOut(c / max(cover, 0.05)) * cover, cover), cover);
  #else
  return vec4(c, cover);
  #endif
}
`;
const GOLD = 0, GREEN = 1, PALE = 2, TINT = 3;

// ---------------------------------------------------------------- light cards
const K_GLOW = 0, K_SHAFT = 1, K_STREAK = 2, K_COLUMN = 3, K_FLECK = 4, K_FLARE = 5;

const CARD_VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; attribute vec4 iE;
uniform float uPx;
varying vec4 vQ; varying vec4 vC; varying vec4 vD; varying vec4 vE; varying float vT;
void main() {
  // iA: origin, half width   iB: axis, length   iC: tint, energy   iD: kind, ramp, seed, p0   iE: p1, p2, cover, lift toward camera
  float kind = iD.x; vec2 q = position.xy; vec3 c = iA.xyz; float w = iA.w, L = iB.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toC = cameraPosition - c; float dist = length(toC); toC /= max(dist, 1e-4);
  c += toC * min(iE.w, dist * 0.5);
  float k = 1.0, minW = uPx * dist * 1.2;
  if (w < minW) { k = w / minW; w = minW; }
  vec3 wp; vec2 uv = q; vT = 1.0;
  if (kind < 0.5 || kind > 4.5) { // camera facing
    float cs = cos(iB.x), sn = sin(iB.x); vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
    wp = c + (right * r.x + up * r.y * iB.w) * w;
  } else {
    vec3 ax = iB.xyz; float u = q.y * 0.5 + 0.5;
    vec3 mid = c + ax * L * 0.5, tm = normalize(cameraPosition - mid);
    vec3 sd = cross(ax, tm); float l = length(sd); sd = l > 1e-3 ? sd / l : right;
    // Tapering happens per pixel: a trapezoid would bend straight rays.
    if (kind < 1.5) { vT = clamp(iD.w / w, 0.02, 1.0); k *= smoothstep(0.08, 0.45, l); }
    else if (kind > 3.5) { c -= ax * L * 0.5; }
    wp = c + ax * L * u + sd * q.x * w; uv.y = u;
  }
  vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv;
  vQ = vec4(uv, -mv.z, k * smoothstep(0.1, 0.6, -mv.z)); vC = iC; vD = iD; vE = iE;
}`;

const CARD_FS = /* glsl */`
uniform sampler2D uNoise; uniform float uTime;
varying vec4 vQ; varying vec4 vC; varying vec4 vD; varying vec4 vE; varying float vT;
${GRAB_GLSL}
${HASH_GLSL}
${LIGHT}
void main() {
  float kind = vD.x, seed = vD.z, E = vC.a * vQ.w, e = 0.0, cover = 0.0, soft = 0.25;
  vec2 q = vQ.xy; vec3 col;
  if (kind < 0.5) { // glow: tight heart in a soft skirt
    float r = length(q), f = max(1.0 - r, 0.0);
    e = (exp(-r * r * 14.0) * vD.w + f * f * f * 0.5) * E;
    cover = clamp(e * vE.z, 0.0, 0.9); soft = vE.x;
  } else if (kind < 1.5) { // shaft: a fan of fine straight rays leaving a fissure
    float u = q.y, x = q.x / mix(vT, 1.0, u), ax = abs(x);
    if (ax > 1.0) discard;
    float edge = 1.0 - smoothstep(0.1, 1.0, ax);
    float rays = 0.0, len_ = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i), lane = x * (3.5 + fi * 6.0) + seed * 17.0 + fi * 31.0 + sin(uTime * (0.7 + fi * 0.4) + seed) * 0.4;
      float id = floor(lane), f = fract(lane); f = f * f * (3.0 - 2.0 * f);
      float v = mix(fxHash(id), fxHash(id + 1.0), f);
      rays += v * v * v * (1.9 - fi * 0.45);
      if (i == 0) len_ = v;
    }
    float fall = exp(-u * vE.x * (1.5 - len_)) * (1.0 - smoothstep(0.5, 1.0, u)) * smoothstep(0.0, 0.06 + max(vE.w - 0.1, 0.0) * 1.2, u);
    float root = exp(-u * 12.0) * exp(-x * x * 6.0) * (vE.w > 0.16 ? 0.3 : 1.0);
    e = (edge * (0.08 + rays) * fall + root * 2.2) * E;
    soft = vE.y;
  } else if (kind < 2.5) { // streak: hot head, long tapering tail
    float u = q.y, x = clamp(q.x / mix(1.0, 0.35, u), -1.0, 1.0);
    float across = exp(-x * x * 4.0) * (1.0 - x * x), core = exp(-x * x * 18.0);
    float along = pow(max(1.0 - u, 0.0), 1.5) * smoothstep(0.0, 0.12 + vD.w, u);
    float n = 0.55 + 0.9 * texture2D(uNoise, vec2(x * 0.6 + seed, u * 0.12 + seed)).g;
    e = (across * 0.75 + core * vE.x * (1.0 - u)) * along * n * E;
    cover = clamp(across * along * vE.z * min(E, 1.0), 0.0, 0.9); soft = 0.1;
  } else if (kind < 3.5) { // column of streaking light
    float x = q.x, u = q.y, ax = abs(x), t = vE.x;
    float hy = (u - vD.w) * (u > vD.w ? 2.3 : 3.4), heart = exp(-hy * hy);
    float wob = (texture2D(uNoise, vec2(u * 0.35 + seed, t * 0.25)).r - 0.5) * 0.15;
    float xw = x + wob;
    // the body of the column swells around the heart and thins toward its ends
    float spread = 4.4 + 8.0 * (1.0 - heart);
    float body = exp(-xw * xw * spread) * (1.0 - smoothstep(0.65, 1.0, ax));
    float ends = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.72, 1.0, u));
    float fine = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i), lane = xw * (5.0 + fi * 7.0) + seed * 10.0 + fi * 3.7, id = floor(lane), f = fract(lane) - 0.5;
      vec3 h = fxHash32(vec2(id, seed * 7.0 + fi));
      f -= (h.y - 0.5) * 0.4;
      float run = fract(u * (0.6 + h.y * 1.1) - t * (1.0 + 2.6 * h.z) * (h.x > 0.3 ? 1.0 : -1.0) + h.x * 7.0);
      float seg = smoothstep(0.0, 0.55, run) * (1.0 - smoothstep(0.75, 1.0, run));
      fine += exp(-f * f * (14.0 + 30.0 * h.x)) * seg * step(0.5, h.z) * (0.3 + 1.2 * h.x * h.x) * (1.0 - fi * 0.2);
    }
    float broad = texture2D(uNoise, vec2(xw * 0.5 + seed, u * 0.12 - t * 0.6)).r;
    float broad2 = texture2D(uNoise, vec2(xw * 1.1 - seed, u * 0.25 + t * 0.9)).g;
    float tex = 0.25 + 3.2 * broad * broad2 * broad2;
    float core = exp(-xw * xw * 22.0) * heart * heart;
    float v = body * tex * (0.15 + 1.1 * heart) + core * 1.2 + fine * (0.15 + body * 1.8) * (1.0 - ax) * (0.4 + 0.9 * heart);
    e = v * ends * E;
    // faint spectral fringes wander through the column
    vec3 c0 = exRamp(vD.y, vC.rgb, e);
    float sp = texture2D(uNoise, vec2(x * 0.3 + seed * 3.0, u * 0.15 + t * 0.2)).r;
    vec3 fringe = mix(vec3(0.4, 0.45, 1.0), vec3(1.0, 0.3, 0.5), smoothstep(0.42, 0.58, sp));
    col = mix(c0, fringe * e, vE.y * smoothstep(0.1, 0.5, ax));
    gl_FragColor = exOut(col * fxSoft(vQ.z, 0.3), 0.0); return;
  } else if (kind < 4.5) { // fleck: a small hard splinter
    float y = q.y * 2.0 - 1.0, wd = (1.0 - abs(y)) * (0.6 + 0.4 * sin(seed * 40.0 + y * 3.0));
    float m = 1.0 - smoothstep(wd * 0.6, wd + 0.05, abs(q.x + y * 0.3 * sin(seed * 9.0)));
    m *= clamp(vQ.w * 1.5, 0.0, 1.0) * vE.x;
    if (m < 0.01) discard;
    gl_FragColor = exOut(exRamp(vD.y, vC.rgb, vC.a) * m, m * vE.z); return;
  } else { // anamorphic flare
    float f = max(1.0 - abs(q.x), 0.0);
    e = exp(-q.y * q.y * 24.0) * f * f * f * f * E + exp(-q.y * q.y * 5.0) * f * f * f * f * 0.2 * E;
    soft = 0.0;
  }
  if (soft > 0.0) { float s = fxSoft(vQ.z, soft); e *= s; cover *= s; }
  if (e < 0.002 && cover < 0.004) discard;
  gl_FragColor = exOut(exRamp(vD.y, vC.rgb, e), cover);
}`;

// ---------------------------------------------------------------- shards
// Each shard is a card carrying the outline of a tumbling fragment, so its burning face, the
// green fringe bleeding past its edge and the smear of its flight are shaded together.
const SHARD_VS = /* glsl */`
attribute vec4 iP; attribute vec4 iV; attribute vec4 iS; attribute vec4 iH;
uniform float uPx;
varying vec4 vQ; varying vec4 vS; varying vec4 vH; varying vec2 vM;
void main() {
  // iP: centre, radius   iV: smear vector (world), rotation   iS: seed, squash, aspect, dark   iH: heat, ramp, fade, fringe
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 c = iP.xyz; float r = iP.w;
  float z = max(-(viewMatrix * vec4(c, 1.0)).z, 0.05);
  float minR = uPx * z * 1.5, k = 1.0; if (r < minR) { k = r / minR; r = minR; }
  vec2 sm = vec2(dot(iV.xyz, right), dot(iV.xyz, up)) / r; // smear in shard radii
  float sl = length(sm); if (sl > 5.0) { sm *= 5.0 / sl; sl = 5.0; }
  vec2 ax = sl > 1e-3 ? sm / sl : vec2(1.0, 0.0), sd = vec2(-ax.y, ax.x);
  float pad = 1.3 + 0.8 * iH.w;
  float along = position.x < 0.0 ? -pad : pad + sl;
  vec2 q = ax * along + sd * position.y * pad;
  vec4 mv = viewMatrix * vec4(c + (right * q.x + up * q.y) * r, 1.0);
  gl_Position = projectionMatrix * mv;
  vQ = vec4(q, iV.w, k * smoothstep(0.35, 1.1, -mv.z)); vS = iS; vH = iH; vM = sm;
}`;
const SHARD_FS = /* glsl */`
uniform sampler2D uNoise; uniform vec3 uTint;
varying vec4 vQ; varying vec4 vS; varying vec4 vH; varying vec2 vM;
${HASH_GLSL}
${LIGHT}
// Signed distance to an irregular fragment, in shard radii. facet identifies the nearest edge.
float frag(vec2 p, float seed, out float facet) {
  float d = -10.0; facet = 0.0;
  vec2 h0 = fxHash22(vec2(seed * 31.0, 4.1));
  for (int i = 0; i < 6; i++) {
    float fi = float(i); vec2 h = fxHash22(vec2(fi * 1.7 + 0.3, seed * 83.0));
    float a = (fi + (h.x - 0.5) * 1.0) * 1.0472;
    float e = dot(p, vec2(cos(a), sin(a))) - (0.6 + 0.38 * h.y);
    if (e > d) { d = e; facet = h.y; }
  }
  // a long diagonal cut gives many fragments a splintered point
  vec2 nc = vec2(cos(h0.x * 6.283), sin(h0.x * 6.283));
  d = max(d, dot(p, nc) - (0.45 + 0.5 * h0.y));
  return max(d, length(p) - 1.05);
}
void main() {
  vec2 q = vQ.xy; float seed = vS.x, heat = vH.x, fade = vH.z, fw = vH.w;
  // nearest point on the path swept during the exposure
  float sl2 = max(dot(vM, vM), 1e-5), s = clamp(dot(q, vM) / sl2, 0.0, 1.0);
  vec2 p = q - vM * s;
  float cs = cos(vQ.z), sn = sin(vQ.z);
  vec2 r = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  vec2 sc = vec2(vS.z, vS.y); vec2 l = r / sc; float m = min(sc.x, sc.y);
  float f2; float d0 = frag(l, seed, f2);
  float nz = texture2D(uNoise, l * 0.35 + seed * 13.0).r, nz2 = texture2D(uNoise, l * 0.7 + seed * 5.0).g;
  float cell = texture2D(uNoise, l * 0.22 + seed * 21.0).b;
  float erode = (nz - 0.52) * 0.26 + (nz2 - 0.44) * 0.14 + (1.0 - fade) * 0.9;
  float d = (d0 + erode) * m;
  // the slab has thickness: a second outline shifted sideways
  vec2 th = vec2(cos(seed * 50.0), sin(seed * 50.0)) * (0.1 + 0.3 * (1.0 - vS.y));
  float db = (frag(l - th, seed, f2) + erode) * m;
  float dAll = min(d, db);
  float aa = max(fwidth(d), 0.012) + 0.015 + s * 0.4;
  float tail = (1.0 - s) * (1.0 - s);
  float smear = mix(1.0, tail * 0.5, smoothstep(0.0, 0.2, s));
  float inside = 1.0 - smoothstep(-aa, aa, dAll), face = 1.0 - smoothstep(-aa, aa, d);
  float depth = clamp(-(d0 + erode) * 2.4, 0.0, 1.0);
  // a ragged crease splits the burning face from the shadowed one
  vec2 cn = vec2(cos(seed * 40.0), sin(seed * 40.0));
  float side = dot(l, cn);
  float crease = side + (nz - 0.5) * 1.2 + (nz2 - 0.45) * 0.6 + 0.95 - vS.w * 1.5;
  float lit = smoothstep(-0.1, 0.15, crease);
  // saturated green at the edge, running quickly to a ragged white-hot heart
  float inner = mix(depth, clamp(1.1 - length(l - cn * 0.15) * 1.3, 0.0, 1.0), 0.45);
  float core = smoothstep(0.25, 0.68, inner + (nz - 0.52) * 0.8 + (nz2 - 0.44) * 0.5 + (cell - 0.6) * 0.2) * smoothstep(0.0, 0.3, depth);
  float eLit = 1.2 + 3.4 * core + 0.5 * (nz2 - 0.45);
  // the shadowed facet is a dim slab that catches a little light from its burning neighbour
  float eDim = 0.03 + 0.06 * nz2 + 0.6 * exp(min(crease, 0.0) * 6.0);
  float eFace = mix(eDim, eLit, lit);
  float eSide = mix(0.1, 1.2, smoothstep(0.3, 0.7, f2 * 0.6 + lit * 0.5));
  float e = mix(eSide, eFace, face) * heat;
  e = mix(e, min(e, 1.3), smoothstep(0.0, 0.35, s));
  float body = inside * smear;
  // the fringe bleeds out of the burning side
  float burn = mix(0.2, 1.0, smoothstep(-0.6, 0.2, crease));
  float out_ = max(dAll, 0.0), reach = fw * (0.5 + 0.7 * burn) * (0.7 + 0.6 * nz);
  float fr = exp(-out_ * 7.0 / max(reach, 0.12)) * (1.0 - smoothstep(0.4, 0.85, out_ / max(fw, 0.15))) * burn;
  float glow = fr * 1.4 * min(heat, 1.3) * tail * (1.0 - inside * smear);
  float a = vQ.w * smoothstep(0.0, 0.3, fade);
  vec3 c = exRamp(vH.y, uTint, e) * body + exRamp(vH.y, uTint, glow);
  c += vec3(0.03, 0.04, 0.05) * (0.5 + cell) * (1.0 - lit) * body;
  float cover = clamp(body * 0.97 + fr * 0.55 * tail * (1.0 - inside * smear), 0.0, 1.0);
  if ((cover + glow) * a < 0.004) discard;
  gl_FragColor = exOut(c * a, cover * a);
}`;

// ---------------------------------------------------------------- the room falls dark
const VEIL_VS = /* glsl */`
uniform mat4 uInvVP; uniform vec3 uCam; uniform vec3 uFwd; uniform vec4 uSrc; uniform float uExposure;
varying vec3 vRay; varying vec2 vUv; varying float vAmb;
${GRAB_GLSL.replace('gl_FragCoord.xy', 'vec2(0.0)')}
${SCENE_EXP_GLSL}
${COMBINE_GLSL}
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec4 w = uInvVP * vec4(position.xy, 0.5, 1.0); vec3 d = w.xyz / w.w - uCam;
  vRay = d / max(dot(d, uFwd), 1e-4);
  // how bright the frame is, so a dim room is left alone and a bright one is pulled down
  float s = 0.0;
  if (uGrab.z > 0.5) {
    float E = fxSceneExp();
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.4; vec2 o = vec2(cos(a), sin(a)) * (0.18 + 0.022 * float(i));
      vec3 c = fxDec(textureLod(uSceneColor, vec2(0.5) + o, 0.0).rgb) * E;
      s += log2(clamp(dot(c, vec3(0.3, 0.6, 0.1)), 0.002, 2.0));
    }
    vAmb = exp2(s / 12.0);
  } else vAmb = -1.0;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const VEIL_FS = /* glsl */`
uniform vec3 uCam; uniform vec4 uSrc; uniform vec4 uV; uniform vec4 uL; uniform vec4 uCol; uniform vec4 uScr; uniform vec4 uBody; uniform vec3 uTint;
uniform sampler2D uNoise; uniform float uTime;
varying vec3 vRay; varying vec2 vUv; varying float vAmb;
${GRAB_GLSL}
${COMBINE_GLSL}
${LIGHT}
void main() {
  // uSrc: centre, half height of the source   uV: dim, reach, held exposure, target level
  // uL: light energy, ramp, ray energy, ray reach   uCol: second light colour, energy   uScr: source on screen, aspect, metres per screen unit
  // uBody: dimming kept off the body, rays kept off it, light kept off it, dimming kept off nearby surfaces
  vec2 sc = (vUv - uScr.xy) * vec2(uScr.z, 1.0) * uScr.w; // metres from the source in the image plane
  float dim = uV.x;
  if (vAmb > 0.0) dim *= clamp((1.0 - uV.w / vAmb) / 0.85, 0.3, 1.0); else dim *= 0.8;
  float keep = 1.0, near = 0.0, onBody = 0.0, front = 0.0, z = 1e4;
  vec2 flat2 = vec2(sc.x, max(abs(sc.y) - uSrc.w, 0.0));
  float r2 = length(flat2);
  if (uGrab.w > 0.5) {
    z = fxSceneDepth(vUv);
    vec3 P = uCam + vRay * z, d = P - uSrc.xyz;
    vec3 dc = vec3(d.x, d.y - clamp(d.y, -uSrc.w, uSrc.w), d.z);
    float r = length(dc);
    near = exp(-r * r / (uV.y * uV.y));
    onBody = (1.0 - smoothstep(0.35, 0.7, length(vec2(d.x, d.z)))) * (1.0 - smoothstep(0.9, 1.4, abs(d.y + 0.3)));
    float zs = length(uSrc.xyz - uCam);
    front = smoothstep(0.6, 1.6, zs - length(P - uCam));
  } else near = exp(-r2 * r2 / (uV.y * uV.y));
  float hold = uV.z > 0.0 ? clamp(uV.z / fxSceneExp(), 0.45, 1.0) : 1.0;
  keep = (1.0 - dim * (1.0 - near * uBody.w)) * mix(1.0, hold, uV.x);
  keep = mix(keep, max(keep, 1.0 - dim * 0.5), onBody * uBody.x);
  // rays fanning out behind and around the source
  vec3 add = vec3(0.0);
  if (uL.z > 0.001 && uScr.w > 0.0) {
    float r = length(sc); vec2 dir = sc / max(r, 1e-4);
    float a = texture2D(uNoise, dir * 0.3 + vec2(uTime * 0.012, 0.2)).r, b = texture2D(uNoise, dir * 1.6 + vec2(0.6, uTime * 0.02)).g, c3 = texture2D(uNoise, dir * 4.0 + 0.1).r;
    float rays = smoothstep(0.38, 0.72, a) * (0.1 + 1.8 * smoothstep(0.38, 0.68, b)) * (0.3 + 1.4 * smoothstep(0.35, 0.7, c3));
    float fall = exp(-r / (uL.w * (0.6 + 0.8 * b))) * smoothstep(0.0, 0.12, r);
    add += exRamp(uL.y, uTint, rays * fall * uL.z * (1.0 - front * 0.8) * (1.0 - onBody * uBody.y));
  }
  if (uGrab.z > 0.5) {
    float E = fxSceneExp();
    vec3 bg = fxDec(texture2D(uSceneColor, vUv).rgb) * E;
    float l = dot(bg, vec3(0.3, 0.6, 0.1));
    // surfaces close to the source take its colour; the texture of the wall survives
    float alb = clamp(l / max(vAmb, 0.01), 0.25, 2.5) * 0.12;
    vec3 lit = exRamp(uL.y, uTint, 1.0) * uL.x * alb * near * near + uCol.rgb * uCol.a * alb * near;
    lit *= 1.0 - onBody * uBody.z;
    add += lit;
  }
  // Blending over the frame leaves whatever was drawn since the copy in place.
  if (uGrabOff.z > 0.5) keep = pow(max(keep, 0.0), 0.4545);
  gl_FragColor = vec4(fxAdd(add * exGain()), 1.0 - clamp(keep, 0.0, 1.0));
}`;

// ---------------------------------------------------------------- skin
const SKIN = /* glsl */`
uniform vec4 uK; uniform vec4 uK2; uniform vec3 uTint; uniform sampler2D uNoise; uniform float uTime;
${LIGHT}
vec4 crackShade(float d, float t, float w, vec2 rel, vec2 at, vec3 N, vec3 V) {
  // uK: growth 0..1, energy, width, darkening   uK2: inner heat, rim, ramp
  float open = smoothstep(t - 0.02, t + 0.1, uK.x * 1.12);
  vec4 nz = texture2D(uNoise, at * 5.3); float n = nz.g, n2 = texture2D(uNoise, at * 1.1 + 0.4).r;
  float dd = max(d + (n - 0.5) * 0.0012, 0.0);
  float px = min(fwidth(d), 0.012);
  float head = smoothstep(0.16, 0.26, rel.y);
  vec2 hr = (rel + vec2(0.0, 0.04)) * vec2(1.9, 0.9);
  float heart = exp(-dot(hr, hr) * 12.0) * uK2.x;
  // thin fissures that gape wider near the heart
  float wd = max(0.002 * w * uK.z * (0.55 + 1.0 * smoothstep(0.35, 0.68, n2)) * (1.0 + 1.4 * heart) - 0.0018, max(px * 0.9, 0.0008));
  float core = (1.0 - smoothstep(wd * 0.5, wd * 1.1 + px, dd)) * open;
  float lim = 1.0 - smoothstep(0.035, 0.068, d);
  float halo = exp(-dd / (0.002 + 0.003 * uK.z)) * open * lim, wide = exp(-dd / 0.02) * open * lim;
  float flick = 0.75 + 0.5 * texture2D(uNoise, vec2(at.y * 0.8 + uTime * 0.6, at.x * 0.8)).r;
  float fr = 1.0 - abs(dot(N, V));
  float rim = pow(fr, 5.0) * uK2.y * exp(-dot(rel, rel) * 4.0);
  // the chest itself blazes through, torn along the fissures
  float tear = heart * 1.0 + wide * 1.1 * min(uK2.x, 1.0) + (n2 - 0.5) * 0.8 + (n - 0.45) * 0.6;
  float blaze = smoothstep(0.8, 1.6, tear) * smoothstep(0.15, 0.6, heart);
  float e = (core * 7.0 + halo * 1.1 * (0.4 + w * 0.6) + wide * 0.05) * uK.y * flick + heart * (0.05 + 1.6 * wide) * (0.5 + n2) + blaze * 4.0 * flick + rim;
  float cover = clamp(max(uK.w * (1.0 - 0.6 * head), max(core, blaze) * 0.8), 0.0, 1.0);
  return exOut(exRamp(uK2.z, uTint, e), cover);
}`;

// ---------------------------------------------------------------- renderer
export class Eruption {
  constructor(ctx) {
    this.ctx = ctx; this.live = []; this.skins = new Map(); this.e0 = 0; this.idle = 0;
    const cap = Math.round(clamp(ctx.qp, 0.4, 1.4) * 1400);
    const cm = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: CARD_VS, fragmentShader: CARD_FS, uniforms: { ...shared(ctx), uPx: ctx.uPx } });
    this.cards = new QuadBatch(cap, { iA: 4, iB: 4, iC: 4, iD: 4, iE: 4 }, cm, 29);
    this.cards.mesh.name = 'fx:eruption'; useGrab(ctx, this.cards.mesh, false, true); ctx.group.add(this.cards.mesh);
    this.tint = { value: new THREE.Vector3(1, 1, 1) };
    const sm = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: SHARD_VS, fragmentShader: SHARD_FS, uniforms: { uExposure: ctx.light.uniforms.uExposure, uNoise: { value: ctx.tex.noise }, uTint: this.tint, uPx: ctx.uPx } });
    ctx.exposure.bind(sm);
    this.shards = new QuadBatch(Math.round(clamp(ctx.qd, 0.4, 1.4) * 400), { iP: 4, iV: 4, iS: 4, iH: 4 }, sm, 29.5);
    this.shards.mesh.name = 'fx:eruption-shards'; ctx.group.add(this.shards.mesh);
    const v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() });
    this.U = { ...shared(ctx), uInvVP: { value: new THREE.Matrix4() }, uCam: v3(), uFwd: v3(), uSrc: v4(), uV: v4(), uL: v4(), uCol: v4(), uScr: v4(), uBody: v4(), uTint: this.tint };
    const vm = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, uniforms: this.U, vertexShader: VEIL_VS, fragmentShader: VEIL_FS });
    ctx.exposure.bind(vm);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.veil = fxFlags(new THREE.Mesh(g, vm)); this.veil.frustumCulled = false; this.veil.renderOrder = 8; this.veil.visible = false; this.veil.name = 'fx:veil';
    this.veil.onBeforeRender = (r, s, cam) => {
      const main = ctx.grab.isMain(cam) && !s?.overrideMaterial; vm.colorWrite = main; if (!main) return;
      ctx.grab.grab(r, cam, true, true); this.place(cam); vm.uniformsNeedUpdate = true;
    };
    ctx.group.add(this.veil);
    this.want = null; this._p = new THREE.Vector3();
  }
  place(cam) {
    const U = this.U, w = this.want; if (!w) return;
    U.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    const m = cam.matrixWorld.elements; U.uCam.value.set(m[12], m[13], m[14]); U.uFwd.value.set(-m[8], -m[9], -m[10]);
    const p = this._p.set(w.p[0], w.p[1], w.p[2]).applyMatrix4(cam.matrixWorldInverse), z = -p.z, pm = cam.projectionMatrix.elements;
    if (z > 0.1) { p.applyMatrix4(cam.projectionMatrix); U.uScr.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, pm[5] / pm[0], (2 * z) / pm[5]); }
    else U.uScr.value.set(0.5, 0.5, pm[5] / pm[0], 0);
  }
  begin() { this.cards.n = 0; this.shards.n = 0; this.want = null; this.watch?.(); }
  // Ask for the room to darken around a source this frame. The strongest request wins.
  shade(o) { if (!this.want || o.w > this.want.w) this.want = o; }
  card(kind, ramp, x, y, z, w, ax, ay, az, L, e, seed = 0, p0 = 0, p1 = 0, p2 = 0, cover = 0, lift = 0, c = WHITE) {
    const B = this.cards; if (B.n >= B.max || (e <= 0.002 && cover <= 0.01)) return; const o = B.n++ * 4, A = B.a;
    let a = A.iA; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = w;
    a = A.iB; a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = L;
    a = A.iC; a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = e;
    a = A.iD; a[o] = kind; a[o + 1] = ramp; a[o + 2] = seed; a[o + 3] = p0;
    a = A.iE; a[o] = p1; a[o + 1] = p2; a[o + 2] = cover; a[o + 3] = lift;
  }
  glow(ramp, p, r, e, o = {}) { this.card(K_GLOW, ramp, p[0], p[1], p[2], r, o.rot || 0, 0, 0, o.aspect || 1, e, 0, o.core ?? 1, o.soft ?? 0.2, 0, o.cover || 0, o.lift || 0, o.c); }
  draw() {
    this.cards.flush(); this.shards.flush();
    const w = this.want, U = this.U, on = !!w && (w.dim > 0.003 || w.rays > 0.003 || w.light > 0.003);
    this.veil.visible = on;
    if (!on) { if (++this.idle > 20) this.e0 = 0; return; }
    this.idle = 0;
    const ex = this.ctx.exposure?.ok && this.ctx.exposure.uniforms.uExpOn.value ? this.ctx.R.fxLight?.sceneExposure || 0 : 0;
    if (!this.e0) this.e0 = ex;
    U.uSrc.value.set(w.p[0], w.p[1], w.p[2], w.half || 0.3);
    U.uV.value.set(w.dim, w.reach || 1.5, this.e0, TUNE.burstRoomLevel);
    U.uL.value.set(w.light || 0, w.ramp || 0, w.rays || 0, w.rayReach || 0.6);
    const c2 = w.c2 || WHITE; U.uCol.value.set(c2[0], c2[1], c2[2], w.light2 || 0);
    U.uBody.value.set(w.body || 0, w.bodyRays || 0, w.bodyLight || 0, w.keep ?? 0.7);
  }
  clear() { this.cards.n = 0; this.shards.n = 0; this.want = null; this.live.length = 0; this.e0 = 0; this.draw(); }
  trim() { dropCrackFields(); }
  // One skin per body, shared by overlapping pulses.
  skin(B) {
    const f = B.figure; if (!f) return null;
    let s = this.skins.get(f);
    if (!s) {
      const U = { uK: { value: new THREE.Vector4() }, uK2: { value: new THREE.Vector4() }, uTint: this.tint, uNoise: { value: this.ctx.tex.noise }, uTime: this.ctx.uTime, uExposure: this.ctx.light.uniforms.uExposure };
      let skin = null; try { skin = bodySkin(this.ctx, f, SKIN, U); } catch (e) { skin = null; }
      if (!skin) return null;
      s = { skin, users: 0, best: -1, frame: -1 }; this.skins.set(f, s);
    }
    s.users++;
    return {
      skin: s.skin,
      set: (w, grow, e, width, dark, heat, rim, ramp) => {
        if (s.frame === this.ctx.frame && w < s.best) return; s.frame = this.ctx.frame; s.best = w;
        s.skin.sync(); s.skin.U.uK.value.set(grow, e, width, dark); s.skin.U.uK2.value.set(heat, rim, ramp, 0);
      },
      release: () => { if (--s.users <= 0) { s.skin.dispose(); this.skins.delete(f); } },
    };
  }
}
const WHITE = [1, 1, 1];

// Free space around a point in 16 horizontal directions, plus floor and ceiling.
function survey(ctx, p, max = 12) {
  const free = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, h = ctx.col.ray(p, [Math.cos(a), 0, Math.sin(a)], max); free.push(h ? h.t : max); }
  const up = ctx.col.ray(p, UP, 8), fl = ctx.floorAt(p[0], p[1], p[2]);
  const at = (x, z) => { const a = ((Math.atan2(z, x) / 6.2832) * 16 + 16) % 16, i = Math.floor(a) % 16, f = a - Math.floor(a); return Math.min(free[i], free[(i + 1) % 16]) * 0.5 + (free[i] * (1 - f) + free[(i + 1) % 16] * f) * 0.5; };
  return { free, at, floor: isFinite(fl) && p[1] - fl < 6 ? fl : p[1] - 1.3, ceil: up ? p[1] + up.t : p[1] + 4, roofed: !!up };
}

export function eruption(ctx, K, E) {
  const R = ctx.rng, X = ctx.eruption = new Eruption(ctx);
  const body = e => new BodyRef(ctx, e);
  const comfort = () => clamp(ctx.R.settings?.flash ?? 1);
  const screenOn = e => e.o.screen !== false && ctx.on('screen');
  // How much the room may darken for an effect at p.
  const dimFor = (e, p) => {
    if (!screenOn(e) || ctx.light.look === 'construct') return 0;
    const near = 1 - smooth(12, 30, ctx.camDist(p));
    return TUNE.burstDim * near * (ctx.light.managed && !ctx.light.interior ? 0.6 : 1) * (0.6 + 0.4 * comfort());
  };
  // While a body is being torn apart, its own `cracks` and `glow` are drawn here as golden
  // fissures, so the two never stack. They are handed back when the fissures close.
  const held = new Map(), refused = new WeakSet();
  // The figure's own cracks and glow give way, and so does its rippling, which would tear through the fissures.
  const SLOT = { morph: 2, glow: 3, cracks: 11 };
  // Writing the shader slot directly avoids re-keying materials every frame.
  const hush = (h, name) => {
    const f = h.f, i = SLOT[name], want = clamp(+h.a.fx?.[name] || 0), v = 0, u = f.fxU?.uFx?.value?.[i >> 2];
    if (!want && !h.muted[name]) return;
    try {
      if (u?.getComponent && f.fx) {
        const cur = f.fx[name] || 0, now = u.getComponent(i & 3);
        if (h.muted[name] === 1 || (cur > 0 && Math.abs(now - cur) < 1e-4)) { u.setComponent(i & 3, v); h.muted[name] = 1; return; }
        if (cur === 0) return;
      }
      if (f.fx?.[name] !== v) { f.setEffect(name, v); h.muted[name] = 2; }
    } catch (err) { /* optional */ }
  };
  const unhush = h => { for (const name in h.muted) try { h.f.setEffect(name, clamp(+h.a.fx?.[name] || 0)); } catch (err) { /* optional */ } };
  const adopt = (a, fig) => {
    if (!a?.fx || held.has(a) || refused.has(a) || !TUNE.burstTakesCracks) return held.get(a) || null;
    const B = body({ actor: a, figure: fig, pos: a.chest || a.pos, feet: a.pos, o: {} }), f = B.figure;
    if (!f?.setEffect) return null;
    const S = X.skin(B); if (!S) { refused.add(a); return null; }
    const h = { a, B, f, S, v: 0, idle: 0, muted: {}, grow: 0, e: 0, dark: 0, dim: 0 };
    held.set(a, h);
    const dim = dimFor({ o: {} }, B.chest());
    h.task = ctx.task(1e9, dt => {
      const want = clamp(+a.fx?.cracks || 0);
      if (a.removed || a.visible === false || !f.root.parent) return true;
      const now = ctx.figureOf(a); if (now && now !== f) return true;
      h.idle = want > 0 ? 0 : h.idle + dt; if (h.idle > 1.5) return true;
      h.v += (want - h.v) * (1 - Math.exp(-dt * 10));
      hush(h, 'cracks'); hush(h, 'glow'); hush(h, 'morph');
      const v = h.v, I = K.flashK(), on = smooth(0, 0.12, v), ctr = B.chest(), close = clamp(ctx.camDist(ctr) / 3, 0.45, 1);
      h.grow = 0.12 + 0.6 * v; h.e = (0.5 + 0.5 * v) * on * I * (0.7 + 0.3 * close); h.dark = (0.3 + 0.3 * v) * on; h.dim = dim * (0.3 + 0.5 * v) * on;
      h.width = 0.75 + 0.35 * v; h.heat = 0.5 * v * v * I * close; h.rim = 0.4 * v * I;
      S.set(0, h.grow, h.e, h.width, h.dark, h.heat, h.rim, GOLD);
      if (on > 0.01) X.shade({ w: v * 0.5, p: ctr, half: 0.45, dim: h.dim, reach: 1.1, keep: 0.5, light: 0.8 * v * I, ramp: GOLD, rays: 0.15 * v * I * close, rayReach: 0.4, body: 1, bodyRays: 0.7, bodyLight: 0.8 });
    }, () => { held.delete(a); S.release(); if (f.root.parent && !a.removed) unhush(h); });
    return h;
  };
  X.watch = () => {
    const g = ctx.game(); if (!g?.actors || !TUNE.burstTakesCracks) return;
    for (const a of g.actors.values()) if (a.fx?.cracks > 0 && a.visible !== false && !held.has(a) && !refused.has(a) && ctx.camDist(a.pos) < 30 && !ctx.burstAt(a.chest || a.pos)) adopt(a);
  };
  const tintOf = e => { if (!e.color) return null; const m = Math.max(...e.color, 1e-3), c = e.color.map(v => v / m); X.tint.value.set(c[0], c[1], c[2]); return c; };

  // ------------------------------------------------------------ light tearing out
  E.light_burst = e => {
    const k = e.scale, B = e.actor || e.figure ? body(e) : null, tint = tintOf(e), ramp = tint ? TINT : GOLD, c = tint || WHITE;
    // Repeated small calls (a body cracking under strain) are short pulses; one big call is the full eruption.
    // A burst called together with shatter_body is the release itself, so it peaks at once.
    const release = e.o.kind === 'release' || (!e.o.kind && !e.o.dur && ctx.seen('shatter_body', e.pos, 2));
    const small = !release && (e.o.kind === 'pulse' || (e.o.kind !== 'full' && !e.o.dur && k < 0.9));
    const ctr0 = B ? B.chest() : [...e.pos];
    const burst = X.live.find(l => l.kind === 'shatter' && dist(l.p, ctr0) < 2.5);
    if (release && burst) { burst.boost = Math.min(1.5, 0.6 + k * 0.4); return; }
    if (small && burst) return;
    if (small) { const olds = X.live.filter(l => l.kind === 'pulse'); if (olds.length > 2) olds[0].task.stop(); }
    const dur = e.o.dur || (release ? 1.1 : small ? 0.7 : TUNE.lightBurstSec), I = K.flashK();
    const sz = small ? 0.55 + k * 0.7 : 0.6 + Math.min(k, 3) * 0.4;
    const S = B && !release ? X.skin(B) : null;
    let H = null;
    if (S && B.actor) {
      if (e.o.drive === false) { refused.add(B.actor); held.get(B.actor)?.task.stop(); }
      else if (B.actor.fx?.cracks > 0) H = adopt(B.actor, B.figure);
    }
    // Pulses come several times a second, so they barely move the room's brightness.
    const dim = dimFor(e, ctr0) * (small ? (0.2 + 0.3 * clamp(k)) * comfort() : 1);
    const prior = B?.actor?.fx?.cracks || 0;
    const drive = B && !small && !release && e.o.drive !== false;

    // Shafts leave through fissures. They fan across the view so they read from wherever the camera is.
    const tc0 = unit(sub(ctx.camPos, ctr0), [0, 0, 1]), side0 = unit(cross(UP, tc0), [1, 0, 0]), up0 = cross(tc0, side0);
    const n = Math.max(4, Math.round((small ? 6 : release ? 16 : 22) * clamp(ctx.qp, 0.6, 1.2)));
    const anchors = S ? S.skin.anchors : [];
    // In a close-up only the head and shoulders are in frame, so some shafts start there.
    const tight = B && ctx.camDist(ctr0) < 1.8;
    const rays = [], sternum = () => mix(B.joint('upperChest'), B.joint('neck'), 0.3);
    for (let i = 0; i < n; i++) {
      let src, t0 = small || release ? 0 : 0.05 + 0.6 * ((i * 0.618) % 1), head = false;
      if (B && i === 0) { src = () => mix(B.joint('head'), B.joint('headTop'), 0.8); t0 = 0; head = true; }
      else if (B && i % 7 === 3) { const o = [R.sym(0.05), 0, R.sym(0.03)], f = R.range(0.1, 0.7); src = () => add(mix(B.joint('head'), B.joint('headTop'), f), side0, o[0]); head = true; t0 *= 0.5; }
      else if (anchors.length && i % 5 === 1) { const an = anchors[(i * 7 + R.int(7)) % anchors.length]; src = () => S.skin.at(an); if (!small) t0 = clamp(an.t * 0.7 + R() * 0.15, 0, 0.7); }
      else if (B) { const j = ['upperChest', 'chest', 'upperChest', 'spine', 'upperChest', 'upperArmL', 'upperChest', 'upperArmR'][i % 8], o = mul(R.dir(), 0.08); src = j === 'upperChest' ? () => add(sternum(), o) : () => add(B.joint(j), o); }
      else src = () => ctr0;
      const p0 = src(), out = sub(p0, ctr0);
      let ang = Math.atan2(dot(out, up0), dot(out, side0));
      if (len(out) < 0.1 || !B || i % 2) ang = i * 2.39996 + R.sym(0.3);
      else ang += R.sym(0.45);
      let d = unit(add(add(mul(side0, Math.cos(ang)), up0, Math.sin(ang) + 0.1), tc0, R.range(-0.6, 0.15)));
      const fine = i % 3 !== 0;
      let L = (fine ? R.range(0.6, 1.5) : R.range(1.1, 2.2)) * sz, w = L * (fine ? R.range(0.08, 0.16) : R.range(0.18, 0.3)), w0 = R.range(0.01, 0.04), gain = fine ? R.range(0.6, 1.2) : R.range(0.6, 1.0);
      if (head) { L *= 0.55; w *= 0.45; w0 *= 0.4; gain *= 0.8; }
      if (B && i === 0) { d = unit(add(add(mul(up0, 1), side0, (R() < 0.5 ? -1 : 1) * R.range(0.25, 0.45)), tc0, -0.25)); L = 1.0 * sz; w = 0.16 * sz; w0 = 0.008; gain = 0.9; if (tight) { w *= 0.6; w0 *= 0.5; gain *= 1.4; } }
      // two long level beams, as along outstretched arms
      if (B && !small && (i === 1 || i === 2)) { src = sternum; d = unit(add(add(mul(side0, i === 1 ? 1 : -1), up0, i === 1 ? 0.08 : -0.04), tc0, -0.2)); L = (i === 1 ? 2.4 : 2.0) * sz; w = 0.3 * sz; w0 = 0.05; gain = 0.8; t0 = i === 1 ? 0.3 : 0.4; }
      const wall = ctx.col.ray(p0, d, L); if (wall) { const l2 = Math.max(0.4, wall.t + 0.25); w *= Math.max(0.5, l2 / L); L = Math.min(L, l2); }
      rays.push({ src, d, L, w, w0, t0, gain, head, lift: head ? (i % 4 === 1 ? 0.09 : 0.03) : (i % 2 ? 0.2 : 0.04), seed: R() * 10, fall: R.range(1.8, 3.4) });
    }
    // Seen up close, shorter shafts fan out from the head and shoulders inside the frame.
    if (tight && !release) for (let i = 0; i < (small ? 3 : 9); i++) {
      const sg = i % 2 ? 1 : -1, onHead = i % 3 !== 2, ang = (onHead ? R.range(-0.1, 1.3) : R.range(0.5, 1.4)), a = sg > 0 ? ang : Math.PI - ang;
      const src = onHead ? () => add(mix(B.joint('head'), B.joint('headTop'), 0.45), side0, sg * 0.04) : () => B.joint(dot(sub(B.joint('upperArmL'), ctr0), side0) * sg > 0 ? 'upperArmL' : 'upperArmR');
      const d = unit(add(add(mul(side0, Math.cos(a)), up0, Math.sin(a)), tc0, R.range(-0.5, -0.1)));
      const L = R.range(0.3, 0.65);
      rays.push({ src, d, L, w: L * R.range(0.12, 0.25), w0: 0.006, t0: small ? 0 : R.range(0.05, 0.5), gain: R.range(1.6, 2.6), head: true, lift: -0.06, seed: R() * 10, fall: R.range(1.6, 2.8) });
    }
    const L8 = ctx.light.hold(ctr0, tint || [1, 0.5, 0.15], 0, 3.5 * sz);
    if (L8.handle && 'volumetric' in L8.handle) L8.handle.volumetric = 0;
    const rec = { kind: small ? 'pulse' : release ? 'release' : 'full', p: ctr0 };
    X.live.push(rec);
    const fixed = e.o.fixed || !B;
    rec.task = ctx.task(dur, (dt, t) => {
      const u = t / dur, ctr = fixed ? ctr0 : B.chest(); rec.p = ctr;
      // The build-up reaches full strength well before the end, since callers often cut away early.
      const grow = small ? clamp(0.25 + Math.max(k, prior) * 0.9) : release ? 1 : Math.max(0.15 + 0.85 * smooth(0, 0.7, u) ** 0.8, prior ? 0.12 + 0.6 * clamp(prior) : 0);
      const env = release ? (1 - u) ** 2 : small ? smooth(0, 0.08, u) * (1 - smooth(0.35, 1, u)) : (0.35 + 0.65 * smooth(0, 0.65, u)) * (1 - smooth(0.9, 1, u));
      const fl = 1 + (noise1(t * 9, 5) * 0.18) * comfort();
      const cd = ctx.camDist(ctr), tc = unit(sub(ctx.camPos, ctr), tc0);
      // In a close-up the same light covers far more of the frame.
      const close = clamp(cd / 3, 0.45, 1);
      if (S) {
        const en = env * I * (small ? 0.9 : 1) * (0.7 + 0.3 * close), wd = small ? 0.95 : 0.8 + 0.6 * grow, dk = small ? 0.5 * env : 0.62 * Math.min(1, env * 1.8), ht = (small ? 0.3 : 1.2 * grow * grow) * env * I * close, rm = 0.6 * env * I * close;
        // over fissures the body already holds, a burst only adds
        if (H && !H.task.done && H.width) S.set(small ? 1 + env : 3 + env, Math.max(H.grow, small ? H.grow + 0.1 * env : grow), Math.max(H.e, en) + (small ? 0.25 * env * I : 0), Math.max(H.width, wd), Math.max(H.dark, dk), Math.max(H.heat, ht), Math.max(H.rim, rm), ramp);
        else S.set(small ? 1 + env : 3 + env, grow, en, wd, dk, ht, rm, ramp);
      }
      if (drive && !S) { B.effect('cracks', 0.4 * grow); }
      for (const r of rays) {
        const g = small || release ? 1 : smooth(r.t0, r.t0 + 0.2, u); if (g <= 0.01) continue;
        const a = r.src(), f2 = 0.75 + 0.35 * noise1(t * 7 + r.seed * 3, 3) * (0.3 + 0.7 * comfort());
        const d = unit(add(r.d, [noise1(t * 1.5 + r.seed, 1), noise1(t * 1.5 + r.seed, 2), noise1(t * 1.5 + r.seed, 3)], 0.08));
        const l = r.L * (0.4 + 0.6 * easeOut(g)) * (release ? 0.6 + 0.8 * easeOut(u * 3) : 1);
        X.card(K_SHAFT, ramp, a[0], a[1], a[2], r.w * (0.6 + 0.4 * g), d[0], d[1], d[2], l, TUNE.burstShaftGain * r.gain * env * g * f2 * I * (0.3 + 0.7 * close * close) * (tight && !r.head ? 0.6 : 1), r.seed, r.w0, r.fall, r.head ? 0.06 : 0.15, 0, B ? r.lift : 0, c);
      }
      const heart = (small ? 0.5 : 1) * env * fl * I * close;
      if (!S || release) X.glow(ramp, ctr, 0.45 * sz, 2.2 * heart, { aspect: B ? 1.5 : 1, lift: B ? 0.2 : 0, c, soft: 0.15 });
      else X.glow(ramp, sternum(), 0.3 * sz, 0.9 * heart * grow * grow, { aspect: 1.5, lift: 0.22, c, core: 1.6, soft: 0.1 });
      if (!small) { const fp = S ? sternum() : ctr; X.card(K_FLARE, ramp, fp[0], fp[1], fp[2], 1.6 * sz * env, 0, 0, 0, 0.1, 0.9 * heart * grow, 0, 0, 0, 0, 0, 0.3, c); }
      L8.p = add(ctr, tc, B ? -0.45 : 0.3); L8.I = (small ? 3 : 6) * env * I * Math.min(k, 1.5);
      X.shade({ w: (small ? 0.5 : 2) + env, p: S && !fixed ? sternum() : ctr, half: B ? 0.45 : 0.1, dim: Math.max(H && !H.task.done ? H.dim : 0, dim * (small ? env : Math.min(1, env * 2.2))), reach: 1.1 * sz, keep: 0.5, light: 1.6 * env * I * (small ? 0.5 : 1), ramp, rays: (small ? 0.25 : 0.6) * env * grow * I * (0.4 + 0.6 * close * close), rayReach: 0.42 * sz * (0.5 + 0.5 * close), body: B ? 1 : 0, bodyRays: B ? 0.6 : 0, bodyLight: B ? 1 : 0 });
    }, () => {
      L8.remove(); S?.release(); const i = X.live.indexOf(rec); if (i >= 0) X.live.splice(i, 1);
      if (drive && !S) B.effect('cracks', 0);
    });
  };

  // ------------------------------------------------------------ the body bursts
  E.shatter_body = e => {
    const B = body(e), k = clamp(e.scale, 0.3, 4), dur = e.o.dur || TUNE.shatterBodySec, I = K.flashK(), tint = tintOf(e);
    const gRamp = tint ? TINT : GREEN, cRamp = tint ? TINT : PALE, c = tint || WHITE;
    // Without a body, a point well above the floor is taken as the chest.
    if (!e.actor && !e.figure && e.pos[1] - ctx.floorOr(e.pos) > 0.5) B.base = [e.pos[0], e.pos[1] - 1.25, e.pos[2]];
    const C = [...B.chest()]; ctx.mark('shatter_body', e.pos);
    let boosted = 1;
    for (const l of [...X.live]) if (dist(l.p, C) < 2.5 && l.kind !== 'shatter') { if (l.kind === 'release') boosted = 1.1; l.task.stop(); }
    for (const h of [...held.values()]) if (h.a === e.actor || dist(h.B.chest(), C) < 1) h.task.stop();
    const force = clamp((e.o.force || 6) / 6, 0.2, 4) * k;
    const room = survey(ctx, C, 10), dim = dimFor(e, C);
    const feet = B.feet(), base = Math.max(room.floor, Math.min(feet[1], C[1] - 0.3)), top = Math.min(room.ceil, C[1] + 2.0 * k);
    const tc0 = unit([ctx.camPos[0] - C[0], 0, ctx.camPos[2] - C[2]], [0, 0, 1]), sd0 = cross(UP, tc0), cd0 = ctx.camDist(C);

    // Sample the posed surface so the first instant keeps the silhouette.
    let snap = null; try { snap = snapshot(B.root, 3000, B.figure); } catch (err) { snap = null; }
    const pick = () => { if (!snap) return B.sample(); const i = R.int(snap.n) * 9; return [snap.pos[i], snap.pos[i + 1], snap.pos[i + 2]]; };
    const shell = []; for (let i = 0; i < 400; i++) shell.push(pick());
    if (e.o.hide && B.root) { const f = B.figure; if (f) B.effect('dissolve', 1); else B.root.visible = false; }
    const from = () => shell[R.int(shell.length)];

    // Flight from p toward an offset `o`, easing out under drag and kept `pad` metres off walls, floor and ceiling.
    const fly = (p, o, drag, grav = 0, pad = 0.1) => {
      if (e.dir) o = add(o, e.dir, len(o) * 0.8);
      let tx = p[0] + o[0] - C[0], tz = p[2] + o[2] - C[2], ty = p[1] + o[1];
      const hr = Math.hypot(tx, tz), lim = Math.max(0.1, room.at(tx, tz) - pad);
      if (hr > lim) { const f = (lim * R.range(0.8, 1)) / hr; tx *= f; tz *= f; }
      ty = clamp(ty, room.floor + pad, Math.max(room.floor + pad, room.ceil - pad));
      const D = [C[0] + tx - p[0], ty - p[1], C[2] + tz - p[2]], L = len(D);
      return { p, d: unit(D), L, drag, grav, floor: room.floor + pad * 0.5 };
    };
    const at = (f, t, o) => {
      const s = f.L * (1 - Math.exp(-f.drag * t)) + f.L * 0.08 * t;
      o[0] = f.p[0] + f.d[0] * s; o[1] = Math.max(f.floor, f.p[1] + f.d[1] * s - 0.5 * f.grav * t * t); o[2] = f.p[2] + f.d[2] * s; return o;
    };
    const speedAt = (f, t) => f.L * f.drag * Math.exp(-f.drag * t);
    // An offset that lands inside a column around the body, wider above the chest than below.
    const inColumn = (p, rad, rise) => {
      const a = Math.atan2(p[2] - C[2], p[0] - C[0]) + R.sym(1.3), r = rad * force * (0.15 + 0.85 * R() ** 0.75);
      const y = (R.range(-0.35, 1) * rise + (p[1] - C[1]) * 0.3) * force;
      return [C[0] + Math.cos(a) * r - p[0], y, C[2] + Math.sin(a) * r - p[2]];
    };
    // Thrown out past the lens.
    const past = (far, spread) => add(add(mul(tc0, far), sd0, (R() < 0.5 ? -1 : 1) * far * spread * R.range(0.6, 1.2)), UP, far * R.range(0.05, 0.4));

    const total = Math.min(dur * 1.4, Math.max(dur, 2.3));
    const cnt = (n, q = ctx.qp) => (ctx.on('particles') ? Math.round(n * clamp(q, 0.35, 1.3) * clamp(Math.sqrt(k), 0.6, 1.5)) : 0);
    const shards = [], flecks = [], streaks = [], lanes = [];
    const nHero = ctx.on('debris') ? cnt(TUNE.shatterShards, ctx.qd) : 0, nMid = ctx.on('debris') ? cnt(TUNE.shatterShards * 1.2, ctx.qd) : 0;
    const big = 1 + (1 - clamp(ctx.qd, 0.4, 1)) * 0.4, open = Math.min(cd0, room.at(tc0[0], tc0[2]));
    for (let i = 0; i < nHero + nMid; i++) {
      const hero = i < nHero, p = from(), flung = hero && i % 7 === 0 && open > 2.2;
      const s = (hero ? 0.085 + 0.14 * R() ** 1.6 : R.range(0.04, 0.075)) * k * big;
      const f = flung ? fly(p, past(open * R.range(0.5, 0.8), 0.5), 2.4, 0.3, s)
        : fly(p, inColumn(p, hero ? R.range(0.55, 1.3) : R.range(0.35, 1.0), hero ? 1.5 : 1.3), R.range(3.5, 6), R.range(0.05, 0.6), s * 1.3);
      shards.push({ f, s, hero, rot: R() * 6.28, w: R.sym(hero ? 4 : 7), tum: R() * 6.28, tw: R.range(1.5, 5), asp: R.range(0.55, 1.0), seed: R(), delay: R() * 0.03 + dist(p, C) * 0.04,
        life: flung ? R.range(0.6, 1.0) : dur * R.range(0.65, 1.3), heat: R.range(0.75, 1.3), dark: R() < (hero ? 0.35 : 0.45) ? R.range(0.5, 1.1) : R.range(0, 0.35), trail: flung ? 0.02 : R.range(0.025, 0.05), z: 0, o: [0, 0, 0] });
    }
    for (let i = cnt(TUNE.shatterFlecks); i > 0; i--) {
      const p = from(), dark = R() < 0.65;
      flecks.push({ f: fly(p, inColumn(p, R.range(0.2, 0.9), 1.5), R.range(2.5, 5), R.range(0, 0.7), 0.05), s: R.range(0.007, 0.02) * k, l: R.range(1.5, 4), dark, e: R.range(1, 3), seed: R(), life: dur * R.range(0.5, 1.3), ax: unit([R.sym(0.5), 1, R.sym(0.5)]) });
    }
    for (let i = cnt(14); i > 0; i--) {
      const p = add(C, [R.sym(0.15), R.sym(0.5), R.sym(0.15)]), wide = i % 2 === 0, a = R.range(-0.2, 3.34);
      const o = i % 3 === 0 && open > 2 ? past(open * 0.9, 0.5) : add(add(mul(sd0, Math.cos(a) * 2.2 * force), UP, Math.sin(a) * 2.0 * force), tc0, R.range(-1, 1.5));
      streaks.push({ f: fly(p, o, 3.6, 0, 0.05), w: (wide ? R.range(0.06, 0.1) : R.range(0.025, 0.04)) * k, l: R.range(0.12, 0.2), e: wide ? R.range(1.7, 2.4) : R.range(2.2, 3.4), life: R.range(0.3, 0.6), delay: R() * 0.2, seed: R() * 9, ramp: i % 5 ? gRamp : cRamp });
    }
    for (let i = cnt(26); i > 0; i--) {
      const a = R() * 6.283, r = (0.1 + R() ** 1.2 * 0.5) * k;
      lanes.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: R.range(0, 1), sp: R.range(2, 5.5) * (R() < 0.75 ? 1 : -1), l: R.range(0.5, 1.4), w: R.range(0.012, 0.045) * k, e: R.range(0.8, 3), seed: R() * 9, ramp: R() < 0.35 ? gRamp : cRamp });
    }

    const L8 = ctx.light.hold(C, tint || [1, 0.75, 0.6], 0, 4 * k);
    if (L8.handle && 'volumetric' in L8.handle) L8.handle.volumetric = 0;
    K.wave({ kind: 'sphere', pos: C, r0: 0.3, r1: 3 * k, life: 0.45, str: 1.0, param: 0.5 });
    const rec = { kind: 'shatter', p: C, boost: boosted, C, base, top };
    X.live.push(rec);
    const o3 = [0, 0, 0], H = Math.max(1.5, top - base), heartU = clamp((C[1] - base) / H, 0.2, 0.7), order = [];
    rec.task = ctx.task(total, (dt, t) => {
      const u = t / total, boost = rec.boost;
      const flash = Math.exp(-t * 9) * (0.25 + 0.75 * comfort()), col = (0.35 + 0.65 * Math.exp(-t * 1.4)) * (1 - smooth(0.55, 1, u)) * smooth(0, 0.04, t + 0.02);
      const tc = unit(sub(ctx.camPos, C), tc0), back = add([C[0], base, C[2]], [tc[0], 0, tc[2]], -0.4);
      const G = TUNE.shatterGlow * I;
      // the column: most of it stands behind whoever is left inside, a thinner veil in front
      const cw = (0.6 + 0.45 * easeOut(t * 4)) * k * (0.7 + 0.3 * col);
      X.card(K_COLUMN, cRamp, back[0], back[1], back[2], cw, 0, 1, 0, H, 4.4 * col * G * boost, 0.37, heartU, t, tint ? 0 : 0.32, 0, 0, c);
      X.card(K_COLUMN, cRamp, C[0], base, C[2], cw * 0.6, 0, 1, 0, H, (0.5 * col * col + 4 * flash + 1.6 * Math.exp(-t * 3.5)) * G, 0.71, heartU, t * 1.3, 0, 0, 0.3, c);
      X.glow(cRamp, C, (0.6 + flash * 0.7) * k, (0.5 * col + 5 * flash + 1.2 * Math.exp(-t * 3.5)) * G * boost, { aspect: 1.7, lift: 0.25, c, core: 1.2, soft: 0.3 });
      X.glow(cRamp, add(C, tc, -0.45), 1.2 * k, 1.0 * col * G, { aspect: 1.5, c, core: 0.8, soft: 0.5 });
      X.card(K_FLARE, cRamp, C[0], C[1], C[2], (1.2 + 1.6 * flash) * k, 0, 0, 0, 0.1, 3 * flash * G, 0, 0, 0, 0, 0, 0.4, c);
      for (const l of lanes) {
        const y = (((l.y + (l.sp * t) / H) % 1) + 1) % 1, a = Math.sin(y * Math.PI);
        X.card(K_STREAK, l.ramp, C[0] + l.x, base + y * H, C[2] + l.z, l.w, 0, l.sp > 0 ? -1 : 1, 0, l.l, l.e * a * col * G, l.seed, 0.1, 1, 0, 0, 0, c);
      }
      for (const f of flecks) {
        if (t > f.life) continue;
        const p = at(f.f, t, o3), a = 1 - smooth(f.life * 0.6, f.life, t), sp = speedAt(f.f, t), d = sp > 1.5 ? f.f.d : f.ax;
        X.card(K_FLECK, gRamp, p[0], p[1], p[2], f.s, d[0], d[1], d[2], f.s * 2 * f.l + sp * 0.02, f.dark ? 0.01 : f.e * (0.5 + 0.5 * I), f.seed, 0, a, 0, f.dark ? 0.85 : 0.5, 0, c);
      }
      for (const s of streaks) {
        const lt = t - s.delay; if (lt < 0 || lt > s.life) continue;
        const p = at(s.f, lt, o3), d = s.f.d, a = 1 - lt / s.life, tl = Math.max(0.2, Math.min(speedAt(s.f, lt) * s.l + 0.5, dist(p, s.f.p)));
        X.card(K_STREAK, s.ramp, p[0], p[1], p[2], s.w, -d[0], -d[1], -d[2], tl, s.e * a * G, s.seed, 0.05, 2.0, 0, 0.3, 0, c);
      }
      // shards, far to near
      order.length = 0;
      for (const s of shards) {
        const lt = t - s.delay; if (lt > s.life) continue;
        s.t = Math.max(0, lt); const p = at(s.f, s.t, s.o); s.z = (p[0] - ctx.camPos[0]) * ctx.camFwd[0] + (p[1] - ctx.camPos[1]) * ctx.camFwd[1] + (p[2] - ctx.camPos[2]) * ctx.camFwd[2];
        order.push(s);
      }
      order.sort((a, b) => b.z - a.z);
      const SB = X.shards, A = SB.a;
      for (const s of order) {
        if (SB.n >= SB.max) break;
        const tt = s.t, p = s.o, fade = 1 - smooth(s.life * 0.6, s.life, tt);
        const heat = s.heat * (0.7 + 0.3 * Math.exp(-tt * 1.2) + 0.5 * flash) * (0.6 + 0.4 * I);
        const sm = -Math.min(speedAt(s.f, tt) * s.trail, dist(p, s.f.p)), d = s.f.d, o = SB.n++ * 4;
        A.iP[o] = p[0]; A.iP[o + 1] = p[1]; A.iP[o + 2] = p[2]; A.iP[o + 3] = s.s;
        A.iV[o] = d[0] * sm; A.iV[o + 1] = d[1] * sm; A.iV[o + 2] = d[2] * sm; A.iV[o + 3] = s.rot + s.w * tt;
        A.iS[o] = s.seed; A.iS[o + 1] = (0.55 + 0.45 * Math.abs(Math.cos(s.tum + s.tw * tt))) * s.asp; A.iS[o + 2] = 1.15; A.iS[o + 3] = s.dark;
        A.iH[o] = heat; A.iH[o + 1] = gRamp; A.iH[o + 2] = fade; A.iH[o + 3] = s.hero ? 0.9 : 0.7;
      }
      L8.p = add(C, tc, -0.5); L8.I = (4 * col + 8 * flash) * I * Math.min(k, 1.5);
      X.shade({ w: 3 + col, p: [C[0], C[1] - 0.1, C[2]], half: 0.8, dim: dim * (1 - smooth(0.5, 1, u)), reach: 1.2 * k, keep: 0.4, light: (1.8 * col + 2 * flash) * G, ramp: cRamp, c2: tint || [0.05, 1, 0.1], light2: 0.3 * col * G, rays: (0.08 * col + 0.8 * flash) * G, rayReach: 0.6 * k, body: 0.5, bodyRays: 0.6, bodyLight: 0.6 });
    }, () => { L8.remove(); const i = X.live.indexOf(rec); if (i >= 0) X.live.splice(i, 1); });
  };
  // The burst in progress at p, for effects stacked on it.
  ctx.burstAt = p => X.live.find(l => l.kind === 'shatter' && dist(l.p, p) < 2.5) || null;
}
