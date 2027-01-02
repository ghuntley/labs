// Fire, smoke, explosions, sparks, debris and weather. Flames, puffs and fireballs play
// flipbooks (tests/cryptonomicon/art/fx.py); smoke takes the light of the scene.
import * as THREE from './three.js';
import { U, quality, imageTex, track } from './materials.js';
import { loadImage } from './assets.js';
import { STAGE } from './cast/light.js';
import { rng, smooth, clamp } from '../../core/util.js';

export const PK = { glow: 0, smoke: 1, fire: 2, ring: 3, rain: 4, flake: 5, flame: 6, ball: 7, spark: 8, scorch: 9, flash: 10, jet: 11, tracer: 12, plume: 13, pit: 14, drop: 15 };
const FU = { tFx: { value: null }, uAmbL: { value: new THREE.Color(1, 1, 1) }, uSunL: { value: new THREE.Color(0, 0, 0) }, uSunV: { value: new THREE.Vector3(0, 1, 0) } };
let job;
export function loadFx() {
  return job ||= track(loadImage('fx.webp', quality().lite ? 512 : 0).then(img => { const t = imageTex(img, { srgb: false, repeat: false }); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; FU.tFx.value = t; }).catch(e => { job = null; throw e; }));
}

// aP: position, size. aC: colour, alpha. aX: rotation, kind, seed, age 0..1. aV: velocity, stretch.
const PVS = `attribute vec4 aP; attribute vec4 aC; attribute vec4 aX; attribute vec4 aV; varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying vec2 vRot;
void main(){ vUv = position.xy; vC = aC; vX = aX; float k = aX.y;
  float c = cos(aX.x), s = sin(aX.x); vRot = vec2(c, s); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  vec4 mv;
  if (k == 9.0 || k == 14.0 || aV.w < -0.5) { mv = viewMatrix * vec4(aP.xyz + vec3(q.x, 0.0, q.y) * aP.w, 1.0); }
  else {
    mv = viewMatrix * vec4(aP.xyz, 1.0); vC.a *= smoothstep(0.3, 1.2 + aP.w, -mv.z);
    if (k == 6.0) { // flames stand upright and turn about their own axis
      vec3 to = cameraPosition - aP.xyz; vec3 rt = normalize(vec3(to.z, 0.0, -to.x) + 1e-5);
      mv = viewMatrix * vec4(aP.xyz + rt * position.x * aP.w + vec3(0.0, (position.y + 0.85) * aP.w * 1.1, 0.0), 1.0);
    } else if (k == 11.0 || k == 12.0 || k == 13.0) { // a ribbon from aP along aV.xyz, aV.w long, turned to the camera
      vec3 ax = aV.xyz, mid = aP.xyz + ax * aV.w * 0.5, to = normalize(cameraPosition - mid), rt = normalize(cross(ax, to) + 1e-5);
      float w = k == 12.0 ? max(aP.w, length(cameraPosition - mid) * 0.0016) : aP.w;
      mv = viewMatrix * vec4(mid + ax * position.y * aV.w * 0.5 + rt * position.x * w, 1.0);
      if (k == 12.0) vC.a *= clamp(aP.w / w * 1.5, 0.35, 1.0);
    } else if (aV.w > 0.0) { // streaks along their motion
      vec2 d = (mat3(viewMatrix) * aV.xyz).xy; float l = length(d); vec2 ax = l > 1e-4 ? d / l : vec2(0.0, 1.0);
      mv.xy += vec2(-ax.y, ax.x) * position.x * aP.w + ax * position.y * (aP.w + l * aV.w);
    } else mv.xy += q * aP.w;
  }
  gl_Position = projectionMatrix * mv; }`;
