// Screen-space refraction: shockwaves, pressure rings, heat haze, morph shimmer and glitches.
// Each instance bends the grabbed scene colour. Without a grab it falls back to a faint additive rim.
import * as THREE from '../vendor/three.module.min.js';
import { HASH_GLSL } from './compat.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL, AIR_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';

export const DK = { ring: 0, lens: 1, haze: 2, shimmer: 3, glitch: 4, arcs: 5, wake: 6, sphere: 7, swirl: 8 };

const VS = /* glsl */`
attribute vec4 iPos; attribute vec4 iAx; attribute vec4 iA; attribute vec4 iCol; attribute vec4 iB;
varying vec2 vQ; varying vec4 vA; varying vec4 vCol; varying vec4 vB; varying vec2 vDir; varying float vZ; varying float vS; varying vec3 vAxV;
void main() {
  // iPos: centre, radius   iAx: axis/normal, mode (0 billboard, 1 flat, 2 along axis)   iA: kind, strength, phase, param   iB: aspect/length, seed, width, extra
  vec2 q = position.xy; vec3 c = iPos.xyz; float s = iPos.w; vec3 wp;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 X, Y;
  if (iAx.w < 0.5) { X = right; Y = up; wp = c + (X * q.x + Y * q.y * iB.x) * s; }
  else if (iAx.w < 1.5) { vec3 n = iAx.xyz; X = normalize(abs(n.y) < 0.99 ? cross(vec3(0.0, 1.0, 0.0), n) : cross(n, vec3(0.0, 0.0, 1.0))); Y = cross(n, X); wp = c + (X * q.x + Y * q.y * iB.x) * s; }
  else { X = iAx.xyz; vec3 mid = c - X * iB.x * 0.5; vec3 toC = normalize(cameraPosition - mid); Y = cross(X, toC); float l = length(Y); Y = l > 1e-3 ? Y / l : up; wp = c + X * (q.x * 0.5 - 0.5) * iB.x + Y * q.y * s; }
  vQ = q; vA = iA; vCol = iCol; vB = iB; vS = s;
  vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
  // screen-space orientation of the quad's x axis, and projected size
  vec3 xv = mat3(viewMatrix) * X, yv = mat3(viewMatrix) * Y;
  vDir = vec2(xv.x, xv.y); vAxV = vec3(yv.xy, projectionMatrix[1][1] * s / max(vZ, 0.05) * 0.5);
}`;

