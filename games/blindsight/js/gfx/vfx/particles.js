// Two instanced pools: lit flipbook volumes, and streaks and glows of light.
import * as THREE from '../three.js';
import { G, shader, quadInstances, ATLAS } from './shared.js';
import { makeLight } from './light.js';
import { VFX } from './tuning.js';

export const SEQ = { smoke: [0, 24], wisp: [24, 24], creep: [48, 16], blast: [64, 40], blast2: [104, 24] };

// ------------------------------------------------------------------ volumes
const VOL_V = `
attribute vec4 iP, iC, iA, iK, iD, iF; attribute float iG; // pos+size, albedo+alpha, ambient+emission, key+heat, dir+rot, frame+next+blend+aspect
varying vec2 vQ; varying vec4 vC; varying vec4 vA; varying vec4 vK; varying vec3 vD; varying vec4 vF; varying float vH; varying float vSoft;
void main(){
  float s=sin(iD.w), c=cos(iD.w); mat2 R=mat2(c,s,-s,c);
  vec2 q=position.xy; vQ=q*.5+.5;
  vec4 mv=viewMatrix*vec4(iP.xyz,1.);
  float size=iP.w; vec2 o=R*(q*vec2(size,size*iF.w));
  // pull toward the eye so that volumes sit in front of what they touch
  float d=-mv.z; float pull=min(size*.5,max(d-.3,0.)*.5);
  vec3 v=mv.xyz*(1.-pull/max(d,.01)); v.xy+=o*(1.-pull/max(d,.01));
  vH=iG+ (transpose(mat3(viewMatrix))*vec3(o,0.)).y;
  vSoft=size;
  vec3 L=mat3(viewMatrix)*iD.xyz; L.xy=transpose(R)*L.xy;
  vD=L; vC=iC; vA=iA; vK=iK; vF=iF;
  vC.a*=smoothstep(${VFX.puffNearFadeM.toFixed(2)},${VFX.puffNearFadeM.toFixed(2)}+size*.9+.4,d);
  gl_Position=projectionMatrix*vec4(v,1.);
}`;
const VOL_F = ATLAS + `
uniform sampler2D tVA,tVB,tBlast;
varying vec2 vQ; varying vec4 vC; varying vec4 vA; varying vec4 vK; varying vec3 vD; varying vec4 vF; varying float vH; varying float vSoft;
void main(){
  float floorK=smoothstep(0.,vSoft*.6,vH);
  vec3 col; float a;
  if(vF.x<63.5){
    vec2 u0=cell(vF.x,vQ), u1=cell(vF.y,vQ);
    vec3 A=mix(texture2D(tVA,u0).rgb,texture2D(tVA,u1).rgb,vF.z);
    a=A.b*vC.a*floorK; if(a<.003) discard;
    vec3 B=mix(texture2D(tVB,u0).rgb,texture2D(tVB,u1).rgb,vF.z);
    vec3 w=vD*vD;
    float front=.35+.65*(A.r+A.g+B.r+B.g)*.25;
    float k=(vD.x>0.?A.r:B.r)*w.x+(vD.y>0.?A.g:B.g)*w.y+(vD.z>0.?front:B.b*1.6)*w.z;
    float amb=(A.g*1.3+A.r+B.r+B.g*.6)/3.9;
    col=vC.rgb*(vA.rgb*(.35+amb*1.1)+vK.rgb*k*1.25)*.3183;
    gl_FragColor=outp((col+vC.rgb*vA.a*(.4+A.b))*a,a);
  } else {
    vec2 u0=cell(vF.x-64.,vQ), u1=cell(vF.y-64.,vQ);
    vec3 T=mix(texture2D(tBlast,u0).rgb,texture2D(tBlast,u1).rgb,vF.z);
    float e=-1.6*log(1.-min(T.g,.985));
    float l=T.b/max(T.r,.05);
    a=T.r*vC.a*floorK;
    col=vC.rgb*(vA.rgb*.8+vK.rgb*(.15+l*1.2))*.3183;
    float t=e*vK.a;
    vec3 hot=heat(t);
    vec3 em=hot*t*vA.a*uGain*floorK;
    gl_FragColor=outp(col*a+em*min(1.,vC.a*3.),a);
  }
}`;

