// The surface shader for baked sets: PBR over baked irradiance, with parallax occlusion,
// wear and weathering, box-projected reflections and a few live lights.
import * as THREE from '../three.js';
import { PROBE_GLSL } from './probes.js';

export const MAXL = 8, MAXO = 6;

const COMMON = `
#define PI 3.14159265
vec3 hdr(vec3 e){ return (exp2(e*14.0)-1.0)/256.0; }
float lum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
float sat(float x){ return clamp(x,0.0,1.0); }
`;

const VERT = `
${COMMON}
in vec4 aN; in vec4 aC; in vec4 aS; in vec4 aX;
#ifdef POM
in vec4 aB; flat out vec4 vB;
#endif
#ifdef LM
in vec2 aL; out vec2 vL;
#endif
#ifdef VL
in vec4 aE; in vec4 aD; out vec4 vE; out vec3 vD;
#endif
#ifdef DYN
uniform vec4 uTint, uGlowT, uSwim; out vec3 vO; out vec3 vON;
#endif
uniform float uTime; uniform float uWind;
out vec3 vW; out vec3 vN; out vec2 vUv; out vec4 vC; out float vAO; flat out vec4 vS; flat out vec4 vX;
void main(){
  vec3 pos = position, nrm = aN.xyz;
  mat4 MM = modelMatrix;
#ifdef DYN
  vO = position; vON = aN.xyz;
  if (uSwim.x > 0.0) { // a travelling wave down the body, growing toward the tail
    float t = clamp((pos.z-uSwim.z)/uSwim.w, 0.0, 1.0); float ph = uSwim.y-t*4.5; float k = uSwim.x*(0.08+t*t);
    pos.x += sin(ph)*k; float sl = uSwim.x*(-cos(ph)*4.5*(0.08+t*t)+sin(ph)*2.0*t)/uSwim.w; nrm = normalize(vec3(nrm.x, nrm.y, nrm.z-sl*nrm.x)); }
  #ifdef USE_INSTANCING
  MM = modelMatrix*instanceMatrix;
  #endif
#endif
  vec4 w = MM*vec4(pos,1.0);
  vN = normalize(mat3(MM)*nrm); vAO = aN.w; vUv = uv;
  vC = vec4(aC.rgb*aC.rgb*4.0, aC.a*aC.a*32.0); vS = floor(aS*255.0+0.5); vX = aX;
#ifdef DYN
  if (vC.a > 0.0) vC = vec4(mix(vC.rgb, uGlowT.rgb, uGlowT.a), vC.a*uTint.a); else vC.rgb *= uTint.rgb;
  #ifdef USE_INSTANCING_COLOR
  vC.rgb *= instanceColor;
  #endif
#endif
#ifdef LM
  vL = aL;
#endif
#ifdef POM
  vB = aB;
#endif
#ifdef VL
  vE = vec4(hdr(aE.rgb), aE.a); vD = aD.xyz;
#endif
#ifdef LEAF
  float ph = dot(w.xyz, vec3(0.7,0.3,0.9));
  w.xyz += vec3(sin(uTime*1.3+ph), sin(uTime*1.7+ph*1.3)*0.4, cos(uTime*1.1+ph*0.7))*uWind*0.04*aX.z;
#endif
  vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const FRAG = `
${COMMON}
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tDat; uniform sampler2D tPar;
uniform sampler2D tLM, tLD, tLS, tNoise, tGrime;
uniform float uTime, uBake, uGlow, uWet, uEmit, uTexel;
uniform vec3 uSunD, uSunC;
uniform vec4 uFog; uniform vec4 uFog2;       // rgb, density | height falloff, base, max, sun scatter
uniform vec4 uWear;                          // wear, grime, imperfections, ground height
uniform vec4 uLP[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform vec4 uLD[${MAXL}]; uniform int uNL;
uniform vec4 uOcc[${MAXO}]; uniform int uNO;  // capsule occluders: x, y, z, radius
uniform sampler2D tSh; uniform mat4 uShM; uniform vec4 uShK;
uniform sampler2D tRefl; uniform mat4 uReflM; uniform vec4 uReflK;
uniform vec4 uMisc;                          // x: probe intensity, y: spec from baked, z: debug, w: sss
#ifdef RICH
uniform vec4 uRich;                          // x: relief under baked light, y: broken tiling, z: wet ground, w: soft shadows
#endif
${PROBE_GLSL}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vC; in float vAO; flat in vec4 vS; flat in vec4 vX;
#ifdef LM
in vec2 vL;
#endif
#ifdef POM
flat in vec4 vB;
#endif
#ifdef VL
in vec4 vE; in vec3 vD;
#endif
#ifdef DYN
// things that move: soft light from all round (the key light rides the sun path), a fill, a rim and a flash
uniform vec3 uSH[4]; uniform vec3 uKD, uKC; uniform vec4 uRimD, uFlashD, uDynK; in vec3 vO; in vec3 vON; // uDynK: wear scale, env normalise, shadow, spare
#endif
layout(location=0) out vec4 oC;

float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 nz(vec2 p){ return texture(tNoise, p); }

vec3 envBRDF(vec3 f0, float r, float nv){
  const vec4 c0 = vec4(-1.0,-0.0275,-0.572,0.022); const vec4 c1 = vec4(1.0,0.0425,1.04,-0.04);
  vec4 q = r*c0+c1; float a = min(q.x*q.x, exp2(-9.28*nv))*q.x+q.y; vec2 ab = vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
vec3 ggx(vec3 N, vec3 V, vec3 L, float r, vec3 f0){
  vec3 H = normalize(V+L); float nl = sat(dot(N,L)), nv = max(dot(N,V),1e-3), nh = sat(dot(N,H)), vh = sat(dot(V,H));
  float a = r*r, a2 = a*a, d = nh*nh*(a2-1.0)+1.0; float D = a2/(PI*d*d);
  float k = a*0.5; float vis = 0.25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k));
  vec3 F = f0+(1.0-f0)*pow(1.0-vh,5.0); return D*vis*F*nl; }

