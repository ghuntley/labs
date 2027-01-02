// Pulverised stone in flight: soft clouds of powder from simulated flipbooks (dust.webp) and
// thousands of single grains flown on the GPU.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL } from './grab.js';
import { LIGHT_GLSL } from './light.js';
import { HASH_GLSL } from './compat.js';
import { AIR_FIELD_GLSL } from './haze.js';
import { clamp, makeRng } from './util.js';

export const DUST = { burst: [0, 16], burst2: [16, 16], jet: [32, 16], veil: [48, 8], trail: [56, 8] };

const LOCAL = /* glsl */`
vec3 fxFlash(vec3 p, float r2, out vec3 dir) {
  vec3 lc = fxLocalR(p, r2, dir); float lm = max(lc.r, max(lc.g, lc.b));
  return lc / (1.0 + lm / (${(TUNE.smokeLocalMax * 1.5).toFixed(2)} * uExposure));
}`;

const DUST_VS = /* glsl */`
attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iA; attribute vec4 iAx;
uniform vec4 uD; // gain, contrast, 0, 0
varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec3 vA; varying vec3 vK; varying vec2 vW;
${LIGHT_GLSL}
${AIR_FIELD_GLSL}
${HASH_GLSL}
${LOCAL}
vec2 tile(float f, vec2 c) { return (fxCell(f, vec2(8.0)) + vec2(c.x, 1.0 - c.y)) / 8.0; }
void main() {
  // iA: frame, next frame, rot, flip     iAx: axis and length (0 for a billboard)
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 c = iPos.xyz, R, U; float len = iPos.w, wid = iPos.w, k = 1.0;
  vec3 toC = normalize(cameraPosition - c);
  if (iAx.w > 0.0) {
    // stretched along an axis, anchored at its start
    R = iAx.xyz; vec3 sd = cross(R, toC); float l = length(sd); U = l > 1e-3 ? sd / l : up;
    len = iAx.w * 0.5; c += R * len; k = smoothstep(0.1, 0.45, l);
  } else { float cs = cos(iA.z), sn = sin(iA.z); R = right * cs + up * sn; U = up * cs - right * sn; }
  vec2 q = position.xy;
  vec3 wp = c + R * q.x * len + U * q.y * wid;
  vec4 mv = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mv;
  float zc = -(viewMatrix * vec4(c, 1.0)).z;
  vec2 t = vec2(q.x * (iAx.w > 0.0 ? 1.0 : iA.w), q.y * (iAx.w > 0.0 ? iA.w : 1.0)) * 0.49 + 0.5;
  vUv = uD.z > 0.5 ? vec4(t, t) : vec4(tile(floor(iA.x), t), tile(iA.y, t));
  vec3 T = iAx.w > 0.0 ? R : R * iA.w, B = iAx.w > 0.0 ? U * iA.w : U;
  vec3 ld; vec3 lc = fxFlash(c, 0.5 + wid * wid * 0.5, ld);
  vec3 air = fxAir(c).rgb;
  // key light: from above, leaning toward the sun and any flash nearby
  vec3 key = normalize(vec3(0.0, 1.0, 0.0) + uSunDir * 0.6 + ld * min(dot(lc, vec3(0.33)) * 4.0, 1.5));
  vW = vec2(dot(key, B), dot(key, T));
  float back = pow(max(dot(-toC, uSunDir), 0.0), 3.0);
  vA = air * uD.x * (0.75 + 0.5 * back) + lc * 0.5; vK = air * uD.x * uD.y + lc * 0.8;
  float fog = fxFogAt(c);
  vCol = vec4(iCol.rgb, iCol.a * k * smoothstep(0.3, 1.2 + wid * 1.3, zc) * (1.0 - fog * 0.7));
  vP = vec4(fract(iA.x), -mv.z, max(wid * 0.7, 0.1), 0.0);
}`;
const DUST_FS = /* glsl */`
uniform sampler2D tDust;
varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec3 vA; varying vec3 vK; varying vec2 vW;
${GRAB_GLSL}
${OUT_GLSL}
void main() {
  vec3 s = mix(texture2D(tDust, vUv.xy).rgb, texture2D(tDust, vUv.zw).rgb, vP.x);
  float a = s.r * vCol.a * fxSoft(vP.y, vP.z);
  if (a < 0.003) discard;
  float l = 0.5 + (s.g - 0.5) * vW.x + (s.b - 0.5) * vW.y;
  vec3 col = (vA + vK * l) * vCol.rgb;
  gl_FragColor = vec4(fxOut(col) * a, a);
}`;

