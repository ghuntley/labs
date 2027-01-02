// Terrain, water and scanned PBR surfaces with parallax relief, wear and weathering.
import * as THREE from './three.js';
import { tex, ready } from './assets.js';
import { U } from './models.js';
import { SKIES } from './skies.js';
import { L, Q, light, defines, glf } from './shade.js';
import { LOOK } from '../../core/tuning.js';
import { layout, AXES, FREE } from '../../core/masonry.js';

// metres covered by one tile of each scan
const TILE = { sand: 4, sandrock: 5, grass: 3, meadow: 30, dirt: 4, rock: 6, cliff: 14, snow: 5, ashlar: 3.2, castle: 3.5, flag: 3, marble: 3, asphalt: 5, cedar: 2.5, wood: 1.5, planks: 2.5, concrete: 4, court: 4, cobble: 3 };

// Cells of decals.webp
export const DECAL = { crack: 0, crack2: 1, stain: 2, stain2: 3, drip: 4, drip2: 5, moss: 6, moss2: 7, soot: 8, scuff: 9, leaves: 10, grit: 11, puddle: 12, tyre: 13, inlay: 14, glyph: 15, hazard: 16, vent: 17, print: 18, soot2: 19 };

// How each surface ages. depth: relief in metres. age: weathering. wear: edge wear.
// gloss: how much smudges break up the shine. wall/floor: decals scattered over it.
// seam: spacing of panel joints in metres. sss: light carried under the surface.
const STONE = { age: .8, wear: 1, gloss: .5, wall: [0, 4, 1, 5], floor: [0, 2, 11, 3], rate: .25 };
const TIMBER = { age: .6, wear: .9, gloss: .8, wall: [9, 2, 9, 3], floor: [9, 2, 9, 3], rate: .22 };
const EARTH = { age: .3, wear: .3, gloss: .3, wall: [2, 3, 2, 3], floor: [11, 2, 11, 3], rate: .25 };
export const SURF = {
  ashlar: { ...STONE, depth: .05, age: .6, rate: .18 }, castle: { ...STONE, depth: .07, rate: .38 }, cobble: { ...STONE, depth: .05, age: .6, floor: [11, 6, 2, 10], rate: .18 }, flag: { ...STONE, depth: .04 },
  rock: { ...STONE, depth: .14 }, cliff: { ...STONE, depth: .3 },
  marble: { depth: .006, age: .25, wear: .6, gloss: .45, wall: [1, 9, 1, 9], floor: [9, 1, 9, 2], rate: .14 },
  concrete: { ...STONE, depth: .012, seam: 3, gloss: .5, age: .6, rate: .2 },
  asphalt: { depth: .01, age: .2, wear: .3, gloss: .4, wall: [0, 2, 1, 3], floor: [0, 2, 1, 3], rate: .15 },
  cedar: { ...TIMBER, depth: .018 }, planks: { ...TIMBER, depth: .03 }, wood: { ...TIMBER, depth: .006, age: .35, rate: .12 }, court: { ...TIMBER, depth: .004, age: .25, gloss: 1, rate: .15 },
  sand: { ...EARTH, depth: .035 }, sandrock: { ...EARTH, depth: .05 }, dirt: { ...EARTH, depth: .05 }, meadow: { ...EARTH, depth: .05 },
  grass: { ...EARTH, depth: .05, floor: [10, 11, 10, 2], sss: .25 }, snow: { ...EARTH, depth: .05, age: .1, rate: .1, floor: [18, 18, 18, 18], sss: .6 },
  flat: { depth: 0, age: .5, wear: 1, gloss: 1, wall: [9, 2, 4, 9], floor: [9, 2, 9, 3], rate: .12, seam: 2 },
};
const CARVE = .028; // relief deep enough to cut the outline

const data = n => tex(n, { srgb: false });
const decalTex = () => tex('decals', { srgb: false, repeat: false });

// packed so that the shader stays within the fifteen varyings every device offers
const BOX_VARY = `
varying vec4 vL4,vH4,vO4,vEye4,vE,vK;
#define vL vL4.xyz
#define vAx vL4.w
#define vH vH4.xyz
#define vO vO4.xyz
#define vEye vEye4.xyz
`;
const SURF_PARS = `
uniform sampler2D tN,tH,tNoise,tWear,tDecal; uniform float uTile,uBump,uRK,uDesat;
uniform vec4 uS; // relief depth, weathering, edge wear, smudging
uniform vec4 uS2; // decal rate, seam spacing, scatter, bevel
uniform vec4 uDW,uDF; // decals for walls and floors
#ifdef BOX
${BOX_VARY}
#else
varying vec3 vWP; varying vec3 vWN; varying vec2 vMUV;
#endif
vec2 tmap(vec3 p,float ax){ return ax<.5?vec2(p.z,-p.y):ax<1.5?p.xz:vec2(p.x,-p.y); }
vec3 tanU(float ax){ return ax<.5?vec3(0,0,1):vec3(1,0,0); }
vec3 tanV(float ax){ return ax>.5&&ax<1.5?vec3(0,0,1):vec3(0,-1,0); }
float pick(vec3 v,float ax){ return ax<.5?v.x:ax<1.5?v.y:v.z; }
vec3 axisV(float ax){ return vec3(ax<.5?1.:0.,ax>.5&&ax<1.5?1.:0.,ax>1.5?1.:0.); }
vec3 decal(float id,vec2 uv,vec2 gx,vec2 gy){ vec2 c=vec2(mod(id,4.),floor(id/4.)); vec2 k=vec2(.25,.2); return textureGrad(tDecal,(c+clamp(uv,.01,.99))*k,gx*k,gy*k).rgb; }
`;