export class Volumes {
  constructor(max, probe) {
    this.max = max; this.p = []; this.probe = probe; this.L = makeLight();
    this.I = quadInstances(max, { iP: 4, iC: 4, iA: 4, iK: 4, iD: 4, iF: 4, iG: 1 });
    const m = shader({ vert: VOL_V, frag: VOL_F, side: THREE.FrontSide, u: { tVA: G.tVA, tVB: G.tVB, tBlast: G.tBlast } });
    this.mesh = new THREE.Mesh(this.I.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; this.mesh.visible = false;
  }
  add(o) {
    if (this.p.length >= this.max) return null;
    const q = SEQ[o.seq || 'smoke'];
    const p = { x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, t: -(o.delay || 0), life: o.life || 2, s0: o.s0 ?? 0.5, s1: o.s1 ?? o.s0 ?? 1,
      r: o.r ?? 0.6, g: o.g ?? 0.6, b: o.b ?? 0.6, a: o.a ?? 0.5, drag: o.drag ?? 1.5, buoy: o.buoy || 0, rot: o.rot ?? Math.random() * 6.283, spin: o.spin || 0,
      f0: q[0] + (o.from || 0) * (q[1] - 1), f1: q[0] + (o.to ?? 1) * (q[1] - 1), fin: o.fin ?? VFX.puffFadeInS, fout: o.fout ?? 0.5, em: o.em || 0, heat: o.heat ?? 1,
      asp: o.asp || 1, turb: o.turb ?? VFX.puffTurbulence, ph: Math.random() * 50, floor: o.floor, ease: o.ease ?? 2, d: 0, cool: o.cool || 0, gnd: o.gnd };
    this.p.push(p); return p;
  }
  update(dt, cam) {
    const P = this.p; let n = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue;
      if (p.t > 0) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.buoy * dt; p.vz *= k;
        if (p.turb) { const s = p.turb * dt * (0.5 + p.s1 * 0.5), u = p.t * 1.3 + p.ph; p.vx += Math.sin(u * 1.7 + p.y) * s; p.vy += Math.sin(u * 1.3 + p.z * 1.3) * s * 0.6; p.vz += Math.cos(u * 1.1 + p.x) * s; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; if (p.vy < 0) { const sp = -p.vy; p.vy = 0; p.vx *= 1 + Math.min(1, sp) * 0.5; p.vz *= 1 + Math.min(1, sp) * 0.5; } }
      }
      p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      P[n++] = p;
    }
    P.length = n;
    P.sort((a, b) => b.d - a.d);
    const { iP, iC, iA, iK, iD, iF, iG } = this.I.A, L = this.L; let m = 0;
    for (let i = 0; i < n; i++) {
      const p = P[i]; if (p.t < 0) continue;
      const u = p.t / p.life, e = 1 - Math.pow(1 - u, p.ease);
      const fo = Math.min(1, (1 - u) / p.fout), a = p.a * Math.min(1, p.fin > 0 ? p.t / p.fin : 1) * fo * fo * (3 - 2 * fo);
      const f = p.f0 + (p.f1 - p.f0) * u, f0 = Math.floor(f), f1 = Math.min(Math.ceil(p.f1), f0 + 1);
      this.probe.live(p.x, p.y, p.z, L);
      const o = m * 4;
      iP.array[o] = p.x; iP.array[o + 1] = p.y; iP.array[o + 2] = p.z; iP.array[o + 3] = p.s0 + (p.s1 - p.s0) * e;
      iC.array[o] = p.r; iC.array[o + 1] = p.g; iC.array[o + 2] = p.b; iC.array[o + 3] = a;
      iA.array[o] = L.amb[0]; iA.array[o + 1] = L.amb[1]; iA.array[o + 2] = L.amb[2]; iA.array[o + 3] = p.em;
      iK.array[o] = L.key[0]; iK.array[o + 1] = L.key[1]; iK.array[o + 2] = L.key[2]; iK.array[o + 3] = p.heat * Math.max(0, 1 - p.cool * u);
      iD.array[o] = L.dir[0]; iD.array[o + 1] = L.dir[1]; iD.array[o + 2] = L.dir[2]; iD.array[o + 3] = p.rot;
      iF.array[o] = f0; iF.array[o + 1] = f1; iF.array[o + 2] = f - f0; iF.array[o + 3] = p.asp;
      iG.array[m] = p.gnd === undefined ? 1e5 : p.y - p.gnd;
      m++;
    }
    this.I.flush(m); this.mesh.visible = m > 0;
  }
  dispose() { this.I.g.dispose(); this.mesh.material.dispose(); }
}

