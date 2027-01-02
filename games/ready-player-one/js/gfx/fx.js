// Particles, ground telegraphs, weapon trails, bolts and shockwaves.
import * as THREE from 'three';
import { shared } from './atmos.js';
import { TAU, clamp } from '../../core/util.js';
import { T } from '../../core/tuning.js';
const MAXC = 0.5; // widest a glowing sprite may be, as half-width over distance
let rand = Math.random;
export const seedFx = f => { rand = f || Math.random; };

const rnd = (a = 0, b = 1) => a + rand() * (b - a);

// sprite atlas cells: 0 glow, 1 smoke, 2 spark, 3 flame, 4 ring, 5 star, 6 shard, 7 flare, 8 fireball, 9 billow
// (8 and 9 are shaped in the shader and erode as they age)
const FILL = [0.12, 0.2, 0.04, 0.12, 0.12, 0.06, 0.3, 0.4, 0.3, 0.4];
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

const _f = new THREE.Vector3();
class Pool {
  constructor(max, tex, additive, noise) {
    this.max = max; this.n = 0; this.floor = 0.03; this.additive = additive; this.gain = 1; this.load = 0;
    this.d = new Float32Array(max * 20); // x y z vx vy vz life max s0 s1 r g b a rot vr drag grav cell stretch
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C);
    this.geo = g;
    this.U = { map: { value: tex }, tNoise: { value: noise }, uAdd: { value: additive ? 1 : 0 }, uK: { value: new THREE.Vector3(1, 1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      // uK: x = gain for large sprites, y = gain for all, z = world scale
      vertexShader: `uniform float uAdd; uniform vec3 uK; attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vC; varying vec4 vQ;
void main(){
  vec4 mv = viewMatrix * vec4(iA.xyz, 1.0);
  float cell = floor(iC.w / 100.0 + 0.001), st = max(iC.w - cell * 100.0, 0.0), depth = max(-mv.z, 0.01);
  // Nothing glows across the whole view: sprites are capped and dimmed by how much of it they cover.
  float cover = iA.w / depth, sz = uAdd > 0.5 ? min(iA.w, depth * ${MAXC.toFixed(2)}) : iA.w;
  vec2 q = position.xy;
  if (st > 0.0) { vec3 v = mat3(viewMatrix) * iC.xyz; vec2 d = normalize(v.xy + 1e-5); float L = min(sz + length(v.xy) * st, depth * 0.5);
    mv.xy += d * q.y * L + vec2(-d.y, d.x) * q.x * sz; }
  else { float c = cos(iC.x), s = sin(iC.x);
    if (iC.y > 0.5) { mv = viewMatrix * vec4(iA.xyz + vec3(q.x * c - q.y * s, 0.0, q.x * s + q.y * c) * iA.w, 1.0); }
    else mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * sz; }
  vUv = (vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) + q * 0.5 + 0.5) / vec2(4.0, 2.0);
  vQ = vec4(q, cell > 7.5 ? cell : 0.0, iC.z);
  vC = iB;
  if (uAdd > 0.5) { vC.a *= smoothstep(0.3, 1.8, -mv.z / uK.z) * mix(1.0, 0.45, smoothstep(0.15, 0.7, cover)); vC.rgb *= uK.y * mix(1.0, uK.x, smoothstep(0.01, 0.06, cover)); }
  else vC.a *= smoothstep(0.8 * uK.z + iA.w * 0.5, 3.0 * uK.z + iA.w * 2.0, -mv.z) * (cell > 8.5 ? mix(1.0, uK.x, smoothstep(0.05, 0.2, cover)) : 1.0);
  gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map, tNoise; uniform float uAdd; varying vec2 vUv; varying vec4 vC; varying vec4 vQ;
void main(){
  if (vQ.z > 7.5) {
    float k = fract(vQ.w), seed = floor(vQ.w) * 0.137, r = length(vQ.xy);
    vec2 uv = vQ.xy * 0.32 + seed;
    float n = texture2D(tNoise, uv + vec2(0.0, -k * 0.12)).r * 0.6 + texture2D(tNoise, uv * 1.9 + vec2(k * 0.1, 0.3)).g * 0.4;
    float body = (1.0 - r) * 1.5 + (n - 0.5) * 1.9 - 0.25;
    if (vQ.z < 8.5) { // fireball: hot core cooling into torn wisps
      float heat = clamp(body - k * 1.15, 0.0, 1.2) * smoothstep(1.0, 0.8, r);
      float a = smoothstep(0.0, 0.35, heat) * vC.a; if (a < 0.004) discard;
      vec3 c = vC.rgb * (0.35 + heat * 1.5) + vec3(1.0, 0.85, 0.6) * smoothstep(0.55, 1.1, heat) * max(vC.r, max(vC.g, vC.b)) * 0.5;
      gl_FragColor = vec4(c * a, 1.0);
    } else { // billow of smoke, lit from above
      float a = smoothstep(0.0, 0.6, body - k * 0.7) * smoothstep(1.0, 0.75, r) * vC.a; if (a < 0.004) discard;
      gl_FragColor = vec4(vC.rgb * (0.55 + n * 0.9), a);
    }
    return;
  }
  float a = texture2D(map, vUv).a * vC.a; if (a < 0.003) discard; gl_FragColor = uAdd > 0.5 ? vec4(vC.rgb * a, 1.0) : vec4(vC.rgb, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, cell = 0, drag = 0, grav = 0, stretch = 0, flat = 0) {
    if (this.n >= this.max) return;
    const o = this.n++ * 20, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1;
    d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = a; d[o + 14] = flat === 2 ? rnd(-0.3, 0.3) : rnd(0, TAU); d[o + 15] = flat === 2 ? 0 : rnd(-1.5, 1.5) * (cell > 7 ? 0.5 : 1); d[o + 16] = drag; d[o + 17] = grav; d[o + 18] = cell + (flat === 1 ? 10 : 0) + (flat === 2 ? 20 : 0); d[o + 19] = stretch;
  }
  update(dt, cam, exposure = 1, scale = 1) {
    const d = this.d, A = this.A.array, B = this.B.array, C = this.C.array, add = this.additive;
    const cp = cam.position, f = cam.getWorldDirection(_f), view = 4 * Math.tan(cam.fov * Math.PI / 360) ** 2 * cam.aspect;
    let i = 0, load = 0;
    while (i < this.n) {
      const o = i * 20; d[o + 6] += dt;
      if (d[o + 6] >= d[o + 7]) { this.n--; if (i < this.n) d.copyWithin(o, this.n * 20, this.n * 20 + 20); continue; }
      const k = d[o + 6] / d[o + 7], dr = Math.exp(-d[o + 16] * dt);
      d[o + 3] *= dr; d[o + 4] = d[o + 4] * dr - d[o + 17] * dt; d[o + 5] *= dr;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 14] += d[o + 15] * dt;
      if (d[o + 1] < this.floor && d[o + 17] > 0) { d[o + 1] = this.floor; d[o + 4] *= -0.3; d[o + 3] *= 0.6; d[o + 5] *= 0.6; }
      const j = i * 4, code = d[o + 18], cell = code % 10, mode = (code / 10) | 0;
      const s = d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k));
      A[j] = d[o]; A[j + 1] = d[o + 1]; A[j + 2] = d[o + 2]; A[j + 3] = s;
      let a;
      if (cell > 7) a = d[o + 13] * Math.min(1, k * (cell === 8 ? 14 : 6)) * Math.min(1, (1 - k) * 3);
      else { const fade = Math.min(1, k * (cell === 1 || cell === 3 ? 5 : 20)) * (1 - k) * (cell === 1 ? 1 : Math.min(1, (1 - k) * 2.5)); a = d[o + 13] * (cell === 1 ? Math.min(1, fade * 1.6) : Math.min(1, fade * 1.5)); }
      B[j] = d[o + 10]; B[j + 1] = d[o + 11]; B[j + 2] = d[o + 12]; B[j + 3] = a;
      if (d[o + 19] > 0) { C[j] = d[o + 3]; C[j + 1] = d[o + 4]; C[j + 2] = d[o + 5]; C[j + 3] = cell * 100 + d[o + 19]; }
      else {
        C[j] = d[o + 14]; C[j + 1] = mode === 1 ? 1 : 0; C[j + 2] = cell > 7 ? 1 + Math.floor(d[o + 7] * 9973) % 60 + Math.min(k, 0.99) : 0; C[j + 3] = cell * 100;
        // how much light (or smoke) this sprite adds to the picture
        const x = d[o] - cp.x, y = d[o + 1] - cp.y, z = d[o + 2] - cp.z, z1 = x * f.x + y * f.y + z * f.z;
        if (z1 > 0.3 * scale) {
          const c = s / z1;
          if (c > (add ? 0.02 : 0.08) && (add || cell === 9) && x * x + y * y + z * z - z1 * z1 < (z1 * 1.1 + s) ** 2) {
            const cc = Math.min(c, add ? MAXC : 0.8), w = 4 * cc * cc * FILL[cell] * a;
            load += add ? w * (0.3 * d[o + 10] + 0.55 * d[o + 11] + 0.15 * d[o + 12]) * (c > 0.15 ? 1 - 0.55 * Math.min(1, (c - 0.15) / 0.55) : 1) : w;
          }
        }
      }
      i++;
    }
    // Hold the sum of all glows under a budget, so a barrage stays readable.
    this.load = load / view * (add ? exposure : 1);
    const cap = add ? T.fxLightBudget : T.fxSmokeBudget, want = this.load > cap ? Math.max(add ? 0.12 : 0.35, (cap / this.load) ** 0.85) : 1;
    this.gain = want < this.gain ? want : this.gain + (want - this.gain) * (1 - Math.exp(-8 * dt));
    this.U.uK.value.set(this.gain, add ? 1 / Math.sqrt(exposure) : 1, scale);
    this.geo.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4)); a.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
  }
}

// ------------------------------------------------------------------ ground decals (telegraphs, zones, selection)
const DECAL_FS = `precision highp float; varying vec2 vP; uniform vec4 uShape; uniform vec3 uCol; uniform float uT, uFill, uKind, uAlpha, uTime, uSeed; uniform sampler2D tNoise;
// uShape: x = kind (0 circle, 1 cone, 2 line, 3 ring), y = radius/len, z = half arc | half width | inner
float sdShape(vec2 p){
  float r = length(p);
  if (uShape.x < 0.5) return r - uShape.y;
  if (uShape.x < 1.5) { vec2 e = vec2(sin(uShape.z), cos(uShape.z)); vec2 q = vec2(abs(p.x), p.y);
    float side = (q.x * e.y - q.y * e.x); return max(r - uShape.y, uShape.z > 3.1 ? -1.0 : side); }
  if (uShape.x < 2.5) { vec2 q = abs(p - vec2(0.0, uShape.y * 0.5)) - vec2(uShape.z, uShape.y * 0.5); return max(q.x, q.y); }
  return max(r - uShape.y, uShape.z - r);
}
float prog(vec2 p){ float r = length(p);
  if (uShape.x > 1.5 && uShape.x < 2.5) return p.y / uShape.y;
  if (uShape.x > 2.5) return (r - uShape.z) / (uShape.y - uShape.z);
  return r / uShape.y; }
void main(){
  vec2 p = vP; float d = sdShape(p); if (d > 0.4) discard;
  float inside = smoothstep(0.06, -0.06, d), edge = smoothstep(0.16, 0.02, abs(d + 0.1)), glow = exp(-max(-d, 0.0) * 1.6) * inside;
  float r = length(p), ang = atan(p.x, p.y);
  vec4 nz = texture2D(tNoise, p * 0.08 + uSeed);
  vec3 c = uCol; float a = 0.0;
  if (uKind < 0.5) { // hostile telegraph
    float pr = prog(p), fill = step(pr, uFill) * inside, front = smoothstep(0.05, 0.0, abs(pr - uFill)) * inside;
    float hatch = step(0.5, fract((p.x + p.y) * 0.9 - uTime * 0.8)) * 0.5 + 0.5;
    if (uShape.x > 1.5 && uShape.x < 2.5) hatch = 0.4 + 0.6 * step(0.5, fract(p.y * 0.5 - abs(p.x) * 0.5 - uTime * 2.0));
    float urg = 0.75 + 0.25 * sin(uTime * (8.0 + uFill * 14.0));
    a = inside * 0.10 + fill * (0.16 + 0.16 * hatch) + glow * 0.22 + edge * 0.9 * urg + front * 0.6;
    c = mix(uCol, uCol * 1.3 + 0.15, front * 0.5 + edge * 0.3);
  } else if (uKind < 1.5) { // soak: stand together
    float chev = step(0.6, fract(r * 0.7 + uTime * 1.2)) * step(0.5, fract(ang * 1.2732 + 0.25) ) ;
    a = inside * 0.18 + glow * 0.5 + edge * 1.2 + chev * inside * 0.35 + smoothstep(0.08, 0.0, abs(r / uShape.y - (1.0 - uFill))) * 0.8;
  } else if (uKind < 2.5) { // lingering pool
    float n = texture2D(tNoise, p * 0.12 + vec2(uTime * 0.03, uSeed)).r + texture2D(tNoise, p * 0.3 - uTime * 0.05).g * 0.5;
    float m = smoothstep(0.3, -0.8, d + (nz.r - 0.5) * 1.5);
    float veins = smoothstep(0.72, 1.0, n);
    a = m * (0.3 + 0.5 * veins) + edge * 0.3;
    c = uCol * (0.25 + veins * 1.3);
  } else if (uKind < 3.5) { // friendly / favour sigil
    float ring = smoothstep(0.12, 0.0, abs(d + 0.15)) + smoothstep(0.06, 0.0, abs(d + 0.9)) * 0.7;
    float runes = step(abs(d + 0.52), 0.22) * step(0.45, fract(ang * 3.8197 + uTime * 0.15)) * step(0.3, fract(ang * 11.46 - uTime * 0.1 + floor(ang * 3.82)));
    float star = smoothstep(0.08, 0.0, abs(sin(ang * 3.0 + uTime * 0.3) * r * 0.25)) * step(r, uShape.y - 0.9) * 0.35;
    a = (ring + runes * 0.6 + star * 0.6 + glow * 0.25 + inside * (0.03 + 0.06 * nz.g)) ;
  } else if (uKind < 4.5) { // selection
    float ring = smoothstep(0.07, 0.02, abs(d + 0.08));
    float ticks = step(abs(d - 0.12), 0.14) * step(abs(fract(ang / 1.5708 + uTime * 0.2) - 0.5), 0.06 + (0.26 - d) * 0.3);
    a = ring * 1.2 + ticks + glow * 0.35 * step(d, 0.0);
  } else if (uKind < 5.5) { // shockwave
    float w = abs(r - uShape.y * uFill); a = (smoothstep(0.22 + uFill * 0.4, 0.0, w) + smoothstep(1.8, 0.0, w) * 0.22 * step(r, uShape.y * uFill)) * (1.0 - uFill) * (0.6 + nz.g);
  } else { // blast scorch flash
    float m = texture2D(tNoise, p * 0.21 + uSeed * 3.0).r; float burn = smoothstep(0.45, 0.75, nz.r * 0.6 + m * 0.6 - uFill * 0.25);
    a = inside * (1.0 - uFill) * (1.0 - uFill) * (0.05 + burn * 0.55 + glow * 0.4) * smoothstep(0.0, -1.2, d + (m - 0.5) * 2.0 + 0.4);
  }
  a *= uAlpha; if (a < 0.004) discard;
  gl_FragColor = vec4(c * a, uKind > 4.5 ? 0.0 : clamp(a, 0.0, 1.0) * 0.55);
}`;

// ------------------------------------------------------------------ trails & bolts share one dynamic ribbon buffer
class Ribbons {
  constructor(max = 6000, noise) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.uv = new Float32Array(max * 3);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUv', new THREE.BufferAttribute(this.uv, 3).setUsage(THREE.DynamicDrawUsage));
    this.U = { tNoise: { value: noise }, uTime: shared.uTime, uK: { value: new THREE.Vector2(1, 1) } };
    // aUv: x across (-1..1), y along, z style (0 plain, 1 soft, 2 churning energy, 3 blade trail)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.U,
      vertexShader: 'attribute vec4 aCol; attribute vec3 aUv; varying vec4 vC; varying vec3 vU; varying float vZ; void main(){ vC = aCol; vU = aUv; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform sampler2D tNoise; uniform float uTime; uniform vec2 uK; varying vec4 vC; varying vec3 vU; varying float vZ;
void main(){
  vec3 c = vC.rgb; float a = vC.a;
  if (vU.z > 2.5) { // blade trail: bright along the tip, streaked toward the hilt
    float e = vU.x * 0.5 + 0.5, n = texture2D(tNoise, vec2(vU.y * 0.15, e * 1.7)).g;
    a *= (e * e * e * e * 0.8 + smoothstep(0.8, 0.92, e) * 0.5) * smoothstep(1.0, 0.92, e) * (0.3 + n * 1.1) * smoothstep(0.3, 1.5, vZ / uK.y);
  } else if (vU.z > 0.5) {
    float x = abs(vU.x), soft = 1.0 - x; soft *= soft;
    if (vU.z > 1.5) {
      float n = texture2D(tNoise, vec2(vU.y * 0.35 - uTime * 2.2, vU.x * 0.18 + 0.3)).r, m = texture2D(tNoise, vec2(vU.y * 0.8 - uTime * 3.7, vU.x * 0.3)).g;
      float core = smoothstep(0.42, 0.0, x + (n - 0.5) * 0.25);
      a *= soft * (0.35 + n * 1.3) * (0.6 + m * 0.8) + core * 0.8;
      c = mix(c, vec3(max(c.r, max(c.g, c.b))) * 1.2, core * 0.6);
    } else a *= soft * 1.6;
    a *= smoothstep(0.4, 2.5, vZ / uK.y);
  }
  gl_FragColor = vec4(c * a * uK.x, 1.0); }`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
  }
  v(x, y, z, c, a, u = 0, w = 0, s = 0) {
    if (this.n >= this.max) return; const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = a;
    this.uv[i * 3] = u; this.uv[i * 3 + 1] = w; this.uv[i * 3 + 2] = s;
  }
  sweep(a, b, c, d, col, a0, a1, v0, v1) {
    if (this.n + 6 > this.max) return;
    this.v(a.x, a.y, a.z, col, a0, -1, v0, 3); this.v(b.x, b.y, b.z, col, a0, 1, v0, 3); this.v(c.x, c.y, c.z, col, a1, 1, v1, 3);
    this.v(a.x, a.y, a.z, col, a0, -1, v0, 3); this.v(c.x, c.y, c.z, col, a1, 1, v1, 3); this.v(d.x, d.y, d.z, col, a1, -1, v1, 3);
  }
  strip(a, b, sa, sb, col, a0, a1, v0, v1, st) {
    if (this.n + 6 > this.max) return;
    this.v(a.x + sa.x, a.y + sa.y, a.z + sa.z, col, a0, 1, v0, st); this.v(a.x - sa.x, a.y - sa.y, a.z - sa.z, col, a0, -1, v0, st); this.v(b.x - sb.x, b.y - sb.y, b.z - sb.z, col, a1, -1, v1, st);
    this.v(a.x + sa.x, a.y + sa.y, a.z + sa.z, col, a0, 1, v0, st); this.v(b.x - sb.x, b.y - sb.y, b.z - sb.z, col, a1, -1, v1, st); this.v(b.x + sb.x, b.y + sb.y, b.z + sb.z, col, a1, 1, v1, st);
  }
  /** One end of a camera-facing strip; returns how bright it may be at that distance. */
  side(p, w, cam, out) {
    _e.subVectors(cam, p); const l = _e.length() || 1e-3, lim = l * 0.22;
    out.crossVectors(_d, _e); const n = out.length();
    if (n < 1e-6 * l) out.set(0, 1, 0).cross(_d); out.normalize().multiplyScalar(Math.min(w, lim));
    return w > lim ? 0.35 + 0.65 * lim / w : 1;
  }
  /** camera-facing strip with a bright core */
  beam(a, b, w, col, al, cam, al2 = al, st = 1) {
    _d.subVectors(b, a); const len = _d.length(); if (len < 1e-5 || w <= 0) return;
    _e.subVectors(cam, a); const t = clamp(_e.dot(_d) / (len * len), 0, 1), near = _p1.copy(a).addScaledVector(_d, t).distanceTo(cam);
    // long strips that pass close by are cut up so each piece turns to the eye
    const n = st === 2 || len > Math.max(near, w) * 3 ? clamp(Math.ceil(len / Math.max(near, w * 2, len / 24)), 2, 24) : 1, rep = len / Math.max(w * 4, 1e-3);
    let k0 = this.side(a, w, cam, _s); _p1.copy(a);
    for (let i = 1; i <= n; i++) {
      const u = i / n; _p2.lerpVectors(a, b, u); const k1 = this.side(_p2, w, cam, _s2);
      this.strip(_p1, _p2, _s, _s2, col, (al + (al2 - al) * (u - 1 / n)) * k0, (al + (al2 - al) * u) * k1, (u - 1 / n) * rep, u * rep, st);
      _p1.copy(_p2); _s.copy(_s2); k0 = k1;
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'aCol', 'aUv']) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize); a.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
  }
}
const _h = new THREE.Vector3(), _m = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _s = new THREE.Vector3(), _s2 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3();

