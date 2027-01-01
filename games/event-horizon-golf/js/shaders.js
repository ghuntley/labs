export const FULL_VS = `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p3){ p3 = fract(p3*.1031); p3 += dot(p3, p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
`;
// Tileable value noise comes from a 256x256 texture: r = random, g = r offset by (37,17).
const TNOISE = `
float sq(float x){return x*x;}
uniform sampler2D uNoise;
float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return texture(uNoise,(i+f+.5)/256.).r; }
float tn3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy; vec2 rg=texture(uNoise,(uv+.5)/256.).rg; return mix(rg.x,rg.y,f.z); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*tn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float fbm3(vec2 p){ float s=0.,a=.5; for(int i=0;i<3;i++){ s+=a*tn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s/.875; }
`;

// ---- nebula bake (equirect-like dome around -z ... full sphere) ----
export const BAKE_SKY_FS = `
in vec2 vUv; out vec4 o;
uniform vec3 uA, uB, uDeep; uniform float uSeed;
${TNOISE}
float f3(vec3 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*tn3(p); p=p*2.02+vec3(1.7,9.2,3.1); a*=.5; } return s; }
void main(){
  float lon=(vUv.x-.5)*6.2831853, lat=(vUv.y-.5)*3.14159265;
  vec3 d=vec3(cos(lat)*cos(lon),cos(lat)*sin(lon),sin(lat));
  vec3 q=d*2.2+uSeed*7.31;
  vec3 w=vec3(f3(q),f3(q+5.2),f3(q+11.7));
  float n=f3(q*1.3+w*2.2);
  float m=f3(q*2.1-w*1.5+3.);
  vec3 axis=normalize(vec3(.35,.8,.45));
  float band=exp(-sq((dot(d,axis)+(w.x-.5)*.8)*2.6));
  float cloud=smoothstep(.45,.9,n)*(.08+band*1.1);
  float cloud2=smoothstep(.47,.85,m)*(.12+.9*exp(-sq((dot(d,normalize(vec3(-.7,.3,.6)))+(w.y-.5)*.8)*2.4)));
  float dust=smoothstep(.42,.68,f3(q*3.5+w*3.));
  vec3 col=uDeep*(.25+.9*w.y*w.y);
  col+=uB*cloud2*cloud2*.9+uB*cloud2*.08;
  col+=uA*cloud*cloud*.8+uA*cloud*.06;
  col+=mix(uA,vec3(1.,.9,.8),.45)*pow(cloud,4.)*1.2;
  col*=1.-dust*.75*clamp(band+.2,0.,1.);
  float fil=pow(1.-abs(f3(q*4.+w*2.)*2.-1.),12.);
  col+=mix(uB,uA,w.z)*fil*.05*(band+.1);
  o=vec4(sqrt(col),1.);
}`;

const SKYMAP = `
uniform sampler2D uSky;
vec3 skyAt(vec3 d){ vec2 uv=vec2(atan(d.y,d.x)/6.2831853+.5, asin(clamp(d.z,-1.,1.))/3.14159265+.5); vec3 c=textureLod(uSky,uv,0.).rgb; return c*c; }
`;

export const SKY_FS = `
in vec2 vUv; out vec4 o;
uniform mat4 uInvVP; uniform vec3 uEye; uniform float uTime, uAspect, uSkyGain;
uniform vec4 uLens[4]; // xy screen uv, z radius in uv-height, w strength
uniform int uLensN;
${NOISE}${SKYMAP}
vec3 stars(vec3 d, float sc, float th){
  vec3 p=d*sc; vec3 i=floor(p); vec3 f=fract(p)-.5;
  float h=hash13(i);
  if(h<th) return vec3(0);
  vec3 off=vec3(hash13(i+1.3),hash13(i+2.7),hash13(i+5.1))-.5;
  float r=length(f-off*.5);
  float tw=.75+.25*sin(uTime*(1.+h*3.)+h*100.);
  vec3 tint=mix(vec3(1.,.8,.65),vec3(.7,.82,1.),hash13(i+9.1));
  return tint*(1.-smoothstep(0.,.16,r))*tw*(h-th)/(1.-th)*2.2;
}
void main(){
  vec2 uv=vUv;
  for(int i=0;i<4;i++){ if(i>=uLensN) break;
    vec4 L=uLens[i]; vec2 dv=(uv-L.xy)*vec2(uAspect,1.); float r=length(dv)/L.z;
    // point-lens deflection: sample from further in along the same ray
    float defl=L.w/max(r,.6);
    defl*=(1.-smoothstep(3.,14.,r));
    uv-= (dv/vec2(uAspect,1.))/max(r,1e-3)*defl;
  }
  vec4 a=uInvVP*vec4(uv*2.-1.,1.,1.);
  vec3 d=normalize(a.xyz/a.w-uEye);
  vec3 col=skyAt(d)*uSkyGain;
  col+=stars(d,160.,.93)*.9;
  col+=stars(d,70.,.975)*1.6;
  o=vec4(col,1.);
}`;

