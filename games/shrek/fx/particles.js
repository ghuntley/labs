// Pooled particles drawn in one instanced call with premultiplied blending,
// so glowing and opaque sprites mix freely.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from '../gfx/shared.js';
import { GRID, SPR } from './atlas.js';
import { TUNE } from './tune.js';
import { FIRE_GLSL, CLEAR_GLSL, sightClear } from './shared.js';

// shading
export const LIT = 0, SMOKE = 1, FIRE = 2, GLOW = 3;
// facing
export const FACE = 0, STRETCH = 1, FLAT = 2, PLANE = 3, UPRIGHT = 4, TUMBLE = 5;

const at = [0, 0, 0];
const VERT = /* glsl */`
${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}
attribute vec4 iP, iC, iA, iB, iD;
uniform vec4 uLP[4], uLC[4];
uniform float uExpo;
varying vec4 vC; varying vec4 vUv; varying vec4 vK; varying vec3 vL0, vL1, vL2, vFogC; varying vec4 vS; varying vec2 vFloor; varying vec4 vW;
void main(){
  vec3 c = iP.xyz; float size = iP.w;
  float code = floor(iA.w + .5), clr = step(31.5, code); code -= clr * 32.;
  float shade = floor(code / 8.), face = code - shade * 8.;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toCam = normalize(cameraPosition - c);
  vec2 q = position.xy; float cs = cos(iA.x), sn = sin(iA.x);
  vec2 rq = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  vec3 R = right, Up = up; vec2 ext = vec2(size, size * iB.w);
  if (face == 1.) {            // stretched along velocity
    vec3 v = iB.xyz; float sp = length(v); vec3 d = sp > 1e-4 ? v / sp : up;
    vec3 s = cross(d, toCam); float l = length(s); R = l > 1e-3 ? s / l : right; Up = d; rq = q;
    ext = vec2(size, size + sp * iB.w);
  } else if (face == 2.) { R = vec3(1., 0., 0.); Up = vec3(0., 0., -1.); }
  else if (face == 3.) { vec3 n = normalize(iB.xyz); R = normalize(cross(abs(n.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), n)); Up = cross(n, R); ext = vec2(size); }
  else if (face == 4.) { Up = vec3(0., 1., 0.); R = normalize(cross(Up, toCam) + 1e-5); rq = q; }
  else if (face == 5.) { ext.x *= abs(cos(iB.x)) * .9 + .1; }
  else if (face == 6.) {       // axis-aligned card: iB.xyz is the long axis
    Up = normalize(iB.xyz); vec3 s = cross(Up, toCam); float l = length(s); R = l > 1e-3 ? s / l : right; rq = q;
  }
  vec3 w = c + R * rq.x * ext.x * .5 + Up * rq.y * ext.y * .5;
  vec4 mv = viewMatrix * vec4(w, 1.);
  gl_Position = projectionMatrix * mv; vW = vec4(w, clr);

  vec2 cell = vec2(1. / ${GRID}.);
  vec2 uv = vec2(q.x * .5 + .5, .5 - q.y * .5);
  float f0 = floor(iA.y), f1 = f0 + (iA.z > 0. ? 1. : 0.);
  if (iD.w > .5 && iA.z > 0.) f1 = floor(f0 / 16.) * 16. + mod(f0 + 1., 16.);
  vUv.xy = (vec2(mod(f0, ${GRID}.), floor(f0 / ${GRID}.)) + uv) * cell;
  vUv.zw = (vec2(mod(f1, ${GRID}.), floor(f1 / ${GRID}.)) + uv) * cell;
  vK = vec4(iA.z, shade, iD.x, iD.y > -9e3 ? w.y - iD.y : (iD.z > .5 ? -1e4 : 1e4));

  // lighting per particle
  vec3 amb = gAmb.rgb * 1.25 + gGnd.rgb * .35;
  vec3 sun = gSunCol.rgb * .3;
  // in dim rooms the sun is shut out, and particles take the light the characters get
  float dim = gRig2.w * gUnder2.z;
  if (dim > 0.) { float lv = gRig2.z * .6; sun = mix(sun, gRig.rgb * lv * .3, dim); amb = mix(amb, gRig.rgb * lv * .12, dim); }
  vec3 lamp = vec3(0.); vec3 lampDir = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec3 d = uLP[i].xyz - c; float d2 = dot(d, d); float r = uLP[i].w;
    float k = clamp(1. - d2 / (r * r + 1e-4), 0., 1.); k = k * k / (d2 + 1.);
    lamp += uLC[i].rgb * k * .3; lampDir += d * inversesqrt(d2 + 1e-3) * k * uLC[i].a;
  }
  if (gUnder.r + gUnder.g > 0.) amb += gUnder.rgb * exp(-max(c.y - gUnder.w, 0.) / gUnder2.x) * .6 * (1. - .7 * dim);
  float lx = dot(gSun.xyz, right), ly = dot(gSun.xyz, up), lz = dot(gSun.xyz, toCam);
  // rotate the light into the sprite's frame
  vec2 l2 = vec2(lx * cs + ly * sn, -lx * sn + ly * cs);
  float back = max(-lz, 0.);
  vL0 = amb + sun * (.35 + .5 * max(lz, 0.)) + lamp * .6;
  vL1 = sun * max(l2.x, 0.) * 1.6 + lamp * .5;          // from the right
  vL2 = sun * max(l2.y, 0.) * 1.6 + lamp * .4;          // from the top
  vec3 left = sun * max(-l2.x, 0.) * 1.6 + lamp * .5;
  if (shade == 1.) { vS = vec4(left, 0.); vL0 += sun * back * .25; }
  else { vS = vec4(0.); vL0 = amb + sun * (.75 + back * .5) + lamp; }
  if (shade >= 2.) vL0 = vec3(uExpo);

  vec4 fog = gFogAt(cameraPosition, c); vFogC = fog.rgb; vS.w = fog.a;
  // fade sprites that crowd the lens
  float nearK = smoothstep(size * .25, size * 1.1 + .2, -mv.z);
  vC = vec4(iC.rgb, iC.a * (face == 2. ? 1. : nearK));
  vFloor = vec2(-mv.z, clamp(size * .35, .03, 2.5));
}`;

