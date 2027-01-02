// Weather, smoke, fire, sparks, light shafts and water.
import { THREE, tex } from './assets.js';
import { G } from './materials.js';

export const FXU = { uScale: { value: 800 }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0 } };
let smokeT = null, dotT = null;
export async function loadFx() {
  smokeT = await tex('smoke', { srgb: false, repeat: false });
  if (!dotT) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); dotT = new THREE.CanvasTexture(c);
  }
}
export const dot = () => dotT;

/** Camera-wrapped precipitation. */
export function weather(kind, n, o = {}) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const K = { snow: { v: [0.4, -1.1, 0.2], size: 0.035, col: [1, 1, 1], a: 0.85, box: 24, sway: 0.4 }, rain: { v: [0.5, -11, 0], size: 0.5, col: [0.7, 0.75, 0.8], a: 0.28, box: 22, sway: 0, streak: 1 },
    ash: { v: [0.5, -0.5, 0.3], size: 0.04, col: [0.25, 0.23, 0.22], a: 0.8, box: 24, sway: 0.8 }, embers: { v: [0.6, 0.9, 0.2], size: 0.04, col: [4, 1.4, 0.3], a: 1, box: 26, sway: 1, add: 1 },
    dust: { v: [0.05, 0.02, 0.03], size: 0.012, col: [1.4, 1.2, 1], a: 0.5, box: 10, sway: 0.3, add: 1 }, motes: { v: [0, 0.3, 0], size: 0.06, col: [1.6, 0.9, 3], a: 0.9, box: 30, sway: 1, add: 1 },
    bubbles: { v: [0, 1.2, 0], size: 0.04, col: [0.8, 1.2, 1.3], a: 0.6, box: 12, sway: 0.2, add: 1 }, petals: { v: [0.8, -0.6, 0.3], size: 0.05, col: [1, 0.85, 0.9], a: 0.9, box: 24, sway: 1 } }[kind];
  const k = { ...K, ...o };
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: G.uTime, uScale: FXU.uScale, uV: { value: new THREE.Vector3(...k.v) }, uBox: { value: k.box }, uSize: { value: k.size }, uCol: { value: new THREE.Vector3(...k.col) }, uA: { value: k.a }, uSway: { value: k.sway }, uStreak: { value: k.streak || 0 }, uK: { value: o.k ?? 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uScale, uBox, uSize, uSway; uniform vec3 uV; varying float vA;
      void main(){ vec3 p = position * uBox + uV * uTime * (0.7 + seed * 0.6);
        p.x += sin(uTime * 0.9 + seed * 40.0) * uSway; p.z += cos(uTime * 0.7 + seed * 30.0) * uSway;
        p = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; gl_PointSize = clamp(uSize * (0.6 + seed * 0.8) * uScale / d, 1.0, 64.0);
        vA = smoothstep(uBox * 0.5, uBox * 0.3, d) * smoothstep(0.3, 1.2, d); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA, uStreak, uK; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float a = uStreak > 0.5 ? smoothstep(0.04, 0.0, abs(c.x)) * (1.0 - abs(c.y) * 2.0) : smoothstep(0.5, 0.1, length(c));
        gl_FragColor = vec4(uCol * uK, a * uA * vA); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; return pts;
}

const PRESETS = {
  smoke: { life: 7, size: [0.6, 4], v: [0.5, 1.6, 0.2], spread: 0.4, col: [0.5, 0.5, 0.5], a: 0.45, rate: 5, tex: 1 },
  plume: { life: 16, size: [8, 40], v: [3, 6, 1], spread: 6, col: [0.12, 0.11, 0.1], a: 0.6, rate: 2.5, tex: 1 },
  steam: { life: 3, size: [0.2, 1.2], v: [0, 0.7, 0], spread: 0.2, col: [1, 1, 1], a: 0.25, rate: 6, tex: 1 },
  mist: { life: 10, size: [5, 9], v: [0.4, 0.02, 0.1], spread: 12, col: [0.8, 0.85, 0.9], a: 0.12, rate: 2, tex: 1 },
  fire: { life: 0.8, size: [0.45, 0.1], v: [0, 1.1, 0], spread: 0.25, col: [5, 1.8, 0.4], a: 0.7, rate: 30, add: 1, tex: 1 },
  bigfire: { life: 1.6, size: [5, 1.5], v: [0.5, 6, 0], spread: 4, col: [5, 1.6, 0.3], a: 0.6, rate: 30, add: 1, tex: 1 },
  sparks: { life: 2.2, size: [0.05, 0.02], v: [0.3, 2.2, 0.1], spread: 0.5, jit: 0.8, col: [6, 2.2, 0.4], a: 1, rate: 14, add: 1 },
  dustpuff: { life: 1.2, size: [0.3, 1.2], v: [0, 0.5, 0], spread: 0.3, jit: 0.8, col: [0.6, 0.55, 0.5], a: 0.4, rate: 0, tex: 1 },
  snowpuff: { life: 0.8, size: [0.15, 0.5], v: [0, 0.4, 0], spread: 0.15, jit: 0.6, col: [1, 1, 1], a: 0.5, rate: 0, tex: 1 },
  glint: { life: 1.0, size: [0.08, 0.0], v: [0, 0.8, 0], spread: 0.3, jit: 1.2, col: [4, 2.4, 0.6], a: 1, rate: 0, add: 1 },
  warp: { life: 1.4, size: [0.1, 0.0], v: [0, 1.5, 0], spread: 0.6, jit: 1.5, col: [2.5, 1, 5], a: 1, rate: 0, add: 1 },
  drip: { life: 0.6, size: [0.03, 0.03], v: [0, -4, 0], spread: 0.15, jit: 0.3, col: [0.8, 0.9, 1], a: 0.6, rate: 30 },
  calc: { life: 1.6, size: [0.03, 0.03], v: [0, -2.5, 0], spread: 3, jit: 0.2, col: [0.9, 0.9, 0.85], a: 0.9, rate: 0 },
};

/** CPU-simulated billboards. */
export class Emitter {
  constructor(kind, o = {}) {
    const k = this.k = { ...PRESETS[kind], ...o }; this.max = o.max || Math.max(16, Math.ceil(k.rate * k.life) + 4);
    this.pos = new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0); this.on = o.on ?? true; this.acc = 0; this.parts = []; this.gain = o.gain ?? 1;
    const n = this.max; this.P = new Float32Array(n * 3); this.D = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('dat', new THREE.BufferAttribute(this.D, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tM: { value: k.tex ? smokeT : dotT }, uScale: FXU.uScale, uCol: { value: new THREE.Vector3(...k.col).multiplyScalar(k.k ?? 1) }, uA: { value: k.a }, uFogC: FXU.uFogC, uFogD: FXU.uFogD, uAdd: { value: k.add ? 1 : 0 } },
      vertexShader: `attribute vec3 dat; uniform float uScale, uFogD; varying vec3 vD; varying float vF;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 0.1);
          gl_PointSize = min(dat.x * uScale / d, 900.0); vD = dat; vD.y *= smoothstep(0.2, 1.5, d); vF = 1.0 - exp(-uFogD * uFogD * d * d); }`,
      fragmentShader: `uniform sampler2D tM; uniform vec3 uCol, uFogC; uniform float uA, uAdd; varying vec3 vD; varying float vF;
        void main(){ float c = cos(vD.z), s = sin(vD.z); vec2 uv = mat2(c, -s, s, c) * (gl_PointCoord - 0.5) + 0.5; vec4 t = texture2D(tM, uv);
          vec3 col = uCol * t.rgb; float a = t.a * vD.y * uA;
          if (uAdd > 0.5) gl_FragColor = vec4(col * a * (1.0 - vF * 0.7), 1.0); else gl_FragColor = vec4(mix(col, uFogC, vF), a); }`,
    });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 4;
    if (k.rate && this.on) for (let i = 0; i < 20; i++) this.update(k.life / 20);
  }
  spawn(at = this.pos, vel) {
    if (this.parts.length >= this.max) return; const k = this.k, R = () => Math.random() * 2 - 1, j = k.jit || 0.15;
    this.parts.push({ x: at.x + R() * k.spread, y: at.y + R() * k.spread * (k.flat ?? 0.3), z: at.z + R() * k.spread, vx: k.v[0] + R() * j + (vel?.x || 0), vy: k.v[1] + R() * j + (vel?.y || 0), vz: k.v[2] + R() * j + (vel?.z || 0), t: 0, life: k.life * (0.7 + Math.random() * 0.6), rot: Math.random() * 6.28, s: 0.7 + Math.random() * 0.6 });
  }
  burst(n, at, vel) { for (let i = 0; i < n; i++) this.spawn(at, vel); }
  update(dt) {
    const k = this.k;
    if (this.on && k.rate) { this.acc += dt * k.rate * this.gain; while (this.acc >= 1) { this.acc--; this.spawn(); } }
    let n = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i]; p.t += dt; if (p.t >= p.life) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (k.drag) { const d = Math.exp(-k.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
      const f = p.t / p.life;
      this.P[n * 3] = p.x; this.P[n * 3 + 1] = p.y; this.P[n * 3 + 2] = p.z;
      this.D[n * 3] = (k.size[0] + (k.size[1] - k.size[0]) * f) * p.s; this.D[n * 3 + 1] = Math.min(1, f * 6) * (1 - f); this.D[n * 3 + 2] = p.rot + f;
      this.parts[n++] = p;
    }
    this.parts.length = n;
    const g = this.obj.geometry; g.setDrawRange(0, n); g.attributes.position.needsUpdate = true; g.attributes.dat.needsUpdate = true;
  }
}

