// Particles, ground telegraphs, weapon trails, bolts and shockwaves.
import * as THREE from './three.js';
import { shared } from './model.js';
import { keepAlpha } from './atmos.js';
import { TAU, clamp } from '../core/util.js';

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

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
  cell(6, () => { g.fillStyle = '#fff'; g.beginPath(); [[-34, -18], [-12, -40], [22, -30], [38, -4], [26, 30], [-6, 38], [-30, 20]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); });
  cell(7, () => { rad(62, [[0, 0.9], [0.5, 0.5], [0.8, 0.15], [1, 0]]); });
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

// Cells drawn by the shader rather than the atlas: 1 smoke, 3 flame tongue, 8 fireball, 9 impact flare.
const STRIDE = 24; // x y z vx vy vz life max s0 s1 r g b a rot vr drag grav cell stretch seed aspect
const PART_VS = `uniform float uAdd; attribute vec4 iA, iB, iC, iD; varying vec2 vUv; varying vec4 vC; varying vec4 vD; varying vec3 vG;
void main(){
  vec4 mv = viewMatrix * vec4(iA.xyz, 1.0);
  float cell = iD.z, st = iC.w, mode = iD.w;
  vec2 q = position.xy, o;
  if (st > 0.0) { vec3 v = mat3(viewMatrix) * iC.xyz; vec2 d = normalize(v.xy + 1e-5); float L = iA.w + length(v.xy) * st;
    o = d * q.y * L + vec2(-d.y, d.x) * q.x * iA.w; mv.xy += o; }
  else if (mode > 1.5) { // upright, turning about the vertical axis only
    vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + 1e-5);
    o = vec2(q.x, q.y * iC.z) * iA.w;
    mv = viewMatrix * vec4(iA.xyz + r * o.x + vec3(0.0, o.y, 0.0), 1.0); }
  else { float c = cos(iC.x), s = sin(iC.x); o = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iA.w;
    if (mode > 0.5) mv = viewMatrix * vec4(iA.xyz + vec3(o.x, 0.0, o.y), 1.0); else mv.xy += o; }
  vUv = q; vD = vec4(iD.xy, cell, iA.w);
  // height of this corner above the floor, and the view-space up of the sprite
  vec3 up = vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]);
  vG = vec3(mode > 1.5 ? iA.y + o.y : mode > 0.5 ? 9.0 : iA.y + dot(up.xy, o), o / max(iA.w, 1e-3));
  vC = iB; vC.a *= uAdd > 0.5 ? smoothstep(0.4, 2.5, -mv.z) : smoothstep(1.0 + iA.w * 0.5, 3.5 + iA.w * 2.0, -mv.z);
  gl_Position = projectionMatrix * mv; }`;
