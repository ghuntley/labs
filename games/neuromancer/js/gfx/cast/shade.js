// Shading for people: skin with subsurface scattering and two specular lobes, anisotropic hair,
// wet eyes, cloth sheen, leather and metal, lit by the baked light around each figure.
import * as THREE from '../three.js';
import { U, LITE, NOISE } from '../materials.js';
import { PROBE_GLSL, LEVELS } from '../world/probes.js';
import { CASTCFG } from './body.js';

export const MAXM = 12;
const v3s = n => Array.from({ length: n }, () => new THREE.Vector3());
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4());
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;

// Reflections shared by everyone in the current set.
export const ENV = { tProbe: { value: black }, uProbeL: { value: v4s(LEVELS) }, uProbeA: { value: new THREE.Vector4(1, 1, 1, 0) }, uProbeP: { value: v4s(4) }, uProbeLo: { value: v3s(4) }, uProbeHi: { value: v3s(4) }, uWetC: { value: 0 } };
export function setCastEnv(W) {
  const P = W?.probes;
  if (P) for (const k in P.u) ENV[k].value = P.u[k].value;
  else { ENV.tProbe.value = black; ENV.uProbeA.value = new THREE.Vector4(1, 1, 1, 0); }
  ENV.uWetC.value = W?.look?.rain ? 1 : 0;
}

// Tiling micro relief: rg skin pores, ba woven cloth.
let detail;
function detailTex() {
  if (detail) return detail;
  const S = 256, px = new Uint8Array(S * S * 4); let s = 99; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const H = new Float32Array(S * S), C = new Float32Array(S * S);
  for (let i = 0; i < 900; i++) {
    const cx = r() * S, cy = r() * S, rad = 1.5 + r() * 2.5, a = 0.5 + r();
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const d = (x * x + y * y) / (rad * rad); H[((Math.floor(cy) + y + S) % S) * S + (Math.floor(cx) + x + S) % S] -= a * Math.exp(-d); }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S * Math.PI * 2, v = y / S * Math.PI * 2;
    H[i] += 0.25 * Math.sin(u * 23 + Math.sin(v * 7) * 2) * Math.sin(v * 19 + Math.sin(u * 5) * 2);
    const cell = ((x >> 3) + (y >> 3)) & 1, fx = (x & 7) / 8, fy = (y & 7) / 8;
    C[i] = (cell ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI)) * 1.5 + r() * 0.3;
  }
  const at = (A, x, y) => A[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, e = v => Math.max(0, Math.min(255, 128 + v * 127));
    px[i] = e((at(H, x - 1, y) - at(H, x + 1, y)) * 0.8); px[i + 1] = e((at(H, x, y - 1) - at(H, x, y + 1)) * 0.8);
    px[i + 2] = e((at(C, x - 1, y) - at(C, x + 1, y)) * 0.8); px[i + 3] = e((at(C, x, y - 1) - at(C, x, y + 1)) * 0.8);
  }
  detail = new THREE.DataTexture(px, S, S); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.generateMipmaps = true;
  detail.minFilter = THREE.LinearMipmapLinearFilter; detail.magFilter = THREE.LinearFilter; detail.needsUpdate = true;
  return detail;
}