// The carved solid behind one face of a block, in face coordinates q = (u, v, depth).
const FIELD = `
#if defined(BOX) && POM > 0
float fAx,fUa,fVa,fSg,fTop,fD,fB,fLod,fWin; vec4 fFree;
vec3 toBox(vec3 q){ float n=fSg*(fTop-q.z); return fAx<.5?vec3(n,q.y,q.x):fAx<1.5?vec3(q.x,n,q.y):vec3(q.x,q.y,n); }
vec3 toFace(vec3 v){ return vec3(pick(v,fUa),pick(v,fVa),-fSg*pick(v,fAx)); }
float rel(vec3 q,float ax){ return (1.-textureLod(tH,tmap(toBox(q)+vO,ax)*uTile,fLod).r)*fD; }
float smax(float a,float b,float k){ return length(max(vec2(a,b)+k,0.))+min(max(a,b)+k,0.)-k; }
vec4 edges(vec3 q){ return vec4(q.x-vE.x,vE.y-q.x,q.y-vE.z,vE.w-q.y); }
float carve(float o,float e,float on,vec3 q,float ax,float id){
  if(on<.5||e>fD+fB) return o;
  float s=rel(q,ax)-e; if(s>o) fWin=id; return smax(o,s,fB);
}
// > 0 in the air, <= 0 inside the stone
float field(vec3 q){
  float o=rel(q,fAx)-q.z; fWin=0.;
#if POMCLIP
  vec4 e=edges(q);
  o=carve(o,e.x,fFree.x,q,fUa,1.); o=carve(o,e.y,fFree.y,q,fUa,2.);
  o=carve(o,e.z,fFree.z,q,fVa,3.); o=carve(o,e.w,fFree.w,q,fVa,4.);
#endif
  return o;
}
bool gone(vec3 q){
#if POMCLIP
  vec4 e=edges(q)+(1.-fFree)*1e4; return min(min(e.x,e.y),min(e.z,e.w))<0.||q.z>2.*fTop;
#else
  return false;
#endif
}
#endif
`;