const FS = /* glsl */`
uniform sampler2D uNoise; uniform float uTime; uniform float uExposure; uniform float uAspect; uniform float uMotion;
${SCENE_EXP_GLSL}
varying vec2 vQ; varying vec4 vA; varying vec4 vCol; varying vec4 vB; varying vec2 vDir; varying float vZ; varying float vS; varying vec3 vAxV;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
${AIR_GLSL}
${HASH_GLSL}
float h1(float n) { return fxHash(n * 1.37); }
float h2(vec2 p) { return fxHash2(p); }
void main() {
  int kind = int(vA.x + 0.5); float str = vA.y, ph = vA.z, par = vA.w, seed = vB.y;
  vec2 q = vQ; float r = length(q); vec2 off = vec2(0.0); float glow = 0.0, mask = 1.0, chroma = 0.0, shade = 0.0, body = 0.0;
  if (kind == 0) { // expanding ring; par = number of extra ripples
    vec2 dirq = q / max(r, 1e-3);
    // pressure fronts are never perfect circles
    float wob = texture2D(uNoise, dirq * 0.18 + seed).r - 0.5, brk = 0.55 + 0.9 * texture2D(uNoise, dirq * 0.4 + seed * 1.7).g;
    float rr = r + wob * 0.08;
    float w = max(max(vB.z, 0.02), fwidth(r) * 1.5); float x = (rr - 0.8) / w;
    float prof = exp(-x * x) ;
    float wave = -x * exp(-x * x) * 1.6;
    shade = -x * exp(-x * x) * 1.4 * brk; body = prof * brk;
    if (par > 0.0) { float inner = (1.0 - smoothstep(0.6, 0.85, rr)) * smoothstep(0.0, 0.5, rr); float s = sin((rr - ph) * par * 6.283) * inner * r; wave += s * 0.6; shade += s * 0.5; prof = max(prof, inner * 0.3 * (0.5 + 0.5 * sin((rr - ph) * par * 6.283))); }
    off = dirq * wave; glow = prof * brk; mask = (1.0 - smoothstep(0.92, 1.0, r)); chroma = 0.3;
  } else if (kind == 1) { // lens bulge
    float m = (1.0 - smoothstep(0.0, 1.0, r)); off = -q * m * m * 1.5; glow = smoothstep(0.6, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)) * 0.5; mask = step(r, 1.0);
  } else if (kind == 2) { // heat haze
    vec2 uv = q * vec2(0.35, 0.25) + vec2(seed, -uTime * 0.35 - ph);
    vec2 n = texture2D(uNoise, uv).rg - 0.5; vec2 n2 = texture2D(uNoise, uv * 2.3 + 0.37).rg - 0.5;
    float m = (1.0 - smoothstep(0.2, 1.0, r)); off = (n + n2 * 0.5) * m * 2.5; mask = m;
  } else if (kind == 3) { // morph shimmer: fast horizontal tearing over a body-shaped column
    float body = par > 0.5 ? 1.0 - smoothstep(0.35, 1.0, r) : (1.0 - smoothstep(0.45, 1.0, abs(q.x) * (1.0 + 0.6 * smoothstep(0.3, 1.0, q.y)))) * (1.0 - smoothstep(0.8, 1.0, abs(q.y)));
    float t = floor(uTime * 30.0);
    float band = floor(q.y * (par > 0.5 ? 14.0 : 38.0) + h1(t + seed) * 3.0);
    float j = h2(vec2(band, t + seed)) - 0.5;
    float wave = sin(q.y * 23.0 + uTime * 47.0 + seed) * 0.5 + sin(q.y * 61.0 - uTime * 71.0) * 0.3;
    vec2 n = texture2D(uNoise, vec2(q.x * 0.5 + seed, q.y * 1.5 + uTime * 2.0)).rg - 0.5;
    off = vec2(j * 1.6 + wave * 0.6 + n.x * 2.0, n.y * 0.8 + (h2(vec2(floor(q.x * 9.0), t)) - 0.5) * 0.5) * body;
    glow = body * (0.25 + 0.75 * step(0.82, h2(vec2(band * 1.3, t)))); mask = body; chroma = 1.0;
  } else if (kind == 4) { // digital glitch blocks
    float t = floor(uTime * 18.0 + seed);
    vec2 cell = floor(vec2(q.x * 3.0 + h1(floor(q.y * 12.0) + t) * 4.0, q.y * 12.0));
    float on = step(1.0 - par, h2(cell + t));
    float m = (1.0 - smoothstep(0.7, 1.0, max(abs(q.x), abs(q.y))));
    off = vec2((h2(cell * 1.7 + t) - 0.5) * 3.0, 0.0) * on * m; glow = on * m * step(0.6, h2(cell + t * 1.3)); mask = m * on; chroma = 1.5;
  } else if (kind == 5) { // thin concentric arcs, as around stopped bullets
    float acc = 0.0, wv = 0.0; float ang = atan(q.y, q.x + 1e-5);
    float px = max(fwidth(r), 0.002);
    for (int i = 0; i < 4; i++) {
      float fi = float(i); float rr = fract(ph + fi * 0.25 + h1(fi + seed) * 0.15) ; float R = 0.1 + rr * 0.87;
      float x = (r - R) / max(0.008 + 0.008 * rr, px * 0.8);
      float seg = smoothstep(0.2, 0.9, sin(ang * (1.0 + floor(h1(fi * 3.1 + seed) * 2.0)) + fi * 2.0 + seed * 6.0 + ph * 2.0) * 0.5 + 0.5);
      float k = (1.0 - rr) * smoothstep(0.0, 0.1, rr) * seg;
      acc += (exp(-x * x) + 0.12 * exp(-x * x * 0.06)) * k; float y = x * 0.3; wv += -y * exp(-y * y) * k;
    }
    off = (q / max(r, 1e-3)) * wv * 0.8; glow = acc; mask = (1.0 - smoothstep(0.9, 1.0, r)); chroma = 0.5;
  } else if (kind == 6) { // pressure wake along an axis (q.x = 1 at the head)
    float u = q.x * 0.5 + 0.5; float taper = mix(1.0, 0.25, u * u);
    float y = q.y / taper; float m = (1.0 - smoothstep(0.0, 1.0, abs(y))) * smoothstep(0.0, 0.5, u) * (1.0 - smoothstep(0.93, 1.0, u));
    float rip = sin((u * vB.x / max(vS, 1e-3)) * 3.0 - abs(y) * 3.0 - ph * 10.0);
    off = vec2(rip * 0.4, y * (0.8 + 0.5 * rip)) * m; glow = m * (0.5 + 0.5 * rip) * 0.5; mask = m;
  } else if (kind == 7) { // refracting shell of a sphere (shock front / EMP)
    float m = (1.0 - smoothstep(0.9, 1.0, r)); float f = smoothstep(0.55, 0.93, r) * m;
    vec2 n = texture2D(uNoise, q * 0.6 + vec2(seed, ph * 0.2)).rg - 0.5;
    off = (-(q / max(r, 1e-3)) * f * 0.9 + n * f * par) * m; glow = f * f * 0.6; mask = m; chroma = 0.25;
    float sx = (r - 0.86 + n.x * 0.06) / 0.07; shade = -sx * exp(-sx * sx) * 1.2; body = exp(-sx * sx) * 0.7;
  } else { // swirl
    float m = (1.0 - smoothstep(0.0, 1.0, r)); float a = m * 2.0; off = vec2(-q.y, q.x) * a + q * sin(r * 20.0 - ph * 6.0) * 0.2 * m; glow = m * 0.3 * (0.5 + 0.5 * sin(r * 20.0 - ph * 6.0)); mask = m;
  }
  if (mask <= 0.001) discard;
  float soft = vB.w > 0.5 ? 1.0 : fxSoft(vZ, clamp(vS * 0.25, 0.03, 1.0));
  // rotate the quad-space offset into screen space
  vec2 so = vDir * off.x + vAxV.xy * off.y;
  float scale = min(vAxV.z, 0.35) * 0.09 * str * uMotion;
  vec2 d = so * scale * soft; d.x /= uAspect;
  vec3 g = vCol.rgb * vCol.a * glow * soft * uExposure;
  if (uGrab.z < 0.5) {
    float a = clamp(length(off) * str, 0.0, 1.0) * 0.10 * soft + 0.0;
    vec3 c = g + vec3(0.55, 0.75, 0.8) * a * uExposure;
    gl_FragColor = vec4(fxAdd(c), 0.0); return;
  }
  vec2 uv = fxScreenUv();
  float k = clamp(length(off) * 4.0 * min(str * 2.0, 1.0), 0.0, 1.0) * mask * soft;
  k = max(k, clamp(max(g.r, max(g.g, g.b)) * 20.0, 0.0, 1.0) * mask);
  if (k <= 0.002 && g.r + g.g + g.b < 0.002) discard;
  vec2 suv = clamp(uv + d, vec2(0.001), vec2(0.999));
  // do not pull foreground objects into the distortion
  if (uGrab.w > 0.5 && vB.w < 0.5 && fxSceneDepth(suv) < vZ - vS) suv = uv;
  vec3 c;
  if (chroma > 0.0) { vec2 cd = d * chroma * 0.25; c = vec3(texture2D(uSceneColor, suv + cd).r, texture2D(uSceneColor, suv).g, texture2D(uSceneColor, suv - cd).b); }
  else c = texture2D(uSceneColor, suv).rgb;
  if (body > 0.001 || shade != 0.0) {
    // the flanks of a pressure front catch and lose light, which keeps it visible on flat backgrounds
    float E = fxSceneExp(), s = min(str, 2.0) * soft;
    c = fxEnc(airShade(fxDec(c) * E, shade * 0.09 * s, body * 0.05 * s, vec3(0.85, 0.95, 1.0), 1.0) / E);
    k = max(k, clamp(body * 3.0, 0.0, 1.0) * mask * soft);
  }
  gl_FragColor = vec4(fxAddOver(c, g) * k, k);
}`;