class Cloud { constructor() { this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.age = 0; this.life = 1; this.s0 = this.s1 = 1; this.l0 = this.l1 = 0; this.ax = this.ay = this.az = 0; this.r = this.g = this.b = this.a = 1; this.drag = 2; this.grav = 0; this.rot = this.spin = 0; this.flip = 1; this.f0 = 0; this.fn = 1; this.fin = 0.05; this.fout = 0.6; this.grow = 3; this.follow = null; this.from = 0; this.floor = -Infinity; } }

export class Dust {
  constructor(ctx, max) {
    this.ctx = ctx; this.max = max; this.live = []; this.free = []; this.rr = 0; this.idx = [];
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: DUST_VS, fragmentShader: DUST_FS, uniforms: { ...shared(ctx), ...ctx.air.uniforms, tDust: { value: ctx.tex.dust }, uD: { value: new THREE.Vector4(1, 1, 0, 0) } } });
    this.batch = new QuadBatch(max, { iPos: 4, iCol: 4, iA: 4, iAx: 4 }, this.mat, 11);
    this.batch.mesh.name = 'fx:dust'; useGrab(ctx, this.batch.mesh, false, true); ctx.group.add(this.batch.mesh);
  }
  get count() { return this.live.length; }
  // o: {v, speed, life, s0, s1, color, k, a, drag, grav, delay, fin, fout, grow, axis, l0, l1, follow}
  add(kind, x, y, z, o = {}) {
    const r = this.ctx.rng; let p;
    if (this.live.length >= this.max) p = this.live[(this.rr = (this.rr + 1) % this.max)]; else { p = this.free.pop() || new Cloud(); this.live.push(p); }
    const S = DUST[kind === 'burst' && r() < 0.5 ? 'burst2' : kind] || DUST.burst;
    p.f0 = S[0]; p.fn = S[1]; p.x = x; p.y = y; p.z = z;
    const sp = o.speed ?? 1; p.vx = o.v ? o.v[0] * sp : 0; p.vy = o.v ? o.v[1] * sp : 0; p.vz = o.v ? o.v[2] * sp : 0;
    p.age = -(o.delay || 0); p.life = o.life ?? 2; p.s0 = o.s0 ?? 0.3; p.s1 = o.s1 ?? 1;
    const c = o.color || [0.6, 0.6, 0.6], k = o.k ?? 1; p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k;
    p.a = Math.min(1, (o.a ?? 0.5) * (this.ctx.fill || 1)); p.drag = o.drag ?? 2.5; p.grav = o.grav ?? 0.1;
    p.rot = r() * 6.283; p.spin = r.sym(0.25); p.flip = r() < 0.5 ? -1 : 1; p.fin = o.fin ?? 0.06; p.fout = o.fout ?? 0.65; p.grow = o.grow ?? 3; p.from = o.from ?? 0;
    p.floor = o.floor ?? -Infinity; p.follow = o.follow || null;
    if (o.axis) { p.ax = o.axis[0]; p.ay = o.axis[1]; p.az = o.axis[2]; p.l0 = o.l0 ?? 0.5; p.l1 = o.l1 ?? 1.5; } else { p.l0 = p.l1 = 0; }
    return p;
  }
  update(dt) {
    const L = this.live, w = this.ctx.wind;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.age += dt; if (p.age < 0) continue;
      if (p.age >= p.life) { p.follow = null; this.free.push(p); L[i] = L[L.length - 1]; L.pop(); continue; }
      if (p.follow) { p.follow(p, dt); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx = w[0] * 0.5 + (p.vx - w[0] * 0.5) * k; p.vy = p.vy * k - p.grav * dt; p.vz = w[2] * 0.5 + (p.vz - w[2] * 0.5) * k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.y < p.floor) { p.y = p.floor; if (p.vy < 0) p.vy = 0; }
    }
  }
  draw() {
    const B = this.batch, L = this.live;
    if (!L.length && !B.n) return;
    this.mat.uniforms.uD.value.set(TUNE.dustLight, TUNE.dustContrast, this.ctx.tex.fallback ? 1 : 0, 0);
    const e = (this.ctx.cam || this.ctx.R.camera).matrixWorldInverse.elements, idx = this.idx; idx.length = 0;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.age < 0) continue; p.key = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; idx.push(p); }
    idx.sort((a, b) => a.key - b.key);
    const P = B.a.iPos, C = B.a.iCol, A = B.a.iA, X = B.a.iAx;
    for (let n = 0; n < idx.length; n++) {
      const p = idx[n], u = p.age / p.life, o = n * 4, g = p.grow > 0 ? (1 - Math.exp(-p.grow * u)) / (1 - Math.exp(-p.grow)) : u;
      let a = p.a; if (u < p.fin) a *= u / p.fin; const fo = 1 - p.fout; if (u > fo) { const f = (u - fo) / p.fout; a *= 1 - f * f * (3 - 2 * f); }
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * g;
      C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; C[o + 3] = a;
      const f = Math.min(p.fn - 1.001, (p.from + (1 - p.from) * u) * (p.fn - 1)), f0 = Math.floor(f);
      A[o] = p.f0 + f; A[o + 1] = p.f0 + Math.min(p.fn - 1, f0 + 1); A[o + 2] = p.rot; A[o + 3] = p.flip;
      X[o] = p.ax; X[o + 1] = p.ay; X[o + 2] = p.az; X[o + 3] = p.l1 > 0 ? Math.max(0.01, p.l0 + (p.l1 - p.l0) * g) : 0;
    }
    B.n = idx.length; B.flush();
  }
  clear() { for (const p of this.live) { p.follow = null; this.free.push(p); } this.live.length = 0; this.batch.n = 0; this.batch.flush(); }
}

