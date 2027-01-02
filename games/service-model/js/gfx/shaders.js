// GLSL for the physically based forward renderer and its film pipeline.
// Adapted from the renderer of Three Levels Down (games/inception), extended for
// skinned machines, terrain blending, screens and a free-roaming camera.

import { SURF_VS, SURF_VS_MAIN, SURF_FS, LIGHT2 } from './surface.js';

const COMMON_V = `
uniform mat4 uVP;
#ifdef BOT
layout(location=0) in vec4 aPos;
layout(location=1) in vec4 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aJ;
layout(location=4) in vec4 aK;
uniform vec4 uBones[96];
uniform float uScale;
mat4 boneM(float j){ int i=int(j)*3; vec4 a=uBones[i],b=uBones[i+1],c=uBones[i+2]; return mat4(a.x,b.x,c.x,0.0, a.y,b.y,c.y,0.0, a.z,b.z,c.z,0.0, a.w,b.w,c.w,1.0); }
mat4 skinM(){ float w = aJ.z/255.0; return w > 0.998 ? boneM(aJ.x) : boneM(aJ.x)*w + boneM(aJ.y)*(1.0-w); }
#elif defined(SKIN)
layout(location=0) in vec4 aPos;
layout(location=1) in vec4 aNrm;
layout(location=2) in vec2 aUV;
layout(location=3) in vec4 aJ;
layout(location=4) in vec4 aW;
uniform vec4 uBones[96];
uniform float uScale;
mat4 boneM(float j){ int i=int(j)*3; vec4 a=uBones[i],b=uBones[i+1],c=uBones[i+2]; return mat4(a.x,b.x,c.x,0.0, a.y,b.y,c.y,0.0, a.z,b.z,c.z,0.0, a.w,b.w,c.w,1.0); }
mat4 skinM(){ return boneM(aJ.x)*aW.x+boneM(aJ.y)*aW.y+boneM(aJ.z)*aW.z+boneM(aJ.w)*aW.w; }
#else
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aMat;
layout(location=4) in vec2 aUV;
uniform mat4 uM;
mat4 modelM(){ return uM; }
#endif
`;

export const DEPTH_VS = COMMON_V + `
#ifdef CUT
out vec2 vUV;
#endif
void main(){
#if defined(SKIN) || defined(BOT)
  vec4 w = skinM()*vec4(aPos.xyz*uScale,1.0);
#else
  vec4 w = modelM()*vec4(aPos,1.0);
#endif
#ifdef CUT
  vUV = aUV;
#endif
  gl_Position = uVP*w;
}`;
export const DEPTH_FS = `
#ifdef CUT
in vec2 vUV; uniform sampler2D uAtlas;
void main(){ if (texture(uAtlas,vUV).a < 0.5) discard; }
#else
void main(){}
#endif`;

export const VS = COMMON_V + `
out vec3 vW; out vec3 vN; out vec2 vUV;
#ifdef BOT
out vec4 vC; out vec3 vL; out vec3 vLN; flat out vec2 vK; out float vCv;
#elif !defined(SKIN)
out vec4 vC; out vec3 vL; out vec3 vLN; out vec3 vT; out vec3 vB; out float vBake; out float vMix;
flat out vec4 vMat;
uniform highp sampler2D uMatT;
uniform float uTime;
#ifdef SURF
`+SURF_VS+`
#endif
#endif
void main(){
#ifdef BOT
  mat4 M = skinM(); vec3 lp = aPos.xyz*uScale;
  vec4 w = M*vec4(lp,1.0);
  vN = mat3(M)*aNrm.xyz; vCv = aNrm.w; vC = aCol; vL = lp; vLN = aNrm.xyz; vK = aK.xy; vUV = vec2(0.0);
#elif defined(SKIN)
  mat4 M = skinM();
  vec4 w = M*vec4(aPos.xyz*uScale,1.0);
  vN = mat3(M)*aNrm.xyz; vUV = aUV;
#else
  mat4 M = modelM();
  int id = int(aMat.x*255.0+0.5);
  vec4 B = texelFetch(uMatT, ivec2(id,1), 0);
  vec3 an = abs(aNrm.xyz);
  // dominant-axis projection, with the tangent frame carried to world space
  vec3 t, b; vec2 uv;
  if (an.y > 0.7) { t = vec3(1,0,0); b = vec3(0,0,-1); }
  else if (an.x > an.z) { t = vec3(0,0,-sign(aNrm.x)); b = vec3(0,1,0); }
  else { t = vec3(sign(aNrm.z+1e-4),0,0); b = vec3(0,1,0); }
  uv = vec2(dot(aPos,t), dot(aPos,b));
  if (B.w > 0.5 && B.w < 1.5) { uv = uv.yx; vec3 k=t; t=b; b=-k; uv.y=-uv.y; } // grain turned a quarter
  vUV = (B.w > 1.5) ? aUV : uv; // 2 = atlas or pane, 3 = explicit metres
  vT = mat3(M)*t; vB = mat3(M)*b;
  vec4 w = M*vec4(aPos,1.0);
  vN = mat3(M)*aNrm.xyz; vC = aCol; vL = aPos; vLN = aNrm.xyz; vBake = aNrm.w*3.175; vMix = aMat.y;
  vMat = vec4(float(id), aMat.y*255.0/50.0, floor(aMat.z*255.0+0.5), aMat.w*255.0);
#ifdef SURF
`+SURF_VS_MAIN+`
#endif
  if (B.x > 5.5 && B.x < 6.5 && B.y > 0.5) { // foliage sways
    float s = aMat.w*4.0;
    w.x += sin(uTime*1.7+w.x*0.7+w.y)*0.05*s; w.z += cos(uTime*1.3+w.x)*0.04*s;
  }
#endif
  vW = w.xyz;
  gl_Position = uVP*w;
}`;

const ENV = `
uniform vec3 uSunDir, uSunCol, uSunGlow;
uniform float uTime;
uniform sampler2D uNoise;
uniform samplerCube uEnv;
uniform vec3 uSH[9];
uniform vec4 uEnvK; // x diffuse gain, y specular gain, z max lod, w rotation
uniform vec3 uEnvTint;
vec3 envRot(vec3 d){ float c=cos(uEnvK.w), s=sin(uEnvK.w); return vec3(c*d.x-s*d.z, d.y, s*d.x+c*d.z); }
vec3 shIrr(vec3 n){
  n = envRot(n);
  vec3 r = uSH[0]*0.282095 + uSH[1]*(0.488603*n.y) + uSH[2]*(0.488603*n.z) + uSH[3]*(0.488603*n.x)
    + uSH[4]*(1.092548*n.x*n.y) + uSH[5]*(1.092548*n.y*n.z) + uSH[6]*(0.315392*(3.0*n.z*n.z-1.0)) + uSH[7]*(1.092548*n.x*n.z) + uSH[8]*(0.546274*(n.x*n.x-n.y*n.y));
  return max(r, vec3(0.0))*uEnvK.x*uEnvTint;
}
vec3 envSpec(vec3 d, float rough){ return textureLod(uEnv, envRot(d), rough*uEnvK.z).rgb*uEnvK.y*uEnvTint; }
`;

export const SKY_VS = `
out vec2 vUV;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUV = p; gl_Position = vec4(p*2.0-1.0, 1.0, 1.0); }`;

const EQUI = `
vec2 equi(vec3 d){ return vec2(atan(d.x,-d.z)/6.2831853+0.5, acos(clamp(d.y,-1.0,1.0))/3.1415927); }
vec3 dec(vec3 e, float r){ return pow(e, vec3(2.4))*r; }
`;

// prefilter an equirect probe into one cube face and mip
export const PREFILTER_FS = EQUI + `
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc; uniform int uFace; uniform float uRough, uRange, uLod;
vec3 faceDir(vec2 p){
  p = p*2.0-1.0;
  if (uFace==0) return vec3(1.0,-p.y,-p.x); if (uFace==1) return vec3(-1.0,-p.y,p.x);
  if (uFace==2) return vec3(p.x,1.0,p.y); if (uFace==3) return vec3(p.x,-1.0,-p.y);
  if (uFace==4) return vec3(p.x,-p.y,1.0); return vec3(-p.x,-p.y,-1.0);
}
void main(){
  vec3 N = normalize(faceDir(vUV));
  if (uRough < 0.01) { o = vec4(dec(textureLod(uSrc,equi(N),uLod).rgb,uRange),1.0); return; }
  vec3 up = abs(N.y)<0.99 ? vec3(0,1,0) : vec3(1,0,0); vec3 T = normalize(cross(up,N)), B = cross(N,T);
  float a = uRough*uRough; vec3 acc = vec3(0.0); float ws = 0.0;
  for (int i=0;i<48;i++){
    float u = (float(i)+0.5)/48.0, v = fract(float(i)*0.618034);
    float ph = 6.2831853*v, ct = sqrt((1.0-u)/(1.0+(a*a-1.0)*u)), st = sqrt(1.0-ct*ct);
    vec3 H = T*(cos(ph)*st)+B*(sin(ph)*st)+N*ct; vec3 L = reflect(-N,H);
    float nl = dot(N,L);
    if (nl>0.0){ acc += min(dec(textureLod(uSrc,equi(L),uLod).rgb,uRange),vec3(12.0))*nl; ws += nl; }
  }
  o = vec4(acc/max(ws,1e-3),1.0);
}`;

const FOG = `
uniform vec3 uFogCol, uFogSun;
uniform vec4 uFog; // density, height falloff, start, max
vec3 fogColor(vec3 rd){ float sd = pow(max(dot(rd,uSunDir),0.0),6.0); return uFogCol + uFogSun*sd; }
`;

export const SKY_FS = ENV + EQUI + FOG + `
in vec2 vUV; out vec4 o;
uniform mat4 uInvVP; uniform vec3 uEye; uniform float uSunSize; uniform vec3 uBelow;
uniform sampler2D uSky; uniform vec4 uSkyK; // range, gain, horizon haze, rotation
uniform vec3 uSkyTint;
uniform vec4 uPano; // x stars, y cloud drift
void main(){
  vec4 p = uInvVP*vec4(vUV*2.0-1.0, 1.0, 1.0);
  vec3 d = normalize(p.xyz/p.w - uEye);
  vec3 c;
  if (uSkyK.x > 0.0) {
    vec2 uv = equi(d); uv.x = fract(uv.x+uSkyK.w);
    c = dec(textureLod(uSky, vec2(uv.x, min(uv.y,0.555)/0.56), 0.0).rgb, uSkyK.x)*uSkyK.y*uSkyTint;
  } else c = envSpec(d, 0.3);
  float s = max(dot(d, uSunDir),0.0);
  c += uSunGlow*(pow(s, 8.0)*0.25 + pow(s, 64.0)*0.5);
  c += uSunCol*smoothstep(1.0-uSunSize, 1.0-uSunSize*0.6, s)*8.0*step(0.00001,uSunSize);
  c = mix(c, fogColor(d), uSkyK.z*(1.0-smoothstep(-0.02,0.22,d.y)));
  c = mix(c, uBelow, 1.0-smoothstep(-0.12, 0.0, d.y));
  if (uPano.x > 0.0 && d.y > 0.0) {
    vec2 q = d.xz/(d.y+0.4)*180.0; vec2 ci = floor(q); vec3 h = fract(vec3(ci.xyx)*0.1031); h += dot(h,h.yzx+33.33); float r = fract((h.x+h.y)*h.z);
    c += vec3(0.8,0.9,1.0)*step(0.985,r)*smoothstep(0.35,0.0,length(fract(q)-0.5))*uPano.x*smoothstep(0.0,0.3,d.y);
  }
  o = vec4(c, 1.0);
}`;

const LIGHT = `
uniform vec3 uEye;
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL];
uniform int uNL;
uniform vec4 uTint; // rgb add (flash), a = alpha/dissolve
uniform vec4 uRim;  // rgb, strength
uniform vec4 uMisc; // x wetness, y window glow, z snow cover, w emissive scale
uniform vec4 uFade; // x clip plane, y clip on, z reflection gain, w foreground darkening
uniform float uHaze;
uniform vec4 uAmb; // up axis of a slab lit in its own frame, w = gain (0 = off)
uniform float uEdge; // depth of that slab
uniform vec3 uFill; // soft frontal fill for actors
const float PI = 3.14159265;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float nz(vec2 p){ return texture(uNoise, p).r; }
float nz2(vec2 p){ return texture(uNoise, p).g; }
float nz3(vec2 p){ return texture(uNoise, p).b; }
#ifdef SHADOW
uniform sampler2DShadow uShadow; uniform mat4 uSVP; uniform float uShadowSoft;
float shadowAt(vec3 w, vec3 n){
  float t = 1.0/float(SHADOW);
  vec4 s = uSVP*vec4(w+n*0.05,1.0); vec3 q = s.xyz*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0||q.z>1.0) return 1.0;
  float z = q.z-0.0012;
#ifdef SOFT
  float a = ign(gl_FragCoord.xy)*6.2832; vec2 r = vec2(cos(a),sin(a))*t*uShadowSoft; vec2 r2 = vec2(-r.y,r.x);
  float v = texture(uShadow, vec3(q.xy+r*0.5, z)) + texture(uShadow, vec3(q.xy-r*0.9, z)) + texture(uShadow, vec3(q.xy+r2*0.7, z)) + texture(uShadow, vec3(q.xy-r2*1.1, z))
          + texture(uShadow, vec3(q.xy+(r+r2)*1.1, z)) + texture(uShadow, vec3(q.xy-(r+r2)*0.8, z)) + texture(uShadow, vec3(q.xy+(r-r2)*1.3, z)) + texture(uShadow, vec3(q.xy-(r-r2)*0.6, z));
  v *= 0.125;
#else
  float v = texture(uShadow, vec3(q.xy+vec2(t,-t)*0.7, z)) + texture(uShadow, vec3(q.xy+vec2(-t,t)*0.7, z)); v*=0.5;
#endif
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), min(q.xy, 1.0-q.xy));
  return mix(1.0, v, e.x*e.y);
}
#else
float shadowAt(vec3 w, vec3 n){ return 1.0; }
#endif
float D_GGX(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d); }
float V_Smith(float nv, float nl, float a){ float k=a*0.5; return 0.25/((nv*(1.0-k)+k)*(nl*(1.0-k)+k)+1e-4); }
vec3 F_S(vec3 f0, float vh){ float f=pow(clamp(1.0-vh,0.0,1.0),5.0); return f0+(1.0-f0)*f; }
vec3 envBRDF(vec3 f0, float r, float nv){
  const vec4 c0=vec4(-1,-0.0275,-0.572,0.022); const vec4 c1=vec4(1,0.0425,1.04,-0.04);
  vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y;
}
// direct light; light colours are in the old "irradiance/pi" convention
vec3 direct(vec3 N, vec3 V, vec3 L, vec3 rad, vec3 dif, vec3 f0, float a, float nv, float wrap){
  float nl0 = dot(N,L); float nl = max(nl0,0.0);
  float d = wrap>0.0 ? max((nl0+wrap)/(1.0+wrap),0.0) : nl;
  vec3 H = normalize(L+V);
  vec3 sp = D_GGX(max(dot(N,H),0.0),a)*V_Smith(nv,nl,a)*F_S(f0,max(dot(V,H),0.0))*nl*PI;
  return (dif*d + min(sp,vec3(40.0)))*rad;
}
float gSh0 = 1.0;   // relief shadow on the first lamp
vec3 gSSS = vec3(0.0); // scattering tint carried into lamp light
vec3 pointLights(vec3 N, vec3 V, vec3 dif, vec3 f0, float a, float nv, float wrap, float ao){
  vec3 acc = vec3(0.0);
  for (int i=0;i<MAXL;i++){
    if (i>=uNL) break;
    vec3 L = uLP[i].xyz - vW; float d2 = dot(L,L); float r = uLP[i].w;
    if (d2 > r*r) continue;
    float d = sqrt(d2); L /= d;
    float x = d/r; float att = (1.0-x*x); att = att*att/(1.0+d2*0.12)*1.6;
    vec3 rad = uLC[i].rgb*att*(i==0 ? gSh0 : 1.0);
    acc += direct(N,V,L,rad,dif,f0,max(a,0.08),nv,wrap);
#ifdef SURF
    if (gSSS.r > 0.0) { float nl = dot(N,L); acc += dif*rad*max(clamp((vec3(nl)+gSSS)/(1.0+gSSS),0.0,1.0)-max(nl,0.0),0.0); }
#endif
  }
  return acc*mix(0.55,1.0,ao);
}
vec3 atmos(vec3 col, vec3 V, float dist){
  float fd = max(dist-uFog.z, 0.0);
  float fog = 1.0-exp(-fd*uFog.x*exp(-max(vW.y,0.0)*uFog.y));
  fog = min(fog*uHaze, uFog.w);
  return mix(col, fogColor(-V), fog);
}
vec3 toLin(vec3 c){ return c*c*(c*0.2+0.8); }
#ifdef SURF
`+LIGHT2+`
#endif
`;