// ------------------------------------------------------------------ light
export const K = { glow: 0, spark: 1, flare: 2, ring: 3, ember: 4, star: 5, shock: 6, glint: 7 };
const SPR_V = `
attribute vec4 iP, iC, iV, iM; // pos+size, colour+alpha, velocity+stretch, kind+seed+age+rot
uniform float uPx;
varying vec2 vQ; varying vec4 vC; varying vec4 vM; varying float vAsp;
void main(){
  vec2 q=position.xy; vQ=q; vC=iC; vM=iM;
  vec4 mv=viewMatrix*vec4(iP.xyz,1.); float d=max(-mv.z,.05);
  float size=iP.w, mn=uPx*d*${VFX.sparkMinPx.toFixed(2)};
  float k=1.; if(size<mn){ k=size/mn; size=mn; }
  vAsp=1.;
  if(iV.w>0.){
    vec3 v=mat3(viewMatrix)*iV.xyz;
    vec2 ax=v.xy; float sp=length(ax);
    float len=sp*iV.w;
    vec2 dir=sp>1e-5?ax/sp:vec2(1.,0.);
    float half_=size+len*.5; vAsp=half_/size;
    mv.xy-=dir*len*.5;
    mv.xy+=dir*q.x*half_+vec2(-dir.y,dir.x)*q.y*size;
    k*=mix(1.,.55,sat(len/(size*20.)));
  } else {
    float s=sin(iM.w), c=cos(iM.w); mv.xy+=mat2(c,s,-s,c)*q*size;
  }
  vC.rgb*=k*k*(iV.w>0.?1./max(k,.2):1.);
  vC.a*=smoothstep(.15,.6,d);
  gl_Position=projectionMatrix*mv;
}`;
const SPR_F = `
varying vec2 vQ; varying vec4 vC; varying vec4 vM; varying float vAsp;
void main(){
  float kind=vM.x, r=length(vQ), a=0.; vec3 c=vC.rgb;
  if(kind<.5){ if(r>1.) discard; a=exp(-r*r*7.)*.8+pow(1.-r,3.)*.35; }
  else if(kind<1.5){ // streak: bright head, fading tail
    float x=(vQ.x*.5+.5); float y=vQ.y; float core=exp(-y*y*5.);
    float along=vAsp>1.3?pow(x,1.6)*smoothstep(1.,.93,x):exp(-r*r*5.);
    a=core*along; c=mix(c,vec3(max(c.r,max(c.g,c.b))),core*x*.35);
  }
  else if(kind<2.5){ if(r>1.) discard; // flare with a horizontal streak
    float core=exp(-r*r*40.)*2.+exp(-r*5.)*.5;
    float st=exp(-abs(vQ.y)*60.)*pow(max(1.-abs(vQ.x),0.),2.)*.8+exp(-abs(vQ.x)*70.)*pow(max(1.-abs(vQ.y),0.),3.)*.3;
    a=(core+st)*(1.-smoothstep(.8,1.,r)); c=mix(c,vec3(max(c.r,max(c.g,c.b))),sat(core-.6)); }
  else if(kind<3.5){ if(r>1.) discard; float an=ang(vQ)/TAU; float seg=step(.12,fract(an*24.+vM.y));
    a=exp(-abs(r-.9)*90.)*1.4*seg+exp(-abs(r-.9)*14.)*.25+exp(-abs(r-.8)*120.)*.5; }
  else if(kind<4.5){ if(r>1.) discard; a=exp(-r*r*6.)*(.65+.35*sin(uRaw*23.+vM.y*90.)); }
  else if(kind<5.5){ if(r>1.) discard; float an=ang(vQ)+vM.y*6.; float rays=pow(abs(sin(an*5.+sin(an*3.)*2.)),18.)+pow(abs(sin(an*7.+1.)),30.)*.6;
    a=exp(-r*r*30.)*2.5+rays*pow(1.-r,2.5)*1.2+exp(-r*6.)*.4; c=mix(c,vec3(max(c.r,max(c.g,c.b))),sat(a-1.)); }
  else if(kind<6.5){ if(r>1.) discard; float an=ang(vQ); float n=texture2D(tN,vec2(an/TAU*2.+vM.y,r*.3+vM.z*.2)).r;
    float w=.06+.1*vM.z; float q2=(r-.82-(n-.5)*.12)/w; a=exp(-q2*q2)*(.4+n*1.2)*(1.-smoothstep(.9,1.,r)); }
  else { if(r>1.) discard; float d=abs(vQ.x)+abs(vQ.y); a=exp(-d*d*10.)*1.2+exp(-abs(vQ.x)*30.)*exp(-abs(vQ.y)*4.)*.6+exp(-abs(vQ.y)*30.)*exp(-abs(vQ.x)*4.)*.6; }
  gl_FragColor=outp(c*a*vC.a*uGain,0.);
}`;