// ------------------------------------------------------------------ grains
const GRIT_VS = /* glsl */`
attribute vec4 iP; attribute vec4 iV; attribute vec4 iA; attribute vec4 iC;
uniform float uT; uniform float uPx; uniform vec4 uG; // shutter, gain, 0, 0
uniform vec4 uAmb; uniform vec4 uAmbBox; uniform vec3 uAmbC; uniform vec4 uAmbV; // suspended grit around the camera
varying vec4 vCol; varying vec3 vQ;
${LIGHT_GLSL}
${AIR_FIELD_GLSL}
${HASH_GLSL}
${LOCAL}
void main() {
  // iP: origin, birth   iV: velocity, life   iA: size, drag, gravity, floor   iC: colour, seed
  float seed = iC.w, t = uT - iP.w, life = iV.w;
  vec3 p, v; float a, size = iA.x; vec3 col = iC.rgb; vec4 air;
  vec3 h = vec3(fxHash(seed * 91.7), fxHash(seed * 37.1 + 3.0), fxHash(seed * 13.3 + 7.0));
  if (life < 0.0) { // suspended
    if (h.x > uAmb.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 box = uAmbBox.xyz; float ph = seed * 100.0;
    v = uAmbV.xyz * (0.5 + h.y) + vec3(0.0, -0.25 * h.z * h.z, 0.0);
    vec3 w = iP.xyz * box + v * uT + vec3(sin(uT * 0.7 + ph), sin(uT * 0.5 + ph * 1.3), cos(uT * 0.6 + ph * 0.7)) * 0.25;
    vec3 rel = mod(w - uAmb.xyz + box * 0.5, box) - box * 0.5; p = rel + uAmb.xyz;
    vec3 e3 = abs(rel) / (box * 0.5);
    air = fxAir(p);
    // suspended grit gathers in drifts
    float cl = sin(p.x * 0.9 + p.y * 0.7 + uT * 0.1) * sin(p.z * 0.8 - p.y * 0.5) + 0.5 * sin(p.x * 2.1 + p.z * 1.7 + p.y);
    a = (1.0 - smoothstep(0.7, 1.0, max(e3.x, max(e3.y, e3.z)))) * clamp(air.a * uAmbBox.w + uAmbV.w, 0.0, 1.0) * (0.25 + 0.75 * smoothstep(-0.7, 0.9, cl)) * 0.85;
    col = uAmbC; size = iA.x;
  } else {
    if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float k = max(iA.y, 0.05), ex = exp(-k * t);
    vec3 vt = vec3(0.0, -iA.z / k, 0.0);
    p = iP.xyz + vt * t + (iV.xyz - vt) * (1.0 - ex) / k; v = vt + (iV.xyz - vt) * ex;
    // fine powder wanders on the air
    float fl = smoothstep(1.5, 4.0, k) * min(t, 2.0) * 0.12;
    p += vec3(sin(t * 1.7 + seed * 50.0), sin(t * 1.3 + seed * 31.0), cos(t * 1.5 + seed * 77.0)) * fl;
    float u = t / life; a = (1.0 - smoothstep(0.45, 1.0, u)) * smoothstep(0.0, 0.03, t);
    a *= smoothstep(0.0, 0.12, p.y - iA.w);
    air = fxAir(p);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0); float z = -mv.z;
  if (z < 0.15 || a < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float px = uPx * z, s = max(size, px * 0.75), cov = clamp(size / s, 0.0, 1.0);
  // grains close to the lens swell out of focus
  float blur = smoothstep(2.2, 0.5, z); s = min(s * (1.0 + blur * 1.2), max(px * 4.0, s * 0.5)); cov /= 1.0 + blur * 4.0;
  vec2 sv = (mat3(viewMatrix) * v).xy; float sp = length(sv);
  vec2 ax = sp > 1e-3 ? sv / sp : vec2(1.0, 0.0);
  float st = min(sp * uG.x * 0.5, s * 3.0);
  float ang = seed * 40.0 + t * (h.y - 0.5) * 20.0;
  if (st < s * 0.3) ax = vec2(cos(ang), sin(ang));
  vec2 q = position.xy;
  mv.xy += ax * q.x * (s + st) + vec2(-ax.y, ax.x) * q.y * s * (0.6 + 0.4 * h.z);
  gl_Position = projectionMatrix * mv;
  vec3 ld; vec3 lc = fxFlash(p, 0.3, ld);
  // tumbling facets catch the light; some grains are dark
  float tw = 0.5 + 0.5 * sin(uT * (4.0 + h.y * 9.0) + seed * 90.0);
  float shade = h.z < 0.22 ? 0.25 : 0.55 + 0.85 * h.y * h.y + (h.z > 0.93 ? tw * tw * 1.0 : 0.0);
  vec3 toC = normalize(cameraPosition - p);
  float back = 1.0 + 0.6 * pow(max(dot(-toC, uSunDir), 0.0), 3.0);
  vec3 L = air.rgb * uG.y * back + lc * 1.2;
  vCol = vec4(col * L * shade, a * pow(cov, 0.9) * s / (s + st * 0.6) * smoothstep(0.3, 0.9, z));
  vQ = vec3(q, h.x + step(0.007, size) * step(blur, 0.3));
}`;
const GRIT_FS = /* glsl */`
varying vec4 vCol; varying vec3 vQ;
${OUT_GLSL}
void main() {
  float m;
  if (vQ.z >= 1.0) { // an angular fleck
    vec2 q = vQ.xy; float o = fract(vQ.z) * 0.5;
    float d = max(max(q.y + q.x * 0.3, -q.y * 0.8 + q.x * 0.6 - o * 0.3), max(-q.x - q.y * 0.5 + o * 0.4, q.x * 0.9 - q.y * 0.4));
    m = 1.0 - smoothstep(0.6, 0.85, d);
  } else m = clamp(1.3 - dot(vQ.xy, vQ.xy) * 1.3, 0.0, 1.0);
  float a = vCol.a * m; if (a < 0.01) discard;
  gl_FragColor = vec4(fxOut(vCol.rgb) * a, a * 0.9);
}`;

