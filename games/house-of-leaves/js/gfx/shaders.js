// GLSL for the forward PBR renderer and its post chain.

const VCOMMON = `
uniform mat4 uVP; uniform float uTime;
#ifdef SKIN
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUV;
layout(location=3) in vec4 aJ; layout(location=4) in vec4 aW;
uniform vec4 uBones[84]; uniform float uScale;
mat4 boneM(float j){ int i=int(j)*3; vec4 a=uBones[i],b=uBones[i+1],c=uBones[i+2]; return mat4(a.x,b.x,c.x,0., a.y,b.y,c.y,0., a.z,b.z,c.z,0., a.w,b.w,c.w,1.); }
mat4 modelM(){ return boneM(aJ.x)*aW.x+boneM(aJ.y)*aW.y+boneM(aJ.z)*aW.z+boneM(aJ.w)*aW.w; }
vec3 objP(){ return aPos.xyz*uScale; }
#else
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUV;
layout(location=3) in vec4 aCol; layout(location=4) in vec4 aMat;
uniform mat4 uM; uniform float uWarp;
mat4 modelM(){ return uM; }
vec3 objP(){ return aPos; }
#endif
vec3 sway(vec3 w){
#ifndef SKIN
  float s=aNrm.w;
  if(s>0.0){ float ph=w.x*0.35+w.z*0.27; w.x+=s*(sin(uTime*1.3+ph)*0.07+sin(uTime*3.1+ph*3.0)*0.02); w.z+=s*cos(uTime*1.1+ph*1.3)*0.05; }
  if(uWarp>0.0){ w.x+=uWarp*sin(w.z*0.45+uTime*2.3+w.y)*0.25; w.z+=uWarp*sin(w.x*0.4+uTime*1.9)*0.25; w.y+=uWarp*sin(w.x*0.5+w.z*0.4+uTime*2.0)*0.12; }
#endif
  return w; }
`;

export const DEPTH_VS = VCOMMON + `
#ifdef CUT
out vec2 vUV;
#endif
void main(){
#ifdef CUT
  vUV=aUV;
#endif
  gl_Position=uVP*vec4(sway((modelM()*vec4(objP(),1.)).xyz),1.); }`;
export const DEPTH_FS = `
#ifdef CUT
in vec2 vUV; uniform sampler2D uTex; void main(){ if(texture(uTex,vUV).a<0.45) discard; }
#else
void main(){}
#endif`;

export const VS = VCOMMON + `
out vec3 vW; out vec3 vN; out vec2 vUV; out vec3 vL;
#ifdef SKIN
out float vTag; out vec3 vLN; out float vK;
#else
out vec4 vC; flat out vec4 vMat; out float vB;
#ifdef SURF
layout(location=5) in vec4 aE; layout(location=6) in vec4 aK;
out vec4 vE; out vec4 vK; flat out float vMode;
#endif
#endif
void main(){
  mat4 M=modelM(); vec3 p=objP();
  vec3 w=sway((M*vec4(p,1.)).xyz);
  vW=w; vN=mat3(M)*aNrm.xyz; vUV=aUV; vL=p;
#ifdef SKIN
  vTag=aPos.w; vLN=aNrm.xyz; vK=aNrm.w;
#else
  vC=aCol; vMat=aMat; vB=aMat.w;
#ifdef SURF
  int mode=int(aK.x*255.+0.5); vMode=float(mode); vK=aK; vE=aE;
  if((mode&3)==2){ float sc=length(M[0].xyz); vE=vec4(mat3(M)*aE.xyz/sc,aE.w/sc); }
  else if((mode&3)==1) vE=aE*length(M[0].xyz);
#endif
#endif
  gl_Position=uVP*vec4(w,1.); }`;

const NOISE = `
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
`;

const ENV = NOISE + `
#define PI 3.14159265
uniform vec3 uEye; uniform float uTime;
uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGnd, uAmbIn;
uniform vec4 uFog; uniform vec3 uFogCol; // density, height falloff, base, max
uniform vec4 uField; // origin xz, 1/size xz
uniform sampler2D uFieldA, uFieldB;
uniform sampler2DShadow uSunSh, uSpotSh;
uniform mat4 uSunVP, uSpotVP;
uniform vec4 uSpotP, uSpotD, uSpotC; // pos+range, dir+cos, col+inner
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL]; uniform int uNL;
uniform sampler2D uNoise, uEnv;
uniform vec4 uEnvK; // rot, intensity, has sky, wet
uniform vec4 uEcho; // origin, radius
uniform vec4 uMisc; // x shadow softness, y field gain, z dread, w echo strength
uniform vec4 uTint, uRim;
uniform vec3 uFill;
uniform vec4 uDeep; // x floor level, y fade below, z fade above, w haze glow
uniform vec3 uDeepCol;
uniform vec4 uVast; // x strength of baked light, y fog thinning, z floor sheen, w flicker
uniform vec3 uSH[9]; // the shape of the light the HDRI casts
uniform sampler2D uFieldC; // light thrown back by floors and walls
uniform vec4 uBounceP, uBounceC; // where the torch beam lands and what comes back from there
uniform vec4 uGroundB; // rgb sunlight returned by the ground, a strength of the baked bounce
uniform vec4 uRimK; // rgb rim light drawn from the surroundings, a its strength
vec3 haze(vec3 d){
  float n=textureLod(uNoise,vec2(atan(d.x,d.z)*0.6366,d.y*0.8+uTime*0.004),0.).r;
  return uDeepCol*uDeep.w*exp(-abs(d.y-0.03)*4.5)*(0.55+0.9*n);
}

float D_GGX(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_S(float nv,float nl,float a){ float k=a*0.5; return 0.25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
vec3 F_S(vec3 f0,float vh){ float f=pow(1.-vh,5.); return f0+(1.-f0)*f*0.7; }
vec3 envBRDF(vec3 f0,float r,float nv){ const vec4 c0=vec4(-1,-0.0275,-0.572,0.022), c1=vec4(1,0.0425,1.04,-0.04);
  vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return (f0*ab.x+ab.y*(1.-r*0.75)); }

vec2 fieldUV(vec3 p){ return (p.xz-uField.xy)*uField.zw; }
vec3 envAt(vec3 R,float r){
  float c=cos(uEnvK.x), s=sin(uEnvK.x); vec2 d=vec2(c*R.x-s*R.z, s*R.x+c*R.z);
  float u=atan(d.x,-d.y)/6.2831853+0.5; float v=acos(clamp(R.y,-1.,1.))/PI;
  if(uEnvK.z>0.5) v=min(v,0.55)/0.5625;
  vec3 e=textureLod(uEnv,vec2(u,v),r*7.).rgb; return e*e*8.; }

vec3 irr(vec3 n){
  float x=n.x, z=n.z, y=n.y; // the terms arrive already turned to the world
#ifdef LITE
  vec3 r=uSH[0]+uSH[1]*y+uSH[2]*z+uSH[3]*x;
#else
  vec3 r=uSH[0]+uSH[1]*y+uSH[2]*z+uSH[3]*x+uSH[4]*(x*y)+uSH[5]*(y*z)+uSH[6]*(3.*z*z-1.)+uSH[7]*(x*z)+uSH[8]*(x*x-y*y);
#endif
  return clamp(r,0.2,2.5);
}
// Ambient light from the surroundings, shaped by the HDRI.
vec3 ambient(vec3 N,float sky,float k){
  vec3 e=irr(N);
  vec3 inside=uAmbIn*k*(0.92+0.16*(N.y*0.5+0.5));
  if(uEnvK.z<0.5) return inside*mix(vec3(1.),e,0.8);
  inside*=mix(vec3(1.),e,0.25);
  if(sky<=0.) return inside;
  vec3 outside=mix(mix(uAmbGnd,uAmbSky,N.y*0.5+0.5),mix(uAmbGnd,uAmbSky,0.62)*e,0.6);
  return mix(inside,outside,sky);
}
// Light that has already struck something else.
vec3 bounced(vec3 p,vec3 N,vec2 fuv,float sky){
  vec3 b=textureLod(uFieldC,fuv,0.).rgb; b=b*b*uMisc.y*uGroundB.a;
  // most of it rises from the floor
  b*=0.55+0.6*(0.5-0.5*N.y);
  if(uBounceC.a>0.){ vec3 d=uBounceP.xyz-p; float d2=dot(d,d); float w=clamp(1.-d2/(uBounceP.w*uBounceP.w),0.,1.);
    b+=uBounceC.rgb*w*w/(1.+d2*0.35)*clamp(dot(N,d*inversesqrt(d2+1e-4))*0.6+0.4,0.,1.); }
  b+=uGroundB.rgb*sky*(0.5-0.5*N.y+0.12);
  return b;
}

float shadowTap(sampler2DShadow S, vec3 c, float spread){
  float n=ign(gl_FragCoord.xy)*6.283; vec2 o=vec2(cos(n),sin(n))*spread;
#if SHQ==0
  return texture(S,c);
#elif SHQ==1
  return 0.5*(texture(S,vec3(c.xy+o,c.z))+texture(S,vec3(c.xy-o,c.z)));
#else
  vec2 q=vec2(-o.y,o.x);
  return 0.25*(texture(S,vec3(c.xy+o,c.z))+texture(S,vec3(c.xy-o,c.z))+texture(S,vec3(c.xy+q*0.6,c.z))+texture(S,vec3(c.xy-q*0.6,c.z)));
#endif
}
float sunShadow(vec3 p, vec3 n){
#ifdef NOSH
  return 1.;
#else
  vec4 c=uSunVP*vec4(p+n*0.04,1.); c.xyz=c.xyz*0.5+0.5;
  vec2 e=abs(c.xy-0.5)*2.; float edge=max(e.x,e.y); if(edge>1.) return 1.;
  // moonlight casts fainter shadows than the sun
  float soft=max(smoothstep(0.8,1.,edge),0.6*(1.-smoothstep(0.2,0.6,uSunCol.g)));
  return mix(shadowTap(uSunSh,vec3(c.xy,c.z-0.0012),uMisc.x),1.,soft);
#endif
}
// 2D occlusion of a lamp by walls recorded in the light field
float wallVis(vec3 a, vec3 b){
#if OCC>0
  float v=1.;
  for(int i=1;i<=OCC;i++){ vec3 p=mix(a,b,float(i)/float(OCC+1)); v=min(v,1.-textureLod(uFieldB,fieldUV(p),0.).a); }
  return v;
#else
  return 1.;
#endif
}
// Subsurface scattering for the surface being shaded: how far each colour creeps past the
// terminator, how much light comes through from behind, and the softer normal it follows.
vec3 gWrap=vec3(0.), gThru=vec3(0.), gNs=vec3(0.,1.,0.);
float gShade=1.; // shadow cast by the relief of the surface itself
vec3 gOff=vec3(0.); // where a wall looks for lamps from, clear of the wall itself
vec3 scatter(vec3 V,vec3 L,vec3 alb,float nl0){
  float ns=dot(gNs,L);
  vec3 w=clamp((vec3(ns)+gWrap)/(1.+gWrap),0.,1.);
  vec3 d=max(vec3(max(nl0,0.)),w*w*(3.-2.*w)*0.5+w*0.5);
  // through thin parts, strongest looking into the light
#ifdef LITE
  return alb*d+gThru*0.3*clamp(-ns,0.,1.);
#else
  vec3 H=normalize(L+gNs*0.4); float t=clamp(dot(V,-H),0.,1.); t*=t; t=t*t+0.12*clamp(-ns,0.,1.);
  return alb*d+gThru*t;
#endif
}
vec3 brdf(vec3 N,vec3 V,vec3 L,vec3 alb,vec3 f0,float a,float nv,float wrap){
  float nl0=dot(N,L); float nl=max(nl0,0.);
  if(gWrap.r>0.){
    vec3 s=scatter(V,L,alb,nl0); if(nl<=0.) return s;
    vec3 H=normalize(L+V);
    return s+min(D_GGX(max(dot(N,H),0.),a)*V_S(nv,nl,a)*F_S(f0,max(dot(V,H),0.))*nl*PI,vec3(12.));
  }
  float d=max((nl0+wrap)/(1.+wrap),0.);
  if(d<=0.) return vec3(0.);
  vec3 H=normalize(L+V);
  vec3 sp=D_GGX(max(dot(N,H),0.),a)*V_S(nv,nl,a)*F_S(f0,max(dot(V,H),0.))*nl*PI;
  return alb*d+min(sp,vec3(12.));
}
vec3 spotLight(vec3 p,vec3 Ng,vec3 N,vec3 V,vec3 alb,vec3 f0,float a,float nv,float wrap,float recv){
  if(uSpotC.x+uSpotC.y+uSpotC.z<=0.) return vec3(0.);
  vec3 d=uSpotP.xyz-p; float dist=length(d); vec3 L=d/dist;
  float cs=dot(-L,uSpotD.xyz); if(cs<uSpotD.w||dist>uSpotP.w) return vec3(0.);
  float cone=smoothstep(uSpotD.w,uSpotC.w,cs);
  float t=(1.-cs)/(1.-uSpotD.w);
  cone*=0.6+0.6*exp(-t*5.)+0.04*sin(t*22.); // reflector rings
  float att=1./(1.6+dist*dist*0.07)*smoothstep(uSpotP.w,uSpotP.w*0.55,dist);
  float sh=1.;
#ifndef NOSH
  float graze=1.-clamp(dot(Ng,L),0.,1.);
  vec4 c=uSpotVP*vec4(p+Ng*(0.04+0.12*graze+dist*0.006)+L*0.05,1.); c.xyz=c.xyz/c.w*0.5+0.5;
  sh=shadowTap(uSpotSh,vec3(c.xy,c.z-0.0004),uMisc.x*1.6);
#endif
  if(gWrap.r>0.) sh=mix(sh,1.,0.25*gWrap.r);
  return brdf(N,V,L,alb,f0,a,nv,wrap)*uSpotC.rgb*cone*att*sh*recv*gShade;
}
vec3 lamps(vec3 p,vec3 N,vec3 V,vec3 alb,vec3 f0,float a,float nv,float wrap){
  vec3 acc=vec3(0.);
  for(int i=0;i<MAXL;i++){ if(i>=uNL) break;
    vec3 d=uLP[i].xyz-p; float r=uLP[i].w, d2=dot(d,d); if(d2>r*r) continue;
    float dist=sqrt(d2); vec3 L=d/dist;
    float w=clamp(1.-pow(dist/r,4.),0.,1.); float att=w*w/(1.+d2*0.6);
    if(uLC[i].w>0.5) att*=wallVis(p+(gOff==vec3(0.)?N*0.3:gOff),uLP[i].xyz);
    acc+=brdf(N,V,L,alb,f0,a,nv,wrap)*uLC[i].rgb*att*(i==0?gShade:1.); }
  return acc;
}
// How much of the baked light reaches a height in a great shaft or hall.
float deepK(vec3 p){
  if(uDeep.y<=0.) return 1.;
  float d=p.y-uDeep.x;
  return d<0.?exp(d/uDeep.y):exp(-max(d-3.,0.)/uDeep.z);
}
vec3 atmos(vec3 col,vec3 V,float dist,vec3 p){
  float h=exp(-max(p.y-uFog.z,0.)*uFog.y);
  float f=min(1.-exp(-dist*uFog.x*mix(0.35,1.,h)),uFog.w);
  vec3 fc=uFogCol;
  if(uDeep.w>0.) fc+=haze(-V); // a breath of haze lying along the floor of vast places
  if(uEnvK.z>0.5) fc=mix(fc,min(envAt(normalize(vec3(-V.x,max(-V.y,0.03),-V.z)),0.7)*uEnvK.y,fc*1.6+0.02),0.5);
  return mix(col,fc,f);
}
// A call going out: one soft front, fainter ripples behind it, and walls that answer more than floors.
vec3 echoGlow(vec3 p,vec3 N,vec3 alb){
  if(uMisc.w<=0.) return vec3(0.);
  vec3 to=uEcho.xyz-p; float d=length(to); float k=d-uEcho.w;
  if(k>2.||k<-16.) return vec3(0.);
  float n=textureLod(uNoise,p.xz*0.11+p.y*0.07,0.).r; k+=(n-0.5)*1.2;
  float ring=exp(-k*k*2.2); float tail=smoothstep(-16.,0.,k)*step(k,0.);
  float ripple=pow(0.5+0.5*cos(d*2.6),6.)*tail*tail;
  float face=clamp(dot(N,to/max(d,0.01)),0.,1.);
  float answer=mix(1.,0.35,smoothstep(0.5,0.9,abs(N.y)))*(0.35+0.9*face);
  float grain=0.6+clamp(dot(alb,vec3(0.33))*6.,0.,1.2);
  return vec3(0.3,0.52,0.95)*(ring*0.9+tail*0.16*grain+ripple*0.22)*answer*uMisc.w;
}
`;