// ---- black hole geodesic bake ----
// Canonical frame: disk in xy, camera far away along -y and up by elevation.
// Output per pixel: first disk hit (x,y) and second disk hit (x,y), in rs units.
export const BAKE_HOLE_FS = `
in vec2 vUv; out vec4 o;
uniform float uElev, uExtent; uniform int uWhich;
void main(){
  vec2 p=(vUv*2.-1.)*uExtent;
  vec3 fw=vec3(0.,cos(uElev),-sin(uElev)); vec3 rt=vec3(1,0,0); vec3 up=cross(rt,fw);
  vec3 pos=-fw*24.+rt*p.x+up*p.y; vec3 rd=fw;
  vec3 hv=cross(pos,rd); float h2=dot(hv,hv);
  vec4 hit=vec4(0.); int n=0; float captured=0.; float minr=99.;
  for(int i=0;i<420;i++){
    float r=length(pos); minr=min(minr,r);
    if(r<1.){captured=1.;break;}
    if(r>26.&&dot(pos,rd)>0.)break;
    float dt=clamp(.07*r,.03,1.2);
    vec3 acc=-1.5*h2*pos/(r*r*r*r*r);
    vec3 nv=rd+acc*dt; vec3 np=pos+nv*dt;
    if(pos.z*np.z<0.){
      vec3 hp=mix(pos,np,pos.z/(pos.z-np.z));
      if(length(hp.xy)<16.){ if(n==0)hit.xy=hp.xy; else if(n==1)hit.zw=hp.xy; n++; if(n>=2&&uWhich==0)break; }
    }
    pos=np; rd=nv;
  }
  if(uWhich==0) o=hit;
  else { vec3 d=normalize(rd); o=vec4(captured, minr, dot(d,rt), dot(d,up)); }
}`;

export const HOLE_VS = `
uniform mat4 uVP; uniform vec3 uC, uR, uU; uniform float uSize;
out vec2 vUv;
void main(){ vec2 p=vec2(gl_VertexID&1, (gl_VertexID>>1)&1); vUv=p; vec2 q=p*2.-1.;
  gl_Position=uVP*vec4(uC+(uR*q.x+uU*q.y)*uSize,1.); }`;