const PFS = `uniform sampler2D uNoise, tFx; uniform vec3 uAmbL, uSunL, uSunV; varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying vec2 vRot;
vec3 cell(vec2 o, float n, float f){ f = clamp(f, 0.0, n - 1.0); vec2 c = vec2(mod(f, 8.0), floor(f / 8.0)); vec2 uv = clamp(vUv * vec2(0.5, -0.5) + 0.5, 0.01, 0.99); return texture2D(tFx, (o + (c + uv) * 128.0) / vec2(2048.0, 1024.0)).rgb; }
vec3 flip(vec2 o, float n, float f){ float i = floor(f); return mix(cell(o, n, i), cell(o, n, i + 1.0), f - i); }
vec3 loop(float f){ float i = mod(floor(f), 64.0); return mix(cell(vec2(0.0), 64.0, i), cell(vec2(0.0), 64.0, mod(i + 1.0, 64.0)), fract(f)); }
// black-body ramp: deep red through orange to a pale core
vec3 heat(float h){ return vec3(0.9, 0.1, 0.01) * smoothstep(0.0, 0.4, h) * 1.1 + vec3(1.0, 0.38, 0.05) * smoothstep(0.3, 0.8, h) * 1.6 + vec3(1.0, 0.75, 0.45) * smoothstep(0.75, 1.0, h) * 1.6; }
void main(){ float r = length(vUv), k = floor(vX.y + 0.5), seed = vX.z, age = vX.w; float a;
#ifdef FIRE
  if (k == 6.0) { vec3 t = loop(seed * 64.0 + age * 40.0); float h = t.r * vC.r; gl_FragColor = vec4(heat(h) * t.g * vC.a, t.g * vC.a * 0.7); return; }
  vec3 t = flip(vec2(1024.0, 512.0), 32.0, age * 31.0);
  vec3 soot = vec3(0.05, 0.045, 0.04) * (uAmbL + uSunL * 0.3) * (0.4 + t.b * 1.4);
  gl_FragColor = vec4((heat(t.r * vC.r) * 0.8 + soot) * t.g * vC.a, t.g * vC.a * 0.85); return;
#else
  if (k == 1.0 || k == 2.0 || k == 16.0) {
    vec3 t = flip(vec2(1024.0, 0.0), 32.0, mod(seed * 7.0, 12.0) + age * 18.0);
    if (k == 2.0) { float h = clamp(t.b * (1.0 - age) * 1.2 + (t.g - 0.5), 0.0, 1.0); gl_FragColor = vec4(heat(h) * t.b * vC.a * vC.rgb, 1.0); return; }
    vec2 n = t.rg * 2.0 - 1.0; n = vec2(n.x * vRot.x - n.y * vRot.y, n.x * vRot.y + n.y * vRot.x);
    // kind 16 is a denser, softer-lit cloud of dust
    float thick = k == 16.0 ? 1.0 : 0.0;
    vec3 N = normalize(vec3(n * (1.5 - thick * 0.8), 0.6));
    float l = clamp(dot(N, uSunV) * 0.6 + 0.4, 0.0, 1.0);
    float den = mix(t.b, sqrt(t.b) * (1.0 - smoothstep(0.6, 1.0, r)), thick);
    gl_FragColor = vec4(vC.rgb * (uAmbL * (0.8 + 0.3 * N.y) + uSunL * l), vC.a * den); return;
  }
  if (k == 13.0) { // a jet of thrown earth or spray, narrow at its root
    float t = clamp(vUv.y * 0.5 + 0.5, 0.0, 1.0), wdt = 0.25 + 0.75 * t;
    float qx = vUv.x / wdt, sd = fract(seed * 0.37);
    float n = textureLod(uNoise, vec2(qx * 0.12 + sd, t * 0.2 - age * 0.25 + sd), 0.0).g;
    float st = textureLod(uNoise, vec2(qx * 0.5 + sd, t * 0.08 - age * 0.12 + sd * 3.0), 0.0).g; // streaks fanning out
    float fine = textureLod(uNoise, vec2(qx * 0.15 + sd, t * 0.2 - age * 0.3), 0.0).b;
    float body = (1.0 - abs(qx)) * 1.5 + (n - 0.5) * 1.1 + (st - 0.5) * 1.1 + (fine - 0.5) * 0.5 - age * 1.0 - 0.1;
    a = smoothstep(0.0, 0.8, body) * (1.0 - smoothstep(0.35, 0.9, t + (st - 0.5) * 0.5 + (n - 0.5) * 0.3)) * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.8, 1.0, abs(vUv.x)));
    float l = 0.65 + 0.6 * n + 0.3 * (fine - 0.5) + 0.25 * clamp(qx, -1.0, 1.0) * sign(uSunV.x + 1e-3);
    gl_FragColor = vec4(vC.rgb * (uAmbL * 0.9 + uSunL * (0.25 + 0.55 * t)) * l, vC.a * a); return;
  }
  if (k == 14.0) { // a pit knocked into the ground
    float n = texture2D(uNoise, vUv * 0.5 + seed).g, an = atan(vUv.y, vUv.x), rays = 0.5 + 0.5 * sin(an * 7.0 + seed * 3.0 + n * 4.0);
    float core = smoothstep(0.42, 0.2, r + (n - 0.5) * 0.2), rim = smoothstep(0.95, 0.3, r + (n - 0.5) * 0.5 - rays * 0.15);
    gl_FragColor = vec4(mix(vC.rgb * (uAmbL + uSunL * 0.6), vC.rgb * 0.12, core), vC.a * max(core, rim * 0.55)); return;
  }
  if (k == 9.0) { float n = texture2D(uNoise, vUv * 0.4 + seed).r; a = smoothstep(1.0, 0.3, r + (n - 0.5) * 0.7); gl_FragColor = vec4(vC.rgb, vC.a * a); return; }
  if (r > 1.0 && k != 8.0 && k != 4.0 && k != 11.0 && k != 12.0 && k != 15.0) discard;
  if (k == 12.0) { float t = vUv.y * 0.5 + 0.5, x = 1.0 - abs(vUv.x); a = x * x * t * t * smoothstep(1.0, 0.93, t); gl_FragColor = vec4(mix(vC.rgb, vec3(dot(vC.rgb, vec3(0.4))), x * x * x * t * 0.6) * a * vC.a, 1.0); return; }
  if (k == 11.0) { // flame thrown forward from a muzzle
    float t = vUv.y * 0.5 + 0.5, n = texture2D(uNoise, vec2(vUv.x * 0.4 + seed, t * 0.6 + seed * 1.3)).g;
    float wdt = sin(3.1416 * pow(t, 0.6)) * 0.6 + 0.1, d = 1.0 - abs(vUv.x) / wdt + (n - 0.5) * 1.3 - t * 0.4;
    a = smoothstep(0.0, 0.8, d) * smoothstep(1.0, 0.6, t) * smoothstep(1.0, 0.7, abs(vUv.x));
    gl_FragColor = vec4(heat(clamp(d * 0.8 - t * 0.3 + 0.25, 0.0, 1.0)) * vC.rgb * a * vC.a, 1.0); return;
  }
  if (k == 3.0) a = smoothstep(0.12, 0.0, abs(r - 0.85));
  else if (k == 4.0) a = (1.0 - abs(vUv.x)) * (1.0 - vUv.y * vUv.y);
  else if (k == 8.0) a = pow(max(1.0 - r, 0.0), 1.5);
  else if (k == 5.0) a = step(abs(vUv.x) * 0.8 + abs(vUv.y), 0.75);
  else if (k == 15.0) a = (1.0 - abs(vUv.x)) * (1.0 - vUv.y * vUv.y);
  else if (k == 10.0) { float an = atan(vUv.y, vUv.x), n = texture2D(uNoise, vec2(an * 0.5 + seed, seed)).g; float pet = pow(abs(cos(an * 2.5 + seed)), 10.0) * (0.5 + n);
    a = pow(max(1.0 - r / (0.3 + 0.7 * pet), 0.0), 1.5) + pow(max(1.0 - r, 0.0), 5.0) * 0.6; }
  else a = pow(1.0 - r, 2.0);
  #ifdef ADD
  gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0);
  #else
  gl_FragColor = vec4(vC.rgb * (k == 5.0 || k == 4.0 || k == 15.0 ? uAmbL + uSunL * 0.5 : vec3(1.0)), vC.a * a);
  #endif
#endif
}`;