const PART_FS = `uniform sampler2D map, tNoise; uniform float uAdd, uTime, uFloor; varying vec2 vUv; varying vec4 vC; varying vec4 vD; varying vec3 vG;
vec3 heat(float h, vec3 tint){ // blackbody-like ramp, or a tinted one for unnatural fire
  vec3 c = mix(tint * tint / max(tint.r, max(tint.g, tint.b)) * 0.5, tint, smoothstep(0.05, 0.6, h)); return mix(c, mix(tint, vec3(max(tint.r, max(tint.g, tint.b))), 0.6) * 1.3, smoothstep(0.75, 1.4, h)); }
void main(){
  float cell = vD.z, k = vD.x, seed = vD.y; vec2 p = vUv;
  float soft = vD.w > 0.25 ? smoothstep(-0.05, min(0.9, vD.w * 0.6), vG.x - uFloor) : 1.0;
  if (cell > 0.5 && cell < 1.5) { // smoke: a lit, eroding billow
    vec2 uv = p * 0.32 + seed * 7.31;
    vec3 n = texture2D(tNoise, uv + vec2(k * 0.08, 0.0)).rgb; float n2 = texture2D(tNoise, uv * 2.3 + 0.4 - k * 0.1).g;
    float r = length(p), body = (1.0 - r) * 1.5 + (n.r - 0.5) * 1.5 + (n2 - 0.5) * 0.6;
    float a = smoothstep(0.05 + k * 0.45, 0.75 + k * 0.4, body) * (1.0 - smoothstep(0.7, 1.0, r)) * vC.a * soft;
    if (a < 0.004) discard;
    float sh = 0.72 + 0.4 * vG.z + (n.g - 0.5) * 0.9;
    gl_FragColor = uAdd > 0.5 ? vec4(vC.rgb * a, 1.0) : vec4(vC.rgb * sh, a); return; }
  if (cell > 2.5 && cell < 3.5) { // flame tongue
    float y = p.y * 0.5 + 0.5;
    vec2 uv = vec2(p.x * 0.22 + seed * 3.7, y * 0.3 - uTime * 0.55 - seed);
    float n = texture2D(tNoise, uv).r, n2 = texture2D(tNoise, uv * vec2(1.5, 1.2) + vec2(0.3, -uTime * 0.35)).r;
    float x = p.x + (n - 0.5) * 1.4 * y;
    float w = 0.7 * sin(3.14159 * pow(clamp(y, 0.0, 1.0), 0.5)) * (1.0 - y * 0.5);
    float f = (w - abs(x)) * 2.0 + (n2 - 0.5) * 1.8 * (0.2 + y) - y * 0.4;
    float a = smoothstep(0.0, 0.45, f) * vC.a * smoothstep(0.0, 0.1, y);
    if (a < 0.004) discard;
    gl_FragColor = vec4(heat(f * 0.85 - y * 0.25 + 0.15, vC.rgb) * a, 1.0); return; }
  if (cell > 7.5 && cell < 8.5) { // fireball: billows that cool and break up
    vec2 uv = p * 0.22 + seed * 5.17;
    vec3 n = texture2D(tNoise, uv + vec2(0.0, -k * 0.12)).rgb; float n2 = texture2D(tNoise, uv * 2.2 + 0.37 + k * 0.15).r;
    float r = length(p), body = (1.0 - r) * 1.5 + (n.r - 0.5) * 1.8 + (n2 - 0.5) * 0.9;
    float h = body - k * 1.15;
    float a = smoothstep(0.0, 0.4, h) * (1.0 - smoothstep(0.75, 1.0, r)) * vC.a * soft;
    if (a < 0.004) discard;
    gl_FragColor = vec4(heat(h * 0.8 + (n2 - 0.5) * 0.8 - k * 0.3, vC.rgb) * a, 1.0); return; }
  if (cell > 8.5) { // impact: a short burst of uneven rays
    float r = length(p), ang = atan(p.y, p.x);
    float rays = pow(max(0.0, sin(ang * 5.0 + seed * 20.0) * 0.5 + 0.5), 10.0) * (0.5 + 0.5 * sin(ang * 3.0 + seed * 9.0)) + pow(max(0.0, sin(ang * 9.0 - seed * 31.0)), 16.0) * 0.6;
    float core = exp(-r * 9.0) * 1.5;
    float a = (core + rays * max(0.0, 1.0 - r) * smoothstep(0.0, 0.3, r + 0.2 - k * 0.5)) * vC.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(vC.rgb, vec3(max(vC.r, max(vC.g, vC.b))), core * 0.5) * a, 1.0); return; }
  vec2 uv = (vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) + p * 0.5 + 0.5) / vec2(4.0, 2.0);
  float a = texture2D(map, uv).a * vC.a * (cell < 0.5 ? mix(1.0, soft, 0.7) : 1.0); if (a < 0.003) discard;
  gl_FragColor = uAdd > 0.5 ? vec4(vC.rgb * a, 1.0) : vec4(vC.rgb, a); }`;

