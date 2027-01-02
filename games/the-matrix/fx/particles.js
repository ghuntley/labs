// Pooled CPU-simulated particles drawn as instanced quads.
// Volumes: six-way lit smoke and dust, and fire from baked fluid flipbooks, sorted back to front.
// Sprites: sparks, glows, droplets, glyphs and grit in one premultiplied batch.
import * as THREE from '../vendor/three.module.min.js';
import { HASH_GLSL } from './compat.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';
import { LIGHT_GLSL } from './light.js';
import { VOL, FIRE, FIRE_ENC, SPR, fireFrameAt } from './textures.js';
import { RAMP_N } from './grade.js';
import { TUNE } from './tuning.js';

class P {
  constructor() { this.reset(); }
  reset() {
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.age = 0; this.life = 1; this.s0 = 0.1; this.s1 = 0.1; this.grow = 1;
    this.r = this.g = this.b = 1; this.r1 = this.g1 = this.b1 = -1; this.a = 1;
    this.fin = 0.1; this.fout = 0.5; this.drag = 0; this.grav = 0; this.wind = 0; this.turb = 0;
    this.rot = 0; this.spin = 0; this.seed = 0; this.floor = -Infinity; this.ceil = Infinity;
    // volume
    this.f0 = 0; this.fn = 1; this.fps = 0; this.heat = 0; this.cool = 0; this.erode = 0; this.aspect = 1; this.flip = 1; this.emis = 0; this.upright = 0;
    this.dust = 0; this.fire = 0; this.seq = null; this.cover = 0; this.warp = 1; this.end = 1; this.bias = 0;
    // sprite
    this.tile = 0; this.mode = 0; this.stretch = 0; this.add = 1; this.lit = 0; this.ax = 0; this.ay = 1; this.az = 0;
    this.bounce = -1; this.coll = 0; this.flick = 0; this.hot = 0; this.flutter = 0; this.hold = 0; this.die = null; this.soft = 0;
    return this;
  }
}

class Pool {
  constructor(max) { this.max = max; this.live = []; this.free = []; }
  get count() { return this.live.length; }
  alloc() {
    if (this.live.length >= this.max) { // recycle the oldest-ish particle
      const i = (this.rr = ((this.rr || 0) + 1) % this.live.length); const p = this.live[i]; return p.reset();
    }
    const p = this.free.pop() || new P(); p.reset(); this.live.push(p); return p;
  }
  kill(i) { const p = this.live[i], l = this.live.pop(); if (i < this.live.length) this.live[i] = l; this.free.push(p); }
  clear() { for (const p of this.live) { p.die = null; this.free.push(p); } this.live.length = 0; }
}

