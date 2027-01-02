// Particles, beams, bolts and shock rings.
import * as THREE from 'three';
import { TAU, rnd, R } from '../util.js';

// sprite atlas cells: 0 glow, 1 smoke, 2 spark, 3 flame, 4 ring, 5 star, 6 shard, 7 flare
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d');
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); g.beginPath(); g.rect(-S / 2 + 1, -S / 2 + 1, S - 2, S - 2); g.clip(); fn(); g.restore(); };
  const rad = (r, stops, x = 0, y = 0) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  cell(0, () => rad(62, [[0, 1], [0.15, 0.6], [0.4, 0.18], [1, 0]]));
  cell(1, () => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() * 26; rad(14 + r() * 20, [[0, 0.22], [0.6, 0.1], [1, 0]], Math.cos(a) * d, Math.sin(a) * d); } });
  cell(2, () => { g.scale(0.18, 1); rad(62, [[0, 1], [0.3, 0.7], [1, 0]]); });
  cell(3, () => { let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 18; i++) { const t = r(), y = 30 - t * 70, w = (1 - t) * 22; rad(8 + (1 - t) * 18, [[0, 0.3], [1, 0]], (r() - 0.5) * w * 1.4, y); } });
  cell(4, () => rad(62, [[0, 0], [0.7, 0.05], [0.88, 1], [0.94, 0.3], [1, 0]]));
  cell(5, () => { rad(30, [[0, 1], [1, 0]]); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 4 + (i % 2) * 0.3); g.scale(i % 2 ? 0.06 : 0.08, i % 2 ? 0.6 : 1); rad(62, [[0, 1], [1, 0]]); g.restore(); } });
  cell(6, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-30, -40); g.lineTo(35, -20); g.lineTo(20, 40); g.lineTo(-25, 25); g.fill(); });
  cell(7, () => { rad(62, [[0, 0.9], [0.5, 0.5], [0.8, 0.15], [1, 0]]); });
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

