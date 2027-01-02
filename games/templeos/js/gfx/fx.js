// Particles, tracers, beams, decals and flash lights.
import * as THREE from './three.js';
import { tex } from './assets.js';

const VS = `attribute vec3 iP; attribute vec4 iC; attribute vec4 iS; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vZ;
void main(){ vUv=uv; vC=iC; vK=iS.z; float c=cos(iS.y),s=sin(iS.y); vec2 q=mat2(c,s,-s,c)*position.xy*iS.x; q.y*=iS.w;
  vec4 mv=viewMatrix*vec4(iP,1.); mv.xy+=q; vZ=-mv.z; gl_Position=projectionMatrix*mv; }`;
const FS = `uniform sampler2D tP; uniform float uAdd; uniform float uFade; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vZ;
void main(){ vec2 d=vUv-.5; float r=length(d)*2.; vec4 o;
  if(vK<.5){ float a=max(0.,1.-r); o=vec4(vC.rgb,a*a*vC.a); }
  else if(vK<4.5){ float k=floor(vK-.5); vec4 t=texture2D(tP,(vec2(mod(k,2.),floor(k/2.))+vUv)*.5); o=vec4(vC.rgb*(uAdd>.5?t.r*1.3:t.r),t.a*vC.a); }
  else if(vK<5.5){ float a=smoothstep(.25,0.,abs(r-.75)); o=vec4(vC.rgb,a*vC.a); }
  else if(vK<6.5){ float a=smoothstep(1.,.6,r); o=vec4(vC.rgb,a*vC.a); }
  else { // a tongue of flame; vK-7 seeds it
    float h=1.-vUv.y, sd=vK-7.; vec2 q=vec2(fract(sd*7.3)*.5,fract(sd*3.1)*.5);
    float n=texture2D(tP,q+vec2(vUv.x,vUv.y-h*.2)*.5).r; float x=abs(d.x+(n-.5)*.35*h)*2.;
    float w=(1.-h)*smoothstep(0.,.25,h)*.9; float f=clamp((w-x)/max(w,.05)+(n-.5)*.8,0.,1.)*step(.001,w);
    o=vec4(vC.rgb*(.5+f*f*1.6)+vec3(1.,.7,.3)*f*f*f*.6,f*vC.a); }
  o.a*=smoothstep(.2,1.5,vZ)*(1.-smoothstep(uFade*.6,uFade,vZ));
  if(o.a<.003) discard; gl_FragColor=o; }`;

class Sys {
  constructor(parent, max, add) {
    this.max = max; this.n = 0; this.p = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = A('iP', 3); this.C = A('iC', 4); this.S = A('iS', 4); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tP: { value: tex('puff', { srgb: false, repeat: false }) }, uAdd: { value: add ? 1 : 0 }, uFade: { value: 1500 } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 5; parent.add(this.mesh);
    this.now = [];
  }
  emit(o) { if (this.p.length >= this.max) this.p.shift(); o.t = 0; o.rot ??= Math.random() * 6.28; this.p.push(o); return o; }
  write(i, x, y, z, c, a, s, rot, k, st) {
    this.P.array[i * 3] = x; this.P.array[i * 3 + 1] = y; this.P.array[i * 3 + 2] = z;
    const C = this.C.array; C[i * 4] = c[0]; C[i * 4 + 1] = c[1]; C[i * 4 + 2] = c[2]; C[i * 4 + 3] = a;
    const S = this.S.array; S[i * 4] = s; S[i * 4 + 1] = rot; S[i * 4 + 2] = k; S[i * 4 + 3] = st;
  }
  update(dt) {
    let i = 0; const tmp = [0, 0, 0];
    for (const o of this.now) { if (i >= this.max) break; this.write(i++, o.x, o.y, o.z, o.c, o.a, o.s, o.rot || 0, o.k || 0, o.st || 1); }
    this.now.length = 0;
    let w = 0;
    for (let j = 0; j < this.p.length; j++) {
      const o = this.p[j]; o.t += dt; if (o.t >= o.life) continue; this.p[w++] = o;
      const u = o.t / o.life, dr = Math.exp(-(o.drag || 0) * dt);
      o.vx *= dr; o.vy = o.vy * dr - (o.g || 0) * dt; o.vz *= dr; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rot += (o.spin || 0) * dt;
      if (o.floor !== undefined && o.y < o.floor) { o.y = o.floor; o.vy *= -.3; o.vx *= .6; o.vz *= .6; }
      if (i >= this.max) continue;
      const c2 = o.c2 || o.c; for (let k = 0; k < 3; k++) tmp[k] = o.c[k] + (c2[k] - o.c[k]) * u;
      const a = (o.a ?? 1) * Math.min(1, u / (o.fin || .05)) * (1 - u * u);
      this.write(i++, o.x, o.y, o.z, tmp, a, o.s + ((o.s2 ?? o.s) - o.s) * (1 - (1 - u) * (1 - u)), o.rot, o.k || 0, o.st || 1);
    }
    this.p.length = w; this.g.instanceCount = i;
    for (const [a, k] of [[this.P, 3], [this.C, 4], [this.S, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, i) * k); a.needsUpdate = true; }
  }
}

