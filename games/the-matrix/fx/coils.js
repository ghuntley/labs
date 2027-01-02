// The loose coils left in the air behind rounds the One stops. Each loop is the rim of a thin
// glass shell: it bends and splits the light behind it, catches a crisp highlight on its outer
// edge and fades inward. The loops are built entirely in the vertex shader.
import * as THREE from '../vendor/three.module.min.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL, AIR_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';
import { TUNE } from './tuning.js';

const SHAPE = /* glsl */`
attribute vec4 iHead; attribute vec4 iDir; attribute vec4 iPar;
void frame(out vec3 T, out vec3 B) { vec3 ax = iDir.xyz; T = normalize(abs(ax.y) < 0.95 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0))); B = cross(ax, T); }
float along(float u) { return u * (0.55 + 0.45 * u) * iDir.w; }
// A funnel of loops opening gradually behind the round and widening slowly.
float funnel(float u) {
  float R = iHead.w, t = iPar.y, grow = 1.0 - exp(-t * 3.5 - u * 2.0), f = (0.3 + 0.7 * (1.0 - exp(-u * 3.5))) * (1.0 + 0.35 * u);
  // no loop may swamp the frame when the coil runs toward the lens
  float cap = (0.08 + 0.1 * u) * length(cameraPosition - (iHead.xyz + iDir.xyz * along(u)));
  return R * f * (0.55 + 0.45 * grow) * (1.0 + 0.05 * t) * min(1.0, cap / max(R * f, 1e-3));
}`;

const VS = /* glsl */`
${SHAPE}
uniform float uPx; uniform float uAspect;
varying vec4 vC; varying vec4 vQ; varying vec4 vS;
// position.x: turn coordinate 0..1, position.y: side, position.z: strand
// A cusp that pinches each loop, drifting from turn to turn.
float cusp(float a, float at, float w) { float x = abs((fract((a - at) / 6.2832 + 0.5) - 0.5) * 6.2832) / w; return max(1.0 - x, 0.0); }
vec3 coil(float u, float strand, out float glow, out vec3 radial, out float rad) {
  vec3 ax = iDir.xyz; float L = iDir.w, R = iHead.w, t = iPar.y, seed = iPar.z, turns = iPar.w;
  vec3 T, B; frame(T, B);
  float s2 = seed + strand * 0.35;
  float a = u * turns * 6.2832 + seed * 6.0 - t * 0.6;
  float r = funnel(u);
  r *= 1.0 + 0.06 * sin(a * 0.43 + s2) + 0.03 * sin(a * 1.31 + s2 * 3.0);
  r *= 1.0 + 0.035 * sin(a * 2.0 + s2 + t * 1.1) + 0.02 * sin(a * 3.0 - s2 * 1.7 - t * 0.9);
  // cusps come and go along the coil and wander around it
  float turn = a / 6.2832;
  float k1 = cusp(a, seed * 2.0 + u * 4.0 + 0.8 * sin(turn * 0.9 + seed) + strand * 0.1, 0.4) * smoothstep(-0.2, 0.7, sin(turn * 1.7 + seed * 3.0));
  float k2 = cusp(a, seed * 5.0 + 2.6 - u * 5.0 + 0.6 * sin(turn * 1.3) + strand * 0.15, 0.3) * smoothstep(0.0, 0.8, sin(turn * 2.3 + seed));
  float k3 = cusp(a, seed * 3.3 + 4.4 + u * 7.0, 0.25) * smoothstep(0.3, 0.9, sin(turn * 1.1 + seed * 5.0));
  k1 *= k1; k2 *= k2; k3 *= k3;
  r *= 1.0 + 0.08 * k1 - 0.06 * k2 + 0.06 * k3;
  // the companion strand hugs the first and parts from it here and there
  if (strand > 0.5) r *= 0.955 + 0.035 * sin(a * 1.3 + seed) + 0.015 * sin(a * 2.7 + seed * 2.0);
  vec2 dir = vec2(cos(a), sin(a)), c = dir * r;
  c += vec2(sin(u * 5.0 + s2), cos(u * 3.7 + s2 * 2.0)) * R * 0.08 * u;
  // loops bunch up near the round and spread out behind it
  float pitch = L / turns;
  float z = 0.02 + along(u) + r * 0.08 * sin(a + u * 6.0 + s2) + pitch * 0.3 * sin(a * 0.61 + s2 * 4.0) + strand * (pitch * 0.12 + r * 0.05) + r * 0.1 * (k1 - k2 + k3);
  glow = 0.22 + 0.78 * smoothstep(-0.5, 0.9, sin(a + u * 9.0 + s2 * 3.0) * 0.7 + sin(a * 2.1 + s2 * 7.0 + t * 0.8) * 0.4);
  glow *= (1.0 + 0.7 * max(k1, max(k2, k3))) * smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.2, 0.95, u));
  if (strand > 0.5) glow *= 0.65 * smoothstep(-0.3, 0.6, sin(a * 0.8 + seed * 3.0));
  radial = T * dir.x + B * dir.y; rad = r;
  return iHead.xyz + ax * z + T * c.x + B * c.y;
}
void main() {
  float g0, g1, r0, r1; vec3 n0, n1; float u = position.x, strand = position.z;
  vec3 p = coil(u, strand, g0, n0, r0), q = coil(u + 0.001, strand, g1, n1, r1);
  vec3 toC = cameraPosition - p; float dist = length(toC); toC /= max(dist, 1e-4);
  vec3 sd = cross(q - p, toC); float l = length(sd); sd = l > 1e-7 ? sd / l : vec3(0.0, 1.0, 0.0);
  // which side of the strip faces out of the shell; eases through zero where the loop turns over
  float outw = clamp(dot(sd, n0) * 2.0, -1.0, 1.0);
  float w0 = clamp(r0 * 0.13, 0.007, 0.035) * (strand > 0.5 ? 0.55 : 1.0) * (0.75 + 0.35 * sin(u * 60.0 + iPar.z)), w = max(w0, uPx * dist * 4.0) * 1.6;
  float x = position.y;
  vec4 mv = viewMatrix * vec4(p + sd * x * w, 1.0);
  gl_Position = projectionMatrix * mv;
  // faint spectral fringes drift along the strand
  float hue = sin(u * 47.0 + iPar.z * 9.0 + strand * 3.0) * sin(u * 17.0 + iPar.z);
  vec3 col = vec3(0.18, 0.6, 1.0);
  col = mix(col, vec3(0.95, 0.45, 0.8), smoothstep(0.72, 0.95, hue) * 0.55);
  col = mix(col, vec3(0.6, 1.0, 0.45), smoothstep(0.74, 0.95, -hue) * 0.5);
  float near = smoothstep(0.3, 1.2, dist);
  // shells seen edge-on gather more light
  float graze = 1.0 - abs(dot(n0, toC));
  vC = vec4(col, g0 * iPar.x * near * mix(1.0, w0 / w, 0.4) * (0.75 + 0.4 * graze));
  // screen offset of one band width, and how strongly this stretch catches the light overhead
  vec2 sv = (mat3(viewMatrix) * sd).xy;
  float px = projectionMatrix[1][1] * 0.5 * w / max(-mv.z, 0.05);
  float glint = pow(max(dot(reflect(-toC, n0), normalize(vec3(0.3, 1.0, 0.25))), 0.0), 6.0) + pow(max(dot(reflect(-toC, n0), normalize(vec3(-0.6, -0.3, -0.7))), 0.0), 10.0) * 0.6;
  vS = vec4(sv * px * vec2(1.0 / uAspect, 1.0), -mv.z, glint);
  vQ = vec4(x, u, iPar.x * near * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.3, 1.0, u)), outw);
}`;

