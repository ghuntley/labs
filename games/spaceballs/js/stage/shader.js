// The surface shader of baked sets, hosted in a standard material so that the renderer's shadows,
// effect lights and later additions reach it. One draw call carries every surface of a set.
// Direct and bounced light from the set's own lamps is baked; the renderer's point lights that stand for
// those lamps add only highlights, while flashes and effect lights add in full.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { PROBE_GLSL } from './probes.js';

export const MAXO = 6, MAXF = 4;

const COMMON = `
vec3 stHdr(vec3 e){ return (exp2(e*14.0)-1.0)/256.0; }
float stLum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
`;

const VHEAD = `
${COMMON}
attribute vec4 aN; attribute vec4 aC; attribute vec4 aS; attribute vec4 aX;
uniform float stTime; uniform float stWind;
varying vec3 stW; varying vec3 stN; varying vec2 stUv; varying vec4 stC; varying float stAO;
flat varying vec4 stS; flat varying vec4 stX;
#ifdef ST_POM
attribute vec4 aB; flat varying vec4 stB;
#endif
#ifdef ST_LM
attribute vec2 aL; varying vec2 stL;
#endif
#ifdef ST_VL
attribute vec4 aE; attribute vec4 aD; varying vec4 stE; varying vec3 stD;
#endif
`;
const VMAIN = `
stN = normalize(mat3(modelMatrix)*objectNormal); stAO = aN.w; stUv = uv;
stC = vec4(aC.rgb*aC.rgb*4.0, aC.a*aC.a*32.0); stS = floor(aS*255.0+0.5); stX = aX;
#ifdef ST_LM
stL = aL;
#endif
#ifdef ST_POM
stB = aB;
#endif
#ifdef ST_VL
stE = vec4(stHdr(aE.rgb), aE.a); stD = aD.xyz;
#endif
#ifdef ST_LEAF
{ vec3 w = (modelMatrix*vec4(transformed,1.0)).xyz; float ph = dot(w, vec3(0.7,0.3,0.9));
  transformed += vec3(sin(stTime*1.3+ph), sin(stTime*1.7+ph*1.3)*0.4, cos(stTime*1.1+ph*0.7))*stWind*0.04*aX.z; }
#endif
`;
const VWORLD = `stW = (modelMatrix*vec4(transformed,1.0)).xyz;`;

