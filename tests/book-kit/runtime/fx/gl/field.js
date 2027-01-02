// Ambient particle fields (rain, snow, motes, splashes) animated entirely in the vertex shader.
// Descriptor: { kind, count, box:[x,y,z], size, sizeVar, len, color, color2, opacity, glow, sway, swayHz, blink, near }
// Live state: amount 0..1, offset (accumulated travel), vel, light, center, floor, fixed, shelter.
import * as THREE from '../../three.gl.js';
import { PREMUL, OUT_GLSL, tag } from './common.js';
import { Rand } from '../util.js';

export const FIELD = { rain: 0, snow: 1, mote: 2, ember: 3, leaf: 4, ash: 5, splash: 6, ripple: 7, streak: 8, firefly: 9 };

const VS = /* glsl */`
attribute vec4 aSeed; attribute vec4 aSeed2;
uniform vec3 uCenter; uniform vec3 uBox; uniform vec3 uOffset; uniform vec3 uVel; uniform vec3 uCol; uniform vec3 uCol2; uniform vec3 uLight;
uniform vec4 uP;      // size, sizeVar, len, opacity
uniform vec4 uM;      // sway, swayHz, blink, glow
uniform vec4 uS;      // amount, time, floor, px
uniform vec4 uL[4]; uniform vec4 uLC[4];
uniform vec3 uSh0[4]; uniform vec3 uSh1[4]; uniform float uShN; uniform vec4 uFog; uniform float uFixed;
varying vec2 vQ; varying vec4 vC; varying vec2 vX;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  float t = uS.y, ph = aSeed2.x * 6.2831;
  float on = clamp((uS.x - aSeed.w) * 12.0, 0.0, 1.0);
  float sz = uP.x * (1.0 + (aSeed2.y - 0.5) * 2.0 * uP.y);
  vec3 p; float a = on * uP.w; float life = 0.0;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 R = right * sz, U = up * sz;
#if KIND == 6 || KIND == 7
  float cyc = t * uM.y * (0.7 + 0.6 * aSeed2.z) + aSeed2.x * 10.0; life = fract(cyc); float id = floor(cyc);
  vec2 g = vec2(h(vec2(id, aSeed.x * 91.0)), h(vec2(aSeed.z * 57.0, id + 3.1)));
  vec2 xz = uCenter.xz + (mod(g * uBox.xz - uCenter.xz, uBox.xz) - 0.5 * uBox.xz);
  p = vec3(xz.x, uS.z, xz.y);
  vec2 e = abs(xz - uCenter.xz) / (0.5 * uBox.xz); a *= 1.0 - smoothstep(0.7, 1.0, max(e.x, e.y));
  #if KIND == 7
  float s = sz * (0.2 + 0.8 * sqrt(life)); R = vec3(s, 0.0, 0.0); U = vec3(0.0, 0.0, -s); p.y += 0.015;
  #else
  float s = sz * (0.5 + 0.7 * life); vec3 tc = cameraPosition - p; R = normalize(vec3(tc.z, 0.0, -tc.x) + 1e-5) * s; U = vec3(0.0, s * 0.7, 0.0); p.y += s * 0.7;
  #endif
#else
  float sp = 0.8 + 0.4 * aSeed2.z;
  vec3 w = aSeed.xyz * uBox + uOffset * sp;
  w.x += sin(t * uM.y * (0.6 + aSeed2.w) + ph) * uM.x; w.z += cos(t * uM.y * 0.8 * (0.6 + aSeed2.y) + ph * 1.7) * uM.x;
  w.y += sin(t * uM.y * 0.6 + ph * 2.3) * uM.x * 0.4;
  vec3 rel = mod(w - uCenter + 0.5 * uBox, uBox) - 0.5 * uBox;
  p = uCenter + rel;
  vec3 e = abs(rel) / (0.5 * uBox); a *= 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
  a *= step(uS.z, p.y);
  if (uM.z > 0.0) { float b = sin(t * uM.z * (0.5 + aSeed2.w) + ph * 3.0) * 0.5 + 0.5; a *= KIND == 9 ? smoothstep(0.45, 1.0, b) : 0.35 + 0.65 * b; }
#endif
  for (int i = 0; i < 4; i++) { if (float(i) >= uShN) break; if (all(greaterThan(p, uSh0[i])) && all(lessThan(p, uSh1[i]))) a = 0.0; }
  vec3 toC = cameraPosition - p; float dist = max(length(toC), 1e-3);
  float px = dist * uS.w;
#if KIND == 0 || KIND == 8
  vec3 v = uVel; float vl = max(length(v), 1e-3); vec3 ax = v / vl;
  vec3 sd = cross(ax, toC / dist); float sl = length(sd); sd = sl > 1e-3 ? sd / sl : right;
  float wd = max(sz, px * 0.9); a *= clamp(sqrt(sz / wd), 0.35, 1.0);
  R = sd * wd; U = ax * max(uP.z * vl * (0.7 + 0.6 * aSeed2.w), wd);
#elif KIND != 6 && KIND != 7
  float wd = max(sz, px * 1.1); a *= mix(1.0, (sz * sz) / (wd * wd), 0.6);
  #if KIND == 1
  // flakes close to the lens spread into soft discs
  float blur = clamp(1.0 - dist / 2.0, 0.0, 1.0); wd *= 1.0 + blur * 2.0; a *= 1.0 / (1.0 + blur * 4.0);
  #endif
  float an = ph + t * (aSeed2.w - 0.5) * 3.0; float c = cos(an), s = sin(an);
  vec3 r2 = right * c + up * s, u2 = up * c - right * s;
  #if KIND == 4 || KIND == 5
  R = r2 * wd * (0.25 + 0.75 * abs(sin(t * 2.0 + ph * 5.0))); U = u2 * wd;
  #else
  R = r2 * wd; U = u2 * wd;
  #endif
  #if KIND == 1 || KIND == 3
  float vl = length(uVel);
  if (uP.z > 0.0 && vl > 0.01) { vec3 ax = uVel / vl; vec3 sd = cross(ax, toC / dist); float sl = length(sd); if (sl > 1e-3) { R = sd / sl * wd; U = ax * (wd + vl * uP.z); } }
  #endif
#endif
  a *= smoothstep(0.15, 0.8, dist);
  vec3 L = uLight;
  for (int i = 0; i < 4; i++) { vec3 d = uL[i].xyz - p; float d2 = dot(d, d), rr = uL[i].w * uL[i].w; if (d2 < rr) { float k = 1.0 - d2 / rr; L += uLC[i].rgb * k * k / (d2 + 1.0); } }
  vec3 col = mix(uCol, uCol2, aSeed2.w * aSeed2.w);
  vC = vec4(uM.w > 0.0 ? col * uM.w : col * L, a);
  if (uFog.a > 0.0) vC.a *= exp(-uFog.a * dist);
  vQ = position.xy; vX = vec2(life, aSeed2.x);
  gl_Position = a > 0.002 ? projectionMatrix * viewMatrix * vec4(p + R * position.x + U * position.y, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FS = /* glsl */`