export class Grit {
  constructor(ctx, max, ambient) {
    this.ctx = ctx; this.max = max; this.amb = ambient; this.head = 0; this.used = 0; this.t = 0; this.until = -1; this.lo = Infinity; this.hi = -1;
    const v4 = () => ({ value: new THREE.Vector4() });
    this.U = { ...shared(ctx), ...ctx.air.uniforms, uT: { value: 0 }, uPx: ctx.uPx, uG: v4(), uAmb: v4(), uAmbBox: { value: new THREE.Vector4(10, 5, 10, 1.4) }, uAmbC: { value: new THREE.Vector3(0.7, 0.7, 0.7) }, uAmbV: v4() };
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, vertexShader: GRIT_VS, fragmentShader: GRIT_FS, uniforms: this.U });
    ctx.exposure?.bind(this.mat);
    // Suspended grains sit at the front of the buffer; thrown ones cycle through the rest.
    const B = this.batch = new QuadBatch(max + ambient, { iP: 4, iV: 4, iA: 4, iC: 4 }, this.mat, 12);
    B.mesh.name = 'fx:grit'; B.mesh.userData.noReflect = true;
    const r = makeRng(808);
    for (let i = 0; i < ambient; i++) {
      const o = i * 4, w = r() ** 4;
      B.a.iP.set([r(), r(), r(), 0], o); B.a.iV.set([0, 0, 0, -1], o); B.a.iA.set([0.0028 + w * 0.008, 0, 0, 0], o); B.a.iC.set([1, 1, 1, r()], o);
    }
    for (let i = ambient; i < max + ambient; i++) B.a.iV[i * 4 + 3] = 0;
    B.n = ambient; ctx.group.add(B.mesh); this.ambK = 0; this.full = true;
    B.mesh.onAfterRender = () => { this.full = false; this.lo = Infinity; this.hi = -1; };
  }
  get count() { return this.t < this.until ? this.used : 0; }

  one(x, y, z, vx, vy, vz, life, size, drag, grav, floor, c, k = 1, delay = 0) {
    const i = this.amb + this.head, o = i * 4, A = this.batch.a;
    this.head = (this.head + 1) % this.max; this.used = Math.min(this.max, this.used + 1);
    A.iP[o] = x; A.iP[o + 1] = y; A.iP[o + 2] = z; A.iP[o + 3] = this.t + delay;
    A.iV[o] = vx; A.iV[o + 1] = vy; A.iV[o + 2] = vz; A.iV[o + 3] = life;
    A.iA[o] = size; A.iA[o + 1] = drag; A.iA[o + 2] = grav; A.iA[o + 3] = floor;
    A.iC[o] = c[0] * k; A.iC[o + 1] = c[1] * k; A.iC[o + 2] = c[2] * k; A.iC[o + 3] = this.ctx.rng();
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
    this.until = Math.max(this.until, this.t + delay + life);
  }

  // A spray leaving `pos` along `dir` in a few jets. o: {speed, spread, size, life, box, floor, up, delay, heavy}
  spray(pos, dir, n, c, o = {}) {
    const ctx = this.ctx, R = ctx.rng; if (!ctx.on('particles')) return;
    // thin out when the buffer is churning
    const load = clamp(1.3 - (this.recent || 0) / this.max, 0.25, 1);
    n = Math.round(n * ctx.qp * load * (ctx.q?.handheld ? 0.6 : 1)); if (n < 1) return;
    this.recent = (this.recent || 0) + n;
    const sp = o.speed ?? 6, spread = o.spread ?? 0.5, sz = (o.size ?? 0.0055) * (ctx.qp < 1 ? 1 + (1 - ctx.qp) * 0.6 : 1), life = o.life ?? 1, box = o.box, heavy = o.heavy ?? 1;
    let fl = o.floor ?? ctx.floorAt(pos[0], pos[1] + 0.1, pos[2]); fl = isFinite(fl) ? fl + 0.005 : -1e5;
    const jets = clamp(Math.round(n / 40), 2, 9), J = [];
    for (let j = 0; j < jets; j++) J.push({ d: dir ? R.cone(dir, spread) : R.dir(), s: sp * R.range(0.5, 1.25), w: R.range(0.03, 0.2) });
    const d = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const w = R() ** 3 * heavy, loose = R() < 0.35, Jt = J[i % jets];
      if (loose) { if (dir) R.cone(dir, Math.min(1, spread * 1.5), d); else R.dir(d); } else R.cone(Jt.d, Jt.w, d);
      const s = (loose ? sp * 0.7 : Jt.s) * (0.25 + R() * 0.85 + w * 0.3);
      const x = pos[0] + (box ? R.sym(box[0] / 2) : R.sym(0.03)), y = pos[1] + (box ? R.sym(box[1] / 2) : R.sym(0.03)), z = pos[2] + (box ? R.sym(box[2] / 2) : R.sym(0.03));
      const size = sz * (0.5 + R() * 0.7 + w * 2.0);
      this.one(x, y, z, d[0] * s, d[1] * s + (o.up || 0), d[2] * s, (R.range(0.8, 2.4) * (1.25 - w * 0.5)) * life, size, 4.2 - Math.min(w, 1) * 3.4 + R() * 0.6, 0.6 + Math.min(w, 1.2) * 8, fl, c, R.range(0.8, 1.3), (o.delay || 0) + R() * (o.over || 0.03));
    }
  }

  // Suspended grit around the camera. k 0..1; `flat` adds a share regardless of the field.
  ambient(k, color, flat = 0) { this.ambK = k; this.U.uAmbV.value.set(0.15, -0.12, 0.08, flat); if (color) this.U.uAmbC.value.fromArray(color); }

  update(dt) {
    this.t += dt; this.recent = Math.max(0, (this.recent || 0) - dt * this.max * 0.5);
    const B = this.batch, ctx = this.ctx, live = this.t < this.until;
    if (!live && this.used) { this.used = 0; this.head = 0; for (let i = this.amb; i < this.max + this.amb; i++) B.a.iV[i * 4 + 3] = 0; this.full = true; }
    if (this.t > 3000 && !live) { this.t = 0; this.until = -1; }
    const n = this.amb + this.used;
    B.mesh.visible = (live || this.ambK > 0.01) && n > 0 && ctx.on('particles');
    if (!B.mesh.visible) return;
    B.geo.instanceCount = n; B.n = n;
    if (this.full || this.hi >= 0) {
      for (const k in B.attr) { const at = B.attr[k]; at.clearUpdateRanges(); if (!this.full) at.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); at.needsUpdate = true; }
    }
    this.U.uT.value = this.t;
    this.U.uG.value.set(TUNE.gritShutterSec * clamp(ctx.timeScale, 0.1, 1), TUNE.gritLight, 0, 0);
    const c = ctx.camPos, f = ctx.camFwd;
    this.U.uAmb.value.set(c[0] + f[0] * 3.5, c[1] + 0.4, c[2] + f[2] * 3.5, this.ambK);
  }
  clear() { this.until = -1; this.recent = 0; this.t = 0; if (this.used) { for (let i = this.amb; i < this.max + this.amb; i++) this.batch.a.iV[i * 4 + 3] = 0; this.used = 0; this.head = 0; this.full = true; } }
}