const VOL_VS = /* glsl */`
attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
attribute vec4 iM0; attribute vec4 iM1; attribute vec4 iR0; attribute vec4 iR1; attribute vec4 iE;
uniform vec2 uGrid;
// vUv: uv of both frames. vQ: quad coords, view depth, fog. vL*: six light colours, or for fire
// key light, ambient, the uv bounds of both frames and the flow range.
varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec4 vF; varying vec4 vQ;
varying vec4 vL0; varying vec4 vL1; varying vec4 vL2; varying vec4 vL3; varying vec4 vL4;
${LIGHT_GLSL}
${HASH_GLSL}
vec2 tile(float f, vec2 c) { return (fxCell(f, uGrid) + vec2(c.x, 1.0 - c.y)) / uGrid; }
vec3 L[6];
// Distribute a light of colour c coming from tangent-space direction d over the six maps.
void addL(vec3 d, vec3 c) { vec3 w = d * d; L[0] += c * w.x * step(0.0, d.x); L[1] += c * w.x * step(d.x, 0.0); L[2] += c * w.y * step(0.0, d.y); L[3] += c * w.y * step(d.y, 0.0); L[4] += c * w.z * step(0.0, d.z); L[5] += c * w.z * step(d.z, 0.0); }
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 fwd = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float upright = iB.w;
  if (upright > 0.5) { // keep flames vertical, leaning back a little when seen from above
    vec3 toC = cameraPosition - iPos.xyz; vec3 v = normalize(toC + vec3(0.0, 1e-5, 0.0)); toC.y = 0.0;
    vec3 f2 = normalize(toC + vec3(1e-5, 0.0, 0.0));
    float lean = smoothstep(0.25, 0.9, abs(v.y)) * 0.7;
    fwd = normalize(mix(f2, v, lean)); right = normalize(cross(vec3(0.0, 1.0, 0.0), f2)); up = cross(fwd, right);
  }
  float cs = cos(iA.x), sn = sin(iA.x);
  vec3 R = right * cs + up * sn, U = up * cs - right * sn;
  float flip = iB.z;
  vec2 q = position.xy;
  bool fire = iC.x > 0.5;
  // fire quads cover just the part of the element that holds content
  vec2 e = fire ? iE.xy + q * iE.zw : q;
  vec3 wp = iPos.xyz + (R * e.x * (fire ? flip : 1.0) + U * e.y * iA.w) * iPos.w;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float f0 = floor(iA.y);
  vF = iC;
  vec3 T = R * flip;
  vec3 amb = (uSkyCol + uGndCol) * 0.5;
  vec3 ld; vec3 lc = fxLocalR(iPos.xyz, 0.4 + iPos.w * iPos.w * 0.4, ld);
  // A light sitting inside the cloud would otherwise burn it out.
  float lm = max(lc.r, max(lc.g, lc.b)), cap = ${TUNE.smokeLocalMax.toFixed(2)} * uExposure; lc /= 1.0 + lm / cap;
  float soft = max(iPos.w * 0.6, 0.05), z = -mv.z;
  vec2 qc;
  if (fire) {
    vUv = vec4(e * iM0.xy + iM0.zw, e * iM1.xy + iM1.zw); qc = e;
    // fire soot carries one light map: key light through it, ambient around it
    float facing = 0.55 + 0.45 * clamp(dot(uSunDir, normalize(up + fwd * 0.5)) * 0.5 + 0.5, 0.0, 1.0);
    vL0 = vec4(uSunCol * facing * 1.3 + uSkyCol * 0.9 + lc * 0.5, 0.0);
    vL1 = vec4(amb * 0.45 + lc * 0.15, 0.0);
    vL2 = iR0; vL3 = iR1; vL4 = vec4(iB.y, 0.0, 0.0, 0.0);
    // Elements standing on the floor would be eaten by the depth fade at their foot.
    if (upright > 0.5) { soft = max(iPos.w * 0.25, 0.05); z -= soft * 0.8; }
  } else {
    vec2 c = vec2(q.x * flip, q.y) * 0.5 + 0.5; c = c * 0.98 + 0.01; qc = c;
    vUv = vec4(tile(f0, c), tile(iB.y, c));
    L[0] = fxAmbient(T) * 0.8; L[1] = fxAmbient(-T) * 0.8; L[2] = fxAmbient(U) * 0.8; L[3] = fxAmbient(-U) * 0.8; L[4] = fxAmbient(fwd) * 0.8; L[5] = amb * 0.8;
    addL(vec3(dot(uSunDir, T), dot(uSunDir, U), dot(uSunDir, fwd)), uSunCol);
    addL(vec3(dot(ld, T), dot(ld, U), dot(ld, fwd)), lc);
    vL0 = vec4(L[0], L[5].x); vL1 = vec4(L[1], L[5].y); vL2 = vec4(L[2], L[5].z); vL3 = vec4(L[3], 0.0); vL4 = vec4(L[4], 0.0);
  }
  // near-camera fade; dust clears out sooner so it never walls off the view
  float nearK = smoothstep(0.15, 0.6 + iPos.w * (upright > 0.5 ? 0.5 : 0.8), -(viewMatrix * vec4(iPos.xyz, 1.0)).z);
  if (!fire && iC.y > 0.0) nearK *= mix(1.0, smoothstep(0.5, 1.6 + iPos.w * 1.6, -(viewMatrix * vec4(iPos.xyz, 1.0)).z), iC.y);
  vCol = vec4(iCol.rgb, iCol.a * nearK);
  vP = vec4(fire ? iA.y : fract(iA.y), iA.z, iB.x, soft);
  vQ = vec4(qc, z, fxFogAt(iPos.xyz));
}`;