float shadowAt(vec3 p, vec3 n){
  if (uShK.x <= 0.0) return 1.0;
  vec4 c = uShM*vec4(p+n*0.03,1.0); vec3 s = c.xyz/c.w*0.5+0.5;
  if (s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z>1.0) return 1.0;
  float o = 0.0; float a = h21(gl_FragCoord.xy)*6.283; vec2 dir = vec2(cos(a),sin(a))*uShK.y;
#ifdef RICH
  if (uRich.w>0.0){ // sharp where the body meets the floor, softer further off
    float b = 0.0, n = 0.0; vec2 q = dir*4.0;
    for (int i=0;i<4;i++){ float z = texture(tSh, s.xy+q).r; if (z<s.z-0.0015){ b += z; n += 1.0; } q = vec2(-q.y,q.x); }
    if (n>0.0) dir *= clamp((s.z-b/n)*39.5*2.2, 0.7, 4.5); else dir *= 1.5;
  }
#endif
  for (int i=0;i<SHADOW_TAPS;i++){ o += step(s.z-0.0015, texture(tSh, s.xy+dir).r); dir = mat2(-0.737,0.676,-0.676,-0.737)*dir*1.08; }
  vec2 e = abs(s.xy-0.5)*2.0; return mix(o/float(SHADOW_TAPS), 1.0, smoothstep(0.8,1.0,max(e.x,e.y)));
}
// Soft occlusion from the bodies standing nearby.
float bodies(vec3 p, vec3 n){
  float o = 1.0;
  for (int i=0;i<MAXO;i++){ if (i>=uNO) break; vec4 c = uOcc[i];
    vec3 a = c.xyz+vec3(0.0,0.25,0.0), b = c.xyz+vec3(0.0,1.5,0.0);
    vec3 q = vec3(c.x, clamp(p.y+n.y*0.3, a.y, b.y), c.z); vec3 d = q-p; float l = length(d);
    float k = sat(dot(n,d/max(l,1e-3))*0.8+0.2)*(c.w*c.w)/(l*l+c.w*c.w);
    vec2 f = p.xz-c.xz; float foot = exp(-dot(f,f)/(c.w*c.w*0.9))*sat(1.0-abs(p.y-c.y)*3.0)*sat(n.y);
    o *= 1.0-sat(k*0.9+foot*0.45); }
  return o;
}
vec3 fogged(vec3 c, vec3 V, float d){
  if (uFog.w <= 0.0) return c;
  float h = uFog2.x; float f;
  if (h > 0.0){ float y0 = cameraPosition.y-uFog2.y; float dy = -V.y*d; float k = abs(dy)>0.01 ? (1.0-exp(-h*dy))/(h*dy) : 1.0; f = uFog.w*exp(-h*max(y0,-20.0))*k*d; }
  else f = uFog.w*d;
  f = min(1.0-exp(-f), uFog2.z);
  vec3 fc = uFog.rgb + uSunC*uFog2.w*pow(sat(dot(-V,uSunD)),8.0)*0.05;
  return mix(c, fc, f);
}
// Light focused through moving water.
float caustic(vec2 p, float t){
  vec2 i = p; float c = 1.0;
  for (int n=0;n<3;n++){ float tt = t*(1.0-3.5/float(n+1)); i = p+vec2(cos(tt-i.x)+sin(tt+i.y), sin(tt-i.y)+cos(tt+i.x));
    c += 1.0/length(vec2(p.x/(sin(i.x+tt)/0.005), p.y/(cos(i.y+tt)/0.005))); }
  c = 1.17-pow(c/3.0,1.4); return pow(abs(c),8.0); }
int pickProbe(vec3 p){
  int best = 0; float bd = 1e9;
  for (int i=0;i<4;i++){ if (float(i)>=uProbeA.w) break; vec3 d = uProbeP[i].xyz-p; float l = dot(d,d);
    if (uProbeP[i].w>0.5 && all(greaterThan(p,uProbeLo[i]-0.3)) && all(lessThan(p,uProbeHi[i]+0.3))) l *= 0.01;
    if (l<bd){ bd=l; best=i; } }
  return best;
}
mat3 tbn(vec3 N, vec3 p, vec2 uv){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 a = cross(dp2,N), b = cross(N,dp1); vec3 T = a*d1.x+b*d2.x, B = a*d1.y+b*d2.y;
  float m = max(dot(T,T),dot(B,B)); float s = m>0.0 ? inversesqrt(m) : 0.0; return mat3(T*s,B*s,N); }

#ifdef POM
// Parallax occlusion mapping. Where the ray leaves the face through an open (convex) side
// before it meets the relief, the fragment is cut away, which carves the silhouette.
float H(vec2 uv, float l, vec2 gx, vec2 gy){ return textureGrad(tAlb, vec3(uv,l), gx, gy).a; }
vec3 parallax(vec2 uv, float l, vec3 vt, float depth, vec2 gx, vec2 gy, float fade){
  int steps = int(mix(float(POM), float(POM/3), sat(vt.z)));
  vec2 full = -vt.xy/max(vt.z,0.12)*depth*fade;
  float dz = 1.0/float(steps); vec2 duv = full*dz;
  int fl = int(vX.w*255.0+0.5);
  float j = h21(gl_FragCoord.xy)*0.5;
  float z = 0.0; vec2 p = uv; float hz = 1.0-H(p,l,gx,gy); float pz = 0.0, ph = hz;
  for (int i=0;i<POM;i++){
    if (i>=steps || z>=hz) break;
    pz = z; ph = hz; z += dz*(i==0?0.5+j:1.0); p = uv+full*z; hz = 1.0-H(p,l,gx,gy);
  }
  float a = hz-z, b = ph-pz; float t = sat(a/min(a-b,-1e-5)); float zf = mix(z,pz,t); if (z==0.0) zf = 0.0;
  vec2 q = uv+full*zf;
  if ((fl&15)!=0){
    if (((fl&1)!=0 && q.x<vB.x) || ((fl&2)!=0 && q.y<vB.y) || ((fl&4)!=0 && q.x>vB.z) || ((fl&8)!=0 && q.y>vB.w)) discard;
  }
  return vec3(q, zf);
}
#if POM < 16
#define PSH 4
#define PFAR 16.0
#else
#define PSH 8
#define PFAR 28.0
#endif
float pomShadow(vec2 uv, float z, float l, vec3 lt, float depth, vec2 gx, vec2 gy){
  if (lt.z<=0.0 || z<0.02) return 1.0;
  vec2 full = lt.xy/max(lt.z,0.15)*depth; float s = 1.0;
  for (int i=1;i<=PSH;i++){ float f = float(i)/float(PSH); float t = f*z; float hz = 1.0-H(uv+full*t,l,gx,gy); s = min(s, sat(1.0-((z-t)-hz)*12.0*(1.0-f*0.8))); }
  return s;
}
#endif

