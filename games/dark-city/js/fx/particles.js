// One pooled, depth-sorted layer of sprites. Smoke, sparks, flame, spray and glints
// share a single premultiplied draw so that light and shadow interleave correctly.
import * as THREE from '../vendor/three.js';
import { GLSL_LIGHT, GLSL_DEPTH } from './env.js';

export const S = { GLOW: 0, SMOKE: 1, SPARK: 2, FLAME: 3, DROP: 4, BUBBLE: 5, GLINT: 6, CHIP: 7, RING: 8, WISP: 9, STAR: 10, ENERGY: 11, STREAK: 12, FLAKE: 13, HALO: 14, MIST: 15, RAYS: 16, FIREBALL: 17, SPECK: 18, VAPOUR: 19 };
export const O = { FACE: 0, STRETCH: 1, PLANE: 2, AXIS: 3 };
// motion
export const M = { FREE: 0, ORBIT: 1, HOME: 2, HANG: 3 };

const VS = /* glsl */`
attribute vec4 iPos, iCol, iAxis, iA, iB;
varying vec2 vUv; varying vec4 vCol; varying vec4 vA; varying vec4 vB;
varying vec3 vL0, vL1, vLd; varying float vZ, vSoft;
${GLSL_LIGHT}
void main() {
  vUv = position.xy; vCol = iCol; vA = iA; vB = iB;
  float size = iPos.w, mode = iB.x;
  vec3 c = iPos.xyz;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0);
  float cs = cos(iA.x), sn = sin(iA.x);
  vec2 q = position.xy;
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  float fade = 1.0;
  if (mode < 0.5) {
    // keep tiny motes at least a pixel wide, trading size for coverage
    float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * 900.0);
    float s2 = max(size, px * 1.3);
    fade = (size * size) / (s2 * s2);
    mvPosition.xy += rq * s2 * 0.5 * vec2(iAxis.w, 1.0);
  } else if (mode < 1.5) {
    vec3 ax = mat3(viewMatrix) * iAxis.xyz;
    float len = length(ax);
    vec2 d = len > 1e-5 ? ax.xy : vec2(0.0, 1.0);
    float l2 = length(d); d = l2 > 1e-5 ? d / l2 : vec2(0.0, 1.0);
    vec2 n = vec2(-d.y, d.x);
    float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * 900.0);
    float s2 = max(size, px * 1.2); fade = size / s2;
    float L = max(l2 * iAxis.w, s2);
    mvPosition.xy += n * q.x * s2 * 0.5 + d * (q.y * 0.5 - 0.3) * L + d * s2 * 0.3;
  } else if (mode < 2.5) {
    vec3 n = normalize(iAxis.xyz);
    vec3 t = normalize(cross(abs(n.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), b = cross(n, t);
    vec3 w = c + (t * rq.x * iAxis.w + b * rq.y) * size * 0.5;
    mvPosition = viewMatrix * vec4(w, 1.0);
  } else {
    vec3 ax = normalize(mat3(viewMatrix) * iAxis.xyz);
    vec3 n = cross(ax, normalize(mvPosition.xyz)); float l = length(n);
    n = l > 1e-3 ? n / l : vec3(1, 0, 0);
    mvPosition.xyz += n * q.x * size * 0.5 * iAxis.w + ax * q.y * size * 0.5;
  }
  vZ = -mvPosition.z; vSoft = clamp(size * 0.35, 0.02, 4.0);
  // soften sprites that come up against the lens
  if (mode < 0.5 || mode > 2.5) fade *= smoothstep(0.15 + min(size, 30.0) * 0.12, 0.4 + min(size, 30.0) * 0.6, vZ);
  vCol.a *= fade;
  vL0 = vec3(0.0); vL1 = vec3(0.0); vLd = vec3(0.0, 0.0, 1.0);
  if (iB.y < 0.99) {
    vec3 ld; vec3 loc = fxLocal(c, ld);
    vec3 key = fxSunCol + loc;
    float ks = dot(fxSunCol, vec3(0.33)), kl = dot(loc, vec3(0.33));
    vec3 wd = fxSunDir * (ks + 1e-3) + normalize(ld + vec3(0.0, 1e-3, 0.0)) * kl;
    vec3 vd = normalize(mat3(viewMatrix) * wd + vec3(0.0, 1e-4, 0.0));
    // into the sprite's own frame
    vLd = mode < 0.5 || (mode > 1.5 && mode < 2.5) ? vec3(vd.x * cs + vd.y * sn, -vd.x * sn + vd.y * cs, vd.z) : vd;
    vL0 = fxAmb + fxBounce(c); vL1 = min(key, vec3(4.0));
    // smoke scatters many times over, so it takes less of a lamp's colour than a wall does
    vL1 = mix(vL1, vec3(dot(vL1, vec3(0.3, 0.6, 0.1))), 0.3);
  }
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;

const FS = /* glsl */`
uniform sampler2D fxSmoke, fxFire, fxDetail, fxFlow, fxForce;
varying vec2 vUv; varying vec4 vCol; varying vec4 vA; varying vec4 vB;
varying vec3 vL0, vL1, vLd; varying float vZ, vSoft;
${GLSL_DEPTH}