export const FS = ENV + FOG + `
in vec3 vW; in vec3 vN; in vec2 vUV; in vec4 vC; in vec3 vL; in vec3 vLN; in vec3 vT; in vec3 vB; in float vBake; in float vMix;
uniform sampler2D uSign; uniform sampler2D uSky; uniform vec4 uSkyK; uniform vec3 uSkyTint;
uniform vec3 uCover; uniform vec3 uBakeCol; uniform vec4 uIndoors; uniform float uShelter; // x0, x1, y1, z1 of the sheltered interior
flat in vec4 vMat;
out vec4 o;
// rows: (layer, 1/metres, roughness scale, metalness), (mode, param, normal strength, uv mode), (raw colour, second layer, wetness, snow)
uniform highp sampler2D uMatT;
uniform highp sampler2DArray uAlb; uniform highp sampler2DArray uDat;
uniform sampler2D uAtlas; uniform sampler2D uAtlasN;
uniform sampler2D uRefl; uniform vec4 uReflK; // x on, y plane, zw 1/size
uniform vec4 uVistaK;
` + LIGHT + `
#ifdef SURF
` + SURF_FS + `
#endif
vec3 nmap(vec2 xy, float k, vec3 N, vec3 T, vec3 B){ vec2 n=(xy*2.0-1.0)*k; return normalize(N + T*n.x + B*n.y); }
vec3 albAt(vec2 uv, float layer, vec3 tint, float raw){ vec3 t = texture(uAlb, vec3(uv,layer)).rgb; return raw>0.5 ? t*tint*2.0 : t*4.0*tint; }

// a lit room behind each pane, found by intersecting the view ray with a box
vec3 interior(vec2 p, vec2 size, vec3 rd, float seed, float depth, out float shade){
  vec3 ro = vec3((p-0.5)*size, 0.0);
  vec3 ext = vec3(size*0.5+vec2(0.9,0.5), depth);
  ro.y += 0.1;
  vec3 inv = 1.0/(rd+1e-5);
  vec3 tb = (sign(rd)*ext - ro)*inv; tb.z = (-depth-ro.z)*inv.z;
  float t = min(min(tb.x,tb.y),tb.z); vec3 h = ro+rd*t;
  float r1 = h21(vec2(seed,1.7)), r2 = h21(vec2(seed,9.1));
  vec3 wall = mix(vec3(0.55,0.47,0.38), vec3(0.36,0.40,0.44), r1)*(0.6+0.6*r2);
  vec3 c = wall;
  if (t==tb.y) c = rd.y>0.0 ? vec3(0.7,0.66,0.6) : vec3(0.22,0.15,0.10);
  else if (t==tb.z) {
    vec2 q = h.xy/ext.xy;
    float furn = step(q.y, -0.35+0.3*h21(vec2(floor(q.x*3.0),seed)));
    c *= mix(1.0,0.35,furn);
    float pic = step(abs(q.x-(r1-0.5)),0.22)*step(abs(q.y-0.2),0.2); c = mix(c, vec3(0.15,0.12,0.1)+0.2*r2, pic*0.8);
  } else c *= 0.8;
  // a nearer plane of clutter
  float t2 = (-depth*0.45)*inv.z; vec3 h2 = ro+rd*t2;
  if (t2<t) { float cl = step(h2.y, -ext.y+0.7+0.5*h21(vec2(floor(h2.x*1.5),seed+3.0)))*step(0.4,h21(vec2(floor(h2.x*1.5),seed))); c = mix(c, c*0.3, cl); }
  vec3 lp = vec3((r2-0.5)*ext.x, ext.y*0.6, -depth*0.5);
  shade = 1.0/(1.0+dot(h-lp,h-lp)*0.35);
  return c;
}

void main(){
#ifdef REFL
  if (vW.y < uFade.x) discard;
#endif
  if (uTint.a < 0.999) { if (ign(gl_FragCoord.xy) > uTint.a) discard; }
  int id = int(vMat.x+0.5);
  vec4 A = texelFetch(uMatT, ivec2(id,0), 0), B = texelFetch(uMatT, ivec2(id,1), 0), C = texelFetch(uMatT, ivec2(id,2), 0);
  int mode = int(B.x+0.5);
  vec3 Ng = normalize(vN);
  if (!gl_FrontFacing && mode==6 && B.y < 0.5) Ng = -Ng; // foliage keeps its canopy normal from either side
  vec3 N = Ng;
  vec3 toE = uEye - vW; float dist = length(toE); vec3 V = toE/dist;
  vec3 tint = toLin(vC.rgb);
  float ao = vC.a;
  float em = mode == 9 || mode == 21 || mode == 23 ? 0.0 : vMat.y*uMisc.w, aux = vMat.z;
  vec3 alb = tint; float rough = A.z, metal = A.w;
  vec3 emis = tint*em;
  float wrap = 0.0, f0d = 0.04, refl = 0.0, cav = 1.0;
  vec3 T = normalize(vT), Bt = normalize(vB);
  vec2 uv = vec2(vUV.x, -vUV.y)*A.y;
#ifdef DECAL
  // a mark laid over another surface; vMat.w is its opacity
  {
    vec4 tx = texture(uAtlas, vUV);
    float al = tx.a*(vMat.w/255.0)*(1.0-smoothstep(35.0,55.0,dist));
    vec3 dt = texture(uAtlasN, vUV).rgb;
    vec3 p1 = dFdx(vR), p2 = dFdy(vR); vec2 q1 = dFdx(vUV), q2 = dFdy(vUV);
    if (al < 0.004) discard;
    vec3 c1 = cross(p2,Ng), c2 = cross(Ng,p1);
    vec3 tt = c1*q1.x+c2*q2.x, bb = c1*q1.y+c2*q2.y;
    float im = inversesqrt(max(max(dot(tt,tt),dot(bb,bb)),1e-20));
    vec2 n = dt.rg*2.0-1.0; N = normalize(Ng + (tt*n.x - bb*n.y)*im);
    alb = tx.rgb*tint*2.0; rough = dt.b;
    float wet = uMisc.x*step(0.5,Ng.y); rough = mix(rough, rough*0.4, wet); alb *= 1.0-0.4*wet;
    float nv = clamp(dot(N,V),1e-3,1.0), a = max(rough*rough,0.01); vec3 f0 = vec3(0.04);
    float sh = dot(Ng,uSunDir) > 0.0 ? shadowAt(vW,Ng) : 0.0;
    vec3 col = direct(N,V,uSunDir,uSunCol*sh,alb,f0,a,nv,0.0)*mix(0.7,1.0,ao);
    col += pointLights(N,V,alb,f0,a,nv,0.0,ao) + alb*uBakeCol*vBake;
    col += alb*(shIrr(N)+bounce(vW,N,0.8)+lampBounce(vW,N)*uBounce2.w)*ao;
    vec3 sp = envSpec(reflect(-V,N),rough)*uFade.z*(1.0-smoothstep(0.5,0.9,rough));
    if (wet > 0.0 && uReflK.x > 0.0 && abs(vW.y-uReflK.y) < 0.3) sp = mix(sp, textureLod(uRefl, gl_FragCoord.xy*uReflK.zw + N.xz*vec2(0.08,0.25)*(0.4+rough*2.0), rough*9.0).rgb, wet*(1.0-smoothstep(0.35,0.7,rough)));
    col += sp*envBRDF(f0,rough,nv)*ao;
    o = vec4(clamp(atmos(col,V,dist),0.0,200.0)*al, al);
    return;
  }
#endif
  vec3 LP = vL;          // position in the mesh, moved to where the ray met the relief
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  float relSh = 1.0, relK = 0.0, relAO = 1.0; vec3 gOffW = vec3(0.0);
  vec4 Dm = vec4(0.0);
#ifdef SURF
  Dm = texelFetch(uMatT, ivec2(id,3), 0);
  vec4 Em = texelFetch(uMatT, ivec2(id,4), 0);
  vec3 dpx = dFdx(vR), dpy = dFdy(vR);
  float pxm = max(length(dpx), length(dpy));
  float msc = length(vT);
  mat3 toL = transpose(mat3(uM))/(msc*msc);
  loadFace();
  if (vFace < -0.5 && vFace > -1.5) gWearV = vCv.x;
#ifndef LOWQ
  vec3 dnx = dFdx(vN), dny = dFdy(vN);
  if (vFace < -3.5) { // on modelled props, find the tight bends from how fast the normal turns
    float kx = dot(dnx,dpx)/max(dot(dpx,dpx),1e-10), ky = dot(dny,dpy)/max(dot(dpy,dpy),1e-10), kk = (kx+ky)*0.5;
    gWearV = sign(kk)*smoothstep(25.0, 90.0, abs(kk))*(1.0-smoothstep(0.004,0.015,pxm));
  }
#endif
  vec3 relN = Ng, relD = -V; bool relLocal = false;
  float reach = uRelief.x*clamp(Dm.x/0.03, 0.6, mode==4 ? 4.0 : 1.6);
#ifdef LOWQ
  if (Dm.x >= 0.012 && A.x >= 0.0 && dist < reach) { // phones keep to the relief that shows
#else
  if (Dm.x > 0.0 && A.x >= 0.0) {
#endif
    gLayer = A.x; gScale = A.y; gTurn = B.w;
    relK = (1.0-smoothstep(reach*0.6, reach, dist))*smoothstep(0.6, 2.0, Dm.x*uRelief.z/dist);
    // texture gradients for this surface
    bool std = mode!=9 && mode!=16 && mode!=20 && mode!=21 && mode!=23;
    vec3 Ng0 = Ng; vec2 uv0 = uv; vec2 hx = gx, hy = gy; float depth = Dm.x*uRelief.y;
    if (std) {
      if (B.w < 1.5) { gGU = T*A.y/msc; gGV = -Bt*A.y/msc; }
      else { vec3 c1 = cross(dpy,Ng), c2 = cross(Ng,dpx); float det = dot(dpx,c1); det = abs(det)<1e-12 ? 1e-12 : det; gGU = (c1*gx.x+c2*gy.x)/det; gGV = (c1*gx.y+c2*gy.y)/det; }
    } else if (mode==23) {
      uv0 = vUV*A.y; hx = vec2(gx.x,-gx.y); hy = vec2(gy.x,-gy.y);
      vec3 c1 = cross(dpy,Ng), c2 = cross(Ng,dpx); float det = dot(dpx,c1); det = abs(det)<1e-12 ? 1e-12 : det; gGU = (c1*hx.x+c2*hy.x)/det; gGV = (c1*hx.y+c2*hy.y)/det;
    } else if (mode==9 || mode==21) {
      float sc = A.y; vec2 o2 = vec2(0.0);
      if (mode==9 && vMix > 0.5) { gLayer = C.y; sc *= 0.8; o2 = vec2(0.37); depth = Em.x*uRelief.y; }
      if (mode==21 && vMix > 0.5) { gLayer = C.y; sc = 0.3; depth = Em.x*0.6*uRelief.y; }
      uv0 = vW.xz*sc+o2; gGU = vec3(sc,0,0); gGV = vec3(0,0,sc); hx = dpx.xz*sc; hy = dpy.xz*sc;
      if (Ng.y < 0.8) relK = 0.0;
      depth *= 0.6;
    } else { // projected from three sides: march the strongest
      vec3 an = abs(normalize(vLN)); float sc = A.y;
      if (an.x>an.y && an.x>an.z) { gGU = vec3(0,0,sc); gGV = vec3(0,mode==20?-sc:sc,0); }
      else if (an.y>an.z) { gGU = vec3(sc,0,0); gGV = vec3(0,0,sc); }
      else { gGU = vec3(sc,0,0); gGV = vec3(0,mode==20?-sc:sc,0); }
      uv0 = vec2(dot(vL,gGU), dot(vL,gGV)); hx = vec2(dot(dpx,gGU),dot(dpx,gGV)); hy = vec2(dot(dpy,gGU),dot(dpy,gGV));
      float a1 = max(an.x,max(an.y,an.z)), a2 = an.x+an.y+an.z-a1-min(an.x,min(an.y,an.z));
      depth *= mix(0.35, 1.0, smoothstep(0.0,0.25,a1-a2)); // ease off where two projections meet
    }
    gUV0 = uv0;
    float fp = min(length(hx),length(hy))*uRelief.w;
    gLod = max(log2(max(fp,1e-4)), 0.0);
    if (gFace) depth = min(depth, gLim);
    float curv = 0.0;
    if (vCv.w > 0.0) {
      depth = min(depth, vCv.w*(std ? 0.16 : 0.07));
      vec3 td = relD - Ng*dot(relD,Ng); float tl = length(td);
      float al = length(vCv.xyz);
      float along = (al > 0.5 && tl > 1e-4) ? dot(td/tl, vCv.xyz/al) : 0.0;
      curv = (1.0-along*along)/vCv.w;
      if (curv*vCv.w < 0.05 || vFace < -2.5) curv = 0.0;
    }
    depth *= relK;
    if (depth > 0.0004 && (mode != 21 || vMix > 0.5)) {
      bool cut = Em.y > 0.5 && gFace && B.w < 1.5;
      if (gFace && std && B.w < 1.5) { // in the mesh frame, where the face table lives
        relLocal = true; relD = normalize(toL*(-V)); relN = gN;
        gGU = toL*gGU*msc*msc; gGV = toL*gGV*msc*msc;
      }
      if (!march(relD, relN, depth, dist, cut, curv) && relK > 0.5) discard;
      gOn = relK;
      gOffW = relLocal ? mat3(uM)*gOff : gOff;
      LP = vL + (relLocal ? gOff : toL*gOff);
      if (std) uv = uvAt(gOff);
    }
#ifdef LOWQ
    reliefShade(uvAt(gOff), clamp(Dm.x/0.02, 0.15, 1.0)*(std ? 1.0 : 0.5)*relK);
#else
    reliefShade(uvAt(gOff), clamp(Dm.x/0.02, 0.15, 1.0)*(std ? 1.0 : 0.5)*(1.0-smoothstep(reach, reach*2.5, dist)));
#endif
  }
#endif

  if (mode == 16) { // triplanar rock and ice
    vec3 bw = pow(abs(Ng),vec3(4.0)); bw/=bw.x+bw.y+bw.z;
    vec3 p = LP*A.y;
    vec3 tx = texture(uAlb,vec3(p.zy,A.x)).rgb*bw.x + texture(uAlb,vec3(p.xz,A.x)).rgb*bw.y + texture(uAlb,vec3(p.xy,A.x)).rgb*bw.z;
    vec3 big = texture(uAlb,vec3((p.xy+p.z*0.6)*0.21,A.x)).rgb;
    alb = tx*4.0*tint*(0.6+big*1.6);
    vec3 dx = texture(uDat,vec3(p.zy,A.x)).rgb, dy = texture(uDat,vec3(p.xz,A.x)).rgb, dz = texture(uDat,vec3(p.xy,A.x)).rgb;
    vec2 a1=(dx.rg-0.5)*2.0, a2=(dy.rg-0.5)*2.0, a3=(dz.rg-0.5)*2.0;
    N = normalize(Ng + (vec3(0.0,a1.y,a1.x)*bw.x + vec3(a2.x,0.0,a2.y)*bw.y + vec3(a3.x,a3.y,0.0)*bw.z)*B.z);
    rough = clamp((dx.b*bw.x+dy.b*bw.y+dz.b*bw.z)*A.z,0.04,1.0);
    cav = clamp(dot(tx,vec3(0.33))*4.0, 0.3, 1.6);
  } else if (mode == 20) { // heaped scrap, projected from three sides
    vec3 bw = pow(abs(Ng),vec3(4.0)); bw/=bw.x+bw.y+bw.z;
    vec3 p = LP*A.y; vec2 ux = vec2(p.z,-p.y), uy = p.xz, uz = vec2(p.x,-p.y);
    vec3 tx = texture(uAlb,vec3(ux,A.x)).rgb*bw.x + texture(uAlb,vec3(uy,A.x)).rgb*bw.y + texture(uAlb,vec3(uz,A.x)).rgb*bw.z;
    vec3 dx = texture(uDat,vec3(ux,A.x)).rgb, dy = texture(uDat,vec3(uy,A.x)).rgb, dz = texture(uDat,vec3(uz,A.x)).rgb;
    vec2 a1=(dx.rg-0.5)*2.0, a2=(dy.rg-0.5)*2.0, a3=(dz.rg-0.5)*2.0;
    N = normalize(Ng + (vec3(0.0,a1.y,a1.x)*bw.x + vec3(a2.x,0.0,-a2.y)*bw.y + vec3(a3.x,a3.y,0.0)*bw.z)*B.z);
    float n1 = nz((vW.xz+vW.y*0.7)*0.04);
    alb = tx*tint*2.0*(0.75+0.5*n1); alb = mix(alb, vec3(dot(alb,vec3(0.3,0.59,0.11))), 0.3);
    rough = clamp((dx.b*bw.x+dy.b*bw.y+dz.b*bw.z)*A.z,0.2,1.0);
    metal = A.w*(1.0-smoothstep(0.5,0.8,rough))*2.0;
  } else if (A.x >= 0.0 && mode != 6 && mode != 9 && mode != 10 && mode != 21 && mode != 23) {
    vec3 tx = textureGrad(uAlb, vec3(uv,A.x), gx, gy).rgb;
    vec3 dt = textureGrad(uDat, vec3(uv,A.x), gx, gy).rgb;
    alb = C.x>0.5 ? tx*tint*2.0 : tx*4.0*tint;
    rough = clamp(dt.b*A.z, 0.04, 1.0);
    N = nmap(dt.rg, B.z, Ng, T, Bt);
    cav = clamp(dot(tx,vec3(0.33))*4.0, 0.3, 1.6);
    if (C.x>0.5) cav = 1.0;
  }

  if (mode == 1) { // rain-soaked ground
    float n1 = nz(vW.xz*0.035), n2 = nz2(vW.xz*0.16);
    float wet = uMisc.x*C.z;
    float puddle = smoothstep(0.50,0.60, n1*0.75+n2*0.25+(1.0-cav)*0.12+B.y)*wet;
    alb *= mix(1.0, 0.55, wet)*(0.8+0.4*n2);
    alb *= 1.0-0.35*puddle;
    rough = mix(rough, rough*0.42, wet); rough = mix(rough, 0.03, puddle);
    vec3 rip = vec3(0.0);
#ifndef LOWQ
    if (puddle>0.05 && dist<45.0) { // rain rings
      vec2 g = vW.xz*2.2; vec2 ci = floor(g); vec2 f = fract(g)-0.5; float ph = fract(uTime*1.3+h21(ci));
      vec2 o2 = (vec2(h21(ci+7.0),h21(ci+3.0))-0.5)*0.4; vec2 dv = f-o2; float dl = length(dv);
      float ring = sin((dl-ph*0.4)*60.0)*smoothstep(0.08,0.0,abs(dl-ph*0.4))*(1.0-ph);
      rip = vec3(dv.x,0.0,dv.y)/max(dl,1e-3)*ring*0.12*uMisc.x;
    }
#endif
    N = normalize(mix(N, Ng, 0.35*wet+0.65*puddle)+rip);
    refl = wet; f0d = mix(0.04,0.03,puddle);
  } else if (mode == 2) { // snow
    float n1 = nz(vW.xz*0.02+vW.y*0.01), n2 = nz2(vUV*0.11);
    N = normalize(N + (T*(n1-0.5)+Bt*(n2-0.5))*0.18);
    alb *= 0.93+0.1*n1; wrap = 0.25;
    float gl = step(0.996, h21(floor(vW.xz*90.0)+floor(V.xz*20.0)))*(1.0-smoothstep(8.0,25.0,dist));
    emis += uSunCol*gl*0.6;
  } else if (mode == 3) { // window glass over an interior
    vec2 size, p;
    if (B.w > 1.5) { vec2 q = floor(vUV*0.5); size = max(q*0.1, vec2(0.3)); p = clamp(vUV-q*2.0,0.0,1.0); }
    else { size = vec2(1.4,2.2); p = fract(vUV/size); }
    bool shop = aux > 199.5;
    float seed = aux + (B.w>1.5 ? 0.0 : floor(vL.x*0.37)*1.31 + dot(floor(vUV/size),vec2(3.1,7.7)));
    vec3 rd = vec3(-dot(V,T), -dot(V,Bt), -max(dot(V,Ng),0.05));
    float shade; vec3 room = interior(p, size, rd, seed, shop ? 6.0 : 3.5, shade);
    if (shop) { // a dressed shop behind the glass
      vec3 ro = vec3((p-0.5)*size,0.0); float iz = 1.0/max(-rd.z,0.05);
      vec3 hb = ro+rd*(4.0*iz), hm = ro+rd*(2.0*iz), hn = ro+rd*(0.7*iz);
      float kind = h21(vec2(seed,2.2));
      vec3 base = mix(vec3(0.40,0.31,0.23), vec3(0.30,0.31,0.32), kind);
      // back wall: shelving bays with small stock, or a plain wall with a doorway
      float bay = floor(hb.x*0.7), bx = fract(hb.x*0.7);
      vec2 sc = vec2(hb.x*5.0, hb.y*2.4); vec2 ci = floor(sc), cf = fract(sc);
      float g = h21(ci+seed);
      vec3 goods = mix(base, vec3(h21(ci+1.0),h21(ci+2.0),h21(ci+3.0))*0.6, 0.22)*(0.45+0.9*g);
      float shelf = step(0.35,kind)*step(hb.y,size.y*0.25)*step(0.08,bx)*step(0.25,h21(vec2(bay,seed)));
      float item = step(cf.y, 0.35+0.5*g)*step(0.12,cf.x)*step(cf.x,0.88)*step(0.15,h21(ci+5.0));
      room = base*(0.75+0.4*nz(hb.xy*0.3));
      room = mix(room, mix(base*0.4, goods*(0.7+0.3*cf.y), item), shelf);
      room = mix(room, base*0.3, (1.0-step(0.35,kind))*step(abs(hb.x-(kind-0.2)*6.0),0.6)*step(hb.y,0.4));
      // counter and soft silhouettes mid-room
      float mc = floor(hm.x*0.6); float mh = -size.y*0.5+0.7+0.5*h21(vec2(mc,seed));
      room = mix(room, base*0.45*(0.8+0.4*step(mh-0.08,hm.y)), step(hm.y,mh)*step(0.35,h21(vec2(mc,seed+1.0))));
      float pc = floor(hm.x*0.5+0.3); vec2 pp = vec2((fract(hm.x*0.5+0.3)-0.5)*2.0, hm.y+size.y*0.5-0.2);
      float person = step(0.72,h21(vec2(pc,seed+9.0)))*max(step(length(pp-vec2(0.0,1.6)),0.12), step(abs(pp.x),0.22-0.05*pp.y)*step(pp.y,1.45));
      room = mix(room, base*0.25, person);
      float dc = floor(hn.x*1.6); float dh = -size.y*0.5+0.15+0.45*h21(vec2(dc,seed));
      float disp = step(hn.y,dh)*step(abs(fract(hn.x*1.6)-0.5),0.28)*step(0.55,h21(vec2(dc,seed+5.0)));
      room = mix(room, base*(0.3+0.4*h21(vec2(dc,7.0))), disp);
      shade = 0.15+0.5*smoothstep(-size.y*0.6,size.y*0.6,hb.y);
      // pendant lamps
      vec2 lp = vec2(fract(hm.x*0.6+kind)-0.5, hm.y-size.y*0.32);
      shade += 2.0*exp(-dot(lp,lp)*80.0)+0.35*exp(-dot(lp,lp)*5.0);
    }
    // curtains and blinds
    float r = h21(vec2(seed,4.4)), r2 = h21(vec2(seed,8.8));
    if (shop) r = 0.6;
    float cur = r<0.45 ? step(abs(p.x-0.5), 0.5)*smoothstep(0.5-0.32*r2-0.05, 0.5-0.32*r2, abs(p.x-0.5)) : 0.0;
    float blind = r>0.75 ? step(1.0-r2*0.8, p.y) : 0.0;
    float folds = 0.75+0.25*sin(p.x*size.x*28.0);
    vec3 cloth = mix(vec3(0.75,0.7,0.62), vec3(0.5,0.42,0.36), r2)*folds;
    float cover = max(cur,blind);
    vec3 inside = room*(0.05+0.10*shade)*uEnvK.x*2.0;
    inside = mix(inside, cloth*shIrr(Ng)*0.35, cover);
    vec3 lamp = em>0.0 ? tint : vec3(1.0,0.7,0.4);
    emis = mix(room*lamp*em*(0.25+1.6*shade), cloth*lamp*em*0.45, cover);
    alb = vec3(0.0); emis += inside;
    rough = 0.06+0.08*nz2(vL.xy*0.7); f0d = 0.06;
    N = normalize(Ng + (T*(r-0.5)+Bt*(r2-0.5))*0.03);
    metal = 0.0;
  } else if (mode == 4) { // photographed or baked facade: smooth texels are glass
    float glass = 1.0-smoothstep(0.18,0.4,rough);
    vec2 cell = floor(vUV*A.y*(B.w>2.5?4.0:8.0)+0.001);
    float r = h21(cell+aux*7.13);
    float on = step(1.0-uMisc.y*B.y, r);
    float lod = smoothstep(150.0, 500.0, dist);
    vec3 warm = mix(vec3(1.0,0.62,0.32), vec3(0.85,0.9,1.0), step(0.85,fract(r*13.7)));
    float tl = dot(alb,vec3(0.33));
    vec2 cf = fract(vUV*A.y*(B.w>2.5?4.0:8.0)+0.001);
    float inner = (0.35+0.9*smoothstep(0.1,0.9,cf.y))*(0.6+tl*2.5)*(0.7+0.6*nz2(vUV*0.4));
    emis = warm*glass*mix(on*inner*(0.25+0.75*fract(r*7.1)), uMisc.y*B.y*0.5, lod);
    alb *= 1.0-glass*0.7; metal = glass*0.5; f0d = mix(0.04,0.08,glass);
    if (glass>0.5) alb = mix(alb, vec3(0.25,0.28,0.32), 0.6);
  } else if (mode == 5) { // water
    vec2 q = vW.xz; float fall = 1.0/(1.0+dist*0.012);
    vec2 w1 = texture(uDat, vec3(q*0.11+uTime*vec2(0.012,0.02), C.y)).rg-0.5;
    vec2 w2 = texture(uDat, vec3(q*0.27-uTime*vec2(0.02,0.013), C.y)).rg-0.5;
    vec2 w3 = texture(uDat, vec3(q*0.023+uTime*vec2(0.004,0.006), C.y)).rg-0.5;
    vec2 w = (w1+w2*0.7)*fall + w3*1.2;
    N = normalize(vec3(w.x*B.z, 1.0, w.y*B.z));
    rough = mix(0.16,0.05,fall); alb = tint*0.25; f0d = 0.025; refl = 1.0;
    if (B.y < 0.0) { // greasy, sluggish runoff
      float s = nz(q*0.05+uTime*vec2(0.004,0.002)), s2 = nz2(q*0.21-uTime*0.003);
      float scum = smoothstep(0.55,0.7,s*0.8+s2*0.3);
      alb = mix(tint*0.6, tint*1.2, scum); rough = mix(0.28,0.7,scum); refl = 0.35*(1.0-scum); f0d = 0.02;
    }
    if (B.y > 0.0) { alb = tint*0.6; rough = mix(0.25,0.12,fall); }
    if (B.y > 0.0) { // surf: broken lines of white water rolling in
      float s = nz(q*vec2(0.015,0.03)+vec2(0.0,uTime*0.004)); float s2 = nz2(q*vec2(0.05,0.09)+uTime*vec2(0.004,0.012)); float s3 = nz3(q*0.06-uTime*0.01);
      float s4 = nz(q*vec2(0.04,0.07)+vec2(uTime*0.003,uTime*0.01)+3.7);
      float ph = fract((q.y + s*60.0 + s4*14.0 + q.x*0.2)*0.035 - uTime*0.06);
      float crest = smoothstep(0.0,0.15,ph)*(1.0-smoothstep(0.15,0.9,ph));
      float near = smoothstep(-300.0,-20.0,q.y);
      float shore = smoothstep(-40.0,-15.0,q.y+(s-0.5)*16.0);
      float foam = clamp(crest*(0.25+near*0.6)*(s4*1.6) + shore*(0.35+s2*0.7) + (s2-0.5)*0.6 + (s3-0.5)*0.5 + near*0.12, 0.0, 1.0);
      foam = smoothstep(0.1,0.8,foam)*B.y*0.85;
      foam = mix(foam, 0.15, smoothstep(200.0,600.0,dist));
      alb = mix(alb, vec3(0.62,0.64,0.66)*(0.75+0.4*s3), foam); rough = mix(rough,0.75,foam); refl = 1.0-foam;
      N = normalize(mix(N, vec3(0,1,0), foam*0.6));
    }
  } else if (mode == 6) { // cut-out cards and scanned props from the atlas
    vec4 tx = texture(uAtlas, vUV);
    if (B.y > 2.5) { // keep canopy coverage in the distance
      vec2 tc = vUV*vec2(textureSize(uAtlas,0)); float lod = max(0.0, 0.5*log2(max(dot(dFdx(tc),dFdx(tc)),dot(dFdy(tc),dFdy(tc)))));
      tx.a *= 1.0+lod*0.15;
    }
    if (tx.a < 0.45) discard;
    vec3 dt = texture(uAtlasN, vUV).rgb;
    alb = tx.rgb*tint*2.0;
    rough = clamp(dt.b*A.z,0.05,1.0);
    emis = alb*em;
    if (B.y > 2.5) { // pre-lit foliage: the render holds its own shading
      float shd = shadowAt(vW + uSunDir*4.0, vec3(0.0));
      vec3 up = shIrr(normalize(vec3(0.0,1.0,0.3)));
      vec3 c = alb*(up*1.0 + uSunCol*0.3*shd) + pointLights(normalize(vN),V,alb,vec3(0.0),0.5,0.7,0.6,1.0);
      c += uTint.rgb;
      o = vec4(clamp(atmos(c,V,dist),0.0,200.0),1.0); return;
    }
    if (B.y > 0.5) { // foliage: keep the canopy normal, let light through
      N = Ng; wrap = 0.5; rough = max(rough,0.7); f0d = 0.02;
#ifdef SURF
      wrap = 0.25;
#endif
      if (B.y > 1.5) { // impostor with baked normals in view space
        vec2 n = dt.rg*2.0-1.0; N = normalize(T*n.x+Bt*n.y+Ng*sqrt(max(1.0-dot(n,n),0.05)));
        wrap = 0.35;
      }
    } else {
      vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
      vec3 p2 = cross(dp2,Ng), p1 = cross(Ng,dp1);
      vec3 tt = p2*du1.x+p1*du2.x, bb = p2*du1.y+p1*du2.y;
      float im = inversesqrt(max(max(dot(tt,tt),dot(bb,bb)),1e-12));
      vec2 n = (dt.rg*2.0-1.0)*B.z; N = normalize(Ng + (tt*n.x - bb*n.y)*im);
      metal = vMat.w/255.0;
    }
  } else if (mode == 7) { // lamp
    alb = tint*0.2; rough = 0.4;
  } else if (mode == 8) { // lucid matter: smoked glass with a travelling seam of light
    vec2 g = (vW.xy+vW.z*0.5)*1.0; vec2 f = abs(fract(g)-0.5);
    float l = smoothstep(0.47,0.5,max(f.x,f.y));
    float fr = pow(clamp(1.0-dot(N,V),0.0,1.0),3.0);
    float pulse = 0.65+0.35*sin(uTime*2.5+vW.x*0.6+vW.y*0.4);
    emis = tint*(0.10+l*0.9+fr*0.9)*pulse*max(em,0.4);
    alb = tint*0.08; rough = 0.12; metal = 0.6;
  } else if (mode == 9) { // ground: two scanned layers blended by weight and slope
    float n1 = nz(vW.xz*0.011), n2 = nz2(vW.xz*0.07), n3 = nz(vW.xz*0.0023+0.4);
    vec2 g = (vW.xz+gOffW.xz)*A.y;
#ifdef SURF
    vec2 tgx = dpx.xz*A.y, tgy = dpy.xz*A.y;
    vec3 t1 = textureGrad(uAlb, vec3(g,A.x), tgx, tgy).rgb;
    vec3 d1 = textureGrad(uDat, vec3(g,A.x), tgx, tgy).rgb;
#else
    vec3 t1 = texture(uAlb, vec3(g,A.x)).rgb;
    vec3 d1 = texture(uDat, vec3(g,A.x)).rgb;
#endif
#ifndef LOWQ
    vec2 g2 = mat2(0.8,0.6,-0.6,0.8)*g*0.31; // a second, larger scale hides the tiling
    t1 = mix(t1, texture(uAlb, vec3(g2,A.x)).rgb, 0.25+0.4*smoothstep(10.0,80.0,dist));
#endif
    vec2 g3 = (vW.xz+gOffW.xz)*A.y*0.8+0.37;
    if (Ng.y < 0.8) g3 = (abs(Ng.x)>abs(Ng.z) ? vec2(vW.z,-vW.y) : vec2(vW.x,-vW.y))*A.y*0.6;
    vec3 t2 = texture(uAlb, vec3(g3,C.y)).rgb; vec3 d2 = texture(uDat, vec3(g3,C.y)).rgb;
    float h1 = dot(t1,vec3(1.33)), h2 = dot(t2,vec3(1.33));
    float wgt = max(vMix, smoothstep(0.86,0.7,Ng.y));
#ifdef SURF
#ifndef LOWQ
    if (wgt > 0.01 && wgt < 0.99 && dist < 60.0) { // stones of one layer push up through the other
      h1 = 0.4+1.2*textureGrad(uHgt, vec3(g,A.x), tgx, tgy).r; h2 = 0.4+1.2*textureGrad(uHgt, vec3(g3,C.y), tgx, tgy).r;
    }
#endif
#endif
    float k = smoothstep(0.35,0.65, wgt + (n2-0.5)*0.5*step(0.01,wgt) + (h2-h1)*0.25*step(0.01,wgt)*(1.0-step(0.99,wgt)));
    vec3 tx = mix(t1,t2,k); vec3 dt = mix(d1,d2,k);
    vec3 alt = mix(vec3(1.0), vec3(floor(B.y/4096.0), mod(floor(B.y/64.0),64.0), mod(B.y,64.0))/16.0, k);
    alb = tx*4.0*tint*alt*(0.72+0.56*n1)*(0.85+0.3*n3);
    cav = clamp(dot(tx,vec3(1.33)),0.3,1.6);
    rough = clamp(dt.b*A.z,0.72,1.0); f0d = 0.025; // dry earth barely shines
    N = nmap(dt.rg, B.z*(1.0-0.6*smoothstep(20.0,120.0,dist)), Ng, vec3(1,0,0), vec3(0,0,-1));
    float wet = uMisc.x*C.z;
    if (wet > 0.0) {
      float puddle = smoothstep(0.56,0.64, nz(vW.xz*0.04)*0.8+n2*0.2+(1.0-cav)*0.1)*wet*smoothstep(0.97,0.995,Ng.y);
      alb *= mix(1.0,0.6,wet)*(1.0-0.4*puddle); rough = mix(mix(rough,rough*0.5,wet),0.04,puddle);
      N = normalize(mix(N,Ng,puddle)); refl = wet*0.8; f0d = 0.04;
    }
  } else if (mode == 10) { // backlit texture: racks, data walls, stained glass
    vec3 tx = texture(uAlb, vec3(uv,A.x)).rgb;
    if (em <= 0.0) em = (B.y > 1.5 ? 1.2 : 0.8)*uMisc.w; // lit unless told otherwise
    float pulse = B.y > 0.5 ? 0.6+0.4*sin(uTime*2.0+floor(vUV.x*8.0)*1.7+floor(vUV.y*4.0)) : 1.0;
    if (B.y > 1.5) { tx = texture(uAlb, vec3(uv+vec2(0.0,uTime*0.05*(0.5+h21(vec2(floor(uv.x*16.0),1.0)))),A.x)).rgb; }
    emis = tx*tint*2.0*max(em,0.0)*pulse*(B.y>0.5&&B.y<1.5 ? smoothstep(0.05,0.3,max(tx.r,max(tx.g,tx.b)))*4.0 : 1.0);
    alb = tx*tint*1.2; rough = 0.6;
    if (B.y < 1.5) { vec3 dt = textureGrad(uDat, vec3(uv,A.x), gx, gy).rgb; N = nmap(dt.rg, B.z, Ng, T, Bt); rough = clamp(dt.b+0.1,0.2,1.0); }
  } else if (mode == 11) { // polished floor
    refl = B.y; 
    if (aux > 0.5 && B.w < 1.5 && C.y >= 0.0) { // inlaid border and checker
      vec2 g = vUV/1.5; vec2 f = abs(fract(g)-0.5); float c = mod(floor(g.x)+floor(g.y),2.0);
      vec3 t2 = texture(uAlb, vec3(uv*1.3,C.y)).rgb*4.0;
      if (aux > 1.5) { // pale slabs with a dark lozenge at each corner
        float dm = (f.x+f.y); alb = mix(alb, t2*vec3(0.05,0.04,0.035), smoothstep(0.80,0.81,dm));
      }
      float j = smoothstep(0.495,0.5,max(f.x,f.y)); alb *= 1.0-0.4*j;
    }
  } else if (mode == 12) { // a window onto the world outside: sky over a far treeline
    vec3 rd = -V; float az = atan(rd.x,-rd.z)/6.2831853+0.5+uVistaK.z; float el = rd.y;
    vec3 c = uSkyK.x > 0.0 ? pow(textureLod(uSky, vec2(fract(az), min(acos(clamp(el,-1.0,1.0))/3.1415927,0.555)/0.56), 1.0).rgb, vec3(2.4))*uSkyK.x*uSkyTint : envSpec(rd,0.3);
    if (B.y > 0.5) { // a burning waste seen from high up: rank on rank of heaps under smoke
      float lum = dot(c, vec3(0.33));
      vec3 hz = vec3(0.60,0.40,0.27)*(0.55+0.7*lum);
      c = mix(hz, vec3(0.20,0.15,0.13)*(0.6+lum), smoothstep(0.0,0.5,el));
      c *= 0.75+0.5*nz(vec2(az*5.0+uTime*0.002, el*1.2));
      for (int i=0;i<4;i++){
        float fi = float(i), sc = 26.0-fi*5.0, u = az*sc;
        float base = 0.0-fi*fi*0.018-fi*0.025, amp = 0.07+fi*0.05;
        float n = nz(vec2(u*0.35, fi*0.23+0.1)), ridge = 1.0-abs(nz2(vec2(u*0.9, fi*0.31+0.4))*2.0-1.0);
        float top = base + amp*(smoothstep(0.3,0.75,n)*0.8 + ridge*0.35) + 0.006*nz3(vec2(u*6.0,fi));
        float fogk = 0.8-fi*0.24;
        // fires at scattered points, each trailing smoke
        float fu = az*(40.0-fi*8.0)+fi*3.1, ci = floor(fu), r = h21(vec2(ci,fi+5.0));
        float burn = step(0.62, r), cf = fract(fu)-0.5+(r-0.8)*1.2;
        float up = el-(base+amp*0.4);
        float w = 0.06+max(up,0.0)*(2.2-fi*0.3);
        float sm = burn*exp(-pow(abs(cf-up*1.2)/w,2.0))*smoothstep(-0.02,0.03,up)*(1.0-smoothstep(0.05,0.45,up));
        sm *= clamp(nz(vec2(fu*0.4, el*2.5-uTime*0.015))*1.6-0.2,0.0,1.0);
        c = mix(c, mix(vec3(0.07,0.055,0.05), hz*0.6, fogk), clamp(sm,0.0,0.8));
        vec2 gq = vec2(u*0.12, el*3.0);
        float grit = nz2(gq)*0.55+nz3(gq*3.1)*0.45;
        vec3 g = vec3(0.075,0.06,0.052)*(0.45+1.1*grit)*(0.6+0.8*nz(gq*0.4));
        g = mix(g, hz, clamp(fogk+0.25*smoothstep(0.0,0.12,top-el),0.0,0.95));
        float glow = burn*exp(-abs(cf)*6.0)*exp(-abs(up)*30.0/(1.0+fi*0.5));
        float ember = smoothstep(0.35,0.65,nz3(gq*5.0+vec2(0.0,-uTime*0.05)))*glow;
        g += vec3(2.4,0.75,0.12)*ember*2.0 + vec3(0.5,0.14,0.02)*glow;
        c += vec3(0.6,0.17,0.03)*glow;
        c = mix(c, g, 1.0-smoothstep(top-0.004,top+0.004,el));
      }
    } else {
    float hill = 0.04+0.10*nz(vec2(az*3.0,0.3))+0.03*nz2(vec2(az*12.0,0.7))+uVistaK.w;
    vec3 land = vec3(0.05,0.07,0.04)*(0.6+0.8*nz2(vec2(az*20.0,el*3.0)));
    vec3 hz = mix(c, uFogCol+vec3(0.3), 0.3);
    c = mix(c, mix(land*(0.5+dot(hz,vec3(0.5))), hz, 0.35*smoothstep(-0.1,hill,el)), 1.0-smoothstep(hill-0.004,hill+0.004,el));
    }
    o = vec4(atmos(c*uVistaK.y*tint*2.0 + envSpec(reflect(-V,Ng),0.1)*0.06, V, dist),1.0); return;
  } else if (mode == 13) { // cloth
    wrap = 0.3; rough = max(rough,0.7);
  } else if (mode == 14) { // car paint and lacquer
    rough = A.z; f0d = 0.05;
  } else if (mode == 18) { // signage painted at load time
    vec4 tx = texture(uSign, vUV);
    if (tx.a < 0.5) discard;
    alb = tx.rgb*tint*2.0; emis = alb*em; rough = A.z;
    if (B.y > 0.5) { // a display: scanlines and a slow roll
      float sl = 0.85+0.15*sin(vW.y*400.0); float roll = 0.92+0.08*sin(vW.y*3.0-uTime*2.0);
      emis *= mix(1.0, sl, 1.0-smoothstep(3.0,10.0,dist))*roll; alb *= 0.2;
    } else { alb *= 0.85+0.3*nz2(vW.xy*0.8+vW.z*0.5); }
  } else if (mode == 19) { // weathered scrap and masonry with macro breakup
    float n1 = nz((vW.xz+vW.y*0.7)*0.05); alb *= 0.8+0.4*n1; rough = max(rough,0.7); f0d = 0.03;
    alb = mix(alb, vec3(dot(alb,vec3(0.3,0.59,0.11))), B.y);
  } else if (mode == 21) { // an old concrete yard: poured bays, oil, silt and standing water
    vec2 g = vW.xz/B.y; vec2 cell = floor(g), f = fract(g);
    float h1 = h21(cell+3.7), h2 = h21(cell*1.3+11.1);
    vec2 t = (h1 > 0.5 ? f.yx : f)*B.y*A.y + vec2(h1,h2)*7.0;
    vec2 gx = dFdx(vW.xz)*A.y, gy = dFdy(vW.xz)*A.y;
    vec3 tx = textureGrad(uAlb, vec3(t,A.x), gx, gy).rgb, dt = textureGrad(uDat, vec3(t,A.x), gx, gy).rgb;
    float n1 = nz(vW.xz*0.013), n2 = nz2(vW.xz*0.06), n3 = nz(vW.xz*0.21+0.3);
    float near = 1.0-smoothstep(15.0,70.0,dist);
    vec2 e = min(f,1.0-f)*B.y; float edge = min(e.x,e.y);
    float joint = (1.0-smoothstep(0.015,0.05+dist*0.002,edge))*near;
    alb = tx*4.0*tint*(0.78+0.36*h1)*(0.75+0.5*n1);
    alb *= mix(vec3(1.0), vec3(1.08,1.0,0.9), h2);
    // oil soaked into some bays
    float oil = smoothstep(0.6,0.85, n3*0.5+n2*0.5+step(0.75,h2)*0.1);
    alb *= 1.0-0.4*oil;
    alb *= 1.0-0.6*joint;
    cav = clamp(dot(tx,vec3(1.33)),0.3,1.6);
    rough = clamp(dt.b,0.6,1.0)-oil*0.25;
    vec2 nm = dt.rg;
    // silt and broken ground creep in along the joints
    vec2 t2 = (vW.xz+gOffW.xz)*0.3;
    vec3 s2 = texture(uAlb, vec3(t2,C.y)).rgb, d2 = texture(uDat, vec3(t2,C.y)).rgb;
    float k = smoothstep(0.42,0.62, vMix + (n2-0.5)*0.45 + (n3-0.5)*0.3 + (1.0-smoothstep(0.0,0.5,edge))*0.18*step(0.05,vMix) + (dot(s2,vec3(1.33))-1.0)*0.3);
    alb = mix(alb, s2*4.0*tint*vec3(0.95,0.85,0.72), k);
    nm = mix(nm, d2.rg, k); rough = mix(rough, 0.9, k);
    N = nmap(nm, (0.4+0.6*near)*B.z, Ng, vec3(1,0,0), vec3(0,0,-1));
    float wet = uMisc.x*C.z;
    if (wet > 0.0) {
      float lvl = nz(vW.xz*0.03+0.7)*0.7+n2*0.3+(h2-0.5)*0.12+(1.0-cav)*0.06;
      float puddle = smoothstep(0.60,0.64,lvl)*min(1.0,wet*2.0)*(1.0-k*0.7), damp = smoothstep(0.5,0.62,lvl)*wet;
      alb *= (1.0-0.3*wet)*(1.0-0.25*damp)*(1.0-0.45*puddle);
      rough = mix(mix(rough, rough*0.55, wet), 0.3, damp); rough = mix(rough, 0.03, puddle);
      N = normalize(mix(N, Ng, puddle)); refl = max(wet, puddle); f0d = mix(0.04,0.03,puddle);
    }
  } else if (mode == 22) { // a long industrial hall seen through a doorway
    vec2 q = floor(vUV*0.5), size = max(q*0.1, vec2(1.0)), p = clamp(vUV-q*2.0,0.0,1.0);
    vec3 rd = vec3(-dot(V,T), -dot(V,Bt), -max(dot(V,Ng),0.05));
    vec3 ro = vec3((p.x-0.5)*size.x, p.y*size.y, 0.0);
    float hw = size.x*0.5+0.5, top = size.y+1.0, dep = max(size.x,size.y)*4.0;
    vec3 inv = 1.0/(rd+1e-5);
    float tx = (sign(rd.x)*hw-ro.x)*inv.x, ty = ((rd.y>0.0?top:0.0)-ro.y)*inv.y, tz = -dep*inv.z;
    float t = min(min(tx,ty),tz); vec3 h = ro+rd*t; float z = -h.z/dep;
    float bayL = max(3.0,size.x*0.5), bz = fract(-h.z/bayL), bi = floor(-h.z/bayL);
    float rib = smoothstep(0.08,0.12,bz)*smoothstep(0.92,0.88,bz);
    float grime = 0.6+0.8*nz(vec2(h.z+h.x,h.y)*0.08);
    vec3 c;
    float far = smoothstep(0.0,1.0,z);
    vec3 L = tint*em;
    if (t==tz) c = L*(0.5+1.2*exp(-length((h.xy-vec2(0.0,top*0.3))/vec2(hw,top))*3.0));
    else {
      c = L*(0.02+0.4*far*far)*grime*mix(0.3,1.0,rib);
      if (t==ty && rd.y>0.0) c += L*2.5*step(abs(h.x),hw*0.35)*step(0.45,bz)*step(bz,0.55)*(0.4+0.6*step(0.25,h21(vec2(bi,aux))));
      else if (t==ty) c += L*0.5*exp(-abs(h.x)/hw*2.5)*far*(0.5+nz2(h.xz*0.3));
      else c += L*0.6*step(abs(h.y-top*0.55),0.12)*step(0.3,bz)*step(bz,0.7);
      c += shIrr(Ng)*0.05*(1.0-far)*grime;
    }
    // machinery standing in silhouette at two depths
    for (int i=0;i<2;i++){
      float dz = dep*(i==0?0.45:0.8), tt = -dz*inv.z;
      if (tt<t) { vec3 s = ro+rd*tt; float cellw = hw*0.5, ci = floor(s.x/cellw), cf = fract(s.x/cellw);
        float hh = top*(0.15+0.4*h21(vec2(ci,float(i)+aux*3.0)))*step(0.5,abs(s.x)/cellw+float(i)*0.6);
        float body = step(s.y,hh)*step(0.08,cf)*step(cf,0.92) + step(s.y,hh*1.5)*step(abs(cf-0.5),0.08);
        float gantry = step(abs(s.y-top*0.78),top*0.03);
        c = mix(c, L*0.02+vec3(0.004), clamp(body+gantry,0.0,1.0)); }
    }
    c = mix(c, L*0.2, 0.35*far*far);
    o = vec4(atmos(c, V, dist),1.0); return;
  } else if (mode == 23) { // a road: wheel tracks, patches, worn paint and crumbling edges
    float across = vUV.x, along = vUV.y, hw = aux*0.1, wear = vMix, side = abs(across);
    vec2 g = vUV*A.y;
#ifdef SURF
    g += vec2(dot(gOffW,gGU), dot(gOffW,gGV));
    vec3 tx = textureGrad(uAlb, vec3(g,A.x), gx, gy).rgb, dt = textureGrad(uDat, vec3(g,A.x), gx, gy).rgb;
#else
    vec3 tx = texture(uAlb, vec3(g,A.x)).rgb, dt = texture(uDat, vec3(g,A.x)).rgb;
#endif
    vec3 t2 = texture(uAlb, vec3(g*1.3+0.4,C.y)).rgb, d2 = texture(uDat, vec3(g*1.3+0.4,C.y)).rgb;
    float n1 = nz(vW.xz*0.017), n2 = nz2(vW.xz*0.09), n3 = nz(vW.xz*0.45+0.2);
    float h1 = dot(tx,vec3(1.33));
    // the verge eats into the edge
    float bite = (0.25+wear*1.3)*(n2*0.9+n3*0.5) + (1.0-h1)*0.25;
    float rim = hw-side-bite+0.25;
    if (rim < 0.0) discard;
    if (B.y < 0.5) {
      // repairs laid in rectangles
      vec2 pc = vec2(floor(across/2.6+0.3), floor(along/7.0+floor(across/2.6+0.3)*0.37));
      float pr = h21(pc+5.1), patchy = step(0.8,pr);
      vec2 pf = vec2(fract(across/2.6+0.3), fract(along/7.0+floor(across/2.6+0.3)*0.37));
      float seam = patchy*(1.0-smoothstep(0.0,0.012,min(min(pf.x,1.0-pf.x)*0.37,min(pf.y,1.0-pf.y))));
      tx = mix(tx, t2*(0.8+0.3*fract(pr*17.0)), patchy); dt = mix(dt,d2,patchy);
      alb = tx*4.0*tint*(0.8+0.4*n1)*(1.0-0.4*seam);
      // polished wheel tracks either side of each lane
      float lane = abs(side-hw*0.5), rut = 1.0-smoothstep(0.15,0.5,abs(lane-0.85));
      alb *= 1.0-0.18*rut; alb *= 1.0-0.15*(1.0-smoothstep(0.0,0.4,lane))*n2;
      rough = clamp(dt.b,0.6,1.0)-rut*0.12;
      // centre dashes and edge lines, worn away
      float paint = max(step(side,0.08)*step(fract(along/9.0),0.4), step(abs(side-(hw-0.7)),0.07)*step(4.0,hw));
      paint *= smoothstep(0.25+wear*0.3,0.5+wear*0.3,n3*0.5+n2*0.5+(h1-1.0)*0.5)*(1.0-patchy);
      alb = mix(alb, vec3(0.42,0.40,0.34)*(0.7+0.3*h1), paint*0.85);
      // cracks
      float cr = 1.0-smoothstep(0.0,0.012,abs(nz(vW.xz*0.05+7.0)-0.5));
      alb *= 1.0-0.5*cr*wear*smoothstep(0.4,0.6,n1)*(1.0-smoothstep(20.0,60.0,dist));
    } else {
      float k = smoothstep(0.4,0.7,n2+(1.0-smoothstep(0.0,1.0,rim))*0.4);
      alb = mix(tx,t2,k*0.7)*4.0*tint*(0.85+0.3*n1); dt = mix(dt,d2,k*0.7); rough = 0.9;
    }
    // dirt drifted over the margins
    float drift = clamp((1.0-smoothstep(0.0,0.5+wear*1.2,rim+(n3-0.5)*0.8))*(0.4+wear*0.5),0.0,0.75)*(B.y<0.5?1.0:0.3);
    alb = mix(alb, vec3(0.12,0.105,0.085)*(0.7+0.6*h1*0.5+0.3*n3), drift);
    cav = clamp(h1,0.3,1.6);
    N = nmap(dt.rg, 1.0, Ng, vec3(1,0,0), vec3(0,0,-1));
    float wet = uMisc.x*C.z;
    if (wet > 0.0) {
      float puddle = smoothstep(0.58,0.64, nz(vW.xz*0.04)*0.75+n2*0.25+(1.0-cav)*0.1)*min(1.0,wet*1.5);
      alb *= mix(1.0,0.6,wet)*(1.0-0.35*puddle); rough = mix(mix(rough,rough*0.45,wet),0.04,puddle);
      N = normalize(mix(N,Ng,0.3*wet+0.7*puddle)); refl = wet;
    }
  } else if (mode == 15) { // worn road paint
    float w = nz2(vW.xz*0.9)*0.6+nz(vW.xz*0.13)*0.4;
    alb = mix(vec3(0.025), alb*0.6, smoothstep(0.3,0.65,w)*0.75+0.25); rough = 0.3; refl = uMisc.x*0.7;
  }

  // weathering on masonry: broad stains and rain streaks
  if (mode == 0 && C.z > 0.0) {
    float st = nz(vUV*0.021); float streak = nz(vec2(vUV.x*0.35, vUV.y*0.012));
#ifdef SURF
    // indoors, and on kept walls, rain has left few marks
    float rk = smoothstep(0.15,0.6,uAge.x)*(abs(Ng.y)<0.5?1.0:0.3);
    alb *= mix(1.0, 0.9+0.2*st, 0.5+0.5*rk)*mix(1.0, 0.82+0.24*streak, C.z*0.7*rk);
#else
    alb *= (0.9+0.2*st)*mix(1.0, 0.82+0.24*streak, C.z*0.7);
#endif
    float wet = uMisc.x*C.z; alb *= 1.0-0.25*wet; rough = mix(rough, rough*0.6, wet*(Ng.y>0.5?1.0:0.5));
  }
#ifdef SURF
  {
    int fam = int(Dm.y+0.5);
    Surf S = Surf(alb, rough, metal, N, 1.0);
    if (mode != 4 && mode != 9 && mode != 21 && mode != 23 && em <= 0.0) {
      finishSurf(S, fam, Dm.z, Em.z, Ng, T, Bt, B.w > 1.5 ? vL.xz+vL.y : vUV, dist, pxm, mode==11 ? 0.35 : 1.0);
      alb = S.alb; rough = S.rough; metal = S.metal; N = S.N;
    }
    // water gathers in the hollows of the relief first
    gCav *= 1.0-clamp(refl*(1.0-rough)*1.5,0.0,1.0);
    relAO = S.ao*(1.0-0.45*gCav);
  }
#endif
  // settled snow
  bool sheltered = vW.x > uIndoors.x && vW.x < uIndoors.y && vW.y < uIndoors.z && vW.z < uIndoors.w && vW.z > -12.0;
  if (uMisc.z > 0.0 && C.w > 0.0 && !sheltered) {
    float s = smoothstep(0.5,0.8,mix(N.y,Ng.y,0.5)+(nz(vW.xz*0.2)-0.5)*0.4+(1.0-cav)*0.15)*uMisc.z*C.w;
    alb = mix(alb, uCover*(0.8+0.4*nz2(vW.xz*0.9)), s); rough = mix(rough,0.65,s); metal *= 1.0-s; N = normalize(mix(N,Ng,s*0.5)); wrap = max(wrap,s*0.2);
  }

  float nv = clamp(dot(N,V),1e-3,1.0);
  float a = max(rough*rough, 0.003);
  vec3 f0 = mix(vec3(f0d), alb, metal);
  vec3 dif = alb*(1.0-metal);
  float sh = (dot(Ng,uSunDir) > -wrap) ? shadowAt(vW, Ng) : 0.0;
  if (C.w < -0.5) sh = 1.0;
  if (uAmb.w > 0.0) sh = 1.0 - vBake/3.175; // baked shadow on folded slabs
#ifdef SURF
  if (gOn > 0.0) {
    float keep = 1.0-clamp((refl-0.3)*(1.0-smoothstep(0.05,0.3,rough))*1.5,0.0,1.0);
    if (sh > 0.01) sh *= mix(1.0, reliefShadow(relLocal ? normalize(toL*uSunDir) : uSunDir, relN), keep*(mode==9||mode==23||mode==21 ? 0.6 : 1.0));
#if POMS > 6
    if (uNL > 0 && dist < 14.0) { vec3 L0 = uLP[0].xyz-vW; if (dot(L0,L0) < uLP[0].w*uLP[0].w) { L0 = normalize(L0); gSh0 = mix(1.0, reliefShadow(relLocal ? normalize(toL*L0) : L0, relN), keep*0.8); } }
#endif
  }
  int famI = int(Dm.y+0.5);
  vec3 sssT = famI==6 ? vec3(0.75,1.0,0.35) : famI==7 ? vec3(0.8,1.0,0.5) : famI==8 ? vec3(1.0,0.8,0.65) : vec3(1.0,0.75,0.6);
  if (Dm.w > 0.0) gSSS = sssT*Dm.w*0.6;
#endif
  vec3 col = direct(N,V,uSunDir,uSunCol*sh,dif,f0,a,nv,wrap)*mix(0.7,1.0,ao)*mix(1.0,relAO,0.4);
  col += pointLights(N,V,dif,f0,a,nv,wrap,ao)*mix(1.0,relAO,0.6);
  col += (dif + f0*0.3)*uBakeCol*vBake*mix(0.85,1.05,clamp(dot(N,Ng),0.0,1.0))*mix(1.0,clamp(cav,0.6,1.3),0.4)*relAO;
  vec3 irr = uAmb.w > 0.0 ? mix(vec3(0.10,0.10,0.11), vec3(0.62,0.66,0.74), clamp(dot(N,uAmb.xyz)*0.6+0.4,0.0,1.0))*uAmb.w : shIrr(N);
#ifdef SURF
  if (Dm.w > 0.0) {
    bool thinS = famI==6 || famI==5 || famI==9;
    float shs = sh;
#ifndef LOWQ
    if (thinS && dot(Ng,uSunDir) < 0.2) shs = max(sh, shadowAt(vW+uSunDir*(famI==6?0.6:0.15), Ng));
#endif
    col += dif*uSunCol*shs*scatter(N,V,0.5,uSunDir,sssT,Dm.w,thinS ? (famI==6?1.2:0.5) : 0.0)*(famI==6?vec3(1.0,1.05,0.6):vec3(1.0));
    if (thinS) irr = mix(irr, shIrr(-N)*0.5+irr*0.5+shIrr(vec3(0,1,0))*0.15, Dm.w*0.5); // light diffusing through from behind
  }
  if (uAmb.w <= 0.0) {
    float bv = (Ng.y < 0.9 && uBounce.r+uBounce.g > 0.0) ? bounceVis(vW,Ng) : 0.8;
    irr += bounce(vW,N,bv) + lampBounce(vW,N)*uBounce2.w;
  }
#endif
  col += dif*irr*ao*relAO;
  if (sheltered) col *= uShelter;
  vec3 R = reflect(-V,N);
  float hor = clamp(1.0+1.2*dot(R,Ng),0.0,1.0);
  vec3 spec = envSpec(R, rough)*hor*hor;
  if (uAmb.w > 0.0) spec = mix(vec3(0.08), vec3(0.8,0.85,0.95), clamp(dot(R,uAmb.xyz)*1.5+0.3,0.0,1.0))*uAmb.w;
  float so = clamp(ao*ao*1.1, 0.0, 1.0)*relAO;
  if (refl > 0.0 && uReflK.x > 0.0 && abs(vW.y-uReflK.y) < 0.3 && Ng.y > 0.7) {
    vec2 suv = gl_FragCoord.xy*uReflK.zw + N.xz*vec2(0.08,0.25)*(0.4+rough*2.0);
    vec3 pr = textureLod(uRefl, suv, rough*9.0).rgb;
    spec = mix(spec, pr, refl*(1.0-smoothstep(0.35,0.7,rough)));
    so = 1.0;
  } else if (refl > 0.0 && mode != 11) {
    // without a mirror pass, stretch nearby lamps down the wet ground
    for (int i=0;i<MAXL;i++){ if(i>=uNL) break; vec3 L=uLP[i].xyz-vW; float d=length(L); L/=d; vec3 dh=R-L;
      float s=exp(-abs(dh.x)*16.0)*exp(-abs(dh.y)*2.2)*max(1.0-d/(uLP[i].w*1.8),0.0); col += uLC[i].rgb*s*refl*(1.0-rough)*0.5; }
  }
  col += spec*envBRDF(f0,rough,nv)*so*uFade.z;
#ifdef SURF
  if (vFace < -3.5 || vCv.w > 0.0) col += rimLight(N,Ng,V,dif+f0*0.5)*0.35*ao; // props lift off their backdrop a little
#endif
  col += emis;
  if (uRim.a > 0.0) { float r = pow(1.0-nv, 2.5); col += uRim.rgb*r*uRim.a; }
  col += uTint.rgb;
  col = atmos(col,V,dist);
  if (uAmb.w > 0.0) col = mix(col, fogColor(-V), 1.0-smoothstep(20.0, 420.0, vL.z+uEdge)); // the far edge dissolves into haze
  o = vec4(clamp(col,0.0,200.0), 1.0);
}`;

