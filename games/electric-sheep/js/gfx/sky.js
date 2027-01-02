// Real-time flight down a canyon of towers.
import * as THREE from './three.js';
import { cached, assetUrl, aniso, tex } from './assets.js';
import { COMMON, POM } from './glsl.js';
import { SURFACE } from './surface.js';
import { bevelBlock, cityKit, wasteKit, boulder, Scatter } from './clutter.js';
import { Model, loadModel } from './model.js';
import { glowSprite } from './fx.js';
import { rng } from '../../core/rng.js';
import { T, F } from '../../core/tuning.js';

const U = v => ({ value: v });
const V3 = a => new THREE.Vector3(...a);
const TIMES = {
  day: { top: [0.17, 0.18, 0.21], hor: [0.6, 0.46, 0.33], sun: [1, 0.8, 0.6], k: 2.4, win: 0.8, fog: 0.0019, amb: 0.3, lit: 0.06, neon: 1.2, key: [14, 10.5, 7], fill: [0.6, 0.62, 0.75], low: [0.2, 0.14, 0.08], rays: 0.35 },
  dusk: { top: [0.07, 0.07, 0.15], hor: [0.85, 0.4, 0.2], sun: [1, 0.55, 0.3], k: 2.4, win: 1.6, fog: 0.0022, amb: 0.16, lit: 0.16, neon: 1.8, key: [13, 5.6, 2.5], fill: [0.45, 0.42, 0.68], low: [1, 0.5, 0.25], rays: 0.55 },
  night: { top: [0.008, 0.01, 0.025], hor: [0.1, 0.07, 0.1], sun: [0.5, 0.6, 1], k: 0.6, win: 2.6, fog: 0.0034, amb: 0.06, lit: 0.2, neon: 2.4, key: [0.4, 0.5, 0.9], fill: [0.1, 0.11, 0.18], low: [1.6, 0.7, 0.4], rays: 0.25 },
  waste: { top: [0.22, 0.21, 0.21], hor: [0.5, 0.43, 0.36], sun: [1, 0.85, 0.7], k: 2.2, win: 0, fog: 0.0017, amb: 0.3, lit: 0, neon: 0, key: [5.6, 4.7, 3.8], fill: [0.4, 0.38, 0.4], low: [0.16, 0.13, 0.1], rays: 0.22 },
};
const SUN = 'normalize(vec3(-.5,.12,-.85))';
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const NEON = [[1, 0.25, 0.4], [0.2, 0.8, 1], [1, 0.6, 0.15], [0.65, 0.35, 1]];

// Haze that thickens toward the street and glows toward the sun.
const HAZE = /* glsl */`
uniform vec3 uHor, uSunC; uniform float uFogD, uFloor;
vec3 haze(vec3 c, vec3 p){
  vec3 d=p-cameraPosition; float dist=length(d); d/=max(dist,1e-3);
  float low=exp(-max(p.y-uFloor,0.)*.02);
  float f=1.-exp(-dist*uFogD*(.8+.9*low));
  float s=max(dot(d,${SUN}),0.);
  c=mix(c,uHor+uSunC*(pow(s,6.)*.35+pow(s,40.)*.3),f);
  return (any(isnan(c))||any(isinf(c)))?vec3(0.):clamp(c,0.,40.);
}`;

const TOWER_V = /* glsl */`
in vec4 aB; // seed, kind, lit share, trim
out vec3 vP; out vec3 vN; out vec2 vUv; out vec3 vL; out vec3 vS; out vec4 vB;
#ifdef BEVEL
in vec3 aIn;
#endif
void main(){
  vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vS=s; vL=(position+vec3(.5,0.,.5))*s; vB=aB; vUv=uv;
#ifdef BEVEL
  // a chamfer of fixed width, whatever the size of the block
  float b=min(.12,min(s.x,min(s.y,s.z))*.2);
  vL-=sign(position-vec3(0,.5,0))*aIn*b;
#endif
  vec4 w=modelMatrix*vec4(instanceMatrix[3].xyz+vL-vec3(.5,0.,.5)*s,1.); vP=w.xyz; vN=normal;
  gl_Position=projectionMatrix*viewMatrix*w; }`;

// Metal/rough PBR for the city and the land, on the same BRDF as everything else.
// Materials come in arrays: albedo, normal x, y with roughness, and height.
const PBR = HAZE + SURFACE + /* glsl */`
uniform highp sampler2DArray tAlb, tDat, tHgt; uniform vec3 uKey, uAmb, uBounce, uL;
struct Surf { vec3 alb; vec3 n; float rough; };
Surf surf(vec2 uv, float layer){
  vec3 q=vec3(uv.x,-uv.y,layer), d=texture(tDat,q).rgb; vec2 t=d.xy*2.-1.;
  return Surf(texture(tAlb,q).rgb,vec3(t,sqrt(max(1.-dot(t,t),.05))),d.z);
}
#if defined(IMPLICIT)
// nothing here moves the lookup or cuts pixels away, so the hardware can choose the mip
#define surfG(uv,layer,dx,dy) surf(uv,layer)
#define wearG(uv,dx,dy) texture(tWear,uv).rgb
#else
Surf surfG(vec2 uv, float layer, vec2 dx, vec2 dy){
  vec3 q=vec3(uv.x,-uv.y,layer); dx.y=-dx.y; dy.y=-dy.y;
  vec3 d=textureGrad(tDat,q,dx,dy).rgb; vec2 t=d.xy*2.-1.;
  return Surf(textureGrad(tAlb,q,dx,dy).rgb,vec3(t,sqrt(max(1.-dot(t,t),.05))),d.z);
}
vec3 wearG(vec2 uv, vec2 dx, vec2 dy){ return textureGrad(tWear,uv,dx,dy).rgb; }
#endif
// For lookups made only where they are needed.
float lodOf(float px, float size){ return max(0.,log2(px/size*512.)); }
Surf surfL(vec2 uv, float layer, float lod){
  vec3 q=vec3(uv.x,-uv.y,layer), d=textureLod(tDat,q,lod).rgb; vec2 t=d.xy*2.-1.;
  return Surf(textureLod(tAlb,q,lod).rgb,vec3(t,sqrt(max(1.-dot(t,t),.05))),d.z);
}
#ifdef IMPLICIT
#define surfB(uv,layer,dx,dy,lod) surfL(uv,layer,lod)
#else
#define surfB(uv,layer,dx,dy,lod) surfG(uv,layer,dx,dy)
#endif
float hgt(vec2 uv, float layer, float lod){ return textureLod(tHgt,vec3(uv.x,-uv.y,layer),lod).r; }
Surf blend(Surf a, Surf b, float k){ return Surf(mix(a.alb,b.alb,k),normalize(mix(a.n,b.n,k)),mix(a.rough,b.rough,k)); }
// Light from the sky probe, in the colour balance of the hour.
vec3 skyFill(vec3 n){ return uAmb*shIrr(n); }
vec3 pbr(vec3 p, vec3 n, vec3 alb, float rough, float metal, float ao, float sun, vec3 amb, vec3 bounce){
  vec3 v=normalize(cameraPosition-p); float nv=clamp(dot(n,v),1e-3,1.), nl=sat(dot(n,uL));
  vec3 f0=mix(vec3(.04),alb,metal), dif=alb*(1.-metal);
  vec3 c=uKey*sun*(dif*nl/PI+min(specGGX(n,v,uL,max(rough,.12),f0),vec3(4.)));
  c+=dif*amb*ao+envAt(reflect(-v,n),rough)*envBRDF(f0,rough,nv)*ao;
  c+=(dif+f0*.5)*bounce*sat(.6-.5*n.y);
  return c;
}
// Joints between panels: x is the groove, yz the tilt of its bevelled lips.
vec3 joints(vec2 p, vec2 size, float w, float px){
  vec2 q=(fract(p/size+.5)-.5)*size, a=abs(q); float aa=max(px,w*.5), k=min(1.,w*2.5/aa);
  vec2 g=(1.-smoothstep(vec2(w-aa*.5),vec2(w+aa*.5),a))*k;
  vec2 lip=(1.-smoothstep(vec2(w),vec2(w*3.+aa),a))*sign(q)*k;
  return vec3(max(g.x,g.y),-lip);
}
`;