#ifdef UNLIT
uniform sampler2D tRooms; uniform vec4 uRooms; uniform vec4 uFacade; // cols, rows, available, gain | wall colour, gain
// A lit room behind each pane, found by intersecting the view ray with a box.
vec3 windowShade(vec2 uv, vec3 N, vec3 V, float dist, int mode, mat3 T){
  vec2 cell = floor(uv), f = fract(uv);
  float seed = h21(cell+vX.z*97.0);
  float seed2 = h21(cell*1.7+3.1+vX.z*13.0);
  float on = step(seed2, vX.x);
  vec3 rd = vec3(dot(-V,T[0]), dot(-V,T[1]), max(dot(V,N),0.05));
  float depth = mode==7 ? 1.0 : 0.6;
  vec3 ro = vec3(f*2.0-1.0, 1.0); vec3 d = vec3(rd.x, rd.y, -rd.z/depth);
  vec3 id = 1.0/(d+vec3(equal(d,vec3(0.0)))*1e-4); vec3 k = abs(id)-ro*id; float t = min(min(k.x,k.y),k.z); vec3 hp = ro+d*t;
  vec3 tint = vC.rgb; vec3 room;
  float pick = floor(vX.y*255.0+0.5);
  float idx = pick>0.5 ? pick-1.0 : floor(fract(seed*7.13)*8.0);
  if (mode==7 && pick>0.5) idx = pick-1.0+floor(fract(seed*7.13)*8.0);
  vec2 tile = vec2(mod(idx,uRooms.x), floor(idx/uRooms.x));
  float z = (1.0-hp.z)*0.5;
  vec2 q = hp.xy/(1.0+z*(mode==7?1.2:0.8)); if (seed>0.5 && (mode==7 || pick<0.5)) q.x = -q.x;
  vec2 tuv = (tile+clamp(q*vec2(0.5,-0.5)+0.5,0.015,0.985))/uRooms.xy;
  room = textureLod(tRooms, tuv, clamp(log2(max(dist,1.0)/(mode==7?8.0:4.0)),0.0,4.0)).rgb;
  room *= mix(vec3(1.0), tint, mode==7?0.8:0.4)*(mode==7?1.6:1.8);
  float lvl = mode==7 ? 0.3+1.2*fract(seed*31.7) : pick>0.5 ? 1.0 : 0.6+0.6*fract(seed*31.7);
  float bl = fract(seed*17.3); float blind = (mode==7||pick<0.5) ? step(1.0-bl*0.8*step(0.5,fract(seed*5.1)), f.y) : 0.0;
  room = mix(room, tint*(0.22+0.08*step(0.5,fract(f.y*20.0))), blind*0.85);
  vec3 amb = uFog.rgb*1.2+uSunC*max(dot(N,uSunD),0.0)*0.25+0.004;
  float gain = on*lvl*vC.a*uEmit*uGlow*uRooms.w;
  if (mode!=7 && uRooms.z>0.5){
    // pale interiors are eased down as a whole so that they keep their detail
    float avg = lum(textureLod(tRooms, (tile+0.5)/uRooms.xy, log2(float(textureSize(tRooms,0).x)/uRooms.x)).rgb)*1.8*gain;
    if (avg>0.22) gain *= (0.22+(avg-0.22)*0.2)/avg;
  }
  vec3 c = room*gain + room*amb*0.25*(1.0-on*0.7);
#ifndef LITE
  float fr1 = 0.04+0.96*pow(1.0-sat(dot(N,V)),5.0);
  int pi = pickProbe(vW); vec3 rf = uProbeA.w>0.5 ? probeAt(pi, reflect(-V,N), 0.05)*uMisc.x : vec3(0.0);
  c = c*(1.0-fr1) + rf*max(fr1, mode==7?0.25:0.08);
#endif
  if (mode==7){
    vec2 m = abs(f-0.5); float style = fract(vX.z*7.7);
    vec2 lim = style<0.4 ? vec2(0.42,0.34) : style<0.75 ? vec2(0.47,0.3) : vec2(0.3,0.44);
    float fr = sat(step(lim.x,m.x)+step(lim.y,m.y));
    float tone = 0.6+0.8*fract(vX.z*13.1); float band = 0.85+0.15*step(0.5,fract(cell.y*0.25));
    // each face takes the sun and sky differently, and the foot of a tower sits in shade
    vec3 sky = uFog.rgb*1.2*(0.75+0.25*dot(N,normalize(vec3(0.6,0.0,0.8))))+0.004;
    vec3 wall = uFacade.rgb*tone*band*uFacade.w*(sky+uSunC*max(dot(N,uSunD),0.0)*0.3+0.01);
    wall *= 0.8+0.4*nz(vW.xy*vec2(0.02,0.004)+vW.z*0.01).r;
    wall *= mix(0.6,1.0,smoothstep(0.0,80.0,vW.y));
    float far = smoothstep(150.0,700.0,dist);
    vec3 avg = mix(tint*vX.x*0.22*vC.a*uEmit*uGlow + amb*0.25, wall, 0.45);
    c = mix(mix(c, wall, fr), avg, far*0.55);
  }
  return c;
}
#endif

