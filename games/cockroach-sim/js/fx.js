// Pooled particles, ground decals and shock rings.
import * as THREE from 'three';
import { rng } from './tuning.js';

const _c = new THREE.Color();

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.i = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.s = new Float32Array(max);
    this.d = new Float32Array(max * 6); // life, max, size0, size1, grav, drag
    this.a = new Float32Array(max);
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 800 } },
      vertexShader: `attribute vec4 aC; attribute float aS; uniform float uScale; varying vec4 vC;
        void main(){ vC=aC; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(aS*uScale/max(-mv.z,.1),300.); vC.a*=smoothstep(.5,3.,-mv.z); }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float a=1.-d*d; gl_FragColor=vec4(vC.rgb, vC.a*a*a); }`,
    });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 8;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, col, alpha, grav, drag) {
    const i = this.i; this.i = (i + 1) % this.max;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.c[i * 4] = col.r; this.c[i * 4 + 1] = col.g; this.c[i * 4 + 2] = col.b; this.c[i * 4 + 3] = alpha; this.a[i] = alpha;
    const d = i * 6; this.d[d] = life; this.d[d + 1] = life; this.d[d + 2] = s0; this.d[d + 3] = s1; this.d[d + 4] = grav; this.d[d + 5] = drag;
    this.s[i] = s0;
  }
  update(dt) {
    const { p, v, c, s, d } = this;
    for (let i = 0; i < this.max; i++) {
      const k = i * 6; if (d[k] <= 0) continue;
      d[k] -= dt;
      if (d[k] <= 0) { s[i] = 0; c[i * 4 + 3] = 0; continue; }
      const t = 1 - d[k] / d[k + 1], dr = Math.exp(-d[k + 5] * dt), j = i * 3;
      v[j] *= dr; v[j + 1] = v[j + 1] * dr - d[k + 4] * dt; v[j + 2] *= dr;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      s[i] = d[k + 2] + (d[k + 3] - d[k + 2]) * t;
      c[i * 4 + 3] = this.a[i] * Math.min(1, t * 10) * (1 - t) ;
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.aC.needsUpdate = this.g.attributes.aS.needsUpdate = true;
  }
  clear() { this.d.fill(0); this.s.fill(0); this.c.fill(0); }
}

const DECAL_V = `varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const quad = () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
let QUAD;

// Ground telegraph. mode 0: filling disc, 1: lane strip, 2: soft ring marker.
export function decal(color, mode = 0, additive = false) {
  QUAD ||= quad();
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uCol: { value: new THREE.Color(color) }, uK: { value: 0 }, uA: { value: 1 }, uT: { value: 0 }, uAsp: { value: 1 } },
    vertexShader: DECAL_V,
    fragmentShader: `uniform vec3 uCol; uniform float uK,uA,uT,uAsp; varying vec2 vUv;
    void main(){ float a=0.; vec3 c=uCol;
    ${mode === 0 ? `float r=length(vUv); if(r>1.) discard; float an=atan(vUv.y,vUv.x);
      float rim=smoothstep(.93,.95,r)*smoothstep(1.,.97,r);
      float dash=step(.5,fract(an*3.8197+uT*.5))*smoothstep(.8,.82,r)*smoothstep(.87,.85,r);
      float fill=step(r,uK)*(.12+.25*r) + smoothstep(.05,0.,abs(r-uK))*.6;
      float hatch=.5+.5*step(.5,fract((vUv.x+vUv.y)*5.-uT));
      a=max(max(rim,dash*.7),max(fill,.08*hatch+.06));` : mode === 1 ? `vec2 q=vec2(vUv.x, (1.-vUv.y)*.5);
      float edge=smoothstep(.75,.95,abs(q.x));
      float chev=step(.55,fract(q.y*uAsp*.5 - abs(q.x)*.5 - uT*2.5));
      float fill=step(q.y,uK);
      a=(edge*.75 + chev*.28 + fill*.14)*smoothstep(1.,.8,q.y)*smoothstep(0.,.05,q.y);` : `float r=length(vUv); if(r>1.) discard;
      a=smoothstep(.035,0.,abs(r-.92))*.9 + smoothstep(.6,.92,r)*step(r,.92)*.18 + smoothstep(.1,0.,abs(r-fract(uT*.6)))*.4*(1.-fract(uT*.6));`}
    gl_FragColor=vec4(c, clamp(a,0.,1.)*uA); }`,
  });
  const o = new THREE.Mesh(QUAD, m); o.renderOrder = 4; o.frustumCulled = false;
  o.userData.u = m.uniforms;
  return o;
}

// Vertical beacon of light.
export function beacon(color, r = 4, h = 60) {
  const g = new THREE.CylinderGeometry(r, r, h, 24, 1, true).translate(0, h / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) }, uA: { value: 1 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); vF*=smoothstep(6.,30.,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA,uT; varying vec2 vUv; varying float vF;
      void main(){ float a=pow(1.-vUv.y,2.)*vF*vF; a*=.75+.25*sin(vUv.y*30.-uT*4.+vUv.x*12.566); gl_FragColor=vec4(uCol*a*uA,1.); }`,
  });
  const o = new THREE.Mesh(g, m); o.renderOrder = 7; o.userData.u = m.uniforms; return o;
}