const VOL_FS = /* glsl */`
uniform sampler2D uVolA; uniform sampler2D uVolB; uniform vec4 uFog; uniform float uExposure; uniform float uFireGain;
uniform sampler2D uFire; uniform sampler2D uFlame; uniform sampler2D uFlow; uniform sampler2D uRamp; uniform vec2 uGrid; uniform vec4 uFlowMap;
varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec4 vF; varying vec4 vQ;
varying vec4 vL0; varying vec4 vL1; varying vec4 vL2; varying vec4 vL3; varying vec4 vL4;
${GRAB_GLSL}
${OUT_GLSL}
vec3 fireRamp(float t) { return textureLod(uRamp, vec2((clamp(t, 0.0, 1.0) * ${(RAMP_N - 1).toFixed(1)} + 0.5) / ${RAMP_N.toFixed(1)}, 0.5), 0.0).rgb; }
vec3 fireAt(vec2 uv, vec4 box, vec2 gx, vec2 gy) {
  uv = clamp(uv, box.xy, box.zw);
  return vF.x > 1.5 ? vec3(0.0, textureGrad(uFlame, uv, gx, gy).r, 0.0) : textureGrad(uFire, uv, gx, gy).rgb;
}
void main() {
  float soft = fxSoft(vQ.z, vP.w), fogK = vQ.w;
  float k = vCol.a * soft;
  // derivatives are taken outside the branch, where neighbouring pixels may belong to the other kind
  vec2 gx = dFdx(vUv.xy), gy = dFdy(vUv.xy), ex = dFdx(vQ.xy), ey = dFdy(vQ.xy);
  if (vF.x > 0.5) {
    // vF: kind, uv per element unit (x, y), cover
    vec3 S;
    #ifdef BLEND
    vec2 fm = vF.x > 1.5 ? uFlowMap.zw : uFlowMap.xy;
    vec2 fu = clamp(vUv.xy, vL2.xy, vL2.zw);
    vec2 fl = (textureLod(uFlow, vec2(fu.x, fu.y * fm.x + fm.y), 0.0).rg - 0.5) * 2.0 * vL4.x * vF.yz;
    S = mix(fireAt(vUv.xy - fl * vP.x, vL2, gx, gy), fireAt(vUv.zw + fl * (1.0 - vP.x), vL3, gx, gy), vP.x);
    #else
    S = vP.x < 0.5 ? fireAt(vUv.xy, vL2, gx, gy) : fireAt(vUv.zw, vL3, gx, gy);
    #endif
    float e = -log(1.0 - min(S.g, 0.985)) * ${FIRE_ENC.toFixed(2)};
    float h = vP.y, er = vP.z;
    // cooling eats the dim fringe first
    e = max(e * h - max(1.0 - h, 0.0) * 0.3, 0.0);
    float t = 1.0 - exp(-e);
    float gain = uFireGain;
    #ifdef uExposure
    gain *= fxExpK().y;
    #endif
    float sa = clamp((S.r - er) / max(1.0 - er, 0.05), 0.0, 1.0);
    float lit = min(S.b / max(S.r, 0.02), 1.2);
    vec3 smoke = (vL0.rgb * lit + vL1.rgb) * vCol.rgb;
    float cover = (vF.x > 1.5 ? smoothstep(0.02, 0.32, t) : smoothstep(0.02, 0.3, t)) * vF.w;
    float fk = 1.0 - fogK * 0.7;
    vec3 em = fireRamp(t * mix(0.6, 1.0, k));
    // overdriven flame burns out toward white
    if (e > 3.0) { float o = min(log2(e / 3.0), 3.0); em = em * (1.0 + o * 0.9) + vec3(em.r) * vec3(0.5, 0.42, 0.3) * o * o * 0.12; }
    em *= gain * k * fk;
    smoke = mix(smoke, uFog.rgb, fogK);
    float a = sa * k;
    float alpha = a + (1.0 - a) * cover * k;
    vec3 rgb = smoke * a * (1.0 - cover) + em;
    if (alpha + t * k < 0.004) discard;
    #if defined( TONE_MAPPING )
    float m = clamp(max(alpha, 0.5), 0.0, 1.0);
    gl_FragColor = vec4(fxOut(rgb / m) * m, alpha);
    #else
    gl_FragColor = vec4(rgb, alpha);
    #endif
    return;
  }
  gx = ex / uGrid; gy = ey / uGrid;
  vec3 A = textureGrad(uVolA, vUv.xy, gx, gy).rgb, B = textureGrad(uVolB, vUv.xy, gx, gy).rgb;
  #ifdef BLEND
  A = mix(A, textureGrad(uVolA, vUv.zw, gx, gy).rgb, vP.x); B = mix(B, textureGrad(uVolB, vUv.zw, gx, gy).rgb, vP.x);
  #endif
  float d = A.b;
  // erosion eats thin edges first, so puffs dissolve instead of just fading
  float er = vP.z;
  float a = clamp((d - er) / max(1.0 - er, 0.05), 0.0, 1.0);
  float front = clamp(0.874 + 0.124 * B.b - 0.187 * d, 0.0, 1.0);
  vec3 L = vL0.rgb * A.r + vL2.rgb * A.g + vL4.rgb * front + vL1.rgb * B.r + vL3.rgb * B.g + vec3(vL0.a, vL1.a, vL2.a) * B.b;
  if (vF.y > 0.0) { // airborne dust: thin, diffuse, with no hard rim
    vec2 o = vQ.xy * 2.0 - 1.0; float fall = 1.0 - smoothstep(0.1, 1.0, length(o));
    vec3 flatL = (vL0.rgb + vL1.rgb + vL2.rgb + vL3.rgb + vL4.rgb + vec3(vL0.a, vL1.a, vL2.a)) * 0.55;
    a = mix(a, a * (0.4 + 0.6 * a) * (0.5 + 0.5 * fall) * 1.2, vF.y);
    L = mix(L, flatL, vF.y * 0.45);
  }
  vec3 col = L * vCol.rgb;
  float alpha = a * k;
  vec3 em = vec3(0.0);
  if (vP.y < 0.0) { // light from within: denser folds glow harder and the billows keep their shape
    float fold = clamp((A.g + B.b + front) / max(3.0 * d, 0.15), 0.0, 1.0);
    em = vCol.rgb * (-vP.y) * uExposure * alpha * (0.35 + 1.1 * fold * fold) * (0.6 + 0.6 * d);
  }
  col = mix(col, uFog.rgb, fogK);
  em *= 1.0 - fogK;
  if (alpha + em.r + em.g < 0.003) discard;
  #if defined( TONE_MAPPING )
  vec3 o;
  if (em.r + em.g + em.b > 0.0) { float m = clamp(max(alpha, 0.35), 0.0, 1.0); o = fxOut((col * alpha + em) / m) * m; }
  else o = fxOut(col) * alpha;
  gl_FragColor = vec4(o, alpha);
  #else
  gl_FragColor = vec4(col * alpha + em, alpha);
  #endif
}`;