const TOWER_F = PBR + /* glsl */`
in vec3 vL; in vec3 vS; in vec4 vB;
uniform float uWin, uNeon, uT;
vec3 hue(float h){ return h<.3?vec3(1.,.25,.35):h<.55?vec3(.2,.8,1.):h<.8?vec3(1.,.6,.15):vec3(.7,.35,1.); }
// Raking sun on the upper floors, sky fill, and the glow of the streets below.
vec3 lit(Surf m, vec3 n, float metal, float ao, float self){
  float sun=smoothstep(-30.,15.,vP.y+25.*(vnoise(vP.xz*.02+vB.x)-.5)), up=vP.y+90.;
  vec3 amb=skyFill(n)*mix(.35,1.,smoothstep(0.,110.,up));
  return pbr(vP,n,m.alb,m.rough,metal,ao,sun*ao*self,amb,uBounce*exp(-up*.025));
}

// The face being drawn, measured in metres across and up.
float gKind, gW, gTop, gSeed, gLod, gD; vec2 gCell, gOff; vec4 gAd; // gAd: centre, half size of a painted hoarding
float bandAt(vec2 f){ return step(mod(floor(f.y/gCell.y)+floor(gSeed*5.),12.),.5); }
float adAt(vec2 f){ vec2 d=abs(f-gAd.xy)-gAd.zw; return step(max(d.x,d.y),0.)*step(.5,gAd.z); }
float solidAt(vec2 f){ return max(max(bandAt(f),adAt(f)),max(step(gTop-f.y,4.),step(min(f.x,gW-f.x),1.2))); }
float pomH(vec2 f){
#ifdef TRIM
  return hgt(f/gCell,gKind,gLod);
#else
  float y=fract(f.y/gCell.y), edge=min(f.x,gW-f.x), top=gTop-f.y;
  float h;
  if(adAt(f)>.5) h=.7;
  else if(top<4.) h=top<.5?.8:top<1.6?1.:top<3.2?.72:.95;               // cornice
  else if(bandAt(f)>.5) h=y>.8||y<.12?1.:.78;                              // belt course
  else if(edge<1.2) h=y<.22?1.:.8;                                         // quoins at the corners
  else h=hgt(f/gCell/8.+gOff,gKind,gLod);
  // the neighbouring face is cut back as far, so corners follow the profile
  return edge<(1.-h)*gD||top<(1.-h)*gD*.5?0.:h;
#endif
}
${POM}

void main(){
  vec3 n=normalize(vN); float seed=vB.x, kind=floor(vB.y+.5);
  vec3 an=abs(n);
  bool sx=an.x>an.z&&an.x>an.y, flat_=an.y>=an.x&&an.y>=an.z; float u=sx?vL.z:vL.x, W=sx?vS.z:vS.x;
  vec3 T=sx?vec3(0,0,1):vec3(1,0,0), B=flat_?vec3(0,0,1):vec3(0,1,0); mat3 tbn=mat3(T,B,n);
  vec3 V=normalize(cameraPosition-vP), rd=-V; vec2 rt=vec2(dot(rd,T),dot(rd,B)); float cs=max(dot(n,V),.02);
  vec2 lt=vec2(dot(uL,T),dot(uL,B)); float lc=dot(n,uL);
  vec2 cell=vec2(W/max(1.,floor(W/3.25)),3.25);
  vec2 f0=flat_?vP.xz:vec2(u,vL.y), fdx=dFdx(f0), fdy=dFdy(f0);
  float px=max(length(fdx),length(fdy)), pxn=min(length(fdx),length(fdy));
  vec2 fw=fwidth(f0/cell); float far=smoothstep(.2,.7,max(fw.x,fw.y));
  float face=sx?sign(n.x):sign(n.z)*2.;
  vec3 c;
#ifdef TRIM
  { // plant rooms and masts in sheet metal, piers and ledges in concrete
    bool metal=min(vS.x,vS.z)<9.&&min(vS.x,vS.z)>1.5||max(vS.x,vS.z)<1.;
    gKind=metal?4.:3.; gCell=vec2(metal?4.5:9.); gLod=max(0.,log2(pxn/gCell.x*512.));
    vec2 f=f0; float self=1., cav=1.;
#if POM_STEPS>0
    float D=(metal?.08:.12)*smoothstep(1.,3.,.1/pxn)*(1.-smoothstep(RELIEF_FAR*.3,RELIEF_FAR*.5,length(vP-cameraPosition)));
#else
    float D=0.;
#endif
    if(D>0.&&max(an.x,max(an.y,an.z))>.98){ Pom pm=pomMarch(f,rt,max(cs,.2),D,0.,1e9); f=pm.uv; cav=mix(1.,.75,pm.z);
      if(lc>.05) self=pomShadow(pm,lt*D/max(lc,.25)); }
    Surf m=surfG(f/gCell,gKind,fdx/gCell,fdy/gCell); m.alb*=.7+.6*fract(seed*3.7);
    vec3 wr=wearG(f/vec2(14.,30.)+seed,fdx/14.,fdy/14.);
    vec3 j=joints(f+seed,metal?vec2(1.5,2.4):vec2(3.2,1.6),.03,px);
    // rubbed chamfers, rust and rain streaks
    float cham=1.-smoothstep(.75,.99,max(an.x,max(an.y,an.z)));
    float wear=sat(cham*1.5+(wr.r-.5)*1.6-.2);
    float streak=flat_?0.:smoothstep(.5,.8,wr.b)*.5;
    m.alb*=(1.-j.x*.6)*(1.-streak*.5)*(.85+.3*wr.r);
    m.alb=mix(m.alb,metal?vec3(.5):m.alb*1.5,wear*.6);
    m.rough=clamp(m.rough+(wr.r-.5)*.3+wr.g*.2-wear*.2,.1,1.);
    if(metal){ float rust=smoothstep(.55,.75,wr.b*.6+wr.r*.5); m.alb=mix(m.alb,vec3(.2,.09,.04),rust*.7); m.rough=mix(m.rough,.85,rust); wear=max(wear,-rust); 
      c=lit(m,normalize(tbn*normalize(m.n+vec3(j.yz*.5,0.))),.7*(1.-rust)+wear*.3,cav,self); }
    else c=lit(m,normalize(tbn*normalize(m.n+vec3(j.yz*.5,0.))),0.,cav,self);
  }
#else
  if(flat_){
    vec2 e=min(vL.xz,vS.xz-vL.xz); float ed=min(e.x,e.y), rim=1.-smoothstep(.6,1.,ed);
    Surf m=surfG(f0/9.,mix(5.,3.,step(.5,rim)),fdx/9.,fdy/9.);
    vec3 wr=wearG(f0/23.,fdx/23.,fdy/23.);
    vec3 j=joints(f0,vec2(4.),.05,px);
    vec2 dc=floor(f0/9.); float dh=hash12(dc+seed);
    vec4 d=dh<.4?decal(dh<.25?4.:6.,fract(f0/9.),clamp(log2(px/9.*256.),0.,6.)):vec4(0.);
    m.alb=mix(m.alb*(.8+.4*wr.r)*(1.-j.x*.5),d.rgb,d.a*.7);
    float wet=smoothstep(.55,.7,wr.r)*(1.-rim); m.rough=mix(m.rough,.2,wet*.7); m.alb*=1.-wet*.3;
    c=lit(m,normalize(tbn*normalize(m.n+vec3(j.yz*.4,0.))),0.,min(1.,mix(.5,1.,smoothstep(.8,4.,ed))+rim*.5),1.);
  } else {
    gKind=kind; gW=W; gTop=vS.y; gSeed=seed; gCell=cell; gOff=floor(vec2(seed*8.,seed*13.))/8.;
    vec2 sc=1./(cell*8.);
    gLod=max(0.,log2(pxn*sc.y*512.));
    // some faces looking down the avenue carry a hoarding pasted over the windows
    float ah=hash12(vec2(seed*7.1,face));
    gAd=vec4(0.);
    if(ah<.4&&face>1.5&&W>16.&&vS.y>50.){ float s=min(W*.3,9.); gAd=vec4(W*(.35+.3*fract(ah*31.)),clamp(95.-(vP.y-vL.y)+fract(ah*17.)*20.,s+4.,vS.y-s-6.),s*.7,s); }
#if POM_STEPS>0
    float D=(kind<.5?.9:kind<1.5?.7:1.)*smoothstep(1.5,5.,1./pxn)*(1.-smoothstep(RELIEF_FAR*.6,RELIEF_FAR,length(vP-cameraPosition)));
#else
    float D=0.;
#endif
    gD=D;
    Pom pm=Pom(f0,0.,0.,true); float self=1.;
    if(D>0.){
      // where the ray leaves the block past a corner or over the roof
      float tu=rt.x>0.?(W-u)/max(rt.x,1e-4):u/max(-rt.x,1e-4), tv=rt.y>0.?(vS.y-vL.y)/max(rt.y,1e-4):1e9;
      float cc=max(cs,.12);
      pm=pomMarch(f0,rt,cc,D,0.,max(min(tu,tv),0.));
      if(!pm.hit) discard;
      if(lc>.05) self=mix(.15,1.,pomShadow(pm,lt*D/max(lc,.2)));
    }
    vec2 f=pm.uv, q=f/cell, id=floor(q), uv=q/8.+gOff;
    Surf m=surfG(uv,kind,fdx*sc,fdy*sc);
    float tv=hash12(vec2(seed,9.));
    vec3 warm=(tv<.33?vec3(1.25,.9,.75):tv<.66?vec3(.85,.95,1.1):vec3(1.05,1.,.92))*(.6+.8*hash12(vec2(seed,3.)));
    vec3 wr=wearG(f/vec2(40.,90.)+seed,fdx/vec2(40.,90.),fdy/vec2(40.,90.));
    vec3 wr2=far<.9?textureLod(tWear,f/7.+seed*.3,lodOf(px,7.)).rgb:vec3(.5,0.,.5);
    float grime=(.7+.5*fbm(vec2(f.x*.15+seed*40.,f.y*.04)))*(1.-.35*smoothstep(.5,.85,wr.b));
    float top=vS.y-f.y, edge=min(f.x,W-f.x);
    // the window grid each facade texture was painted on, in its 1024 pixels
    vec4 gr=kind<.5?vec4(128.,25.,40.,112.):kind<1.5?vec4(85.,3.,50.,107.):vec4(64.,16.,33.,116.);
    vec2 tx=fract(uv)*1024.; tx.y=1024.-tx.y;
    vec2 cp=mod(tx,vec2(gr.x,128.)), aa=max(fw*128.,vec2(1.5));
    vec2 lo=vec2(gr.y,gr.z), hi=vec2(gr.x-gr.y,gr.w);
    vec2 mk=smoothstep(lo-aa,lo+aa,cp)*(1.-smoothstep(hi-aa,hi+aa,cp));
    vec2 wf=clamp((cp-lo)/(hi-lo),0.,1.);
    // blank corners and a blank band every dozen floors
    float band=bandAt(f), ad=adAt(f);
    float solid=max(max(band,ad),max(step(top,4.),step(edge,1.2)));
    float h=D>0.?1.-pm.z:hgt(uv,kind,gLod);
    // a ray stopped on the jamb of a window sees masonry, not glass
    float jamb=D>0.?smoothstep(.2,.4,h)*mk.x*mk.y:0.;
    float win=mk.x*mk.y*(1.-solid)*(1.-jamb);
    Surf bare=m; if(solid>0.||jamb>0.) bare=surfL(f/9.,3.,lodOf(sqrt(px*pxn),9.));
    vec2 wid=floor(q*vec2(1024./gr.x/8.,1.));
    vec2 run=vec2(floor(wid.x/(kind<.5?1.:3.)),wid.y);
    float fh=hash12(vec2(id.y+seed*91.,face));
    float rh=hash13(vec3(run+seed*57.,face));
    float on=step(rh,vB.z*1.6)*step(.35,fh);
    float wh=hash12(wid*1.7+seed+face);
    vec3 wc=mix(vec3(1.,.62,.3),vec3(.6,.8,1.),step(.82,fract(fh*7.+wh*.15)))*(.35+1.*fract(rh*13.))*(.75+.4*wh);
    float inner=mix(1.,.4,wf.y)*(1.-.8*(1.-smoothstep(.02,.06,abs(wf.x-.5))));
#ifdef DETAIL
    if(win>.01&&far<.9){ // a room behind the glass
      vec2 ws=(hi-lo)/128.*cell; vec3 o=vec3((vec2(wf.x,1.-wf.y)-.5)*ws,0.), d=vec3(rt,cs);
      vec3 bx=vec3(ws.x*.5+.6,1.5,4.);
      vec2 tt=(sign(d.xy)*bx.xy-o.xy)/(d.xy+1e-5*sign(d.xy)+1e-6);
      float t=min(min(tt.x,tt.y),bx.z/cs); vec3 hp=o+d*t;
      float room=t==tt.y?(d.y>0.?1.5:.35):t==tt.x?.75:1.;
      room*=mix(1.1,.55,hp.z/bx.z);
      room*=.7+.5*step(.5,hash12(floor(hp.xy*vec2(1.2,1.5))+wid));           // furniture against the walls
      room+=step(tt.y,t)*step(0.,d.y)*(1.-smoothstep(.3,.8,length(hp.xz-vec2(0.,2.))))*1.5; // ceiling lamp
      inner=room*(1.-.8*(1.-smoothstep(.02,.06,abs(wf.x-.5))));
    }
#endif
    inner*=mix(1.,.3,step(wf.y,.2+.3*fract(wh*5.))*step(.5,fract(wh*11.)));
    inner*=mix(1.,.25,step(wf.x,.33)*step(.65,fract(wh*17.)));
    // far off the windows dissolve into their average
    float cover=(hi.x-lo.x)*(hi.y-lo.y)/(gr.x*128.);
    vec3 glow=mix(wc*on*win*inner,vec3(1.,.65,.38)*vB.z*cover*.5*(1.-solid),far);
    float ledge=mix(1.,.55,band*(1.-smoothstep(0.,.25,fract(q.y))));
    // coated glazing, each pane hung a little out of true
    float glass=mix(win,cover,far)*(1.-solid);
    // weather in the hollows, pale rubbed arrises
    float worn=smoothstep(.85,1.,h)*smoothstep(.35,.7,wr2.r)*(1.-solid);
    m.alb=m.alb*warm*grime*(1.+worn*.5);
    m.alb=mix(m.alb,bare.alb*warm*grime*.8,jamb);
    m.alb=mix(m.alb,mix(vec3(.16,.19,.22),vec3(.26,.22,.17),tv)*(.7+.6*wh),win);
    m.n=normalize(m.n+vec3(vec2(wh,fract(wh*7.))-.5,0.)*.08*win);
    m.rough=mix(clamp(m.rough+(wr2.r-.5)*.3,.1,1.),.08+.25*smoothstep(.4,.8,wr2.r)+wr2.g*.3,win);
    vec3 j=joints(f,vec2(cell.x,1.625),.04,px);
    Surf wall=Surf(bare.alb*1.2*warm*grime*ledge*(1.-j.x*.5),normalize(bare.n+vec3(j.yz*.5,0.)),bare.rough);
    if(D>0.&&solid>.5){ // the profile of cornices and quoins
      float e=.06; vec2 g=vec2(pomH(f+vec2(e,0.))-pomH(f-vec2(e,0.)),pomH(f+vec2(0.,e))-pomH(f-vec2(0.,e)));
      wall.n=normalize(wall.n-vec3(clamp(g,-1.,1.)*1.5,0.)); }
    // decals: leaks under the cornice, cracks and stencils on blank wall, hoardings
    float flip=sx?sign(n.x):-sign(n.z); // keep lettering the right way round
    vec4 dc=vec4(0.); float emit=0.;
    if(ad>.5){
      vec2 a=(f-gAd.xy)/gAd.zw*.5; a.x*=-flip; a+=.5;
      float which=floor(fract(ah*53.)*4.);
      dc=decal(which,vec2(.17+a.x*.66,.04+a.y*.92),clamp(log2(px/(gAd.w*2.)*236.),0.,6.));
      vec2 fr=abs(a-.5); float frame=step(.47,max(fr.x,fr.y));
      wall.alb=mix(vec3(.05),wall.alb,frame); dc.a*=1.-frame; dc.rgb*=.75; emit=.12+.25*a.y;
    } else if(far<.8){
      vec2 g=vec2(f.x/9.,f.y/13.), gi=floor(g); float dh=hash13(vec3(gi+seed*13.,face));
      float lod=clamp(log2(px/9.*256.),0.,6.);
      if(top<16.&&top>3.){ vec2 a=vec2(fract(f.x/8.),1.-(top-3.)/13.); if(hash12(vec2(floor(f.x/8.),seed+face))<.6) dc=decal(5.,a,lod); }
      else if(dh<.3){ vec2 a=fract(g); a.x=flip>0.?1.-a.x:a.x;
        float which=dh<.1?5.:dh<.18?4.:dh<.24?6.:dh<.27?7.:(fract(dh*977.)<.5?8.:11.);
        dc=decal(which,a,lod); if(which>7.5) dc.a*=solid; else dc.a*=1.-win; }
    }
    m=blend(m,wall,solid);
    m.alb=mix(m.alb,dc.rgb,dc.a*.85); m.rough=mix(m.rough,.6,dc.a*.7);
    m.rough=mix(m.rough,mix(.8,.3,cover),far);
    float ao=mix(mix(.55+.45*smoothstep(.3,.9,h),.5+.5*wf.y,win),1.-cover*.2,far);
    if(solid>.5) ao=D>0.?mix(1.,.6,pm.z):1.;
    c=lit(m,normalize(tbn*m.n),glass*(kind>.5&&kind<1.5?.9:.6),ao,self);
    c+=glow*uWin+dc.rgb*dc.a*emit*uNeon*.5;
    // a line of light under some crowns, and strips climbing some corners
    if(vB.w>.6) c+=hue(fract(vB.w*7.))*uNeon*.8*((1.-smoothstep(.15,.4,abs(top-2.5)))+.12*exp(-abs(top-2.5)*.6));
    else if(vB.w>.45) c+=hue(fract(vB.w*11.))*uNeon*.7*(1.-smoothstep(.1,.35,edge))*(.4+.6*smoothstep(.3,.6,fract(vL.y/30.+uT*.2)));
  }
#endif
  o=vec4(haze(c,vP),1.);
}`;