class Pool {
  constructor(max, mode) {
    this.max = max; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['aP', 'aC', 'aX', 'aV']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    this.g = g;
    const blend = mode === 'add' ? { blending: THREE.AdditiveBlending } : mode === 'fire' ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {};
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uNoise: U.uNoise, ...FU }, defines: mode === 'add' ? { ADD: 1 } : mode === 'fire' ? { FIRE: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...blend }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = { ground: 4, mix: 10, fire: 11, add: 12 }[mode]; this.mesh.userData.own = true;
  }
  flush(cam) {
    if (!this.list.length && !this.g.instanceCount) return;
    const P = this.g.attributes.aP.array, C = this.g.attributes.aC.array, X = this.g.attributes.aX.array, V = this.g.attributes.aV.array;
    if (this.sort && cam && this.list.length > 1) { for (const p of this.list) p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; this.list.sort((a, b) => b.d - a.d); }
    this.list.forEach((p, i) => {
      const t = p.t / p.life, o = i * 4, fade = Math.min(1, t / (p.fin || 0.05)) * (1 - smooth((t - (p.hold ?? 0.3)) / (1 - (p.hold ?? 0.3))));
      const g = p.ease ? 1 - (1 - t) * (1 - t) : t;
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s + (p.s1 - p.s) * g;
      C[o] = p.c[0]; C[o + 1] = p.c[1]; C[o + 2] = p.c[2]; C[o + 3] = p.a * fade;
      X[o] = p.rot; X[o + 1] = p.thick ? 16 : p.k; X[o + 2] = p.seed; X[o + 3] = t;
      if (p.ax) { V[o] = p.ax[0]; V[o + 1] = p.ax[1]; V[o + 2] = p.ax[2]; V[o + 3] = p.len + ((p.len1 ?? p.len) - p.len) * g; } else { V[o] = p.vx; V[o + 1] = p.vy; V[o + 2] = p.vz; V[o + 3] = p.flat ? -1 : p.streak || 0; }
    });
    this.g.instanceCount = this.list.length;
    for (const k of ['aP', 'aC', 'aX', 'aV']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.list.length * 4)); a.needsUpdate = true; }
  }
}