// smoke.webp: four simulated sequences of 16 frames, 8 x 8 in each half
vec2 smokeUv(vec2 uv, float f) { f = mod(floor(f), 64.0); return vec2((mod(f, 8.0) + uv.x) / 8.0, 0.5 + (7.0 - floor(f / 8.0) + uv.y) / 16.0); }
// frame = sequence * 16 + position within it
void smokeAt(vec2 uv, float f, out vec3 A, out vec3 B) {
  float s = floor(f / 16.0) * 16.0, i = f - s, i0 = floor(i), t = i - i0;
  vec2 u0 = smokeUv(uv, s + i0);
  A = texture2D(fxSmoke, u0).rgb; B = texture2D(fxSmoke, u0 - vec2(0.0, 0.5)).rgb;
  #ifndef FX_CHEAP
  vec2 u1 = smokeUv(uv, s + min(i0 + 1.0, 15.0));
  A = mix(A, texture2D(fxSmoke, u1).rgb, t); B = mix(B, texture2D(fxSmoke, u1 - vec2(0.0, 0.5)).rgb, t);
  #endif
}
vec3 fireAt(vec2 uv, float f) { f = mod(floor(f), 32.0); return texture2D(fxFire, vec2((mod(f, 8.0) + uv.x) / 8.0, (3.0 - floor(f / 8.0) + uv.y) / 4.0)).rgb; }
vec3 heatRamp(float h) { // dull red through orange to a pale yellow heart
  vec3 c = mix(vec3(0.5, 0.06, 0.01), vec3(1.6, 0.42, 0.05), smoothstep(0.0, 0.4, h));
  c = mix(c, vec3(2.6, 1.15, 0.25), smoothstep(0.35, 0.75, h));
  return mix(c, vec3(3.4, 2.3, 1.1), smoothstep(0.75, 1.0, h));
}

