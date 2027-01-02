// GPU-driven ambient fields: rain with splashes and ripples, and drifting motes.
import * as THREE from '../vendor/three.module.min.js';
import { HASH_GLSL } from './compat.js';
import { QuadBatch, PREMUL, shared } from './batch.js';
import { OUT_GLSL } from './grab.js';
import { LIGHT_GLSL } from './light.js';
import { makeRng, clamp } from './util.js';

// Height of the highest surface around the camera, so rain stops on roofs and stays out of interiors.
class HeightField {
  constructor(ctx, n = 48, size = 32) {
    this.ctx = ctx; this.n = n; this.size = size; this.data = new Float32Array(n * n); this.cx = 1e9; this.cz = 0;
    this.tex = new THREE.DataTexture(this.data, n, n, THREE.RedFormat, THREE.FloatType); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.u = { value: new THREE.Vector4(0, 0, size, 0) };
  }
  update(c, force, fixedY) {
    const step = this.size / 4;
    if (!force && Math.abs(c[0] - this.cx) < step && Math.abs(c[2] - this.cz) < step) return;
    const cell = this.size / this.n; this.cx = Math.round(c[0] / cell) * cell; this.cz = Math.round(c[2] / cell) * cell;
    const x0 = this.cx - this.size / 2, z0 = this.cz - this.size / 2;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      let h = fixedY ?? this.ctx.col.roof(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell);
      this.data[j * this.n + i] = isFinite(h) ? h : -1e4;
    }
    this.tex.needsUpdate = true; this.u.value.set(x0, z0, this.size, 1);
  }
}

const HF = `uniform highp sampler2D uH; uniform vec4 uHB; uniform vec4 uShA[4]; uniform vec4 uShB[4];
float ground(vec2 p){ vec2 uv=(p-uHB.xy)/uHB.z; float g = (uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) ? -1e4 : textureLod(uH,uv,0.0).r;
  // moving shelters such as vehicles: A = centre xz, cos, sin; B = half extents, roof height
  for (int i = 0; i < 4; i++) { vec4 A = uShA[i], B = uShB[i]; if (B.w < 0.5) break; vec2 d = p - A.xy; vec2 l = vec2(d.x * A.z - d.y * A.w, d.x * A.w + d.y * A.z); if (abs(l.x) < B.x && abs(l.y) < B.y) g = max(g, B.z); }
  return g; }\n`;

const RAIN_VS = /* glsl */`
attribute vec4 iSeed;
uniform vec3 uC; uniform vec3 uBox; uniform vec3 uVel; uniform float uT; uniform vec4 uP; uniform vec3 uCol; uniform float uPx; uniform float uFollow;
varying vec4 vCol; varying vec2 vQ; varying float vZ;
${LIGHT_GLSL}
${HF}
void main() {
  // uP: width, streak seconds, intensity, time scale
  vec3 vel = uVel * (0.8 + 0.4 * iSeed.w);
  vec3 p = iSeed.xyz * uBox + vel * uT;
  p = mod(p - uC + uBox * 0.5, uBox) - uBox * 0.5 + uC;
  float g = ground(p.xz);
  vec3 dir = normalize(vel);
  float len = max(length(vel) * uP.y, uP.x * 3.0);
  vec3 toC = cameraPosition - p; float dist = length(toC); toC /= max(dist, 1e-4);
  vec3 sd = normalize(cross(dir, toC) + 1e-5);
  float w = max(uP.x, uPx * dist * 0.8), cov = clamp(uP.x / w, 0.15, 1.0);
  vec3 wp = p - dir * (position.y * 0.5 + 0.5) * len + sd * position.x * w;
  float edge = 1.0 - smoothstep(0.35, 0.5, max(abs(p.x - uC.x) / uBox.x, abs(p.z - uC.z) / uBox.z));
  if (uFollow < 0.5) edge = 1.0;
  float a = uP.z * cov * edge * smoothstep(0.3, 1.2, dist) * step(g, p.y) * (0.5 + 0.5 * fract(iSeed.w * 7.13));
  vec3 ld; vec3 lc = fxLocal(p, ld);
  // drops glint when backlit
  float back = 0.6 + 2.5 * pow(max(dot(-toC, ld), 0.0), 6.0);
  float sb = 0.5 + 1.5 * pow(max(dot(-toC, uSunDir), 0.0), 4.0);
  vec3 L = (uSkyCol * 1.2 + uSunCol * 0.35 * sb) + lc * back * 1.5;
  vCol = vec4(uCol * min(L * 1.3, vec3(1.2) * uExposure) + uCol * 0.04 * uExposure, a);
  vQ = position.xy; vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -mv.z;
  gl_Position = a > 0.002 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const RAIN_FS = /* glsl */`
