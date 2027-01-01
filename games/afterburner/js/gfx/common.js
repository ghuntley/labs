// Shared GLSL chunks.

export const NOISE = `
#define PI 3.14159265
#define TAU 6.28318531
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float h1(ivec2 p){ return float(pcg(uint(p.x)+pcg(uint(p.y))))*(1./4294967295.); }
vec2 h2(ivec2 p){ uint a=pcg(uint(p.x)*1597334677u^pcg(uint(p.y))); uint b=pcg(a); return vec2(float(a),float(b))*(1./4294967295.); }
vec3 h3(ivec3 p){ uint a=pcg(uint(p.x)+pcg(uint(p.y)+pcg(uint(p.z)))); uint b=pcg(a); uint c=pcg(b); return vec3(float(a),float(b),float(c))*(1./4294967295.); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
ivec2 wrapi(ivec2 i, int per){ return (i+per*64)%per; }
// Tileable gradient noise with derivatives. per = period in cells.
vec2 grad2(ivec2 i,int per,int seed){ float a=h1(wrapi(i,per)+ivec2(seed*131,seed*71))*TAU; return vec2(cos(a),sin(a)); }
vec3 gnoised(vec2 x,int per,int seed){
  vec2 fl=floor(x); ivec2 i=ivec2(fl); vec2 f=x-fl;
  vec2 u=f*f*f*(f*(f*6.-15.)+10.); vec2 du=30.*f*f*(f*(f-2.)+1.);
  vec2 ga=grad2(i,per,seed), gb=grad2(i+ivec2(1,0),per,seed), gc=grad2(i+ivec2(0,1),per,seed), gd=grad2(i+ivec2(1,1),per,seed);
  float va=dot(ga,f), vb=dot(gb,f-vec2(1,0)), vc=dot(gc,f-vec2(0,1)), vd=dot(gd,f-vec2(1,1));
  float k=va-vb-vc+vd;
  return vec3(va+u.x*(vb-va)+u.y*(vc-va)+u.x*u.y*k,
    ga+u.x*(gb-ga)+u.y*(gc-ga)+u.x*u.y*(ga-gb-gc+gd)+du*(u.yx*k+vec2(vb,vc)-va));
}
float gnoise(vec2 x,int per,int seed){ return gnoised(x,per,seed).x; }
vec2 gradR(ivec2 i,ivec2 per,int seed){ i=(i+per*64)%per; float a=h1(i+ivec2(seed*131,seed*71))*TAU; return vec2(cos(a),sin(a)); }
float gnoise2(vec2 x,ivec2 per,int seed){
  vec2 fl=floor(x); ivec2 i=ivec2(fl); vec2 f=x-fl; vec2 u=f*f*(3.-2.*f);
  return mix(mix(dot(gradR(i,per,seed),f),dot(gradR(i+ivec2(1,0),per,seed),f-vec2(1,0)),u.x),
             mix(dot(gradR(i+ivec2(0,1),per,seed),f-vec2(0,1)),dot(gradR(i+ivec2(1,1),per,seed),f-vec2(1,1)),u.x),u.y);
}
float fbm(vec2 uv,int per,int oct,int seed){
  float a=.5,s=0.,n=0.;
  for(int i=0;i<oct;i++){ s+=a*gnoise(uv*float(per),per,seed+i); n+=a; a*=.5; per*=2; }
  return s/n;
}
// Tileable worley: x = F1, y = F2
vec2 worley(vec2 x,int per,int seed){
  ivec2 i=ivec2(floor(x)); vec2 f=fract(x); vec2 d=vec2(9.);
  for(int y=-1;y<=1;y++)for(int X=-1;X<=1;X++){
    ivec2 o=ivec2(X,y); vec2 r=vec2(o)+h2(wrapi(i+o,per)+seed*17)-f; float l=dot(r,r);
    if(l<d.x){d.y=d.x;d.x=l;}else if(l<d.y)d.y=l;
  }
  return sqrt(d);
}
`;

