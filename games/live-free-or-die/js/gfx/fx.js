// Effects: beams, bolts, glows, sparks, flipbook explosions and lit smoke.
import * as THREE from './three.js';
import { COMMON, ENV } from './glsl.js';

const STRIDE = 16; // pos+size | axis+len | color+alpha | rot, frame, mode, extra

const VERT = /* glsl */`
attribute vec4 iP; attribute vec4 iX; attribute vec4 iC; attribute vec4 iD;
uniform float uPix;
varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying vec3 vW; varying vec3 vL; varying float vFade;
uniform vec3 uSunDir;
void main(){
  vec2 q = position.xy;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toCam = cameraPosition - iP.xyz; float dist = length(toCam); toCam /= max(dist, 1e-3);
  float size = iP.w; vFade = 1.;
  vec3 w;
  float c = cos(iD.x), s = sin(iD.x);
  vec2 rq = vec2(c*q.x - s*q.y, s*q.x + c*q.y);
  if (iX.w > 0.) {
    // stretched along an axis, facing the camera
    vec3 ax = iX.xyz;
    vec3 side = cross(ax, toCam); float sl = length(side);
    side = sl > 1e-3 ? side/sl : right;
    float minS = dist*uPix*1.6;
    if (size < minS) { vFade = max(size/minS, .25); size = minS; }
    float facing = abs(dot(ax, toCam));
    float len = iX.w*.5 + size*facing;
    w = iP.xyz + side*q.x*size + ax*q.y*len;
    // keep some area when looking straight down the axis
    w += up*q.y*size*smoothstep(.9, 1., facing);
    vL = vec3(dot(uSunDir, side), dot(uSunDir, ax), dot(uSunDir, toCam));
  } else if ((iD.z > 3.5 && iD.z < 4.5) || iD.z > 8.5) {
    // flat in the plane perpendicular to iX
    vec3 n = iX.xyz; vec3 t = normalize(cross(n, abs(n.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))); vec3 b = cross(n, t);
    w = iP.xyz + (t*rq.x + b*rq.y)*size; vL = vec3(0.);
  } else {
    float minS = dist*uPix*1.5;
    if (size < minS) { vFade = max(size*size/(minS*minS), .15); size = minS; }
    vec3 R = right*c + up*s, U = up*c - right*s;
    w = iP.xyz + (R*q.x + U*q.y)*size;
    vec3 F = cross(right, up);
    vL = vec3(dot(uSunDir, R), dot(uSunDir, U), dot(uSunDir, F));
  }
  vQ = q; vC = iC; vD = iD; vW = w;
  gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}`;

const HEAD = /* glsl */`
${COMMON}
${ENV}
varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying vec3 vW; varying vec3 vL; varying float vFade;
uniform sampler2D tMap; uniform sampler2D tNoise;
float fogK(){ if (uFog.a <= 0.) return 0.; vec3 v = vW-cameraPosition; float d = length(v); return fogAmount(cameraPosition, v/d, d); }
`;

