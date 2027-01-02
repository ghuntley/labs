// The machinery behind effects: one batch of lit soft sprites and a few batches of small solid bits.
import * as THREE from '../../vendor/three.js';
import { PT } from './tuning.js';

// ------------------------------------------------------------------ sprite sheet
export const SPR = { glow: 0, smoke: 1, smoke2: 2, wisp: 3, star: 4, streak: 5, ring: 6, bubble: 7, drop: 8, burst: 9, bolt: 10, flare: 11, dot: 12, mist: 13, fly: 14, rays: 15 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function noise2(seed) {
  const r = rng(seed), N = 32, g = Float32Array.from({ length: N * N }, r);
  const at = (x, y) => g[(y & 31) * N + (x & 31)];
  const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += a * one(x, y); t += a; x = x * 2 + 7.1; y = y * 2 + 3.3; a *= 0.5; } return s / t; };
}
const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// r = shading, g = density detail used to erode smoke, a = coverage.
function spriteSheet(C) {
  const S = C * 4, d = new Uint8Array(S * S * 4), n1 = noise2(3), n2 = noise2(11), n3 = noise2(29), r = rng(5);
  const bolt = []; let bx = 0; for (let i = 0; i <= 12; i++) { bx = i === 0 || i === 12 ? 0 : (r() - 0.5) * 0.7; bolt.push(bx); }
  const puff = (n, f, k) => (u, v) => {
    const rad = Math.hypot(u, v), w = n(u * f + 8, v * f + 8), w2 = n(u * f * 2 + 20, v * f * 2 + 3, 3);
    const a = sat((1 - rad - (w - 0.5) * k) * 2.2) * sstep(1, 0.75, rad) * (0.55 + 0.6 * w2);
    return [sat(0.55 + v * 0.35 + (w2 - 0.5) * 0.9 + (w - 0.5) * 0.5), w2, sat(a)];
  };
  const F = [
    (u, v) => { const q = Math.hypot(u, v); return [1, 1, sat(Math.exp(-q * q * 5) - 0.007) * sstep(1, 0.8, q)]; },
    puff(n1, 1.6, 1.1), puff(n2, 2.2, 1.3),
    (u, v) => { const w = n3(u * 2 + 5, v * 1.2 + 5); const q = Math.hypot(u * 1.5 + (w - 0.5), v); return [0.7 + v * 0.2, w, sat((1 - q) * 1.6) * sat(w * 1.8 - 0.3) * sstep(1, 0.7, Math.hypot(u, v))]; },
    (u, v) => { const q = Math.hypot(u, v); const a = Math.exp(-q * 8) + (Math.exp(-Math.abs(u) * 28) + Math.exp(-Math.abs(v) * 28)) * sat(1 - q); return [1, 1, sat(a)]; },
    (u, v) => [1, 1, sat(Math.exp(-v * v * 18) * (1 - u * u))],
    (u, v) => { const q = Math.hypot(u, v); return [1, 1, Math.exp(-(((q - 0.8) / 0.08) ** 2)) * sstep(1, 0.92, q)]; },
    (u, v) => { const q = Math.hypot(u, v); const rim = sstep(0.55, 0.9, q) * sstep(0.97, 0.9, q); const hi = Math.exp(-((u + 0.35) ** 2 + (v - 0.4) ** 2) * 40); return [1, 1, sat(rim * 0.6 + hi + (q < 0.9 ? 0.06 : 0))]; },
    (u, v) => { const q = Math.hypot(u, v); return [0.6 + 0.4 * sat(v + 0.5), 1, sstep(1, 0.5, q)]; },
    (u, v) => { const q = Math.hypot(u, v), a = Math.atan2(v, u); const e = 0.55 + 0.4 * Math.abs(Math.sin(a * 5)) ** 3 * (0.7 + 0.3 * Math.sin(a * 3 + 1)); return [1, 1, sstep(e, e - 0.08, q) * sstep(e * 0.35, e * 0.6, q)]; },
    (u, v) => { const t = (u + 1) * 6, i = Math.min(11, Math.floor(t)), y = bolt[i] + (bolt[i + 1] - bolt[i]) * (t - i), q = Math.abs(v - y); return [1, 1, sat(Math.exp(-q * 30) + Math.exp(-q * 7) * 0.35) * sstep(1, 0.8, Math.abs(u))]; },
    (u, v) => { const q = Math.hypot(u, v); return [1, 1, sat(Math.exp(-q * 5) * 1.2 + Math.exp(-Math.abs(v) * 30) * sat(1 - Math.abs(u)) * 0.8) * sstep(1, 0.8, q)]; },
    (u, v) => { const q = Math.hypot(u, v); return [1, 1, sstep(1, 0.2, q)]; },
    (u, v) => { const q = Math.hypot(u, v), w = n2(u * 3 + 2, v * 3 + 9, 3); return [0.8, w, sstep(1, 0, q) * (0.5 + w * 0.7)]; },
    (u, v) => { const b = Math.hypot(u * 1.6, v * 2.4), w = Math.min(Math.hypot((u - 0.1) * 2.5, (v - 0.4) * 2.2), Math.hypot((u - 0.1) * 2.5, (v + 0.4) * 2.2)); return [b < 1 ? 0.1 : 0.8, 1, Math.max(sstep(1, 0.7, b), sstep(1, 0.6, w) * 0.4)]; },
    (u, v) => { const q = Math.hypot(u, v), a = Math.atan2(v, u); const s = Math.max(0, Math.cos(a * 10)) ** 12; return [1, 1, sat(s * sstep(0.35, 0.55, q) * sstep(1, 0.6, q))]; },
  ];
  F.forEach((f, i) => {
    const ox = (i % 4) * C, oy = Math.floor(i / 4) * C;
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const [l, g, a] = f((x + 0.5) / C * 2 - 1, (y + 0.5) / C * 2 - 1), o = ((oy + y) * S + ox + x) * 4;
      d[o] = sat(l) * 255; d[o + 1] = sat(g) * 255; d[o + 2] = 255; d[o + 3] = sat(a) * 255;
    }
  });
  const t = new THREE.DataTexture(d, S, S); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const VS = `
attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iMisc; attribute vec4 iAxis; attribute vec4 iLit;
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; varying vec3 vLit; varying vec2 vQ; varying float vH;
uniform float uFog;
void main() {
  vec2 q = position.xy; vQ = q;
  vec3 c = iPos.xyz; float size = iPos.w, rot = iMisc.x, mode = iAxis.w;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(rot), sn = sin(rot); vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  vec3 w;
  if (mode < 0.5) w = c + (right * r.x + up * r.y) * size;
  else if (mode < 1.5) { // stretched along a velocity
    vec3 ax = iAxis.xyz; vec3 toC = normalize(cameraPosition - c); vec3 sd = cross(ax, toC); float l = length(sd); sd = l > 1e-5 ? sd / l : right;
    w = c + ax * q.x + sd * q.y * size + normalize(ax + 1e-6) * q.x * size;
  } else if (mode < 2.5) w = c + vec3(r.x, 0.0, r.y) * size; // flat on the ground
  else { vec3 n = normalize(iAxis.xyz); vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))); vec3 b = cross(n, t); w = c + (t * r.x + b * r.y) * size; }
  float cell = iMisc.y; vUv = (vec2(mod(cell, 4.0), floor(cell / 4.0)) + q * 0.48 + 0.5) / 4.0;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  float dist = -mv.z;
  float fade = smoothstep(0.15, 0.4 + size * 0.8, dist);
  float fog = exp(-uFog * uFog * dist * dist);
  vCol = vec4(iCol.rgb, iCol.a * fade * fog); vMisc = iMisc; vLit = iLit.rgb; vH = mode > 1.5 && mode < 2.5 ? 10.0 : (w.y - iLit.w) / max(size * 0.6, 0.02);
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D tSheet; varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; varying vec3 vLit; varying vec2 vQ; varying float vH;
void main() {
  vec4 t = texture2D(tSheet, vUv);
  // erode smoke as it ages
  float a = t.a; if (vMisc.w > 0.0) a = clamp((a - vMisc.w * (1.0 - t.g) * 1.2) / (1.0 - vMisc.w * 0.5), 0.0, 1.0);
  a *= vCol.a * clamp(vH, 0.0, 1.0);
  if (a < 0.003) discard;
  float glow = vMisc.z;
  vec3 lit = vCol.rgb * vLit * mix(0.5, 1.05, t.r);
  vec3 col = mix(lit, vCol.rgb, glow);
  gl_FragColor = vec4(col * a, a * (1.0 - glow));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ sprites
export class Sprites {
  constructor(R, max) {
    this.R = R; this.max = max; this.list = []; this.free = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = {};
    for (const k of ['iPos', 'iCol', 'iMisc', 'iAxis', 'iLit']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.A[k] = a; }
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { tSheet: { value: spriteSheet((R.q?.detail ?? 2) >= 1 ? 128 : 64) }, uFog: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    this.mat.forceSinglePass = true; this.mat.userData.hgSkip = true;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.name = 'fx:sprites'; this.mesh.userData.hgIgnore = true; this.mesh.visible = false;
    R.scene.add(this.mesh);
    this.order = [];
  }

  // Returns a blank particle to fill in, or null when full.
  add() {
    if (this.list.length >= this.max) return null;
    const p = this.free.pop() || {};
    p.x = p.y = p.z = p.vx = p.vy = p.vz = 0; p.age = 0; p.life = 1; p.s0 = p.s1 = 0.1; p.r = p.g = p.b = 1; p.r1 = -1; p.a = 1; p.fin = 0.1; p.fout = 0.5;
    p.rot = 0; p.spin = 0; p.cell = 0; p.glow = 0; p.erode = 0; p.drag = 0; p.grav = 0; p.mode = 0; p.stretch = 0; p.ax = p.ay = p.az = 0;
    p.lr = p.lg = p.lb = 1; p.floor = -1e4; p.turb = 0; p.seed = 0; p.twinkle = 0; p.kill = false; p.delay = 0; p.wind = 0; p.depth = 0; p.hold = false;
    this.list.push(p); return p;
  }

  step(dt, wind, time) {
    const L = this.list; let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      if (p.delay > 0) { p.delay -= dt; L[j++] = p; continue; }
      if (!p.hold) {
        p.age += dt;
        if (p.age >= p.life) { this.free.push(p); continue; }
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vy -= p.grav * dt;
        if (p.turb) { const t = time * 1.3 + p.seed * 40; p.vx += Math.sin(t + p.y * 2) * p.turb * dt; p.vz += Math.cos(t * 1.3 + p.x * 2) * p.turb * dt; p.vy += Math.sin(t * 0.7 + p.z * 2) * p.turb * 0.4 * dt; }
        p.x += (p.vx + wind[0] * p.wind) * dt; p.y += p.vy * dt; p.z += (p.vz + wind[1] * p.wind) * dt; p.rot += p.spin * dt;
        if (p.kill && p.y < p.floor) { this.free.push(p); continue; }
      }
      L[j++] = p;
    }
    L.length = j;
  }

  draw(cam) {
    const L = this.list, O = this.order; O.length = 0;
    const e = cam.matrixWorldInverse.elements;
    for (const p of L) { if (p.delay > 0 || p.a <= 0) continue; p.depth = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; if (p.depth < 2) O.push(p); }
    if (O.length > 1) O.sort((a, b) => a.depth - b.depth);
    const P = this.A.iPos.array, C = this.A.iCol.array, M = this.A.iMisc.array, X = this.A.iAxis.array, Li = this.A.iLit.array;
    for (let i = 0; i < O.length; i++) {
      const p = O[i], o = i * 4, u = p.hold ? 0.5 : p.age / p.life;
      let a = p.a, s = p.s0;
      if (!p.hold) {
        s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
        if (p.fin > 0 && u < p.fin) a *= u / p.fin;
        if (p.fout > 0 && u > 1 - p.fout) a *= (1 - u) / p.fout;
        if (p.twinkle) a *= 0.5 + 0.5 * Math.sin(p.age * p.twinkle + p.seed * 50);
      }
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = s;
      if (p.r1 >= 0) { C[o] = p.r + (p.r1 - p.r) * u; C[o + 1] = p.g + (p.g1 - p.g) * u; C[o + 2] = p.b + (p.b1 - p.b) * u; } else { C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; }
      C[o + 3] = a;
      M[o] = p.rot; M[o + 1] = p.cell; M[o + 2] = p.glow; M[o + 3] = p.erode * u;
      if (p.mode === 1) { X[o] = p.vx * p.stretch; X[o + 1] = p.vy * p.stretch; X[o + 2] = p.vz * p.stretch; } else { X[o] = p.ax; X[o + 1] = p.ay; X[o + 2] = p.az; }
      X[o + 3] = p.mode;
      Li[o] = p.lr; Li[o + 1] = p.lg; Li[o + 2] = p.lb; Li[o + 3] = p.floor;
    }
    for (const k in this.A) { const a = this.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, O.length * 4); a.needsUpdate = true; }
    this.g.instanceCount = O.length; this.mesh.visible = O.length > 0;
    this.mat.uniforms.uFog.value = this.R.scene.fog?.density || 0;
  }
  drop(p) { const i = this.list.indexOf(p); if (i >= 0) { this.list.splice(i, 1); this.free.push(p); } }
  clear() { for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].hold) { this.free.push(this.list[i]); this.list.splice(i, 1); } }
}

// ------------------------------------------------------------------ solid bits
function canvasTex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// A sheet lying in XZ, bent along X.
function leaf(w, d, bend = 0, n = 4) {
  const g = new THREE.PlaneGeometry(w, d, n, 1).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2; p.setY(i, bend * u * u * w); }
  g.computeVertexNormals(); return g;
}
function shard() {
  const s = [[-0.5, -0.3], [0.6, -0.1], [-0.1, 0.5]], v = [], t = 0.06;
  const P = (i, y) => [s[i][0], y, s[i][1]];
  v.push(...P(0, t), ...P(2, t), ...P(1, t), ...P(0, -t), ...P(1, -t), ...P(2, -t));
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; v.push(...P(i, t), ...P(j, t), ...P(j, -t), ...P(i, t), ...P(j, -t), ...P(i, -t)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
function rock() {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.75 + 0.4 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)); p.setXYZ(i, x * k * 1.2, y * k * 0.8, z * k); }
  g.computeVertexNormals(); return g;
}

// kind: geometry, material, and how it moves
const KINDS = {
  confetti: { geo: () => leaf(1, 0.6, 0.05, 1), mat: () => ({ roughness: 0.6, side: 2 }), flutter: 1, fall: 1.1, thick: 0.002, max: 500 },
  paper: { geo: () => leaf(1, 1.3, 0.08, 4), mat: () => ({ roughness: 0.85, side: 2, map: canvasTex(64, 80, (c, w, h) => { c.fillStyle = '#f2efe6'; c.fillRect(0, 0, w, h); c.fillStyle = '#777'; for (let y = 10; y < h - 8; y += 6) c.fillRect(8, y, w - 16 - ((y * 7) % 14), 2); }) }), flutter: 1, fall: 1.3, thick: 0.004, max: 80 },
  cash: { geo: () => leaf(1, 0.42, 0.1, 4), mat: () => ({ roughness: 0.8, side: 2, map: canvasTex(128, 54, (c, w, h) => { c.fillStyle = '#c9d2b8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#4a6a4a'; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#6a7a62'; c.beginPath(); c.ellipse(w / 2, h / 2, 14, 18, 0, 0, 7); c.fill(); c.fillStyle = '#3a5a3a'; c.font = 'bold 13px sans-serif'; c.fillText('100', 10, 20); c.fillText('100', w - 34, h - 10); c.beginPath(); c.arc(w * 0.75, h / 2, 7, 0, 7); c.fill(); }) }), flutter: 1, fall: 1.2, thick: 0.003, max: 160 },
  card: { geo: () => leaf(1, 1.4, 0.02, 2), mat: () => ({ roughness: 0.4, side: 2, map: canvasTex(48, 68, (c, w, h) => { c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#b01c24'; c.fillRect(5, 5, w - 10, h - 10); c.strokeStyle = '#e8a0a0'; for (let i = -h; i < w; i += 8) { c.beginPath(); c.moveTo(i, 5); c.lineTo(i + h, h); c.stroke(); } }) }), flutter: 0.6, fall: 2.2, thick: 0.002, max: 60 },
  feather: { geo: () => leaf(1, 0.4, 0.12, 4), mat: () => ({ roughness: 0.9, side: 2, alphaTest: 0.4, map: canvasTex(64, 32, (c, w, h) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(2, h / 2); c.quadraticCurveTo(w * 0.5, -6, w - 2, h / 2); c.quadraticCurveTo(w * 0.5, h + 6, 2, h / 2); c.fill(); c.strokeStyle = '#cfc8bc'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); }) }), flutter: 1.4, fall: 0.6, thick: 0.004, max: 120 },
  chip: { geo: () => new THREE.CylinderGeometry(0.5, 0.5, 0.12, 14), mat: () => ({ roughness: 0.35, map: canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#bbb'; c.beginPath(); c.arc(32, 32, 18, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(32, 32, 13, 0, 7); c.fill(); c.fillStyle = '#888'; for (let i = 0; i < 6; i++) { c.save(); c.translate(32, 32); c.rotate(i * 1.047); c.fillRect(22, -4, 10, 8); c.restore(); } }) }), bounce: 0.35, fric: 0.6, thick: 0.06, flat: true, max: 200 },
  glass: { geo: shard, mat: () => ({ roughness: 0.08, metalness: 0.3, emissive: 0x30383c }), bounce: 0.3, fric: 0.5, thick: 0.06, flat: true, max: 200 },
  rock: { geo: rock, mat: () => ({ roughness: 0.9, flatShading: true }), bounce: 0.3, fric: 0.6, thick: 0.35, max: 160, shadow: true },
  splinter: { geo: () => { const g = new THREE.CylinderGeometry(0.03, 0.07, 1, 4).rotateZ(Math.PI / 2); g.scale(1, 0.6, 1.4); return g; }, mat: () => ({ roughness: 0.85, flatShading: true }), bounce: 0.25, fric: 0.7, thick: 0.04, flat: true, max: 120, shadow: true },
  cork: { geo: () => new THREE.CylinderGeometry(0.5, 0.38, 1.2, 10), mat: () => ({ roughness: 0.9 }), bounce: 0.45, fric: 0.5, thick: 0.45, max: 8 },
  metal: { geo: () => leaf(1, 0.7, 0.2, 3), mat: () => ({ roughness: 0.35, metalness: 0.8, side: 2 }), bounce: 0.35, fric: 0.5, thick: 0.05, flat: true, max: 80, shadow: true },
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

export class Bits {
  constructor(R, ground, k = 1) { this.R = R; this.ground = ground; this.k = k; this.pools = {}; }

  pool(kind) {
    let P = this.pools[kind]; if (P) return P;
    const K = KINDS[kind], max = Math.max(8, Math.round(K.max * Math.min(1.2, Math.max(0.3, this.k))));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, ...K.mat() });
    if (this.R.tune) this.R.treat(mat, K.flutter ? { kind: 'none', scatter: 0.8, trans: 0.8, scatterColor: '#ffffff' } : { kind: 'none' });
    const mesh = new THREE.InstancedMesh(K.geo(), mat, max); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'fx:' + kind; mesh.userData.hgIgnore = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, _c.set(1, 1, 1)); mesh.receiveShadow = true; mesh.castShadow = !!K.shadow && (this.R.q?.detail ?? 2) >= 2;
    this.R.scene.add(mesh);
    return (this.pools[kind] = { K, mesh, max, list: [] });
  }

  add(kind, x, y, z, vx, vy, vz, size, color, life, rnd) {
    const P = this.pool(kind);
    if (P.list.length >= P.max) P.list.shift();
    const b = { x, y, z, vx, vy, vz, size, life, age: 0, q: new THREE.Quaternion().setFromEuler(_e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)), ax: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), w: 6 + rnd() * 14,
      c: new THREE.Color(color), floor: this.ground(x, y, z), rest: false, ph: rnd() * 6.3, fr: 3 + rnd() * 4, sx: 1, sz: 1, yaw: rnd() * 6.3 };
    P.list.push(b); return b;
  }

  step(dt, wind) {
    for (const k in this.pools) {
      const { K, list } = this.pools[k]; let j = 0;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]; b.age += dt; if (b.age > b.life) continue; list[j++] = b;
        if (b.rest) continue;
        const rest = b.floor + K.thick * b.size + 0.003;
        if (K.flutter) {
          // drag bleeds off the throw, then it see-saws down
          const dr = Math.exp(-2.6 * dt); b.vx *= dr; b.vz *= dr;
          const term = -K.fall * (0.8 + 0.4 * ((b.fr * 7) % 1));
          b.vy += (term - b.vy) * (1 - Math.exp(-(b.vy > 0 ? 2.2 : 5) * dt));
          b.ph += b.fr * dt; const sw = Math.sin(b.ph) * K.flutter * 0.7, cx = Math.cos(b.yaw), cz = Math.sin(b.yaw);
          b.x += (b.vx + cx * sw + wind[0] * 0.6) * dt; b.z += (b.vz + cz * sw + wind[1] * 0.6) * dt; b.y += (b.vy + Math.abs(Math.cos(b.ph)) * 0.25 * K.flutter) * dt;
          if (b.vy > 0.5 || k === 'confetti') b.q.premultiply(_q.setFromAxisAngle(b.ax, b.w * dt * (b.vy > 0.5 ? 1 : 0.5)));
          else { _q.setFromEuler(_e.set(Math.cos(b.ph) * 0.6 * K.flutter, b.yaw, Math.sin(b.ph * 0.7) * 0.4, 'YXZ')); b.q.slerp(_q, 1 - Math.exp(-5 * dt)); }
          if (b.y <= rest) { b.y = rest + (i % 7) * 0.0015; b.rest = true; b.q.setFromAxisAngle(UP, b.yaw); }
          continue;
        }
        b.vy -= PT.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.q.premultiply(_q.setFromAxisAngle(b.ax, b.w * dt));
        if (b.y <= rest) {
          if (b.y < b.floor - 0.5) { b.floor = this.ground(b.x, b.y + 0.5, b.z); continue; }
          b.y = rest;
          if (b.vy < -0.8) { b.vy = -b.vy * K.bounce; b.vx *= K.fric; b.vz *= K.fric; b.w *= 0.6; }
          else {
            const f = this.ground(b.x, b.y + 0.05, b.z);
            if (f < b.floor - 0.05) { b.floor = f; continue; }
            b.vy = 0; const s = Math.exp(-8 * dt); b.vx *= s; b.vz *= s; b.w *= s;
            if (K.flat) b.q.slerp(_q2.setFromAxisAngle(UP, b.yaw), 1 - Math.exp(-18 * dt));
            if (b.vx * b.vx + b.vz * b.vz < 0.01) { b.rest = true; if (K.flat) b.q.copy(_q2); }
          }
        }
      }
      list.length = j;
    }
  }

  draw() {
    for (const k in this.pools) {
      const { mesh, list } = this.pools[k];
      if (!list.length && !mesh.count) continue;
      for (let i = 0; i < list.length; i++) {
        const b = list[i], s = b.size * Math.min(1, (b.life - b.age) / 0.5);
        _m.compose(_v.set(b.x, b.y, b.z), b.q, _s.set(s * b.sx, s, s * b.sz)); mesh.setMatrixAt(i, _m); mesh.setColorAt(i, b.c);
      }
      mesh.count = list.length; mesh.visible = list.length > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }
  get count() { let n = 0; for (const k in this.pools) n += this.pools[k].list.length; return n; }
  clear() { for (const k in this.pools) { this.pools[k].list.length = 0; this.pools[k].mesh.count = 0; this.pools[k].mesh.visible = false; } }
}
