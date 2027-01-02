// GLSL for the forward renderer.

export const MAX_LIGHTS = 8;

export const COMMON = `
layout(std140) uniform Frame {
  mat4 uViewProj; mat4 uView; mat4 uShadowMat; mat4 uInvViewProj;
  vec4 uCam;        // xyz, time
  vec4 uSunDir;     // xyz toward sun, w shadow texel
  vec4 uSunCol;     // rgb, w exposure
  vec4 uSkyZen;     // rgb, w haze
  vec4 uSkyHor;     // rgb, w fog density
  vec4 uGroundCol;  // rgb bounce, w ambient
  vec4 uMisc;       // x light count, y shadow on, z traced on, w wet
  vec4 uField;      // xy origin, z 1/size, w unused  (traced light field mapping)
  vec4 uLightPos[${MAX_LIGHTS}];  // xyz, radius
  vec4 uLightCol[${MAX_LIGHTS}];
  vec4 uScreen;     // w, h, 1/w, 1/h
};
#define PI 3.14159265
float sat(float x){ return clamp(x,0.,1.); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

export const SKYFN = `
vec3 skyColor(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyHor.rgb, uSkyZen.rgb, pow(h, 0.45));
  float sd = max(dot(d, uSunDir.xyz), 0.0);
  c += uSunCol.rgb * (pow(sd, 8.0)*0.06 + pow(sd, 64.0)*0.12) * uSkyZen.w;
  c = mix(c, uSkyHor.rgb*1.05, exp(-h*9.0)*0.5*uSkyZen.w);
  if (d.y < 0.0) c = mix(uSkyHor.rgb, uGroundCol.rgb*0.6 + uSkyHor.rgb*0.3, sat(-d.y*4.0));
  return c;
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 v = wp - uCam.xyz; float dist = length(v); vec3 d = v/max(dist,1e-3);
  float fh = exp(-max(wp.y, 0.0)/260.0);
  float f = 1.0 - exp(-dist*uSkyHor.w*(0.35+0.65*fh));
  vec3 fc = skyColor(normalize(vec3(d.x, max(d.y,0.02)*0.6, d.z)));
  return mix(c, fc, sat(f));
}
`;

export const LIGHTFN = `
uniform sampler2DShadow tShadow;
uniform sampler2D tField;   // rgb = traced bounce + sky irradiance, a = sun visibility
uniform sampler2D tNoise;
float shadowMap(vec3 wp, vec3 n){
  if (uMisc.y < 0.5) return 1.0;
  vec4 s = uShadowMat*vec4(wp + n*0.03, 1.0);
  vec3 p = s.xyz*0.5+0.5;
  if (p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.) return 1.0;
  float t = uSunDir.w; float z = p.z-0.0015;
#if SHADOW_TAPS > 1
  float a = ign(gl_FragCoord.xy)*6.283; vec2 r = vec2(cos(a),sin(a))*t*1.6; vec2 q = vec2(-r.y,r.x);
  float v = texture(tShadow, vec3(p.xy+r, z)) + texture(tShadow, vec3(p.xy-r, z)) + texture(tShadow, vec3(p.xy+q, z)) + texture(tShadow, vec3(p.xy-q, z));
  v *= 0.25;
#else
  float v = texture(tShadow, vec3(p.xy, z));
#endif
  vec2 e = smoothstep(vec2(0.0), vec2(0.08), p.xy)*smoothstep(vec2(1.0), vec2(0.92), p.xy);
  return mix(1.0, v, e.x*e.y);
}
vec4 lightField(vec3 wp){
  vec2 uv = (wp.xz - uField.xy)*uField.z;
  vec2 e = smoothstep(vec2(0.),vec2(.06),uv)*smoothstep(vec2(1.),vec2(.94),uv);
  return mix(vec4(.85,.85,.85,1.), texture(tField, uv), uMisc.z>.5 ? e.x*e.y : 1.);
}
float D_GGX(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d+1e-5); }
float V_Smith(float nv, float nl, float a){ float k=a*0.5; return 0.25/((nv*(1.-k)+k)*(nl*(1.-k)+k)+1e-4); }
vec3 F_Schlick(vec3 f0, float vh){ return f0 + (1.-f0)*pow(1.-vh, 5.); }

struct Surf { vec3 alb; vec3 n; float rough; float metal; float ao; float wrap; float sheen; vec3 emis; };