const FHEAD = `
${COMMON}
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tDat; uniform sampler2D tPar;
uniform sampler2D tLM, tLD, tLS, tNoise, tGrime;
uniform float stTime, stWet, stEmit, stExtra;
uniform vec3 stBake;                         // gain and tint of the baked light
uniform vec3 stSunD, stSunC;
uniform vec4 stWear;                         // wear, grime, imperfections, ground height
uniform vec4 stMisc;                         // probe gain, baked highlight gain, debug, translucency
uniform vec4 stLive;                         // x: share of the key let through, y: shadow of bodies on the bake, z: highlight of baked lamps, w: gain of effect lights
uniform vec4 stFire;                         // x: flicker depth, y: scale, z: speed, w: share of the renderer's ambient let through
uniform vec4 stOcc[${MAXO}]; uniform int stNO;
uniform vec4 stFx[${MAXF}]; uniform int stNF; // world positions of lights that are not in the bake
uniform sampler2D tMirror; uniform mat4 uMirrorM; uniform vec4 uMirror;
${PROBE_GLSL}
varying vec3 stW; varying vec3 stN; varying vec2 stUv; varying vec4 stC; varying float stAO;
flat varying vec4 stS; flat varying vec4 stX;
#ifdef ST_LM
varying vec2 stL;
#endif
#ifdef ST_POM
flat varying vec4 stB;
#endif
#ifdef ST_VL
varying vec4 stE; varying vec3 stD;
#endif
float stH21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 stNz(vec2 p){ return texture(tNoise, p); }
vec3 stGGX(vec3 N, vec3 V, vec3 L, float r, vec3 f0){
  vec3 H = normalize(V+L); float nl = saturate(dot(N,L)), nv = max(dot(N,V),1e-3), nh = saturate(dot(N,H)), vh = saturate(dot(V,H));
  float a = r*r, a2 = a*a, d = nh*nh*(a2-1.0)+1.0; float D = a2/(PI*d*d);
  float k = a*0.5; float vis = 0.25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k));
  vec3 F = f0+(1.0-f0)*pow(1.0-vh,5.0); return D*vis*F*nl; }
float stBodies(vec3 p, vec3 n){
  float o = 1.0;
  for (int i=0;i<${MAXO};i++){ if (i>=stNO) break; vec4 c = stOcc[i];
    vec3 q = vec3(c.x, clamp(p.y+n.y*0.3, c.y+0.25, c.y+1.5), c.z); vec3 d = q-p; float l = length(d);
    float k = saturate(dot(n,d/max(l,1e-3))*0.8+0.2)*(c.w*c.w)/(l*l+c.w*c.w);
    vec2 f = p.xz-c.xz; float foot = exp(-dot(f,f)/(c.w*c.w*0.9))*saturate(1.0-abs(p.y-c.y)*3.0)*saturate(n.y);
    o *= 1.0-saturate(k*0.9+foot*0.45); }
  return o;
}
int stPick(vec3 p){
  int best = 0; float bd = 1e9;
  for (int i=0;i<4;i++){ if (float(i)>=uProbeA.w) break; vec3 d = uProbeP[i].xyz-p; float l = dot(d,d);
    if (uProbeP[i].w>0.5 && all(greaterThan(p,uProbeLo[i]-0.3)) && all(lessThan(p,uProbeHi[i]+0.3))) l *= 0.01;
    if (l<bd){ bd=l; best=i; } }
  return best;
}
mat3 stTBN(vec3 N, vec3 p, vec2 uv){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 a = cross(dp2,N), b = cross(N,dp1); vec3 T = a*d1.x+b*d2.x, B = a*d1.y+b*d2.y;
  float m = max(dot(T,T),dot(B,B)); float s = m>0.0 ? inversesqrt(m) : 0.0; return mat3(T*s,B*s,N); }
float stFlicker(vec3 p){
  if (stFire.x<=0.0) return 1.0;
  float t = stTime*stFire.z; vec2 q = (p.xz+p.y*0.7)*stFire.y;
  float a = textureLod(tNoise, q+vec2(t*0.11,t*0.07), 0.0).r, b = textureLod(tNoise, q*1.7-vec2(t*0.23,-t*0.17), 0.0).g;
  return 1.0+stFire.x*((a+b)-1.0)*2.0;
}
#ifdef ST_POM
float stHt(vec2 uv, float l, vec2 gx, vec2 gy){ return textureGrad(tAlb, vec3(uv,l), gx, gy).a; }
// Parallax occlusion mapping; a ray that leaves through an open convex side cuts the silhouette.
vec3 stParallax(vec2 uv, float l, vec3 vt, float depth, vec2 gx, vec2 gy, float fade){
  int steps = int(mix(float(ST_POM), float(ST_POM/3), saturate(vt.z)));
  vec2 full = -vt.xy/max(vt.z,0.12)*depth*fade;
  float dz = 1.0/float(steps);
  int fl = int(stX.w*255.0+0.5);
  float j = stH21(gl_FragCoord.xy)*0.5;
  float z = 0.0; vec2 p = uv; float hz = 1.0-stHt(p,l,gx,gy); float pz = 0.0, ph = hz;
  for (int i=0;i<ST_POM;i++){
    if (i>=steps || z>=hz) break;
    pz = z; ph = hz; z += dz*(i==0?0.5+j:1.0); p = uv+full*z; hz = 1.0-stHt(p,l,gx,gy);
  }
  float a = hz-z, b = ph-pz; float t = saturate(a/min(a-b,-1e-5)); float zf = mix(z,pz,t); if (z==0.0) zf = 0.0;
  vec2 q = uv+full*zf;
  #if ST_POM >= 10
  if ((fl&15)!=0){
    if (((fl&1)!=0 && q.x<stB.x) || ((fl&2)!=0 && q.y<stB.y) || ((fl&4)!=0 && q.x>stB.z) || ((fl&8)!=0 && q.y>stB.w)) discard;
  }
  #endif
  return vec3(q, zf);
}
#if ST_POM < 16
#define ST_PSH 3
#define ST_PFAR 14.0
#else
#define ST_PSH 6
#define ST_PFAR 26.0
#endif
float stPomShadow(vec2 uv, float z, float l, vec3 lt, float depth, vec2 gx, vec2 gy){
  if (lt.z<=0.0 || z<0.03) return 1.0;
  vec2 full = lt.xy/max(lt.z,0.15)*depth; float s = 1.0;
  for (int i=1;i<=ST_PSH;i++){ float f = float(i)/float(ST_PSH); float t = f*z; float hz = 1.0-stHt(uv+full*t,l,gx,gy); s = min(s, saturate(1.0-((z-t)-hz)*10.0*(1.0-f*0.8))); }
  return s;
}
#endif
`;