varying vec4 vCol; varying vec2 vQ; varying float vZ;
${OUT_GLSL}
void main() {
  float x = 1.0 - abs(vQ.x); float y = vQ.y * 0.5 + 0.5;
  float a = x * x * (1.0 - smoothstep(0.2, 1.0, y)) * smoothstep(0.0, 0.1, y) * vCol.a;
  gl_FragColor = vec4(fxAdd(vCol.rgb * a), a * 0.15);
}`;

const SPLASH_VS = /* glsl */`
attribute vec4 iSeed;
uniform vec3 uC; uniform vec3 uBox; uniform float uT; uniform vec4 uP; uniform vec3 uCol;
varying vec4 vCol; varying vec3 vQ;
${LIGHT_GLSL}
${HF}
${HASH_GLSL}
float h1(float n){ return fxHash(mod(n, 4096.0) * 1.37); }
void main() {
  float per = 0.35 + iSeed.w * 0.4; float tt = uT / per + iSeed.x * 10.0; float cyc = floor(tt), u = fract(tt);
  vec2 r = vec2(h1(cyc * 1.7 + iSeed.y * 91.0), h1(cyc * 3.1 + iSeed.z * 57.0)) - 0.5;
  float S = min(uBox.x, 18.0);
  vec2 xz = uC.xz + r * S;
  float g = ground(xz);
  bool ripple = iSeed.y > 0.45;
  vec3 c = vec3(xz.x, g + 0.015, xz.y); vec3 wp; float s;
  if (ripple) { s = 0.03 + u * 0.12; wp = c + vec3(position.x, 0.0, position.y) * s; }
  else { s = 0.05 + 0.03 * iSeed.z; vec3 right = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]); wp = c + normalize(right + 1e-5) * position.x * s * 1.3 + vec3(0.0, (position.y * 0.5 + 0.5) * s * 1.4, 0.0); u = u * 2.2; }
  vec3 ld; vec3 lc = fxLocal(c, ld);
  float dist = length(cameraPosition - c);
  float a = uP.z * step(u, 1.0) * step(-9e3, g) * (1.0 - smoothstep(S * 0.3, S * 0.5, length(r * S)));
  vCol = vec4(uCol * min(uSkyCol * 1.4 + uSunCol * 0.4 + lc * 1.5, vec3(1.0) * uExposure) + uCol * 0.04 * uExposure, a);
  vQ = vec3(position.xy, ripple ? u : -u - 0.001);
  gl_Position = a > 0.002 ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const SPLASH_FS = /* glsl */`
varying vec4 vCol; varying vec3 vQ;
${OUT_GLSL}
void main() {
  float a;
  if (vQ.z >= 0.0) { float r = length(vQ.xy), u = vQ.z; float r1 = (r - 0.8) * 9.0, r2 = (r - 0.5) * 10.0; a = (exp(-r1 * r1) + 0.5 * exp(-r2 * r2)) * (1.0 - u) * 0.3; }
  else { float u = -vQ.z; vec2 q = vec2(vQ.x, vQ.y * 0.5 + 0.5); a = 0.0;
    for (int i = 0; i < 5; i++) { float f = float(i) / 4.0 - 0.5; vec2 d = vec2(f * 1.6 * (0.3 + u), (1.0 - abs(f)) * 3.2 * u - 3.6 * u * u + 0.1); a += (1.0 - smoothstep(0.03, 0.16, length((q - d) * vec2(1.0, 1.3)))); }
    a = min(a, 1.0) * (1.0 - u); }
  a *= vCol.a; if (a < 0.003) discard;
  gl_FragColor = vec4(fxAdd(vCol.rgb * a), 0.0);
}`;

function seedBatch(ctx, n, mat, order, seed = 1) {
  ctx.exposure?.bind(mat);
  const b = new QuadBatch(Math.max(1, n), { iSeed: 4 }, mat, order), r = makeRng(seed);
  for (let i = 0; i < n * 4; i++) b.a.iSeed[i] = r();
  b.n = n; b.flush(); ctx.group.add(b.mesh); return b;
}