// Additive sprites. mode 0 glow, 1 bolt, 2 spark, 3 ring, 4 flat ring, 5 engine plume, 6 star flash, 7 engine halo
const GLOW = HEAD + /* glsl */`
void main(){
  float m = vD.z; vec3 col = vC.rgb; float a = 0.; vec3 o;
  float r = length(vQ);
  if (m < .5) {
    float g = exp(-r*r*9.)*.9 + exp(-r*r*40.)*1.5 + max(1.-r, 0.)*.12;
    o = col*g*smoothstep(1., .7, r);
  } else if (m < 1.5) {
    float x = abs(vQ.x), y = vQ.y;
    float ends = smoothstep(1., .75, abs(y));
    float tail = mix(.35, 1., smoothstep(-1., .6, y));
    float core = exp(-x*x*90.); float halo = exp(-x*x*12.)*.4;
    o = (col*halo + mix(col, vec3(max(col.r, max(col.g, col.b))), .35)*core*.9)*ends*tail*smoothstep(1., .8, x);
  } else if (m < 2.5) {
    float x = vQ.x; o = col*exp(-x*x*6.)*smoothstep(1., .3, abs(vQ.y))*mix(.3, 1., vQ.y*.5+.5);
  } else if (m < 4.5) {
    float w = vD.w; float d = (r-.8)/w;
    float nz = texture2D(tNoise, vec2(atan(vQ.y, vQ.x)*.6, r*.5+vD.y)).g;
    o = col*exp(-d*d)*(.4+1.2*nz)*smoothstep(1., .9, r);
  } else if (m < 5.5) {
    // plume: y=-1 at the nozzle
    float t = vQ.y*.5+.5; float x = vQ.x/(1.-t*.6);
    float nz = texture2D(tNoise, vec2(vQ.x*.3+vD.y, t*.8-uTime*3.)).g;
    float body = exp(-x*x*5.)*pow(1.-t, 1.6)*smoothstep(0., .06, t);
    o = (col*body*(.7+.6*nz) + vec3(1.,.8,.9)*exp(-x*x*20.)*exp(-t*6.)*max(col.r,col.b)*.5)*smoothstep(1., .7, abs(vQ.x));
  } else if (m > 10.5) {
    // soft filled disc with a bright rim
    o = col*(smoothstep(1., .96, r)*(.10+.25*r*r) + exp(-(r-.95)*(r-.95)*1100.)*.9);
  } else if (m > 9.5) {
    // crisp flat ring
    float d = (r-.9)/max(vD.w, max(fwidth(r)*.8, .001)); o = col*exp(-d*d)*smoothstep(1., .97, r);
  } else if (m > 8.5) {
    // shimmering portal
    float an = atan(vQ.y, vQ.x);
    vec2 q = vec2(an*.5+uTime*.05+r*1.5, r*.8-uTime*.12);
    float nz = texture2D(tNoise, q).r*.6+texture2D(tNoise, q*2.3+3.).g*.4;
    float body = smoothstep(1., .9, r)*(.15+1.6*pow(r, 3.))*(.4+1.4*nz);
    o = (col*body + col*exp(-(r-.93)*(r-.93)*600.)*1.5)*smoothstep(1., .97, r);
  } else if (m > 7.5) {
    // steady beam with travelling shimmer
    float x = abs(vQ.x);
    float nz = texture2D(tNoise, vec2(vQ.y*vD.w*.5-uTime*1.5, vD.y)).g;
    float core = exp(-x*x*60.); float halo = exp(-x*x*7.)*.35;
    o = (col*halo*(.7+.6*nz) + mix(col, vec3(max(col.r, max(col.g, col.b))), .5)*core)*smoothstep(1., .97, abs(vQ.y))*smoothstep(1., .7, x);
  } else if (m > 6.5) {
    // engine halo
    o = col*(exp(-r*r*22.)*.7 + exp(-r*4.5)*.4)*smoothstep(1., .5, r);
  } else {
    float g = exp(-r*r*30.)*2. + exp(-r*r*6.)*.4;
    float st = exp(-abs(vQ.y)*40.)*exp(-abs(vQ.x)*3.) + exp(-abs(vQ.x)*40.)*exp(-abs(vQ.y)*4.)*.5;
    o = col*(g+st*.8)*smoothstep(1., .7, r);
  }
  o *= vC.a*vFade*(1.-fogK()*.8);
  gl_FragColor = vec4(o, 1.);
}`;