export const SKIN_FS = ENV + FOG + `
in vec3 vW; in vec3 vN; in vec2 vUV;
out vec4 o;
uniform sampler2D uAtlas; uniform sampler2D uAtlasN;
uniform vec4 uDye; // rgb multiplier on cloth, a amount
uniform vec4 uKey; // direction toward a rim/key light for actors, w strength
uniform vec3 uKeyCol; uniform float uEdgeDark;
` + LIGHT + `
void main(){
#ifdef REFL
  if (vW.y < uFade.x) discard;
#endif
  vec4 tx = texture(uAtlas, vUV);
  if (tx.a < 0.4) discard;
  if (uTint.a < 0.999) { if (ign(gl_FragCoord.xy) > uTint.a) discard; }
  vec3 dt = texture(uAtlasN, vUV).rgb;
  vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng;
  vec3 toE = uEye-vW; float dist=length(toE); vec3 V = toE/dist;
  vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
  vec3 p2 = cross(dp2,Ng), p1 = cross(Ng,dp1);
  vec3 tt = p2*du1.x+p1*du2.x, bb = p2*du1.y+p1*du2.y;
  float im = inversesqrt(max(max(dot(tt,tt),dot(bb,bb)),1e-14));
  vec2 n = (dt.rg*2.0-1.0)*0.9;
  vec3 N = normalize(Ng + (tt*n.x - bb*n.y)*im);
  vec3 alb = tx.rgb;
  float skin = smoothstep(0.02,0.08,alb.r-alb.g)*smoothstep(0.0,0.03,alb.g-alb.b)*step(alb.g, alb.r*0.75);
  float l = dot(alb,vec3(0.3,0.59,0.11));
  alb = mix(alb, l*uDye.rgb, uDye.a*(1.0-skin));
  float rough = clamp(dt.b,0.2,0.95);
  rough = mix(rough, rough*0.7, uMisc.x*0.6);
  float nv = clamp(dot(N,V),1e-3,1.0), a = rough*rough;
  vec3 f0 = vec3(mix(0.035,0.028,skin));
  float sh = shadowAt(vW, Ng);
  float nl = dot(N,uSunDir);
  // skin scatters red past the terminator; cloth gets a soft wrap
  vec3 wrapc = mix(vec3(0.12), vec3(0.45,0.2,0.12), skin);
  vec3 d = clamp((vec3(nl)+wrapc)/(1.0+wrapc),0.0,1.0);
  vec3 H = normalize(uSunDir+V);
  vec3 sp = D_GGX(max(dot(N,H),0.0),a)*V_Smith(nv,max(nl,0.0),a)*F_S(f0,max(dot(V,H),0.0))*max(nl,0.0)*PI;
#ifdef SURF
  // pre-integrated skin: red travels furthest, and the diffuse term follows a softer normal
  vec3 Ns = normalize(mix(N,Ng,0.6*skin));
  float nls = dot(Ns,uSunDir);
  vec3 sw = mix(vec3(0.15), vec3(0.6,0.28,0.18), skin);
  d = clamp((vec3(nls)+sw)/(1.0+sw),0.0,1.0); d = mix(d, d*d*(3.0-2.0*d), 0.6);
  // a second, broader lobe for the oil on skin
  sp = mix(sp, sp*0.6+0.5*D_GGX(max(dot(N,H),0.0),min(a*2.2,1.0))*V_Smith(nv,max(nl,0.0),a)*F_S(f0,max(dot(V,H),0.0))*max(nl,0.0)*PI, skin);
  gSSS = sw*0.8;
  vec3 col = (alb*d*mix(vec3(sh), vec3(sh)+vec3(0.25,0.06,0.02)*sh*(1.0-sh)*4.0, skin) + min(sp,vec3(8.0))*sh)*uSunCol;
  // light through ears, fingers and thin cloth
  float back = pow(clamp(dot(V,-normalize(uSunDir+Ng*0.5)),0.0,1.0),3.0);
  col += alb*mix(vec3(0.25), vec3(1.0,0.35,0.2), skin)*back*uSunCol*max(sh,0.25)*0.6;
#else
  vec3 col = (alb*d + min(sp,vec3(8.0)))*uSunCol*sh;
#endif
  col += pointLights(N,V,alb,f0,a,nv,0.25,1.0);
  float occ = 0.75+0.25*clamp(Ng.y*0.5+0.7,0.0,1.0);
  col += alb*shIrr(N)*occ;
#ifdef SURF
  col += alb*(bounce(vW,N,0.8)+lampBounce(vW,N)*uBounce2.w)*occ;
  col += rimLight(N,Ng,V,alb);
#endif
  col += alb*uFill*(0.55+0.45*dot(N,V));
  if (uAmb.w < 0.0) col += alb*uAmb.rgb*(0.6+0.4*N.y);
  vec3 R = reflect(-V,N);
  col += envSpec(R,rough)*envBRDF(f0,rough,nv)*occ;
  // sheen on cloth
  float fr = pow(1.0-nv,4.0);
  col += (alb*0.8+0.02)*fr*shIrr(N)*(1.0-skin)*1.5;
  // a motivated edge light to lift figures off the set
  float k = max(dot(N,uKey.xyz),0.0);
  col += uKeyCol*uKey.w*k*(alb*(0.6+1.5*fr)+fr*0.08);
  if (uEdgeDark > 0.0) { float r = 1.0-clamp(dot(Ng,V),0.0,1.0); col *= (1.0-uEdgeDark*0.25)*max(1.0-uEdgeDark*r*r*1.4,0.0); } // hold white suits off white snow
  if (uRim.a > 0.0) { float r = pow(clamp(1.0-dot(Ng,V),0.0,1.0), 3.0); col += uRim.rgb*r*uRim.a; }
  col += uTint.rgb*(0.4+alb*2.0);
  o = vec4(clamp(atmos(col,V,dist),0.0,200.0), 1.0);
}`;