const GROUND_F = PBR + /* glsl */`
uniform float uNight, uT;
void main(){
  vec2 p=vP.xz; float n=fbm(p*.02);
  vec2 g=(fract(p/55.+.5)-.5)*55., ag=abs(g); float d=27.5-max(ag.x,ag.y);
  float road=1.-smoothstep(4.,6.,d);
  Surf m=blend(surf(p/14.,3.),surf(p/10.,5.),road);
  vec3 wr=texture(tWear,p/60.).rgb;
  float wet=smoothstep(.45,.6,fbm(p*.05+3.))*road; m.rough=mix(m.rough,.15,wet); m.alb*=(.6+.8*n)*mix(1.,.6,wet)*(.8+.4*wr.r);
  bool ax=ag.x>ag.y; float along=ax?p.y:p.x, across=27.5-(ax?ag.x:ag.y), side=sign(ax?g.x:g.y);
  // worn lane paint and crossings
  float cross_=27.5-min(ag.x,ag.y), paint=(1.-smoothstep(.1,.25,across))*step(.5,fract(along/8.));
  paint=max(paint,step(7.,cross_)*step(cross_,10.)*step(.5,fract(across/1.4))*road);
  m.alb=mix(m.alb,vec3(.4,.38,.33),paint*smoothstep(.3,.6,wr.r)*.7);
  vec3 c=pbr(vP,normalize(vec3(m.n.x,m.n.z,m.n.y)),m.alb,m.rough,0.,1.,.25,skyFill(vec3(0,1,0))*.4,vec3(0.));
  float st=floor(((ax?p.x:p.y)+27.5)/55.)+(ax?0.:100.);
  float run=(along+uT*14.*side)/16.;
  float on=step(.75,hash12(vec2(floor(run),st+side*.5)));
  vec2 q=vec2((fract(run)-.5)*16.,across-2.);
  float car=on*exp(-dot(q*vec2(.5,1.1),q*vec2(.5,1.1)));
  vec2 lq=vec2((fract(along/18.)-.5)*18.,across-4.5);
  float lamp=exp(-dot(lq,lq)*.15);
  float busy=.3+hash12(vec2(st,1.));
  c+=(m.alb*8.+.3)*vec3(1.,.55,.25)*(road*.06+lamp*.3)*uNight*busy+(side>0.?vec3(1.,.15,.08):vec3(1.,.85,.65))*car*uNight*2.5;
  o=vec4(haze(c,vP),1.); }`;

// A ring of light with a soft halo, drawn on one quad.
const GATE_F = /* glsl */`
uniform vec3 uCol; uniform float uK, uT; varying vec2 vU;
void main(){
  float r=length(vU)*1.6, d=abs(r-1.), a=atan(vU.y,vU.x+1e-5);
  float core=1.-smoothstep(.012,.03,d);
  float halo=exp(-d*16.)*.3+exp(-d*5.)*.04;
  float seg=step(.35,fract(a*1.9099+uT*.4))*(1.-smoothstep(.008,.02,abs(r-1.12)));
  float tick=step(.8,fract(a*7.639-uT*.2))*(1.-smoothstep(.02,.04,abs(r-.9)))*.5;
  float fill=smoothstep(.7,1.,r)*step(r,1.)*.05;
  gl_FragColor=vec4(uCol*(core*1.6+halo+seg*.8+tick+fill)*uK*(1.-smoothstep(1.3,1.6,r)),1.); }`;