vec3 directLight(Surf s, vec3 V, vec3 L, vec3 col){
  float ndl = dot(s.n, L);
  float nl = sat(ndl);
  float w = sat((ndl + s.wrap)/(1.0+s.wrap));
  if (w <= 0.0) return vec3(0);
  vec3 H = normalize(V+L);
  float nv = max(dot(s.n,V),1e-3), nh = sat(dot(s.n,H)), vh = sat(dot(V,H));
  float a = max(s.rough*s.rough, 0.003);
  vec3 f0 = mix(vec3(0.04), s.alb, s.metal);
  vec3 F = F_Schlick(f0, vh);
  vec3 spec = F * min(D_GGX(nh,a)*V_Smith(nv,nl,a), 60.0) * nl;
  vec3 diff = s.alb*(1.-s.metal)*(1.-F)*w;
  // light bleeding red through the terminator sells skin
  if (s.wrap > 0.2) diff *= mix(vec3(1.0,0.55,0.42), vec3(1.0), sat(ndl*2.5+0.2));
  vec3 sheen = s.sheen * pow(1.-nv, 4.0) * w * (s.alb*0.8+0.2);
  return (diff/PI + spec + sheen*0.3)*col;
}
vec3 ambientLight(Surf s, vec3 V, vec3 wp, vec3 irr){
  float up = s.n.y*0.5+0.5;
  vec3 skyA = mix(uSkyHor.rgb, uSkyZen.rgb, 0.5);
  vec3 hemi = mix(uGroundCol.rgb, skyA, up);
  vec3 amb = hemi*irr*uGroundCol.w;
  float nv = max(dot(s.n,V),1e-3);
  vec3 f0 = mix(vec3(0.04), s.alb, s.metal);
  vec3 F = f0 + (max(vec3(1.-s.rough), f0)-f0)*pow(1.-nv,5.);
  vec3 R = reflect(-V, s.n);
  vec3 env = mix(skyColor(R), hemi, s.rough*0.8) * mix(1.0, 0.25, s.rough);
  float specOcc = sat(s.ao*1.2) * sat(dot(irr, vec3(0.33))*1.5);
  return (s.alb*(1.-s.metal)*amb + env*F*specOcc*(1.-s.rough*0.6))*s.ao;
}
vec3 pointLights(Surf s, vec3 V, vec3 wp){
  vec3 acc = vec3(0);
  int n = int(uMisc.x);
  for (int i=0;i<${MAX_LIGHTS};i++){
    if (i>=n) break;
    vec3 d = uLightPos[i].xyz - wp; float r = uLightPos[i].w; float d2 = dot(d,d);
    if (d2 > r*r) continue;
    float dist = sqrt(d2); float att = sat(1.-d2/(r*r)); att = att*att/(1.+d2*0.08);
    vec3 L = d/max(dist,1e-3);
    float nl = sat((dot(s.n,L)+0.3)/1.3);
    vec3 H = normalize(V+L);
    float sp = pow(sat(dot(s.n,H)), mix(90.,8.,s.rough))*(1.-s.rough)*0.8;
    acc += (s.alb*nl*(1.-s.metal*0.7) + sp*nl)*uLightCol[i].rgb*att;
  }
  return acc;
}
vec3 safe(vec3 c){ return (any(isnan(c))||any(isinf(c))) ? vec3(0) : clamp(c, 0., 64.); }
`;

// ------------------------------------------------------------------ characters
export const CHAR_VS = COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aCanon;
layout(location=4) in vec3 aCol; layout(location=5) in vec4 aMat; layout(location=6) in vec4 aJ; layout(location=7) in vec4 aW;
layout(location=8) in vec3 aEA; layout(location=9) in vec3 aEB;
layout(std140) uniform Bones { vec4 uB[192]; };
uniform vec2 uExpr; uniform mat4 uLightVP; uniform float uInflate;
out vec3 vW; out vec3 vN; out vec2 vUv; out vec3 vC; out vec3 vCol; out vec4 vMat; flat out float vId; out vec4 vIrr;
uniform sampler2D tFieldV; uniform vec4 uAnchor; // xyz sample point, w height above ground
void main(){
  vIrr = mix(textureLod(tFieldV,(uAnchor.xz-uField.xy)*uField.z,0.), vec4(1.), clamp(uAnchor.w/40.,0.,.85));
  vec3 p = aPos + aEA*uExpr.x + aEB*uExpr.y + aNrm*uInflate;
  vec4 P = vec4(p,1.);
  ivec4 j = ivec4(aJ)*3;
  vec4 r0 = uB[j.x]*aW.x + uB[j.y]*aW.y + uB[j.z]*aW.z + uB[j.w]*aW.w;
  vec4 r1 = uB[j.x+1]*aW.x + uB[j.y+1]*aW.y + uB[j.z+1]*aW.z + uB[j.w+1]*aW.w;
  vec4 r2 = uB[j.x+2]*aW.x + uB[j.y+2]*aW.y + uB[j.z+2]*aW.z + uB[j.w+2]*aW.w;
  vW = vec3(dot(r0,P),dot(r1,P),dot(r2,P));
  vN = vec3(dot(r0.xyz,aNrm),dot(r1.xyz,aNrm),dot(r2.xyz,aNrm));
  vUv=aUv; vC=aCanon; vCol=aCol; vMat=aMat; vId=aMat.x;
#ifdef SHADOW
  gl_Position = uLightVP*vec4(vW,1.);
#else
  gl_Position = uViewProj*vec4(vW,1.);
#endif
}`;
export const DEPTH_FS = `void main(){}`;