const MAP = `
#ifdef BOX
  vec3 vWP=cameraPosition+toWorld(-vViewPosition), vBx=vec3(vH4.w,0.,-vO4.w), vBy=vec3(0.,1.,0.);
  mat3 toW=mat3(vBx,vBy,cross(vBx,vBy));
  float ax=floor(abs(vAx)+.5)-1., sg=sign(vAx);
  vec3 gN=toW*(axisV(ax)*sg);
#else
  vec3 gN=normalize(vWN);
#endif
  float gDist=length(vViewPosition);
  float foot=max(length(fwidth(vWP))*.7,1e-4); // metres under one pixel
  vec2 mUV,gx,gy; vec3 sT,sB,sN=gN;
  float sunk=0., freeD=99., innerD=99., hAbove=vWP.y-uBounce2.w, hBelow=99.; vec3 bevN=vec3(0.);
  vec2 seamP=vec2(0.), seamS=vec2(0.), hitSeed=vec2(0.);
#ifdef BOX
  float ua=ax<.5?2.:0., va=ax>.5&&ax<1.5?2.:1., top=pick(vH,ax);
  vec3 q=vec3(pick(vL,ua),pick(vL,va),max(top-sg*pick(vL,ax),0.));
  vec4 isFree=step(.5,vK)*step(vK,vec4(1.5)), isIn=step(1.5,vK);
  vec2 m0=tmap(vL+vO,ax); gx=dFdx(m0)*uTile; gy=dFdy(m0)*uTile;
  vec3 fq=q, bp=vL, hitN=axisV(ax)*sg; float hitAx=ax;
  vec2 fsz=vec2(vE.y-vE.x,vE.w-vE.z);
  if(ax!=1.){ hAbove=isIn.z>.5?q.y-vE.z:isFree.z>.5?99.:max(q.y-vE.z,hAbove); hBelow=vK.w>.5?vE.w-q.y:99.; }
#if POM > 0
  fAx=ax; fUa=ua; fVa=va; fSg=sg; fTop=top; fFree=isFree;
  float fade=1.-smoothstep(${glf(LOOK.reliefNearM)},${glf(LOOK.reliefFarM)},gDist);
  fD=min(uS.x,min(top*.9,min(fsz.x,fsz.y)*.2))*fade; fB=clamp(uS2.w,1e-3,max(fD*.7,1e-3));
  vec2 tsz=vec2(textureSize(tH,0)); float la=length(gx*tsz), lb=length(gy*tsz);
  fLod=max(0.,log2(max(min(la,lb)*1.5,max(la,lb)*.25)));
  if(fD>foot*.75){
    vec3 rd=toFace(normalize(vL-vEye));
    float run=length(rd.xy)/max(rd.z,.04), cap=min(1.,6./max(run,.001));
    vec3 dir=vec3(rd.xy/max(rd.z,.04)*cap,1.);
    float steps=clamp(fD*run*cap/foot*.4,max(4.,float(POM)*.3),float(POM));
    float reach=fD;
#if POMCLIP
    reach+=fB;
#endif
    float st=reach/steps; vec3 a=q,b=q; bool hit=field(q)<=0., miss=false;
    if(!hit){
      for(int i=0;i<POM;i++){
        if(float(i)>=steps) break;
        b=a+dir*st;
#if POMCLIP
        if(gone(b)){
          for(int k=0;k<5;k++){ vec3 m=(a+b)*.5; if(gone(m)) b=m; else if(field(m)<=0.){ b=m; hit=true; break; } else a=m; }
          miss=!hit; break;
        }
#endif
        if(field(b)<=0.){ hit=true; break; }
        a=b;
      }
#if POMCLIP
      if(!hit&&!miss) for(int i=0;i<8;i++){ // grazing along a hollow edge
        b=a+dir*reach*.4; if(gone(b)){ miss=true; break; } if(field(b)<=0.){ hit=true; break; } a=b; }
      if(miss) discard;
#endif
      if(hit) for(int k=0;k<(POM>12?5:3);k++){ vec3 m=(a+b)*.5; if(field(m)<=0.) b=m; else a=m; }
    }
    fq=b; sunk=clamp(fq.z/fD,0.,1.);
#if POMCLIP
    field(fq);
    if(fWin>.5){ hitAx=fWin<2.5?ua:va; hitN=axisV(hitAx)*(fWin==1.||fWin==3.?-1.:1.); sN=toW*hitN; }
#endif
    bp=toBox(fq);
#if POMSH > 0
    vec3 ld=toFace(uSunW*toW); ld.z=-ld.z;
    if(ld.z>.03&&fq.z>fD*.05){
      vec3 sd=vec3(ld.xy/max(ld.z,.2),-1.); float occ=0.;
      for(int i=1;i<=POMSH;i++){ float t=(float(i)-.5)/float(POMSH); vec3 s=fq+sd*(fq.z*t); occ=max(occ,(rel(s,fAx)-s.z)/fD*(1.2-t*.7)); }
      gSunVis=1.-uLook2.w*smoothstep(.02,.3,occ)*fade;
    }
#endif
  }
#endif
  mUV=tmap(bp+vO,hitAx); sT=toW*tanU(hitAx); sB=toW*tanV(hitAx);
  vec4 eD=vec4(fq.x-vE.x,vE.y-fq.x,fq.y-vE.z,vE.w-fq.y);
  vec4 eF=eD+(1.-isFree)*99., eI=eD+(1.-isIn)*99.;
  freeD=min(min(eF.x,eF.y),min(eF.z,eF.w)); innerD=min(min(eI.x,eI.y),min(eI.z,eI.w));
  // round the shading over free edges
  float bw=max(uS2.w,foot*1.5);
  vec4 bk=(1.-smoothstep(0.,bw,eF))*min(1.,uS2.w*2.5/max(foot,1e-4)+.3);
  bevN=toW*(axisV(ua)*(bk.y-bk.x)+axisV(va)*(bk.w-bk.z));
  seamP=fq.xy-vE.xz; seamS=fsz; hitSeed=vec2(ax*7.1+sg*3.3,floor((dot(vO+vL,axisV(ax)))*.5));
#else
  vec3 an=abs(gN);
#ifdef TRI
  float ax=an.y>an.x&&an.y>an.z?1.:an.x>an.z?0.:2.; mUV=tmap(vWP,ax); sT=tanU(ax); sB=tanV(ax);
#else
  mUV=vMUV;
  { vec3 q0=dFdx(vWP),q1=dFdy(vWP); vec2 s0=dFdx(mUV),s1=dFdy(mUV);
    vec3 p1=cross(q1,gN),p0=cross(gN,q0); vec3 t=p1*s0.x+p0*s1.x,b=p1*s0.y+p0*s1.y;
    float im=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-20)); sT=t*im; sB=b*im; }
#endif
  gx=dFdx(mUV)*uTile; gy=dFdy(mUV)*uTile; seamP=mUV; seamS=vec2(1e3);
#if POM > 0 && !defined(FLAT)
  { float fade=1.-smoothstep(${glf(LOOK.reliefNearM)},${glf(LOOK.reliefFarM)},gDist), D=uS.x*fade;
    if(D>foot*.75){
      vec3 V=normalize(vWP-cameraPosition); float vz=max(-dot(V,gN),.15);
      vec2 tsz=vec2(textureSize(tH,0)); float lod=max(0.,log2(max(length(gx*tsz),length(gy*tsz))*.5));
      vec2 dir=vec2(dot(V,sT),dot(V,sB))/vz*D; float steps=clamp(length(dir)/foot*.5,4.,float(POM));
      float t=0.,st=1./steps,prev=0.;
      for(int i=0;i<POM;i++){ float h=1.-textureLod(tH,(mUV+dir*t)*uTile,lod).r; if(h<=t||float(i)>=steps) break; prev=t; t+=st; }
      for(int k=0;k<4;k++){ float m=(prev+t)*.5; if(1.-textureLod(tH,(mUV+dir*m)*uTile,lod).r<=m) t=m; else prev=m; }
      mUV+=dir*t; sunk=t;
#if POMSH > 0
      float lz=dot(uSunW,gN);
      if(lz>.03&&t>.05){ vec2 sd=vec2(dot(uSunW,sT),dot(uSunW,sB))/max(lz,.2)*D; float occ=0.;
        for(int i=1;i<=POMSH;i++){ float s=t*(float(i)-.5)/float(POMSH); occ=max(occ,((1.-textureLod(tH,(mUV+sd*s)*uTile,lod).r)-(t-s))*(1.2-.7*s/t)); }
        gSunVis=1.-uLook2.w*smoothstep(.02,.3,occ)*fade; }
#endif
    } }
#endif
#endif
  vec2 sUV=mUV*uTile;
#ifdef FLAT
  vec3 alb=vec3(1.), nt=vec3(.5,.5,1.), ht=vec3(1.,1.,0.);
#else
  vec3 alb=textureGrad(map,sUV,gx,gy).rgb, nt=textureGrad(tN,sUV,gx,gy).rgb, ht=textureGrad(tH,sUV,gx,gy).rgb;
#endif
  float rgh=clamp(nt.b*roughness*uRK,.04,1.), met=metalness, cav=ht.g;
  vec2 nxy=(nt.rg*2.-1.)*uBump;
#ifdef MACRO
  alb*=.75+.5*texture2D(tNoise,vWP.xz*.013+vWP.y*.01).r;
#endif
  alb=mix(alb,vec3(dot(alb,vec3(.3,.59,.11))),uDesat)*diffuse;
  float nearK=1.-smoothstep(40.,120.,gDist);
  vec2 mgx=gx/uTile, mgy=gy/uTile;

  // smudges, scratches and uneven polish
  vec3 wr=textureGrad(tWear,mUV*.37,mgx*.37,mgy*.37).rgb;
#if SURF > 0
  vec3 wr2=vec3(wr.b,wr.g*.5,wr.r); if(gDist<30.) wr2=mix(textureGrad(tWear,mUV*1.31+.37,mgx*1.31,mgy*1.31).rgb,wr2,smoothstep(20.,30.,gDist));
#else
  vec3 wr2=vec3(wr.b,wr.g*.5,wr.r);
#endif
  float imp=uLook.x*uS.w, smudge=(wr.r-.5)*1.6+(wr2.r-.5)*.8, scr=max(wr.g*.7,wr2.g)*nearK;
  float shiny=1.-smoothstep(.35,.85,rgh);
  rgh=clamp(rgh+imp*(smudge*.14*(.4+shiny)+scr*(.06+.2*shiny)),.04,1.);
  alb*=1.+imp*(smudge*.08+scr*(met>.5?.2:.05));
#ifdef FLAT
  nxy+=vec2(wr2.r-.5,wr.b-.5)*.12*imp+scr*.15*imp;
#endif

  // panel joints
  float seamK=0.;
  if(uS2.y>0.&&uLook2.y>0.){
    vec2 cnt=max(floor(seamS/uS2.y+.5),1.), cell=seamS/cnt;
#ifdef BOX
    if(min(seamS.x,seamS.y)>.5){
#else
    cell=vec2(uS2.y); {
#endif
      vec2 c=seamP/cell, f=(fract(c+.5)-.5)*cell; vec2 id=floor(c+.5);
#ifdef BOX
      vec2 on=step(.5,id)*step(id,cnt-.5);
#else
      vec2 on=vec2(1.);
#endif
      float w=max(.006,foot), w0=.008;
      vec2 g=(1.-smoothstep(w0,w0+w,abs(f)))*on*min(1.,.02/w+.25)*uLook2.y;
      seamK=max(g.x,g.y);
      vec2 lip=(1.-smoothstep(w0,w0*4.+w,abs(f)))*on*sign(f)*uLook2.y*nearK;
#ifdef BOX
      bevN-=toW*(axisV(ua)*lip.x+axisV(va)*lip.y)*.5;
#else
      nxy-=vec2(lip.x,-lip.y)*.5;
#endif
      alb*=1.+(hash12(floor(c))-.5)*.08*uLook2.y;
      alb*=1.-seamK*.6; cav*=1.-seamK*.5; rgh=mix(rgh,.9,seamK*.5);
    }
  }

  // weathering: dirt climbs from the floor, rain streaks fall from the top, grime settles in hollows
  float age=uS.y*uLook.y, wall=1.-smoothstep(.5,.8,abs(gN.y));
  vec3 nz=textureGrad(tNoise,mUV*.11+vWP.y*.013,mgx*.11,mgy*.11).rgb;
  float blot=nz.r*.6+wr.r*.4;
  float grime=wall*(1.-smoothstep(0.,${glf(LOOK.grimeM)},hAbove+(blot-.5)*1.6+(wr2.r-.5)*.5));
  float streak=0.;
#if SURF > 0
  if(wall>0.&&hBelow<9.) streak=wall*smoothstep(.52,.8,textureGrad(tWear,vec2(mUV.x*.45,mUV.y*.06),mgx*vec2(.45,.06),mgy*vec2(.45,.06)).b)*(1.-smoothstep(0.,7.,hBelow+(nz.g-.5)*3.));
#else
  streak=wall*smoothstep(.55,.8,wr.b)*(1.-smoothstep(0.,6.,hBelow));
#endif
  float corner=1.-smoothstep(0.,.5,innerD+(wr2.r-.5)*.5);
  float hollow=clamp((1.-cav)*2.,0.,1.);
  float dirt=clamp((grime*.55+corner*.45+hollow*.25)*age,0.,1.);
  float al=dot(alb,vec3(.3,.59,.11)); vec3 soil=uDust.rgb/max(dot(uDust.rgb,vec3(.3,.59,.11)),.05);
  alb=mix(alb,mix(alb,soil*al,.5)*.72,dirt*.7);
  alb*=1.-streak*.28*age; alb*=1.+(nz.b-.5)*.2*age;
  rgh=mix(rgh,max(rgh,.85),dirt*.8); met*=1.-dirt*.6*(1.-met*.5);
  float dustUp=smoothstep(.6,.95,gN.y)*smoothstep(.5,.8,blot)*age*.3;
  alb=mix(alb,soil*(al*1.1+.01),dustUp*(.4+hollow)); rgh=mix(rgh,.9,dustUp);
#if SURF > 0
  // moss where it stays damp
  float moss=uDust.w*age*step(-.5,gN.y)*smoothstep(.62,.85,nz.g*.55+wr2.r*.25+(grime*.8+corner*.8+hollow*.5)*.3);
  alb=mix(alb,vec3(.045,.06,.02)*(.6+wr2.b),moss*.7); rgh=mix(rgh,.95,moss);
#endif

  // worn edges
  float wearK=uS.z*uLook.z;
  float chip=wr2.r*.6+wr.r*.4+(wr2.g)*.3;
  float ew=(1.-smoothstep(0.,${glf(LOOK.wearM)},freeD+(chip-.5)*.16))*step(freeD,50.);
  ew=clamp(ew*1.4,0.,1.)*wearK;
  float rimW=ht.b*wearK*.3*smoothstep(.3,.7,wr.r);
  if(met>.5){ alb=mix(alb,min(alb*1.35+.06,1.),ew); rgh=mix(rgh,max(.12,rgh*.55),ew); }
  else { float l=dot(alb,vec3(.3,.59,.11)); alb=mix(alb,mix(alb,vec3(l),.3)*1.25+.015,(ew*.75+rimW)); rgh=mix(rgh,rgh*.8,ew*.6); }
  nxy*=1.-ew*.5;

  // scattered decals that follow the relief
#if SURF > 0
  if(uS2.x*uLook.w>0.&&gDist<40.){
    float cs=wall>.5?3.2:4.; vec2 g=mUV/cs+hitSeed, id=floor(g); float h=hash12(id+17.3);
    if(h<uS2.x*uLook.w){
      float h2=hash12(id+3.1), h3=hash12(id+41.7); int k=int(h2*3.999);
      vec4 set=wall>.5?uDW:uDF; float dc=k==0?set.x:k==1?set.y:k==2?set.z:set.w;
      bool drip=dc>3.5&&dc<5.5;
      float sz=.45+h3*.4; vec2 o=(fract(g)-.5-(vec2(h2,h3)-.5)*(1.-sz))/sz;
      float an2=drip?0.:h3*6.283; mat2 R=mat2(cos(an2),sin(an2),-sin(an2),cos(an2));
      if(drip) o.y*=.8;
      vec2 duv=R*o+.5;
      if(max(abs(duv.x-.5),abs(duv.y-.5))<.5){
        vec3 d=decal(dc,duv,R*mgx/(cs*sz),R*mgy/(cs*sz)); float c=d.r*(1.-smoothstep(28.,40.,gDist));
        if(dc<1.5){ alb*=1.-c*(1.-d.g)*.75; cav*=1.-c*.5; nxy+=vec2(d.b-.5)*.8; rgh=mix(rgh,1.,c*.5); }
        else if(dc<5.5){ alb*=mix(vec3(1.),vec3(.55,.5,.45)*(.6+d.g*.6),c*.8); rgh=mix(rgh,rgh*.8,c*.5); }
        else if(dc<7.5){ c=min(c*clamp(uDust.w*1.2,0.,1.)*(.3+hollow),1.); alb=mix(alb,vec3(.035,.05,.015)*(.5+d.g),c*.7); rgh=mix(rgh,.95,c); }
        else if(dc<9.5){ alb=mix(alb,alb*1.25+.02,c*.6); rgh=clamp(rgh+c*.25,0.,1.); }
        else if(dc<10.5){ alb=mix(alb,mix(vec3(.16,.07,.02),vec3(.3,.2,.05),d.g),c*.9); rgh=mix(rgh,.8,c); nxy*=1.-c; }
        else { alb=mix(alb,alb*(.5+d.g),c*.8); }
      }
    }
  }
#endif
  // rain
  if(uWet>0.){ float w=uWet*(.4+.6*smoothstep(.3,.7,gN.y)); float pool=w*smoothstep(.55,.7,nz.r+hollow*.2)*step(.7,gN.y); alb*=1.-.35*w; rgh=mix(rgh,.25,w*.7); rgh=mix(rgh,.06,pool); nxy*=1.-pool; }
  diffuseColor.rgb=alb;
  gScatter=vec3(uS2.z)*vec3(1.,.9,.8);
`;

