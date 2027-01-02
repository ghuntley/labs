// Pooled billboard particles and ribbons. Premultiplied blending lets glowing and solid sprites share one draw.
import * as THREE from '../vendor/three.module.min.js';

// Facing modes
export const FACE = 0, STRETCH = 1, FLAT = 2, AXIS = 3, UPRIGHT = 4;
// Shapes drawn in the shader instead of read from the atlas, so they stay crisp at any size.
export const WAVE = 1, GUST = 2, PRESSURE = 3;

const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

const VERT = `
attribute vec3 iP; attribute vec4 iC; attribute vec4 iS; attribute vec4 iV; attribute vec4 iX; attribute vec2 iG;
uniform vec3 uLit, uSunL, uSunD; uniform float uGain; uniform int uLN; uniform vec4 uLP[16]; uniform vec4 uLC[16];
varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying vec3 vW; varying vec2 vG; varying vec2 vQ;
void main(){
  vec2 q = position.xy; vC = iC; vX = iX;
  float mode = iV.w, c = cos(iS.y), s = sin(iS.y);
  vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 off; float size = iS.x;
  vec3 toC = cameraPosition - iP; float dist = length(toC); toC /= max(dist, 1e-4);
  if (mode < .5) off = (R * r.x * iS.w + U * r.y) * size;
  else if (mode < 1.5) { // stretched along velocity
    float sp = length(iV.xyz); vec3 d = sp > 1e-4 ? iV.xyz / sp : U; vec3 sd = normalize(cross(d, toC) + 1e-5);
    off = sd * q.x * size + d * q.y * (size + sp * iS.w);
  } else if (mode < 2.5) { // lying in the plane whose normal is iV
    vec3 n = normalize(iV.xyz); vec3 t = normalize(cross(n, abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))); vec3 b = cross(n, t);
    off = (t * r.x * iS.w + b * r.y) * size;
  } else if (mode < 3.5) { // fixed axis, iV is the half-length vector
    vec3 sd = normalize(cross(iV.xyz, toC) + 1e-5); off = sd * q.x * size + iV.xyz * q.y;
  } else { vec3 rt = normalize(vec3(R.x, 0., R.z) + 1e-5); off = rt * q.x * size * iS.w + vec3(0, 1, 0) * q.y * size; }
  vec3 w = iP + off;
  float cell = iS.z; vec2 g = vec2(mod(cell, 8.), floor(cell / 8. + .001));
  vUv = (g + clamp(vec2(q.x, -q.y) * .5 + .5, .02, .98)) / 8.;
  vQ = vec2(size, iS.z);
  if (iX.w < -.5) vUv = q;
  vW = w;
  vG = vec2(w.y - iG.y, 1. / max(size * .6, .05));
  // light per corner: sky, sun wrapping round the puff, and nearby lamps
  if (iX.y > 0.) {
    vec3 n = normalize(off / max(size, 1e-3) + toC * .7 + 1e-4);
    float wrap = mode > 1.5 && mode < 2.5 ? .9 : clamp(dot(n, uSunD) * .6 + .55, .15, 1.15);
    vec3 L = uLit + uSunL * wrap;
    for (int i = 0; i < 8; i++) { if (i >= uLN) break;
      vec3 lv = uLP[i].xyz - w; float d2 = dot(lv, lv), rg = uLP[i].w;
      if (d2 < rg * rg) { float k = 1. - d2 / (rg * rg); L += min(uLC[i].rgb, vec3(60.)) * k * k / (d2 + 1.) * .28; } }
    vC.rgb *= mix(vec3(uGain), L, iX.y);
  } else vC.rgb *= uGain;
  // sprites crowding the lens fade away
  if (mode < 1.5 || mode > 3.5) vC.a *= smoothstep(size * .3 + .05, size * 1.2 + .4, dist);
  vec4 cp = projectionMatrix * viewMatrix * vec4(w, 1.);
  if (iG.x > 0.) { // pull depth toward the lens so impacts are not buried in bodies
    vec4 pp = projectionMatrix * viewMatrix * vec4(w + toC * min(iG.x, dist * .5), 1.);
    cp.z = pp.z / pp.w * cp.w;
  }
  gl_Position = cp;
}`;