export const CHAR_FS = COMMON + SKYFN + LIGHTFN + `
in vec3 vW; in vec3 vN; in vec2 vUv; in vec3 vC; in vec3 vCol; in vec4 vMat; flat in float vId; in vec4 vIrr;
uniform sampler2D tSkin, tSkinN, tM1, tM2;
uniform vec4 uBrow;   // rgb, strength
uniform vec4 uLips;   // rgb, strength
uniform vec4 uSkin2;  // rgb second colour, w scalp
uniform vec4 uFlash;  // rgb, amount
uniform vec4 uRim;    // rgb aura rim, strength
uniform vec4 uParams; // x muscle, y dissolve (negative: screen-door fade), z skin avg lum, w hair glow
uniform vec3 uTint;
out vec4 o;

mat3 tbn(vec3 N, vec3 p, vec2 uv){
  vec3 dp1=dFdx(p), dp2=dFdy(p); vec2 du1=dFdx(uv), du2=dFdy(uv);
  vec3 dp2p=cross(dp2,N), dp1p=cross(N,dp1);
  vec3 T=dp2p*du1.x+dp1p*du2.x, B=dp2p*du1.y+dp1p*du2.y;
  float m=max(dot(T,T),dot(B,B)); if(m<1e-20) return mat3(vec3(0),vec3(0),N);
  float im=inversesqrt(m); return mat3(T*im,B*im,N);
}
vec3 bump(vec3 N, float h, float k){
  vec3 dx=dFdx(vW), dy=dFdy(vW); vec3 r1=cross(dy,N), r2=cross(N,dx); float det=dot(dx,r1);
  if(abs(det)<1e-12) return N;
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  return normalize(abs(det)*N - g*k);
}
float spots(vec3 p, float f){ // cellular-ish dots
  vec3 q=p*f; vec3 i=floor(q); vec3 u=fract(q)-.5;
  float h=hash12(i.xy+i.z*17.); vec3 o3=(vec3(h,fract(h*7.3),fract(h*13.1))-.5)*.36;
  return smoothstep(.3,.25,length((u-o3)*vec3(1.,1.2,1.)))*step(.3,h);
}
float glyph(vec2 p, float g){
  // a ring with a few brush strokes, suggesting a school crest
  float r=length(p); float ring=smoothstep(.40,.42,r)*smoothstep(.48,.46,r);
  float s=0.;
  #define SEG(a,b,w) s=max(s, 1.-smoothstep(w,w+.03,length((p-a)-(b-a)*sat(dot(p-a,b-a)/dot(b-a,b-a)))))
  if(g<0.5){ SEG(vec2(-.2,.2),vec2(.2,.2),.035); SEG(vec2(-.05,.3),vec2(-.22,.08),.035); SEG(vec2(-.18,.1),vec2(.18,.1),.03); SEG(vec2(-.18,-.14),vec2(.18,-.14),.03);
    SEG(vec2(-.18,.1),vec2(-.18,-.14),.03); SEG(vec2(.18,.1),vec2(.18,-.14),.03); SEG(vec2(-.18,-.02),vec2(.18,-.02),.025); SEG(vec2(0.,.1),vec2(0.,-.26),.035); SEG(vec2(0.,-.26),vec2(.26,-.26),.035); SEG(vec2(.26,-.26),vec2(.27,-.18),.03);}
  else { SEG(vec2(-.22,.18),vec2(.22,.18),.04); SEG(vec2(0.,.3),vec2(0.,-.28),.04); SEG(vec2(-.2,-.05),vec2(.2,-.05),.04); SEG(vec2(-.25,-.25),vec2(.25,-.25),.04); }
  return max(ring,s);
}

void main(){
  int id=int(vId+.5);
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam.xyz-vW);
  Surf s; s.alb=vCol; s.n=N; s.rough=vMat.y; s.metal=0.; s.ao=vMat.z; s.wrap=0.08; s.sheen=0.; s.emis=vec3(0);
  float pat=vMat.w;
  vec2 tuv = vec2(vC.x+vC.z*0.7, vC.y+vC.z*0.4);
  if(uParams.y<0.){ if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))< -uParams.y) discard; }
  if(uParams.y>0.){ float d=texture(tNoise,tuv*3.).r; if(d<uParams.y) discard; s.emis+=uRim.rgb*smoothstep(uParams.y+.08,uParams.y,d)*4.; }

  if(id<=1){
    vec3 tex=texture(tSkin,vUv).rgb; vec4 m1=texture(tM1,vUv); vec4 m2=texture(tM2,vUv);
    vec3 tn=texture(tSkinN,vUv).xyz*2.-1.; tn.y=-tn.y; tn.xy*=uParams.x*(id==1?0.8:1.0);
    mat3 T=tbn(N,vW,vUv); s.n=normalize(T*normalize(tn));
    s.ao*=mix(.7,1.,m2.r); s.wrap=0.4;
    float lum=dot(tex,vec3(.3,.59,.11));
    if(id==0){
      s.alb=tex*vCol*1.08;
      s.rough=mix(.6,.42,m2.g);
      float nz=texture(tNoise,vUv*40.).g;
      s.alb=mix(s.alb,uBrow.rgb,sat(m1.r*uBrow.a*1.2));
      s.alb=mix(s.alb,uBrow.rgb*(.7+.6*nz),sat(m1.g*uSkin2.a));
      s.rough=mix(s.rough,.7,m1.g*uSkin2.a);
    } else {
      float det=clamp(lum/uParams.z,.6,1.2);
      s.alb=vCol*mix(1.,det,.3);
      if(pat>0.5&&pat<1.5) s.alb=mix(s.alb,uSkin2.rgb,spots(vC,26.));                       // spots
      else if(pat>1.5&&pat<2.5){ float l=sin(vC.y*260.+texture(tNoise,tuv*4.).r*6.); s.alb*=.85+.15*l; s.n=bump(s.n,l,.0006);} // striations
      else if(pat>2.5&&pat<3.5){ float sc=texture(tNoise,tuv*18.).b; s.alb*=.8+.3*sc; s.n=bump(s.n,sc,.001);}               // scales
      s.alb=mix(s.alb,uBrow.rgb,sat(m1.r*uBrow.a));
      s.alb=mix(s.alb,uBrow.rgb,sat(m1.g*uSkin2.a));
      s.alb*=1.-m2.b*.6;
      s.wrap=0.25;
    }
    s.alb=mix(s.alb,uLips.rgb,smoothstep(.3,.8,m1.b)*uLips.a);
  } else if(id==2||id==11){
    vec4 nz=texture(tNoise,tuv*(id==2?2.2:3.0));
    float fold = sin((vC.y*30.+vC.x*14.)+nz.r*10.)*.5+.5;
    float weave = texture(tNoise,tuv*14.).g;
    if(id==2){
      s.n=bump(N, fold*0.7+nz.g*0.5, .004);
      s.alb*=(.9+.14*fold)*(.95+.1*weave);
      s.sheen=.5; s.ao*=.85+.15*fold;
      if(pat>0.5&&pat<1.5) s.alb*=.75+.25*step(.5,fract(vC.y*60.));   // wraps
    } else {
      s.n=bump(N, nz.g, .0015); s.sheen=.35; s.alb*=.94+.1*weave;
      if(pat>0.5&&pat<1.5){ float r=abs(sin(atan(vC.x,vC.z)*40.)); s.n=bump(N,r,.0008); s.alb*=.85+.15*r; }
    }
  } else if(id==3||id==9){
    vec4 nz=texture(tNoise,tuv*5.);
    s.rough=clamp(s.rough+(nz.r-.5)*.25,.08,1.);
    s.alb*=.92+.12*nz.g;
    if(id==9) s.metal=1.;
    if(pat>0.5&&pat<1.5){ // segmented abdominal plates
      float band=step(abs(vC.x),.1+ (1.27-vC.y)*.15)*step(vC.y,1.27-abs(vC.x)*.2)*step(0.,vC.z);
      float r=smoothstep(.0,.15,abs(fract(vC.y*22.)-.5)); float c=smoothstep(.0,.1,abs(fract(vC.x*18.+.5)-.5));
      float g=mix(1.,min(r,c),band); s.alb=mix(s.alb,vec3(.62,.42,.16),band); s.alb*=.45+.55*g; s.n=bump(N,g,.004);
    } else if(pat>1.5&&pat<2.5){ s.alb=mix(s.alb,uSkin2.rgb,spots(vC,30.)); }
    else if(pat>2.5&&pat<3.5){ float r=smoothstep(.0,.2,abs(fract(vC.y*30.)-.5)); s.alb*=.6+.4*r; s.n=bump(N,r,.003); }
    else if(pat>3.5){ float r=smoothstep(.0,.2,abs(fract((vC.x+vC.z)*30.)-.5)); s.alb*=.6+.4*r; s.n=bump(N,r,.003); }
  } else if(id==4){
    float st=texture(tNoise,vec2(vUv.x*1.2,vUv.y*.08)).g; float st2=sin(vUv.x*60.+st*6.)*.5+.5;
    s.alb*=.7+.45*st*(.7+.3*st2)+.1;
    s.n=bump(N,st2*.5+st,.0006);
    s.sheen=.25; s.wrap=.3;
    // anisotropic-looking sheen band
    float band=pow(sat(1.-abs(dot(N,normalize(V+uSunDir.xyz))-.75)*4.),3.);
    s.emis+=(s.alb+.02)*uSunCol.rgb*.04*band*(.5+st)*s.ao;
    s.emis+=s.alb*pat*(1.2+st);
  } else if(id==5){
    vec3 d=normalize(vC); float r=length(d.xy);
    float front=step(0.,d.z);
    float iris=smoothstep(.50,.46,r)*front, pupil=smoothstep(.22,.19,r)*front;
    float fib=.75+.5*texture(tNoise,vec2(atan(d.y,d.x)*1.,r*.5)).g;
    vec3 ic=vCol*fib*mix(1.3,.5,smoothstep(.25,.48,r));
    s.alb=mix(vec3(.78,.74,.70),ic,iris); s.alb=mix(s.alb,vec3(.01),pupil);
    s.alb*=mix(1.,.45,smoothstep(.1,.6,d.y)); // lid shadow
    s.ao=.7; s.rough=.06; s.wrap=.3;
    s.emis+=vCol*iris*(1.-pupil)*pat*4.;
  } else if(id==6){
    vec4 nz=texture(tNoise,tuv*8.); s.alb*=.85+.3*nz.r; s.rough+=(nz.g-.5)*.3; s.n=bump(N,nz.g,.001);
    if(pat>0.5&&pat<1.5){ float r=step(.5,fract(vC.y*25.+vC.x*8.)); s.alb=mix(s.alb,vec3(.6,.08,.05)*(.7+.3*r),step(abs(vC.x-sign(vC.x)*.112),.012)*step(0.,vC.z)*step(.08,vC.y)); }
  } else if(id==7){ s.emis+=vCol*(1.5+pat*3.); s.alb*=.2;
  } else if(id==8){
    s.rough=max(s.rough,.12); float fr=pow(1.-sat(dot(N,V)),3.);
    s.emis+=vCol*.10*(1.-fr); s.wrap=.3;
    if(pat>0.5) s.alb=mix(s.alb,uSkin2.rgb,spots(vC,34.));
  } else if(id==10){
    if(pat>1.5){ vec2 p=vUv-.5; if(length(p)>.5) discard; float g=glyph(p,pat-2.); s.alb=mix(vCol,vec3(.02),g); s.rough=.8; }
  }
  s.alb*=uTint;
  float sh = shadowMap(vW,N)*mix(.25,1.,vIrr.a);
  vec3 c = directLight(s,V,uSunDir.xyz,uSunCol.rgb*sh);
  c += ambientLight(s,V,vW,max(vIrr.rgb,vec3(.45)));
  c += pointLights(s,V,vW);
  // soft fill from the camera side keeps fighters readable against the sun
  c += s.alb*sat(dot(s.n,V)*.7+.3)*.16*s.ao*(uSkyHor.rgb+uSunCol.rgb*.12);
  float rim = pow(1.-sat(dot(N,V)),3.);
  c += uRim.rgb*rim*uRim.a;
  c += s.emis;
  c = mix(c, uFlash.rgb*(1.5+rim*2.), uFlash.a);
  o=vec4(safe(applyFog(c,vW)),1.);
}`;

