// Pooled particles, flames, glows, beams, ground decals.
import * as THREE from './three.js';
import { TEX, U } from './mats.js';
import { loadTex } from './assets.js';
import { rng } from '../util.js';
import { NOREFL } from './renderer.js';

// How fire, smoke, dust and sparks move and burn.
export const FXT = {
  flameHeightK: 1.7, flameWidthK: 0.85, flameGain: 1.25, flameLicksPerS: 5, flameHoldS: 0.25,
  embersPerS: 7, emberLifeS: 1.8, smokePerS: 3.2, smokeLifeS: 4.5, smokeAlpha: 0.5, smokeWindMps: 0.5,
  turbulenceMps2: 0.6, sparkLifeS: 0.7, sparkStretchS: 0.03, dustDragPerS: 2.2, nearFadeM: 0.6,
};

// Our own smoke and flame maps arrive after start-up; until then the shared ones stand in.
const FXTEX = { tPuff: { value: null }, tFlame: { value: null }, uOwn: { value: 0 }, uLit: { value: new THREE.Vector3(1, 1, 1) }, uAmb: { value: new THREE.Vector3(0.5, 0.5, 0.5) } };
let loading = null;
function loadFx() {
  loading ||= Promise.all([loadTex('trisolaris/smoke.webp', { srgb: false, repeat: false, max: 512 }), loadTex('trisolaris/flame.webp', { srgb: false, max: 256 })])
    .then(([s, f]) => { FXTEX.tPuff.value = s; FXTEX.tFlame.value = f; FXTEX.uOwn.value = 1; }).catch(() => { loading = null; });
  return loading;
}

// kinds: 0 glow, 1 smoke, 2 ring, 3 chip, 4 flame lick, 5 spark, 6 fireball, 7 dust
const VERT = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDat; attribute vec3 iVel; attribute vec2 iAux;
uniform vec3 uSunDir;
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed; varying vec2 vAux; varying vec3 vL; varying vec2 vUp; varying float vNear;
void main(){
  vUv = position.xy; vCol = iCol; vKind = iDat.z; vSeed = iDat.w; vAux = iAux;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  float c = cos(iDat.y), s = sin(iDat.y); vec2 q = position.xy;
  mat2 R = mat2(c, s, -s, c);
  vec3 L = mat3(viewMatrix) * uSunDir; vL = vec3(L.xy * R, L.z);
  vec2 up = (mat3(viewMatrix) * vec3(0., 1., 0.)).xy; vUp = up * R;
  vNear = smoothstep(.15, ${FXT.nearFadeM.toFixed(2)} + iDat.x * .8, -mv.z);
  if (dot(iVel, iVel) > 1e-6) {
    vec3 vv = mat3(viewMatrix) * iVel; vec2 d = vv.xy; float l = length(d);
    d = l > 1e-4 ? d / l : vec2(0., 1.); vec2 n = vec2(-d.y, d.x);
    mv.xy += n * q.x * iDat.x + d * q.y * (iDat.x + l);
  } else mv.xy += R * q * iDat.x;
  gl_Position = projectionMatrix * mv;
}`;
const RAMP = `
// black body: soot red, orange, yellow, white
vec3 heat(float t){ t = clamp(t, 0., 1.2);
  vec3 c = mix(vec3(.2, .015, .0), vec3(.9, .16, .01), smoothstep(0., .4, t));
  c = mix(c, vec3(1., .42, .06), smoothstep(.35, .75, t));
  return mix(c, vec3(1., .78, .42), smoothstep(.75, 1.15, t)); }
// flames of another colour keep the same run from dim to white hot
vec3 burn(float t, vec3 k){ float g = max(k.r, max(k.g, k.b)); if (k.b <= k.r) return heat(t) * k;
  vec3 h = k / g; return mix(mix(h * .3, h, smoothstep(0., .5, t)), vec3(.85, .92, 1.), smoothstep(.7, 1.15, t)) * g; }`;
const FRAG = `
uniform sampler2D tSmoke, tPuff, tFlame; uniform float uAdd, uOwn, uTime; uniform vec3 uLit, uAmb;
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed; varying vec2 vAux; varying vec3 vL; varying vec2 vUp; varying float vNear;
${RAMP}
vec3 puff(vec2 uv){ vec2 cell = vec2(mod(floor(vSeed * 4.), 2.), floor(vSeed * 2.)); vec2 t = (clamp(uv * .5 + .5, .01, .99) + cell) * .5;
  if (uOwn > .5) { vec3 p = texture2D(tPuff, t).rgb; return vec3(p.r, p.gb * 2. - 1.); }
  vec3 p = texture2D(tSmoke, t).rgb; return vec3(p.r, uv * .7); }