export function rainField(ctx, o) {
  const follow = !o.pos || o.follow === true;
  const box = o.size || [o.extent, o.extent * 0.7, o.extent];
  const vol = box[0] * box[1] * box[2], ref = o.extent * o.extent * o.extent * 0.7;
  const n = Math.round(clamp(o.count * (follow ? 1 : clamp(vol / ref, 0.05, 1.5)) * ctx.qp * (o.density ?? 1), 50, 16000));
  const hf = new HeightField(ctx, ctx.detail >= 2 ? 48 : 24, follow ? Math.max(box[0], box[2]) * 1.5 : Math.max(box[0], box[2], 4));
  const U = { ...shared(ctx), uPx: ctx.uPx, uH: { value: hf.tex }, uHB: hf.u, uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) }, uVel: { value: new THREE.Vector3(0, -10, 0) }, uT: { value: 0 }, uP: { value: new THREE.Vector4(0.006, 0.045, 1, 1) }, uCol: { value: new THREE.Vector3(0.8, 0.9, 1) }, uFollow: { value: follow ? 1 : 0 }, uShA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) }, uShB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } };
  const rain = seedBatch(ctx, n, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: U, vertexShader: RAIN_VS, fragmentShader: RAIN_FS }), 29, 3);
  rain.mesh.name = 'fx:rain';
  const ns = o.splashes === false ? 0 : Math.round(o.splashCount * ctx.qp * (follow ? 1 : clamp(box[0] * box[2] / 300, 0.1, 1)));
  const spl = ns ? seedBatch(ctx, ns, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: U, vertexShader: SPLASH_VS, fragmentShader: SPLASH_FS }), 29, 5) : null;
  const obj = new THREE.Group(), thick = ctx.qp < 1 ? Math.min(1.5, (1 / Math.max(ctx.qp, 0.25)) ** 0.4) : 1;
  let first = true;
  return {
    object: obj, U,
    update(dt, c, vel, k, col, shelters) {
      for (let i = 0; i < 4; i++) { const s = shelters?.[i]; if (s) { U.uShA.value[i].set(s.x, s.z, Math.cos(s.yaw), Math.sin(s.yaw)); U.uShB.value[i].set(s.hx, s.hz, s.top, 1); } else U.uShB.value[i].w = 0; }
      const ctr = follow ? [c[0] + ctx.camFwd[0] * box[0] * 0.25, c[1] + box[1] * 0.15, c[2] + ctx.camFwd[2] * box[2] * 0.25] : c;
      if (follow || first) { hf.update(follow ? c : ctr, first, o.floorY); first = false; }
      U.uC.value.set(ctr[0], ctr[1], ctr[2]); U.uVel.value.set(vel[0], vel[1], vel[2]); U.uT.value = (U.uT.value + dt) % 3600;
      // In slow motion streaks shorten into beads.
      const ts = clamp(ctx.timeScale, 0.05, 1);
      U.uP.value.set((o.width || 0.005) * (1 + (1 - ts) * 1.5) * thick, (o.streak || 0.05) * (0.15 + 0.85 * ts), Math.min(k * thick, Math.max(k, 1.3)), ts);
      U.uCol.value.set(col[0], col[1], col[2]);
      rain.mesh.visible = k > 0.001; if (spl) spl.mesh.visible = k > 0.001;
    },
    dispose() { rain.dispose(); spl?.dispose(); hf.tex.dispose(); },
  };
}