const R = (a = 1) => (Math.random() * 2 - 1) * a, rnd = (a, b) => a + Math.random() * (b - a);
const _c = new THREE.Color();
export const rgb = (c, k = 1) => { _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };

/** Camera-facing ribbons for tracers, beams, ropes and trails. */
class Beams {
  constructor(parent, max = 1600) {
    this.max = max; this.n = 0; const g = this.g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.col = new Float32Array(max * 16); const uv = new Float32Array(max * 8), idx = [];
    for (let i = 0; i < max; i++) { uv.set([0, 0, 0, 1, 1, 1, 1, 0], i * 8); const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec4 vC; varying vec2 vUv; void main(){ vC=color; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec4 vC; varying vec2 vUv; void main(){ float a=max(0.,1.-abs(vUv.y*2.-1.)); gl_FragColor=vec4(vC.rgb*(a*1.2+pow(a,6.)*1.8),vC.a); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; parent.add(this.mesh); this.eye = new THREE.Vector3(); this.live = [];
  }
  add(ax, ay, az, bx, by, bz, w, c, a = 1) {
    if (this.n >= this.max) return;
    const dx = bx - ax, dy = by - ay, dz = bz - az, ex = this.eye.x - ax, ey = this.eye.y - ay, ez = this.eye.z - az;
    let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const l = Math.hypot(sx, sy, sz) || 1; w = Math.max(w * 1.4, Math.hypot(ex, ey, ez) * .0032); sx *= w / l; sy *= w / l; sz *= w / l;
    const i = this.n++; this.pos.set([ax - sx, ay - sy, az - sz, ax + sx, ay + sy, az + sz, bx + sx, by + sy, bz + sz, bx - sx, by - sy, bz - sz], i * 12);
    for (let k = 0; k < 4; k++) this.col.set([c[0], c[1], c[2], a], i * 16 + k * 4);
  }
  update(dt) {
    this.live = this.live.filter(b => (b.t += dt) < b.life);
    for (const b of this.live) this.add(...b.p, b.w, b.c, 1 - b.t / b.life);
    this.g.setDrawRange(0, this.n * 6); this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; this.n = 0;
  }
}

export class FX {
  constructor(parent, q) {
    this.k = q.density; this.parent = parent;
    this.add = new Sys(parent, Math.round(1500 * Math.max(.4, q.density)), true); this.alpha = new Sys(parent, Math.round(900 * Math.max(.4, q.density)), false);
    this.beams = new Beams(parent);
    this.lights = []; for (let i = 0; i < Math.min(3, q.lights); i++) { const l = new THREE.PointLight(0xffaa66, 0, 30, 1.6); parent.add(l); this.lights.push({ l, t: 0, life: 1, I: 0 }); }
    this.li = 0; this.amb = 1;
    // scorch marks and footprints that linger
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: markTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, opacity: .8 }), 200);
    this.marks.count = 0; this.marks.frustumCulled = false; this.marks.renderOrder = 2; this.marks.setColorAt(0, new THREE.Color(1, 1, 1)); parent.add(this.marks); this.mi = 0;
  }
  n(k) { return Math.max(1, Math.round(k * this.k)); }
  glow(x, y, z, s, c, a = 1, k = 0, st = 1) { this.add.now.push({ x, y, z, s, c, a, k, st }); }
  puff(x, y, z, s, c, a = 1, k = 1, rot = 0) { this.alpha.now.push({ x, y, z, s, c, a, k, rot }); }
  light(x, y, z, c = 0xffaa66, I = 60, life = .4, dist = 30) {
    if (!this.lights.length) return; const L = this.lights[this.li++ % this.lights.length];
    L.l.position.set(x, y, z); L.l.color.set(c); L.l.distance = dist; L.I = I * .25; L.t = 0; L.life = life;
  }
  beam(a, b, w, c, life = .12) { this.beams.live.push({ p: [a[0], a[1], a[2], b[0], b[1], b[2]], w, c, life, t: 0 }); }
  mark(x, y, z, s, c = 0x000000, ry = Math.random() * 6) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + .03, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, 1, s));
    const i = this.mi++ % 200; this.marks.setMatrixAt(i, m); this.marks.setColorAt(i, _c.set(c)); this.marks.count = Math.min(200, this.mi); this.marks.instanceMatrix.needsUpdate = this.marks.instanceColor.needsUpdate = true;
  }
  explode(x, y, z, s = 1, ground = true) {
    this.light(x, y + s, z, 0xff9040, 120 * s, .6, 40 * s);
    this.add.emit({ x, y, z, vx: 0, vy: 0, vz: 0, life: .18, s: 7 * s, s2: 10 * s, c: [4, 2.4, 1.1], a: 1 });
    for (let i = 0; i < this.n(14); i++) this.add.emit({ x: x + R(s * .5), y: y + R(s * .4), z: z + R(s * .5), vx: R(5 * s), vy: rnd(0, 6) * s, vz: R(5 * s), drag: 3, life: rnd(.4, .9), s: 1.6 * s, s2: 3.6 * s, c: [3.2, 1.3, .35], c2: [.8, .1, .02], k: 1 + (i & 3), spin: R(2) });
    for (let i = 0; i < this.n(12); i++) this.alpha.emit({ x: x + R(s), y: y + R(s * .5), z: z + R(s), vx: R(3 * s), vy: rnd(1, 4) * s, vz: R(3 * s), drag: 1.2, g: -.6, life: rnd(1.8, 3.5), s: 2 * s, s2: 6 * s, c: [.05 * this.amb + .02, .045 * this.amb + .02, .04 * this.amb + .02], a: .75, k: 1 + (i & 3), spin: R(.6), fin: .15 });
    this.sparks(x, y, z, 18, 14 * s, [8, 4, 1.2], s);
    if (ground) { this.dust(x, y, z, 8, 2.5 * s); }
  }
  sparks(x, y, z, n = 10, v = 8, c = [6, 3.5, 1.2], s = 1) {
    for (let i = 0; i < this.n(n); i++) this.add.emit({ x, y, z, vx: R(v), vy: rnd(-.2, 1) * v, vz: R(v), g: 12, drag: 1.5, life: rnd(.25, .7), s: .16 * s + .05, s2: .02, c, c2: [c[0] * .4, c[1] * .2, c[2] * .1] });
  }
  burst(x, y, z, c, n = 14, v = 5, s = .3) {
    for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, b = R(1), r = Math.sqrt(1 - b * b), sp = v * rnd(.4, 1); this.add.emit({ x, y, z, vx: Math.cos(a) * r * sp, vy: b * sp, vz: Math.sin(a) * r * sp, drag: 3, life: rnd(.3, .7), s, s2: 0, c }); }
    this.add.emit({ x, y, z, vx: 0, vy: 0, vz: 0, life: .25, s: s * 6, s2: s * 10, c, a: .6 });
  }
  ring(x, y, z, c, s = 4, life = .5) { this.add.emit({ x, y, z, vx: 0, vy: 0, vz: 0, life, s: s * .2, s2: s, c, k: 5 }); }
  dust(x, y, z, n = 5, s = 1, c = [.45, .38, .3]) {
    const cc = c.map(v => v * this.amb);
    for (let i = 0; i < this.n(n); i++) this.alpha.emit({ x: x + R(s * .3), y: y + s * .2, z: z + R(s * .3), vx: R(1.5 * s), vy: rnd(.2, 1) * s, vz: R(1.5 * s), drag: 2, life: rnd(.6, 1.3), s: s * .6, s2: s * 1.8, c: cc, a: .35, k: 1 + (i & 3), spin: R(1), fin: .1 });
  }
  smoke(x, y, z, s = 1, dark = .08, life = 2.5, a = .5) { const v = dark * this.amb + .01; this.alpha.emit({ x, y, z, vx: R(.4) + .5, vy: rnd(1.5, 2.5) * s, vz: R(.4), drag: .3, life, s: s, s2: s * 4, c: [v, v, v], a, k: 1 + (Math.random() * 4 | 0), spin: R(.5), fin: .15 }); }
  fire(x, y, z, s = 1) {
    this.add.emit({ x: x + R(.3 * s), y, z: z + R(.3 * s), vx: R(.4 * s), vy: rnd(1.5, 3) * s, vz: R(.4 * s), drag: .5, life: rnd(.4, .8), s: 1.1 * s, s2: .3 * s, c: [3, 1.2, .3], c2: [1, .15, .02], k: 1 + (Math.random() * 4 | 0), spin: R(2), a: .8 });
    if (Math.random() < .15) this.add.emit({ x, y, z, vx: R(1), vy: rnd(2, 4) * s, vz: R(1), life: rnd(.8, 1.6), s: .07 * s + .03, s2: 0, c: [8, 3, .6] });
  }
  splash(x, y, z, s = 1, n = 16) {
    for (let i = 0; i < this.n(n); i++) this.alpha.emit({ x, y, z, vx: R(2.5 * s), vy: rnd(3, 8) * s, vz: R(2.5 * s), g: 14, life: rnd(.5, 1), s: .35 * s, s2: 1.0 * s, c: [.75 * this.amb, .82 * this.amb, .9 * this.amb], a: .4, k: 1 + (i & 3) });
  }
  trail(x, y, z, s = .5, c = [.6, .6, .6], life = 1.2) { this.alpha.emit({ x, y, z, vx: R(.3), vy: R(.3), vz: R(.3), life, s, s2: s * 3, c: c.map(v => v * this.amb), a: .4, k: 1 + (Math.random() * 4 | 0), spin: R(1) }); }
  update(dt, cam) {
    this.beams.eye.copy(cam.position); this.beams.update(dt); this.add.update(dt); this.alpha.update(dt);
    for (const L of this.lights) { L.t += dt; L.l.intensity = L.t < L.life ? L.I * (1 - L.t / L.life) ** 2 : 0; }
  }
  clear() { this.add.p.length = this.alpha.p.length = this.beams.live.length = 0; this.marks.count = this.mi = 0; }
}
let _mt;
function markTex() {
  if (_mt) return _mt; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const blot = (px, py, r, a) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.5, `rgba(255,255,255,${a * .6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); };
  blot(64, 64, 56, 1);
  // ragged tongues and flecks around the core
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 18 + r() * 26; blot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + r() * 12, .5); }
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 30 + r() * 28; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2, 2); }
  return _mt = new THREE.CanvasTexture(c);
}
