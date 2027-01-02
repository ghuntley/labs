// Particles, beams, tracers, shock rings, weather and ambient emitters.
import * as THREE from './three.js';
import { G, FOG_GLSL } from './materials.js';
import { rng, clamp } from '../util.js';

const U = v => ({ value: v });

// One instanced draw for many camera-facing quads.
class Quads {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('iP', 4); this.B = mk('iV', 4); this.C = mk('iC', 4); this.D = mk('iK', 4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tNoise: G.tNoise, uFogA: G.uFogA, uFogSun: G.uFogSun, uFogSunCol: G.uFogSunCol, uFogC: U(new THREE.Color()), uFogD: U(0), uAmb: U(new THREE.Color(1, 1, 1)) },
      vertexShader: `attribute vec4 iP, iV, iC, iK; varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying vec3 vW; varying vec2 vO; varying float vL; varying float vPl;
        void main(){ vUv = position.xy; vO = position.xy; vC = iC; vK = iK; vPl = 0.0;
          vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); vec3 v = mat3(viewMatrix) * iV.xyz; vec2 off;
          if (iK.x > 1.5 && iK.x < 2.5) { // stretched along velocity
            vec3 ax = normalize(v + 1e-5); vec3 cr = cross(ax, normalize(mv.xyz)); vec3 sd = normalize(cr + 1e-5);
            vPl = iK.w; if (iK.w > 0.5) vC.a *= smoothstep(0.08, 0.45, length(cr)); // seen end-on a streak would smear
            else vC.a *= 0.35 + 0.65 * smoothstep(0.0, 0.12, length(cr));
            mv.xyz += ax * position.y * iV.w + sd * position.x * iP.w * (iK.w > 0.5 ? 1.0 - 0.6 * (position.y * 0.5 + 0.5) : 1.0);
          } else if ((iK.x > 2.5 && iK.x < 3.5) || (iK.x > 5.5 && iK.x < 6.5)) { // flat on the ground
            mv.xyz += mat3(viewMatrix) * vec3(position.x, 0.0, position.y) * iP.w;
          } else { float c = cos(iK.z), s = sin(iK.z); off = mat2(c, s, -s, c) * position.xy; mv.xy += off * iP.w; vO = off;
            if (iK.x > 0.5 && iK.x < 8.5 && (iK.x < 1.5 || iK.x > 6.5)) vC.a *= smoothstep(0.3, 1.6, -mv.z / max(iP.w, 0.01)); }
          vL = iV.w;
          vW = iP.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tNoise; uniform vec3 uFogC, uAmb; uniform float uFogD; varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying vec3 vW; varying vec2 vO; varying float vL; varying float vPl; ${FOG_GLSL}
        void main(){ float r = length(vUv); float a; vec3 c = vC.rgb; float thru = 0.0;
          if (vK.x < 0.5) a = pow(max(1.0 - r, 0.0), 2.0);
          else if (vK.x < 1.5) { float n = texture2D(tNoise, vUv * 0.35 + vK.w).r * 0.65 + texture2D(tNoise, vUv * 0.9 + vK.w * 1.7).g * 0.35;
            a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.9) * (0.5 + n); ${additive ? 'c *= 0.4 + n * 1.4;' : 'c *= uAmb * (0.65 + 0.5 * n + 0.2 * vUv.y);'} }
          else if (vK.x < 2.5) { a = pow(max(1.0 - abs(vUv.x), 0.0), 1.5) * smoothstep(1.0, vPl > 0.1 ? 0.0 : 0.6, abs(vUv.y)); if (vPl > 0.5) { float u = vUv.y * 0.5 + 0.5; a = pow(max(1.0 - abs(vUv.x), 0.0), 1.5) * smoothstep(0.0, 0.08, u) * pow(1.0 - u, 1.6); } }
          else if (vK.x < 3.5) a = vK.w > 0.5 ? smoothstep(0.045, 0.0, abs(r - 0.85)) + step(r, 0.85) * (0.025 + 0.1 * smoothstep(0.45, 0.85, r)) + smoothstep(0.03, 0.0, abs(r - vK.y)) * 0.45 + step(r, vK.y) * 0.035 : smoothstep(0.07, 0.0, abs(r - 0.85)) + smoothstep(0.25, 0.0, abs(r - 0.85)) * 0.2;
          else if (vK.x < 4.5) { a = smoothstep(1.0, 0.93, r) * (0.08 + pow(r, 4.0) * 0.9); c *= 0.6 + 0.6 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + r * 1.3 + vK.w)); a += smoothstep(0.2, 0.0, length(vUv - vec2(-0.35, 0.4))) ; }
          else if (vK.x > 8.5) { vec2 q = abs(vUv); a = max(exp(-q.y * 40.0) * max(1.0 - q.x, 0.0), exp(-q.x * 40.0) * max(1.0 - q.y * 1.6, 0.0)); }
          else if (vK.x < 6.5) { float n = texture2D(tNoise, vUv * 0.4 + vK.w).r; a = smoothstep(1.0, 0.3, r + (n - 0.5) * 0.8); }
          else {
            vec2 q = vUv * 0.26 + vK.w * 7.0; float t = vK.y;
            float n1 = texture2D(tNoise, q + vec2(0.0, t * 0.08)).r, n2 = texture2D(tNoise, q * 2.1 + 0.31 - t * 0.08).g, n3 = texture2D(tNoise, q * 4.3 + 0.7).b;
            float n = n1 * 0.6 + n2 * 0.3 + n3 * 0.1;
            float body = (1.0 - r) * 1.3 + (n - 0.5) * 1.25 - smoothstep(0.7, 1.0, r);
            float lit = clamp(0.6 + vO.y * 0.35 + (n2 - 0.5) * 1.2 + (n1 - 0.5) * 0.9, 0.2, 1.4);
            if (vK.x < 7.5) { // fire cooling to soot
              a = smoothstep(0.1 + t * 0.3, 0.6 + t * 0.3, body);
              float h = clamp(body * 0.6 + (n1 - 0.5) * 0.8 + (n2 - 0.5) * 0.7 + 0.5 - t * 1.5, 0.0, 1.4);
              vec3 fire = mix(vec3(0.45, 0.04, 0.0), vec3(2.2, 0.42, 0.04), smoothstep(0.1, 0.55, h));
              fire = mix(fire, vec3(4.2, 1.6, 0.3), smoothstep(0.55, 0.95, h)); fire = mix(fire, vec3(7.0, 4.8, 2.4), smoothstep(0.95, 1.4, h));
              float k = max(vC.r, 1e-3); fire *= k * mix(vec3(1.0), vC.rgb / k, 0.25);
              vec3 soot = vec3(0.07, 0.062, 0.058) * uAmb * lit;
              c = mix(soot, fire, smoothstep(0.05, 0.35, h));
              thru = smoothstep(0.1, 0.8, h) * 0.65; if (vL > 0.5) { a *= smoothstep(0.0, 0.3, h); c = fire; }
            } else { a = smoothstep(0.1 + t * 0.3, 0.75, body) * 0.9; c *= uAmb * lit; }
          }
          a *= vC.a; if (a < 0.003) discard;
          ${additive ? 'float fd = exp(-length(vW - cameraPosition) * uFogD); gl_FragColor = vec4(c * a * fd, 1.0);' : 'gl_FragColor = vec4(mix(fwFog(c, vW, uFogC, uFogD), c, thru), min(a, 1.0));'}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 11 : 10;
  }
  push(x, y, z, s, vx, vy, vz, len, r, g, b, a, kind, t, rot, seed) {
    if (this.n >= this.max) return; const i = this.n++ * 4, A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = s; B[i] = vx; B[i + 1] = vy; B[i + 2] = vz; B[i + 3] = len;
    C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a; D[i] = kind; D[i + 1] = t; D[i + 2] = rot; D[i + 3] = seed;
  }
  flush() { this.g.instanceCount = this.n; for (const a of [this.A, this.B, this.C, this.D]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4)); a.needsUpdate = true; } }
  dispose() { this.g.dispose(); this.mat.dispose(); }
}

const WEATHER = {
  snow: { n: 2500, v: [1.2, -1.6, 0.4], s: 0.035, c: [1, 1, 1, 0.85], box: 30, sway: 0.6 },
  sleet: { n: 2500, v: [3, -9, 1], s: 0.009, len: 0.22, c: [0.8, 0.85, 0.9, 0.42], box: 26 },
  rain: { n: 3000, v: [1.5, -16, 0.5], s: 0.007, len: 0.32, c: [0.7, 0.75, 0.8, 0.3], box: 26 },
  ash: { n: 1200, v: [0.8, -0.6, 0.3], s: 0.03, c: [0.25, 0.23, 0.22, 0.8], box: 30, sway: 0.8 },
  embers: { n: 500, v: [1, 1.2, 0.3], s: 0.03, c: [6, 1.8, 0.3, 1], box: 30, sway: 1, add: true },
  dust: { n: 700, v: [5, 0.1, 1.5], s: 0.02, len: 0.12, c: [0.8, 0.7, 0.55, 0.35], box: 30, sway: 0.5 },
  motes: { n: 300, v: [0.2, 0.1, 0.1], s: 0.014, c: [1.2, 1.1, 0.8, 0.5], box: 24, sway: 0.5, add: true },
  spores: { n: 500, v: [0.3, 0.25, 0.2], s: 0.04, c: [0.6, 2.2, 1.6, 0.8], box: 30, sway: 0.7, add: true },
  bubbles: { n: 600, v: [0.1, 0.9, 0.1], s: 0.04, c: [0.7, 1.0, 1.1, 0.5], box: 30, sway: 0.4, add: true },
  drift: { n: 1500, v: [7, -0.3, 2], s: 0.02, len: 0.15, c: [0.85, 0.9, 1, 0.5], box: 30, sway: 0.5 },
};

export class FX {
  constructor(R) {
    this.R = R; this.k = R.q.fx; this.rand = rng(99);
    this.add = new Quads(Math.round(3000 * Math.max(0.4, this.k)), true); this.soft = new Quads(Math.round(4000 * Math.max(0.4, this.k)), false);
    this.root = new THREE.Group(); this.root.add(this.soft.mesh, this.add.mesh); R.scene.add(this.root);
    this.parts = []; this.flashes = []; this.weather = null; this.emitters = []; this.c = new THREE.Color(); this.flashK = 1; this.gain = 1;
  }
  setEnv(e, W) {
    for (const q of [this.add, this.soft]) { q.mat.uniforms.uFogC.value.copy(this.R.scene.fog.color); q.mat.uniforms.uFogD.value = this.R.scene.fog.density; }
    const amb = e.smoke ?? 0.6; this.soft.mat.uniforms.uAmb.value.setScalar(amb);
    this.gain = 1 / Math.max(0.8, e.look?.exp ?? 1); // fire keeps its color in scenes exposed for the dark
    this.dust = e.dust ?? 0x8a8070; this.vacuum = !!e.vacuum;
    this.reset();
    const w = WEATHER[e.weather]; this.weather = null;
    if (w) { const n = Math.round(w.n * this.k), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = this.rand(); const lit = w.len ? Math.min(1, amb / 0.6) : 1; this.weather = { ...w, n, a, t: 0, c: [w.c[0] * lit, w.c[1] * lit, w.c[2] * lit, w.c[3]] }; }
    this.emitters = (W?.emitters || []).map(m => ({ ...m, y: (W.indoor || m.abs ? 0 : W.ground(m.x, m.z)) + m.y, acc: 0 }));
    this.W = W;
  }
  clear() { this.parts = []; this.flashes = []; }
  col(c, k = 1) { this.c.set(c); return [this.c.r * k, this.c.g * k, this.c.b * k]; }
  // p: {x,y,z,vx,vy,vz,life,s0,s1,c:[r,g,b],a,kind,add,g,drag,len,rot,spin}
  emit(p) {
    if (this.parts.length > 2500 * this.k) return;
    p.t = 0; p.vx ||= 0; p.vy ||= 0; p.vz ||= 0; p.s1 ??= p.s0; p.a ??= 1; p.kind ??= 0; p.rot ??= this.rand() * 6.28; p.seed = this.rand();
    this.parts.push(p); return p;
  }
  n(k) { return Math.max(1, Math.round(k * this.k)); }
  light(x, y, z, c, i, life = 0.2, r = 25) { if (this.flashK > 0) this.flashes.push({ p: new THREE.Vector3(x, y, z), c, i0: i * this.flashK, i, r, t: 0, life }); }

  // immediate-mode draws for this frame
  glow(x, y, z, s, c, k = 3, a = 1) { const [r, g, b] = this.col(c, k); this.add.push(x, y, z, s, 0, 0, 0, 0, r, g, b, a, 0, 0, 0, 0); }
  // a four-pointed star of light
  glint(x, y, z, s, c, k = 4, a = 1) { const [r, g, b] = this.col(c, k); this.add.push(x, y, z, s, 0, 0, 0, 0, r, g, b, a, 9, 0, 0, 0); }
  beam(a, b, w, c, k = 4, al = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 0.01) return;
    const [r, g, bl] = this.col(c, k), mx = a.x + dx / 2, my = a.y + dy / 2, mz = a.z + dz / 2;
    this.add.push(mx, my, mz, w, dx, dy, dz, L / 2, r, g, bl, al, 2, 0, 0, 0);
  }
  // a column of light that fades out with height
  beacon(x, y, z, h, w, c, k = 1.5, a = 1) { const [r, g, b] = this.col(c, k); this.add.push(x, y + h / 2, z, w, 0, 1, 0, h / 2, r, g, b, a, 2, 0, 0, 1); }
  laser(a, b, c, w = 0.05) { this.beam(a, b, w * 3, c, 2.5, 0.6); this.beam(a, b, w, 0xffffff, 3, 0.9); }
  ring(x, y, z, r, c, k = 2, a = 1, fill = -1) { const [R, G2, B] = this.col(c, k); this.add.push(x, y + 0.15, z, r / 0.85, 0, 0, 0, 0, R, G2, B, a, 3, fill * 0.85, 0, fill >= 0 ? 1 : 0); }
  bubble(x, y, z, r, c = 0xffffff, k = 1.2, a = 1, seed = 0) { const [R, G2, B] = this.col(c, k); this.add.push(x, y, z, r, 0, 0, 0, 0, R, G2, B, a, 4, 0, 0, seed); }
  streak(x, y, z, vx, vy, vz, w, len, c, k = 4, plume = 0) { const [r, g, b] = this.col(c, k); this.add.push(x, y, z, w, vx, vy, vz, len, r, g, b, 1, 2, 0, 0, plume); }

  tracer(a, b, c, life = 0.08, w = 0.03) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    this.emit({ x: a.x + dx / 2, y: a.y + dy / 2, z: a.z + dz / 2, ax: dx, ay: dy, az: dz, len: L / 2, kind: 2, s0: w, life, c: this.col(c, 5), add: true });
  }
  sparks(x, y, z, c = 0xffa040, n = 10, sp = 8, dir) {
    const col = this.col(c, 5), R = this.rand;
    for (let i = 0; i < this.n(n); i++) {
      let vx = R.range(-1, 1), vy = R.range(-0.3, 1), vz = R.range(-1, 1); if (dir) { vx += dir.x; vy += dir.y; vz += dir.z; }
      const s = sp * R.range(0.4, 1.2); this.emit({ x, y, z, vx: vx * s, vy: vy * s, vz: vz * s, kind: 2, s0: 0.025, len: 0.18, life: R.range(0.2, 0.55), c: col, add: true, g: 12, drag: 1.5 });
    }
    this.emit({ x, y, z, s0: 0.5, s1: 0.15, life: 0.1, c: this.col(c, 3 * this.gain), add: true });
  }
  puff(x, y, z, c = this.dust, n = 4, s = 0.8, life = 1.2, up = 0.8, a = 0.4) {
    const col = this.col(c), R = this.rand;
    for (let i = 0; i < this.n(n); i++) this.emit({ x: x + R.range(-0.3, 0.3) * s, y, z: z + R.range(-0.3, 0.3) * s, vx: R.range(-1, 1) * s, vy: up * R.range(0.5, 1.3), vz: R.range(-1, 1) * s, kind: 1, s0: s * 0.5, s1: s * 1.6, life: life * R.range(0.7, 1.3), c: col, a, drag: 1.5, spin: R.range(-0.6, 0.6), fin: 0.15 });
  }
  muzzle(p, c) { this.emit({ x: p.x, y: p.y, z: p.z, s0: 0.28, s1: 0.12, life: 0.06, c: this.col(c, 5 * this.gain), add: true }); this.light(p.x, p.y, p.z, c, 6 * this.gain, 0.07, 10); }
  explode(x, y, z, r = 5, c = 0xff7a2a) {
    const R = this.rand, s = r / 5, vac = this.vacuum, K = this.gain;
    const gy = this.W ? this.W.height(x, z) : -1e9, low = y - gy < r * 0.8;
    const cy = low ? Math.max(y, gy + r * 0.35) : y;
    this.emit({ x, y: cy, z, s0: r * 0.9, s1: r * 1.5, life: 0.14, c: this.col(0xff9040, 2.2 * K), add: true, a: Math.max(0.25, this.flashK) });
    this.emit({ x, y: cy, z, s0: r * 1.1, s1: r * 1.7, life: 0.7, c: this.col(c, 0.9 * K), add: true, a: 0.6 });
    this.light(x, cy + 2 * s, z, c, 260 * s * s * K, 0.7, r * 8);
    const tint = this.col(c, K), hot = this.col(0xffffff, K);
    // soot behind the fire
    if (!vac) for (let i = 0; i < this.n(9); i++) {
      const a = R() * 6.28, sp = R.range(1, 4) * s;
      this.emit({ x: x + Math.cos(a) * r * 0.3, y: cy + R.range(0, 0.4) * r, z: z + Math.sin(a) * r * 0.3, vx: Math.cos(a) * sp, vy: R.range(2, 5.5) * s, vz: Math.sin(a) * sp, kind: 8, s0: r * 0.45, s1: r * R.range(1.0, 1.4), life: R.range(2.2, 3.8), c: this.col(0x4a443e), a: 0.75, drag: 1.5, g: -0.7 * s, spin: R.range(-0.4, 0.4), fin: 0.18, hold: 0.35 });
    }
    // billows of fire that cool into smoke
    const n = this.n(vac ? 12 : 11);
    for (let i = 0; i < n; i++) {
      const core = i >= n - 3, a = R() * 6.28, e = low ? R.range(0.05, 1.4) : R.range(-1.2, 1.2), sp = (core ? R.range(0.5, 2.5) : R.range(4, 8)) * s * (vac ? 1.3 : 1);
      const dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e), o = core ? 0.1 : 0.25;
      this.emit({ x: x + dx * r * o, y: cy + dy * r * o, z: z + dz * r * o, vx: dx * sp, vy: dy * sp + (vac ? 0 : 1.5 * s), vz: dz * sp, kind: 7, s0: r * 0.4, s1: r * (core ? 0.95 : R.range(0.65, 0.85)),
        life: (vac ? R.range(0.6, 1.0) : R.range(0.8, 1.35)) * (core ? 0.9 : 1), c: core ? hot : tint, drag: 3.2, g: vac ? 0 : -1.2 * s, spin: R.range(-1, 1), hold: vac ? 0.3 : 0.55, len: vac ? 1 : 0 });
    }
    // sparks and embers
    const col = this.col(0xffa040, 6 * K), q = Math.sqrt(s);
    for (let i = 0; i < this.n(30); i++) {
      const a = R() * 6.28, e = low ? R.range(0.1, 1.4) : R.range(-1.3, 1.3), sp = R.range(8, 22) * q * (vac ? 1.4 : 1);
      this.emit({ x, y: cy, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp, kind: 2, s0: 0.035 * q, len: 0.35 * q, life: R.range(0.3, 0.9), c: col, add: true, g: vac ? 0 : 12, drag: vac ? 0.8 : 1.6 });
    }
    for (let i = 0; i < this.n(10); i++) this.emit({ x, y: cy, z, vx: R.range(-8, 8) * s, vy: (low ? R.range(5, 13) : R.range(-8, 8)) * s, vz: R.range(-8, 8) * s, kind: 5, s0: R.range(0.08, 0.2) * q, life: R.range(0.8, 1.5), c: this.col(0x201c18), g: vac ? 0 : 14, spin: 8 });
    if (!vac) for (let i = 0; i < this.n(10); i++) this.emit({ x: x + R.range(-0.4, 0.4) * r, y: cy + R.range(0, 0.5) * r, z: z + R.range(-0.4, 0.4) * r, vx: R.range(-3, 3) * s, vy: R.range(2, 6) * s, vz: R.range(-3, 3) * s, s0: 0.07 * q, s1: 0.03 * q, life: R.range(1, 2.2), c: this.col(0xff7020, 6 * K), add: true, drag: 1.2, g: 1 });
    if (this.W && !vac && y - gy < r) {
      this.emit({ x, y: gy + 0.2, z, kind: 3, s0: r * 0.3, s1: r * 1.6, life: 0.35, c: this.col(c, 0.8 * K), add: true });
      this.puff(x, gy + 0.5, z, this.dust, 8, r * 0.5, 2, 0.6, 0.45);
      if (this.decals === undefined) this.decals = [];
      this.decals.push({ x, y: gy + 0.06, z, r: r * 0.6, seed: R() }); if (this.decals.length > 24) this.decals.shift();
    }
  }
  shock(x, y, z, r, c, life = 0.6) { this.emit({ x, y: y + 0.2, z, kind: 3, s0: 0.5, s1: r, life, c: this.col(c, 2 * this.gain), add: true }); }

  update(dt, cam) {
    const R = this.rand;
    for (const e of this.emitters) {
      if (e.off || Math.hypot(e.x - cam.x, e.z - cam.z) > (e.far || 160)) continue;
      e.acc += dt * (e.rate || 8) * this.k; const s = e.s || 1;
      while (e.acc > 1) {
        e.acc--;
        if (e.kind === 'fire') {
          this.emit({ x: e.x + R.range(-0.5, 0.5) * s, y: e.y, z: e.z + R.range(-0.5, 0.5) * s, vy: R.range(1.5, 3) * s, vx: 0.4, kind: 1, s0: 0.7 * s, s1: 0.2 * s, life: R.range(0.5, 1), c: this.col(e.c || 0xff5a18, 2.0 * this.gain), add: true, spin: 2 });
          if (R() < 0.5) this.emit({ x: e.x + R.range(-0.4, 0.4) * s, y: e.y + 0.2 * s, z: e.z + R.range(-0.4, 0.4) * s, vy: R.range(1.6, 2.8) * s, vx: 0.4, kind: 7, s0: 0.75 * s, s1: 0.45 * s, life: R.range(0.6, 1.1), c: this.col(e.c || 0xff6a20, 0.8 * this.gain), spin: 1, hold: 0.4, len: 1 });
          if (R() < 0.3) this.emit({ x: e.x, y: e.y + 1.5 * s, z: e.z, vx: 0.8, vy: 2.5 * s, kind: 8, s0: 0.9 * s, s1: 3.8 * s, life: 4, c: this.col(0x3a3430), a: 0.6, fin: 0.2, spin: 0.3 });
        } else if (e.kind === 'smoke') this.emit({ x: e.x, y: e.y, z: e.z, vx: 1.2, vy: 3 * s, vz: 0.3, kind: 8, s0: 1.7 * s, s1: 7.5 * s, life: 7, c: this.col(e.c || 0x403a36), a: 0.6, fin: 0.1, spin: 0.2 });
        else if (e.kind === 'steam') this.emit({ x: e.x + R.range(-2, 2) * s, y: e.y, z: e.z + R.range(-2, 2) * s, vx: 0.6, vy: R.range(0.6, 1.4), kind: 1, s0: 1.5 * s, s1: 5 * s, life: 5, c: this.col(e.c || 0xdddddd), a: e.a || 0.18, fin: 0.3, spin: 0.2 });
        else if (e.kind === 'sparks' && R() < 0.15) this.sparks(e.x, e.y, e.z, e.c || 0xffb060, 8, 4);
      }
    }
    const P = this.parts; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[j++] = p;
      const u = p.t / p.life;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
      if (p.g) p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.spin) p.rot += p.spin * dt;
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      const a = p.a * (p.hold ? clamp((1 - u) / (1 - p.hold), 0, 1) : 1 - u) * (p.fin ? Math.min(1, u / p.fin) : 1);
      (p.add ? this.add : this.soft).push(p.x, p.y, p.z, s, p.ax ?? p.vx, p.ay ?? p.vy, p.az ?? p.vz, p.len || 0, p.c[0], p.c[1], p.c[2], a, p.kind, u, p.rot, p.kind === 3 ? 0 : p.seed);
    }
    P.length = j;
    if (this.decals) for (const d of this.decals) this.soft.push(d.x, d.y, d.z, d.r, 0, 0, 0, 0, 0.03, 0.03, 0.03, 0.55, 6, 0, 0, d.seed);
    const w = this.weather;
    if (w) {
      w.t += dt; const B = w.box, q = w.add ? this.add : this.soft, A = w.a, wrapv = (v, c) => c + ((((v - c) % B) + B * 1.5) % B) - B / 2;
      for (let i = 0; i < w.n; i++) {
        const o = i * 4, sp = 0.7 + A[o + 3] * 0.6, t = w.t * sp, sw = w.sway ? Math.sin(w.t * 1.3 + i) * w.sway : 0;
        const x = wrapv(A[o] * B + w.v[0] * t + sw, cam.x), y = wrapv(A[o + 1] * B + w.v[1] * t, cam.y), z = wrapv(A[o + 2] * B + w.v[2] * t + sw * 0.7, cam.z);
        const near = clamp((Math.hypot(x - cam.x, y - cam.y, z - cam.z) - (w.len ? 1 : 1.5)) / (w.len ? 3 : 2), 0, 1); if (near <= 0) continue;
        q.push(x, y, z, w.s * sp * 1.5, w.v[0], w.v[1], w.v[2], w.len || 0, w.c[0], w.c[1], w.c[2], w.c[3] * near, w.len ? 2 : 0, 0, 0, 0);
      }
    }
    for (const f of this.flashes) { f.t += dt; f.i = f.i0 * clamp(1 - f.t / f.life, 0, 1); }
    this.flashes = this.flashes.filter(f => f.t < f.life);
    this.add.flush(); this.soft.flush(); this.add.n = this.soft.n = 0;
  }
  reset() { this.clear(); this.decals = []; }
  dispose() { this.root.removeFromParent(); this.add.dispose(); this.soft.dispose(); }
}