const NORMAL = `{
  vec3 wn=normalize(sN+sT*nxy.x-sB*nxy.y+bevN*.9);
  normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`;
const OCCLUDE = `
{ float ao=mix(1.,cav,.75)*(1.-sunk*.08);
  reflectedLight.indirectDiffuse*=ao; reflectedLight.directDiffuse*=mix(1.,ao,.25);
  reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao,material.roughness); }`;

const VERT_PARS = `
#ifdef BOX
attribute vec3 aL,aH,aO; attribute vec4 aE,aK; attribute float aAx; attribute vec2 aRot;
${BOX_VARY}
#else
varying vec3 vWP; varying vec3 vWN; varying vec2 vMUV;
#endif`;
const VERT = `#include <project_vertex>
#ifdef BOX
  vec3 bx=vec3(aRot.x,0.,-aRot.y); mat3 toW=mat3(bx,vec3(0.,1.,0.),cross(bx,vec3(0.,1.,0.)));
  vL4=vec4(aL,aAx); vH4=vec4(aH,aRot.x); vO4=vec4(aO,aRot.y); vE=aE; vK=aK;
  vEye4=vec4((cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz)*toW+aL,0.);
#else
{ vec4 wp=vec4(transformed,1.); vec3 wn=objectNormal;
#ifdef USE_INSTANCING
  wp=instanceMatrix*wp; wn=mat3(instanceMatrix)*wn;
#endif
  vWP=(modelMatrix*wp).xyz; vWN=normalize(mat3(modelMatrix)*wn); vMUV=uv; }
#endif`;