export class Volumes {
  constructor(ctx, max) {
    this.ctx = ctx; this.pool = new Pool(max); this.burning = 0;
    const hi = ctx.detail >= 2, T = ctx.tex; this.ff = T.fireFrames;
    this.mat = new THREE.ShaderMaterial({
      ...PREMUL, side: THREE.DoubleSide, vertexShader: VOL_VS, fragmentShader: VOL_FS, defines: hi ? { BLEND: 1 } : {},
      uniforms: { ...shared(ctx), uVolA: { value: T.volA }, uVolB: { value: T.volB }, uGrid: { value: new THREE.Vector2(...T.volGrid) }, uFireGain: { value: TUNE.fireGain ?? 1 },
        uFire: { value: T.fire }, uFlame: { value: T.flame }, uFlow: { value: T.fireFlow }, uFlowMap: { value: new THREE.Vector4(...this.ff.flow) } },
    });
    this.batch = new QuadBatch(max, { iPos: 4, iCol: 4, iA: 4, iB: 4, iC: 4, iM0: 4, iM1: 4, iR0: 4, iR1: 4, iE: 4 }, this.mat, 10);
    this.batch.mesh.name = 'fx:volumes';
    useGrab(ctx, this.batch.mesh, false, true);
    ctx.group.add(this.batch.mesh);
    this.keys = new Float32Array(max); this.idx = [];
  }
  get count() { return this.pool.count; }
  // seq: 'smoke' | 'wisp' for lit volumes; 'blast', 'ground', 'roll', 'column', 'flame', ... for fire (see FIRE)
  add(seq, x, y, z, life, s0, s1) {
    const p = this.pool.alloc(), r = this.ctx.rng;
    let F = FIRE[seq];
    if (Array.isArray(F)) F = FIRE[F[r.int(F.length)]];
    const f0 = F ? F.f0 : (VOL[seq] || VOL.smoke)[0], fn = F ? F.n : (VOL[seq] || VOL.smoke)[1];
    p.x = x; p.y = y; p.z = z; p.life = life; p.s0 = s0; p.s1 = s1; p.f0 = f0; p.fn = fn; p.seed = r() * 100;
    p.rot = r() * 6.283; p.spin = r.sym(0.4); p.flip = r() < 0.5 ? -1 : 1; p.grow = 2.5; p.fin = 0.08; p.fout = 0.55; p.drag = 1.5;
    if (F) {
      p.seq = F; p.fire = F.kind; p.heat = 1; p.fin = 0.02; p.fout = 0.3; p.r = p.g = p.b = 0.08; p.spin = r.sym(0.25); p.cover = F.cover;
      if (F.anchor) { p.upright = 1; p.rot = 0; p.spin = 0; }
      if (F.fps) { p.fps = F.fps; p.hold = r() * fn; }
    } else if (seq === 'smoke') p.hold = r() * 0.3;
    return p;
  }
  update(dt) {
    const L = this.pool.live, w = this.ctx.wind, t = this.ctx.time;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) { this.pool.kill(i); continue; }
      const k = Math.exp(-p.drag * dt);
      const wx = w[0] * p.wind, wy = w[1] * p.wind, wz = w[2] * p.wind;
      p.vx = wx + (p.vx - wx) * k; p.vy = wy + (p.vy - wy) * k - p.grav * dt; p.vz = wz + (p.vz - wz) * k;
      if (p.turb) { const s = p.seed; p.vx += Math.sin(t * 1.3 + s + p.y) * p.turb * dt; p.vy += Math.sin(t * 1.1 + s * 1.7 + p.z) * p.turb * 0.6 * dt; p.vz += Math.cos(t * 1.2 + s * 2.3 + p.x) * p.turb * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.y < p.floor) { p.y = p.floor; if (p.vy < 0) { p.vx *= 1.02; p.vz *= 1.02; p.vy *= -0.1; } }
      if (p.y > p.ceil) { p.y = p.ceil; if (p.vy > 0) p.vy = 0; }
    }
  }
  draw(cam) {
    const L = this.pool.live, B = this.batch, e = cam.matrixWorldInverse.elements, Lt = this.ctx.light;
    this.mat.uniforms.uFireGain.value = (TUNE.fireGain ?? 1) * (Lt.fireExp || Lt.exposure) * TUNE.emissiveGain;
    const idx = this.idx; idx.length = 0; let burning = 0;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.fire && p.heat > 0) burning++; if (p.age < 0) continue; this.keys[i] = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14] + p.bias; idx.push(i); }
    this.burning = burning;
    const K = this.keys; idx.sort((a, b) => K[a] - K[b]);
    const P4 = B.a.iPos, C = B.a.iCol, A = B.a.iA, Bb = B.a.iB, Cc = B.a.iC, M0 = B.a.iM0, M1 = B.a.iM1, R0 = B.a.iR0, R1 = B.a.iR1, E = B.a.iE;
    const FF = this.ff, rc = FF.rect, mp = FF.map, bx = FF.box;
    for (let n = 0; n < idx.length; n++) {
      const p = L[idx[n]], u = p.age / p.life, o = n * 4;
      const g = p.grow > 0 ? (1 - Math.exp(-p.grow * u)) / (1 - Math.exp(-p.grow)) : u;
      let a = p.a; if (u < p.fin) a *= u / p.fin; const fo = 1 - p.fout; let fade = 0; if (u > fo) { fade = (u - fo) / p.fout; a *= 1 - fade * fade * (3 - 2 * fade); }
      P4[o] = p.x; P4[o + 1] = p.y; P4[o + 2] = p.z; P4[o + 3] = p.s0 + (p.s1 - p.s0) * g;
      if (p.r1 >= 0) { C[o] = p.r + (p.r1 - p.r) * u; C[o + 1] = p.g + (p.g1 - p.g) * u; C[o + 2] = p.b + (p.b1 - p.b) * u; } else { C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; }
      C[o + 3] = a;
      A[o] = p.rot; A[o + 3] = p.aspect;
      Bb[o] = Math.min(0.95, p.erode * (0.3 + 0.7 * u) + (p.erode ? fade * 0.5 : 0)); Bb[o + 2] = p.flip; Bb[o + 3] = p.upright;
      Cc[o] = p.fire;
      if (p.fire) {
        let ff, i1;
        if (p.fps) { ff = (p.hold + p.age * p.fps) % p.fn; i1 = (Math.floor(ff) + 1) % p.fn; }
        else {
          // `warp` bends playback: below 1 the opening rushes by and the tail lingers
          const w = p.warp === 1 ? u : u ** p.warp;
          ff = Math.min(p.fn - 1.001, fireFrameAt(p.seq, FF.time, p.hold + (p.end - p.hold) * w)); i1 = Math.floor(ff) + 1;
        }
        const i0 = Math.floor(ff), q0 = (p.f0 + i0) * 4, q1 = (p.f0 + i1) * 4;
        for (let j = 0; j < 4; j++) { M0[o + j] = mp[q0 + j]; M1[o + j] = mp[q1 + j]; R0[o + j] = bx[q0 + j]; R1[o + j] = bx[q1 + j]; }
        const x0 = Math.min(rc[q0] - rc[q0 + 2], rc[q1] - rc[q1 + 2]), x1 = Math.max(rc[q0] + rc[q0 + 2], rc[q1] + rc[q1 + 2]);
        const y0 = Math.min(rc[q0 + 1] - rc[q0 + 3], rc[q1 + 1] - rc[q1 + 3]), y1 = Math.max(rc[q0 + 1] + rc[q0 + 3], rc[q1 + 1] + rc[q1 + 3]);
        E[o] = (x0 + x1) / 2; E[o + 1] = (y0 + y1) / 2; E[o + 2] = (x1 - x0) / 2; E[o + 3] = (y1 - y0) / 2;
        let h = p.heat * Math.max(0, 1 - p.cool * u);
        // clean fire dies back into its hottest folds as it fades
        if (p.fire === 2) { h *= 1 - 0.85 * fade; if (u < p.fin) h *= 0.5 + 0.5 * (u / p.fin); C[o + 3] = p.a * Math.min(1, (1 - fade) * 3) * (u < p.fin ? Math.min(1, 2 * u / p.fin) : 1); }
        A[o + 1] = ff - i0; A[o + 2] = h; Bb[o + 1] = p.seq.flow;
        // flow is stored in element units with y down
        Cc[o + 1] = mp[q0]; Cc[o + 2] = -mp[q0 + 1]; Cc[o + 3] = p.cover;
      } else {
        let f, f1;
        if (p.fps) { const ff = (p.hold + p.age * p.fps) % p.fn; const i0 = Math.floor(ff); f = p.f0 + ff; f1 = p.f0 + (i0 + 1) % p.fn; }
        else { const ff = Math.min(p.fn - 1.001, (p.hold + (p.end - p.hold) * u) * (p.fn - 1)); f = p.f0 + ff; f1 = Math.min(p.f0 + p.fn - 1, Math.floor(f) + 1); }
        A[o + 1] = f; A[o + 2] = -p.emis; Bb[o + 1] = f1; Cc[o + 1] = p.dust;
      }
    }
    B.n = idx.length; B.flush();
  }
  clear() { this.pool.clear(); this.burning = 0; this.batch.n = 0; this.batch.flush(); }
}