const FMAP = `
float sLayer = stS.x; int sMode = int(stS.w);
vec3 sV = cameraPosition-stW; float sDist = length(sV); sV /= sDist;
vec3 sN0 = normalize(stN);
#if defined(ST_CUT) || defined(ST_GLASS)
if (!gl_FrontFacing) sN0 = -sN0;
#endif
vec2 sUv = stUv; vec2 sGx = dFdx(sUv), sGy = dFdy(sUv);
vec4 sPar = texelFetch(tPar, ivec2(int(sLayer),0), 0);
mat3 sT; float sPz = 0.0, sRelief = 0.0; vec4 sTx; vec3 sAlb;
float sRough = stS.y/254.0, sMetal = stS.z/254.0; vec3 sN = sN0; float sCav = 1.0;
#ifdef ST_TRI
if (sMode==24){
  // projected from three sides in world space
  float k = stUv.x; vec3 tp = stW*k; vec3 gx = dFdx(tp), gy = dFdy(tp);
  vec3 w = abs(sN0); w = max(w-0.25, 0.0); w *= w; w *= w; w /= max(w.x+w.y+w.z, 1e-5);
  vec3 sg = vec3(sN0.x<0.0?-1.0:1.0, sN0.y<0.0?-1.0:1.0, sN0.z<0.0?-1.0:1.0);
  // tangent frames of the three projections
  vec3 Tx = vec3(0,0,-sg.x), Bx = vec3(0,1,0), Ty = vec3(1,0,0), By = vec3(0,0,-sg.y), Tz = vec3(sg.z,0,0), Bz = vec3(0,1,0);
  vec2 ux = vec2(dot(tp,Tx), tp.y), uy = vec2(tp.x, dot(tp,By)), uz = vec2(dot(tp,Tz), tp.y);
  vec2 gxx = vec2(dot(gx,Tx), gx.y), gyx = vec2(dot(gy,Tx), gy.y), gxy = vec2(gx.x, dot(gx,By)), gyy = vec2(gy.x, dot(gy,By)), gxz = vec2(dot(gx,Tz), gx.y), gyz = vec2(dot(gy,Tz), gy.y);
  int dom = w.x>w.y ? (w.x>w.z?0:2) : (w.y>w.z?1:2);
  sT = dom==0 ? mat3(Tx,Bx,vec3(sg.x,0,0)) : dom==1 ? mat3(Ty,By,vec3(0,sg.y,0)) : mat3(Tz,Bz,vec3(0,0,sg.z));
  sUv = dom==0?ux:dom==1?uy:uz;
  #ifdef ST_LITE
  sTx = textureGrad(tAlb, vec3(sUv,sLayer), dom==0?gxx:dom==1?gxy:gxz, dom==0?gyx:dom==1?gyy:gyz);
  #else
  #ifdef ST_POM
  if (sPar.y > 0.0 && sDist < ST_PFAR){
    sRelief = sPar.y*k; float fade = (1.0-smoothstep(ST_PFAR*0.5,ST_PFAR,sDist))*smoothstep(0.5,0.9,max(w.x,max(w.y,w.z)));
    if (fade>0.02){
      vec3 vt = vec3(dot(sV,sT[0]),dot(sV,sT[1]),dot(sV,sT[2]));
      vec3 r = stParallax(sUv, sLayer, vt, sRelief, dom==0?gxx:dom==1?gxy:gxz, dom==0?gyx:dom==1?gyy:gyz, fade);
      sUv = r.xy; sPz = r.z; if (dom==0) ux=sUv; else if (dom==1) uy=sUv; else uz=sUv;
    }
    sRelief *= fade;
  }
  #endif
  sTx = vec4(0.0); vec4 dt = vec4(0.0); vec3 nn = vec3(0.0);
  #define ST_PROJ(W, U, GX, GY, TT, BB) if (W>0.01){ vec4 c_ = textureGrad(tAlb, vec3(U,sLayer), GX, GY); vec4 d_ = textureGrad(tDat, vec3(U,sLayer), GX, GY); sTx += c_*W; dt += d_*W; vec2 q_ = d_.rg*2.0-1.0; nn += (TT*q_.x + BB*q_.y)*W; }
  ST_PROJ(w.x, ux, gxx, gyx, Tx, Bx) ST_PROJ(w.y, uy, gxy, gyy, Ty, By) ST_PROJ(w.z, uz, gxz, gyz, Tz, Bz)
  #undef ST_PROJ
  if (stS.y>254.5) sRough = dt.b; else sRough += dt.b-sPar.x;
  if (stS.z>254.5) sMetal = dt.a;
  sN = normalize(sN0 + nn*1.1);
  if (sPar.y>0.0) sCav = mix(0.7,1.0,smoothstep(0.0,0.6,sTx.a));
  #endif
  sAlb = sTx.rgb*stC.rgb;
} else
#endif
{
sT = stTBN(sN0, stW, sUv);
#ifdef ST_POM
vec3 sDpx = dFdx(stW), sDpy = dFdy(stW);
if (sPar.y > 0.0 && sDist < ST_PFAR && (int(stX.w*255.0+0.5)&32)==0){
  float mpu = (length(sDpx)+length(sDpy))/max(length(sGx)+length(sGy),1e-7);
  sRelief = sPar.y/clamp(mpu,0.05,50.0);
  float fade = 1.0-smoothstep(ST_PFAR*0.5,ST_PFAR,sDist);
  vec3 vt = vec3(dot(sV,sT[0]),dot(sV,sT[1]),dot(sV,sN0));
  vec3 r = stParallax(sUv, sLayer, vt, sRelief, sGx, sGy, fade); sUv = r.xy; sPz = r.z; sRelief *= fade;
}
#endif
sTx = textureGrad(tAlb, vec3(sUv,sLayer), sGx, sGy);
#if defined(ST_CUT) || defined(ST_LEAF)
diffuseColor.a = sTx.a;
#endif
#ifdef ST_FUR
{ // one layer of a pelt: only strands taller than this layer survive
  float h = stX.z; float fp = length(sGx)+length(sGy);
  float soft = clamp(0.16+fp*30.0, 0.16, 0.5);
  diffuseColor.a = h < 0.01 ? 1.0 : saturate((sTx.a-h)/soft+0.5);
  if (diffuseColor.a<0.02) discard; }
#endif
#ifdef ST_DECAL
diffuseColor.a = sTx.a*stX.x; if (diffuseColor.a<0.01) discard;
#endif
sAlb = sTx.rgb*stC.rgb;
#ifdef ST_FUR
sAlb *= mix(0.6, 1.05, stX.z);
#endif
#ifndef ST_LITE
vec4 sDt = textureGrad(tDat, vec3(sUv,sLayer), sGx, sGy);
if (stS.y>254.5) sRough = sDt.b; else if (sLayer>0.5) sRough = sPar.z>0.5 ? sDt.b*(sRough*2.0) : sRough+(sDt.b-sPar.x);
if (stS.z>254.5) sMetal = sDt.a;
vec3 sTn = vec3(sDt.rg*2.0-1.0, 0.0); sTn.z = sqrt(max(1.0-dot(sTn.xy,sTn.xy),0.04));
if (sLayer>0.5) sN = normalize(sT*sTn);
#ifdef ST_POM
if (sRelief>0.0) sCav = mix(0.55,1.0,smoothstep(0.0,0.7,sTx.a));
#endif
#else
if (stS.y>254.5) sRough = sPar.x; if (stS.z>254.5) sMetal = 0.5;
#endif
}
sRough = clamp(sRough,0.03,1.0);

vec3 sE = vec3(0.0), sD = vec3(0.0); float sSunV = 1.0;
#ifdef ST_LM
sE = stHdr(texture(tLM,stL).rgb);
#ifndef ST_LITE
sD = texture(tLD,stL).rgb*2.0-1.0;
#endif
#ifdef ST_SUN
sSunV = texture(tLS,stL).r;
#endif
#endif
#ifdef ST_VL
sE = stE.rgb; sD = stD; sSunV = stE.a;
#endif
sE *= stBake*stFlicker(stW);

float sFlat = 0.0, sRefl = 0.0;
#ifndef ST_LITE
vec3 sFn = normalize(cross(dFdx(stW),dFdy(stW)));
#ifndef ST_NOWEAR
if (sMode<=3 || sMode==20 || sMode==6 || sMode==24){
  vec3 an = abs(sN0); vec2 wp = an.y>0.6 ? stW.xz : an.x>an.z ? stW.zy : stW.xy;
  vec4 g = texture(tGrime, wp*0.37); vec4 g2 = texture(tGrime, wp*0.083+0.31);
  float wear = stWear.x*stX.y*2.0, grime = stWear.y*(sMode==20?1.5:1.0)*(sPar.z>0.5?0.35:1.0), imp = stWear.z;
  if (sPar.z<0.5 && sLayer>0.5) sAlb *= 0.86+0.28*g2.b;
  sRough = clamp(sRough + (g.r-0.5)*0.28*imp + (g2.g-0.5)*0.2*imp, 0.03, 1.0);
  // worn edges, where the shading normal leaves the true face
  float bev = saturate((1.0-abs(dot(sFn,sN0)))*14.0);
  float edge = saturate(bev*wear*(0.4+1.6*g.g)*smoothstep(0.25,0.6,g.r+g2.b*0.4));
  if (edge>0.0){
    vec3 bare = sMetal>0.5 ? min(sAlb*1.5+0.08,vec3(1.0)) : mix(sAlb*1.35+0.03, vec3(0.56,0.57,0.58), stX.z);
    sAlb = mix(sAlb,bare,edge); sMetal = mix(sMetal, max(sMetal,stX.z), edge); sRough = mix(sRough, 0.32, edge*0.7);
  }
  if (grime>0.0){
    float hgt = stW.y-stWear.w; float low = (1.0-smoothstep(0.0,0.5+g2.b*0.9,hgt))*step(an.y,0.6);
    float streak = an.y<0.6 ? texture(tGrime, vec2(wp.x*0.6, wp.y*0.05)).g : g2.r;
    float occ = saturate(1.0-stAO)*1.5 + (1.0-sCav);
    float k = saturate((low*0.8 + smoothstep(0.55,0.9,streak)*0.35 + occ*0.6 + smoothstep(0.6,0.95,g2.g)*0.3)*grime);
    sAlb = mix(sAlb, sAlb*vec3(0.42,0.38,0.33), k*0.75); sRough = mix(sRough, max(sRough,0.85), k*0.6); sMetal *= 1.0-k*0.6;
  }
}
#endif
if (sMode==1){ sRefl = 1.0-smoothstep(0.12,0.55,sRough); }
else if (sMode==2 && stWet>0.0 && sN0.y>0.5){
  float p = stNz(stW.xz*0.045).r*0.65+stNz(stW.xz*0.19).g*0.35; float hgt = sRelief>0.0 ? sTx.a : 0.5;
  float pud = smoothstep(0.54,0.64,p+(0.5-hgt)*0.12+(stWet-0.7)*0.2)*saturate(stWet*1.5);
  float w = stWet*(0.6+0.4*smoothstep(0.3,0.6,p));
  sAlb *= mix(1.0,0.6,w); sRough = mix(sRough,0.22,w*0.85); sRough = mix(sRough,0.05,pud); sFlat = max(pud,w*0.35); sRefl = w;
}
else if (sMode==6){
  float w = 1.0-smoothstep(0.0,0.45,stW.y-stWear.w+(stNz(stW.xz*0.05).r-0.5)*0.4);
  sAlb *= mix(1.0,0.55,w)*(0.88+0.24*stNz(stW.xz*0.01).g); sRough = mix(sRough,0.2,w); sRefl = w*0.8; sFlat = w*0.6;
}
else if (sMode==16){ sRough = 0.04; sMetal = 1.0; sRefl = 1.0; sFlat = 1.0; }
sN = normalize(mix(sN,sN0,sFlat));
{ vec3 dx = dFdx(sN), dy = dFdy(sN); float v = saturate(0.5*(dot(dx,dx)+dot(dy,dy))); sRough = sqrt(saturate(sRough*sRough+min(v,0.18))); }
#else
sMetal *= 0.4;
#endif
diffuseColor.rgb = sAlb;
`;