void main(){
  float layer = vS.x; int mode = int(vS.w);
  vec3 V = cameraPosition-vW; float dist = length(V); V /= dist;
  vec3 N0 = normalize(vN);
#if defined(CUT) || defined(LEAF) || defined(TWOSIDE)
  #ifndef LEAF
  if (!gl_FrontFacing) N0 = -N0;
  #endif
#endif
  vec2 uv = vUv; vec2 gx = dFdx(uv), gy = dFdy(uv);

#ifdef UNLIT
  vec4 tx = textureGrad(tAlb, vec3(uv,layer), gx, gy);
  vec3 c = tx.rgb*vC.rgb*vC.a*uEmit*uGlow;
  if (mode==17){ float s = vX.x*91.0; float f = sin(uTime*13.0+s)*sin(uTime*7.3+s*1.7)*sin(uTime*2.1+s); c *= 1.0-0.75*smoothstep(0.45,0.6,f); }
  else if (mode==22){ c *= 0.55+0.45*sin(uTime*(1.0+vX.x*6.0)+vW.x*0.7+vW.z*0.3); }
  mat3 T0 = tbn(N0, vW, uv);
  if (mode==8){ // screens: scanlines, rolling bar, slight flicker
    float sl = 0.88+0.12*sin(gl_FragCoord.y*1.5); float bar = smoothstep(0.0,0.1,fract(vW.y*0.8-uTime*0.15))*0.12;
    c *= (sl+bar)*(0.97+0.03*sin(uTime*50.0+vX.x*40.0));
    #ifndef LITE
    if (uProbeA.w>0.5){ float fr = 0.04+0.96*pow(1.0-sat(dot(N0,V)),5.0); c += probeAt(pickProbe(vW), reflect(-V,N0), 0.1)*fr*uMisc.x; }
    #endif
  }
  else if (mode==4 || mode==7){ c = windowShade(uv, N0, V, dist, mode, T0); }
  else if (mode==15 && vX.x>0.0){ oC = vec4(mix(c, fogged(c,V,dist), 1.0-vX.x), 1.0); return; }
  #if defined(DYN) && !defined(ADD)
  c += uFlashD.rgb*uFlashD.a*0.5;
  #endif
  #ifdef ADD
  oC = vec4(c*tx.a*(uFog.w>0.0?exp(-uFog.w*dist):1.0), 1.0); return;
  #endif
  oC = vec4(fogged(c,V,dist),1.0); return;
#else

  vec4 par = texelFetch(tPar, ivec2(int(layer),0), 0);
  mat3 T = tbn(N0, vW, uv);
  float pz = 0.0; float relief = 0.0;
#ifdef RICH
  vec2 uv2 = vec2(0.0); float mix2 = 0.0;
  if (par.w>1.5 && uRich.y>0.0){ // each patch of a loose surface starts somewhere else in the tile
    float k = textureLod(tNoise, uv*0.11+layer*0.37, 0.0).b*9.0; float i = floor(k), f = fract(k);
    vec2 o1 = sin(vec2(3.0,7.0)*i), o2 = sin(vec2(3.0,7.0)*(i+1.0));
    uv2 = uv+o2; uv += o1; mix2 = smoothstep(0.35,0.65,f);
    if (mix2>0.5){ vec2 t = uv; uv = uv2; uv2 = t; mix2 = 1.0-mix2; }
  }
#endif
#ifdef POM
  vec3 dpx = dFdx(vW), dpy = dFdy(vW);
  if (par.y > 0.0 && dist < PFAR && (int(vX.w*255.0+0.5)&32)==0){
    // metres per uv unit, from the screen derivatives
    float mpu = (length(dpx)+length(dpy))/max(length(gx)+length(gy),1e-7);
    relief = par.y/clamp(mpu,0.05,50.0);
    float fade = 1.0-smoothstep(PFAR*0.5,PFAR,dist);
    vec3 vt = vec3(dot(V,T[0]),dot(V,T[1]),dot(V,N0));
    vec3 r = parallax(uv, layer, vt, relief, gx, gy, fade); uv = r.xy; pz = r.z; relief *= fade;
  }
#endif
  vec4 tx = textureGrad(tAlb, vec3(uv,layer), gx, gy);
#ifdef RICH
  if (mix2>0.0) tx.rgb = mix(tx.rgb, textureGrad(tAlb, vec3(uv2,layer), gx, gy).rgb, mix2);
#endif
#if defined(CUT) || defined(LEAF)
  float alpha = tx.a;
  #ifdef A2C
  alpha = sat((alpha-0.4)/max(fwidth(alpha),1e-4)+0.5); if (alpha<0.02) discard;
  #else
  if (alpha<0.42) discard; alpha = 1.0;
  #endif
#else
  float alpha = 1.0;
#endif
#ifdef DECAL
  alpha = tx.a*vX.x; if (alpha<0.01) discard;
#endif
  vec3 alb = tx.rgb*vC.rgb;
  float rough = vS.y/254.0, metal = vS.z/254.0; vec3 N = N0; float cav = 1.0;
#ifndef LITE
  vec4 dt = textureGrad(tDat, vec3(uv,layer), gx, gy);
  if (vS.y>254.5) rough = dt.b; else if (layer>0.5) rough = par.z>0.5 ? dt.b*(rough*2.0) : rough+(dt.b-par.x);
  if (vS.z>254.5) metal = dt.a;
#ifdef RICH
  if (mix2>0.0) dt = mix(dt, textureGrad(tDat, vec3(uv2,layer), gx, gy), mix2);
#endif
  vec3 tn = vec3(dt.rg*2.0-1.0, 0.0); tn.z = sqrt(max(1.0-dot(tn.xy,tn.xy),0.04));
  if (layer>0.5) N = normalize(T*tn);
  #ifdef POM
  if (relief>0.0) cav = mix(0.55,1.0,smoothstep(0.0,0.7,tx.a));
  #endif
#endif
  rough = clamp(rough,0.03,1.0);

  // baked light
  vec3 E = vec3(0.0), D = vec3(0.0); float sunV = 1.0;
#ifdef LM
  E = hdr(texture(tLM,vL).rgb);
  #ifndef LITE
  D = texture(tLD,vL).rgb*2.0-1.0;
  #endif
  #ifdef SUN
  sunV = texture(tLS,vL).r;
  #endif
#endif
#ifdef VL
  E = vE.rgb; D = vD; sunV = vE.a;
#endif
#ifdef DYN
  E = max(uSH[0]+uSH[1]*N0.x+uSH[2]*N0.y+uSH[3]*N0.z, vec3(0.0))*mix(0.2,1.0,vAO);
  D = vec3(dot(uSH[1],vec3(0.33)),dot(uSH[2],vec3(0.33)),dot(uSH[3],vec3(0.33)))/(dot(uSH[0],vec3(0.67))+1e-5);
#endif
  E *= uBake;

#ifdef LITE
  vec3 c = alb*(E/PI + uSunC*max(dot(N0,uSunD),0.0)*sunV/PI)*(mode==9?vec3(1.0):vec3(1.0));
  c += alb*vC.a*uEmit*uGlow;
  #ifdef DYN
  c = c*mix(0.5,1.0,vAO) + alb*uKC*max(dot(N0,uKD),0.0)/PI + uRimD.rgb*uRimD.a*pow(1.0-sat(dot(N0,V)),3.0)*(0.3+alb) + uFlashD.rgb*uFlashD.a;
  #endif
  #ifdef GLASS
  oC = vec4(c+alb*0.1, vX.x); return;
  #endif
  oC = vec4(fogged(c,V,dist), alpha); return;
#else

  float flatK = 0.0, refl = 0.0;
  vec3 fn = normalize(cross(dFdx(vW),dFdy(vW)));
#ifdef DYN
  vec3 an = abs(vON); vec3 WP = vO*uDynK.x;
#else
  vec3 an = abs(N0); vec3 WP = vW;
#endif
  vec2 wp = an.y>0.6 ? WP.xz : an.x>an.z ? WP.zy : WP.xy;
#ifndef NOWEAR
  if (mode<=3 || mode==20 || mode==6){
    vec4 g = texture(tGrime, wp*0.37); vec4 g2 = texture(tGrime, wp*0.083+0.31);
    float wear = uWear.x*vX.y*2.0, grime = uWear.y*(mode==20?1.5:1.0)*(par.z>0.5?0.35:1.0), imp = uWear.z;
    // large-scale breakup of tiling
    if (par.z<0.5 && layer>0.5) alb *= 0.86+0.28*g2.b;
    #ifdef RICH
    if (par.w>1.5 && uRich.y>0.0){ float m = nz(wp*0.011).r*0.6+nz(wp*0.037).g*0.4; alb *= mix(vec3(0.8,0.8,0.82), vec3(1.14,1.11,1.06), smoothstep(0.3,0.7,m)); rough = clamp(rough+(m-0.5)*0.2,0.03,1.0); }
    #endif
    // smudges and fine scratches in the gloss
    rough = clamp(rough + (g.r-0.5)*0.28*imp + (g2.g-0.5)*0.2*imp, 0.03, 1.0);
    // worn edges: bevels are where the shading normal leaves the true face normal
    float bev = sat((1.0-abs(dot(fn,N0)))*14.0);
    float edge = sat(bev*wear*(0.4+1.6*g.g)*smoothstep(0.25,0.6,g.r+g2.b*0.4));
    if (edge>0.0){
      vec3 bare = metal>0.5 ? min(alb*1.5+0.08,vec3(1.0)) : mix(alb*1.35+0.03, vec3(0.56,0.57,0.58), vX.z);
      alb = mix(alb,bare,edge); metal = mix(metal, max(metal,vX.z), edge); rough = mix(rough, 0.32, edge*0.7);
    }
    // grime gathers low on walls, in hollows and in streaks
    if (grime>0.0){
      float hgt = WP.y-uWear.w; float low = (1.0-smoothstep(0.0,0.5+g2.b*0.9,hgt))*step(an.y,0.6);
      float streak = an.y<0.6 ? texture(tGrime, vec2(wp.x*0.6, wp.y*0.05)).g : g2.r;
      float occ = sat(1.0-vAO)*1.5 + (1.0-cav);
      float k = sat((low*0.8 + smoothstep(0.55,0.9,streak)*0.35 + occ*0.6 + smoothstep(0.6,0.95,g2.g)*0.3)*grime);
      alb = mix(alb, alb*vec3(0.42,0.38,0.33), k*0.75); rough = mix(rough, max(rough,0.85), k*0.6); metal *= 1.0-k*0.6;
    }
  }
#endif
  if (mode==1){ refl = 1.0-smoothstep(0.12,0.55,rough); }
#ifdef RICH
  else if (mode==2 && uWet>0.0 && N0.y>0.5 && uRich.z>0.0){
    float p = nz(vW.xz*0.045).r*0.65+nz(vW.xz*0.19).g*0.35; float hgt = relief>0.0 ? tx.a : 0.5;
    // water stands in the hollows and creeps up the sides of stones
    float lvl = p+(uWet-0.7)*0.2;
    #ifdef POM
    if (relief>0.0) hgt = mix(hgt, H(uv,layer,gx*6.0,gy*6.0), 0.7);
    #endif
    float pud = smoothstep(0.52,0.62,lvl+(0.5-hgt)*0.22)*sat(uWet*1.5);
    float w = sat(uWet*(0.75+0.35*smoothstep(0.3,0.6,p)));
    float film = w*mix(1.0, 0.75, smoothstep(0.5,0.9,hgt));
    alb *= mix(1.0,0.5,w); alb = max(mix(vec3(lum(alb)), alb, 1.0+0.2*w), 0.0);
    rough = mix(rough,0.14,film*0.9); rough = mix(rough,0.04,pud); flatK = max(pud,film*0.6); refl = w;
    #ifdef RAIN
    if (pud>0.1 && dist<25.0){ vec2 q = vW.xz*3.0; vec2 id = floor(q); vec2 f = fract(q)-0.5; float t = fract(uTime*1.3+h21(id)); vec2 o = (vec2(h21(id+3.1),h21(id+7.7))-0.5)*0.5;
      float r = length(f-o); float ring = sin((r-t*0.4)*60.0)*sat(1.0-abs(r-t*0.4)*12.0)*(1.0-t); N = normalize(N+vec3(f.x,0.0,f.y)*ring*0.6); flatK *= 0.9; N0 = normalize(N0+vec3(f.x,0.0,f.y)*ring*0.25*pud); }
    #endif
  }
#endif
  else if (mode==2 && uWet>0.0 && N0.y>0.5){
    float p = nz(vW.xz*0.045).r*0.65+nz(vW.xz*0.19).g*0.35; float hgt = relief>0.0 ? tx.a : 0.5;
    float pud = smoothstep(0.54,0.64,p+(0.5-hgt)*0.12+(uWet-0.7)*0.2)*sat(uWet*1.5);
    float w = uWet*(0.6+0.4*smoothstep(0.3,0.6,p));
    alb *= mix(1.0,0.6,w); rough = mix(rough,0.22,w*0.85); rough = mix(rough,0.05,pud); flatK = max(pud,w*0.35); refl = w;
    #ifdef RAIN
    if (pud>0.1 && dist<25.0){ vec2 q = vW.xz*3.0; vec2 id = floor(q); vec2 f = fract(q)-0.5; float t = fract(uTime*1.3+h21(id)); vec2 o = (vec2(h21(id+3.1),h21(id+7.7))-0.5)*0.5;
      float r = length(f-o); float ring = sin((r-t*0.4)*60.0)*sat(1.0-abs(r-t*0.4)*12.0)*(1.0-t); N = normalize(N+vec3(f.x,0.0,f.y)*ring*0.6); flatK *= 0.9; N0 = normalize(N0+vec3(f.x,0.0,f.y)*ring*0.25*pud); }
    #endif
  }
#if defined(RICH) && defined(RAIN)
  else if ((mode==0 || mode==20) && uRich.z>0.0 && an.y<0.6 && par.z<0.5){ // rain runs down walls in sheets
    float run = smoothstep(0.35,0.75,texture(tGrime, vec2(wp.x*0.5, wp.y*0.06)).g*0.6+nz(wp*vec2(0.2,0.03)).r*0.5)*uWet;
    alb *= 1.0-0.3*run; rough = mix(rough, 0.25, run*0.7);
  }
#endif
  else if (mode==6){
    float w = 1.0-smoothstep(0.0,0.45,vW.y-uWear.w+(nz(vW.xz*0.05).r-0.5)*0.4);
    alb *= mix(1.0,0.55,w)*(0.88+0.24*nz(vW.xz*0.01).g); rough = mix(rough,0.2,w); refl = w*0.8; flatK = w*0.6;
  }
  else if (mode==16){ rough = 0.04; metal = 1.0; refl = 1.0; flatK = 1.0; }
  N = normalize(mix(N,N0,flatK));
  // specular antialiasing
  { vec3 dx = dFdx(N), dy = dFdy(N); float v = sat(0.5*(dot(dx,dx)+dot(dy,dy))); rough = sqrt(sat(rough*rough+min(v,0.18))); }

  float nv = max(dot(N,V),1e-3);
  vec3 f0 = mix(vec3(0.04),alb,metal), dif = alb*(1.0-metal);

  // directional baked diffuse
  float dl = length(D);
  float lam = (dot(N,D)*0.5+0.5)/max(dot(N0,D)*0.5+0.5,0.25);
  vec3 Ed = E*clamp(lam,0.4,1.8);
#ifdef RICH
  if (uRich.x>0.0 && dl>0.05){
    // the share of the light that comes from one side shades the relief like a lamp would
    vec3 L = D/dl; float k = sat((dl-0.3)*1.5)*uRich.x; float n0 = max(dot(N0,L),0.3);
    float r = clamp(max(dot(N,L)+0.1,0.0)/(n0+0.1), 0.0, 2.2);
    #ifdef POM
    if (relief>0.0 && k>0.2 && dist<14.0) r *= mix(1.0, 0.35+0.75*pomShadow(uv,pz,layer,vec3(dot(L,T[0]),dot(L,T[1]),dot(L,N0)),relief,gx,gy), (1.0-smoothstep(8.0,14.0,dist)));
    #endif
    Ed = E*mix(clamp(lam,0.4,1.8), r, sat(k));
  }
#endif
#ifdef DYN
  float ao = cav*mix(0.55,1.0,vAO);
#else
  float ao = cav*mix(1.0,vAO,0.5);
#endif
  float body = uNO>0 ? bodies(vW,N0) : 1.0;
  float sh = 1.0;
#if SHADOW_TAPS > 0
  sh = shadowAt(vW,N0);
#endif
#ifndef SUN
  float dyn = mix(1.0,sh,uShK.z);
#else
  float dyn = 1.0;
#endif
  vec3 col = dif*Ed*(1.0/PI)*ao*body*dyn;

  // reflections
  vec3 R = reflect(-V,N); R = normalize(mix(R,N,rough*rough*0.5));
  int pi = pickProbe(vW);
  vec3 Rb = boxProject(pi,R,vW);
  vec3 env = probeAt(pi, normalize(mix(Rb,R,rough*0.6)), rough);
  // keep reflections in step with the light that actually reaches this point
  vec3 irr = probeAt(pi, N0, 1.0);
  float here = lum(E)/PI;
  #ifdef SUN
  here += lum(uSunC)*sunV*max(dot(N0,uSunD),0.0)/PI;
  #endif
  float norm_ = clamp((here+0.003)/(lum(irr)+0.003), 0.1, 1.6);
  #ifdef DYN
  norm_ = mix(1.0, norm_, uDynK.y);
  #endif
  env *= mix(norm_, 1.0, (1.0-rough)*0.5)*uMisc.x;
  // rough lobes mostly see the same light the bake measured
  #ifndef SUN
  env = mix(env, E/PI, smoothstep(0.4,0.9,rough)*0.75);
  #endif
  if (uProbeA.w < 0.5) env = E/PI;
  if (refl>0.01 && uReflK.x>0.0 && abs(vW.y-uReflK.y)<0.35 && N0.y>0.7){
    vec4 rc = uReflM*vec4(vW,1.0); vec2 ruv = rc.xy/rc.w + (N.xz-N0.xz*0.0)*0.08*(1.0-flatK*0.7)*vec2(1.0,1.0);
    float lod = rough*10.0; float st = 0.002+rough*0.06;
    vec3 rr;
#ifdef RICH
    if (uRich.z>0.0){ // rough ground draws each light out into a long streak toward the eye
      vec3 dn = N-N0; vec3 fw = normalize(vec3(-V.x,0.0,-V.z)+1e-5); vec3 sd = vec3(fw.z,0.0,-fw.x);
      ruv = rc.xy/rc.w + vec2(dot(dn,sd)*0.04, dot(dn,fw)*0.07);
      float len = (0.004+rough*0.2)*(0.4+0.6*(1.0-sat(V.y))); float j = (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))-0.5)*0.6; float ws = 0.0; rr = vec3(0.0);
      float l2 = min(rough*8.0, 4.0);
      for (int i=-3;i<=4;i++){ float o = (float(i)+j)/3.5; float w = exp(-o*o*2.0); rr += min(textureLod(tRefl, ruv+vec2(0.0,o*len+len*0.2), l2+abs(o)).rgb, vec3(24.0))*w; ws += w; }
      rr /= ws;
    } else