const SURF = `#ifdef SURF
in vec4 vE; in vec4 vK; flat in float vMode;
uniform sampler2D uGrime, uStreak; // smudge, scratch, chips | streaks, mottle, speckle
uniform vec4 uSurf[NMAT]; // relief per tile, kind, scatter, metres per tile
uniform vec4 uSeam[NSEAM];
uniform float uReach; // metres to which relief is drawn
uniform sampler2DArray uMatH;

// frame of the pixel being shaded
vec3 gP1, gP2; float gDet; vec2 gDx, gDy; vec4 gEx, gEy; float gPx;
vec3 gradOf(float a,float b){ return (gP2*a+gP1*b)*gDet; }

float reliefAt(vec2 uv,float lay,float lod){ return textureLod(uMatH,vec3(uv,lay),lod).r; }

// March the eye ray down through the height field. Returns the shift in uv.
// gH: height where it struck. gGone: the ray left through the outline.
float gH=1., gDepth=0., gLod=0., gFade=0.; bool gGone=false; vec3 gGu, gGv; vec2 gUV;
vec2 parallax(vec2 uv,int lay,vec3 Ng,vec3 V,float dist,int mode,float cap){
  vec2 shift=vec2(0.);
#if POMN>0
  gGu=gradOf(gDx.x,gDy.x); gGv=gradOf(gDx.y,gDy.y);
  if(uReach<=0.) return shift;
  float perM=sqrt(length(gGu)*length(gGv)); if(perM<1e-4||perM>200.) return shift;
  float depth=min(uSurf[lay].x/perM,cap);
  float fade=1.-smoothstep(uReach*0.6,uReach,dist);
  // too fine to see
#if SURF>1
  fade*=smoothstep(0.75,2.5,depth/max(gPx,1e-5));
#else
  fade*=smoothstep(1.5,3.5,depth/max(gPx,1e-5));
#endif
  if(fade<=0.01) return shift;
  depth*=fade; gDepth=depth; gFade=fade;
  float L=float(lay);
  float fa=length(gDx), fb=length(gDy); gLod=max(log2(max(sqrt(fa*fb),max(fa,fb)*0.35)*512.)-0.3,0.);
  int kind=mode&3; bool cuts=(mode&4)!=0;
  float c=dot(Ng,V); vec3 T=-V+Ng*c; float sl2=max(1.-c*c,0.);
  vec2 duv=vec2(dot(gGu,T),dot(gGv,T));
  float q=0.;
  if(kind==2){
    vec3 ax=vE.xyz; float tl=sqrt(sl2)+1e-5; float al=dot(T/tl,ax);
    float k=vE.w*mix(1.,vK.z,clamp(al*al,0.,1.));
    q=k*sl2;
    if(!cuts) q*=0.5;
  }
  if(!cuts||kind==1) c=max(c,cuts?0.06:0.22);
  else if(c<=0.002){ gGone=true; return shift; }
  float tmax; bool leaves=false;
  if(q>1e-4){
    float disc=c*c-2.*q*depth;
    if(disc>0.) tmax=(c-sqrt(disc))/q;
    else if(cuts){ tmax=2.*c/q; leaves=true; }
    else { q=0.; c=max(c,0.22); tmax=depth/c; }
  } else tmax=depth/c;
  tmax=min(tmax,depth*8.+0.02);
  float tExit=1e9;
  if(cuts&&kind==1&&min(min(vE.x,vE.y),min(vE.z,vE.w))<tmax){
    for(int i=0;i<4;i++){
      if(vE[i]>depth*20.) continue;
      vec3 g=gradOf(gEx[i],gEy[i]); float r=dot(g,T);
      // only where the face beyond turns away from the eye
      if(r<-1e-3&&dot(g,V)>0.02) tExit=min(tExit,max(vE[i],0.)/-r);
    }
  }
  float span=min(tmax,tExit+depth);
  float n=mix(float(POMN),float(POMN)*0.35,clamp(c,0.,1.));
  n=clamp(floor(min(n,min(length(duv*span)*512./exp2(gLod)*0.5,length(T)*span/gPx)+4.)),4.,float(POMN));
  float dt=span/n, t=0., prevGap=0., gap=0.;
  float s0=(1.-reliefAt(uv,L,gLod))*depth; prevGap=s0;
  float jit=ign(gl_FragCoord.xy)*0.5;
  bool hit=s0<=1e-5;
  if(!hit){
    for(int i=0;i<POMN;i++){
      if(float(i)>=n) break;
      float tn=min(t+dt*(i==0?0.5+jit:1.),span);
      float z=c*tn-0.5*q*tn*tn;
      gap=(1.-reliefAt(uv+duv*tn,L,gLod))*depth-z;
      if(gap<=0.){ t=mix(t,tn,prevGap/max(prevGap-gap,1e-6)); hit=true; break; }
      t=tn; prevGap=gap;
      if(t>=span) break;
    }
  }
  if((leaves&&!hit)||t>tExit){ gGone=true; return shift; }
  if(!hit) t=tmax;
  shift=duv*t; gUV=uv+shift;
  gH=reliefAt(uv+shift,L,gLod);
#endif
  return shift;
}
// Shadow the relief throws on itself.
float reliefShadow(float lay,vec3 Ng,vec3 Ld){
#if POMS>0
  vec2 uv=gUV;
  if(gDepth<=0.) return 1.;
  float c=dot(Ng,Ld); if(c<=0.02) return 1.;
  float z0=(1.-gH)*gDepth; if(z0<gDepth*0.04) return 1.;
  vec3 T=Ld-Ng*c; vec2 duv=vec2(dot(gGu,T),dot(gGv,T));
  float len=min(z0/max(c,0.15),gDepth*6.); float occ=0.;
  for(int i=1;i<=POMS;i++){
    float f=float(i)/float(POMS); float t=len*f*f+len*0.04;
    float z=z0-c*t; float s=(1.-reliefAt(uv+duv*t,lay,gLod+1.))*gDepth;
    occ=max(occ,(z-s-gDepth*0.04)/gDepth*(1.-f*0.6)*5.); // blocked where the surface stands above the ray
  }
  return 1.-clamp(occ,0.,1.)*(lay<0.5?0.45:0.7)*gFade;
#else
  return 1.;
#endif
}

// Joints between panels. Returns groove depth 0..1; gTilt leans the normal at the groove's lips; gCell varies each panel.
vec2 gTilt=vec2(0.); float gCell=0.5;
float seamAt(int id,vec2 p,float px){
  vec4 S=uSeam[id]; int pat=int(S.z+0.5); float w=S.w;
  float aa=max(px,w*0.5); float vis=clamp(w*2.5/max(px,1e-5),0.,1.);
  if(vis<=0.) return 0.;
  vec2 size=vec2(S.x,max(S.y,1e-3));
  if(pat==3) size.y=1e4;
  if(pat==5&&S.y<1.5) p.y-=0.14; // wainscot panels sit between skirting and rail
  vec2 g=p/size;
  if(pat==2||pat==4) g.x+=0.5*mod(floor(g.y),2.);
  vec2 cell=floor(g), f=(fract(g)-0.5)*size;
  gCell=hash3(cell+float(id)*3.7).x;
  vec2 e=size*0.5-abs(f); // metres to the joint
  if(pat==3) e.y=1e3;
  float d=min(e.x,e.y); vec2 dir=e.x<e.y?vec2(sign(f.x),0.):vec2(0.,sign(f.y));
  float groove=1.-smoothstep(w-aa*0.5,w+aa,d);
  float lip=(1.-smoothstep(w,w*3.+aa,d));
  gTilt=dir*lip*vis;
  if(pat==4){ // rivets along each joint
    vec2 along=e.x<e.y?vec2(e.x-0.04,(fract(p.y/0.12)-0.5)*0.12):vec2((fract(p.x/0.12)-0.5)*0.12,e.y-0.04);
    float r=length(along); float rv=1.-smoothstep(0.008,0.012+aa,r);
    vec2 o=e.x<e.y?vec2(-sign(f.x)*along.x,along.y):vec2(along.x,-sign(f.y)*along.y);
    gTilt+=o/0.012*rv*vis*1.5; groove=max(groove,rv*0.35);
  } else if(pat==5){ // a moulded frame set in from the joint
    vec2 e2=e-vec2(min(0.08,size.y*0.12)+size.y*0.03); float d2=min(e2.x,e2.y); vec2 dir2=e2.x<e2.y?vec2(sign(f.x),0.):vec2(0.,sign(f.y));
    float mw=0.012+size.y*0.008, m=1.-smoothstep(0.0,mw+aa,abs(d2));
    gTilt=dir2*clamp(d2/mw,-1.,1.)*m*vis*1.3; groove=m*0.8;
  } else if(pat==6){ // the metal tees of a hung ceiling
    gTilt*=0.3;
  } else if(pat==7){ // tie holes left by the formwork
    vec2 h=(fract(g*vec2(4.,2.))-0.5)*size/vec2(4.,2.); float r=length(h);
    float hole=1.-smoothstep(0.014,0.02+aa,r); groove=max(groove,hole); gTilt-=h/0.02*hole*vis;
  }
  return groove*vis;
}
#endif
`;