// ------------------------------------------------------------------ sprites
const SPR_VS = /* glsl */`
attribute vec4 iPos; attribute vec4 iAx; attribute vec4 iCol; attribute vec4 iA; attribute vec4 iB;
uniform vec2 uGrid; uniform float uPx;
varying vec2 vUv; varying vec4 vCol; varying vec4 vM; varying vec2 vQ; varying float vZ;
${LIGHT_GLSL}
${HASH_GLSL}
void main() {
  // iA: tile, rot, mode, add     iB: lit, aspect, glyph, minpx
  float mode = iA.z; vec2 q = position.xy; vec3 c = iPos.xyz; float s = iPos.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float vz = max(-(viewMatrix * vec4(c, 1.0)).z, 0.01);
  float alphaK = 1.0;
  // keep sub-pixel sprites stable by widening and dimming them
  float minS = uPx * vz * iB.w;
  if (s < minS) { alphaK = max(s / minS, 0.0); alphaK *= mix(1.0, alphaK, 0.5); s = minS; }
  vec3 wp;
  if (mode < 0.5) { // billboard
    float cs = cos(iA.y), sn = sin(iA.y); vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
    wp = c + (right * r.x + up * r.y * iB.y) * s;
  } else if (mode < 1.5) { // stretched along iAx (length in iAx.w), centred, facing camera around the axis
    vec3 ax = iAx.xyz; vec3 toC = normalize(cameraPosition - c); vec3 sd = cross(ax, toC); float l = length(sd); sd = l > 1e-4 ? sd / l : right;
    float hl = max(iAx.w, s);
    wp = c + ax * q.x * hl + sd * q.y * s;
  } else if (mode < 2.5) { // flat, normal = iAx.xyz
    vec3 n = iAx.xyz; vec3 t = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))); vec3 b = cross(n, t);
    float cs = cos(iA.y), sn = sin(iA.y); vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
    wp = c + (t * r.x + b * r.y * iB.y) * s;
  } else { // anchored streak: from c along iAx for iAx.w (full length), x=0 at c
    vec3 ax = iAx.xyz; vec3 mid = c + ax * iAx.w * 0.5; vec3 toC = normalize(cameraPosition - mid); vec3 sd = cross(ax, toC); float l = length(sd); sd = l > 1e-4 ? sd / l : right;
    wp = c + ax * (q.x * 0.5 + 0.5) * iAx.w + sd * q.y * s;
  }
  vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv;
  vec2 grid = iB.z > 0.5 ? vec2(8.0) : uGrid;
  vec2 cc = q * 0.5 + 0.5; vQ = q;
  vUv = (fxCell(iA.x, grid) + vec2(cc.x, 1.0 - cc.y) * 0.98 + 0.01) / grid;
  vec3 col = iB.x < 0.5 && iA.w > 0.5 ? fxWarm(iCol.rgb) : iCol.rgb;
  if (iB.x > 0.0) {
    vec3 ld; vec3 lc = fxLocal(c, ld);
    vec3 toC = normalize(cameraPosition - c);
    float back = pow(max(dot(-toC, uSunDir), 0.0), 4.0);
    vec3 L = (uSkyCol + uGndCol) * 0.5 + uSunCol * (0.55 + back * 1.5) + lc;
    col = mix(col * uExposure, col * L, iB.x);
  } else col *= uExposure;
  float fog = fxFogAt(c);
  vCol = vec4(col, iCol.a * alphaK * (1.0 - fog * 0.8) * smoothstep(0.05, 0.3, vz));
  vM = vec4(iA.w, iB.z, mode > 1.5 && mode < 2.5 ? 0.0 : min(s, 0.5), iA.x * 7.31);
}`;
const SPR_FS = /* glsl */`
uniform sampler2D uSpr; uniform sampler2D uGlyph; uniform float uTime;
varying vec2 vUv; varying vec4 vCol; varying vec4 vM; varying vec2 vQ; varying float vZ;
${GRAB_GLSL}
${OUT_GLSL}
${HASH_GLSL}
void main() {
  float m;
  if (vM.y > 1.5) { // glitter: a cloud of pixel-sized twinkling specks
    vec2 gp = vQ * 48.0 + vM.w; vec2 id = floor(gp), f = fract(gp) - 0.5;
    vec3 h = fxHash32(id);
    float px = max(length(fwidth(gp)), 1e-3), rad = max(0.12, px * 0.7);
    float d = length(f - (h.xy - 0.5) * 0.6);
    float rr = length(vQ), dens = (1.0 - smoothstep(0.3, 1.0, rr)) * 0.7;
    float tw = 0.35 + 0.65 * pow(max(0.5 + 0.5 * sin(uTime * (6.0 + h.x * 14.0) + h.y * 40.0), 0.0), 3.0);
    m = step(h.z, dens) * (1.0 - smoothstep(rad * 0.3, rad, d)) * tw * min(1.0, 0.3 / rad + 0.4);
    m = mix(m, dens * 0.12, smoothstep(0.6, 1.5, px));
  } else if (vM.y > 0.5) { vec2 g = texture2D(uGlyph, vUv).rg; m = g.r + g.g * 0.35; } else m = texture2D(uSpr, vUv).r;
  float a = m * vCol.a;
  if (vM.z > 0.08) a *= fxSoft(vZ, vM.z);
  if (a < 0.002) discard;
  float cover = clamp(a, 0.0, 1.0) * (1.0 - vM.x);
  #if defined( TONE_MAPPING )
  vec3 o = vM.x > 0.5 ? fxAdd(vCol.rgb * a) : fxOut(vCol.rgb) * a;
  #else
  vec3 o = vCol.rgb * a;
  #endif
  gl_FragColor = vec4(o, cover);
}`;