// Machines and figures modelled in Blender: per-vertex surface class, baked
// occlusion and curvature, with wear, grime and weave projected in bind space.
export const BOT_FS = ENV + FOG + `
in vec3 vW; in vec3 vN; in vec2 vUV; in vec4 vC; in vec3 vL; in vec3 vLN; flat in vec2 vK; in float vCv;
out vec4 o;
uniform sampler2D uAtlas;  // r grime, g scratches, b grain, a mottle
uniform vec4 uDye;         // livery for tint classes
uniform vec4 uWear;        // x grime, y rust, z glow gain, w scale of detail
uniform vec4 uKey; uniform vec3 uKeyCol; uniform float uEdgeDark;
uniform vec3 uGlowCol; uniform float uKnee;
#ifdef SURF
uniform sampler2D uWearT; uniform sampler2D uWearN;
#endif
` + LIGHT + `
vec4 det(vec3 p, vec3 w){ return texture(uAtlas,p.zy)*w.x + texture(uAtlas,p.xz)*w.y + texture(uAtlas,p.xy)*w.z; }
void main(){
#ifdef REFL
  if (vW.y < uFade.x) discard;
#endif
  if (uTint.a < 0.999) { if (ign(gl_FragCoord.xy) > uTint.a) discard; }
  int k = int(vK.x+0.5); float wear = vK.y/255.0;
  vec3 Ng = normalize(vN); if (!gl_FrontFacing) Ng = -Ng;
  vec3 toE = uEye-vW; float dist=length(toE); vec3 V = toE/dist;
  vec3 alb = toLin(vC.rgb); float ao = vC.a;
  vec3 bw = pow(abs(vLN),vec3(4.0)); bw /= bw.x+bw.y+bw.z;
  vec3 p = vL*uWear.w;
  vec4 d1 = det(p*1.7, bw), d2 = det(p*6.3+0.37, bw);
  float rough = 0.5, metal = 0.0, wrap = 0.0, coat = 0.0, sheen = 0.0, bump = 0.0;
  vec3 emis = vec3(0.0);
  float edge = clamp(vCv*1.6, 0.0, 1.0), crease = clamp(-vCv*1.5, 0.0, 1.0);
  float grime = clamp(uWear.x*(0.4+wear*1.2), 0.0, 1.5);
  if (k==18) { alb = mix(alb, toLin(uDye.rgb)*(0.6+dot(alb,vec3(0.33))), uDye.a); k = 1; }
  if (k==19) { alb = mix(alb, toLin(uDye.rgb), uDye.a); k = 2; }
  if (k==0) { rough = 0.28+0.12*d1.a; coat = 0.6; bump = 0.15; alb *= 0.82; }
  else if (k==14) { rough = 0.42+0.12*d1.a; coat = 0.25; bump = 0.2; alb *= 0.88; }
  else if (k==1 || k==15) {
    if (k==15) alb = mix(alb, vec3(0.02), step(0.5, fract((vL.x+vL.y+vL.z)*uWear.w*6.0)));
    rough = 0.38+0.2*d1.a; metal = 0.1; bump = 0.35;
    // paint wears through on edges first; open panels only scuff
    float chip = smoothstep(0.8, 0.86, d2.r*0.4+d2.b*0.3+d1.r*0.15+smoothstep(0.5,1.0,edge)*0.2+wear*0.08-0.14+uWear.y*0.12);
    alb = mix(alb, vec3(0.2,0.19,0.18), chip*0.55); metal = mix(metal, 0.7, chip*0.55); rough = mix(rough, 0.5, chip);
    alb *= 0.9+0.2*d1.a;
  }
  else if (k==2) { metal = 1.0; rough = 0.3+0.22*d1.a+0.1*d2.b; bump = 0.3; alb *= 0.85+0.3*d2.b; }
  else if (k==3) { metal = 1.0; rough = 0.08+0.1*d1.a*wear; }
  else if (k==4) { rough = 0.7+0.15*d2.b; bump = 0.5; }
  else if (k==5) { rough = 0.85; wrap = 0.3; sheen = 1.0; bump = 0.8; vec3 q = p*420.0; float wv = sin(q.x+q.z)*sin(q.y); alb *= (0.9+0.2*d1.a)*(1.0+0.08*wv*(1.0-smoothstep(2.0,6.0,dist))); }
  else if (k==6) { emis = alb*(1.5+wear*6.0)*uWear.z*uGlowCol; alb *= 0.2; rough = 0.3; grime = 0.0; }
  else if (k==7) { rough = 0.05; coat = 1.0; emis = alb*wear*2.0*uWear.z*uGlowCol; alb *= 0.15; grime *= 0.3; }
  else if (k==8) { float r = smoothstep(0.3,0.8,d1.r*0.5+d2.r*0.4+d2.b*0.2); alb = mix(alb*0.8, mix(vec3(0.1,0.06,0.04), vec3(0.17,0.1,0.06), d2.a), 0.35+0.4*r); metal = 0.5*(1.0-r); rough = mix(0.55,0.85,r); bump = 1.0; }
  else if (k==9) { rough = 0.95; wrap = 0.5; sheen = 1.6; bump = 2.0; alb *= 0.7+0.6*d2.b; }
  else if (k==10) { // engraved scrollwork
    vec2 q = (abs(vLN.z)>abs(vLN.x) ? p.xy : p.zy)*38.0; vec2 c = fract(q)-0.5; float a = atan(c.y,c.x), r = length(c);
    float s = smoothstep(0.08,0.0,abs(fract(r*3.0-a/6.2832)-0.5)-0.3)*step(r,0.48);
    metal = 1.0; rough = mix(0.25,0.55,s); alb *= 1.0-0.45*s; bump = 0.2; }
  else if (k==11) { rough = 0.45; wrap = 0.35; bump = 0.2; }
  else if (k==12) { rough = 0.75; alb *= 0.8+0.4*d1.a; bump = 1.0; }
  else if (k==13) { rough = 0.5; float g = sin((p.x+p.z)*90.0+d1.a*12.0)*0.5+0.5; alb *= 0.8+0.3*g; bump = 0.3; coat = 0.3; }
  else if (k==16) { // scrolling glyphs
    vec2 q = (abs(vLN.x)>abs(vLN.z) ? p.zy : p.xy)*vec2(90.0,55.0); q.y += floor(uTime*3.0);
    vec2 c = floor(q), f = fract(q); float row = h21(vec2(c.y,7.0));
    float on = step(h21(c), 0.55)*step(mod(c.x,24.0), 6.0+row*16.0)*step(0.2,f.x)*step(0.25,f.y);
    emis = alb*(0.25+on*2.2)*(0.5+wear)*uWear.z*uGlowCol; alb = vec3(0.02); rough = 0.15; grime = 0.0; }
  else if (k==17) { rough = 0.5+0.2*d1.a; bump = 0.6; alb *= 0.85+0.3*d1.a; }
  // scratches, dust in the creases, rust
  if (grime > 0.0) {
    float scr = d1.g*smoothstep(0.1,0.8,grime);
    if (k<=3 || k==14 || k==15) { alb = mix(alb, vec3(0.25), scr*0.35); rough += scr*0.2; }
    float dn = d1.r*0.35+d2.r*0.4+d2.b*0.25;
    float dirt = clamp((dn-0.6+grime*0.35)*0.8 + (1.0-ao)*0.6*grime + crease*0.3*grime + (1.0-smoothstep(0.0,0.7,vL.y))*0.45*grime, 0.0, 0.65)*smoothstep(0.0,0.15,grime);
    alb = mix(alb, mix(alb*0.5, vec3(0.13,0.11,0.085), 0.6)*(0.85+0.3*d2.a), dirt*0.7); metal *= 1.0-dirt*0.8; rough = mix(rough, 0.8, dirt); coat *= 1.0-dirt;
    if (uWear.y > 0.0 && k!=5 && k!=9 && k!=11 && k!=4) {
      // rust blooms in patches and runs downward in streaks
      float run = texture(uAtlas, vec2((p.x+p.z)*5.0, p.y*0.6)).r;
      float r = smoothstep(0.55,0.95, d1.r*0.25+d2.r*0.3+run*0.25+d2.b*0.15+uWear.y*0.35+(1.0-ao)*0.3)*0.75;
      alb = mix(alb, mix(vec3(0.09,0.055,0.035), vec3(0.17,0.1,0.06), d2.a), r*0.8); metal *= 1.0-r; rough = mix(rough,0.85,r); coat *= 1.0-r;
    }
  }
  vec3 N = Ng;
  float sss = k==11 ? 1.0 : k==5 ? 0.45 : k==9 ? 0.6 : k==0 ? 0.25 : k==14 ? 0.15 : k==17 ? 0.2 : 0.0;
#ifdef SURF
  // the dominant side in bind space carries imperfections and a detail normal
  vec3 an = abs(vLN); vec3 bt, bb; vec2 buv;
  if (an.x>an.y && an.x>an.z) { bt=vec3(0,0,1); bb=vec3(0,1,0); } else if (an.y>an.z) { bt=vec3(1,0,0); bb=vec3(0,0,1); } else { bt=vec3(1,0,0); bb=vec3(0,1,0); }
  buv = vec2(dot(p,bt), dot(p,bb));
  vec3 dpx = dFdx(vW), dpy = dFdy(vW); vec2 dux = dFdx(buv), duy = dFdy(buv); vec3 dnx = dFdx(vN), dny = dFdy(vN);
  if (k!=6 && k!=16 && k!=7) {
    vec4 W = textureGrad(uWearT, buv*1.3, dux*1.3, duy*1.3);
    float nearK = 1.0-smoothstep(10.0,30.0,dist);
    if (k!=5 && k!=9 && k!=11) {
      rough += (W.r-0.45)*(k==3?0.10:0.16);
      coat *= 1.0-0.4*W.r;
      float sc = W.g*nearK*min(grime,1.0)*smoothstep(0.4,0.7,W.r);
      rough += sc*0.15; alb = mix(alb, alb*0.8+0.04, sc*0.5);
      // worn bright or chipped along every outside edge
      // the baked curvature alone floods broad panels, so ask also how tightly the surface turns here
      float bend = smoothstep(18.0, 70.0, (dot(dnx,dpx)/max(dot(dpx,dpx),1e-10)+dot(dny,dpy)/max(dot(dpy,dpy),1e-10))*0.5/uWear.w);
      float wm = smoothstep(0.55,0.75, edge*bend*0.75+(W.b-0.5)*0.7+min(grime,1.2)*0.25-0.1)*(k==0||k==14?0.3:0.8)*nearK;
      if (k==1||k==15||k==8||k==0||k==14) { alb = mix(alb, k==0||k==14 ? alb*0.8+0.08 : mix(alb,vec3(0.30,0.29,0.28),0.8), wm*0.6); if (k!=0&&k!=14) metal = mix(metal,0.9,wm*0.6); rough = mix(rough,0.35,wm*0.5); }
      else if (k==2||k==10) { alb = mix(alb, min(alb*1.4+0.1,vec3(1.0)), wm*0.6); rough = mix(rough,0.22,wm*0.6); }
      else if (k==12||k==13||k==17) alb = mix(alb, alb*1.4+0.03, wm*0.5);
    }
#ifdef LOWQ
    float st = 0.0;
#else
    float st = (k==3?0.02:k==0?0.03:k==14?0.04:k==11?0.06:0.05+bump*0.15)*nearK;
#endif
    if (st > 0.0) {
      float fs = k==5||k==9||k==11||k==17 ? 5.0 : 2.2;
      vec2 dn = textureGrad(uWearN, buv*fs, dux*fs, duy*fs).rg*2.0-1.0;
      vec3 c1 = cross(dpy,Ng), c2 = cross(Ng,dpx);
      vec3 tt = c1*dux.x+c2*duy.x, tb = c1*dux.y+c2*duy.y;
      float im = inversesqrt(max(max(dot(tt,tt),dot(tb,tb)),1e-20));
      N = normalize(Ng + (tt*dn.x - tb*dn.y)*im*st*2.0);
    }
  }
  gSSS = (k==11 ? vec3(0.6,0.28,0.18) : vec3(0.4,0.35,0.3))*sss;
#endif
  rough = clamp(rough, 0.05, 1.0);
#if !defined(LOWQ) && !defined(SURF)
  if (bump > 0.0 && dist < 25.0) {
    vec3 q = p*6.3+0.37; float e = 0.004;
    float h0 = d2.b + d2.r*0.5;
    vec3 g = vec3(texture(uAtlas,q.zy+vec2(0.0,e)).b, texture(uAtlas,q.xz+vec2(e,0.0)).b, texture(uAtlas,q.xy+vec2(e,0.0)).b) - d2.b;
    N = normalize(Ng + g*bump*0.8*(1.0-smoothstep(8.0,25.0,dist)));
  }
#endif
  float nv = clamp(dot(N,V),1e-3,1.0), a = rough*rough;
  vec3 f0 = mix(vec3(0.04), alb, metal), dif = alb*(1.0-metal);
  float sh = shadowAt(vW, Ng);
  vec3 col = direct(N,V,uSunDir,uSunCol*sh,dif,f0,a,nv,wrap)*mix(0.6,1.0,ao);
  col += pointLights(N,V,dif,f0,a,nv,wrap,ao);
  float occ = mix(0.3,1.0,ao);
  col += dif*shIrr(N)*occ;
#ifdef SURF
  if (sss > 0.0) col += dif*uSunCol*mix(sh,1.0,0.15*sss)*scatter(N,V,0.55,uSunDir,k==11?vec3(1.0,0.45,0.3):vec3(0.8,0.7,0.6),sss,k==11?0.5:k==5||k==9?0.3:0.0)*occ;
  col += (dif+f0*0.2)*(bounce(vW,N,0.8)+lampBounce(vW,N)*uBounce2.w)*occ;
  col += rimLight(N,Ng,V,min(dif,vec3(0.5))+f0*0.5)*occ;
#endif
  col += (dif+f0*0.25)*uFill*(0.55+0.45*nv)*occ;
  if (uAmb.w < 0.0) col += (dif+f0*0.3)*uAmb.rgb*(0.6+0.4*N.y)*occ;
  vec3 R = reflect(-V,N);
  float so = clamp(ao*ao*1.2,0.0,1.0);
  col += envSpec(R,rough)*envBRDF(f0,rough,nv)*so;
  if (coat > 0.0) col += envSpec(R,0.12)*envBRDF(vec3(0.04),0.12,nv)*coat*so;
  float fr = pow(1.0-nv,4.0);
  col += (alb*0.8+0.02)*fr*shIrr(N)*1.4*sheen*occ;
  float kk = max(dot(N,uKey.xyz),0.0);
  col += uKeyCol*uKey.w*kk*((min(dif,vec3(0.45))+f0*0.4)*(0.45+1.5*fr)+fr*0.08)*occ;
  // roll off highlights so pale shells keep their form
  float lum = dot(col, vec3(0.3,0.59,0.11))/max(uKnee,0.1);
  if (lum > 1.0) col *= (1.0 + (lum-1.0)/(1.0+(lum-1.0)*(0.8-0.6*metal)))/lum;
  if (uEdgeDark > 0.0) { float r = 1.0-clamp(dot(Ng,V),0.0,1.0); col *= (1.0-uEdgeDark*0.25)*max(1.0-uEdgeDark*r*r*1.4,0.0); }
  col += emis;
  if (uRim.a > 0.0) { float r = pow(clamp(1.0-dot(Ng,V),0.0,1.0), 3.0); col += uRim.rgb*r*uRim.a; }
  col += uTint.rgb*(0.4+alb*2.0);
  o = vec4(clamp(atmos(col,V,dist),0.0,200.0), 1.0);
}`;