export const FS = ENV + `
in vec3 vW; in vec3 vN; in vec2 vUV; in vec3 vL; in vec4 vC; flat in vec4 vMat; in float vB;
out vec4 o;
uniform sampler2DArray uMatC, uMatN;
uniform sampler2D uTex, uTexN;
uniform float uEmis;
uniform vec4 uWin; // rgb outside light, a daylight
#ifdef WORN
uniform float uWorn;
#endif
vec3 hash3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
` + SURF + `
// the two darkest surfaces are stored eight times brighter than they are
#define LIFTED(l) ((l)<1.5?0.125:1.)
#ifdef SURF
#define TEXC(uv,l) (textureGrad(uMatC,vec3(uv,l),gDx,gDy).rgb*LIFTED(l))
#define TEXN(uv,l) textureGrad(uMatN,vec3(uv,l),gDx,gDy).rgb
#else
#define TEXC(uv,l) (texture(uMatC,vec3(uv,l)).rgb*LIFTED(l))
#define TEXN(uv,l) texture(uMatN,vec3(uv,l)).rgb
#endif
void main(){
  int id=int(vMat.x*255.+0.5);
  vec3 Ng=normalize(vN); if(!gl_FrontFacing&&!(id==251&&Ng.y>0.6)) Ng=-Ng;
  vec3 dp1=dFdx(vW), dp2=dFdy(vW);
#ifdef SURF
  int mode=int(vMode+0.5), shape=mode&3;
  gP2=cross(dp2,Ng); gP1=cross(Ng,dp1); float det=dot(dp1,gP2); gDet=abs(det)>1e-14?1./det:0.;
  gDx=dFdx(vUV); gDy=dFdy(vUV); gEx=dFdx(vE); gEy=dFdy(vE);
  gPx=sqrt(length(dp1)*length(dp2));
  float cap=vK.y*0.1275, worn=vK.w;
  int lay=-1; float cav=1.; vec3 lean=vec3(0.);
#endif
  vec3 toE=uEye-vW; float dist=length(toE); vec3 V=toE/dist;
  vec3 tint=vC.rgb*vC.rgb*2.0;
  vec3 alb=tint*0.5; float rough=vMat.y, metal=vMat.z, emis=vMat.w*vMat.w*24.;
  vec3 N=Ng; float ao=vC.a;
  vec2 uv=vUV;
  vec3 nm=vec3(0.5,0.5,rough);
  bool mapped=false;
  vec3 glowAdd=vec3(0.), baked=vec3(0.);
  if(id<240){
#ifdef SURF
    lay=id; uv+=parallax(uv,id,Ng,V,dist,mode,cap); if(gGone) discard;
#endif
    vec3 c=TEXC(uv,float(id));
#ifndef LITE
    nm=TEXN(uv,float(id)); mapped=true; rough=clamp(nm.b*rough*1.6,0.05,1.);
    vec3 an0=abs(Ng); vec2 muv=an0.y>0.7?vW.xz:vec2(vW.x+vW.z,vW.y); float macro=textureLod(uNoise,muv*0.043,0.).r;
    c*=0.78+0.44*macro;
#endif
    alb=c*tint;
  } else if(id==240){ // ground: base, a second cover blended by the vertex, and a worn path (uv: weight, layer)
    float id2=floor(vMat.z*255.+0.5), id1=floor(vMat.y*255.+0.5), blend=vB, pk=floor(uv.y+0.5), pw=uv.x, lift=floor(pk/64.), id3=pk-lift*64.;
    tint*=1.+lift;
    metal=0.; emis=0.;
    vec2 q=vW.xz; uv=q*0.3;
    const mat2 ROT=mat2(0.8,0.6,-0.6,0.8);
    vec2 uv2=ROT*q*0.27+0.37;
    vec2 nz=texture(uNoise,q*0.017).rg; float nz2=texture(uNoise,q*0.061+0.5).r; float fine=texture(uNoise,q*0.29).g;
    float far=smoothstep(12.,70.,dist);
    float k=clamp((blend-0.5)*1.8+0.5+(nz2-0.5)*1.3+(fine-0.5)*0.8,0.,1.);
    float kp=0.;
    vec2 uv3=q*0.36+0.11; vec2 g3x=dp1.xz*0.36, g3y=dp2.xz*0.36;
    float kraw=clamp(pw+(fine-0.5)*0.7+(nz2-0.5)*0.3,0.,1.);
#ifdef SURF
    gDx=dp1.xz*0.3; gDy=dp2.xz*0.3;
    vec2 r2x=ROT*dp1.xz*0.297, r2y=ROT*dp2.xz*0.297;
    // the cover that lies on top here decides the relief
    vec2 sh=vec2(0.);
    if(kraw>0.5&&pw>0.1){ lay=int(id3); vec2 a=gDx,b=gDy; gDx=g3x; gDy=g3y; sh=parallax(uv3,lay,Ng,V,dist,0,0.03)/0.36; gDx=a; gDy=b; }
    else if(k>0.5&&blend>0.07){ lay=int(id2); vec2 a=gDx,b=gDy; gDx=r2x; gDy=r2y; sh=transpose(ROT)*(parallax(uv2*1.1,lay,Ng,V,dist,0,0.03)/0.297); gDx=a; gDy=b; }
    else { lay=int(id1); sh=parallax(uv,lay,Ng,V,dist,0,0.03)/0.3; }
    uv+=sh*0.3; uv2+=ROT*sh*0.27; uv3+=sh*0.36;
    // stones and tufts poke through where two covers meet
    if(gDepth>0.&&((k>0.1&&k<0.9)||(kraw>0.2&&kraw<0.8))){
      float ha=reliefAt(uv,id1,gLod+1.), hb=reliefAt(uv2*1.1,id2,gLod+1.);
      k+=(hb-ha)*0.22*gFade;
      if(pw>0.004) kraw+=(reliefAt(uv3,id3,gLod+1.)-mix(ha,hb,clamp(k,0.,1.)))*0.18*gFade;
    }
    vec3 a1=TEXC(uv,id1);
    vec3 a2=textureGrad(uMatC,vec3(uv2*0.53,id1),r2x*0.48,r2y*0.48).rgb*LIFTED(id1);
    a1=mix(a1,a2,max(smoothstep(0.35,0.65,nz.g)*0.7,far*0.5));
    vec3 b1=textureGrad(uMatC,vec3(uv2*1.1,id2),r2x,r2y).rgb*LIFTED(id2);
#else
    vec3 a1=texture(uMatC,vec3(uv,id1)).rgb*LIFTED(id1);
#ifndef LITE
    vec3 a2=texture(uMatC,vec3(uv2*0.53,id1)).rgb*LIFTED(id1);
    a1=mix(a1,a2,max(smoothstep(0.35,0.65,nz.g)*0.7,far*0.5));
#endif
    vec3 b1=texture(uMatC,vec3(uv2*1.1,id2)).rgb*LIFTED(id2);
#endif
    k=smoothstep(0.2,0.8,k)*smoothstep(0.,0.15,blend);
    vec3 c=mix(a1,b1,k);
    if(pw>0.004){
      vec3 c3=textureGrad(uMatC,vec3(uv3,id3),g3x,g3y).rgb*LIFTED(id3);
      kp=smoothstep(0.3,0.7,clamp(kraw,0.,1.))*smoothstep(0.,0.25,pw);
      c=mix(c,c3,kp);
    }
    c*=0.78+0.44*nz.r;
    alb=c*tint; rough=0.92;
#ifdef SURF
    nm=mix(TEXN(uv,id1),textureGrad(uMatN,vec3(uv2*1.1,id2),r2x,r2y).rgb,k);
    if(kp>0.) nm=mix(nm,textureGrad(uMatN,vec3(uv3,id3),g3x,g3y).rgb,kp);
    nm.rg=mix(nm.rg,vec2(0.5),far*0.7);
    mapped=true; rough=clamp(nm.b*1.4,0.45,1.);
    gFade*=0.6;
#elif !defined(LITE)
    nm=mix(texture(uMatN,vec3(uv,id1)).rgb,texture(uMatN,vec3(uv2*1.1,id2)).rgb,k);
    if(kp>0.) nm=mix(nm,textureGrad(uMatN,vec3(uv3,id3),g3x,g3y).rgb,kp);
    nm.rg=mix(nm.rg,vec2(0.5),far*0.7);
    mapped=true; rough=clamp(nm.b*1.4,0.45,1.);
#endif
  } else if(id==241){ // a window seen from inside: the world beyond, with parallax
    vec3 T=normalize(cross(vec3(0.,1.,0.),Ng)); vec3 D=-V;
    vec3 l=vec3(dot(D,T),D.y,max(-dot(D,Ng),0.08));
    float kind=vMat.z; metal=0.; emis=0.; rough=0.08;
    if(kind>0.6&&kind<0.9){ // a room seen from outside
      vec3 h=hash3(floor(vW.xz*0.5)+floor(vW.y*0.3));
      vec2 p=(uv-0.5)*vec2(1.2,1.5);
      vec3 rd=normalize(vec3(l.x+1e-3,l.y+1e-3,l.z)), ro=vec3(p.x,p.y+0.2,0.);
      vec3 bx=vec3(2.2,1.5,4.);
      vec3 tt=(sign(rd)*bx-ro)/rd; tt.z=(bx.z-ro.z)/rd.z;
      float t=min(min(tt.x,tt.y),tt.z); vec3 hp=ro+rd*t;
      vec3 wall=mix(vec3(0.5,0.42,0.32),vec3(0.36,0.4,0.42),h.y);
      vec3 rc=t==tt.y?(rd.y<0.?vec3(0.25,0.15,0.08):vec3(0.6)):wall;
      if(t==tt.z) rc*=0.7+0.3*step(0.5,fract(hp.x*0.4+h.x));
      float lamp=exp(-length(hp-vec3(h.x-0.5,0.6,2.))*0.7);
      float on=step(kind,0.75);
      vec3 inside=rc*(vec3(1.,0.62,0.3)*lamp*3.2*on+uWin.rgb*uWin.a*0.12*(1.-hp.z/5.));
      float cur=smoothstep(0.16+h.z*0.14,0.12+h.z*0.14,min(uv.x,1.-uv.x));
      vec3 cloth=mix(vec3(0.8,0.7,0.55),vec3(0.5,0.25,0.2),step(0.6,h.x))*(0.8+0.2*sin(uv.x*60.));
      glowAdd=mix(inside,cloth*(vec3(1.,0.6,0.3)*0.5*on+uWin.rgb*uWin.a*0.25),cur)*tint.r;
      alb=vec3(0.015); rough=0.05;
    } else if(kind>0.5){ // stained glass
      vec2 g=uv*vec2(5.,16.); vec2 cell=floor(g); vec3 h=hash3(cell+floor(vW.xz));
      vec2 f=abs(fract(g)-0.5); float lead=smoothstep(0.5,0.42,max(f.x,f.y));
      vec3 gc=h.x<0.4?vec3(0.15,0.3,1.):h.x<0.7?vec3(1.,0.18,0.12):h.x<0.88?vec3(1.,0.7,0.2):vec3(0.3,0.8,0.5);
      float med=smoothstep(0.05,0.,abs(length((uv-vec2(0.5,0.7))*vec2(1.,3.))-0.3));
      glowAdd=mix(gc,vec3(1.,0.8,0.4),med)*lead*(0.5+0.8*h.y)*(0.25+1.1*max(uWin.a,0.35));
    } else {
      vec2 o=vec2(dot(vW,T),vW.y)*0.02;
      vec2 d=l.xy/l.z;
      float day=uWin.a;
      vec3 skyc=uWin.rgb;
      vec3 sky=mix(skyc*1.25,skyc*vec3(0.6,0.75,1.05),clamp(d.y*1.6,0.,1.));
      float cl=textureLod(uNoise,d*vec2(0.25,0.6)+o+uTime*0.003,1.).r; sky*=0.8+0.5*cl;
      float tr=textureLod(uNoise,vec2(d.x*0.35+o.x*3.,0.3),1.).r, tr2=textureLod(uNoise,d*vec2(1.6,1.2)+o*5.,0.).g;
      float line=0.05+(tr-0.4)*0.9+(tr2-0.5)*0.25;
      vec3 tree=skyc*vec3(0.16,0.2,0.14)*(0.6+0.9*tr2);
      vec3 gnd=skyc*vec3(0.2,0.24,0.12)*(0.7+0.6*textureLod(uNoise,d*1.5+o,0.).r);
      vec3 outc=mix(sky,tree,smoothstep(line+0.03,line-0.03,d.y));
      outc=mix(outc,gnd,smoothstep(-0.12,-0.2,d.y));
      if(kind>0.1){ // rooftops across the street
        float bx=floor((d.x+o.x*4.)*2.2); vec3 h=hash3(vec2(bx,3.));
        float top=0.05+h.x*0.45; vec2 wq=vec2((d.x+o.x*4.)*22.,d.y*26.);
        vec3 bld=skyc*vec3(0.22,0.2,0.2)*(0.6+0.6*h.y);
        vec2 wf=fract(wq); float win=step(0.3,wf.x)*step(wf.x,0.75)*step(0.3,wf.y)*step(wf.y,0.8);
        vec3 wh=hash3(floor(wq)+bx);
        bld=mix(bld,day<0.3?vec3(1.,0.7,0.4)*step(0.6,wh.x)*6.:skyc*0.12,win);
        outc=mix(sky,bld,step(d.y,top)); outc=mix(outc,skyc*0.15,step(d.y,-0.25));
      }
      else if(day<0.2){ vec2 g=floor(d*vec2(9.,14.)+o*20.); vec3 h=hash3(g); vec2 gf=fract(d*vec2(9.,14.)+o*20.)-0.5; outc+=vec3(1.,0.7,0.4)*step(0.95,h.x)*step(abs(d.y),0.15)*smoothstep(0.3,0.,length(gf))*2.; }
      vec2 e=min(uv,1.-uv); float vig=smoothstep(0.,0.12,min(e.x,e.y));
      glowAdd=outc*(0.12+1.5*day)*(0.55+0.45*vig)*tint.r;
    }
    alb=vec3(0.01);
  } else if(id==242){ // the stone of vast places: vertex colour carries light baked for it
    float sl=floor(vMat.y*255.+0.5), gloss=vMat.z;
    float macro=texture(uNoise,uv*0.071).r, macro2=texture(uNoise,uv*0.013+0.3).g;
#ifdef SURF
    lay=int(sl); uv+=parallax(uv,lay,Ng,V,dist,mode,cap); if(gGone) discard;
#endif
    vec3 c=TEXC(uv,sl);
    c*=(0.7+0.6*macro)*(0.8+0.4*macro2);
    alb=c*(sl<0.5?2.6:2.0);
    rough=mix(0.85,0.3,gloss); metal=0.; emis=0.;
#ifndef LITE
    nm=TEXN(uv,sl); mapped=true; rough=clamp(rough*(0.6+0.6*nm.b),0.12,1.);
#endif
    vec3 bl=vC.rgb*vC.rgb*4.*uVast.x;
    bl*=1.-uVast.w*(0.5+0.5*sin(uTime*11.+vW.x*0.7)*sin(uTime*7.3+vW.z*0.5))*clamp((bl.r-bl.b)*3.,0.,1.);
    baked=bl;
  } else if(id==243){ // a street front: wall, windows and shopfronts drawn in the surface. uv in metres
    float sl=floor(vMat.y*255.+0.5), style=floor(vMat.z*255.+0.5), seed=floor(vMat.w*255.+0.5);
    vec2 f=uv; uv=vec2(f.x,-f.y)*0.4;
#ifdef SURF
    lay=int(sl); gDx*=vec2(0.4,-0.4); gDy*=vec2(0.4,-0.4);
    uv+=parallax(uv,lay,Ng,V,dist,mode,cap); if(gGone) discard;
#endif
    vec3 c=TEXC(uv,sl);
    alb=c*tint; rough=0.85; metal=0.; emis=0.;
#ifndef LITE
    nm=TEXN(uv,sl); mapped=true; rough=clamp(nm.b*1.3,0.3,1.);
#endif
    float lit=uWin.a<0.35?1.:0.;
    bool shop=style==1.||style==3.; bool euro=style>=2.&&style<4.; bool tower=style==4.;
    vec2 cell=tower?vec2(1.8,3.4):euro?vec2(3.0,3.5):vec2(2.7,3.2);
    vec2 g=vec2(f.x/cell.x,(f.y-0.4)/cell.y); vec2 cid=floor(g), q=fract(g);
    vec3 h=hash3(cid+seed*7.31);
    vec3 T=normalize(cross(vec3(0.,1.,0.),Ng)); vec3 D=-V; vec3 l=vec3(dot(D,T),D.y,max(-dot(D,Ng),0.1));
    float aa=clamp(dist*0.004,0.004,0.2);
    if(shop&&cid.y<0.5){
      vec2 sg=vec2(f.x/4.5,(f.y-0.3)/3.0); vec2 sid=floor(sg), sq=fract(sg); vec3 sh=hash3(sid+seed*3.1);
      float inw=step(0.,sg.y)*step(sg.y,1.)*smoothstep(0.06,0.06+aa,sq.x)*smoothstep(0.94,0.94-aa,sq.x)*smoothstep(0.08,0.1,sq.y)*smoothstep(0.92,0.9,sq.y);
      inw*=smoothstep(0.008,0.02,abs(sq.x-0.5));
      if(inw>0.){
        vec2 pp=(sq-0.5)*vec2(4.,2.6)+l.xy/l.z*2.5;
        float goods=textureLod(uNoise,pp*vec2(0.35,0.2)+sh.xy,2.).r;
        float shelf=(0.35+0.9*goods)*(0.7+0.3*smoothstep(0.,0.15,fract(pp.y*1.3)));
        float lamps=exp(-pow(abs(fract(pp.x*0.5)-0.5)*4.,2.))*smoothstep(0.2,1.2,pp.y);
        vec3 wc=mix(vec3(1.,0.68,0.4),vec3(0.75,0.85,1.),step(0.75,sh.y));
        float on=step(0.3,sh.x);
        glowAdd=wc*(shelf*(0.25+0.6*sq.y)+lamps*0.8)*mix(0.1,0.75,lit)*on*inw*(0.5+0.7*sh.z);
        alb=mix(alb,vec3(0.02),inw); rough=mix(rough,0.06,inw); nm.rg=mix(nm.rg,vec2(0.5),inw);
      }
      if(sg.y>1.&&sg.y<1.2) alb=mix(vec3(0.08,0.1,0.1),vec3(0.25,0.06,0.05),step(0.5,sh.z));
    } else if(g.y>=0.){
      vec2 lo=tower?vec2(0.08,0.15):euro?vec2(0.3,0.18):vec2(0.24,0.25), hi=tower?vec2(0.92,0.85):euro?vec2(0.7,0.85):vec2(0.76,0.8);
      // rain has washed dirt down from every sill
      float under=step(lo.x-0.03,q.x)*step(q.x,hi.x+0.03)*(1.-smoothstep(lo.y-0.02,lo.y,q.y));
      if(!tower&&under>0.){ float st=textureLod(uNoise,vec2(f.x*0.9+seed,f.y*0.05),1.).g; alb*=1.-under*smoothstep(-0.1,lo.y,q.y)*smoothstep(0.35,0.7,st)*0.35; }
      vec2 e=min(q-lo,hi-q); float ed=min(e.x,e.y);
      float frame=smoothstep(-0.05-aa,-0.05,ed);
      float inw=smoothstep(0.,aa,ed);
      alb=mix(alb,tower?alb*0.6:vec3(0.42,0.4,0.37),frame*(tower?0.5:0.8));
      if(euro&&q.y>0.12&&q.y<0.4&&abs(q.x-0.5)<0.26){ alb=mix(alb,vec3(0.03),0.7*max(step(0.7,fract(q.x*30.)),step(0.37,q.y))); }
      if(inw>0.){
        vec2 w=(q-lo)/(hi-lo);
        // the glass sits back in the wall: follow the eye ray in to it
        vec2 wsz=(hi-lo)*cell; vec2 back=l.xy/l.z*(tower?0.12:0.2)/wsz;
        vec2 wb=w+back; float reveal=1.-step(0.,wb.x)*step(wb.x,1.)*step(0.,wb.y)*step(wb.y,1.);
        reveal*=1.-smoothstep(40.,80.,dist);
        w=clamp(wb,0.,1.);
        float bars=tower?1.:smoothstep(0.015,0.04,abs(w.x-0.5))*smoothstep(0.01,0.03,abs(w.y-0.55));
        bars=mix(bars,1.,smoothstep(30.,60.,dist));
        vec2 pp=(w-0.5)*vec2(1.4,1.7)+l.xy/l.z*1.8;
        float on=step(tower?0.6:0.62,h.x)*lit;
        float blind=step(1.-h.z*0.7,w.y)*step(0.4,h.y);
        float curt=smoothstep(0.25,0.2,min(w.x,1.-w.x)+h.y*0.2-0.1);
        vec3 wc=h.y<0.7?vec3(1.,0.68,0.38):h.y<0.9?vec3(1.,0.85,0.65):vec3(0.55,0.7,1.);
        float room=0.35+0.65*exp(-dot(pp-vec2(0.,0.8),pp-vec2(0.,0.8))*0.25);
        room*=0.75+0.25*step(0.,pp.y+0.6);
        vec3 gl=wc*on*mix(room,0.55,max(blind,curt))*(0.7+0.9*h.z);
        gl+=uWin.rgb*uWin.a*0.05*(blind+curt);
        float k=inw*bars*(1.-reveal);
        alb*=1.-reveal*inw*(wb.y<0.?0.15:0.5); ao*=1.-reveal*inw*0.4;
        glowAdd=gl*k;
        alb=mix(alb,vec3(0.015)+vec3(0.2,0.19,0.17)*max(blind,curt)*0.4,k); rough=mix(rough,0.07,k); metal=k*0.3; nm.rg=mix(nm.rg,vec2(0.5),k);
      }
      if(!tower&&q.y<0.04) alb*=0.7;
    }
    ao*=0.6+0.4*smoothstep(0.,1.5,f.y);
  } else if(id==250||id==251){
    vec4 c=texture(uTex,uv);
    if(id==251&&c.a<0.45) discard;
    alb=c.rgb*tint;
#ifndef LITE
    if(id==250){ nm=texture(uTexN,uv).rgb; mapped=true; rough=clamp(nm.b,0.08,1.); metal=vMat.z; }
#endif
  } else if(id==252){ // water; uv.x is how near the shore
    vec2 q=vW.xz;
    float a1=texture(uNoise,q*0.11+uTime*0.012).r, a2=texture(uNoise,q*0.23-uTime*vec2(0.017,0.01)).g;
    float b1=texture(uNoise,q*0.11+uTime*0.012+0.01).r, b2=texture(uNoise,q*0.23-uTime*vec2(0.017,0.01)+0.01).g;
    float calm=1.-smoothstep(30.,200.,dist)*0.7;
    N=normalize(vec3(((a1-b1)*3.+(a2-b2)*2.)*calm,1.,((a2-b2)*2.5-(a1-b1)*1.5)*calm)); rough=0.06;
    float shore=clamp(uv.x,0.,1.);
    float wash=shore+0.12*sin(uTime*0.8+q.y*0.15)+(a2-0.5)*0.5;
    float foam=(smoothstep(0.8,0.95,wash)+0.5*smoothstep(0.06,0.,abs(fract(wash*2.5-uTime*0.12)-0.5))*smoothstep(0.3,0.7,shore)*(0.4+a1))*step(0.001,shore);
    foam=min(foam,1.);
    alb=mix(alb*(1.+shore*1.2),vec3(0.5),foam*0.55); rough=mix(0.06,0.6,foam);
  } else {
#ifndef LITE
    float g=texture(uNoise,vL.xy*1.7+vL.z*1.3).g; alb*=0.9+0.2*g; rough=clamp(rough*(0.85+0.3*g),0.05,1.);
#endif
  }
  if(uTint.a<0.999&&ign(gl_FragCoord.xy)>uTint.a) discard;
#ifdef SURF
  if((mode&8)!=0&&!gl_FrontFacing) discard;
#endif
#ifndef LITE
  if(mapped){
#ifdef SURF
    vec2 d1=gDx, d2=gDy;
#else
    vec2 d1=dFdx(uv), d2=dFdy(uv);
#endif
    vec3 p2=cross(dp2,Ng), p1=cross(Ng,dp1);
    vec3 T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y;
    float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
    vec2 n=(nm.rg*2.-1.)*1.1;
#ifdef SURF
    if(lay==0&&dist<9.){ // the fine grain of the labyrinth's stone, seen close to
      const mat2 Q=mat2(0.8,0.6,-0.6,0.8)*3.7;
      vec3 dn=textureGrad(uMatN,vec3(Q*uv+0.37,0.),Q*gDx,Q*gDy).rgb;
      float near=1.-smoothstep(3.,9.,dist);
      n+=transpose(mat2(0.8,0.6,-0.6,0.8))*(dn.rg*2.-1.)*0.7*near; rough=clamp(rough+(dn.b-0.76)*0.5*near,0.05,1.);
    }
#endif
    N=normalize(Ng+(T*n.x-B*n.y)*im);
  }
#endif
  vec2 fuv=fieldUV(vW+Ng*0.45);
  vec4 fa=texture(uFieldA,fuv); vec4 fb=texture(uFieldB,fuv);
  float sky=fa.a;
  float thru=0.; vec3 thruCol=vec3(0.);
#ifdef SURF
  if(id==240){ if(gDepth>0.){ cav=mix(1.,mix(0.6,1.05,smoothstep(0.05,0.8,gH)),clamp(gDepth/0.02,0.25,1.)*gFade); ao*=min(cav,1.); } thru=uSurf[lay].z*0.5; thruCol=vec3(0.55,0.75,1.); }
  else if(id!=241&&id!=251&&id!=252&&emis<0.01&&dist<60.){
    int kind=lay>=0?int(uSurf[lay].y+0.5):(metal>0.4?3:id==250?9:2);
    bool built=(mode&32)!=0;
    // a frame lying in the surface, in metres
    vec3 Tu=abs(Ng.y)>0.7?vec3(1.,0.,0.):normalize(vec3(Ng.z,0.,-Ng.x)); Tu=normalize(Tu-Ng*dot(Tu,Ng));
    vec3 Tv=abs(Ng.y)>0.7?cross(Tu,Ng):cross(Ng,Tu);
    vec2 pm=abs(Ng.y)>0.7?vec2(dot(vL,Tu),dot(vL,Tv)):vec2(vL.x*Tu.x+vL.z*Tu.z,vL.y);
    vec2 mx=vec2(dot(dp1,Tu),dot(dp1,Tv)), my=vec2(dot(dp2,Tu),dot(dp2,Tv));
    float near=1.-smoothstep(10.,30.,dist);
    float age=clamp(worn,0.,1.)*(1.-smoothstep(35.,60.,dist));
    float upright=1.-smoothstep(0.5,0.8,abs(Ng.y)), up=smoothstep(0.5,0.9,Ng.y);
    bool soft=kind==4||kind==5||kind==8, ash=kind==7;
    float lum=dot(alb,vec3(0.3,0.59,0.11));

    // ---- hollows of the relief hold shade
    if(gDepth>0.){ float k=clamp(gDepth/0.02,0.25,1.)*gFade; cav=mix(1.,lay==0?mix(0.78,1.,smoothstep(0.3,0.72,gH)):mix(0.6,1.05,smoothstep(0.05,0.8,gH)),k); ao*=min(cav,1.); }

    // ---- joints between panels
    int sm=shape==2?-1:int(vK.z*255.+0.5);
    if(sm>0&&sm<NSEAM){
      float gr=seamAt(sm,pm,gPx); int pat=int(uSeam[sm].z+0.5);
      if(pat==6){ alb=mix(alb,vec3(0.42,0.41,0.39)*(0.6+lum),gr*0.8); rough=mix(rough,0.45,gr); }
      else { float s=pat==3||pat==5?0.3:pat==2?0.4:0.5; alb*=1.-gr*s; ao*=1.-gr*0.35; rough=mix(rough,0.9,gr*0.5); }
      if(pat!=3&&pat!=5) alb*=0.96+0.08*gCell;
      lean+=(Tu*gTilt.x+Tv*gTilt.y)*(pat==4?0.15:0.35); if(pat==4) metal*=1.-gr;
    }

    // ---- imperfections: handling, smudges and fine scratches
    vec3 gm=textureGrad(uGrime,pm*0.83,mx*0.83,my*0.83).rgb;
    vec3 st=textureGrad(uStreak,pm*vec2(0.21,0.21)+0.31,mx*0.21,my*0.21).rgb;
    
    if(ash) rough=clamp(rough+(st.g-0.5)*0.16+(gm.r-0.5)*0.06,0.1,1.);
    else if(!soft){
      float gloss=1.-smoothstep(0.35,0.85,rough);
      float smudge=smoothstep(0.5,0.9,gm.r), broad=built?0.5:1.;
      rough=clamp(rough+((gm.r-0.5)*0.08+smudge*0.07*gloss)*broad,0.05,1.);
      float scr=gm.g*near*broad*(kind==3||kind==1||kind==6||kind==2?1.:0.3)*(0.3+0.5*gloss+0.3*age);
      rough=clamp(rough+scr*0.15,0.05,1.);
      alb=mix(alb,alb*1.25+0.01,scr*0.4);
#if SURF>1
      if(kind==2&&lay<0&&near>0.){ // the faint orange peel of paint and moulded plastic
        vec2 o=textureGrad(uStreak,pm*1.9,mx*1.9,my*1.9).gb-0.5; lean+=(Tu*o.x+Tv*o.y)*0.12*near;
      }
#endif
    }

    // ---- weathering
    if(age>0.01&&kind!=8){
      float A=age*(ash?0.35:1.)*(kind==9?0.5:1.);
      // grime gathers in hollows and creases
      float crease=clamp((1.-vC.a)*1.6,0.,1.)+(gDepth>0.?(1.-smoothstep(0.1,0.5,gH))*0.3*gFade*clamp(gDepth/0.015,0.,1.):0.);
      vec3 grimeC=vec3(0.09,0.075,0.06);
      float g1=clamp(crease*(0.5+st.g)*A,0.,0.8);
      // splash and scuffing at the foot of walls, soot toward the ceiling
      float foot=(1.-smoothstep(0.,0.2+0.6*st.g+0.3*A,vW.y+(st.b-0.5)*0.15))*upright*step(-0.5,vW.y);
      g1=max(g1,foot*A*(built?0.75:0.45));
      // rain and damp drawn down upright faces
      float run=smoothstep(0.58,0.9,st.r)*upright*A*(0.35+0.65*sky)*(built||id==243?1.:0.5);
      g1=max(g1,run*0.55);
      // broad uneven fading and staining
      float blot=smoothstep(0.5,0.9,st.g)*A;
      alb*=1.-blot*0.12;
      alb=mix(alb,alb*0.5+grimeC*0.2,g1*0.7);
      rough=mix(rough,0.85,g1*0.6); metal*=1.-g1*0.6;
      // dust settles on whatever faces up
      float dust=up*A*(0.4+0.6*smoothstep(0.3,0.8,st.g))*(built?0.3*crease+0.08:0.5)*(1.-sky*0.6);
      alb=mix(alb,vec3(lum)*1.1+0.02,dust*0.4); rough=mix(rough,0.95,dust*0.4); metal*=1.-dust*0.5;
      if(kind==3&&sky+A>0.8){ // rust blooms through
        float rs=smoothstep(0.66,0.9,st.g*0.6+gm.b*0.4+A*0.12-0.06+crease*0.15)*clamp(A,0.,1.)*(lay>=0?0.3:0.55);
        alb=mix(alb,vec3(0.16,0.075,0.035)*(0.6+st.b),rs); metal*=1.-rs; rough=mix(rough,0.9,rs);
      }
      if((kind==0||kind==1)&&sky>0.3){ // moss and lichen outdoors
        float low=1.-smoothstep(0.,1.2,vW.y);
        float ms=smoothstep(0.68,0.85,st.g+0.06*up*(built?0.:1.)+0.12*low*upright+(gm.b-0.5)*0.2+(1.-cav)*0.4)*clamp(A-0.3,0.,1.)*sky*(kind==0?1.:0.5);
        alb=mix(alb,vec3(0.08,0.1,0.035)*(0.6+0.8*st.b),ms*0.6); rough=mix(rough,0.95,ms);
      }
      if(kind==1) alb=mix(alb,vec3(lum)*vec3(1.,0.97,0.92),sky*A*0.35); // sun-greyed timber
    }

    // ---- edges: softened, and worn through
    if(shape==1||shape==3){
      float e=0.; vec3 out1=vec3(0.);
      float size=max(cap*5.,0.02); // the narrower span of the face, roughly
      if(shape==1){
        e=min(min(vE.x,vE.y),min(vE.z,vE.w));
        float bw=clamp(size*0.12,0.0025,built?0.02:0.012); bw=max(bw,min(gPx*1.5,size*0.3));
        if((mode&16)==0&&e<bw){
          vec4 t4=clamp(1.-vE/bw,0.,1.); t4*=t4;
          if(t4.x+t4.y>0.) out1-=vE.x<vE.y?gradOf(gEx.x,gEy.x)*t4.x:gradOf(gEx.y,gEy.y)*t4.y;
          if(t4.z+t4.w>0.) out1-=vE.z<vE.w?gradOf(gEx.z,gEy.z)*t4.z:gradOf(gEx.w,gEy.w)*t4.w;
          lean+=out1*0.9;
        }
        // corners take the most knocks
        float e2=max(min(vE.x,vE.y),min(vE.z,vE.w)); e-=0.5*max(0.,0.03-e2);
      }
      float W=(0.25+0.75*worn)*(ash?0.5:1.)*(kind==9?0.4:1.);
      float ww=clamp(size*0.1,0.004,built?0.035:0.02)*(0.6+0.6*W);
      if(e<ww*1.6&&W>0.01&&kind!=5){
        float ch=textureLod(uGrime,pm*2.3+0.17,max(log2(gPx*2.3*512.),0.)).b;
        float ch2=gm.b;
        float prof=shape==3?0.6:1.-clamp(e/(ww*1.6),0.,1.);
        float m=prof*(0.75+0.6*W)-(ch*0.6+ch2*0.4)*0.9-0.2;
        float aa=clamp(gPx/ww,0.05,0.5);
        float wear=smoothstep(0.,aa+0.12,m)*min(1.,0.3+W)*(1.-smoothstep(12.,30.,dist));
        if(wear>0.){
          vec3 under=alb; float ur=rough, um=metal;
          if(kind==1){ under=mix(alb,vec3(lum)*vec3(1.3,1.,0.75),0.4)*1.35+0.012; ur=0.6; }      // bare, paler wood
          else if(kind==2){ if(vMat.z>0.05){ under=max(alb*1.3,vec3(0.3)); um=0.8; ur=0.4; } // paint chipped to metal
            else { under=lum>0.3?alb*vec3(0.75,0.7,0.64):alb*1.4+0.015; ur=0.8; } }
          else if(kind==3){ under=max(alb*1.4,vec3(0.28)); um=max(metal,0.8); ur=0.35; }        // polished bright
          else if(kind==0){ under=alb*1.35+0.012; ur=0.9; }                                       // fresh stone
          else if(kind==6){ under=alb*0.85+0.03; ur=0.7; }
          else if(kind==7){ under=alb*1.5+0.005; ur=rough*0.8; }
          else if(kind==4){ under=alb*1.25+0.015; ur=0.95; }
          else { under=alb*1.25+0.01; }
          alb=mix(alb,under,wear*0.75); rough=mix(rough,ur,wear); metal=mix(metal,um,wear);
          // a dark lip where the finish broke
          alb*=1.-0.15*(1.-abs(wear*2.-1.));
        }
      }
    } else if(shape==2&&!soft&&kind!=9){
      // tight bends rub smooth
      float rub=smoothstep(12.,40.,vE.w)*(0.3+worn)*smoothstep(0.35,0.7,gm.b);
      alb=mix(alb,kind==3?max(alb*1.3,vec3(0.25)):alb*1.3+0.01,rub*0.5); rough=mix(rough,kind==3?0.3:rough*0.8,rub*0.6);
    }
    N=normalize(N+lean);
    if(lay>=0){ thru=uSurf[lay].z; thruCol=kind==5?vec3(0.55,0.75,1.):kind==6?vec3(1.,0.8,0.65):vec3(1.); }
  }
  if(id==251){ thru=1.; thruCol=vec3(1.15,1.2,0.5); }
#else
  if(id==251){ thru=1.; thruCol=vec3(1.15,1.2,0.5); }
#ifdef WORN
  // the same wear in brief for slower devices: smudged, stained and grimy at the foot
  else if((id<240||id==255||id==243)&&emis<0.01&&dist<40.){
    bool flatY=abs(Ng.y)>0.7; vec2 pm=flatY?vW.xz:vec2(vW.x*Ng.z-vW.z*Ng.x,vW.y);
    vec2 nz=textureLod(uNoise,pm*0.23,1.).rg; float A=uWorn*(id<2?0.3:1.);
    float foot=flatY?0.:(1.-smoothstep(0.,0.3+0.8*nz.r,vW.y))*step(-0.5,vW.y);
    float run=flatY?0.:smoothstep(0.55,0.8,textureLod(uNoise,pm*vec2(0.9,0.06),1.).g)*0.5;
    float g=max(max(foot,run),clamp((1.-vC.a)*1.6,0.,1.))*A;
    alb*=(1.-g*0.4)*(1.-smoothstep(0.5,0.8,nz.r)*A*0.12);
    rough=clamp(rough+(nz.g-0.5)*0.2,0.05,1.);
  }
#endif
#endif
  float wet=uEnvK.w*sky*smoothstep(0.6,0.95,Ng.y);
  if(wet>0.01){ float pud=smoothstep(0.42,0.6,textureLod(uNoise,vW.xz*0.06,0.).r); float k=wet*(0.45+0.55*pud); alb*=1.-0.5*k; rough=mix(rough,0.08,k); N=normalize(mix(N,Ng,k*pud)); }
  vec3 f0=mix(vec3(0.04),alb,metal); vec3 dif=alb*(1.-metal);
  float a=max(rough*rough,0.02), nv=clamp(dot(N,V),1e-3,1.);
  float wrap=0.;
  if(thru>0.){ gWrap=id==251?vec3(0.6):vec3(0.5,0.42,0.36)*thru*0.8; if(thruCol.b>thruCol.r) gWrap=gWrap.bgr; gNs=Ng; gThru=dif*thruCol*thru*(id==251?0.45:0.3); }
  vec3 col=vec3(0.);
  if(uSunCol.r+uSunCol.g>0.001){
    float sh=sky>0.01?sunShadow(vW,Ng)*smoothstep(0.,0.5,sky):0.;
#if POMS>0
    if(sh>0.&&lay>=0) sh*=reliefShadow(float(lay),Ng,uSunDir);
#endif
    if(sh>0.) col+=brdf(N,V,uSunDir,dif,f0,a,nv,wrap)*uSunCol*sh;
  }
#if POMS>0
  if(lay>=0&&gDepth>0.){
    if(uSpotC.x>0.) gShade=reliefShadow(float(lay),Ng,normalize(uSpotP.xyz-vW));
    else if(uNL>0&&distance(uLP[0].xyz,vW)<uLP[0].w) gShade=reliefShadow(float(lay),Ng,normalize(uLP[0].xyz-vW));
  }
#endif
  col+=spotLight(vW,Ng,N,V,dif,f0,a,nv,wrap,1.);
  gOff=Ng*0.3+vec3(0.,1e-4,0.);
  col+=lamps(vW,N,V,dif,f0,a,nv,wrap);
#ifdef SURF
  col*=mix(1.,min(cav,1.),0.6);
#endif
  // baked lamp light with a dominant direction
  float dk=deepK(vW);
  vec3 fl=fa.rgb*fa.rgb*uMisc.y*dk;
  vec3 ld=vec3(fb.r*2.-1.,0.,fb.g*2.-1.); ld.y=fb.b*8.*0.35; ld=normalize(ld+vec3(0.,0.25,0.));
  float lk=clamp(0.45+0.75*dot(N,ld),0.15,1.3);
  vec3 amb=ambient(N,sky,mix(0.25,1.,dk));
  float occ=ao;
  vec3 lkd=vec3(lk);
  if(thru>0.&&id!=251) lkd=mix(lkd,vec3(0.75+0.35*dot(Ng,ld))+gWrap*0.3*clamp(0.5-abs(dot(Ng,ld)),0.,0.5),thru*0.6)+thruCol*thru*0.08*clamp(0.3-dot(Ng,ld),0.,1.);
  col+=dif*(fl*lkd+amb+bounced(vW,N,fuv,sky)*dk)*occ;
  vec3 R=reflect(-V,N);
  vec3 env=envAt(R,rough)*uEnvK.y;
  vec3 room=fl*1.2+uAmbIn*1.5*mix(0.25,1.,dk);
  vec3 envIn=room*(0.4+0.8*clamp(R.y*0.5+0.5,0.,1.))+env*0.04*(fl+uAmbIn);
#ifndef LITE
  if(sky<0.99&&id!=251){
    // the sheen the room's own lamps draw across a surface
    vec2 hz=fb.rg*2.-1.; float dirK=clamp(length(hz)*1.6,0.,1.);
    vec3 Lb=normalize(vec3(hz.x,0.25+fb.b*8.*0.16,hz.y));
    float ab=max(a,0.16), nlb=max(dot(N,Lb),0.);
    vec3 Hb=normalize(Lb+V);
    vec3 sb=D_GGX(max(dot(N,Hb),0.),ab)*V_S(nv,nlb,ab)*F_S(f0,max(dot(V,Hb),0.))*nlb*PI;
    col+=min(sb,vec3(3.))*fl*occ*(0.4+0.8*dirK)*(1.-sky);
    // and the shape of a lit room in what it reflects
    float shape=dot(min(envAt(R,max(rough,0.12)),vec3(6.)),vec3(0.33));
    float gloss=1.-smoothstep(0.25,0.8,rough);
    envIn=mix(envIn,room*(0.35+0.9*shape/(0.6+shape*0.25))*(0.5+0.7*clamp(R.y*0.5+0.5,0.,1.)),gloss*0.8);
  }
#endif
  col+=mix(envIn,env,sky)*envBRDF(f0,rough,nv)*occ;
  col+=alb*emis*uEmis+glowAdd*uEmis;
  if(uMisc.w>0.) col+=echoGlow(vW,N,alb)*(id==251?0.15:1.);
  col+=uTint.rgb*(0.3+alb*2.);
  if(uRim.a>0.) col+=uRim.rgb*uRim.a*pow(1.-clamp(dot(Ng,V),0.,1.),2.5);
#ifdef SURF
  // light from behind catching the outline of things
  if((mode&32)==0&&id!=240&&id!=242&&uRimK.a>0.){
    float fr=pow(1.-clamp(dot(N,V),0.,1.),4.)*smoothstep(-0.3,0.6,N.y+0.2);
    col+=(uRimK.rgb+fl*0.4+amb*sky*0.5)*fr*uRimK.a*occ*(0.1+dif)*(1.-rough*0.6)*(id==251?0.3:1.);
  }
#endif
  col=atmos(col,V,dist,vW);
  if(id==242){
    // baked light carries farther through the murk than the torch does
    float far=exp(-dist*uFog.x*uVast.y);
    vec3 b=dif*baked*(0.6+0.8*clamp(dot(N,normalize(Ng+vec3(0.3,0.5,0.2))),0.,1.));
#ifdef SURF
    b*=cav;
#endif
    b+=baked*uVast.z*pow(1.-nv,4.)*(1.-rough)*0.6;
    col+=b*far*mix(0.5,1.,occ);
  }
  o=vec4(clamp(col,0.,120.),1.);
}`;

