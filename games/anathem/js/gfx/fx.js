// Particles, weather, fire and the glowing marks that guide play.
import * as THREE from './three.js';
import { G } from './materials.js';
import { rng } from '../../core/util.js';

const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.life = new Float32Array(max * 4); this.base = new Float32Array(max * 6);
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 500 }, uNoise: G.uNoise },
      vertexShader: `attribute vec4 col; attribute float size; uniform float uScale; varying vec4 vC; varying float vR;
        void main(){ vC = col; vR = fract(position.x * 3.1 + position.z); vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(size * uScale / -mv.z, 0., 400.); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uNoise; varying vec4 vC; varying float vR;
        void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.; if (d > 1.) discard;
        ${additive ? 'float a = pow(max(1. - d, 0.), 2.2) + pow(max(0., 1. - d * 2.5), 2.); gl_FragColor = vec4(vC.rgb * a * vC.a, 1.);'
    : 'float n = texture2D(uNoise, q * .4 + vR).r; float a = (1. - smoothstep(.1, 1., d)) * (.4 + n); gl_FragColor = vec4(vC.rgb, clamp(a * vC.a, 0., 1.));'}${OUT}}` });
    this.obj = new THREE.Points(g, this.m); this.obj.frustumCulled = false; this.obj.renderOrder = 8;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, drag = 0, grav = 0) {
    if (this.n >= this.max) return; const i = this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life.set([0, life, drag, grav], i * 4); this.base.set([s0, s1, r, g, b, a], i * 6);
  }
  update(dt) {
    const { p, v, life, base, c, s } = this;
    for (let i = 0; i < this.n; i++) {
      life[i * 4] += dt;
      if (life[i * 4] >= life[i * 4 + 1]) {
        const j = --this.n;
        if (i !== j) { p.copyWithin(i * 3, j * 3, j * 3 + 3); v.copyWithin(i * 3, j * 3, j * 3 + 3); life.copyWithin(i * 4, j * 4, j * 4 + 4); base.copyWithin(i * 6, j * 6, j * 6 + 6); }
        i--; continue;
      }
      const k = life[i * 4] / life[i * 4 + 1], dr = Math.exp(-life[i * 4 + 2] * dt), o = i * 6;
      v[i * 3 + 1] -= life[i * 4 + 3] * dt;
      for (let a = 0; a < 3; a++) { v[i * 3 + a] *= dr; p[i * 3 + a] += v[i * 3 + a] * dt; }
      s[i] = base[o] + (base[o + 1] - base[o]) * k;
      c[i * 4] = base[o + 2]; c[i * 4 + 1] = base[o + 3]; c[i * 4 + 2] = base[o + 4]; c[i * 4 + 3] = base[o + 5] * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.5);
    }
    this.g.setDrawRange(0, this.n);
    for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true;
  }
}

// A ground sigil: concentric rings, ticks and a polygon, drawn in the shader.
const SIGIL = `uniform vec3 col; uniform float uTime, uA, uSides, uFill, uSpin, uK; varying vec2 vUv;
  float ring(float d, float r, float w){ return (1. - smoothstep(0., w, abs(d - r))); }
  void main(){ vec2 q = vUv * 2. - 1.; float d = length(q); if (d > 1.) discard; float a = atan(q.y, q.x) + uTime * uSpin;
    float g = ring(d, .93, .025) + ring(d, .78, .012) * .7;
    float t = fract(a / 6.2832 * 36.); g += step(.82, d) * step(d, .89) * (1. - smoothstep(0., .12, abs(t - .5))) * .8;
    if (uSides > 2.) { float s = 6.2832 / uSides; float pa = mod(a - uTime * uSpin * 2., s) - s * .5; float pd = d * cos(pa); g += ring(pd, .74 * cos(s * .5), .018); float pb = mod(a + s * .5, s) - s * .5; g += ring(d * cos(pb), .5 * cos(s * .5), .012) * .5; }
    g += uFill * (.1 + .5 * d * d * d) * step(d, .93);
    if (uK > 0.) g += step(d, uK * .93) * .3 + ring(d, uK * .93, .04) * 1.2;
    gl_FragColor = vec4(col * g * uA, 1.);${OUT}}`;