const FS = /* glsl */`
uniform float uExposure; uniform float uFallback; uniform float uMotion; uniform float uBend;
${SCENE_EXP_GLSL}
varying vec4 vC; varying vec4 vQ; varying vec4 vS;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
${AIR_GLSL}
void main() {
  // x < 0 lies inside the shell; where the loop turns over the band is symmetric
  float o = vQ.w, x = mix(-abs(vQ.x) * 2.0, vQ.x * sign(o), smoothstep(0.0, 0.6, abs(o))), I = vC.a;
  if (x > 0.3 || x < -1.0) discard;
  float rim = exp(-x * x * 170.0);                                 // crisp outer edge
  float inner = x < 0.0 ? exp(x * 4.5) * smoothstep(-1.0, -0.5, x) : exp(-x * x * 100.0); // body of the shell
  float a = (rim + inner * 0.25) * I;
  if (uGrab.z < 0.5) {
    if (a < 0.004) discard;
    float k = clamp(a, 0.0, 1.0) * 0.7;
    gl_FragColor = uFallback > 0.5 ? vec4(fxOut(vC.rgb * 0.15) * k, k) : vec4(fxAdd(vC.rgb * a * 0.8 * uExposure), 0.0);
    return;
  }
  float shell = x < 0.0 ? smoothstep(-1.0, -0.3, x) : exp(-x * x * 100.0);
  float body = shell * clamp(vQ.z * 1.8, 0.0, 1.0) * smoothstep(0.1, 0.9, abs(o));
  if (a < 0.004 && body < 0.01) discard;
  float E = fxSceneExp(); vec2 uv = fxScreenUv();
  // a wedge of glass: the bend is strongest just inside the rim and eases off inward
  float wedge = x < 0.0 ? pow(1.0 + x, 1.6) : max(1.0 - x * 4.0, 0.0);
  vec2 d = -vS.xy * o * wedge * 2.4 * uBend * (0.4 + 0.6 * uMotion);
  float dl = length(d); d *= min(1.0, 0.03 / max(dl, 1e-5));
  if (uGrab.w > 0.5) d *= smoothstep(vS.z - 0.6, vS.z - 0.2, fxSceneDepth(uv + d));
  vec3 c0 = fxDec(texture2D(uSceneColor, uv).rgb) * E;
  vec3 c = fxDec(vec3(texture2D(uSceneColor, uv + d * 1.22).r, texture2D(uSceneColor, uv + d).g, texture2D(uSceneColor, uv + d * 0.8).b)) * E;
  vec3 p0 = airIn(c0), p = airIn(c);
  float l = dot(p0, vec3(0.3, 0.6, 0.1)), bright = smoothstep(0.5, 0.8, l), mid = smoothstep(0.12, 0.45, l);
  vec3 hue = vC.rgb;
  float pres = 0.5 + 0.5 * clamp(I * 1.6, 0.0, 1.0);
  // glass thickens toward its edge: a dark refracted band just inside the rim, a faint lift further in
  float ex = (x + 0.18) * 9.0, dark = exp(-ex * ex);
  float sink = (dark * 0.36 + inner * 0.1) * (0.35 + 0.9 * mid) * pres;
  p *= 1.0 - clamp(sink, 0.0, 0.6) * (1.3 - hue * 0.8);
  float lx = (x + 0.42) * 6.0;
  p += (1.0 - p) * (exp(-lx * lx) * 0.08 + inner * 0.06 * (1.0 - mid)) * hue * pres;
  // highlight along the rim, flaring white where it mirrors a light
  float spec = rim * I;
  vec3 hc = mix(hue * hue, vec3(0.85, 0.95, 1.0), 0.08 + 0.6 * clamp(vS.w, 0.0, 1.0));
  vec3 add = (hc * spec * (1.35 + 1.6 * vS.w) + hue * hue * inner * inner * 0.34 * I) * (1.0 - bright * 0.85) * (0.8 + 1.4 * l);
  float ink = clamp(rim * I * 1.1 * bright, 0.0, 0.8);
  p *= mix(vec3(1.0), 0.3 + 0.55 * hue * hue, ink);
  float k = max(body * 0.8, ink);
  gl_FragColor = vec4(fxEnc(airOut(p) / E) * k + fxAdd(add / E), k);
}`;