export const GHOST_FS = COMMON + `
in vec3 vW; in vec3 vN; uniform vec4 uColor; out vec4 o;
uniform float uSoft;
void main(){ vec3 V=normalize(uCam.xyz-vW); float f=abs(dot(normalize(vN),V)); float r=pow(1.-f,2.);
  float a = uSoft>.5 ? f*f*(.75+.25*sin(vW.y*18.-uCam.w*20.+vW.x*9.)) : .12+r*1.3;
  o=vec4(uColor.rgb*a*uColor.a,1.); }`;

// ------------------------------------------------------------------ sky
export const SKY_VS = `out vec2 vNdc; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.; vNdc=p; gl_Position=vec4(p,1.,1.); }`;
export const SKY_FS = COMMON + SKYFN + `
in vec2 vNdc; uniform sampler2D tNoise; uniform vec4 uCloud; // cover, speed, darkness, stars
uniform vec4 uSkyFx; // rgb tint flash, amount
out vec4 o;
float fbm(vec2 p){ float s=0.,a=.5,t=0.; mat2 R=mat2(.8,.6,-.6,.8); for(int i=0;i<CLOUD_OCT;i++){ s+=a*texture(tNoise,p).r; t+=a; p=R*p*2.07+vec2(.17,.31); a*=.5;} return s/t; }
void main(){
  vec4 w=uInvViewProj*vec4(vNdc,1.,1.); vec3 d=normalize(w.xyz/w.w-uCam.xyz);
  vec3 c=skyColor(d);
  float sd=max(dot(d,uSunDir.xyz),0.);
  c+=uSunCol.rgb*smoothstep(.99955,.9998,sd)*12.;
  c+=uSunCol.rgb*pow(sd,400.)*.6;
  if(d.y>0.005 && uCloud.x>0.){
    vec2 uv=d.xz/(d.y+.1)*.07+vec2(uCam.w*.0012*uCloud.y,0.)+uCam.xz*.00003;
    vec2 wq=vec2(texture(tNoise,uv*.6+.3).r,texture(tNoise,uv*.6+.7).r)-.5;
    uv+=wq*.08;
    float n=fbm(uv); float th=.62-uCloud.x*.3;
    float cov=smoothstep(th,th+.22,n);
    float n2=fbm(uv+uSunDir.xz*.012);
    float lit=sat(.6+(n-n2)*9.);
    vec3 cc=mix(uSkyZen.rgb*.6+uSkyHor.rgb*.4, uSunCol.rgb*.4+uSkyHor.rgb*.35, lit);
    cc+=uSunCol.rgb*pow(sd,6.)*.3*(1.-cov*.6);
    cc*=1.-uCloud.z;
    c=mix(c,cc,cov*smoothstep(.005,.18,d.y)*.85);
  }
  c+=uSkyFx.rgb*uSkyFx.a;
  o=vec4(clamp(c,0.,64.),1.);
}`;