// particles, streaks, glows, telegraphs: one instanced quad each
export const FX_VS = `
layout(location=0) in vec4 iPos;  // xyz, size
layout(location=1) in vec4 iCol;
layout(location=2) in vec4 iAx;   // xyz axis (stretch) , w shape
layout(location=3) in vec4 iEx;   // rotation, param, mode(0 billboard,1 axial,2 flat xy,3 flat xz,4 draped tile), param2
uniform mat4 uVP; uniform vec3 uRight, uUp;
out vec2 vQ; out vec4 vC; flat out vec3 vS; out float vZ;
void main(){
  vec2 q = vec2(gl_VertexID&1, (gl_VertexID>>1)&1)*2.0-1.0;
  vQ = q; vC = iCol; vS = vec3(iAx.w, iEx.y, iEx.w);
  float c = cos(iEx.x), s = sin(iEx.x); vec2 r = vec2(q.x*c-q.y*s, q.x*s+q.y*c);
  vec3 w;
  int mode = int(iEx.z+0.5);
  if (mode==0) w = iPos.xyz + (uRight*r.x+uUp*r.y)*iPos.w;
  else if (mode==1) { vec3 ax = iAx.xyz; vec3 side = normalize(cross(ax, cross(uRight,uUp))+1e-5); w = iPos.xyz + ax*q.y + side*q.x*iPos.w; }
  else if (mode==2) w = iPos.xyz + vec3(r*iAx.xy, 0.0);
  else if (mode==3) w = iPos.xyz + vec3(r.x*iAx.x, 0.0, r.y*iAx.y);
  else { // one tile of a marker draped over the ground
    int code = int(iEx.x+0.5); float n = float(code/1024); vec2 t = vec2(float(code%32), float((code/32)%32));
    int k = gl_VertexID&3; float h = k==0 ? iPos.y : k==1 ? iAx.x : k==2 ? iAx.y : iAx.z;
    vQ = (t + q*0.5+0.5)/n*2.0-1.0;
    w = vec3(iPos.x+q.x*iPos.w, h, iPos.z+q.y*iPos.w);
  }
  gl_Position = uVP*vec4(w,1.0); vZ = gl_Position.w;
  if (mode==4) { vec4 b = uVP*vec4(w + cross(uRight,uUp)*min(0.25+vZ*0.02,0.8), 1.0); if (b.w > 0.05) gl_Position.z = b.z/b.w*gl_Position.w; } // clear of small bumps
}`;
export const FX_FS = `
in vec2 vQ; in vec4 vC; flat in vec3 vS; in float vZ; out vec4 o;
uniform float uTime; uniform sampler2D uNoise;
void main(){
  int s = int(vS.x+0.5); float d = length(vQ); float a = 0.0; vec3 c = vC.rgb;
  if (s==0) { a = max(1.0-d,0.0); a*=a; }                         // glow
  else if (s==1) { a = smoothstep(1.0,0.5,d); }                   // disc
  else if (s==2) { float q = d-(0.97-vS.y); a = q>0.0 ? 1.0-smoothstep(0.0,vS.y,q) : exp(q/(vS.y*4.0))*0.25+exp(q/(vS.y*1.0))*0.6; a *= step(d,1.0); } // ring with a soft wake
  else if (s==3) { a = (1.0-abs(vQ.x))*(1.0-vQ.y*vQ.y); a*=a*1.5; } // streak
  else if (s==4) { // motion smear of a blow
    float t = atan(vQ.y, vQ.x)/3.0+0.5;
    float span = smoothstep(0.1,0.7,t)*smoothstep(1.0,0.8,t);
    float w = 0.2*span; a = smoothstep(w,0.0,abs(d-0.8+w*0.5))*span; a = a*a*0.8;
  }
  else if (s==5) { // danger box
    vec2 e = abs(vQ); float edge = smoothstep(0.9,0.98,max(e.x,e.y));
    float hatch = smoothstep(0.4,0.6,abs(fract((vQ.x*vS.z+vQ.y)*3.0 - uTime*1.5)-0.5)*2.0);
    float fill = step(vQ.y*0.5+0.5, vS.y);
    a = edge*0.8 + 0.10 + hatch*0.10 + fill*0.28;
  }
  else if (s==6) { float y = vQ.y*0.5+0.5; a = (1.0-abs(vQ.x)); a = a*a*(1.0-y)*smoothstep(0.0,0.08,y); } // light shaft
  else if (s==7) { vec2 b=vQ; float e = max(abs(b.x)*0.9+b.y*0.3, abs(b.y)+b.x*0.4); a = smoothstep(0.85,0.7,e); c *= 0.65+0.5*step(0.0,b.x+b.y*0.5); } // chip of debris
  else if (s==8) { float x=abs(vQ.x); a = smoothstep(1.0,0.0,x)*smoothstep(1.0,0.7,abs(vQ.y)); a*=a; } // beam
  else if (s==9) { float edge = smoothstep(0.08,0.0,abs(d-0.94)); a = (edge + step(d,1.0)*0.16 + step(d,vS.y)*0.3); }
  else if (s==10) { float y=vQ.y*0.5+0.5; float x=abs(vQ.x)/(0.35+0.65*y); a = max(1.0-x,0.0)*(1.0-y)*(1.0-y)*smoothstep(0.0,0.1,y); }
  else if (s==11) { vec2 b=abs(vQ); a = smoothstep(1.0,0.8,b.x+b.y); }
  else if (s==12) { // billowing smoke
    vec2 q = vQ*0.22+vS.y*7.31;
    float n = texture(uNoise,q).r*0.65+texture(uNoise,q*2.7+0.3).g*0.35;
    a = smoothstep(0.0,0.7,(1.0-d)*1.3-(n-0.35)*1.4)*smoothstep(1.0,0.75,d);
    c *= 0.7+0.5*(n+vQ.y*0.25);
  }
  else if (s==14) { float t = fract(0.25-atan(vQ.y,vQ.x)/6.28318); float ring = smoothstep(0.16,0.1,abs(d-0.78)); a = ring*(t<vS.y?1.0:0.15); }
  else if (s==20) { // a tumbling sheet of paper, curled and printed
    float turn = sin(uTime*(4.0+vS.y*4.0)+vS.y*40.0); vec2 q = vec2(vQ.x, (vQ.y+0.18*vQ.x*vQ.x*turn)*(1.35+2.2*(1.0-abs(turn))));
    vec2 b = abs(q); a = smoothstep(1.0,0.92,max(b.x,b.y));
    float ink = step(0.5,fract(q.y*4.0))*step(b.x,0.7)*step(b.y,0.75);
    c *= (0.72+0.28*(vQ.x*0.5+0.5))*(turn>0.0?1.0:0.8)*(1.0-0.18*ink);
  }
  else if (s==13) { vec2 b=abs(vQ); a = smoothstep(1.0,0.85,max(b.x,b.y)); }
  else if (s==15) { // fire
    vec2 q = vQ*0.3+vec2(vS.y*5.1, -uTime*0.6+vS.y);
    float n = texture(uNoise,q).r*0.6+texture(uNoise,q*2.3).g*0.4;
    float h = clamp((1.0-d)*1.6-(n-0.3)*1.8,0.0,1.0);
    a = h*h; c = mix(c*vec3(1.0,0.35,0.1), c, h*h);
  }
  else if (s==16) { a = exp(-d*d*5.0)*smoothstep(1.0,0.8,d); } // contact shadow / gaussian
  else if (s==17) { // drifting mist bank
    vec2 q = vec2(vQ.x*0.5+uTime*0.01*vS.z+vS.y*3.0, vQ.y*0.25+vS.y);
    float n = texture(uNoise,q).r*0.7+texture(uNoise,q*3.1).g*0.3;
    a = smoothstep(0.25,0.8,n)*smoothstep(1.0,0.2,abs(vQ.x))*smoothstep(1.0,0.1,abs(vQ.y));
  }
  else if (s==19) { // scalloped wash thrown up and down a wall by a sconce
    float y = abs(vQ.y); float w = 0.18+0.8*y; float x = vQ.x/w;
    a = exp(-x*x*2.5)*exp(-y*2.6)*smoothstep(1.0,0.6,y)*smoothstep(1.0,0.7,abs(vQ.x));
  }
  else if (s==18) { // volumetric cone hanging from a lamp, apex at +y
    float y = 0.5-vQ.y*0.5; float w = mix(0.12,1.0,y); float x = abs(vQ.x)/w;
    a = exp(-x*x*3.0)*(1.0-y)*(1.0-y)*smoothstep(0.0,0.06,y)*smoothstep(1.0,0.8,abs(vQ.x));
    a *= 0.8+0.4*texture(uNoise,vQ*0.4+vec2(uTime*0.02,vS.y)).r;
  }
  o = vec4(c*a*vC.a, a*vC.a);
}`;