export class Fx {
  constructor(scene, budget = 1) {
    this.scene = scene; this.budget = budget; this.r = rng(99);
    this.glow = new Pool(Math.round(900 * budget), true);
    this.dust = new Pool(Math.round(500 * budget), false);
    this.group = new THREE.Group(); this.group.add(this.dust.o, this.glow.o); scene.add(this.group);
    this.rings = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 } }, vertexShader: DECAL_V,
        fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main(){ float r=length(vUv); float a=smoothstep(.75,.96,r); a*=a*smoothstep(1.,.96,r); gl_FragColor=vec4(uCol*a*uA,1.); }` });
      const o = new THREE.Mesh(QUAD ||= quad(), m); o.visible = false; o.renderOrder = 7; this.group.add(o);
      this.rings.push({ o, t: 1, dur: 1, r0: 1, r1: 5 });
    }
    this.ri = 0;
  }
  setScale(s) { this.glow.m.uniforms.uScale.value = this.dust.m.uniforms.uScale.value = s; }
  clear() { this.glow.clear(); this.dust.clear(); for (const r of this.rings) { r.t = 1; r.o.visible = false; } }
  R(a = 1) { return (this.r() * 2 - 1) * a; }

  // o: { n, color, k, speed, up, life, size, grow, grav, drag, spread, alpha, dust, flat, dir }
  burst(x, y, z, o = {}) {
    const pool = o.dust ? this.dust : this.glow, n = Math.max(1, Math.round((o.n ?? 12) * this.budget));
    _c.set(o.color ?? 0xffc060).multiplyScalar(o.k ?? (o.dust ? 1 : 3));
    const sp = o.speed ?? 10, life = o.life ?? 0.6, size = o.size ?? 0.5, spread = o.spread ?? 0.5;
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283, e = o.flat ? this.r() * 0.25 : this.r() * 1.4, v = sp * (0.4 + this.r() * 0.8);
      let vx = Math.cos(a) * Math.cos(e) * v, vz = Math.sin(a) * Math.cos(e) * v, vy = Math.sin(e) * v + (o.up ?? 0);
      if (o.dir) { vx = vx * 0.4 + o.dir[0] * v; vy = vy * 0.4 + o.dir[1] * v; vz = vz * 0.4 + o.dir[2] * v; }
      const d = spread * Math.sqrt(this.r()), s = size * (0.6 + this.r() * 0.8);
      pool.add(x + Math.cos(a) * d, y + this.r() * (o.tall ?? 0.2), z + Math.sin(a) * d, vx, vy, vz, life * (0.6 + this.r() * 0.7), s, s * (o.grow ?? 0.2), _c, o.alpha ?? 1, o.grav ?? 20, o.drag ?? 2);
    }
  }
  ring(x, y, z, { color = 0xffc060, k = 2, r0 = 1, r1 = 10, dur = 0.5 } = {}) {
    const r = this.rings[this.ri++ % this.rings.length];
    Object.assign(r, { t: 0, dur, r0, r1 });
    r.o.position.set(x, y + 0.3, z); r.o.material.uniforms.uCol.value.set(color).multiplyScalar(k); r.o.visible = true; r.o.scale.setScalar(r0);
  }
  update(dt) {
    this.glow.update(dt); this.dust.update(dt);
    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t = Math.min(1, r.t + dt / r.dur);
      const e = 1 - (1 - r.t) ** 3;
      r.o.scale.setScalar(r.r0 + (r.r1 - r.r0) * e); r.o.material.uniforms.uA.value = 1 - r.t;
      if (r.t >= 1) r.o.visible = false;
    }
  }
}