const cache = new Map();
let white;
const blank = () => white ||= (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();

/** Whether blocks of this surface have their outline carved by relief. */
export const carves = (name, o = {}) => !!(Q.pom && Q.clip && LOOK.silhouette && LOOK.relief && reliefOf(name, o) >= CARVE);
const reliefOf = (name, o = {}) => (o.depth ?? ((SURF[name] || STONE).depth || 0) * (o.tile ? Math.min(2, Math.max(.5, (o.bump ?? 1) * .6 + .4)) : 1)) * LOOK.relief;

/**
 * Scanned material. Geometry UVs are in metres. `form` is '' for any mesh,
 * 'box' for block faces from masonry(), 'cut' for block faces whose outline is carved.
 */
export function surface(name, o = {}, form = '') {
  const key = name + JSON.stringify(o) + form + Q.key;
  if (cache.has(key)) return cache.get(key);
  const isFlat = name === 'flat', S = { ...STONE, depth: .03, ...SURF[name] };
  const map = isFlat ? blank() : tex(name), nrm = isFlat ? blank() : data(name + '_n'), hgt = isFlat ? blank() : data(name + '_h');
  const m = new THREE.MeshStandardMaterial({ map, color: o.color ?? 0xffffff, roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide });
  if (o.gain) m.color.multiplyScalar(o.gain);
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; }
  const tile = o.tile || TILE[name] || 3, bump = o.bump ?? 1, depth = reliefOf(name, o);
  const defs = defines().replace(/#define POMCLIP \d/, `#define POMCLIP ${form === 'cut' ? 1 : 0}`).replace(/#define POM \d+/, s => (depth > 0 && !o.tri ? s : '#define POM 0'))
    + (form ? '#define BOX\n' : '') + (isFlat ? '#define FLAT\n' : '') + (o.tri ? '#define TRI\n' : '') + (o.macro ? '#define MACRO\n' : '');
  m.userData.ready = ready(map, nrm, hgt, data('wear'), decalTex()); m.userData.keep = true; m.userData.depth = depth;
  m.customProgramCacheKey = () => 'surf' + defs;
  const age = (o.age ?? S.age) * (o.opacity !== undefined ? 0 : 1);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      tN: { value: nrm }, tH: { value: hgt }, tNoise: { value: data('noise') }, tWear: { value: data('wear') }, tDecal: { value: decalTex() },
      uTile: { value: 1 / tile }, uBump: { value: bump }, uRK: { value: o.rk ?? 1 }, uDesat: { value: o.desat ?? 0 },
      uS: { value: new THREE.Vector4(depth, age, o.wear ?? S.wear, S.gloss) },
      uS2: { value: new THREE.Vector4(o.decals ?? S.rate, o.seam ?? S.seam ?? 0, S.sss || 0, LOOK.bevelM) },
      uDW: { value: new THREE.Vector4(...S.wall) }, uDF: { value: new THREE.Vector4(...S.floor) },
    });
    sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <project_vertex>', VERT);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <map_fragment>', MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <aomap_fragment>', OCCLUDE);
    light(sh, { sss: !!S.sss });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', SURF_PARS + FIELD + '\nvoid main() {');
  };
  cache.set(key, m); return m;
}

/** Painted, polished or metal blocks. */
function paint(c, o = {}, form = 'box') {
  const glassy = (o.rough ?? .6) < .15, metal = (o.metal ?? 0) > .5;
  return surface('flat', { color: c, rough: o.rough ?? .6, metal: o.metal ?? 0, ...(o.glow ? { emissive: c, ei: o.glow } : {}), ...(o.opacity !== undefined ? { opacity: o.opacity, decals: 0, seam: 0 } : {}),
    ...(glassy ? { age: 0, wear: 0, decals: 0, seam: 0 } : metal ? { age: .35, decals: .06, seam: 1.6 } : (o.rough ?? .6) >= .85 ? { seam: 0, decals: 0, age: .15, wear: .3 } : { seam: 4 }) }, form);
}

/** Box whose UVs are in metres. */
export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return g;
}

