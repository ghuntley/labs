// Effects that answer play on foot: objective marks, warnings, blows, shots, dust, spray and broken glass.
// One batch of premultiplied quads draws them all, so a mark can both glow and darken what lies behind it.
import * as THREE from './three.js';
import { U } from './materials.js';
import { FLIP, FLIP_GLSL } from './flip.js';

// kinds
const GLOW = 0, STREAK = 1, PUFF = 2, SIGIL = 3, WARN = 4, COLUMN = 5, GEM = 6, BLOW = 7, SHARD = 8, RIPPLE = 9, BIT = 10, CONE = 11, FLARE = 12, DROP = 13;
const _c = new THREE.Color();
const rgb = (c, e = 1) => { _c.set(c); return [_c.r * e, _c.g * e, _c.b * e]; };

const VS = `attribute vec4 aP, aV, aC, aX; varying vec4 vC, vX; varying vec2 vQ; varying float vD;
void main(){ vC = aC; vX = aX; vQ = position.xy; int k = int(aX.x+0.5);
  vec4 mv;
  if (k==3||k==4||k==9||k==11) { // flat on the ground, turned by aV.x
    float c = cos(aV.x), s = sin(aV.x); vec2 o = position.xy*aP.w;
    mv = viewMatrix*vec4(aP.xyz+vec3(o.x*c+o.y*s, 0.0, -o.x*s+o.y*c),1.0);
  } else if (k==5) { // an upright sheet facing the eye
    vec3 to = cameraPosition-aP.xyz; vec3 rt = normalize(vec3(to.z,0.0,-to.x)+1e-5);
    mv = viewMatrix*vec4(aP.xyz+rt*position.x*aP.w+vec3(0.0,(position.y*0.5+0.5)*aV.y,0.0),1.0);
  } else {
    mv = viewMatrix*vec4(aP.xyz,1.0);
    if (k==1||k==13) { vec3 v = (viewMatrix*vec4(aV.xyz,0.0)).xyz; float l = length(v.xy); vec2 d = l>1e-4 ? v.xy/l : vec2(1.0,0.0);
      float w = max(aP.w, -mv.z*0.0012); vC.a *= aP.w/w*0.5+0.5;
      mv.xy += d*position.x*(l*0.5+w)+vec2(-d.y,d.x)*position.y*w; }
    else { float c = cos(aV.w), s = sin(aV.w); vec2 o = mat2(c,s,-s,c)*position.xy; if (k==10) o.y *= 0.35; if (k==2) mv.xyz *= max(0.5,1.0-aP.w*0.4/max(-mv.z,0.5)); if (k==7||k==12) mv.xyz *= max(0.6,1.0-0.35/max(-mv.z,0.5)); mv.xy += o*aP.w; }
  }
  vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

const FS = `${FLIP_GLSL} uniform float uTime; uniform sampler2D uNoise; varying vec4 vC, vX; varying vec2 vQ; varying float vD;
float band(float r, float at, float w){ float aa = max(fwidth(r),1e-4); return 1.0-smoothstep(w, w+aa*1.5, abs(r-at)); }
float sq(float x){ return x*x; }
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
void main(){ int k = int(vX.x+0.5); float r = length(vQ), t = vX.y, sd = vX.z; vec3 c = vC.rgb; float a = 0.0, dark = 0.0;
  if (k==0) { a = max(1.0-r,0.0); a = a*a*a+exp(-r*r*18.0)*0.6; a *= smoothstep(1.0,0.8,r); }
  else if (k==1) { float along = vQ.x*0.5+0.5; float w = max(1.0-abs(vQ.y)/(0.3+0.7*along),0.0); a = w*w*along*along*smoothstep(1.0,0.9,along)*1.6; c = mix(c, vec3(max(c.r,max(c.g,c.b))), w*w*along*0.6); }
  else if (k==13) { float w = max(1.0-length(vQ),0.0); a = smoothstep(0.0,0.6,w); }
  else if (k==2) { vec2 s = smokeAt(vQ*0.5+0.5, 6.0+t*54.0, normalize(vec3(0.3,0.8,0.5))); a = clamp(s.x*vC.a*smoothstep(0.3,1.2,vD),0.0,1.0); gl_FragColor = vec4(c*(0.55+0.7*s.y)*a, a); return; }
  else if (k==3) { // objective: a fine ring, turning arcs, ticks and a pulse running outward
    float an = atan(vQ.y,vQ.x)/6.2832+0.5, near = vX.w;
    a = band(r,0.62,0.012)*1.1;
    float seg = fract(an*3.0+uTime*0.08); a += band(r,0.72,0.022)*smoothstep(0.0,0.02,seg)*smoothstep(0.62,0.6,seg);
    float tick = abs(fract(an*48.0)-0.5); a += (1.0-smoothstep(0.08,0.16,tick))*step(0.5,r)*step(r,0.56)*0.6;
    float ph = fract(uTime*0.6); a += band(r,0.2+ph*0.75,0.01)*(1.0-ph)*0.8;
    a += exp(-r*r*5.0)*0.18*(0.8+0.2*sin(uTime*3.0)) + exp(-sq(abs(r-0.67)*9.0))*0.12;
    a += band(r,0.3,0.012)*near;
    dark = (1.0-smoothstep(0.55,0.95,r))*0.5;
  }
  else if (k==4) { // warning: the reach of a blow, filling as it comes
    float an = atan(vQ.x,vQ.y), half_ = 1.2, inside = 1.0-smoothstep(half_-0.03,half_,abs(an));
    float edge = band(r,0.95,0.012)+ (1.0-smoothstep(0.0,0.03,abs(abs(an)-half_)*r))*step(r,0.95)*step(0.15,r);
    float fill = (1.0-smoothstep(t*0.95-0.02,t*0.95,r))*inside;
    float hatch = 0.6+0.4*step(0.5,fract((vQ.x+vQ.y)*9.0-uTime*2.0));
    a = edge*1.2 + fill*(0.08+0.2*r)*hatch + band(r,t*0.95,0.015)*inside + inside*step(r,0.95)*0.05;
    dark = inside*(1.0-smoothstep(0.9,0.97,r))*0.25;
  }
  else if (k==5) { float y = vQ.y*0.5+0.5, x = abs(vQ.x);
    float n = texture2D(uNoise, vec2(vQ.x*0.15+sd, y*0.5-uTime*0.12)).r;
    float core = exp(-x*x*60.0), halo = exp(-x*x*6.0);
    float rise = 0.6+0.4*sin(y*14.0-uTime*3.0);
    a = (core*0.9*rise+halo*0.22*(0.5+n))*pow(1.0-y,1.6)*smoothstep(0.0,0.04,y)*(1.0-smoothstep(0.7,1.0,x));
    dark = exp(-x*x*20.0)*0.3*(1.0-y); }
  else if (k==6) { float d = abs(vQ.x)*1.3+abs(vQ.y);
    a = band(d,0.55,0.05) + (1.0-smoothstep(0.18,0.24,d))*(0.6+0.4*sin(uTime*3.0+sd)) + exp(-r*r*5.0)*0.25*(1.0-smoothstep(0.7,1.0,r));
    dark = (1.0-smoothstep(0.55,0.8,d))*0.6; }
  else if (k==7) { // the shock of a blow: a soft core and a ring that thins as it spreads
    float n = texture2D(uNoise, vQ*0.5+sd).r;
    a = exp(-r*r*10.0)*0.7*(1.0-t) + exp(-sq((r-0.3-t*0.55)*(7.0+t*6.0)))*(0.15+0.5*n)*(1.0-t*0.7);
    a *= 1.0-smoothstep(0.85,1.0,r); }
  else if (k==8) { vec2 q = vQ; q.x *= 0.6+0.8*fract(sd*7.3); float e = max(max(-q.y-0.5, dot(q,vec2(0.87,0.5))-0.45), dot(q,vec2(-0.8,0.6))-0.4);
    float m = 1.0-smoothstep(-0.03,0.03,e); a = m*(0.35+0.9*smoothstep(-0.2,0.0,e)); dark = m*0.15; }
  else if (k==9) { float w = 0.03+0.08*t; a = exp(-sq((r-0.85)/w))*(0.6+0.4*texture2D(uNoise,vQ*0.4+sd).g) + exp(-sq((r-0.6)/w))*0.4*vX.w; a *= 1.0-smoothstep(0.93,1.0,r); }
  else if (k==10) { a = step(abs(vQ.x),0.9)*step(abs(vQ.y),0.8)*(0.5+0.5*step(0.3,h1(floor(uTime*30.0)+sd*50.0))); }
  else if (k==11) { // what a watcher can see
    float an = atan(vQ.x,vQ.y), half_ = vX.w, inside = 1.0-smoothstep(half_-0.01,half_,abs(an));
    float edge = (1.0-smoothstep(0.0,0.006,abs(abs(an)-half_)*r))*step(r,1.0);
    float fall = (1.0-r)*smoothstep(0.02,0.12,r);
    float sweep = exp(-sq((fract(r*1.0-uTime*0.5)-0.5)*10.0));
    float lines = band(fract(r*6.0),0.5,0.01)*0.25;
    a = inside*(fall*0.35+sweep*0.12*fall+lines*fall+band(r,0.985,0.004)*0.5)+edge*fall*1.2;
    a += inside*(1.0-smoothstep(t-0.01,t,r))*0.25*step(0.001,t); }
  else if (k==12) { // muzzle flare
    float an = atan(vQ.y,vQ.x)+sd*6.0; float sp = pow(abs(cos(an*2.5)),12.0)*0.8+pow(abs(cos(an*3.5+1.0)),20.0)*0.5;
    a = (exp(-r*r*14.0)*1.5+sp*max(1.0-r,0.0))*smoothstep(1.0,0.7,r); c = mix(c,vec3(max(c.r,max(c.g,c.b))),exp(-r*r*30.0)); }
  a *= vC.a; gl_FragColor = vec4(c*a, clamp(dark*vC.a+a*0.25,0.0,1.0)); }`;

export class Cues {
  constructor(scene, scale = 1) {
    this.k = scale; this.max = Math.round(1600 * Math.max(0.5, scale)); this.n = 0; this.parts = []; this.lights = []; this.later = []; this.seed = 7; this.gain = 1; this.flash = 1;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = ['aP', 'aV', 'aC', 'aX'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uTime: U.uTime, uNoise: U.uNoise, tSmoke: FLIP.tSmoke, tSmoke2: FLIP.tSmoke2, tFire: FLIP.tFire },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.userData.noRefl = true; this.mesh.visible = false;
    scene.add(this.mesh);
    this.light = () => [0.5, 0.5, 0.5];
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  rr(a, b) { return a + (b - a) * this.rnd(); }
  count(n) { return Math.max(1, Math.round(n * this.k)); }
  clear() { this.parts.length = 0; this.lights.length = 0; this.later.length = 0; this.n = 0; this.mesh.visible = false; }
  push(k, x, y, z, s, c, a, t = 0, sd = 0, w = 0, vx = 0, vy = 0, vz = 0, rot = 0) {
    if (this.n >= this.max || a <= 0.002) return; const i = this.n++ * 4, P = this.A[0].array, V = this.A[1].array, C = this.A[2].array, X = this.A[3].array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = s; V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = rot;
    C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; C[i + 3] = a; X[i] = k; X[i + 1] = t; X[i + 2] = sd; X[i + 3] = w;
  }
  emit(o) { if (this.parts.length < this.max * 0.8) this.parts.push({ vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, s: 0.05, s1: o.s ?? 0.05, g: 0, drag: 0, a: 1, rot: 0, spin: 0, st: 0, sd: this.rnd(), w: 0, floor: -1e9, ...o }); }
  after(sec, f) { this.later.push({ t: sec, f }); }
  // a brief light thrown on the surroundings
  lamp(x, y, z, c, i, life = 0.1, r = 6) { i *= this.flash; if (i > 0 && this.lights.length < 3) this.lights.push({ x, y, z, c: rgb(c), i: 1, r, real: i, i0: i, t: 0, life, cue: true }); }
  lit(x, y, z, tint = [1, 1, 1], k = 1) { const L = this.light(x, y, z); return [L[0] * tint[0] * k, L[1] * tint[1] * k, L[2] * tint[2] * k]; }

  // ------------------------------------------------------------ held marks
  mark(x, y, z, dist, actor, col = '#ffc040') {
    const c = rgb(col, 1.8 * this.gain), near = Math.max(0, 1 - Math.max(0, dist - 2) / 2), far = Math.min(1, Math.max(0.35, (dist - 0.5) / 2.5));
    const s = actor ? 0.95 : 1.05;
    this.push(SIGIL, x, y + 0.03, z, s, c, 0.85 * (actor ? 0.8 : 1), 0, 0, near);
    if (actor) return;
    const h = 2.4 + Math.min(6, dist * 0.12);
    this.push(COLUMN, x, y, z, 0.35 + dist * 0.012, c, 0.75 * far / Math.sqrt(this.gain), 0, (x * 0.37 + z * 0.11) % 1, 0, 0, h);
    this.push(GEM, x, y + 1.5 + Math.sin(U.uTime.value * 2) * 0.06, z, 0.16 + Math.min(0.3, dist * 0.008), c, 0.9 * far, 0, 1);
    for (let i = 0; i < 6; i++) { // motes drifting up the column
      const f = (U.uTime.value * 0.35 + i / 6) % 1, an = i * 2.4 + f * 2, rr = 0.45 * (1 - f * 0.6);
      this.push(GLOW, x + Math.cos(an) * rr, y + f * 2.2, z + Math.sin(an) * rr, 0.035, c, Math.sin(f * Math.PI) * far);
    }
  }
  look(x, y, z, dist, col = '#80d0ff') {
    const c = rgb(col, 1.6 * this.gain), a = Math.min(1, (25 - dist) / 8) * Math.min(1, 0.5 + dist / 4);
    this.push(GEM, x, y + 1.3 + Math.sin(U.uTime.value * 1.7 + x) * 0.04, z, 0.1 + dist * 0.004, c, a, 0, x);
    this.push(RIPPLE, x, y + 0.03, z, 0.4, c, 0.4 * a, 0.2, 0.3, 0);
  }
  warn(x, y, z, yaw, reach, w) { this.push(WARN, x, y + 0.04, z, reach, rgb('#ff3010', 1.8 * this.gain), 0.55 + 0.45 * w, w, 0, 0, yaw); }
  cone(x, y, z, yaw, R, half, alert, sees) { this.push(CONE, x, y + 0.05, z, R, rgb(sees ? '#ff3020' : '#ffc040', (sees ? 1.8 : 1.2) * this.gain), 0.9, alert, 0, half, yaw); }
  aim(ax, ay, az, bx, by, bz, w) {
    const c = rgb('#ff2010', 3);
    this.push(DROP, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, 0.004 + w * 0.008, c, 0.3 + w * 0.6, 0, 0, 0, bx - ax, by - ay, bz - az);
    this.push(GLOW, bx, by, bz, 0.06 + w * 0.06, c, 0.5 + w * 0.5);
  }
  glint(x, y, z, s, col, a = 1) { this.push(FLARE, x, y, z, s, rgb(col, 2.5 * this.gain), a, 0, 0.3); }

  // ------------------------------------------------------------ bursts
  dirv(d, spread, sp) {
    let x = this.rr(-1, 1), y = this.rr(-1, 1), z = this.rr(-1, 1); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (d) { x = d[0] + x * spread; y = d[1] + y * spread; z = d[2] + z * spread; const m = Math.hypot(x, y, z) || 1; x /= m; y /= m; z /= m; }
    const v = sp * this.rr(0.4, 1.2); return { vx: x * v, vy: y * v, vz: z * v };
  }
  dust(x, y, z, { n = 4, s = 0.15, s1 = 0.6, sp = 1, life = 0.9, a = 0.3, d = null, spread = 1, tint = [1, 1, 1], g = 0.1, floor = -1e9, k = 1.3 } = {}) {
    const c = this.lit(x, y + 0.3, z, tint, k);
    for (let i = 0, m = this.count(n); i < m; i++) this.emit({ k: PUFF, x: x + this.rr(-0.1, 0.1) * s1, y, z: z + this.rr(-0.1, 0.1) * s1, ...this.dirv(d, spread, sp), s, s1: s1 * this.rr(0.7, 1.3), life: life * this.rr(0.7, 1.3), a, c, g, drag: 3, rot: this.rr(0, 6.28), spin: this.rr(-1, 1), floor });
  }
  sparks(x, y, z, col, { n = 12, sp = 5, life = 0.4, s = 0.012, d = null, spread = 0.8, g = -9, e = 5, floor = -1e9 } = {}) {
    const c = rgb(col, e);
    for (let i = 0, m = this.count(n); i < m; i++) this.emit({ k: STREAK, x, y, z, ...this.dirv(d, spread, sp), s, s1: s * 0.5, life: life * this.rr(0.5, 1.3), c, g, drag: 2, st: 0.035, floor, bounce: 0.4 });
  }
  drops(x, y, z, { n = 10, sp = 2.5, life = 0.5, s = 0.01, d = [0, 1, 0], spread = 0.6, tint = [1, 1, 1], a = 0.6, floor = -1e9, k = 2.5 } = {}) {
    const c = this.lit(x, y + 0.5, z, tint, k);
    for (let i = 0, m = this.count(n); i < m; i++) this.emit({ k: DROP, x, y, z, ...this.dirv(d, spread, sp), s: s * this.rr(0.6, 1.4), life: life * this.rr(0.6, 1.2), c, a, g: -9.8, drag: 0.5, st: 0.025, floor });
  }
  bits(x, y, z, col, { n = 20, sp = 2, life = 0.6, s = 0.06, box = [0.3, 0.8, 0.3], e = 3, d = null } = {}) {
    const c = rgb(col, e);
    for (let i = 0, m = this.count(n); i < m; i++) this.emit({ k: BIT, x: x + this.rr(-1, 1) * box[0], y: y + this.rr(-1, 1) * box[1], z: z + this.rr(-1, 1) * box[2], ...this.dirv(d, 0.8, sp), s: s * this.rr(0.5, 1.6), s1: 0, life: life * this.rr(0.5, 1.3), c, drag: 4 });
  }
  shards(x, y, z, col, { n = 30, sp = 3, d = null, spread = 0.8, floor = 0, box = [0.3, 0.3, 0.3], s = 0.04, e = 1.5 } = {}) {
    const c = rgb(col, e);
    for (let i = 0, m = this.count(n); i < m; i++) this.emit({ k: SHARD, x: x + this.rr(-1, 1) * box[0], y: y + this.rr(-1, 1) * box[1], z: z + this.rr(-1, 1) * box[2], ...this.dirv(d, spread, sp), s: s * this.rr(0.4, 1.5), life: this.rr(1.6, 2.6), c, a: 0.8, g: -9.8, drag: 0.4, rot: this.rr(0, 6.28), spin: this.rr(-18, 18), floor: floor + 0.01, bounce: 0.25, hold: true });
  }
  ripple(x, y, z, col, s = 2, life = 0.45, a = 0.8, e = 2) { this.emit({ k: RIPPLE, x, y: y + 0.04, z, s: s * 0.2, s1: s, life, c: Array.isArray(col) ? col : rgb(col, e), a, w: 1, ease: true }); }
  flare(x, y, z, col, s = 0.4, life = 0.08, e = 5) { this.emit({ k: FLARE, x, y, z, s, s1: s * 0.6, life, c: rgb(col, e * (0.35 + 0.65 * this.flash)) }); }
  blow(x, y, z, col, s = 0.4, life = 0.16, e = 1.6) { this.emit({ k: BLOW, x, y, z, s, life, c: rgb(col, e * this.gain * (0.5 + 0.5 * this.flash)), a: 0.8, rot: this.rr(0, 6.28) }); }
  glow(x, y, z, col, s = 0.5, life = 0.15, e = 3, a = 1) { this.emit({ k: GLOW, x, y, z, s, s1: s * 1.3, life, c: rgb(col, e), a }); }
  tracer(ax, ay, az, bx, by, bz, col, { w = 0.015, len = 3, speed = 80, e = 6 } = {}) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1, L = Math.min(len, l); speed = Math.min(speed, Math.max(10, (l - L / 2) / 0.07));
    this.emit({ k: STREAK, x: ax + dx / l * L / 2, y: ay + dy / l * L / 2, z: az + dz / l * L / 2, vx: dx / l * speed, vy: dy / l * speed, vz: dz / l * speed, s: w, life: Math.max(0.07, (l - L / 2) / speed), c: rgb(col, e), st: L / speed, hold: true });
    this.emit({ k: DROP, x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, s: w, s1: w * 0.4, life: 0.16, c: rgb(col, e * 0.5 * this.gain), a: 0.7, fixed: [dx, dy, dz] });
  }
  beam(ax, ay, az, bx, by, bz, col, w = 0.03, life = 0.3, e = 6) {
    const m = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2], v = [bx - ax, by - ay, bz - az];
    this.emit({ k: DROP, x: m[0], y: m[1], z: m[2], s: w, s1: w * 0.2, life, c: rgb(col, e), fixed: v });
    this.emit({ k: DROP, x: m[0], y: m[1], z: m[2], s: w * 4, s1: w * 6, life, c: rgb(col, e * 0.15), a: 0.5, fixed: v });
  }

  // What the ground gives up underfoot.
  step(x, y, z, ground, k = 1, d = null) {
    if (ground === 'wet') { this.drops(x, y + 0.03, z, { n: 5 * k, sp: 1.6 * Math.sqrt(k), d: d ? [d[0] * 0.5, 1, d[2] * 0.5] : [0, 1, 0], life: 0.4, floor: y }); this.ripple(x, y - 0.02, z, this.lit(x, y + 0.5, z, [1, 1, 1], 2), 0.35 * Math.sqrt(k), 0.5, 0.5); }
    else if (ground === 'sand') { this.dust(x, y + 0.1, z, { n: 2 * k, s: 0.1, s1: 0.45 * Math.sqrt(k), sp: 0.8 * k, life: 1, a: 0.3, d: d || [0, 0.6, 0], spread: 0.7, tint: [1, 0.95, 0.88], g: -0.2, k: 1.0 }); if (k > 1) this.drops(x, y + 0.05, z, { n: 6 * k, sp: 2.5, d: d || [0, 1, 0], tint: [0.8, 0.75, 0.65], s: 0.014, floor: y, k: 0.6, a: 0.8 }); }
    else if (ground === 'grass') { if (k > 1) this.drops(x, y + 0.05, z, { n: 5 * k, sp: 2.2, d: d || [0, 1, 0], tint: [0.5, 0.8, 0.3], s: 0.014, floor: y, k: 1.2, a: 0.8 }); }
    else if (k > 1) this.dust(x, y + 0.1, z, { n: 2 * k, s: 0.12, s1: 0.5 * Math.sqrt(k), sp: 1.2 * k * 0.6, life: 0.9, a: 0.26, d: d || [0, 0.3, 0], spread: 1, tint: [1, 0.97, 0.92] });
  }

  update(dt) {
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); l.f(); } }
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i]; l.t += dt; const f = 1 - l.t / l.life; if (f <= 0) this.lights.splice(i, 1); else l.real = l.i0 * f * f; }
    const P = this.parts; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[j++] = p;
      const f = p.t / p.life, dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.y < p.floor) {
        if (p.bounce) { p.y = p.floor; p.vy *= -p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (Math.abs(p.vy) < 0.4) { p.vy = 0; p.g = 0; p.vx = p.vz = p.spin = 0; } }
        else if (p.k === PUFF) { p.y = p.floor; p.vy = Math.abs(p.vy) * 0.2; } else { p.t = p.life; continue; }
      }
      const e = p.k === PUFF || p.ease ? 1 - (1 - f) * (1 - f) : f, s = p.s + (p.s1 - p.s) * e;
      const a = p.a * (p.k === PUFF ? Math.min(1, f * 8) * (1 - f) : p.hold ? Math.min(1, (1 - f) * 4) : 1 - f * f);
      if (p.fixed) this.push(p.k, p.x, p.y, p.z, s, p.c, a, f, p.sd, p.w, p.fixed[0], p.fixed[1], p.fixed[2]);
      else this.push(p.k, p.x, p.y, p.z, s, p.c, a, f, p.sd, p.w, p.vx * p.st, p.vy * p.st, p.vz * p.st, p.rot);
    }
    P.length = j;
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mat.dispose(); }
}