// ------------------------------------------------------------------ terrain
export const TERRAIN_VS = COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aScorch;
out vec3 vW; out vec3 vN; out float vS;
void main(){ vW=aPos; vN=aNrm; vS=aScorch; gl_Position=uViewProj*vec4(aPos,1.); }`;

const ROCK = `
uniform sampler2D tRock, tRockN, tDirt, tDirtN;
uniform vec3 uLow, uHigh, uRockC, uDust;
vec3 tri(sampler2D t, vec3 p, vec3 w){ return texture(t,p.zy).rgb*w.x + texture(t,p.xz).rgb*w.y + texture(t,p.xy).rgb*w.z; }
vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w, float k){
  vec3 a=texture(t,p.zy).xyz*2.-1., b=texture(t,p.xz).xyz*2.-1., c=texture(t,p.xy).xyz*2.-1.;
  a.xy*=k; b.xy*=k; c.xy*=k;
  // whiteout blend
  vec3 na=vec3(a.xy+n.zy, abs(a.z)*n.x), nb=vec3(b.xy+n.xz, abs(b.z)*n.y), nc=vec3(c.xy+n.xy, abs(c.z)*n.z);
  return normalize(na.zyx*w.x + nb.xzy*w.y + nc.xyz*w.z);
}
`;

export const TERRAIN_FS = COMMON + SKYFN + LIGHTFN + ROCK + `
in vec3 vW; in vec3 vN; in float vS;
uniform vec4 uPlaza; // x,z,half,on
uniform vec4 uTerr;  // x water level, y grassiness, z strata, w detail
out vec4 o;
const mat2 ROT=mat2(.8,.6,-.6,.8);
float strataAt(float y, float w){ return texture(tNoise,vec2(w*.3,y*.012)).r*.6+texture(tNoise,vec2(w*.7+.4,y*.05)).g*.4; }
void main(){
  vec3 N=normalize(vN); vec3 toC=uCam.xyz-vW; float dist=length(toC); vec3 V=toC/dist;
  float near=1.-smoothstep(25.,140.,dist);
  vec4 macro=texture(tNoise,vW.xz*.0021); vec4 mid=texture(tNoise,ROT*vW.xz*.011);
  float slope=1.-N.y;
  float rock=smoothstep(.14,.32,slope+(mid.r-.5)*.22);
  vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z;
  // ground: two rotated scales hide tiling
  vec2 uv=vW.xz*.2; vec2 uv2=ROT*vW.xz*.043+.3; vec2 uv3=ROT*ROT*vW.xz*.0071+.6;
  float d0=dot(texture(tDirt,uv).rgb,vec3(.333)), d1=dot(texture(tDirt,uv2).rgb,vec3(.333)), d2=dot(texture(tDirt,uv3).rgb,vec3(.333));
  float dl=mix(mix(d2,d1,.55),mix(d0,d1,.35),near);
  vec3 g=mix(uLow,uHigh,smoothstep(.3,.7,macro.r*.8+mid.g*.3+vW.y*.002));
  g*=.4+dl*1.7;
  g=mix(g,uDust*(.6+dl),smoothstep(.5,.8,mid.r)*.3*(1.-uTerr.y));
  // dry washes: thin pale channels across the flats
  float wash=abs(texture(tNoise,vW.xz*vec2(.0011,.0023)+macro.rg*.2+mid.r*.01).r-.5);
  g=mix(g,uDust*(.7+dl*.8),smoothstep(.018,.0,wash)*.22*(1.-uTerr.y)*(1.-near*.7));
  vec3 gn=N;
#if DETAIL
  vec3 dn=texture(tDirtN,uv).xyz*2.-1.; vec3 dn2=texture(tDirtN,uv2).xyz*2.-1.;
  vec2 dd=dn.xy*near*1.0+(dn2.xy*ROT)*.7; gn=normalize(N+vec3(dd.x,0.,dd.y));
#endif
  vec3 alb=g; vec3 n=gn; float rough=.92;
  if(rock>.01){
    vec3 rp=vW*.07;
    float rl=dot(tri(tRock,rp,w),vec3(.333));
    float rl2=dot(tri(tRock,vW*.011+.37,w),vec3(.333));
    rl=mix(rl2,rl*.6+rl2*.4,.3+.7*near);
    float strata=strataAt(vW.y+macro.g*30.,macro.r);
    vec3 rc=uRockC*(.4+rl*1.7)*mix(1.,.7+.6*strata,uTerr.z);
    rc=mix(rc,rc*vec3(1.08,.98,.9),strata*uTerr.z);
    alb=mix(g,rc,rock);
#if DETAIL
    vec3 rn=triN(tRockN,rp,N,w,1.1*near+.2);
    vec3 rn2=triN(tRockN,vW*.011+.37,N,w,.9);
    n=normalize(mix(gn,normalize(rn+rn2-N),rock));
#endif
    rough=mix(.92,.85,rock);
  }
  // large-scale variation seen from altitude
  alb*=.85+.3*texture(tNoise,vW.xz*.0007).g;
  if(uPlaza.w>0.){
    vec2 q=vW.xz-uPlaza.xy; float e=max(abs(q.x),abs(q.y));
    if(e<uPlaza.z){
      float border=smoothstep(uPlaza.z-1.2,uPlaza.z-1.1,e);
      vec2 t=q/4.; vec2 id=floor(t); vec2 f=fract(t);
      float edge=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
      float grout=smoothstep(.0,.025,edge);
      float h=hash12(id);
      vec3 tile=vec3(.5,.48,.43)*(.85+.2*h)*(.75+.6*dl);
      float crack=smoothstep(.012,.0,abs(texture(tNoise,q*.05+h).r-.5))*step(.75,h);
      alb=tile*mix(.45,1.,grout)*(1.-crack*.4); rough=.75;
      alb*=1.-border*.35; n=normalize(mix(N,gn,.3));
    }
  }
  // battle scars
  if(vS>.01){
    float sc=sat(vS*1.3+(mid.g-.5)*.6*vS);
    float cr=abs(texture(tNoise,vW.xz*.12).b-.5);
    vec3 burnt=mix(uRockC*.55,vec3(.09,.075,.065),sat(vS-.2))*(.6+dl);
    burnt*=.6+.4*smoothstep(.0,.08,cr);
    alb=mix(alb,burnt,sc*.85); rough=mix(rough,.95,sc);
  }
  if(vW.y<uTerr.x+1.5){ float wet=smoothstep(uTerr.x+1.5,uTerr.x,vW.y); alb=mix(alb,alb*.55+vec3(.05,.04,.02),wet*.8); rough=mix(rough,.4,wet); }

  Surf s; s.alb=alb; s.n=n; s.rough=rough; s.metal=0.; s.ao=1.; s.wrap=0.; s.sheen=0.; s.emis=vec3(0);
  vec4 lf=lightField(vW);
  float sh=min(lf.a, shadowMap(vW,N));
  vec3 c=directLight(s,V,uSunDir.xyz,uSunCol.rgb*sh);
  c+=ambientLight(s,V,vW,lf.rgb);
  c+=pointLights(s,V,vW);
  o=vec4(safe(applyFog(c,vW)),1.);
}`;

// ------------------------------------------------------------------ props & debris
// Static props are merged per prop; each vertex knows its segment so broken ones collapse in the vertex shader.
export const PROP_VS = COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; // rgb, material
layout(location=3) in vec2 aSeg; // prop index, segment (or -1)
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; // instancing: pos+size, rotation+kind
uniform highp sampler2D tPropState; uniform mat4 uLightVP; uniform float uSway;
out vec3 vW; out vec3 vN; out vec4 vCol; out vec3 vL;
#ifdef INSTANCED
mat3 rotm(vec3 r){ vec3 c=cos(r), s=sin(r); return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
#endif
void main(){
  vec3 p=aPos, n=aNrm; vCol=aCol; vL=aPos;
#ifdef INSTANCED
  mat3 R=rotm(iB.xyz); p=iA.xyz+R*(aPos*iA.w); n=R*aNrm; vL=aPos*3.+iB.w;
  int k=int(iB.w);
  vCol = k==4 ? vec4(.32,.22,.14,1.) : (k==5||k==8) ? vec4(.7,.68,.62,1.) : k==9 ? vec4(.3,.7,1.,3.) : k==7 ? vec4(.5,.5,.52,1.) : vec4(1,1,1,0.);
#else
  if(aSeg.x>=0.){
    vec4 st=texelFetch(tPropState, ivec2(int(aSeg.x),0), 0);
    int mask=int(st.r*255.+.5);
    if(((mask>>int(aSeg.y))&1)==0){ gl_Position=vec4(2.,2.,2.,1.); vW=p; vN=n; return; }
    p.x+=sin(uCam.w*70.+p.y)*st.g*.25;
  }
  if(aCol.a>1.5&&aCol.a<2.5) p.xz+=vec2(sin(uCam.w*1.3+p.x*.3),cos(uCam.w*1.1+p.z*.3))*.12*uSway;
#endif
  vW=p; vN=n;
#ifdef SHADOW
  gl_Position=uLightVP*vec4(p,1.);
#else
  gl_Position=uViewProj*vec4(p,1.);
#endif
}`;
// material: 0 rock (tinted by uRockC), 1 plain/stone, 2 foliage, 3 glow, 4 smooth shell
export const PROP_FS = COMMON + SKYFN + LIGHTFN + ROCK + `
in vec3 vW; in vec3 vN; in vec4 vCol; in vec3 vL; uniform vec4 uTerr; out vec4 o;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCam.xyz-vW);
  Surf s; s.alb=vCol.rgb; s.n=N; s.rough=.8; s.metal=0.; s.ao=1.; s.wrap=0.; s.sheen=0.; s.emis=vec3(0);
  int m=int(vCol.a+.5);
  vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z;
  if(m==0){
    vec3 rp=vL*.13; float rl=dot(tri(tRock,rp,w),vec3(.333))*.65+dot(tri(tRock,vL*.031+.5,w),vec3(.333))*.35;
    float strata=texture(tNoise,vec2(vL.x*.01+vL.z*.013,vL.y*.02)).r;
    s.alb=uRockC*vCol.rgb*(.4+rl*1.7)*mix(1.,.8+.4*strata,max(uTerr.z,.4));
    float top=smoothstep(.75,.95,N.y+(rl-.36))*uTerr.y; s.alb=mix(s.alb,uLow*(.5+rl*1.4),top);
#if DETAIL
    s.n=triN(tRockN,rp,N,w,1.2);
#endif
  } else if(m==1){
    float rl=dot(tri(tRock,vL*vec3(.6,.25,.6),w),vec3(.333)); s.alb*=.6+rl*1.1; s.rough=.8;
#if DETAIL
    s.n=triN(tRockN,vL*vec3(.6,.25,.6),N,w,.6);
#endif
  } else if(m==2){
    vec3 t3=tri(tNoise,vL*.45,w); vec3 t4=tri(tNoise,vL*.13,w);
    float lv=t3.b*.6+t3.g*.4;
    s.alb*=(.55+.75*lv)*(.8+.4*t4.r); s.wrap=.18; s.rough=.75; s.ao=.5+.5*sat(N.y*.6+.55)*(.6+.4*lv);
    s.n=normalize(N+(vec3(t3.g,t4.g,t3.r)-.5)*1.3);
    s.emis=s.alb*uSunCol.rgb*pow(sat(dot(-V,uSunDir.xyz)),4.)*.08;
  } else if(m==3){ s.emis=vCol.rgb*2.5; s.rough=.2; }
  else if(m==4){ float rl=texture(tNoise,vL.xz*.3+vL.y*.3).r; s.alb*=.9+.15*rl; s.rough=.45; }
  vec4 lf=lightField(vW);
  // Props take the field's visibility only loosely: their own column darkens the texel beneath.
  float sh=shadowMap(vW,N);
  float vis=mix(1.,lf.a,.3);
  vec3 c=directLight(s,V,uSunDir.xyz,uSunCol.rgb*sh*vis);
  c+=ambientLight(s,V,vW,mix(lf.rgb,vec3(1.),.5));
  c+=pointLights(s,V,vW)+s.emis;
  o=vec4(safe(applyFog(c,vW)),1.);
}`;

