// The loose coils of light left in the air behind rounds the One stops: thin, wavering loops
// strung along each path, built entirely in the vertex shader.
import * as THREE from '../vendor/three.module.min.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL, AIR_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';

const VS = /* glsl */`
attribute vec4 iHead; attribute vec4 iDir; attribute vec4 iPar;
uniform float uPx;
varying vec4 vC; varying vec2 vQ;
// position.x: turn coordinate 0..1, position.y: side, position.z: strand
vec3 coil(float u, float strand, out float glow) {
  vec3 ax = iDir.xyz; float L = iDir.w, R = iHead.w, t = iPar.y, seed = iPar.z, turns = iPar.w;
  vec3 T = normalize(abs(ax.y) < 0.95 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0))), B = cross(ax, T);
  float s2 = seed + strand * 0.6;
  float a = u * turns * 6.2832 + seed * 6.0 - t * 0.7;
  float grow = 1.0 - exp(-t * 3.5 - u * 2.0);
  // a funnel of loops opening behind the round and widening slowly
  float r = R * (0.3 + 0.7 * (1.0 - exp(-u * 7.0))) * (1.0 + 0.6 * u) * (0.4 + 0.6 * grow) * (1.0 + 0.1 * t);
  r *= 1.0 + 0.1 * sin(a * 0.43 + s2) + 0.06 * sin(a * 1.31 + s2 * 3.0);
  r *= 1.0 + 0.05 * sin(a * 2.0 + s2 + t * 1.3) + 0.03 * sin(a * 3.0 - s2 * 1.7 - t * 1.1) + 0.012 * sin(a * 6.0 + s2 * 5.0);
  if (strand > 0.5) r *= 0.95 + 0.04 * sin(a * 1.7 + seed);
  vec2 c = vec2(cos(a), sin(a)) * r;
  c += vec2(sin(u * 6.0 + s2), cos(u * 4.3 + s2 * 2.0)) * R * 0.15 * u;
  // slightly uneven pitch and gently tilted loops
  float pitch = L / turns;
  float z = 0.02 + u * L + r * 0.18 * sin(a + u * 8.0 + s2) + pitch * 0.35 * sin(a * 0.7 + s2 * 4.0) + strand * pitch * 0.12;
  glow = 0.15 + 0.85 * smoothstep(-0.2, 1.0, sin(a + u * 17.0 + s2 * 3.0) * 0.75 + sin(a * 2.3 + s2 * 7.0 + t) * 0.35);
  glow *= smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.3, 1.0, u));
  if (strand > 0.5) glow *= 0.6 * smoothstep(0.0, 0.8, sin(a * 0.8 + seed * 3.0));
  return iHead.xyz + ax * z + T * c.x + B * c.y;
}
void main() {
  float g0, g1; float u = position.x;
  vec3 p = coil(u, position.z, g0), q = coil(u + 0.002, position.z, g1);
  vec3 toC = cameraPosition - p; float dist = length(toC); toC /= max(dist, 1e-4);
  vec3 sd = cross(q - p, toC); float l = length(sd); sd = l > 1e-7 ? sd / l : vec3(0.0, 1.0, 0.0);
  float w0 = 0.006, w = max(w0, uPx * dist * 2.2);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + sd * position.y * w, 1.0);
  // faint spectral fringes drift along the strand
  float hue = sin(u * 31.0 + iPar.z * 9.0 + position.z * 3.0) * sin(u * 13.0 + iPar.z);
  vec3 col = vec3(0.2, 0.8, 1.0);
  col = mix(col, vec3(0.95, 0.4, 0.85), smoothstep(0.55, 0.9, hue) * 0.7);
  col = mix(col, vec3(0.4, 1.0, 0.6), smoothstep(0.6, 0.95, -hue) * 0.6);
  float near = smoothstep(0.15, 0.6, dist);
  vC = vec4(col, g0 * iPar.x * near * mix(1.0, w0 / w, 0.5));
  vQ = vec2(position.y, u);
}`;

