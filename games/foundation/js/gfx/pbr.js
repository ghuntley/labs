// Physically based surfaces for everything solid in the game.
//
//  - GGX microfacet specular, multiple-scattering compensation, image-based light
//  - silhouette parallax occlusion mapping with self-shadowing (see core/relief.js)
//  - smudges and scratches, weathering, edge wear and projected decals
//  - sun shadows, bounce light, rim light and subsurface scattering
import * as THREE from './three.js';
import { tex, dropTex, U, GLSL, fsMat } from './core.js';
import { ENV } from './env.js';
import { prepare, freeShell, SHELL_W } from '../../core/relief.js';

// ------------------------------------------------------------------ texture library
// Layers whose fourth colour channel carries metalness instead of occlusion.
const METAL_LAYERS = new Set(['hull']);
// Mean linear albedo of each layer, so that `base` can name the colour wanted.
export const MEAN = { ash: [.1, .085, .069], blocks: [.304, .247, .177], cloth: [.536, .536, .536], concrete: [.361, .336, .263], grass: [.235, .246, .091], hull: [.485, .484, .479], ice: [.643, .671, .69],
  leaf: [.075, .131, .018], paving: [.219, .221, .211], rock: [.186, .127, .087], sand: [.407, .243, .124], snow: [.634, .632, .647], stone: [.231, .22, .194], trim: [.614, .614, .614] };
let packer;
export class Library {
  constructor(gfx, names, size) { this.gfx = gfx; this.names = names; this.size = size; this.layer = Object.fromEntries(names.map((n, i) => [n, i])); }
  async load() {
    const n = this.names.length, S = this.size;
    const imgs = await Promise.all(this.names.map(m => Promise.all(['c', 'n', 'm'].map(k => tex(`pbr/${m}_${k}.webp`, { srgb: false, aniso: 1 })))));
    [this.wear, this.decals] = await Promise.all([tex('pbr/wear.webp', { srgb: false, repeat: true }), tex('pbr/decals.webp', { srgb: false, aniso: 8 })]);
    const mk = () => {
      const rt = new THREE.WebGLArrayRenderTarget(S, S, n, { depthBuffer: false }), t = rt.texture;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(this.gfx.q.aniso || 4, this.gfx.r.capabilities.getMaxAnisotropy());
      return rt;
    };
    this.A = mk(); this.B = mk();
    packer ||= fsMat(`uniform sampler2D a,b; uniform vec4 pick;
      void main(){ vec4 x=texture2D(a,vUv), y=texture2D(b,vUv); gl_FragColor=vec4(x.rgb,dot(y,pick)); }`, { a: U(null), b: U(null), pick: U(new THREE.Vector4()) });
    const r = this.gfx.r, prev = r.getRenderTarget(), u = packer.uniforms;
    imgs.forEach(([c, nn, m], i) => {
      u.a.value = c; u.b.value = m; u.pick.value.set(METAL_LAYERS.has(this.names[i]) ? 0 : 1, 0, METAL_LAYERS.has(this.names[i]) ? 1 : 0, 0);
      this.gfx.quad.material = packer; r.setRenderTarget(this.A, i); r.render(this.gfx.quad, this.gfx.cam);
      u.a.value = nn; u.pick.value.set(0, 1, 0, 0);
      r.setRenderTarget(this.B, i); r.render(this.gfx.quad, this.gfx.cam);
    });
    r.setRenderTarget(prev);
    for (const m of this.names) for (const k of ['c', 'n', 'm']) dropTex(`pbr/${m}_${k}.webp`);
    return this;
  }
  dispose() { this.A?.dispose(); this.B?.dispose(); }
}