// Neon signs, lettered once into an atlas: eight upright words.
const WORDS = ['HOTEL', 'MARS', 'ROSEN', 'BUSTER', 'PETS', 'MOODS', 'OPERA', 'BAR'];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 14;
  WORDS.forEach((w, i) => {
    const cx = i * 128 + 64, step = Math.min(110, 440 / w.length), y0 = 256 - step * (w.length - 1) / 2;
    x.lineWidth = 5; x.strokeRect(i * 128 + 14, 14, 100, 484);
    x.font = `600 ${Math.round(step * 1.05)}px Cond, 'Arial Narrow', sans-serif`;
    [...w].forEach((ch, j) => { x.fillText(ch, cx, y0 + j * step); x.fillText(ch, cx, y0 + j * step); });
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Barren hills either side of a dead highway, with the sun's shadow baked per vertex.
const WL = new THREE.Vector3(-0.8, 0.32, -0.35).normalize();
const roadX = z => 14 * Math.sin(z * 0.004);
function badlands(len, seed, fx) {
  const hsh = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    return (hsh(i, j) * (1 - f) + hsh(i + 1, j) * f) * (1 - g) + (hsh(i, j + 1) * (1 - f) + hsh(i + 1, j + 1) * f) * g; };
  const ridge = (x, y, o) => { let s = 0, a = 0.5, w = 1; for (let k = 0; k < o; k++) { let n = 1 - Math.abs(vn(x, y) * 2 - 1); n *= n * w; w = Math.min(1, n * 2); s += n * a; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 5.3; a *= 0.5; } return s; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x, z, o = 6) => {
    const ax = Math.abs(x - roadX(z));
    const roll = (vn(x * 0.012, z * 0.012) * 0.7 + vn(x * 0.04, z * 0.04) * 0.3) * 9 * ss(8, 60, ax);
    const hills = ridge(x * 0.0035 + 11, z * 0.0035, o) * (45 + 170 * ss(60, 600, ax)) * ss(45, 220, ax);
    return -26 + roll + hills;
  };
  const k = fx < 0.7 ? 0.6 : 1, nx = Math.round(200 * k), nz = Math.round(len / 8 * k);
  const g = new THREE.PlaneGeometry(1, 1, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position, sh = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, x = Math.sign(u) * (Math.abs(u) * 400 + u * u * 800), z = 200 - (0.5 - p.getZ(i)) * (len + 200), y = height(x, z);
    p.setXYZ(i, x, y, z);
    let s = 1;
    for (let d = 12; d < 260; d *= 1.6) s = Math.min(s, Math.max(0, 0.5 + (y + WL.y * d - height(x + WL.x * d, z + WL.z * d, 4)) / (d * 0.12)));
    sh[i] = s;
  }
  g.setAttribute('aS', new THREE.BufferAttribute(sh, 1)); g.computeVertexNormals(); return { g, height };
}


const WASTE_V = /* glsl */`
in float aS; out vec3 vP; out vec3 vN; out vec2 vUv; out float vSh; out vec4 vO;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal; vSh=aS; vO=vec4(0.);
#ifdef USE_INSTANCING
  p=instanceMatrix*p; n=mat3(instanceMatrix)*n; vSh=1.; vO=vec4(instanceMatrix[3].xyz,length(instanceMatrix[1].xyz));
#endif
  vP=p.xyz; vN=normalize(n); vUv=uv; gl_Position=projectionMatrix*viewMatrix*p; }`;

const WASTE_F = PBR + /* glsl */`
in float vSh; in vec4 vO;
float gLod, gK;
#ifdef USE_INSTANCING
float pomH(vec2 uv){ return hgt(uv/gK,1.,gLod); }
#else
const mat2 ROT=mat2(.8,.6,-.6,.8);
float pomH(vec2 p){ return hgt(ROT*p/47.,0.,gLod+.5); }
#endif
${POM}
void main(){
  vec3 n0=normalize(vN); vec2 p=vP.xz;
  vec3 V=normalize(cameraPosition-vP), rd=-V; float cs=dot(n0,V);
  float dist=length(vP-cameraPosition), near=1.-smoothstep(120.,500.,dist);
  vec3 bw=pow(abs(n0),vec3(4.)); bw/=bw.x+bw.y+bw.z;
  vec3 dpx=dFdx(vP), dpy=dFdy(vP); float px=max(length(dpx),length(dpy)), pxn=max(min(length(dpx),length(dpy)),1e-4);
  float self=1., ao=1.;
#ifdef USE_INSTANCING
  // boulders: relief marched in the plane the stone mostly faces, and cut into its outline
  gK=clamp(vO.w*1.6,2.,8.); gLod=max(0.,log2(pxn/gK*512.));
  bool ax=bw.x>bw.y&&bw.x>bw.z, ay=!ax&&bw.y>bw.z;
  vec3 T=ax?vec3(0,0,1):vec3(1,0,0), B=ay?vec3(0,0,1):vec3(0,1,0);
  vec2 f=vec2(dot(vP,T),dot(vP,B));
  float D=vO.w*.07*smoothstep(1.,4.,vO.w*.07/pxn);
  if(D>0.){
    Pom pm=pomMarch(f,vec2(dot(rd,T),dot(rd,B)),cs,D,vO.w*.9,1e9);
    if(!pm.hit) discard;
    f=pm.uv; ao=mix(1.,.65,pm.z);
    float lc=dot(n0,uL); if(lc>.05) self=mix(.2,1.,pomShadow(pm,vec2(dot(uL,T),dot(uL,B))*D/max(lc,.25)));
  }
  vec2 gx=vec2(dot(dpx,T),dot(dpx,B))/gK, gy=vec2(dot(dpy,T),dot(dpy,B))/gK;
  Surf s=surfG(f/gK,1.,gx,gy);
  vec3 wr=textureGrad(tWear,f/13.,gx*gK/13.,gy*gK/13.).rgb;
  vec3 alb=s.alb*.7*(.8+.4*wr.r); float rough=clamp(s.rough+(wr.r-.5)*.2,.3,1.);
  // dust settles on the upper faces and drifts against the foot
  float foot=1.-smoothstep(-.1,.35,(vP.y-vO.y)/vO.w+(wr.b-.5)*.4);
  alb=mix(alb,vec3(.2,.17,.14),sat(smoothstep(.6,.95,n0.y)*.45+foot*.6)); ao*=1.-foot*.35;
  vec3 n=normalize(n0+(T*s.n.x+B*s.n.y)*1.2);
#else
  gLod=max(0.,log2(pxn/47.*512.));
  vec2 q=p;
  float D=.6*smoothstep(1.5,5.,.6/pxn)*smoothstep(.08,.3,cs);
  if(D>0.){
    Pom pm=pomMarch(p,rd.xz,max(cs,.25),D,0.,1e9); q=pm.uv; ao=mix(1.05,.8,pm.z);
    float lc=max(dot(n0,uL),.05); self=mix(.5,1.,pomShadow(pm,uL.xz*D/max(lc,.3)));
  }
  Surf big=surf(q/230.,2.), mid=surf(ROT*q/47.,0.), g=mid;
  float fp=sqrt(px*pxn);
  if(near>0.) g=blend(mid,surfB(q/11.,0.,dpx.xz/11.,dpy.xz/11.,lodOf(fp,11.)),.5*near);
  float d1=fbm(q*.02);
  float steep=1.-smoothstep(.82,.96,n0.y+(luma(big.alb)-.13)*1.5);
  ao=mix(ao,1.,steep); self=mix(self,1.,steep);
  g.alb*=clamp(luma(big.alb)/.13,.6,1.5)*(.7+.6*d1);
  vec3 gn=vec3(g.n.x+big.n.x*.6,0.,g.n.y+big.n.y*.6), alb=g.alb; float rough=g.rough;
  if(steep>0.){
    float wx=bw.x/max(bw.x+bw.z,1e-3), rl=lodOf(fp,40.);
    Surf ra=surfL(vP.zy/40.,1.,rl), rb=surfL(vP.xy/40.,1.,rl), rk=blend(rb,ra,wx);
    alb=mix(alb,rk.alb*(.8+.4*d1),steep); rough=mix(rough,rk.rough,steep);
    gn=mix(gn,mix(vec3(rb.n.x,rb.n.y,0.),vec3(0.,ra.n.y,ra.n.x),wx),steep);
  }
  vec3 n=normalize(n0+gn);
  // scorched and cracked ground
  vec2 gi=floor(q/26.); float dh=hash12(gi);
  if(dh<.35&&near>0.){ vec4 dc=decal(dh<.12?7.:dh<.24?6.:4.,(fract(q/26.)-.5)*1.3+.5,clamp(log2(px/20.*256.),0.,6.)); alb=mix(alb,dc.rgb*1.5+.02,dc.a*.6*near*(1.-steep)); }
  // what is left of a highway, half buried
  float rx=q.x-14.*sin(q.y*.004);
  if(abs(rx)<8.){
    float road=(1.-smoothstep(4.5,5.5,abs(rx)+(luma(mid.alb)-.17)*12.))*smoothstep(.3,.45,fbm(q*.02+4.));
    Surf tar=surfB(q/8.,3.,dpx.xz/8.,dpy.xz/8.,lodOf(fp,8.));
    vec3 wr=textureLod(tWear,q/17.,lodOf(fp,17.)).rgb;
    float paint=max((1.-smoothstep(.12,.25,abs(rx)))*step(.5,fract(q.y/12.)),1.-smoothstep(.1,.2,abs(abs(rx)-4.)));
    tar.alb+=vec3(.16,.12,.05)*paint*smoothstep(.3,.55,wr.r);
    tar.rough=clamp(tar.rough+(wr.r-.5)*.4,.3,1.);
    alb=mix(alb,tar.alb,road); rough=mix(rough,tar.rough,road); n=normalize(mix(n,normalize(n0+vec3(tar.n.x,0.,tar.n.y)),road));
    ao=mix(ao,1.,road*.7); self=mix(self,1.,road*.7);
  }
#endif
  vec3 c=pbr(vP,n,alb,rough,0.,ao,vSh*self,skyFill(n),uBounce*(1.-n0.y*.8));
  // the low sun rims the ridges
  c+=uSunC*pow(1.-sat(dot(n,V)),4.)*pow(sat(dot(rd,${SUN})),3.)*.25*vSh;
  o=vec4(haze(c,vP),1.); }`;

// Clutter from clutter.js. Each part carries a material; L_* name the layers of the set in use.
const CLUT_V = /* glsl */`
in vec2 aM; out vec3 vP; out vec3 vN; out vec2 vUv; out vec2 vM; out vec3 vO; out float vSeed; out vec3 vON;
void main(){
  vec4 p=instanceMatrix*vec4(position,1.); vP=p.xyz; vN=normalize(mat3(instanceMatrix)*normal); vUv=uv; vM=aM;
  float s=length(instanceMatrix[0].xyz); vO=position*s; vON=normal; vSeed=fract(sin(dot(floor(instanceMatrix[3].xz),vec2(12.9898,78.233)))*43758.5453);
  gl_Position=projectionMatrix*viewMatrix*p; }`;

const CLUT_F = PBR + /* glsl */`
in vec2 vM; in vec3 vO; in float vSeed; in vec3 vON;
uniform float uNeon;
void main(){
  vec3 n0=normalize(vN), V=normalize(cameraPosition-vP); float id=floor(vM.x+.5);
  vec3 an=abs(normalize(vON));
  bool ax=an.x>an.y&&an.x>an.z, ay=!ax&&an.y>an.z;
  vec2 f=(ax?vO.zy:ay?vO.xz:vO.xy)+vSeed*7.;
  vec2 dx=dFdx(f), dy=dFdy(f); float px=max(max(length(dx),length(dy)),1e-4);
  vec3 T=ax?vec3(0,0,1):vec3(1,0,0), B=ay?vec3(0,0,1):vec3(0,1,0);
  vec3 wr=texture(tWear,f/5.).rgb, wr2=texture(tWear,f/vec2(9.,16.)+.3).rgb;
  float layer=id<.5?L_CONC:id<2.5&&id>1.5?L_WOOD:id>8.5?L_RUST:L_METAL, k=id<.5?5.:2.5;
  Surf m=surf(f/k,layer);
  float metal=0., wear=sat(vM.y*.8+(wr.r-.5)*2.-.35)*smoothstep(.5,.1,px), l=luma(m.alb);
  vec3 tint=vSeed<.25?vec3(.32,.3,.27):vSeed<.5?vec3(.3,.1,.07):vSeed<.75?vec3(.1,.18,.2):vec3(.33,.25,.12);
  vec3 emit=vec3(0.); float thin=0.;
  if(id<.5){ vec3 j=joints(f,vec2(2.4,1.2),.02,px); m.alb*=(1.-j.x*.5)*(.8+.4*vSeed); m.n.xy+=j.yz*.5; m.alb*=1.+wear*.5; }
  else if(id<1.5){ metal=.75; vec3 j=joints(f,vec2(1.2),.015,px); m.alb*=1.-j.x*.5; m.n.xy+=j.yz*.5;
    float rust=smoothstep(.55,.8,wr2.b*.6+wr.r*.5); m.alb=mix(m.alb,vec3(.22,.1,.05),rust*.8); metal*=1.-rust; m.rough=mix(m.rough,.8,rust); }
  else if(id<2.5){ m.alb=mix(vec3(l),m.alb,.8)*WOODC*(.8+.4*vSeed); m.rough=.85; }
  else if(id<3.5){ m.alb=mix(tint*(.7+l*2.),vec3(.45),wear); metal=wear; m.rough=mix(.45,.35,wear); m.n=normalize(mix(vec3(0,0,1),m.n,.4)); }
  else if(id<4.5){ m.alb=vec3(.05)+l*.1; metal=.5; m.rough=.5; m.alb=mix(m.alb,vec3(.3),wear*.5); }
  else if(id<5.5){ // a hoarding: two posters side by side, peeling
    vec2 a=vec2(fract(vUv.x*2.),vUv.y); float w=floor(fract(vSeed*7.+step(1.,vUv.x*2.)*.37)*4.);
    vec4 d=decal(w,vec2(.17+a.x*.66,.04+a.y*.92),clamp(log2(px/6.*236.),0.,6.));
    m.alb=mix(vec3(.12,.11,.1),d.rgb*.8,d.a); m.n=vec3(0,0,1); m.rough=.6; emit=d.rgb*d.a*uNeon*(.1+.3*vUv.y); }
  else if(id<6.5){ m.alb=vec3(.2,.17,.12)*(.6+.8*vSeed)*(.5+.7*vUv.y); m.rough=.8; m.n=vec3(0,0,1); thin=1.; }
  else if(id<7.5){ m.alb=mix(tint*.6,vec3(.3,.28,.25),step(.5,fract(vO.x*1.5))*.35*step(.5,fract(vSeed*3.))); m.rough=.9; thin=.7; }
  else if(id<8.5){ m.alb=vec3(.2); emit=vec3(1.,.75,.45)*(.4+uNeon*1.5); }
  else { m.alb=mix(m.alb*RUSTC,tint,.25*step(.5,fract(vSeed*5.))); metal=.3*(1.-smoothstep(.4,.7,wr.r)); m.rough=max(m.rough,.55); }
  // grime runs down every face; gloss is never even
  float streak=ay?0.:smoothstep(.5,.85,wr2.b);
  m.alb*=(1.-streak*.4)*(.85+.3*wr.r); m.rough=clamp(m.rough+(wr.r-.5)*.3+wr.g*.2,.1,1.);
#ifdef WASTE
  m.alb=mix(m.alb,vec3(.22,.19,.15),sat(smoothstep(.5,1.,n0.y)*.5+(1.-smoothstep(0.,1.2,vO.y+(wr2.b-.5)))*.5)); // drifted dust
#endif
  vec3 n=normalize(n0+(T*m.n.x+B*m.n.y)*.8);
  float ao=mix(.6,1.,smoothstep(0.,1.5,vO.y));
#ifdef WASTE
  float sun=1.; vec3 amb=skyFill(n), bounce=uBounce;
#else
  float sun=smoothstep(-30.,15.,vP.y+25.*(vnoise(vP.xz*.02)-.5)), up=vP.y+90.;
  vec3 amb=skyFill(n)*mix(.35,1.,smoothstep(0.,110.,up)), bounce=uBounce*exp(-up*.025);
#endif
  vec3 c=pbr(vP,n,m.alb,m.rough,metal,ao,sun,amb,bounce)+emit;
  if(thin>0.) c+=uKey*sun*m.alb*thin*(sssAt(n0,V,uL,vec3(1.,.8,.55))*.5+sat(-dot(n0,uL))*.12);
  c+=uSunC*pow(1.-sat(dot(n,V)),4.)*.12*sun;
  o=vec4(haze(c,vP),1.); }`;

// A strip of square layers as one texture array.
const layers = (name, srgb, one = false) => cached('a:' + name, () => new Promise((res, rej) => {
  const im = new Image();
  im.onload = () => {
    const S = im.width, c = document.createElement('canvas'); c.width = S; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, S, im.height).data;
    let data = new Uint8Array(d.buffer);
    if (one) { data = new Uint8Array(S * im.height); for (let i = 0; i < data.length; i++) data[i] = d[i * 4]; }
    const t = new THREE.DataArrayTexture(data, S, S, im.height / S);
    if (one) { t.format = THREE.RedFormat; t.unpackAlignment = 1; }
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = one ? 1 : aniso; t.needsUpdate = true;
    c.width = c.height = 0; res(t);
  };
  im.onerror = () => rej(new Error('missing ' + name)); im.src = assetUrl(name);
}));