export const MODE = { bill: 0, axis: 1, flat: 2, beam: 3 };

export class Sprites {
  constructor(ctx, max) {
    this.ctx = ctx; this.pool = new Pool(max);
    this.mat = new THREE.ShaderMaterial({
      ...PREMUL, side: THREE.DoubleSide, vertexShader: SPR_VS, fragmentShader: SPR_FS,
      uniforms: { ...shared(ctx), uSpr: { value: ctx.tex.sprites }, uGlyph: { value: ctx.tex.glyphs }, uGrid: { value: new THREE.Vector2(...ctx.tex.sprGrid) }, uPx: ctx.uPx },
    });
    this.batch = new QuadBatch(max + 1500, { iPos: 4, iAx: 4, iCol: 4, iA: 4, iB: 4 }, this.mat, 30);
    this.batch.mesh.name = 'fx:sprites';
    useGrab(ctx, this.batch.mesh, false, true);
    ctx.group.add(this.batch.mesh);
    this.imm = 0;
  }
  get count() { return this.pool.count; }
  add(tile, x, y, z, life, s0, s1 = s0) {
    const p = this.pool.alloc();
    p.tile = typeof tile === 'string' ? SPR[tile] ?? 0 : tile; p.x = x; p.y = y; p.z = z; p.life = life; p.s0 = s0; p.s1 = s1;
    p.fin = 0; p.fout = 0.6; p.grow = 0; p.seed = this.ctx.rng() * 100; p.stretch = 0;
    return p;
  }
  glyph(x, y, z, life, s) { const p = this.add(this.ctx.rng.int(64), x, y, z, life, s); p.coll = 0; p.soft = 1; return p; }

