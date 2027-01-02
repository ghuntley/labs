// Billboard particles, plumes and drifting dust.
import * as THREE from './three.js';
import { ENV, FOG_GLSL } from './shade.js';

const VS = `attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iP; varying vec2 vUv; varying vec4 vCol; varying vec3 vWP; varying float vSeed;
void main(){ vUv = position.xy; vCol = iCol; vSeed = iP.z; float c = cos(iP.y), s = sin(iP.y);
  vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(1.0, iP.w)) * iP.x;
  vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += q; vWP = iPos; gl_Position = projectionMatrix * mv;
  vCol.a *= smoothstep(0.3, 2.5 + iP.x * 0.5, -mv.z); }`;
const FS = `${FOG_GLSL} uniform sampler2D uNoise; uniform float uAdd; varying vec2 vUv; varying vec4 vCol; varying vec3 vWP; varying float vSeed;
void main(){ float r = length(vUv); if (r > 1.0) discard;
  float n = texture2D(uNoise, vUv * 0.35 + vSeed).r * 0.65 + texture2D(uNoise, vUv * 0.8 + vSeed * 1.7).g * 0.35;
  float a = (1.0 - smoothstep(0.1, 1.0, r + (n - 0.5) * 0.7)) * vCol.a;
  if (uAdd > 0.5) { gl_FragColor = vec4(vCol.rgb * a * (0.5 + n), 1.0); return; }
  float lit = 0.65 + 0.5 * clamp(vUv.y * 0.5 + n, 0.0, 1.0);
  float fwd = pow(max(dot(normalize(vWP - cameraPosition), uSunDir), 0.0), 6.0); // sunlight scattered forward through the dust
  gl_FragColor = vec4(applyFog(vCol.rgb * lit + vCol.rgb * uSunCol * fwd * 0.25 * (1.0 - a * 0.5), vWP), a); }`;

class Pool {
  constructor(max, add) {
    this.max = max; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = { iPos: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), iCol: new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), iP: new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4) };
    for (const k in this.a) { this.a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    g.instanceCount = 0; this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...ENV, uAdd: { value: add ? 1 : 0 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 12 : 10;
  }
  spawn(o) { if (this.list.length < this.max) this.list.push({ vx: 0, vy: 0, vz: 0, life: 1, t: 0, s0: 1, s1: 2, r: 1, g: 1, b: 1, a: 1, drag: 0, grav: 0, rot: Math.random() * 6.28, spin: 0, seed: Math.random(), st: 1, fin: 0.1, ...o }); }
  update(dt, wind) {
    const L = this.list, P = this.a.iPos.array, C = this.a.iCol.array, Q = this.a.iP.array; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt; if (p.t >= p.life) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx = p.vx * d + (p.wind ? wind.x * dt * p.wind : 0); p.vy = p.vy * d - p.grav * dt; p.vz = p.vz * d + (p.wind ? wind.z * dt * p.wind : 0);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      L[n] = p; const u = p.t / p.life;
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      C[n * 4] = p.r; C[n * 4 + 1] = p.g; C[n * 4 + 2] = p.b; C[n * 4 + 3] = p.a * Math.min(1, u / p.fin) * (1 - u) * (1 - u * 0.3);
      Q[n * 4] = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)); Q[n * 4 + 1] = p.rot; Q[n * 4 + 2] = p.seed; Q[n * 4 + 3] = p.st;
      n++;
    }
    L.length = n; this.g.instanceCount = n;
    for (const k in this.a) this.a[k].needsUpdate = true;
  }
}

