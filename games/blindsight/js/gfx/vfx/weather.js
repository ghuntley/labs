// What hangs in the air: dust caught in lamplight, frost, embers and the spores of Rorschach.
import * as THREE from '../three.js';
import { shader, quadInstances } from './shared.js';
import { U } from '../materials.js';
import { makeLight } from './light.js';
import { VFX } from './tuning.js';

// n, colour, size (m), fall (m/s), drift, glow, kind (0 mote, 1 frost, 2 ember, 3 spore, 4 streak), box
const KINDS = {
  motes: { n: 700, c: 0xfff0d8, s: 0.006, vy: 0.01, drift: 0.05, glow: 0.04, k: 0, box: 12, lit: 1.6 },
  dust: { n: 900, c: 0xd0b090, s: 0.012, vy: 0.05, drift: 3, glow: 0, k: 0, box: 24, lit: 1 },
  frostmotes: { n: 520, c: 0xc8dcff, s: 0.006, vy: -0.06, drift: 0.03, glow: 0.08, k: 1, box: 10, lit: 1.8 },
  embers: { n: 260, c: 0xff7020, s: 0.008, vy: 0.45, drift: 0.25, glow: 5, k: 2, box: 14, lit: 0 },
  spores: { n: 900, c: 0xd8b8a8, s: 0.009, vy: 0.02, drift: 0.06, glow: 0.05, k: 3, box: 14, lit: 1.5 },
  fireflies: { n: 200, c: 0xc0ff80, s: 0.03, vy: 0.03, drift: 0.1, glow: 4, k: 3, box: 30, lit: 0 },
  ash: { n: 1200, c: 0x777070, s: 0.02, vy: -0.8, drift: 0.4, glow: 0, k: 0, box: 30, lit: 1 },
  snow: { n: 3000, c: 0xffffff, s: 0.025, vy: -1.6, drift: 0.4, glow: 0, k: 0, box: 30, lit: 1 },
  rain: { n: 4000, c: 0x9aa8c0, s: 0.008, vy: -22, drift: 0.3, glow: 0.05, k: 4, box: 30, lit: 1 },
  storm: { n: 6000, c: 0x9aa8c0, s: 0.009, vy: -26, drift: 6, glow: 0.05, k: 4, box: 30, lit: 1 },
};

const V = `
attribute vec4 seed;
uniform vec4 uS, uW; uniform vec3 uAmb, uCol, uTP, uTD, uTC, uSunD, uSunC; uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform float uPx; uniform vec4 uGut, uSonar; uniform vec3 uVein;
varying vec2 vQ; varying vec3 vC; varying vec3 vM;
void main(){
  vQ=position.xy; float B=uS.w, kind=uW.z; float sp=.6+seed.w*.8; float t=uT;
  vec3 p=seed.xyz*B;
  vec3 vel=vec3(uW.x,uS.y,uW.x*.4)*sp;
  p+=vel*t;
  float ph=seed.w*60.+seed.x*20.;
  vec3 sw=vec3(sin(t*.37+ph)+.5*sin(t*.91+ph*2.),sin(t*.29+ph*1.7)*.6,cos(t*.41+ph*.7)+.5*cos(t*.83+ph));
  p+=sw*(kind>1.5&&kind<2.5?.5:.35);
  p=cameraPosition+mod(p-cameraPosition+B*.5,B)-B*.5;
  if(kind>2.5&&kind<3.5){ // a surge stirs them; sonar shoves them outward
    p+=sw*uGut.x*.8+vec3(sin(uRaw*9.+ph),cos(uRaw*8.+ph),0.)*uGut.x*.05*uMove;
    vec3 so=p-uSonar.xyz; float sd=length(so); float hit=exp(-abs(sd-uSonar.w)*.8)*uGut.w; p+=nrmz(so)*hit*.4;
  }
  vec4 mv=viewMatrix*vec4(p,1.); float d=max(-mv.z,.05);
  vec3 toC=nrmz(cameraPosition-p);
  float fade=(1.-smoothstep(B*.28,B*.5,length(p-cameraPosition)))*smoothstep(.25,1.,d);
  vec3 L=uAmb;
  for(int i=0;i<4;i++){ vec3 e=uLP[i].xyz-p; float l=max(length(e),.3); float w=sat(1.-l/max(uLP[i].w,.01)); float ph2=.6+1.6*pow(sat(dot(-e/l,-toC)),4.); L+=uLC[i]*w*w/pow(l,1.5)*ph2; }
  { vec3 e=p-uTP; float l=max(length(e),.3); float c=dot(e/l,uTD); L+=uTC*smoothstep(.86,.97,c)/pow(l,1.2); }
  L+=uSunC*(.25+2.5*pow(sat(dot(uSunD,-toC)),6.));
  float tw=.5+.5*sin(uRaw*(1.+seed.w*3.)+ph*3.);
  vec3 c=uCol*L*.3183*uW.w;
  float glow=uS.z;
  if(kind>.5&&kind<1.5) c=c*(.5+1.5*pow(tw,6.))+uCol*glow*(.3+pow(tw,8.)*3.);
  else if(kind>1.5&&kind<2.5){ float life=fract(uRaw*.15*sp+seed.w*7.); c=heat(1.6-life*1.4)*glow*(.5+.5*tw)*sin(life*3.1416)*step(.35,fract(seed.y*13.7)); }
  else if(kind>2.5&&kind<3.5){ float g=step(.82,fract(seed.z*91.3)); vec3 so=p-uSonar.xyz; float hit=exp(-abs(length(so)-uSonar.w)*.7)*uGut.w;
    c+=uVein*glow*(g*6.*(.4+.6*tw)+.15)+uVein*uGut.x*.6*(.3+g)+vec3(.3,.8,1.)*hit*1.5; }
  else c+=uCol*glow*(.5+.5*tw);
  float size=uS.x*(.5+seed.w*seed.w*1.6);
  if(kind>2.5&&kind<3.5&&seed.x>.93) size*=2.2;
  // out of focus near the eye
  float blur=max(0.,1.-d/1.6)*size*3.;
  float mn=uPx*d*${VFX.moteMinPx.toFixed(2)};
  float S=max(size+blur,mn); float k=(size*size)/(S*S);
  k=max(k,blur>0.?.06:0.);
  vC=c*fade*min(1.,k*1.5); vM=vec3(kind,seed.w,sat(blur/max(size,1e-5)*.3));
  if(kind>3.5||(kind>1.5&&kind<2.5)){ vec3 v=mat3(viewMatrix)*(vel+sw*.3); vec2 ax=normalize(v.xy+1e-4); float len=kind>3.5?.35:S*3.; mv.xy+=ax*vQ.y*len+vec2(-ax.y,ax.x)*vQ.x*S; }
  else { float a=ph+t*.5; mv.xy+=rot(a)*vQ*S; }
  gl_Position=projectionMatrix*mv;
  if(fade<=0.) gl_Position=vec4(2.,2.,2.,1.);
}`;
const F = `
varying vec2 vQ; varying vec3 vC; varying vec3 vM;
void main(){
  float r=length(vQ); if(r>1.) discard;
  float a=exp(-r*r*5.);
  a=mix(a,smoothstep(1.,.8,r)*(.6+.4*r),.0+vM.z*.8);
  if(vM.x>2.5&&vM.x<3.5){ float an=ang(vQ); a*=.75+.25*sin(an*5.+vM.y*40.); }
  if(vM.x>.5&&vM.x<1.5) a+=exp(-abs(vQ.x)*12.)*exp(-abs(vQ.y)*3.)*.4+exp(-abs(vQ.y)*12.)*exp(-abs(vQ.x)*3.)*.4;
  gl_FragColor=outp(vC*a,0.);
}`;