const FNORMAL = `normal = normalize((viewMatrix*vec4(sN,0.0)).xyz); nonPerturbedNormal = normalize((viewMatrix*vec4(sN0,0.0)).xyz);`;
const FEMIT = `vec3 sEm = sAlb*stC.a*stEmit;
if (sMode==25){ float w = saturate(stUv.y); float k = w*w; k *= k; sEm *= mix(vec3(1.0,0.42,0.14), vec3(1.0,0.68,0.36), k)*(k*1.3+0.05*w); }
totalEmissiveRadiance = sEm;`;

// Live lights of the renderer. What this surface accepts is gathered apart from `reflectedLight`,
// so that light the renderer adds for the rest of the scene never lands on top of the bake.
const FDIRECT = `
float stSpecOnly = 0.0; float stSh = 1.0; float stVis = 1.0; float stLampK = 0.0;
bool stIn = false;
ReflectedLight stRL = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
void RE_Direct_Stage(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  IncidentLight L = directLight;
  if (!stIn) {
    // a lamp the renderer adds outside the standard loop: let through only as far as the set allows
    if (stExtra <= 0.0) return;
    L.color *= stExtra; RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, stRL); return;
  }
  if (stSpecOnly > 0.0) {
    // a lamp already in the bake: only its highlight, and only where the bake says it arrives
    float k = saturate(stLum(stE0)/max(stLum(L.color)*max(dot(geometryNormal,L.direction),0.2),1e-3))*stLampK;
    if (k < 0.01) return;
    vec3 keep = stRL.directDiffuse; L.color *= k;
    RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, stRL);
    stRL.directDiffuse = keep; return;
  }
  L.color *= stVis;
  RE_Direct_Physical(L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, stRL);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Stage
`;
const FPRE = `
float sDl = length(sD);
float sLam = (dot(sN,sD)*0.5+0.5)/max(dot(sN0,sD)*0.5+0.5,0.25);
vec3 sEd = sE*clamp(sLam,0.4,1.8);
float sPomLit = 1.0;
#if defined(ST_POM) && ST_POM >= 10
if (sRelief>0.0){
  #ifdef ST_SUN
  vec3 pl = stSunD; if (sSunV>0.01) sPomLit = stPomShadow(sUv,sPz,sLayer,vec3(dot(pl,sT[0]),dot(pl,sT[1]),dot(pl,sN0)),sRelief,sGx,sGy);
  #else
  if (sDl>0.15){ vec3 pl = sD/sDl; sEd *= mix(1.0, stPomShadow(sUv,sPz,sLayer,vec3(dot(pl,sT[0]),dot(pl,sT[1]),dot(pl,sN0)),sRelief,sGx,sGy), saturate(sDl)*0.7); }
  #endif
}
#endif
stE0 = sE; stLampK = stLive.z; stIn = true;
`;
const FPOINT = `getPointLightInfo( pointLight, geometryPosition, directLight );
{ stSpecOnly = 1.0; stVis = 1.0;
  if (stNF > 0 && directLight.visible) { vec3 lw = (vec4(pointLight.position,0.0)*viewMatrix).xyz + cameraPosition;
    for (int f=0;f<${MAXF};f++){ if (f>=stNF) break; vec3 dd = lw-stFx[f].xyz; if (dot(dd,dd)<0.01){ stSpecOnly = 0.0; stVis = stLive.w; } } } }`;