export function particleMaterial(R, atlas) {
  const U = R.uniforms;
  return new THREE.ShaderMaterial({
    uniforms: { tA: { value: atlas }, tNoise: U.tNoise, ...R.fogUniforms(), uLN: U.uLN, uLP: U.uLP, uLC: U.uLC, uLit: { value: new THREE.Color(1, 1, 1) }, uSunL: { value: new THREE.Color(0, 0, 0) }, uGain: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: R.glsl.COMMON + R.glsl.FOG + `
      uniform sampler2D tA, tNoise; varying vec2 vUv; varying vec4 vC; varying vec4 vX; varying vec3 vW; varying vec2 vG; varying vec2 vQ;
      // A spreading front. Returns (shade, alpha). Widths are in metres, so a wide wave stays a thin line.
      vec2 wave(float kind, vec2 q, float R, float seed, float age, float px){
        float d = length(q); if (d > 1.) return vec2(0.);
        vec2 dir = q / max(d, 1e-4);
        float n1 = texture2D(tNoise, dir * .23 + seed * .37).r, n2 = texture2D(tNoise, dir * .9 + seed * .71 + .3).g;
        if (kind < 1.5) { // thin broken front with a short tail
          float front = .93 - (n1 - .5) * .06;
          float m = (front - d) * R, w = max(min(.07 + R * .025, .22), px * 1.5), tail = min(.3 + R * .15, 1.1);
          float line = smoothstep(-w, 0., m) * (1. - smoothstep(0., w * 1.8, m));
          float back = m > 0. ? exp(-m / tail) * .4 : 0.;
          float gap = mix(.35, 1., smoothstep(.3, .65, n1 * .6 + n2 * .5)) * smoothstep(age * .7 - .3, age * .7 + .1, n2 * .6 + n1 * .5);
          return vec2(1., (line + back * (.5 + n2)) * gap);
        }
        if (kind < 2.5) { // dust swept outward in streaks
          float front = .9 - (n1 - .5) * .25 - (n2 - .5) * .08;
          float m = (front - d) * R, tail = min(.6 + R * .35, 2.6);
          float body = smoothstep(-.15 - R * .03, .25, m) * exp(-max(m, 0.) / tail);
          float st = texture2D(tNoise, dir * 1.7 + seed + d * R * .02).g, st2 = texture2D(tNoise, q * R * .11 + seed * .13).r;
          float a = body * smoothstep(.25 + age * .35, .75, st * .5 + st2 * .6 + body * .35);
          return vec2(.75 + .35 * st2, a);
        }
        // a soft arc of pressed air
        float front = .86 - (n1 - .5) * .12;
        float m = (front - d) * R, w = max(.06 + R * .07, px * 2.);
        float a = exp(-m * m / (w * w * (m > 0. ? 6. : 1.)));
        return vec2(1., a * mix(.3, 1., smoothstep(.3 + age * .2, .7 + age * .1, n1 * .7 + n2 * .45)));
      }
      void main(){
        float px = fwidth(length(vUv)) * vQ.x;
        if (vX.w < -.5) {
          vec2 wv = wave(-vX.w, vUv, vQ.x, vQ.y, vX.z, px);
          float a = sat(wv.y) * vC.a; if (a < .004) discard;
          vec3 c = vC.rgb * wv.x; float f = fogAmt(vW);
          vec3 solid = mix(c, fogCol(normalize(vW - cameraPosition)), f);
          gl_FragColor = vec4(mix(solid, c * (1. - f * .7), vX.x) * a, a * (1. - vX.x));
          return;
        }
        vec4 t = texture2D(tA, vUv);
        float a = t.a * vC.a;
        // erosion dissolves smoke and fire as they age
        if (vX.z > 0.) a = sat((t.a - vX.z) / max(1. - vX.z, .05) * 1.5) * vC.a;
        a *= sat(vG.x * vG.y);
        if (a < .004) discard;
        vec3 c = vC.rgb * t.rgb;
        if (vX.w > 0.) { // fire ramp: white-hot core, deeper hue at the edge
          float h = sat(t.a * vX.w), m = max(max(vC.r, vC.g), max(vC.b, .01));
          vec3 hue = vC.rgb / m, deep = hue * hue * hue * hue * m * .55;
          c = mix(deep, vC.rgb * .8, smoothstep(.15, .7, h)); c = mix(c, mix(hue, vec3(1.), .4) * m * 1.25, smoothstep(.75, 1., h) * .8);
        }
        float f = fogAmt(vW);
        float add = vX.x;
        vec3 solid = mix(c, fogCol(normalize(vW - cameraPosition)), f);
        gl_FragColor = vec4(mix(solid, c * (1. - f * .7), add) * a, a * (1. - add));
      }`,
    ...BLEND,
  });
}

function instanced(max, spec) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const k in spec) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * spec[k]), spec[k]); A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); }
  g.instanceCount = 0; return { g, A };
}

