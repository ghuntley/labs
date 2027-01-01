// Rain, smoke, earth, spray and glow. Particles live on the CPU in small
// fixed pools and are drawn as instanced camera-facing quads.
import * as THREE from 'three';
import { COMMON, MAXL } from './shade.js';
import { rng } from '../rng.js';

const RAIN_V = /* glsl */`
${COMMON}
attribute vec4 seed;
uniform vec3 uBox, uVel; uniform float uAmt, uLen;
varying float vA; varying vec3 vCol; varying vec2 vQ;
void main() {
  vec3 vel = uVel * (0.8 + seed.w * 0.4);
  vec3 p = seed.xyz * uBox + vel * uTime;
  p = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
  float on = step(fract(seed.w * 91.7), uAmt);
  vec3 dir = normalize(vel);
  vec3 toC = cameraPosition - p; float d = length(toC); toC /= d;
  vec3 side = normalize(cross(dir, toC));
  float w = max(0.0035, d * 0.0007);
  vec3 wp = p + side * position.x * w + dir * position.y * uLen * (0.7 + seed.w * 0.6);
  vQ = position.xy;
  // Drops show by the light behind and around them.
  vec3 c = uSky * 1.1 + uFogCol * 1.0 + uGlowCol * 0.4;
  vec3 l; vec3 k = keyAt(p, l);
  c += k * (0.05 + 0.35 * pow(max(dot(-toC, l), 0.0), 6.0));
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    float r = uLPos[i].w; float dl = length(uLPos[i].xyz - p);
    float a = max(0.0, 1.0 - dl / r); c += uLCol[i] * a * a * 0.25;
  }
  vCol = c;
  // No rain under the shelter roof.
  float roof = step(abs(p.x), 1.5) * step(2.0, p.z) * step(p.z, 5.0) * step(p.y, 0.3);
  vA = on * (1.0 - roof) * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, d)) * min(1.0, 0.004 / w + 0.3);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const RAIN_F = `varying float vA; varying vec3 vCol; varying vec2 vQ;