// Six-way lit puffs. Sheet: 4 frames across; top row +x +y +z, bottom row -x -y alpha.
const PUFF = HEAD + /* glsl */`
uniform vec3 uAmb; uniform float uLit; uniform float uFogK; uniform vec2 uSeaFade;
void main(){
  vec2 uv = vec2((vQ.x*.5+.5)*.98+.01, (vQ.y*.5+.5)*.98+.01);
  vec2 a = vec2((vD.y+uv.x)*.25, .5+uv.y*.5);
  vec3 A = texture2D(tMap, a).rgb, B = texture2D(tMap, a-vec2(0., .5)).rgb;
  float al = smoothstep(.06, 1., B.b)*vC.a;
  if (uSeaFade.y > 0.) al *= smoothstep(uSeaFade.x, uSeaFade.y, vW.y);
  if (al < .004) discard;
  vec3 L = vL; vec3 L2 = L*L;
  float lit = (L.x > 0. ? A.r : B.r)*L2.x + (L.y > 0. ? A.g : B.g)*L2.y + (L.z > 0. ? A.b : (1.-B.b)*.9+.1)*L2.z;
  lit = lit*lit*1.3;
  float amb = .3+.7*A.g;
  vec3 col = vC.rgb*(uSunCol*lit*uLit + (uAmb + shIrr(vec3(0,1,0))*uEnvGain)*amb);
  // embers / inner fire
  if (vD.w > 0.) { float e = vD.w*(1.-A.g*.7)*smoothstep(.1, .8, B.b); col += vec3(5., 1.5, .3)*e*e; }
  col = mix(col, applyFog(col, vW), uFogK);
  gl_FragColor = vec4(col*al, al);
}`;

// Explosion flipbook, 8x8 frames: r temperature, g light, b alpha.
const BLAST = HEAD + /* glsl */`
uniform float uHeat; uniform vec3 uSmoke;
vec3 fire(float t){
  t = sat(t);
  return vec3(1., .10, .01)*smoothstep(.08, .45, t)*1.5 + vec3(1., .36, .04)*smoothstep(.4, .85, t)*2.2 + vec3(1., .7, .35)*smoothstep(.8, 1., t)*1.8;
}
vec3 frameAt(float f, vec2 uv){ f = clamp(f, 0., 63.); vec2 c = vec2(mod(f, 8.), 7.-floor(f/8.)); return texture2D(tMap, (c+uv)/8.).rgb; }
void main(){
  vec2 uv = (vQ*.5+.5)*.98+.01;
  float f0 = floor(vD.y);
  vec3 s = mix(frameAt(f0, uv), frameAt(f0+1., uv), vD.y-f0);
  float al = s.b*vC.a;
  if (al < .004) discard;
  float t = pow(s.r, 1.25)*vD.w*(.75+.5*s.g);
  vec3 smoke = uSmoke*(uSunCol*s.g*s.g*.25 + shIrr(vec3(0,1,0))*uEnvGain*.6 + .005);
  vec3 col = smoke*(1.-sat(t*2.)) + fire(t)*uHeat*vC.rgb;
  float fk = fogK();
  col = mix(col, fogColor(normalize(vW-cameraPosition)), fk*.8);
  // hot gas is partly additive
  float cover = al*mix(1., .8, sat(t*1.5));
  gl_FragColor = vec4(col*al, cover);
}`;

// Smoke columns: upright cards that turn about the vertical axis. iP.w half height, iX.xyz wind.
const COL_VERT = /* glsl */`
attribute vec4 iP; attribute vec4 iX; attribute vec4 iC; attribute vec4 iD;
uniform vec3 uSunDir;
varying vec2 vQ; varying vec4 vC; varying vec4 vD; varying vec3 vW; varying vec3 vL; varying float vFade;
void main(){
  vec2 q = position.xy;
  vec3 toCam = cameraPosition - iP.xyz; toCam.y = 0.; toCam = normalize(toCam + vec3(1e-4, 0., 0.));
  vec3 R = vec3(toCam.z, 0., -toCam.x);
  float t = q.y*.5+.5;
  vec3 w = iP.xyz + R*q.x*iP.w*.6 + vec3(0., t*2.*iP.w, 0.) + iX.xyz*t*t*iP.w;
  vL = vec3(dot(uSunDir, R), uSunDir.y, dot(uSunDir, toCam));
  vQ = q; vC = iC; vD = iD; vW = w; vFade = 1.;
  gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}`;