export class P {
  constructor() { this.reset(); }
  reset() {
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.t = 0; this.life = 1; this.delay = 0;
    this.s0 = this.s1 = 0.2; this.rot = 0; this.spin = 0; this.asp = 1; this.cell = 0; this.cell2 = -1; this.fps = 0; this.mode = 0;
    this.r = this.g = this.b = 1; this.r1 = this.g1 = this.b1 = -1; this.a = 1; this.add = 0; this.lit = 0; this.ero = 0; this.fire = 0;
    this.grav = 0; this.drag = 0; this.fin = 0.08; this.fout = 0.5; this.floor = -1e9; this.bounce = 0; this.wind = 0; this.turb = 0; this.seed = 0;
    this.ax = 0; this.ay = 1; this.az = 0; this.pop = 0; this.fn = null; this.flip = 0; this.att = null; this.stick = false; this.d = 0; this.keep = false;
    this.wave = 0; this.pull = 0; this.soft = -1e9; this.lin = false; this.onLand = null; this.flick = 0;
    return this;
  }
  // chainable setters keep recipes short
  v(x, y, z) { this.vx = x; this.vy = y; this.vz = z; return this; }
  s(a, b = a) { this.s0 = a; this.s1 = b; return this; }
  c(c, k = 1) { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; return this; }
  c2(c, k = 1) { this.r1 = c[0] * k; this.g1 = c[1] * k; this.b1 = c[2] * k; return this; }
  o(o) { for (const k in o) this[k] = o[k]; return this; }
  axis(mode, x, y, z) { this.mode = mode; this.ax = x; this.ay = y; this.az = z; return this; }
}

export class Particles {
  constructor(max, mat, order = 10, sort = false, reserve = 200) {
    this.max = max; this.cap = max - reserve; this.list = []; this.free = []; this.sort = sort; this.keep = false;
    ({ g: this.g, A: this.A } = instanced(max, { iP: 3, iC: 4, iS: 4, iV: 4, iX: 4, iG: 2 }));
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.userData.s3skip = true; this.mesh.userData.reactive = true; this.mesh.visible = false;
    this.now = []; this.nowFree = []; this.time = 0;
  }
  get count() { return this.list.length; }
  spawn(x, y, z) {
    if (this.list.length >= this.cap) return DUMMY.reset();
    const p = (this.free.pop() || new P()).reset(); p.x = x; p.y = y; p.z = z; p.keep = this.keep; this.list.push(p); return p;
  }
  // A sprite drawn for this frame only.
  once(x, y, z) { const p = (this.nowFree.pop() || new P()).reset(); p.x = x; p.y = y; p.z = z; p.fin = 0; p.fout = 0; this.now.push(p); return p; }
  clear(all) { const keep = []; for (const p of this.list) { if (!all && p.keep) keep.push(p); else this.drop(p); } this.list = keep; }
  drop(p) { p.fn = p.att = p.onLand = null; this.free.push(p); }

  update(dt, cam, wind, time) {
    this.time = time;
    const L = this.list, n = L.length; let w = 0;
    for (let i = 0; i < n; i++) {
      const p = L[i];
      if (p.delay > 0) { p.delay -= dt; L[w++] = p; continue; }
      p.t += dt;
      if (p.t >= p.life) { this.drop(p); continue; }
      if (p.fn) p.fn(p, dt, p.t / p.life);
      else {
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vy -= p.grav * dt;
        let wx = 0, wy = 0, wz = 0;
        if (p.wind) { wx = wind.x * wind.z * p.wind; wz = wind.y * wind.z * p.wind; }
        if (p.turb) { const s = p.seed * 10 + time * 1.7; wx += Math.sin(s + p.y) * p.turb; wy += Math.sin(s * 1.3 + p.x * 2) * p.turb * 0.5; wz += Math.cos(s * 0.9 + p.z) * p.turb; }
        p.x += (p.vx + wx) * dt; p.y += (p.vy + wy) * dt; p.z += (p.vz + wz) * dt;
        if (p.y < p.floor) {
          p.y = p.floor;
          if (p.onLand) { const f = p.onLand; p.onLand = null; this.keep = p.keep; f(p); this.keep = false; }
          if (p.stick) { p.vx = p.vy = p.vz = p.grav = p.spin = p.turb = p.wind = p.flip = 0; p.mode = FLAT; p.ax = 0; p.ay = 1; p.az = 0; p.asp = 1; p.s0 = p.s1; }
          else if (p.bounce < 0) { p.t = p.life; }
          else { p.vy *= -p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (p.mode === STRETCH) { p.mode = FACE; p.asp = 1; } }
        }
      }
      p.rot += p.spin * dt;
      if (this.sort) p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      L[w++] = p;
    }
    for (let i = n; i < L.length; i++) L[w++] = L[i]; // spawned by callbacks
    L.length = w;
    if (this.sort && w > 1 && w < 1500) L.sort(byDepth);
  }

