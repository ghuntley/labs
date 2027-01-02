// Shared GLSL for every lit surface.
export const NL = 6;

export const COMMON = /* glsl */`
#define PI 3.14159265
float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float sat(float x){ return clamp(x,0.,1.); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float vnoise3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5;} return s; }
// Reversible HDR encoding used by the baked plates.
vec3 unpackHdr(vec3 c){ c=pow(c,vec3(2.2)); return c/max(1.-c,vec3(1./48.)); }
`;

export const FSQ_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

export const LIGHT = /* glsl */`
#define NL ${NL}
uniform vec4 uLPos[NL];   // xyz position or direction to light, w range (0 = directional)
uniform vec4 uLCol[NL];   // rgb radiance, w source size
uniform vec4 uLDir[NL];   // xyz spot axis, w cos of cone (-2 = omni)
uniform int uLN;
uniform vec3 uSH[9];
uniform sampler2D uEnv; uniform float uEnvK;
uniform highp sampler2DShadow uShadow; uniform mat4 uShMat; uniform vec4 uShP; // texel, bias, softness, on
uniform vec4 uFog; uniform vec4 uFogP; // density, height falloff, base, max
uniform vec4 uAirF; // indoor haze: rgb, density per metre beyond uAirS
uniform float uAirS;
uniform vec4 uBounceL; // rgb light thrown back up off the floor, w height of the floor
uniform vec4 uRimL;    // rgb rim light, w tightness
// One diffuse bounce off the floor beneath, strongest low down and underneath.
vec3 bounceAt(vec3 p, vec3 n){ return uBounceL.rgb*sat(.55-.5*n.y)*exp(-max(p.y-uBounceL.w,0.)*.9); }
// A soft edge of light from behind the subject.
vec3 rimAt(vec3 n, vec3 v){ float r=pow(1.-sat(dot(n,v)),max(uRimL.w,1.)); return uRimL.rgb*r*sat(n.y*.6+.7); }
// Light carried through thin matter toward the eye.
vec3 sssAt(vec3 n, vec3 v, vec3 l, vec3 tint){ vec3 h=normalize(l+n*.4); return tint*(pow(sat(dot(v,-h)),3.)+.15*sat(.4-dot(n,l))); }

vec3 shIrr(vec3 n){
  return max(uSH[0]*.282095 + uSH[1]*.488603*n.y + uSH[2]*.488603*n.z + uSH[3]*.488603*n.x
    + uSH[4]*1.092548*n.x*n.y + uSH[5]*1.092548*n.y*n.z + uSH[6]*.315392*(3.*n.z*n.z-1.)
    + uSH[7]*1.092548*n.x*n.z + uSH[8]*.546274*(n.x*n.x-n.y*n.y), vec3(0.));
}
vec2 equi(vec3 d){ return vec2(atan(d.x,-d.z)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5); }
vec3 envAt(vec3 d, float rough){
  vec3 c = unpackHdr(textureLod(uEnv, equi(d), rough*6.).rgb)*uEnvK;
  return mix(c, shIrr(d), smoothstep(.45,1.,rough));
}
float shadowAt(vec3 p, vec3 n){
  if(uShP.w<.5) return 1.;
  vec3 L=uLPos[0].w>0.?normalize(uLPos[0].xyz-p):uLPos[0].xyz;
  float slope=1.-sat(dot(normalize(n),L));
  vec4 s=uShMat*vec4(p+n*uShP.y*(1.+slope*2.5)+L*(.002+slope*.006),1.); vec3 c=s.xyz/s.w;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
  float a=hash12(gl_FragCoord.xy)*6.283; float r=uShP.x*uShP.z; float acc=0.;
  for(int i=0;i<SHTAPS;i++){ float f=float(i); float ang=a+f*2.39996; float rr=sqrt((f+.5)/float(SHTAPS))*r;
    acc+=texture(uShadow, vec3(c.xy+vec2(cos(ang),sin(ang))*rr, c.z-.0012-slope*.001)); }
  return acc/float(SHTAPS);
}
// Returns radiance arriving at p; L points to the light.
vec3 lightAt(int i, vec3 p, out vec3 L){
  vec4 lp=uLPos[i]; vec3 col=uLCol[i].rgb;
  if(lp.w<=0.){ L=lp.xyz; return col; }
  vec3 d=lp.xyz-p; float dist=length(d); L=d/max(dist,1e-4);
  float att=1./(.25+dist*dist);
  att*=sat(1.-pow(dist/lp.w,4.));
  if(uLDir[i].w>-1.5) att*=smoothstep(uLDir[i].w, mix(uLDir[i].w,1.,.5), dot(-L,uLDir[i].xyz));
  return col*att;
}
float D_GGX(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Smith(float nv,float nl,float a){ float k=a*.5; return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
vec3 F_S(vec3 f0,float vh){ return f0+(1.-f0)*pow(sat(1.-vh),5.); }
vec3 envBRDF(vec3 f0,float r,float nv){ const vec4 c0=vec4(-1,-.0275,-.572,.022); const vec4 c1=vec4(1,.0425,1.04,-.04);
  vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
vec3 specGGX(vec3 n,vec3 v,vec3 l,float r,vec3 f0){ vec3 h=normalize(v+l); float nl=sat(dot(n,l)),nv=clamp(dot(n,v),1e-3,1.);
  float a=max(r*r,.004); return D_GGX(sat(dot(n,h)),a)*V_Smith(nv,nl,a)*F_S(f0,sat(dot(v,h)))*nl; }
vec3 perturb(vec3 n, vec3 p, vec2 uv, vec3 tn){
  vec3 dp1=dFdx(p),dp2=dFdy(p); vec2 du1=dFdx(uv),du2=dFdy(uv);
  vec3 dp2p=cross(dp2,n),dp1p=cross(n,dp1);
  vec3 T=dp2p*du1.x+dp1p*du2.x; vec3 B=dp2p*du1.y+dp1p*du2.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  return normalize(T*inv*tn.x+B*inv*tn.y+n*tn.z);
}
vec3 applyFog(vec3 c, vec3 p){
  vec3 d=p-cameraPosition; float dist=length(d);
  float h=exp(-max(p.y-uFogP.z,0.)*uFogP.y);
  float f=min(1.-exp(-dist*uFogP.x*h),uFogP.w);
  c=mix(c,uFog.rgb,f*uFog.a);
  c=mix(c,uAirF.rgb,min(.16,1.-exp(-max(dist-uAirS,0.)*uAirF.a)));
  // one bad pixel would black out the whole frame through bloom
  return (any(isnan(c))||any(isinf(c)))?vec3(0.):clamp(c,0.,64.);
}
// Standard metal/rough shading.
vec3 shade(vec3 p, vec3 n, vec3 alb, float rough, float metal, float ao){
  vec3 v=normalize(cameraPosition-p); float nv=clamp(dot(n,v),1e-3,1.);
  vec3 f0=mix(vec3(.04),alb,metal); vec3 dif=alb*(1.-metal);
  vec3 c=vec3(0.);
  float sh=shadowAt(p,n);
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 l; vec3 lc=lightAt(i,p,l); if(i==0) lc*=sh;
    float nl=sat(dot(n,l)); if(nl<=0.) continue;
    c+=lc*(dif*nl/PI + specGGX(n,v,l,max(rough,uLCol[i].w),f0)); }
  vec3 r=reflect(-v,n);
  c+=dif*shIrr(n)*ao + envAt(r,rough)*envBRDF(f0,rough,nv)*mix(ao,1.,.3);
  return c;
}
`;