// ------------------------------------------------------------------ tables
const MW = 8, DW = 6;
class Table {
  constructor(w, max) {
    this.w = w; this.max = max; this.n = 0; this.data = new Float32Array(w * 4 * max);
    this.tex = new THREE.DataTexture(this.data, w, max, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
  }
  push(rows) {
    if (this.n >= this.max) return this.max - 1;
    rows.forEach((r, i) => this.data.set(r, (this.n * this.w + i) * 4)); this.tex.needsUpdate = true; return this.n++;
  }
  clear() { this.n = 0; }
  dispose() { this.tex.dispose(); }
}
export const KIND = { std: 0, glow: 1, glass: 2, facade: 3, leaf: 4, skin: 5 };

export class Materials {
  constructor(lib, max = 128) { this.lib = lib; this.t = new Table(MW, max); this.ids = {}; this.defs = []; }
  /**
   * tex: layer name. tile: units per repeat. depth: relief depth in the same units.
   * col tints the layer, or base sets its mean colour; detail scales its contrast. rough = map*rough + roughAdd. metal scales or sets metalness.
   * wear: edge wear exposing `under`. imperf: smudges and scratches. weather: how much weather it takes.
   * sss: [r,g,b,amount] subsurface colour; through: light passing through thin parts.
   */
  add(name, d) {
    const layer = this.lib.layer[d.tex || this.lib.names[0]] ?? 0, mapped = METAL_LAYERS.has(d.tex);
    const kind = KIND[d.kind || 'std'];
    const mean = MEAN[d.tex] || [1, 1, 1], det = d.detail ?? 1;
    const col = d.base ? d.base.map((c, i) => c / (0.45 + (mean[i] - 0.45) * det)) : d.col || [1, 1, 1], under = d.under || [0.56, 0.57, 0.58], sss = d.sss || [0, 0, 0, 0], x = d.x || [0, 0, 0, 0];
    const id = this.t.push([
      [...col, layer],
      [1 / (d.tile || 2), d.depth ?? 0.03, d.rough ?? 1, d.roughAdd ?? 0],
      [d.metal ?? (mapped ? 1 : 0), d.bump ?? 1, d.wear ?? 0.5, d.imperf ?? 0.5],
      [d.weather ?? 1, sss[3] || 0, d.emit || 0, kind + (mapped ? 16 : 0) + (d.tex ? 0 : 32)],
      [sss[0], sss[1], sss[2], d.through || 0],
      [...under, d.underMetal ?? 1],
      [d.detail ?? 1, d.underRough ?? 0.3, d.wearWidth ?? 0.04, d.coat || 0],
      x,
    ]);
    this.ids[name] = id; this.defs[id] = d; return id;
  }
  id(n) { return this.ids[n] ?? 0; }
  dispose() { this.t.dispose(); }
}

export const DECAL = { empire: 0, foundation: 1, pad: 2, hazard: 3, num: 4, farstar: 5, navy: 6, nostep: 7, chevron: 8, atom: 9, scorch: 10, oil: 11, crack: 12, drip: 13, lane: 14, cargo: 15 };
export class Decals {
  constructor(max = 128) { this.t = new Table(DW, max); }
  get n() { return this.t.n; }
  // A projector centred at c, facing n, with `up` along the top of the image. size: full width (and height).
  add(cell, c, n, up, size, o = {}) {
    const N = new THREE.Vector3(...n).normalize(), Y = new THREE.Vector3(...up); Y.addScaledVector(N, -Y.dot(N)).normalize();
    const X = new THREE.Vector3().crossVectors(Y, N);
    const [w, h] = Array.isArray(size) ? size : [size, size], d = o.depth ?? Math.max(w, h) * 0.5;
    const inv = (v, s) => [v.x / s, v.y / s, v.z / s];
    return this.t.push([[...c, typeof cell === 'string' ? DECAL[cell] : cell], [...inv(X, w / 2), o.alpha ?? 1], [...inv(Y, h / 2), o.rough ?? 0.5], [...inv(N, d), o.glow || 0],
      [...(o.a || [0.8, 0.8, 0.8]), o.metal || 0], [...(o.b || [0.05, 0.05, 0.05]), o.worn ?? 0.3]]);
  }
  clear() { this.t.clear(); }
  dispose() { this.t.dispose(); }
}

// ------------------------------------------------------------------ lighting shared by a scene
export const MAXL = 8;
export class Lighting {
  constructor(gfx, env, shadow) {
    this.gfx = gfx; this.env = env; this.shadow = shadow;
    const v3 = (x = 0, y = 0, z = 0) => U(new THREE.Vector3(x, y, z)), v4 = (x = 0, y = 0, z = 0, w = 0) => U(new THREE.Vector4(x, y, z, w));
    this.u = {
      tEnv: U(env?.texture || null), tShadow: U(shadow?.texture || null), uShadowM: U(shadow ? shadow.mat : new THREE.Matrix4()), uShadowP: v4(0, 0, 0, 0),
      uSunD: v3(0, 1, 0), uSunC: v3(3, 3, 3), uAmb: v3(1, 1, 1),
      uBounceD: v3(0, -1, 0), uBounceC: v3(), uRimD: v3(0, 0, -1), uRimC: v3(),
      uLP: U(Array.from({ length: MAXL }, () => new THREE.Vector4())), uLC: U(Array.from({ length: MAXL }, () => new THREE.Vector4())), uLN: U(0),
      uDust: v4(0.5, 0.45, 0.4, 0), uGrime: v4(0.1, 0.08, 0.06, 0.3), uWet: v4(0, 0, 0, 0), uTime: U(0), uPix: U(0.001),
    };
    this.lights = [];
  }
  // lights: [{ p:[x,y,z], r, c:[r,g,b], soft }]  soft > 0 wraps like an area of bounced light
  setLights(list) {
    const n = Math.min(list.length, this.gfx.q.lights ?? MAXL, MAXL); this.lights = list;
    for (let i = 0; i < n; i++) { const l = list[i]; this.u.uLP.value[i].set(l.p[0], l.p[1], l.p[2], l.r); this.u.uLC.value[i].set(l.c[0], l.c[1], l.c[2], l.soft || 0); }
    this.u.uLN.value = n;
  }
  sync(cam) {
    if (this.shadow) this.u.uShadowP.value.set(1 / this.shadow.size, this.shadow.texel, 1 / this.shadow.range, 1);
    this.u.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.gfx.ph;
  }
}

export const BRDF = `
const float PI=3.14159265;
float D_GGX(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Smith(float nv,float nl,float a){ float a2=a*a; return .5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2),1e-5); }
vec3 F_Schlick(vec3 f0,float c){ float f=pow(1.-c,5.); return f0+(1.-f0)*f; }
vec2 envBRDF(float r,float nv){ vec4 k=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y; return vec2(-1.04,1.04)*a+k.zw; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

export const LIGHT = `${BRDF}${ENV}
uniform vec3 uSunD,uSunC,uAmb,uBounceD,uBounceC,uRimD,uRimC; uniform float uTime;
uniform vec4 uLP[${MAXL}],uLC[${MAXL}]; uniform int uLN;
uniform highp sampler2D tShadow; uniform mat4 uShadowM; uniform vec4 uShadowP;

float sunShadow(vec3 P,vec3 N){
#if PCF>0
  if(uShadowP.w<.5) return 1.;
  float nl=clamp(dot(N,uSunD),0.,1.);
  vec3 q=(uShadowM*vec4(P+N*uShadowP.y*(1.5+2.*(1.-nl)),1.)).xyz;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.;
  float z=q.z-uShadowP.y*uShadowP.z*1.2;
  float a=ign(gl_FragCoord.xy)*6.283; vec2 cs=vec2(cos(a),sin(a));
  float s=0.;
  for(int i=0;i<PCF;i++){
    float r=sqrt((float(i)+.5)/float(PCF))*1.8, t=float(i)*2.4;
    vec2 o=vec2(cos(t),sin(t))*r; o=mat2(cs.x,cs.y,-cs.y,cs.x)*o;
    s+=step(z,textureLod(tShadow,q.xy+o*uShadowP.x,0.).r);
  }
  s/=float(PCF);
  vec2 e=min(q.xy,1.-q.xy); return mix(1.,s,smoothstep(0.,.04,min(e.x,e.y)));
#else
  return 1.;
#endif
}

struct Surf { vec3 alb; vec3 N; vec3 Ng; float rough; float metal; float ao; vec3 sss; float sssK; float through; float sheen; };

// Returns radiance; amb receives the share owed to ambient light, for screen-space occlusion.
vec3 shade(Surf s,vec3 P,vec3 V,float vis,out float amb){
  vec3 N=s.N; float nv=max(dot(N,V),1e-3);
  float r=clamp(s.rough,.045,1.), a=r*r;
  vec3 f0=mix(vec3(.04),s.alb,s.metal), dif=s.alb*(1.-s.metal);
  vec2 eb=envBRDF(r,nv); vec3 comp=1.+f0*(1./max(eb.x+eb.y,.2)-1.);

  // sun
  float ndl=dot(N,uSunD), nl=max(ndl,0.);
  vec3 H=normalize(uSunD+V); float nh=max(dot(N,H),0.), vh=max(dot(V,H),0.);
  vec3 F=F_Schlick(f0,vh);
  float geo=smoothstep(-.02,.12,dot(s.Ng,uSunD));
  vec3 direct=(dif/PI*(1.-F)+D_GGX(nh,a)*V_Smith(nv,nl,a)*F*comp)*nl*uSunC*vis*geo;
  if(s.sssK>0.){
    // light carried under the surface past the terminator, reddened on the way
    vec3 w=s.sss*s.sssK*.6;
    vec3 wrapped=clamp((vec3(ndl)+w)/(1.+w),0.,1.); wrapped*=wrapped*(3.-2.*wrapped)*.5+wrapped*.5;
    float sv=mix(vis,1.,.25*s.sssK);
    direct+=dif/PI*max(wrapped-nl*geo,0.)*s.sss*1.6*uSunC*sv;
    // and through thin edges toward the eye
    vec3 Hb=normalize(uSunD+N*.4);
    float tr=pow(clamp(dot(V,-Hb),0.,1.),4.)*s.through+s.through*.15*clamp(-ndl*.5+.5,0.,1.);
    direct+=dif*s.sss*tr*uSunC*mix(vis,1.,.35)*.5;
  }
  if(s.sheen>0.) direct+=s.alb*s.sheen*pow(1.-nv,4.)*nl*uSunC*vis*.5;

  // lamps and patches of bounced light
  for(int i=0;i<${MAXL};i++){
    if(i>=uLN) break;
    vec3 L=uLP[i].xyz-P; float d2=dot(L,L), R=uLP[i].w; if(d2>R*R) continue;
    float d=sqrt(d2); L/=d; float k=1.-d2/(R*R); k*=k; vec3 C=uLC[i].rgb*k/(1.+d2*.15);
    float soft=uLC[i].w, l=dot(N,L);
    if(soft>0.){ direct+=dif*C*clamp((l+soft)/(1.+soft),0.,1.)*s.ao/PI; continue; }
#ifdef FIGURE
    // broad cabin lamps: a soft terminator, reddened where it crosses skin
    { float aa=max(a,.1); vec3 h=normalize(L+V); vec3 f=F_Schlick(f0,max(dot(V,h),0.));
      vec3 w=.35+s.sss*s.sssK*.5; vec3 wl=clamp((l+w)/(1.+w),0.,1.); wl*=wl*(3.-2.*wl);
      direct+=(dif/PI*wl*.85+D_GGX(max(dot(N,h),0.),aa)*V_Smith(nv,max(l,0.),aa)*f*max(l,0.))*C*mix(.4,1.,s.ao); continue; }
#endif
    l=max(l,0.); vec3 h=normalize(L+V); float aa=max(a,.08); vec3 f=F_Schlick(f0,max(dot(V,h),0.));
    direct+=(dif/PI+D_GGX(max(dot(N,h),0.),aa)*V_Smith(nv,l,aa)*f)*l*C;
    if(s.sssK>0.) direct+=dif*s.sss*C*s.sssK*.3*clamp(dot(N,L)*.5+.5,0.,1.)/PI;
  }

  // sky, and sunlight thrown back by the ground or the world below
  vec3 irr=envDiff(N)*uAmb;
  float bf=clamp(dot(N,uBounceD)*.5+.5,0.,1.);
  vec3 bounce=uBounceC*bf*bf;
  vec3 R=reflect(-V,N); R=normalize(mix(R,N,a*a*.5));
  float so=clamp(pow(nv+s.ao,exp2(-16.*r-1.))-1.+s.ao,0.,1.);
  so*=clamp(1.+1.2*dot(R,s.Ng),0.,1.);
  vec3 spec=(envSpec(R,r)*uAmb+uBounceC*pow(clamp(dot(R,uBounceD)*.5+.5,0.,1.),3.)*.5)*(f0*eb.x+eb.y)*comp*so;
  vec3 ind=(irr+bounce)*dif*s.ao+spec;
  if(s.sssK>0.) ind+=dif*s.sss*s.sssK*(envDiff(-N)*uAmb*s.through*.5+irr*.12)*s.ao;
  if(s.sheen>0.) ind+=s.alb*irr*s.sheen*pow(1.-nv,3.)*.6*s.ao;

  // rim
  float rim=pow(1.-nv,3.)*smoothstep(-.3,.6,dot(N,uRimD));
  ind+=uRimC*rim*(dif+.25+f0)*s.ao;

  float li=luma(ind), ld=luma(direct); amb=li/max(li+ld,1e-4);
  return direct+ind;
}
`;

// ------------------------------------------------------------------ the surface shader
const VERT = `
attribute vec4 aTan, aInfo, aInfo2; attribute vec2 aCurv;
#ifdef USE_INSTANCING
attribute vec4 aInst;
#endif
uniform float uTime, uSway;
varying vec3 vW, vO, vN, vCam, vSunO; varying vec4 vT, vTint; varying vec4 vUvC;
flat varying vec4 vIds; varying float vAmb;
varying mat3 vR;
uniform vec3 uSunD;
void main(){
  mat4 M=modelMatrix; vTint=vec4(1.,1.,1.,0.); float mo=0.;
#ifdef USE_INSTANCING
  M=M*instanceMatrix; vTint=vec4(aInst.rgb,fract(aInst.w)); mo=floor(aInst.w);
#endif
  mat3 R=mat3(M); float s2=dot(R[0],R[0]);
  mat3 Ri=transpose(R)/s2;
  vCam=Ri*(cameraPosition-M[3].xyz); vSunO=normalize(Ri*uSunD); vR=R;
  vec3 p=position;
#ifdef SWAY
  float k=aInfo2.z*uSway, ph=dot(M[3].xyz,vec3(.7,.3,.5));
  p.x+=sin(uTime*1.7+ph+p.y*.8)*k; p.z+=cos(uTime*1.3+ph*1.3+p.x)*k*.7;
#endif
  vec4 w=M*vec4(p,1.); vW=w.xyz; vO=p; vN=normal; vT=aTan; vUvC=vec4(uv,aCurv);
  vIds=vec4(aInfo.x,aInfo.y+(aInfo2.w>0.?mo:0.),aInfo2.xy); vAmb=aInfo.z;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

// The carved solid, in the object's own space. field() > 0 inside.
const FIELD = `
uniform highp sampler2D tShell;
vec4 SH(int i){ int s=int(vIds.x+.5); return texelFetch(tShell,ivec2((s&31)*8+i,s>>5),0); }
vec3 tangentOf(vec3 n){ return abs(n.y)>.8?normalize(vec3(1.,0.,0.)-n*n.x):normalize(cross(vec3(0,1,0),n)); }

int gKind; float gD, gLayer, gScale, gLod; vec2 gOff;
vec4 gPl[3]; vec3 gTg[3]; int gNp;            // hull: the planes near this ray
vec3 gO,gA,gE1,gE2; float gH,gR0,gR1,gCs,gWrap; vec2 gCap; // round
vec3 gF0,gFT,gFB,gFN; vec2 gFuv,gFk;          // free

float Hs(vec2 p){ return textureLod(tB,vec3(p*gScale+gOff,gLayer),gLod).b; }

vec2 roundUv(vec3 q,float y){ float a=atan(dot(q,gE2),dot(q,gE1)); return vec2(a*.15915494*gWrap,y); }

float field(vec3 p,out int face){
  face=0;
#ifndef GROUND
  if(gKind==1){
    float f=1e5;
    for(int i=0;i<3;i++){
      if(i>=gNp) break;
      vec4 pl=gPl[i]; float d=pl.w-dot(pl.xyz,p);
      float v=d-gD;
      if(d<gD){ vec3 t=gTg[i]; v=d-(1.-Hs(vec2(dot(p,t),dot(p,cross(pl.xyz,t)))))*gD; }
      if(v<f){ f=v; face=i; }
    }
    return f;
  } else if(gKind==2){
    vec3 q=p-gO; float y=dot(q,gA); vec3 rq=q-gA*y; float r=length(rq);
    float d=(mix(gR0,gR1,y/gH)-r)*gCs, f=d-gD;
    if(d<gD) f=d-(1.-Hs(roundUv(rq,y)))*gD;
    if(gCap.x>0.&&y<gD){ float v=y-(1.-Hs(vec2(dot(rq,gE1),-dot(rq,gE2))))*gD; if(v<f){ f=v; face=1; } }
    float yt=gH-y;
    if(gCap.y>0.&&yt<gD){ float v=yt-(1.-Hs(vec2(dot(rq,gE1),dot(rq,gE2))))*gD; if(v<f){ f=v; face=2; } }
    return f;
  }
#endif
  vec3 q=p-gF0; vec2 o=vec2(dot(q,gFT),dot(q,gFB));
  float w=-dot(q,gFN)-.5*dot(gFk,o*o);
  return w-(1.-Hs(gFuv+o))*gD;
}

// Frame of one face of the solid at p.
void frameAt(int face,vec3 p,out vec3 N,out vec3 T,out vec3 B,out vec2 uv){
#ifdef GROUND
  if(false){}
#else
  if(gKind==1){ N=gPl[face].xyz; T=gTg[face]; B=cross(N,T); uv=vec2(dot(p,T),dot(p,B)); }
  else if(gKind==2){
    vec3 q=p-gO; float y=dot(q,gA); vec3 rq=q-gA*y;
    if(face==0){ vec3 rn=rq/max(length(rq),1e-6); T=cross(gA,rn); N=normalize(rn*gH-gA*(gR1-gR0)); B=cross(N,T); uv=roundUv(rq,y); }
    else { float sg=face==1?-1.:1.; N=gA*sg; T=gE1; B=gE2*sg; uv=vec2(dot(rq,T),dot(rq,B)); }
  }
#endif
  else { N=gFN; T=gFT; B=gFB; vec3 q=p-gF0; uv=gFuv+vec2(dot(q,T),dot(q,B)); }
}
`;

const FRAG = `${GLSL}${LIGHT}
precision highp sampler2DArray;
uniform sampler2DArray tA, tB; uniform sampler2D tWear, tDecal; uniform highp sampler2D tMat, tDec;
uniform vec4 uDust, uGrime, uWet; uniform float uPix, uPower, uTexel, uAge; uniform vec2 uDec; uniform vec3 uTintO;
varying vec3 vW, vO, vN, vCam, vSunO; varying vec4 vT, vTint; varying vec4 vUvC;
flat varying vec4 vIds; varying float vAmb; varying mat3 vR;
${FIELD}
int gMat;
vec4 M(int i){ return texelFetch(tMat,ivec2(i,gMat),0); }
vec4 MI(int m,int i){ return texelFetch(tMat,ivec2(i,m),0); }
#if defined(GROUND)||defined(PAINT)
uniform vec4 uApron; uniform sampler2D tPaint;
#endif
#ifdef GROUND
// x paving, y soil, z rock; w spare. uApron: radius, shore height, shore material, decal extent
uniform vec4 uGround, uFar; uniform sampler2D tNoise; // uFar: snow line, strata, macro relief
#endif
vec4 DEC(int i,int k){ return texelFetch(tDec,ivec2(k,i),0); }
vec3 lin(vec3 c){ return c*(c*(c*.305306011+.682171111)+.012522878); }

void main(){
  gMat=int(vIds.y+.5);
#ifdef GROUND
  vec3 gn=normalize(vN); vec2 gp=vO.xz;
  float gdist=length(cameraPosition-vW), gfp=gdist*uPix*512./max(abs(normalize(cameraPosition-vW).y),.15); // noise texels per pixel at unit scale
  #define NZ(sc,o) textureLod(tNoise,gp*(sc)+(o),max(0.,log2(gfp*(sc))))
  float n1=NZ(.011,0.).r, n2=NZ(.083,0.).g, n3=NZ(.0021,0.).r;
  float rad=length(vec2(gp.x*.85,gp.y<0.?max(-gp.y-22.,0.)+min(-gp.y,22.)*.3:gp.y*1.15));
  float wPave=1.-smoothstep(uApron.x-1.5,uApron.x+1.5,rad+(n1-.5)*10.+(n2-.5)*3.);
  float wRock=smoothstep(.9,.74,gn.y+(n1-.5)*.25+(n2-.5)*.12+(n3-.5)*.2);
  float wAlt=smoothstep(.45,.6,n1*.6+n3*.6-.1+(n2-.5)*.2);
  int ga=int(uGround.y), gb=int(uGround.w); float gw=wAlt*.85;
  if(vO.y<uApron.y+(n2-.5)*1.5){ gb=int(uApron.z); gw=1.-smoothstep(uApron.y-1.,uApron.y+1.,vO.y+(n2-.5)*1.5); }
  if(wRock>.02){ if(gw>.5) ga=gb; gb=int(uGround.z); gw=wRock; }
  if(wPave>.02){ if(gw>.5) ga=gb; gb=int(uGround.x); gw=wPave; }
  gMat=gw>.5?gb:ga;
#endif
  vec4 m0=M(0), m3=M(3);
  int code=int(m3.w+.5); int kind=code&15; bool mapped=(code&16)!=0, bare=(code&32)!=0;
  if(kind==1){
    vec3 e=m0.rgb*vTint.rgb*m3.z*uPower; float pane=M(7).x;
    if(pane>0.){
      // lit glazing: mullions, and rooms of uneven warmth behind
      vec3 n=abs(vN); vec2 q=n.x>n.z?vO.zy:vO.xy; if(n.y>.7) q=vO.xz;
      vec2 g=q/vec2(pane,pane*1.3), id=floor(g), f=fract(g), w=fwidth(g);
      float bar=smoothstep(.0,.06+w.x,min(f.x,1.-f.x))*smoothstep(0.,.05+w.y,min(f.y,1.-f.y));
      float hs=hash(id+floor(vO.x*.2+vO.z*.2)), far=smoothstep(.3,.8,max(w.x,w.y));
      float room=(.35+.9*hs)*(.55+.6*f.y)*(.8+.4*textureLod(tWear,q*.21,2.).r);
      e*=mix(bar*room,.6,far)*mix(vec3(1.),vec3(1.,.85,.7),hs);
    }
    gl_FragColor=vec4(e,0.); return;
  }
  vec4 m1=M(1), m2=M(2);

  vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist;
  float oscale=length(vR[0]); mat3 toW=vR/oscale;
  vec3 Ng=normalize(vN); if(!gl_FrontFacing) Ng=-Ng;
  vec3 rd=normalize(vO-vCam);
  vec3 dpx=dFdx(vO), dpy=dFdy(vO), dnx=dFdx(Ng), dny=dFdy(Ng);
  float pix=dist*uPix/oscale; // one pixel, in object units

  vec4 sh=SH(6); gKind=int(sh.x+.5);
  gLayer=m0.w; gScale=m1.x; gOff=fract(vec2(sh.w*7.31+vTint.w*3.7,sh.w*3.17+vTint.w*5.3));
  if(kind==3) gOff=vec2(0.);
#ifdef GROUND
  gOff=vec2(0.);
#endif
  float D=bare?0.:min(m1.y,sh.y);
  float rpx=D/pix;
#if POM>0
  D*=smoothstep(1.5,4.,rpx);
#else
  D=0.;
#endif
  gD=max(D,1e-5);
  float facing=max(dot(Ng,-rd),.08);
  gLod=max(0.,log2(max(pix*gScale*uTexel/sqrt(facing),1e-6)));

  // ---- set up the solid around this ray
  vec3 o=vO; float tEnd=0.; bool leaves=false; int face=0;
  float edge=1e4; vec3 eN=vec3(0.);
  float reach=gD*12.;
#ifdef GROUND
  if(false){}
#else
  if(gKind==1){
    int np=int(sh.z+.5); float tExit=1e5;
    vec3 key=vec3(1e5); gPl[0]=gPl[1]=gPl[2]=vec4(0,0,0,1e5);
    float L0=min(reach,gD/max(facing,.1)*1.5);
    for(int i=0;i<6;i++){
      if(i>=np) break;
      vec4 pl=SH(i); float d=pl.w-dot(pl.xyz,o), g=-dot(pl.xyz,rd);
      if(g<-1e-5) tExit=min(tExit,max(d,0.)/-g);
      float k=min(d,d+g*L0);
      if(k<key.x){ key=vec3(k,key.xy); gPl[2]=gPl[1]; gPl[1]=gPl[0]; gPl[0]=pl; }
      else if(k<key.y){ key.z=key.y; key.y=k; gPl[2]=gPl[1]; gPl[1]=pl; }
      else if(k<key.z){ key.z=k; gPl[2]=pl; }
    }
    gNp=min(np,3); float span=0.;
    for(int i=0;i<3;i++){
      gTg[i]=vec3(1,0,0);
      if(i>=gNp) continue;
      gTg[i]=tangentOf(gPl[i].xyz);
      float d=gPl[i].w-dot(gPl[i].xyz,o), g=-dot(gPl[i].xyz,rd);
      if(key[i]<gD) span=max(span,g>1e-4?(gD-d)/g:reach);
    }
    tEnd=min(span,reach);
    if(tExit<=tEnd){ tEnd=tExit; leaves=true; }
    // nearest plane at the entry, for when nothing is marched
    float best=1e5; for(int i=0;i<3;i++){ if(i>=gNp) break; float d=gPl[i].w-dot(gPl[i].xyz,o)-dot(gPl[i].xyz,Ng)*.5*max(gD,pix*4.); if(d<best){ best=d; face=i; } }
  } else if(gKind==2){
    vec4 a=SH(0), b=SH(1), c=SH(2); gCap=SH(3).xy;
    gO=a.xyz; gH=a.w; gA=b.xyz; gR0=b.w; gE1=c.xyz; gR1=c.w; gE2=cross(gA,gE1);
    gCs=gH/length(vec2(gH,gR1-gR0));
    gWrap=max(1.,floor(3.14159265*(gR0+gR1)*gScale+.5))/gScale;
    vec3 q=o-gO; float y=dot(q,gA); vec3 rq=q-gA*y; float r=length(rq);
    float ds=(mix(gR0,gR1,y/gH)-r)*gCs;
    float db=gCap.x>0.?y:1e5, dtp=gCap.y>0.?gH-y:1e5;
    float bias=max(gD,pix*4.)*.5, ax=dot(Ng,gA);
    float s0=ds, s1=db+ax*bias, s2=dtp-ax*bias;
    face=s0<=min(s1,s2)?0:(s1<s2?1:2);
    if(D>0.){
      // leave through the far side of the (locally cylindrical) wall or a cap
      float vy=dot(rd,gA); vec3 rv=rd-gA*vy; float R=mix(gR0,gR1,clamp(y/gH,0.,1.));
      float A2=dot(rv,rv), B2=dot(rq,rv); float tExit=1e5;
      float Rm=max(R,r)+max((gR1-gR0)/gH*vy,0.)*gD*4.;
      if(A2>1e-8) tExit=(-B2+sqrt(max(B2*B2-A2*(r*r-Rm*Rm),0.)))/A2;
      if(vy<-1e-5&&gCap.x>0.) tExit=min(tExit,max(y,0.)/-vy);
      if(vy>1e-5&&gCap.y>0.) tExit=min(tExit,max(gH-y,0.)/vy);
      // a grazing ray through the wall alone is back outside after one chord of the shell
      float chord=(2.*sqrt(max(2.*R*gD/gCs,0.))+gD)/max(sqrt(A2),.2);
      float span=face==0?max(chord,gD/max(facing,.1)):gD/max(abs(vy),.1);
      if(face!=0&&ds<gD+span) span=max(span,min(chord,reach));
      if(face==0&&min(db,dtp)<gD+chord*abs(vy)) span=max(span,min(reach,gD/max(abs(vy),.1)));
      tEnd=min(span,reach);
      if(tExit<=tEnd){ tEnd=tExit; leaves=true; }
    }
  }
#endif
  else {
    gF0=o; gFN=Ng; gFT=normalize(vT.xyz-Ng*dot(vT.xyz,Ng)); gFB=cross(Ng,gFT); gFuv=vUvC.xy; gFk=vUvC.zw;
#ifdef GROUND
    if(wRock>.5){ // cliffs take their texture from the side
      vec3 ax=abs(Ng.x)>abs(Ng.z)?vec3(sign(Ng.x),0,0):vec3(0,0,sign(Ng.z)); vec3 tt=cross(vec3(0,1,0),ax);
      gFuv=vec2(dot(o,tt),o.y); gFT=normalize(tt-Ng*dot(tt,Ng)); gFB=cross(Ng,gFT);
    }
#endif
    float g=max(-dot(rd,Ng),.04); vec2 ov=vec2(dot(rd,gFT),dot(rd,gFB));
    rd=normalize(gFT*ov.x+gFB*ov.y-Ng*g); g=max(-dot(rd,Ng),.04); ov=vec2(dot(rd,gFT),dot(rd,gFB));
    float ck=.5*dot(gFk,ov*ov);
    tEnd=gD/g;
    if(ck>1e-7){ float disc=g*g-4.*ck*gD; if(disc<0.){ tEnd=min(reach*1.5,g/ck); leaves=true; } else tEnd=(g-sqrt(disc))/(2.*ck); }
    if(tEnd>reach){ tEnd=reach; }
  }

  // ---- march
  vec3 p=o; float t=0.;
#if POM>0
  if(D>0.&&tEnd>=0.){
    int n=int(clamp(mix(float(POM),float(POM)*.3,facing)*clamp(rpx/16.,.35,1.),5.,float(POM)));
    float dt=tEnd/float(n), j=ign(gl_FragCoord.xy)*.35;
    int fc; float f=field(o,fc), tp=0., fp=f; bool hit=f>=0.;
    if(!hit) for(int i=1;i<=POM;i++){
      if(i>n) break;
      t=i==n?tEnd:dt*(float(i)-j);
      f=field(o+rd*t,fc);
      if(f>=0.){ hit=true; break; }
      tp=t; fp=f;
    }
    if(!hit){ if(leaves) discard; t=tEnd; }
    else if(t>0.){
      float a=tp, b=t, fa=fp, fb=f;
      for(int i=0;i<REFINE;i++){
        float m=mix(a,b,clamp(fa/(fa-fb),.15,.85)); int c2; float fm=field(o+rd*m,c2);
        if(fm<0.){ a=m; fa=fm; } else { b=m; fb=fm; fc=c2; }
      }
      t=mix(a,b,clamp(fa/min(fa-fb,-1e-7),0.,1.));
    }
    p=o+rd*t; face=fc;
    if(gKind==1&&!hit) face=0;
  }
#endif
  vec3 Nf,T,B; vec2 uv;
  frameAt(face,p,Nf,T,B,uv);

  // how near the closest other face lies: exposed arrises
  if(gKind==1){ for(int i=0;i<3;i++){ if(i>=gNp) break; if(i==face) continue; float d=gPl[i].w-dot(gPl[i].xyz,p); if(d<edge&&dot(gPl[i].xyz,Nf)>-.5){ edge=d; eN=gPl[i].xyz; } } }
  else if(gKind==2){
    vec3 q=p-gO; float y=dot(q,gA); vec3 rq=q-gA*y; float r=length(rq);
    if(face==0){ float a=gCap.x>0.?y:1e4, b=gCap.y>0.?gH-y:1e4; edge=min(a,b); eN=a<b?-gA:gA; }
    else { edge=(mix(gR0,gR1,y/gH)-r)*gCs; eN=rq/max(r,1e-6); }
  }
  edge=max(edge,0.);

  // Where the ray stops on the modelled surface itself, keep its own normal (micro-bevels, smoothing).
  float onSkin=gKind==0?1.:(D>0.?1.-smoothstep(0.,max(gD*.25,pix),t):1.);
  vec3 Nb=normalize(mix(Nf,Ng,gKind==1&&D>0.?onSkin*step(.6,dot(Nf,Ng)):onSkin));
  if(gKind!=0&&D<=0.&&dot(Nf,Ng)<.6) Nb=Ng;

  vec2 gx=vec2(dot(dpx,T),dot(dpx,B))*gScale, gy=vec2(dot(dpy,T),dot(dpy,B))*gScale;
  // grazing hits on a face other than the one entered have no useful derivatives
  float gl=pix*gScale*8.; gx*=min(1.,gl/max(length(gx),1e-9)); gy*=min(1.,gl/max(length(gy),1e-9));
  vec2 tuv=uv*gScale+gOff;
  vec4 A=textureGrad(tA,vec3(tuv,gLayer),gx,gy), Bm=textureGrad(tB,vec3(tuv,gLayer),gx,gy);
  vec4 m4=M(4), m5=M(5), m6=M(6), m7=M(7);
  vec3 alb=lin(A.rgb);
#ifdef GROUND
  {
    float gscale0=gScale; vec3 tint=m0.rgb; float lodF=smoothstep(30.,160.,dist);
    // a second, broader sampling hides the repeat of the tile with distance
    if(gMat!=int(uGround.x)){ vec3 far=lin(textureGrad(tA,vec3(tuv*.173+.31,gLayer),gx*.173,gy*.173).rgb); alb=mix(alb,alb*.5+far*.5,.35+.5*lodF); }
    if(gw>.02&&gw<.98){
      int go=gw>.5?ga:gb; vec4 o0=MI(go,0), o1=MI(go,1); float k=o1.x/gscale0;
      vec4 A2=textureGrad(tA,vec3(uv*o1.x,o0.w),gx*k,gy*k), B2=textureGrad(tB,vec3(uv*o1.x,o0.w),gx*k,gy*k);
      float wOwn=gw>.5?gw:1.-gw;
      // the higher relief of either layer shows through first
      float dh=(gw>.5?Bm.b-B2.b:B2.b-Bm.b)*1.5*sin(gw*3.14159);
      float wb=smoothstep(.3,.7,gw+(gw-.5)*.5+dh*.5); float b=gw>.5?wb:1.-wb;
      alb=mix(lin(A2.rgb)*o0.rgb,alb*tint,b); A.a=mix(A2.a,A.a,b); Bm=mix(B2,Bm,b); m1.zw=mix(o1.zw,m1.zw,b);
    } else alb*=tint;
    if(gMat==int(uGround.x)) m0.rgb=vec3(.82+.36*n1)*(.92+.16*n2);
    else {
      float n4=NZ(.0007,.3).g;
      m0.rgb=mix(vec3(.78,.8,.86),vec3(1.18,1.1,.95),n4)*(.7+.6*n3)*(.88+.24*n2);
      // beds of rock in the far hills, and snow on their heights
      float bed=sin(vO.y*.05+n3*10.+n1*3.)*.5+.5; m0.rgb*=1.+(bed-.5)*uFar.y*wRock;
      float cap=smoothstep(uFar.x-60.,uFar.x+80.,vO.y+(n3-.5)*220.+(n1-.5)*60.)*smoothstep(.45,.85,gn.y);
      alb=mix(alb,vec3(.8,.83,.9)/m0.rgb,cap); Bm.a=mix(Bm.a,.6,cap);
    }
  }
#endif
  float h=Bm.b, rough=Bm.a*m1.z+m1.w;
  float ao=mapped?mix(.5,1.,smoothstep(.05,.7,h)):A.a;
  float metal=mapped?clamp(A.a*m2.x,0.,1.):m2.x;
  vec2 nxy=(Bm.xy*2.-1.)*m2.y;
#if POM>8
  if(D>0.){
    // steep walls of the relief face sideways, as real ones do
    float e=max(1.5/uTexel,pix*gScale)/gScale;
    vec2 sl=vec2(Hs(uv+vec2(e,0.))-h,Hs(uv+vec2(0.,e))-h)*(D/e);
    sl=clamp(sl,-3.,3.);
    vec3 nn=normalize(vec3(nxy-sl*.6*smoothstep(.3,1.5,length(sl)),1.));
    nxy=nn.xy;
  }
#endif
  if(bare){ alb=vec3(1.); ao=1.; h=.6; rough=m1.w; }
  else alb=max(mix(vec3(.45),alb,m6.x),0.);
  alb*=m0.rgb*vTint.rgb*uTintO;

  vec3 P=vW+toW*((p-o)*oscale);
#ifdef GROUND
  if(dist>120.){
    // relief too fine for the far mesh
    float sc=.0016, lod=max(1.,log2(gfp*sc)+1.); vec2 q=gp*sc; float e=exp2(lod)/512., c0=textureLod(tNoise,q,lod).r;
    vec2 sl=vec2(textureLod(tNoise,q+vec2(e,0.),lod).r-c0,textureLod(tNoise,q+vec2(0.,e),lod).r-c0)/exp2(lod);
    float k=smoothstep(120.,600.,dist);
    nxy=nxy*(1.-.7*k)+vec2(-sl.x,sl.y)*uFar.z*k;
  }
#endif
  vec3 dO=T*nxy.x+B*nxy.y;
  vec3 No=normalize(Nb*sqrt(max(1.-dot(nxy,nxy),.08))+dO);

  // ---- imperfections: smudges, handling marks, fine scratches
  vec2 wuv=uv*gScale*.61+gOff.yx+.37;
#if POM>12
  vec3 wr=textureGrad(tWear,wuv,gx*.61,gy*.61).rgb;
  vec3 wq=textureGrad(tWear,uv*gScale*.17+vec2(.71,.53)+gOff,gx*.17,gy*.17).rgb;
#else
  vec3 wr=textureLod(tWear,wuv,max(gLod-.7,0.)).rgb, wq=textureLod(tWear,uv*gScale*.17+vec2(.71,.53)+gOff,max(gLod-2.5,0.)).rgb;
#endif
  float imp=m2.w, scr=smoothstep(.8,.97,wr.g)*imp;
  rough+=((wr.r-.5)*.3+(wq.r-.5)*.22)*imp;
  rough-=scr*.12;
  alb*=1.+(wq.r-.5)*.16*imp;
  alb=mix(alb,alb*1.25+.02,scr*.5);

  vec3 emit=vec3(0.);
  float vao=vAmb;

  if(kind==3){
    // curtain wall: mullions, spandrels and rooms lit one by one
    vec2 g=uv/m7.xy, id=floor(g), f=fract(g), fw=max((abs(gx)+abs(gy))/gScale/m7.xy,vec2(1e-4));
    float vert=1.-smoothstep(.5,.7,abs(Nf.y));
    vec2 lo=vec2(.14,.3), hi=vec2(.86,.8);
    vec2 qq=smoothstep(lo-fw,lo+fw,f)*(1.-smoothstep(hi-fw,hi+fw,f));
    float far=smoothstep(.15,.6,max(fw.x,fw.y));
    float pane=qq.x*qq.y*(.55+.45*step(.06,abs(f.x-.5)));
    float win=mix(pane,.36,far)*vert;
    float sd=dot(floor(Nf*4.+.5),vec3(1.,7.,13.))+floor(dot(Nf,p)*.5)*3.1+vTint.w*17.;
    float blk=hash(floor(id/vec2(5.,2.))+sd), hs=hash(id+sd);
    float on=step(hs,m7.z*(.15+1.7*blk*blk*1.4));
    float lit=mix(on,m7.z*(.3+1.2*blk),far);
    vec3 warm=mix(m4.rgb,vec3(.7,.85,1.),step(.82,hash(id+sd+7.1))*.8);
    float room=(.35+.65*smoothstep(.3,.8,f.y))*(.3+1.1*pow(hash(id+sd+3.3),2.));
    emit=warm*win*lit*m7.w*mix(room,.7,far)*uPower;
    alb=mix(alb,vec3(.015,.02,.025),win); rough=mix(rough,.06+.12*wr.r+.1*far,win); metal*=1.-win;
    No=normalize(mix(No,normalize(Nb+(T*(hs-.5)+B*(blk-.5))*.04),win)); ao=mix(ao,1.,win);
  }

#if defined(GROUND)||defined(PAINT)
  {
    vec2 pu=p.xz/uApron.w*.5+.5;
    if(pu.x>0.&&pu.y>0.&&pu.x<1.&&pu.y<1.){
      vec4 dc=textureGrad(tPaint,pu,dpx.xz/uApron.w*.5,dpy.xz/uApron.w*.5);
      if(dc.a>.004){
        vec3 pc=lin(dc.rgb/dc.a); float l=luma(pc);
        float keep=clamp(1.15-(wr.g*.5+wq.r*.5+(.6-h)*.6)*.9*uAge-.25*wr.r,0.,1.);
        if(l<.02){ alb*=1.-dc.a*.85; rough=mix(rough,pc.b>pc.r?.25:.9,dc.a*.8); }
        else { float k=dc.a*keep; alb=mix(alb,pc,k); rough=mix(rough,.55,k); }
      }
    }
  }
#endif
  // ---- decals projected onto the displaced surface
  int d0=int(vIds.z+.5), dn=int(vIds.w+.5);
  if(dn==0){ d0=int(uDec.x+.5); dn=int(uDec.y+.5); }
  for(int i=0;i<DECALS;i++){
    if(i>=dn) break;
    vec4 c0=DEC(d0+i,0), c1=DEC(d0+i,1), c2=DEC(d0+i,2);
    vec3 q=p-c0.xyz; vec2 l=vec2(dot(q,c1.xyz),dot(q,c2.xyz));
    if(abs(l.x)>=1.||abs(l.y)>=1.) continue;
    vec4 c3=DEC(d0+i,3); float lz=dot(q,c3.xyz); if(abs(lz)>=1.) continue;
    float k=c1.w*smoothstep(.3,.55,dot(Nf,normalize(c3.xyz)))*smoothstep(1.,.75,abs(lz));
    if(k<=0.) continue;
    vec4 c4=DEC(d0+i,4), c5=DEC(d0+i,5);
    vec2 cc=vec2(mod(c0.w,4.),3.-floor(c0.w/4.));
    vec2 duv=(cc+clamp(l*.5+.5,.01,.99))*.25;
    vec2 ex=vec2(dot(dpx,c1.xyz),dot(dpx,c2.xyz))*.125, ey=vec2(dot(dpy,c1.xyz),dot(dpy,c2.xyz))*.125;
    vec3 dm=textureGrad(tDecal,duv,ex,ey).rgb;
    float keep=clamp(1.-c5.w*smoothstep(.45,.75,wr.g*.55+wq.r*.45+(.5-h)*.5+(wr.r-.3)*.3),0.,1.)*mix(1.,smoothstep(.1,.45,h),.7);
    float pa=dm.r*k*keep, pb=dm.g*k*keep, pp=clamp(pa+pb,0.,1.);
    vec3 pc=(c4.rgb*pa+c5.rgb*pb)/max(pa+pb,1e-4);
    alb=mix(alb,pc,pp); rough=mix(rough,c2.w+(wr.r-.5)*.2,pp); metal=mix(metal,c4.w,pp);
    emit+=pc*pp*c3.w*uPower;
    float dk=dm.b*k;
    alb*=1.-dk*.88; metal*=1.-dk*.8; rough=mix(rough,c2.w,dk);
  }

  // ---- edge wear: the finish rubbed through along exposed arrises and high points
  float ew=m2.z*(.5+uAge);
  if(ew>0.){
    float nz=wr.g*.6+wq.g*.25+wr.r*.35-.1;
    float prox=1.-smoothstep(0.,m6.z*(.4+ew)*(.4+1.2*wq.r),edge);
    float arris=gKind==0?0.:(1.-dot(Ng,Nf))*6.;
    prox=max(prox,clamp(arris,0.,1.)*.8);
    float crest=smoothstep(.8,1.,h)*.35*ew;
    float e=smoothstep(.55,.62,prox*.62*(.4+ew*.6)+crest+(nz-.5)*.9);
    alb=mix(alb,m5.rgb*(.75+.5*wr.r),e); metal=mix(metal,m5.w,e); rough=mix(rough,m6.y+(wr.r-.5)*.3,e);
  }

  vec3 N=normalize(toW*No), Nw=normalize(toW*Nb);

  // ---- weathering
  float wk=m3.x;
  if(wk>0.){
    float wall=1.-abs(Nw.y);
    float cav=clamp((1.-ao)*1.6+(1.-vao)*1.4+(.6-h)*.5,0.,1.);
    float streak=smoothstep(.5,.9,wr.b*.65+wq.b*.55)*wall;
    float g=clamp((cav*.7+streak*.6+smoothstep(.6,.95,wq.r)*.35)*uGrime.w*wk*(.4+1.2*uAge),0.,1.);
    if(uWet.z>0.) g=max(g,uWet.z*wk*(1.-smoothstep(0.,uWet.w,P.y-uWet.y+(wr.b-.5+wq.r-.5)*uWet.w*.7)));
    alb=mix(alb,alb*uGrime.rgb+uGrime.rgb*.02,g*.8); rough=mix(rough,max(rough,.8),g*.7); metal*=1.-g*.8;
    if(uDust.w>0.){
      float amt=uDust.w*wk, up=mix(Nw.y,N.y,.5);
      float d=smoothstep(.55,.8,up*.8+(wq.r-.5)*.8+(wr.r-.5)*.35+(.55-h)*.6+(amt-.5))*min(1.,amt*2.);
      alb=mix(alb,uDust.rgb*(.8+.4*wr.r),d); rough=mix(rough,.92,d); metal*=1.-d; N=normalize(mix(N,Nw,d*.6));
    }
    if(uWet.x>0.){
      float wet=clamp(uWet.x*wk*(.55+.45*Nw.y+(.6-h)*.8+(wq.r-.5)*.8),0.,1.);
      alb*=1.-.5*wet*(1.-metal); rough=mix(rough,.18,wet*.8);
      float pud=smoothstep(.62,.72,wq.r*.8+(.7-h)*.5+uWet.x*.35-.1)*smoothstep(.9,.98,Nw.y)*wk;
      N=normalize(mix(N,Nw,max(pud,wet*.3))); rough=mix(rough,.03,pud); ao=mix(ao,1.,pud);
    }
  }

  // ---- shadows cast inside the relief
  float vis=sunShadow(vW,Nw);
#if SELF>0
  if(D>0.&&vis>.01&&dot(Nf,vSunO)>-.1){
    float len=gD*5., occ=0.; int c2;
    float sl=max(dot(Nf,vSunO),.15); len=min(len,gD*1.2/sl);
    for(int i=1;i<=SELF;i++){
      float s=len*(float(i)-.4)/float(SELF);
      occ=max(occ,field(p+vSunO*s+Nf*gD*.04,c2)/gD*(1.2-float(i)/float(SELF)));
    }
    vis*=1.-smoothstep(.02,.2,occ);
  }
#endif

  Surf s; s.alb=alb; s.N=N; s.Ng=Nw; s.rough=clamp(rough,.04,1.); s.metal=metal; s.ao=ao*mix(.2,1.,vao);
  s.sss=m4.rgb; s.sssK=kind==3?0.:m3.y; s.through=m4.w; s.sheen=m6.w;
  if(kind==2){
    s.alb=vec3(.01); s.metal=0.; s.rough=clamp(m1.w+(wr.r-.5)*.1+scr*.08,.03,1.); s.N=normalize(Nw+toW*dO*.2); s.sssK=0.;
    emit+=m0.rgb*vTint.rgb*m3.z*uPower*(.5+.5*wq.r);
  } else if(kind!=3) emit+=m0.rgb*vTint.rgb*m3.z*uPower*(kind==5?1.:(.4+.6*h));
  s.rough=sqrt(min(1.,s.rough*s.rough+min(.5*(dot(dnx,dnx)+dot(dny,dny)),.18)));
  // direct light is dimmed a little in deep creases too
  vis*=mix(1.,s.ao,.35);
  float amb; vec3 c=shade(s,P,V,vis,amb)+emit;
  amb*=1.-clamp(luma(emit)/max(luma(c),1e-4),0.,1.);
  gl_FragColor=vec4(min(c,vec3(60.)),amb);
}`;

export function definesFor(gfx, extra = {}) {
  const q = gfx.q;
  return { POM: q.pom || 0, REFINE: q.pom > 16 ? 4 : q.pom > 8 ? 3 : 1, SELF: q.self || 0, PCF: q.pcf || 0, DECALS: q.decals || 4, ...(gfx.hdr ? {} : { LDR: 1 }), ...extra };
}

// All shells of the meshes that share a material.
export class Shells {
  constructor(max = 1024) {
    this.max = Math.ceil(max / 32) * 32; this.n = 0; this.data = new Float32Array(this.max * SHELL_W * 4);
    this.tex = new THREE.DataTexture(this.data, 32 * SHELL_W, this.max / 32, THREE.RGBAFormat, THREE.FloatType);
    this.add(freeShell(0));
  }
  add(rec) {
    const k = rec.length / (SHELL_W * 4); if (this.n + k > this.max) throw new Error('Too many shells');
    this.data.set(rec, this.n * SHELL_W * 4); this.n += k; this.tex.needsUpdate = true; return this.n - k;
  }
  clear() { this.n = 1; }
  dispose() { this.tex.dispose(); }
}

let _nd; const noDecals = () => _nd ||= new Decals(1);
export function surface(gfx, light, { mats, shells, decals, dec = [0, 0], age = 0.5, side = THREE.FrontSide, sway = 0, defines = {}, uniforms = {} }) {
  const lib = mats.lib;
  return new THREE.ShaderMaterial({
    defines: definesFor(gfx, { ...(sway ? { SWAY: 1 } : {}), ...defines }), vertexShader: VERT, fragmentShader: FRAG, side,
    uniforms: {
      ...light.u, tA: U(lib.A.texture), tB: U(lib.B.texture), tWear: U(lib.wear), tDecal: U(lib.decals), tMat: U(mats.t.tex), tDec: U((decals || noDecals()).t.tex), tShell: U(shells.tex),
      uPower: U(1), uTexel: U(lib.size), uAge: U(age), uDec: U(new THREE.Vector2(dec[0], dec[1])), uTintO: U(new THREE.Vector3(1, 1, 1)), uSway: U(sway), ...uniforms,
    },
  });
}
// The same surface with a few settings of its own.
export function variant(m, set = {}) {
  const c = new THREE.ShaderMaterial({ defines: m.defines, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, side: m.side, uniforms: { ...m.uniforms } });
  for (const k in set) c.uniforms[k] = U(set[k]);
  return c;
}

// ------------------------------------------------------------------ geometry
const ATTR = [['position', 'pos', 3], ['normal', 'nrm', 3], ['aTan', 'tan', 4], ['uv', 'uv', 2], ['aCurv', 'curv', 2], ['aInfo', 'info', 4], ['aInfo2', 'info2', 4]];
function toGeometry(A, idx) {
  const g = new THREE.BufferGeometry();
  for (const [name, k, n] of ATTR) g.setAttribute(name, new THREE.BufferAttribute(A[k], n));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// Drawable geometry of a prepared mesh, its shells entered in a shared table.
// o: { mat: slot -> id, dec: [start, count], sway: (height, slot) -> weight, swap: slot -> bool }
export function geometry(R, shells, o = {}) {
  const W = SHELL_W * 4, n = R.pos.length / 3, base = R.shells.length > W ? shells.add(R.shells.subarray(W)) - 1 : 0;
  const info = R.info.slice(), info2 = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const sh = info[i * 4], sl = info[i * 4 + 1];
    info[i * 4] = sh ? sh + base : 0; if (o.mat) info[i * 4 + 1] = o.mat(sl);
    if (o.dec) { info2[i * 4] = o.dec[0]; info2[i * 4 + 1] = o.dec[1]; }
    if (o.sway) info2[i * 4 + 2] = o.sway(R.pos[i * 3 + 1], sl);
    if (o.swap?.(sl)) info2[i * 4 + 3] = 1;
  }
  return toGeometry({ ...R, info, info2 }, R.idx);
}
export function solid(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.userData.cast = cast; return m; }
// Many copies of one geometry. list: [{ m: Matrix4, tint: [r,g,b], seed, swap }]
export function instances(geo, mat, list, cast = true) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  const mesh = new THREE.InstancedMesh(g, mat, list.length), a = new Float32Array(list.length * 4);
  list.forEach((it, i) => { mesh.setMatrixAt(i, it.m); const t = it.tint || [1, 1, 1]; a.set([t[0], t[1], t[2], (it.swap || 0) + Math.min(0.999, it.seed || 0)], i * 4); });
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(a, 4));
  mesh.computeBoundingSphere(); mesh.userData.cast = cast;
  return mesh;
}
export { prepare };