const cr = (a, b, c, d, u) => b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
const curve = (out, a, b, c, d, u) => out.set(cr(a.x, b.x, c.x, d.x, u), cr(a.y, b.y, c.y, d.y, u), cr(a.z, b.z, c.z, d.z, u));

export const COL = { fire: [4, 1.3, 0.25], ember: [5, 1.6, 0.3], storm: [0.8, 1.8, 5], heal: [0.6, 3, 1.2], holy: [4, 2.8, 0.9], venom: [0.8, 3, 0.4], frost: [1, 2.4, 4], blood: [3, 0.3, 0.2], gold: [4, 2.4, 0.6], shadow: [1.6, 0.6, 3.5], white: [3, 3, 3], spirit: [0.5, 1.8, 3.5], jade: [0.5, 3.2, 1.6], copper: [4, 1.6, 0.5], crystal: [2, 2.6, 4], neon: [4, 0.5, 2.6], cyan: [0.4, 2.6, 4], rage: [4, 0.6, 0.2] };

export class FX {
  constructor(scene, noise, q) {
    this.scene = scene; this.noise = noise; this.k = q.particles ?? 1;
    const tex = atlas();
    this.add = new Pool(Math.round(5000 * Math.max(0.3, this.k)), tex, true, noise);
    this.alpha = new Pool(Math.round(1800 * Math.max(0.3, this.k)), tex, false, noise);
    this.rib = new Ribbons(12000, noise); this.scale = 1; this.exposure = 1;
    scene.add(this.alpha.mesh, this.add.mesh, this.rib.mesh);
    this.decals = []; this.free = []; this.bolts = []; this.trails = []; this.timers = []; this.beams = [];
    this.lights = [];
    for (let i = 0; i < (q.fxLights || 0); i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); l.userData.t = 0; scene.add(l); this.lights.push(l); }
    this.clock = 0; this.cam = new THREE.Vector3(); this.dust = [0.55, 0.42, 0.3]; this.flashK = 1;
    this.plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  n(c) { const v = c * this.k; return Math.floor(v) + (rand() < v % 1 ? 1 : 0); }
  clear() { this.add.n = this.alpha.n = 0; this.add.gain = this.alpha.gain = 1; for (const d of [...this.decals]) this.undecal(d); this.bolts = []; this.trails = []; this.timers = []; this.beams = []; for (const l of this.lights) { l.intensity = 0; l.userData.t = 0; } }
  after(t, fn) { this.timers.push({ t, fn }); }