export class Coils {
  constructor(ctx, fallback, max = 12) {
    this.ctx = ctx; this.turns = ctx.detail >= 2 ? 12 : 9; this.boost = ctx.detail >= 2 ? 1 : 1.25;
    const seg = ctx.detail >= 3 ? 72 : ctx.detail >= 1 ? 48 : 28, strands = ctx.detail >= 1 ? 2 : 1, n = this.turns * seg;
    const pos = [], idx = []; let v = 0;
    for (let s = 0; s < strands; s++) {
      for (let i = 0; i <= n; i++) { pos.push(i / n, -1, s, i / n, 1, s); if (i < n) { const b = v + i * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); } }
      v += (n + 1) * 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const U = { ...shared(ctx), uPx: ctx.uPx, uAspect: ctx.uAspect, uMotion: ctx.uMotion, uFallback: fallback, uBend: { value: TUNE.frozenCoilRefract } };
    const layout = { iHead: 4, iDir: 4, iPar: 4 };
    const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: U });
    this.batch = new QuadBatch(max, layout, m, 22, g);
    this.batch.mesh.name = 'fx:coils'; useGrab(ctx, this.batch.mesh, true, true); ctx.group.add(this.batch.mesh);
  }
  begin() { this.batch.n = 0; }
  // p: round position, d: travel direction
  put(p, d, L, R, k, t, seed) {
    const B = this.batch; if (B.n >= B.max || k < 0.01) return; const o = B.n++ * 4, A = B.a;
    A.iHead[o] = p[0]; A.iHead[o + 1] = p[1]; A.iHead[o + 2] = p[2]; A.iHead[o + 3] = R;
    A.iDir[o] = -d[0]; A.iDir[o + 1] = -d[1]; A.iDir[o + 2] = -d[2]; A.iDir[o + 3] = L;
    A.iPar[o] = k * this.boost; A.iPar[o + 1] = t; A.iPar[o + 2] = seed; A.iPar[o + 3] = this.turns * Math.min(1.1, 0.75 + L / 8);
  }
  flush() { this.batch.flush(); }
}