  update(dt) {
    const L = this.pool.live, w = this.ctx.wind, t = this.ctx.time, C = this.ctx.col;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) { if (p.die) { const f = p.die; p.die = null; f(p, false); } this.pool.kill(i); continue; }
      if (p.hold) continue;
      if (p.drag) { const k = Math.exp(-p.drag * dt), wx = w[0] * p.wind, wy = w[1] * p.wind, wz = w[2] * p.wind; p.vx = wx + (p.vx - wx) * k; p.vy = wy + (p.vy - wy) * k; p.vz = wz + (p.vz - wz) * k; }
      else if (p.wind) { p.x += w[0] * p.wind * dt; p.z += w[2] * p.wind * dt; }
      p.vy -= p.grav * dt;
      if (p.turb) { const s = p.seed; p.vx += Math.sin(t * 2.1 + s + p.y * 2) * p.turb * dt; p.vy += Math.sin(t * 1.7 + s * 1.7 + p.z * 2) * p.turb * dt; p.vz += Math.cos(t * 1.9 + s * 2.3 + p.x * 2) * p.turb * dt; }
      if (p.flutter) { const s = p.seed + p.age * 5; p.vx += Math.sin(s) * p.flutter * dt; p.vz += Math.cos(s * 0.8) * p.flutter * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      let hit = false, nx = 0, ny = 1, nz = 0;
      if (p.coll && p.bounce > -1) {
        const h = C.contact(p.x, p.y, p.z, 0.01);
        if (h) { hit = true; nx = h.nx; ny = h.ny; nz = h.nz; p.x += nx * h.d; p.y += ny * h.d; p.z += nz * h.d; }
      } else if (p.y < p.floor) { hit = true; p.y = p.floor; }
      if (hit) {
        if (p.die) { const f = p.die; p.die = null; f(p, true); this.pool.kill(i); continue; }
        if (p.bounce < 0) { this.pool.kill(i); continue; }
        const vn = p.vx * nx + p.vy * ny + p.vz * nz;
        if (vn < 0) { const j = -(1 + p.bounce) * vn; p.vx = (p.vx + j * nx) * 0.8; p.vy = (p.vy + j * ny) * (ny > 0.5 ? 1 : 0.8); p.vz = (p.vz + j * nz) * 0.8; }
        if (p.bounce === 0 || (ny > 0.5 && Math.abs(p.vy) < 0.3 && p.grav > 0)) { p.vx = p.vy = p.vz = 0; p.hold = 1; p.spin = 0; if (p.mode === 1) { p.mode = 0; } }
      }
    }
  }

  // Immediate sprite for this frame only.
  put(tile, x, y, z, s, r, g, b, a, add = 1, mode = 0, ax = 0, ay = 1, az = 0, len = 0, rot = 0, lit = 0, aspect = 1, glyph = 0) {
    const B = this.batch; if (B.n >= B.max) return; const o = B.n++ * 4, A = B.a;
    A.iPos[o] = x; A.iPos[o + 1] = y; A.iPos[o + 2] = z; A.iPos[o + 3] = s;
    A.iAx[o] = ax; A.iAx[o + 1] = ay; A.iAx[o + 2] = az; A.iAx[o + 3] = len;
    A.iCol[o] = r; A.iCol[o + 1] = g; A.iCol[o + 2] = b; A.iCol[o + 3] = a;
    A.iA[o] = tile; A.iA[o + 1] = rot; A.iA[o + 2] = mode; A.iA[o + 3] = add;
    A.iB[o] = lit; A.iB[o + 1] = aspect; A.iB[o + 2] = glyph; A.iB[o + 3] = 0.75;
  }
  begin() { this.batch.n = 0; }
  draw() {
    const L = this.pool.live, t = this.ctx.time;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; if (p.age < 0) continue;
      const u = p.age / p.life, g = p.grow > 0 ? 1 - (1 - u) ** (1 + p.grow) : u;
      let a = p.a; if (u < p.fin) a *= u / p.fin; const fo = 1 - p.fout; if (u > fo) a *= 1 - (u - fo) / p.fout;
      if (p.flick) a *= 1 - p.flick * (0.5 + 0.5 * Math.sin(t * 40 + p.seed * 10) * Math.sin(t * 17 + p.seed));
      let r = p.r, gg = p.g, b = p.b;
      if (p.r1 >= 0) { r += (p.r1 - r) * u; gg += (p.g1 - gg) * u; b += (p.b1 - b) * u; }
      const s = p.s0 + (p.s1 - p.s0) * g;
      let tile = p.tile; if (p.soft && p.fps) tile = (p.tile + Math.floor(p.age * p.fps) * 7) % 64;
      if (p.mode === 1 && p.stretch) {
        const sp = Math.hypot(p.vx, p.vy, p.vz);
        if (sp > 1e-3) { const hl = Math.max(s, sp * p.stretch * 0.5), ix = p.vx / sp, iy = p.vy / sp, iz = p.vz / sp; this.put(tile, p.x - ix * hl * 0.7, p.y - iy * hl * 0.7, p.z - iz * hl * 0.7, s, r, gg, b, a, p.add, 1, ix, iy, iz, hl, 0, p.lit); continue; }
        this.put(tile === SPR.streak ? SPR.dot : tile, p.x, p.y, p.z, s * 1.5, r, gg, b, a, p.add, 0, 0, 1, 0, 0, 0, p.lit); continue;
      }
      this.put(tile, p.x, p.y, p.z, s, r, gg, b, a, p.add, p.mode, p.ax, p.ay, p.az, p.emis ? p.emis + (p.cool - p.emis) * g : 0, p.rot, p.lit, p.aspect, p.soft);
    }
    this.batch.flush();
  }
  clear() { this.pool.clear(); this.batch.n = 0; this.batch.flush(); }
}

// Terse setters used by effect recipes.
export const vel = (p, x, y, z) => { p.vx = x; p.vy = y; p.vz = z; return p; };
export const velv = (p, d, s = 1) => { p.vx = d[0] * s; p.vy = d[1] * s; p.vz = d[2] * s; return p; };
export const rgb = (p, c, k = 1) => { p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k; return p; };
export const rgb1 = (p, c, k = 1) => { p.r1 = c[0] * k; p.g1 = c[1] * k; p.b1 = c[2] * k; return p; };
// Fixed-axis sprite with half length (mode 1) or full length (mode 3).
export const axis = (p, d, l0, l1 = l0, mode = 1) => { p.mode = mode; p.ax = d[0]; p.ay = d[1]; p.az = d[2]; p.emis = l0; p.cool = l1; return p; };
export const flat = (p, n) => { p.mode = 2; p.ax = n[0]; p.ay = n[1]; p.az = n[2]; return p; };
