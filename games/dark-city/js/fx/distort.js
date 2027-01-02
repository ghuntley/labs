// Bending of the air: concentric liquid ripples, pressure fronts, spiral shimmer and haze.
// Each is a quad that redraws the picture behind it, displaced.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';

export const D = { RIPPLE: 0, PULSE: 1, SPIRAL: 2, LENS: 3, SHOCK: 4, HAZE: 5, MEMBRANE: 6, SWELL: 7 };

const VS = /* glsl */`
attribute vec4 iPos, iN, iCol, iA, iB;
varying vec2 vQ; varying vec4 vCol, vA, vB; varying vec3 vAx, vAy; varying float vZ, vS, vSoft;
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
  vAx = ax; vAy = ay; vZ = -p.z; vSoft = iN.w > 0.5 ? 0.02 : clamp(s * 0.2, 0.05, 0.6);
  // screen size of one unit of the quad, in uv
  vS = s * projectionMatrix[1][1] * 0.5 / max(0.2, -c.z);
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;

const FS = /* glsl */`
uniform float fxLdr, fxBend;
varying vec2 vQ; varying vec4 vCol, vA, vB; varying vec3 vAx, vAy; varying float vZ, vS, vSoft;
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

  float an2 = texture2D(fxNoise, vec2(an * 0.159 + 0.5, seed * 3.7 + 0.21)).r; // varies around the circle
  float broken = smoothstep(0.3, 0.75, an2 * 0.7 + nz.g * 0.5);

  if (kind < 0.5) {            // concentric rings spreading as on still water
    float front = 0.12 + 0.8 * (1.0 - pow(1.0 - t, 2.2));
    float rr = r + (nz.r - 0.5) * 0.05 + (an2 - 0.5) * 0.03;
    float x = rr - front;
    float env = exp(min(x, 0.0) * 4.0) * smoothstep(0.1, -0.03, x) * smoothstep(0.0, 0.15, rr);
    float ph = x * (30.0 + extra * 12.0) * (1.0 - x * 0.8);
    float w = sin(ph);
    off = dir * w * env * 1.3;
    sheen = pow(max(0.0, sin(ph + 1.2)), 4.0) * env * (0.25 + 0.75 * broken) * (0.55 + 0.45 * dir.y);
  } else if (kind < 1.5) {     // one pressure front, the air swelling behind it
    float front = 0.1 + 0.78 * (1.0 - pow(1.0 - t, 3.0));
    float x = (r + (nz.r - 0.5) * 0.06 - front) / (0.09 + 0.1 * t);
    float w = -x * exp(-x * x);
    float inner = smoothstep(front, 0.0, r) * (1.0 - t);
    off = dir * (w * 2.0 - inner * 0.6 * r);
    sheen = exp(-x * x * 1.5) * broken * 0.6;
  } else if (kind < 2.5) {     // a single arm winding inward
    float lr = log(r + 0.05);
    float sp = an - lr * 4.2 + age * 1.8 + seed * 6.28;
    float arm = 0.5 + 0.5 * cos(sp);
    float env = smoothstep(0.03, 0.3, r) * edge;
    vec2 tang = vec2(-dir.y, dir.x);
    off = (tang * (0.4 + 0.8 * arm) + dir * (arm - 0.5) * 0.8) * env;
    float fine = 0.5 + 0.5 * sin(sp * 3.0 + nz.r * 4.0);
    sheen = (pow(arm, 10.0) * 0.9 + pow(arm, 3.0) * fine * 0.25) * env * (0.3 + 0.7 * smoothstep(0.3, 0.7, nz.g));
  } else if (kind < 3.5) {     // a held lens, trembling
    vec3 n2 = texture2D(fxNoise, q * 0.5 - vec2(age * 0.09, age * 0.07) + seed).rgb;
    float env = smoothstep(1.0, 0.15, r);
    float ring = sin(r * 14.0 - age * 4.0 + nz.r * 4.0);
    off = ((n2.rg - 0.5) * 2.4 + dir * ring * 0.4 - dir * env * 0.5) * env;
    sheen = pow(max(ring, 0.0), 6.0) * env * smoothstep(0.4, 0.8, n2.r) * 0.5 * smoothstep(0.2, 0.6, r);
  } else if (kind < 4.5) {     // shock front
    float front = 0.05 + 0.85 * (1.0 - pow(1.0 - t, 2.5));
    float rr = r + (nz.r - 0.5) * 0.12 * (0.3 + t) + (an2 - 0.5) * 0.06;
    float x = (rr - front) / (0.06 + 0.1 * t);
    float w = -x * exp(-x * x);
    float wake = sin(x * 2.0) * exp(min(x, 0.0) * 0.6) * step(x, 0.0);
    off = dir * (w * 2.2 + wake * 0.35) + (nz.gb - 0.5) * exp(-x * x * 0.5) * 0.5;
    sheen = exp(-x * x * 2.0) * (0.2 + broken) * 0.8 + max(wake, 0.0) * 0.1;
  } else if (kind < 5.5) {     // heat haze
    vec2 w = vec2(q.x * 0.5 + seed, q.y * 0.35 - age * 0.35);
    vec3 n2 = texture2D(fxNoise, w).rgb, n3 = texture2D(fxNoise, w * 2.3 + 0.37 - vec2(0.0, age * 0.2)).rgb;
    float env = smoothstep(1.0, 0.2, r);
    off = ((n2.rg + n3.gr) - 1.0) * 2.0 * env;
  } else if (kind < 6.5) {     // struck membrane
    float front = 0.1 + t * 1.0;
    float x = r - front + (nz.r - 0.5) * 0.08;
    float env = exp(-abs(x) * 5.0);
    float w = sin(x * 34.0) * env;
    float veins = pow(1.0 - abs(nz.g * 2.0 - 1.0), 6.0);
    off = dir * w * 1.6;
    sheen = max(w, 0.0) * 0.7 * (0.4 + broken) + veins * env * 0.8 + exp(-r * r * 18.0) * (1.0 - t) * 1.2;
  } else {                     // swell: a bulge travelling through the air
    float env = exp(-r * r * 4.0);
    float w = sin(r * 12.0 - age * 6.0);
    off = -dir * env * (1.0 + 0.3 * w) * 1.8 + (nz.rg - 0.5) * env;
    sheen = env * 0.12 + max(w, 0.0) * env * 0.2;
  }

  float k = vCol.a * mask;
  if (fxGrab.z < 0.5) {
    // nothing to bend: suggest the wave with light alone
    float g = min(length(off), 1.5) * 0.05;
    vec3 c = (vCol.rgb * (sheen * 0.9 + g * 2.0) + vec3(g * 0.25)) * k * fxGlow;
    gl_FragColor = vec4(c, 0.0);
    return;
  }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  vec2 so = (vAx.xy * off.x + vAy.xy * off.y) * bend * k * clamp(vS, 0.12, 0.7);
  so.x /= fxAspect;
  vec2 uv2 = clamp(uv + so, vec2(0.001), vec2(0.999));
  float a = clamp(k * 5.0, 0.0, 1.0) * smoothstep(0.0, 0.03, length(off) + sheen);
  if (fxGrab.w > 0.5) {
    float z2 = fxSceneZ(uv2);
    if (z2 < vZ - 0.4) uv2 = mix(uv, uv2, 0.15);       // never drag the foreground in
    a *= clamp((fxSceneZ(uv) - vZ) / vSoft, 0.0, 1.0);
  }
  if (a < 0.002) discard;
  vec3 c = texture2D(fxScene, uv2).rgb;
  #ifdef FX_SPLIT
  // a slight smear along the displacement, as through moving liquid
  vec3 c1 = texture2D(fxScene, clamp(uv2 + so * 0.25, vec2(0.001), vec2(0.999))).rgb;
  vec3 c2 = texture2D(fxScene, clamp(uv2 - so * 0.25, vec2(0.001), vec2(0.999))).rgb;
  c = vec3(mix(c.r, c1.r, 0.6), (c.g * 2.0 + c1.g + c2.g) * 0.25, mix(c.b, c2.b, 0.6));
  #endif
  // crests gather the light already there and troughs lose a little
  float crest = clamp(dot(off, vec2(0.3, 0.95)) , -1.5, 1.5) * k;
  float lumc = dot(c, vec3(0.3, 0.6, 0.1));
  c *= 1.0 + crest * 0.22;
  vec3 glow = vCol.rgb * sheen * k * fxGlow * 0.32;
  glow *= 0.6 + min(lumc * 6.0, 1.5);
  if (fxLdr > 0.5) glow = glow / (1.0 + glow);
  gl_FragColor = vec4((c + glow + c * sheen * k * 0.5) * a, a);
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