export class Distortion {
  constructor(ctx, max) {
    this.ctx = ctx; this.live = [];
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...shared(ctx), uAspect: ctx.uAspect, uMotion: ctx.uMotion } });
    this.batch = new QuadBatch(max, { iPos: 4, iAx: 4, iA: 4, iCol: 4, iB: 4 }, this.mat, 20);
    this.batch.mesh.name = 'fx:distort';
    useGrab(ctx, this.batch.mesh, true, true);
    ctx.group.add(this.batch.mesh);
    this.max = Math.floor(max / 2);
  }
  get count() { return this.live.length; }
  // o: {kind, pos, r0, r1, life, str, normal, axis, len, aspect, param, width, color, glow, delay, follow, ease, fin}
  add(o) {
    if (!this.ctx.on('distortion')) return null;
    if (this.live.length >= this.max) this.live.shift();
    const d = { kind: typeof o.kind === 'string' ? DK[o.kind] : o.kind || 0, x: o.pos[0], y: o.pos[1], z: o.pos[2], vx: 0, vy: 0, vz: 0, r0: 0.2, r1: 1, life: 0.5, age: -(o.delay || 0), str: 1, param: 0, width: 0.12, aspect: 1, mode: 0, ax: [0, 1, 0], color: [0.6, 0.8, 1], glow: 0, seed: this.ctx.rng() * 10, ease: 2, fin: 0.05, speed: 1, follow: null, noSoft: 0, ...o };
    d.kind = typeof o.kind === 'string' ? DK[o.kind] ?? 0 : o.kind || 0;
    if (o.normal) { d.mode = 1; d.ax = o.normal; } else if (o.axis) { d.mode = 2; d.ax = o.axis; d.aspect = o.len || 2; }
    if (o.vel) [d.vx, d.vy, d.vz] = o.vel;
    this.live.push(d); return d;
  }
  update(dt) {
    const L = this.live; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const d = L[i]; d.age += dt; if (d.age >= d.life) continue;
      if (d.age > 0) { d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.follow) { const p = d.follow(); if (p) { d.x = p[0]; d.y = p[1]; d.z = p[2]; } } }
      L[n++] = d;
    }
    L.length = n;
  }
  put(kind, x, y, z, r, str, ph = 0, param = 0, mode = 0, ax = 0, ay = 1, az = 0, aspect = 1, width = 0.12, cr = 0, cg = 0, cb = 0, glow = 0, seed = 0, noSoft = 0) {
    const B = this.batch; if (B.n >= B.max || str <= 0.001 && glow <= 0.001) return; const o = B.n++ * 4, A = B.a;
    A.iPos[o] = x; A.iPos[o + 1] = y; A.iPos[o + 2] = z; A.iPos[o + 3] = r;
    A.iAx[o] = ax; A.iAx[o + 1] = ay; A.iAx[o + 2] = az; A.iAx[o + 3] = mode;
    A.iA[o] = kind; A.iA[o + 1] = str; A.iA[o + 2] = ph; A.iA[o + 3] = param;
    A.iCol[o] = cr; A.iCol[o + 1] = cg; A.iCol[o + 2] = cb; A.iCol[o + 3] = glow;
    A.iB[o] = aspect; A.iB[o + 1] = seed; A.iB[o + 2] = width; A.iB[o + 3] = noSoft;
  }
  begin() { this.batch.n = 0; }
  draw() {
    for (const d of this.live) {
      if (d.age < 0) continue;
      const u = d.age / d.life, e = 1 - (1 - u) ** (1 + d.ease);
      const k = (d.fin > 0 ? Math.min(1, u / d.fin) : 1) * (1 - u) ** (d.fadePow ?? 1.2) * (d.env ? d.env(u) : 1);
      this.put(d.kind, d.x, d.y, d.z, d.r0 + (d.r1 - d.r0) * e, d.str * k, d.age * d.speed + (d.ph || 0), d.param, d.mode, d.ax[0], d.ax[1], d.ax[2], d.aspect, d.width, d.color[0], d.color[1], d.color[2], d.glow * k, d.seed, d.noSoft);
    }
    this.batch.flush();
  }
  clear() { this.live.length = 0; this.batch.n = 0; this.batch.flush(); }
}