const BEAM = `uniform vec3 col; uniform float uTime, uA; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float n = texture2D(uNoise, vec2(vUv.x * 3., vUv.y * 1.5 - uTime * .25)).r;
    float a = f * f * pow(max(1. - vUv.y, 0.), 2.) * (.6 + .6 * n) * smoothstep(0., .08, vUv.y) * smoothstep(2., 9., length(vV)); gl_FragColor = vec4(col * a * uA, 1.);${OUT}}`;
const VS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
const add = (frag, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms: { uTime: G.uTime, uNoise: G.uNoise, ...u }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const U = v => ({ value: v });

let GEO;
function geos() {
  if (GEO) return GEO;
  const disc = new THREE.PlaneGeometry(2, 2); disc.rotateX(-Math.PI / 2);
  const beam = new THREE.CylinderGeometry(0.5, 0.7, 1, 20, 1, true); beam.translate(0, 0.5, 0);
  GEO = { disc, beam, gem: new THREE.OctahedronGeometry(0.16), tet: new THREE.TetrahedronGeometry(0.2), ico: new THREE.IcosahedronGeometry(0.13), torus: new THREE.TorusGeometry(1.5, 0.025, 6, 72),
    ball: new THREE.SphereGeometry(1, 32, 16), cone: (() => { const g = new THREE.CircleGeometry(1, 24, -Math.PI / 2 - 0.56, 1.12); g.rotateX(-Math.PI / 2); return g; })() };
  return GEO;
}
export const glowMat = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k * GAIN), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

