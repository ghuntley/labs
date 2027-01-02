// Particles, streaks, lines and the motes that give open air a sense of speed.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';

const VERT = `attribute vec3 ia; attribute vec3 ib; attribute vec4 icol; attribute vec3 imisc; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed; varying float vAge;
void main(){ vUv=position.xy; vC=icol; vK=imisc.z; vSeed=imisc.y*7.; vAge=ib.x;
  vec4 a=viewMatrix*vec4(ia,1.);
  vC.a*=smoothstep(imisc.x*.3, imisc.x*1.5, -a.z);
  if(imisc.z>3.5&&imisc.z<5.5){ // streak from ia to ib
    vec4 b=viewMatrix*vec4(ib,1.); vec3 d=b.xyz-a.xyz; vec4 p=mix(a,b,position.y*.5+.5);
    vec3 s=cross(d,p.xyz); float l=length(s); s=l>1e-6?s/l:vec3(1,0,0);
    p.xyz+=s*position.x*imisc.x; gl_Position=projectionMatrix*p; return; }
  float s=sin(imisc.y), c=cos(imisc.y); vec2 q=mat2(c,s,-s,c)*position.xy;
  a.xy+=q*imisc.x; gl_Position=projectionMatrix*a; }`;
const FRAG = `uniform sampler2D tNoise; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed; varying float vAge;
void main(){ float a;
  if(vK>3.5&&vK<5.5){ float x=1.-abs(vUv.x); a = vK>4.5 ? smoothstep(0.,.4,x) : x*x*(vUv.y*.5+.5); gl_FragColor=vec4(vC.rgb, vC.a*a); return; }
  float r=length(vUv); if(r>1.) discard;
  if(vK<.5) a=pow(1.-r,2.);
  else if(vK<1.5){ vec3 n=texture2D(tNoise,vUv*.22+vSeed).rgb; float m=texture2D(tNoise,vUv*.6+vSeed*1.7+vAge*.05).b;
    float d=r+(n.r-.5)*.8+(m-.5)*.35; a=(1.-smoothstep(.0,1.,d))*(1.-smoothstep(.7,1.,r))*.9;
    gl_FragColor=vec4(vC.rgb*(.7+.6*n.g), vC.a*a); return; }
  else if(vK<2.5){ // flame: turbulent, cooling and breaking up as it ages
    vec2 q=vUv*.28+vSeed; float n=texture2D(tNoise,q+vec2(0.,-uTime*.5-vAge*.2)).g, m=texture2D(tNoise,q*2.3+vec2(vAge*.3,-uTime*.9)).r;
    float d=(1.-r*r)*1.25+(n-.5)*1.4+(m-.5)*.7-vAge*.75-.1;
    float h=clamp(d,0.,1.)*(1.-smoothstep(.55,1.,r));
    vec3 c=vC.rgb*mix(vec3(.5,.2,.1),vec3(1.,1.3,1.6),smoothstep(.15,1.,h)*(1.-vAge*.6));
    gl_FragColor=vec4(c, vC.a*h*(1.6-.6*h)*.85); return; }
  else if(vK<3.5) a=(1.-smoothstep(0.,.12,abs(r-.85)));
  else { float e=abs(r-.85); a=(1.-smoothstep(0.,.035,e))+.25*(1.-smoothstep(0.,.14,e)); }
  gl_FragColor=vec4(vC.rgb, vC.a*a); }`;

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.p = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('ia', 3); this.B = mk('ib', 3); this.C = mk('icol', 4); this.M = mk('imisc', 3);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { tNoise: { value: noiseTexture() }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  put(x, y, z, bx, by, bz, r, g, b, a, s, rot, k) {
    const n = this.n; if (n >= this.max) return; this.n++;
    const A = this.A.array, B = this.B.array, C = this.C.array, M = this.M.array;
    A[n * 3] = x; A[n * 3 + 1] = y; A[n * 3 + 2] = z; B[n * 3] = bx; B[n * 3 + 1] = by; B[n * 3 + 2] = bz;
    C[n * 4] = r; C[n * 4 + 1] = g; C[n * 4 + 2] = b; C[n * 4 + 3] = a; M[n * 3] = s; M[n * 3 + 1] = rot; M[n * 3 + 2] = k;
  }
  flush(dt) {
    let m = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, a = p.a * Math.min(1, u * 12) * (1 - u * u);
      if (p.k === 4) this.put(p.x - p.vx * 0.04, p.y - p.vy * 0.04, p.z - p.vz * 0.04, p.x, p.y, p.z, p.r, p.g, p.b, a, s, 0, 4);
      else this.put(p.x, p.y, p.z, u, 0, 0, p.r, p.g, p.b, a, s, p.rot + p.t * 0.5, p.k);
      this.p[m++] = p;
    }
    this.p.length = m; this.g.instanceCount = this.n;
    for (const a of [this.A, this.B, this.C, this.M]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
}

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const C = new THREE.Color(), V = new THREE.Vector3();
const cache = new Map();
const rgb = c => { let v = cache.get(c); if (!v) { C.set(c); v = [C.r, C.g, C.b]; cache.set(c, v); } return v; };

export class FX {
  constructor(R) {
    this.R = R; this.k = R.q.fx;
    this.root = new THREE.Group(); R.scene.add(this.root);
    this.add = new Pool(Math.round(4000 * Math.max(0.4, this.k)), true); this.soft = new Pool(Math.round(1500 * Math.max(0.4, this.k)), false);
    this.root.add(this.soft.mesh, this.add.mesh);
    this.emitters = []; this.beams = [];
    this.makeMotes();
  }
  clear() { this.add.p.length = this.soft.p.length = 0; this.emitters = []; this.beams = []; }

  // immediate drawing, once per frame
  glow(p, color, size, i = 3, a = 1, k = 0) { const c = rgb(color); this.add.put(p[0], p[1], p[2], 0, 0, 0, c[0] * i, c[1] * i, c[2] * i, a, size, 0, k); }
  streak(a, b, color, w, i = 4, al = 1) { const c = rgb(color); this.add.put(a[0], a[1], a[2], b[0], b[1], b[2], c[0] * i, c[1] * i, c[2] * i, al, w, 0, 4); }
  line(a, b, color, w = 0.05, al = 1, glow = 0) { const c = rgb(color); (glow ? this.add : this.soft).put(a[0], a[1], a[2], b[0], b[1], b[2], c[0] * (glow || 1), c[1] * (glow || 1), c[2] * (glow || 1), al, w, 0, 5); }
  beam(a, b, color, w = 0.5, life = 0.3, streak = false) { this.beams.push({ a: [...a], b: [...b], color, w, life, t: 0, streak }); }

  emit(p, o) {
    const pool = o.soft ? this.soft : this.add; if (pool.p.length >= pool.max * 0.8) return;
    const c = rgb(o.color ?? 0xffffff), I = o.i ?? 1;
    pool.p.push({ x: p[0] + (o.j ? rnd(o.j) : 0), y: p[1] + (o.j ? rnd(o.j) : 0), z: p[2] + (o.j ? rnd(o.j) : 0), vx: o.v?.[0] || 0, vy: o.v?.[1] || 0, vz: o.v?.[2] || 0, t: 0, life: o.life || 1, s0: o.s0 ?? 0.5, s1: o.s1 ?? o.s0 ?? 0.5,
      r: c[0] * I, g: c[1] * I, b: c[2] * I, a: o.a ?? 1, drag: o.drag || 0, k: o.k || 0, rot: Math.random() * 6.28 });
  }
  burst(p, { n = 12, color = 0xffc080, i = 4, speed = 15, life = 0.5, size = 0.15, dir = null, k = 4 } = {}) {
    n = Math.ceil(n * this.k);
    for (let j = 0; j < n; j++) { const s = speed * (0.4 + Math.random() * 0.8); this.emit(p, { v: [(rnd() + (dir ? dir[0] : 0)) * s, (rnd() + (dir ? dir[1] : 0)) * s, (rnd() + (dir ? dir[2] : 0)) * s], color, i, life: life * (0.5 + Math.random()), s0: size * (0.6 + Math.random()), s1: size * 0.2, drag: 2, k }); }
  }
  puff(p, { n = 5, color = 0x8a7a68, size = 2, speed = 3, life = 1.2, a = 0.4, v = [0, 0, 0] } = {}) {
    n = Math.ceil(n * this.k);
    for (let j = 0; j < n; j++) this.emit(p, { soft: true, k: 1, j: size * 0.3, v: [v[0] + rnd(speed), v[1] + rnd(speed), v[2] + rnd(speed)], color, life: life * (0.7 + Math.random() * 0.6), s0: size * 0.5, s1: size * 1.6, a, drag: 1.5 });
  }
  flash(p, color, size = 2, life = 0.15, i = 4) { this.emit(p, { color, i, s0: size, s1: size * 1.3, life }); }
  wave(p, color, size = 8, life = 0.5, i = 3) { this.emit(p, { color, i, s0: size * 0.2, s1: size, life, k: 3 }); }
  explode(p, s = 1, color = 0xff8030) {
    this.flash(p, color, 6 * s, 0.25, 4); this.wave(p, color, 9 * s, 0.3, 0.4);
    for (let j = 0; j < 14 * this.k; j++) this.emit(p, { k: 2, v: [rnd(10 * s), rnd(10 * s), rnd(10 * s)], color: j % 3 ? color : 0xffa040, i: 3, life: 0.45 + Math.random() * 0.6, s0: 1.8 * s, s1: 4.5 * s, drag: 3 });
    this.burst(p, { n: 20, speed: 30 * s, life: 0.7, size: 0.15 * s });
    this.puff(p, { n: 6, color: 0x2a2420, size: 4 * s, speed: 5 * s, life: 2.2, a: 0.45 });
    this.R.flashLight(V.set(p[0], p[1], p[2]), color, 400 * s, 50 * s, 0.4);
  }
  emitter(kind, p, s = 1, color) { const e = { kind, p, s, color, acc: Math.random(), on: true }; this.emitters.push(e); return e; }

  makeMotes() {
    const n = Math.round(600 * Math.max(0.4, this.k)), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); g.instanceCount = n;
    this.mu = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uBox: { value: 80 }, uSize: { value: 0.04 } };
    this.motes = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.mu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 seed; uniform vec3 uCam,uVel,uDrift; uniform float uBox,uSize; varying float vA; varying vec2 vQ;
        void main(){ vec3 w=seed.xyz*uBox+uDrift*(.5+seed.w); vec3 rel=mod(w-uCam,uBox)-uBox*.5; vec3 p=uCam+rel;
          vec4 a=viewMatrix*vec4(p,1.); vec3 st=(viewMatrix*vec4(uVel,0.)).xyz*.02; float l=length(st); if(l<.08) st=vec3(0,.08,0)*(uSize/.04);
          vec3 s=normalize(cross(st,a.xyz)+1e-5); float sz=uSize*(.5+seed.w);
          a.xyz+=st*position.y+s*position.x*sz; vQ=position.xy; vA=(1.-smoothstep(uBox*.25,uBox*.5,length(rel)))*smoothstep(.5,3.,length(rel));
          gl_Position=projectionMatrix*a; }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; varying vec2 vQ; void main(){ gl_FragColor=vec4(uCol,(1.-abs(vQ.x))*vA*(.3+.7*(1.-vQ.y))); }' }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 15; this.root.add(this.motes);
  }
  setMotes(color, o = {}) {
    this.motes.visible = !!color; if (!color) return;
    this.mu.uCol.value.set(color).multiplyScalar(o.i ?? 0.6); this.mu.uBox.value = o.box || 80; this.mu.uSize.value = o.size || 0.05; this.wind = o.wind || [0.5, 0.2, 0.3];
  }

  update(dt, vel) {
    const cam = this.R.cam.position;
    if (this.motes.visible) { this.mu.uCam.value.copy(cam); this.mu.uVel.value.set(vel[0] - this.wind[0], vel[1] - this.wind[1], vel[2] - this.wind[2]); this.mu.uDrift.value.x += this.wind[0] * dt; this.mu.uDrift.value.y += this.wind[1] * dt; this.mu.uDrift.value.z += this.wind[2] * dt; }
    for (const e of this.emitters) {
      if (!e.on) continue;
      const d = Math.hypot(e.p[0] - cam.x, e.p[1] - cam.y, e.p[2] - cam.z); if (d > 600 + e.s * 300) continue;
      e.acc += dt * (e.kind === 'fire' ? 22 : e.kind === 'plume' ? 14 : 6) * Math.max(0.4, this.k);
      for (; e.acc > 1; e.acc--) {
        const s = e.s, dir = e.dir || [0, 1, 0];
        if (e.kind === 'fire') {
          this.emit(e.p, { k: 2, j: s * 0.5, v: [dir[0] * 3 * s + rnd(s), dir[1] * 3 * s + rnd(s), dir[2] * 3 * s + rnd(s)], color: e.color || 0xff6a20, i: s > 4 ? 1.5 : 2.4, life: 0.6 + Math.random() * 0.4, s0: s * 1.3, s1: s * 0.6 });
          if (Math.random() < 0.3) this.emit(e.p, { k: 4, j: s * 0.5, v: [dir[0] * 6 * s + rnd(3 * s), dir[1] * 6 * s + rnd(3 * s), dir[2] * 6 * s + rnd(3 * s)], color: 0xffa040, i: 4, life: 1.2, s0: s * 0.05, s1: s * 0.02 });
          if (Math.random() < 0.25) this.emit(e.p, { soft: true, k: 1, j: s * 0.5, v: [dir[0] * 4 * s + rnd(s), dir[1] * 4 * s + rnd(s), dir[2] * 4 * s + rnd(s)], color: 0x302a28, life: 3, s0: s, s1: s * 3.5, a: 0.35 });
        } else if (e.kind === 'plume') this.emit(e.p, { soft: true, k: 1, j: s * 0.3, v: [dir[0] * 6 * s + rnd(s), dir[1] * 6 * s + rnd(s), dir[2] * 6 * s + rnd(s)], color: e.color || 0xf0f0f0, life: 4, s0: s, s1: s * 4, a: 0.5, drag: 0.3 });
        else if (e.kind === 'smoke') this.emit(e.p, { soft: true, k: 1, j: s * 0.5, v: [dir[0] * s + rnd(s * 0.5), dir[1] * s + rnd(s * 0.5), dir[2] * s + rnd(s * 0.5)], color: e.color || 0x403830, life: 5, s0: s, s1: s * 4, a: 0.3 });
      }
    }
    this.beams = this.beams.filter(b => (b.t += dt) < b.life);
    for (const b of this.beams) { const k = 1 - b.t / b.life; if (b.streak) this.streak(b.a, b.b, b.color, b.w, 4, k); else this.line(b.a, b.b, b.color, b.w * k, k, 5); }
    this.soft.flush(dt); this.add.flush(dt);
  }
}