export function glow(color, size, k = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotT, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.renderOrder = 6; return s;
}

/** Soft volumetric cone from the origin down -Y. */
export function beam(color, r0, r1, len, k = 0.3) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 24, 1, true); g.translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uTime: G.uTime, uNoise: G.uNoise, uA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uTime, uA; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN, vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float n = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.5 + uTime * 0.05)).r;
        gl_FragColor = vec4(uC * f * smoothstep(0.0, 0.7, vUv.y) * smoothstep(1.0, 0.9, vUv.y) * (0.6 + n * 0.8) * uA, 1.0); }`,
  });
  const me = new THREE.Mesh(g, m); me.renderOrder = 5; return me;
}

export function water(w, d, { color = '#1c3038', sky = '#8090a0', sunDir, sunCol = '#ffffff', k = 1, flow = [0.3, 0.1], rough = 1, alpha = 1 } = {}) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: alpha < 1,
    uniforms: { uTime: G.uTime, uNoise: G.uNoise, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uS: { value: new THREE.Color(sky) }, uSun: { value: sunDir || new THREE.Vector3(0, 1, 0) }, uSC: { value: new THREE.Color(sunCol) },
      uFlow: { value: new THREE.Vector2(...flow) }, uR: { value: rough }, uA: { value: alpha }, uFogC: FXU.uFogC, uFogD: FXU.uFogD },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uR, uA, uFogD; uniform sampler2D uNoise; uniform vec3 uC, uS, uSun, uSC, uFogC; uniform vec2 uFlow; varying vec3 vW;
      float h(vec2 p){ return texture2D(uNoise, p * 0.05 + uFlow * uTime * 0.05).r + texture2D(uNoise, p * 0.13 - uFlow.yx * uTime * 0.07).g * 0.6 + texture2D(uNoise, p * 0.4 + uTime * 0.03).b * 0.3; }
      void main(){ vec3 v = cameraPosition - vW; float d = length(v); v /= d; vec2 p = vW.xz; float e = 0.15;
        float c = h(p); vec3 n = normalize(vec3((c - h(p + vec2(e, 0.0))) * uR * 1.5, 1.0, (c - h(p + vec2(0.0, e))) * uR * 1.5));
        n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(30.0, 400.0, d) * 0.8));
        float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); vec3 col = mix(uC, uS * (0.7 + 0.5 * r.y), f) + uSC * pow(max(dot(r, uSun), 0.0), 300.0) * 8.0;
        col = mix(col, uFogC, 1.0 - exp(-uFogD * uFogD * d * d)); gl_FragColor = vec4(col, mix(uA, 1.0, f)); }`,
  });
  return new THREE.Mesh(g, m);
}