const FSPOT = `getSpotLightInfo( spotLight, geometryPosition, directLight ); stSpecOnly = 0.0; stVis = stLive.x;`;
const FSUN = `getSunLightInfo( sunLight, directLight ); stSpecOnly = 0.0; stVis = stLive.x*sSunV*sPomLit;`;
const FDIR = `getDirectionalLightInfo( directionalLight, directLight ); stSpecOnly = 0.0; stVis = stLive.x*sSunV*sPomLit;`;
const FSHADOW = `directionalLightShadow = directionalLightShadows[ i ];
stSh = receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
directLight.color *= stSh;`;

const FMAPS = `
#include <lights_fragment_maps>
float sAo = sCav*mix(1.0,stAO,0.5);
float sBody = stNO>0 ? stBodies(stW,sN0) : 1.0;
#ifdef ST_SUN
float sDyn = 1.0;
#else
float sDyn = mix(1.0, stSh, stLive.y*smoothstep(-0.1,0.3,dot(nonPerturbedNormal, stKeyV)));
#endif
float sNv = max(dot(sN,sV),1e-3);
vec3 sEnv = sE/PI;
#ifndef ST_LITE
if (uProbeA.w > 0.5) {
  vec3 R = reflect(-sV,sN); R = normalize(mix(R,sN,sRough*sRough*0.5));
  int pi = stPick(stW);
  vec3 Rb = boxProject(pi,R,stW);
  sEnv = probeAt(pi, normalize(mix(Rb,R,sRough*0.6)), sRough)*stBake;
  vec3 irr = probeAt(pi, sN0, 1.0)*stBake;
  float here = stLum(sE)/PI;
  #ifdef ST_SUN
  here += stLum(stSunC)*sSunV*max(dot(sN0,stSunD),0.0)/PI;
  #endif
  float nk = clamp((here+0.003)/(stLum(irr)+0.003), 0.1, 1.6);
  sEnv *= mix(nk, 1.0, (1.0-sRough)*0.5)*stMisc.x;
  #ifndef ST_SUN
  sEnv = mix(sEnv, sE/PI, smoothstep(0.4,0.9,sRough)*0.75);
  #endif
}
if (sRefl>0.01 && uMirror.x>0.0 && abs(stW.y-uMirror.y)<0.12 && sN0.y>0.7){
  vec4 rc = uMirrorM*vec4(stW,1.0); vec2 ruv = rc.xy/rc.w + (normal-nonPerturbedNormal).xy*0.08*(1.0-sFlat*0.7);
  float lod = uMirror.z + sRough*9.0; float st = 0.002+sRough*0.05;
  vec3 rr = textureLod(tMirror,ruv,lod).rgb*0.5 + textureLod(tMirror,ruv+vec2(0,st),lod).rgb*0.25 + textureLod(tMirror,ruv-vec2(0,st),lod).rgb*0.25;
  sEnv = mix(sEnv, min(rr,vec3(12.0)), saturate(sRefl*uMirror.x));
}
#endif
irradiance = irradiance*stFire.w + sEd*sAo*sBody*sDyn;
radiance = radiance*stFire.w + sEnv*saturate(mix(1.0, sAo*sBody, 0.5+0.5*sRough))*mix(1.0,sDyn,0.5)*mix(1.0,0.6,smoothstep(0.4,1.0,sRough)*(1.0-sMetal));
RE_IndirectDiffuse_Physical(irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, stRL);
RE_IndirectSpecular_Physical(radiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, stRL);
`;