export const HOLE_FS = `
in vec2 vUv; out vec4 o;
uniform sampler2D uLut, uLut2;
uniform float uTime, uAz, uExtent, uGain, uSpin, uOuter, uPulse;
uniform vec3 uHot, uCool;
${TNOISE}
vec4 disk(vec2 h){
  float r=length(h);
  if(r<2.2||r>uOuter) return vec4(0);
  float a=atan(h.y,h.x)+uAz;
  // two-phase flow so differential rotation never winds up
  float om=uSpin*5./pow(r,1.5);
  float t1=fract(uTime/6.), t2=fract(uTime/6.+.5);
  float w1=1.-abs(t1*2.-1.);
  float lr=log(r);
  vec2 base=vec2(cos(a),sin(a));
  float a1=a+t1*6.*om+lr*2.5*sign(uSpin), a2=a+t2*6.*om+lr*2.5*sign(uSpin)+1.7;
  vec2 q1=vec2(cos(a1),sin(a1)), q2=vec2(cos(a2),sin(a2));
  float n1=fbm(q1*1.6+vec2(r*1.9,r*.7)), n2=fbm(q2*1.6+vec2(r*1.9,r*.7)+17.);
  float n=mix(n2,n1,w1);
  float rings=tn(vec2(r*7.,3.5))*.6+tn(vec2(r*19.,9.))*.4;
  float streak=mix(tn(q2*3.+r*9.),tn(q1*3.+r*9.),w1);
  float edge=smoothstep(2.3,3.1,r)*(1.-smoothstep(uOuter*.45,uOuter,r));
  float temp=pow(3./max(r,2.6),2.2);
  float I=edge*(.12+1.9*n*n)*(.45+1.1*rings)*(.6+.8*streak)*temp*1.9;
  // doppler beaming in the canonical frame (disk rotating toward -x on the near side)
  vec2 tang=normalize(vec2(-h.y,h.x))*sign(uSpin);
  float dop=1.+.45*tang.y*sqrt(3./max(r,3.))*(1.-.0);
  I*=dop*dop*dop*(1.+uPulse);
  vec3 col=mix(uCool*vec3(.9,.45,.5),uCool,smoothstep(.02,.4,I));
  col=mix(col,mix(uCool,uHot,.5),smoothstep(.4,1.2,I));
  col=mix(col,uHot,smoothstep(1.2,3.,I));
  return vec4(col*I*1.25, clamp(I*1.3+edge*.35*n,0.,.97));
}
void main(){
  vec2 p=(vUv*2.-1.)*uExtent; float r=length(p);
  vec4 L=texture(uLut,vUv); vec4 M=texture(uLut2,vUv);
  vec4 d1=disk(L.xy), d2=disk(L.zw);
  vec3 col=d1.rgb+(1.-d1.a)*d2.rgb;
  float a=d1.a+(1.-d1.a)*d2.a;
  float sh=M.r;
  // photon ring
  float ring=exp(-sq((r-2.62)*9.));
  col+=mix(uHot,uCool,.3)*ring*1.6*(1.-d1.a*.7)*(1.+uPulse);
  a=max(a,sh);
  float halo=exp(-max(r-2.6,0.)*.7)*(1.-sh)*.06;
  col+=uCool*halo*(1.+uPulse*2.);
  float fade=1.-smoothstep(uExtent*.8,uExtent,r);
  o=vec4(col*uGain*fade,a*fade);
}`;

