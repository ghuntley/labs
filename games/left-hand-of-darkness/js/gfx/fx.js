// Particles, fire, weather, light shafts and tracks. Grew out of the effects in Hyperion.
import * as THREE from './three.js';
import { U, noiseTexture } from './materials.js';

const PVERT = `attribute vec3 ipos; attribute vec4 icol; attribute vec3 imisc; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ vUv=position.xy; vC=icol; vK=imisc.z; vSeed=imisc.y*7.;
  float s=sin(imisc.y), c=cos(imisc.y); vec2 q=mat2(c,s,-s,c)*position.xy;
  vec4 mv=viewMatrix*vec4(ipos,1.); mv.xy+=q*imisc.x; gl_Position=projectionMatrix*mv; }`;
const PFRAG = `uniform sampler2D tNoise; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vK; varying float vSeed;
void main(){ float r=length(vUv); if(r>1.) discard; float a;
  if(vK<.5) a=pow(1.-r,2.);
  else if(vK<1.5){ float n=texture2D(tNoise,vUv*.25+vSeed).r; a=smoothstep(1.,.2,r+(n-.5)*.9)*.8; }
  else if(vK<2.5){ float n=texture2D(tNoise,vUv*.3+vec2(vSeed,-uTime*.8)).g; a=smoothstep(1.,.1,r+(n-.5)*1.1); }
  else a=smoothstep(.15,0.,abs(r-.8));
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
  clear() { this.add.p.length = this.soft.p.length = 0; for (const t of this.temp) this.drop(t); this.temp = []; this.emitters = []; for (const m of this.flames || []) this.root.remove(m); this.flames = []; this.setWeather(null); for (const d of this.decals.values()) this.dropDecal(d); this.decals.clear(); }
  drop(t) { this.root.remove(t.o); if (!t.blast) t.o.material.dispose(); if (t.own) t.o.geometry.dispose(); }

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
  // A burst of fire on the ground: a billowing ball that cools into smoke, with sparks and thrown debris.
  // `glow` dims the fire for players who turn flashes down. One material serves every burst.
  blast(x, y, z, s = 1, glow = 1) {
    this.blastGeo ||= new THREE.PlaneGeometry(2, 2);
    this.blastMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { tNoise: { value: noiseTexture() }, uB: { value: new THREE.Vector3() } },
      vertexShader: `varying vec2 vP; varying vec2 vH; void main(){ vP=position.xy; vec3 o=modelMatrix[3].xyz; float r=length(modelMatrix[0].xyz);
        vec3 toC=cameraPosition-o; float far=length(toC); toC/=max(far,1e-3); vec3 rt=normalize(vec3(toC.z,0.,-toC.x)+1e-4), up=cross(toC,rt);
        vec3 p=o+(rt*position.x+up*position.y)*r; vH=vec2((p.y-o.y)/r, smoothstep(.4,1.5,far/r)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform sampler2D tNoise; uniform vec3 uB; varying vec2 vP; varying vec2 vH;
        float fb(vec2 q){ return texture2D(tNoise,q).r*.5+texture2D(tNoise,q*2.3+.37).g*.32+texture2D(tNoise,q*5.1+.71).b*.18; }
        void main(){ float t=uB.x, uS=uB.y, grow=1.-exp(-t*7.);
          vec2 c=vec2(0.,-.45+.75*(1.-exp(-t*1.6))), q=vP-c; float R=.22+.42*grow+.12*t;
          vec2 w=q*.32+uS+vec2(0.,-t*.22);
          float n=fb(w+ (fb(w*1.7+.5)-.5)*.25), m=fb(w*2.1+3.1);
          float d=length(q*vec2(1.,1.1))/R;
          float den=clamp((1.-d)*2.2+(n-.5)*2.6,0.,1.);
          // a skirt of dust racing out along the ground
          vec2 sk=vec2(vP.x/(.3+.75*grow),(vP.y+.62)/.2); den=max(den,clamp((1.-length(sk))*2.+(m-.5)*2.,0.,1.)*.7*(1.-smoothstep(.3,1.4,t)));
          den*=smoothstep(1.,.8,max(abs(vP.x),abs(vP.y)))*smoothstep(-.95,-.6,vH.x)*vH.y;
          float heat=clamp((1.25-t*1.5)-d*.75+(m-.5)*1.5+(n-.5)*.8,0.,1.2);
          vec3 fire=mix(vec3(.7,.07,.01),vec3(1.,.38,.06),smoothstep(.15,.6,heat)); fire=mix(fire,vec3(1.,.78,.45),smoothstep(.65,1.1,heat));
          float lit=.55+.9*clamp(fb(w+vec2(.03,.05))-n+.5,0.,1.);
          vec3 smoke=vec3(.05,.045,.045)*lit*(.7+.6*clamp(q.y/R*.5+.5,0.,1.5))+vec3(.5,.12,.02)*clamp(1.-t*.9,0.,1.)*clamp(1.-d,0.,1.)*.6;
          float fade=1.-smoothstep(1.,2.2,t), a=den*fade*mix(.6,.65,smoothstep(.2,1.,t));
          vec3 col=smoke*a+fire*heat*heat*3.2*uB.z*den*fade;
          gl_FragColor=vec4(col,a); }` });
    const o = new THREE.Mesh(this.blastGeo, this.blastMat), t = { o, t: 0, life: 2.2, blast: true }, seed = Math.random() * 10, u = this.blastMat.uniforms.uB.value;
    o.scale.setScalar(4.2 * s); o.position.set(x, y + 2.6 * s, z); o.renderOrder = 18; o.frustumCulled = false;
    o.onBeforeRender = () => { u.set(t.t, seed, glow); this.blastMat.uniformsNeedUpdate = true; };
    this.root.add(o); this.temp.push(t);
    const p = new THREE.Vector3(x, y + 0.6, z);
    this.glowAt(p, 0xff7020, 2.5 * s, 0.25, 2.5 * glow);
    this.burst(p, { n: 36 * s, speed: 11, life: 1.1, size: 0.07, color: 0xff9030, i: 5, up: 0.9 });
    for (let i = 0; i < 14 * s * this.k; i++) this.emit(x, y + 0.4, z, { soft: true, k: 1, color: 0x1a1614, a: 0.9, vx: rnd(6), vy: 5 + Math.random() * 7, vz: rnd(6), grav: 14, life: 1.1, s0: 0.09 * s, s1: 0.06 * s, spin: 4 });
  }
  wave(p, color, size = 4, life = 0.5, i = 3) { this.emit(p.x, p.y, p.z, { color, i, s0: size * 0.2, s1: size, life, k: 3 }); }
  beam(a, b, color = 0x60c0ff, w = 0.05, life = 0.12, i = 5) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); m.renderOrder = 21;
    this.root.add(m); this.temp.push({ o: m, t: 0, life, w });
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
  emitter(kind, x, y, z, s = 1, color) {
    const e = { kind, x, y, z, s, color, acc: Math.random() }; this.emitters.push(e);
    if (kind === 'fire' || kind === 'hearth') e.flame = this.flame(x, y, z, (kind === 'hearth' ? 0.55 : 0.4) * s, (kind === 'hearth' ? 0.75 : 0.9) * s, color);
    return e;
  }
  // An upright sheet of licking flame that turns to face the camera.
  flame(x, y, z, w, h, color) {
    this.flameGeo ||= new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
    this.flameMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() } },
      vertexShader: `varying vec2 vUv; varying float vS; varying float vG; void main(){ vUv=uv; vG=clamp(length(modelMatrix[1].xyz)*.1-.1,0.,1.); vec3 o=modelMatrix[3].xyz; vS=fract(o.x*.37+o.z*.71);
        vec3 toC=cameraPosition-o; toC.y=0.; vec3 rt=normalize(vec3(toC.z,0.,-toC.x)+1e-4);
        vec3 p=o+rt*position.x*length(modelMatrix[0].xyz)+vec3(0.,position.y*length(modelMatrix[1].xyz),0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; varying float vS; varying float vG;
        float tongue(vec2 q, float o, float w, float h, float t, float sd){
          vec2 p=vec2((q.x-o)/w, q.y/h); if(p.y>1.2||abs(p.x)>1.6) return 0.;
          float w1=texture2D(tNoise,vec2(p.x*.2+sd,p.y*.3-t*.45)).r-.5;
          float n=texture2D(tNoise,vec2(p.x*.45+sd+w1*.4,p.y*.35-t*.8)).g*.65+texture2D(tNoise,vec2(p.x*1.1-sd,p.y*.7-t*1.3)).b*.35;
          float x=p.x+w1*1.6*p.y+sin(t*3.+sd*9.+p.y*4.)*.12*p.y;
          float prof=(1.-p.y)*(1.-p.y*.2);
          float body=prof-abs(x)*(.9+p.y*.6);
          return clamp((body+.15-(.6-n)*(.35+p.y*1.7))*2.2,0.,1.)*smoothstep(0.,.1,q.y)*smoothstep(1.1,.6,p.y);
        }
        void main(){ vec2 q=vec2(vUv.x*2.-1.,vUv.y); float t=uTime+vS*20.;
          float f=tongue(q,0.,.7,.92,t,vS);
          f=max(f,tongue(q,-.4,.5,.68,t*1.1,vS+.31)); f=max(f,tongue(q,.38,.5,.76,t*.93,vS+.57));
          f=max(f,tongue(q,-.15,.35,.52,t*1.3,vS+.77)*.9); f=max(f,tongue(q,.18,.33,.57,t*1.2,vS+.13)*.9);
          // broad fires break into many smaller tongues
          if(vG>.05){ float lick=texture2D(tNoise,vec2(q.x*1.3+vS,q.y*.9-t*.9)).g*.6+texture2D(tNoise,vec2(q.x*2.7-vS,q.y*1.7-t*1.5)).b*.4;
            f=clamp(f*(1.-vG*.55)+f*vG*(lick-.3)*1.6,0.,1.); }
          f*=smoothstep(1.,.8,abs(q.x))*smoothstep(1.,.75,q.y);
          vec3 c=mix(vec3(.8,.08,.01),vec3(1.,.36,.05),smoothstep(.05,.45,f)); c=mix(c,vec3(1.,.72,.32),smoothstep(.6,1.,f)*(1.-q.y*.8)*(1.-vG*.4));
          gl_FragColor=vec4(c*(f*.45+f*f*f*1.3)*(.85+vG*.1),1.); }` });
    const m = new THREE.Mesh(this.flameGeo, this.flameMat); m.position.set(x, y - 0.05 * h, z); m.scale.set(w * 1.25, h * 1.25, 1); m.renderOrder = 19; m.frustumCulled = false;
    this.root.add(m); (this.flames ||= []).push(m);
    // a second, shallower sheet gives the fire some body
    const b = new THREE.Mesh(this.flameGeo, this.flameMat); b.position.set(x + w * 0.25, y - 0.05 * h, z + w * 0.3); b.scale.set(w * 0.9, h * 0.85, 1); b.renderOrder = 19; b.frustumCulled = false;
    this.root.add(b); this.flames.push(b); return m;
  }

  // The jet beneath a descending ship: a sheet facing the camera that stops at the ground and spreads along it.
  plume() {
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, uK: { value: 1 }, uGround: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float vY; void main(){ vUv=uv; vec3 o=modelMatrix[3].xyz;
        vec3 toC=cameraPosition-o; toC.y=0.; vec3 rt=normalize(vec3(toC.z,0.,-toC.x)+1e-4);
        vec3 p=o+rt*position.x*length(modelMatrix[0].xyz)-vec3(0.,position.y*length(modelMatrix[1].xyz),0.); vY=p.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uTime,uK,uGround; uniform sampler2D tNoise; varying vec2 vUv; varying float vY;
        void main(){ float x=vUv.x*2.-1., y=vUv.y, t=uTime;
          float n=texture2D(tNoise,vec2(x*.6,y*.8-t*2.2)).g*.6+texture2D(tNoise,vec2(x*1.4+.3,y*1.7-t*3.4)).b*.4;
          float near=smoothstep(16.,0.,vY-uGround);
          float w=mix(.3,.55,y)+near*.45, d=abs(x+(n-.5)*.3*y)/w;
          float body=exp(-d*d*2.)*(.6+.8*n)*smoothstep(1.,.35,y)*smoothstep(0.,.05,y);
          float core=exp(-d*d*7.)*smoothstep(.8,0.,y);
          float halo=exp(-x*x*4.-y*y*3.)*.35*smoothstep(0.,.12,y)*smoothstep(1.,.5,y);
          float f=(body+halo)*smoothstep(-.5,3.,vY-uGround)*smoothstep(1.,.65,abs(x));
          vec3 c=mix(vec3(1.,.32,.07),vec3(1.,.62,.28),clamp(body,0.,1.))+vec3(1.,.85,.7)*core*1.5;
          gl_FragColor=vec4(c*f*uK*3.2,1.); }` });
    const m = new THREE.Mesh(this.flameGeo ||= new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), mat);
    m.renderOrder = 19; m.frustumCulled = false; this.root.add(m); (this.flames ||= []).push(m);
    return m;
  }

  setWeather(kind, o = {}) {
    if (this.weather) { this.root.remove(this.weather); this.weather.geometry.dispose(); this.weather.material.dispose(); this.weather = null; }
    this.kind = kind;
    // count, colour, half width, half length, fall speed, alpha (or glow if > 1), wind
    const W = { rain: [5000, 0xa8b4c8, 0.01, 0.4, -20, 0.3, 2], snow: [5000, 0xffffff, 0.03, 0.03, -1.5, 0.85, 0.8], blizzard: [9000, 0xf0f4ff, 0.022, 0.16, -3, 0.7, 16],
      spindrift: [1400, 0xffffff, 0.014, 0.09, -0.3, 0.4, 9], ash: [2200, 0x6a6260, 0.03, 0.03, -0.9, 0.8, 1.2],
      embers: [700, 0xff7020, 0.03, 0.03, 1.2, 4, 1], motes: [500, 0xffe0a0, 0.02, 0.02, 0.1, 2, 0.3], stars: [1500, 0xffe8c0, 0.05, 0.05, 0.2, 3, 0.2] }[kind];
    if (!W) return;
    const [n0, color, w, h, vy, I, wind] = W, n = Math.round(n0 * Math.max(0.3, this.k) * (o.k ?? 1)), box = o.box || 36;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); g.instanceCount = n;
    const glow = I > 1;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(o.color ?? color).multiplyScalar(glow ? I : (o.light ?? 1)) }, uA: { value: glow ? 1 : I }, uS: { value: new THREE.Vector4(w, h, vy, box) }, uWind: { value: new THREE.Vector2(o.wind ?? wind, wind * 0.25) } },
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
  // A soft cone of light between two points.
  shaft(a, b, r, color = 0xffe0b0, alpha = 0.1) {
    const len = a.distanceTo(b), g = new THREE.CylinderGeometry(r * 0.5, r, len, 16, 1, true).translate(0, -len / 2, 0);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(alpha) }, uTime: U.uTime, tNoise: { value: noiseTexture() } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uC; uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; varying float vF; void main(){ float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.5+uTime*.02)).r; gl_FragColor=vec4(uC*vF*vF*smoothstep(0.,.6,vUv.y)*smoothstep(1.,.9,vUv.y)*(.5+n),1.); }' }));
    m.position.copy(a); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.clone().sub(a).normalize()); m.renderOrder = 12;
    this.root.add(m); this.temp.push({ o: m, t: 0, life: Infinity, own: true });
  }
  breath(p, dir) { this.emit(p.x, p.y, p.z, { soft: true, k: 1, color: 0xdde6f0, a: 0.16, vx: dir.x * 0.6, vy: 0.1, vz: dir.z * 0.6, life: 1.3, s0: 0.05, s1: 0.3, drag: 1.5, fin: 5 }); }

  update(dt, onlyBig) {
    const cam = this.R.cam.position;
    for (const e of this.emitters) {
      const dx = e.x - cam.x, dz = e.z - cam.z, big = e.kind === 'plume'; if (onlyBig && !big) continue; if (!big && dx * dx + dz * dz > (e.s > 2 ? 90000 : 6400)) continue;
      const rate = { fire: 26, hearth: 30, smoke: 3, chimney: 2, embers: 6, mist: 2, steam: 5, plume: 3, sparkle: 8 }[e.kind] * Math.max(0.4, this.k);
      e.acc += dt * rate;
      while (e.acc > 1) {
        e.acc--; const s = e.s;
        if (e.kind === 'fire' || e.kind === 'hearth') {
          const w = e.kind === 'hearth' ? 0.4 : 0.25;
          if (Math.random() < 0.2) this.emit(e.x + rnd(w * s), e.y + 0.25 * s, e.z + rnd(w * s * 0.6), { color: e.color ?? 0xff5a18, i: 0.22 / Math.max(1, s * 0.6), vy: 0.3 * s, life: 0.6, s0: 0.8 * s, s1: 0.7 * s, fin: 3 });
          if (Math.random() < 0.12) this.emit(e.x, e.y + 0.3, e.z, { color: 0xff8030, i: 5, vx: rnd(0.8), vy: 1.5 + Math.random() * 2, vz: rnd(0.8), life: 1.3, s0: 0.02 * Math.max(1, s * 0.6), s1: 0 });
          if (e.kind === 'fire' && Math.random() < 0.1) this.emit(e.x, e.y + s, e.z, { soft: true, k: 1, color: 0x18161a, a: 0.3, vx: 0.4, vy: 1.5 * s, life: 3, s0: 0.4 * s, s1: 1.6 * s, fin: 4, spin: 0.3 });
        } else if (e.kind === 'smoke') this.emit(e.x + rnd(s), e.y, e.z + rnd(s), { soft: true, k: 1, color: e.color ?? 0x1c1a1a, a: 0.45, vx: 0.5 * s, vy: 1.2 * s + 1, life: 7, s0: 1.5 * s, s1: 6 * s, fin: 5, spin: 0.1 });
        else if (e.kind === 'chimney') this.emit(e.x, e.y, e.z, { soft: true, k: 1, color: e.color ?? 0x8a8c90, a: 0.18, vx: 0.8, vy: 1.2, life: 6, s0: 0.4 * s, s1: 2.6 * s, fin: 5, spin: 0.2 });
        else if (e.kind === 'steam') this.emit(e.x + rnd(0.2 * s), e.y, e.z + rnd(0.2 * s), { soft: true, k: 1, color: e.color ?? 0xc8ccd0, a: 0.16, vx: 0.3 * s, vy: 1.1 * s, life: 4, s0: 0.3 * s, s1: 1.8 * s, fin: 5, spin: 0.2 });
        else if (e.kind === 'plume') this.emit(e.x + rnd(30 * s), e.y, e.z + rnd(30 * s), { soft: true, k: 1, color: e.color ?? 0x2a2626, a: 0.55, vx: 22 * s, vy: 30 * s, vz: rnd(6), life: 22, s0: 60 * s, s1: 260 * s, fin: 8, spin: 0.05, drag: 0.03 });
        else if (e.kind === 'mist') this.emit(e.x + rnd(4 * s), e.y, e.z + rnd(4 * s), { soft: true, k: 1, color: e.color ?? 0x8090a0, a: 0.1, vx: 0.5, life: 6, s0: 3 * s, s1: 5 * s, fin: 3 });
        else this.emit(e.x + rnd(s), e.y + rnd(s), e.z + rnd(s), { color: e.color ?? 0xffc060, i: 4, vy: 0.4 + Math.random() * 0.5, vx: rnd(0.2), life: 1.6, s0: 0.04, s1: 0, fin: 4 });
      }
    }
    this.add.update(dt); this.soft.update(dt);
    this.temp = this.temp.filter(t => { t.t += dt; const u = t.t / t.life; if (u >= 1) { this.drop(t); return false; } if (t.blast) return true; t.o.material.opacity = 1 - u; if (t.w) t.o.scale.x = t.o.scale.y = t.w * (1 - u * 0.7); return true; });
    for (const [id, d] of this.decals) { if (!d.live) { this.dropDecal(d); this.decals.delete(id); } else d.live = false; }
  }
}