const COL = HEAD + /* glsl */`
uniform vec3 uAmb; uniform float uLit;
void main(){
  vec2 uv = vQ*.5+.5;
  // slow churn rising through the column
  vec2 nq = vec2(uv.x*1.5+vD.x, uv.y*2.5-uTime*.05);
  vec2 wob = (texture2D(tNoise, nq*.6).rg-.5)*.06*(.3+uv.y);
  vec2 s = clamp(uv+wob, .01, .99);
  vec2 a = vec2((vD.y+s.x)/3., .5+s.y*.5);
  vec3 A = texture2D(tMap, a).rgb, B = texture2D(tMap, a-vec2(0., .5)).rgb;
  float churn = texture2D(tNoise, nq*1.2+vec2(.3, -uTime*.03)).r;
  float al = B.b*vC.a*mix(1., .55+.9*churn, uv.y);
  al = sat(al);
  if (al < .004) discard;
  vec3 L2 = vL*vL;
  float lit = (vL.x > 0. ? A.r : B.r)*L2.x + A.g*L2.y + (vL.z > 0. ? A.b : B.g)*L2.z;
  vec3 col = vC.rgb*(uSunCol*lit*uLit + (uAmb + shIrr(vec3(0,1,0))*uEnvGain)*(.4+.6*A.g));
  col += vec3(1.2, .35, .08)*exp(-uv.y*30.)*vD.w*(.5+churn);
  col = applyFog(col, vW);
  gl_FragColor = vec4(col*al, al);
}`;