  put(p, once) {
    if (this.n >= this.max || p.delay > 0) return;
    const A = this.A, Pp = A.iP.array, C = A.iC.array, Sx = A.iS.array, V = A.iV.array, X = A.iX.array, Gx = A.iG.array, n = this.n++;
    const k = once ? 0 : Math.min(1, p.t / p.life);
    let a = p.a, s = p.s0;
    if (!once) {
      if (p.fin > 0 && k < p.fin) a *= k / p.fin;
      if (p.fout > 0 && k > 1 - p.fout) a *= (1 - k) / p.fout;
      const e = p.lin ? k : 1 - (1 - k) * (1 - k); s = p.s0 + (p.s1 - p.s0) * e;
      if (p.pop) { const u = Math.min(1, p.t / p.pop) - 1; s *= 1 + 2.7 * u * u * u + 1.7 * u * u; }
      if (p.flick) a *= 1 - p.flick * (0.5 + 0.5 * Math.sin(this.time * 23 + p.seed * 40));
    }
    let x = p.x, y = p.y, z = p.z;
    if (p.att) { const o = p.att(); if (o) { x += o[0]; y += o[1]; z += o[2]; } }
    const i2 = n * 2, i3 = n * 3, i4 = n * 4;
    Pp[i3] = x; Pp[i3 + 1] = y; Pp[i3 + 2] = z;
    if (p.r1 >= 0) { C[i4] = p.r + (p.r1 - p.r) * k; C[i4 + 1] = p.g + (p.g1 - p.g) * k; C[i4 + 2] = p.b + (p.b1 - p.b) * k; } else { C[i4] = p.r; C[i4 + 1] = p.g; C[i4 + 2] = p.b; }
    C[i4 + 3] = a;
    Sx[i4] = s; Sx[i4 + 1] = p.rot; Sx[i4 + 2] = p.cell2 >= 0 && ((p.t * p.fps + p.seed) | 0) % 2 ? p.cell2 : p.cell;
    Sx[i4 + 3] = p.flip ? p.asp * (0.25 + 0.75 * Math.abs(Math.cos(p.t * p.flip + p.seed * 6))) : p.asp;
    if (p.mode === STRETCH) { V[i4] = p.vx; V[i4 + 1] = p.vy; V[i4 + 2] = p.vz; } else { V[i4] = p.ax; V[i4 + 1] = p.ay; V[i4 + 2] = p.az; }
    V[i4 + 3] = p.mode;
    X[i4] = p.add; X[i4 + 1] = p.lit; X[i4 + 2] = p.ero * k; X[i4 + 3] = p.fire ? p.fire * (1 - k * 0.6) : 0;
    if (p.wave) { X[i4 + 2] = k; X[i4 + 3] = -p.wave; Sx[i4 + 2] = p.seed; }
    Gx[i2] = p.pull; Gx[i2 + 1] = p.mode === FLAT ? -1e5 : Math.max(p.soft, -1e5);
  }