const _v = new THREE.Vector3();
export class Particles {
  constructor() {
    loadFx();
    const n = Math.round(1500 * quality().parts);
    this.add = new Pool(n, 'add'); this.mix = new Pool(n, 'mix'); this.fire = new Pool(Math.round(n / 3), 'fire'); this.marks = new Pool(quality().lite ? 32 : 120, 'ground');
    this.mix.sort = !quality().lite;
    this.root = new THREE.Group(); this.pools = [this.marks, this.mix, this.fire, this.add]; for (const p of this.pools) this.root.add(p.mesh);
    this.emitters = []; this.r = rng(99); this.flashes = []; this.ground = null; this.time = 0; this.flashK = 1;
  }
  spawn(o) {
    const pool = o.k === PK.flame || o.k === PK.ball ? this.fire : o.k === PK.scorch || o.k === PK.pit ? this.marks : o.add || o.k === PK.fire || o.k === PK.jet || o.k === PK.tracer || o.k === PK.spark || o.k === PK.flash || o.k === undefined ? this.add : this.mix;
    if (pool.list.length >= pool.max) { if (pool === this.marks) pool.list.shift(); else return; }
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, t: 0, s: 0.2, s1: o.s1 ?? o.s ?? 0.2, c: [1, 1, 1], a: 1, k: PK.glow, g: 0, drag: 0, rot: this.r() * 6.28, spin: 0, seed: this.r() * 10, ...o };
    if (p.k === PK.fire) { const m = Math.max(...p.c, 1e-3); p.c = [1, clamp(0.6 + p.c[1] / m, 0.6, 1.2), clamp(0.5 + p.c[2] / m * 3, 0.5, 1.2)].map(v => v * clamp(m / 2.6, 0.5, 1.2)); }
    if (p.k === PK.spark) p.streak ??= 0.025; if (p.k === PK.drop) p.streak ??= 0.02;
    pool.list.push(p); return p;
  }
  burst(x, y, z, n, o = {}) {
    n = Math.ceil(n * quality().parts); const r = this.r, sp = o.speed ?? 4;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, e = r.range(o.up ?? -0.2, 1.4), v = sp * r.range(0.4, 1);
      this.spawn({ ...o, x, y, z, vx: Math.cos(a) * Math.cos(e) * v + (o.vx || 0), vy: Math.sin(e) * v + (o.vy || 0), vz: Math.sin(a) * Math.cos(e) * v + (o.vz || 0), life: (o.life || 0.6) * r.range(0.6, 1.2), s: (o.s || 0.08) * r.range(0.6, 1.3), s1: (o.s1 ?? 0.01) * r.range(0.7, 1.3) });
    }
  }
  // a brief light thrown on the surroundings
  flash(x, y, z, power = 60, life = 0.4, color = 0xff8a40, range = 18) {
    power *= this.flashK; if (power <= 0) return;
    if (this.flashes.length > 3) this.flashes.shift();
    this.flashes.push({ x, y, z, color, power, peak: power, range, pri: 1e5, t: 0, life, quiet: true });
  }
  // o.dust, o.clod: colours of what is thrown up. o.fire scales the fireball. o.bare leaves debris to the caller.
  explode(x, y, z, k = 1, o = {}) {
    const r = this.r, b = quality().lite ? 0.4 : 1, fl = this.ground ? this.ground(x, z) : null;
    const fire = o.fire ?? 1, dust = o.dust || [0.42, 0.36, 0.3];
    this.flash(x, y + 1.5, z, 90 * k * Math.max(fire, 0.4), 0.7, 0xff8a40, 22 * Math.max(k, 0.7));
    this.spawn({ x, y: y + 1, z, s: 2.5 * k, s1: 5 * k, life: 0.18, c: [3 * b, 1.4 * b, 0.4 * b], hold: 0 });
    for (let i = 0; i < Math.ceil(5 * fire); i++) {
      const a = r() * 6.28, d = i ? r.range(0.5, 1.3) * k : 0;
      this.spawn({ k: PK.ball, x: x + Math.cos(a) * d, y: y + (0.9 + (i ? r() * 1.2 : 0.4)) * k, z: z + Math.sin(a) * d, vx: Math.cos(a) * 2.5 * k, vy: r.range(1.5, 3.5) * k, vz: Math.sin(a) * 2.5 * k, drag: 2.5, s: 1.6 * k, s1: (i ? 2.6 : 3.4) * k, ease: true, life: r.range(0.9, 1.4), c: [b, 1, 1], hold: 0.7, fin: 0.02, spin: r.range(-0.6, 0.6) });
    }
    const soot = o.soot || [0.07, 0.062, 0.056];
    this.burst(x, y + 1.4 * k, z, 16, { k: PK.smoke, speed: 3 * k, up: 0.4, vy: 2.6 * k, vx: 0.5, s: 1.3 * k, s1: 4.2 * k, ease: true, life: 4.5, c: soot, a: 0.95, drag: 1.1, fin: 0.12, hold: 0.4, spin: 0.3 });
    // dust rolling out along the ground
    for (let i = 0, n = Math.ceil(12 * quality().parts); i < n; i++) { const a = i / n * 6.28 + r(); this.spawn({ k: PK.smoke, x: x + Math.cos(a) * 0.5, y: y + 0.4, z: z + Math.sin(a) * 0.5, vx: Math.cos(a) * 9 * k, vy: 0.6, vz: Math.sin(a) * 9 * k, s: 0.6 * k, s1: 2.2 * k, ease: true, life: r.range(1.6, 2.8), c: dust, a: 0.6, drag: 3.2, spin: 0.5 }); }
    this.burst(x, y + 0.5, z, 30 * Math.max(fire, 0.3), { k: PK.spark, speed: 15 * k, up: 0.25, s: 0.035, s1: 0.02, life: 1.1, c: [10, 4.5, 1.2], g: 12, drag: 0.8, floor: fl });
    if (!o.bare) this.burst(x, y + 0.5, z, 16, { k: PK.flake, speed: 11 * k, up: 0.6, s: 0.09, s1: 0.08, life: 2.2, c: [0.12, 0.1, 0.08], g: 14, spin: 9, hold: 0.8, floor: fl });
    // clods trailing smoke
    for (let i = 0; i < 4 * quality().parts; i++) { const a = r() * 6.28; this.spawn({ k: PK.flake, x, y: y + 0.5, z, vx: Math.cos(a) * 5 * k, vy: r.range(7, 11) * k, vz: Math.sin(a) * 5 * k, s: 0.1, life: 1.3, c: o.clod || [0.1, 0.08, 0.06], g: 13, trail: 0.5 * k, trailC: o.dust, floor: fl }); }
    if (fl !== null && Math.abs(fl - y) < 1) this.spawn({ k: PK.scorch, x, y: fl + 0.04, z, s: 2.6 * k, life: 60, c: [0.01, 0.008, 0.006], a: 0.7, fin: 0.005, hold: 0.8 });
  }
  // a charge going off under water: a flash, a swelling shock and a boil of bubbles
  depthCharge(x, y, z, k = 1) {
    this.spawn({ x, y, z, s: 2 * k, s1: 5 * k, life: 0.25, c: [2.5, 2.2, 1.6], hold: 0 });
    this.spawn({ x, y, z, s: 1 * k, s1: 8 * k, life: 0.6, c: [0.25, 0.4, 0.45], hold: 0 });
    this.burst(x, y, z, 12, { k: PK.smoke, speed: 7 * k, up: -1.2, vy: 1, s: 1.2 * k, s1: 3.5 * k, life: 2.2, c: [0.55, 0.75, 0.8], a: 0.5, drag: 3, spin: 0.5 });
    this.burst(x, y, z, 40, { k: PK.ring, add: true, speed: 8 * k, up: -1, vy: 2, s: 0.12, s1: 0.25, life: 2, c: [0.7, 1, 1.1], drag: 2, g: -3 });
  }
  // Burning gas leaving a barrel along (dx, dy, dz).
  muzzle(x, y, z, dx = 0, dy = 0, dz = 0, k = 1) {
    const r = this.r, b = (quality().lite ? 0.5 : 1) * (0.4 + 0.6 * this.flashK), life = 0.055;
    this.spawn({ k: PK.flash, x, y, z, s: 0.2 * k * r.range(0.8, 1.2), s1: 0.16 * k, life, c: [6 * b, 3 * b, 0.9 * b], hold: 0.4, fin: 0.01 });
    this.spawn({ x, y, z, s: 0.7 * k, s1: 0.9 * k, life: 0.07, c: [0.7 * b, 0.3 * b, 0.08 * b], hold: 0, fin: 0.01 });
    if (dx || dy || dz) {
      this.spawn({ k: PK.jet, x, y, z, ax: [dx, dy, dz], len: r.range(0.5, 0.8) * k, s: 0.15 * k, life, c: [1.8 * b, 1.4 * b, 1.0 * b], hold: 0.4, fin: 0.01 });
      // side petals
      const sx = -dz, sz = dx;
      for (const s of [-1, 1]) { const u = r.range(0.2, 0.8), ax = [dx * 0.8 + sx * s * 0.6, dy + u * 0.6, dz * 0.8 + sz * s * 0.6], l = Math.hypot(...ax); this.spawn({ k: PK.jet, x, y, z, ax: ax.map(v => v / l), len: r.range(0.15, 0.3) * k, s: 0.06 * k, life, c: [1.3 * b, 1.0 * b, 0.7 * b], hold: 0.3, fin: 0.01 }); }
      if (r() < 0.5) this.spawn({ k: PK.spark, x, y, z, vx: dx * 14 + r.range(-2, 2), vy: dy * 14 + r.range(-1, 2), vz: dz * 14 + r.range(-2, 2), s: 0.012, s1: 0.006, life: 0.12, c: [8, 4, 1.2] });
    }
    for (let i = 0; i < 2; i++) this.spawn({ k: PK.smoke, x: x + dx * 0.2, y: y + dy * 0.2, z: z + dz * 0.2, vx: dx * (2.5 - i) + 0.2, vy: dy * 2 + 0.35, vz: dz * (2.5 - i), drag: 3, s: 0.08 * k, s1: 0.55 * k, ease: true, life: r.range(0.9, 1.5), c: [0.62, 0.62, 0.64], a: 0.16, spin: 0.6 });
    if (this.r() < 0.6 || k > 1) this.flash(x + dx * 0.3, y + 0.1, z + dz * 0.3, 16 * k, 0.07, 0xffb060, 9);
  }
  // A burning round crossing from a to b.
  tracer(x0, y0, z0, x1, y1, z1, c = [8, 4.5, 1.6], speed = 260) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz); if (L < 0.5) return 0;
    const ax = [dx / L, dy / L, dz / L], len = Math.min(L * 0.8, 7), life = Math.max(0.05, (L - len * 0.5) / speed), v = (L - len) / life;
    this.spawn({ k: PK.tracer, x: x0, y: y0, z: z0, vx: ax[0] * v, vy: ax[1] * v, vz: ax[2] * v, ax, len, s: 0.022, life, c, hold: 0.8, fin: 0.01 });
    return L / speed;
  }
  // continuous emitters: fire, smoke, steam, embers
  emit(type, x, y, z, k = 1) { this.emitters.push({ type, x, y, z, k, acc: this.r() }); }
  weather(type, k = 1) { this.wx = type ? { type, k, acc: 0 } : null; }
  clear() { for (const p of this.pools) p.list = []; this.emitters = []; this.wx = null; this.flashes = []; }
  update(dt, cam, view) {
    const r = this.r, q = quality().parts, lite = quality().lite; this.time += dt;
    if (STAGE.on) {
      // smoke is lit by the sky and the sun; indoors by the room
      const A = STAGE.amb, S = STAGE.sunC, base = STAGE.indoor ? 0.25 : 0.05;
      FU.uAmbL.value.setRGB(A.r * 1.6 + base, A.g * 1.6 + base, A.b * 1.6 + base);
      FU.uSunL.value.copy(S).multiplyScalar(STAGE.indoor ? 0.15 : 0.32);
      _v.copy(STAGE.sun); if (view) _v.transformDirection(view.matrixWorldInverse); FU.uSunV.value.copy(_v);
    }
    for (const f of this.flashes) { f.t += dt; f.power = f.peak * Math.max(0, 1 - f.t / f.life) ** 2; }
    if (this.flashes.length) this.flashes = this.flashes.filter(f => f.t < f.life);
    for (const e of this.emitters) {
      if (Math.abs(e.x - cam.x) + Math.abs(e.z - cam.z) > (e.far || 160) * Math.max(1, e.k / 2)) continue;
      const rate = { fire: 5, hearth: 5, smoke: 3, steam: 4, embers: 6, column: 2.5, spray: 8 }[e.type] * (e.type === 'fire' || e.type === 'hearth' ? Math.max(q, 0.6) : q);
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const k = e.k, j = () => r.range(-0.4, 0.4) * k;
        if (e.type === 'fire') {
          this.spawn({ k: PK.flame, x: e.x + j() * 1.8, y: e.y - 0.1 * k, z: e.z + j() * 1.8, vy: 0.15 * k, s: r.range(0.9, 1.3) * k, s1: 1.0 * k, life: r.range(1.1, 1.7), c: [lite ? 0.55 : 1.1, 1, 1], a: 0.9, fin: 0.25, hold: 0.6 });
          if (r() < 0.4) this.spawn({ x: e.x, y: e.y + 0.6 * k, z: e.z, s: 2.4 * k, life: 0.8, c: [0.35, 0.13, 0.03], fin: 0.4 });
          if (r() < 0.7) this.spawn({ k: PK.spark, x: e.x + j(), y: e.y + 0.8 * k, z: e.z + j(), vy: r.range(2, 4) * Math.sqrt(k), vx: r.range(-0.6, 0.8), vz: r.range(-0.5, 0.5), s: 0.018 * Math.sqrt(k), s1: 0.01, life: r.range(0.8, 1.8), c: [9, 3.2, 0.6], streak: 0.02 });
          if (k >= 1.5 && r() < 0.35) this.spawn({ k: PK.smoke, x: e.x + j(), y: e.y + 1.8 * k, z: e.z + j(), vy: 1.6 * k, vx: 0.4 * k, s: 0.7 * k, s1: 2.6 * k, life: 4, c: [0.08, 0.07, 0.065], a: 0.5, fin: 0.2, spin: 0.2 });
        }
        else if (e.type === 'hearth') { this.spawn({ k: PK.flame, x: e.x + j() * 1.2, y: e.y, z: e.z + j() * 1.2, s: r.range(0.8, 1.1) * k, s1: 0.9 * k, life: r.range(1, 1.5), c: [lite ? 0.5 : 0.85, 1, 1], a: 0.7, fin: 0.25, hold: 0.6 }); if (r() < 0.3) this.spawn({ k: PK.spark, x: e.x + j(), y: e.y + k, z: e.z + j(), vy: 0.8, s: 0.008, s1: 0.005, life: 0.6, c: [8, 3, 0.6] }); }
        else if (e.type === 'smoke' || e.type === 'column') this.spawn({ k: PK.smoke, x: e.x + j(), y: e.y, z: e.z + j(), vy: 2.2 * k, vx: 0.8 * k, s: 1 * k, s1: 5 * k, life: 6, c: e.type === 'column' ? [0.07, 0.065, 0.06] : [0.3, 0.29, 0.28], a: 0.6, fin: 0.15, spin: 0.2 });
        else if (e.type === 'steam' || e.type === 'spray') this.spawn({ k: PK.smoke, x: e.x + j() * 3, y: e.y, z: e.z + j() * 3, vy: 1.2 * k, vx: r.range(-0.5, 0.5), s: 1.2 * k, s1: 4 * k, life: 4, c: [0.85, 0.87, 0.9], a: e.type === 'steam' ? 0.16 : 0.25, fin: 0.25, spin: 0.1 });
        else if (e.type === 'embers') this.spawn({ x: e.x + j() * 2, y: e.y, z: e.z + j() * 2, vy: r.range(1, 3), vx: r.range(-0.5, 1), s: 0.03, s1: 0.01, life: 2.5, c: [8, 3, 0.6] });
      }
    }
    if (this.wx) {
      const { type, k } = this.wx, R = 18;
      this.wx.acc += dt * ({ rain: 500, snow: 160, dust: 20, ash: 60, notes: 25, motes: 12, bubbles: 20, leaves: 6 }[type] || 0) * k * q;
      while (this.wx.acc > 1) {
        this.wx.acc--; const x = cam.x + r.range(-R, R), z = cam.z + r.range(-R, R), y = cam.y + r.range(-2, 8);
        if (type === 'rain') {
          this.spawn({ k: PK.rain, x, y: cam.y + 10, z, vy: -22, vx: 1.5, s: 0.008, streak: 0.018, life: 0.7, c: [0.9, 0.95, 1], a: 0.4, hold: 0.9 });
          if (this.ground && r() < 0.15) { const sx = cam.x + r.range(-9, 9), sz = cam.z + r.range(-9, 9); this.spawn({ k: PK.ring, flat: true, add: true, x: sx, y: this.ground(sx, sz) + 0.03, z: sz, s: 0.03, s1: 0.18, life: 0.35, c: [0.25, 0.27, 0.3], hold: 0 }); }
        }
        else if (type === 'snow') this.spawn({ k: PK.glow, add: false, x, y: cam.y + 8, z, vy: -1.6, vx: r.range(0, 1.2), s: 0.05, life: 7, c: [1, 1, 1], a: 0.9, hold: 0.9 });
        else if (type === 'ash') { const hot = r() < 0.3; this.spawn({ k: PK.glow, add: hot, x, y, z, vy: -0.6, vx: 0.8, s: 0.035, life: 5, c: hot ? [3, 1.2, 0.3] : [0.12, 0.11, 0.1], a: 0.8, fin: 0.2 }); }
        else if (type === 'notes') this.spawn({ k: PK.flake, x, y: cam.y + 6, z, vy: -1.5, vx: r.range(-1, 2), vz: r.range(-1, 1), s: 0.09, life: 6, spin: r.range(-5, 5), c: [0.75, 0.72, 0.6], hold: 0.9 });
        else if (type === 'leaves') this.spawn({ k: PK.flake, x, y: cam.y + 6, z, vy: -1, vx: 0.8, s: 0.07, life: 8, spin: 2, c: [0.5, 0.22, 0.05], hold: 0.9 });
        else if (type === 'bubbles') this.spawn({ k: PK.ring, add: true, x: cam.x + r.range(-8, 8), y: cam.y - 5, z: cam.z + r.range(-8, 8), vy: 2, s: 0.05, s1: 0.1, life: 5, c: [0.4, 0.6, 0.7] });
        else this.spawn({ x: cam.x + r.range(-10, 10), y: cam.y + r.range(-1.5, 3), z: cam.z + r.range(-10, 10), vx: r.range(-0.1, 0.1), vy: r.range(-0.05, 0.1), s: 0.02, life: 6, c: [1.5, 1.3, 1], a: 0.6, fin: 0.4 });
      }
    }
    for (const pool of this.pools) {
      const L = pool.list; let n = 0;
      for (let i = 0; i < L.length; i++) {
        const p = L[i]; p.t += dt; if (p.t >= p.life) continue;
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
        if (p.floor != null && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.spin *= 0.3; p.trail = 0; if (p.k === PK.spark) p.t += dt * 3; }
        if (p.trail && (p.acc = (p.acc || 0) + dt) > 0.05) { p.acc = 0; this.spawn({ k: PK.smoke, x: p.x, y: p.y, z: p.z, s: 0.15 * p.trail, s1: 0.7 * p.trail, life: 0.9, c: p.trailC || [0.25, 0.22, 0.2], a: 0.4 }); }
        L[n++] = p;
      }
      L.length = n; pool.flush(cam);
    }
  }
  warm(sec, cam) { for (let t = 0; t < sec; t += 0.25) this.update(0.25, cam); }
}
