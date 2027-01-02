// Bending of the air: stirred liquid, ragged fronts of pressure, a slow turning, haze.
// Each is a quad that redraws the picture behind it, displaced. Nothing here is a clean circle.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_FORCE } from './env.js';

export const D = { RIPPLE: 0, PULSE: 1, SPIRAL: 2, LENS: 3, SHOCK: 4, HAZE: 5, MEMBRANE: 6, SWELL: 7, SHROUD: 8, GATHER: 9 };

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
uniform float fxBend;
varying vec2 vQ; varying vec4 vCol, vA, vB; varying vec3 vAx, vAy; varying float vZ, vS, vSoft;
${GLSL_DEPTH}
${GLSL_FORCE}
void main() {
  float kind = vA.x, t = vA.y, seed = vA.z, bend = vB.x * fxBend, age = vB.y, extra = vB.z;
  vec2 q = vQ; float r = length(q);
  if (r > 1.0) discard;
  vec2 dir = q / max(r, 1e-4), tang = vec2(-dir.y, dir.x);
  float edge = smoothstep(1.0, 0.7, r);
  vec2 o = vec2(seed * 7.31, seed * 3.17);
  vec2 off = vec2(0.0); float sheen = 0.0, shade = 0.0, body = 0.0;

  // a broad, lopsided outline: sampled around the circle without a seam
  float lobe = texture2D(fxForce, dir * 0.16 + o).b - 0.5;
  float lobe2 = texture2D(fxNoise, dir * 0.3 + o * 1.7).r - 0.5;
  vec2 wq = q * 0.3 + o;

  if (kind < 0.5) {            // a disturbance spreading through thick air, torn into patches
    float front = 0.15 + 0.75 * (1.0 - pow(1.0 - t, 2.2));
    vec4 L = fxStir(wq - dir * t * 0.12, age * 2.0 + seed * 9.0);
    float rr = r + lobe * 0.4 + (L.z - 0.5) * 0.3;
    float x = rr - front;
    float env = smoothstep(-0.55, -0.08, x) * smoothstep(0.12, -0.05, x) * smoothstep(0.0, 0.2, r);
    float patchy = smoothstep(0.3, 0.7, L.z + lobe2 * 0.5);
    float w = sin(x * (16.0 + extra * 8.0) + L.z * 9.0) * exp(min(x, 0.0) * 5.0);
    off = (dir * w * 0.7 + L.xy * 1.5) * env * (0.4 + 0.8 * patchy);
    sheen = (L.w * 0.9 + pow(max(w, 0.0), 3.0) * 0.6) * env * (0.3 + 0.7 * patchy);
    shade = (L.z - 0.5) * env;
  } else if (kind < 1.5) {     // one shove of pressure, the air swelling behind it
    float front = 0.1 + 0.75 * (1.0 - pow(1.0 - t, 3.0));
    vec4 L = fxLiquid(wq * (1.2 - t * 0.4) + dir * 0.05);
    float x = (r + (lobe * 0.45 + (L.z - 0.5) * 0.3) * (1.0 + extra) - front) / (0.13 + 0.14 * t);
    float w = -x * exp(-x * x);
    float band = exp(-x * x * 0.6);
    float inner = smoothstep(front, 0.0, r) * (1.0 - t);
    float patchy = smoothstep(0.25, 0.75, L.z + lobe2 * 0.6);
    off = dir * (w * 1.8 - inner * 0.7 * r) * (0.5 + patchy) + L.xy * (band + inner * 0.5) * 1.4;
    sheen = exp(-x * x * 1.5) * (0.25 + patchy) * (0.45 + L.w * 1.2);
    shade = w * 0.6;
  } else if (kind < 2.5) {     // air turning slowly inward, in no fixed number of arms
    float sw = (1.0 - r) * 3.2 + age * 0.9;
    float cs = cos(sw), sn = sin(sw);
    vec2 p = mat2(cs, -sn, sn, cs) * q;
    vec4 L = fxStir(p * 0.4 + o + (1.0 - r) * 0.1, age);
    float env = smoothstep(0.02, 0.3, r) * smoothstep(1.0, 0.45, r + lobe * 0.4);
    float arm = smoothstep(0.45, 0.8, L.z);
    off = (tang * (0.5 + arm) + dir * 0.3 + L.xy * 1.2) * env;
    sheen = (arm * 0.35 + L.w * 0.9) * env;
    shade = (L.z - 0.5) * env * 1.2;
  } else if (kind < 3.5) {     // held strain, trembling like heat over a road
    vec4 L = fxStir(wq * 1.15 + vec2(0.0, -age * 0.06), age * 2.5);
    vec2 fine = texture2D(fxFlow, wq * 2.0 + vec2(age * 0.11, -age * 0.23)).rg * 2.0 - 1.0;
    float env = smoothstep(1.0, 0.2, r + lobe * 0.45 + (L.z - 0.5) * 0.3);
    float tr = 0.8 + 0.2 * sin(age * 23.0 + L.z * 12.0);
    off = (L.xy * 1.6 + fine * 0.5 - dir * 0.6 * r) * env * tr;
    sheen = L.w * env * smoothstep(0.35, 0.75, L.z) * 0.8;
    shade = (L.z - 0.5) * env;
  } else if (kind < 4.5) {     // shock front, billowing and uneven
    float front = 0.05 + 0.8 * (1.0 - pow(1.0 - t, 2.5));
    vec4 L = fxLiquid(q * (0.5 - t * 0.2) + o);
    float fine = texture2D(fxForce, q * 0.6 + o * 2.0).g;
    float rag = 1.0 + extra;
    float rr = r + (lobe * 0.45 * (0.4 + t) + (L.z - 0.5) * 0.3) * rag;
    float x = (rr - front) / ((0.08 + 0.14 * t) * (0.6 + L.z));
    float w = -x * exp(-x * x);
    float wake = exp(min(x, 0.0) * 0.7) * smoothstep(0.8, 0.0, x);
    float patchy = smoothstep(0.25 + extra * 0.15, 0.8, L.z + lobe2 * 0.9);
    off = dir * w * (1.4 + 1.4 * patchy) + L.xy * wake * 1.6;
    sheen = exp(-x * x * 1.6) * (0.15 / rag + patchy) * (0.3 + fine * 0.7 + L.w * 0.6) + wake * L.w * 0.2;
    shade = w * 0.7 + (L.z - 0.5) * wake;
    body = wake * patchy * 0.3;
  } else if (kind < 5.5) {     // heat haze
    vec2 w = vec2(q.x * 0.7 + seed, q.y * 0.45 - age * 0.4);
    vec2 a = texture2D(fxFlow, w).rg * 2.0 - 1.0, b = texture2D(fxFlow, w * 2.3 + 0.37 - vec2(0.0, age * 0.25)).rg * 2.0 - 1.0;
    off = (a + b * 0.6) * 1.6 * smoothstep(1.0, 0.2, r);
  } else if (kind < 6.5) {     // a struck skin of force: creases run out from the blow
    float front = 0.08 + t * 0.95;
    vec4 L = fxLiquid(wq * 1.3 - dir * t * 0.2);
    float cr = texture2D(fxForce, wq * 1.6 + L.xy * 0.05).g;
    float x = r - front + lobe * 0.3 + (L.z - 0.5) * 0.3;
    float env = exp(-x * x * 14.0), inside = smoothstep(0.1, -0.3, x);
    float w = sin(x * 20.0 + L.z * 6.0) * env;
    off = dir * w * 1.3 + L.xy * (env + inside * 0.5) * 1.6;
    sheen = (cr * cr * 1.4 + L.w) * (env + inside * 0.35 * (1.0 - t)) + exp(-r * r * 14.0) * (1.0 - t) * (0.4 + L.z);
    shade = w * 0.5;
  } else if (kind < 7.5) {     // swell: a knot of pressure travelling through the air
    vec4 L = fxStir(wq * 1.2, age * 4.0 + t * 2.0);
    float env = exp(-max(r + lobe * 0.3 + (L.z - 0.5) * 0.4, 0.0) * 3.0) * 1.6;
    env = min(env, 1.2);
    off = (-dir * 1.3 * smoothstep(0.0, 0.4, r) + L.xy * 2.0) * env;
    sheen = env * (L.w * 0.8 + smoothstep(0.45, 0.85, L.z) * 0.5);
    shade = (L.z - 0.5) * env - env * 0.1;
    body = env * 0.3;
  } else if (kind < 8.5) {     // shroud: broken glassy arcs turning about a body
    float a1 = age * 0.5 + seed * 6.0, a2 = -age * 0.37 + seed * 3.0;
    vec2 p1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1)) * q, p2 = mat2(cos(a2), -sin(a2), sin(a2), cos(a2)) * q;
    vec4 L = fxLiquid(p1 * 0.5 + o);
    float m1 = texture2D(fxForce, p1 * 0.35 + o).b, m2 = texture2D(fxForce, p2 * 0.5 + o * 3.0).b;
    float cr = texture2D(fxForce, vec2(p2.x * 0.4, p2.y * 1.1) + o).g;
    float rr = r + (m1 - 0.5) * 0.25 + (L.z - 0.5) * 0.08;
    float rim = exp(-pow(abs(rr - 0.74) * 7.0, 2.0));
    float arc = smoothstep(0.42, 0.68, m1 * 0.6 + m2 * 0.6);
    float inner = smoothstep(0.85, 0.3, rr);
    off = (dir * rim * 1.6 * (0.3 + arc) + L.xy * (rim * 1.5 + inner * 0.35)) ;
    sheen = rim * arc * (0.35 + cr * 1.3 + L.w) + inner * cr * cr * smoothstep(0.55, 0.8, m2) * 0.35 * smoothstep(0.3, 0.7, rr);
    shade = -rim * (1.0 - arc) * 0.9 + (L.z - 0.5) * rim;
  } else {                     // gather: air drawn inward and compressed
    vec4 L = fxStir(q * (0.5 + t * 0.5) + o, age * 3.0);
    float env = smoothstep(1.0, 0.25, r + lobe * 0.4);
    off = (dir * 1.2 * env * r + L.xy * 1.8 * env + tang * (L.z - 0.5) * 2.0 * env);
    sheen = (L.w + smoothstep(0.55, 0.9, L.z) * 0.5) * env * (0.4 + t);
    shade = -env * 0.5 * (1.0 - r) + (L.z - 0.5) * env;
  }

  float k = vCol.a * edge;
  if (fxGrab.z < 0.5) {
    // nothing to bend: suggest the disturbance with light and shade alone
    float g = min(length(off), 1.5);
    float dk = clamp(-shade, 0.0, 1.0) * 0.25 * k;
    vec3 c = (vCol.rgb * (sheen * 0.8 + g * 0.08) + vec3(g * 0.012 + max(shade, 0.0) * 0.03)) * k * fxGlow;
    gl_FragColor = vec4(c, dk);
    return;
  }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  vec2 so = (vAx.xy * off.x + vAy.xy * off.y) * bend * k * clamp(vS, 0.1, 0.45);
  float mag = length(off) * k;
  float a = clamp(mag * 4.0 + abs(shade) * k * 3.0 + sheen * k * 3.0, 0.0, 1.0) * edge;
  if (fxGrab.w > 0.5) a *= clamp((fxSceneZ(uv) - vZ) / vSoft, 0.0, 1.0);
  if (a < 0.003) discard;
  vec3 c = fxBehind(uv, so, vZ - 0.4, 0.3);
  // slopes facing the light gather it and the others lose a little, as in a schlieren photograph
  float crest = clamp(dot(off, vec2(0.35, 0.94)), -1.5, 1.5) * k;
  c *= max(0.4, 1.0 + (crest * 0.3 + shade * k * 0.35) * (1.0 + fxDay));
  vec3 glow = fxSheen(c, vCol.rgb, sheen * k * 0.8);
  glow += vCol.rgb * body * k * 0.06 * fxGlow;
  gl_FragColor = vec4((c + fxOut(glow)) * a, a);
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
    this.mat = env.refractor({ vs: VS, fs: FS, u: this.u, side: THREE.DoubleSide, name: 'fxDistort' });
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