// The photographed sky of the hour, made into the light of the scene: a probe for
// reflections, with a skyline standing in it over the city, and its irradiance.
const SUND = V3([-0.5, 0.12, -0.85]).normalize(), _sun = new THREE.Vector3();
function skyEnv(img, P, sunC, city) {
  const W = 256, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
  const src = x.getImageData(0, 0, W, H).data, lut = Float32Array.from({ length: 256 }, (_, i) => { const v = (i / 255) ** 2.2; return v / Math.max(1 - v, 1 / 48); });
  const d = new Uint8Array(W * H * 4), v = new THREE.Vector3(), r = rng(11), sh = new Array(27).fill(0);
  const skyline = Array.from({ length: W / 6 + 1 }, () => 0.04 + r() * 0.28), A = [1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25], col = [0, 0, 0];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W - 0.5) * 2 * Math.PI, e = ((j + 0.5) / H - 0.5) * Math.PI, ce = Math.cos(e);
    v.set(Math.sin(a) * ce, Math.sin(e), -Math.cos(a) * ce);
    const s = Math.max(v.dot(SUND), 0), o = ((H - 1 - j) * W + i) * 4;
    const tower = city && v.y < skyline[Math.floor(i / 6)], spark = tower && r() < 0.06 ? P.win * 0.5 : 0;
    for (let c = 0; c < 3; c++) {
      let k = lut[src[o + c]] + sunC.getComponent(c) * (s ** 6 * 0.35 + s ** 40 * 0.6);
      if (tower) k = P.hor[c] * 0.25 + P.low[c] * 0.05 + spark * [1, 0.65, 0.38][c];
      col[c] = k = Math.min(k, 40); d[(j * W + i) * 4 + c] = Math.round(255 * (k / (1 + k)) ** (1 / 2.2));
    }
    d[(j * W + i) * 4 + 3] = 255;
    const { x: X, y: Y, z: Z } = v, w = ce * (2 * Math.PI / W) * (Math.PI / H);
    const Bs = [0.282095, 0.488603 * Y, 0.488603 * Z, 0.488603 * X, 1.092548 * X * Y, 1.092548 * Y * Z, 0.315392 * (3 * Z * Z - 1), 1.092548 * X * Z, 0.546274 * (X * X - Y * Y)];
    for (let b = 0; b < 9; b++) for (let c = 0; c < 3; c++) sh[b * 3 + c] += Bs[b] * w * Math.min(col[c], 20) * A[b];
  }
  const t = new THREE.DataTexture(d, W, H); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  return { t, sh };
}

