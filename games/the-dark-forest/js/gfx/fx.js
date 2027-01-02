// Particles, beams, lightning, telegraphs and weather.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';
import { AIR, AIR_GLSL, loadAir, lightAir, makeWeather } from '../areas/space/air.js';

// kinds: 0 glow, 1 smoke or dust, 2 fire, 3 ring, 4 spark drawn out along its flight, 5 a tongue of flame
const PVERT = `attribute vec3 ipos; attribute vec4 icol; attribute vec4 imisc; attribute vec4 iext; uniform float uPix;
varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying vec3 vLamp;
${AIR_GLSL}
void main(){ vUv=position.xy; vC=icol; float k=imisc.z, sz=imisc.x; vK=vec4(k,imisc.w,iext.x,iext.y); vLamp=vec3(0.);
  vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 tc=cameraPosition-ipos; float d=max(length(tc),1e-3); tc/=d; vec3 w;
  float s=sin(imisc.y), c=cos(imisc.y); vec3 r=R*c+Up*s, u=Up*c-R*s;
  vL=vec3(dot(uKeyD,r),dot(uKeyD,u),dot(uKeyD,tc));
  if(k>3.5&&k<4.5){ vec3 vel=iext.xyz; float px=d*uPix, wd=max(sz,px*.8); vC.a*=min(1.,sz/wd+.3);
    vec3 ax=vel*iext.w; float l=length(ax); vec3 dir=l>1e-5?ax/l:Up; vec3 sd=cross(dir,tc); float sl=length(sd); sd=sl>1e-3?sd/sl:R;
    vec3 up=normalize(cross(tc,sd)); w=ipos+ax*(position.y*.5-.5)+sd*position.x*wd+up*position.y*wd; }
  else if(k>4.5){ vec3 sd=normalize(vec3(R.x,0.,R.z)+1e-5); w=ipos+sd*position.x*sz+vec3(0.,(position.y+1.)*sz*1.1,0.)+tc*sz*.3; vLamp=vec3(0.); }
  else {
    if(k>2.5){ float lim=d*.32; vC.a*=clamp(lim/max(sz,.001),.25,1.); sz=min(sz,lim*1.3); } // rings never swallow the view
    else if(k>.5){ vC.a*=smoothstep(sz*.3,sz*1.3,d); if(k<1.5) vLamp=lamps(ipos); }
    w=ipos+(r*position.x+u*position.y)*sz+(k>.5&&k<2.5?tc*min(sz*.4,d*.5):vec3(0.)); }
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const PFRAG = `uniform sampler2D tNoise,tVapour,tBurst,tFlame; uniform float uTime,uReady; varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying vec3 vLamp;
${AIR_GLSL}
vec3 frame(sampler2D t,float f,float rows,vec2 uv){ return texture2D(t,(vec2(mod(f,8.),rows-1.-floor(f/8.))+uv)/vec2(8.,rows)).rgb; }
vec3 tinted(float t,vec3 c){ float I=max(max(c.r,c.g),max(c.b,1e-3)); vec3 h=c/I; float warm=smoothstep(.2,.5,h.r-h.b);
  t=clamp(t,0.,1.2); vec3 f=mix(vec3(.7,.04,.0),vec3(1.,.22,.01),smoothstep(.1,.5,t)); f=mix(f,vec3(1.,.5,.08),smoothstep(.45,.85,t)); f=mix(f,vec3(1.,.78,.45),smoothstep(.85,1.2,t));
  return mix(h*t*t*3.,f*(t*t*2.6+t*.15),warm)*I*.5*uExpI; }