export const NOISE3 = `
ivec3 wrap3(ivec3 i,int per){ return (i+per*64)%per; }
float gnoise3(vec3 x,int per){
  ivec3 i=ivec3(floor(x)); vec3 f=fract(x); vec3 u=f*f*f*(f*(f*6.-15.)+10.);
  float r=0.;
  #define G(a,b,c) dot(normalize(h3(wrap3(i+ivec3(a,b,c),per))*2.-1.+1e-4), f-vec3(a,b,c))
  return mix(mix(mix(G(0,0,0),G(1,0,0),u.x),mix(G(0,1,0),G(1,1,0),u.x),u.y),
             mix(mix(G(0,0,1),G(1,0,1),u.x),mix(G(0,1,1),G(1,1,1),u.x),u.y),u.z);
  #undef G
}
float worley3(vec3 x,int per){
  ivec3 i=ivec3(floor(x)); vec3 f=fract(x); float d=9.;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int X=-1;X<=1;X++){
    ivec3 o=ivec3(X,y,z); vec3 r=vec3(o)+h3(wrap3(i+o,per)+7)-f; d=min(d,dot(r,r));
  }
  return sqrt(d);
}
`;

// Frame-wide lighting and atmosphere. Colours are linear radiance.
export const ENV = `
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;    // irradiance-ish from above
uniform vec3 uGndAmb;    // bounce from below
uniform vec4 uFog;       // x density, y height falloff, z base height, w max
uniform vec3 uFogCol;
uniform vec3 uFogSun;
uniform vec3 uCam;       // camera world position
uniform float uTime;
uniform sampler2D uSky;  // equirect-ish sky LUT
uniform sampler2D uEnv;  // blurred environment with mips

vec2 skyUv(vec3 d){
  float az=atan(d.x,-d.z)/6.28318531+.5;
  float el=asin(clamp(d.y,-1.,1.))/1.5707963;
  return vec2(az,.5+.5*sign(el)*sqrt(abs(el)));
}
vec3 skyCol(vec3 d){ return textureLod(uSky,skyUv(d),0.).rgb; }
vec3 envCol(vec3 d,float lod){ return textureLod(uEnv,skyUv(d),lod).rgb; }

float fogAmount(vec3 rd,float dist){
  float h0=uCam.y-uFog.z;
  float k=uFog.y;
  float a=uFog.x*exp(-max(h0,-200.)*k);
  float t=rd.y*dist*k;
  float f=abs(t)>.001?(1.-exp(-t))/t:1.;
  return min(1.-exp(-a*f*dist),uFog.w);
}
vec3 fogColor(vec3 rd){
  float s=max(dot(rd,uSunDir),0.);
  vec3 hz=skyCol(normalize(vec3(rd.x,max(rd.y,.02)*.35+.02,rd.z)));
  return hz*uFogCol+uFogSun*(pow(s,8.)*.6+pow(s,48.)*.8);
}
vec3 applyFog(vec3 c,vec3 rd,float dist){ return mix(c,fogColor(rd),fogAmount(rd,dist)); }
vec3 ambient(vec3 n){ return mix(uGndAmb,uSkyAmb,n.y*.5+.5); }
`;

export const BRDF = `
float D_GGX(float nh,float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(3.14159265*d*d); }
float V_Smith(float nv,float nl,float a){ float k=a*.5; return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
vec3 F_Schlick(vec3 f0,float vh){ float f=pow(clamp(1.-vh,0.,1.),5.); return f0+(1.-f0)*f; }
vec3 envBRDF(vec3 f0,float r,float nv){
  const vec4 c0=vec4(-1,-.0275,-.572,.022); const vec4 c1=vec4(1,.0425,1.04,-.04);
  vec4 rr=r*c0+c1; float a004=min(rr.x*rr.x,exp2(-9.28*nv))*rr.x+rr.y;
  vec2 ab=vec2(-1.04,1.04)*a004+rr.zw; return f0*ab.x+ab.y;
}
`;
