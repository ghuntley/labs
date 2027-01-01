import { ENV, BRDF } from './common.js';
import { m4, mul, ortho, viewFrom, lookBasis, basis } from './math.js';
import { platingTexture, markingsTexture } from './skins.js';

const VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aAttr;
uniform mat4 uVP, uM;
uniform vec4 uHingeP[8]; // pivot, angle
uniform vec3 uHingeA[8];
out vec3 vRel; out vec3 vN; out vec3 vObj; out vec3 vObjN; flat out vec2 vMat; out float vAO;
vec3 rot(vec3 v,vec3 k,float a){ float c=cos(a),s=sin(a); return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c); }
void main(){
  vec3 p=aPos, n=aNor;
  int part=int(aAttr.z+.5);
  if(part>0){ vec4 h=uHingeP[part-1]; vec3 k=uHingeA[part-1]; p=h.xyz+rot(p-h.xyz,k,h.w); n=rot(n,k,h.w); }
  vec4 w=uM*vec4(p,1.);
  vRel=w.xyz; vN=mat3(uM)*n; vObj=aPos; vObjN=aNor; vMat=aAttr.xw; vAO=aAttr.y;
  gl_Position=uVP*w;
}`;

const FS = ENV + BRDF + `
in vec3 vRel; in vec3 vN; in vec3 vObj; in vec3 vObjN; flat in vec2 vMat; in float vAO;
out vec4 o;
uniform sampler2D uPlate, uMarks, uNoise;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowM;
uniform vec4 uShadowP; // enabled, texel, 0, 0
uniform vec3 uColA, uColB, uColC;
uniform vec4 uInst;  // sun visibility, hit flash, burner glow, markings on
uniform vec4 uInst2; // plating scale, damage, emissive gain, seed
uniform vec3 uLamps[4]; uniform vec3 uLampCol[4];
uniform vec3 uGlowCol;

uniform mat4 uNM;
uniform vec3 uFill;
float sat_(float x){return clamp(x,0.,1.);}
float shadowAt(vec3 rel,vec3 n){
  if(uShadowP.x<.5) return 1.;
  vec4 s=uShadowM*vec4(rel+n*.04,1.);
  vec3 c=s.xyz*.5+.5;
  if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  #ifdef SOFT
  float t=uShadowP.y*1.2, r=0.;
  r+=texture(uShadow,vec3(c.xy+vec2(-t,-t*.5),c.z-.0015));
  r+=texture(uShadow,vec3(c.xy+vec2(t*.5,-t),c.z-.0015));
  r+=texture(uShadow,vec3(c.xy+vec2(t,t*.5),c.z-.0015));
  r+=texture(uShadow,vec3(c.xy+vec2(-t*.5,t),c.z-.0015));
  return r*.25;
  #else
  return texture(uShadow,vec3(c.xy,c.z-.0015));
  #endif
}