const FRAG = /* glsl */`
uniform sampler2D tAtlas, tDepth; uniform vec4 uSoft; uniform float uTime;
varying vec4 vC; varying vec4 vUv; varying vec4 vK; varying vec3 vL0, vL1, vL2, vFogC; varying vec4 vS; varying vec2 vFloor; varying vec4 vW;
${FIRE_GLSL}${CLEAR_GLSL}
void main(){
  vec4 t = texture2D(tAtlas, vUv.xy); float sh = floor(vK.y + .5);
  if (vK.x > 0.) t = mix(t, texture2D(tAtlas, vUv.zw), vK.x);
  float a = t.a * vC.a;
  if (vK.w < 9e3 && vK.w > -9e3) a *= smoothstep(0., vFloor.y, vK.w);
  #ifdef SOFT
  if (uSoft.x > 0.) {
    float d = texture2D(tDepth, gl_FragCoord.xy * uSoft.xy).x;
    float z = uSoft.z * uSoft.w / (uSoft.w - d * (uSoft.w - uSoft.z));
    if (vK.w > -9e3) a *= clamp((z - vFloor.x) / vFloor.y, 0., 1.);
  }
  #endif
  if (vW.w > .5) a *= clearAt(vW.xyz);
  if (a < .003) discard;
  vec3 col; float add = vK.z;
  if (sh == 1.) col = vC.rgb * (vL0 * (.55 + .45 * t.g) + vL1 * t.r + vL2 * t.g + vS.rgb * t.b);
  else if (sh == 2.) {
    float h = (t.r * 1.25 - .12 + (t.g - .2) * .4) * vC.r;
    col = fireRamp(h) * vC.g * vL0;
    if (vC.b > .5) col = vC.b < 1.5 ? mix(vec3(1., .3, .02), vec3(2.4, 1.2, .25), smoothstep(.2, 1., h)) * vC.g * (.3 + h * .7) * vL0   // golden magic
      : vC.b < 2.5 ? mix(vec3(.1, .3, 1.), vec3(.7, .9, 1.), smoothstep(.2, 1., h)) * vC.g * (.2 + h * 1.3) * vL0
      : mix(vec3(.2, .8, .1), vec3(.85, 1., .6), smoothstep(.2, 1., h)) * vC.g * (.2 + h * 1.3) * vL0;
    col = mix(col, vec3(.03, .025, .02), t.b * (1. - smoothstep(.05, .3, h)) * .7);
  }
  else col = vC.rgb * t.rgb * vL0;
  col = mix(col, vFogC * (1. - add), vS.w);
  gl_FragColor = vec4(col * a, a * (1. - add));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const AXIS = 6;

export class Particles {
  constructor(R, cap, rand = Math.random) {
    this.R = R; this.rand = rand; this.cap = cap; this.list = []; this.free = []; this.n = 0;
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = {};
    for (const k of ['iP', 'iC', 'iA', 'iB', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.buf[k] = a; }
    g.instanceCount = 0;
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1); blank.needsUpdate = true;
    this.uni = { ...U, tAtlas: { value: blank }, tDepth: { value: blank }, uSoft: { value: new THREE.Vector4() }, uTime: { value: 0 }, uExpo: { value: 1 }, uClear: { value: new THREE.Vector4() }, uClear2: { value: new THREE.Vector4(TUNE.clearKeep, TUNE.clearNearM[0], TUNE.clearNearM[1], 0) },
      uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uni, defines: R.q.level >= 2 && TUNE.on.soft ? { SOFT: 1 } : {},
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.name = 'particles'; this.mesh.userData.noGi = true; this.mesh.userData.reactive = true;
    this.order = []; this.softOn = false;
  }

  // Returns a reset particle or null when full. Callers fill fields directly.
  add() {
    if (this.list.length >= this.cap || !TUNE.on.particles) return null;
    const p = this.free.pop() || {};
    p.x = p.y = p.z = p.vx = p.vy = p.vz = 0; p.t = 0; p.life = 1; p.s0 = p.s1 = .5; p.ease = 1;
    p.r = p.g = p.b = 1; p.r1 = p.g1 = p.b1 = -1; p.a = 1; p.fin = .1; p.fout = .5;
    p.rot = 0; p.spin = 0; p.drag = 0; p.grav = 0; p.wind = 0; p.turb = 0; p.seed = this.rand() * 100;
    p.f = SPR.glow; p.anim = 0; p.loop = 0; p.shade = GLOW; p.face = FACE; p.add = 1; p.asp = 1; p.bx = 0; p.by = 1; p.bz = 0; p.bspin = 0;
    p.floor = -1e4; p.hit = 0; p.bounce = .3; p.fn = p.end = null; p.owner = null; p.keep = this.ending ? this.ending.keep : false; p.twinkle = 0; p.soft = true; p.clear = this.ending?.clear || false; p.delay = 0; p.pre = 0;
    this.list.push(p); return p;
  }

  kill(i) { const L = this.list, p = L[i]; L[i] = L[L.length - 1]; L.pop(); p.fn = p.end = p.owner = null; this.free.push(p); }
  clear(all) { for (let i = this.list.length - 1; i >= 0; i--) if (all || !this.list[i].keep) this.kill(i); }

  update(dt, time) {
    const L = this.list, w = this.R.wind;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      if (p.t >= p.life) { if (p.end) { const e = p.end; p.end = null; this.ending = p; e(p); this.ending = null; } this.kill(i); continue; }
      if (p.fn) p.fn(p, dt, p.t / p.life);
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.grav * dt;
      if (p.wind) { const k = Math.min(1, p.wind * dt); p.vx += (w.x * 1.5 - p.vx) * k; p.vz += (w.y * 1.5 - p.vz) * k; }
      if (p.turb) { const s = p.seed, tt = time * 1.7 + s; p.vx += Math.sin(tt + p.y * 1.3) * p.turb * dt; p.vy += Math.sin(tt * 1.3 + p.z * 1.1 + 2) * p.turb * dt * .6; p.vz += Math.cos(tt * .9 + p.x * 1.2) * p.turb * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.spin * dt; if (p.bspin) p.bx += p.bspin * dt;
      if (p.hit && p.y < p.floor) {
        // 1 bounce, 2 die, 3 stick
        if (p.hit === 2) { p.y = p.floor; p.t = p.life; continue; }
        p.y = p.floor;
        if (p.hit === 3) { p.vx = p.vy = p.vz = p.grav = p.spin = p.bspin = p.turb = p.wind = 0; p.fn = null; if (p.face === TUMBLE) { p.face = FLAT; p.y += .01; } p.hit = 0; }
        else { p.vy = -p.vy * p.bounce; p.vx *= .6; p.vz *= .6; p.spin *= .5; if (p.vy < .3) { p.vy = 0; p.grav = 0; p.vx = p.vz = p.spin = 0; } }
      }
    }
  }

  draw(cam, time) {
    const L = this.list, n = L.length; this.geo.instanceCount = 0; this.mesh.visible = n > 0;
    if (!n) return;
    const e = cam.matrixWorldInverse.elements;
    let O = this.order; O.length = 0;
    for (let i = 0; i < n; i++) { const p = L[i]; if (p.delay > 0) continue; p.d = e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]; O.push(p); }
    if (TUNE.on.sorting && this.R.q.level >= 1) O.sort(byDepth);
    const P = this.buf.iP.array, C = this.buf.iC.array, A = this.buf.iA.array, B = this.buf.iB.array, D = this.buf.iD.array;
    const soft = !!this.softOn, eye = [cam.position.x, cam.position.y, cam.position.z], S = this.sight;
    for (let i = 0; i < O.length; i++) {
      const p = O[i], u = p.t / p.life, o = i * 4;
      const k = p.ease === 1 ? u : p.ease === 2 ? 1 - (1 - u) * (1 - u) : p.ease === 3 ? Math.sin(u * Math.PI) : u * u;
      let a = p.a * (p.fin > 0 && u < p.fin ? u / p.fin : 1) * (u > 1 - p.fout ? (1 - u) / p.fout : 1);
      if (p.twinkle) a *= .55 + .45 * Math.sin(time * p.twinkle + p.seed * 7);
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * k;
      if (p.r1 >= 0) { C[o] = p.r + (p.r1 - p.r) * u; C[o + 1] = p.g + (p.g1 - p.g) * u; C[o + 2] = p.b + (p.b1 - p.b) * u; } else { C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; }
      if (S && p.clear === 2) { at[0] = p.x; at[1] = p.y; at[2] = p.z; a *= sightClear(eye, S.at, S.r, at, P[o + 3], TUNE.clearFireKeep, S.k); }
      C[o + 3] = a;
      let f = p.f, bl = 0;
      if (p.anim) { const x = p.loop ? ((p.t * p.anim + p.seed) % 1) * 16 : Math.min(15, u * 15 * p.anim); const fi = Math.floor(x); f += fi; bl = fi < 15 || p.loop ? Math.max(.001, x - fi) : 0; }
      A[o] = p.rot; A[o + 1] = f; A[o + 2] = bl; A[o + 3] = p.face + p.shade * 8 + (p.clear === true ? 32 : 0);
      if (p.face === STRETCH) { B[o] = p.vx; B[o + 1] = p.vy; B[o + 2] = p.vz; } else { B[o] = p.bx; B[o + 1] = p.by; B[o + 2] = p.bz; }
      B[o + 3] = p.asp;
      D[o] = p.add; D[o + 1] = soft || !p.soft ? -1e4 : p.floor; D[o + 2] = p.soft && p.face !== FLAT ? 0 : 1; D[o + 3] = p.loop;
    }
    for (const k in this.buf) { const b = this.buf[k]; b.clearUpdateRanges(); b.addUpdateRange(0, O.length * 4); b.needsUpdate = true; }
    this.geo.instanceCount = O.length;
    // the four strongest nearby lamps light the smoke
    const act = this.R.lights?.active || [];
    for (let i = 0; i < 4; i++) {
      const l = act[i];
      if (l && l.intensity > 0) { this.uni.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance || 10); this.uni.uLC.value[i].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 1); }
      else { this.uni.uLP.value[i].w = 0; this.uni.uLC.value[i].set(0, 0, 0, 0); }
    }
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
const byDepth = (a, b) => a.d - b.d;
