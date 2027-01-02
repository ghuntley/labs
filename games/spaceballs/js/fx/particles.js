// Particles, beams, lightning, telegraphs and weather.
import * as THREE from '../gfx/three.js';
import { U, noiseTexture } from '../gfx/materials.js';

const PVERT = `attribute vec3 ipos; attribute vec4 icol; attribute vec3 imisc; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ vUv=position.xy; vC=icol; vK=imisc.z; vSeed=imisc.y*7.;
  float s=sin(imisc.y), c=cos(imisc.y); vec2 q=mat2(c,s,-s,c)*position.xy;
  vec4 mv=imisc.z>3.5 ? viewMatrix*vec4(ipos+vec3(q.x,0.,-q.y)*imisc.x,1.) : viewMatrix*vec4(ipos,1.); if(imisc.z<3.5) mv.xy+=q*imisc.x; gl_Position=projectionMatrix*mv; }`;
const PFRAG = `uniform sampler2D tNoise; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ float r=length(vUv); if(r>1.) discard; float a;
  if(vK<.5) a=pow(1.-r,2.);
  else if(vK<1.5){ float n=texture2D(tNoise,vUv*.25+vSeed).r; a=smoothstep(1.,.2,r+(n-.5)*.9)*.8; }
  else if(vK<2.5){ float n=texture2D(tNoise,vUv*.3+vec2(vSeed,-uTime*.8)).g; a=smoothstep(1.,.1,r+(n-.5)*1.1); }
  else { float e=abs(r-.8); a=smoothstep(.07,0.,e)*.8+smoothstep(.2,0.,e)*.3; }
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
  wave(p, color, size = 4, life = 0.5, i = 3, flat = false) { this.emit(p.x, p.y, p.z, { color, i, s0: size * 0.2, s1: size, life, k: flat ? 4 : 3 }); }
  explode(p, s = 1, color = 0xff8030) {
    this.glowAt(p, color, 5 * s, 0.35, 6); this.wave(p, color, 8 * s, 0.5);
    for (let j = 0; j < 14 * this.k; j++) this.emit(p.x, p.y, p.z, { k: 2, vx: rnd(6 * s), vy: rnd(6 * s), vz: rnd(6 * s), color, i: 3, life: 0.5 + Math.random() * 0.6, s0: 1.2 * s, s1: 3 * s, drag: 3 });
    this.burst(p, { n: 24, speed: 16 * s, life: 0.8, size: 0.12 * s, grav: 2 });
    this.puff(p, { n: 6, color: 0x201c1a, size: 3 * s, speed: 3 * s, life: 2, a: 0.5 });
    this.R.flashLight(p, color, 60 * s, 30 * s, 0.4);
  }
  beam(a, b, color = 0x60c0ff, w = 0.05, life = 0.12, i = 5) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); m.renderOrder = 21;
    this.root.add(m); this.temp.push({ o: m, t: 0, life, w });
  }
  // A forked discharge: a fractal path drawn as a soft ribbon with a white-hot core.
  bolt(a, b, color = 0x90a0ff, w = 0.08, life = 0.25, jag = 0.12) {
    const len = a.distanceTo(b), cam = this.R.cam.position, pos = [], att = [], idx = [];
    const d = new THREE.Vector3(), side = new THREE.Vector3(), off = new THREE.Vector3();
    const path = (p, q, depth, amp) => {
      let P = [p.clone(), q.clone()]; const ax = q.clone().sub(p).normalize();
      for (let l = 0; l < depth; l++, amp *= 0.55) {
        const N = [P[0]];
        for (let i = 1; i < P.length; i++) {
          off.set(rnd(), rnd(), rnd()); off.addScaledVector(ax, -off.dot(ax)).normalize().multiplyScalar(amp * (0.3 + Math.random() * 0.7));
          N.push(P[i - 1].clone().lerp(P[i], 0.5).add(off), P[i]);
        }
        P = N;
      }
      return P;
    };
    const strip = (P, W, taper, gain) => {
      const base = pos.length / 3;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], u = i / (P.length - 1), far = p.distanceTo(cam);
        d.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]);
        side.subVectors(cam, p).cross(d).normalize();
        // never thinner than a pixel or two, never a slab across the lens
        const r = Math.min(Math.max(W * (1 - taper * u), far * 0.006), far * 0.05) * 3;
        const k = gain * (1 - taper * u * 0.8) * Math.min(1, Math.max(0, (far - 1) / 5));
        pos.push(p.x - side.x * r, p.y - side.y * r, p.z - side.z * r, p.x + side.x * r, p.y + side.y * r, p.z + side.z * r);
        att.push(-1, k, 1, k);
        if (i) { const j = base + i * 2; idx.push(j - 2, j - 1, j + 1, j - 2, j + 1, j); }
      }
    };
    const main = path(a, b, 6, len * jag * 0.9);
    strip(main, w, 0, 1);
    const dir = b.clone().sub(a).normalize(), forks = this.k < 0.6 ? 3 : 6;
    for (let f = 0; f < forks; f++) {
      const from = main[Math.floor(main.length * (0.1 + 0.7 * Math.random()))], l = len * (0.12 + Math.random() * 0.2);
      const to = from.clone().addScaledVector(dir.clone().add(new THREE.Vector3(rnd(0.9), rnd(0.5), rnd(0.9))).normalize(), l);
      const br = path(from, to, 4, l * 0.16); strip(br, w * 0.6, 0.9, 0.6);
      if (f % 2 === 0) { const m = br[8], e = m.clone().addScaledVector(to.clone().sub(from).normalize().add(new THREE.Vector3(rnd(), rnd(0.5), rnd())).normalize(), l * 0.45); strip(path(m, e, 3, l * 0.08), w * 0.4, 0.9, 0.4); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(att, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
      vertexShader: 'attribute vec2 edge; varying vec2 vE; void main(){ vE=edge; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vE;
        void main(){ float x=abs(vE.x); float core=smoothstep(.3,0.,x), halo=pow(1.-x,3.);
          gl_FragColor=vec4((mix(uC,vec3(1.),.6)*core*7.+uC*halo*1.6)*vE.y*uA,1.); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 21; this.root.add(m); this.temp.push({ o: m, t: 0, life, own: true, arc: Math.random() * 10 });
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
            else { float r=length(vP); if(r>1.) discard; a=smoothstep(.93,.98,r)*.7+ (1.-r)*.15 + .06*sin(r*18.-uTime*4.); }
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
  emitter(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color, acc: Math.random() }); }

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
          vA=smoothstep(B*.5,B*.3,d)*smoothstep(.3,1.5,d); if(abs(uS.z)<.5) vA*=.5+.5*sin(uTime*2.+seed.w*50.);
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
      const dx = e.x - cam.x, dz = e.z - cam.z; if (dx * dx + dz * dz > (e.s > 3 ? 250000 : 6400)) continue;
      const rate = { fire: 26, smoke: 4, embers: 6, mist: 2, sparkle: 8 }[e.kind] * this.k;
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const s = e.s;
        if (e.kind === 'fire') {
          this.emit(e.x + rnd(0.25 * s), e.y, e.z + rnd(0.25 * s), { k: 2, color: e.color ?? (Math.random() < 0.5 ? 0xff6a18 : 0xffa040), i: 2.6, vy: (1.2 + Math.random()) * s, vx: rnd(0.2), vz: rnd(0.2), life: 0.5 + Math.random() * 0.4, s0: 0.38 * s, s1: 0.08 * s, fin: 6 });
          if (Math.random() < 0.12) this.emit(e.x, e.y + 0.3, e.z, { color: 0xff8030, i: 5, vx: rnd(0.8), vy: 2 + Math.random() * 2, vz: rnd(0.8), life: 1.5, s0: 0.025 * Math.max(1, s * 0.6), s1: 0 });
          if (Math.random() < 0.1) this.emit(e.x, e.y + s, e.z, { soft: true, k: 1, color: 0x18161a, a: 0.3, vx: 0.4, vy: 1.5 * s, life: 3, s0: 0.4 * s, s1: 1.6 * s, fin: 4, spin: 0.3 });
        } else if (e.kind === 'smoke') this.emit(e.x + rnd(s), e.y, e.z + rnd(s), { soft: true, k: 1, color: e.color ?? 0x1c1a1a, a: 0.45, vx: 1.5 * s * 0.3, vy: 2.5 * s * 0.5 + 1, life: 7, s0: 1.5 * s, s1: 6 * s, fin: 5, spin: 0.1 });
        else if (e.kind === 'mist') this.emit(e.x + rnd(4 * s), e.y, e.z + rnd(4 * s), { soft: true, k: 1, color: e.color ?? 0x8090a0, a: 0.12, vx: 0.5, life: 6, s0: 3 * s, s1: 5 * s, fin: 3 });
        else this.emit(e.x + rnd(s), e.y + rnd(s), e.z + rnd(s), { color: e.color ?? 0xffc060, i: 4, vy: 0.4 + Math.random() * 0.5, vx: rnd(0.2), life: 1.6, s0: 0.04, s1: 0, fin: 4 });
      }
    }
    this.add.update(dt); this.soft.update(dt);
    this.temp = this.temp.filter(t => { t.t += dt; const u = t.t / t.life; if (u >= 1) { this.drop(t); return false; } t.o.material.opacity = 1 - u; if (t.arc !== undefined) t.o.material.uniforms.uA.value = (1 - u * u) * (0.65 + 0.35 * Math.sin(t.t * 70 + t.arc)); if (t.w) t.o.scale.x = t.o.scale.y = t.w * (1 - u * 0.7); return true; });
    for (const [id, d] of this.decals) { if (!d.live) { this.dropDecal(d); this.decals.delete(id); } else d.live = false; }
  }
}
