// Particles, glows, beams and lightning.
import * as THREE from './three.js';
import { TX } from './mat.js';
import { E } from './env.js';

export class Particles {
  constructor(max = 2000, additive = true) {
    this.max = max; this.n = 0; this.p = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', this.a); g.setAttribute('iC', this.c); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { tS: { value: TX.sprite }, uAdd: { value: additive ? 1 : 0 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP; attribute vec4 iC; varying vec2 vUv; varying vec4 vC; void main(){ vUv = position.xy * .5 + .5; vC = iC;
vec4 v = viewMatrix * vec4(iP.xyz, 1.); v.xy += position.xy * iP.w; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D tS; uniform float uAdd; varying vec2 vUv; varying vec4 vC; void main(){ vec3 s = texture2D(tS, vUv).rgb;
if (uAdd > .5) gl_FragColor = vec4(vC.rgb * s.r * vC.a, 1.); else gl_FragColor = vec4(vC.rgb, s.g * vC.a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
  }
  emit(x, y, z, vx, vy, vz, life, size, col, o = {}) {
    if (this.p.length >= this.max) return;
    this.p.push({ x, y, z, vx, vy, vz, life, t: 0, s0: size, s1: o.s1 ?? size, c: col, a: o.a ?? 1, drag: o.drag || 0, g: o.g || 0 });
  }
  burst(pos, n, { speed = 5, life = 1, size = 0.2, col = [1, 0.7, 0.3], dir = null, spread = 1, ...o } = {}) {
    for (let i = 0; i < n; i++) {
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1; const l = Math.hypot(x, y, z) || 1, s = speed * (0.3 + Math.random() * 0.7);
      x = x / l * spread; y = y / l * spread; z = z / l * spread;
      if (dir) { x += dir[0]; y += dir[1]; z += dir[2]; }
      this.emit(pos.x, pos.y, pos.z, x * s, y * s, z * s, life * (0.5 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), col, o);
    }
  }
  update(dt) {
    const A = this.a.array, C = this.c.array; let k = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.t / p.life;
      A[k * 4] = p.x; A[k * 4 + 1] = p.y; A[k * 4 + 2] = p.z; A[k * 4 + 3] = p.s0 + (p.s1 - p.s0) * u;
      C[k * 4] = p.c[0]; C[k * 4 + 1] = p.c[1]; C[k * 4 + 2] = p.c[2]; C[k * 4 + 3] = p.a * Math.min(1, u * 10) * (1 - u);
      this.p[k++] = p;
    }
    this.p.length = k; this.g.instanceCount = k; this.a.needsUpdate = this.c.needsUpdate = true;
  }
  clear() { this.p.length = 0; this.g.instanceCount = 0; }
}

export function glow(color = [1, 1, 1], size = 1, k = 1) {
  const m = new THREE.Sprite(new THREE.ShaderMaterial({
    uniforms: { tS: { value: TX.sprite }, uC: { value: new THREE.Vector3(...color) }, uK: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform sampler2D tS; uniform vec3 uC; uniform float uK; varying vec2 vUv; void main(){ float r = length(vUv - .5) * 2.; float s = exp(-r * 6.) * .6 + exp(-r * 30.) * 3.; gl_FragColor = vec4(uC * s * uK * smoothstep(1., .7, r), 1.); }`,
  }));
  m.scale.setScalar(size); m.renderOrder = 21; return m;
}

// Camera-facing ribbons for lightning and beams.
export class Bolts {
  constructor(max = 4000) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.BufferGeometry();
    this.P = new Float32Array(max * 4 * 3); this.C = new Float32Array(max * 4 * 4); this.S = new Float32Array(max * 4);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) { idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); this.S.set([-1, 1, -1, 1], i * 4); }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.S, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aC; attribute float aS; varying vec4 vC; varying float vS; void main(){ vC = aC; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec4 vC; varying float vS; void main(){ float x = abs(vS); float core = exp(-x * x * 30.), halo = exp(-x * 4.) * .25 * (1. - x); gl_FragColor = vec4((vC.rgb * halo + mix(vC.rgb, vec3(1.), .6) * core) * vC.a, 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22;
    this.eye = new THREE.Vector3(); this.t1 = new THREE.Vector3(); this.t2 = new THREE.Vector3();
  }
  begin(eye) { this.n = 0; this.eye.copy(eye); }
  seg(a, b, w, c, k) {
    if (this.n >= this.max) return;
    const d = this.t1.subVectors(b, a), v = this.t2.subVectors(a, this.eye); d.cross(v).normalize().multiplyScalar(w);
    const i = this.n++ * 4;
    this.P.set([a.x - d.x, a.y - d.y, a.z - d.z, a.x + d.x, a.y + d.y, a.z + d.z, b.x - d.x, b.y - d.y, b.z - d.z, b.x + d.x, b.y + d.y, b.z + d.z], i * 3);
    for (let j = 0; j < 4; j++) this.C.set([c[0], c[1], c[2], k], (i + j) * 4);
  }
  bolt(a, b, w, c, k, { jag = 0.12, depth = 5, branch = 0.3, bow = null, R = Math.random } = {}) {
    let pts = [a.clone(), b.clone()];
    if (bow) pts = [a.clone(), a.clone().lerp(b, 0.5).add(bow), b.clone()];
    let amp = a.distanceTo(b) * jag;
    for (let d = 0; d < depth; d++) {
      const nx = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const m = pts[i].clone().lerp(pts[i + 1], 0.5); m.x += (R() - 0.5) * amp; m.y += (R() - 0.5) * amp; m.z += (R() - 0.5) * amp; nx.push(m, pts[i + 1]);
      }
      pts = nx; amp *= 0.55;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      this.seg(pts[i], pts[i + 1], w, c, k);
      if (branch && R() < branch * 0.15) {
        const e = pts[i].clone().add(b.clone().sub(a).multiplyScalar(0.25)).add(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(a.distanceTo(b) * 0.3));
        this.bolt(pts[i], e, w * 0.5, c, k * 0.6, { jag, depth: 3, branch: 0, R });
      }
    }
  }
  end() { this.g.setDrawRange(0, this.n * 6); this.g.attributes.position.needsUpdate = this.g.attributes.aC.needsUpdate = true; }
}

// Engine plume along +z.
export function plume(r, len, col = [0.5, 0.7, 1]) {
  const g = new THREE.CylinderGeometry(r * 1.6, r * 0.8, len, 20, 1, true); g.translate(0, len / 2, 0); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: E.uTime, tNoise: E.tNoise, uC: { value: new THREE.Vector3(...col) }, uK: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uK; uniform vec3 uC; uniform sampler2D tNoise; varying vec2 vUv; varying float vF;
void main(){ float n = texture2D(tNoise, vec2(vUv.x * 2., vUv.y - uTime * 3.)).g; float f = clamp(1. - vUv.y, 0., 1.); f *= f * vF * vF; gl_FragColor = vec4(uC * f * (.6 + .8 * n) * uK * 3., 1.); }` }));
  m.renderOrder = 20; return m;
}