void main(){ float r=length(vUv), k=vK.x, u=vK.y; vec2 uv=(vUv*.5+.5)*.97+.015; vec3 c=vC.rgb; float a;
  if(k<.5){ if(r>1.) discard; a=(1.-r)*(1.-r); a=a*.8+exp(-r*r*12.)*.35; }
  else if(k<1.5){
    if(uReady<.5){ if(r>1.) discard; float n=texture2D(tNoise,vUv*.25+vK.z).r; a=(1.-smoothstep(.2,1.,r+(n-.5)*.9))*.8; }
    else { vec2 t=(vec2(mod(vK.z,4.),3.-floor(vK.z/4.))+uv)*.25; vec3 A=texture2D(tVapour,t).rgb, B=texture2D(tVapour,t-vec2(0.,.5)).rgb;
      // the thin edges go first as it disperses
      float er=u*u*.7; a=clamp((A.b-er)/(1.-er)*1.4,0.,1.);
      vec3 L2=vL*vL; float lit=(vL.x>0.?A.r:B.r)*L2.x+(vL.y>0.?A.g:B.g)*L2.y+(vL.z>0.?mix(A.r,A.g,.5)*.6+.3:B.b)*L2.z;
      float top=mix(A.g,B.g,.3);
      #ifdef SOFT
      c=c*(mix(uLow,uSky,.35+.65*top)*1.4+uKey*lit*lit*1.5+uKey*pow(max(-vL.z,0.),4.)*(1.-A.b)*.8+vLamp*(.4+.8*B.g));
      c+=blackbody(vK.w*(1.1-A.g*.6)*smoothstep(.2,.9,A.b))*.5;
      #else
      c*=.5+A.g;
      #endif
    } }
  else if(k<2.5){
    if(uReady<.5){ if(r>1.) discard; float n=texture2D(tNoise,vUv*.3+vec2(vK.z,-uTime*.8)).g; a=(1.-smoothstep(.1,1.,r+(n-.5)*1.1)); }
    else { float f=min(vK.z+u*vK.w,30.99), f0=floor(f); vec3 s=mix(frame(tBurst,f0,4.,uv),frame(tBurst,f0+1.,4.,uv),f-f0);
      float t=pow(s.r,1.3)*1.05*(.75+.5*s.g);
      #ifdef SOFT
      a=s.b*vC.a; if(a<.003) discard; vec3 soot=vec3(.07,.06,.055)*(uSky+uKey*s.g*s.g*1.5);
      float cover=a*mix(.85,.5,clamp(t*1.5,0.,1.)); gl_FragColor=vec4(min(tinted(t,c)*a+soot*cover,vec3(30.)),cover); return;
      #else
      c=tinted(t,c); a=s.b;
      #endif
    } }
  else if(k<3.5){ if(r>1.) discard; float e=r-.86; a=e>0.?exp(-e*e*900.):exp(e*22.)*.5+exp(-e*e*900.)*.5; }
  else if(k<4.5){ a=max(1.-abs(vUv.x),0.)*smoothstep(-1.,.6,vUv.y)*smoothstep(1.,.7,vUv.y); float I=max(max(c.r,c.g),max(c.b,1e-3)); vec3 h=c/I;
    if(h.r-h.b>.3) c=mix(c,blackbody(.9-u*.6)*I*.4,.7); c*=.8+.2*sin(u*40.+vC.g*50.); }
  else { if(uReady<.5){ float n=texture2D(tNoise,vUv*.3+vec2(vK.z,-uTime*.8)).g; a=max(1.-length(vec2(vUv.x*(1.5+vUv.y),vUv.y))+(n-.5)*.6,0.); }
    else { float f=mod(vK.w+u*32.,32.), f0=floor(f); vec3 s=mix(frame(tFlame,vK.z+f0,8.,uv),frame(tFlame,vK.z+mod(f0+1.,32.),8.,uv),f-f0);
      float t=smoothstep(.12,1.,s.r)*1.1; c=tinted(t,c); a=s.b*smoothstep(.08,.4,s.r);
      #ifdef SOFT
      a*=vC.a; gl_FragColor=vec4(c*a,a*.45); return;
      #endif
    } }
  a*=vC.a;
  #ifdef SOFT
  gl_FragColor=vec4(c*a,a);
  #else
  gl_FragColor=vec4(c,a);
  #endif
}`;

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.p = []; this.soft = !additive;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('ipos', 3); this.C = mk('icol', 4); this.M = mk('imisc', 4); this.X = mk('iext', 4);
    const blend = additive ? { blending: THREE.AdditiveBlending } : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, defines: { SOFT: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, uniforms: { ...AIR, tNoise: { value: noiseTexture() }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...blend }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
  }
  add(o) { if (this.p.length < this.max) this.p.push(o); }
  update(dt, cam) {
    const A = this.A.array, C = this.C.array, M = this.M.array, X = this.X.array; let n = 0;
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) continue;
      if (p.t >= 0) {
        const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
        if (p.turb) { const q = p.t * 2.3 + p.rot * 5; p.vx += Math.sin(q) * p.turb * dt; p.vz += Math.cos(q * 1.3) * p.turb * dt; p.vy += Math.sin(q * 0.7) * p.turb * 0.5 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      if (this.soft && cam) p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      this.p[n++] = p;
    }
    this.p.length = n;
    if (this.soft && n > 1) this.p.sort((a, b) => b.d - a.d);
    let m = 0;
    for (let i = 0; i < n; i++) {
      const p = this.p[i]; if (p.t < 0) continue;
      const u = p.t / p.life, e = p.ease ? 1 - (1 - u) * (1 - u) : u, o = m * 4;
      A[m * 3] = p.x; A[m * 3 + 1] = p.y; A[m * 3 + 2] = p.z;
      C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; C[o + 3] = p.a * Math.min(1, u * (p.fin || 20)) * (p.hold ? Math.min(1, (1 - u) * p.hold) : 1 - u * u);
      M[o] = p.s0 + (p.s1 - p.s0) * e; M[o + 1] = p.rot + p.t * p.spin; M[o + 2] = p.k; M[o + 3] = u;
      if (p.k === 4) { X[o] = p.vx; X[o + 1] = p.vy; X[o + 2] = p.vz; X[o + 3] = p.stretch; }
      else { X[o] = p.e0; X[o + 1] = p.k === 1 ? p.e1 * Math.max(0, 1 - u * 2.5) : p.e1; }
      m++;
    }
    this.g.instanceCount = m; this.mesh.visible = m > 0;
    if (m) for (const a of [this.A, this.C, this.M, this.X]) { a.clearUpdateRanges(); a.addUpdateRange(0, m * a.itemSize); a.needsUpdate = true; }
  }
}

const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const C = new THREE.Color();
const tile = (wisp = 0.3) => Math.floor(Math.random() * 4) + (Math.random() < wisp ? 4 : 0);

export class FX {
  constructor(R) {
    this.R = R; this.k = R.q.fx; loadAir();
    this.root = new THREE.Group(); R.scene.add(this.root);
    this.add = new Pool(Math.round(3000 * Math.max(0.4, this.k)), true); this.soft = new Pool(Math.round(1200 * Math.max(0.4, this.k)), false);
    this.root.add(this.soft.mesh, this.add.mesh);
    this.temp = []; this.emitters = [];
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    this.decals = new Map();
  }
  clear() { this.add.p.length = this.soft.p.length = 0; for (const t of this.temp) this.drop(t); this.temp = []; this.emitters = []; this.setWeather(null); for (const d of this.decals.values()) this.dropDecal(d); this.decals.clear(); }
  drop(t) { this.root.remove(t.o); t.o.material.dispose(); if (t.own) t.o.geometry.dispose(); }

  emit(x, y, z, o = {}) {
    C.set(o.color ?? 0xffffff); const I = o.i ?? 1, k = o.k || 0;
    let e0 = o.e0 ?? 0, e1 = o.e1 ?? 0, s0 = o.s0 ?? 0.1, s1 = o.s1 ?? o.s0 ?? 0.1;
    if (k === 1 && o.e0 === undefined) { e0 = tile(); s0 *= 1.15; s1 *= 1.25; }
    if (k === 2 && o.e0 === undefined) { e0 = 2 + Math.random() * 4; e1 = 14; s0 *= 1.5; s1 *= 1.5; }
    (o.soft ? this.soft : this.add).add({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: -(o.delay || 0), life: o.life || 1, s0, s1, r: C.r * I, g: C.g * I, b: C.b * I, a: o.a ?? 1, drag: o.drag || 0, grav: o.grav || 0, rot: Math.random() * 6, spin: o.spin || 0, k, fin: o.fin, e0, e1, ease: o.ease ?? k === 1, hold: o.hold, turb: o.turb || 0, stretch: o.stretch || 0.04 });
  }
  burst(p, { n = 12, color = 0xffc080, i = 4, speed = 6, life = 0.4, size = 0.06, grav = 9, dir, up = 0.3 } = {}) {
    n = Math.ceil(n * this.k);
    // fast sparks draw out into streaks; drifting motes stay round
    const fast = speed > 3;
    for (let j = 0; j < n; j++) {
      const s = speed * (0.4 + Math.random() * 0.8), z = size * (0.6 + Math.random());
      this.emit(p.x, p.y, p.z, { k: fast ? 4 : 0, stretch: 0.035, vx: (rnd() + (dir?.x || 0) * 1.5) * s, vy: (rnd() + up + (dir?.y || 0)) * s, vz: (rnd() + (dir?.z || 0) * 1.5) * s, color, i, life: life * (0.5 + Math.random()), s0: fast ? z * 0.45 : z, s1: fast ? z * 0.15 : 0, grav, drag: 2.5 });
    }
  }
  puff(p, { n = 5, color = 0x8a7a68, size = 0.5, speed = 1.5, life = 1, a = 0.35, up = 0.5 } = {}) {
    n = Math.ceil(n * this.k);
    for (let j = 0; j < n; j++) this.emit(p.x + rnd(0.2), p.y, p.z + rnd(0.2), { soft: true, k: 1, vx: rnd(speed), vy: Math.random() * up, vz: rnd(speed), color, life: life * (0.8 + Math.random() * 0.7), s0: size * 0.5, s1: size * 1.7, a: Math.min(1, a * 1.3), drag: 2, spin: rnd(0.5), fin: 8 });
  }
  glowAt(p, color, size = 1, life = 0.15, i = 4) { this.emit(p.x, p.y, p.z, { color, i, s0: size, s1: size * 1.3, life }); }
  wave(p, color, size = 4, life = 0.5, i = 3) { this.emit(p.x, p.y, p.z, { color, i, s0: size * 0.2, s1: size, life, k: 3, ease: true }); }
  // A rolling fireball that burns out into soot.
  fireball(p, s, color, life, i = 3, o = {}) { this.emit(p.x, p.y, p.z, { soft: true, k: 2, e0: 0, e1: 30, color, i, life, s0: s * 0.8, s1: s * 1.2, hold: 3, ease: true, spin: rnd(0.3), ...o }); }
  explode(p, s = 1, color = 0xff8030) {
    this.glowAt(p, color, 4 * s, 0.25, 3); this.wave(p, color, 7 * s, 0.35, 0.4);
    this.fireball(p, 4.2 * s, color, 1.8, 2.6);
    for (let j = 0; j < 3 * this.k; j++) this.fireball({ x: p.x + rnd(1.5 * s), y: p.y + Math.random() * 1.5 * s, z: p.z + rnd(1.5 * s) }, 2.4 * s, color, 1.4, 2.2, { delay: 0.08 + j * 0.1, vy: 1.5 * s });
    this.burst(p, { n: 40, speed: 16 * s, life: 1, size: 0.12 * s, grav: 6 });
    for (let j = 0; j < 6 * this.k; j++) this.emit(p.x + rnd(s), p.y + rnd(s * 0.5), p.z + rnd(s), { soft: true, k: 1, e0: tile(0.2), e1: 0.6, color: 0x3a3430, a: 0.6, vx: rnd(2 * s), vy: (1 + Math.random() * 1.5) * s, vz: rnd(2 * s), drag: 0.8, life: 3 + Math.random() * 1.5, s0: 1.8 * s, s1: 4.5 * s, delay: 0.4 + j * 0.08, fin: 5, spin: rnd(0.2) });
    this.R.flashLight(p, color, 60 * s, 30 * s, 0.6);
  }
  // A blast in vacuum: a white core, a rolling fireball and sparks thrown straight out.
  nova(p, s = 20, color = 0xff8a30, big = false) {
    const L = big ? 2.2 : 1;
    this.emit(p.x, p.y, p.z, { color: 0xffe8c8, i: 4, s0: s * 1.2, s1: s * 2.0, life: 0.25 * L });
    this.emit(p.x, p.y, p.z, { color, i: 1.2, s0: s * 1.5, s1: s * 3.0, life: 0.9 * L });
    if (big) { this.wave(p, color, s * 4, 1.2, 0.8); this.emit(p.x, p.y, p.z, { color: 0xff4010, i: 0.6, s0: s * 1.5, s1: s * 3, life: 5, fin: 3 }); }
    this.fireball(p, s * 2.2, color, 1.4 * L, 3);
    const n = Math.ceil((big ? 6 : 2) * this.k);
    for (let j = 0; j < n; j++) this.fireball({ x: p.x + rnd(s * 0.6), y: p.y + rnd(s * 0.6), z: p.z + rnd(s * 0.6) }, s * 1.3, color, (0.9 + Math.random() * 0.6) * L, 3, { vx: rnd(s), vy: rnd(s), vz: rnd(s), drag: 2, delay: Math.random() * 0.3 * L });
    this.burst(p, { n: big ? 50 : 20, color: 0xffc080, i: 5, speed: s * 4, life: 1 * L, size: s * 0.05, grav: 0, up: 0 });
    if (big) this.R.flashLight(new THREE.Vector3(p.x, p.y, p.z), color, s * s * 6, s * 14, 1.2);
  }
  // What is left glowing after a warship dies.
  embers(p, s = 30) {
    const n = Math.ceil(24 * this.k);
    for (let j = 0; j < n; j++) this.emit(p.x + rnd(s * 0.5), p.y + rnd(s * 0.5), p.z + rnd(s * 0.5), { k: 4, stretch: 0.15, vx: rnd(s), vy: rnd(s), vz: rnd(s), color: j % 2 ? 0xff6020 : 0xffa040, i: 4, life: 3 + Math.random() * 3, s0: s * 0.03, s1: s * 0.01, drag: 0.8 });
    for (let j = 0; j < 4; j++) this.emit(p.x + rnd(s * 0.6), p.y + rnd(s * 0.4), p.z + rnd(s * 0.6), { k: 1, color: 0xc03810, i: 0.5, a: 0.6, vx: rnd(s * 0.2), vy: rnd(s * 0.2), vz: rnd(s * 0.2), life: 7, s0: s, s1: s * 2.4, fin: 4, spin: rnd(0.2) });
  }
  beam(a, b, color = 0x60c0ff, w = 0.05, life = 0.12, i = 5) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); m.renderOrder = 21;
    this.root.add(m); this.temp.push({ o: m, t: 0, life, w });
  }
  // Lightning: a channel split again and again at its middle, with forks that thin away.
  bolt(a, b, color = 0x90a0ff, w = 0.08, life = 0.25, jag = 0.12) {
    const len = a.distanceTo(b), cam = this.R.cam.position, side = new THREE.Vector3(), d = new THREE.Vector3(), pos = [], uv = [];
    const path = (p, q, depth, amp) => {
      let P = [p.clone(), q.clone()];
      for (let l = 0; l < depth; l++) { const N = [P[0]]; for (let i = 1; i < P.length; i++) N.push(P[i - 1].clone().lerp(P[i], 0.5).add(new THREE.Vector3(rnd(), rnd() * 0.5, rnd()).multiplyScalar(amp)), P[i]); P = N; amp *= 0.55; }
      return P;
    };
    const strip = (P, W, taper) => {
      const S = P.map((p, i) => { d.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]); return side.subVectors(cam, p).cross(d).normalize().multiplyScalar(W * 4 * (1 - taper * i / P.length)).clone(); });
      const put = (i, s) => { const p = P[i], o = S[i]; pos.push(p.x + o.x * s, p.y + o.y * s, p.z + o.z * s); uv.push(s, 1 - taper * i / P.length); };
      for (let i = 0; i < P.length - 1; i++) { put(i, -1); put(i, 1); put(i + 1, 1); put(i, -1); put(i + 1, 1); put(i + 1, -1); }
    };
    const main = path(a, b, 6, len * jag);
    strip(main, w, 0.3);
    for (let k = 0; k < 7; k++) {
      const p = main[6 + Math.floor(Math.random() * 40)], q = p.clone().addScaledVector(d.subVectors(b, a), 0.15 + Math.random() * 0.25).add(new THREE.Vector3(rnd(), rnd() * 0.3, rnd()).multiplyScalar(len * 0.2));
      strip(path(p, q, 4, len * jag * 0.5), w * 0.45, 0.9);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uO: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 uC; uniform float uO; varying vec2 vUv; void main(){ float x=abs(vUv.x); float core=exp(-x*x*40.), halo=(1.-x)*(1.-x)*.12; gl_FragColor=vec4((uC*(core*6.+halo*4.)+vec3(core*4.))*vUv.y*uO,1.); }' }));
    m.frustumCulled = false; this.root.add(m); this.temp.push({ o: m, t: 0, life, own: true, flick: true });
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
  emitter(kind, x, y, z, s = 1, color) { const e = { kind, x, y, z, s, color, acc: Math.random(), acc2: 0 }; this.emitters.push(e); return e; }

  setWeather(kind, o = {}) {
    if (this.weather) { this.root.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather = null; }
    this.storm = kind === 'storm';
    if (!kind) return;
    this.weather = makeWeather(kind, o, this.k); if (this.weather) this.root.add(this.weather);
  }

  update(dt) {
    const cam = this.R.cam.position, wind = U.uWind.value;
    if (this.weather || this.soft.p.length || this.add.p.length || this.emitters.length) lightAir(this.R);
    for (const e of this.emitters) {
      if (e.off) continue;
      const dx = e.x - cam.x, dz = e.z - cam.z; if (dx * dx + dz * dz > (e.s >= 2 ? 250000 : 6400)) continue;
      if (e.kind === 'weld' && Math.sin(this.R.time * 1.3 + e.z) < 0.1) continue;
      const rate = ({ fire: 5, smoke: 4, embers: 8, mist: 1.5, sparkle: 8, weld: 40 }[e.kind] || 6) * Math.max(e.kind === 'fire' ? 0.6 : 0, this.k);
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const s = e.s;
        if (e.kind === 'fire') {
          const big = Math.random() < 0.4, z = (big ? 0.6 : 0.4) * s * (0.8 + Math.random() * 0.4);
          this.emit(e.x + rnd(0.22 * s), e.y - 0.05 * s, e.z + rnd(0.22 * s), { soft: true, k: 5, e0: big ? 32 : 0, e1: Math.random() * 32, color: e.color ?? 0xff7a28, i: 2.6, vy: 0.15 * s, life: 0.9 + Math.random() * 0.4, s0: z, s1: z * 1.1, fin: 4 });
          if (Math.random() < 0.5) this.emit(e.x + rnd(0.2 * s), e.y + 0.3 * s, e.z + rnd(0.2 * s), { k: 4, stretch: 0.05, color: 0xff8030, i: 5, vx: rnd(0.6), vy: (1.5 + Math.random() * 2) * Math.sqrt(s), vz: rnd(0.6), turb: 6, drag: 0.6, life: 1 + Math.random() * 1.2, s0: 0.008 * Math.max(1, s * 0.7), s1: 0.004 });
          if (Math.random() < 0.3) this.emit(e.x, e.y + 0.9 * s, e.z, { soft: true, k: 1, e0: tile(0.5), e1: 0.5, color: 0x302c2c, a: 0.28, vx: 0.4 * wind, vy: 1.3 * s, life: 3.5, s0: 0.4 * s, s1: 1.8 * s, fin: 4, spin: rnd(0.3) });
          if (Math.random() < 0.35) this.emit(e.x, e.y + 0.4 * s, e.z, { color: e.color ?? 0xff7020, i: 0.25, life: 0.8, s0: 1.6 * s, fin: 3 });
        } else if (e.kind === 'weld') {
          this.emit(e.x, e.y, e.z, { k: 4, stretch: 0.04, color: 0xffb060, i: 6, vx: rnd(2) + 1, vy: rnd(1.5) + 0.5, vz: rnd(2), grav: 9, drag: 0.5, life: 0.6 + Math.random() * 0.8, s0: 0.02 * s, s1: 0.008 });
          if (Math.random() < 0.3) this.emit(e.x, e.y, e.z, { color: 0x90b8ff, i: 5, life: 0.08, s0: 0.9 * s });
          if (Math.random() < 0.04) this.emit(e.x, e.y, e.z, { soft: true, k: 1, e0: tile(1), color: 0x9098a0, a: 0.15, vy: 0.8, vx: 0.3, life: 2.5, s0: 0.3 * s, s1: 1.4 * s, fin: 4 });
        } else if (e.kind === 'smoke') this.emit(e.x + rnd(s), e.y, e.z + rnd(s), { soft: true, k: 1, e0: tile(0.25), color: e.color ?? 0x2e2a28, a: 0.9, vx: 0.6 * s * wind, vy: 2.5 * s * 0.5 + 1, vz: rnd(0.3), turb: 0.4 * s, life: 8, s0: 1.7 * s, s1: 7 * s, fin: 6, spin: rnd(0.12) });
        else if (e.kind === 'mist') this.emit(e.x + rnd(4 * s), e.y, e.z + rnd(4 * s), { soft: true, k: 1, e0: tile(1), color: e.color ?? 0x8090a0, a: 0.2, vx: 0.5, life: 7, s0: 3.5 * s, s1: 6 * s, fin: 3, spin: rnd(0.05) });
        else this.emit(e.x + rnd(s), e.y + rnd(s), e.z + rnd(s), { k: e.kind === 'embers' ? 4 : 0, stretch: 0.08, color: e.color ?? 0xffc060, i: 4, vy: 0.5 + Math.random() * 0.8, vx: rnd(0.2), vz: rnd(0.2), turb: 2.5, life: 1.8, s0: e.kind === 'embers' ? 0.012 : 0.04, s1: 0.004, fin: 4 });
      }
    }
    this.add.update(dt); this.soft.update(dt, cam);
    this.temp = this.temp.filter(t => {
      t.t += dt; const u = t.t / t.life; if (u >= 1) { this.drop(t); return false; }
      if (t.flick) t.o.material.uniforms.uO.value = (1 - u) * (0.55 + 0.45 * Math.sin(t.t * 70));
      t.o.material.opacity = 1 - u; if (t.w) t.o.scale.x = t.o.scale.y = t.w * (1 - u * 0.7); return true;
    });
    for (const [id, d] of this.decals) { if (!d.live) { this.dropDecal(d); this.decals.delete(id); } else d.live = false; }
  }
}