const LINZ = `
uniform highp sampler2D uDepth; uniform vec4 uProj; // 1/p0, 1/p5, near, far
uniform vec2 uShift;
float linZ(vec2 uv){ float z = texture(uDepth,uv).r*2.0-1.0; return 2.0*uProj.z*uProj.w/(uProj.w+uProj.z-z*(uProj.w-uProj.z)); }
vec3 vpos(vec2 uv){ float z = linZ(uv); return vec3((uv*2.0-1.0+uShift)*uProj.xy*z, -z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
`;

// Half-resolution gather: ambient occlusion and contact shadows in o,
// one bounce of the light already on screen in o2.
export const AO_FS = LINZ + `
in vec2 vUV; layout(location=0) out vec4 o; uniform vec2 uPx; uniform vec2 uAOK; // radius, strength
#ifdef GIN
layout(location=1) out vec4 o2; uniform sampler2D uT; uniform float uGIK;
#endif
uniform vec4 uCSL; // toward the key light in view space, w strength
vec2 toUV(vec3 p){ return (p.xy/(-p.z)/uProj.xy - uShift)*0.5+0.5; }
void main(){
  vec2 c0 = (floor(vUV/uPx)+0.5)*uPx; // a texel centre, so neighbours lie evenly either side
  vec3 P = vpos(c0);
#ifdef GIN
  o2 = vec4(0.0,0.0,0.0,1.0);
#endif
  if (-P.z > 120.0) { o = vec4(1.0); return; }
  vec3 r = vpos(c0+vec2(uPx.x,0.0)), l = vpos(c0-vec2(uPx.x,0.0)), u = vpos(c0+vec2(0.0,uPx.y)), d = vpos(c0-vec2(0.0,uPx.y));
  vec3 dx = abs(r.z-P.z)<abs(P.z-l.z) ? r-P : P-l, dy = abs(u.z-P.z)<abs(P.z-d.z) ? u-P : P-d;
  vec3 N = normalize(cross(dx,dy));
  float R = uAOK.x*clamp(-P.z/14.0,0.6,3.0);
  vec2 sr = R/(-P.z)/uProj.xy*0.5;
  float j = ign(gl_FragCoord.xy), a0 = j*6.2832, occ = 0.0;
  for (int i=0;i<AON;i++){
    float f = (float(i)+0.5)/float(AON); float an = a0+float(i)*2.39996;
    vec3 S = vpos(vUV+vec2(cos(an),sin(an))*sr*(0.15+0.85*f));
    vec3 v = S-P; float vv = dot(v,v);
    occ += max(dot(v,N)-0.02*R,0.0)/(vv+0.01*R)*max(1.0-vv/(R*R*2.0),0.0);
  }
  float ao = clamp(1.0-occ*uAOK.y*R/float(AON),0.0,1.0);
  float cs = 1.0;
#ifdef CSN
  // contact shadow: a short march toward the light catches what the shadow map is too coarse for
  if (uCSL.w > 0.0 && -P.z < 30.0 && dot(N,uCSL.xyz) > 0.05) {
    float len = 0.35+(-P.z)*0.012, hit = 0.0;
    // depth is read at texel centres, so allow for how far it runs across one texel
    float slope = min(abs(dx.z)+abs(dy.z), 0.2), bias = 0.008+(-P.z)*0.002+slope*1.5;
    vec3 S0 = P + N*(0.015+(-P.z)*0.003);
    for (int i=0;i<CSN;i++){
      float t = (float(i)+j)/float(CSN);
      vec3 S = S0+uCSL.xyz*(len*t*t+0.01);
      vec2 uv = (floor(toUV(S)/uPx)+0.5)*uPx;
      vec3 Q = vpos(uv);
      float dz = Q.z-S.z;
      // an occluder must stand clear of the plane being shaded
      if (dz > bias && dz < 0.12+len*0.4 && dot(Q-P,N) > 0.012+(-P.z)*0.002) { hit = 1.0-t*0.6; break; }
    }
    cs = 1.0-hit*uCSL.w*(1.0-smoothstep(18.0,30.0,-P.z));
  }
#endif
#ifdef GIN
  {
    float GR = 3.0*clamp(-P.z/10.0,0.7,2.5);
    vec2 gr = min(GR/(-P.z)/uProj.xy*0.5, vec2(0.25));
    vec3 acc = vec3(0.0);
    for (int i=0;i<GIN;i++){
      float f = (float(i)+0.5)/float(GIN); float an = a0*1.7+float(i)*2.39996;
      vec2 uv = vUV+vec2(cos(an),sin(an))*gr*(0.1+0.9*f);
      vec3 S = vpos(uv); vec3 v = S-P; float vv = dot(v,v)+1e-3;
      float w = max(dot(v,N)*inversesqrt(vv)-0.1,0.0)/(1.0+vv/(GR*GR)*2.0);
      acc += min(texture(uT,uv).rgb, vec3(6.0))*w;
    }
    o2 = vec4(acc/float(GIN)*uGIK*(1.0-smoothstep(50.0,100.0,-P.z)),1.0);
  }
#endif
  o = vec4(ao,cs,ao,1.0);
}`;