#endif
    rr = textureLod(tRefl,ruv,lod).rgb*0.4 + textureLod(tRefl,ruv+vec2(0,st),lod).rgb*0.2 + textureLod(tRefl,ruv-vec2(0,st),lod).rgb*0.2 + textureLod(tRefl,ruv+vec2(0,st*2.2),lod+1.0).rgb*0.2;
    env = mix(env, min(rr,vec3(40.0)), sat(refl*uReflK.x));
  }
  float so = sat(mix(1.0, ao*body, 0.5+0.5*rough) + (1.0-rough)*0.0);
  vec3 spec = env*envBRDF(f0,rough,nv)*so*mix(1.0,dyn,0.5)*mix(1.0,0.6,smoothstep(0.4,1.0,rough)*(1.0-metal));

  // highlight from the dominant baked direction, for rough lobes the probes blur away
  if (dl>0.05 && uMisc.y>0.0){
    vec3 L = D/dl; float k = sat(dl*1.2);
    vec3 Ld = E*k/max(dot(N0,L),0.35);
    spec += min(ggx(N,V,L,max(rough,mix(0.6,0.3,k)),f0)*Ld, vec3(8.0))*uMisc.y*smoothstep(0.15,0.5,rough)*ao*body;
  }
#ifdef SUN
  { float nl = dot(N,uSunD); float vis = sunV*sh;
    #ifdef DYN
    vis *= mix(0.45,1.0,vAO)*smoothstep(-0.25,0.15,dot(N0,uSunD));
    #endif
    #ifdef POM
    if (relief>0.0 && vis>0.01 && nl>0.0) vis *= pomShadow(uv,pz,layer,vec3(dot(uSunD,T[0]),dot(uSunD,T[1]),dot(uSunD,N0)),relief,gx,gy);
    #endif
    vec3 sc = uSunC*vis;
    col += dif*sc*max(nl,0.0)/PI;
    spec += min(ggx(N,V,uSunD,max(rough,0.08),f0)*sc, vec3(30.0));
    if (mode==3) col += alb*sc*sat((nl+0.5)/1.5)*0.15/PI;
  }