const VERT = `
#include <common>
#include <skinning_pars_vertex>
in vec4 aInfo; in float aMorph;
uniform highp sampler2D tMorph; uniform vec2 uMorph[${MAXM}]; uniform int uNM; uniform float uMorphN;
out vec3 vW; out vec3 vN; out vec2 vUv; out vec3 vBind; out vec3 vBN; out float vAO; flat out vec3 vInfo;
out vec3 vBV;
void main(){
  vec3 transformed = position; vec3 objectNormal = normal;
  if (aMorph >= 0.0) for (int i=0;i<${MAXM};i++){ if (i>=uNM) break;
    int t = int(uMorph[i].x*uMorphN + aMorph + 0.5); transformed += texelFetch(tMorph, ivec2(t & 1023, t >> 10), 0).xyz*uMorph[i].y; }
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix*vec4(transformed,1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix)*objectNormal); vUv = uv; vBind = position; vBN = normal;
  // the way to the eye, in the space the mesh was bound in
  mat3 toW = mat3(modelMatrix);
  #ifdef USE_SKINNING
  toW = toW*mat3(skinMatrix);
  #endif
  vBV = transpose(toW)*(cameraPosition - w.xyz);
  vAO = aInfo.z; vInfo = vec3(floor(aInfo.xy*255.0+0.5), aInfo.w);
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const FRAG = `
#define PI 3.14159265
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vUv; in vec3 vBind; in vec3 vBN; in float vAO; flat in vec3 vInfo;
in vec3 vBV;
uniform vec4 uEye;   // centre of the left eye, radius (0: painted eyes)
uniform vec4 uLid;   // top and bottom of the opening, half width, sideways offset
uniform vec4 uIris;  // colour, size
uniform vec4 uGaze;  // yaw, pitch, how far the lids are shut, mouth opening
uniform vec4 uExpr;  // brow creases, smile creases, front of the mouth, creases on
uniform sampler2D tMap, tNrm, tMsk, tDet;
uniform vec3 uSH[4]; uniform vec3 uKD[4]; uniform vec3 uKC[4]; uniform vec3 uRimC; uniform vec4 uBK; // x spec, y probe, z gain
uniform vec4 uDye, uDye2, uFlash, uLook; uniform vec3 uHolo; uniform float uAlpha, uMode, uWetC; uniform vec2 uDL; uniform vec2 uTexK;
${NOISE}
out vec4 outC;
float sat(float x){ return clamp(x,0.0,1.0); }
float lum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
vec3 shAt(vec3 n){ return max(uSH[0]+uSH[1]*n.x+uSH[2]*n.y+uSH[3]*n.z, vec3(0.0)); }
#ifndef LITE
${PROBE_GLSL}
float D_GGX(float nh, float a){ float a2=a*a; float d=nh*nh*(a2-1.0)+1.0; return a2/(PI*d*d); }
float V_S(float nv, float nl, float a){ float k=a*0.5; return 0.25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k)); }
vec3 envBRDF(vec3 f0, float r, float nv){ vec4 c0=vec4(-1.0,-0.0275,-0.572,0.022), c1=vec4(1.0,0.0425,1.04,-0.04); vec4 q=r*c0+c1; float a=min(q.x*q.x, exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
vec3 envAt(vec3 R, float r){
  vec3 soft = shAt(R)/PI;
  if (uProbeA.w > 0.5) {
    int i = int(uBK.y); vec3 e = probeAt(i, R, r); float here = lum(uSH[0])/PI + uBK.w; float there = lum(probeAt(i, R, 1.0));
    e *= clamp((here+0.01)/(there+0.01), 0.25, 3.0);
    return mix(e, soft, smoothstep(0.5,1.0,r)*0.6)*uBK.x;
  }
  // a plain studio when there is no captured room: bright above, a soft window to one side
  float win = smoothstep(0.75,0.95,dot(R,normalize(vec3(0.6,0.5,0.6))))*(1.0-r);
  return (soft*(0.6+0.8*smoothstep(-0.3,0.6,R.y)) + (soft+0.05)*win*4.0)*uBK.x;
}
mat3 frame(vec3 N, vec3 p, vec2 uv){
  vec3 q0=dFdx(p), q1=dFdy(p); vec2 s0=dFdx(uv), s1=dFdy(uv);
  vec3 q1p=cross(q1,N), q0p=cross(N,q0); vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y;
  float det=max(dot(T,T),dot(B,B)); float sc = det==0.0 ? 0.0 : inversesqrt(det); return mat3(T*sc,B*sc,N);
}
float strand(vec3 T, vec3 V, vec3 L, float e){ vec3 H=normalize(L+V); float th=dot(T,H); return pow(sqrt(max(1.0-th*th,0.0)), e)*smoothstep(-1.0,0.0,th); }
// An eye drawn in its own frame. d: direction from the centre; v: toward the viewer. Returns albedo; cornea is 1 over the iris.
vec3 eyeball(vec3 d, vec3 v, vec3 painted, out float cornea){
  float R = 0.33*uIris.w;
  vec2 p = d.xy/max(d.z, 0.2)*0.95;
  float r0 = length(p)/R;
  cornea = 1.0-smoothstep(0.92, 1.08, r0);
  // the iris lies behind the cornea
  vec2 q = p - v.xy*0.07*sat(1.0-r0*r0);
  float r = length(q)/R, a = atan(q.y, q.x+1e-5);
  float fib = nz(vec2(a*2.2, r*0.6))*0.6 + nz2(vec2(a*5.0+3.0, r*1.3))*0.4;
  vec3 base = uIris.rgb;
  vec3 ir = base*(0.4+1.0*fib);
  ir = mix(ir, base*vec3(1.25,1.05,0.85)+0.005, (1.0-smoothstep(0.35,0.6,r))*0.5);   // collarette
  ir *= mix(1.0, 0.25, smoothstep(0.72, 1.0, r));                                  // limbal ring
  ir = mix(vec3(0.004), ir, smoothstep(0.28, 0.38, r));                              // pupil
  // sclera: never paper white, warmer and veined toward the corners
  float far = smoothstep(0.36, 0.85, length(d.xy));
  vec3 sc = mix(vec3(0.6,0.56,0.53), vec3(0.5,0.34,0.31), far);
  float vein = smoothstep(0.62,0.8,nz(vec2(a*3.0, length(d.xy)*2.0)))*far;
  sc = mix(sc, vec3(0.5,0.2,0.18), vein*0.35);
  sc *= 0.85+0.3*sat(lum(painted)*1.4);
  return mix(sc, ir, 1.0-smoothstep(0.94, 1.06, r0));
}
#endif

void main(){
  vec4 tx = texture(tMap, vUv);
  float alpha = 1.0;
#ifdef CUT
  #ifdef A2C
  alpha = sat((tx.a-0.38)/max(fwidth(tx.a),1e-3)+0.5); if (alpha<0.03) discard;
  #else
  if (tx.a < 0.4) discard;
  #endif
#endif
  if (uAlpha < 0.999 && ign(gl_FragCoord.xy) > uAlpha) discard;
  int cls = int(vInfo.x); float reg = vInfo.y; bool mapped = vInfo.z > 0.5;
  vec3 G = normalize(vN); if (!gl_FrontFacing && cls != 6) G = -G;
  vec3 V = normalize(cameraPosition - vW);
  vec3 alb = tx.rgb; float l = lum(alb);

#ifdef HOLO
  float f = pow(max(1.0-abs(dot(G,V)),0.0),2.0);
  float s = 0.65+0.35*sin(vW.y*160.0-uTime*6.0); float band = 0.8+0.5*smoothstep(0.9,1.0,sin(vW.y*3.0-uTime*2.0));
  float grid = step(0.92, fract(vBind.y*40.0))*0.3;
  outC = vec4((uHolo*(0.2+l*2.2+f*1.8+grid)+uFlash.rgb*uFlash.a)*s*band*uAlpha, 1.0); return;
#else
#ifdef LITE
  float skin = (mapped && alb.r > alb.g*1.25 && alb.g > alb.b && l > 0.04) ? 1.0 : 0.0; float ao = vAO; float low = reg==2.0?1.0:0.0;
#else
  vec3 mk = mapped ? texture(tMsk, vUv).rgb : vec3(cls==13?1.0:0.0, 1.0, reg==2.0?1.0:0.0);
  float skin = mk.r; float ao = mk.g*vAO; float low = reg > 0.5 ? mk.b : 0.0;
#endif
  bool cloth = reg > 0.5 && reg < 2.5;
  if (cloth) { vec4 dy = mix(uDye, uDye2, low); float rel = clamp(l/max(mix(uDL.x,uDL.y,low),0.01), 0.25, 2.5); alb = mix(alb, dy.rgb*rel, dy.a*(1.0-skin)); }
  float camo = 0.0;
  if (uMode > 1.5 && reg > 0.5) {
    camo = 1.0-skin;
    vec2 q = vBind.xy*vec2(7.0,9.0)+vBind.z*5.0; float n = nz(q+uTime*0.25)+nz2(q*2.3-uTime*0.2);
    vec2 cell = floor(q*3.0+n*2.0); float h = h21(cell);
    vec3 ir = 0.5+0.5*cos(6.283*(n*0.8+h*0.15+uTime*0.05+vec3(0.0,0.33,0.67)));
    vec3 env = shAt(reflect(-V,G))/PI;
    alb = mix(alb, mix(vec3(0.05,0.055,0.07)+env*0.25, ir*0.22, 0.35+0.3*step(0.7,h))*clamp(0.6+l*3.0,0.6,1.5), camo);
  }
  float nv0 = sat(dot(G,V));
  vec3 col;
#ifdef LITE
  col = alb*(shAt(G)+uKC[0]*max(dot(G,uKD[0]),0.0))/PI*mix(0.6,1.0,ao);
  if (cls==9||cls==15) col = alb*(shAt(reflect(-V,G))/PI*1.5+0.05);
  if (cls==11) col = alb*3.0;
  if (cls==8) col *= 0.4;
  float fr = pow(1.0-nv0,3.0);
  col += uRimC*fr*(0.3+alb*1.5);
#else
  vec3 dt = texture(tNrm, vUv).rgb; float rough = dt.b;
  mat3 TBN = frame(G, vW, vUv);
  vec2 mn = dt.rg*2.0-1.0; mn.y = -mn.y;
  bool hair = (cls==6 && skin<0.5), eye = cls==7, mouth = cls==8, metal = cls==9||cls==15, glass = cls==12;
  if (cls==6 && !hair) cls = 13;
  float dist = length(cameraPosition-vW);
#if DETAIL > 1
  float near = 1.0-smoothstep(1.0,4.0,dist);
  if (near>0.0 && !eye && !metal && !glass) {
    vec4 dd = texture(tDet, vUv*uTexK*(skin>0.5?vec2(18.0):vec2(30.0)))*2.0-1.0;
    float k = cls==1?0.18:cls==2||cls==5?0.06:cls<=4?0.2:cls==18?0.24:cls==17?0.08:0.0;
    mn += (dd.xy*skin*0.16 + (cls==1?dd.xy:dd.zw)*(1.0-skin)*k)*near;
  }
#endif
  float cornea = 0.0, lidOcc = 1.0;
  if (eye && uEye.w > 0.0) {
    float sg = vBind.x < 0.0 ? -1.0 : 1.0;
    vec3 d = normalize(vBind - vec3(uEye.x*sg, uEye.yz));
    vec3 bv = normalize(vBV);
    alb = eyeball(d, bv, alb, cornea);
    // undo the gaze to find where this point sits between the lids
    float cy = cos(uGaze.x), sy = sin(uGaze.x), cp = cos(uGaze.y), sp = sin(uGaze.y);
    vec3 h = vec3(d.x, d.y*cp - d.z*sp, d.y*sp + d.z*cp); h = vec3(h.x*cy + h.z*sy, h.y, -h.x*sy + h.z*cy);
    vec2 o = h.xy*uEye.w; o.x = (o.x*sg - uLid.w)/uLid.z;
    float arc = sqrt(max(1.0-o.x*o.x, 0.0));
    float mid = (uLid.x+uLid.y)*0.5, top = mix(mid+(uLid.x-mid)*arc, uLid.y, uGaze.z), bot = mid+(uLid.y-mid)*arc;
    float span = max(uLid.x-uLid.y, 0.004);
    float fromTop = sat((top-o.y)/(span*0.4)), fromBot = sat((o.y-bot)/(span*0.3));
    lidOcc = mix(0.35, 1.0, smoothstep(0.0,1.0,fromTop))*mix(0.75,1.0,fromBot)*mix(0.5,1.0,smoothstep(1.1,0.6,abs(o.x)));
    ao = lidOcc;
  }
  // creases gather as the face works
  if (uExpr.w > 0.0 && skin > 0.3 && reg < 0.5) {
    float up = sat(mk.b*2.0-1.0)*uExpr.x*uExpr.w, dn = sat(1.0-mk.b*2.0)*uExpr.y*uExpr.w;
    float k = max(up, dn);
    if (k > 0.01) {
      vec2 c = (vBind.xy - vec2(0.0, uEye.y))*1000.0; // millimetres
      float wob = nz(c*0.05)*3.0;
      float lines = up > dn ? sin((c.y + wob + abs(c.x)*0.08)*1.05) : sin((abs(c.x)*0.8 + c.y*0.45 + wob)*1.3);
      if (up > dn && abs(c.x) < 9.0 && c.y < 26.0) lines = sin(c.x*1.4+wob);
      mn += (up > dn ? vec2(0.0, lines) : vec2(lines*sign(c.x), lines*0.5))*0.14*k;
      alb *= 1.0 - 0.07*k*sat(-lines);
    }
  }
  if (eye||glass||cls==15) mn = vec2(0.0);
  vec3 tn = vec3(mn, sqrt(max(1.0-dot(mn,mn),0.05)));
  vec3 N = normalize(TBN*tn);
  if (camo>0.5) { rough = 0.35; cls = 2; }
  float wet = uWetC*(1.0-skin*0.5);
  if (wet>0.0 && !eye && !mouth) { rough = mix(rough, rough*0.55, wet); if (cls<=4||cls==18) alb *= 1.0-0.25*wet*(1.0-skin); }
  rough = clamp(rough, 0.05, 1.0);
  float nv = max(dot(N,V), 1e-3);
  // feet and undersides sit in their own shade
  ao *= mix(0.7, 1.0, smoothstep(0.0, 0.5, vBind.y));
  float deep = 0.0;
  if (mouth) {
    // light dies quickly behind the lips
    deep = uExpr.z != 0.0 ? sat((uExpr.z - vBind.z - 0.004)/0.04) : 0.5;
    float side = sat(abs(vBind.x)/0.03);
    ao = mix(0.85, 0.12, smoothstep(0.0, 1.0, deep))*mix(1.0, 0.7, side)*mix(0.7, 1.0, sat(uGaze.w*1.5+0.3));
    alb *= mix(vec3(1.0,0.93,0.86), vec3(0.8,0.55,0.5), deep);
    rough = 0.35;
  }
  if (cls==16) { alb *= 0.6; rough = 0.7; }
  vec3 occ = mix(vec3(ao), pow(vec3(max(ao,0.02)), vec3(0.8,1.0,1.1)), skin); // light bleeding into creases stays warm
  vec3 f0 = metal ? alb : vec3(mix(cls==2||cls==10||glass ? 0.045 : cls==1 ? 0.045 : cls==17||cls==18 ? 0.02 : cls==5 ? 0.04 : 0.035, 0.026, skin));
  if (eye) { f0 = vec3(0.028); rough = uEye.w > 0.0 ? mix(0.22, 0.04, cornea) : rough; }
  vec3 dif = metal ? vec3(0.0) : alb;
  float sheenK = (1.0-skin)*(cls==0?0.5:cls==3?0.35:cls==4?0.8:cls==5?0.9:cls==2?0.3:cls==17?1.6:cls==18?0.3:0.0);
  vec3 Nd = normalize(mix(N,G,0.5*skin));
  vec3 E = shAt(Nd)*occ;
  vec3 spc = vec3(0.0), trans = vec3(0.0);
  vec3 T = vec3(0.0,1.0,0.0);
  if (hair) { T = normalize(cross(G, cross(vec3(0.0,1.0,0.0)+vec3(0.01,0.0,0.0), G))); float j = (nz(vUv*vec2(400.0,60.0))-0.5)*0.25; T = normalize(T+N*j); }
  float a = rough*rough;
  for (int i=0;i<4;i++){
    vec3 C = uKC[i]; if (C.r+C.g+C.b <= 0.0) continue;
    vec3 L = uKD[i]; float nl = dot(N,L), ng = dot(G,L), nd = dot(Nd,L);
    float self = smoothstep(-0.35, 0.15, ng)*mix(1.0, ao, 0.5);
    // pre-integrated style scattering: red reaches furthest past the terminator
    vec3 w = mix(vec3(0.08), vec3(0.5,0.22,0.14), skin);
    if (hair) w = vec3(0.25); if (eye) w = vec3(0.2); if (cls==17||cls==4) w = vec3(0.2);
    vec3 d = clamp((vec3(nd)+w)/(1.0+w), 0.0, 1.0); d = d*d*(3.0-2.0*d)*0.5+d*0.5;
    d /= (1.0+w*0.5);
    E += C*d*mix(vec3(1.0), occ, (eye||mouth)?1.0:0.6)*mix(0.4,1.0,smoothstep(-0.6,0.0,ng));
    if (cornea > 0.0) E += C*cornea*sat(0.5-dot(G-V*dot(G,V), L)*4.0)*sat(dot(G,L)+0.3)*0.35*lidOcc; // light gathers across the iris
    float l1 = max(nl,0.0);
    vec3 H = normalize(L+V); float nh = max(dot(N,H),0.0), vh = max(dot(V,H),0.0);
    vec3 F = f0+(1.0-f0)*pow(1.0-vh,5.0);
    if (hair) {
      float s1 = strand(normalize(T+G*0.08),V,L,120.0), s2 = strand(normalize(T-G*0.12),V,L,30.0);
      spc += C*(vec3(s1*0.018)+alb*s2*0.25)*sat(ng)*ao;
      trans += C*alb*pow(sat(dot(V,-L)),4.0)*0.6;
    } else {
      float D = D_GGX(nh,a); if (skin>0.01) D = mix(D, 0.7*D+0.3*D_GGX(nh,min(a*1.8,1.0)), skin);
      spc += C*min(D*V_S(nv,l1,a)*F*l1, vec3(eye?12.0:8.0))*((eye||mouth)?ao*ao:self);
      if (sheenK>0.0) {
        // Charlie sheen for fibres standing off the cloth
        float s2 = max(1.0-nh*nh, 0.0078125), inv = 1.0/max(a, 0.3); float Ds = (2.0+inv)*pow(s2, inv*0.5)/(2.0*PI);
        float Vs = 1.0/(4.0*(l1+nv-l1*nv)+0.01);
        vec3 tintS = cls==17 ? alb*2.5+0.03 : cls==5 ? alb*2.0+0.04 : alb*1.5+0.02;
        spc += C*tintS*min(Ds*Vs, 4.0)*sheenK*l1*0.35*self;
      }
      if (cls==5) spc += C*(alb+0.05)*strand(normalize(TBN[1]+N*0.1), V, L, 24.0)*0.12*l1*self*(1.0-skin);
      // thin flesh glows when lit from behind
      trans += C*skin*vec3(0.6,0.12,0.05)*alb*pow(sat(dot(V,-normalize(L+G*0.4))),4.0)*0.35*(0.4+ao);
    }
  }
  vec3 R = reflect(-V,N); R = normalize(mix(R,N,a*0.5));
  float so = sat(pow(nv+ao, exp2(-16.0*rough-1.0))-1.0+ao);
  vec3 env = envAt(R, hair?0.5:rough);
  vec3 ind = env*(hair ? vec3(0.012)+alb*0.1 : envBRDF(f0, rough, nv))*so;
  if (eye) {
    ind = env*envBRDF(vec3(0.04), rough, nv)*mix(0.2, 1.6, cornea)*lidOcc; E *= 0.9;
    // a catchlight up and to one side of the viewer, in the colour of the key
    vec3 rt = normalize(cross(vec3(0.0,1.0,0.0), V)+vec3(1e-4,0.0,0.0)); vec3 upv = cross(V, rt);
    float sd = dot(uKD[0], rt) < 0.0 ? -1.0 : 1.0;
    vec3 cl = normalize(V + rt*0.3*sd + upv*0.22);
    vec3 Hc = normalize(cl+V); float g = max(dot(G,Hc),0.0);
    vec3 key = uKC[0]*0.25 + shAt(V)*0.6;
    spc += (key+0.15)*(smoothstep(0.9975,0.9992,g)*4.0 + pow(g,300.0)*0.25)*sat(lidOcc*2.5)*(uEye.w>0.0?1.0:0.5);
  }
  if (mouth) ind *= ao;
  if (cls==15) { // mirrored lenses always find something bright to throw back
    float hz = smoothstep(-0.5,0.6,R.y); vec3 base = max(shAt(vec3(0.0,1.0,0.0))/PI + uKC[0]/PI*0.4, vec3(0.03));
    float city = 0.75+0.5*nz(vec2(atan(R.z,R.x)*4.0, R.y*3.0));
    ind = max(ind, base*mix(0.2,0.85,hz)*city)*alb*1.2; }
  col = dif*E/PI + spc + ind + trans;
  float fr = pow(1.0-nv0, 4.0);
  col += (alb*1.2+0.03)*shAt(G)/PI*fr*sheenK*ao;
  if (skin>0.0) col += alb*shAt(G)/PI*fr*0.25*skin*ao;
  // rim from behind, strongest on the upper body
  float rim = pow(1.0-nv0, 3.0)*smoothstep(-0.4,0.5,G.y)*smoothstep(0.3,1.2,vBind.y);
  if (!eye && !mouth) col += uRimC*rim*(0.2+alb*1.6+ (hair?0.3:0.0))*mix(0.4,1.0,ao);
  if (cls==11) col = alb*uLook.x;
  if (glass) {
    float F = 0.04+0.96*pow(1.0-nv,5.0);
    outC = vec4(alb*E/PI*0.5 + spc + env*max(F,0.08)*1.5, clamp(uLook.y+F,0.0,1.0)*uAlpha); return;
  }
#endif
  if (camo>0.0) col += alb*(0.1+pow(1.0-nv0,2.0)*1.2)*camo;
  col += uFlash.rgb*uFlash.a*(0.3+pow(1.0-nv0,3.0)*2.0);
  outC = vec4(min(col, vec3(40.0)), alpha);
#endif
}`;

export function castUniforms(def, look = {}) {
  const u = {
    tMap: { value: def.map }, tNrm: { value: def.nrm || black }, tMsk: { value: def.msk || black }, tDet: { value: detailTex() }, tMorph: { value: def.morph || black },
    uMorph: { value: Array.from({ length: MAXM }, () => new THREE.Vector2()) }, uNM: { value: 0 }, uMorphN: { value: def.nm },
    uSH: { value: v3s(4) }, uKD: { value: v3s(4) }, uKC: { value: v3s(4) }, uRimC: { value: new THREE.Vector3() }, uBK: { value: new THREE.Vector4(1, 0, 1, 0) },
    uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uDye2: { value: new THREE.Vector4(1, 1, 1, 0) }, uDL: { value: new THREE.Vector2(...def.dl) },
    uFlash: { value: new THREE.Vector4() }, uAlpha: { value: 1 }, uMode: { value: look.holo ? 1 : look.camo ? 2 : 0 }, uHolo: { value: new THREE.Color(look.holo || '#40c0ff') },
    uLoc: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3() }, uFace: { value: new THREE.Vector4() },
    uLook: { value: new THREE.Vector4(def.meta.glow ?? 3, def.meta.glass ?? 0.35, 0, 0) }, uTexK: { value: new THREE.Vector2(2, def.map.image ? 2 * def.map.image.height / def.map.image.width : 1) },
    uTime: U.uTime, uNoise: U.uNoise, ...ENV,
    uEye: { value: new THREE.Vector4() }, uLid: { value: new THREE.Vector4() }, uIris: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector4() }, uExpr: { value: new THREE.Vector4() },
  };
  const F = def.feat, M = def.meta;
  if (F) {
    u.uExpr.value.set(0, 0, F.mouth, M.crease || 0);
    if (F.r > 0.008 && F.r < 0.03 && M.eyes) {
      const [r, top, bot, hw, off, size] = M.eyes, c = new THREE.Color().setRGB(M.iris[0], M.iris[1], M.iris[2], THREE.SRGBColorSpace);
      u.uEye.value.set(F.eye[0], F.eye[1], F.eye[2], r); u.uLid.value.set(top, bot, hw, off); u.uIris.value.set(c.r, c.g, c.b, size);
    }
  }
  const dye = (t, c, k) => { if (!c) return; const C = new THREE.Color(c); t.value.set(C.r, C.g, C.b, k ?? 1); };
  dye(u.uDye, look.dye, look.dyeK); dye(u.uDye2, look.dye2 || look.dye, look.dyeK);
  return u;
}

export function castMaterials(u, look = {}) {
  const base = { glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: FRAG };
  const d = { DETAIL: look.crowd ? Math.min(1, CASTCFG.detail) : CASTCFG.detail }; if (LITE.on) d.LITE = 1;
  if (look.holo) { const m = new THREE.ShaderMaterial({ ...base, defines: { ...d, HOLO: 1, LITE: 1 }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); return [m, m, m]; }
  const cut = { ...d, CUT: 1 }; if (CASTCFG.a2c) cut.A2C = 1;
  return [
    new THREE.ShaderMaterial({ ...base, defines: d, side: THREE.DoubleSide }),
    new THREE.ShaderMaterial({ ...base, defines: cut, side: THREE.DoubleSide, alphaToCoverage: !!CASTCFG.a2c }),
    new THREE.ShaderMaterial({ ...base, defines: d, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
  ];
}