// Light scattered toward the eye by the air: sun shafts cut by the shadow map,
// glow around lamps, and beams let in through windows.
export const VOL_FS = LINZ + `
in vec2 vUV; out vec4 o;
uniform mat4 uInvView; uniform vec3 uEye, uSunDir, uSunCol;
uniform vec4 uVol;   // x sun density, y lamp density, z reach, w ground height
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL]; uniform int uNL;
uniform vec4 uShA[4]; uniform vec4 uShB[4]; uniform vec4 uShC[4]; uniform int uNSh; // start+radius, axis, colour
uniform sampler2D uNoise; uniform float uTime;
#ifdef SHADOW
uniform sampler2DShadow uShadow; uniform mat4 uSVP;
#endif
float hg(float c, float g){ float g2=g*g; return (1.0-g2)/(12.566*pow(1.0+g2-2.0*g*c,1.5)); }
void main(){
  vec3 P = vpos(vUV);
  float dist = length(P); vec3 rd = normalize(mat3(uInvView)*P);
  float j = ign(gl_FragCoord.xy);
  vec3 acc = vec3(0.0);
#if defined(SHADOW) && VOLN > 0
  if (uVol.x > 0.0) {
    float L = min(dist, uVol.z), sum = 0.0, wsum = 0.0;
    for (int i=0;i<VOLN;i++){
      float f = (float(i)+j)/float(VOLN); f = f*f*0.6+f*0.4;
      vec3 X = uEye+rd*L*f;
      vec3 s = (uSVP*vec4(X,1.0)).xyz*0.5+0.5;
      float v = (s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0) ? 1.0 : texture(uShadow, vec3(s.xy,s.z-0.001));
      float h = exp(-max(X.y-uVol.w,0.0)*0.08);
      float n = 0.6+0.8*textureLod(uNoise, X.xz*0.02+X.y*0.03+uTime*0.004, 0.0).r;
      sum += v*h*n; wsum += 1.0;
    }
    // mostly forward scattering, so shafts show against the sun and open air stays clear
    float ph = hg(dot(rd,uSunDir),0.65)*0.8 + 0.01;
    acc += uSunCol*(sum/wsum)*(1.0-exp(-L*uVol.x))*min(ph,0.35)*1.7;
  }
#endif
  // closed-form in-scattering of each lamp along the ray
  for (int i=0;i<MAXL;i++){
    if (i>=uNL) break;
    if (uLC[i].a <= 0.0) continue;
    vec3 q = uLP[i].xyz-uEye; float b = dot(q,rd);
    float h = sqrt(max(dot(q,q)-b*b,0.0))+0.6;
    float r = uLP[i].w;
    float I = (atan((min(dist,200.0)-b)/h)-atan(-b/h))/h;
    float fall = 1.0-smoothstep(r*0.05, r*0.45, h);
    acc += uLC[i].rgb*uLC[i].a*I*fall*uVol.y;
  }
  for (int i=0;i<4;i++){
    if (i>=uNSh) break;
    vec3 A = uShA[i].xyz, Ax = uShB[i].xyz; float len = length(Ax); vec3 ax = Ax/len; float R = uShA[i].w;
    // closest approach between the ray and the axis of the beam
    vec3 w0 = uEye-A; float bb = dot(rd,ax), dd = dot(rd,w0), ee = dot(ax,w0), den = max(1.0-bb*bb,1e-3);
    float tc = (bb*ee-dd)/den;
    float span = R/sqrt(den);
    float t0 = max(tc-span,0.0), t1 = min(tc+span,dist);
    if (t1<=t0) continue;
    float s = 0.0;
    for (int k=0;k<6;k++){
      vec3 X = uEye+rd*mix(t0,t1,(float(k)+j)/6.0)-A;
      float a = dot(X,ax)/len; float rr = length(X-ax*a*len)/(R*(0.8+0.5*a));
      float n = 0.55+0.9*textureLod(uNoise, vec2(dot(X,vec3(0.7,0.2,0.7))*0.35, a*0.2-uTime*0.01), 0.0).g;
      s += (1.0-smoothstep(0.3,1.0,rr))*smoothstep(0.0,0.1,a)*(1.0-smoothstep(0.5,1.0,a))*n;
    }
    // seen from inside, a beam would only veil the picture
    float ea = clamp(ee/len,0.0,1.0); float inside = smoothstep(R*0.8, R*1.6+1.0, length(w0-ax*ea*len));
    acc += uShC[i].rgb*s/6.0*min((t1-t0)/R,2.0)*(0.7+min(hg(dot(rd,-ax),0.5)*6.0,1.5))*inside;
  }
  o = vec4(min(acc,vec3(20.0)),1.0);
}`;

