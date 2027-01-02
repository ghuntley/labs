// Particles: fire, smoke, weather, light shafts and one-shot bursts.
import * as THREE from './three.js';
import { G, fogU } from './materials.js';

const PVS = `attribute vec4 aCol; attribute vec4 aSR; varying vec4 vC; varying vec2 vUv; varying float vSeed; varying float vK;
#include <common>
#include <fog_pars_vertex>
void main(){ vC = aCol; vUv = uv; vSeed = aSR.z; vK = aSR.w;
  vec4 mvPosition = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float c = cos(aSR.y), s = sin(aSR.y); vec2 o = position.xy * aSR.x; if (aSR.w > 0.0) o *= vec2(0.8, 1.5);
  mvPosition.xy += mat2(c, s, -s, c) * o;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const PFS = `uniform sampler2D uNoise; uniform float uAdd; uniform float uTime; varying vec4 vC; varying vec2 vUv; varying float vSeed; varying float vK;
#include <common>
#include <fog_pars_fragment>
void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float n = texture2D(uNoise, vUv * 0.6 + vSeed * 7.0).r;
  float a = (1.0 - smoothstep(0.1, 1.0, r + (n - 0.5) * 0.7)) * (1.0 - smoothstep(0.8, 1.0, r)) * vC.a; vec3 col = vC.rgb;
  if (vK > 0.0) { // a tongue of flame, eaten away from the tip as it rises
    float h = vUv.y; vec2 w = vec2(vUv.x * 0.5 + vSeed * 9.0, vUv.y * 0.35 - uTime * 0.9 - vSeed * 3.0);
    float t = texture2D(uNoise, w).g * 0.65 + texture2D(uNoise, w * 2.3 + 0.4).r * 0.35;
    float body = 1.0 - abs(q.x + (t - 0.5) * 0.5 * h) * 2.0 / max(0.05, (1.0 - h * 0.85));
    body *= smoothstep(0.0, 0.25, h) * (1.0 - smoothstep(0.7, 1.0, h));
    float f = clamp(body * 1.3 - (t - 0.25) * (0.6 + vK * 1.6) - 0.1, 0.0, 1.0);
    a = smoothstep(0.0, 0.5, f) * vC.a; col *= mix(vec3(0.7, 0.35, 0.2), vec3(1.2, 1.5, 2.2), f * f);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#ifdef USE_FOG
  vec3 keep = gl_FragColor.rgb;
#endif
#include <fog_fragment>
#ifdef USE_FOG
  if (uAdd > 0.5) gl_FragColor.rgb = keep * (1.0 - clamp(length(vFogW) / 150.0, 0.0, 1.0));
#endif
}`;

class Pool {
  constructor(max, add) {
    this.max = max; this.list = [];
    const g = new THREE.PlaneGeometry(1, 1);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sr = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCol', this.col); g.setAttribute('aSR', this.sr);
    const m = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, fog: true, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...fogU, uNoise: G.uNoise, uTime: G.uTime, uAdd: { value: add ? 1 : 0 } } });
    m.userData.reactive = add ? true : 0.4;
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = add ? 6 : 5;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  spawn(o) { if (this.list.length < this.max) { o.t = 0; o.seed = Math.random(); o.rot = o.rot ?? Math.random() * 6.28; this.list.push(o); } return o; }
  update(dt) {
    const L = this.list, M = this.mesh.instanceMatrix.array, C = this.col.array, S = this.sr.array; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt; if (p.t >= p.life) continue; L[n] = p;
      const k = p.t / p.life, dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vy = p.vy * dr - (p.g || 0) * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += (p.spin || 0) * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vx = p.vy = p.vz = 0; }
      M[n * 16 + 12] = p.x; M[n * 16 + 13] = p.y; M[n * 16 + 14] = p.z;
      const c2 = p.c2 || p.c, a = (p.a ?? 1) * Math.min(1, k / (p.fin || 0.1)) * (1 - k * k);
      C[n * 4] = p.c[0] + (c2[0] - p.c[0]) * k; C[n * 4 + 1] = p.c[1] + (c2[1] - p.c[1]) * k; C[n * 4 + 2] = p.c[2] + (c2[2] - p.c[2]) * k; C[n * 4 + 3] = a;
      S[n * 4] = p.s + ((p.s2 ?? p.s) - p.s) * k; S[n * 4 + 1] = p.rot; S[n * 4 + 2] = p.seed; S[n * 4 + 3] = p.flame ? k + 0.01 : 0; n++;
    }
    L.length = n; this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.sr.needsUpdate = true;
  }
}

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

export class FX {
  constructor(view) {
    this.v = view; this.k = view.q.fx;
    this.add_ = new Pool(Math.round(1500 * this.k) + 200, true); this.alpha = new Pool(Math.round(1200 * this.k) + 200, false);
    view.scene.add(this.alpha.mesh, this.add_.mesh); this.emitters = []; this.objs = [];
  }
  clear() { this.emitters = []; this.add_.list = []; this.alpha.list = []; for (const o of this.objs) { o.removeFromParent(); o.geometry?.dispose(); o.material?.dispose(); } this.objs = []; this.rain = null; }
  get amb() { const L = this.v.look; return this.v.indoor ? 0.5 : L?.night ? 0.06 : 0.4 + (L?.sunI || 2) * 0.2; }

  add(f) {
    const e = { ...f, acc: 0, on: !f.off, s: f.s || 1 };
    if (f.k === 'shaft') this.shaft(e);
    else if (f.k === 'glow') this.glow(e);
    this.emitters.push(e); return e;
  }
  remove(e) { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); if (e.obj) e.obj.visible = false; }
  tag(t, on) { for (const e of this.emitters) if (e.t === t) { e.on = on; if (e.obj) e.obj.visible = on; } }

  shaft(e) {
    // a soft cone of light from p along dir
    const d = new THREE.Vector3(...(e.d || [0.3, -1, 0.2])).normalize(), len = e.len || 8, w = e.w || 1.2;
    const g = new THREE.CylinderGeometry(w * 0.6, w, len, 16, 1, true); g.translate(0, -len / 2, 0);
    const c = new THREE.Color(e.c || '#ffe0b0').multiplyScalar((e.i || 0.12) * (this.v.indoor ? 1 : 0.3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: c }, uTime: G.uTime, uNoise: G.uNoise },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float l = smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
        float n = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.01, vUv.y * 0.5 - uTime * 0.02)).r;
        gl_FragColor = vec4(uC * f * l * (0.4 + n) * smoothstep(1.0, 5.0, length(vV)), 1.0); }` });
    m.userData.reactive = false;
    const o = new THREE.Mesh(g, m); o.position.set(...e.p); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); o.renderOrder = 7; o.visible = e.on;
    if (e.sun && (this.v.look.night || this.v.look.sunI < 1.5 || (this.v.ins && !this.v.ins.sun))) o.visible = false;
    this.v.world.add(o); this.objs.push(o); e.obj = o;
  }
  glow(e) {
    const g = new THREE.PlaneGeometry(1, 1); const c = new THREE.Color(e.c || '#ffb060').multiplyScalar(e.i || 1);
    if (e.night && !this.v.look.lamps) return;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uS: { value: e.s } },
      vertexShader: 'uniform float uS; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy * uS; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; varying vec2 vUv; void main(){ float r = max(0.0, 1.0 - length(vUv - .5) * 2.0); gl_FragColor = vec4(uC * r * r * r, 1.0); }' });
    m.userData.reactive = false;
    const o = new THREE.Mesh(g, m); o.position.set(...e.p); o.frustumCulled = false; o.renderOrder = 7; o.visible = e.on; this.v.world.add(o); this.objs.push(o); e.obj = o;
  }

  weather(kind) {
    if (kind === 'rain') {
      const n = Math.round(3000 * this.k), pos = new Float32Array(n * 6 * 3), seed = new Float32Array(n * 6 * 3);
      const q = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
      for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; q.forEach((c, j) => { pos.set([c[0], c[1], 0], (i * 6 + j) * 3); seed.set(s, (i * 6 + j) * 3); }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
      const a = this.amb;
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime, uC: { value: new THREE.Color(0.7 * a + 0.05, 0.75 * a + 0.05, 0.8 * a + 0.06) } },
        vertexShader: `attribute vec3 seed; uniform float uTime; varying float vA; void main(){ vec3 B = vec3(30., 16., 30.);
          vec3 p = seed * B; p.y -= uTime * (11.0 + seed.x * 3.0); p.x += uTime * 1.5; p = mod(p - cameraPosition, B) - B * 0.5 + cameraPosition;
          vec3 r = normalize(cross(vec3(0,1,0), cameraPosition - p)); p += r * position.x * 0.008 + vec3(0.05, 0.45, 0.0) * position.y;
          vA = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC, 0.28 * (1.0 - vA * 0.7)); }' });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; this.v.world.add(o); this.objs.push(o); this.rain = o;
    } else this.add({ k: kind, follow: true });
  }

  burst(kind, p, n = 12, s = 1) {
    const a = this.amb, [x, y, z] = p.isVector3 ? [p.x, p.y, p.z] : p; n = Math.max(1, Math.round(n * Math.max(0.5, this.k)));
    for (let i = 0; i < n; i++) {
      const b = { x, y, z, vx: rnd(1.5) * s, vy: Math.random() * 2 * s, vz: rnd(1.5) * s, life: 0.6 + Math.random() * 0.6 };
      switch (kind) {
        case 'dust': this.alpha.spawn({ ...b, vy: Math.random() * 0.6, s: 0.3 * s, s2: 1.2 * s, c: [0.4 * a, 0.35 * a, 0.28 * a], a: 0.35, drag: 2.5, life: 1.2 + Math.random() }); break;
        case 'splash': { // fine drops thrown up, and a little spray hanging after them
          const k = Math.sqrt(s), c = [0.62 * a + 0.04, 0.66 * a + 0.04, 0.7 * a + 0.05];
          for (let j = 0; j < 3; j++) this.alpha.spawn({ x: x + rnd(0.15 * s), y, z: z + rnd(0.15 * s), vx: rnd(1.3) * k, vy: (1.5 + Math.random() * 3) * k, vz: rnd(1.3) * k, s: (0.03 + Math.random() * 0.04) * k, c, a: 0.7, g: 9.8, life: 0.5 + Math.random() * 0.5 * k, fin: 0.02 });
          if (i % 2 === 0) this.alpha.spawn({ x: x + rnd(0.2 * s), y: y + 0.1, z: z + rnd(0.2 * s), vx: rnd(0.8) * k, vy: (1 + Math.random() * 1.5) * k, vz: rnd(0.8) * k, s: 0.2 * k, s2: 0.7 * k, c, a: 0.22, g: 3, drag: 1.5, life: 0.7 + 0.4 * k });
          break; }
        case 'spark': this.add_.spawn({ ...b, vx: rnd(4), vy: rnd(3) + 2, vz: rnd(4), s: 0.05, s2: 0.01, c: [8, 4, 1], c2: [3, 0.6, 0.1], g: 6, life: 0.5 }); break;
        case 'smoke': this.alpha.spawn({ ...b, vx: rnd(0.4), vy: 0.5 + Math.random() * 0.5, vz: rnd(0.4), s: 0.2 * s, s2: 1.4 * s, c: [0.5 * a + 0.05, 0.5 * a + 0.05, 0.5 * a + 0.05], a: 0.3, drag: 1, life: 2 }); break;
        case 'leaves': this.alpha.spawn({ ...b, s: 0.09, c: [0.6 * a + 0.03, 0.28 * a + 0.02, 0.06 * a], a: 1, g: 2.5, drag: 2, spin: 5, life: 1.6 }); break;
        case 'earth': this.alpha.spawn({ ...b, vy: 1 + Math.random() * 2, s: 0.07, c: [0.12 * a + 0.01, 0.08 * a, 0.05 * a], a: 1, g: 9, life: 0.7 }); break;
        case 'paper': this.alpha.spawn({ ...b, s: 0.08, c: [0.8 * a + 0.1, 0.78 * a + 0.1, 0.72 * a + 0.1], a: 1, g: 2, drag: 3, spin: 6, life: 1.5 }); break;
        case 'petals': this.alpha.spawn({ ...b, s: 0.06, c: [0.9 * a + 0.1, 0.5 * a + 0.05, 0.55 * a + 0.05], a: 1, g: 0.8, drag: 2, spin: 3, life: 3 }); break;
        case 'glass': this.add_.spawn({ ...b, vx: rnd(3), vz: rnd(3), s: 0.04, c: [1.5, 1.7, 2], g: 9, life: 0.7 }); break;
        case 'muzzle': this.add_.spawn({ ...b, vx: 0, vy: 0, vz: 0, s: 0.5 * s, s2: 0.2, c: [10, 6, 2.5], life: 0.07, fin: 0.01 }); return;
        case 'glint': this.add_.spawn({ ...b, vx: rnd(0.3), vy: 0.3 + Math.random() * 0.5, vz: rnd(0.3), s: 0.06, s2: 0, c: [3, 2.4, 1.4], life: 1 }); break;
        case 'ash': this.alpha.spawn({ ...b, vx: rnd(1.2) * s, vy: rnd(0.5) * s, vz: rnd(1.2) * s, s: 0.15 * s, s2: 1.1 * s, c: [0.62 * a + 0.04, 0.6 * a + 0.04, 0.58 * a + 0.04], a: 0.4, drag: 1.2, life: 2 + Math.random() }); break;
        case 'milk': case 'coffee': { const c = kind === 'milk' ? [0.9 * a + 0.1, 0.88 * a + 0.1, 0.82 * a + 0.1] : [0.25 * a + 0.03, 0.14 * a + 0.02, 0.07 * a + 0.01]; this.alpha.spawn({ ...b, vx: rnd(1.4) * s, vy: (1 + Math.random() * 2) * s, vz: rnd(1.4) * s, s: 0.04 + Math.random() * 0.05, c, a: 0.95, g: 9.8, life: 0.7, fin: 0.02 }); break; }
        case 'paint': { const c = [[0.9, 0.15, 0.1], [0.95, 0.7, 0.1], [0.1, 0.3, 0.8], [0.9, 0.9, 0.85]][i % 4].map(v => v * (a + 0.1)); this.alpha.spawn({ ...b, vx: rnd(1) * s, vy: -1 - Math.random(), vz: rnd(1) * s, s: 0.05 + Math.random() * 0.05, c, a: 1, g: 9.8, life: 0.6, fin: 0.02 }); break; }
        case 'confetti': { const c = [[1, 0.3, 0.3], [1, 0.8, 0.2], [0.3, 0.6, 1], [0.5, 1, 0.4]][i % 4].map(v => v * (a + 0.2)); this.alpha.spawn({ ...b, vx: rnd(2) * s, vy: 1 + Math.random() * 2, vz: rnd(2) * s, s: 0.05, c, a: 1, g: 1.5, drag: 2.5, spin: 8, life: 2.5 }); break; }
        case 'firework': { const th = Math.random() * 6.283, ph = Math.acos(rnd(1)), v = 6 * s, c = [[8, 2, 1], [2, 6, 2], [2, 3, 9], [8, 6, 1], [7, 2, 7]][Math.abs(Math.floor(x * 7 + y * 3 + z)) % 5]; this.add_.spawn({ ...b, vx: Math.sin(ph) * Math.cos(th) * v, vy: Math.cos(ph) * v, vz: Math.sin(ph) * Math.sin(th) * v, s: 0.25 * s, s2: 0.02, c, c2: [c[0] * 0.3, c[1] * 0.2, c[2] * 0.2], g: 2, drag: 1.5, life: 1.4 }); break; }
        case 'bubbles': this.alpha.spawn({ ...b, x: x + rnd(0.2 * s), z: z + rnd(0.2 * s), vx: rnd(0.1), vy: 0.3 + Math.random() * 0.4, vz: rnd(0.1), s: 0.03 + Math.random() * 0.04, c: [0.8 * a + 0.1, 0.85 * a + 0.1, 0.9 * a + 0.1], a: 0.6, life: 1.2 }); break;
        case 'breath': this.alpha.spawn({ ...b, vx: rnd(0.1), vy: 0.1, vz: rnd(0.1), s: 0.08, s2: 0.35, c: [0.7 * a + 0.06, 0.72 * a + 0.06, 0.75 * a + 0.07], a: 0.12, life: 1.4 }); break;
      }
    }
  }

  update(dt) {
    const cam = this.v.cam.position, a = this.amb;
    for (const e of this.emitters) {
      if (!e.on || e.obj || e.k === 'glow') continue;
      const p = e.follow ? [cam.x, cam.y, cam.z] : e.p, [x, y, z] = p, s = e.s;
      if (!e.follow && (x - cam.x) ** 2 + (z - cam.z) ** 2 > 120 * 120) continue;
      if (e.k === 'torch') { // a carried flame keeps to its brand, trailing only a little behind
        const l = e.last || p, dx = x - l[0], dy = y - l[1], dz = z - l[2], far = dx * dx + dy * dy + dz * dz > 1; e.last = p;
        for (const q of e.own ||= []) { const k = far ? 1 : 0.8; q.x += dx * k; q.y += dy * k; q.z += dz * k; }
        e.own = e.own.filter(q => q.t < q.life);
      }
      const rate = { torch: 60, fire: 70, smoke: 5, embers: 8, candle: 0, steam: 6, incense: 5, leaves: 10, petals: 14, motes: 12, snow: 80, mist: 3, ash: 20, bonfire: 90, blaze: 240 }[e.k] ?? 5;
      e.acc += dt * rate * this.k;
      while (e.acc >= 1) {
        e.acc--;
        switch (e.k) {
          case 'torch':
            e.own.push(this.add_.spawn({ flame: true, rot: rnd(0.15), x: x + rnd(0.025), y: y + 0.05, z: z + rnd(0.025), vx: rnd(0.06), vy: 0.35 + Math.random() * 0.35, vz: rnd(0.06), s: 0.17 + Math.random() * 0.08, s2: 0.07, c: [3.0, 1.15, 0.25], c2: [1.3, 0.22, 0.03], a: 0.5, life: 0.25 + Math.random() * 0.2, spin: rnd(0.5) }));
            if (Math.random() < 0.03) this.add_.spawn({ x, y: y + 0.15, z, vx: rnd(0.3), vy: 0.8 + Math.random() * 0.8, vz: rnd(0.3), s: 0.018, s2: 0.008, c: [6, 2.4, 0.5], life: 0.8 + Math.random() * 0.6 });
            break;
          case 'fire': case 'bonfire':
            const big = e.k === 'bonfire', q = Math.sqrt(s), ox = rnd(big ? 0.45 * s : 0.25 * s), oz = rnd(big ? 0.45 * s : 0.18 * s);
            this.add_.spawn({ flame: true, rot: rnd(0.25), x: x + ox, y: y + 0.12 * s + (big ? Math.random() * 0.3 * s : 0), z: z + oz, vx: -ox * 0.8 + rnd(0.1), vy: (0.6 + Math.random() * 0.9) * q, vz: -oz * 0.8 + rnd(0.1), s: (0.3 + Math.random() * 0.2) * s, s2: 0.12 * s, c: [3.2, 1.2, 0.25], c2: [1.3, 0.2, 0.03], a: 0.55, life: 0.4 + Math.random() * 0.45 * q, spin: rnd(0.6) });
            if (Math.random() < (big ? 0.2 : 0.08)) this.add_.spawn({ x: x + ox, y: y + 0.3 * s, z: z + oz, vx: rnd(0.6) * q, vy: (1.5 + Math.random() * 1.5) * q, vz: rnd(0.6) * q, s: 0.03 * q, s2: 0.01, c: [8, 3, 0.6], life: 1.5 + Math.random() });
            if (Math.random() < (big ? 0.12 : 0.04) && !this.v.indoor) this.alpha.spawn({ x: x + ox, y: y + 0.9 * s, z: z + oz, vx: 0.4 + rnd(0.3), vy: 1.2 * q, vz: rnd(0.3), s: 0.6 * s, s2: 3 * s, c: big ? [0.12 + 0.06 * a, 0.06 + 0.06 * a, 0.03 + 0.06 * a] : [0.08 * a + 0.01, 0.08 * a + 0.01, 0.08 * a + 0.01], c2: [0.05 * a + 0.012, 0.05 * a + 0.012, 0.05 * a + 0.014], a: big ? 0.5 : 0.4, life: 5, spin: 0.3 });
            break;
          case 'blaze': { // a car alight: flames out of the windows, over the bonnet and up the sides
            const u = Math.random(), sn = Math.sin(e.ry || 0), cs = Math.cos(e.ry || 0); let lx, ly, lz, k = 1, out = 0;
            if (u < 0.45) { lx = rnd(0.75); lz = -0.3 + rnd(0.9); ly = 1.05 + Math.random() * 0.45; k = 1.4; }         // cabin
            else if (u < 0.65) { lx = rnd(0.75); lz = 1.3 + rnd(0.6); ly = 0.95; k = 1; }                              // bonnet
            else if (u < 0.75) { lx = rnd(0.75); lz = -1.6 + rnd(0.3); ly = 1.0; k = 0.9; }                            // boot
            else { out = Math.random() < 0.5 ? -1 : 1; lx = out * 1.0; lz = rnd(1.8); ly = 0.5 + Math.random() * 0.6; k = 0.9; } // flanks
            const wx = lx * cs + lz * sn, wz = lz * cs - lx * sn, px = cs * out * 0.5, pz = -sn * out * 0.5, sz = (0.6 + Math.random() * 0.6) * k;
            this.add_.spawn({ flame: true, rot: rnd(0.3), x: x + wx, y: y + ly, z: z + wz, vx: px - wx * 0.3 + rnd(0.3), vy: (1.2 + Math.random() * 1.8) * k, vz: pz - wz * 0.3 + rnd(0.3), s: sz, s2: sz * 0.45, c: [1.8, 0.62, 0.12], c2: [0.9, 0.14, 0.03], a: 0.24, life: 0.4 + Math.random() * 0.6 * k, spin: rnd(0.8) });
            if (Math.random() < 0.08) this.add_.spawn({ x: x + wx, y: y + ly + 0.2, z: z + wz, vx: 0, vy: 0.6, vz: 0, s: 2.2, s2: 2.8, c: [1.2, 0.4, 0.08], a: 0.07, life: 0.5, fin: 0.3 });
            if (Math.random() < 0.08) this.add_.spawn({ x: x + wx, y: y + 1.4, z: z + wz, vx: rnd(1.2), vy: 2.5 + Math.random() * 3, vz: rnd(1.2), s: 0.035, s2: 0.012, c: [8, 3, 0.6], c2: [3, 0.5, 0.1], life: 1.2 + Math.random() * 1.5, drag: 0.6 });
            if (Math.random() < 0.05) this.alpha.spawn({ x: x + wx * 0.6, y: y + 3.0 + Math.random(), z: z + wz * 0.6, vx: 0.5 + rnd(0.4), vy: 1.8 + Math.random() * 0.6, vz: rnd(0.4), s: 1.4, s2: 7, c: [0.16 + 0.06 * a, 0.07 + 0.06 * a, 0.03 + 0.06 * a], c2: [0.04 * a + 0.01, 0.04 * a + 0.01, 0.04 * a + 0.012], a: 0.55, life: 6, spin: 0.3, fin: 0.15 });
            break; }
          case 'smoke': this.alpha.spawn({ x, y, z, vx: 0.5 + rnd(0.15), vy: 1 + Math.random() * 0.4, vz: 0.2 + rnd(0.15), s: 0.5 * s, s2: 4 * s, c: [0.45 * a + 0.02, 0.45 * a + 0.02, 0.47 * a + 0.02], a: 0.3, life: 7, spin: 0.2 }); break;
          case 'steam': case 'incense': this.alpha.spawn({ x: x + rnd(0.05), y, z: z + rnd(0.05), vx: rnd(0.05), vy: 0.25 + Math.random() * 0.15, vz: rnd(0.05), s: 0.08 * s, s2: 0.7 * s, c: [0.7 * a, 0.7 * a, 0.72 * a], a: 0.12, life: 4, spin: 0.5 }); break;
          case 'leaves': this.alpha.spawn({ x: x + rnd(14), y: y + 6 + Math.random() * 4, z: z + rnd(14), vx: 0.6 + rnd(0.5), vy: -0.9 - Math.random() * 0.5, vz: rnd(0.5), s: 0.1, c: [0.7 * a + 0.02, (0.25 + Math.random() * 0.2) * a + 0.01, 0.05 * a], a: 1, life: 9, spin: rnd(4) }); break;
          case 'petals': this.alpha.spawn({ x: x + rnd(12), y: y + 5, z: z + rnd(12), vx: 0.5 + rnd(0.4), vy: -0.6, vz: rnd(0.4), s: 0.06, c: [1 * a + 0.05, 0.75 * a + 0.04, 0.8 * a + 0.04], a: 1, life: 10, spin: 3 }); break;
          case 'motes': { const r = e.r || 6; this.add_.spawn({ x: x + rnd(r), y: y + (e.follow ? rnd(2) : Math.random() * 3), z: z + rnd(r), vx: rnd(0.08), vy: rnd(0.05), vz: rnd(0.08), s: 0.025, c: [1.6, 1.3, 0.9], a: 0.6, life: 6, fin: 0.4 }); break; }
          case 'snow': case 'ash': this.alpha.spawn({ x: x + rnd(14), y: y + 7, z: z + rnd(14), vx: 0.4 + rnd(0.3), vy: -1 - Math.random() * 0.5, vz: rnd(0.3), s: 0.05, c: [0.9 * a + 0.08, 0.9 * a + 0.08, 0.95 * a + 0.1], a: 0.8, life: 9 }); break;
          case 'mist': { const r = e.r || 25; this.alpha.spawn({ x: x + rnd(r), y: (e.follow ? this.v.focus.y : y) + 0.5, z: z + rnd(r), vx: 0.4, vy: 0, vz: 0.1, s: 8, s2: 12, c: [0.7 * a + 0.02, 0.72 * a + 0.02, 0.75 * a + 0.03], a: 0.08, life: 10, fin: 0.4 }); break; }
        }
      }
    }
    this.add_.update(dt); this.alpha.update(dt);
  }
}