export class Sky {
  static async create(stage, flight, o = {}) {
    const set = o.time === 'waste' ? 'waste' : 'city', time = TIMES[o.time] ? o.time : 'day';
    const [alb, dat, hgt, hdri, car, civ] = await Promise.all([layers(`img/${set}.webp`, true), layers(`img/${set}_r.webp`, false), layers(`img/${set}_h.webp`, false, true),
      tex(`img/sky_${time}.webp`, { srgb: false, mips: false }), loadModel(o.police ? 'policecar' : 'hovercar'), loadModel('hovercar'), stage.R.surfaces]);
    hdri.wrapS = THREE.RepeatWrapping;
    return new Sky(stage, flight, { ...o, time }, { alb, dat, hgt, hdri, car, civ });
  }
  constructor(stage, fl, o, A) {
    this.st = stage; this.fl = fl; const R = this.R = stage.R, P = this.P = TIMES[o.time];
    const scene = this.scene = new THREE.Scene(), r = rng(o.seed || 3), cr = rng((o.seed || 3) * 31 + 7);
    this.saved = { scene: R.scene, casters: R.casters };
    R.setLights([{ dir: [-0.5, 0.45, -0.6], col: P.sun, k: P.k }, { dir: [0.4, 0.6, 0.8], col: P.hor, k: P.k * 0.8 + 0.8 }, { dir: [-0.8, 0.3, 0.3], col: P.sun, k: P.k * 0.6 + 0.2 }]);
    R.setFog(P.hor, P.fog, 0, 0, 1);
    const sunC = this.sunC = V3(P.sun).multiplyScalar(P.k * 0.5), time = this.time = U(0);
    const env = skyEnv(A.hdri.image, P, sunC, o.time !== 'waste'); this.env = env.t; R.setEnv(this.env, 1);
    // irradiance from the same sky, brought to the level the hour was balanced at
    const mean = Math.max(1e-4, (env.sh[0] * 0.2126 + env.sh[1] * 0.7152 + env.sh[2] * 0.0722) * 0.282095);
    const want = (P.hor[0] * 0.2126 + P.hor[1] * 0.7152 + P.hor[2] * 0.0722) * P.amb * 1.05 + 0.015, gain = want / mean;
    R.setSH(env.sh, gain);
    const shUp = Math.max(0.3, 1 + env.sh[4] * 0.488603 / Math.max(env.sh[1] * 0.282095, 1e-5));
    const fill = V3(P.fill).multiplyScalar(1 / (want * shUp));
    // keep the hue of the fill that the hour was given
    const tintSH = [0, 1, 2].map(c => Math.max(1e-4, env.sh[c] * 0.282095 * gain));
    fill.set(fill.x * want / tintSH[0], fill.y * want / tintSH[1], fill.z * want / tintSH[2]).lerp(V3([1, 1, 1]).multiply(V3(P.fill)).multiplyScalar(1 / (want * shUp)), 0.4);
    const hz = { uHor: U(V3(P.hor)), uSunC: U(sunC), uFogD: U(P.fog), uFloor: U(o.time === 'waste' ? -40 : -90) };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      uniforms: { tSky: U(A.hdri), uHor: U(V3(P.hor)), uSun: U(sunC) },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vD; uniform vec3 uHor,uSun; uniform sampler2D tSky; ${COMMON} void main(){ vec3 d=normalize(vD); float h=max(d.y,0.);
        vec3 c=unpackHdr(texture2D(tSky,vec2(atan(d.x,-d.z)/(2.*PI)+.5,asin(clamp(d.y,.002,1.))/PI+.5)).rgb); float s=max(dot(d,${SUN}),0.);
        c=mix(uHor,c,smoothstep(0.,.06,h));
        c+=uSun*(pow(s,6.)*.35+pow(s,40.)*.3+pow(s,400.)*3.);
        gl_FragColor=vec4(c,1.); }` }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); this.dome = sky;

    const len = fl.length + 900, waste = this.waste = o.time === 'waste', fx = Math.max(0.5, R.q.fx), rich = R.q.detail ? 1 : 0.5;
    const Ldir = this.L = waste ? WL : V3([-0.8, 0.5, -0.15]).normalize();
    const light = { ...hz, uKey: U(V3(P.key)), uAmb: U(fill), uBounce: U(V3(P.low)), uL: U(Ldir), tAlb: U(A.alb), tDat: U(A.dat), tHgt: U(A.hgt) };
    const litter = new Scatter();
    const clutter = defs => R.material(CLUT_F, { ...light, uNeon: U(P.neon) }, { defines: defs }, CLUT_V);
    if (waste) {
      const { g, height } = badlands(len, (r() * 1e9) | 0, fx), mat = R.material(WASTE_F, light, { defines: R.q.pom ? {} : { IMPLICIT: 1 } }, WASTE_V);
      scene.add(new THREE.Mesh(g, mat));
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), v = new THREE.Vector3();
      for (let k = 0; k < 2; k++) {
        const count = Math.floor(380 * fx), im = new THREE.InstancedMesh(boulder(2, k * 1.7 + 0.3), mat, count);
        for (let i = 0; i < count; i++) {
          const z = 150 - r() * len, x = roadX(z) + (i % 2 ? 1 : -1) * (10 + r() ** 1.5 * 220), s = 0.5 + r() ** 4 * 5;
          im.setMatrixAt(i, M.compose(v.set(x, height(x, z) - s * 0.15, z), Q.setFromEuler(E.set(r() * 0.4, r() * 6, 0)), new THREE.Vector3(s * 1.3, s, s)));
        }
        im.frustumCulled = false; scene.add(im);
      }
      // what the road left behind
      const put = (name, off, z, s = 1, ry = cr() * 6.28, tilt = 0) => { const x = roadX(z) + off; litter.add(name, x, height(x, z), z, ry, s, cr.range(-tilt, tilt), cr.range(-tilt, tilt)); };
      const side = () => (cr() < 0.5 ? -1 : 1), many = (n, f) => { for (let i = 0; i < n * rich * len / 1000; i++) f(150 - cr() * len); };
      const wires = []; let prev = null;
      for (let i = 0; i < len / 45; i++) {
        const z = 150 - i * 45, x = roadX(z) + 12, y = height(x, z), rx = cr.range(-0.12, 0.12), rz = cr.range(-0.15, 0.15);
        litter.add('pole', x, y, z, 0, 1.2, rx, rz);
        M.compose(v.set(x, y, z), Q.setFromEuler(E.set(rx, 0, rz, 'YXZ')), new THREE.Vector3(1.2, 1.2, 1.2));
        const tops = [-1.5, 1.5].map(o => new THREE.Vector3(o, 9.1, 0).applyMatrix4(M));
        if (prev && cr() < 0.7) for (let w = 0; w < 2; w++) for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) { const q = prev[w].clone().lerp(tops[w], t); wires.push(q.x, q.y - Math.sin(t * Math.PI) * 2.2, q.z); }
        prev = tops;
      }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
      const wm = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: new THREE.Color(0.05, 0.045, 0.04) })); wm.frustumCulled = false; scene.add(wm);
      many(70, z => put(cr() < 0.5 ? 'tree' : 'tree2', side() * cr.range(18, 160), z, cr.range(0.7, 1.4), cr() * 6.28, 0.1));
      many(350, z => put('scrub', side() * (7 + cr() ** 1.5 * 120), z, cr.range(0.7, 1.6)));
      many(16, z => put('wreck', side() * cr.range(2, 22), z, 1.1, cr() * 6.28, 0.12));
      many(14, z => put('drums', side() * cr.range(9, 50), z, 1.2));
      many(9, z => put('wall', side() * cr.range(35, 130), z, cr.range(0.9, 1.6)));
      many(4, z => { const sd = side(); put('sign', sd * cr.range(20, 30), z, 1.3, -sd * 0.5, 0.05); });
      many(8, z => put('barrier', side() * 8, z, 1.1, 0));
      for (let z = 100; z > -len; z -= 160) put('pylon', -110, z, 1.3, 0);
      this.litter = litter.build(wasteKit(cr), clutter({ WASTE: 1, L_CONC: '6.', L_WOOD: '4.', L_RUST: '5.', L_METAL: '5.', WOODC: 'vec3(2.2,2.1,2.)', RUSTC: 'vec3(1.2)' }), scene);
    }
    else {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, len + 2000).rotateX(-Math.PI / 2), R.material(GROUND_F, { ...light, uT: time, uNight: U(P.win > 1 ? P.win * 0.6 : 0.08) }));
      ground.position.set(0, -90, -len / 2); scene.add(ground);
    }
    const m4 = new THREE.Matrix4();
    this.lamps = []; this.stretches = [];
    if (!waste) {
      const blocks = [], tops = [], signs = [], PLANT = [0, 3, 0, 0];
      const trims = [], add = (x, y0, z, w, h, d, b) => (b[1] > 2.5 ? trims : blocks).push([x, y0, z, w, h, d, b]);
      // rooftop plant and the fittings on the walls that face the avenue
      const roofTop = (x, y, z, w, d, near) => {
        const n = Math.round((near ? 4 : 1.6) * rich);
        for (let i = 0; i < n; i++) litter.add(cr.pick(['tank', 'plant', 'plant', 'vents', 'vents', 'dish', 'hut']), x + cr.range(-0.36, 0.36) * w, y, z + cr.range(-0.36, 0.36) * d, cr.int(0, 3) * Math.PI / 2 + (cr() < 0.2 ? cr() : 0), cr.range(0.9, 1.5));
        if (near && cr() < 0.3) litter.add('mast', x + cr.range(-0.3, 0.3) * w, y, z + cr.range(-0.3, 0.3) * d, 0, cr.range(0.8, 1.4));
        if (near && y < 15 && cr() < 0.45) litter.add('board', x, y, z + d * 0.3, cr.range(-0.5, 0.5), 1.2);
      };
      const fittings = (x, side, z, d, top, kind) => {
        const ry = -side * Math.PI / 2, lo = -45, hi = Math.min(top - 8, 40); if (hi < lo + 10) return;
        const style = cr();
        if (style < 0.3) for (let c = cr.int(1, 2); c > 0; c--) { const zz = z + cr.range(-0.35, 0.35) * d, kindB = cr() < 0.4 ? 'awning' : 'balcony'; for (let y = -90 + 3.25 * Math.ceil((lo + 90) / 3.25); y < hi; y += 3.25) if (cr() < 0.8 * rich + 0.1) litter.add(kindB, x, y + 0.2, zz, ry, 1); }
        else if (style < 0.5) { const zz = z + cr.range(-0.3, 0.3) * d; for (let y = lo; y < hi; y += 3.25) litter.add('escape', x, y, zz, ry, 1); }
        else if (style < 0.7) for (let zz = z - d / 2 + 3; zz < z + d / 2 - 2; zz += 6.5) litter.add('fin', x, -90, zz, ry, 1, 0, 0, (top + 90 + 3) / 10);
        for (let i = 0; i < 8 * rich; i++) litter.add('ac', x, -90 + 3.25 * Math.floor(cr.range(lo + 90, hi + 90) / 3.25) + 0.1, z + cr.range(-0.45, 0.45) * d, ry, 1.3);
        if (cr() < 0.5 || kind === 1) { const zz = z + (cr() < 0.5 ? -1 : 1) * (d / 2 - 2.5); for (let y = -60; y < top - 10; y += 10) litter.add('pipe', x, y, zz, ry, 1.2, 0, 0, 1); }
      };
      const rows = Math.floor(len / 55), lanes = fx < 0.7 ? 4 : 6;
      for (let i = 0; i < rows; i++) for (const side of [-1, 1]) for (let l = 0; l < lanes; l++) {
        if (r() < 0.12) continue;
        const w = r.range(20, 42), d = r.range(20, 42), x = side * 55 * (l + 1) + r.range(-1, 1) * (22 - w / 2), z = -55 * (i - 3) + r.range(-1, 1) * (22 - d / 2);
        const tall = r() < 0.35, top = (tall ? r.range(30, 150) : r.range(-45, 25)) + l * 10, H = top + 90;
        const b = [r() * 10, r.int(0, 2), P.lit * r.range(0.3, 1.8), tall || r() < 0.2 ? r() : 0];
        let face = top;
        if (tall && r() < 0.7) { // setbacks
          const h1 = H * r.range(0.55, 0.75), h2 = (H - h1) * 0.6, mh = r.range(12, 30);
          add(x, -90, z, w, h1, d, [b[0], b[1], b[2], 0]); add(x, h1 - 90, z, w * 0.72, h2, d * 0.72, [b[0], b[1], b[2], 0]); add(x, h1 + h2 - 90, z, w * 0.45, H - h1 - h2, d * 0.45, b);
          add(x, top, z, 0.8, mh, 0.8, PLANT); tops.push([x, top + mh, z]); face = h1 - 90;
          if (l < 2) { litter.add('mast', x, top, z, 0, 1, 0, 0, mh / 14); for (const [a, c] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) litter.add(cr.pick(['vents', 'dish', 'plant']), x + a * w * 0.43, face, z + c * d * 0.43, cr() * 6, 0.9); }
        } else {
          add(x, -90, z, w, H, d, b); add(x, top - 1, z, w + 1.2, 1.4, d + 1.2, PLANT);
          for (let k = r.int(1, 3); k > 0; k--) add(x + r.range(-0.3, 0.3) * w, top, z + r.range(-0.3, 0.3) * d, r.range(3, 8), r.range(2, 6), r.range(3, 8), PLANT);
          if (r() < 0.3) { const mh = r.range(8, 20); add(x, top, z, 0.6, mh, 0.6, PLANT); tops.push([x, top + mh, z]); }
          else if (r() < 0.35) add(x + side * w * 0.2, top, z, w * 0.4, r.range(10, 25), d * 0.6, [b[0] + 1, b[1], b[2], 0]);
          if (l < 3) roofTop(x, top, z, w, d, l < 2);
        }
        const fh = face + 90, fxw = x - side * w / 2;
        if (l < 2) { // relief on the near faces: piers, belt courses, a podium
          const trim = [b[0], 3, 0, 0];
          if (l === 0) fittings(fxw, side, z, d, face, b[1]);
          if (r() < 0.5) for (let k = 0, n = r.int(3, 6); k <= n; k++) add(fxw - side * 0.4, -90, z - d / 2 + d * k / n, 1.2, fh, 0.9, trim);
          else for (let y = 39; y < fh - 6; y += 39) add(x, y - 90, z, w + 1.6, 1.2, d + 1.6, trim);
          add(x, face - 0.6, z, w + 1.4, 1.2, d + 1.4, trim);
          if (r() < 0.5) add(x, -90, z, Math.min(46, w + 6), r.range(25, 50), Math.min(46, d + 6), [b[0] + 2, 1, b[2] * 1.5, 0]);
        }
        if (l === 0 && face > 5 && r() < 0.55) {
          const sh = r.range(12, 18), sw = sh / 4, sy = Math.min(face - sh / 2 - 2, r.range(-8, 22)), sz = z + r.range(-0.3, 0.3) * d, sx = fxw - side * (sw / 2 + 1);
          add(sx, sy - sh / 2, sz - 0.3, sw, sh, 0.4, PLANT);
          signs.push([sx, sy, sz, sw, sh, signs.length % WORDS.length, NEON[r.int(0, 3)]]);
        }
      }
      // landmarks closing the view at the end of the avenue
      for (let i = 0; i < 14; i++) {
        const x = r.range(-500, 500), z = -len - r.range(0, 300), w = r.range(40, 80), H = r.range(150, 380), b = [r() * 10, r.int(0, 2), P.lit * 1.5, r()];
        add(x, -90, z, w, H, w, b); add(x, H - 90, z, w * 0.6, H * 0.25, w * 0.6, b); add(x, H * 1.25 - 90, z, 2, 50, 2, PLANT); tops.push([x, H * 1.25 - 40, z]);
      }
      if (signs.length) {
        const pos = [], uv = [], col = [], idx = [];
        signs.forEach(([x, y, z, w, h, k, c], i) => {
          const ph = r() * 10;
          for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x + (a - 0.5) * w, y + (b - 0.5) * h, z); uv.push((k + a) / 8, b); col.push(...c, ph); }
          idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        });
        const g = new THREE.BufferGeometry(); g.setIndex(idx);
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('col', new THREE.Float32BufferAttribute(col, 4));
        this.atlas = signAtlas();
        const sm = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { tA: U(this.atlas), uK: U(P.neon), uT: time, uFogD: hz.uFogD, uFl: U(stage.flashK) },
          vertexShader: `attribute vec4 col; uniform float uT,uFogD,uFl; varying vec2 vU; varying vec3 vC;
            void main(){ vU=uv; vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
              float buzz=col.w>8.?mix(1.,.35+.65*step(.3,fract(sin(floor(uT*7.)+col.w)*437.5)),uFl):1.;
              vC=col.rgb*buzz*(.9+.1*sin(uT*2.+col.w))*exp(-max(-mv.z,0.)*uFogD*1.1); }`,
          fragmentShader: 'uniform sampler2D tA; uniform float uK; varying vec2 vU; varying vec3 vC; void main(){ float a=texture2D(tA,vU).r; gl_FragColor=vec4(mix(vC,vec3(1.),a*a*.25)*(a+.015)*uK,1.); }' }));
        sm.frustumCulled = false; scene.add(sm);
      }
      const tu = { ...light, uWin: U(P.win), uNeon: U(P.neon), uT: time };
      const towerMat = defines => R.material(TOWER_F, tu, { defines }, TOWER_V);
      const raise = (list, geo, mat) => {
        if (!list.length) return null;
        geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(b => b[6])), 4));
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, y, z, w, h, d], i) => im.setMatrixAt(i, m4.makeScale(w, h, d).setPosition(x, y, z)));
        im.frustumCulled = false; scene.add(im); return im;
      };
      // only the blocks near the avenue, and near the car, are worth marching rays through
      const reach = R.q.detail ? 140 : 85, far = R.q.detail ? 320 : 200, close = b => R.q.pom && Math.abs(b[0]) < reach && b[2] > -len;
      const cube = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), FLAT = { POM_STEPS: 0, IMPLICIT: 1 }, FAR = { RELIEF_FAR: far.toFixed(1) };
      const stretch = (list, geo, near, cheap, limit) => {
        raise(list.filter(b => !close(b)), cube(), cheap);
        const parts = new Map(); for (const b of list.filter(close)) { const k = Math.floor(-b[2] / 110); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(b); }
        for (const [k, part] of parts) this.stretches.push({ im: raise(part, geo(), near), z: -k * 110, near, cheap, limit });
      };
      const flatT = towerMat(FLAT), flatTrim = towerMat({ TRIM: 1, ...FLAT });
      stretch(blocks, cube, R.q.pom ? towerMat(FAR) : flatT, flatT, far);
      stretch(trims, bevelBlock, R.q.pom ? towerMat({ TRIM: 1, BEVEL: 1, POM_STEPS: Math.min(8, R.q.pom), ...FAR }) : flatTrim, flatTrim, far / 2);
      this.litter = litter.build(cityKit(cr), clutter({ L_CONC: '3.', L_WOOD: '3.', L_RUST: '4.', L_METAL: '4.', WOODC: 'vec3(1.5,.95,.6)', RUSTC: 'vec3(1.3,.7,.45)' }), scene);

      // warning lamps on the masts, and streams of traffic crossing far off
      const n = tops.length + Math.floor(220 * fx), p = new Float32Array(n * 3), c = new Float32Array(n * 4);
      tops.forEach((t, i) => { p.set(t, i * 3); c.set([4, 0.3, 0.15, -1 - r()], i * 4); });
      const streams = Array.from({ length: 10 }, (_, i) => ({ y: r.range(-50, 60), z: 100 - Math.round((i + r()) * len / 10 / 55) * 55 + 27.5, v: r.range(20, 45) }));
      for (let i = tops.length; i < n; i++) {
        const s = streams[i % streams.length], back = i % 2;
        p.set([r.range(-500, 500), s.y + back * 3 + r.range(-1, 1), s.z + back * 6 - 3], i * 3);
        c.set(back ? [3, 0.5, 0.25, -s.v] : [2.6, 2.3, 1.9, s.v], i * 4);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 4));
      this.px = U(600);
      const pts = new THREE.Points(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uT: time, uPx: this.px },
        vertexShader: `uniform float uT,uPx; attribute vec4 col; varying vec3 vC;
          void main(){ vec3 q=position; float k=1.;
            if(col.w>-2.5&&col.w<0.) k=step(.6,fract(uT*.7+col.w)); else q.x=mod(q.x+col.w*uT+500.,1000.)-500.;
            vec4 mv=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*mv; float s=1.6*uPx/max(-mv.z,1.);
            gl_PointSize=clamp(s,1.5,14.); vC=col.rgb*k*min(1.,s/1.5)*exp(-max(-mv.z,0.)*.0018); }`,
        fragmentShader: 'varying vec3 vC; void main(){ float d=max(1.-length(gl_PointCoord-.5)*2.,0.); gl_FragColor=vec4(vC*d*d,1.); }' }));
      pts.frustumCulled = false; scene.add(pts);
    }

    // motes rushing past give the air speed
    const n = Math.floor(160 * fx), sp = new Float32Array(n * 6), sc = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const a = [r() * 90, r() * 60, r() * 160]; sp.set([...a, ...a], i * 6); sc[i * 2 + 1] = 1; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('tail', new THREE.BufferAttribute(sc, 1));
    this.streak = { uC: U(new THREE.Vector3()), uLen: U(2), uCol: U(V3(P.hor).multiplyScalar(1.2).addScalar(0.15)) };
    const lines = new THREE.LineSegments(sg, new THREE.ShaderMaterial({ ...ADD, uniforms: this.streak,
      vertexShader: `attribute float tail; uniform vec3 uC; uniform float uLen; varying float vA;
        void main(){ vec3 B=vec3(90.,60.,160.); vec3 q=mod(position-uC,B)-B*vec3(.5,.5,.9); vA=(1.-tail)*(1.-smoothstep(40.,140.,-q.z))*smoothstep(3.,12.,length(q.xy));
          q.z-=tail*uLen; gl_Position=projectionMatrix*viewMatrix*vec4(uC+q,1.); }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor=vec4(uCol*vA*.5,1.); }' }));
    lines.frustumCulled = false; scene.add(lines); this.lines = lines;