/** Turn laid-out patches into one geometry. With `bevel`, free edges are chamfered. */
export function patchGeo(patches, bevel = 0) {
  const A = { position: [], normal: [], uv: [], aL: [], aH: [], aO: [], aE: [], aK: [], aAx: [], aRot: [] }, I = [];
  let n = 0;
  for (const p of patches) {
    const { b, ax, sg, c, half, edge } = p, [ua, va] = AXES[ax], ry = b.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry);
    const off = ry ? [0, c[1], 0] : c;
    const E = edge.map(e => e.at), K = edge.map(e => e.k);
    const vert = (u, v, d, nu = 0, nv = 0) => {
      const l = [0, 0, 0], w = [0, 0, 0]; l[ua] = u; l[va] = v; l[ax] = sg * (half[ax] - d);
      w[ax] = sg; w[ua] = nu; w[va] = nv; const k = 1 / Math.hypot(...w);
      A.position.push(c[0] + l[0] * cs + l[2] * sn, c[1] + l[1], c[2] - l[0] * sn + l[2] * cs);
      A.normal.push((w[0] * cs + w[2] * sn) * k, w[1] * k, (-w[0] * sn + w[2] * cs) * k);
      const t = [l[0] + off[0], l[1] + off[1], l[2] + off[2]];
      A.uv.push(ax === 0 ? t[2] : t[0], ax === 1 ? t[2] : -t[1]);
      A.aL.push(...l); A.aH.push(...half); A.aO.push(...off); A.aE.push(...E); A.aK.push(...K); A.aAx.push((ax + 1) * sg); A.aRot.push(cs, sn);
      return n++;
    };
    // winding that faces outward
    const flip = (ax === 1 || ax === 0 ? -1 : 1) * sg < 0;
    const quad = (a, b2, c2, d) => { if (flip) I.push(a, c2, b2, a, d, c2); else I.push(a, b2, c2, a, c2, d); };
    const tri = (a, b2, c2) => { if (flip) I.push(a, c2, b2); else I.push(a, b2, c2); };
    const bv = Math.min(bevel, Math.min(...half) * .5);
    // chamfer only where this patch reaches the free edge itself
    const on = [p.u0, p.u1, p.v0, p.v1].map((x, i) => (bv > 0 && K[i] === FREE && Math.abs(x - E[i]) < 1e-4 ? bv : 0));
    const u0 = p.u0 + on[0], u1 = p.u1 - on[1], v0 = p.v0 + on[2], v1 = p.v1 - on[3];
    quad(vert(u0, v0, 0), vert(u1, v0, 0), vert(u1, v1, 0), vert(u0, v1, 0));
    if (!on.some(Boolean)) continue;
    // each face carries its half of the chamfer; the halves meet on the diagonal
    const h = bv / 2;
    if (on[0]) quad(vert(p.u0 + h, v0, h, -1), vert(u0, v0, 0), vert(u0, v1, 0), vert(p.u0 + h, v1, h, -1));
    if (on[1]) quad(vert(u1, v0, 0), vert(p.u1 - h, v0, h, 1), vert(p.u1 - h, v1, h, 1), vert(u1, v1, 0));
    if (on[2]) quad(vert(u0, p.v0 + h, h, 0, -1), vert(u1, p.v0 + h, h, 0, -1), vert(u1, v0, 0), vert(u0, v0, 0));
    if (on[3]) quad(vert(u0, v1, 0), vert(u1, v1, 0), vert(u1, p.v1 - h, h, 0, 1), vert(u0, p.v1 - h, h, 0, 1));
    for (const [i, su] of [[0, -1], [1, 1]]) for (const [j, sv] of [[2, -1], [3, 1]]) {
      if (!on[i] && !on[j]) continue;
      const eu = su < 0 ? p.u0 : p.u1, ev = sv < 0 ? p.v0 : p.v1, iu = su < 0 ? u0 : u1, iv = sv < 0 ? v0 : v1;
      if (on[i] && on[j]) {
        const t = bv / 3, a = vert(iu, iv, 0), x = vert(eu - su * h, iv, h, su), y = vert(iu, ev - sv * h, h, 0, sv), m = vert(eu - su * t, ev - sv * t, t, su, sv);
        if (su * sv > 0) { tri(a, x, m); tri(a, m, y); } else { tri(a, m, x); tri(a, y, m); }
      }
    }
  }
  const g = new THREE.BufferGeometry(), W = { position: 3, normal: 3, uv: 2, aL: 3, aH: 3, aO: 3, aE: 4, aK: 4, aAx: 1, aRot: 2 };
  for (const k in W) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], W[k]));
  g.setIndex(I); return g;
}

/**
 * Draw blocks. `make(b, cut)` returns the material, where `cut` says a face has
 * a free edge. Returns the meshes added.
 */
export function masonry(parent, list, make, { ground = null, patches } = {}) {
  patches ||= layout(list, { ground });
  const groups = new Map();
  for (const p of patches) {
    const cut = p.edge.some(e => e.k === FREE), m = make(p.b, cut), key = m.id + (p.b.noShadow ? 'n' : 's');
    if (!groups.has(key)) groups.set(key, { m, list: [], shadow: !p.b.noShadow });
    groups.get(key).list.push(p);
  }
  return [...groups.values()].map(g => {
    const mesh = new THREE.Mesh(patchGeo(g.list, g.m.userData.cut ? 0 : LOOK.bevelM), g.m);
    mesh.castShadow = g.shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  });
}
/** Material for one block of scenery. */
export function blockMat(b, cut) {
  const flatC = b.mat?.startsWith('#'), name = b.mat || 'castle', o = b.o || {};
  if (flatC) return paint(b.mat, b);
  if (cut && carves(name, o) && Math.min(b.w, b.h, b.d) > .08 && o.opacity === undefined) { const m = surface(name, o, 'cut'); m.userData.cut = true; return m; }
  return surface(name, o, 'box');
}
/** One free-standing block. `name` and `o` as for surface(). */
export function block(parent, name, o, w, h, d, x, y, z, ry = 0, extra = {}, ground = null) {
  return masonry(parent, [{ x, y, z, w, h, d, mat: name, o, ry, ...extra }], blockMat, { ground })[0];
}
export function plane(parent, mat, w, d, y = 0, x = 0, z = 0) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + x, p.getZ(i) + z);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
}

export const GROUNDS = {
  desert: { a: 'sand', b: 'sandrock', c: 'cliff', ta: [1.15, 1.0, .82], tb: [1.1, .95, .8], tc: [1.1, .9, .75], mix: .45 },
  grass: { a: 'grass', b: 'meadow', c: 'rock', ta: [.55, .95, .5], tb: [.6, .95, .55], tc: [1, 1, 1], mix: .5 },
  dry: { a: 'meadow', b: 'dirt', c: 'rock', ta: [1.1, 1.0, .75], tb: [1, .95, .9], tc: [1, .95, .9], mix: .35 },
  snow: { a: 'snow', b: 'snow', c: 'rock', ta: [1.1, 1.12, 1.18], tb: [1, 1.02, 1.1], tc: [.8, .8, .85], mix: .3, slope: .62 },
  dirt: { a: 'dirt', b: 'grass', c: 'rock', ta: [1, .95, .9], tb: [.8, .95, .65], tc: [1, 1, 1], mix: .4 },
  alpine: { a: 'grass', b: 'meadow', c: 'rock', ta: [.7, .95, .6], tb: [.8, .95, .7], tc: [.95, .95, 1], mix: .5, snow: 90, sand: 2 },
  stone: { a: 'flag', b: 'flag', c: 'castle', ta: [1, 1, 1], tb: [.9, .9, .9], tc: [1, 1, 1], mix: .3 },
};
// average colour of each ground, for the light it throws back
export const GROUND_TINT = { desert: [.5, .36, .22], grass: [.12, .17, .06], dry: [.3, .25, .14], snow: [.75, .8, .88], dirt: [.22, .16, .1], alpine: [.14, .17, .08], stone: [.3, .28, .25],
  flag: [.25, .22, .18], cobble: [.3, .27, .22], asphalt: [.1, .1, .1], marble: [.5, .45, .38], wood: [.2, .1, .05], planks: [.2, .14, .09], concrete: [.25, .25, .25], sand: [.5, .4, .28] };