// ------------------------------------------------------------------ water with ray-marched reflections
export const WATER_VS = COMMON + `layout(location=0) in vec3 aPos; out vec3 vW; void main(){ vW=aPos+vec3(uCam.x,0.,uCam.z); gl_Position=uViewProj*vec4(vW,1.);} `;
export const WATER_FS = COMMON + SKYFN + LIGHTFN + `
in vec3 vW; uniform sampler2D tHeight; uniform vec4 uTrace; // origin, 1/size, maxH, on
uniform vec3 uShallow, uDeep, uRockC, uLow; out vec4 o;
float H(vec2 p){ return texture(tHeight,(p-uTrace.x)*uTrace.y).r; }
void main(){
  vec3 toC=uCam.xyz-vW; float dist=length(toC); vec3 V=toC/dist;
  float t=uCam.w;
  vec2 a=texture(tNoise,vW.xz*.05+vec2(t*.012,t*.007)).rg-.5, b=texture(tNoise,vW.xz*.13-vec2(t*.02,-t*.011)).rg-.5, c2=texture(tNoise,vW.xz*.011+t*.003).rg-.5;
  float fade=1./(1.+dist*.01);
  vec2 dd=(a+b*.7)*fade+c2*.5;
  vec3 N=normalize(vec3(dd.x*.35,1.,dd.y*.35));
  float bed=H(vW.xz); float depth=max(vW.y-bed,0.);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; R=normalize(R);
  vec3 refl=skyColor(R);
  float sd=max(dot(R,uSunDir.xyz),0.);
  vec4 lf=lightField(vW);
#if RT_REFLECT > 0
  // March the reflected ray through the traced height field (terrain + standing props).
  float tt=2.; float hit=-1.;
  for(int i=0;i<RT_REFLECT;i++){
    vec3 p=vW+R*tt; float h=H(p.xz);
    if(p.y<h){ hit=tt; break; }
    if(p.y>uTrace.z) break;
    tt+=max(1.5,(p.y-h)*.7)+tt*.04;
  }
  if(hit>0.){
    float lo=tt*.8, hi=tt; for(int i=0;i<4;i++){ float m=(lo+hi)*.5; vec3 p=vW+R*m; if(p.y<H(p.xz)) hi=m; else lo=m; }
    vec3 p=vW+R*hi; float e=2.;
    vec3 hn=normalize(vec3(H(p.xz-vec2(e,0))-H(p.xz+vec2(e,0)),2.*e,H(p.xz-vec2(0,e))-H(p.xz+vec2(0,e))));
    vec3 al=mix(uRockC,uLow,smoothstep(.6,.85,hn.y));
    vec4 l2=lightField(p);
    vec3 hc=al*(uSunCol.rgb*sat(dot(hn,uSunDir.xyz))*.32*l2.a + uSkyZen.rgb*.5*l2.rgb);
    refl=applyFog(hc,p);
  } else
#endif
  refl+=uSunCol.rgb*(pow(sd,900.)*30.+pow(sd,90.)*.4)*lf.a;
  float F=.02+.98*pow(1.-sat(dot(N,V)),5.);
  vec3 body=mix(uShallow,uDeep,sat(depth/10.))*(uSunCol.rgb*.18*lf.a+uSkyZen.rgb*.5);
  vec3 c=mix(body,refl,F);
  Surf s; s.alb=uShallow; s.n=N; s.rough=.1; s.metal=0.; s.ao=1.; s.wrap=0.; s.sheen=0.; s.emis=vec3(0);
  c+=pointLights(s,V,vW)*2.;
  float foam=smoothstep(.8,.0,depth)*(.5+.5*texture(tNoise,vW.xz*.3+t*.05).r);
  c=mix(c,vec3(.9)*(uSunCol.rgb*.25+uSkyZen.rgb*.4),foam*.5);
  o=vec4(safe(applyFog(c,vW)),mix(.55,1.,sat(depth/3.+F)));
}`;
