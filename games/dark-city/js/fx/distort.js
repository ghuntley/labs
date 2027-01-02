// Bending of the air: concentric liquid ripples, pressure fronts, spiral shimmer and haze.
// Each is a quad that redraws the picture behind it, displaced.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';

export const D = { RIPPLE: 0, PULSE: 1, SPIRAL: 2, LENS: 3, SHOCK: 4, HAZE: 5, MEMBRANE: 6, SWELL: 7 };

const VS = /* glsl */`
attribute vec4 iPos, iN, iCol, iA, iB;
varying vec2 vQ; varying vec4 vCol, vA, vB; varying vec3 vAx, vAy; varying float vZ, vS;
void main() {
  vQ = position.xy; vCol = iCol; vA = iA; vB = iB;
  vec3 c = (viewMatrix * vec4(iPos.xyz, 1.0)).xyz;
  float s = iPos.w;
  vec3 ax = vec3(1, 0, 0), ay = vec3(0, 1, 0);
  if (iN.w > 0.5) {
    vec3 n = normalize(mat3(viewMatrix) * iN.xyz);
    ax = normalize(cross(abs(n.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)); ay = cross(n, ax);
  } else {
    // pull the quad toward the eye so that it wraps what it surrounds
    float pull = min(s * iB.w, max(0.0, -c.z - 0.3));
    c.z += pull; c.xy *= (-c.z) / max(1e-3, -c.z + pull); s *= (-c.z) / max(1e-3, -c.z + pull);
  }
  vec3 p = c + (ax * position.x * iA.w + ay * position.y) * s;
  vAx = ax; vAy = ay; vZ = -p.z;
  // screen size of one unit of the quad, in uv
  vS = s * projectionMatrix[1][1] * 0.5 / max(0.2, -c.z);
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;

const FS = /* glsl */`
uniform float fxLdr, fxBend;
varying vec2 vQ; varying vec4 vCol, vA, vB; varying vec3 vAx, vAy; varying float vZ, vS;
${GLSL_DEPTH}
void main() {
  float kind = vA.x, t = vA.y, seed = vA.z, bend = vB.x * fxBend, age = vB.y, extra = vB.z;
  vec2 q = vQ; float r = length(q);
  if (r > 1.0) discard;
  vec2 dir = q / max(r, 1e-4);
  float an = atan(q.y, q.x);
  float edge = smoothstep(1.0, 0.75, r);
  vec2 off = vec2(0.0); float sheen = 0.0, mask = edge;
  vec3 nz = texture2D(fxNoise, q * 0.35 + seed * 3.1 + vec2(age * 0.05, -age * 0.07)).rgb;

  if (kind < 0.5) {            // concentric rings spreading as on water
    float front = 0.15 + 0.85 * (1.0 - (1.0 - t) * (1.0 - t));
    float rr = r + (nz.r - 0.5) * 0.06;
    float x = rr - front;
    float env = exp(-max(-x, 0.0) * 3.2) * smoothstep(0.12, -0.02, x) * smoothstep(0.0, 0.12, rr);
    float ph = x * (26.0 + extra * 10.0);
    float w = sin(ph) * env;
    off = dir * w;
    sheen = pow(max(0.0, sin(ph + 0.8)), 6.0) * env * (0.5 + nz.g);
  } else if (kind < 1.5) {     // one pressure front, the air swelling behind it
    float front = 0.1 + 0.8 * (1.0 - pow(1.0 - t, 3.0));
    float x = (r + (nz.r - 0.5) * 0.05 - front) / (0.07 + 0.08 * t);
    float w = -x * exp(-x * x);
    float inner = smoothstep(front, 0.0, r) * (1.0 - t);
    off = dir * (w * 1.6 - inner * 0.5 * r);
    sheen = exp(-x * x * 2.0) * (0.4 + 0.8 * nz.g);
  } else if (kind < 2.5) {     // spiral, turning inward
    float lr = log(r + 0.04);
    float sp = an + lr * 5.5 - age * 2.2 + seed * 6.28;
    float arm = sin(sp), arm2 = sin(sp * 2.0 + 1.3 + nz.r * 2.0);
    float env = smoothstep(0.02, 0.25, r) * edge;
    vec2 tang = vec2(-dir.y, dir.x);
    off = (tang * (0.5 + 0.5 * arm) * 0.9 + dir * arm2 * 0.35) * env;
    float line = pow(max(0.0, arm), 14.0) + 0.4 * pow(max(0.0, arm2), 20.0);
    sheen = line * env * smoothstep(0.25, 0.75, nz.g + 0.15 * sin(age + an * 2.0));
  } else if (kind < 3.5) {     // a held lens, trembling
    vec3 n2 = texture2D(fxNoise, q * 0.6 - vec2(age * 0.11, age * 0.08) + seed).rgb;
    float env = smoothstep(1.0, 0.1, r);
    float ring = sin(r * 16.0 - age * 5.0 + nz.r * 3.0);
    off = ((n2.rg - 0.5) * 2.2 + dir * ring * 0.35 - dir * env * 0.6) * env;
    sheen = pow(max(ring, 0.0), 8.0) * env * smoothstep(0.3, 0.8, n2.r) * 0.6 + env * env * 0.08;
  } else if (kind < 4.5) {     // shock front
    float front = 0.05 + 0.85 * (1.0 - pow(1.0 - t, 2.5));
    float rr = r + (nz.r - 0.5) * 0.1 * (0.3 + t);
    float x = (rr - front) / (0.05 + 0.1 * t);
    float w = -x * exp(-x * x);
    float wake = sin(x * 2.2) * exp(-max(-x, 0.0) * 0.7) * step(x, 0.0);
    off = dir * (w * 2.2 + wake * 0.5) + (nz.gb - 0.5) * exp(-x * x * 0.3) * 0.8;
    sheen = exp(-x * x * 3.0) * (0.3 + nz.b) + max(wake, 0.0) * 0.15;
  } else if (kind < 5.5) {     // heat haze
    vec2 w = vec2(q.x * 0.5 + seed, q.y * 0.35 - age * 0.35);
    vec3 n2 = texture2D(fxNoise, w).rgb, n3 = texture2D(fxNoise, w * 2.3 + 0.37 - vec2(0.0, age * 0.2)).rgb;
    float env = smoothstep(1.0, 0.2, r);
    off = ((n2.rg + n3.gr) - 1.0) * 2.0 * env;
  } else if (kind < 6.5) {     // struck membrane
    float front = t * 1.1;
    float x = r - front;
    float env = exp(-abs(x) * 5.0) + exp(-r * 6.0) * (1.0 - t);
    float w = sin(x * 40.0) * env;
    float cells = smoothstep(0.25, 0.0, nz.b);
    off = dir * w * 1.4;
    sheen = (max(w, 0.0) * 0.8 + cells * env * 0.9 + exp(-r * r * 20.0) * (1.0 - t) * 1.5);
  } else {                     // swell: a slow bulge travelling through matter
    float env = exp(-r * r * 4.0);
    float w = sin(r * 12.0 - age * 6.0);
    off = -dir * env * (1.0 + 0.3 * w) * 1.5 + (nz.rg - 0.5) * env;
    sheen = env * 0.15 + max(w, 0.0) * env * 0.2;
  }

  float k = vCol.a * mask;
  vec3 glow = vCol.rgb * sheen * k * fxGlow;
  if (fxGrab.z < 0.5) {
    // nothing to bend: suggest the wave with light alone
    float g = length(off) * 0.10;
    gl_FragColor = vec4((glow * 1.6 + vCol.rgb * g * k * fxGlow * 2.0 + vec3(g * k * 0.05)), 0.0);
    return;
  }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  vec2 so = (vAx.xy * off.x + vAy.xy * off.y) * bend * k * min(vS, 0.8);
  so.x /= fxAspect;
  vec2 uv2 = clamp(uv + so, vec2(0.001), vec2(0.999));
  float a = clamp(k * 4.0, 0.0, 1.0) * smoothstep(0.0, 0.02, length(off) + sheen);
  if (fxGrab.w > 0.5) {
    float z2 = fxSceneZ(uv2);
    if (z2 < vZ - 0.5) uv2 = uv;                       // never drag the foreground in
    a *= clamp((fxSceneZ(uv) - vZ) / 0.25, 0.0, 1.0);
  }
  vec3 c = texture2D(fxScene, uv2).rgb;
  #ifdef FX_SPLIT
  vec2 sp = so * 0.12;
  c.r = texture2D(fxScene, clamp(uv2 + sp, vec2(0.001), vec2(0.999))).r;
  c.b = texture2D(fxScene, clamp(uv2 - sp, vec2(0.001), vec2(0.999))).b;
  #endif
  // the crest of a liquid wave gathers a little of the light around it
  float crest = clamp(dot(off, vec2(0.35, 0.94)), -1.0, 1.0) * k;
  c *= 1.0 + crest * 0.18;
  if (fxLdr > 0.5) glow = glow / (1.0 + glow) * 0.8;
  gl_FragColor = vec4((c + glow) * a + glow * (1.0 - a) * 0.0, a);
}`;

const STRIDE = 20;

export class Distortion {
  constructor(env, max = 48) {
    this.env = env; this.max = max; this.live = []; this.free = []; this.now = []; this.nowN = 0;
    for (let i = 0; i < max; i++) this.free.push({});
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 2 * STRIDE), STRIDE).setUsage(THREE.DynamicDrawUsage);
    ['iPos', 'iN', 'iCol', 'iA', 'iB'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.u = { fxBend: { value: 1 } };
    this.mat = env.material({ vs: VS, fs: FS, u: this.u, blend: 'premul', fog: false, side: THREE.DoubleSide, defines: env.level >= 3 ? { FX_SPLIT: 1 } : {}, name: 'fxDistort' });
    // raw output: the grabbed picture is already in the target's own encoding
    this.mat.fragmentShader = this.mat.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.name = 'fxDistort'; this.mesh.userData.fx = true;
    this.rand = () => 0.5;
  }
  fill(d, kind, x, y, z, r, life) {
    d.kind = kind; d.x = x; d.y = y; d.z = z; d.r0 = r; d.r1 = r; d.t = 0; d.life = life; d.vx = d.vy = d.vz = 0;
    d.nx = 0; d.ny = 1; d.nz = 0; d.plane = 0; d.cr = 1; d.cg = 1; d.cb = 1; d.a = 1; d.bend = 0.05; d.aspect = 1; d.extra = 0; d.pull = 0.5;
    d.seed = this.rand(); d.fin = 0.08; d.age = 0; d.phase = -1;
    return d;
  }
  add(kind, p, r, life, o = {}) {
    const d = this.free.pop() || this.live.shift();
    this.fill(d, kind, p[0], p[1], p[2], r, life); this.live.push(d);
    return this.set(d, o);
  }
  sprite(kind, p, r, o) {
    if (this.nowN >= this.max) return null;
    const d = this.now[this.nowN] || (this.now[this.nowN] = {}); this.nowN++;
    this.fill(d, kind, p[0], p[1], p[2], r, 1); d.phase = 0.5; d.seed = 0.37;
    return this.set(d, o);
  }
  set(d, o) {
    if (o.n) { d.nx = o.n[0]; d.ny = o.n[1]; d.nz = o.n[2]; d.plane = 1; }
    if (o.c) { const k = o.k ?? 0.2; d.cr = o.c[0] * k; d.cg = o.c[1] * k; d.cb = o.c[2] * k; } else d.cr = d.cg = d.cb = 0;
    if (o.v) { d.vx = o.v[0]; d.vy = o.v[1]; d.vz = o.v[2]; }
    if (o.r1 !== undefined) d.r1 = o.r1;
    if (o.bend !== undefined) d.bend = o.bend;
    if (o.a !== undefined) d.a = o.a;
    if (o.delay) d.t = -o.delay;
    if (o.aspect) d.aspect = o.aspect;
    if (o.extra) d.extra = o.extra;
    if (o.pull !== undefined) d.pull = o.pull;
    if (o.age !== undefined) d.age = o.age;
    if (o.seed !== undefined) d.seed = o.seed;
    if (o.phase !== undefined) d.phase = o.phase;
    if (o.fin !== undefined) d.fin = o.fin;
    return d;
  }
  get count() { return this.live.length + this.nowN; }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const d = this.live[i]; d.t += dt;
      if (d.t >= d.life) { this.live.splice(i, 1); this.free.push(d); continue; }
      if (d.t > 0) { d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.age += dt; }
    }
  }
  draw() {
    const A = this.buf.array; let o = 0, n = 0;
    const put = (d, k, a) => {
      A[o] = d.x; A[o + 1] = d.y; A[o + 2] = d.z; A[o + 3] = d.r0 + (d.r1 - d.r0) * (1 - (1 - k) ** 2);
      A[o + 4] = d.nx; A[o + 5] = d.ny; A[o + 6] = d.nz; A[o + 7] = d.plane;
      A[o + 8] = d.cr; A[o + 9] = d.cg; A[o + 10] = d.cb; A[o + 11] = a;
      A[o + 12] = d.kind; A[o + 13] = k; A[o + 14] = d.seed; A[o + 15] = d.aspect;
      A[o + 16] = d.bend; A[o + 17] = d.age; A[o + 18] = d.extra; A[o + 19] = d.pull;
      o += STRIDE; n++;
    };
    for (const d of this.live) {
      if (d.t < 0) continue;
      const k = d.t / d.life;
      put(d, k, d.a * Math.min(1, k / d.fin + 0.15) * (1 - k * k));
    }
    for (let i = 0; i < this.nowN; i++) { const d = this.now[i]; put(d, d.phase, d.a); }
    this.nowN = 0;
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, o); this.buf.needsUpdate = true; }
    return n;
  }
  clear() { while (this.live.length) this.free.push(this.live.pop()); this.nowN = 0; this.mesh.geometry.instanceCount = 0; this.mesh.visible = false; }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