#endif
#ifdef DYN
  { float vis = mix(0.35,1.0,vAO); col += dif*uKC*max(dot(N,uKD),0.0)/PI*vis; spec += min(ggx(N,V,uKD,max(rough,0.15),f0)*uKC, vec3(16.0))*vis; }
#endif
  // live lights: highlights only, or full light for flashes and moving lamps
  for (int i=0;i<MAXL;i++){ if (i>=uNL) break;
    vec3 Lv = uLP[i].xyz-vW; float d2 = dot(Lv,Lv); float r2 = uLP[i].w*uLP[i].w; if (d2>r2) continue;
    vec3 L = Lv*inversesqrt(d2); float w = sat(1.0-(d2/r2)*(d2/r2)); w *= w;
    if (uLD[i].w>-1.5) w *= smoothstep(uLD[i].w, mix(uLD[i].w,1.0,0.5), dot(-L,uLD[i].xyz));
    vec3 lc = uLC[i].rgb*w/(d2+0.05);
    if (uLC[i].w>0.0) col += dif*lc*max(dot(N,L),0.0)/PI*uLC[i].w;
    else lc *= sat(lum(E)/max(lum(lc)*max(dot(N0,L),0.2),1e-3));   // only where the bake says this light arrives
    spec += min(ggx(N,V,L,max(rough,0.12),f0)*lc, vec3(16.0))*body;
  }
  if (mode==3){ // cloth sheen and a little light bleeding through
    float sheen = pow(1.0-nv,4.0); col += alb*(Ed/PI)*sheen*0.8 + (Ed/PI)*sheen*0.03;
    col += dif*E/PI*0.08*vec3(1.0,0.8,0.7);
  }