  flush() {
    this.n = 0;
    for (let i = 0; i < this.list.length; i++) this.put(this.list[i], false);
    for (let i = 0; i < this.now.length; i++) { const p = this.now[i]; this.put(p, true); p.att = null; this.nowFree.push(p); }
    this.now.length = 0;
    const n = this.n;
    this.g.instanceCount = n; this.mesh.visible = n > 0;
    if (n) for (const k in this.A) { const a = this.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
const DUMMY = new P();
const byDepth = (a, b) => b.d - a.d;

// Immediate-mode glowing ribbons: trails, lightning, magic swirls and blade arcs.
export class Ribbons {
  constructor(R, max = 6000) {
    this.max = max; this.n = 0; this.ni = 0;
    const g = this.g = new THREE.BufferGeometry();
    const mk = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.P = mk('position', 3); this.C = mk('col', 4); this.T = mk('tuv', 3);
    this.I = new THREE.BufferAttribute(new Uint16Array(max * 3), 1); this.I.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.I);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...R.fogUniforms(), uGain: { value: 1 }, tNoise: R.uniforms.tNoise, uTime: R.uniforms.uTime },
      vertexShader: 'attribute vec4 col; attribute vec3 tuv; varying vec4 vC; varying vec3 vT; varying vec3 vW; void main(){ vC = col; vT = tuv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: R.glsl.COMMON + R.glsl.FOG + `uniform float uGain, uTime; uniform sampler2D tNoise; varying vec4 vC; varying vec3 vT; varying vec3 vW;
        void main(){ float x = abs(vT.y); float k = vT.z; float a; vec3 c = vC.rgb; float m = max(max(c.r, c.g), c.b);
          if (k < .5) { float core = 1. - smoothstep(0., .35, x); a = (1. - x) * (1. - x) * .8 + core * .6; c = mix(c, vec3(m) * 1.3, core * .7); }
          else if (k < 1.5) { float n = texture2D(tNoise, vec2(vT.x * .3 - uTime * .8, vT.y * .2 + vT.x * .05)).r; a = (1. - x * x) * (.35 + 1.3 * n); c = mix(c, vec3(m), (1. - x) * n * .6); }
          else { a = smoothstep(-1., .7, vT.y) * (1. - smoothstep(.8, 1., vT.y)); a *= a; c = mix(c, vec3(m) * 1.2, smoothstep(.5, .8, vT.y) * .6); }
          a *= vC.a * (1. - fogAmt(vW) * .7);
          gl_FragColor = vec4(c * uGain * a, a * .25); }`,
      ...BLEND,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.userData.s3skip = true; this.mesh.userData.reactive = true; this.mesh.visible = false;
    this.cam = new THREE.Vector3();
  }
  // pts: flat [x,y,z,...]; width(u), alpha(u) -> numbers; style 0 beam, 1 wispy, 2 blade (needs side(u) -> [x,y,z] unit vector)
  strip(pts, n, width, alpha, col, k = 1, style = 0, side = null, len = 1) {
    if (n < 2 || this.n + n * 2 > this.max) return;
    const P = this.P.array, C = this.C.array, T = this.T.array, I = this.I.array, cam = this.cam, base = this.n;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), j = i * 3, x = pts[j], y = pts[j + 1], z = pts[j + 2];
      let sx, sy, sz; const w = width(u);
      if (side) { const s = side(u); sx = s[0] * w; sy = s[1] * w; sz = s[2] * w; }
      else {
        const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3;
        const dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1], dz = pts[b + 2] - pts[a + 2], cx = cam.x - x, cy = cam.y - y, cz = cam.z - z;
        sx = dy * cz - dz * cy; sy = dz * cx - dx * cz; sz = dx * cy - dy * cx;
        const l = (Math.hypot(sx, sy, sz) || 1) / Math.max(w, 1e-5); sx /= l; sy /= l; sz /= l;
      }
      const al = alpha(u);
      for (let e = 0; e < 2; e++) {
        const v = base + i * 2 + e, sg = e ? 1 : -1;
        P[v * 3] = x + sx * sg; P[v * 3 + 1] = y + sy * sg; P[v * 3 + 2] = z + sz * sg;
        C[v * 4] = col[0] * k; C[v * 4 + 1] = col[1] * k; C[v * 4 + 2] = col[2] * k; C[v * 4 + 3] = al;
        T[v * 3] = u * len; T[v * 3 + 1] = sg; T[v * 3 + 2] = style;
      }
      if (i) { const v = base + i * 2; I[this.ni++] = v - 2; I[this.ni++] = v - 1; I[this.ni++] = v; I[this.ni++] = v; I[this.ni++] = v - 1; I[this.ni++] = v + 1; }
    }
    this.n += n * 2;
  }
  flush() {
    this.mesh.visible = this.n > 0; this.g.setDrawRange(0, this.ni);
    if (this.n) { for (const a of [this.P, this.C, this.T]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.I.clearUpdateRanges(); this.I.addUpdateRange(0, this.ni); this.I.needsUpdate = true; }
    this.n = this.ni = 0;
  }
}