export const SKIN_FS = ENV + `
in vec3 vW; in vec3 vN; in vec2 vUV; in vec3 vL; in float vTag; in vec3 vLN; in float vK;
out vec4 o;
uniform sampler2D uTex, uTexN;
uniform vec4 uDye; uniform vec4 uShade; // x: shadow-creature amount, y dissolve, z glow, w seed
uniform vec4 uKey; uniform vec3 uKeyCol;
uniform sampler2DArray uCoat;
uniform vec4 uPelt[6]; // layers and scale | roughness and bump | second colour, ember | horn colour, wear | fur, damp, marks | relief, shoulder, hip
uniform sampler2D uGrime, uStreak;
#ifndef HIDE
#define HIDE 0
#endif

// How much light falls here, before the surface has its say.
float falling(vec3 p){
  float s=0.;
  if(uSpotC.x+uSpotC.y+uSpotC.z>0.){
    vec3 d=uSpotP.xyz-p; float dist=length(d); float cs=dot(-d/dist,uSpotD.xyz);
    if(cs>uSpotD.w&&dist<uSpotP.w){ float t=(1.-cs)/(1.-uSpotD.w); s+=uSpotC.r*smoothstep(uSpotD.w,uSpotC.w,cs)*(0.6+0.6*exp(-t*5.))/(1.6+dist*dist*0.07)*smoothstep(uSpotP.w,uSpotP.w*0.55,dist); }
  }
  for(int i=0;i<MAXL;i++){ if(i>=uNL) break;
    vec3 d=uLP[i].xyz-p; float r=uLP[i].w, d2=dot(d,d); if(d2>r*r) continue;
    float w=clamp(1.-pow(sqrt(d2)/r,4.),0.,1.); s+=max(uLC[i].r,max(uLC[i].g,uLC[i].b))*w*w/(1.+d2*0.6); }
  return s;
}

// The lie of the coat: v runs down the body, out along the arms and back along a beast's spine.
vec3 lie(vec3 p,int f){
  if(f==1) return vec3(p.y,p.x,p.z);
  if(f==2) return vec3(p.y,-p.x,p.z);
  if(f==3) return vec3(p.x,-p.z,p.y);
  return vec3(p.x,-p.y,p.z);
}
vec3 gCx, gCy; // change of coat space across a pixel
vec3 gGx, gGy, gGz; // world gradients of its axes
float gLod;
vec3 coatAt(vec2 uv,float l,vec2 a,vec2 b){ return textureGrad(uCoat,vec3(uv,l),a,b).rgb; }
// Projected from three sides. Returns the lean in world space; h is height.
vec3 coat(vec3 p,vec3 w,float l,out float h){
  vec3 lean=vec3(0.); h=0.;
#if HIDE>1
  if(w.x>0.02){ vec3 c=coatAt(p.zy,l,gCx.zy,gCy.zy); vec2 n=c.rg*2.-1.; lean+=w.x*(gGz*n.x+gGy*n.y); h+=w.x*c.b; }
  if(w.y>0.02){ vec3 c=coatAt(p.xz,l,gCx.xz,gCy.xz); vec2 n=c.rg*2.-1.; lean+=w.y*(gGx*n.x+gGz*n.y); h+=w.y*c.b; }
  if(w.z>0.02){ vec3 c=coatAt(p.xy,l,gCx.xy,gCy.xy); vec2 n=c.rg*2.-1.; lean+=w.z*(gGx*n.x+gGy*n.y); h+=w.z*c.b; }
#else
  vec3 c=w.x>0.5?coatAt(p.zy,l,gCx.zy,gCy.zy):w.y>0.5?coatAt(p.xz,l,gCx.xz,gCy.xz):coatAt(p.xy,l,gCx.xy,gCy.xy);
  vec2 n=c.rg*2.-1.; h=c.b;
  lean=w.x>0.5?gGz*n.x+gGy*n.y:w.y>0.5?gGx*n.x+gGz*n.y:gGx*n.x+gGy*n.y;
#endif
  return lean;
}
float coatH(vec3 p,vec3 w,float l,float lod){ return textureLod(uCoat,vec3(w.x>0.5?p.zy:w.y>0.5?p.xz:p.xy,l),lod).b; }
void main(){
  vec3 dW1=dFdx(vW), dW2=dFdy(vW), dL1=dFdx(vL), dL2=dFdy(vL);
  vec3 Ng=normalize(vN); if(!gl_FrontFacing) Ng=-Ng;
  vec3 toE=uEye-vW; float dist=length(toE); vec3 V=toE/dist;
  float nvg=clamp(dot(Ng,V),0.,1.);
  if(uTint.a<0.999&&ign(gl_FragCoord.xy)>uTint.a) discard;
  vec2 fuv=fieldUV(vW); vec4 fa=texture(uFieldA,fuv); vec4 fb=texture(uFieldB,fuv);
  vec3 fl=fa.rgb*fa.rgb*uMisc.y; float sky=fa.a;
  if(uShade.x>1.5){
    // sculpted creatures: vUV carries occlusion and the kind of surface (hide, bone, glow); vTag where the second coat grows
    float ao=vUV.x, kind=vUV.y, smoke=uDye.a, erode=uShade.y;
    bool stone=uShade.x>2.5&&uShade.x<3.5;
    vec4 L0=uPelt[0], L1=uPelt[1], L2=uPelt[2], L3=uPelt[3], L4=uPelt[4], L5=uPelt[5];
    vec2 q=vL.xy*1.3+vec2(vL.z*0.9,vL.z*0.4)+uShade.w;
    float n1=texture(uNoise,q*0.7).r, n2=texture(uNoise,q*2.3).g, n3=texture(uNoise,q*0.8+vec2(0.,-uTime*0.2)).r;
    float n=n1*0.6+n2*0.4;
    float edge=nvg+(n3-0.5)*0.8*smoke;
    if(smoke>0.05&&edge<0.1*smoke) discard;
    float cut=n*0.8+0.1*(textureLod(uNoise,q*0.31,1.).r-0.5)*2.;
    if(erode>0.001&&cut<erode*0.95) discard;
    float bone=smoothstep(0.3,0.45,kind)*(1.-smoothstep(0.6,0.75,kind)), glow=smoothstep(0.6,0.8,kind);

    // ---- the coat
    int f=0;
    if(L5.w>0.) f=3;
    else if(abs(vL.x)>L5.y&&abs(vL.y-L5.z)<0.3) f=vL.x>0.?1:2;
    vec3 cp=lie(vL,f)*L0.w+uShade.w, cn=lie(normalize(vLN),f);
    gCx=lie(dL1,f)*L0.w; gCy=lie(dL2,f)*L0.w;
    vec3 p2=cross(dW2,Ng), p1=cross(Ng,dW1);
    vec3 lx=lie(dL1,f), ly=lie(dL2,f);
    vec3 gx=p2*lx.x+p1*ly.x, gy=p2*lx.y+p1*ly.y, gz=p2*lx.z+p1*ly.z;
    float det=dot(dW1,p2), sg=det<0.?-1.:1.;
    float im=inversesqrt(max(max(dot(gx,gx),dot(gy,gy)),max(dot(gz,gz),1e-30)));
    gGx=gx*im*sg; gGy=gy*im*sg; gGz=gz*im*sg;
    vec3 w=abs(cn); w*=w; w*=w; w=max(w-0.02,0.); w/=max(w.x+w.y+w.z,1e-4);
    vec3 dom=w.x>w.y&&w.x>w.z?vec3(1.,0.,0.):w.y>w.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
#if HIDE<2
    w=dom;
#endif
    float over=clamp(vTag,0.,1.);
    float lay=bone>0.5?L0.z:(over+(n1-0.5)*0.5>0.5?L0.y:L0.x);
    float px=sqrt(length(gCx)*length(gCy)); gLod=max(log2(max(px*512.,1e-3)),0.);
    float cav=1., shadeR=1.;
#if HIDE>0
    // relief: follow the eye down into the coat
    float depth=L5.x*(1.-bone*0.7)*L0.w; // in tiles
    float perM=abs(det)>1e-16?length(vec3(length(gx),length(gy),length(gz)))*0.707/abs(det)*L0.w:0.;
    float fade=(1.-smoothstep(6.,14.,dist))*smoothstep(1.,3.,depth/max(px,1e-5));
    if(perM>1e-4&&fade>0.02){
      vec3 ux=gx*sg/abs(det)*L0.w, uy=gy*sg/abs(det)*L0.w, uz=gz*sg/abs(det)*L0.w;
      float c=dot(Ng,V); vec3 T=-V+Ng*c;
      vec3 duv=vec3(dot(ux,T),dot(uy,T),dot(uz,T));
      float D=depth*fade, cc=max(c,0.25);
      float span=D/cc;
      const int STEPS=HIDE>1?10:6;
      float t=0., prev=(1.-coatH(cp,dom,lay,gLod))*D, dt=span/float(STEPS);
      if(prev>1e-5) for(int i=1;i<=STEPS;i++){
        float tn=dt*float(i); float gap=(1.-coatH(cp+duv*tn,dom,lay,gLod))*D-cc*tn;
        if(gap<=0.){ t=mix(t,tn,prev/max(prev-gap,1e-6)); break; }
        t=tn; prev=gap;
      }
      cp+=duv*t;
#if HIDE>1
      // and the shadow it throws on itself
      vec3 Ld=uSpotC.x>0.?normalize(uSpotP.xyz-vW):uSunCol.g>0.3?uSunDir:uNL>0?normalize(uLP[0].xyz-vW):vec3(0.,1.,0.);
      float lc=dot(Ng,Ld);
      if(lc>0.05){
        float z0=(1.-coatH(cp,dom,lay,gLod))*D; vec3 Tl=Ld-Ng*lc; vec3 lv=vec3(dot(ux,Tl),dot(uy,Tl),dot(uz,Tl));
        float len=min(z0/max(lc,0.2),D*5.), occ=0.;
        for(int i=1;i<=4;i++){ float k=float(i)/4., s=len*k*k; float z=z0-lc*s; float d2=(1.-coatH(cp+lv*s,dom,lay,gLod+1.))*D; occ=max(occ,(z-d2-D*0.05)/D*(1.-k*0.6)*4.); }
        shadeR=1.-clamp(occ,0.,1.)*0.6*fade;
      }
#endif
    }
#endif
    float h1, h2=0.; vec3 lean;
    float mixK=0.;
    if(bone>0.98){ lean=coat(cp*1.3,w,L0.z,h1); }
    else {
      lean=coat(cp,w,L0.x,h1);
      if(over>0.01){
        vec3 l2=coat(cp*0.9+0.37,w,L0.y,h2);
        mixK=smoothstep(0.3,0.7,over+(n1-0.5)*0.6+(h2-h1)*0.3)*smoothstep(0.,0.2,over);
        mixK=max(mixK,smoothstep(0.85,1.,over));
        lean=mix(lean,l2,mixK); h1=mix(h1,h2,mixK);
      }
      if(bone>0.01){ float h3; vec3 l3=coat(cp*1.3,w,L0.z,h3); lean=mix(lean,l3,bone); h1=mix(h1,h3,bone); }
    }
    float fur=mix(L4.x,L4.y,mixK)*(1.-bone);
    float rough=mix(mix(L1.x,L1.y,mixK),L1.z,bone);
    vec3 alb=mix(uDye.rgb,L2.rgb,mixK);
    // hollows are darker and deeper in colour
    bool tame=L4.w>0.5&&L4.w<1.5;
    float tone=tame?mix(0.8,1.15,h1):mix(0.45,1.4,h1)*(0.75+0.5*n);
    alb*=tone;
    if(!stone&&!tame) alb=mix(alb*vec3(1.15,0.85,0.8),alb,smoothstep(0.2,0.7,h1));
    vec3 hornC=L3.rgb*mix(0.55,1.3,h1);
    if(L4.w>1.5){ // horn darkens toward its root and pales at the tip
      float tip=clamp(vK*0.8+0.35,0.,1.); hornC*=mix(vec3(0.45,0.4,0.36),vec3(1.25,1.2,1.1),tip);
    }
    if(tame){ // tabby, pale beneath
      float along=vL.y<L5.w*0.7?vL.y*1.3:vL.z;
      float st=smoothstep(0.3,0.9,sin(along*110.+n1*5.+abs(vL.x)*30.)*0.5+0.5); alb*=mix(vec3(1.1),vec3(0.6,0.52,0.48),st*0.75);
      alb=mix(alb,vec3(0.32,0.27,0.21),smoothstep(0.,-0.7,vLN.y)*0.6);
    }
    float iron=0.;
    if(L4.w>2.5&&vL.y<-L5.w-0.05){ // below the neck: hooves, and iron at the wrists and waist
      if(vL.y<0.3) hornC=vec3(0.035,0.03,0.027)*mix(0.6,1.4,h1);
      else { hornC=vec3(0.09,0.075,0.065)*mix(0.6,1.4,h1); iron=bone; }
    }
    alb=mix(alb,hornC,bone);
    rough=clamp(rough+(0.5-h1)*0.25+(n2-0.5)*0.15,0.15,1.);
    vec3 N=normalize(Ng+lean*L1.w);
    cav=mix(tame?0.85:0.55,1.,smoothstep(0.05,0.6,h1));

    // ---- weathering, damp and wear
    vec2 pm=dom.x>0.5?cp.zy:dom.y>0.5?cp.xz:cp.xy;
    float ridge=smoothstep(0.1,0.8,vK), crease=clamp((1.-ao)*1.4,0.,1.)+smoothstep(-0.5,-1.,vK)*0.3;
    float low=1.-smoothstep(0.,0.25+0.3*n1,vL.y/(L5.w>0.?L5.w*1.6:1.8));
#if HIDE>0
    vec3 gm=textureLod(uGrime,pm*0.7,max(gLod-0.5,0.)).rgb, st=textureLod(uStreak,pm*0.45,max(gLod-1.,0.)).rgb;
#else
    vec3 gm=vec3(n1,0.,n2), st=vec3(n2,n1,n);
#endif
    float age=L3.w;
    // grime in the creases and about the feet
    float g1=clamp(crease*0.6+low*0.8,0.,1.)*(0.5+st.g)*min(age*1.5,1.);
    if(stone) g1=max(g1,smoothstep(0.55,0.9,st.r)*0.6*age);
    alb=mix(alb,alb*0.55+vec3(0.012,0.01,0.008),g1*0.7); rough=mix(rough,0.9,g1*0.5);
    // raised edges rubbed pale, or chipped to fresh stone
    float wear=smoothstep(0.45,0.75,ridge*0.75+gm.b*0.45+(h1-0.5)*0.3)*age;
    alb=mix(alb,alb*(stone?1.7:1.45)+0.006,wear*0.8); rough=mix(rough,stone?0.9:rough*0.75,wear*0.7);
    if(stone){ float dust=smoothstep(0.5,0.95,Ng.y)*(0.4+0.6*st.g); alb=mix(alb,vec3(dot(alb,vec3(0.33)))*1.3+0.01,dust*0.5); }
    else alb=mix(alb,alb*1.8+0.01,gm.g*0.5*age*(1.-fur)); // old scars
    float wet=L4.z*smoothstep(0.35,0.65,gm.r+crease*0.3)*(1.-fur)*(1.-bone*0.5);
    wet=max(wet,uEnvK.w*sky*0.6);
    rough=mix(rough,0.22,wet); alb*=1.-0.3*wet;

    float a=max(rough*rough,0.04), nv=clamp(dot(N,V),1e-3,1.); vec3 f0=mix(vec3(mix(0.04,0.025,fur)),alb*2.5,iron*0.8); alb*=1.-iron*0.6;
    if(!stone){ gWrap=mix(vec3(0.4,0.18,0.13),vec3(0.2),max(bone,fur*0.6)); gNs=normalize(mix(N,Ng,0.6)); gThru=(alb*1.5+uRim.rgb*0.015)*vec3(1.,0.45,0.35)*0.6*(1.-bone); }
    vec3 col=vec3(0.);
    float occ=mix(0.25,1.,ao)*cav;
    if(uSunCol.r+uSunCol.g>0.001&&sky>0.01) col+=brdf(N,V,uSunDir,alb,f0,a,nv,0.1)*uSunCol*sunShadow(vW,Ng)*(uSpotC.x>0.?1.:shadeR)*mix(1.,cav,0.6);
    // a torch held close is held back as a whole, so that the form and grain beneath it survive
    gShade=shadeR;
    vec3 dl=spotLight(vW,Ng,N,V,alb,f0,a,nv,0.15,1.)+lamps(vW,N,V,alb,f0,a,nv,0.2);
    float held=1./(1.+falling(vW)*0.3);
    dl*=held; dl/=1.+max(dl.r,max(dl.g,dl.b))*1.;
    col+=dl*mix(0.35,1.,ao)*mix(1.,cav,0.7);
    vec3 amb=ambient(N,sky,1.);
    vec3 ld=normalize(vec3(fb.r*2.-1.,(fb.b*8.-1.)*0.35+0.3,fb.g*2.-1.));
    float lk=clamp(0.5+0.7*dot(N,ld),0.2,1.3);
    col+=alb*(min(fl,vec3(1.5))*lk+amb+uFill*(0.45+0.6*clamp(N.y*0.5+0.5,0.,1.))+min(bounced(vW,N,fuv,sky),vec3(1.)))*occ;
    vec3 R=reflect(-V,N);
    vec3 envIn=(min(fl,vec3(1.))+uAmbIn+uFill*0.5)*(0.4+0.9*clamp(R.y*0.5+0.5,0.,1.));
#if HIDE>0
    envIn*=0.6+0.8*clamp(dot(min(envAt(R,max(rough,0.2)),vec3(6.)),vec3(0.33))*0.4,0.,1.5);
#endif
    col+=mix(envIn,envAt(R,rough)*uEnvK.y,sky)*envBRDF(f0,rough,nv)*occ;
    float fr=pow(1.-nvg,3.5), frn=pow(1.-nv,3.);
    float kk=max(dot(N,uKey.xyz),0.);
    col+=uKeyCol*uKey.w*kk*(alb*1.1+fr*0.035)*occ;
#if HIDE>0
    // the sheen of the key light across hide and horn
    vec3 Hk=normalize(uKey.xyz+V); col+=uKeyCol*uKey.w*min(D_GGX(max(dot(N,Hk),0.),max(a,0.12))*V_S(nv,kk,max(a,0.12))*F_S(f0,max(dot(V,Hk),0.))*kk*PI,3.)*occ;
    col+=uKeyCol*uKey.w*gThru*0.3*pow(clamp(dot(V,-uKey.xyz)*0.5+0.5,0.,1.),3.)*(0.3+fr*2.);
#endif
    // fur catches light along its edge
    col+=fur*frn*((alb*2.+0.004)*(uFill+amb+uKeyCol*uKey.w*0.4)+min(dl,vec3(0.1))*0.8)*occ*(0.4+h1);
    col+=(uRimK.rgb*2.+min(fl,vec3(1.5))*0.5+amb*sky*0.6)*fr*smoothstep(-0.6,0.3,Ng.y)*uRimK.a*occ*(0.3+alb);
    col+=uRim.rgb*uRim.a*mix(fr,frn,0.25)*(0.22+0.4*n3)*mix(0.5,1.,occ)*(1.-0.4*fur);
    // embers in the fissures
    float fis=(1.-smoothstep(0.08,0.3,h1))*smoothstep(0.42,0.62,n1)*(1.-bone);
    float vein=smoothstep(0.025,0.,abs(n1-0.5))*smoothstep(0.4,0.6,n2)*(1.-bone);
    float ember=mix(vein*0.5,fis*1.1,L2.a);
    col+=uRim.rgb*ember*uShade.z*0.6*(1.-smoothstep(0.5,0.9,ao)*0.5)*(0.7+0.6*n3);
    col+=uRim.rgb*(1.-ao)*uShade.z*0.05*cav;
    col=mix(col,(uRim.rgb*2.5+0.3)*(0.6+0.6*n3+uShade.z*0.6),glow);
    col+=uRim.rgb*smoothstep(erode*0.95+0.08,erode*0.95,cut)*step(0.01,erode)*3.;
    if(uTint.r>0.) col+=min(col,vec3(0.3))*uTint.rgb*10.+uTint.rgb*(0.02+alb*0.8+pow(1.-nvg,2.5)*1.8)*(0.6+0.8*h1);
    o=vec4(clamp(atmos(col,V,dist,vW),0.,60.),1.); return;
  }
  if(uShade.x>0.5){
    // creatures of smoke and ash
    vec2 q=vL.xy*0.9+vec2(vL.z*0.7,0.)+uShade.w;
    float n1=texture(uNoise,q+vec2(0.,-uTime*0.25)).r, n2=texture(uNoise,q*2.1+vec2(uTime*0.08,-uTime*0.45)).g;
    float n=n1*0.65+n2*0.35;
    float edge=nvg+(n-0.5)*0.7;
    float erode=uShade.y;
    if(edge<0.12+erode*1.1) discard;
    if(erode>0.001&&n<erode*0.8+0.15) discard;
    float rim=pow(1.-nvg,4.);
    vec3 col=vec3(0.003,0.003,0.004);
    vec3 lit=spotLight(vW,Ng,Ng,V,vec3(0.05),vec3(0.02),0.6,max(nvg,0.01),0.3,1.)+lamps(vW,Ng,V,vec3(0.05),vec3(0.02),0.6,max(nvg,0.01),0.3);
    col+=min(lit,vec3(0.08))*(0.3+n)+(fl+uAmbSky*sky+uSunCol*sky*0.3)*0.03*(0.5+n);
    col+=uRim.rgb*(rim*0.45+smoothstep(0.24,0.12,edge)*0.1)*uRim.a*(0.4+n);
    float vein=smoothstep(0.02,0.,abs(n1-0.5))*smoothstep(0.45,0.65,n2);
    col+=uRim.rgb*vein*uShade.z*0.6;
    col+=uRim.rgb*smoothstep(erode*0.8+0.22,erode*0.8+0.15,n)*step(0.01,erode)*3.;
    col+=uTint.rgb*(0.4+n);
    o=vec4(atmos(col,V,dist,vW),1.); return;
  }
  vec4 tx=texture(uTex,vUV); if(tx.a<0.42) discard;
  vec3 alb=tx.rgb; vec3 N=Ng; float rough=0.7;
#ifndef LITE
  vec3 dt=texture(uTexN,vUV).rgb; rough=clamp(dt.b,0.3,0.95);
  vec3 dp1=dFdx(vW), dp2=dFdy(vW); vec2 d1=dFdx(vUV), d2=dFdy(vUV);
  vec3 p2=cross(dp2,Ng), p1=cross(Ng,dp1); vec3 T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y;
  float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); vec2 n=(dt.rg*2.-1.)*0.8;
  N=normalize(Ng+(T*n.x-B*n.y)*im);
#endif
  float l=dot(alb,vec3(0.3,0.59,0.11));
  alb=mix(alb,(l*0.8+0.04)*uDye.rgb,uDye.a*(1.-clamp(vTag,0.,1.)));
  // skin: on the head and hands, wherever the colour is that of flesh
  vec3 tc=tx.rgb+1e-3; float gr=tc.g/tc.r;
  float flesh=smoothstep(0.0,0.03,tc.r-tc.b)*step(tc.b,tc.g*1.05)*step(tc.g,tc.r)*smoothstep(0.18,0.3,gr)*smoothstep(0.85,0.7,gr);
  float skin=clamp(vTag,0.,1.)*mix(0.35,1.,flesh);
  float nv=clamp(dot(N,V),1e-3,1.), a=rough*rough; vec3 f0=vec3(0.035);
  // red travels furthest under the skin; cloth only softens the terminator a little
  gWrap=mix(vec3(0.18),vec3(0.55,0.26,0.16),skin); gNs=normalize(mix(N,Ng,0.3+0.5*skin));
  gThru=alb*mix(vec3(0.12),vec3(0.9,0.28,0.14),skin);
  vec3 col=vec3(0.);
  if(uSunCol.r+uSunCol.g>0.001&&sky>0.01){
    float sh=sunShadow(vW,Ng)*smoothstep(0.,0.5,sky);
    col+=brdf(N,V,uSunDir,alb,f0,a,nv,0.)*uSunCol*sh;
  }
  vec3 dl=spotLight(vW,Ng,N,V,alb,f0,a,nv,0.2,uShade.w)+lamps(vW,N,V,alb,f0,a,nv,0.25);
  col+=dl/(1.+dl*0.6);
  vec3 ld=normalize(vec3(fb.r*2.-1.,(fb.b*8.-1.)*0.35+0.3,fb.g*2.-1.));
  float occ=0.55+0.45*smoothstep(0.,0.9,vL.y);
  vec3 amb=ambient(N,sky,1.);
  vec3 lk=clamp(0.5+0.7*(vec3(dot(gNs,ld))+gWrap*0.5)/(1.+gWrap*0.5),0.2,1.3);
  col+=alb*(fl*lk+amb+bounced(vW,N,fuv,sky))*occ;
  col+=alb*uFill*(0.45+0.55*nv)*occ;
  vec3 R=reflect(-V,N);
  col+=mix(fl+uAmbIn,envAt(R,rough)*uEnvK.y,sky)*envBRDF(f0,rough,nv)*occ;
  float fr=pow(1.-nv,3.);
  float k=max(dot(N,uKey.xyz),0.);
  col+=uKeyCol*uKey.w*k*(alb*(0.5+1.6*fr)+fr*0.06);
#ifndef LITE
  col+=uKeyCol*uKey.w*gThru*0.25*pow(clamp(dot(V,-uKey.xyz)*0.5+0.5,0.,1.),3.)*(0.3+fr*2.);
#endif
  // a rim drawn from the light around the figure, so that it stands off the background
  float rimF=pow(1.-nvg,3.5)*smoothstep(-0.6,0.3,Ng.y);
  col+=(uRimK.rgb*2.+min(fl,vec3(1.5))*0.6+amb*sky*0.8)*rimF*uRimK.a*occ*(0.35+alb);
  if(uRim.a>0.) col+=uRim.rgb*uRim.a*pow(1.-nvg,3.)*(0.45+alb*1.5);
  col+=uTint.rgb*(0.4+alb*2.);
  o=vec4(clamp(atmos(col,V,dist,vW),0.,120.),1.);
}`;