const FLIGHT = `
{
vec3 dif = material.diffuseContribution; vec3 f0 = material.specularColorBlended;
#ifndef ST_LITE
if (sDl>0.05 && stMisc.y>0.0){
  vec3 L = sD/sDl; float k = saturate(sDl*1.2);
  vec3 Ld = sE*k/max(dot(sN0,L),0.35);
  stRL.indirectSpecular += min(stGGX(sN,sV,L,max(sRough,mix(0.6,0.3,k)),f0)*Ld, vec3(8.0))*stMisc.y*smoothstep(0.15,0.5,sRough)*sAo*sBody*sDyn;
}
if (sMode==26){ float rim = pow(1.0-sNv,3.0); stRL.indirectSpecular *= 0.15; stRL.directSpecular *= 0.2;
  stRL.indirectDiffuse = dif*mix(sE,sEd,0.5)/PI*mix(1.0,sAo,0.6)*sBody*sDyn*0.95 + sAlb*(sE/PI)*rim*0.35;
  if (sDl>0.05) stRL.indirectDiffuse += sAlb*(sE/PI)*0.25*pow(saturate(dot(-sV,sD/sDl)),3.0); }
if (sMode==3){ float sheen = pow(1.0-sNv,4.0); stRL.indirectDiffuse += sAlb*(sEd/PI)*sheen*0.8 + (sEd/PI)*sheen*0.03 + dif*sE/PI*0.08*vec3(1.0,0.8,0.7); }
#ifdef ST_LEAF
stRL.indirectDiffuse = dif*sE/PI*(0.7+0.3*sAo)*1.15; stRL.indirectSpecular *= 0.5;
if (sDl>0.05) stRL.indirectDiffuse += sAlb*sE/PI*0.3*pow(saturate(dot(-sV,sD/sDl)),3.0);
#ifdef ST_SUN
{ float nl = dot(sN0,stSunD); vec3 sc = stSunC*sSunV*stSh/PI;
  stRL.indirectDiffuse += dif*sc*max(saturate(nl*0.6+0.4)*0.9-max(nl,0.0),0.0) + sAlb*sc*(0.3*saturate(-nl)+0.9*pow(saturate(dot(-sV,stSunD)),4.0))*vec3(1.0,1.1,0.55); }
#endif
#endif
if (stX.x>0.0 && sMode==0){ // thin translucent stuff
  stRL.indirectDiffuse += sAlb*sAlb*(sE/PI)*stX.x*stMisc.w*0.6;
  #ifdef ST_SUN
  stRL.indirectDiffuse += sAlb*stSunC*sSunV*saturate(0.5-dot(sN0,stSunD)*0.5)*stX.x/PI*0.5;
  #endif
}
#endif
stRL.directSpecular = min(stRL.directSpecular, vec3(24.0));
stRL.indirectDiffuse += dif*stWash*(0.6+0.4*normal.y);
}
reflectedLight = stRL;
`;
const FOUT = `
outgoingLight = stRL.directDiffuse + stRL.indirectDiffuse + stRL.directSpecular + stRL.indirectSpecular + sEm;
#ifdef ST_GLASS
{ float fr = 0.04+0.96*pow(1.0-sNv,5.0); float op = stX.x;
  outgoingLight = max(sEnv*mix(fr,1.0,0.03) + stRL.directSpecular*0.5 + sAlb*sE/PI*op*0.25 + sAlb*stC.a*stEmit, vec3(0.0));
  diffuseColor.a = saturate(op+fr*(1.0-op)); }
#endif
if (stMisc.z>0.5) outgoingLight = stMisc.z<1.5 ? sE/PI : stMisc.z<2.5 ? sAlb : stMisc.z<3.5 ? sN*0.5+0.5 : stMisc.z<4.5 ? vec3(sRough) : stMisc.z<5.5 ? sD*0.5+0.5 : sEnv;
`;