// ---- lit geometry ----
export const LIT_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aM;
uniform mat4 uVP; uniform mat4 uModel; uniform float uTime;
out vec3 vP; out vec3 vN; out vec4 vC; out vec2 vM; out vec3 vL;
void main(){
  vec3 p=aP;
  if(aM.x==5.){ float w=aM.y; p.y+=sin(uTime*7.-w*5.)*w*4.; p.z+=cos(uTime*5.-w*4.)*w*1.2; }
  if(aM.x==8.){ p.x+=sin(uTime*1.3+p.x*.05+p.y*.03)*.6; }
  vec4 w=uModel*vec4(p,1.);
  vP=w.xyz; vL=aP; vN=mat3(uModel)*aN; vC=aC; vM=aM;
  gl_Position=uVP*w;
}`;

export const LIT_FS = `
in vec3 vP; in vec3 vN; in vec4 vC; in vec2 vM; in vec3 vL;
out vec4 o;
uniform vec3 uEye, uKeyDir, uKey, uFill, uTurf, uTurf2, uGreen, uFringe, uSand, uIce;
uniform vec4 uGlowP[3]; uniform vec3 uGlowC[3];
uniform sampler2D uSurf; uniform vec4 uSurfRect;
uniform vec4 uTint; uniform float uTime, uFlash; uniform vec2 uCup; uniform vec3 uStripe;
${TNOISE}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing && vM.x!=5. && vM.x!=8. && vM.x!=1.) N=-N;
  vec3 V=normalize(uEye-vP);
  int m=int(vM.x+.5);
  vec3 alb=vC.rgb; float em=vC.a; float spec=0.; float shin=24.;
  if(m==1){
    vec4 s=texture(uSurf,(vP.xy-uSurfRect.xy)/uSurfRect.zw);
    float d=(s.r*255.-128.)/4.;
    float n=fbm3(vP.xy*.035), fine=tn(vP.xy*.9)*.6+tn(vP.xy*.31)*.4;
    vec2 sd=vec2(dot(vP.xy,uStripe.xy),dot(vP.xy,vec2(-uStripe.y,uStripe.x)));
    float st=smoothstep(-.25,.25,sin(sd.x/9.));
    vec3 g=mix(uTurf,uTurf2,st)*(.72+.5*n)*(.88+.24*fine);
    g=mix(g,g*vec3(1.15,1.05,.7),smoothstep(.55,.75,tn(vP.xy*.012+7.))*.5);
    float chk=smoothstep(-.3,.3,sin(sd.x/6.)*sin(sd.y/6.));
    float cd0=length(vP.xy-uCup);
    vec3 gr=uGreen*(.9+.1*chk)*(.94+.12*fine)*(.9+.2*n);
    gr*=1.+.05*sin(cd0*.35)*(1.-smoothstep(30.,90.,cd0));
    float gw=smoothstep(.35,.65,s.g+(n-.5)*.2);
    g=mix(g,gr,gw);
    g*=1.-.18*exp(-sq((s.g-.5)*5.)); // collar line
    float sw=smoothstep(.4,.6,s.b+(n-.5)*.35);
    vec3 sand=uSand*(.85+.15*sin(vP.x*.5+vP.y*.3+n*8.))*(.92+.12*fine);
    sand*=.75+.25*smoothstep(.5,1.,s.b);
    g=mix(g,sand,sw);
    float iw=smoothstep(.4,.6,s.a);
    float cr=pow(1.-abs(tn(vP.xy*.08)*2.-1.),18.)+pow(1.-abs(tn(vP.xy*.21+4.)*2.-1.),24.)*.6;
    float deep=fbm3(vP.xy*.02+3.);
    vec3 ice=mix(uIce*vec3(.12,.32,.62),uIce*vec3(.45,.62,.8),smoothstep(.3,.7,deep))+cr*.18;
    g=mix(g,ice,iw); spec=iw*.5; shin=80.;
    float rim=smoothstep(-13.,-3.,d+(n-.5)*8.+(fine-.5)*3.);
    g=mix(g,mix(uFringe,uIce*.7,iw)*(.7+.6*fine),rim*.9);
    g*=1.+.25*smoothstep(-3.,0.,d);
    float cd=length(vP.xy-uCup);
    g*=mix(.25,1.,smoothstep(12.,17.,cd));
    alb=g;
  } else if(m==2){
    float n=tn3(vL*.12); alb*=.75+.5*n;
    alb*=.85+.15*sin(vL.z*.35+n*4.);
  } else if(m==4){ spec=.6; shin=40.; }
  else if(m==6){ // planet bands
    vec3 q=normalize(vL); float n=fbm3(vec2(q.x*2.+q.y,q.z*6.));
    float band=sin(q.z*14.+n*5.)*.5+.5;
    alb=mix(alb,alb.bgr*.8+alb*.4,band*.6)*(.7+.5*n);
    float cr=smoothstep(.62,.7,tn3(q*5.)); alb*=1.-cr*.25*vM.y;
  } else if(m==7){ spec=1.; shin=50.; }
  else if(m==9){ spec=.9; shin=70.; float dm=tn3(normalize(vL)*9.); alb*=.86+.14*smoothstep(.3,.6,dm); }
  alb*=uTint.rgb;
  float dif=max(dot(N,uKeyDir),0.);
  float wrap=max(dot(N,uKeyDir)*.5+.5,0.);
  vec3 col=alb*(uKey*dif*1.15 + uFill*(.5+.4*N.z)*.8 + uFill*.2*wrap);
  if(m==8) col+=alb*uKey*.12;
  for(int i=0;i<3;i++){
    if(uGlowP[i].w<=0.) continue;
    vec3 L=uGlowP[i].xyz-vP; float dl=length(L); L/=dl;
    float att=uGlowP[i].w/(1.+dl*dl/(260.*260.));
    col+=alb*uGlowC[i]*att*(max(dot(N,L),0.)*.9+.12);
  }
  if(spec>0.){ vec3 H=normalize(uKeyDir+V); col+=uKey*pow(max(dot(N,H),0.),shin)*spec; }
  float fres=pow(1.-max(dot(N,V),0.),3.);
  col+=uFill*fres*(m==1?.1:.5);
  if(m==6) col+=vC.rgb*fres*.0+uGlowC[0]*fres*.25;
  if(m==7) col+=alb*fres*.8;
  col+=alb*em*(m==3?1.6:1.);
  col=mix(col,vec3(1.),uFlash);
  col+=uTint.rgb*uTint.a;
  o=vec4(col,1.);
}`;

// ---- spacetime grid ----
export const GRID_VS = `
layout(location=0) in vec2 aP;
uniform mat4 uVP; uniform vec4 uWells[6]; uniform int uWellN;
out vec2 vP; out float vDepth;
float dip(vec2 p){ float z=0.; for(int i=0;i<6;i++){ if(i>=uWellN)break; vec4 w=uWells[i]; float r=length(p-w.xy)/w.z; z+=w.w/(1.+r*r*.35)*(1.-smoothstep(2.,9.,r)); } return z; }
void main(){ vP=aP; float z=dip(aP); vDepth=z; gl_Position=uVP*vec4(aP,-z-2.,1.); }`;

export const GRID_FS = `
in vec2 vP; in float vDepth; out vec4 o;
uniform vec4 uWells[6]; uniform vec4 uWellX[6]; // grip, spin, kind, reach
uniform int uWellN; uniform vec3 uGridC, uGripC; uniform vec2 uHalf; uniform float uTime, uAlpha, uGridSize;
uniform sampler2D uHaze; uniform float uHasHaze;
${TNOISE}
float line(float x, float w){ float f=fwidth(x); float d=abs(fract(x-.5)-.5); return 1.-smoothstep(w*f*.5,(w*.5+1.)*f,d); }
void main(){
  float pull=0.; vec3 col=vec3(0); float occ=0.;
  vec2 warp=vec2(0);
  for(int i=0;i<6;i++){ if(i>=uWellN)break;
    vec4 w=uWells[i]; vec4 x=uWellX[i]; vec2 dv=vP-w.xy; float r=length(dv); float rr=r/w.z;
    float infl=exp(-rr*.28)*sign(w.w);
    warp+=dv/max(r,1.)*infl*w.z*1.6;
    if(x.y!=0.){ float sw=x.y*exp(-rr*.4)*1.6; float cs=cos(sw),sn=sin(sw); warp+=mat2(cs,sn,-sn,cs)*dv-dv; }
    pull=max(pull,exp(-rr*.3));
    float ang=atan(dv.y,dv.x);
    if(x.x>0.){
      float g=x.x;
      // grip boundary: dashed ring
      float dash=step(.4,fract(ang/6.2831*64.+uTime*.25));
      float edge=1.-smoothstep(1.,2.6+fwidth(r),abs(r-g));
      col+=uGripC*edge*(.25+.75*dash)*.75;
      float inside=1.-smoothstep(g-2.,g,r);
      // inward flowing contour rings
      float ph=fract(rr*.55+uTime*.35*(x.z>1.5?-1.:1.));
      float ring=smoothstep(.0,.08,ph)*(1.-smoothstep(.08,.5,ph));
      float spokes=.5+.5*sin(ang*18.+ (x.y!=0.? x.y*rr*1.5-uTime*2.*sign(x.y):0.));
      col+=uGripC*inside*(ring*.07*(.4+spokes*.6))*smoothstep(1.5,3.,rr);
      col+=uGripC*exp(-max(g-r,0.)/18.)*inside*.10;
    }
    if(x.y!=0.){
      // frame dragging: streaks of current circling with the spin
      float zone=(1.-smoothstep(3.6,4.6,rr))*smoothstep(1.6,2.4,rr);
      float s=sign(x.y);
      float lane=floor(rr*1.6); float lf=fract(rr*1.6)-.5;
      float hsh=fract(sin(lane*12.9898)*43758.5453);
      float u=fract(ang/6.2831*s*(5.+floor(hsh*4.)) - uTime*(.9+.5*hsh)*(1.6-rr*.2) + hsh*7.);
      float streak=smoothstep(0.,.9,u)*(1.-smoothstep(.93,1.,u));
      float thin=1.-smoothstep(.04,.16+fwidth(rr)*.5,abs(lf));
      col+=mix(uGripC,vec3(1.,.85,.6),.45)*streak*streak*thin*zone*.9;
    }
    if(x.z>1.5&&x.z<2.5){ // white hole: outward ripples
      float ph=fract(rr*.35-uTime*.5);
      float fall=1.-smoothstep(x.w*.3,x.w*.8,r);
      col+=vec3(.6,.75,1.)*smoothstep(0.,.06,ph)*(1.-smoothstep(.06,.3,ph))*fall*.16;
    }
  }
  vec2 bd=abs(vP)-uHalf; float out_=max(bd.x,bd.y);
  vec2 hz=out_<0.?texture(uHaze,(vP+uHalf)/(uHalf*2.)).rg:vec2(0.);
  float fd=(.5-hz.g)*255.; // <0 inside the drift
  if(out_>=0.) fd=max(fd,out_+ (uHasHaze>0.?60.:0.));
  float inD=1.-smoothstep(-6.,6.,fd);
  vec2 g=(vP+warp)/uGridSize;
  float l=max(line(g.x,1.),line(g.y,1.));
  vec2 g2=(vP+warp)/(uGridSize*4.);
  float l2=max(line(g2.x,1.3),line(g2.y,1.3));
  float near=1.-smoothstep(0.,220.,out_);
  vec3 gc=mix(uGridC,uGripC,smoothstep(.25,.8,pull));
  float outside=uHasHaze>0.?.18:0.;
  float gm=mix(outside,1.,inD)*near;
  col+=gc*(l*.075+l2*.05)*(.55*gm+pull*2.4*max(gm,.6*near));
  if(uHasHaze>0.){
    col+=uGridC*inD*.018;
    float edge=1.-smoothstep(0.,2.5+fwidth(fd),abs(fd));
    col+=uGridC*edge*.32*step(out_,-4.);
    col+=uGridC*exp(-max(-fd,0.)/30.)*inD*.05;
  } else {
    float per=(bd.x>bd.y)?vP.y:vP.x;
    float bl=1.-smoothstep(1.,3.,abs(out_));
    col+=vec3(1.,.45,.4)*bl*step(.5,fract(per/40.))*.3;
  }
  if(hz.r>.02){ vec2 w=vec2(fbm3(vP*.008+uTime*.02),fbm3(vP*.008+9.-uTime*.015));
    float n=fbm(vP*.011+w*2.2); float n2=fbm3(vP*.035+w*3.);
    float m=smoothstep(.3,.85,hz.r+(n-.5)*.6);
    float wisp=smoothstep(.35,.8,n*.75+n2*.4);
    col=col*(1.-m*.6)+mix(vec3(.30,.14,.42),vec3(.85,.5,.62),wisp)*m*(.10+.32*wisp);
    col+=vec3(1.,.8,.9)*step(.985,fract(sin(dot(floor(vP/5.),vec2(12.9898,78.233)))*43758.5453))*m*.25*(.5+.5*sin(uTime*3.+vP.x));
    occ=m*.35; }
  o=vec4(col*uAlpha,occ*uAlpha);
}`;

// ---- fx: camera-facing or flat sprites and ribbons, premultiplied ----
export const FX_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aC; layout(location=3) in vec2 aK;
uniform mat4 uVP; out vec2 vUv; out vec4 vC; out vec2 vK;
void main(){ vUv=aUv; vC=aC; vK=aK; gl_Position=uVP*vec4(aP,1.); }`;
export const FX_FS = `
in vec2 vUv; in vec4 vC; in vec2 vK; out vec4 o;
uniform float uTime;
${TNOISE}
void main(){
  int k=int(vK.x+.5); float r=length(vUv); float a=0.; vec3 c=vC.rgb; float occ=0.;
  if(k==0){ a=max(1.-r,0.); a*=a; }                         // soft glow
  else if(k==1){ a=1.-smoothstep(.75,1.,r); occ=1.; }       // solid disc
  else if(k==2){ float w=vK.y; a=1.-smoothstep(0.,w,abs(r-(1.-w))); } // ring
  else if(k==3){ float x=abs(vUv.y); a=max(1.-x,0.); a=a*a*(1.+ (1.-smoothstep(0.,.35,x))); } // ribbon
  else if(k==4){ vec2 q=abs(vUv); a=max(0.,1.-r)*.5+ (max(0.,1.-q.x*6.)*max(0.,1.-q.y)+max(0.,1.-q.y*6.)*max(0.,1.-q.x)); a=min(a,1.5)*step(r,1.); } // sparkle
  else if(k==5){ a=max(1.-r,0.); a=a*a; occ=1.; }           // smoke / shadow
  else if(k==6){ // portal swirl
    float ang=atan(vUv.y,vUv.x); float sw=ang*3.+r*9.-uTime*5.*vK.y;
    float n=tn(vec2(cos(sw),sin(sw))*2.+r*4.+uTime);
    float body=(1.-smoothstep(.7,1.,r));
    float arms=.5+.5*sin(sw+n*3.);
    a=body*(arms*.7+.15*n)*smoothstep(.0,.5,r)+exp(-sq((r-.82)*10.))*1.2;
    o=vec4(c*a*vC.a+vec3(0), body*.75*(1.-r*.5)); return; }
  else if(k==7){ float x=abs(vUv.y); a=1.-smoothstep(.55,1.,x); occ=vK.y; } // hard ribbon
  else if(k==8){ // beam
    float x=abs(vUv.y); float n=tn(vec2(vUv.x*3.-uTime*12.,vUv.y*2.+vK.y));
    a=(pow(max(1.-x,0.),2.)*(.5+.9*n))+ (1.-smoothstep(0.,.2,x))*.8; }
  else if(k==9){ a=(1.-smoothstep(.9,1.,r))*(.25+.75*r*r); } // bubble
  else if(k==10){ float d=abs(vUv.x)+abs(vUv.y); a=1.-smoothstep(.8,1.,d); occ=1.; } // diamond
  else if(k==11){ a=max(1.-r,0.); a=smoothstep(0.,.6,a); occ=1.; }
  a*=vC.a;
  o=vec4(c*a, min(a,1.)*occ);
}`;