// depth of field + occlusion, resolved into a second HDR buffer
export const COMP_FS = LINZ + `
in vec2 vUV; out vec4 o;
uniform sampler2D uT, uAO; uniform vec2 uPx, uAOpx; uniform vec4 uDof; // focus, range, max coc px, near scale
uniform sampler2D uGI, uVolT;
float coc(float z){ float c = (z-uDof.x)/uDof.y; c = sign(c)*max(abs(c)-1.0,0.0); if (c<0.0) c*=uDof.w; return clamp(c,-1.0,1.0)*uDof.z; }
void main(){
  vec3 c = texture(uT,vUV).rgb;
  float z = linZ(vUV);
  vec3 mul = vec3(1.0), add = vec3(0.0);
#ifdef AO
  vec2 ao = vec2(0.0); float ws = 0.0; vec3 gi = vec3(0.0), vol = vec3(0.0);
  for (int i=0;i<4;i++){ vec2 off = vec2(i<2?-1.0:1.0, (i&1)==0?-1.0:1.0)*uAOpx*0.75; float zz = linZ(vUV+off); float w = 1.0/(0.02+abs(zz-z)/z*20.0); ao += texture(uAO,vUV+off).rg*w; ws+=w;
#ifdef GI
    gi += texture(uGI,vUV+off*1.5).rgb*w;
#endif
#ifdef VOL
    vol += texture(uVolT,vUV+off*1.5).rgb*w;
#endif
  }
  ao /= ws;
  float l = dot(c,vec3(0.3,0.6,0.1));
  vec3 c0 = c;
  // multiple bounces tint what occlusion leaves
  vec3 mb = max(vec3(ao.x), ((ao.x*(2.0404*clamp(c,0.0,1.0)-0.3324)+(-4.7951*clamp(c,0.0,1.0)+0.6417))*ao.x+(2.7552*clamp(c,0.0,1.0)+0.6903))*ao.x);
  mul = mix(mix(vec3(ao.x),mb,0.5)*ao.y, vec3(1.0), smoothstep(1.0,4.0,l));
#ifdef GI
  vec3 recv = clamp(c0/(l+0.05), 0.0, 2.0)*clamp(0.12+l*0.8, 0.12, 0.5); // a guess at the albedo under this pixel
  add += gi/ws*recv;
#endif
#ifdef VOL
  add += vol/ws;
#endif
  c = c*mul+add;
#endif
#ifdef DOF
  float rad = abs(coc(z));
  if (uDof.z > 0.5) {
    vec3 acc = c; float ws = 1.0; float a0 = ign(gl_FragCoord.xy)*6.2832;
    if (rad > 0.6) {
      for (int i=0;i<DOFN;i++){
        float f = sqrt((float(i)+0.5)/float(DOFN)); float an = a0+float(i)*2.39996;
        vec2 off = vec2(cos(an)*0.8,sin(an)*1.15)*f*rad; // oval, as through an anamorphic lens
        vec2 uv = vUV+off*uPx; float kk = abs(coc(linZ(uv)));
        float w = clamp(kk-f*rad+1.0,0.0,1.0);
        acc += (min(texture(uT,uv).rgb,vec3(16.0))*mul+add)*w; ws += w;
      }
      c = acc/ws;
    }
  }
#endif
  o = vec4(c,1.0);
}`;

export const DOWN_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr;
void main(){
  vec3 c = texture(uT,vUV).rgb*4.0;
  c += texture(uT,vUV+uPx*vec2(-1,-1)).rgb+texture(uT,vUV+uPx*vec2(1,-1)).rgb+texture(uT,vUV+uPx*vec2(-1,1)).rgb+texture(uT,vUV+uPx*vec2(1,1)).rgb;
  c /= 8.0;
  if (!(c.r < 1e4 && c.g < 1e4 && c.b < 1e4)) c = vec3(0.0); // never let a stray NaN bloom
  if (uThr>0.0){ c = min(c, vec3(24.0)); float l = max(c.r,max(c.g,c.b)); float k = clamp(l-uThr+0.5,0.0,1.0); k = max(k*k*0.5, l-uThr); c *= k/max(l,1e-4); }
  o = vec4(c,1.0);
}`;
export const UP_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){
  vec3 c = vec3(0.0);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture(uT, vUV+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j)));
  o = vec4(c/16.0,1.0);
}`;
export const STREAK_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr;
void main(){
  vec3 c = vec3(0.0); float ws=0.0;
  for(int i=-6;i<=6;i++){ float w = exp(-float(i*i)/14.0); vec3 s = texture(uT,vUV+vec2(float(i)*uPx.x,0.0)).rgb; c += max(s-uThr,0.0)*w; ws+=w; }
  o = vec4(c/ws,1.0);
}`;

export const FINAL_FS = `
in vec2 vUV; out vec4 o;
uniform sampler2D uT, uB, uS, uNoise;
uniform vec4 uG;    // exposure, bloom, saturation, vignette
uniform vec3 uLift, uGain, uGamma;
uniform vec4 uFx;   // fade to black, white flash, aberration, warp
uniform vec4 uFx2;  // hurt, time, grain, contrast
uniform vec4 uLens; // streak, halation, base aberration, distortion
uniform vec3 uFlashCol;
uniform vec2 uPx;
// ACES fitted (Hill), which keeps saturated practicals from skewing
vec3 aces(vec3 x){
  x = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777)*x;
  x = (x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081);
  return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602)*x,0.0,1.0);
}
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float lu(vec3 c){ float l=dot(c,vec3(0.299,0.587,0.114))*uG.x; return l/(1.0+l); }
void main(){
  vec2 uv = vUV; vec2 cc = uv-0.5;
  float r2 = dot(cc,cc);
  uv = 0.5+cc*(1.0-uLens.w*0.5+uLens.w*r2);
  if (uFx.w>0.0){ float r=sqrt(r2); uv += cc*sin(r*18.0-uFx2.y*6.0)*0.012*uFx.w; uv = 0.5+(uv-0.5)*(1.0-0.08*uFx.w); }
  vec3 c;
#ifdef FXAA
  vec3 nw=texture(uT,uv+vec2(-1,-1)*uPx).rgb, ne=texture(uT,uv+vec2(1,-1)*uPx).rgb, sw=texture(uT,uv+vec2(-1,1)*uPx).rgb, se=texture(uT,uv+vec2(1,1)*uPx).rgb, mid=texture(uT,uv).rgb;
  float a=lu(nw),b=lu(ne),d=lu(sw),e=lu(se),m=lu(mid);
  float lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
  c=mid;
  if(hi-lo>max(0.04,hi*0.12)){ vec2 dir=vec2(-((a+b)-(d+e)),((a+d)-(b+e))); float rd=max((a+b+d+e)*0.03125,1.0/128.0); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-6.0,6.0)*uPx;
    vec3 A=0.5*(texture(uT,uv+dir*-0.1667).rgb+texture(uT,uv+dir*0.1667).rgb); vec3 Bq=0.5*A+0.25*(texture(uT,uv-dir*0.5).rgb+texture(uT,uv+dir*0.5).rgb); float lb=lu(Bq); c=(lb<lo||lb>hi)?A:Bq; }
#else
  c = texture(uT,uv).rgb;
#endif
  float ab = uFx.z*0.02 + uLens.z*r2*0.02;
  if (ab>0.0002){ vec2 k=cc*ab; vec3 m0=texture(uT,uv).rgb; c.r += texture(uT,uv+k).r-m0.r; c.b += texture(uT,uv-k).b-m0.b; c=max(c,0.0); }
  vec3 bl = texture(uB,uv).rgb;
  c += bl*uG.y;
  c += bl*vec3(1.0,0.35,0.15)*uLens.y; // halation off the film base
  c += texture(uS,uv).rgb*vec3(0.55,0.75,1.2)*uLens.x;
  c *= uG.x;
  c = aces(c*1.25);
  c = pow(c, vec3(1.0/2.2));
  float l = dot(c, vec3(0.2126,0.7152,0.0722));
  c = mix(vec3(l), c, uG.z*(1.0-uFx2.x*0.7));
  c = clamp(c*uGain + uLift*(1.0-c),0.0,1.0);
  c = pow(c, uGamma);
  c = mix(c, c*c*(3.0-2.0*c), uFx2.w);
  float v = 1.0-smoothstep(0.25,0.95,length(cc*vec2(1.0,0.85)));
  c *= mix(1.0-uG.w, 1.0, v);
  c = mix(c, vec3(0.45,0.02,0.02), uFx2.x*(1.0-v)*0.8);
  c = mix(c, uFlashCol, uFx.y);
  c *= 1.0-uFx.x;
  // silver grain, strongest in the midtones, refreshed 24 times a second
  float fr = floor(uFx2.y*24.0);
  vec2 gp = gl_FragCoord.xy/ max(1.0, 1.0/uPx.y/1080.0*1.4);
  float g = h(floor(gp)+fr*17.0)+h(floor(gp*0.5)+fr*31.0)-1.0;
  float gl = dot(c,vec3(0.33));
  c += g*uFx2.z*(0.3+2.4*gl*(1.0-gl))*(1.0-uFx.x);
  o = vec4(c,1.0);
}`;

// The lowest tier: one texture fetch and plain diffuse light, for software rasterisers.
const LITE = ENV + FOG + `
in vec3 vW; in vec3 vN; in vec2 vUV;
out vec4 o;
uniform vec3 uEye; uniform vec4 uTint; uniform vec4 uRim; uniform vec4 uMisc; uniform float uHaze; uniform vec3 uFill;
uniform vec4 uLP[MAXL]; uniform vec4 uLC[MAXL]; uniform int uNL;
uniform sampler2D uAtlas;
vec3 lite(vec3 alb, vec3 N, float ao){
  vec3 c = alb*(shIrr(N)*ao + uSunCol*max(dot(N,uSunDir),0.0));
  for (int i=0;i<MAXL;i++){ if(i>=uNL) break; vec3 L=uLP[i].xyz-vW; float d2=dot(L,L), r=uLP[i].w; float x=clamp(1.0-d2/(r*r),0.0,1.0);
    c += alb*uLC[i].rgb*(x*x/(1.0+d2*0.12)*1.6)*max(dot(N,L)*inversesqrt(d2+1e-4),0.0); }
  return c;
}
vec4 finish(vec3 c, vec3 N){
  vec3 toE = uEye-vW; float dist = length(toE); vec3 V = toE/dist;
  if (uRim.a > 0.0) { float r = 1.0-clamp(dot(N,V),0.0,1.0); c += uRim.rgb*r*r*r*uRim.a; }
  c += uTint.rgb;
  float fog = min((1.0-exp(-max(dist-uFog.z,0.0)*uFog.x*exp(-max(vW.y,0.0)*uFog.y)))*uHaze, uFog.w);
  return vec4(mix(c, uFogCol, fog), 1.0);
}
`;
export const LITE_FS = LITE + `
in vec4 vC; in float vBake; in float vMix; flat in vec4 vMat; uniform sampler2D uSign;
uniform vec3 uBakeCol; uniform highp sampler2D uMatT; uniform highp sampler2DArray uAlb;
void main(){
  if (uTint.a < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uTint.a) discard;
  int id = int(vMat.x+0.5);
  vec4 A = texelFetch(uMatT, ivec2(id,0), 0), B = texelFetch(uMatT, ivec2(id,1), 0), C = texelFetch(uMatT, ivec2(id,2), 0);
  int mode = int(B.x+0.5);
  vec3 tint = vC.rgb*vC.rgb, alb = tint, N = normalize(vN);
  float em = mode == 9 ? 0.0 : vMat.y*uMisc.w; vec3 emis = tint*em;
  if (mode == 18) { vec4 t = texture(uSign, vUV); if (t.a < 0.5) discard; alb = t.rgb*tint*2.0; emis = alb*em; }
  else if (mode == 9) { alb = texture(uAlb, vec3(vW.xz*A.y, vMix>0.5?C.y:A.x)).rgb*4.0*tint; }
  else if (mode == 6) { vec4 t = texture(uAtlas, vUV); if (t.a < 0.45) discard; alb = t.rgb*tint*2.0; emis = alb*em; }
  else if (A.x >= 0.0) { vec3 t = texture(uAlb, vec3(vUV.x*A.y, -vUV.y*A.y, A.x)).rgb; alb = C.x>0.5 ? t*tint*2.0 : t*4.0*tint; }
  if (mode == 1) alb *= 0.6;
  else if (mode == 19) alb = mix(alb, vec3(dot(alb,vec3(0.3,0.59,0.11))), B.y);
  else if (mode == 10) emis = alb*(em > 0.0 ? em : 0.8);
  else if (mode == 3) { alb = vec3(0.03); emis = tint*em*0.35 + vec3(0.03,0.035,0.04); }
  else if (mode == 5) { alb = tint*0.4; emis = shIrr(vec3(0,1,0))*0.5; }
  else if (mode == 7) alb = tint*0.2;
  else if (mode == 8) { alb = tint*0.1; emis = tint*0.5*max(em,0.4); }
  else if (mode == 12) { alb = vec3(0.0); emis = tint*0.8; }
  else if (mode == 17) { alb = vec3(0.0); emis = tint*0.12; }
  else if (mode == 15) alb *= 0.5;
  o = finish(lite(alb,N,vC.a) + alb*uBakeCol*vBake + emis, N);
}`;
export const LITE_SKIN_FS = LITE + `
uniform vec4 uDye;
void main(){
  vec4 tx = texture(uAtlas, vUV); if (tx.a < 0.4) discard;
  if (uTint.a < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uTint.a) discard;
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 alb = mix(tx.rgb, dot(tx.rgb,vec3(0.33))*uDye.rgb, uDye.a*0.6);
  o = finish(lite(alb,N,1.0) + alb*uFill*1.5, N);
}`;
export const LITE_BOT_FS = LITE + `
in vec4 vC; flat in vec2 vK; uniform vec4 uDye; uniform vec4 uWear; uniform vec3 uGlowCol;
void main(){
  if (uTint.a < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uTint.a) discard;
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  int k = int(vK.x+0.5); vec3 alb = vC.rgb*vC.rgb;
  if (k>=18) alb = mix(alb, uDye.rgb*uDye.rgb, uDye.a);
  if (k==2||k==3||k==10||k==19) alb = alb*0.7+0.05;
  vec3 c = lite(alb,N,mix(0.3,1.0,vC.a)) + alb*uFill*1.5;
  if (k==6||k==16) c += alb*(1.0+vK.y/255.0*3.0)*uWear.z*uGlowCol;
  if (k==7) c += alb*vK.y/255.0*2.0*uWear.z;
  o = finish(c, N);
}`;