// Glowing surfaces need no lighting.
const UNLIT_V = `
${COMMON}
attribute vec4 aC; attribute vec4 aS; attribute vec4 aX;
uniform vec4 stChan[8];
varying vec3 stW; varying vec3 stN; varying vec2 stUv; varying vec4 stC; flat varying vec4 stS; flat varying vec4 stX;
void main(){
  vec4 w = modelMatrix*vec4(position,1.0); stW = w.xyz; stN = normalize(mat3(modelMatrix)*normal); stUv = uv;
  vec4 ch = stChan[int(aX.y*255.0+0.5)&7];
  stC = vec4(aC.rgb*aC.rgb*4.0*ch.rgb, aC.a*aC.a*32.0*ch.a); stS = floor(aS*255.0+0.5); stX = aX;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const UNLIT_F = `
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform float stTime, stEmit, stFlash; uniform vec4 stMisc; uniform vec3 stBake;
${PROBE_GLSL}
varying vec3 stW; varying vec3 stN; varying vec2 stUv; varying vec4 stC; flat varying vec4 stS; flat varying vec4 stX;
void main(){
  int mode = int(stS.w); vec4 tx = texture(tAlb, vec3(stUv, stS.x));
  vec3 c = tx.rgb*stC.rgb*stC.a*stEmit;
  if (mode==17){ float s = stX.x*91.0; float f = sin(stTime*13.0+s)*sin(stTime*7.3+s*1.7)*sin(stTime*2.1+s); c *= 1.0-0.75*smoothstep(0.45,0.6,f)*stFlash; }
  else if (mode==22){ c *= 1.0-stFlash*(0.45-0.45*sin(stTime*(1.0+stX.x*6.0)+stW.x*0.7+stW.z*0.3)); }
  else if (mode==8){
    float sl = 0.88+0.12*sin(gl_FragCoord.y*1.5); float bar = smoothstep(0.0,0.1,fract(stW.y*0.8-stTime*0.15))*0.12;
    c *= (sl+bar)*(0.97+0.03*sin(stTime*50.0+stX.x*40.0));
    if (uProbeA.w>0.5){ vec3 N = normalize(stN), V = normalize(cameraPosition-stW); float fr = 0.04+0.96*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0); c += probeAt(0, reflect(-V,N), 0.1)*fr*stMisc.x*stBake; }
  }
  #ifdef ST_ADD
  gl_FragColor = vec4(c*tx.a, 1.0);
  #else
  gl_FragColor = vec4(c + tx.rgb*stC.rgb*0.004, 1.0);
  #endif
}`;

function lightsBegin() {
  let s = THREE.ShaderChunk.lights_fragment_begin;
    s = s.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', FPOINT)
    .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', FSPOT)
    .replace('getSunLightInfo( sunLight, directLight );', FSUN)
    .replace('getDirectionalLightInfo( directionalLight, directLight );', FDIR)
    .replace(/directionalLightShadow = directionalLightShadows\[ i \];\s*directLight\.color \*=[^;]*;/, FSHADOW);
  return s.replace('#if defined( RE_IndirectDiffuse )\n\tvec3 irradiance', m => 'stIn = false;\n' + m);
}

// kind: opaque | cut | leaf | decal | glass | unlit | add. lit: lm | vl | nl.
export function stageMaterial(kind, lit, U, q) {
  if (kind === 'unlit' || kind === 'add') {
    const o = { uniforms: U, vertexShader: UNLIT_V, fragmentShader: UNLIT_F, defines: {} };
    if (kind === 'add') { o.defines.ST_ADD = 1; Object.assign(o, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); }
    const m = new THREE.ShaderMaterial(o); m.name = `stage-${kind}`; Object.assign(m.userData, { baked: true, bake: { albedo: [0, 0, 0], emit: [0, 0, 0] } }); return m;
  }
  const d = [];
  if (lit === 'lm') d.push('ST_LM'); else if (lit === 'vl') d.push('ST_VL');
  if (q.lite) d.push('ST_LITE');
  if (q.tri && kind === 'opaque') d.push('ST_TRI');
  if (q.sun) d.push('ST_SUN');
  if (q.nowear || kind === 'decal' || kind === 'glass' || kind === 'fur') d.push('ST_NOWEAR');
  const pom = q.pom && lit === 'lm' && kind === 'opaque' ? q.pom : 0;
  if (pom) d.push(`ST_POM ${pom}`);
  const o = { roughness: 1, metalness: 0 };
  if (kind === 'fur') { d.push('ST_FUR'); Object.assign(o, { side: THREE.DoubleSide, alphaTest: 0.5 }); }
  if (kind === 'cut' || kind === 'leaf') { d.push(kind === 'cut' ? 'ST_CUT' : 'ST_LEAF'); Object.assign(o, { side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: !!q.a2c }); }
  if (kind === 'glass') { d.push('ST_GLASS'); Object.assign(o, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); }
  if (kind === 'decal') { d.push('ST_DECAL'); Object.assign(o, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); }
  const m = new THREE.MeshStandardMaterial(o); m.name = `stage-${kind}-${lit}`;
  Object.assign(m.userData, { baked: true, relief: pom > 0, sbOwnFill: true, bake: { albedo: q.albedo || [0.2, 0.2, 0.2] } });
  if (kind === 'fur') m.userData.dither = 0.9;
  const defs = d.map(x => `#define ${x}`).join('\n') + '\n';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + defs + VHEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMAIN)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + VWORLD);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + defs + FHEAD + 'uniform vec3 stWash; uniform vec3 stKeyV;\nvec3 stE0 = vec3(0.0);\n')
      .replace('#include <map_fragment>', FMAP)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', FNORMAL)
      .replace('#include <emissivemap_fragment>', FEMIT)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FDIRECT)
      .replace('#include <lights_fragment_begin>', FPRE + lightsBegin())
      .replace('#include <lights_fragment_maps>', FMAPS)
      .replace('#include <aomap_fragment>', FLIGHT)
      .replace('#include <opaque_fragment>', FOUT + '#include <opaque_fragment>');
  };
  const key = 'stage2|' + d.join(',');
  m.customProgramCacheKey = () => key;
  return adopt(m, 'stage');
}