// Endless field of motes wrapped around the camera.
function motes(count, box) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random();
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...ENV, uBox: { value: new THREE.Vector3(...box) }, uOff: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector4(1, 1, 1, 0) }, uSize: { value: new THREE.Vector2(1, 1) }, uGround: { value: 0 } },
    vertexShader: `attribute vec4 iS; uniform vec3 uBox, uOff; uniform vec2 uSize; uniform float uGround; uniform float uTime; varying vec2 vUv; varying float vA; varying float vSeed; varying vec3 vWP;
      void main(){ vec3 p = iS.xyz * uBox + uOff * (0.6 + iS.w * 0.8); p.y += sin(uTime * 0.7 + iS.x * 40.0) * 0.3;
        vec3 c = cameraPosition; p.xz = mod(p.xz - c.xz + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5 + c.xz; p.y = uGround + mod(p.y, uBox.y);
        float sz = uSize.x * (0.4 + iS.w * 1.2); vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * sz * vec2(uSize.y, 1.0);
        vUv = position.xy; vSeed = iS.w * 7.0; vWP = p; float e = length(p.xz - c.xz) / (uBox.x * 0.5);
        vA = (1.0 - smoothstep(0.6, 1.0, e)) * smoothstep(0.5, 3.0 + sz, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${FOG_GLSL} uniform sampler2D uNoise; uniform vec4 uCol; varying vec2 vUv; varying float vA; varying float vSeed; varying vec3 vWP;
      void main(){ float r = length(vUv); float n = texture2D(uNoise, vUv * 0.3 + vSeed).r; float a = (1.0 - smoothstep(0.0, 1.0, r + (n - 0.5) * 0.6)) * vA * uCol.a; if (a < 0.003) discard; gl_FragColor = vec4(applyFog(uCol.rgb, vWP), a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
  return mesh;
}

export function plume(radius, length, col = [1, 0.6, 0.3], core = [1, 0.95, 0.85]) {
  const g = new THREE.CylinderGeometry(radius, radius * 1.3, length, 20, 8, true).translate(0, -length / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: ENV.uTime, uNoise: ENV.uNoise, uA: { value: new THREE.Color(...col) }, uB: { value: new THREE.Color(...core) }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime, uK; uniform sampler2D uNoise; uniform vec3 uA, uB; varying vec2 vUv; varying float vF;
      void main(){ float t = 1.0 - vUv.y; float n = texture2D(uNoise, vec2(vUv.x * 2.0, t * 0.8 - uTime * 3.0)).r;
        float body = (1.0 - smoothstep(0.0, 0.9, t + (n - 0.5) * 0.5)); float f = pow(clamp(vF, 0.0, 1.0), 2.5);
        float dia = 0.8 + 0.4 * sin(t * 40.0) * (1.0 - t);
        vec3 c = mix(uA * 2.2, uB * 5.0, pow(f, 4.0) * (1.0 - t) * (1.0 - t)) * body * f * dia * (0.6 + n * 0.8);
        gl_FragColor = vec4(c * uK, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 13; mesh.frustumCulled = false;
  return mesh;
}

let glowTex;
export function glow(color, size, k = 1) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.renderOrder = 14; return s;
}

// A cheap stand-in for volumetric light: soft sheets of glow along the rays entering a window.
export function shafts(x0, x1, y0, y1, z, dir, color, k = 0.05) {
  const pos = [], uv = [], idx = [], d = dir.clone().negate().normalize(), len = Math.min(8, y1 / Math.max(0.2, -d.y));
  const quad = (a, b) => { const i = pos.length / 3; for (const [p, t, u] of [[a, 0, 0], [b, 0, 1], [a, 1, 0], [b, 1, 1]]) { pos.push(p[0] + d.x * len * t, p[1] + d.y * len * t, p[2] + d.z * len * t); uv.push(u, t); } idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
  const n = Math.max(2, Math.round((x1 - x0) / 0.8));
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; quad([x, y0, z], [x, y1, z]); }
  for (let j = 0; j <= 3; j++) { const y = y0 + ((y1 - y0) * j) / 3; quad([x0, y, z], [x1, y, z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uNoise: ENV.uNoise, uTime: ENV.uTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying vec3 vW; void main(){ float e = sin(vUv.x * 3.1416) * (1.0 - vUv.y) * smoothstep(0.0, 0.1, vUv.y); float n = texture2D(uNoise, vW.xz * 0.3 + vW.y * 0.2 + uTime * 0.01).r; float near = smoothstep(0.3, 1.5, distance(vW, cameraPosition)); gl_FragColor = vec4(uC * e * (0.5 + n) * near * step(0.0, vW.y), 1.0); }' }));
  m.renderOrder = 11; m.frustumCulled = false; return m;
}

const R = (a = 1) => (Math.random() - 0.5) * 2 * a;
export class Fx {
  constructor(k = 1) {
    this.k = k; this.group = new THREE.Group();
    this.smoke = new Pool(Math.round(700 * k), false); this.fire = new Pool(Math.round(500 * k), true);
    this.dust = motes(Math.round(90 * k) + 10, [70, 7, 70]); this.grit = motes(Math.round(500 * k) + 20, [30, 8, 30]);
    this.group.add(this.smoke.mesh, this.fire.mesh, this.dust, this.grit);
    this.wind = new THREE.Vector3(-3, 0, 1); this.tint = new THREE.Color(0.5, 0.3, 0.2); this.light = 1;
  }
  clear() { this.smoke.list.length = this.fire.list.length = 0; this.dust.visible = this.grit.visible = false; }
  setDust(amount, col) {
    this.tint.copy(col);
    for (const [m, a, s, st] of [[this.dust, 0.10, 4, 1.6], [this.grit, 0.5, 0.025, amount > 1.5 ? 8 : 2]]) {
      m.visible = amount > 0.05; const u = m.material.uniforms; u.uCol.value.set(col.r, col.g, col.b, Math.min(0.8, a * amount)); u.uSize.value.set(s * (amount > 1.5 && s < 1 ? 1.6 : 1), st);
    }
  }
  n(c) { return Math.max(1, Math.round(c * this.k)); }
  puff(x, y, z, o = {}) {
    const c = o.col || this.tint, s = o.s || 1, sp = o.sp || 1;
    for (let i = 0, n = this.n(o.n || 4); i < n; i++) this.smoke.spawn({ x: x + R(0.3 * s), y: y + Math.random() * 0.3 * s, z: z + R(0.3 * s), vx: R(sp) + (o.vx || 0), vy: Math.random() * sp + (o.vy || 0), vz: R(sp) + (o.vz || 0), life: (o.life || 1.6) * (0.7 + Math.random() * 0.6), s0: 0.3 * s, s1: 1.3 * s, r: c.r, g: c.g, b: c.b, a: o.a ?? 0.35, drag: 1.5, wind: o.wind ?? 0.4, spin: R(0.6), grav: o.grav || 0 });
  }
  sparks(x, y, z, n = 12, col = [6, 3, 1], sp = 4) {
    for (let i = 0, m = this.n(n); i < m; i++) this.fire.spawn({ x, y, z, vx: R(sp), vy: Math.random() * sp, vz: R(sp), life: 0.3 + Math.random() * 0.5, s0: 0.035, s1: 0.015, r: col[0], g: col[1], b: col[2], grav: 6, fin: 0.01, st: 2 });
  }
  flame(x, y, z, s = 0.2, col = [5, 2.2, 0.6]) {
    this.fire.spawn({ x: x + R(s * 0.3), y, z: z + R(s * 0.3), vx: R(0.1), vy: 0.6 + Math.random() * 0.6 * s * 4, vz: R(0.1), life: 0.25 + Math.random() * 0.25, s0: s, s1: s * 0.3, r: col[0], g: col[1], b: col[2], a: 0.8, st: 1.4, rot: 0 });
  }
  burst(x, y, z, s = 1, col = [6, 2.5, 0.7]) {
    for (let i = 0, m = this.n(24); i < m; i++) { const d = new THREE.Vector3(R(), R(), R()).normalize().multiplyScalar(Math.random() * 8 * s); this.fire.spawn({ x, y, z, vx: d.x, vy: d.y, vz: d.z, life: 0.5 + Math.random() * 0.8, s0: 1.5 * s, s1: 4 * s, r: col[0], g: col[1], b: col[2], drag: 2.5, fin: 0.02 }); }
    for (let i = 0, m = this.n(16); i < m; i++) this.smoke.spawn({ x, y, z, vx: R(5 * s), vy: R(5 * s), vz: R(5 * s), life: 2 + Math.random() * 2, s0: 2 * s, s1: 6 * s, r: 0.08, g: 0.07, b: 0.06, a: 0.6, drag: 1.5, fin: 0.2 });
  }
  jet(x, y, z, dx, dy, dz, s = 1, col = [0.9, 0.95, 1]) {
    for (let i = 0, m = this.n(6); i < m; i++) { const v = 6 + Math.random() * 10; this.smoke.spawn({ x, y, z, vx: (dx + R(0.25)) * v * s, vy: (dy + R(0.25)) * v * s, vz: (dz + R(0.25)) * v * s, life: 0.6 + Math.random() * 1.2, s0: 0.3 * s, s1: 3 * s, r: col[0], g: col[1], b: col[2], a: 0.5, drag: 1.2, fin: 0.05 }); }
  }
  update(dt, groundY = 0) {
    this.smoke.update(dt, this.wind); this.fire.update(dt, this.wind);
    for (const m of [this.dust, this.grit]) if (m.visible) { m.material.uniforms.uOff.value.addScaledVector(this.wind, dt); m.material.uniforms.uGround.value = groundY - 0.5; }
  }
}