// ---- post ----
export const DOWN_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uThresh;
void main(){
  vec3 c=texture(uTex,vUv).rgb*.5;
  c+=(texture(uTex,vUv+uPx*vec2(1,1)).rgb+texture(uTex,vUv+uPx*vec2(-1,1)).rgb+texture(uTex,vUv+uPx*vec2(1,-1)).rgb+texture(uTex,vUv+uPx*vec2(-1,-1)).rgb)*.125;
  if(uThresh>0.){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-uThresh+.4,0.,.8); k=k*k/1.6; c*=max(k,l-uThresh)/max(l,1e-4); c=min(c,vec3(30.)); }
  o=vec4(c,1.);
}`;
export const UP_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){
  vec3 c=vec3(0);
  c+=texture(uTex,vUv+uPx*vec2(-1,-1)).rgb+texture(uTex,vUv+uPx*vec2(1,-1)).rgb+texture(uTex,vUv+uPx*vec2(-1,1)).rgb+texture(uTex,vUv+uPx*vec2(1,1)).rgb;
  c*=1.; vec3 d=(texture(uTex,vUv+uPx*vec2(0,-1.5)).rgb+texture(uTex,vUv+uPx*vec2(0,1.5)).rgb+texture(uTex,vUv+uPx*vec2(1.5,0)).rgb+texture(uTex,vUv+uPx*vec2(-1.5,0)).rgb);
  o=vec4((c+d)/8.,1.);
}`;
export const POST_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBloom; uniform float uBloomK, uExposure, uTime, uFade, uAbberr, uDesat; uniform vec4 uFlash; uniform vec3 uVig;
${NOISE}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 d=vUv-.5;
  vec3 c;
  if(uAbberr>0.){ vec2 off=d*uAbberr; c=vec3(texture(uTex,vUv+off).r,texture(uTex,vUv).g,texture(uTex,vUv-off).b); }
  else c=texture(uTex,vUv).rgb;
  c+=texture(uBloom,vUv).rgb*uBloomK;
  c=max(c*uExposure,vec3(0.));
  c=aces(c);
  float l=dot(c,vec3(.299,.587,.114)); c=mix(c,vec3(l),uDesat);
  float v=(1.-smoothstep(.35,1.05,length(d*vec2(1.,.9))*1.25));
  c*=mix(uVig,vec3(1.),v);
  c=mix(c,uFlash.rgb,uFlash.a);
  c=pow(c,vec3(1./2.2));
  c+=(hash12(gl_FragCoord.xy+fract(uTime)*100.)-.5)/255.;
  o=vec4(c*uFade,1.);
}`;