void main(){ float a = vA * (1.0 - abs(vQ.x)) * (1.0 - abs(vQ.y)) * 0.38; gl_FragColor = vec4(vCol * a, 1.0); }`;

export function buildRain(U, scene, count) {
  const r = rng(5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = r();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4));
  g.instanceCount = count;
  const u = { ...U, uBox: { value: new THREE.Vector3(22, 14, 22) }, uVel: { value: new THREE.Vector3(1.5, -11, 0.5) }, uAmt: { value: 1 }, uLen: { value: 0.26 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: RAIN_V, fragmentShader: RAIN_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = 20; m.userData.noShadow = m.userData.noRefl = true;
  scene.add(m);
  return { mesh: m, u };
}

const P_V = /* glsl */`
attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iMisc;
varying vec2 vQ; varying vec4 vCol; varying vec3 vW; varying vec4 vMisc;
void main() {
  vQ = position.xy; vCol = iCol; vMisc = iMisc;
  float c = cos(iMisc.x), s = sin(iMisc.x);
  vec2 q = mat2(c, s, -s, c) * position.xy;
  q.y *= iMisc.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos.xyz + (right * q.x + up * q.y) * iPos.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
// iMisc: rotation, seed, kind (0 smoke, 1 glow, 2 clod, 3 streak), stretch
const P_F = /* glsl */`
${COMMON}
varying vec2 vQ; varying vec4 vCol; varying vec3 vW; varying vec4 vMisc;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float kind = floor(vMisc.z + 0.5);
  vec3 rd = vW - cameraPosition; float t = length(rd); rd /= t;
  if (kind == 1.0 || kind == 3.0) {
    float a = kind == 1.0 ? (exp(-r * 5.0) * 0.6 + exp(-r * 18.0) * 2.0 + max(0.0, 1.0 - r) * 0.08) * (1.0 - r) : (1.0 - r * r);
    float f = fogAmount(cameraPosition, rd, t);
    gl_FragColor = vec4(vCol.rgb * a * vCol.a * (1.0 - f * 0.7), 0.0);
    return;
  }
  if (kind == 2.0) {
    float lump = texture2D(uNoise, vQ * 0.3 + vMisc.y * 3.1).g;
    if (r + (lump - 0.5) * 1.2 > 0.75) discard;
    vec3 l; vec3 c = vCol.rgb * (uSky * 1.5 + min(keyAt(vW, l), vec3(2.0)) * 0.3);
    gl_FragColor = vec4(applyFog(c, vW) * vCol.a, vCol.a);
    return;
  }
  // kind 4: dense thrown earth; kind 5: fire.
  vec2 uv = vQ * 0.22 + vMisc.y * 7.31;
  float n = texture2D(uNoise, uv + uTime * 0.01).r * 0.65 + texture2D(uNoise, uv * 2.3 - uTime * 0.015).g * 0.35;
  if (kind == 5.0) {
    float e = clamp((1.0 - r) * 1.3 + (n - 0.5) * 1.2 - 0.15, 0.0, 1.0) * (1.0 - smoothstep(0.6, 1.0, r));
    vec3 fc = mix(vec3(0.5, 0.06, 0.01), vec3(1.0, 0.45, 0.12), e * e) * vCol.rgb * e * e * vCol.a;
    gl_FragColor = vec4(fc * (1.0 - fogAmount(cameraPosition, rd, t) * 0.6), 0.0);
    return;
  }
  bool earth = kind == 4.0;
  float a = earth ? (1.0 - smoothstep(0.3, 0.85, r + (n - 0.5) * 1.3)) : kind == 6.0 ? (1.0 - smoothstep(0.25, 0.95, r + (n - 0.5) * 1.2)) : (1.0 - smoothstep(0.15, 1.0, r + (n - 0.5) * 0.9));
  a *= vCol.a * (1.0 - smoothstep(0.8, 1.0, r)) * smoothstep(0.3, 2.5, t);
  if (a < 0.003) discard;
  // Screen-up for lighting, whatever the sprite's spin.
  float cs = cos(vMisc.x), sn = sin(vMisc.x);
  vec2 up = vec2(cs * vQ.x - sn * vQ.y, sn * vQ.x + cs * vQ.y);
  float relief = 0.75 + (n - 0.5) * 0.9 + up.y * 0.35;
  vec3 l; vec3 k = keyAt(vW, l);
  float back = pow(max(dot(rd, l), 0.0), 4.0);
  k = min(k, vec3(2.0));
  vec3 c = vCol.rgb * (uSky * 1.3 * relief + uFogCol * 0.5 + k * ((0.2 + 0.12 * up.y) * relief + back * 0.35));
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    float R = uLPos[i].w; float dl = length(uLPos[i].xyz - vW);
    float at = max(0.0, 1.0 - dl / R); c += vCol.rgb * min(uLCol[i], vec3(6.0)) * at * at * (earth ? 0.05 : 0.1);
  }
  c += uGlowCol * pow(max(dot(rd, uGlowDir), 0.0), 3.0) * (earth ? 0.08 : 0.3);
  float f = fogAmount(cameraPosition, rd, t);
  c = mix(c, fogColor(cameraPosition, rd, t), f * (earth ? 0.5 : kind == 6.0 ? 0.35 : 0.8));
  gl_FragColor = vec4(c * a, a);
}`;

export class Particles {
  constructor(U, scene, max = 900) {
    this.max = max; this.list = []; this.r = rng(99);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = ['iPos', 'iCol', 'iMisc'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: U, vertexShader: P_V, fragmentShader: P_F, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.userData.noShadow = true;
    scene.add(this.mesh);
    this.imm = [];
    this.scale = 1;
  }
  reset(seed = 99) { this.list.length = 0; this.imm.length = 0; this.r = rng(seed); }
  add(o) {
    if (this.list.length >= this.max - 60) { if (o.kind === 0 || !o.keep) return null; this.list.shift(); }
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, t: 0, s0: 0.5, s1: 1, c: [1, 1, 1], a: 1, kind: 0, drag: 0, grav: 0, rot: this.r() * 6.28, spin: 0, seed: this.r(), stretch: 1, fin: 0.1, wind: 0, ...o };
    this.list.push(p); return p;
  }
  n(k) { return Math.max(1, Math.round(k * this.scale)); }
  // Immediate sprite for this frame only.
  glow(x, y, z, s, c, a = 1, kind = 1, stretch = 1, rot = 0) { this.imm.push({ x, y, z, s, c, a, kind, stretch, rot, seed: 0.5 }); }

  update(dt, wind = 0) {
    const L = this.list; let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt; if (p.t >= p.life) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx = p.vx * dr + wind * p.wind * dt; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.floor !== undefined && p.y < p.floor) { if (p.kind === 2) continue; p.y = p.floor; p.vy = 0; }
      L[j++] = p;
    }
    L.length = j;
  }
  draw(cam) {
    const cp = cam.position;
    const items = [];
    for (const p of this.list) {
      const k = p.t / p.life;
      const fade = Math.min(1, k / p.fin) * (p.kind === 0 ? (1 - k) * (1 - k * 0.5) : p.kind === 6 ? Math.min(1, (1 - k) * 2.5) : p.kind === 4 ? 1 - k * k * k : 1 - k * k);
      const e = 1 - (1 - k) * (1 - k);
      items.push({ x: p.x, y: p.y, z: p.z, s: p.s0 + (p.s1 - p.s0) * e, c: p.c, a: p.a * fade, kind: p.kind, stretch: p.stretch, rot: p.rot, seed: p.seed });
    }
    for (const i of this.imm) items.push(i);
    this.imm.length = 0;
    for (const i of items) i.d = (i.x - cp.x) ** 2 + (i.y - cp.y) ** 2 + (i.z - cp.z) ** 2 - (i.kind === 1 ? 4 : 0);
    items.sort((a, b) => b.d - a.d);
    const n = Math.min(items.length, this.max);
    const [A, B, C] = this.a.map(a => a.array);
    for (let i = 0; i < n; i++) {
      const it = items[i], o = i * 4;
      A[o] = it.x; A[o + 1] = it.y; A[o + 2] = it.z; A[o + 3] = it.s;
      B[o] = it.c[0]; B[o + 1] = it.c[1]; B[o + 2] = it.c[2]; B[o + 3] = it.a;
      C[o] = it.rot; C[o + 1] = it.seed; C[o + 2] = it.kind; C[o + 3] = it.stretch;
    }
    for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    this.mesh.geometry.instanceCount = n;
  }

  // ----- recipes -----
  explosion(x, y, z, big = 1) {
    const r = this.r;
    const fl = this.flash ?? 1;
    if (fl > 0.02) this.add({ x, y: y + 1, z, kind: 1, life: 0.2, s0: 5 * big, s1: 7 * big, c: [6, 3, 1], a: fl, fin: 0.05, keep: true });
    for (let i = 0; fl > 0.02 && i < this.n(5 * big); i++) { // the flash of the charge inside the earth
      const a = r() * 6.28, s = r() * 1.2 * big;
      this.add({ x: x + Math.cos(a) * s, y: y + r.range(0.4, 1.8) * big, z: z + Math.sin(a) * s + 0.6, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: r.range(3, 9), drag: 3,
        kind: 5, life: r.range(0.25, 0.5), s0: 1.0 * big, s1: 2.0 * big, c: [2.2, 1.8, 1.6], a: 0.3 + 0.7 * fl, fin: 0.05, keep: true });
    }
    // Jets of earth thrown up in a fan, then the heavier column.
    const jets = this.n(7);
    for (let j = 0; j < jets; j++) {
      const a = r() * 6.28, tilt = r.range(0.05, 0.6), sp = r.range(11, 19) * big;
      const dx = Math.cos(a) * Math.sin(tilt), dz = Math.sin(a) * Math.sin(tilt) * 0.6, dy = Math.cos(tilt);
      for (let i = 0; i < 8; i++) {
        const f = 0.3 + i * 0.1;
        this.add({ x, y: y + 0.3, z, vx: dx * sp * f + r.range(-0.6, 0.6), vz: dz * sp * f, vy: dy * sp * f, grav: 7, drag: 1.5, kind: 4,
          life: r.range(1.3, 2.3), s0: 0.4 * big, s1: (1.6 - f * 0.8) * big * 1.2, c: [0.06, 0.048, 0.038], a: 0.85, spin: r.range(-1, 1), fin: 0.03, keep: true });
      }
    }
    for (let i = 0; i < this.n(12 * big); i++) {
      const a = r() * 6.28, s = r.range(1, 5) * big;
      this.add({ x: x + Math.cos(a) * 0.6, y: y + 0.4, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: r.range(1, 7) * big, grav: 1.5, drag: 1.8, kind: 4,
        life: r.range(1.8, 3.2), s0: 0.9 * big, s1: r.range(2.2, 3.4) * big, c: [0.08, 0.066, 0.052], a: 0.85, spin: r.range(-0.6, 0.6), fin: 0.04 });
    }
    for (let i = 0; i < this.n(10 * big); i++) {
      const a = r() * 6.28;
      this.add({ x, y: y + r.range(1, 5), z, vx: Math.cos(a) * 2.5, vz: Math.sin(a) * 2.5, vy: r.range(0.5, 2), drag: 0.8, wind: 0.5,
        life: r.range(5, 9), s0: 2 * big, s1: r.range(5, 8) * big, c: [0.16, 0.15, 0.14], a: 0.5, spin: r.range(-0.3, 0.3), fin: 0.12 });
    }
    for (let i = 0; i < this.n(30 * big); i++) {
      const a = r() * 6.28, s = r.range(1, 7) * big, sz = r.range(0.03, 0.11);
      this.add({ x, y: y + 0.5, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: r.range(6, 17) * big, grav: 14, kind: 2, life: 2.5, s0: sz, s1: sz, c: [0.08, 0.065, 0.05], floor: y - 1, fin: 0.01 });
    }
    for (let i = 0; fl > 0.3 && i < this.n(14 * big); i++) {
      const a = r() * 6.28, s = r.range(2, 10);
      this.add({ x, y: y + 0.8, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: r.range(4, 14), grav: 9, drag: 0.8, kind: 3, life: r.range(0.4, 1.2), s0: 0.06, s1: 0.02, c: [12, 5, 1.5], fin: 0.01 });
    }
  }
  splash(x, y, z, k = 1, col = [0.2, 0.17, 0.13]) {
    const r = this.r;
    for (let i = 0; i < this.n(8 * k); i++) this.add({ x, y, z, vx: r.range(-1.2, 1.2) * k, vz: r.range(-1.2, 1.2) * k, vy: r.range(1.5, 4) * k, grav: 12, kind: 2, life: 0.8, s0: 0.035 * k + 0.02, s1: 0.03, c: col, floor: y - 0.2, fin: 0.01 });
    this.add({ x, y: y + 0.2, z, vy: 2.2 * k, drag: 2.5, kind: 4, life: 0.7, s0: 0.15 * k, s1: 0.5 * k, c: col, a: 0.8, stretch: 1.5, rot: 0 });
    this.add({ x, y: y + 0.3, z, vy: 0.8 * k, drag: 2, life: 1.4, s0: 0.25 * k, s1: 0.9 * k, c: col, a: 0.4 });
  }
  puff(x, y, z, o = {}) { this.add({ x, y, z, vx: 0, vy: 0.3, vz: 0, drag: 1.5, wind: 0.4, life: 2.5, s0: 0.15, s1: 0.9, c: [0.5, 0.5, 0.5], a: 0.25, spin: 0.5, ...o }); }
  muzzle(x, y, z, k = 1) {
    this.add({ x, y, z, kind: 1, life: 0.07, s0: 0.9 * k, s1: 1.2 * k, c: [14, 8, 3], fin: 0.01, keep: true });
    for (let i = 0; i < 3; i++) this.puff(x, y, z, { vx: this.r.range(-0.3, 0.3), vy: this.r.range(0, 0.4), vz: this.r.range(-0.5, 0.1), s0: 0.1 * k, s1: 0.6 * k, a: 0.18 });
  }
}