export const QUAD_VS = `out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

export const SKY_FS = `
in vec2 vUV; out vec4 o;
uniform mat4 uInvVP; uniform vec3 uEye, uFogCol, uSunDir, uSunCol; uniform vec4 uEnvK; uniform sampler2D uEnv, uNoise;
uniform vec4 uSkyK; // stars, overcast mix, time, horizon haze
uniform vec4 uDeep; uniform vec3 uDeepCol;
void main(){
  vec4 w=uInvVP*vec4(vUV*2.-1.,1.,1.); vec3 d=normalize(w.xyz/w.w-uEye);
  vec3 col=uFogCol;
  if(uDeep.w>0.){ float n=textureLod(uNoise,vec2(atan(d.x,d.z)*0.6366,d.y*0.8+uSkyK.z*0.004),0.).r; col+=uDeepCol*uDeep.w*exp(-abs(d.y-0.03)*4.5)*(0.55+0.9*n); }
  if(uEnvK.z>0.5){
    float c=cos(uEnvK.x), s=sin(uEnvK.x); vec2 r=vec2(c*d.x-s*d.z, s*d.x+c*d.z);
    float u=atan(r.x,-r.y)/6.2831853+0.5; float v=acos(clamp(d.y,-1.,1.))/3.14159265;
    vec3 e=textureLod(uEnv,vec2(u,min(v,0.5)/0.5625),0.).rgb; e=e*e*8.*uEnvK.y;
    col=mix(e,uFogCol,uSkyK.y);
    col=mix(col,uFogCol,(1.-smoothstep(-0.02,0.12,d.y))*uSkyK.w);
    if(uSkyK.x>0.&&d.y>0.){ vec2 g=vec2(u*900.,v*450.); vec2 id=floor(g); float h=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
      vec2 f=fract(g)-0.5; col+=vec3(0.8,0.9,1.)*step(0.996,h)*smoothstep(0.5,0.,length(f))*uSkyK.x*(0.6+0.4*sin(uSkyK.z*2.+h*900.))*smoothstep(0.05,0.3,d.y); }
  }
  o=vec4(col,1.);
}`;

// Instanced sprites: glows, smoke, sparks, decals, telegraphs.
export const FX_VS = `
layout(location=0) in vec4 iPos; layout(location=1) in vec4 iCol; layout(location=2) in vec4 iAx; layout(location=3) in vec4 iEx;
uniform mat4 uVP; uniform vec3 uRight, uUp;
out vec2 vQ; out vec4 vC; flat out vec3 vS; out float vZ;
void main(){
  vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
  vQ=q; vC=iCol; vS=vec3(iAx.w,iEx.y,iEx.w);
  int mode=int(iEx.z+0.5); vec3 w; vec2 qq=mode==2?q*iAx.xy:q;
  float c=cos(iEx.x), s=sin(iEx.x); vec2 r=vec2(qq.x*c-qq.y*s,qq.x*s+qq.y*c);
  if(mode==0) w=iPos.xyz+(uRight*r.x+uUp*r.y)*iPos.w;
  else if(mode==1){ vec3 ax=iAx.xyz; vec3 side=normalize(cross(ax,cross(uRight,uUp))+1e-5); w=iPos.xyz+ax*q.y+side*q.x*iPos.w; }
  else if(mode==3) w=iPos.xyz+iAx.xyz*q.x+vec3(0.,q.y*iPos.w,0.);
  else w=iPos.xyz+vec3(r.x,0.,r.y);
  gl_Position=uVP*vec4(w,1.); vZ=gl_Position.w;
}`;
export const FX_FS = `
in vec2 vQ; in vec4 vC; flat in vec3 vS; in float vZ; out vec4 o;
uniform float uTime; uniform sampler2D uNoise;
float ell(vec2 p,vec2 c,vec2 r,float a){ p-=c; float s=sin(a),k=cos(a); p=vec2(k*p.x+s*p.y,k*p.y-s*p.x); return (length(p/r)-1.)*min(r.x,r.y); }
float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){ vec2 q=p-a,d=b-a; float t=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*t)-mix(r0,r1,t); }
float un(float a,float b){ float h=clamp(.5+.5*(b-a)/.08,0.,1.); return mix(b,a,h)-.08*h*(1.-h); }
// hand shadows: 0 frog, 1 rabbit, 2 dragon
float shadowPuppet(vec2 p,int k){
  float w=sin(uTime*5.)*.06, d;
  if(k==0){ d=ell(p,vec2(0.,-.15),vec2(.55,.38),0.); d=un(d,ell(p,vec2(-.28,.22),vec2(.17,.17),0.)); d=un(d,ell(p,vec2(.28,.22),vec2(.17,.17),0.));
    vec2 m=vec2(abs(p.x),p.y); d=un(d,seg(m,vec2(.4,-.3),vec2(.8,-.45+w),.12,.07)); d=un(d,seg(m,vec2(.8,-.45+w),vec2(.55,-.75),.07,.05)); d=un(d,seg(m,vec2(.25,-.4),vec2(.3,-.75),.07,.05));
    d=max(d,-ell(m,vec2(.28,.24),vec2(.06,.06),0.)); d=max(d,-seg(m,vec2(0.,-.12-w*.5),vec2(.3,-.04),.025,.02)); }
  else if(k==1){ d=ell(p,vec2(-.15,-.35),vec2(.45,.36),0.); d=un(d,ell(p,vec2(.25,.1),vec2(.28,.24),0.)); d=un(d,ell(p,vec2(.48,.04),vec2(.14,.1),0.));
    d=un(d,ell(p,vec2(.12,.55),vec2(.09,.36),-.15+w)); d=un(d,ell(p,vec2(.3,.55),vec2(.08,.33),.2-w)); d=un(d,ell(p,vec2(-.62,-.3),vec2(.13,.13),0.)); d=un(d,ell(p,vec2(.05,-.7),vec2(.3,.08),0.));
    d=max(d,-ell(p,vec2(.33,.15),vec2(.045,.045),0.)); }
  else { float f=sin(uTime*4.)*.2; d=seg(p,vec2(-.9,-.5),vec2(-.3,-.2),.02,.16); d=un(d,ell(p,vec2(-.05,-.15),vec2(.38,.22),.2)); d=un(d,seg(p,vec2(.2,-.05),vec2(.45,.35),.14,.1));
    d=un(d,seg(p,vec2(.45,.4),vec2(.9,.38+w),.13,.05)); d=un(d,seg(p,vec2(.48,.3),vec2(.82,.18-w),.07,.03)); d=un(d,seg(p,vec2(.42,.48),vec2(.25,.72),.05,.01));
    d=un(d,seg(p,vec2(-.05,0.),vec2(-.35,.7+f),.14,.03)); d=un(d,seg(p,vec2(-.15,.05),vec2(-.7,.45+f),.13,.03)); d=un(d,seg(p,vec2(-.2,0.),vec2(-.8,.15+f*.6),.1,.03));
    d=un(d,seg(p,vec2(.1,-.3),vec2(.2,-.65),.08,.04)); d=un(d,seg(p,vec2(-.25,-.3),vec2(-.3,-.65),.08,.04)); d=max(d,-ell(p,vec2(.55,.43),vec2(.035,.035),0.)); }
  return d; }