void main() {
  vec2 q = vUv; float r = length(q);
  float shape = vA.y, seed = vA.z, life = vA.w;
  float emit = vB.y, erode = vB.z, frame = vB.w;
  vec2 uv = q * 0.5 + 0.5;
  vec3 col = vCol.rgb; float a = 0.0; vec3 light = vec3(1.0);
  float occ = 1.0 - emit;

  if (shape > 18.5) {                      // vapour of compressed air: folded, torn, lit from within
    vec2 w = uv * 0.55 + seed * 9.17;
    vec3 f = texture2D(fxFlow, w + vec2(life * 0.12, -life * 0.2)).rgb;
    vec2 w2 = uv * 0.8 + (f.rg - 0.5) * 0.35 + seed * 3.3 - vec2(life * 0.1, life * 0.25);
    float n = texture2D(fxFlow, w2).b, cr = texture2D(fxForce, w2 * 0.8).g;
    float rr = r + (f.b - 0.5) * 0.9;
    float body = smoothstep(0.95, 0.15, rr) * smoothstep(1.0, 0.75, r);
    float d = clamp((body * (0.35 + n * 1.3) - erode) * 1.3, 0.0, 1.0);
    float h = d * (0.25 + 0.75 * n * n * 1.6) + d * cr * cr * 0.5;
    a = h;
    col = mix(vCol.rgb, vec3(max(vCol.r, max(vCol.g, vCol.b))), clamp(h - 0.6, 0.0, 1.0) * 0.5);
  } else if (shape > 17.5) {               // speck of dust in the air
    a = smoothstep(1.0, 0.1, r);
    light = vL0 * 2.2 + vL1 * 2.0;
  } else if (shape < 0.5) {                // glow
    float g = max(0.0, 1.0 - r); a = g * g * (0.6 + 0.4 * g);
    a += exp(-r * r * 18.0) * erode;
    a *= smoothstep(1.0, 0.8, r);
  } else if (shape > 16.5) {               // rolling ball of fire cooling to soot
    vec2 su = smokeUv(clamp(uv, 0.01, 0.99), frame);
    vec3 A = texture2D(fxSmoke, su).rgb; float d = texture2D(fxSmoke, su - vec2(0.0, 0.5)).b;
    float n = texture2D(fxNoise, uv * 0.6 + seed * 5.1 - vec2(0.0, life * 0.5)).r;
    float h = clamp((d * 0.45 + (A.g + A.b) * 0.25 + (n - 0.45) * 1.3 + (0.6 - r) * 0.5) * (1.0 - erode) * 0.95 - erode * 0.3, 0.0, 1.0);
    a = clamp(d * 1.2 - erode * 0.5 * (1.0 - n), 0.0, 1.0);
    col = heatRamp(h) * vCol.rgb * smoothstep(0.0, 0.25, h);
    occ = 0.6 * (1.0 - h) + 0.15;
  } else if (shape > 15.5) {               // force flung outward in uneven, curling plumes
    float an = atan(q.y, q.x) / 6.28318 + 0.5;
    vec3 f = texture2D(fxFlow, uv * 0.6 + seed * 3.3 + life * 0.1).rgb;
    an += (f.r - 0.5) * 0.12 * r + (f.b - 0.5) * 0.1;
    float s1 = texture2D(fxFlow, vec2(an * 2.0 + seed, r * 0.3 - life * 0.5 + seed)).b;
    float s2 = texture2D(fxForce, vec2(an * 3.0 - seed, r * 0.4 - life * 0.8)).g;
    float reach = 0.35 + 0.65 * texture2D(fxForce, vec2(an, seed * 3.0)).b;
    float h = smoothstep(0.45, 0.9, s1 * 0.8 + s2 * 0.4) * smoothstep(reach, reach * 0.2, r) * smoothstep(0.0, 0.25, r) * (1.0 - erode);
    a = h;
    col = mix(vCol.rgb, vec3(max(vCol.r, max(vCol.g, vCol.b))), clamp(0.6 - r * 2.0, 0.0, 1.0) * 0.4);
  } else if (shape < 1.5 || shape > 14.5) { // smoke, mist
    vec3 A, B; smokeAt(clamp(uv, 0.01, 0.99), frame, A, B);
    float d = B.b;
    #ifndef FX_CHEAP
    vec2 nw = uv * 0.4 + seed * 7.31;
    float n = texture2D(fxNoise, nw + vec2(life * 0.08, -life * 0.2)).r;
    // ageing thins the body from its edges inward
    float cut = erode * (0.35 + (1.0 - n) * 0.8);
    d = clamp((d - cut) / max(0.35, 1.0 - cut * 0.6), 0.0, 1.0);
    #else
    d = clamp(d - erode * 0.5, 0.0, 1.0);
    #endif
    if (shape > 14.5) { d = d * smoothstep(1.0, 0.2, r); }
    a = clamp(d, 0.0, 1.0);
    vec3 L = vLd; vec3 w = L * L;
    float lx = L.x > 0.0 ? A.r : B.r, ly = L.y > 0.0 ? A.g : B.g;
    float lz = L.z > 0.0 ? A.b * 0.75 : (1.0 - d) * 1.2 + 0.25;   // light from behind rims the thin edges
    float k = lx * w.x + ly * w.y + lz * w.z;
    k = 0.12 + k * (0.5 + k) * 1.25;
    float amb = 0.55 + 0.6 * (A.r + A.g * 1.5 + B.r + B.g * 0.5) * 0.25 + 0.2 * (1.0 - d);
    light = vL0 * amb + vL1 * k;
  } else if (shape < 2.5) {                // spark
    float x = abs(q.x), y = q.y * 0.5 + 0.5;
    a = exp(-x * x * 5.0) * smoothstep(0.0, 0.7, y) * smoothstep(1.0, 0.85, y) * smoothstep(1.0, 0.7, x);
    col = mix(col, vec3(max(col.r, max(col.g, col.b))), exp(-x * x * 20.0) * 0.5 * y);
  } else if (shape < 3.5) {                // flame
    vec2 fu = clamp(uv, 0.01, 0.99);
    float f0 = floor(frame), fr = fract(frame);
    vec3 t = mix(fireAt(fu, f0), fireAt(fu, f0 + 1.0), fr);
    float h = seed > 0.5 ? t.b : t.r;
    h = clamp(h * 1.15 - erode * 0.6, 0.0, 1.0);
    a = smoothstep(0.03, 0.35, h);
    col = heatRamp(h) * vCol.rgb;
    occ = 0.35;
  } else if (shape < 4.5) {                // droplet
    a = smoothstep(1.0, 0.2, length(q * vec2(1.0, 0.8)));
    light = vL0 * 2.0 + vL1 * 1.6 + 0.02 * fxGlow;
  } else if (shape < 5.5) {                // bubble
    float rim = smoothstep(0.55, 0.9, r) * smoothstep(1.0, 0.88, r);
    float sp = smoothstep(0.28, 0.05, length(q - vec2(-0.35, 0.4))) + 0.4 * smoothstep(0.2, 0.0, length(q - vec2(0.35, -0.4)));
    a = clamp(rim * 0.7 + sp + 0.06 * step(r, 0.9), 0.0, 1.0);
    light = vL0 * 2.0 + vL1 * 1.5 + 0.03;
  } else if (shape < 6.5) {                // glint
    vec2 aq = abs(q);
    float s = exp(-aq.x * 28.0) * max(0.0, 1.0 - aq.y) + exp(-aq.y * 28.0) * max(0.0, 1.0 - aq.x);
    a = s * 0.8 + exp(-r * r * 30.0);
  } else if (shape < 7.5) {                // chip of grit
    float an = atan(q.y, q.x);
    float e = 0.62 + 0.2 * sin(an * 3.0 + seed * 40.0) + 0.12 * sin(an * 5.0 + seed * 17.0);
    a = smoothstep(e, e - 0.15, r);
    light = vL0 * 1.5 + vL1 * (0.3 + 0.9 * max(0.0, dot(normalize(vec3(q, 0.6)), vLd)));
  } else if (shape < 8.5) {                // ring, never a true circle
    vec2 dd = q / max(r, 1e-4);
    float lobe = texture2D(fxForce, dd * 0.18 + seed * 7.0).b - 0.5;
    float n = texture2D(fxFlow, uv * 0.8 + seed * 5.0).b;
    float w = 0.03 + erode * 0.2;
    float irr = emit > 0.5 ? 1.0 : 0.35;
    float x = (r + (lobe * 0.22 + (n - 0.5) * 0.12) * irr - 0.72) / (w * (0.7 + n));
    a = exp(-x * x) + 0.25 * exp(-(x + 3.0) * (x + 3.0) * 0.4);
    a *= smoothstep(1.0, 0.9, r) * mix(0.6 + 0.6 * n, smoothstep(0.3, 0.8, n + lobe * 0.8) * 1.3, irr);
    light = vL0 * 1.5 + vL1;
  } else if (shape < 9.5) {                // wisp of vapour
    vec2 w = vec2(uv.x * 0.5 + seed * 3.7, uv.y * 0.35 - life * 0.5 + seed);
    float n = texture2D(fxNoise, w).r, n2 = texture2D(fxNoise, w * 2.1 + n * 0.3).g;
    float body = smoothstep(1.0, 0.0, abs(q.x + (n - 0.5) * 1.2)) * smoothstep(1.0, 0.3, abs(q.y));
    a = clamp(body * (n2 * 1.6 - 0.3 - erode * 0.5), 0.0, 1.0) * smoothstep(1.0, 0.7, abs(q.x));
    light = vL0 * 1.1 + vL1 * 0.7;
  } else if (shape < 10.5) {               // muzzle star
    float an = atan(q.y, q.x) + seed * 6.28;
    float pet = pow(abs(cos(an * 2.5)), 6.0) * 0.7 + pow(abs(cos(an * 3.5 + 1.0)), 10.0) * 0.4;
    float n = texture2D(fxNoise, uv * 0.8 + seed * 5.0).g;
    float e = 0.25 + pet * (0.6 + n * 0.6);
    float h = clamp(1.0 - r / e, 0.0, 1.0);
    a = smoothstep(0.0, 0.5, h) + exp(-r * r * 6.0) * 0.35 * smoothstep(1.0, 0.7, r);
    col = heatRamp(clamp(h * 1.3 + 0.2, 0.0, 1.0)) * vCol.rgb;
  } else if (shape < 11.5) {               // turbulent energy: a billow lit from inside
    vec2 su = smokeUv(clamp(uv, 0.01, 0.99), frame);
    vec3 A = texture2D(fxSmoke, su).rgb; float d = texture2D(fxSmoke, su - vec2(0.0, 0.5)).b;
    vec2 w = uv * 0.5 + seed * 9.17;
    vec3 f = texture2D(fxFlow, w + vec2(life * 0.15, -life * 0.3)).rgb;
    float n2 = texture2D(fxForce, w * 1.4 + (f.rg - 0.5) * 0.3 - life * 0.2).g;
    float body = clamp(d * (0.4 + f.b * 1.2) - erode * (1.2 - f.b), 0.0, 1.0);
    float h = body * (0.35 + 0.65 * (1.0 - A.b * 0.7)) * (0.25 + n2 * n2 * 1.3 + f.b * f.b * 1.2) * max(0.0, 1.25 - r * 0.8);
    a = max(h, 0.0);
    col = mix(vCol.rgb, vec3(max(vCol.r, max(vCol.g, vCol.b))), clamp(h - 0.5, 0.0, 1.0) * 0.5);
  } else if (shape < 12.5) {               // streak of falling dust
    float n = texture2D(fxNoise, vec2(uv.x * 0.3 + seed * 5.3, uv.y * 0.25 + seed + life * 0.2)).g;
    float x = exp(-q.x * q.x * 4.0) * smoothstep(1.0, 0.6, abs(q.x));
    a = x * sin(uv.y * 3.14159) * (0.3 + n * 1.3);
    light = vL0 * 1.6 + vL1 * 1.3;
  } else if (shape < 13.5) {               // flake, tumbling
    vec2 f = vec2(q.x / (0.25 + 0.75 * abs(sin(life * 20.0 + seed * 50.0))), q.y);
    float e = abs(f.x) + abs(f.y) * 0.8 + 0.2 * sin(seed * 90.0 + f.y * 4.0);
    a = smoothstep(0.85, 0.7, e);
    light = vL0 * 1.2 + vL1 * (0.4 + 0.6 * abs(sin(life * 20.0 + seed * 50.0)));
  } else {                                 // halo: broad, even glow
    float g = max(0.0, 1.0 - r * r); a = g * g * g;
    light = vL0 + vL1;
  }

  a *= vCol.a;
  #ifdef FX_SOFT
  if (fxGrab.w > 0.5 && vB.x != 2.0) {
    float sz = fxSceneZ(gl_FragCoord.xy * fxGrab.xy);
    a *= clamp((sz - vZ) / vSoft, 0.0, 1.0);
  }
  #endif
  if (a < 0.002) discard;
  vec3 lit = col * light, glow = col * fxGlow;
  vec3 rgb = mix(lit, glow, emit);
  if (shape > 17.5 && shape < 18.5) { rgb = lit + glow * emit; occ = 0.7; }
  else if (shape > 11.5 && shape < 12.5 && emit > 0.0 && emit < 0.99) { rgb = lit + glow * emit * 1.5; occ = 0.5; }
  float al = clamp(a, 0.0, 1.0);
  gl_FragColor = vec4(rgb * (emit > 0.5 ? a : al), al * occ);
  /*OUT*/
}`;

const STRIDE = 20;

function blank() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 0.1, s1: 0.1, r: 1, g: 1, b: 1, r1: 1, g1: 1, b1: 1, a: 1,
    fin: 0.1, fout: 0.5, rot: 0, spin: 0, shape: 0, mode: 0, aspect: 1, emit: 0, erode: 0, erode1: 0, frame: 0, fps: 0, seed: 0,
    drag: 0, grav: 0, turb: 0, wind: 0, floor: -1e9, bounce: -1, ax: 0, ay: 1, az: 0,
    motion: 0, cx: 0, cy: 0, cz: 0, m0: 0, m1: 0, m2: 0, m3: 0, flick: 0, grow: 0, tag: 0, onEnd: null, key: 0, hold: 0, seq: -1, play: 1 };
}

export class Particles {
  constructor(env, max) {
    this.env = env; this.max = max;
    this.pool = Array.from({ length: max }, blank);
    this.live = []; this.free = this.pool.slice();
    this.now = []; // immediate sprites, valid for one frame
    this.nowPool = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.cap = max + 256;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(this.cap * STRIDE), STRIDE).setUsage(THREE.DynamicDrawUsage);
    ['iPos', 'iCol', 'iAxis', 'iA', 'iB'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    const defines = {};
    if (env.level === 0) defines.FX_CHEAP = 1;
    if (env.level >= 2) defines.FX_SOFT = 1;
    this.mat = env.material({ vs: VS, fs: FS, blend: 'premul', defines, name: 'fxParticles', side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'fxParticles'; this.mesh.userData.fx = true;
    this.wind = [0, 0, 0]; this.time = 0; this.blasts = [];
    this.rand = () => 0.5;
  }
  get count() { return this.live.length; }
  get room() { return this.free.length / this.max; }

  // Returns a reset particle, or a scratch one that is never drawn when the pool is full.
  spawn(shape, x, y, z, life, s0, s1 = s0) {
    let p = this.free.pop();
    if (p) this.live.push(p); else p = this.scratch || (this.scratch = blank());
    return this.init(p, shape, x, y, z, life, s0, s1);
  }
  // A sprite drawn for this frame only.
  sprite(shape, x, y, z, s) {
    const p = this.nowPool[this.now.length] || (this.nowPool[this.now.length] = blank());
    if (this.now.length < 256) this.now.push(p);
    this.init(p, shape, x, y, z, 1, s, s); p.fin = 0; p.fout = 0; p.seed = 0.5;
    return p;
  }
  init(p, shape, x, y, z, life, s0, s1) {
    p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1;
    p.r = p.g = p.b = p.r1 = p.g1 = p.b1 = 1; p.a = 1; p.fin = 0.1; p.fout = 0.5;
    p.seed = this.rand(); p.rot = p.seed * 6.283; p.spin = 0; p.shape = shape; p.mode = 0; p.aspect = 1;
    p.emit = shape === S.GLOW || shape === S.SPARK || shape === S.FLAME || shape === S.GLINT || shape === S.STAR || shape === S.ENERGY || shape === S.HALO || shape >= S.RAYS ? 1 : 0;
    p.erode = p.erode1 = 0; p.frame = Math.floor(p.seed * 6); p.fps = 0;
    p.drag = p.grav = p.turb = p.wind = 0; p.floor = -1e9; p.bounce = -1; p.ax = 0; p.ay = 1; p.az = 0;
    p.motion = 0; p.cx = p.cy = p.cz = p.m0 = p.m1 = p.m2 = p.m3 = 0; p.flick = 0; p.grow = 0; p.tag = 0; p.onEnd = null; p.hold = 0; p.seq = -1; p.play = 1;
    if (shape === S.SPARK) { p.mode = O.STRETCH; p.aspect = 0.04; p.fin = 0; }
    return p;
  }

  update(dt) {
    this.time += dt;
    const L = this.live, W = this.wind, T = this.time, ended = this._ended || (this._ended = []);
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) { if (p.onEnd) ended.push(p); else this.free.push(p); continue; }
      L[n++] = p;
      if (p.t < 0 || dt === 0) continue;
      const k = p.t / p.life;
      switch (p.motion) {
        case M.ORBIT: { // around a vertical axis through c: m0 angle, m1 angular speed, m2 radius, m3 radial speed
          p.m0 += p.m1 * dt; p.m2 = Math.max(0, p.m2 + p.m3 * dt);
          p.cy += p.vy * dt; p.cx += p.vx * dt; p.cz += p.vz * dt;
          p.x = p.cx + Math.cos(p.m0) * p.m2; p.z = p.cz + Math.sin(p.m0) * p.m2; p.y = p.cy;
          break;
        }
        case M.HOME: { // eased flight from (m0,m1,m2) to c, bowed sideways by m3
          const e = k * k * (3 - 2 * k), e2 = p.hold ? 1 - (1 - k) ** 3 : e * e * 0.5 + k * k * 0.5;
          const dx = p.cx - p.m0, dy = p.cy - p.m1, dz = p.cz - p.m2, bow = Math.sin(k * Math.PI) * p.m3;
          const nx = p.m0 + dx * e2 + p.ax * bow, ny = p.m1 + dy * e2 + p.ay * bow, nz = p.m2 + dz * e2 + p.az * bow;
          p.vx = (nx - p.x) / dt; p.vy = (ny - p.y) / dt; p.vz = (nz - p.z) / dt;
          p.x = nx; p.y = ny; p.z = nz;
          break;
        }
        case M.HANG: { // lifted against gravity until m0 seconds, trembling, then let go
          if (p.t < p.m0) {
            const d = Math.exp(-3 * dt); p.vx *= d; p.vy *= d; p.vz *= d;
            const j = p.m1 * Math.sin(T * 47 + p.seed * 100) * dt;
            p.x += p.vx * dt + j; p.y += p.vy * dt + j * 0.5; p.z += p.vz * dt - j;
            break;
          }
        } // falls through
        default: {
          if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
          p.vy -= p.grav * dt;
          if (p.turb) {
            const s = p.seed * 40, f = p.turb * dt;
            p.vx += Math.sin(p.y * 1.7 + T * 1.3 + s) * f + Math.sin(p.z * 3.1 - T * 2.1 + s * 2) * f * 0.5;
            p.vy += Math.sin(p.z * 1.9 + T * 1.1 + s * 3) * f * 0.6;
            p.vz += Math.sin(p.x * 1.5 - T * 1.2 + s * 5) * f + Math.sin(p.y * 2.9 + T * 1.9 + s) * f * 0.5;
          }
          for (let b = 0; b < this.blasts.length; b++) {
            const B = this.blasts[b], dx = p.x - B.x, dy = p.y - B.y, dz = p.z - B.z, d = Math.hypot(dx, dy, dz) + 1e-3;
            if (Math.abs(d - B.r) < B.w) { const f = B.f * dt / d; p.vx += dx * f; p.vy += dy * f * 0.5; p.vz += dz * f; }
          }
          p.x += (p.vx + W[0] * p.wind) * dt; p.y += (p.vy + W[1] * p.wind) * dt; p.z += (p.vz + W[2] * p.wind) * dt;
          if (p.y < p.floor) {
            if (p.bounce < 0) { p.y = p.floor; p.t = p.life; }
            else {
              p.y = p.floor;
              if (p.vy < 0) { p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (p.vy < 0.3) { p.vy = 0; p.grav = 0; p.vx = p.vz = 0; p.spin = 0; } }
            }
          }
        }
      }
      p.rot += p.spin * dt;
      p.frame += p.fps * dt;
    }
    L.length = n;
    // callbacks may spawn, so they run once the list is settled
    for (let i = 0; i < ended.length; i++) { const p = ended[i], f = p.onEnd; p.onEnd = null; if (f) f(p); this.free.push(p); }
    ended.length = 0;
    this.blasts.length = 0;
  }

  draw(cam) {
    const e = cam.matrixWorldInverse.elements, L = this.live, N = this.now;
    const list = this._list || (this._list = []); list.length = 0;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.t < 0 || p.t >= p.life) continue; p.key = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; if (p.key < 2 + Math.max(p.s0, p.s1)) list.push(p); }
    for (let i = 0; i < N.length; i++) { const p = N[i]; p.key = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; list.push(p); }
    if (this.env.level > 0) list.sort(byKey);
    const A = this.buf.array; let o = 0;
    for (let i = 0; i < list.length; i++, o += STRIDE) {
      const p = list[i], k = p.t / p.life;
      let a = p.a;
      if (p.fin > 0 && k < p.fin) a *= k / p.fin;
      if (p.fout > 0 && k > 1 - p.fout) { const f = (1 - k) / p.fout; a *= f * f * (3 - 2 * f); }
      if (p.flick) a *= 1 - p.flick * (0.5 + 0.5 * Math.sin(this.time * 31 + p.seed * 97) * Math.sin(this.time * 17.3 + p.seed * 41));
      const g = p.grow ? 1 - (1 - k) ** 3 : k;
      A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.s0 + (p.s1 - p.s0) * g;
      A[o + 4] = p.r + (p.r1 - p.r) * k; A[o + 5] = p.g + (p.g1 - p.g) * k; A[o + 6] = p.b + (p.b1 - p.b) * k; A[o + 7] = a;
      if (p.mode === O.STRETCH) { A[o + 8] = p.vx; A[o + 9] = p.vy; A[o + 10] = p.vz; } else { A[o + 8] = p.ax; A[o + 9] = p.ay; A[o + 10] = p.az; }
      A[o + 11] = p.aspect;
      A[o + 12] = p.rot; A[o + 13] = p.shape; A[o + 14] = p.seed; A[o + 15] = k;
      A[o + 16] = p.mode; A[o + 17] = p.emit; A[o + 18] = p.erode + (p.erode1 - p.erode) * k; A[o + 19] = p.frame;
      const sh = p.shape;
      if (sh === S.SMOKE || sh === S.MIST || sh === S.FIREBALL || sh === S.ENERGY) {
        // `frame` 0..7 runs from dense to wispy; each puff plays part of one simulated sequence
        const h = (p.seed * 7.13) % 1, f = p.frame;
        const seq = p.seq >= 0 ? p.seq : sh === S.MIST ? 2 + (h > 0.5) : sh >= S.ENERGY ? 0 : f >= 6 ? 2 + (h > 0.5) : f >= 4 ? (h < 0.5 ? 2 : 1) : h < 0.6 ? 0 : 1;
        const span = 15 * p.play, start = ((p.seed * 13.7) % 1) * (15 - span);
        A[o + 19] = seq * 16 + Math.min(14.999, start + span * (p.grow ? 1 - (1 - k) ** 1.6 : k));
      }
    }
    N.length = 0;
    this.mesh.geometry.instanceCount = list.length;
    this.mesh.visible = list.length > 0;
    if (list.length) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, o); this.buf.needsUpdate = true; }
  }
  kill(tag) { for (const p of this.live) if (p.tag === tag) { p.onEnd = null; p.t = p.life; } }
  clear() { for (const p of this.live) { p.onEnd = null; this.free.push(p); } this.live.length = 0; this.now.length = 0; this.mesh.geometry.instanceCount = 0; this.time = 0; }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
const byKey = (a, b) => a.key - b.key;

// Chainable-free setters used by the recipes.
export function tint(p, c, k = 1, c1 = c, k1 = k) { p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k; p.r1 = c1[0] * k1; p.g1 = c1[1] * k1; p.b1 = c1[2] * k1; return p; }
export function vel(p, x, y, z) { p.vx = x; p.vy = y; p.vz = z; return p; }