export function sigil(color, r = 1.4, sides = 0, fill = 0.15) {
  const m = new THREE.Mesh(geos().disc, add(SIGIL, { col: U(new THREE.Color(color).multiplyScalar(1.3 * GAIN)), uA: U(1), uSides: U(sides), uFill: U(fill), uSpin: U(0.4), uK: U(0) }));
  m.scale.setScalar(r); m.position.y = 0.08; m.renderOrder = 6; m.u = m.material.uniforms; return m;
}
export function beam(color, h = 8, r = 1) {
  const m = new THREE.Mesh(geos().beam, add(BEAM, { col: U(new THREE.Color(color).multiplyScalar(1.0 * GAIN)), uA: U(1) }));
  m.scale.set(r, h, r); m.renderOrder = 7; m.u = m.material.uniforms; return m;
}
let GAIN = 1;
export function setColor(m, c, k = 1.3) { m.u.col.value.set(c).multiplyScalar(k * GAIN); }
// Shape carries the same meaning as colour: diamond for Rhetors, tetra for Incanters.
export function gem(color, shape = 0, s = 1) { const g = geos(); const m = new THREE.Mesh([g.ico, g.gem, g.tet][shape] || g.ico, glowMat(color, 3)); m.scale.set(s, s * (shape === 1 ? 1.5 : 1.2), s); m.renderOrder = 7; return m; }
export function gate(color) {
  const g = new THREE.Group(), t = new THREE.Mesh(geos().torus, glowMat(color, 2)); t.position.y = 1.6; t.renderOrder = 7;
  const inner = new THREE.Mesh(geos().torus, glowMat(color, 0.6)); inner.scale.setScalar(0.93); inner.position.y = 1.6;
  const s = sigil(color, 1.8, 0, 0.2); g.add(t, inner, s); g.userData = { t, inner, s }; return g;
}
export function cone(color, r) {
  const m = new THREE.Mesh(geos().cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: U(new THREE.Color(color)), uA: U(0.5) },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 col; uniform float uA; varying vec2 vP; void main(){ float d = length(vP); float a = abs(atan(vP.x, vP.y)); float e = smoothstep(.5, .56, a) + smoothstep(.95, 1., d); gl_FragColor = vec4(col * (uA * (1. - d * .7) * .5 + e * .6), 1.);${OUT}}` }));
  m.scale.setScalar(r); m.position.y = 0.1; m.renderOrder = 6; m.u = m.material.uniforms; return m;
}
export function shellFx(color) {
  const m = new THREE.Mesh(geos().ball, add(`uniform vec3 col; uniform float uA, uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float f = pow(max(1. - abs(dot(normalize(vN), normalize(vV))), 0.), 2.); vec2 g = abs(fract(vUv * vec2(24., 12.)) - .5); float l = smoothstep(.44, .5, max(g.x, g.y));
    gl_FragColor = vec4(col * (f * 1.5 + l * .25 + .05) * uA, 1.);${OUT}}`, { col: U(new THREE.Color(color).multiplyScalar(1.2 * GAIN)), uA: U(1) }));
  m.u = m.material.uniforms; m.renderOrder = 8; return m;
}
export function disposeFx(o) { o.traverse(c => { if (c.material && c.material.isMaterial && (c.u || c.material.blending === THREE.AdditiveBlending)) c.material.dispose(); }); o.removeFromParent(); }

export class Fx {
  constructor(scene, q) {
    this.post = !!q.post;
    this.root = new THREE.Group(); scene.add(this.root); this.k = q.fx; this.r = rng(99);
    this.glow = new Pool(Math.round(2500 * Math.max(0.4, q.fx)), true); this.smoke = new Pool(Math.round(500 * Math.max(0.4, q.fx)), false);
    this.root.add(this.smoke.obj, this.glow.obj);
    this.temp = []; this.fires = []; this.weather = null; this.c = new THREE.Color(); this.amb = null; this.gain = 1;
  }
  col(c, k = 1) { this.c.set(c).multiplyScalar(k * this.gain); return [this.c.r, this.c.g, this.c.b]; }
  clear() { this.glow.n = this.smoke.n = 0; for (const t of this.temp) disposeFx(t.o); this.temp = []; }

  burst(x, y, z, color, n = 24, sp = 4, { life = 0.8, size = 0.22, up = 1, grav = 2, k = 3 } = {}) {
    const [r, g, b] = this.col(color, k), R = this.r; n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) { const a = R() * 6.283, e = R.range(-0.3, 1.2), s = sp * R.range(0.3, 1); this.glow.add(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up, Math.sin(a) * Math.cos(e) * s, life * R.range(0.5, 1.2), size * R.range(0.6, 1.3), 0.02, r, g, b, 1, 2.5, grav); }
  }
  rise(x, y, z, color, n = 20, rad = 1, { life = 1.4, sp = 2, size = 0.16, k = 3 } = {}) {
    const [r, g, b] = this.col(color, k), R = this.r; n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) { const a = R() * 6.283, d = rad * Math.sqrt(R()); this.glow.add(x + Math.cos(a) * d, y + R() * 0.5, z + Math.sin(a) * d, -Math.sin(a) * 0.8, sp * R.range(0.5, 1.5), Math.cos(a) * 0.8, life * R.range(0.6, 1.3), size, 0.03, r, g, b, 1, 0.5, -0.5); }
  }
  stream(ax, ay, az, bx, by, bz, color, n = 30) {
    const [r, g, b] = this.col(color, 3.5), R = this.r; n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) { const t = R.range(0.35, 0.7), u = R() * 0.3; const x = ax + (bx - ax) * u, y = ay + (by - ay) * u + R.range(-0.4, 0.4), z = az + (bz - az) * u; this.glow.add(x, y, z, (bx - x) / t, (by - y) / t + 1.5, (bz - z) / t, t, 0.2, 0.08, r, g, b, 1, 0, 3 / t); }
  }
  dust(x, y, z, n = 6, color = 0x8a7a68, sp = 1.2, size = 0.7, a = 0.35) {
    const [r, g, b] = this.col(color, this.light ?? 1), R = this.r; n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) { const an = R() * 6.283; this.smoke.add(x, y + 0.15, z, Math.cos(an) * sp * R(), R() * 0.6, Math.sin(an) * sp * R(), R.range(0.5, 1.1), size * 0.5, size * 1.6, r, g, b, a, 2, -0.2); }
  }
  wave(x, z, color, r = 5, life = 0.7, sides = 0) { const o = sigil(color, 0.5, sides, 0.2); o.position.set(x, 0.1, z); this.root.add(o); this.temp.push({ o, t: 0, life, f: k => { o.scale.setScalar(0.5 + r * (1 - (1 - k) ** 3)); o.u.uA.value = 1 - k; } }); }
  pillar(x, z, color, h = 10, r = 1.5, life = 0.9) { const o = beam(color, h, r); o.position.set(x, 0, z); this.root.add(o); this.temp.push({ o, t: 0, life, f: k => { o.u.uA.value = (1 - k) * 2; o.scale.x = o.scale.z = r * (1 - k * 0.7); } }); }
  dome(x, y, z, color, r = 4, life = 0.8) { const o = shellFx(color); o.position.set(x, y, z); this.root.add(o); this.temp.push({ o, t: 0, life, f: k => { o.scale.setScalar(0.3 + r * (1 - (1 - k) ** 2)); o.u.uA.value = 1 - k; } }); }

  // Ambient life for a place.
  setScene(L, look) {
    this.clear(); this.fires = L.fx.filter(f => f.t === 'fire');
    if (this.weather) { this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather.removeFromParent(); this.weather = null; }
    const dark = (look.exp ?? 1) > 1.4; GAIN = (L.indoor ? 0.5 : look.snow ? 0.5 : 0.75) / (look.exp ?? 1) * (this.post ? 1 : 0.7); this.gain = GAIN * 0.8; this.light = dark ? 0.25 : L.indoor ? 0.5 : 0.9;
    let kind = look.weather || (L.space ? 'motes' : L.indoor ? (look.shaft ? 'dust' : 'ember') : look.stars ? 'flies' : L.id === 'desert' || L.id === 'crater' ? 'sand' : 'pollen');
    if (L.id === 'hedron' || L.id === 'foundry') kind = 'dust';
    const W = { snow: [1400, 0.09, [0.6, -1.4, 0.3], [0.9, 0.95, 1, 0.8], 1.2], blizzard: [2600, 0.1, [9, -3, 3], [0.9, 0.95, 1, 0.7], 2], rain: [2200, 0.7, [1.5, -16, 0.5], [0.6, 0.7, 0.8, 0.22], 0],
      ash: [900, 0.1, [1.5, -0.8, 0.6], [3, 0.9, 0.25, 0.9], 1.5], dust: [260, 0.035, [0.05, 0.02, 0.03], [1.2, 1, 0.8, 0.5], 0.6], ember: [120, 0.04, [0, 0.1, 0], [1.5, 0.9, 0.5, 0.5], 0.6],
      flies: [90, 0.12, [0.1, 0.05, 0.1], [1.6, 2.2, 0.6, 0.9], 1.5], pollen: [160, 0.05, [0.5, 0.05, 0.2], [1.4, 1.3, 1, 0.6], 1], sand: [300, 0.05, [3, 0.1, 1], [1, 0.8, 0.6, 0.35], 0.8], motes: [200, 0.05, [0.1, 0.05, 0], [1, 1.1, 1.3, 0.5], 0.3] }[kind];
    if (look.weather === undefined && L.id === 'grove' && look.stars) W[3] = [3, 1.2, 0.3, 0.9];
    const n = Math.round(W[0] * this.k), pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = this.r();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const low = kind === 'flies';
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: kind === 'rain' || kind === 'snow' || kind === 'blizzard' || kind === 'sand' ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uTime: G.uTime, uCam: U(new THREE.Vector3()), uVel: U(new THREE.Vector3(...W[2])), uCol: U(new THREE.Vector4(...W[3])), uSize: U(W[1]), uSw: U(W[4]), uScale: U(500), uBox: U(new THREE.Vector3(36, low ? 4 : 18, 36)), uKind: U(kind === 'rain' ? 1 : low ? 2 : 0) },
      vertexShader: `uniform float uTime, uSize, uSw, uScale, uKind; uniform vec3 uCam, uVel, uBox; varying float vA;
        void main(){ vec3 s = position; vec3 p = s * uBox + uVel * uTime * (.7 + .6 * s.x);
          p += vec3(sin(uTime * .7 + s.y * 40.), sin(uTime * .5 + s.z * 30.) * .5, cos(uTime * .6 + s.x * 50.)) * uSw;
          vec3 c = uCam; vec3 w = mod(p - c + uBox * .5, uBox) - uBox * .5; w += c; if (uKind > 1.5) w.y = .3 + s.y * 3. + sin(uTime + s.x * 20.) * .3;
          vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; float px = uSize * uScale / max(-mv.z, .1); gl_PointSize = clamp(px, 1.5, 60.);
          vA = min(1., px / 1.5) * (1. - smoothstep(10., 18., length(w - c))) * smoothstep(.3, 1.5, -mv.z); if (uKind > 1.5) vA *= pow(.5 + .5 * sin(uTime * 1.5 + s.z * 60.), 3.); }`,
      fragmentShader: `uniform vec4 uCol; uniform float uKind; varying float vA; void main(){ vec2 q = gl_PointCoord - .5; float a = uKind > .5 && uKind < 1.5 ? (1. - smoothstep(0., .025, abs(q.x))) * (1. - abs(q.y) * 2.) : (1. - smoothstep(.05, .5, length(q)));
        gl_FragColor = vec4(uCol.rgb, a * uCol.a * vA);${OUT}}` });
    this.weather = new THREE.Points(g, m); this.weather.frustumCulled = false; this.weather.renderOrder = 9; this.root.add(this.weather);
    this.volcano = look.weather === 'ash' && L.ground?.volcano ? L.ground.volcano : null;
  }

  update(dt, cam, h) {
    const sc = h / (2 * Math.tan(cam.fov * Math.PI / 360));
    this.glow.m.uniforms.uScale.value = this.smoke.m.uniforms.uScale.value = sc;
    if (this.weather) { this.weather.material.uniforms.uCam.value.copy(cam.position); this.weather.material.uniforms.uScale.value = sc; }
    const R = this.r;
    for (const f of this.fires) {
      if (Math.hypot(f.x - cam.position.x, f.z - cam.position.z) > 60) continue;
      f.acc = (f.acc || 0) + dt * 40 * this.k * f.s;
      while (f.acc > 1) { f.acc--; const a = R() * 6.283, d = R() * 0.35 * f.s, hot = R();
        this.glow.add(f.x + Math.cos(a) * d, f.y, f.z + Math.sin(a) * d, R.range(-0.2, 0.2), R.range(1, 2.2) * f.s + 0.4, R.range(-0.2, 0.2), R.range(0.4, 0.8), 0.75 * f.s + 0.2, 0.1, 3.2 * this.gain, (0.7 + hot * 0.8) * this.gain, 0.15 * this.gain, 0.8, 0.5, -1);
        if (R() < 0.12) this.glow.add(f.x, f.y + 0.4, f.z, R.range(-0.6, 0.6), R.range(1.5, 3.5), R.range(-0.6, 0.6), R.range(1, 2.2), 0.06, 0.02, 5, 1.8, 0.4, 1, 0.3, -0.3);
        if (R() < 0.08) this.smoke.add(f.x, f.y + 1.2 * f.s, f.z, 0.3, 1.2, 0.1, 3, 0.6, 2.6, 0.08, 0.07, 0.07, 0.3, 0.2, -0.2); }
    }
    if (this.volcano && R() < dt * 8) { const [x, z] = this.volcano; this.smoke.add(x + R.range(-15, 15), 215, z + R.range(-15, 15), R.range(5, 20), R.range(15, 30), R.range(-5, 5), 14, 60, 220, 0.06, 0.04, 0.04, 0.8, 0.05, 0); this.glow.add(x, 220, z, R.range(-30, 30), R.range(40, 80), R.range(-30, 30), 4, 8, 3, 6, 1.5, 0.3, 1, 0, 25); }
    this.glow.update(dt); this.smoke.update(dt);
    this.temp = this.temp.filter(t => { t.t += dt; const k = t.t / t.life; if (k >= 1) { disposeFx(t.o); return false; } t.f(k); return true; });
  }
  dispose() { this.clear(); this.root.removeFromParent(); }
}