class SpriteBatch {
  constructor(env, frag, max, uniforms, additive, vert = VERT, rows = 1) {
    const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
    for (let i = 0; i <= rows; i++) { const y = i / rows * 2 - 1; pos.push(-1, y, 0, 1, y, 0); if (i < rows) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    this.data = new Float32Array(max * STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iX', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...env, uPix: { value: 0.001 }, tMap: { value: null }, tNoise: { value: null }, ...uniforms },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mat = mat; this.geo = g; this.max = max; this.n = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.onBeforeRender = (r, s, cam) => { const rt = r.getRenderTarget(); mat.uniforms.uPix.value = 2 / (cam.projectionMatrix.elements[5] * (rt ? rt.height : 720)); };
  }
  begin() { this.n = 0; }
  push(x, y, z, size, r, g, b, a, rot = 0, frame = 0, mode = 0, extra = 0, ax = 0, ay = 0, az = 0, len = 0) {
    if (this.n >= this.max) return;
    const d = this.data, o = this.n++ * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = ax; d[o + 5] = ay; d[o + 6] = az; d[o + 7] = len;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = a;
    d[o + 12] = rot; d[o + 13] = frame; d[o + 14] = mode; d[o + 15] = extra;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  }
}

export function makePuffs(env, tex, max) {
  return new SpriteBatch(env, PUFF, max, { tMap: { value: tex }, uAmb: { value: new THREE.Color(0, 0, 0) }, uLit: { value: 0.3 }, uFogK: { value: 1 }, uSeaFade: { value: new THREE.Vector2(0, 0) } }, false);
}

export function makeColumns(env, tex, noise, max) {
  return new SpriteBatch(env, COL, max, { tMap: { value: tex }, tNoise: { value: noise }, uAmb: { value: new THREE.Color(0, 0, 0) }, uLit: { value: 0.3 } }, false, COL_VERT, 8);
}

export function rng32(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Particle kinds
const SPARK = 0, FLASH = 1, BLASTK = 2, SMOKE = 3, RING = 4, EMBER = 5;

export class Fx {
  constructor(R, tex) {
    this.R = R; this.env = R.env;
    this.glow = new SpriteBatch(R.env, GLOW, 3000, { tNoise: { value: tex.noise } }, true);
    this.smoke = makePuffs(R.env, tex.smoke, 1400);
    this.blast = new SpriteBatch(R.env, BLAST, 160, { tMap: { value: tex.blast }, uHeat: { value: 1.5 }, uSmoke: { value: new THREE.Color(0.07, 0.065, 0.06) } }, false);
    this.smoke.mesh.renderOrder = 20; this.blast.mesh.renderOrder = 21; this.glow.mesh.renderOrder = 22;
    this.group = new THREE.Group(); this.group.add(this.smoke.mesh, this.blast.mesh, this.glow.mesh);
    R.scene.add(this.group);
    this.parts = []; this.pool = []; this.lights = []; this.later = [];
    this.debris = []; this.rand = rng32(99); this.density = R.q.fx;
    this.air = false; // in atmosphere smoke lingers and rises
    this.order = [];
  }
  clear() { this.pool.push(...this.parts); this.parts.length = 0; this.lights.length = 0; this.later.length = 0; this.debris.length = 0; }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  add(k, x, y, z, life, s0, s1) {
    if (this.parts.length > 2400 * Math.max(this.density, 0.5)) return null;
    const p = this.pool.pop() || {};
    p.k = k; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1;
    p.r = 1; p.g = 1; p.b = 1; p.a = 1; p.rot = this.r(0, 6.283); p.spin = 0; p.f = 0; p.drag = 0; p.mode = 0; p.e = 0; p.grav = 0; p.len = 0; p.ax = p.ay = p.az = 0;
    this.parts.push(p); return p;
  }
  dir(p, sp) {
    const u = this.r(-1, 1), a = this.r(0, 6.283), s = Math.sqrt(1 - u * u);
    p.vx = s * Math.cos(a) * sp; p.vy = u * sp; p.vz = s * Math.sin(a) * sp; return p;
  }
  light(x, y, z, r, g, b, radius, life) {
    if (this.lights.length > 12) this.lights.shift();
    this.lights.push({ x, y, z, r, g, b, radius, life, t: 0 });
  }
  flash(x, y, z, size, r, g, b, life = 0.12, mode = 0) {
    const p = this.add(FLASH, x, y, z, life, size, size * 1.3); if (!p) return;
    p.r = r; p.g = g; p.b = b; p.mode = mode; return p;
  }
  sparks(x, y, z, n, speed, r, g, b, vx = 0, vy = 0, vz = 0, life = 0.5, size = 0.25) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      const p = this.add(SPARK, x, y, z, life * this.r(0.5, 1.3), size * this.r(0.6, 1.4), size * 0.3); if (!p) return;
      this.dir(p, speed * this.r(0.3, 1)); p.vx += vx; p.vy += vy; p.vz += vz; p.r = r; p.g = g; p.b = b; p.drag = 1.5;
    }
  }
  puff(x, y, z, s0, s1, life, shade = 0.15, a = 0.6, vx = 0, vy = 0, vz = 0, heat = 0) {
    const p = this.add(SMOKE, x, y, z, life, s0, s1); if (!p) return null;
    p.r = p.g = p.b = shade; p.a = a; p.vx = vx; p.vy = vy; p.vz = vz; p.f = Math.floor(this.r(0, 4)); p.spin = this.r(-0.6, 0.6); p.e = heat; p.drag = 0.8;
    return p;
  }
  // Continuous smoke trail behind a moving emitter `o`.
  trail(o, x, y, z, gap, s0, s1, life, shade, a, heat = 0, vx = 0, vy = 0, vz = 0) {
    const L = o.trl;
    if (!L) { o.trl = { x, y, z }; return; }
    const dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.hypot(dx, dy, dz);
    gap /= Math.max(0.5, Math.min(1, this.density));
    if (d > gap * 12) { L.x = x; L.y = y; L.z = z; return; }
    if (d < gap) return;
    const n = Math.floor(d / gap), k = gap / d;
    for (let i = 1; i <= n; i++) {
      const p = this.puff(L.x + dx * k * i, L.y + dy * k * i, L.z + dz * k * i, s0, s1, life, shade, a, vx, vy, vz, heat);
      if (p) { p.ax = dx / d; p.ay = dy / d; p.az = dz / d; p.len = gap * 1.6; }
    }
    L.x += dx * k * n; L.y += dy * k * n; L.z += dz * k * n;
  }
  fireball(x, y, z, size, life, vx = 0, vy = 0, vz = 0, heat = 1, tint) {
    const p = this.add(BLASTK, x, y, z, life, size * 0.8, size * 1.25); if (!p) return;
    p.vx = vx; p.vy = vy; p.vz = vz; p.e = heat; p.drag = 1.2; p.spin = this.r(-0.3, 0.3);
    if (tint) { p.r = tint[0]; p.g = tint[1]; p.b = tint[2]; }
    return p;
  }
  ring(x, y, z, s0, s1, life, r, g, b, n) {
    const p = this.add(RING, x, y, z, life, s0, s1); if (!p) return;
    p.r = r; p.g = g; p.b = b; p.f = this.r(); p.e = 0.03;
    if (n) { p.mode = 4; p.vx = n.x; p.vy = n.y; p.vz = n.z; } else p.mode = 3;
  }
  hit(x, y, z, col, vx = 0, vy = 0, vz = 0, big = 1) {
    const f = this.flash(x, y, z, 5 * big, col[0] * 3, col[1] * 3, col[2] * 3, 0.1, 6); if (f) { f.vx = vx; f.vy = vy; f.vz = vz; }
    this.sparks(x, y, z, 7 * big, 70, 6, 2.5, 0.8, vx * 0.8, vy * 0.8, vz * 0.8, 0.35, 0.2);
  }
  // A starfighter-sized (scale 1) or larger explosion.
  explode(x, y, z, scale = 1, vx = 0, vy = 0, vz = 0, o = {}) {
    const S = 16 * scale, d = this.density;
    vx *= 0.5; vy *= 0.5; vz *= 0.5;
    const life = 1.5 * Math.sqrt(scale);
    const fk = 1 / Math.sqrt(Math.max(1, scale));
    const f = this.flash(x, y, z, S * 2.2, 5 * fk, 2.4 * fk, 0.9 * fk, 0.22, 6); if (f) { f.vx = vx; f.vy = vy; f.vz = vz; }
    const f2 = this.flash(x, y, z, S * 3, 0.5 * fk, 0.16 * fk, 0.03 * fk, 0.6); if (f2) { f2.vx = vx; f2.vy = vy; f2.vz = vz; }
    this.fireball(x, y, z, S * 1.5, life, vx, vy, vz, 1.0);
    const nb = Math.round(3 * d + 1);
    for (let i = 0; i < nb; i++) {
      const p = this.fireball(x, y, z, S * this.r(0.6, 1.0), life * this.r(0.7, 1.2), 0, 0, 0, 0.9);
      if (p) { this.dir(p, S * 1.6); p.vx += vx; p.vy += vy; p.vz += vz; p.drag = 2.5; }
    }
    this.sparks(x, y, z, 34, 160 * Math.sqrt(scale), 8, 3.2, 0.9, vx, vy, vz, 0.9 * Math.sqrt(scale), 0.35 * Math.sqrt(scale));
    const ne = Math.round(14 * d);
    for (let i = 0; i < ne; i++) {
      const p = this.add(EMBER, x, y, z, this.r(0.8, 2.2) * Math.sqrt(scale), 0.9 * Math.sqrt(scale), 0.3); if (!p) break;
      this.dir(p, 60 * Math.sqrt(scale) * this.r(0.3, 1)); p.vx += vx; p.vy += vy; p.vz += vz; p.drag = 1; p.r = 6; p.g = 1.8; p.b = 0.4;
    }
    if (o.ring) this.ring(x, y, z, S * 0.5, S * 4, 0.45 * Math.sqrt(scale), 0.5 * fk + 0.1, 0.32 * fk + 0.06, 0.2 * fk + 0.04, o.n || { x: this.r(-1, 1), y: 1, z: this.r(-1, 1) });
    const ns = Math.round((this.air ? 6 : 2) * d);
    for (let i = 0; i < ns; i++) {
      const p = this.puff(x + this.r(-S, S) * 0.5, y + this.r(-S, S) * 0.5, z + this.r(-S, S) * 0.5, S * 0.7, S * 2.2, (this.air ? 4 : 1.6) * this.r(0.7, 1.3) * Math.sqrt(scale), 0.06, this.air ? 0.5 : 0.2, vx, vy + (this.air ? 6 : 0), vz, 0.8);
      if (p) p.t = -0.15;
    }
    this.light(x, y, z, 30 * (0.4 + 0.6 * fk), 13 * (0.4 + 0.6 * fk), 4 * (0.4 + 0.6 * fk), 160 * Math.sqrt(scale) + 60, 0.9 * Math.sqrt(scale));
    const nd = o.debris ?? Math.round(6 * d);
    for (let i = 0; i < nd && this.debris.length < 120; i++) {
      const q = this.dir({}, this.r(15, 70) * Math.sqrt(scale));
      this.debris.push({ x, y, z, vx: q.vx + vx, vy: q.vy + vy, vz: q.vz + vz, t: 0, life: this.r(1.5, 3.5), s: this.r(0.5, 1.8) * Math.sqrt(scale), ax: new THREE.Vector3(this.r(-1, 1), this.r(-1, 1), this.r(-1, 1)).normalize(), spin: this.r(2, 9), trail: i < 3 });
    }
  }
  // Chain of blasts across a large hull.
  barrage(x, y, z, radius, count, dur, scale) {
    for (let i = 0; i < count; i++) {
      const q = this.dir({}, radius * this.r(0.2, 1));
      this.later.push({ t: (i / count) * dur + this.r(0, 0.2), fn: () => this.explode(x + q.vx, y + q.vy * 0.4, z + q.vz, scale * this.r(0.6, 1.3), 0, 0, 0, { debris: 3 }) });
    }
  }
  after(t, fn) { this.later.push({ t, fn }); }

  update(dt) {
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt;
      if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); this.pool.push(p); continue; }
      if (p.k === RING) continue;
      const k = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
    }
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i]; l.t += dt; if (l.t >= l.life) this.lights.splice(i, 1); }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const q = this.debris[i]; q.t += dt;
      if (q.t > q.life) { this.debris.splice(i, 1); continue; }
      if (this.air) q.vy -= 20 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.trail) this.trail(q, q.x, q.y, q.z, q.s * 2.5 + 2, q.s * 1.5 + 1, q.s * 5, 1.2, 0.1, 0.3, 1 - q.t / q.life);
    }
  }

  begin() { this.glow.begin(); this.extraLights = this.extraLights || []; this.extraLights.length = 0; }
  // Immediate-mode bolt from tail to head.
  bolt(x, y, z, dx, dy, dz, len, width, c, k = 1) {
    this.glow.push(x - dx * len * 0.5, y - dy * len * 0.5, z - dz * len * 0.5, width, c[0] * k, c[1] * k, c[2] * k, 1, 0, 0, 1, 0, dx, dy, dz, len);
  }
  sprite(x, y, z, size, r, g, b, a = 1, mode = 0, rot = 0) { this.glow.push(x, y, z, size, r, g, b, a, rot, 0, mode); }
  streak(x, y, z, dx, dy, dz, len, width, r, g, b, a = 1) { this.glow.push(x, y, z, width, r, g, b, a, 0, 0, 2, 0, dx, dy, dz, len); }
  plume(x, y, z, dx, dy, dz, len, width, r, g, b, seed) { this.glow.push(x + dx * len / 2, y + dy * len / 2, z + dz * len / 2, width, r, g, b, 1, 0, seed, 5, 0, dx, dy, dz, len); }
  // Steady beam between two points.
  beam(ax, ay, az, bx, by, bz, width, c, k = 1, seed = 0) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1;
    this.glow.push((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, width, c[0] * k, c[1] * k, c[2] * k, 1, 0, seed, 8, Math.min(20, l / width / 20), dx / l, dy / l, dz / l, l);
  }
  // Flat shapes in the plane facing n: 4 noisy ring, 9 portal, 10 crisp ring, 11 disc.
  flat(x, y, z, size, r, g, b, a, mode = 10, w = 0.03, nx = 0, ny = 1, nz = 0) { this.glow.push(x, y, z, size, r, g, b, a, 0, 0, mode, w, nx, ny, nz, 0); }
  addLight(x, y, z, r, g, b, radius) { this.extraLights.push({ x, y, z, r, g, b, radius, w: 1 }); }

  end(cam) {
    const cp = cam.position, sm = this.order; sm.length = 0;
    const bl = this.border || (this.border = []); bl.length = 0;
    for (const p of this.parts) {
      if (p.t < 0) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      switch (p.k) {
        case SPARK: {
          const sp = Math.hypot(p.vx, p.vy, p.vz) || 1, a = 1 - u;
          this.glow.push(p.x, p.y, p.z, s, p.r, p.g * (1 - u * 0.5), p.b * (1 - u * 0.7), a, 0, 0, 2, 0, p.vx / sp, p.vy / sp, p.vz / sp, Math.max(sp * 0.045, s * 2));
          break;
        }
        case EMBER: this.glow.push(p.x, p.y, p.z, s * 1.2, p.r, p.g, p.b, (1 - u) * (0.6 + 0.4 * Math.sin(p.t * 30 + p.rot * 9))); break;
        case FLASH: this.glow.push(p.x, p.y, p.z, s, p.r, p.g, p.b, (1 - u) * (1 - u), p.rot * 0.1, 0, p.mode); break;
        case RING: {
          const l = Math.hypot(p.vx, p.vy, p.vz) || 1;
          this.glow.push(p.x, p.y, p.z, s, p.r, p.g, p.b, (1 - u) * (1 - u), p.rot, p.f, p.mode, p.e + u * 0.05, p.vx / l, p.vy / l, p.vz / l, 0); break;
        }
        case SMOKE: p.s = s; p.d = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2; sm.push(p); break;
        case BLASTK: p.s = s; p.d = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2; bl.push(p); break;
      }
    }
    sm.sort((a, b) => b.d - a.d); bl.sort((a, b) => b.d - a.d);
    this.smoke.begin();
    for (const p of sm) {
      const u = p.t / p.life, near = Math.min(1, Math.max(0, (Math.sqrt(p.d) - p.s * 0.3) / (p.s * 1.2)));
      const a = p.a * Math.min(1, u * 8) * (1 - u) * (1 - u * 0.3) * near;
      if (a <= 0.01) continue;
      const e = Math.max(0, p.e * (1 - u * 3));
      if (p.len > p.s * 0.8) this.smoke.push(p.x, p.y, p.z, p.s, p.r, p.g, p.b, a, 0, p.f, 0, e, p.ax, p.ay, p.az, p.len);
      else this.smoke.push(p.x, p.y, p.z, p.s, p.r, p.g, p.b, a, p.rot, p.f, 0, e);
    }
    this.smoke.end();
    this.blast.begin();
    for (const p of bl) {
      const u = p.t / p.life;
      this.blast.push(p.x, p.y, p.z, p.s, p.r, p.g, p.b, Math.min(1, (1 - u) * (this.air ? 4 : 2.2)) * p.a, p.rot, Math.min(62.99, Math.pow(u, 0.8) * 63), 0, p.e);
    }
    this.blast.end(); this.glow.end();
    // strongest lights near the camera
    const L = [];
    for (const l of this.lights) { const u = l.t / l.life, w = (1 - u) * (1 - u) * Math.min(1, l.t * 30 + 0.3); L.push({ ...l, w }); }
    for (const l of this.extraLights) L.push(l);
    for (const l of L) l.score = l.w * (l.r + l.g) / (1 + Math.hypot(l.x - cp.x, l.y - cp.y, l.z - cp.z) / l.radius);
    L.sort((a, b) => b.score - a.score);
    const n = Math.min(L.length, this.R.q.fx < 0.5 ? 2 : 6), e = this.env;
    for (let i = 0; i < n; i++) { const l = L[i]; e.uPL.value[i].set(l.x, l.y, l.z, l.radius); e.uPC.value[i].set(l.r * l.w, l.g * l.w, l.b * l.w, 0); }
    e.uPLn.value = n;
  }
}