class Pool {
  constructor(max, tex, additive) {
    this.max = max; this.n = 0; this.floor = -50;
    this.d = new Float32Array(max * 20); // x y z vx vy vz life max s0 s1 r g b a rot vr drag grav cell stretch
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uAdd: { value: additive ? 1 : 0 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `uniform float uAdd; attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vC;
void main(){
  vec4 mv = viewMatrix * vec4(iA.xyz, 1.0);
  float cell = floor(iC.w / 100.0), st = iC.w - cell * 100.0;
  vec2 q = position.xy;
  if (st > 0.0) { vec3 v = mat3(viewMatrix) * iC.xyz; vec2 d = normalize(v.xy + 1e-5); float L = iA.w + length(v.xy) * st;
    mv.xy += d * q.y * L + vec2(-d.y, d.x) * q.x * iA.w; }
  else { float c = cos(iC.x), s = sin(iC.x);
    if (iC.y > 0.5) { mv = viewMatrix * vec4(iA.xyz + vec3(q.x * c - q.y * s, 0.0, q.x * s + q.y * c) * iA.w, 1.0); }
    else mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iA.w; }
  vUv = (vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) + q * 0.5 + 0.5) / vec2(4.0, 2.0);
  vC = iB;
  gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float uAdd; varying vec2 vUv; varying vec4 vC;
void main(){ float a = texture2D(map, vUv).a * vC.a; if (a < 0.003) discard; gl_FragColor = uAdd > 0.5 ? vec4(vC.rgb * a, 1.0) : vec4(vC.rgb, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, cell = 0, drag = 0, grav = 0, stretch = 0, flat = 0) {
    if (this.n >= this.max) return;
    const o = this.n++ * 20, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1;
    d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = a; d[o + 14] = flat === 2 ? rnd(-0.3, 0.3) : rnd(0, TAU); d[o + 15] = flat === 2 ? 0 : rnd(-1.5, 1.5); d[o + 16] = drag; d[o + 17] = grav; d[o + 18] = cell + (flat === 1 ? 10 : 0) + (flat === 2 ? 20 : 0); d[o + 19] = stretch;
  }
  update(dt) {
    const d = this.d, A = this.A.array, B = this.B.array, C = this.C.array;
    let i = 0;
    while (i < this.n) {
      const o = i * 20; d[o + 6] += dt;
      if (d[o + 6] >= d[o + 7]) { this.n--; if (i < this.n) d.copyWithin(o, this.n * 20, this.n * 20 + 20); continue; }
      const k = d[o + 6] / d[o + 7], dr = Math.exp(-d[o + 16] * dt);
      d[o + 3] *= dr; d[o + 4] = d[o + 4] * dr - d[o + 17] * dt; d[o + 5] *= dr;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 14] += d[o + 15] * dt;
      if (d[o + 1] < this.floor && d[o + 17] > 0) { d[o + 1] = this.floor; d[o + 4] *= -0.3; d[o + 3] *= 0.6; d[o + 5] *= 0.6; }
      const j = i * 4, code = d[o + 18], cell = code % 10, mode = (code / 10) | 0;
      A[j] = d[o]; A[j + 1] = d[o + 1]; A[j + 2] = d[o + 2]; A[j + 3] = d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k));
      const fade = Math.min(1, k * (cell === 1 || cell === 3 ? 5 : 20)) * (1 - k) * (cell === 1 ? 1 : Math.min(1, (1 - k) * 2.5));
      B[j] = d[o + 10]; B[j + 1] = d[o + 11]; B[j + 2] = d[o + 12]; B[j + 3] = d[o + 13] * (cell === 1 ? Math.min(1, fade * 1.6) : Math.min(1, fade * 1.5));
      if (d[o + 19] > 0) { C[j] = d[o + 3]; C[j + 1] = d[o + 4]; C[j + 2] = d[o + 5]; C[j + 3] = cell * 100 + d[o + 19]; }
      else { C[j] = d[o + 14]; C[j + 1] = mode === 1 ? 1 : 0; C[j + 2] = 0; C[j + 3] = cell * 100; }
      i++;
    }
    this.geo.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4)); a.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
  }
}

// ------------------------------------------------------------------ trails & bolts share one dynamic ribbon buffer
class Ribbons {
  constructor(max = 6000) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'attribute vec4 aCol; varying vec4 vC; void main(){ vC = aCol; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vec4(vC.rgb * vC.a, 1.0); }', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
  }
  v(x, y, z, c, a) { if (this.n >= this.max) return; const i = this.n++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = a; }
  quad(a, b, c, d, col, a0, a1, a2, a3) {
    if (this.n + 6 > this.max) return;
    this.v(a.x, a.y, a.z, col, a0); this.v(b.x, b.y, b.z, col, a1); this.v(c.x, c.y, c.z, col, a2);
    this.v(a.x, a.y, a.z, col, a0); this.v(c.x, c.y, c.z, col, a2); this.v(d.x, d.y, d.z, col, a3);
  }
  /** camera-facing strip with a bright core */
  beam(a, b, w, col, al, cam, al2 = al) {
    _d.subVectors(b, a); _e.subVectors(cam, a); _s.crossVectors(_d, _e).normalize().multiplyScalar(w);
    _p1.copy(a).add(_s); _p2.copy(a).sub(_s); _p3.copy(b).sub(_s); _p4.copy(b).add(_s);
    this.quad(_p1, a, b, _p4, col, 0, al, al2, 0); this.quad(a, _p2, _p3, b, col, al, 0, 0, al2);
  }
  flush() {
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'aCol']) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize); a.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
  }
}
const _h = new THREE.Vector3(), _m = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _s = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _p4 = new THREE.Vector3();

export const COL = { fire: [4, 1.3, 0.25], ember: [5, 1.6, 0.3], storm: [0.8, 1.8, 5], life: [0.6, 3, 1.0], gold: [4, 2.6, 0.8], water: [0.5, 1.8, 4], red: [4, 0.4, 0.3], violet: [1.8, 0.7, 4], white: [3, 3, 3], air: [1.6, 2.4, 2.8], earth: [2.2, 1.3, 0.5], cyan: [0.5, 2.6, 3.5] };
export const hdr = (c, k = 2.5) => { const x = new THREE.Color(c); return [x.r * k, x.g * k, x.b * k]; };

export class FX {
  constructor(scene, q) {
    this.scene = scene; this.k = q.particles ?? 1;
    const tex = atlas();
    this.add = new Pool(Math.round(5000 * Math.max(0.3, this.k)), tex, true);
    this.alpha = new Pool(Math.round(2000 * Math.max(0.3, this.k)), tex, false);
    this.rib = new Ribbons(9000);
    scene.add(this.alpha.mesh, this.add.mesh, this.rib.mesh);
    this.bolts = []; this.timers = []; this.beams = []; this.rings = []; this.lights = [];
    for (let i = 0; i < (q.fxLights || 0); i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); l.userData.t = 0; scene.add(l); this.lights.push(l); }
    this.cam = new THREE.Vector3(); this.dust = [0.5, 0.45, 0.4]; this.flashK = 1; this.emitters = [];
    this.ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  n(c) { const v = c * this.k; return Math.floor(v) + (R() < v % 1 ? 1 : 0); }
  clear() {
    this.add.n = this.alpha.n = 0; this.bolts = []; this.timers = []; this.beams = []; this.emitters = [];
    for (const r of this.rings) { this.scene.remove(r.m); r.m.material.dispose(); } this.rings = [];
    for (const l of this.lights) { l.intensity = 0; l.userData.t = 0; }
  }
  after(t, fn) { this.timers.push({ t, fn }); }
  /** A continuous emitter: fn(dt, fx) each frame until removed. */
  emit(fn) { this.emitters.push(fn); return () => { const i = this.emitters.indexOf(fn); if (i >= 0) this.emitters.splice(i, 1); }; }
  /** Emitter running fn(i) `rate` times a second. */
  stream(rate, fn) { let acc = R(); return this.emit(dt => { acc += dt * rate * this.k; let g = 0; while (acc >= 1 && g++ < 40) { acc--; fn(); } if (acc > 1) acc = 0; }); }

  glow(x, y, z, col, size = 1, life = 0.25, a = 1, cell = 0) { this.add.add(x, y, z, 0, 0, 0, life, size, size * 1.3, col[0], col[1], col[2], a, cell); }
  sparks(x, y, z, col, n = 12, sp = 6, life = 0.45, size = 0.04) {
    for (let i = this.n(n); i > 0; i--) {
      const s = sp * rnd(0.4, 1.2);
      this.add.add(x, y, z, rnd(-1, 1) * s, rnd(-0.1, 1.2) * s, rnd(-1, 1) * s, life * rnd(0.5, 1.3), size, size * 0.4, col[0], col[1], col[2], 1, 2, 2.5, 9, 0.035);
    }
  }
  burst(x, y, z, col, n = 16, sp = 3, size = 0.2, life = 0.7, grav = 0, cell = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), s = sp * rnd(0.3, 1);
      this.add.add(x, y, z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, life * rnd(0.6, 1.3), size * rnd(0.6, 1.3), size * 0.1, col[0], col[1], col[2], 1, cell, 3, grav);
    }
  }
  motes(x, y, z, col, n = 10, r = 0.7, rise = 1.6, life = 1.2, size = 0.08) {
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), d = Math.sqrt(R()) * r; this.add.add(x + Math.cos(a) * d, y + rnd(0, 0.4), z + Math.sin(a) * d, rnd(-0.2, 0.2), rise * rnd(0.5, 1.4), rnd(-0.2, 0.2), life * rnd(0.6, 1.3), size * rnd(0.6, 1.4), 0.02, col[0], col[1], col[2], 1, 0, 0.5, 0); }
  }
  smoke(x, y, z, n = 6, o = {}) {
    const c = o.col || this.dust, sp = o.sp ?? 1.2, size = o.size ?? 0.6;
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), s = sp * rnd(0.3, 1), r = (o.r || 0.2) * R();
      this.alpha.add(x + Math.cos(a) * r, y + rnd(0, 0.2), z + Math.sin(a) * r, Math.cos(a) * s + (o.wx || 0), (o.up ?? 0.6) * rnd(0.5, 1.5), Math.sin(a) * s, (o.life ?? 1.2) * rnd(0.7, 1.3), size * 0.5, size * rnd(1.1, 1.7), c[0], c[1], c[2], (o.a ?? 0.5) * 0.7, 1, o.drag ?? 2.5, o.grav ?? -0.2);
    }
  }
  debris(x, y, z, n = 10, sp = 4, col = [0.25, 0.2, 0.16], size = 0.07) {
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), s = sp * rnd(0.3, 1); this.alpha.add(x, y, z, Math.cos(a) * s * 0.6, s * rnd(0.8, 1.5), Math.sin(a) * s * 0.6, rnd(0.5, 0.9), size * rnd(0.6, 1.4), size * 0.6, col[0], col[1], col[2], 1, 6, 0.5, 14); }
  }
  fire(x, y, z, s = 1, n = 1) {
    for (let i = this.n(n); i > 0; i--) this.add.add(x + rnd(-0.3, 0.3) * s, y + rnd(0, 0.2) * s, z + rnd(-0.3, 0.3) * s, rnd(-0.3, 0.3) * s, rnd(1.5, 3) * s, rnd(-0.3, 0.3) * s, rnd(0.4, 0.8), 0.75 * s * rnd(0.7, 1.2), 0.2 * s, 3.2, 1.1, 0.25, 0.55, 3, 0.5, -1, 0, 2);
  }
  /** Continuous flame. */
  flame(x, y, z, s = 1, o = {}) {
    let acc = 0;
    return this.emit(dt => {
      acc += dt * 16; let k = Math.floor(acc); acc -= k;
      while (k-- > 0) {
        this.fire(x, y, z, s, 1);
        if (R() < 0.12) this.add.add(x, y + s * 0.6, z, rnd(-0.6, 0.6), rnd(1.5, 3.5), rnd(-0.6, 0.6), rnd(1, 2), 0.04 * s + 0.02, 0.01, 5, 1.5, 0.3, 1, 0, 0.3, -0.5);
        if (o.smoke !== false && R() < 0.15) this.alpha.add(x, y + s * 1.4, z, 0.4, 1.6, 0.2, 3, s * 0.6, s * 2.6, 0.08, 0.07, 0.07, 0.3, 1, 0.2, -0.1);
        if (R() < 0.3) this.add.add(x, y + s * 0.5, z, 0, 0, 0, 0.3, s * 2.4, s * 2.6, 1.6, 0.55, 0.15, 0.08, 0);
      }
    });
  }
  explode(x, y, z, r = 2, col = COL.fire) {
    this.glow(x, y + 0.5, z, col, r * 1.2, 0.3, 0.6 * this.flashK);
    for (let i = this.n(14); i > 0; i--) { const a = rnd(0, TAU), s = r * rnd(0.5, 2.2); this.add.add(x, y + 0.3, z, Math.cos(a) * s, rnd(0.5, 4), Math.sin(a) * s, rnd(0.4, 0.9), r * 0.25, r * 0.45, col[0] * 0.6, col[1] * 0.6, col[2] * 0.6, 0.45, 3, 4, -2); }
    this.sparks(x, y + 0.3, z, col, 24, r * 4, 0.8, 0.05);
    this.smoke(x, y + 0.3, z, 8, { col: [0.12, 0.1, 0.09], sp: r, size: r * 0.7, up: 2, life: 1.8, a: 0.5 });
    this.light(x, y + 1.5, z, col, 30, 0.5);
  }
  firework(x, y, z, col) {
    this.glow(x, y, z, col, 3, 0.4, 0.5 * this.flashK);
    for (let i = this.n(70); i > 0; i--) {
      const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), s = rnd(5, 7);
      this.add.add(x, y, z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, rnd(1, 1.8), 0.12, 0.05, col[0], col[1], col[2], 1, 2, 1.6, 1.5, 0.06);
    }
  }
  light(x, y, z, col, power = 20, life = 0.3) {
    if (!this.lights.length) return;
    let l = this.lights[0]; for (const o of this.lights) if (o.userData.t < l.userData.t) l = o;
    const m = Math.max(...col); l.color.setRGB(col[0] / m, col[1] / m, col[2] / m); l.position.set(x, y, z);
    Object.assign(l.userData, { t: life, life, power: power * 0.6 * (0.2 + 0.8 * this.flashK) }); l.distance = 8 + power * 0.2;
  }
  /** Expanding ring on the ground. */
  wave(x, y, z, r, col = COL.gold, life = 0.6) {
    const mat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Vector3(...col) }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform vec3 uC; uniform float uT; void main(){ float d = length(vP); float e = 0.1 + 0.85 * uT; float a = exp(-abs(d - e) * 18.0) + smoothstep(e, 0.0, d) * 0.12; gl_FragColor = vec4(uC * a * (1.0 - uT) * step(d, 1.0), 1.0); }' });
    const m = new THREE.Mesh(this.ringGeo, mat); m.position.set(x, y + 0.05, z); m.scale.setScalar(r); m.renderOrder = 6; this.scene.add(m);
    this.rings.push({ m, t: 0, life });
  }
  bolt(a, b, col = COL.storm, o = {}) {
    const pts = [a.clone()], n = o.n || Math.max(4, Math.round(a.distanceTo(b) / 0.6)), j = o.j ?? Math.min(0.8, a.distanceTo(b) * 0.08);
    for (let i = 1; i < n; i++) pts.push(a.clone().lerp(b, i / n).add(new THREE.Vector3(rnd(-j, j), rnd(-j, j), rnd(-j, j))));
    pts.push(b.clone());
    this.bolts.push({ pts, col, t: 0, life: o.life || 0.3, w: o.w || 0.06 });
  }
  streak(a, b, col, w = 0.1, life = 0.3) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life }); }
  dart(a, b, col, w = 0.08, life = 0.3, arc = 0) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life, fly: true, arc }); }
  pillar(x, y, z, col, h = 6, w = 0.6, life = 0.8) { this.beams.push({ a: new THREE.Vector3(x, y, z), b: new THREE.Vector3(x, y + h, z), col: [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], w, t: 0, life, pillar: true }); }

  update(dt, cam) {
    this.cam.copy(cam.position);
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= dt) <= 0) { this.timers.splice(i, 1); t.fn(); } }
    for (const e of this.emitters) e(dt, this);
    this.add.update(dt); this.alpha.update(dt);
    for (const l of this.lights) { const u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = Math.max(0, u.t / u.life) * u.power; } else l.intensity = 0; }
    this.rings = this.rings.filter(r => { r.t += dt; const k = Math.min(1, r.t / r.life); r.m.material.uniforms.uT.value = 1 - (1 - k) ** 2; if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); return false; } return true; });
    const Rb = this.rib; Rb.n = 0;
    this.bolts = this.bolts.filter(b => (b.t += dt) < b.life);
    for (const b of this.bolts) {
      const a = (1 - b.t / b.life) * (0.6 + 0.4 * R());
      for (let i = 0; i < b.pts.length - 1; i++) { Rb.beam(b.pts[i], b.pts[i + 1], b.w * 3, b.col, a * 0.35, this.cam); Rb.beam(b.pts[i], b.pts[i + 1], b.w * 0.6, COL.white, a, this.cam); }
    }
    this.beams = this.beams.filter(b => (b.t += dt) < b.life);
    for (const b of this.beams) {
      const k = 1 - b.t / b.life;
      if (b.fly) {
        const at = (v, u) => { v.lerpVectors(b.a, b.b, u); v.y += Math.sin(u * Math.PI) * b.arc; return v; };
        const u1 = Math.min(1, 1.15 - k), u0 = Math.max(0, 0.8 - k), al = Math.min(1, k * 3);
        at(_t, u0);
        for (let i = 1; i <= 4; i++) { at(_h, u0 + (u1 - u0) * i / 4); Rb.beam(_t, _h, b.w, b.col, al * (i - 1) / 4, this.cam, i === 4 ? al * 0.5 : al * i / 4); _t.copy(_h); }
        continue;
      }
      Rb.beam(b.a, b.b, b.w * (b.pillar ? 0.6 + 0.4 * k : k), b.col, k, this.cam, b.pillar ? 0 : k);
    }
    Rb.flush();
  }
}