    this.car = new Model(R, A.car, o.police ? {} : { tint: [0.75, 0.5, 0.32] }); this.car.mesh.rotation.y = Math.PI; this.car.mesh.renderOrder = -5; scene.add(this.car.root);
    const under = glowSprite([0.4, 0.7, 1], 1.8, 0.35); under.position.y = -0.2; this.car.root.add(under);
    const { wid, len: L, h } = this.car;
    this.jets = [-1, 1].map(s => { const g = glowSprite([1, 0.55, 0.25], 0.6, 0.5); g.position.set(s * wid * 0.28, h * 0.3, L / 2); this.car.root.add(g); return g; });
    if (o.police) this.lamps = [[1, 0.1, 0.1], [0.15, 0.3, 1]].map((c, i) => { const g = glowSprite(c, 0.9, 0.8); g.position.set((i ? -1 : 1) * 0.35, h + 0.02, 0); this.car.root.add(g); return g; });

    const ring = new THREE.PlaneGeometry(2, 2);
    this.items = fl.items.map(it => {
      let obj;
      if (it.kind === 'gate') {
        obj = new THREE.Mesh(ring, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uCol: U(V3([2.6, 1.45, 0.45])), uK: U(1), uT: time },
          vertexShader: 'varying vec2 vU; void main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: GATE_F }));
        obj.userData.gone = 0;
      } else { const m = new Model(R, A.civ, { tint: [0.4 + it.hue, 0.5, 1.2 - it.hue] }); obj = m.root; const g = glowSprite([1, 0.9, 0.7], 3, 0.8); g.position.set(0, 0.6, 2.4); obj.add(g); }
      obj.position.set(it.x, it.y - (it.kind === 'car' ? 0.7 : 0), -it.z); scene.add(obj); return { it, obj };
    });
    R.scene = scene; R.casters = []; R.cam.far = 2000; R.cam.near = 0.3;
    this.air();
    stage.custom = this; stage.rig.free = true; this.camPos = new THREE.Vector3(0, 3, 12); this.t = 0;
    Object.assign(stage.gradeTo, { exp: 1, sat: 1, mono: 0, warp: 0, dof: 0, vig: 0.55, scan: 0 }); Object.assign(stage.grade, stage.gradeTo);
    R.post.u.uLift.value.set(0, 0, 0); R.post.u.uGain.value.set(1, 1, 1);
    this.update(0.016);
  }
  // Bounce and rim on the cars, occlusion between the blocks, and light in the air.
  air() {
    const R = this.R, P = this.P;
    R.setAir(); R.setBounce(P.low.map((c, i) => c * 0.12 + P.hor[i] * 0.05), this.fl.y - 1); R.setRim(P.sun.map(c => c * (0.05 + P.k * 0.03)), 3.5);
    const A = R.post.atmos; if (!A) return;
    A.clear(); A.key.copy(this.L);
    A.u.uAo.value.set(this.waste ? 6 : 9, 1.5, this.waste ? 5 : 7, 0.4); A.u.uAoS.value.set(0.06, 1, 1, 500); A.u.uKeyL.value.w = 0.5;
    A.u.uAir.value.x = 0.12; A.u.uVolK.value = 0.12; A.u.uSunC.value.copy(this.sunC);
  }
  // For a device still struggling at its lowest resolution: stop marching rays through the relief.
  shed() {
    let any = false;
    for (const s of this.stretches) if (s.near !== s.cheap) { s.near.dispose(); s.near = s.im.material = s.cheap; any = true; }
    this.scene.traverse(o => { const m = o.material; if (m?.defines?.POM_STEPS && m.uniforms.tAlb) { m.defines.POM_STEPS = 0; m.needsUpdate = any = true; } });
    return any;
  }
  update(dt) {
    const fl = this.fl, c = this.car.root; this.t += dt; this.time.value = this.t;
    c.position.set(fl.x, fl.y - 0.7 + Math.sin(this.t * 2) * 0.08, -fl.z);
    c.rotation.set(fl.vy * 0.01, -fl.vx * 0.006, -fl.vx * 0.014, 'YXZ');
    for (const j of this.jets) { j.material.uniforms.uK.value = 0.4 + fl.boost * 1.2; j.material.uniforms.uR.value = 0.5 + fl.boost * 0.6; }
    const fk = this.st.flashK; this.lamps.forEach((g, i) => { g.material.uniforms.uK.value = 0.3 * (1 - fk) + (Math.sin(this.t * 9 + i * Math.PI) > 0.2 ? 0.7 : 0.08) * fk; });
    const k = 1 - Math.exp(-6 * dt);
    const tall = this.R.cam.aspect < 1, follow = tall ? 0.95 : 0.85;
    this.camPos.x += (fl.x * follow - this.camPos.x) * k; this.camPos.y += (fl.y + (tall ? 3.4 : 2.6) - this.camPos.y) * k; this.camPos.z = -fl.z + (tall ? 14 : 11) + fl.boost * 1.5;
    const cam = this.R.cam, tr = this.st.rig.trauma ** 2 * this.st.rig.shake; this.st.rig.trauma = Math.max(0, this.st.rig.trauma - dt * T.traumaDecayPerSec);
    cam.position.copy(this.camPos); cam.position.x += Math.sin(this.t * 50) * tr * 0.4; cam.position.y += Math.sin(this.t * 43) * tr * 0.4;
    cam.up.set(0, 1, 0); cam.lookAt(fl.x * (tall ? 1 : 0.9), fl.y + (tall ? -1 : 0.8), -fl.z - 20); cam.rotateZ(-fl.vx * 0.004);
    const base = tall ? 75 : 58; cam.fov = base + (F.fovKick ? fl.boost * T.flyFovKickDeg * this.st.rig.sway : 0); cam.updateProjectionMatrix();
    this.dome.position.copy(cam.position);
    if (this.px) this.px.value = this.R.h / (2 * Math.tan(cam.fov * Math.PI / 360));
    this.streak.uC.value.copy(cam.position); this.lines.visible = this.st.rig.sway > 0; this.streak.uLen.value = fl.speed * 0.035 * this.st.rig.sway;
    const next = fl.nextGate;
    for (const { it, obj } of this.items) {
      const d = it.z - fl.z; obj.visible = d < 700 && d > -20;
      if (it.kind === 'gate') {
        const on = it === next, u = obj.userData;
        if (it.hit) u.gone = Math.min(1, u.gone + dt * 3);
        obj.material.uniforms.uK.value = it.hit ? (it.ok ? (1 - u.gone) ** 2 * 0.8 : 0) : on ? 1 : 0.2 * Math.min(1, Math.max(0, (380 - d) / 150));
        obj.scale.setScalar(fl.radius * 1.6 * (it.hit ? 1 + u.gone * 0.3 : on ? 1 + Math.sin(this.t * 6) * 0.02 : 1));
      } else obj.position.z = -it.z + (it.hit ? (fl.z - it.z) * 0.5 : -d * 0.5);
    }
    this.R.env.u.uBounceL.value.w = fl.y - 1;
    const reach = this.R.q.detail ? 700 : 450;
    for (const m of this.litter) m.visible = cam.position.z - m.boundingSphere.center.z < reach + 150;
    for (const s of this.stretches) { // nearest first, so that what is hidden is never shaded
      const d = cam.position.z - s.z; s.im.material = d < s.limit + 30 ? s.near : s.cheap; s.im.renderOrder = d / 1000 - 3; s.im.visible = d > -160;
    }
    const A = this.R.post.atmos;
    if (A) {
      cam.updateMatrixWorld();
      A.sun(_sun.copy(cam.position).addScaledVector(SUND, 1000), cam, this.P.rays, 1500);
      const glow = (0.2 + fl.boost * 0.5) * (this.waste ? 0.4 : 0.8);
      A.lamp(0, [c.position.x, c.position.y + 0.2, c.position.z + this.car.len / 2 + 0.8], 5, [1 * glow, 0.5 * glow, 0.22 * glow]);
      const gk = this.P.win > 1 ? 0.7 : 0.4;
      if (next) { const f = Math.min(1, Math.max(0, (300 - (next.z - fl.z)) / 200)) * Math.min(1, (next.z - fl.z) / 60) * (this.waste ? 0.2 : gk); A.lamp(1, [next.x, next.y, -next.z], 40, [3 * f, 1.7 * f, 0.5 * f]); } else A.lamp(1, [0, 0, 0], 0, [0, 0, 0]);
      if (this.lamps.length) { const on = fk > 0 && Math.sin(this.t * 9) > 0, k = 0.15 + 0.45 * fk; A.lamp(2, [c.position.x, c.position.y + 1.8, c.position.z], 9, on ? [k, 0.1 * k, 0.1 * k] : [0.15 * k, 0.3 * k, k]); }
    }
  }
  dispose() {
    this.R.scene = this.saved.scene; this.R.casters = this.saved.casters; this.R.cam.near = 0.05;
    this.st.custom = null; this.st.rig.free = false;
    this.scene.traverse(o => {
      if (!o.material) return; o.material.dispose();
      if (o.material.uniforms?.uHead) return;
      if (o.isInstancedMesh) o.dispose();
      if (!o.material.uniforms?.uR) o.geometry.dispose();
    });
    for (const s of this.stretches) { s.near.dispose(); s.cheap.dispose(); }
    this.atlas?.dispose(); this.env.dispose();
    this.R.post.atmos?.clear();
    if (this.st.plate) { this.st.light(); this.st.rig.snap(); }
  }
}