#ifdef LEAF
  col = dif*E/PI*(0.7+0.3*ao)*1.15; spec *= 0.5;
  if (dl>0.05) col += alb*E/PI*0.3*pow(sat(dot(-V,D/dl)),3.0);
  #ifdef SUN
  { // wrapped diffuse plus light coming through the leaves
    float nl = dot(N0,uSunD); vec3 sc = uSunC*sunV*sh/PI;
    col += dif*sc*sat(nl*0.6+0.4)*0.9;
    col += alb*sc*(0.3*sat(-nl)+0.9*pow(sat(dot(-V,uSunD)),4.0))*vec3(1.0,1.1,0.55);
  }
  #endif
#endif
  if (vX.x>0.0 && mode==0){ // thin translucent stuff: paper, lampshades, wax, leaves of plastic plants
    col += alb*alb*(E/PI)*vX.x*uMisc.w*0.6;
    #ifdef SUN
    col += alb*uSunC*sunV*sat(0.5-dot(N0,uSunD)*0.5)*vX.x/PI*0.5;
    #endif
  }
  col += spec;
#ifdef DYN
  { float rim = pow(1.0-sat(dot(N0,V)),3.0); col += uRimD.rgb*rim*uRimD.a*(0.25+alb)*mix(0.3,1.0,vAO) + uFlashD.rgb*uFlashD.a*(0.3+rim*2.0); }
#endif
  if (mode==23){
    float k = 0.5+vX.y*6.0; vec2 cp = (an.y>0.6 ? vW.xz : vec2(vW.x+vW.z, vW.y))*k;
    float cs = caustic(mod(cp,6.2832)-250.0, uTime*0.5+23.0);
    vec3 lit = E/PI;
    #ifdef SUN
    lit += uSunC*sunV*max(dot(N0,uSunD),0.0)/PI;
    #endif
    col *= mix(1.0, 0.7+cs*1.6, vX.x);
    col += alb*vC.a*uEmit*uGlow*mix(1.0, 0.6+cs*1.8, vX.x);
  } else col += alb*vC.a*uEmit*uGlow;