// Twin grooves left in the snow behind a sledge or skis.
export class Tracks {
  constructor(parent, gap = 0.35, width = 0.09, max = 400) {
    this.max = max; this.gap = gap; this.w = width; this.n = 0; this.last = null;
    this.pos = new Float32Array(max * 4 * 3);
    const idx = [], al = new Float32Array(max * 4);
    for (let i = 0; i < max - 1; i++) for (const o of [0, 2]) { const k = i * 4 + o; idx.push(k, k + 1, k + 4, k + 1, k + 5, k + 4); }
    for (let i = 0; i < max * 4; i++) al[i] = Math.min(1, (i >> 2) / 60);
    const g = this.g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr); g.setAttribute('al', new THREE.BufferAttribute(al, 1)); g.setIndex(idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { uA: { value: 0.35 } },
      vertexShader: 'attribute float al; varying float vA; void main(){ vA=al; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uA; varying float vA; void main(){ gl_FragColor=vec4(.25,.35,.55,uA*vA); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; parent.add(this.mesh);
  }
  add(x, z, yaw, height) {
    if (this.last && Math.hypot(x - this.last[0], z - this.last[1]) < 0.6) return;
    if (this.last && Math.hypot(x - this.last[0], z - this.last[1]) > 8) this.n = 0;
    this.last = [x, z];
    const P = this.pos;
    if (this.n === this.max) { P.copyWithin(0, 12); this.n--; }
    const c = Math.cos(yaw), s = Math.sin(yaw); let o = this.n * 12;
    for (const d of [-this.gap - this.w, -this.gap + this.w, this.gap - this.w, this.gap + this.w]) { const px = x + c * d, pz = z - s * d; P[o++] = px; P[o++] = height(px, pz) + 0.04; P[o++] = pz; }
    this.n++; this.attr.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, this.n - 1) * 12);
  }
  reset() { this.n = 0; this.last = null; this.g.setDrawRange(0, 0); }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.mesh.material.dispose(); }
}