// ---------------------------------------------------------------- motes (dust, ash, snow, bubbles, flies)
const MOTE_VS = /* glsl */`
attribute vec4 iSeed;
uniform vec3 uC; uniform vec3 uBox; uniform vec3 uVel; uniform float uT; uniform vec4 uP; uniform vec4 uQ; uniform vec3 uCol; uniform float uPx; uniform float uFollow; uniform vec2 uGrid; uniform float uTile;
varying vec4 vCol; varying vec2 vUv; varying float vAdd;
${LIGHT_GLSL}
${HASH_GLSL}
void main() {
  // uP: size, alpha, turbulence, additive     uQ: lit, twinkle, sway freq, spin
  float ph = iSeed.w * 100.0; float t = uT * uQ.z;
  vec3 sw = vec3(sin(t + ph) + 0.5 * sin(t * 2.3 + ph * 1.7), sin(t * 0.8 + ph * 2.1), cos(t * 1.1 + ph * 0.7) + 0.5 * sin(t * 1.9 + ph)) * uP.z;
  vec3 p = iSeed.xyz * uBox + uVel * (0.6 + 0.8 * fract(iSeed.w * 13.7)) + sw;
  vec3 rel = mod(p - uC + uBox * 0.5, uBox) - uBox * 0.5; p = rel + uC;
  vec3 e3 = abs(rel) / (uBox * 0.5); float edge = 1.0 - smoothstep(0.75, 1.0, max(e3.x, max(e3.y, e3.z)));
  vec4 mv = viewMatrix * vec4(p, 1.0); float z = max(-mv.z, 0.01);
  float s = uP.x * (0.5 + fract(iSeed.w * 31.3)); float ms = max(s, uPx * z * 1.2); float cov = (s * s) / (ms * ms);
  float an = uT * uQ.w * (fract(iSeed.w * 5.0) - 0.5) * 4.0 + ph; vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy;
  mv.xy += q * ms; gl_Position = projectionMatrix * mv;
  vec3 toC = normalize(cameraPosition - p); vec3 ld; vec3 lc = fxLocal(p, ld);
  float back = pow(max(dot(-toC, uSunDir), 0.0), 5.0);
  vec3 L = (uSkyCol + uGndCol) * 0.5 + uSunCol * (0.5 + 3.0 * back) + lc * (1.0 + 2.0 * pow(max(dot(-toC, ld), 0.0), 4.0));
  float tw = 1.0 - uQ.y * (0.5 + 0.5 * sin(uT * (1.0 + 3.0 * fract(iSeed.w * 3.3)) + ph));
  vCol = vec4(mix(uCol * uExposure, uCol * L, uQ.x), uP.y * edge * tw * max(cov, 0.08) * smoothstep(0.1, 0.5, z));
  vAdd = uP.w;
  vUv = (fxCell(uTile, uGrid) + vec2(position.x, -position.y) * 0.49 + 0.5) / uGrid;
}`;
const MOTE_FS = /* glsl */`
uniform sampler2D uSpr; varying vec4 vCol; varying vec2 vUv; varying float vAdd;
${OUT_GLSL}
void main() { float a = texture2D(uSpr, vUv).r * vCol.a; if (a < 0.003) discard;
  gl_FragColor = vAdd > 0.5 ? vec4(fxAdd(vCol.rgb * a), 0.0) : vec4(fxOut(vCol.rgb) * a, a * (1.0 - vAdd)); }`;

export function moteField(ctx, o) {
  const n = Math.max(4, Math.round(o.count * clamp(ctx.qp, 0.25, 1.4)));
  const U = { ...shared(ctx), uPx: ctx.uPx, uSpr: { value: ctx.tex.sprites }, uGrid: { value: new THREE.Vector2(...ctx.tex.sprGrid) }, uTile: { value: o.tile ?? 0 },
    uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...o.box) }, uVel: { value: new THREE.Vector3() }, uT: { value: (o.seed || 1) * 3.7 },
    uP: { value: new THREE.Vector4(o.size, o.alpha ?? 1, o.turb ?? 0.3, o.add ?? 1) }, uQ: { value: new THREE.Vector4(o.lit ?? 1, o.twinkle ?? 0, o.freq ?? 0.5, o.spin ?? 0) }, uCol: { value: new THREE.Vector3(1, 1, 1) }, uFollow: { value: 0 } };
  const b = seedBatch(ctx, n, new THREE.ShaderMaterial({ ...PREMUL, uniforms: U, vertexShader: MOTE_VS, fragmentShader: MOTE_FS }), 28, o.seed || 11);
  b.mesh.name = 'fx:motes';
  return {
    U, mesh: b.mesh,
    update(dt, c, k, col, vel) { U.uT.value += dt; U.uC.value.set(c[0], c[1], c[2]); U.uP.value.y = (o.alpha ?? 1) * k; U.uCol.value.set(col[0], col[1], col[2]); const v = vel || o.vel; if (v) { U.uVel.value.x += v[0] * dt; U.uVel.value.y += v[1] * dt; U.uVel.value.z += v[2] * dt; } b.mesh.visible = k > 0.001; },
    dispose() { b.dispose(); },
  };
}