#ifdef GLASS
  { float fr = 0.04+0.96*pow(1.0-nv,5.0); float op = vX.x;
    vec3 gl = env*mix(fr,1.0,0.03) + max(spec-env*envBRDF(f0,rough,nv)*so, vec3(0.0))*0.5 + alb*E/PI*op*0.25 + alb*vC.a*uEmit;
    oC = vec4(max(gl,0.0), sat(op+fr*(1.0-op))); return; }
#endif
  if (uMisc.z>0.5){ col = uMisc.z<1.5 ? E/PI : uMisc.z<2.5 ? alb : uMisc.z<3.5 ? N*0.5+0.5 : uMisc.z<4.5 ? vec3(rough) : uMisc.z<5.5 ? D*0.5+0.5 : env; }
  oC = vec4(fogged(col,V,dist), alpha);
#endif
#endif
}`;

// Water: scrolling wave normals, fresnel reflection, depth-free body colour.
const WATER = `
${COMMON}
uniform sampler2D tNoise; uniform float uTime, uBake; uniform vec3 uSunD, uSunC; uniform vec4 uFog, uFog2, uMisc;
uniform sampler2D tRefl; uniform mat4 uReflM; uniform vec4 uReflK;
${PROBE_GLSL}
in vec3 vW; in vec3 vN; in vec2 vUv; in vec4 vC; in float vAO; flat in vec4 vS; flat in vec4 vX;
#ifdef VL
in vec4 vE; in vec3 vD;
#endif
layout(location=0) out vec4 oC;
void main(){
  vec3 V = cameraPosition-vW; float dist = length(V); V/=dist;
  float amp = vS.y/254.0, foam = vS.z/254.0, sc = 0.25+vX.x*4.0;
  vec2 q = vW.xz*sc; float t = uTime;
  vec2 a = texture(tNoise,q*0.05+t*vec2(0.010,0.013)).rg-0.5, b = texture(tNoise,q*0.13-t*vec2(0.017,0.011)).gr-0.5, c = texture(tNoise,q*0.41+t*vec2(-0.02,0.03)).rg-0.5;
  vec2 o = (a+b*0.7+c*0.4*(1.0-smoothstep(10.0,60.0,dist)))*amp*2.0;
  o *= 1.0-0.7*smoothstep(50.0,400.0,dist);
  vec3 N = normalize(vec3(o.x,1.0,o.y));
  float nv = max(dot(N,V),0.0); float fr = 0.02+0.98*pow(1.0-nv,5.0);
  vec3 R = reflect(-V,N); R.y = abs(R.y);
  vec3 env = probeAt(0,R,0.08)*uMisc.x;
  if (uReflK.x>0.0 && abs(vW.y-uReflK.y)<0.5){ vec4 rc = uReflM*vec4(vW,1.0); env = min(textureLod(tRefl, rc.xy/rc.w+o*0.12, 1.0).rgb, vec3(40.0)); }
  vec3 E = vec3(0.3);
#ifdef VL
  E = vE.rgb*uBake + uSunC*max(uSunD.y,0.0)*vE.a;
#endif
  vec3 body = vC.rgb*E/PI;
  // light scattering up through crests
  body += vC.rgb*E/PI*sat(o.x*2.0+0.3)*0.8;
  vec3 col = mix(body, env, fr);
  vec3 H = normalize(V+uSunD); float glint = pow(max(dot(N,H),0.0),600.0)*8.0;
#ifdef VL
  glint *= vE.a;
#endif
  col += uSunC*glint;
  if (foam>0.0){ float w = sin(vW.x*0.9+t*1.1+texture(tNoise,vW.xz*0.02).r*8.0)*0.5+0.5;
    float f = smoothstep(0.55,0.8,texture(tNoise,vW.xz*vec2(0.21,0.08)+vec2(t*0.02,0.0)).g*0.7+w*0.45)*foam;
    col = mix(col, E/PI*0.8, f*0.8); }
  col += vC.rgb*vC.a;
  float fg = uFog.w>0.0 ? min(1.0-exp(-uFog.w*dist),uFog2.z) : 0.0;
#ifdef CLEAR
  // see-through water: the bed shows through, reflections sit on top
  float al = 1.0-vX.y;
  oC = vec4(mix((body+vC.rgb*vC.a)*al*(1.0-fr)+env*fr+uSunC*glint, uFog.rgb*mix(al,1.0,fr), fg), mix(al,1.0,fr)); return;
#endif
  col = mix(col,uFog.rgb,fg);
  oC = vec4(col,1.0);
}`;

export function worldMaterial(kind, lit, U, q) {
  const d = { SHADOW_TAPS: q.shadowTaps || 0, MAXL, MAXO };
  if (lit === 'lm') d.LM = 1; else if (lit === 'vl') d.VL = 1;
  if (q.lite) d.LITE = 1;
  if (q.sun) d.SUN = 1;
  if (q.rain) d.RAIN = 1;
  if (lit === 'dyn' || q.dyn) { d.DYN = 1; d.SUN = 1; }
  if (q.pom && (lit === 'lm' || lit === 'dyn') && kind === 'opaque') d.POM = q.pom;
  if (q.nowear) d.NOWEAR = 1;
  if (q.rich && (lit === 'lm' || lit === 'vl')) d.RICH = 1;
  const o = { glslVersion: THREE.GLSL3, uniforms: U, defines: d, vertexShader: VERT, fragmentShader: FRAG };
  if (kind === 'unlit') d.UNLIT = 1;
  if (kind === 'add') { d.UNLIT = 1; d.ADD = 1; Object.assign(o, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); }
  if (kind === 'cut' || kind === 'leaf') { d[kind === 'cut' ? 'CUT' : 'LEAF'] = 1; o.side = THREE.DoubleSide; if (q.a2c) { d.A2C = 1; o.alphaToCoverage = true; } }
  if (kind === 'glass') { d.GLASS = 1; d.TWOSIDE = 1; Object.assign(o, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); if (!q.lite) Object.assign(o, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); }
  if (kind === 'decal') { d.DECAL = 1; d.NOWEAR = 1; Object.assign(o, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); }
  if (kind === 'water') o.fragmentShader = WATER;
  if (kind === 'clear') { d.CLEAR = 1; Object.assign(o, { fragmentShader: WATER, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); }
  const m = new THREE.ShaderMaterial(o); m.name = `world-${kind}-${lit}`;
  return m;
}
