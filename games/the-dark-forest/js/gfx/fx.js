// Particles, beams, lightning, telegraphs and weather.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';

const PVERT = `attribute vec3 ipos; attribute vec4 icol; attribute vec3 imisc; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ vUv=position.xy; vC=icol; vK=imisc.z; vSeed=imisc.y*7.;
  float s=sin(imisc.y), c=cos(imisc.y); vec2 q=mat2(c,s,-s,c)*position.xy;
  vec4 mv=viewMatrix*vec4(ipos,1.); float sz=imisc.x;
  if(imisc.z>2.5){ float lim=max(-mv.z,.1)*.32; vC.a*=clamp(lim/max(sz,.001),.25,1.); sz=min(sz,lim*1.3); } // rings never swallow the view
  mv.xy+=q*sz; gl_Position=projectionMatrix*mv; }`;
const PFRAG = `uniform sampler2D tNoise; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ float r=length(vUv); if(r>1.) discard; float a;
  if(vK<.5) a=(1.-r)*(1.-r);
  else if(vK<1.5){ float n=texture2D(tNoise,vUv*.25+vSeed).r; a=(1.-smoothstep(.2,1.,r+(n-.5)*.9))*.8; }
  else if(vK<2.5){ float n=texture2D(tNoise,vUv*.3+vec2(vSeed,-uTime*.8)).g; a=(1.-smoothstep(.1,1.,r+(n-.5)*1.1)); }
  else { float e=r-.86; a=e>0.?(1.-smoothstep(0.,.05,e)):exp(e*30.)*.6; }
  gl_FragColor=vec4(vC.rgb, vC.a*a); }`;

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.p = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('ipos', 3); this.C = mk('icol', 4); this.M = mk('imisc', 3);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, uniforms: { tNoise: { value: noiseTexture() }, uTime: U.uTime }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  add(o) { if (this.p.length < this.max) this.p.push(o); }
  update(dt) {
    const A = this.A.array, C = this.C.array, M = this.M.array; let n = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.t / p.life;
      A[n * 3] = p.x; A[n * 3 + 1] = p.y; A[n * 3 + 2] = p.z;
      C[n * 4] = p.r; C[n * 4 + 1] = p.g; C[n * 4 + 2] = p.b; C[n * 4 + 3] = p.a * Math.min(1, u * (p.fin || 20)) * (1 - u * u);
      M[n * 3] = p.s0 + (p.s1 - p.s0) * u; M[n * 3 + 1] = p.rot + p.t * p.spin; M[n * 3 + 2] = p.k;
      this.p[n++] = p;
    }
    this.p.length = n; this.g.instanceCount = n;
    for (const a of [this.A, this.C, this.M]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const C = new THREE.Color();

export class FX {
  constructor(R) {
    this.R = R; this.k = R.q.fx;
    this.root = new THREE.Group(); R.scene.add(this.root);
    this.add = new Pool(Math.round(3000 * Math.max(0.4, this.k)), true); this.soft = new Pool(Math.round(1200 * Math.max(0.4, this.k)), false);
    this.root.add(this.soft.mesh, this.add.mesh);
    this.temp = []; this.emitters = [];
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    this.decals = new Map();
  }
  clear() { this.add.p.length = this.soft.p.length = 0; for (const t of this.temp) this.drop(t); this.temp = []; this.emitters = []; this.setWeather(null); for (const d of this.decals.values()) this.dropDecal(d); this.decals.clear(); }
  drop(t) { this.root.remove(t.o); t.o.material.dispose(); if (t.own) t.o.geometry.dispose(); }

  emit(x, y, z, o = {}) {
    C.set(o.color ?? 0xffffff); const I = o.i ?? 1;
    (o.soft ? this.soft : this.add).add({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: 0, life: o.life || 1, s0: o.s0 ?? 0.1, s1: o.s1 ?? o.s0 ?? 0.1, r: C.r * I, g: C.g * I, b: C.b * I, a: o.a ?? 1, drag: o.drag || 0, grav: o.grav || 0, rot: Math.random() * 6, spin: o.spin || 0, k: o.k || 0, fin: o.fin });
  }
  burst(p, { n = 12, color = 0xffc080, i = 4, speed = 6, life = 0.4, size = 0.06, grav = 9, dir, up = 0.3 } = {}) {
    n = Math.ceil(n * this.k);
    for (let j = 0; j < n; j++) {
      const s = speed * (0.4 + Math.random() * 0.8);
      this.emit(p.x, p.y, p.z, { vx: (rnd() + (dir?.x || 0) * 1.5) * s, vy: (rnd() + up + (dir?.y || 0)) * s, vz: (rnd() + (dir?.z || 0) * 1.5) * s, color, i, life: life * (0.5 + Math.random()), s0: size * (0.6 + Math.random()), s1: 0, grav, drag: 2.5 });
    }
  }
  puff(p, { n = 5, color = 0x8a7a68, size = 0.5, speed = 1.5, life = 1, a = 0.35, up = 0.5 } = {}) {
    n = Math.ceil(n * this.k);
    for (let j = 0; j < n; j++) this.emit(p.x + rnd(0.2), p.y, p.z + rnd(0.2), { soft: true, k: 1, vx: rnd(speed), vy: Math.random() * up, vz: rnd(speed), color, life: life * (0.7 + Math.random() * 0.6), s0: size * 0.5, s1: size * 1.6, a, drag: 2, spin: rnd(), fin: 8 });
  }
  glowAt(p, color, size = 1, life = 0.15, i = 4) { this.emit(p.x, p.y, p.z, { color, i, s0: size, s1: size * 1.3, life }); }
  wave(p, color, size = 4, life = 0.5, i = 3) { this.emit(p.x, p.y, p.z, { color, i, s0: size * 0.2, s1: size, life, k: 3 }); }
  explode(p, s = 1, color = 0xff8030) {
    this.glowAt(p, color, 5 * s, 0.35, 6); this.wave(p, color, 8 * s, 0.5);
    for (let j = 0; j < 14 * this.k; j++) this.emit(p.x, p.y, p.z, { k: 2, vx: rnd(6 * s), vy: rnd(6 * s), vz: rnd(6 * s), color, i: 3, life: 0.5 + Math.random() * 0.6, s0: 1.2 * s, s1: 3 * s, drag: 3 });
    this.burst(p, { n: 24, speed: 16 * s, life: 0.8, size: 0.12 * s, grav: 2 });
    this.puff(p, { n: 6, color: 0x201c1a, size: 3 * s, speed: 3 * s, life: 2, a: 0.5 });
    this.R.flashLight(p, color, 60 * s, 30 * s, 0.4);
  }
  // A blast in vacuum: a white core, a rolling fireball and sparks thrown straight out.
  nova(p, s = 20, color = 0xff8a30, big = false) {
    const L = big ? 2.2 : 1;
    this.emit(p.x, p.y, p.z, { color: 0xffe8c8, i: big ? 5 : 7, s0: s * 1.2, s1: s * 2.0, life: 0.3 * L });
    this.emit(p.x, p.y, p.z, { color, i: big ? 1.6 : 2.6, s0: s * 1.1, s1: s * 3.0, life: 1.0 * L });
    if (big) { this.wave(p, color, s * 4, 1.2, 1.1); this.emit(p.x, p.y, p.z, { color: 0xff4010, i: 0.9, s0: s * 1.5, s1: s * 3, life: 5, fin: 3 }); }
    const n = Math.ceil((big ? 20 : 7) * this.k);
    for (let j = 0; j < n; j++) this.emit(p.x, p.y, p.z, { k: 2, vx: rnd(s * 1.8), vy: rnd(s * 1.8), vz: rnd(s * 1.8), color: j % 4 === 0 ? 0xffd080 : j % 4 === 1 ? 0xff5018 : color, i: big ? 2.0 : 2.6, life: (0.6 + Math.random() * 0.7) * L, s0: s * 0.4, s1: s * 1.1, drag: 2.2, spin: rnd() });
    this.burst(p, { n: big ? 30 : 14, color: 0xffc080, i: 5, speed: s * 4, life: 1 * L, size: s * 0.05, grav: 0, up: 0 });
    if (big) this.R.flashLight(new THREE.Vector3(p.x, p.y, p.z), color, s * s * 6, s * 14, 1.2);
  }
  // What is left glowing after a warship dies.
  embers(p, s = 30) {
    const n = Math.ceil(16 * this.k);
    for (let j = 0; j < n; j++) this.emit(p.x + rnd(s * 0.5), p.y + rnd(s * 0.5), p.z + rnd(s * 0.5), { vx: rnd(s), vy: rnd(s), vz: rnd(s), color: j % 2 ? 0xff6020 : 0xffa040, i: 4, life: 3 + Math.random() * 3, s0: s * 0.07, s1: s * 0.02, drag: 0.8 });
    for (let j = 0; j < 4; j++) this.emit(p.x + rnd(s * 0.6), p.y + rnd(s * 0.4), p.z + rnd(s * 0.6), { k: 1, color: 0xc03810, i: 0.5, a: 0.6, vx: rnd(s * 0.2), vy: rnd(s * 0.2), vz: rnd(s * 0.2), life: 7, s0: s, s1: s * 2.4, fin: 4, spin: rnd(0.2) });
  }
  beam(a, b, color = 0x60c0ff, w = 0.05, life = 0.12, i = 5) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); m.renderOrder = 21;
    this.root.add(m); this.temp.push({ o: m, t: 0, life, w });
  }
  bolt(a, b, color = 0x90a0ff, w = 0.08, life = 0.25, jag = 0.12) {
    const len = a.distanceTo(b), N = 14, pts = [];
    for (let i = 0; i <= N; i++) { const p = a.clone().lerp(b, i / N); if (i && i < N) p.add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(len * jag * 0.5)); pts.push(p); }
    const pos = [], cam = this.R.cam.position, side = new THREE.Vector3(), d = new THREE.Vector3();
    const strip = (P, W) => { for (let i = 0; i < P.length - 1; i++) { d.subVectors(P[i + 1], P[i]); side.subVectors(cam, P[i]).cross(d).normalize().multiplyScalar(W);
      const p = P[i], q = P[i + 1]; pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z, q.x + side.x, q.y + side.y, q.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z, q.x + side.x, q.y + side.y, q.z + side.z, q.x - side.x, q.y - side.y, q.z - side.z); } };
    strip(pts, w);
    for (let k = 0; k < 3; k++) { let p = pts[3 + k * 3].clone(); const br = [p]; const dir = b.clone().sub(a).multiplyScalar(0.05).add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(len * 0.06)); for (let i = 0; i < 5; i++) { p = p.clone().add(dir).add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(len * 0.02)); br.push(p); } strip(br, w * 0.5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; this.root.add(m); this.temp.push({ o: m, t: 0, life, own: true });
  }

  // Ground telegraphs keyed by id; call each frame they live.
  decal(id, x, y, z, r, fill, color = 0xff3020, shape = 0, yaw = 0, len = 1) {
    let d = this.decals.get(id);
    if (!d) {
      const m = new THREE.Mesh(this.quad ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4,
        uniforms: { uC: { value: new THREE.Color() }, uF: { value: 0 }, uS: { value: shape }, uTime: U.uTime, uA: { value: 1 } },
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uF,uS,uTime,uA;
          void main(){ float a;
            if(uS<.5){ float r=length(vP); if(r>1.) discard; float ang=atan(vP.y,vP.x);
              a=smoothstep(.92,.97,r)*.9 + step(r,uF)*.16 + .05 + step(.5,fract(ang*3.82+uTime*.5))*smoothstep(.78,.8,r)*step(r,.86)*.6; }
            else if(uS<1.5){ float e=abs(vP.x); float v=vP.y*.5+.5; a=smoothstep(.88,.97,e)*.8+step(v,uF)*.15+.05+step(.7,fract(v*6.-abs(vP.x)*.8-uTime*2.))*.15; }
            else if(uS<3.) { float r=length(vP); if(r>1.) discard; a=smoothstep(.93,.98,r)*.7+ (1.-r)*.15 + .06*sin(r*18.-uTime*4.); }
            else { float r=length(vP); if(r>1.) discard; float ang=atan(vP.y,vP.x); a=smoothstep(.975,.99,r)*.8+smoothstep(.8,1.,r)*.12+step(.6,fract(ang*9.55+uTime*.1))*smoothstep(.94,.95,r)*step(r,.965)*.4; }
            gl_FragColor=vec4(uC*a*uA,1.); }`,
      }));
      m.renderOrder = 5; this.root.add(m); d = { m }; this.decals.set(id, d);
    }
    d.live = true; d.m.position.set(x, y + 0.08, z); d.m.rotation.y = yaw;
    if (shape === 1) d.m.scale.set(r, 1, len / 2); else d.m.scale.set(r, 1, r);
    d.m.material.uniforms.uC.value.set(color); d.m.material.uniforms.uF.value = fill; d.m.material.uniforms.uS.value = shape;
    return d.m;
  }
  dropDecal(d) { this.root.remove(d.m); d.m.material.dispose(); }

  // Continuous emitters: fire, smoke, embers.
  emitter(kind, x, y, z, s = 1, color) { const e = { kind, x, y, z, s, color, acc: Math.random() }; this.emitters.push(e); return e; }

  setWeather(kind, o = {}) {
    if (this.weather) { this.root.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather = null; }
    this.storm = kind === 'storm';
    if (!kind) return;
    const W = { rain: [5000, 0x9aa8c0, 0.012, 0.5, -22, 0.35], storm: [7000, 0x9aa8c0, 0.014, 0.6, -26, 0.4], snow: [4000, 0xffffff, 0.035, 0.035, -1.6, 0.8], ash: [1500, 0x777070, 0.03, 0.03, -0.8, 0.7],
      embers: [700, 0xff7020, 0.03, 0.03, 1.2, 4], motes: [500, 0xffe0a0, 0.025, 0.025, 0.1, 2], fireflies: [260, 0xc0ff80, 0.05, 0.05, 0.05, 5], dust: [900, 0xd0b090, 0.025, 0.025, 0.1, 0.5],
      petals: [500, 0xffc0d0, 0.04, 0.04, -0.9, 0.9], bubbles: [600, 0xa0e0ff, 0.03, 0.03, 1.5, 1.2], data: [1200, 0x40c0ff, 0.05, 0.4, 6, 3], gossamer: [200, 0xa0e0ff, 0.09, 0.09, 0.1, 3] }[kind];
    if (!W) return;
    const [n0, color, w, h, vy, I] = W, n = Math.round(n0 * Math.max(0.3, this.k)), box = kind === 'data' || kind === 'bubbles' ? 80 : 36;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); g.instanceCount = n;
    const glow = I > 1;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(o.color ?? color).multiplyScalar(glow ? I : 1) }, uA: { value: glow ? 1 : I }, uS: { value: new THREE.Vector4(w, h, vy, box) }, uWind: { value: new THREE.Vector2(o.wind ?? (kind === 'storm' ? 6 : kind === 'dust' ? 5 : 0.6), 0.4) } },
      vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec4 uS; uniform vec2 uWind; varying vec2 vUv; varying float vA;
        void main(){ vUv=position.xy; float B=uS.w; vec3 p=seed.xyz*B; float sp=.7+seed.w*.6;
          p.y+=uTime*uS.z*sp; p.xz+=uWind*uTime*sp; if(abs(uS.z)<5.) p.xz+=vec2(sin(uTime*.7+seed.w*30.),cos(uTime*.6+seed.x*30.))*.6;
          p=cameraPosition+mod(p-cameraPosition+B*.5,B)-B*.5;
          vec4 mv=viewMatrix*vec4(p,1.); float d=-mv.z;
          vA=(1.-smoothstep(B*.3,B*.5,d))*smoothstep(.3,1.5,d); if(abs(uS.z)<.5) vA*=.5+.5*sin(uTime*2.+seed.w*50.);
          vec2 q=position.xy*uS.xy*(.7+seed.w*.6)*max(1.,d*.08);
          if(uS.y>uS.x*2.){ vec3 v=(viewMatrix*vec4(uWind.x,uS.z,uWind.y,0.)).xyz; vec2 ax=normalize(v.xy+1e-4); mv.xy+=ax*q.y+vec2(-ax.y,ax.x)*q.x; } else mv.xy+=q;
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform vec3 uC; uniform float uA; varying vec2 vUv; varying float vA; void main(){ float a=max(1.-length(vUv),0.); gl_FragColor=vec4(uC,a*vA*uA); }',
    });
    this.weather = new THREE.Mesh(g, mat); this.weather.frustumCulled = false; this.weather.renderOrder = 15; this.root.add(this.weather);
  }

  update(dt) {
    const cam = this.R.cam.position;
    for (const e of this.emitters) {
      if (e.off) continue;
      const dx = e.x - cam.x, dz = e.z - cam.z; if (dx * dx + dz * dz > (e.s >= 2 ? 250000 : 6400)) continue;
      if (e.kind === 'weld' && Math.sin(this.R.time * 1.3 + e.z) < 0.1) continue;
      const rate = ({ fire: 26, smoke: 4, embers: 6, mist: 2, sparkle: 8, weld: 30 }[e.kind] || 6) * this.k;
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const s = e.s;
        if (e.kind === 'fire') {
          this.emit(e.x + rnd(0.25 * s), e.y, e.z + rnd(0.25 * s), { k: 2, color: e.color ?? (Math.random() < 0.5 ? 0xff6a18 : 0xffa040), i: 2.6, vy: (1.2 + Math.random()) * s, vx: rnd(0.2), vz: rnd(0.2), life: 0.5 + Math.random() * 0.4, s0: 0.38 * s, s1: 0.08 * s, fin: 6 });
          if (Math.random() < 0.12) this.emit(e.x, e.y + 0.3, e.z, { color: 0xff8030, i: 5, vx: rnd(0.8), vy: 2 + Math.random() * 2, vz: rnd(0.8), life: 1.5, s0: 0.025 * Math.max(1, s * 0.6), s1: 0 });
          if (Math.random() < 0.1) this.emit(e.x, e.y + s, e.z, { soft: true, k: 1, color: 0x18161a, a: 0.3, vx: 0.4, vy: 1.5 * s, life: 3, s0: 0.4 * s, s1: 1.6 * s, fin: 4, spin: 0.3 });
        } else if (e.kind === 'weld') {
          this.emit(e.x, e.y, e.z, { color: 0xffb060, i: 6, vx: rnd(2) + 1, vy: rnd(1.5), vz: rnd(2), grav: 9, life: 0.6 + Math.random() * 0.8, s0: 0.07 * s, s1: 0.02 });
          if (Math.random() < 0.3) this.emit(e.x, e.y, e.z, { color: 0x90b8ff, i: 5, life: 0.08, s0: 0.9 * s });
        } else if (e.kind === 'smoke') this.emit(e.x + rnd(s), e.y, e.z + rnd(s), { soft: true, k: 1, color: e.color ?? 0x1c1a1a, a: 0.45, vx: 1.5 * s * 0.3, vy: 2.5 * s * 0.5 + 1, life: 7, s0: 1.5 * s, s1: 6 * s, fin: 5, spin: 0.1 });
        else if (e.kind === 'mist') this.emit(e.x + rnd(4 * s), e.y, e.z + rnd(4 * s), { soft: true, k: 1, color: e.color ?? 0x8090a0, a: 0.12, vx: 0.5, life: 6, s0: 3 * s, s1: 5 * s, fin: 3 });
        else this.emit(e.x + rnd(s), e.y + rnd(s), e.z + rnd(s), { color: e.color ?? 0xffc060, i: 4, vy: 0.4 + Math.random() * 0.5, vx: rnd(0.2), life: 1.6, s0: 0.04, s1: 0, fin: 4 });
      }
    }
    this.add.update(dt); this.soft.update(dt);
    this.temp = this.temp.filter(t => { t.t += dt; const u = t.t / t.life; if (u >= 1) { this.drop(t); return false; } t.o.material.opacity = 1 - u; if (t.w) t.o.scale.x = t.o.scale.y = t.w * (1 - u * 0.7); return true; });
    for (const [id, d] of this.decals) { if (!d.live) { this.dropDecal(d); this.decals.delete(id); } else d.live = false; }
  }
}