// Silhouette parallax occlusion mapping. The mesh is the outer shell of a relief
// layer `D` metres deep. A view ray is marched through that layer until it meets
// the height field; a ray that leaves the layer first, past the edge of a block or
// over the curve of a rounded body, is discarded so the outline follows the relief.
// Define `float pomH(vec2 uv)` (1 = on the shell) before including this.
// POM_STEPS comes from the quality tier; 0 turns the march off.
export const POM = /* glsl */`
#ifndef POM_STEPS
#define POM_STEPS 0
#endif
struct Pom { vec2 uv; float z; float t; bool hit; };
// Depth below the shell after travelling t along a ray that entered at cosine c.
float pomZ(float t, float c, float R){ return R>0.?R-sqrt(max(R*R-2.*R*c*t+t*t,0.)):t*c; }
// duv: uv travelled per metre of ray. R: radius of curvature, 0 for a flat face.
// tOut: distance at which the ray leaves a flat face sideways.
Pom pomMarch(vec2 uv, vec2 duv, float c, float D, float R, float tOut){
  Pom o=Pom(uv,0.,0.,true);
#if POM_STEPS>0
  c=max(c,.04);
  float tEnd, tEsc=tOut;
  if(R>0.){ float b=R*c, q=b*b-(2.*R*D-D*D); tEsc=2.*b; tEnd=q>0.?b-sqrt(q):tEsc; }
  else tEnd=D/c;
  bool escapes=tEsc<tEnd||(R>0.&&tEsc<=tEnd);
  float tMax=min(tEnd,tEsc);
  float n=mix(float(POM_STEPS),max(4.,float(POM_STEPS)*.35),c);
  float dt=tMax/n, jit=hash12(gl_FragCoord.xy)*.5;
  float t0=0., g0=1.-pomH(uv)-pomZ(0.,c,R)/D;
  if(g0<=0.) return o;
  for(int i=1;i<=POM_STEPS;i++){
    if(float(i)>n+1.) break;
    float t=min(tMax,(float(i)-jit)*dt); if(float(i)>=n) t=tMax;
    float g=1.-pomH(uv+duv*t)-pomZ(t,c,R)/D;
    if(g<=0.||(t>=tMax&&!escapes)){
      // refine the crossing
      float a=t0, b=t, ga=g0, gb=g;
      for(int k=0;k<3;k++){ float m=.5*(a+b), gm=1.-pomH(uv+duv*m)-pomZ(m,c,R)/D; if(gm>0.){a=m;ga=gm;}else{b=m;gb=gm;} }
      t=mix(a,b,sat(ga/max(ga-gb,1e-4)));
      return Pom(uv+duv*t,sat(pomZ(t,c,R)/D),t,true);
    }
    t0=t; g0=g;
    if(t>=tMax) break;
  }
  if(escapes) return Pom(uv,0.,tMax,false);
  return Pom(uv+duv*tMax,1.,tMax,true);
#else
  return o;
#endif
}
// Soft shadow the relief casts on itself. duv: uv per unit of depth toward the light.
float pomShadow(Pom p, vec2 duv){
#if POM_STEPS>8
  if(p.z<.02) return 1.;
  float s=1.; const int N=POM_STEPS/3;
  for(int i=1;i<=N;i++){ float dz=p.z*float(i)/float(N); float over=(1.-p.z+dz)-pomH(p.uv+duv*dz);
    s=min(s,sat(1.+over*6./(.3+dz))); }
  return s;
#else
  return 1.;
#endif
}
// World-space gradient of u and v per metre, from screen derivatives.
void uvFrame(vec3 p, vec3 n, vec2 uv, out vec3 gu, out vec3 gv){
  vec3 a=dFdx(p), b=dFdy(p); vec2 da=dFdx(uv), db=dFdy(uv);
  vec3 pa=cross(b,n), pb=cross(n,a); float det=dot(a,pa); det=abs(det)<1e-12?1e-12:det;
  gu=(pa*da.x+pb*db.x)/det; gv=(pa*da.y+pb*db.y)/det;
}
`;