void main(){
  int mat=int(vMat.x+.5); float prm=vMat.y;
  float dist=length(vRel); vec3 V=-vRel/dist;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 on=normalize(vObjN);
  vec3 an=abs(on);

  // dominant-axis projection for plating
  vec2 puv; vec3 T,B;
  if(an.y>an.x&&an.y>an.z){puv=vObj.xz;T=vec3(1,0,0);B=vec3(0,0,1);}
  else if(an.x>an.z){puv=vObj.zy;T=vec3(0,0,1);B=vec3(0,1,0);}
  else {puv=vObj.xy;T=vec3(1,0,0);B=vec3(0,1,0);}
  puv=puv*uInst2.x+uInst2.w;
  vec3 pl=texture(uPlate,puv).rgb;
  float seam=1.-pl.r, tone=pl.g-.5, grime=pl.b-.5;

  vec3 alb=uColA; float rough=.42, metal=0.; vec3 emis=vec3(0); float plate=1.; float coat=0.;
  float ao=vAO;

  if(mat<=1||mat==7){
    alb=mat==0?uColA:mat==1?uColB:uColC;
    if(uInst.w>.5&&mat<=1){
      vec2 top=vec2(.25+vObj.x/44.,.5+vObj.z/22.);
      float sd=vObj.x>0.?1.:-1.;
      vec2 sid=vec2(.75-sd*vObj.z/44.,(sd>0.?.25:.75)-(vObj.y-1.5)/22.);
      float wt=smoothstep(.45,.7,an.y);
      vec3 mk=mix(texture(uMarks,sid).rgb,texture(uMarks,top).rgb,wt);
      if(on.y<-.5) mk*=vec3(.6,0.,.5);
      if(mat==0) alb=mix(alb,uColB,mk.r);
      alb=mix(alb,uColC,mk.g*(mat==1?.6:1.));
      alb=mix(alb,vec3(.5),mk.b*.7);
    } else if(mat==0&&uInst.w<.5){
      vec2 cq=(vObj.xz+vObj.y*.6)*uInst2.x*2.2+uInst2.w*7.;
      cq=mat2(.8,.6,-.6,.8)*cq;
      vec2 ci=floor(cq*vec2(1.,1.7)); vec2 cf=fract(cq*vec2(1.,1.7));
      float tri=step(cf.x,cf.y);
      float cm=fract(sin(dot(ci+tri*.37,vec2(12.9898,78.233)))*43758.5453);
      alb=mix(alb,uColB,step(.55,cm)*.8);
    }
    rough=.40+tone*.4; coat=.2;
  } else if(mat==2){ alb=vec3(.26,.26,.27); metal=1.; rough=.45; plate=.5; }
  else if(mat==3){ alb=vec3(.01,.012,.015); rough=.04; metal=0.; plate=0.; coat=1.; }
  else if(mat==4){
    float g=fract(atan(on.y,on.x)*3.82);
    float bl=texture(uNoise,vec2(vObj.x*.9+vObj.y*.7,vObj.z*.35)).g;
    alb=mix(vec3(.16,.13,.11),vec3(.10,.10,.13),smoothstep(.35,.65,bl));
    alb*=.7+.3*smoothstep(0.,.15,g);
    metal=.85; rough=.5; plate=.3;
    emis=vec3(1.,.35,.1)*uInst.z*.25*smoothstep(.3,.7,pl.b);
  }
  else if(mat==5){ alb=vec3(.025); rough=.7; plate=.2; ao*=.5; }
  else if(mat==6){ alb=vec3(.1); emis=uGlowCol*(prm>0.?prm*2.:1.)*uInst2.z; plate=0.; }
  else if(mat==8){ alb=mix(uColA,vec3(.2),.5)*.8; rough=.55; plate=.15; }
  else if(mat==9){ alb=vec3(.62,.62,.6); rough=.35; plate=.2;
    float band=step(.92,fract(vObj.z*.9)); alb=mix(alb,vec3(.5,.35,.05),band); }
  else if(mat==10){ alb=vec3(.05); rough=.6; plate=0.;
    float fl=.8+.2*sin(uTime*60.+vObj.x*9.);
    emis=mix(vec3(1.,.28,.06),vec3(1.,.62,.3),sat_(uInst.z))*(.8+uInst.z*5.)*fl*uInst2.z; }
  else if(mat==11){ alb=vec3(.2,.19,.17)*(1.+grime*1.2); rough=.9; plate=.15;
    alb*=.7+.6*texture(uNoise,puv*.7).r; }
  else if(mat==12){ alb=vec3(.07,.072,.075)*(1.+grime*2.+tone*.8); rough=.75; plate=.5; }
  else if(mat==13){ alb=vec3(.1); plate=0.;
    vec3 lc=prm<.5?vec3(1.,.05,.03):prm<1.5?vec3(.05,1.,.2):prm<2.5?vec3(1.)*(step(.93,fract(uTime*.8))*3.+.1):prm<3.5?vec3(1.,.6,.2):vec3(1.,.1,.05)*(.4+.6*step(.5,fract(uTime*1.2)));
    emis=lc*6.*uInst2.z; }
  else if(mat==14){ alb=uColA*(1.+grime+tone*.5); if(vObj.y<1.5&&prm<.5) alb=vec3(.10,.035,.03); rough=.55; metal=.2; }
  else if(mat==15){ alb=uColB; rough=.8; plate=0.; }

  alb*=1.+tone*.35*plate;
  alb*=1.-seam*.55*plate;
  alb*=1.+grime*.9*plate;
  rough=clamp(rough+grime*.5*plate+seam*.2*plate,.04,1.);

  #ifdef SOFT
  if(plate>.3){
    // bevelled seams catch the light
    float e=1./1024.;
    vec2 g=vec2(texture(uPlate,puv+vec2(e,0)).r,texture(uPlate,puv+vec2(0,e)).r)-pl.r;
    vec3 dO=(T*g.x+B*g.y);
    N=normalize(N+(mat3(uNM)*dO)*1.5*plate);
  }
  #endif

  if(uInst2.y>0.){ float sc=texture(uNoise,puv*.6).r*.65+texture(uNoise,puv*2.3).g*.35; float th=.62-uInst2.y*.25; float burn=smoothstep(th,th+.08,sc); alb*=1.-.75*burn; rough=mix(rough,.9,burn); metal*=1.-burn; emis+=vec3(1.,.28,.04)*smoothstep(th+.1,th+.16,sc)*(.6+.4*sin(uTime*9.+sc*40.))*2.5*uInst2.z; }

  vec3 f0=mix(vec3(.04),alb,metal);
  if(mat==3) f0=vec3(.10,.085,.05); // gold-tinted canopy coating
  vec3 dif=alb*(1.-metal);
  float nv=clamp(dot(N,V),1e-3,1.);
  float nl=max(dot(N,uSunDir),0.);
  float sh=uInst.x*(nl>0.?shadowAt(vRel,N):0.);
  vec3 H=normalize(uSunDir+V);
  float a=max(rough*rough,.002);
  vec3 F=F_Schlick(f0,max(dot(H,V),0.));
  vec3 spec=D_GGX(max(dot(N,H),0.),a)*V_Smith(nv,nl,a)*F*3.14159;
  vec3 c=(dif*(1.-F)+min(spec,vec3(30.)))*uSunCol*nl*sh;

  float so=ao;
  vec3 amb=mix(uGndAmb,uSkyAmb,N.y*.5+.5);
  amb=mix(amb,envCol(N,6.),.5);
  c+=dif*amb*so;
  c+=dif*uFill*(.35+.65*max(dot(N,normalize(V+vec3(0,.6,0))),0.))*so;
  vec3 R=reflect(-V,N);
  float specOcc=clamp(pow(nv+so,exp2(-16.*rough-1.))-1.+so,0.,1.);
  vec3 env=envCol(R,rough*7.);
  c+=env*envBRDF(f0,rough,nv)*specOcc*(.35+.65*max(uInst.x,.4));
  if(coat>0.&&mat!=3){ c+=env*(.04+.96*pow(1.-nv,5.))*coat*.25*specOcc; }

  for(int i=0;i<4;i++){
    vec3 d=uLamps[i]-vRel; float q=dot(d,d); vec3 L=d*inversesqrt(q+1e-3);
    float l=max(dot(N,L),0.);
    vec3 hh=normalize(L+V);
    c+=(dif+f0*D_GGX(max(dot(N,hh),0.),max(a,.08))*.6)*uLampCol[i]*l/(1.+q*.004)*(.4+.6*so);
  }
  c+=emis;
  c+=vec3(1.,.7,.45)*uInst.y*(.5+2.5*pow(1.-nv,2.))*uInst2.z;
  c=applyFog(c,-V,dist);
  o=vec4(c,1.);
}`;

const SHADOW_FS = `void main(){}`;

export class Objects {
  constructor(R) {
    this.R = R; const G = this.G = R.G, gl = this.gl = G.gl;
    const q = R.q;
    this.prog = G.program(VS, FS, q.detail ? '#define SOFT' : '', 'objects');
    this.sprog = G.program(VS, SHADOW_FS, '', 'shadow');
    this.plate = platingTexture(G, q.tex >= 512 ? 1024 : 512);
    this.marks = markingsTexture(G, q.tex >= 512 ? 1024 : 512);
    this.models = {};
    if (q.shadow) {
      this.sm = G.target(q.shadow, q.shadow, null, { depth: true });
      gl.bindTexture(gl.TEXTURE_2D, this.sm.depth.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    } else {
      this.dummy = G.texture(1, 1, gl.DEPTH_COMPONENT24);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    }
    this.shadowM = m4(); this.tmpV = m4(); this.tmpP = m4();
    this.list = [];
    this.hp = new Float32Array(32); this.ha = new Float32Array(24);
  }
  add(name, data) {
    const mesh = this.G.mesh(data.vertices, [[0, 3], [1, 3], [2, 4]], data.indices);
    const r = Math.max(...data.min.map(Math.abs), ...data.max.map(Math.abs));
    this.models[name] = { ...data, vertices: null, indices: null, mesh, radius: r };
    return this.models[name];
  }
  begin() { this.list.length = 0; this.caster = null; }
  // inst: {model, pos(rel), r,u,f, s, colA,colB,colC, sun, flash, burn, marks, plate, dmg, glow, angles}
  push(inst) {
    const m = this.models[inst.model];
    if (!m) return;
    inst.m = m;
    inst.M = basis(inst.M || m4(), inst.r, inst.u, inst.f, inst.pos, inst.s || 1);
    this.list.push(inst);
    return inst;
  }
  setHinges(p, inst) {
    const hs = inst.m.hinges;
    if (!hs.length) return;
    for (let i = 0; i < hs.length && i < 8; i++) {
      const h = hs[i];
      this.hp.set(h.p, i * 4); this.hp[i * 4 + 3] = (inst.angles?.[i + 1] || 0) * (h.flip ? -1 : 1);
      this.ha.set(h.a, i * 3);
    }
    p.set('uHingeP', this.hp).set('uHingeA', this.ha);
  }
  drawShadow(world) {
    if (!this.sm || !this.caster) return;
    const gl = this.gl, c = this.caster, R = c.m.radius * (c.s || 1) * 0.85;
    const L = world.sky.sunDir;
    const b = lookBasis([-L[0], -L[1], -L[2]], Math.abs(L[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0]);
    const eye = [c.pos[0] + L[0] * R * 2, c.pos[1] + L[1] * R * 2, c.pos[2] + L[2] * R * 2];
    viewFrom(this.tmpV, b.r, b.u, L, eye);
    ortho(this.tmpP, -R, R, -R, R, R * 0.5, R * 3.5);
    mul(this.shadowM, this.tmpP, this.tmpV);
    this.G.bind(this.sm);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.sprog.use().set('uVP', this.shadowM).set('uM', c.M);
    this.setHinges(this.sprog, c);
    c.m.mesh.draw();
  }
  visible(inst) {
    const cam = this.R.cam, p = inst.pos, r = inst.m.radius * (inst.s || 1) * 1.2;
    const z = p[0] * cam.f[0] + p[1] * cam.f[1] + p[2] * cam.f[2];
    if (z < -r) return false;
    const x = Math.abs(p[0] * cam.r[0] + p[1] * cam.r[1] + p[2] * cam.r[2]);
    const y = Math.abs(p[0] * cam.u[0] + p[1] * cam.u[1] + p[2] * cam.u[2]);
    const ty = 1 / this.R.proj[5] + 0.1, tx = 1 / this.R.proj[0] + 0.1;
    return x - r * 1.5 < z * tx && y - r * 1.5 < z * ty;
  }
  draw(world, f) {
    if (!this.list.length) return;
    const gl = this.gl, p = this.prog;
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const useSh = !!(this.sm && this.caster);
    p.use().all(world.u).all({
      uVP: this.R.vp, uPlate: this.plate, uMarks: this.marks, uNoise: this.R.tex.noise,
      uShadow: this.sm ? this.sm.depth : this.dummy, uShadowM: this.shadowM,
      uLamps: f.lamps || Z12, uLampCol: f.lampCol || Z12, uFill: world.env.fill || Z3,
    });
    const gain = 1 / world.env.exposure * (world.env.moon ? 1.3 : 1);
    for (const i of this.list) {
      if (!this.visible(i)) continue;
      p.set('uM', i.M).set('uNM', i.M)
        .set('uShadowP', [useSh && i === this.caster ? 1 : 0, this.sm ? 1 / this.sm.w : 0, 0, 0])
        .set('uColA', i.colA || DEF).set('uColB', i.colB || i.colA || DEF).set('uColC', i.colC || DEF)
        .set('uGlowCol', i.glowCol || GLOW)
        .set('uInst', [i.sun ?? 1, i.flash || 0, i.burn || 0, i.marks ? 1 : 0])
        .set('uInst2', [i.plate || i.m.plate || 0.11, i.dmg || 0, (i.glow ?? 1) * gain * 1.5, i.seed || 0]);
      this.setHinges(p, i);
      i.m.mesh.draw();
    }
    gl.disable(gl.CULL_FACE);
  }
}
const Z3 = [0, 0, 0], Z12 = new Float32Array(12), DEF = [0.3, 0.3, 0.3], GLOW = [0.6, 1, 0.5];