uniform vec4 uM; varying vec2 vQ; varying vec4 vC; varying vec2 vX;
${OUT_GLSL}
void main() {
  vec2 q = vQ; float r = length(q), m;
#if KIND == 0 || KIND == 8
  m = exp(-q.x * q.x * 2.5) * (1.0 - q.y * q.y) * (0.55 + 0.45 * q.y) * (0.6 + 0.4 * sin(q.y * 5.0 + vX.y * 40.0));
#elif KIND == 1
  m = smoothstep(1.0, 0.3, length(q * vec2(1.0, 1.0 + 0.3 * vX.y)));
#elif KIND == 4
  float w = 0.55 * (1.0 - q.y * q.y); m = smoothstep(w, w - 0.12, abs(q.x));
#elif KIND == 5
  m = smoothstep(0.9, 0.6, max(abs(q.x) * 1.2, abs(q.y)) + 0.2 * sin(q.x * 7.0 + vX.y * 30.0));
#elif KIND == 6
  float l = vX.x; vec2 c = vec2(q.x, q.y * 0.5 + 0.5); m = 0.0;
  for (int i = 0; i < 5; i++) { // droplets thrown up and out
    float fi = float(i), hsh = fract(sin(fi * 12.9 + vX.y * 78.2) * 437.5);
    float vx = (fi / 4.0 - 0.5) * 1.7 + (hsh - 0.5) * 0.4, vy = 2.2 + hsh * 1.6;
    vec2 d = c - vec2(vx * l, vy * l - 3.6 * l * l);
    m += exp(-(d.x * d.x * 160.0 + d.y * d.y * 60.0));
  }
  m = min(m, 1.0) * (1.0 - l) + exp(-(c.x * c.x * 8.0 + c.y * c.y * 30.0)) * 0.35 * (1.0 - l);
#elif KIND == 7
  float l = vX.x; m = (exp(-pow(abs(r - 0.8), 2.0) * 90.0) + 0.4 * exp(-pow(abs(r - 0.5), 2.0) * 90.0)) * (1.0 - l) * (1.0 - l) * (0.55 + 0.45 * q.y);
#else
  m = exp(-r * r * 6.0) * smoothstep(1.0, 0.7, r);
#endif
  float a = clamp(m * vC.a, 0.0, 1.0); if (a < 0.003) discard;
  if (uM.w > 0.0) { float pk = max(vC.r, max(vC.g, vC.b)); gl_FragColor = fxOut(vec3(0.0), 0.0, mix(vC.rgb, vec3(pk), m * m * 0.4) * a); }
  else gl_FragColor = fxOut(vC.rgb, a, vec3(0.0));
}`;

export class FieldMesh {
  constructor(f, U) {
    this.f = f; const n = Math.max(1, Math.round(f.count));
    const R = Rand(f.seed || 7), s1 = new Float32Array(n * 4), s2 = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) { s1[i] = R(); s2[i] = R(); }
    for (let i = 0; i < n; i++) s1[i * 4 + 3] = (i / n) * 0.92;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s1, 4)); g.setAttribute('aSeed2', new THREE.InstancedBufferAttribute(s2, 4));
    const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
    this.u = {
      uCenter: { value: V3() }, uBox: { value: V3().fromArray(f.box) }, uOffset: { value: V3() }, uVel: { value: V3() },
      uCol: { value: V3().fromArray(f.color || [1, 1, 1]) }, uCol2: { value: V3().fromArray(f.color2 || f.color || [1, 1, 1]) }, uLight: { value: V3() },
      uP: { value: new THREE.Vector4(f.size, f.sizeVar ?? 0.4, f.len || 0, f.opacity ?? 1) }, uM: { value: new THREE.Vector4(f.sway || 0, f.swayHz || 1, f.blink || 0, f.glow || 0) },
      uS: { value: V4() }, uL: { value: [V4(), V4(), V4(), V4()] }, uLC: { value: [V4(), V4(), V4(), V4()] },
      uSh0: { value: [V3(), V3(), V3(), V3()] }, uSh1: { value: [V3(), V3(), V3(), V3()] }, uShN: { value: 0 }, uFog: U.uFog, uFixed: { value: 0 },
    };
    (f.shelter || []).slice(0, 4).forEach((b, i) => { this.u.uSh0.value[i].set(b[0], b[1], b[2]); this.u.uSh1.value[i].set(b[3], b[4], b[5]); this.u.uShN.value = i + 1; });
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: FS, uniforms: this.u, defines: { KIND: FIELD[f.kind] ?? 2 } });
    this.mat.name = 'fx-field-' + f.kind;
    this.mesh = tag(new THREE.Mesh(g, this.mat), 26); this.mesh.name = 'fx:field';
  }
  sync(fx) {
    const f = this.f, u = this.u;
    this.mesh.visible = f.amount > 0.003 && !f.hidden; if (!this.mesh.visible) return;
    this.geo.instanceCount = Math.min(Math.round(f.count), Math.ceil(f.count * Math.min(1, f.amount / 0.92 + 0.01)));
    u.uCenter.value.fromArray(f.center); u.uOffset.value.fromArray(f.offset); u.uVel.value.fromArray(f.vel); u.uLight.value.fromArray(f.light);
    u.uS.value.set(f.amount, f.time || 0, Number.isFinite(f.floor) ? f.floor : -1e6, fx.ribbons.px);
    if (f.glow) u.uM.value.w = f.glow * fx.light.emit;
    const ls = [];
    if (!f.glow) {
      const c = f.center, near = (p, r) => Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]) < r + f.box[0] * 0.5;
      for (const l of fx.light.active) if (l.cur > 0 && near(l.pos, l.range)) ls.push({ p: l.pos, r: l.range, c: l.color, k: l.cur });
      for (const l of fx.light.scene) { const r = l.range || 20; if (near(l.pos, r)) ls.push({ p: l.pos, r, c: l.c, k: 1 }); }
      ls.sort((a, b) => (b.c[1] * b.k) - (a.c[1] * a.k));
    }
    for (let i = 0; i < 4; i++) {
      const l = ls[i];
      if (!l) { u.uL.value[i].w = 0; continue; }
      u.uL.value[i].set(l.p.x, l.p.y, l.p.z, l.r); const k = l.k / Math.PI * (f.catch ?? 1);
      u.uLC.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k, 0);
    }
  }
  get tris() { return this.mesh.visible ? this.geo.instanceCount * 2 : 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