class Pool {
  constructor(max, tex, additive, u) {
    this.max = max; this.n = 0;
    this.d = new Float32Array(max * STRIDE);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bufs = ['iA', 'iB', 'iC', 'iD'].map(n => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    [this.A, this.B, this.C, this.D] = this.bufs;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uAdd: { value: additive ? 1 : 0 }, ...u }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: PART_VS, fragmentShader: PART_FS,
    }));
    keepAlpha(this.mesh.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  /** flat: 1 lies on the floor, 2 stays upright (aspect stretches it upward). */
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, cell = 0, drag = 0, grav = 0, stretch = 0, flat = 0, aspect = 1) {
    if (this.n >= this.max) return -1;
    const o = this.n++ * STRIDE, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = 0; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1;
    d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = a; d[o + 14] = rnd(0, TAU); d[o + 15] = rnd(-1, 1) * (cell === 1 || cell === 8 ? 0.8 : 1.5); d[o + 16] = drag; d[o + 17] = grav; d[o + 18] = cell + flat * 10; d[o + 19] = stretch;
    d[o + 20] = Math.random(); d[o + 21] = aspect;
    return o;
  }
  /** A sprite shown for this frame only, so held glows look the same at any frame rate. */
  now(x, y, z, size, r, g, b, a, cell = 0, seed = 0, aspect = 0) {
    const o = this.add(x, y, z, 0, 0, 0, -1, size, size, r, g, b, a, cell, 0, 0, 0, aspect ? 2 : 0, aspect || 1);
    if (o >= 0) { this.d[o + 14] = seed * TAU; this.d[o + 20] = seed; }
  }
  update(dt) {
    const d = this.d, A = this.A.array, B = this.B.array, C = this.C.array, D = this.D.array, S = STRIDE;
    let i = 0;
    while (i < this.n) {
      const o = i * S, j = i * 4, code = d[o + 18], cell = code % 10, mode = (code / 10) | 0;
      if (d[o + 7] < 0) {
        if (d[o + 6] > 0) { this.n--; if (i < this.n) d.copyWithin(o, this.n * S, this.n * S + S); continue; }
        d[o + 6] = 1;
        A[j] = d[o]; A[j + 1] = d[o + 1]; A[j + 2] = d[o + 2]; A[j + 3] = d[o + 8];
        B[j] = d[o + 10]; B[j + 1] = d[o + 11]; B[j + 2] = d[o + 12]; B[j + 3] = d[o + 13];
        C[j] = d[o + 14]; C[j + 1] = 0; C[j + 2] = d[o + 21]; C[j + 3] = 0;
        D[j] = 0.2; D[j + 1] = d[o + 20]; D[j + 2] = cell; D[j + 3] = mode;
        i++; continue;
      }
      d[o + 6] += dt;
      if (d[o + 6] >= d[o + 7]) { this.n--; if (i < this.n) d.copyWithin(o, this.n * S, this.n * S + S); continue; }
      const k = d[o + 6] / d[o + 7], dr = Math.exp(-d[o + 16] * dt);
      d[o + 3] *= dr; d[o + 4] = d[o + 4] * dr - d[o + 17] * dt; d[o + 5] *= dr;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 14] += d[o + 15] * dt;
      if (d[o + 1] < 0.03 && d[o + 17] > 0) { d[o + 1] = 0.03; d[o + 4] *= -0.3; d[o + 3] *= 0.6; d[o + 5] *= 0.6; }
      A[j] = d[o]; A[j + 1] = d[o + 1]; A[j + 2] = d[o + 2]; A[j + 3] = d[o + 8] + (d[o + 9] - d[o + 8]) * (1 - (1 - k) * (1 - k));
      let fade;
      if (cell === 8) fade = Math.min(1, k * 25) * Math.min(1, (1 - k) * 4);
      else if (cell === 1) fade = Math.min(1, k * 6) * Math.min(1, (1 - k) * 1.8);
      else if (cell === 3) fade = Math.min(1, k * 5) * Math.min(1, (1 - k) * 2);
      else fade = Math.min(1, Math.min(1, k * 20) * (1 - k) * Math.min(1, (1 - k) * 2.5) * 1.5);
      B[j] = d[o + 10]; B[j + 1] = d[o + 11]; B[j + 2] = d[o + 12]; B[j + 3] = d[o + 13] * fade;
      if (d[o + 19] > 0) { C[j] = d[o + 3]; C[j + 1] = d[o + 4]; C[j + 2] = d[o + 5]; C[j + 3] = d[o + 19]; }
      else { C[j] = d[o + 14]; C[j + 1] = 0; C[j + 2] = d[o + 21]; C[j + 3] = 0; }
      D[j] = k; D[j + 1] = d[o + 20]; D[j + 2] = cell; D[j + 3] = mode;
      i++;
    }
    this.geo.instanceCount = this.n;
    for (const a of this.bufs) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4)); a.needsUpdate = true; }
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
    a = m * (0.22 + 0.4 * veins);
    c = uCol * (0.2 + veins * 0.9);
    if (uShape.w > 0.5) { // burning ground: licking patches over a charred bed
      float f = texture2D(tNoise, p * 0.22 + vec2(uTime * 0.11, uSeed)).g * 0.6 + texture2D(tNoise, p * 0.5 - vec2(uTime * 0.07, uTime * 0.13)).b * 0.4;
      float lick = smoothstep(0.42, 0.72, f + (nz.r - 0.5) * 0.5);
      gl_FragColor = vec4(uCol * m * (0.05 + lick * 0.55) * uAlpha, m * 0.5 * uAlpha); return;
    }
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
    float w = abs(r - uShape.y * uFill); a = (smoothstep(0.5 + uFill, 0.0, w) + smoothstep(3.0, 0.0, w) * 0.3 * step(r, uShape.y * uFill)) * (1.0 - uFill) * (0.6 + nz.g);
  } else if (uKind > 7.5) { // objective: a thin ring with slow inward ripples
    float R = uShape.y, ring = smoothstep(0.05, 0.0, abs(d + 0.08));
    float dash = smoothstep(0.07, 0.02, abs(d + 0.3)) * smoothstep(0.1, 0.2, abs(fract(ang * 1.9099 + uTime * 0.08) - 0.5));
    float ph = fract(uTime * 0.5), rip = smoothstep(0.12, 0.0, abs(r - R * (1.0 - ph))) * sin(ph * 3.14159) * 0.5;
    a = ring * 0.9 + dash * 0.6 + rip + glow * 0.18 + inside * 0.03;
  } else if (uKind > 6.5) { // scorch mark with dying embers
    float n = texture2D(tNoise, p * 0.25 + uSeed).r * 0.7 + texture2D(tNoise, p * 0.6 + uSeed).g * 0.3, m = smoothstep(0.1, -uShape.y * 0.7, d + (nz.r - 0.5) * uShape.y * 0.8);
    float em = smoothstep(0.6, 0.8, n) * m * m * max(0.0, 1.0 - uT / 2.0);
    gl_FragColor = vec4(uCol * em * uAlpha, m * 0.6 * uAlpha); return;
  } else if (uKind > 5.5) { // blast scorch flash
    a = inside * (1.0 - uFill) * (1.0 - uFill) * (0.06 + nz.g * nz.r * 1.1 + glow * 0.35);
  }
  a *= uAlpha; if (a < 0.004) discard;
  gl_FragColor = vec4(c * a, uKind > 4.5 && uKind < 7.5 ? 0.0 : clamp(a, 0.0, 1.0) * 0.55);
}`;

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
    keepAlpha(this.mesh.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21;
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

export const COL = { fire: [4, 1.3, 0.25], ember: [5, 1.6, 0.3], storm: [0.8, 1.8, 5], heal: [0.6, 3, 1.2], holy: [4, 2.8, 0.9], venom: [0.8, 3, 0.4], frost: [1, 2.4, 4], blood: [3, 0.3, 0.2], gold: [4, 2.4, 0.6], shadow: [1.6, 0.6, 3.5], white: [3, 3, 3], spirit: [0.5, 1.8, 3.5], rage: [4, 0.6, 0.2] };

export const FLAME = [2.6, 0.8, 0.12], BLUEFIRE = [0.18, 0.6, 2.8];

export class FX {
  constructor(scene, noise, q) {
    this.scene = scene; this.noise = noise; this.k = q.particles ?? 1;
    const tex = atlas();
    this.u = { tNoise: { value: noise }, uTime: shared.uTime, uFloor: { value: 0 } };
    this.add = new Pool(Math.round(5000 * Math.max(0.3, this.k)), tex, true, this.u);
    this.alpha = new Pool(Math.round(1800 * Math.max(0.3, this.k)), tex, false, this.u);
    this.rib = new Ribbons(9000);
    scene.add(this.alpha.mesh, this.add.mesh, this.rib.mesh);
    this.decals = []; this.free = []; this.bolts = []; this.trails = []; this.timers = []; this.beams = [];
    this.lights = [];
    for (let i = 0; i < (q.fxLights || 0); i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); l.userData.t = 0; scene.add(l); this.lights.push(l); }
    this.cam = new THREE.Vector3(); this.dust = [0.55, 0.42, 0.3]; this.flashK = 1;
    this.plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  n(c) { const v = c * this.k; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  clear() { this.add.n = this.alpha.n = 0; for (const d of [...this.decals]) this.undecal(d); this.bolts = []; this.trails = []; this.timers = []; this.beams = []; for (const l of this.lights) { l.intensity = 0; l.userData.t = 0; } }
  after(t, fn) { this.timers.push({ t, fn }); }

  // ---- emitters
  glow(x, y, z, col, size = 1, life = 0.25, a = 1, cell = 0) { this.add.add(x, y, z, 0, 0, 0, life, size, size * 1.3, col[0], col[1], col[2], a, cell); }
  sparks(x, y, z, col, n = 12, sp = 9, dir = null, life = 0.4, size = 0.05) {
    for (let i = this.n(n); i > 0; i--) {
      let vx = rnd(-1, 1), vy = rnd(-0.3, 1), vz = rnd(-1, 1);
      if (dir) { vx = vx * 0.6 + dir.x * 1.2; vz = vz * 0.6 + dir.z * 1.2; vy += 0.2; }
      const s = sp * rnd(0.4, 1.2);
      this.add.add(x, y, z, vx * s, vy * s, vz * s, life * rnd(0.5, 1.3), size, size * 0.4, col[0], col[1], col[2], 1, 2, 2.5, 12, 0.035);
    }
  }
  burst(x, y, z, col, n = 16, sp = 4, size = 0.3, life = 0.7, grav = 0, cell = 0) {
    for (let i = this.n(n); i > 0; i--) {
      const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), s = sp * rnd(0.3, 1);
      this.add.add(x, y, z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, life * rnd(0.6, 1.3), size * rnd(0.6, 1.3), size * 0.1, col[0], col[1], col[2], 1, cell, 3, grav);
    }
  }
  motes(x, y, z, col, n = 10, r = 1, rise = 2, life = 1.2, size = 0.12) {
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * r; this.add.add(x + Math.cos(a) * d, y + rnd(0, 0.5), z + Math.sin(a) * d, rnd(-0.3, 0.3), rise * rnd(0.5, 1.4), rnd(-0.3, 0.3), life * rnd(0.6, 1.3), size * rnd(0.6, 1.4), 0.02, col[0], col[1], col[2], 1, 0, 0.5, 0); }
  }
  smoke(x, y, z, n = 6, o = {}) {
    const c = o.col || this.dust, sp = o.sp ?? 2, size = o.size ?? 1;
    for (let i = this.n(n); i > 0; i--) {
      const a = rnd(0, TAU), s = sp * rnd(0.3, 1), r = (o.r || 0.3) * Math.random();
      this.alpha.add(x + Math.cos(a) * r, y + rnd(0, 0.3), z + Math.sin(a) * r, Math.cos(a) * s, (o.up ?? 0.8) * rnd(0.5, 1.5), Math.sin(a) * s, (o.life ?? 1.2) * rnd(0.7, 1.3), size * 0.5, size * rnd(1.1, 1.7), c[0], c[1], c[2], (o.a ?? 0.5) * 0.55, 1, o.drag ?? 2.5, o.grav ?? -0.2);
    }
  }
  ringDust(x, z, r, n = 20, o = {}) {
    const c = o.col || this.dust;
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), s = r * rnd(1.5, 2.6); this.alpha.add(x + Math.cos(a) * r * 0.2, 0.3, z + Math.sin(a) * r * 0.2, Math.cos(a) * s, rnd(0.3, 1.5), Math.sin(a) * s, rnd(0.8, 1.5), Math.min(1.5, r * 0.15 + 0.4), Math.min(3.5, r * 0.3 + 0.9), c[0], c[1], c[2], (o.a ?? 0.45) * 0.5, 1, 3, -0.3); }
  }
  blood(x, y, z, dir, n = 8, col = [0.35, 0.02, 0.02]) {
    for (let i = this.n(n); i > 0; i--) { const s = rnd(2, 6); this.alpha.add(x, y, z, (dir.x + rnd(-0.5, 0.5)) * s, rnd(0.5, 4), (dir.z + rnd(-0.5, 0.5)) * s, rnd(0.3, 0.6), rnd(0.06, 0.14), 0.04, col[0], col[1], col[2], 0.9, 7, 1, 14); }
  }
  debris(x, z, n = 10, sp = 7, col = [0.25, 0.2, 0.16]) {
    for (let i = this.n(n); i > 0; i--) { const a = rnd(0, TAU), s = sp * rnd(0.3, 1); this.alpha.add(x, 0.3, z, Math.cos(a) * s * 0.6, s * rnd(0.8, 1.5), Math.sin(a) * s * 0.6, rnd(0.7, 1.2), rnd(0.05, 0.13), 0.07, col[0] * 0.7, col[1] * 0.7, col[2] * 0.7, 1, 6, 0.5, 20); }
  }
  /** One held tongue of flame with its base at y, drawn for this frame. */
  flame(x, y, z, s = 0.5, seed = 0, col = FLAME, a = 1) {
    const w = s * 0.75, asp = 1.7;
    this.add.now(x, y + w * asp * 0.92, z, w, col[0], col[1], col[2], a, 3, seed, asp);
  }
  fire(x, y, z, s = 1, n = 1, col = FLAME) {
    for (let i = this.n(n); i > 0; i--) {
      const w = 0.5 * s * rnd(0.7, 1.2);
      this.add.add(x + rnd(-0.3, 0.3) * s, y + w * 1.2, z + rnd(-0.3, 0.3) * s, rnd(-0.2, 0.2) * s, rnd(0.8, 1.8) * s, rnd(-0.2, 0.2) * s, rnd(0.4, 0.75), w, w * 0.5, col[0], col[1], col[2], 0.8, 3, 0.5, -0.5, 0, 2, 1.6);
    }
  }
  explode(x, y, z, r = 4, col = COL.fire) {
    const cold = col[2] > col[0], c = (cold ? BLUEFIRE : FLAME).map(v => v * 0.75), k = Math.min(r, 7);
    this.glow(x, y + 1, z, col, k * 0.9, 0.18, 0.45 * this.flashK);
    // the core ball, then lobes thrown outward
    this.add.add(x, y + k * 0.3, z, 0, 1.5, 0, 0.75, k * 0.3, k * 0.62, c[0] * 1.2, c[1] * 1.2, c[2] * 1.2, 0.8, 8, 2, -1);
    for (let i = this.n(13); i > 0; i--) {
      const a = rnd(0, TAU), s = k * rnd(1.2, 3.2), up = rnd(0.5, 1.6) * k;
      this.add.add(x + Math.cos(a) * 0.3, y + rnd(0.3, 1), z + Math.sin(a) * 0.3, Math.cos(a) * s, up, Math.sin(a) * s, rnd(0.5, 1.0), k * 0.16, k * rnd(0.32, 0.48), c[0], c[1], c[2], 0.6, 8, 5, -1.5);
    }
    for (let i = this.n(8); i > 0; i--) { const a = rnd(0, TAU), s = k * rnd(3, 4.5); this.add.add(x, y + 0.4, z, Math.cos(a) * s, 0.4, Math.sin(a) * s, rnd(0.35, 0.6), k * 0.12, k * 0.3, c[0], c[1], c[2], 0.6, 8, 6, 0); }
    this.sparks(x, y + 0.6, z, col, 30, k * 3.5, null, 0.9, 0.045);
    for (let i = this.n(14); i > 0; i--) { const a = rnd(0, TAU), s = k * rnd(0.5, 2); this.add.add(x, y + 1, z, Math.cos(a) * s, rnd(2, 7), Math.sin(a) * s, rnd(1, 2), 0.035, 0.015, col[0], col[1], col[2], 1, 0, 1.5, 2.5); }
    const sm = cold ? [0.1, 0.12, 0.16] : [0.09, 0.075, 0.065];
    for (let i = this.n(cold ? 5 : 12); i > 0; i--) {
      const a = rnd(0, TAU), s = k * rnd(0.4, 1.8);
      this.alpha.add(x + Math.cos(a) * k * 0.2, y + rnd(0.6, 1.6), z + Math.sin(a) * k * 0.2, Math.cos(a) * s, rnd(1.5, 4), Math.sin(a) * s, rnd(1.6, 2.8), k * 0.2, k * rnd(0.45, 0.7), sm[0], sm[1], sm[2], cold ? 0.25 : 0.5, 1, 2.2, -0.6);
    }
    this.light(x, y + 2, z, col, 32, 0.6);
    if (!cold && !this.noScorch) this.decal({ x, z, r: k * 0.75, kind: 7, col: [1.6, 0.45, 0.08], life: 6 });
  }
  /** A crisp contact flash. */
  impact(x, y, z, col, size = 0.6, life = 0.14, a = 1) { this.add.add(x, y, z, 0, 0, 0, life, size * 0.7, size * 1.15, col[0], col[1], col[2], a, 9); }
  light(x, y, z, col, power = 30, life = 0.3) {
    if (!this.lights.length) return;
    let l = this.lights[0]; for (const o of this.lights) if (o.userData.t < l.userData.t) l = o;
    const m = Math.max(...col); l.color.setRGB(col[0] / m, col[1] / m, col[2] / m); l.position.set(x, y, z);
    Object.assign(l.userData, { t: life, life, power: power * 0.6 * (0.3 + 0.7 * this.flashK) }); l.distance = 10 + power * 0.2;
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
      d = new THREE.Mesh(this.plane, keepAlpha(mat)); d.frustumCulled = false; d.renderOrder = 5;
    }
    const u = d.material.uniforms, kind = { circle: 0, soak: 0, cone: 1, line: 2, ring: 3 }[o.shape || 'circle'];
    const z = kind === 1 ? o.arc / 2 : kind === 2 ? o.w / 2 : kind === 3 ? o.inner : 0;
    u.uShape.value.set(kind, o.r, z, o.burn ? 1 : 0);
    if (kind === 2) u.uExt.value.set(o.w / 2 + 0.5, o.r / 2 + 0.5, o.r / 2); else u.uExt.value.set(o.r + 0.5, o.r + 0.5, 0);
    u.uCol.value.setRGB(...(o.col || [1.5, 0.16, 0.05])); u.uKind.value = o.kind || 0; u.uFill.value = o.fill || 0; u.uAlpha.value = o.alpha ?? 1; u.uSeed.value = Math.random();
    d.position.set(o.x, 0.06 + (this.decals.length % 8) * 0.004, o.z); d.rotation.set(0, o.a || 0, 0);
    d.userData = { t: 0, life: o.life || 0, anim: o.anim, u };
    this.scene.add(d); this.decals.push(d); return d;
  }
  undecal(d) { const i = this.decals.indexOf(d); if (i < 0) return; this.decals.splice(i, 1); this.scene.remove(d); this.free.push(d); }
  wave(x, z, r, col = [2, 1.2, 0.6], life = 0.5) { return this.decal({ x, z, r, kind: 5, col: [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6], life, anim: true }); }

  // ---- lightning & beams
  bolt(a, b, col = COL.storm, o = {}) {
    const pts = [a.clone()], n = o.n || Math.max(4, Math.round(a.distanceTo(b) / 1.2)), j = o.j ?? Math.min(1.2, a.distanceTo(b) * 0.08);
    for (let i = 1; i < n; i++) pts.push(a.clone().lerp(b, i / n).add(new THREE.Vector3(rnd(-j, j), rnd(-j, j), rnd(-j, j))));
    pts.push(b.clone());
    this.bolts.push({ pts, col, t: 0, life: o.life || 0.3, w: o.w || 0.12 });
    if (!o.sub && n > 5) for (let k = 0; k < 2; k++) { const s = pts[1 + ((Math.random() * (n - 2)) | 0)]; this.bolt(s, s.clone().add(new THREE.Vector3(rnd(-2, 2), rnd(-2, 1), rnd(-2, 2))), col, { sub: true, n: 3, j: 0.4, w: (o.w || 0.12) * 0.5, life: (o.life || 0.3) * 0.7 }); }
  }
  streak(a, b, col, w = 0.15, life = 0.3) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life }); }
  dart(a, b, col, w = 0.08, life = 0.3) { this.beams.push({ a: a.clone(), b: b.clone(), col, w, t: 0, life, fly: true }); }
  pillar(x, z, col, h = 12, w = 1, life = 0.8) { this.beams.push({ a: new THREE.Vector3(x, 0, z), b: new THREE.Vector3(x, h, z), col: [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], w: w * 0.8, t: 0, life, pillar: true }); }
  /** A ribbon behind a moving point (camera-facing, `w` wide) or between two points. */
  trail(getA, getB, col, dur = 0.3, life = 0.16, w = 0.06) { const t = { getA, getB, col, dur, life, w, t: 0, pts: [] }; this.trails.push(t); return t; }

  update(dt, cam) {
    this.cam.copy(cam.position);
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= dt) <= 0) { this.timers.splice(i, 1); t.fn(); } }
    this.add.update(dt); this.alpha.update(dt);
    for (const l of this.lights) { const u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = Math.max(0, u.t / u.life) * u.power; } else l.intensity = 0; }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i], u = d.userData; u.t += dt;
      u.u.uT.value = u.t;
      if (u.life) { if (u.anim) u.u.uFill.value = 1 - (1 - Math.min(1, u.t / u.life)) ** 2; else u.u.uAlpha.value = clamp((u.life - u.t) * (u.u.uKind.value === 7 ? 0.5 : 3), 0, 1); if (u.t >= u.life) this.undecal(d); }
    }
    const R = this.rib; R.n = 0;
    this.bolts = this.bolts.filter(b => (b.t += dt) < b.life);
    for (const b of this.bolts) {
      const a = (1 - b.t / b.life) * (0.6 + 0.4 * Math.random());
      for (let i = 0; i < b.pts.length - 1; i++) { R.beam(b.pts[i], b.pts[i + 1], b.w * 3, b.col, a * 0.35, this.cam); R.beam(b.pts[i], b.pts[i + 1], b.w * 0.6, COL.white, a, this.cam); }
    }
    this.beams = this.beams.filter(b => (b.t += dt) < b.life);
    for (const b of this.beams) {
      const k = 1 - b.t / b.life;
      if (b.fly) { _h.lerpVectors(b.a, b.b, Math.min(1, 1.15 - k)); _t.lerpVectors(b.a, b.b, Math.max(0, 0.85 - k)); _m.lerpVectors(_t, _h, 0.75); const al = Math.min(1, k * 3); R.beam(_t, _m, b.w, b.col, 0, this.cam, al); R.beam(_m, _h, b.w, b.col, al, this.cam, 0); continue; }
      R.beam(b.a, b.b, b.w * (b.pillar ? 0.6 + 0.4 * k : k), b.col, k, this.cam, b.pillar ? 0 : k);
    }
    this.trails = this.trails.filter(t => {
      t.t += dt;
      if (t.t < t.dur) { const a = t.getA(new THREE.Vector3()), b = t.getB ? t.getB(new THREE.Vector3()) : a; if (a && b) t.pts.push({ a, b, t: t.t }); }
      while (t.pts.length && t.t - t.pts[0].t > t.life) t.pts.shift();
      for (let i = 0; i < t.pts.length - 1; i++) {
        const p = t.pts[i], q = t.pts[i + 1], k0 = 1 - (t.t - p.t) / t.life, k1 = 1 - (t.t - q.t) / t.life;
        if (t.getB) R.quad(p.a, p.b, q.b, q.a, t.col, 0, k0 * 0.8, k1 * 0.8, 0);
        else R.beam(p.a, q.a, t.w * (0.4 + 0.6 * k1), t.col, k0 * 0.6, this.cam, k1 * 0.6);
      }
      return t.t < t.dur || t.pts.length > 0;
    });
    this.extra?.(R);
    R.flush();
  }
}