/** Many small lights in one draw call. list: [[x, y, z, size, colour]] */
export function glows(list, k = 1, twinkle = 0) {
  const n = list.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), col = new THREE.Color();
  list.forEach(([x, y, z, size, color], i) => { p.set([x, y, z], i * 3); col.set(color); c.set([col.r, col.g, col.b], i * 3); s[i] = size; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: G.uTime, uScale: FXU.uScale, uK: { value: k }, uTw: { value: twinkle }, uBake: G.uBake },
    vertexShader: `attribute vec3 color; attribute float size; uniform float uTime, uScale, uTw; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(size * uScale / max(-mv.z, 0.1), 1.5, 256.0);
        float h = fract(sin(dot(position, vec3(12.9, 78.2, 37.7))) * 43758.5); vC = color * mix(1.0, pow(max(sin(uTime * (0.6 + h) + h * 40.0), 0.0), 24.0) * 4.0, uTw); }`,
    fragmentShader: 'uniform float uK, uBake; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.5) + smoothstep(0.25, 0.0, d) * 0.6; gl_FragColor = vec4(vC * a * uK * uBake, 1.0); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}

/** The surface of a pool seen from underneath. */
export function underSurface(w, d, { color = '#60c8e0', deep = '#0a4050', k = 1 } = {}) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uNoise: G.uNoise, uC: { value: new THREE.Color(color).multiplyScalar(k) }, uD: { value: new THREE.Color(deep) }, uFogC: FXU.uFogC, uFogD: FXU.uFogD },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uFogD; uniform sampler2D uNoise; uniform vec3 uC, uD, uFogC; varying vec3 vW;
      float caustic(vec2 p, float t){
  vec2 q = p; float c = 0.0;
  for (int i = 0; i < 3; i++) { float f = float(i); q += vec2(sin(q.y * 1.7 + t * (0.6 + f * 0.2)), cos(q.x * 1.9 - t * (0.5 + f * 0.25))) * 0.55; c += abs(sin(q.x * 2.3 + q.y * 1.3)); }
  return pow(1.0 - c / 3.0, 5.0); }
      float h(vec2 p){ return texture2D(uNoise, p * 0.08 + uTime * 0.012).r + texture2D(uNoise, p * 0.21 - uTime * 0.017).g * 0.6; }
      void main(){ vec3 v = vW - cameraPosition; float d = length(v); v /= d; vec2 p = vW.xz; float c = h(p);
        vec3 n = normalize(vec3((c - h(p + vec2(0.1, 0.0))) * 4.0, -1.0, (c - h(p + vec2(0.0, 0.1))) * 4.0));
        float up = max(dot(-v, n), 0.0), win = smoothstep(0.55, 0.8, up);
        float lamp = 0.0; vec2 l = mod(p + n.xz * 2.0, vec2(5.0, 6.0)) - vec2(2.5, 3.0); lamp = exp(-dot(l, l) * 1.5);
        vec3 col = mix(uD, uC, win * 0.8 + 0.15) + uC * lamp * (0.4 + win * 2.5) + uC * caustic(p * 1.4, uTime) * 0.9;
        gl_FragColor = vec4(mix(col, uFogC, 1.0 - exp(-uFogD * uFogD * d * d)), 1.0); }`,
  });
  return new THREE.Mesh(g, m);
}

/** Flames in a hearth: crossed cards that always lean toward the viewer. */
export function flames(w, h, k = 1) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uNoise: G.uNoise, uK: { value: k }, uBake: G.uBake },
    vertexShader: `varying vec2 vUv; varying float vS; void main(){ vUv = uv; vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vS = c.x * 0.37 + c.z * 0.11;
      vec3 to = cameraPosition - c; vec3 right = normalize(vec3(to.z, 0.0, -to.x) + 1e-4);
      gl_Position = projectionMatrix * viewMatrix * vec4(c + right * position.x + vec3(0.0, position.y, 0.0), 1.0); }`,
    fragmentShader: `uniform float uTime, uK, uBake; uniform sampler2D uNoise; varying vec2 vUv; varying float vS;
      void main(){ vec2 p = vUv; float t = uTime;
        float n = texture2D(uNoise, vec2(p.x * 0.35 + vS, p.y * 0.25 - t * 0.22)).r, n2 = texture2D(uNoise, vec2(p.x * 0.8 - vS, p.y * 0.5 - t * 0.4)).g;
        float x = (p.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * p.y;
        float shape = 1.0 - abs(x) * (1.1 + p.y * 0.9);
        float f = shape * (1.15 - p.y * 1.25) + (n - 0.5) * 1.3 + (n2 - 0.5) * 0.8 - 0.15;
        f *= smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.8, abs(p.x - 0.5) * 2.0) * smoothstep(1.0, 0.7, p.y);
        float a = smoothstep(0.05, 0.6, f);
        vec3 col = mix(vec3(1.6, 0.25, 0.03), vec3(4.0, 1.5, 0.25), smoothstep(0.1, 0.6, f)); col = mix(col, vec3(5.0, 3.2, 1.2), smoothstep(0.6, 1.1, f));
        gl_FragColor = vec4(col * a * uK * uBake, 1.0); }` });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; return me;
}