void main(){
  int s=int(vS.x+0.5); float r=length(vQ); float a=0.; vec3 c=vC.rgb;
  if(s==0){ a=exp(-r*r*5.)*(1.-smoothstep(0.7,1.,r)); }                       // glow
  else if(s==1){ float n=texture(uNoise,vQ*0.35+vS.y*7.13+vec2(0.,uTime*0.05)).r; a=smoothstep(1.,0.1,r+(n-0.5)*0.9)*smoothstep(1.,0.75,r); } // smoke
  else if(s==2){ a=exp(-vQ.x*vQ.x*6.)*(1.-abs(vQ.y)*abs(vQ.y)); }             // streak
  else if(s==3){ float w=max(vS.y,0.02); a=smoothstep(w,0.,abs(r-(1.-w))); }  // ring
  else if(s==4){ // telegraph disc filling up
    float k=min(vS.y,1.)*0.95, edge=smoothstep(0.035,0.012,abs(r-0.95)), inside=step(r,0.96);
    float hatch=0.8+0.2*smoothstep(0.3,0.7,abs(fract((vQ.x+vQ.y)*7.)-0.5)*2.);
    float fill=(0.08+0.3*pow(clamp(r/0.95,0.,1.),5.))*inside+(0.2+0.25*pow(clamp(r/max(k,0.05),0.,1.),4.))*step(r,k);
    a=(edge*1.1+fill*hatch+smoothstep(0.03,0.,abs(r-k))*0.5*step(0.03,k))*step(r,1.); }
  else if(s==5){ // telegraph lane: bright rails, a front that runs out along it
    float t=vQ.y*0.5+0.5, x=abs(vQ.x), k=min(vS.y,1.);
    float e=smoothstep(0.09,0.03,abs(x-0.91)), ends=smoothstep(0.,0.04,t)*smoothstep(1.,0.93,t);
    float ch=smoothstep(0.35,0.15,abs(fract(t*9.+x*0.7-uTime*1.2)-0.5)*2.);
    float fill=0.07+0.22*pow(x,5.)+(0.16+0.1*ch+0.3*pow(clamp(t/max(k,0.05),0.,1.),6.))*step(t,k);
    a=(e*1.1+fill*step(x,0.95)+smoothstep(0.012,0.,abs(t-k))*0.6*step(x,0.95)*step(0.03,k))*ends; }
  else if(s==6){ a=smoothstep(1.,0.,r); a*=a; }                               // soft blob
  else if(s==7){ // flame
    vec2 q=vQ; float n=texture(uNoise,vec2(q.x*0.3+vS.y,q.y*0.3-uTime*1.4)).g;
    float w=(1.-(q.y*0.5+0.5))*0.8+0.1; a=smoothstep(w,0.,abs(q.x)+(n-0.5)*0.5)*smoothstep(-1.,-0.6,q.y)*smoothstep(1.,0.2,q.y);
    c=mix(c,vec3(1.,0.9,0.7)*max(c.r,1.),a*a*0.6); }
  else if(s==8){ a=step(abs(vQ.x),1.)*step(abs(vQ.y),0.7)*(0.7+0.3*step(0.4,fract(vQ.y*5.))); } // paper fleck
  else if(s==9){ a=smoothstep(1.,0.6,abs(vQ.x)+abs(vQ.y)); }                  // diamond
  else if(s==10){ // arc slash
    float ang=atan(vQ.y,vQ.x); float band=smoothstep(0.16*(1.-abs(ang)*0.5),0.,abs(r-0.8)); a=band*smoothstep(1.6,0.2,abs(ang))*smoothstep(-1.6,-1.6+3.2*vS.y,ang); }
  else if(s==12){ a=smoothstep(1.,0.55,abs(vQ.x)); }                          // cord
  else if(s==13){ // sight cone, apex at the centre, opening toward +y
    float ang=abs(atan(vQ.x,vQ.y)); float in1=smoothstep(vS.y,vS.y-0.12,ang); a=in1*(1.-smoothstep(0.5,1.,r))*(0.35+0.65*(1.-r))+smoothstep(0.05,0.,abs(ang-vS.y))*step(r,0.95)*0.5; }
  else if(s==14){ a=smoothstep(0.04,-0.02,shadowPuppet(vQ,int(vS.y+0.5))); }   // hand shadow
  else if(s==15){ // rolling wave
    float w=vS.y; float n=texture(uNoise,vQ*1.5+uTime*0.2).r; a=smoothstep(w,0.,abs(r-(1.-w)))*(0.6+0.8*n)+smoothstep(w*5.,0.,(1.-w)-r)*step(r,1.-w)*0.3; }
  else if(s==16){ // soft pool of light with a faint broken rim
    float ang=atan(vQ.y,vQ.x); float dash=smoothstep(0.2,0.5,sin(ang*12.+uTime*0.8)*0.5+0.5);
    a=smoothstep(0.05,0.,abs(r-0.93))*(0.35+0.65*dash)+pow(clamp(r,0.,1.),3.)*step(r,0.93)*0.25*vS.y; }
  else if(s==17){ // chevrons running along +y
    float t=fract(vQ.y*3.-abs(vQ.x)*0.8-uTime*1.5); a=smoothstep(0.25,0.1,abs(t-0.5))*(1.-abs(vQ.x))*smoothstep(1.,0.6,abs(vQ.y)); }
  else if(s==18){ // cracks
    float ang=atan(vQ.y,vQ.x); float n=texture(uNoise,vQ*0.6+vS.y).r; float c1=abs(fract(ang*1.3+n*1.5)-0.5);
    a=smoothstep(0.06,0.,c1*r)*smoothstep(1.,0.5,r)+smoothstep(0.5,0.,r)*0.5; }
  else if(s==19){ // shaft of light
    float t=vQ.y*0.5+0.5; float n=texture(uNoise,vec2(vQ.x*0.8+vS.y,uTime*0.02)).r; a=smoothstep(1.,0.2,abs(vQ.x)/(0.5+0.5*(1.-t)))*smoothstep(0.,0.5,t)*smoothstep(1.,0.85,t)*(0.5+n); }
  else if(s==20){ // daylight cast through a window
    vec2 q=vQ; float e=smoothstep(1.,0.7,abs(q.x))*smoothstep(1.,0.6,abs(q.y));
    float bars=smoothstep(0.02,0.1,abs(q.x))*smoothstep(0.02,0.1,abs(q.y));
    a=e*(0.45+0.55*bars)*(0.75-0.35*q.y); }
  else if(s==21){ // a slanting shaft of light, bright at +y
    float t=vQ.y*0.5+0.5; float n=texture(uNoise,vec2(vQ.x*0.5+vS.y,t*0.3-uTime*0.03)).r;
    a=smoothstep(1.,0.3,abs(vQ.x))*smoothstep(0.,0.7,t)*smoothstep(1.,0.9,t)*(0.6+0.8*n); }
  else if(s==23){ // a column of light rising from -y and thinning away
    float t=vQ.y*0.5+0.5; float x=vQ.x/(0.75+0.25*t);
    float n=texture(uNoise,vec2(vQ.x*0.9+vS.y,t*0.25-uTime*0.04)).r, n2=texture(uNoise,vec2(vQ.x*2.1+vS.y*3.,t*0.6-uTime*0.09)).g;
    a=exp(-x*x*4.5)*smoothstep(1.,0.8,abs(vQ.x))*smoothstep(0.,0.04,t)*pow(1.-t,1.6)*(0.35+0.9*n+0.4*n2); }
  else if(s==24){ // a pane of glass in the rain; vS.y cracks it
    vec2 q=vQ; float edge=max(abs(q.x),abs(q.y)), sl=q.x*0.8+q.y*0.6;
    float sheen=smoothstep(0.4,0.,abs(sl-0.4))*0.14+smoothstep(0.07,0.,abs(sl+0.05))*0.08;
    float rain=smoothstep(0.66,0.85,texture(uNoise,vec2(q.x*3.,q.y*0.2+uTime*0.1)).g)*0.08;
    a=0.07+sheen+rain+smoothstep(0.8,1.,edge)*0.08;
    if(vS.y>0.5){ vec2 p=q-vec2(0.1,-0.2); float rr=length(p), ang=atan(p.y,p.x)*1.9;
      float wob=sin(rr*9.+floor(ang)*2.4)*0.06, cell=floor(ang+wob), f=fract(ang+wob);
      float ray=min(f,1.-f)*rr*0.52, ring=abs(fract(rr*3.2+cell*0.37+f*0.3)-0.5)/3.2;
      a+=smoothstep(0.012,0.003,ray)*0.9+smoothstep(0.01,0.002,ring)*0.6*step(rr,0.75)+smoothstep(0.12,0.,rr)*0.6; } }
  else if(s==22){ // soft contact shadow, squarish
    vec2 q=abs(vQ); a=smoothstep(1.,0.45,max(q.x,q.y)*0.75+r*0.3); }
  else { a=exp(-abs(vQ.x)*8.)*exp(-abs(vQ.y)*2.)+exp(-abs(vQ.y)*8.)*exp(-abs(vQ.x)*2.)+exp(-r*r*10.); a*=1.-smoothstep(0.8,1.,r); }
  a*=vC.a;
  // premultiplied: vS.z = 1 additive, 0 alpha
  o=vec4(c*a,min(1.,a*(1.-vS.z)));
}`;

const DEPTHF = `
uniform sampler2D uDepth; uniform vec2 uNF;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
`;

// Ambient occlusion, short contact shadows toward the main light, and light bounced between neighbours on screen.
export const AO_FS = NOISE + DEPTHF + `
in vec2 vUV; out vec4 o; uniform vec2 uProj; uniform float uRad;
uniform vec4 uCS; // view-space direction to the light (or its position when w>0), w: 0 directional, >0 reach of a lamp
uniform float uCSk; uniform sampler2D uSrc;
ivec2 sz;
// read whole texels, so that depth and position always agree
vec3 vp(ivec2 t){ t=clamp(t,ivec2(0),sz-1); float z=linZ(texelFetch(uDepth,t,0).r); return vec3(((vec2(t)+0.5)/vec2(sz)*2.-1.)*uProj*z,-z); }
void main(){
  sz=textureSize(uDepth,0); ivec2 c=ivec2(vUV*vec2(sz));
  float d=texelFetch(uDepth,clamp(c,ivec2(0),sz-1),0).r; if(d>=1.){ o=vec4(0.,0.,0.,1.); return; }
  vec3 p=vp(c);
  vec3 r=vp(c+ivec2(1,0))-p, l=p-vp(c-ivec2(1,0)), u=vp(c+ivec2(0,1))-p, b=p-vp(c-ivec2(0,1));
  vec3 r2=vp(c+ivec2(2,0))-p, l2v=p-vp(c-ivec2(2,0)), u2=vp(c+ivec2(0,2))-p, b2=p-vp(c-ivec2(0,2));
  vec3 n=normalize(cross(abs(r2.z-2.*r.z)<abs(l2v.z-2.*l.z)?r:l,abs(u2.z-2.*u.z)<abs(b2.z-2.*b.z)?u:b));
  float rad=uRad; vec2 sr=min(rad/(-p.z)/uProj*0.5,vec2(0.12))*vec2(sz);
  float j=ign(gl_FragCoord.xy), ang=j*6.283, occ=0.; vec3 gi=vec3(0.);
  for(int i=0;i<AON;i++){ float t=(float(i)+0.5)/float(AON); float a=ang+float(i)*2.4;
    vec2 dir=vec2(cos(a),sin(a));
    vec3 q=vp(c+ivec2(round(dir*sr*t)))-p; float l2=dot(q,q);
    occ+=max(dot(n,q)-0.04-(-p.z)*0.006-0.15*sqrt(l2),0.)/(l2+0.05)*smoothstep(rad*rad*4.,rad*rad,l2);
#if GIN>0
    if(i<GIN){ vec2 s2=min(2.2/(-p.z)/uProj*0.5,vec2(0.2))*vec2(sz); ivec2 tc=c+ivec2(dir*s2*(0.25+0.75*float(i)/float(GIN)));
      vec3 g=vp(tc)-p; float g2=dot(g,g)+0.05; float w=max(dot(n,g)*inversesqrt(g2)-0.1,0.)/(1.+g2*1.5);
      gi+=min(textureLod(uSrc,(vec2(tc)+0.5)/vec2(sz),0.).rgb,vec3(4.))*w; }
#endif
  }
  float vis=clamp(1.-occ*1.1/float(AON),0.,1.);
#if CSN>0
  if(uCSk>0.&&-p.z<30.){
    vec3 L=uCS.w>0.?uCS.xyz-p:uCS.xyz; float ld=length(L); L/=ld;
    float facing=dot(n,L);
    if(facing>0.05&&(uCS.w<=0.||ld<uCS.w)){
      float len=uCS.w>0.?min(0.45,ld*0.5):0.4; float hit=0.;
      vec3 o0=p+n*(0.02+(-p.z)*0.004);
      for(int i=0;i<CSN;i++){
        float t=(float(i)+j+0.5)/float(CSN); vec3 q=o0+L*len*t;
        vec2 suv=(q.xy/(-q.z))/uProj*0.5+0.5; if(suv.x<0.||suv.y<0.||suv.x>1.||suv.y>1.) break;
        float z=linZ(texelFetch(uDepth,min(ivec2(suv*vec2(sz)),sz-1),0).r); float dz=-q.z-z;
        if(dz>0.015+(-p.z)*0.003&&dz<0.25){ hit=1.-t*0.6; break; }
      }
      vis*=1.-hit*uCSk*smoothstep(0.05,0.3,facing)*(1.-smoothstep(18.,30.,-p.z));
    }
  }
#endif
#if GIN>0
  gi=gi/float(GIN); o=vec4(sqrt(clamp(gi/2.,0.,1.)),vis);
#else
  o=vec4(0.,0.,0.,vis);
#endif
}`;

// Depth of field. A half-size copy carrying how far out of focus each point is, then a gathered blur.
const COC = `
uniform vec4 uDof; // focus distance, sharp depth beyond it, strength, sharp depth before it
float coc(float z){
  float far=max(z-(uDof.x+uDof.y),0.)/max(z,0.1);
  float near=max((uDof.x-uDof.w)-z,0.)/max(z,0.3);
  return clamp(max(far,near*0.8)*uDof.z,0.,1.);
}`;
export const DOF_PRE_FS = DEPTHF + COC + `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx;
void main(){
  vec3 c=vec3(0.); float k=0.;
  for(int i=0;i<4;i++){ vec2 q=vUV+(vec2(i&1,i>>1)-0.5)*uPx; float w=coc(linZ(texture(uDepth,q).r)); c+=min(texture(uSrc,q).rgb,vec3(24.)); k=max(k,w); }
  o=vec4(c*0.25,k); }`;
export const DOF_FS = NOISE + `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uMaxR;
void main(){
  vec4 m=texture(uSrc,vUV); vec3 acc=m.rgb; float tot=1., cover=m.a;
  float R=uMaxR; float rot=ign(gl_FragCoord.xy)*6.283;
  for(int i=0;i<DOFN;i++){
    float t=sqrt((float(i)+0.5)/float(DOFN)); float a=rot+float(i)*2.39996;
    vec4 s=texture(uSrc,vUV+vec2(cos(a),sin(a))*t*R*uPx);
    // a neighbour reaches this point only if its own blur is that wide
    float w=smoothstep(t-0.15,t+0.05,min(s.a,max(m.a,0.0)+0.35)*1.0)*step(0.02,s.a);
    w*=smoothstep(0.,0.2,m.a+0.02);
    acc+=s.rgb*w; tot+=w;
  }
  o=vec4(acc/tot,cover); }`;

// Volumetric in-scattering from the torch, lamps and sun.
export const VOL_FS = NOISE + DEPTHF + `
in vec2 vUV; out vec4 o;
uniform mat4 uInvVP, uSpotVP, uSunVP; uniform vec3 uEye, uSunCol;
uniform sampler2DShadow uSpotSh, uSunSh; uniform sampler2D uNoise, uFieldA;
uniform vec4 uSpotP, uSpotD, uSpotC, uField; uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL]; uniform int uNL;
uniform vec4 uVol; // density, sun, lamps, time
void main(){
  float d=texture(uDepth,vUV).r; vec4 w=uInvVP*vec4(vUV*2.-1.,d*2.-1.,1.); vec3 e=w.xyz/w.w;
  vec3 rd=e-uEye; float len=min(length(rd),40.); rd=normalize(rd);
  float j=ign(gl_FragCoord.xy); vec3 acc=vec3(0.);
  float st=len/float(VOLN);
  for(int i=0;i<VOLN;i++){
    vec3 p=uEye+rd*((float(i)+j)*st);
    float dust=0.6+0.8*textureLod(uNoise,p.xz*0.08+vec2(p.y*0.1,uVol.w*0.01),0.).r;
    if(uSpotC.x>0.){
      vec3 L=p-uSpotP.xyz; float dist=length(L); float cs=dot(L/dist,uSpotD.xyz);
      if(cs>uSpotD.w&&dist<uSpotP.w){
        float k=smoothstep(uSpotD.w,uSpotC.w,cs)/(1.+dist*dist*0.12)*smoothstep(uSpotP.w,uSpotP.w*0.4,dist)*smoothstep(0.2,1.5,dist);
#ifndef NOSH
        vec4 c=uSpotVP*vec4(p,1.); c.xyz=c.xyz/c.w*0.5+0.5; k*=texture(uSpotSh,c.xyz);
#endif
        acc+=uSpotC.rgb*k*dust*uVol.x*0.4; }
    }
    if(uVol.y>0.){
      float k=textureLod(uFieldA,(p.xz-uField.xy)*uField.zw,0.).a;
#ifndef NOSH
      vec4 c=uSunVP*vec4(p,1.); k*=texture(uSunSh,c.xyz*0.5+0.5);
#endif
      acc+=uSunCol*k*uVol.y*dust;
    }
  }
  acc*=st;
  // analytic glow around lamps
  for(int i=0;i<MAXL;i++){ if(i>=uNL) break;
    vec3 L=uLP[i].xyz-uEye; float t=dot(L,rd); vec3 q=L-rd*t; float h=sqrt(dot(q,q)+0.15);
    float s=(atan((len-t)/h)-atan(-t/h))/h;
    // the glow gathers near the lamp, and however bright the lamp it rolls off without losing its colour
    float near=1.-smoothstep(0.,min(uLP[i].w,5.),h);
    vec3 g=uLC[i].rgb*s*uVol.z*1.6*near*near*smoothstep(0.,1.5,h+0.6);
    acc+=g/(1.+max(g.r,max(g.g,g.b))/0.14); }
  o=vec4(min(acc,vec3(20.)),1.);
}`;

export const DOWN_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst;
void main(){
  vec3 c=texture(uSrc,vUV).rgb*4.;
  c+=texture(uSrc,vUV+uPx*vec2(-1,-1)).rgb+texture(uSrc,vUV+uPx*vec2(1,-1)).rgb+texture(uSrc,vUV+uPx*vec2(-1,1)).rgb+texture(uSrc,vUV+uPx*vec2(1,1)).rgb;
  c/=8.;
  if(uFirst>0.){ float l=max(c.r,max(c.g,c.b)); c=min(c,vec3(40.))*smoothstep(uFirst*0.5,uFirst*1.5,l); }
  o=vec4(c,1.); }`;