  // ---- emitters
  glow(x, y, z, col, size = 1, life = 0.25, a = 1, cell = 0) { this.add.add(x, y, z, 0, 0, 0, life, size, size * 1.3, col[0], col[1], col[2], a, cell); }
  sparks(x, y, z, col, n = 12, sp = 9, dir = null, life = 0.4, size = 0.05) {
    for (let i = this.n(n); i > 0; i--) {
      let vx = rnd(-1, 1), vy = rnd(-0.3, 1), vz = rnd(-1, 1);
      if (dir) { vx = vx * 0.6 + dir.x * 1.2; vz = vz * 0.6 + dir.z * 1.2; vy += 0.2; }
      const s = sp * rnd(0.4, 1.2);
      this.add.add(x, y, z, vx * s, vy * s, vz * s, life * rnd(0.5, 1.3), size, size * 0.4, col[0], col[1], col[2], 1, 2, 2.5, 12 * this.scale, 0.035);
    }
  }
  burst(x, y, z, col, n = 16, sp = 4, size = 0.3, life = 0.7, grav = 0, cell = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), s = sp * rnd(0.3, 1);
      this.add.add(x, y, z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, life * rnd(0.6, 1.3), size * rnd(0.6, 1.3), size * 0.1, col[0], col[1], col[2], 1, cell, 3, grav);
    }
  }
  motes(x, y, z, col, n = 10, r = 1, rise = 2, life = 1.2, size = 0.12) {
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), d = Math.sqrt(rand()) * r; this.add.add(x + Math.cos(a) * d, y + rnd(0, 0.5), z + Math.sin(a) * d, rnd(-0.3, 0.3), rise * rnd(0.5, 1.4), rnd(-0.3, 0.3), life * rnd(0.6, 1.3), size * rnd(0.6, 1.4), 0.02, col[0], col[1], col[2], 1, 0, 0.5, 0); }
  }
  smoke(x, y, z, n = 6, o = {}) {
    const c = o.col || this.dust, sp = o.sp ?? 2, size = o.size ?? 1;
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), s = sp * rnd(0.3, 1), r = (o.r || 0.3) * rand();
      this.alpha.add(x + Math.cos(a) * r, y + rnd(0, 0.3), z + Math.sin(a) * r, Math.cos(a) * s, (o.up ?? 0.8) * rnd(0.5, 1.5), Math.sin(a) * s, (o.life ?? 1.2) * rnd(0.7, 1.3), size * 0.5, size * rnd(1.1, 1.7), c[0], c[1], c[2], (o.a ?? 0.5) * 0.7, 9, o.drag ?? 2.5, o.grav ?? -0.2);
    }
  }
  ringDust(x, z, r, n = 20, o = {}) {
    const c = o.col || this.dust, u = this.scale, q = r / u;
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), s = r * rnd(1.5, 2.6); this.alpha.add(x + Math.cos(a) * r * 0.2, (o.y || 0) + 0.3 * u, z + Math.sin(a) * r * 0.2, Math.cos(a) * s, rnd(0.3, 1.5) * u, Math.sin(a) * s, rnd(0.8, 1.5), Math.min(1.5, q * 0.15 + 0.4) * u, Math.min(3.5, q * 0.3 + 0.9) * u, c[0], c[1], c[2], (o.a ?? 0.45) * 0.7, 9, 3, -0.3 * u); }
  }
  blood(x, y, z, dir, n = 8, col = [0.35, 0.02, 0.02]) {
    for (let i = this.n(n); i > 0; i--) { const s = rnd(2, 6); this.alpha.add(x, y, z, (dir.x + rnd(-0.5, 0.5)) * s, rnd(0.5, 4), (dir.z + rnd(-0.5, 0.5)) * s, rnd(0.3, 0.6), rnd(0.06, 0.14), 0.04, col[0], col[1], col[2], 0.9, 7, 1, 14); }
  }
  debris(x, z, n = 10, sp = 7, col = [0.25, 0.2, 0.16], y = 0) {
    const u = this.scale;
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), s = sp * u * rnd(0.3, 1); this.alpha.add(x, y + 0.3 * u, z, Math.cos(a) * s * 0.6, s * rnd(0.8, 1.5), Math.sin(a) * s * 0.6, rnd(0.7, 1.2), rnd(0.08, 0.2) * u, 0.1 * u, col[0], col[1], col[2], 1, 6, 0.5, 20 * u); }
  }
  explode(x, y, z, r = 4, col = COL.fire, k = 1) {
    const u = Math.max(1, r / 4), g = 0.75 * k;
    this.glow(x, y + r * 0.3, z, col, r * 0.9, 0.22, 0.35 * this.flashK * k);
    for (let i = Math.max(2, this.n(9 * (0.5 + k * 0.5))); i > 0; i--) {
      const a = rnd(0, TAU), s = r * rnd(0.4, 1.8), o = r * rnd(0, 0.25);
      this.add.add(x + Math.cos(a) * o, y + r * rnd(0.1, 0.4), z + Math.sin(a) * o, Math.cos(a) * s, r * rnd(0.3, 1.3), Math.sin(a) * s, rnd(0.5, 1.0), r * 0.25, r * rnd(0.45, 0.7), col[0] * g, col[1] * g, col[2] * g, 0.8, 8, 3.5, -0.4 * r);
    }
    this.sparks(x, y + 0.5 * u, z, col, 20 * k, r * 3.5, null, 0.8, 0.06 * u);
    for (let i = this.n(6 * (0.5 + k * 0.5)); i > 0; i--) {
      const a = rnd(0, TAU), s = r * rnd(0.3, 1.1);
      this.alpha.add(x + Math.cos(a) * r * 0.2, y + r * 0.3, z + Math.sin(a) * r * 0.2, Math.cos(a) * s, r * rnd(0.4, 0.9), Math.sin(a) * s, rnd(1.1, 1.8), r * 0.3, r * rnd(0.6, 0.85), 0.1, 0.09, 0.085, 0.4, 9, 1.8, -0.1 * r);
    }
    this.light(x, y + 2 * u, z, col, 35 * k, 0.5);
  }
  light(x, y, z, col, power = 30, life = 0.3) {
    if (!this.lights.length) return;
    let l = this.lights[0]; for (const o of this.lights) if (o.userData.t < l.userData.t) l = o;
    const m = Math.max(...col), u = this.scale; l.color.setRGB(col[0] / m, col[1] / m, col[2] / m); l.position.set(x, y, z);
    Object.assign(l.userData, { t: life, life, power: power * 0.6 * u ** 1.6 * (0.3 + 0.7 * this.flashK) }); l.distance = (10 + power * 0.2) * u;
  }

  // ---- decals
  decal(o) {
    let d = this.free.pop();
    if (!d) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uShape: { value: new THREE.Vector4() }, uCol: { value: new THREE.Color() }, uT: { value: 0 }, uFill: { value: 0 }, uKind: { value: 0 }, uAlpha: { value: 1 }, uTime: shared.uTime, uSeed: { value: 0 }, tNoise: { value: this.noise }, uExt: { value: new THREE.Vector3() } },
        vertexShader: 'uniform vec3 uExt; varying vec2 vP; void main(){ vP = vec2(position.x * uExt.x, position.z * uExt.y + uExt.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0.0, vP.y, 1.0); }',
        fragmentShader: DECAL_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      });
      d = new THREE.Mesh(this.plane, mat); d.frustumCulled = false; d.renderOrder = 5;
    }
    const S = o.s || 1; if (S !== 1) o = { ...o, r: o.r / S, w: o.w / S, inner: o.inner / S };
    d.scale.set(S, 1, S);
    const u = d.material.uniforms, kind = { circle: 0, soak: 0, cone: 1, line: 2, ring: 3 }[o.shape || 'circle'];
    const z = kind === 1 ? o.arc / 2 : kind === 2 ? o.w / 2 : kind === 3 ? o.inner : 0;
    u.uShape.value.set(kind, o.r, z, 0);
    if (kind === 2) u.uExt.value.set(o.w / 2 + 0.5, o.r / 2 + 0.5, o.r / 2); else u.uExt.value.set(o.r + 0.5, o.r + 0.5, 0);
    u.uCol.value.setRGB(...(o.col || [1.5, 0.16, 0.05])); u.uKind.value = o.kind || 0; u.uFill.value = o.fill || 0; u.uAlpha.value = o.alpha ?? 1; u.uSeed.value = rand();
    d.position.set(o.x, (o.y || 0) + (0.08 + (this.decals.length % 8) * 0.004) * S, o.z); d.rotation.y = o.a || 0;
    d.userData = { t: 0, life: o.life || 0, anim: o.anim, u };
    this.scene.add(d); this.decals.push(d); return d;
  }
  undecal(d) { const i = this.decals.indexOf(d); if (i < 0) return; this.decals.splice(i, 1); this.scene.remove(d); this.free.push(d); }
  wave(x, z, r, col = [2, 1.2, 0.6], life = 0.5, y = 0, s = 1) { return this.decal({ x, y, z, r, s, kind: 5, col: [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6], life, anim: true }); }

  // ---- lightning & beams
  bolt(a, b, col = COL.storm, o = {}) {
    const u = this.scale, pts = [a.clone()], n = o.n || clamp(Math.round(a.distanceTo(b) / (1.2 * u)), 4, 40), j = o.j ?? Math.min(1.2 * u, a.distanceTo(b) * 0.08);
    for (let i = 1; i < n; i++) pts.push(a.clone().lerp(b, i / n).add(new THREE.Vector3(rnd(-j, j), rnd(-j, j), rnd(-j, j))));
    pts.push(b.clone());
    this.bolts.push({ pts, col, t: 0, life: o.life || 0.3, w: o.w || 0.12 });
    if (!o.sub && n > 5) for (let k = 0; k < 2; k++) { const s = pts[1 + ((rand() * (n - 2)) | 0)]; this.bolt(s, s.clone().add(new THREE.Vector3(rnd(-2, 2) * u, rnd(-2, 1) * u, rnd(-2, 2) * u)), col, { sub: true, n: 3, j: 0.4 * u, w: (o.w || 0.12) * 0.5, life: (o.life || 0.3) * 0.7 }); }
  }
  streak(a, b, col, w = 0.15, life = 0.3) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life }); }
  /** A held ray of churning energy. */
  ray(a, b, col, w = 1, life = 0.8) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life, ray: true }); }
  dart(a, b, col, w = 0.08, life = 0.3) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life, fly: true }); }
  pillar(x, z, col, h = 12, w = 1, life = 0.8, y = 0) { this.beams.push({ a: new THREE.Vector3(x, y, z), b: new THREE.Vector3(x, y + h, z), col: [col[0] * 0.3, col[1] * 0.3, col[2] * 0.3], w: w * 0.7, t: 0, life, pillar: true }); }
  /** A blade of light whirling outward around a point. */
  whirl(x, y, z, r, col, dur = 0.32, turns = 1.25, a0 = 0) {
    const t0 = this.clock;
    const at = (o, k, lift) => { const u = Math.min(1, (this.clock - t0) / dur), a = a0 + u * turns * TAU, d = r * (0.4 + 0.6 * Math.sqrt(u)) * k; return o.set(x + Math.sin(a) * d, y + lift * r + Math.sin(a - a0) * d * 0.07, z + Math.cos(a) * d); };
    return this.trail(o => at(o, 0.78, -0.015), o => at(o, 1, 0.015), col, dur, 0.1);
  }
  trail(getA, getB, col, dur = 0.3, life = 0.16) { const t = { getA, getB, col, dur, life, t: 0, pts: [] }; this.trails.push(t); return t; }

  update(dt, cam) {
    this.cam.copy(cam.position); this.clock += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= dt) <= 0) { this.timers.splice(i, 1); t.fn(); } }
    this.add.update(dt, cam, this.exposure, this.scale); this.alpha.update(dt, cam, 1, this.scale);
    this.rib.U.uK.value.set((0.5 + 0.5 * this.add.gain) / Math.sqrt(this.exposure), this.scale);
    for (const l of this.lights) { const u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = Math.max(0, u.t / u.life) * u.power; } else l.intensity = 0; }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i], u = d.userData; u.t += dt;
      if (u.life) { if (u.anim) u.u.uFill.value = 1 - (1 - Math.min(1, u.t / u.life)) ** 2; else u.u.uAlpha.value = clamp((u.life - u.t) * 3, 0, 1); if (u.t >= u.life) this.undecal(d); }
    }
    const R = this.rib; R.n = 0;
    this.bolts = this.bolts.filter(b => (b.t += dt) < b.life);
    for (const b of this.bolts) {
      const a = (1 - b.t / b.life) * (0.6 + 0.4 * rand());
      for (let i = 0; i < b.pts.length - 1; i++) { R.beam(b.pts[i], b.pts[i + 1], b.w * 3, b.col, a * 0.35, this.cam); R.beam(b.pts[i], b.pts[i + 1], b.w * 0.6, COL.white, a, this.cam); }
    }
    this.beams = this.beams.filter(b => (b.t += dt) < b.life);
    for (const b of this.beams) {
      const k = 1 - b.t / b.life;
      if (b.fly) { _h.lerpVectors(b.a, b.b, Math.min(1, 1.15 - k)); _t.lerpVectors(b.a, b.b, Math.max(0, 0.85 - k)); _m.lerpVectors(_t, _h, 0.75); const al = Math.min(1, k * 3); R.beam(_t, _m, b.w, b.col, 0, this.cam, al); R.beam(_m, _h, b.w, b.col, al, this.cam, 0); continue; }
      if (b.ray) { const e = Math.min(1, b.t / 0.06) * Math.min(1, k * 2.5); R.beam(b.a, b.b, b.w * (0.5 + 0.5 * e) * (1 + 0.06 * Math.sin(b.t * 50)), b.col, e, this.cam, e, 2); continue; }
      R.beam(b.a, b.b, b.w * (b.pillar ? 0.6 + 0.4 * k : k), b.col, k, this.cam, b.pillar ? 0 : k);
    }
    this.trails = this.trails.filter(t => {
      t.t += dt;
      if (t.t < t.dur) { const a = t.getA(new THREE.Vector3()), b = t.getB(new THREE.Vector3()); if (a && b) t.pts.push({ a, b, t: t.t }); }
      while (t.pts.length && t.t - t.pts[0].t > t.life) t.pts.shift();
      const P = t.pts;
      for (let i = 0; i < P.length - 1; i++) {
        const p = P[i], q = P[i + 1], o = P[i - 1] || p, r = P[i + 2] || q, k0 = 1 - (t.t - p.t) / t.life, k1 = 1 - (t.t - q.t) / t.life;
        const n = clamp(Math.ceil(p.b.distanceTo(q.b) / 0.12), 1, 6); // round off fast swings
        _h.copy(p.a); _t.copy(p.b);
        for (let j = 1; j <= n; j++) {
          const u = j / n; curve(_m, o.a, p.a, q.a, r.a, u); curve(_d, o.b, p.b, q.b, r.b, u);
          const u0 = (j - 1) / n; R.sweep(_h, _t, _d, _m, t.col, (k0 + (k1 - k0) * u0) ** 1.5 * 0.75, (k0 + (k1 - k0) * u) ** 1.5 * 0.75, (p.t + (q.t - p.t) * u0) * 8, (p.t + (q.t - p.t) * u) * 8);
          _h.copy(_m); _t.copy(_d);
        }
      }
      return t.t < t.dur || t.pts.length > 0;
    });
    this.extra?.(R);
    R.flush();
  }
}