export class Sprites {
  constructor(max) {
    this.max = max; this.p = []; this.free = []; this.ground = null; this.onBounce = null;
    this.I = quadInstances(max, { iP: 4, iC: 4, iV: 4, iM: 4 });
    this.mesh = new THREE.Mesh(this.I.g, shader({ vert: SPR_V, frag: SPR_F, side: THREE.FrontSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.visible = false;
  }
  add(x, y, z, k, r, g, b, s0, s1, life) {
    if (this.p.length >= this.max) return null;
    const p = this.free.pop() || {};
    p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.k = k; p.r = r; p.g = g; p.b = b; p.a = 1; p.s0 = s0; p.s1 = s1; p.t = 0; p.life = life;
    p.drag = 0; p.grav = 0; p.st = 0; p.rot = 0; p.spin = 0; p.seed = Math.random(); p.fin = 0; p.cool = 0; p.bounce = 0; p.fl = undefined; p.ease = 1; p.fade = 2; p.turb = 0; p.follow = null;
    this.p.push(p); return p;
  }
  update(dt) {
    const P = this.p, { iP, iC, iV, iM } = this.I.A; let n = 0, m = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt;
      if (p.t >= p.life) { this.free.push(p); continue; }
      P[n++] = p; if (p.t < 0) continue;
      if (p.follow) { p.x = p.follow.x; p.y = p.follow.y; p.z = p.follow.z; }
      else {
        const k = p.drag ? Math.exp(-p.drag * dt) : 1;
        p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
        if (p.turb) { const u = p.t * 3 + p.seed * 40, s = p.turb * dt; p.vx += Math.sin(u * 1.3) * s; p.vy += Math.sin(u * 1.7 + 2) * s; p.vz += Math.cos(u * 1.1) * s; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.bounce && p.fl !== undefined && p.y < p.fl && p.vy < 0) {
          p.y = p.fl; p.vy = -p.vy * VFX.sparkBounce * (0.6 + Math.random() * 0.8);
          p.vx = p.vx * VFX.sparkFriction + (Math.random() - 0.5) * 0.8; p.vz = p.vz * VFX.sparkFriction + (Math.random() - 0.5) * 0.8;
          p.bounce--; if (this.onBounce) this.onBounce(p);
        }
      }
      p.rot += p.spin * dt;
      const u = p.t / p.life, e = p.ease === 1 ? u : 1 - Math.pow(1 - u, p.ease);
      const a = p.a * (p.fin ? Math.min(1, u / p.fin) : 1) * (p.fade === 2 ? 1 - u * u : p.fade === 1 ? 1 - u : Math.pow(1 - u, p.fade));
      let r = p.r, g = p.g, b = p.b;
      if (p.cool) { const c = u * p.cool; g *= 1 - 0.6 * c; b *= Math.max(0, 1 - 1.1 * c); r *= 1 - 0.25 * c; }
      const o = m * 4;
      iP.array[o] = p.x; iP.array[o + 1] = p.y; iP.array[o + 2] = p.z; iP.array[o + 3] = p.s0 + (p.s1 - p.s0) * e;
      iC.array[o] = r; iC.array[o + 1] = g; iC.array[o + 2] = b; iC.array[o + 3] = a;
      iV.array[o] = p.vx; iV.array[o + 1] = p.vy; iV.array[o + 2] = p.vz; iV.array[o + 3] = p.st;
      iM.array[o] = p.k; iM.array[o + 1] = p.seed; iM.array[o + 2] = u; iM.array[o + 3] = p.rot;
      m++;
    }
    P.length = n; this.I.flush(m); this.mesh.visible = m > 0;
  }
  clear() { for (const p of this.p) this.free.push(p); this.p.length = 0; this.I.flush(0); this.mesh.visible = false; }
  dispose() { this.I.g.dispose(); this.mesh.material.dispose(); }
}