/** Heightfield. h(x,z) in metres; optional mask(x,z)->0..1 paints layer b (paths, scorch). */
export function terrain({ size = 400, seg = 128, h = () => 0, kind = 'grass', mask, cx = 0, cz = 0, over = {}, skirt = 0, holes = [] }) {
  const G = { ...GROUNDS[kind], ...over };
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, mk = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    if (skirt) { // stretch the rim outward so the horizon is filled cheaply
      const f = v => { const t = Math.abs(v) / (size / 2); return Math.sign(v) * (t < .7 ? t / .7 * .5 : .5 + ((t - .7) / .3) ** 2 * skirt) * size / 2; };
      x = f(x); z = f(z);
    }
    x += cx; z += cz; p.setXYZ(i, x, h(x, z), z); if (mask) mk[i] = mask(x, z);
  }
  g.setAttribute('aMask', new THREE.BufferAttribute(mk, 1)); g.computeVertexNormals();
  if (holes.length) { // leave out ground buried under paving
    const src = g.index.array, keep = [], under = i => holes.some(q => p.getX(i) > q[0] && p.getX(i) < q[1] && p.getZ(i) > q[2] && p.getZ(i) < q[3] && p.getY(i) >= q[4] && p.getY(i) < q[5]);
    for (let i = 0; i < src.length; i += 3) if (!(under(src[i]) && under(src[i + 1]) && under(src[i + 2]))) keep.push(src[i], src[i + 1], src[i + 2]);
    g.setIndex(keep);
  }
  const T = [G.a, G.b, G.c].flatMap(n => [tex(n), data(n + '_n'), data(n + '_h')]);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const steps = Math.min(Math.ceil(Q.pom / 2), 12), defs = defines().replace(/#define POM \d+/, `#define POM ${LOOK.relief ? steps : 0}`);
  const soft = !!(SURF[G.a]?.sss || G.snow);
  m.customProgramCacheKey = () => 'terrain' + defs + soft;
  const v3 = a => ({ value: new THREE.Vector3(...a) });
  const dep = n => ({ sand: .012, sandrock: .02, snow: .02, grass: .02, meadow: .015, dirt: .03 }[n] ?? (SURF[n]?.depth || .03)) * LOOK.relief;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      tA: { value: T[0] }, tAn: { value: T[1] }, tAh: { value: T[2] }, tB: { value: T[3] }, tBn: { value: T[4] }, tBh: { value: T[5] }, tC: { value: T[6] }, tCn: { value: T[7] }, tCh: { value: T[8] },
      tNoise: { value: data('noise') }, tWear: { value: data('wear') },
      uTa: v3(G.ta), uTb: v3(G.tb), uTc: v3(G.tc), uSc: v3([1 / (TILE[G.a] * 1.5), 1 / (TILE[G.b] * (TILE[G.b] > 10 ? 1 : 1.7)), 1 / (TILE[G.c] * 2)]),
      uMix: { value: new THREE.Vector4(G.mix, G.slope ?? .72, G.snow ?? 1e5, G.sand ?? -1e5) },
      uDep: v3([Math.min(dep(G.a), .08), Math.min(dep(G.b), .08), (SURF[G.a]?.sss || 0)]),
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMask; varying vec3 vWP; varying vec3 vWN; varying float vMask;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=transformed; vWN=objectNormal; vMask=aMask;');
    sh.fragmentShader = defs + sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; varying float vMask; uniform sampler2D tA,tAn,tAh,tB,tBn,tBh,tC,tCn,tCh,tNoise,tWear; uniform vec3 uTa,uTb,uTc,uSc,uDep; uniform vec4 uMix;
      float gLod;
      float ground(vec2 p,float k){ return k<.5?textureLod(tAh,p*uSc.x,gLod).r:textureLod(tBh,p*uSc.y,gLod).r; }`)
      .replace('#include <map_fragment>', `
        vec3 N0=normalize(vWN); float dist=length(vViewPosition);
        vec3 nz=texture2D(tNoise,vWP.xz*.004).rgb, nz2=texture2D(tNoise,vWP.xz*.031).rgb;
        float far=smoothstep(20.,160.,dist);
        vec2 gp=vWP.xz, gx=dFdx(gp), gy=dFdy(gp);
        float k0=clamp(smoothstep(.62-uMix.x*.4,.72-uMix.x*.4+.1,nz.r*.7+nz2.g*.3)+vMask,0.,1.);
        float r=smoothstep(uMix.y+.08,uMix.y-.08,N0.y+(nz2.r-.5)*.15);
#if POM > 0
        { float fade=(1.-smoothstep(${glf(LOOK.reliefNearM * .6)},${glf(LOOK.reliefFarM * .65)},dist))*(1.-r); float D=mix(uDep.x,uDep.y,k0)*fade;
          if(D>.002){
            gLod=max(1.,log2(min(length(gx),length(gy))*uSc.x*512.*1.5));
            vec3 V=(vWP-cameraPosition)/dist; float vz=max(dot(-V,N0),.2);
            vec2 dir=V.xz/vz*D; const float st=1./float(POM); float t=0., h0=0., hp=0.;
            for(int i=0;i<POM;i++){ h0=1.-ground(gp+dir*t,k0); if(h0<=t) break; hp=h0; t+=st; }
            if(t>0.){ float a=t-h0, b=hp-(t-st); t-=st*a/max(a+b,1e-4); }
            gp+=dir*t;
          } }
#endif
        vec2 ua=gp*uSc.x, ub=gp*uSc.y, ax=gx*uSc.x, ay=gy*uSc.x, bx=gx*uSc.y, by=gy*uSc.y;
        mat2 rot=mat2(.8,.6,-.6,.8);
        vec3 A=vec3(0.),B=vec3(0.),an=vec3(.5,.5,1.),bn=an,ah=vec3(.5,1.,0.),bh=ah;
        if(r<.999){
          if(k0<.999){ A=mix(textureGrad(tA,ua,ax,ay).rgb,textureGrad(tA,rot*ua*.23,ax*.23,ay*.23).rgb,.35+.4*far)*uTa;
            if(far<1.){ an=textureGrad(tAn,ua,ax,ay).rgb; ah=textureGrad(tAh,ua,ax,ay).rgb; } }
          if(k0>.001){ B=mix(textureGrad(tB,ub,bx,by).rgb,textureGrad(tB,rot*ub*.31,bx*.31,by*.31).rgb,.3+.4*far)*uTb;
            if(far<1.){ bn=textureGrad(tBn,ub,bx,by).rgb; bh=textureGrad(tBh,ub,bx,by).rgb; } }
        }
        // the higher grains of each layer show through where they meet
        float k=k0<=0.||k0>=1.?k0:mix(clamp((k0-.5)*1.5+.5+(bh.r-ah.r)*.6*(1.-abs(k0*2.-1.)),0.,1.),k0,far);
        vec3 alb=mix(A,B,k); vec3 nt=mix(an,bn,k), ht=mix(ah,bh,k);
        bool side=abs(N0.x)>abs(N0.z); vec2 cuv=(side?vWP.zy:vWP.xy)*uSc.z, cx=dFdx(cuv), cy=dFdy(cuv);
        float beach=smoothstep(uMix.w+1.5,uMix.w,(vWP.y+(nz2.g-.5)*2.));
        alb=mix(alb,vec3(.42,.36,.26)*(.7+.6*nz2.r),beach);
        if(r>.001){
          vec3 Cc=mix(textureGrad(tC,cuv,cx,cy).rgb,textureGrad(tC,cuv*.21,cx*.21,cy*.21).rgb,.5)*uTc, cn=textureGrad(tCn,cuv,cx,cy).rgb, ch=textureGrad(tCh,cuv,cx,cy).rgb;
          r=clamp(r+(ch.r-.5)*.5*(1.-abs(r*2.-1.)),0.,1.);
          alb=mix(alb,Cc,r); nt=mix(nt,cn,r); ht=mix(ht,ch,r);
        }
        float sn=smoothstep(uMix.z,uMix.z+15.,vWP.y+(nz.g-.5)*40.)*(1.-r*.6);
        alb=mix(alb,vec3(.85,.88,.95),sn);
        alb*=.78+.44*nz.b;
        // weathering and small blemishes
        float cav=mix(ht.g,1.,far), rgh=clamp(nt.b,.75,1.);
        if(far<1.){
          vec3 wr=textureGrad(tWear,gp*.21,gx*.21,gy*.21).rgb;
          alb*=1.+(wr.r-.5)*.1*uLook.x*(1.-far);
          alb*=mix(1.,.9+.1*cav,uLook.y);
          alb*=1.+ht.b*.07*uLook.z*r;
          rgh=clamp(max(nt.b,.8)+(wr.r-.5)*.12*uLook.x,.72,1.);
        }
        // wet sand at the waterline
        float shore=smoothstep(uMix.w-.2,uMix.w-1.6,vWP.y+(nz2.g-.5)); alb*=1.-shore*.4; rgh=mix(rgh,.3,shore);
        if(uWet>0.){ float pool=uWet*smoothstep(.56,.66,nz2.b+(1.-ht.r)*.15)*(1.-r); alb*=1.-.3*uWet; rgh=mix(mix(rgh,.4,uWet*.7),.08,pool); nt.rg=mix(nt.rg,vec2(.5),pool); }
        gScatter=vec3(max(uDep.z*(1.-r),sn*.6))*vec3(.9,.95,1.);
        diffuseColor.rgb=alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', `{ vec2 n=(nt.rg*2.-1.)*(1.-far*.7);
        vec3 fl=vec3(n.x,0.,-n.y), cl=side?vec3(0.,n.y,n.x):vec3(n.x,n.y,0.);
        vec3 wn=normalize(N0+mix(fl,cl,r)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(1.,cav,.5); reflectedLight.indirectSpecular*=cav;');
    light(sh, { sss: soft });
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.ready = ready(...T, data('noise'), data('wear'));
  return mesh;
}

/** Water surface with scrolling normals, fresnel sky reflection and sun glitter. */
export function water(env, { size = 4000, y = 0, deep = [.01, .05, .07], shallow = [.05, .2, .2], scale = 1, seg = 1, waves = 0, opacity = 1, flow = [1, .6] } = {}) {
  const S = env.E.sky ? SKIES[env.E.sky] : null;
  const hor = new THREE.Color(...env.look.fogC), zen = S ? new THREE.Color(...S.zen).multiplyScalar(env.E.gain || 1) : hor.clone();
  const m = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: { tW: { value: tex('water_n', { srgb: false }) }, tNoise: { value: tex('noise', { srgb: false }) }, uTime: U.uTime, uSunD: { value: env.dir }, uSunC: { value: env.sunC.clone().multiplyScalar(env.E.I) },
      uHor: { value: hor }, uZen: { value: zen }, uDeep: { value: new THREE.Color(...deep) }, uShal: { value: new THREE.Color(...shallow) }, uK: { value: new THREE.Vector4(scale, waves, opacity, env.E.I * .3 + .05) }, uFlow: { value: new THREE.Vector2(...flow) } },
    vertexShader: `uniform float uTime; uniform vec4 uK; varying vec3 vW;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y+=uK.y*(sin(w.x*.08+uTime)+sin(w.z*.11+uTime*1.3)*.7); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tW,tNoise; uniform float uTime; uniform vec3 uSunD,uSunC,uHor,uZen,uDeep,uShal; uniform vec4 uK; uniform vec2 uFlow; varying vec3 vW;
      void main(){ vec3 V=cameraPosition-vW; float L=length(V); V/=L; vec2 p=vW.xz/uK.x; vec2 f=uFlow*uTime;
        vec2 n=(texture2D(tW,p*.05+f*.02).xy-.5)+(texture2D(tW,p*.13-f.yx*.03).xy-.5)*.8+(texture2D(tW,p*.011+f*.008).xy-.5)*1.2;
        n*=mix(.42,.12,smoothstep(20.,700.,L/uK.x));
        vec3 N=normalize(vec3(n.x,1.,n.y)); float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
        vec3 R=reflect(-V,N); R.y=abs(R.y);
        vec3 sky=mix(uHor,uZen,pow(R.y,.5));
        float nz=texture2D(tNoise,p*.004).r;
        vec3 body=mix(uDeep,uShal,clamp(nz*.8+(n.x)*.5,0.,1.))*uK.w*2.;
        float s=max(dot(R,uSunD),0.);
        vec3 c=mix(body,sky,min(fr,.85))+uSunC*(pow(s,900.)*8.+pow(s,120.)*.12);
        gl_FragColor=vec4(c,mix(uK.z,1.,fr)); }`,
  });
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = y; return mesh;
}