void main(){
  float r = length(vUv); vec4 o; float age = vAux.x;
  if (vKind < .5) { float a = max(0., 1. - r); a = a * a * (1. + 2. * a * a); o = vec4(vCol.rgb * a * vCol.a, a * vCol.a); }
  else if (vKind < 1.5 || vKind > 6.5) {
    vec3 t = puff(vUv);
    // smoke thins from its edges inward as it ages
    float er = age * (vKind > 6.5 ? .75 : .6);
    float d = clamp((t.r - er) / (1. - er * .8), 0., 1.);
    float a = d * vCol.a * vNear;
    if (uAdd > .5) o = vec4(vCol.rgb * a * (.4 + t.r), a);
    else {
      vec3 n = normalize(vec3(t.gb, .75));
      float key = clamp(dot(n, normalize(vL + vec3(0., 0., .25))) * .6 + .45, 0., 1.);
      float sky = .75 + .35 * dot(t.gb, vUp);
      // light wraps through the thin rim when the sun stands behind
      float thru = pow(max(-vL.z, 0.), 3.) * (1. - t.r) * 1.2;
      vec3 c = vCol.rgb * (uAmb * sky * 1.1 + uLit * (key * key * 1.1 + thru));
      c += vec3(1., .38, .1) * vAux.y * (.4 + .8 * clamp(-dot(t.gb, vUp) + .3, 0., 1.));
      o = vec4(c, a);
    }
  } else if (vKind < 2.5) { float a = smoothstep(.12, 0., abs(r - .85)); o = vec4(vCol.rgb * a * vCol.a, a * vCol.a); }
  else if (vKind < 3.5) { vec2 b = abs(vUv); float a = step(max(b.x, b.y), .8); o = uAdd > .5 ? vec4(vCol.rgb * a * vCol.a, a) : vec4(vCol.rgb * (uAmb + uLit * .5), a * vCol.a); }
  else if (vKind < 4.5) { // a torn tongue of flame
    vec2 q = vUv * vec2(.35, .22) + vec2(vSeed * 7., -uTime * .9 + vSeed);
    float n = texture2D(tFlame, q).r;
    vec2 w = vec2(vUv.x * (1.3 + vUv.y * .6), vUv.y * .9);
    float f = clamp((1. - length(w)) * 1.6 + (n - .5) * 1.4 - age * .9, 0., 1.) * smoothstep(1., .7, r);
    float T = f * (1. - age * .7);
    o = vec4(burn(T, vCol.rgb) * f * f * vCol.a, f);
  } else if (vKind < 5.5) { // spark: a hot head and a cooling tail
    float across = max(0., 1. - abs(vUv.x)), along = vUv.y * .5 + .5;
    float a = across * across * (.25 + .75 * along) * smoothstep(1., .85, along);
    float T = (1. - age) * (.55 + .45 * along);
    vec3 c = mix(vCol.rgb, heat(.3 + T * .9) * max(vCol.r, max(vCol.g, vCol.b)), vAux.y);
    o = vec4(c * a * vCol.a, a);
  } else { // fireball cooling into soot
    vec3 t = puff(vUv);
    float n = texture2D(tFlame, vUv * .4 + vSeed * 5. + vec2(0., -uTime * .3)).g;
    float T = clamp(t.r * 1.3 + (n - .5) * 1.5 - age * 1.5, 0., 1.2);
    float a = smoothstep(0., .5, t.r - age * .4) * vCol.a;
    o = vec4(heat(T) * T * T * vCol.rgb * a, a * .85);
  }
  if (o.a < .003) discard;
  gl_FragColor = uAdd > 1.5 ? o : uAdd > .5 ? vec4(o.rgb, 1.) : o;
}`;

// A standing body of flame, turned to face the eye about its own axis.
const FLAME_V = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDat;
varying vec2 vUv; varying vec4 vCol; varying vec4 vDat;
void main(){
  vUv = position.xy * .5 + .5; vCol = iCol; vDat = iDat;
  vec3 toC = cameraPosition - iPos; vec3 rt = normalize(vec3(toC.z, 0., -toC.x) + 1e-5);
  // seen from above the card leans back so that it never vanishes
  vec3 vd = normalize(toC); vec3 up = normalize(mix(vec3(0., 1., 0.), cross(vd, rt), smoothstep(.5, .95, abs(vd.y))));
  vec3 w = iPos + rt * position.x * iDat.x + up * vUv.y * iDat.y;
  w += vd * iDat.x * .25;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;
const FLAME_F = `
uniform sampler2D tFlame; uniform float uTime; varying vec2 vUv; varying vec4 vCol; varying vec4 vDat;
${RAMP}
void main(){
  float x = vUv.x * 2. - 1., y = vUv.y, sd = vDat.z, T = uTime * vDat.w + sd * 31.;
  float sway = texture2D(tFlame, vec2(sd, T * .23)).b - .5;
  x -= sway * y * y * 1.6;
  vec2 q = vec2(x * .4 + sd * 3.1, y * .5 - T * .7);
  float n1 = texture2D(tFlame, q).r, n2 = texture2D(tFlame, q * vec2(1.7, 1.3) + vec2(.37, -T * .45)).g;
  float n = (n1 - .5) * 1.7 + (n2 - .5) * .6;
  // body: wide at the coals, drawn to a point
  float width = mix(.7, .1, pow(y, .9)) * (.55 + .45 * smoothstep(0., .2, y));
  float body = 1. - abs(x) / max(width, .02);
  float f = body * 1.05 - y * .8 + n * (.35 + y * 1.7) + .3;
  f *= smoothstep(0., .1, y + n * .05) * smoothstep(1., .75, y) * smoothstep(1., .8, abs(vUv.x * 2. - 1.));
  float a = smoothstep(.1, .5, f);
  float temp = clamp(f * .68 - y * .3 + .08, 0., 1.1);
  vec3 c = burn(temp, vCol.rgb) * (.3 + temp * temp * temp * 2.2);
  // the cooler fringe veils what lies behind, which keeps the core bright against daylight
  gl_FragColor = vec4(c * a * vCol.a, a * mix(.75, .35, temp));
}`;

const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

class Pool {
  // mode 0 alpha, 1 additive, 2 premultiplied fire, 3 standing flames
  constructor(max, mode) {
    this.max = max; this.n = 0; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = A('iPos', 3); this.C = A('iCol', 4); this.D = A('iDat', 4); this.V = A('iVel', 3); this.X = A('iAux', 2);
    const uniforms = { tSmoke: { value: TEX.smoke }, uAdd: { value: mode }, uTime: U.uTime, uSunDir: U.uSunDir, ...FXTEX };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: mode === 3 ? FLAME_V : VERT, fragmentShader: mode === 3 ? FLAME_F : FRAG, uniforms,
      ...(mode >= 2 ? PREMUL : { transparent: true, depthWrite: false, blending: mode ? THREE.AdditiveBlending : THREE.NormalBlending }) }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = [5, 6, 5.6, 5.5][mode]; g.instanceCount = 0;
    for (let i = 0; i < max; i++) this.list.push({});
  }
  spawn() { return this.n < this.max ? this.list[this.n++] : null; }
  put(i, x, y, z, r, g, b, a, size, rot, kind, seed, vx = 0, vy = 0, vz = 0, age = 0, aux = 0) {
    const P = this.P.array, C = this.C.array, D = this.D.array, V = this.V.array, X = this.X.array;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a;
    D[i * 4] = size; D[i * 4 + 1] = rot; D[i * 4 + 2] = kind; D[i * 4 + 3] = seed; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz; X[i * 2] = age; X[i * 2 + 1] = aux;
  }
  flush(n) { this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (!n) return; for (const a of [this.P, this.C, this.D, this.V, this.X]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}

const _c = new THREE.Color(), _t = new THREE.Color(), _w = new THREE.Color(0.6, 0.58, 0.55);
export class Fx {
  constructor(scene, k = 1) {
    this.k = k; this.R = rng(99); this.scene = scene;
    if (!FXTEX.tPuff.value) { FXTEX.tPuff.value = TEX.smoke; FXTEX.tFlame.value = TEX.noise || U.tNoise.value; }
    loadFx();
    const K = Math.max(0.4, k);
    this.add = new Pool(Math.round(2500 * K), 1); this.alpha = new Pool(Math.round(1200 * K), 0); this.burn = new Pool(Math.round(500 * K), 2); this.flames = new Pool(96, 3);
    this.group = new THREE.Group(); this.group.add(this.add.mesh, this.alpha.mesh, this.burn.mesh, this.flames.mesh); scene.add(this.group);
    this.imm = []; this.lights = []; this.decals = []; this.beams = []; this.trails = []; this.smokeTint = new THREE.Color(0.5, 0.5, 0.5);
    this.hearths = new Map(); this.wind = { x: FXT.smokeWindMps, z: FXT.smokeWindMps * 0.4 };
    this.time = 0;
  }
  clear() { this.add.n = this.alpha.n = this.burn.n = 0; this.hearths.clear(); this.flames.flush(0); this.lights.length = 0; for (const d of this.decals) d.visible = false; for (const b of this.beams) b.visible = false; for (const t of this.trails) t.reset(); this.R = rng(99); }
  n(c) { return Math.max(1, Math.round(c * this.k)); }
  // How many of a steady stream fall in this step.
  many(rate, dt) { const v = rate * this.k * dt; return Math.floor(v) + (this.R() < v % 1 ? 1 : 0); }

  // o: {x,y,z,vx,vy,vz,life,size,grow,col,a,drag,grav,kind,add,stretch,turb,aux,cool}
  emit(o) {
    const kind = o.kind || 0, pool = kind === 4 || kind === 6 ? this.burn : o.add === false ? this.alpha : this.add, p = pool.spawn(); if (!p) return;
    const c = o.col?.isColor ? o.col : _c.set(o.col ?? 0xffffff), g = o.gain ?? 1;
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.t = 0; p.life = o.life || 1; p.s0 = o.size || 0.2; p.s1 = (o.size || 0.2) * (o.grow ?? 1);
    p.r = c.r * g; p.g = c.g * g; p.b = c.b * g; p.a = o.a ?? 1; p.drag = o.drag || 0; p.grav = o.grav || 0;
    p.kind = kind; p.rot = kind === 4 ? 0 : this.R() * 6.28; p.spin = o.spin ?? (kind === 4 ? 0 : (this.R() - 0.5) * (kind === 1 ? 0.5 : 1)); p.seed = this.R() * 0.999; p.st = o.stretch || 0; p.floor = o.floor; p.fade = o.fadeIn || 0;
    const soft = kind === 1 || kind === 7;
    p.turb = o.turb ?? (soft ? FXT.turbulenceMps2 * Math.min(3, 0.4 + p.s0) : 0); p.aux = o.aux || 0; p.cool = o.cool || 0; p.wind = o.wind || 0;
    return p;
  }
  // One-frame sprite.
  sprite(x, y, z, size, col, gain = 1, kind = 0, a = 1) { if (this.imm.length < 600) this.imm.push(x, y, z, size, col, gain, kind, a); }

  sparks(x, y, z, n = 14, col = 0xffb060, sp = 8, dir) {
    const R = this.R; _c.set(col); const warm = _c.r > _c.b * 1.5 ? 1 : 0;
    for (let i = 0; i < this.n(n * 1.3); i++) {
      const s = sp * R.range(0.3, 1.3), slow = R() < 0.3;
      this.emit({ kind: 5, aux: warm, x, y, z, vx: (R() - 0.5) * 2 * s + (dir?.x || 0) * s, vy: R() * s + (dir?.y || 0) * s, vz: (R() - 0.5) * 2 * s + (dir?.z || 0) * s,
        life: FXT.sparkLifeS * R.range(0.35, slow ? 1.8 : 1), size: R.range(0.012, 0.024), grow: 0.5, col, gain: 7, grav: 12, drag: slow ? 2.5 : 1.2, stretch: FXT.sparkStretchS, floor: y > -0.5 ? 0 : undefined });
    }
    this.emit({ x, y, z, life: 0.1, size: 0.5, grow: 0.4, col, gain: 4 });
    this.emit({ x, y, z, life: 0.06, size: 0.18, grow: 0.6, col: 0xffffff, gain: 6 });
    if (n >= 10) this.emit({ add: false, kind: 1, x, y, z, vy: 0.6, life: 0.9, size: 0.25, grow: 3, col: 0x777777, a: 0.18, fadeIn: 0.15 });
  }
  // Dust or smoke thrown out from a point: a fast low skirt and a slower rising body.
  puff(x, y, z, n = 6, { col, size = 0.6, sp = 1.5, life = 1.2, a = 0.35, up = 0.8, grow = 2.5 } = {}) {
    const R = this.R, c = col ?? _t.copy(this.smokeTint).lerp(_w, 0.6);
    for (let i = 0; i < this.n(n * 1.4); i++) {
      const an = R() * 6.28, s = sp * R.range(0.5, 1.6), skirt = i % 3 === 0;
      this.emit({ add: false, kind: 7, x: x + R.range(-0.3, 0.3) * size, y: y + R.range(0, 0.2) * size, z: z + R.range(-0.3, 0.3) * size, vx: Math.cos(an) * s * (skirt ? 1.6 : 1), vy: up * (skirt ? 0.25 : R.range(0.6, 1.8)), vz: Math.sin(an) * s * (skirt ? 1.6 : 1),
        life: life * R.range(0.8, 1.6), size: size * R.range(0.6, 1.2), grow: grow * 1.15, col: c, a: Math.min(1, a * 1.25), drag: FXT.dustDragPerS, fadeIn: 0.08, wind: 0.5 });
    }
  }
  // Low dust carried on the wind.
  drift(x, y, z, { col = 0x9a8a78, size = 2, a = 0.12, life = 5, sp = 3 } = {}) {
    const w = Math.hypot(this.wind.x, this.wind.z) || 1;
    return this.emit({ add: false, kind: 7, x, y, z, vx: this.wind.x / w * sp, vy: 0.1, vz: this.wind.z / w * sp, life, size, grow: 1.8, col, a, fadeIn: 0.35, spin: 0.1, turb: 0.3 });
  }
  pixels(x, y, z, n = 30, col = 0x66ccff, sp = 3) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) this.emit({ kind: 3, x: x + R.range(-0.3, 0.3), y: y + R.range(-0.8, 0.8), z: z + R.range(-0.3, 0.3), vx: R.range(-sp, sp), vy: R.range(-0.5, sp), vz: R.range(-sp, sp), life: R.range(0.4, 1.1), size: R.range(0.02, 0.06), grow: 0, col, gain: 3, drag: 2.5, spin: 0 });
  }
  ring(x, y, z, r, col = 0xffffff, life = 0.4) { this.emit({ kind: 2, x, y, z, size: r * 0.2, grow: 5, life, col, gain: 2.5 }); }
  explode(x, y, z, s = 1) {
    const R = this.R;
    this.emit({ x, y, z, life: 0.2, size: 6 * s, grow: 1.5, col: 0xffa050, gain: 4 });
    for (let i = 0; i < this.n(14); i++) this.emit({ kind: 6, x: x + R.range(-1, 1) * s, y: y + R.range(0, 1) * s, z: z + R.range(-1, 1) * s, vx: R.range(-6, 6) * s, vy: R.range(1, 8) * s, vz: R.range(-6, 6) * s, life: R.range(0.7, 1.4), size: 1.5 * s, grow: 2.4, gain: 4, drag: 3.5 });
    for (let i = 0; i < this.n(14); i++) this.emit({ add: false, kind: 1, x, y: y + s, z, vx: R.range(-3, 3) * s, vy: R.range(2, 6) * s, vz: R.range(-3, 3) * s, life: R.range(2.2, 4), size: 2 * s, grow: 3, col: 0x2a2624, a: 0.7, drag: 1.2, fadeIn: 0.2, aux: 1.5, cool: 3, wind: 1 });
    for (let i = 0; i < this.n(10); i++) this.emit({ add: false, kind: 3, x, y, z, vx: R.range(-8, 8) * s, vy: R.range(4, 12) * s, vz: R.range(-8, 8) * s, life: R.range(0.8, 1.5), size: R.range(0.04, 0.1) * s, col: 0x1a1614, grav: 14, spin: 8 });
    this.sparks(x, y, z, 24, 0xffa040, 16 * s);
    this.light(x, y + 2 * s, z, 0xff8030, 40 * s, 400 * s, 0.8);
  }
  splash(x, y, z, s = 1) {
    const R = this.R;
    for (let i = 0; i < this.n(14); i++) this.emit({ add: false, kind: 7, x: x + R.range(-1, 1) * s, y, z: z + R.range(-1, 1) * s, vx: R.range(-3, 3) * s, vy: R.range(5, 14) * s, vz: R.range(-3, 3) * s, life: R.range(0.8, 1.5), size: 0.9 * s, grow: 2.6, col: 0xc8d4dc, a: 0.5, grav: 12, drag: 1 });
    for (let i = 0; i < this.n(24); i++) this.emit({ kind: 5, x, y, z, vx: R.range(-5, 5) * s, vy: R.range(6, 16) * s, vz: R.range(-5, 5) * s, life: R.range(0.6, 1.2), size: 0.06 * s, col: 0xb0c8d8, gain: 0.8, grav: 14, stretch: 0.03 });
  }
  // Keep a fire burning at this point. Call every frame. o: {col, smoke, embers, tall}
  fire(x, y, z, s = 1, dt = 0.016, o) {
    const R = this.R, key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    let h = this.hearths.get(key);
    const fresh = !h;
    if (fresh) { h = { x, y, z, s, seed: (Math.abs(x * 0.137 + z * 0.311) % 1), c: new THREE.Color(1, 1, 1), tall: o?.tall || 1 }; if (o?.col) h.c.set(o.col); this.hearths.set(key, h); }
    h.seen = this.time; h.s = s;
    const H = s * FXT.flameHeightK * h.tall, sm = o?.smoke ?? 1, big = Math.sqrt(s);
    for (let i = this.many(FXT.flameLicksPerS, dt); i > 0; i--) this.emit({ kind: 4, x: x + R.range(-0.3, 0.3) * s, y: y + H * R.range(0.3, 0.45), z: z + R.range(-0.3, 0.3) * s, vx: R.range(-0.3, 0.3) * s + this.wind.x * 0.5, vy: R.range(1.6, 2.8) * big * 1.1, vz: R.range(-0.3, 0.3) * s, life: R.range(0.3, 0.55), size: 0.4 * s, grow: 0.45, col: h.c, gain: FXT.flameGain * 0.8, a: 0.8 });
    for (let i = this.many(FXT.embersPerS * (o?.embers ?? 1), dt); i > 0; i--) this.emit({ kind: 5, aux: o?.col ? 0 : 1, x: x + R.range(-0.3, 0.3) * s, y: y + H * 0.3, z: z + R.range(-0.3, 0.3) * s, vx: R.range(-0.8, 0.8) * big, vy: R.range(1.5, 4) * big, vz: R.range(-0.8, 0.8) * big, life: FXT.emberLifeS * R.range(0.5, 1.3), size: Math.max(0.008, 0.014 * big), grow: 0.4, col: o?.col || 0xff8030, gain: 6, grav: -0.4, drag: 0.6, stretch: 0.025, turb: 5 * big, wind: 1 });
    const puffSmoke = age => {
      const p = this.emit({ add: false, kind: 1, x: x + R.range(-0.2, 0.2) * s, y: y + H * 0.6, z: z + R.range(-0.2, 0.2) * s, vx: R.range(-0.15, 0.15), vy: R.range(1.1, 1.7) * big, vz: R.range(-0.15, 0.15), life: FXT.smokeLifeS * R.range(0.8, 1.2), size: 0.5 * s, grow: 5.5, col: o?.smokeCol ?? 0x4a4542, a: FXT.smokeAlpha * sm, fadeIn: 0.15, aux: 0.9, cool: 2.2, wind: 1.2, drag: 0.15 });
      if (p && age) { p.t = age * p.life; p.y += p.vy * p.t; p.x += this.wind.x * p.t; p.z += this.wind.z * p.t; p.aux = 0; }
    };
    if (sm > 0) {
      // a fire met for the first time has been burning a while
      if (fresh) for (let i = 0; i < 10 * this.k; i++) puffSmoke(0.1 + i / (10 * this.k) * 0.85);
      for (let i = this.many(FXT.smokePerS, dt); i > 0; i--) puffSmoke(0);
    }
  }
  light(x, y, z, col, r, p, life) { if (this.lights.length > 3) this.lights.shift(); this.lights.push({ x, y, z, c: new THREE.Color(col), r, k: 1, p, p0: p, t: 0, life }); }

  // Flat marker on the ground, requested each frame.
  decal(x, y, z, r, col, { fill = 0, a = 1, kind = 0, len = 0, rot = 0 } = {}) {
    let d = this.decals[this.nd];
    if (!d) {
      d = new THREE.Mesh(DECAL_G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        uniforms: { uC: { value: new THREE.Color() }, uP: { value: new THREE.Vector4() }, uTime: U.uTime },
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 uC; uniform vec4 uP; uniform float uTime; varying vec2 vU;
          void main(){ float r = length(vU), a;
            if (uP.z < .5) { a = smoothstep(.06, 0., abs(r - .93)) * 1.5 + step(r, uP.x) * .35 + smoothstep(1., .3, r) * .12 * step(r, 1.); a += step(.5, fract(atan(vU.y, vU.x) * 3.82 + uTime)) * smoothstep(.05, 0., abs(r - .8)) * .6; }
            else if (uP.z < 1.5) { float e = min(1. - abs(vU.x), 1. - abs(vU.y)); a = smoothstep(.12, 0., e) * 1.2 + step(vU.y * .5 + .5, uP.x) * .35 + .1; a *= step(.3, fract(vU.y * 4. - abs(vU.x) - uTime * 2.)) * .5 + .5; }
            else if (uP.z < 2.5) { a = max(0., 1. - r); a *= a; }
            else { float w = (vU.y * .5 + .5); a = smoothstep(1., .2, abs(vU.x) / (1. - w * .6 + .2)) * (1. - w) * smoothstep(0., .1, w); }
            gl_FragColor = vec4(uC * a * uP.y, 1.); }` }));
      d.rotation.order = 'YXZ'; d.renderOrder = 2; d.layers.set(NOREFL); this.group.add(d); this.decals.push(d);
    }
    this.nd++; d.visible = true; d.position.set(x, y + 0.04, z); d.rotation.set(-Math.PI / 2, rot, 0); d.scale.set(r, len || r, 1);
    d.material.uniforms.uC.value.set(col); d.material.uniforms.uP.value.set(fill, a, kind, 0);
  }
  // Glowing shaft or cable between two points.
  beam(ax, ay, az, bx, by, bz, w, col, gain = 2, soft = 1) {
    let b = this.beams[this.nb];
    if (!b) {
      b = new THREE.Mesh(BEAM_G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color() }, uS: { value: 1 } },
        vertexShader: 'varying float vY; varying float vF; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uC; uniform float uS; varying float vY; varying float vF; void main(){ float a = uS > 1.5 ? pow(vF, 2.) * (1. - vY) : uS > .5 ? vF * vF : 1.; gl_FragColor = vec4(uC * a, 1.); }' }));
      b.renderOrder = 4; b.frustumCulled = false; this.group.add(b); this.beams.push(b);
    }
    this.nb++; b.visible = true; b.position.set(ax, ay, az);
    _d.set(bx - ax, by - ay, bz - az); const L = _d.length() || 0.001;
    b.quaternion.setFromUnitVectors(_up, _d.divideScalar(L)); b.scale.set(w, L, w);
    b.material.uniforms.uC.value.set(col).multiplyScalar(gain); b.material.uniforms.uS.value = soft;
  }
  trail(col) { const t = new Trail(col); this.group.add(t.mesh); this.trails.push(t); return t; }

  begin() { this.nd = 0; this.nb = 0; this.imm.length = 0; }
  // Smoke takes its light from the scene it hangs in.
  sense() {
    let sun = null, hemi = null;
    for (const o of this.scene.children) { if (o.isDirectionalLight) sun ||= o; else if (o.isHemisphereLight) hemi ||= o; }
    if (sun) FXTEX.uLit.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(Math.min(1.6, sun.intensity * 0.4));
    if (hemi) { const f = this.scene.fog?.color; FXTEX.uAmb.value.set(hemi.color.r, hemi.color.g, hemi.color.b).multiplyScalar(0.35 + hemi.intensity * 0.7); if (f) { FXTEX.uAmb.value.x += f.r * 0.4; FXTEX.uAmb.value.y += f.g * 0.4; FXTEX.uAmb.value.z += f.b * 0.4; } }
  }
  update(dt) {
    this.time += dt; this.sense();
    for (let i = this.nd; i < this.decals.length; i++) this.decals[i].visible = false;
    for (let i = this.nb; i < this.beams.length; i++) this.beams[i].visible = false;
    // standing flames: a main body flanked by smaller tongues
    let nf = 0; const F = this.flames, layers = this.k < 0.5 ? 1 : this.k < 0.9 ? 2 : 3;
    for (const [key, h] of this.hearths) {
      if (this.time - h.seen > FXT.flameHoldS + dt) { this.hearths.delete(key); continue; }
      const s = h.s, W = s * FXT.flameWidthK, H = s * FXT.flameHeightK * h.tall, sp = 1.25 / Math.sqrt(Math.max(0.3, s)), g = FXT.flameGain;
      for (let i = layers - 1; i >= 0 && nf < F.max; i--) {
        const a = h.seed * 40 + i * 2.6, off = i ? s * 0.32 : 0, k = i ? 0.62 + i * 0.08 : 1;
        F.put(nf++, h.x + Math.cos(a) * off, h.y - s * 0.12, h.z + Math.sin(a) * off, h.c.r * g, h.c.g * g, h.c.b * g, i ? 0.8 : 1, W * (i ? 0.7 : 1), H * k, (h.seed + i * 0.37) % 1, sp * (1 + i * 0.15));
      }
    }
    F.flush(nf);
    const T = this.time;
    for (const pool of [this.add, this.alpha, this.burn]) {
      let i = 0;
      while (i < pool.n) {
        const p = pool.list[i]; p.t += dt;
        if (p.t >= p.life) { pool.list[i] = pool.list[--pool.n]; pool.list[pool.n] = p; continue; }
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
        if (p.turb) { const q = p.seed * 50 + T * 1.7, k = p.turb * dt; p.vx += Math.sin(q + p.y * 0.9) * k; p.vz += Math.cos(q * 1.3 + p.x * 0.8) * k; p.vy += Math.sin(q * 0.7 + p.z) * k * 0.4; }
        p.x += (p.vx + this.wind.x * p.wind) * dt; p.y += p.vy * dt; p.z += (p.vz + this.wind.z * p.wind) * dt; p.rot += p.spin * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        const u = p.t / p.life, soft = p.kind === 1 || p.kind === 7;
        let a = p.a * (p.fade ? Math.min(1, u / p.fade) : 1), size = p.s0 + (p.s1 - p.s0) * u;
        if (soft) { a *= 1 - u * u * u; size = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)); }
        else if (p.kind === 5) a *= (1 - u) * (0.7 + 0.3 * Math.sin(T * 30 + p.seed * 90));
        else if (p.kind !== 4 && p.kind !== 6) a *= 1 - u * u;
        const aux = p.cool ? p.aux * Math.exp(-p.cool * p.t) : p.aux;
        pool.put(i, p.x, p.y, p.z, p.r, p.g, p.b, a, size, p.kind === 3 ? 0 : p.rot, p.kind, p.seed, p.vx * p.st, p.vy * p.st, p.vz * p.st, u, aux);
        i++;
      }
      let n = pool.n;
      if (pool === this.add) for (let j = 0; j < this.imm.length && n < pool.max; j += 8) {
        const m = this.imm; _c.set(m[j + 4]); const g = m[j + 5];
        pool.put(n++, m[j], m[j + 1], m[j + 2], _c.r * g, _c.g * g, _c.b * g, m[j + 7], m[j + 3], 0, m[j + 6], 0.3);
      }
      pool.flush(n);
    }
    for (const l of this.lights) { l.t += dt; l.p = l.p0 * Math.max(0, 1 - l.t / l.life) ** 2; }
    this.lights = this.lights.filter(l => l.t < l.life);
    for (const t of this.trails) t.update(dt);
  }
  dispose() { for (const t of this.trails) { t.mesh.removeFromParent(); t.mesh.geometry.dispose(); t.mesh.material.dispose(); } this.trails = []; }
}
const DECAL_G = new THREE.PlaneGeometry(2, 2);
const BEAM_G = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
const _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

class Trail {
  constructor(col, n = 16) {
    this.n = n; this.pts = []; this.life = 0.16;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.al = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(2.5) } },
      vertexShader: 'attribute float al; varying float vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA, 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  reset() { this.pts.length = 0; }
  push(a, b) { this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > this.n) this.pts.pop(); }
  update(dt) {
    for (const p of this.pts) p.t += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].t > this.life) this.pts.pop();
    this.mesh.visible = this.pts.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)], k = i < this.pts.length ? 1 - p.t / this.life : 0;
      this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); this.al[i * 2] = 0; this.al[i * 2 + 1] = k * k;
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}