const FS = /* glsl */`
uniform float uExposure; uniform float uFallback;
${SCENE_EXP_GLSL}
varying vec4 vC; varying vec2 vQ;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
${AIR_GLSL}
void main() {
  float x = vQ.x, core = exp(-x * x * 12.0), halo = exp(-x * x * 3.5) * (1.0 - abs(x));
  float a = (core + halo * 0.25) * vC.a;
  if (a < 0.004) discard;
  if (uGrab.z < 0.5) {
    float k = clamp(a, 0.0, 1.0) * 0.7;
    gl_FragColor = uFallback > 0.5 ? vec4(fxOut(vC.rgb * 0.15) * k, k) : vec4(fxAdd(vC.rgb * a * 0.8 * uExposure), 0.0);
    return;
  }
  float E = fxSceneExp();
  vec3 bg = fxDec(texture2D(uSceneColor, fxScreenUv()).rgb) * E;
  vec3 p = airIn(bg);
  float l = dot(p, vec3(0.3, 0.6, 0.1)), bright = smoothstep(0.5, 0.8, l), mid = smoothstep(0.2, 0.55, l);
  float a1 = clamp(a, 0.0, 1.2), c1 = clamp(core * vC.a * 1.2, 0.0, 1.0), h1 = clamp(halo * vC.a * 1.5, 0.0, 1.0);
  // light added on dark backgrounds; on mid tones a dark fringe keeps the lit core legible;
  // on bright backgrounds the strand turns to ink of the same hue
  vec3 hue = mix(vC.rgb, vec3(1.0), core * clamp(a, 0.0, 1.0) * 0.3);
  vec3 add = hue * hue * a1 * 0.85 * (1.0 - bright) * (0.6 + 2.5 * l);
  float ink = clamp(max(c1 * 1.05 * bright, h1 * 0.3 * mid), 0.0, 0.8), cov = 0.0; vec3 inkC = vec3(0.0);
  if (ink > 0.0) {
    // express the wanted perceptual darkening as linear coverage over this background
    vec3 want = airOut(p * mix(vec3(1.0), 0.3 + 0.55 * vC.rgb * vC.rgb, ink));
    vec3 ratio = clamp(want / max(bg, vec3(1e-4)), 0.0, 1.0);
    cov = clamp(1.0 - min(ratio.r, min(ratio.g, ratio.b)), 0.0, 1.0);
    inkC = max(want - bg * (1.0 - cov), vec3(0.0));
  }
  gl_FragColor = vec4(fxAdd(add / E) + fxEnc(inkC / E), cov);
}`;

export class Coils {
  constructor(ctx, fallback, max = 12) {
    this.ctx = ctx; this.turns = ctx.detail >= 2 ? 10 : 8; this.boost = ctx.detail >= 2 ? 1 : 1.25;
    const seg = ctx.detail >= 3 ? 40 : ctx.detail >= 1 ? 28 : 16, strands = ctx.detail >= 2 ? 2 : 1, n = this.turns * seg;
    const pos = [], idx = []; let v = 0;
    for (let s = 0; s < strands; s++) {
      for (let i = 0; i <= n; i++) { pos.push(i / n, -1, s, i / n, 1, s); if (i < n) { const b = v + i * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); } }
      v += (n + 1) * 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...shared(ctx), uPx: ctx.uPx, uFallback: fallback } });
    this.batch = new QuadBatch(max, { iHead: 4, iDir: 4, iPar: 4 }, m, 22, g);
    this.batch.mesh.name = 'fx:coils'; useGrab(ctx, this.batch.mesh, true, false); ctx.group.add(this.batch.mesh);
  }
  begin() { this.batch.n = 0; }
  // p: round position, d: travel direction
  put(p, d, L, R, k, t, seed) {
    const B = this.batch; if (B.n >= B.max || k < 0.01) return; const o = B.n++ * 4, A = B.a;
    A.iHead[o] = p[0]; A.iHead[o + 1] = p[1]; A.iHead[o + 2] = p[2]; A.iHead[o + 3] = R;
    A.iDir[o] = -d[0]; A.iDir[o + 1] = -d[1]; A.iDir[o + 2] = -d[2]; A.iDir[o + 3] = L;
    A.iPar[o] = k * this.boost; A.iPar[o + 1] = t; A.iPar[o + 2] = seed; A.iPar[o + 3] = this.turns * Math.min(1.2, 0.5 + L / 5);
  }
  flush() { this.batch.flush(); }
}