export const UP_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c+=texture(uSrc,vUV+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j)));
  o=vec4(c/16.,1.); }`;

export const COMP_FS = NOISE + DEPTHF + COC + `
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uAO, uVolT, uBloom, uNoise, uDofT;
uniform float uGI;
uniform vec4 uK; // exposure, bloom, ao, vol
uniform vec4 uGrade; // saturation, contrast, vignette, grain
uniform vec3 uLift, uGain, uShadowT;
uniform vec4 uFx; // hurt, dread, fade, flash
uniform vec4 uFx2; // time, vhs, aberration, whiteout
uniform vec3 uFlashCol;
uniform vec2 uPx;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.,1.); }
void main(){
  vec2 uv=vUV; vec2 cc=uv-0.5; float r2=dot(cc,cc);
  if(uFx.y>0.) uv+=cc*sin(uFx2.x*1.7+r2*18.)*0.006*uFx.y;
  if(uFx2.y>0.){ float l=floor(uv.y*240.); uv.x+=(ign(vec2(l,floor(uFx2.x*24.)))-0.5)*0.004*uFx2.y; }
  vec3 c=texture(uSrc,uv).rgb;
  if(uFx2.z>0.){ vec2 o2=cc*uFx2.z*0.012; c.r=texture(uSrc,uv+o2).r; c.b=texture(uSrc,uv-o2).b; }
  if(uDof.z>0.){ float k=coc(linZ(texture(uDepth,uv).r)); if(k>0.01){ vec4 b=texture(uDofT,uv); c=mix(c,b.rgb,smoothstep(0.02,0.35,k)); } }
  if(uK.z>0.){ vec4 a=vec4(0.); for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1)*2.-1.; a+=texture(uAO,uv+q*uPx*2.); } a*=0.25;
    if(uGI>0.){ vec3 g=a.rgb*a.rgb*2.; float l0=dot(c,vec3(0.33)); c+=g*uGI*(0.25+0.75*clamp(c/(l0+0.05)*0.5,0.,1.5))*clamp(0.15+l0*3.,0.,1.); }
    c*=mix(1.,a.a,uK.z); }
  if(uK.w>0.){ vec3 vv=vec3(0.); for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1)*2.-1.; vv+=texture(uVolT,uv+q*uPx*2.5).rgb; } c+=vv*0.25*uK.w; }
  if(uK.y>0.) c+=texture(uBloom,uv).rgb*uK.y;
  c*=uK.x;
  c=c*(1.+uFx.w*uFlashCol*3.)+uFlashCol*uFx.w*0.05;
  float l=dot(c,vec3(0.2126,0.7152,0.0722));
  c=mix(vec3(l),c,uGrade.x*(1.-uFx.y*0.5));
  c*=mix(uShadowT,uGain,smoothstep(0.,1.2,l));
  c=aces(c);
  c=pow(c,vec3(1./2.2));
  c=clamp((c-0.5)*uGrade.y+0.5,0.,1.);
  c=c+uLift*(1.-c);
  float v=smoothstep(0.15,0.75,r2*1.6);
  c*=1.-v*uGrade.z;
  c=mix(c,vec3(0.3,0.02,0.02)*(0.5+min(l,1.)),smoothstep(0.2,0.5,r2)*uFx.x*0.7);
  c*=1.-uFx.y*smoothstep(0.05,0.5,r2)*0.7;
  if(uFx2.y>0.) c*=1.-uFx2.y*0.12*step(0.5,fract(gl_FragCoord.y*0.25));
  float g=ign(gl_FragCoord.xy+fract(uFx2.x*7.)*vec2(311.,173.))-0.5;
  c+=g*uGrade.w*(1.-min(l,1.)*0.3);
  c=mix(c,vec3(0.),uFx.z); c=mix(c,vec3(1.),uFx2.w);
  o=vec4(c,dot(c,vec3(0.299,0.587,0.114)));
}`;

export const FXAA_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx;
void main(){
  vec4 m=texture(uSrc,vUV);
  float nw=texture(uSrc,vUV+vec2(-1,-1)*uPx).a, ne=texture(uSrc,vUV+vec2(1,-1)*uPx).a, sw=texture(uSrc,vUV+vec2(-1,1)*uPx).a, se=texture(uSrc,vUV+vec2(1,1)*uPx).a;
  float mn=min(m.a,min(min(nw,ne),min(sw,se))), mx=max(m.a,max(max(nw,ne),max(sw,se)));
  if(mx-mn<max(0.03,mx*0.12)){ o=vec4(m.rgb,1.); return; }
  vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
  float red=max((nw+ne+sw+se)*0.03125,1./128.); d=clamp(d/(min(abs(d.x),abs(d.y))+red),-8.,8.)*uPx;
  vec3 a=0.5*(texture(uSrc,vUV+d*(-1./6.)).rgb+texture(uSrc,vUV+d*(1./6.)).rgb);
  vec3 b=a*0.5+0.25*(texture(uSrc,vUV-d*0.5).rgb+texture(uSrc,vUV+d*0.5).rgb);
  float lb=dot(b,vec3(0.299,0.587,0.114));
  o=vec4(lb<mn||lb>mx?a:b,1.);
}`;