export class Weather {
  constructor(kind, o, density, probe) {
    const W = KINDS[kind]; if (!W) return;
    this.W = W; this.probe = probe; this.kind = kind; this.L = makeLight();
    const n = Math.max(16, Math.round(W.n * density * (o.density ?? 1)));
    this.I = quadInstances(n, { seed: 4 });
    for (let i = 0; i < n * 4; i++) this.I.A.seed.array[i] = Math.random();
    this.I.flush(n);
    const v3 = () => ({ value: new THREE.Vector3() });
    this.u = {
      uS: { value: new THREE.Vector4(W.s, W.vy, W.glow * (o.glow ?? 1), o.box || W.box) }, uW: { value: new THREE.Vector4(o.wind ?? W.drift, 0, W.k, W.lit) },
      uAmb: v3(), uCol: { value: new THREE.Color(o.color ?? W.c) }, uTP: v3(), uTD: v3(), uTC: v3(), uSunD: v3(), uSunC: v3(),
      uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uGut: U.uGut, uSonar: U.uSonar, uVein: U.uVein,
    };
    this.mesh = new THREE.Mesh(this.I.g, shader({ vert: V, frag: F, u: this.u, side: THREE.FrontSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 15;
    this.c = new THREE.Color(); this.f = new THREE.Vector3();
  }
  update(R) {
    if (!this.mesh) return;
    const u = this.u, pr = this.probe, cam = R.cam.position;
    R.cam.getWorldDirection(this.f).multiplyScalar(3).add(cam);
    const L = pr.sample(this.f.x, this.f.y, this.f.z, this.L);
    u.uAmb.value.set(L.amb[0] + L.key[0] * 0.15, L.amb[1] + L.key[1] * 0.15, L.amb[2] + L.key[2] * 0.15);
    const o = R.env?.o || {}, inside = !!(o.noSky || o.inside), si = inside ? 0 : R.sun.intensity;
    u.uSunD.value.copy(R.sunDir); u.uSunC.value.set(R.sun.color.r * si, R.sun.color.g * si, R.sun.color.b * si);
    const T = pr.torch;
    if (T.on) { u.uTP.value.copy(T.p); u.uTD.value.copy(T.d); u.uTC.value.set(T.c[0] * 1.6, T.c[1] * 1.6, T.c[2] * 1.6); } else u.uTC.value.set(0, 0, 0);
    const near = [];
    for (const l of pr.lamps) near.push({ d: -1, x: l.x, y: l.y, z: l.z, r: l.r, g: l.g, b: l.b, range: l.range });
    for (const l of R.lights || []) {
      if (l.off || l.fill || l.vfx) continue; const d = l.pos.distanceToSquared(this.f); if (d > 400) continue;
      this.c.set(l.color); const i = (l.i || 0) * (l.k ?? 1) * (R.dim ?? 1);
      near.push({ d, x: l.pos.x, y: l.pos.y, z: l.pos.z, r: this.c.r * i, g: this.c.g * i, b: this.c.b * i, range: l.range || 12 });
    }
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < 4; i++) { const l = near[i]; if (l) { u.uLP.value[i].set(l.x, l.y, l.z, l.range); u.uLC.value[i].set(l.r, l.g, l.b); } else u.uLC.value[i].set(0, 0, 0); }
  }
  dispose() { if (!this.mesh) return; this.mesh.removeFromParent(); this.I.g.dispose(); this.mesh.material.dispose(); }
}