// Decals laid over walls and floors. Stains multiply; the rest are lit as the surface beneath them is.
export const DECAL_FS = ENV + `
in vec3 vW; in vec3 vN; in vec2 vUV; in vec4 vC; flat in vec4 vMat;
out vec4 o; uniform sampler2D uTex;
void main(){
  vec4 t=texture(uTex,vUV); float al=t.a*vC.a; if(al<0.01) discard;
  vec3 N=normalize(vN); vec3 toE=uEye-vW; float dist=length(toE); vec3 V=toE/dist;
  if(dot(N,V)<0.) discard;
  vec3 alb=t.rgb*vC.rgb*vC.rgb*2.;
#ifdef STAIN
  // a stain only darkens what lies beneath, so it keeps that surface's light and grain
  float fogK=min(1.-exp(-dist*uFog.x),uFog.w);
  al*=(1.-smoothstep(30.,45.,dist))*(1.-fogK);
  o=vec4(mix(vec3(1.),clamp(alb*2.5,0.,1.),min(al*1.5,1.)),1.); return;
#endif
  float rough=vMat.y, a=max(rough*rough,0.03), nv=clamp(dot(N,V),1e-3,1.); vec3 f0=vec3(0.04);
  vec2 fuv=fieldUV(vW+N*0.45); vec4 fa=texture(uFieldA,fuv), fb=texture(uFieldB,fuv); float sky=fa.a;
  vec3 col=vec3(0.);
  if(uSunCol.r+uSunCol.g>0.001&&sky>0.01) col+=brdf(N,V,uSunDir,alb,f0,a,nv,0.)*uSunCol*sunShadow(vW,N)*smoothstep(0.,0.5,sky);
  col+=spotLight(vW,N,N,V,alb,f0,a,nv,0.,1.)+lamps(vW,N,V,alb,f0,a,nv,0.);
  float dk=deepK(vW); vec3 fl=fa.rgb*fa.rgb*uMisc.y*dk;
  vec3 ld=normalize(vec3(fb.r*2.-1.,fb.b*8.*0.35,fb.g*2.-1.)+vec3(0.,0.25,0.));
  col+=alb*(fl*clamp(0.45+0.75*dot(N,ld),0.15,1.3)+ambient(N,sky,mix(0.25,1.,dk))+bounced(vW,N,fuv,sky)*dk);
  col=atmos(col,V,dist,vW);
  al*=1.-smoothstep(30.,45.,dist);
  o=vec4(clamp(col,0.,60.)*al,al);
}`;
