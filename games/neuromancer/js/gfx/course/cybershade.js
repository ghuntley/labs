// Shaders of cyberspace: the void, data constructs, the mirrored floor and walls of ice.
import * as THREE from '../three.js';
import { U } from '../materials.js';
import { C, shader, share, ADD, FOG } from './common.js';

// The void behind everything. Shared by the sky, by fog and by every reflective surface,
// so that distant forms sink into the same air that lies behind them.
export const ENV = `
uniform vec3 eTop, eHor, eBot, eGlow, eGlow2, eDir; uniform vec4 eP; // nebula, horizon sharpness, stars, aurora
uniform sampler2D tCloud;
vec3 envBase(vec3 d){
  float h = d.y; vec3 c = h>0.0 ? mix(eHor, eTop, pow(sat(h*1.6),0.55)) : mix(eHor, eBot, pow(sat(-h*2.5),0.5));
  c += eHor*exp(-abs(h)*eP.y)*0.6;
  float g = sat(dot(d,eDir)); c += eGlow*(pow(g,4.0)*0.45+pow(g,24.0)*0.8+pow(g,200.0)*1.2);
  return c; }
`;
export function envU(o) {
  return { eTop: { value: C(o.top, o.k ?? 1) }, eHor: { value: C(o.hor, o.k ?? 1) }, eBot: { value: C(o.bot ?? o.top, o.k ?? 1) }, eGlow: { value: C(o.glow ?? '#000000', o.gk ?? 1) }, eGlow2: { value: C(o.glow2 ?? o.hor, o.g2k ?? 1) },
    eDir: { value: new THREE.Vector3(...(o.dir || [0, 0.1, -1])).normalize() }, eP: { value: new THREE.Vector4(o.neb ?? 1, o.sharp ?? 14, o.stars ?? 1, o.aurora ?? 0) }, tCloud: { value: o.cloud }, eNeb: { value: C(o.nebc ?? o.hor, o.nk ?? 1) },
    eFar: { value: new THREE.Vector4(o.far ?? 0, o.farH ?? 0.16, o.farL ?? 1, o.farS ?? 0) }, eFarC: { value: C(o.farC ?? o.glow2 ?? '#ffffff') }, tFar: { value: o.farT || o.cloud } };
}

export function voidSky(bag, E, q) {
  const m = bag.own(shader(`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
    `${ENV} varying vec3 vD; uniform vec3 eNeb, eFarC; uniform vec4 eFar; uniform sampler2D tFar;
    void main(){ vec3 d = normalize(vD); vec3 c = envBase(d); float h = abs(d.y);
      vec2 p = d.xz/(h+0.1);
      vec3 n = texture2D(tCloud, p*0.03+uTime*0.0006).rgb;
      ${q.lite ? '' : `vec3 n2 = texture2D(tCloud, p*0.09+n.r*0.25-uTime*0.0008).rgb; n = n*0.65+n2*0.35;`}
      // a deck of cloud, lit from beneath by the glow on the horizon
      float neb = smoothstep(0.4,0.8,n.r)*eP.x*smoothstep(0.0,0.2,d.y+0.04);
      float g = sat(dot(d,eDir));
      float lit = (0.35+n.b*0.8)*(1.0-smoothstep(0.1,0.7,h)*0.7);
      c = mix(c, c*0.55, neb*0.6*smoothstep(0.1,0.5,h));
      c += (eNeb*lit + eGlow*pow(g,3.0)*(1.0-n.r)*0.9)*neb;
      c += eGlow2*n.g*n.g*eP.x*0.5*smoothstep(0.02,0.3,h);
      float az = atan(d.x,-d.z);
      if (eP.w>0.0 && d.y>0.0){ float w = texture2D(tCloud, vec2(az*0.3183+uTime*0.004, 0.3)).r; float cur = texture2D(tCloud, vec2(az*1.90986+w, uTime*0.01)).b;
        float band = exp(-pow(abs(d.y-0.16-w*0.25)*7.0,2.0)); c += mix(eGlow2,eGlow,cur)*band*cur*eP.w*2.0; }
      if (eP.z>0.0){ vec3 s = d*160.0; vec3 id = floor(s); float r = h31(id); vec3 f = fract(s)-0.5;
        c += mix(eGlow2,vec3(1.0),0.6)*step(0.99,r)*(1.0-smoothstep(0.1,0.35,length(f)))*(0.5+0.5*sin(uTime*1.2+r*900.0))*eP.z*2.0*(1.0-neb); }
      // ranks of megastructure standing on the horizon, each nearer one darker
      if (eFar.x>0.0 && d.y>-0.2 && d.y<eFar.y*1.6){
        for (int i=0;i<3;i++){ float fi = float(i); float H = eFar.y*(1.5-fi*0.4);
          float v = (d.y+0.01+fi*0.006)/H; if (v>1.0) continue;
          float row = mod(fi+eFar.w,4.0);
          vec2 uv = vec2(az*0.15915*(3.0-fi*0.5)+fi*0.37+eFar.w*0.21, (row+1.0-clamp(v,0.01,0.99))*0.25);
          vec3 t = textureLod(tFar, uv, 0.0).rgb;
          float depth = 0.28+fi*0.24;
          vec3 body = mix(envBase(normalize(vec3(d.x,max(d.y,0.02),d.z))), eTop*0.6, depth*eFar.x*(0.75+0.5*t.b));
          body = mix(body, envBase(normalize(vec3(d.x,0.0,d.z))), exp(-max(v,0.0)*5.0)*0.8);
          body += eFarC*t.g*eFar.z*(0.4+fi*0.4);
          c = mix(c, body, t.r*smoothstep(-0.2,-0.02,d.y)); }
      }
      gl_FragColor = vec4(c,1.0); }`, sh(E), { side: THREE.BackSide, depthWrite: false }));
  const o = new THREE.Mesh(bag.own(new THREE.SphereGeometry(10, 32, 16)), m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
export const sh = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, share(v)]));

// Lighting shared by the constructs of a course.
export const NLAMP = 6;
export function lightU(o = {}) {
  return { uKeyD: { value: new THREE.Vector3(...(o.key || [0.4, 0.8, 0.4])).normalize() }, uKeyC: { value: C(o.keyC || '#ffffff', o.keyK ?? 1) }, uAmbT: { value: C(o.top || '#404860', o.ambK ?? 1) }, uAmbB: { value: C(o.bot || '#101018', o.ambK ?? 1) },
    uRimC: { value: C(o.rim || '#000000', o.rimK ?? 1) },
    uFloor: { value: new THREE.Vector4(o.floor ?? -30, o.bounce ?? 0.5, o.fall ?? 30, 0) }, uPulse: { value: new THREE.Vector4(0, 0, 0, 0) }, uPulseC: { value: C('#ffffff') },
    uMist: { value: new THREE.Vector4(o.mist ?? 0, o.mistH ?? 20, o.air ?? 0.7, o.calm ?? 0) },
    uLampP: { value: Array.from({ length: NLAMP }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: NLAMP }, () => new THREE.Vector3()) } };
}

// Air between the eye and a surface: distance haze that takes the colour of the sky behind, and mist lying on the floor.
const AIR = `
vec3 air(vec3 col, vec3 p, vec3 V, float dist, float k){
  float f = fogAmt(p,dist);
  vec3 fc = mix(fogCol(-V), envBase(normalize(vec3(-V.x, max(-V.y,0.0)*0.8+0.01, -V.z))), uMist.z);
  float m = uMist.x*exp(-max(p.y-uFloor.x,0.0)/uMist.y)*smoothstep(20.0,260.0,dist);
  return mix(col, fc, sat(max(f, m))*k); }
`;

const SVS = `attribute vec4 aF; attribute vec3 aA;
#ifdef INST
attribute vec4 aI; // seed, brightness, motion phase, motion amount
#endif
uniform float uTime; uniform vec4 uMove; uniform vec4 uGrow;
varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec3 vA; varying vec3 vC; varying vec4 vI; varying vec3 vO;
void main(){
  vec3 p = position, n = normal; vO = position; vF = aF; vA = aA;
#ifdef USE_INSTANCING
  mat4 M = modelMatrix*instanceMatrix; vC = instanceColor;
  #ifdef INST
  vI = aI;
  #else
  vI = vec4(fract(instanceMatrix[3].x*0.137+instanceMatrix[3].z*0.071),1.0,0.0,0.0);
  #endif
  vec3 sc = vec3(length(M[0].xyz),length(M[1].xyz),length(M[2].xyz));
  float s = (sc.x+sc.y+sc.z)/3.0; vF = aF.w<0.0 ? vec4(aF.xy,aF.zw*s) : aF*s;
  if (vI.w>0.0){ float t = uTime*uMove.x+vI.z*6.2832;
    if (uMove.y>0.0){ float a = t*uMove.y; mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); p.xz = R*p.xz; n.xz = R*n.xz; }
    if (uMove.z>0.0){ float a = sin(t)*uMove.z; mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); p.xy = R*p.xy; n.xy = R*n.xy; } }
  vec4 w = M*vec4(p,1.0); w.y += sin(uTime*uMove.x*0.7+vI.z*6.2832)*uMove.w*vI.w;
  if (uGrow.x>0.0){ float k = smoothstep(uGrow.x, uGrow.y, cameraPosition.z-M[3].z); w.xyz = mix(M[3].xyz, w.xyz, k); }
#else
  mat4 M = modelMatrix; vC = vec3(1.0); vI = vec4(0.37,1.0,0.0,0.0); vec4 w = M*vec4(p,1.0);
#endif
  vW = w.xyz; vN = normalize(mat3(M)*n); gl_Position = projectionMatrix*viewMatrix*w; }`;

// o: style 0 circuitry, 1 windows, 2 glass with inner depth, 3 obsidian, 4 pixels, 5 frosted, 6 crystal, 7 flowing bands,
// 8 clad monolith (relief panelling with sparse light), 9 grown strata, 10 poured stone
export function dataMat(bag, X, o = {}) {
  const q = X.q, style = o.style ?? 8;
  const d = { STYLE: style }; if (o.inst !== false) d.INST = 1; if (q.lite) d.LITE = 1; else if (q.detail > 1) d.HIGH = 1;
  const m = shader(SVS, `${ENV} ${FOG}
    uniform sampler2D tData; uniform vec3 uKeyD, uKeyC, uAmbT, uAmbB, uRimC, uTint, uBodyC, uPulseC, uAlt;
    uniform vec4 uFloor, uPulse, uK, uS, uT, uMist, uX; // uK: body, edge, pattern, glow | uS: scale, edge width, rough, metal | uT: flow speed, scan, inner depth, alt mix | uX: body tint, uplight, uplight height, fog
    uniform vec4 uLampP[${NLAMP}]; uniform vec3 uLampC[${NLAMP}];
    ${AIR}
    varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec3 vA; varying vec3 vC; varying vec4 vI; varying vec3 vO;
    void main(){
      vec3 V = cameraPosition-vW; float dist = length(V); V/=dist; vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
      vec3 N0 = N;
      vec3 tint = vC*uTint; float seed = vI.x+vA.z*0.618;
      // face coordinates and distance to the nearest edge, in metres
      vec2 uv, fw; float ed;
      if (vF.w<0.0){ vec3 b = vec3(vF.xy, 1.0-vF.x-vF.y); float H = -vF.w; ed = min(min(b.x,b.y),b.z)*H*0.8; uv = vec2(vF.x+vF.y*0.5, vF.y)*vF.z; fw = vec2(vF.z,H); }
      else { uv = vF.xy; fw = vF.zw; vec2 e = min(uv, fw-uv); ed = min(e.x,e.y); }
      ed = max(ed,0.0); // multisampling can extrapolate past the edge
      // tangent frame from derivatives
      vec3 dpx = dFdx(vW), dpy = dFdy(vW); vec2 dux = dFdx(uv), duy = dFdy(uv);
      vec3 T = cross(dpy,N)*dux.x+cross(N,dpx)*duy.x, B = cross(dpy,N)*dux.y+cross(N,dpx)*duy.y; float tm = max(dot(T,T),dot(B,B)); tm = tm>0.0?inversesqrt(tm):0.0; T*=tm; B*=tm;
      vec2 vt = vec2(dot(V,T),dot(V,B))/max(dot(V,N),0.25);
      float px = clamp(fwidth(ed),1e-4,50.0);
      float ew = uS.y; float edge = (1.0-smoothstep(ew, ew+px*1.5, ed))*clamp(ew*2.5/px,0.1,1.0);
      float halo = exp(-ed/(ew*6.0+0.05))*clamp(ew*12.0/px,0.2,1.0);
      vec2 st = uv/uS.x + h22(vec2(seed*91.0, floor(fw.x)));
      float near = 1.0-smoothstep(250.0,900.0,dist);
      float ao = sat(vA.x); float rough = uS.z, metal = uS.w;
      vec3 body = uBodyC; vec3 em = vec3(0.0);
      float t = uTime*uT.x;
      float scan = uT.y>0.0 ? smoothstep(0.94,1.0,fract(vW.y*0.005-uTime*0.1+vI.x))*uT.y : 0.0;
      float hgt = vW.y-uFloor.x;
      // broad variation keeps large faces from reading as one flat tile
      float macro = texture2D(tCloud, (vW.xz+vW.y*vec2(0.7,-0.4))*0.006+seed).r;
#if STYLE==8 || STYLE==9
      vec3 D = texture2D(tData, st).rgb;
      #ifdef HIGH
      // relief: march a few steps down into the panelling
      float rel = uT.z/uS.x*near;
      if (rel>0.0005){ vec2 stp = -vt*rel/6.0; float z = 1.0; vec2 s2 = st;
        for (int i=0;i<6;i++){ if (textureLod(tData,s2,0.0).b>=z) break; s2 += stp; z -= 1.0/6.0; }
        st = s2; D = textureGrad(tData, st, dux/uS.x, duy/uS.x).rgb; }
      #endif
      #ifndef LITE
      float e1 = 0.0018; float hx = texture2D(tData, st+vec2(e1,0.0)).b-D.b, hy = texture2D(tData, st+vec2(0.0,e1)).b-D.b;
      N = normalize(N - (T*hx+B*hy)*3.0*near);
      #endif
      float cav = smoothstep(0.05,0.6,D.b);
      body *= (0.55+0.9*D.g)*(0.75+0.5*macro); ao *= 0.35+0.65*cav; rough = clamp(rough*(0.6+0.8*D.g)+(1.0-cav)*0.3,0.05,1.0);
      #if STYLE==8
      // light gathers in a few districts of each face and leaves the rest dark
      float zone = smoothstep(0.36,0.58,texture2D(uNoise, st*0.21+seed*3.1).b);
      float flow = smoothstep(0.5,0.8,texture2D(uNoise, st*0.3+vec2(0.0,t*0.04)).r);
      em += mix(tint,uAlt,step(0.62,fract(D.g*7.3))*uT.w)*D.r*(0.3+zone*(1.3+flow*1.5))*uK.z;
      #else
      float run = pow(fract(st.y*0.7-t*0.25+D.g*2.0),6.0);
      em += mix(tint,uAlt,sat(D.g*1.4-0.2)*uT.w)*(D.r*(0.5+run*2.5)+cav*cav*D.g*0.12)*uK.z;
      #endif
#elif STYLE==10
      // poured mass: formwork seams, streaks and a few slots of light
      vec2 g = uv/uS.x; vec2 id = floor(g); float r = h21(id+seed*13.0);
      float seam = gridl(g,0.006);
      float streak = texture2D(tCloud, vec2(uv.x/uS.x*0.8, uv.y/uS.x*0.08)+seed).b;
      body *= (0.8+0.3*r)*(0.7+0.6*streak)*(1.0-seam*0.6); rough = clamp(rough+(r-0.5)*0.2,0.05,1.0);
      vec2 f = fract(g);
      float slot = step(0.86,r)*(1.0-smoothstep(0.015,0.03,abs(f.x-0.5)))*step(0.1,f.y)*step(f.y,0.9);
      em += tint*slot*uK.z*(0.7+0.3*sin(t+r*40.0));
#elif STYLE==0 || STYLE==3
      vec3 D = texture2D(tData, st).rgb;
      #ifdef HIGH
      vec2 so = st - vt*0.012*(1.0-D.b); D = texture2D(tData, so).rgb; st = so;
      float hx = texture2D(tData, st+vec2(0.002,0.0)).b-D.b, hy = texture2D(tData, st+vec2(0.0,0.002)).b-D.b;
      N = normalize(N - (T*hx+B*hy)*2.5*near);
      #endif
      float flow = texture2D(uNoise, st*0.35+vec2(0.0,t*0.05)).r; float pulse = smoothstep(0.58,0.78,flow);
      float blink = step(0.35, fract(D.g*13.7+floor(uTime*(0.5+D.g*2.0))*0.37));
      body *= 0.6+0.8*D.b; rough = mix(rough*1.6, rough, D.b); ao *= 0.55+0.45*smoothstep(0.0,0.4,D.b);
      #if STYLE==0
      em += tint*(D.r*(0.06+pulse*1.4) + D.g*blink*0.7)*uK.z;
      #else
      em += tint*(D.r*pulse*pulse*1.5 + D.g*step(0.93,fract(D.g*7.1+uTime*0.05))*1.5)*uK.z;
      #endif
#elif STYLE==1
      vec3 D = texture2D(tData, uv/uS.x+floor(h22(vec2(seed,3.0))*8.0)/8.0).rgb;
      float fl = 0.8+0.2*sin(uTime*2.0+D.g*40.0);
      float colm = smoothstep(0.8,1.0,fract(h11(floor(st.x*8.0))*7.0+vW.y*0.01-t*0.2));
      float zone = 0.45+0.75*smoothstep(0.35,0.6,macro);
      em += mix(tint,uAlt,step(0.8,fract(D.g*5.3))*uT.w)*(D.g*fl*1.6*zone + D.r*0.02 + D.b*(0.03+colm*0.5))*uK.z;
      body *= 0.6+0.6*D.b; rough = mix(rough, 0.08, D.r);
#elif STYLE==2
      // layers of circuitry seen through smoked glass
      vec3 D0 = texture2D(tData, st).rgb; em += tint*D0.r*0.25*uK.z;
      #ifndef LITE
      for (int i=1;i<=3;i++){ float z = float(i)*uT.z; vec2 s2 = st*0.7 - vt*z/uS.x + float(i)*0.31;
        vec3 D = texture2D(tData, s2+vec2(t*0.01*float(i),0.0)).rgb; float k = 1.0/(1.0+float(i)*0.8);
        em += mix(tint,uAlt,float(i)/3.0*uT.w)*(D.g*1.2+D.r*0.5*(0.5+0.5*sin(t*2.0+D.b*9.0)))*k*uK.z; }
      #else
      em += tint*D0.g*0.8*uK.z;
      #endif
      em += tint*(0.04+0.12*sat(dot(N,V))*macro)*uK.z;
#elif STYLE==4
      // a wall of media cells: slow sweeps of two colours through a mostly dark field
      vec2 g = uv/uS.x; vec2 id = floor(g), f = fract(g); float r = h21(id+seed*17.0);
      vec2 blk = floor(g/6.0); float big = h21(blk+floor(t*0.4+h21(blk)*3.0)*0.13+seed);
      float wave = texture2D(tCloud, (vW.zy+vW.x*0.5)*0.004+vec2(t*0.01,0.0)).r;
      float on = step(0.5, big*0.6+r*0.3+wave*0.5-0.1);
      float cellm = (1.0-smoothstep(0.36,0.5,max(abs(f.x-0.5),abs(f.y-0.5))));
      cellm = mix(cellm, 0.55, sat(fwidth(g.x)*1.5));
      vec3 rc = mix(tint, uAlt, smoothstep(0.4,0.65,wave+big*0.2-0.1)*uT.w);
      float sweep = 0.5+1.2*smoothstep(0.75,1.0,sin(vW.z*0.04+vW.y*0.06-t*1.6)*0.5+0.5);
      em += rc*on*cellm*(0.12+1.0*r*r)*sweep*uK.z + rc*0.015*cellm;
      body *= 0.5+cellm;
#elif STYLE==5
      // frosted glass with slow shapes moving inside
      vec2 s2 = uv/uS.x - vt*uT.z/uS.x;
      float a = texture2D(tCloud, s2*0.5+vec2(t*0.02,t*0.013)+seed).r, b = texture2D(tCloud, s2*1.3-vt*uT.z/uS.x*1.5-vec2(t*0.03,0.0)).b;
      float inner = pow(sat(dot(N,V)),1.5);
      float rimf = pow(1.0-sat(dot(N,V)),3.0);
      float under = 0.55+0.45*sat(0.5-N.y*0.7);
      em += mix(tint, mix(tint,vec3(1.0),0.5), inner*inner*0.5)*(0.08+inner*inner*1.1)*(0.55+0.9*a)*under*(1.0-0.5*smoothstep(0.5,0.75,b)*uT.w)*uK.z;
      em += mix(tint,vec3(1.0),0.3)*rimf*0.5*uK.z;
#elif STYLE==6
      vec3 D = texture2D(tData, st).rgb; vec3 D2 = texture2D(tData, st*0.6-vt*uT.z/uS.x).rgb;
      float facet = h21(floor(N.xz*7.0+N.y*3.0)+seed);
      em += tint*(D.r*0.6 + D2.r*0.5 + D2.g*0.18 + facet*0.2)*(0.6+0.4*sin(t+facet*20.0))*uK.z;
      em += mix(tint,uAlt,uT.w)*pow(sat(1.0-hgt/uFloor.z),2.0)*0.5*uK.z;
      body *= 0.5+facet;
#else
      float s = uv.y/uS.x; float lane = floor(uv.x/max(fw.x,0.01)*4.0); float r = h11(lane+seed*31.0);
      float run = fract(s*0.1*(0.5+r)-t*(0.2+r*0.3)+r*9.0);
      vec3 pc = 0.5+0.5*cos(6.2832*(s*0.015+t*0.04+r*0.2+vec3(0.0,0.33,0.67))); pc = mix(tint, pc*pc, uT.w);
      float lanes = (1.0-smoothstep(0.2,0.45,abs(fract(uv.x/max(fw.x,0.01)*4.0)-0.5)));
      em += pc*(pow(run,8.0)*2.2*lanes + 0.06 + 0.1*lanes*r)*uK.z;
#endif
      // light runs along the edges unevenly, so that forms read as built things and not as wireframes
      float erun = 0.25+1.1*smoothstep(0.4,0.7,texture2D(uNoise, (vW.xy+vW.z*0.7)*0.004+vec2(0.0,uTime*0.01)).g);
      em += tint*(edge*uK.y*0.75 + halo*uK.y*0.06)*erun;
      em += tint*max(vA.y,0.0)*uK.w*0.7;
      em += tint*scan*(0.2+edge);
      em *= vI.y*mix(1.0,0.6,smoothstep(200.0,1100.0,dist));
      // a ring of light running out from the player's successes
      if (uPulse.w>0.0){ float pr = abs(length(vW-uPulse.xyz)-(1.0-uPulse.w)*400.0); em += uPulseC*exp(-pr*0.1)*uPulse.w*(0.15+edge*2.5); }

#ifndef LITE
      // micro-bevel: the normal rolls over toward each edge and catches the light
      if (vF.w>0.0){ float bw = max(max(ew*3.0, 0.25), px*1.5); bw = min(bw, min(fw.x,fw.y)*0.3+1e-3); vec2 lo = uv, hi = fw-uv;
        vec2 bv = vec2(sat(1.0-hi.x/bw)-sat(1.0-lo.x/bw), sat(1.0-hi.y/bw)-sat(1.0-lo.y/bw));
        N = normalize(N+(T*bv.x+B*bv.y)*0.9); }
#endif
      float nv = max(dot(N,V),1e-3);
      vec3 alb = body*mix(vec3(1.0),tint*1.4,uX.x)*uK.x;
      vec3 amb = mix(uAmbB,uAmbT,N.y*0.5+0.5);
      // light thrown back up off the floor
      amb += tint*uFloor.y*exp(-max(hgt,0.0)/uFloor.z)*(0.6-0.4*N.y);
      float nl = max(dot(N,uKeyD),0.0)*sat(dot(N0,uKeyD)*8.0);
      vec3 dif = amb*ao+uKeyC*nl*mix(1.0,ao,0.6);
      // floodlight washing up the faces of a monument from its foot
      if (uX.y>0.0){ float up = exp(-max(hgt,0.0)/uX.z); dif += tint*uX.y*up*(0.35+0.65*sat(0.5-N.y))*(0.6+0.8*macro)*ao; }
#ifndef LITE
      for (int i=0;i<${NLAMP};i++){ vec3 l = uLampP[i].xyz-vW; float l2 = dot(l,l), r2 = uLampP[i].w*uLampP[i].w;
        if (l2<r2){ float a = 1.0-l2/r2; dif += uLampC[i]*a*a/(l2+r2*0.04)*sat(dot(N,l*inversesqrt(max(l2,1e-4)))*0.8+0.2)*ao; } }
#endif
      vec3 col = alb*(1.0-metal*0.6)*dif;
#ifndef LITE
      vec3 f0 = mix(vec3(0.04), alb*1.5+0.04, metal);
      vec3 R = reflect(-V,N); float fr = pow(1.0-nv,5.0);
      vec3 F = f0+(max(vec3(1.0-rough),f0)-f0)*fr;
      vec3 env = envBase(R)*(1.0+(1.0-rough));
      // broad soft sources in the surroundings give polished faces something to mirror
      float az = atan(R.x,R.z); float soft = 0.05+rough*0.4;
      env += uRimC*smoothstep(soft,0.0,abs(R.y-0.25)-0.06)*smoothstep(0.2,0.6,sin(az*3.0+1.0))*1.5;
      env += uKeyC*0.25*smoothstep(soft,0.0,abs(fract(az*0.8)-0.5)-0.08)*smoothstep(-0.1,0.3,R.y);
      col += env*F*ao*(1.3-rough);
      vec3 H = normalize(V+uKeyD); float sp = pow(max(dot(N,H),0.0), mix(400.0,12.0,rough))*(1.0-rough)*4.0;
      col += uKeyC*F*sp*nl*4.0;
      // rim from the glow ahead
      col += uRimC*pow(1.0-nv,4.0)*sat(dot(-V,eDir)*0.7+0.4)*ao;
#else
      col += uRimC*pow(1.0-nv,3.0)*0.3;
#endif
      col += em;
      col = clamp(col,0.0,40.0);
      gl_FragColor = vec4(air(col,vW,V,dist,uX.w), 1.0);
    }`, {
    ...sh(X.E), ...sh(X.F), ...sh(X.L), tData: o.tex || (style === 8 ? X.c2_panels : style === 9 ? X.c2_strata : null) || X.circuit,
    uTint: C(o.tint || '#ffffff'), uBodyC: C(o.bodyC || '#3a3e46'), uAlt: C(o.alt || '#ffffff'),
    uK: new THREE.Vector4(o.body ?? 1, o.edge ?? 0.3, o.pat ?? 1, o.glow ?? 3),
    uS: new THREE.Vector4(o.scale ?? 40, o.ew ?? 0.1, o.rough ?? 0.35, o.metal ?? 0.4),
    uT: new THREE.Vector4(o.flow ?? 1, o.scan ?? 0, o.depth ?? (style >= 8 ? 0.6 : 3), o.mix ?? 0.5),
    uX: new THREE.Vector4(o.stain ?? 0.25, o.up ?? 0, o.upH ?? 60, o.fogK ?? 1),
    uMove: new THREE.Vector4(...(o.move || [1, 0, 0, 0])), uGrow: new THREE.Vector4(...(o.grow || [0, 0, 0, 0])),
  }, { defines: d, side: o.side ?? THREE.FrontSide });
  return bag.own(m);
}

// Additive wire and glass layers drawn over or around constructs.
export function ghostMat(bag, X, o = {}) {
  return bag.own(shader(SVS, `${FOG} uniform vec3 uTint; uniform vec4 uK; varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec3 vA; varying vec3 vC; varying vec4 vI; varying vec3 vO;
    void main(){ vec3 V = cameraPosition-vW; float dist = length(V); V/=dist; vec3 N = normalize(vN);
      float ed; vec2 uv;
      if (vF.w<0.0){ vec3 b = vec3(vF.xy, 1.0-vF.x-vF.y); ed = min(min(b.x,b.y),b.z)*(-vF.w)*0.8; uv = vF.xy*vF.z; } else { uv = vF.xy; vec2 e = min(uv,vF.zw-uv); ed = min(e.x,e.y); }
      ed = max(ed,0.0); // multisampling can extrapolate past the edge
      float f = pow(1.0-abs(dot(N,V)),3.0);
      float c = ln(ed,uK.w)*uK.x + f*uK.y + uK.z;
      c *= 0.7+0.3*sin(vW.y*0.08+vW.z*0.03-uTime*1.5+vI.x*6.0);
      gl_FragColor = vec4(vC*uTint*c*vI.y*(1.0-fogAmt(vW,dist))*smoothstep(8.0,50.0,dist),1.0); }`,
    { ...sh(X.F), uTint: C(o.tint || '#ffffff'), uK: new THREE.Vector4(o.edge ?? 2, o.rim ?? 0.5, o.fill ?? 0.03, o.ew ?? 0.15), uMove: new THREE.Vector4(...(o.move || [1, 0, 0, 0])), uGrow: new THREE.Vector4(...(o.grow || [0, 0, 0, 0])) },
    { ...ADD, defines: o.inst === false ? {} : { INST: 1 } }));
}

// The floor of cyberspace: a dark mirror carrying the grid, with a lit causeway beneath the flight path.
export function floorMat(bag, X, o = {}) {
  const q = X.q;
  return bag.own(shader(`varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${ENV} ${FOG} uniform vec3 uC, uC2, uPulseC; uniform vec4 uG, uPulse, uH, uFloor, uMist; uniform sampler2D tRefl, tData; uniform mat4 uReflM; uniform vec4 uReflK; varying vec3 vW;
    uniform vec4 uLampP[${NLAMP}]; uniform vec3 uLampC[${NLAMP}];
    ${AIR}
    // uG: cell, strength, checker, reflection | uH: style, circuitry, lane half width, causeway
    void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec2 p = vW.xz; float s = uG.x;
      vec2 cell = floor(p/s); float r = h21(cell);
      float big = texture2D(tCloud, p*0.0012).r;
      float fade = 1.0-smoothstep(150.0,700.0,d);
      float minor = gridl(p/s, 0.004)*0.22*(0.3+big), major = gridl(p/(s*5.0), 0.0022)*0.9;
      float c = minor*fade + major;
      float chk = mod(cell.x+cell.y,2.0)*uG.z*fade;
      vec3 em = uC*(c+chk*(0.6+0.4*r));
      // nodes and travelling pulses
      vec2 nd = abs(fract(p/(s*5.0)-0.5)-0.5)*s*5.0; em += uC*exp(-length(nd)*1.8)*1.2*fade;
      float lane = floor(p.x/s); float lr = h11(lane*1.7); float run = fract(p.y*0.004+uTime*(0.3+lr*0.5)*(lr>0.5?1.0:-1.0)+lr*10.0);
      em += uC2*pow(run,60.0)*step(0.8,lr)*ln(fract(p.x/s)-0.5,0.012)*4.0*fade;
      float lane2 = floor(p.y/s); float lr2 = h11(lane2*2.3); float run2 = fract(p.x*0.004-uTime*(0.2+lr2*0.4)+lr2*10.0);
      em += uC2*pow(run2,60.0)*step(0.88,lr2)*ln(fract(p.y/s)-0.5,0.012)*3.0*fade;
      float ax = abs(p.x);
      if (uH.y>0.0){ vec3 D = texture2D(tData, p/(s*8.0)).rgb; float fl = smoothstep(0.55,0.8,texture2D(uNoise,p*0.002+uTime*0.01).r); em += uC*(D.r*(0.04+fl*0.5)+D.g*0.1)*uH.y*smoothstep(uH.z*1.2,uH.z*3.0,ax)*smoothstep(0.4,0.6,big); }
      if (uH.x>0.5 && uH.x<1.5){ vec4 h = hexc(p/s); em = uC*(smoothstep(0.48,0.5,hexd(h.xy))*0.5*(1.0-smoothstep(120.0,450.0,d))*(0.4+big) + step(0.96,h21(h.zw))*(0.5+0.5*sin(uTime+h21(h.zw)*50.0))*0.2); }
      if (uH.x>1.5 && uH.x<2.5){ vec2 g = floor(p/(s*0.25)); vec2 gf = abs(fract(p/(s*0.25))-0.5); float b = h21(floor(g/4.0)+floor(uTime*0.5)*0.1); em = em*0.6 + mix(uC,uC2,step(0.5,fract(b*7.0)))*step(0.9,b*0.6+h21(g)*0.5)*step(max(gf.x,gf.y),0.4)*0.25*(1.0-smoothstep(80.0,300.0,d)); }
      if (uH.x>2.5){ em += uC*step(0.985,r)*0.3*(0.5+0.5*sin(uTime*2.0+r*100.0)); }
      // the causeway: two rails and sparse ticks leading the eye down the corridor
      if (uH.w>0.0){ float e = ax-uH.z; float rail = ln(e,0.07)*1.2+ln(e-1.2,0.03)*0.5+exp(-abs(e)*0.6)*0.05;
        float tick = step(0.0,e)*step(e,4.0)*ln(fract(p.y/20.0)-0.5,0.006)*0.8;
        float dash = ln(p.x,0.06)*step(0.7,fract(p.y/12.0))*0.5*fade;
        em = em*mix(0.45,1.0,smoothstep(-2.0,2.0,e)) + uC*(rail+tick+dash)*uH.w; }
      if (uPulse.w>0.0){ float pr = abs(length(vW-uPulse.xyz)-(1.0-uPulse.w)*400.0); em += uPulseC*exp(-pr*0.12)*uPulse.w*(0.1+c*2.5); }
      em *= uG.y;
      float nv = max(V.y,0.0); float fr = 0.04+0.96*pow(1.0-nv,5.0);
      float smudge = texture2D(uNoise,p*0.03).r*0.6+texture2D(tCloud,p*0.01).b*0.4;
      vec3 R = reflect(-V,vec3(0.0,1.0,0.0)); vec3 refl = envBase(R);
      ${q.refl ? `if (uReflK.x>0.0){ vec4 rc = uReflM*vec4(vW,1.0); vec2 ruv = rc.xy/rc.w; float ro = (r-0.5)*0.002+(smudge-0.5)*0.008; float lod = 1.0+smudge*2.0;
        refl = textureLod(tRefl, ruv+vec2(ro,0.0), lod).rgb*0.4+textureLod(tRefl, ruv+vec2(ro,0.015), lod+1.0).rgb*0.3+textureLod(tRefl, ruv+vec2(ro,-0.015), lod+1.0).rgb*0.3; refl = min(refl,vec3(20.0)); }` : ''}
      vec3 col = refl*mix(fr,1.0,0.22)*uG.w*(0.75+0.3*r+0.3*(smudge-0.5)) + em + eBot*0.15;
      ${q.lite ? '' : `for (int i=0;i<${NLAMP};i++){ vec3 l = uLampP[i].xyz-vW; float l2 = dot(l,l), r2 = uLampP[i].w*uLampP[i].w; if (l2<r2){ float a = 1.0-l2/r2; col += uLampC[i]*a*a/(l2+r2*0.04)*0.05; } }`}
      gl_FragColor = vec4(air(col,vW,V,d,1.0),1.0); }`,
    { ...sh(X.E), ...sh(X.F), ...sh(X.L), uC: C(o.c), uC2: C(o.c2 || o.c), uG: new THREE.Vector4(o.s ?? 10, o.k ?? 0.5, o.check ?? 0.03, o.refl ?? 0.8), uH: new THREE.Vector4(o.style ?? 0, o.circ ?? 0.4, o.lane ?? 20, o.way ?? 0.8),
      tRefl: share(U.uRefl), uReflM: share(U.uReflM), uReflK: share(U.uReflK), tData: X.circuit }));
}

// A transparent lattice hanging in space.
export function latticeMat(bag, X, o = {}) {
  return bag.own(shader(`varying vec3 vW; varying vec2 vP; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${FOG} uniform vec3 uC; uniform vec4 uG; varying vec3 vW; varying vec2 vP;
    void main(){ float d = length(cameraPosition-vW); vec2 p = uG.w>0.5 ? vW.xz : vP; float s = uG.x;
      float c = gridl(p/s,0.005)*0.6+gridl(p/(s*4.0),0.003)*1.0; vec2 cell = floor(p/s); c += mod(cell.x+cell.y,2.0)*uG.z;
      c *= 0.2+1.2*smoothstep(0.3,0.75,texture2D(uNoise,p*0.0012+uTime*0.004).r);
      gl_FragColor = vec4(uC*c*uG.y*(1.0-fogAmt(vW,d))*smoothstep(10.0,80.0,d)*(1.0-smoothstep(500.0,1300.0,d)),1.0); }`, { ...sh(X.F), uC: C(o.c), uG: new THREE.Vector4(o.s ?? 20, o.k ?? 0.3, o.check ?? 0.02, o.world === false ? 0 : 1) }, ADD));
}

// A wall of intrusion countermeasures with one way through. Dark panes with lit seams, densest around the opening.
export function iceMat(bag, X, color, o = {}) {
  return bag.own(shader(`varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `uniform vec3 uC, uH; uniform vec4 uA; uniform sampler2D tData, tCrack; varying vec2 vP; varying vec3 vW; // uA: alpha, flash, open, style
    void main(){ vec2 q = vP-uH.xy; float r = length(q); float d = r-uH.z; if (d<0.0) discard;
      float dist = length(cameraPosition-vW);
      vec4 h = hexc(vP/3.6); float e = hexd(h.xy); float id = h21(h.zw);
      float line = smoothstep(0.465,0.5,e);
      float wave = pow(0.5+0.5*sin(r*0.2-uTime*3.0+id*1.5),10.0);
      float on = step(0.86, fract(id*7.0+floor(uTime*1.2+id*4.0)*0.618));
      vec3 D = texture2D(tData, vP/40.0).rgb;
      float nearH = exp(-d*0.06);
      float c = 0.02 + line*(0.18+nearH*0.5+wave*0.7) + on*0.12*(0.4+D.g*2.0) + D.r*0.12*nearH;
      float pane = 0.25+id*0.25;
      if (uA.w>0.5){ vec3 K = texture2D(tCrack, vP/50.0).rgb; c = 0.02+K.r*(0.35+nearH*0.6+wave*0.8)+K.g*0.06*on; pane = 0.2+K.g*0.3; }
      float ang = atan(q.y,q.x);
      c += (exp(-d*2.0)*2.2 + exp(-d*0.3)*0.25)*mix(0.4,1.0,smoothstep(15.0,50.0,dist));
      c += ln(d-1.4,0.07)*step(0.5,fract(ang*3.8197+uTime*0.4))*1.6;
      float out_ = 1.0-smoothstep(25.0,70.0,length(vP*vec2(0.8,1.2)));
      float brk = uA.z>0.0 ? step(uA.z*1.2, id*0.6+sat(d/60.0)*0.6) : 1.0;
      float k = out_*brk*uA.x;
      // premultiplied: the panes dim what lies behind while the seams add light
      gl_FragColor = vec4(uC*c*k*(1.0+uA.y*1.2), sat(pane*k)); }`, { uC: C(color), uH: new THREE.Vector3(), uA: new THREE.Vector4(1, 0, 0, o.style || 0), tData: X.circuit, tCrack: X.cracks },
    { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
}

// The seal across a locked gate.
export function lockMat(bag, X, color) {
  return bag.own(shader(`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    `uniform vec3 uC; uniform vec2 uS; uniform sampler2D tCrack; varying vec2 vP; // damage, flash
    void main(){ float r = length(vP); if (r>1.0) discard; float a = atan(vP.y,vP.x)/6.2832;
      vec4 h = hexc(vP*5.0); float c = 0.08+smoothstep(0.44,0.5,hexd(h.xy))*0.4;
      c += ln(r-0.78,0.025)*step(fract(a+0.25), 1.0-uS.x)*2.5 + ln(r-0.78,0.006)*0.4;
      c += ln(r-0.45,0.012)*step(0.5,fract(a*8.0-uTime*0.6))*1.5;
      vec2 p = abs(rot(0.785)*vP); c += (1.0-smoothstep(0.02,0.035,min(p.x,p.y)))*step(r,0.25)*1.8;
      float k = texture2D(tCrack, vP*0.5+0.5).r; c += k*uS.x*3.0;
      gl_FragColor = vec4(mix(uC,vec3(1.0),k*uS.x*0.5)*(c+uS.y*0.8), 0.45); }`, { uC: C(color), uS: new THREE.Vector2(), tCrack: X.cracks },
    { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
}

// Flat panels carrying a sigil from the glyph atlas (mode 0) or a restless media feed (mode 1).
// aI: seed, brightness, phase, motion. The panel is a unit quad in xy.
export function panelMat(bag, X, o = {}) {
  return bag.own(shader(`attribute vec4 aI; uniform float uTime; uniform vec4 uMove; varying vec2 vQ; varying vec3 vC; varying vec4 vI; varying vec3 vW;
    void main(){ vQ = position.xy; vC = instanceColor; vI = aI; vec3 p = position;
      float t = uTime*uMove.x+aI.z*6.2832;
      float a = sin(t)*uMove.y*aI.w + (uMove.z>0.0 ? floor(t*uMove.z)*1.5708+smoothstep(0.0,0.3,fract(t*uMove.z))*1.5708 : 0.0)*step(0.01,aI.w);
      mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); p.xz = R*p.xz;
      vec4 w = modelMatrix*instanceMatrix*vec4(p,1.0); w.y += sin(t*0.7)*uMove.w*aI.w; vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${FOG} uniform sampler2D tG; uniform vec4 uK; varying vec2 vQ; varying vec3 vC; varying vec4 vI; varying vec3 vW;
    void main(){ float d = length(cameraPosition-vW); vec2 q = vQ*0.5+0.5; vec3 c;
      if (uK.y<0.5){ float i = floor(vI.x*16.0); vec2 cell = vec2(mod(i,4.0), floor(i/4.0));
        vec3 g = texture2D(tG, (cell+vec2(q.x,1.0-q.y))/4.0).rgb;
        float fl = 0.75+0.25*sin(uTime*(2.0+vI.x*5.0)+vI.z*40.0); fl *= 0.6+0.4*step(0.04,fract(uTime*0.3+vI.z*7.0));
        c = vC*(g.r*2.0+g.g*0.6+g.b*0.25)*fl + vec3(g.r*0.4); }
      else { vec2 e = abs(vQ); float fr = smoothstep(0.93,0.96,max(e.x,e.y));
        float kind = fract(vI.x*7.31); float t = uTime*(0.5+vI.x)+vI.z*20.0; float v;
        if (kind<0.3){ vec2 g = floor(q*vec2(12.0,18.0)); v = step(0.55,h21(g+floor(t*2.0)))*(0.3+h21(g*1.3)); }
        else if (kind<0.55){ v = 0.5+0.5*sin(length(vQ)*14.0-t*4.0); v = smoothstep(0.6,1.0,v); }
        else if (kind<0.8){ float row = floor(q.y*22.0-t*2.0); v = step(h21(vec2(floor(q.x*16.0),row)),0.6)*step(q.x,0.3+h11(row)*0.6)*step(0.35,fract(q.y*22.0-t*2.0)); }
        else { v = smoothstep(0.4,0.7,texture2D(uNoise,q*0.3+vec2(vI.x,t*0.05)).r); }
        c = mix(vC, hue(fract(vI.x+q.y*0.3+t*0.05)), uK.z)*(v*0.5+0.06)*(0.8+0.2*sin(q.y*200.0)) + vC*fr*1.5; }
      gl_FragColor = vec4(c*uK.x*vI.y*(1.0-fogAmt(vW,d))*smoothstep(4.0,25.0,d),1.0); }`,
    { ...sh(X.F), tG: o.tex || X.circuit, uK: new THREE.Vector4(o.k ?? 1, o.mode || 0, o.mix || 0, 0), uMove: new THREE.Vector4(...(o.move || [1, 0, 0, 0])) }, ADD));
}

// Spiral arms of military systems, far off in the void.
export function galaxy(bag, X, { r = 500, n = 3000, c = '#c0d0ff', c2 = '#6080ff', k = 1, arms = 3, rnd } = {}) {
  const g = bag.own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), gs = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  for (let i = 0; i < n; i++) {
    const core = i < n * 0.15, t = core ? rnd() * 0.15 : Math.pow(rnd(), 0.8), a = (i % arms) / arms * 6.283 + t * 7 + gs() * 0.5 * (1.2 - t), rr = (0.04 + t) * r;
    const sp = r * (core ? 0.12 : 0.03 + 0.07 * t);
    A.set([Math.cos(a) * rr + gs() * sp, gs() * sp * (core ? 0.6 : 0.25), Math.sin(a) * rr + gs() * sp, rnd()], i * 4);
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const m = bag.own(shader(`attribute vec4 aA; uniform float uTime, uR; uniform vec3 uA, uB; varying vec3 vC; varying vec2 vQ;
    void main(){ float t = length(aA.xz)/uR; float an = uTime*0.02*(1.3-t); mat2 R = mat2(cos(an),-sin(an),sin(an),cos(an));
      vec3 p = aA.xyz; p.xz = R*p.xz; vec4 mv = modelViewMatrix*vec4(p,1.0);
      float big = step(0.93,aA.w); float s = uR*mix(0.004+0.006*fract(aA.w*13.0), 0.09, big);
      vC = mix(uA,uB,sat_(t))*mix(1.5*(0.6+0.4*sin(uTime*2.0+aA.w*300.0)), 0.05, big); vQ = position.xy;
      mv.xy += position.xy*s; gl_Position = projectionMatrix*mv; }`.replace('uniform float uTime', 'float sat_(float x){return clamp(x,0.0,1.0);} uniform float uTime'),
    `uniform float uK; varying vec3 vC; varying vec2 vQ; void main(){ float a = max(1.0-length(vQ),0.0); gl_FragColor = vec4(vC*a*a*uK,1.0); }`,
    { uR: r, uA: C(c), uB: C(c2), uK: k }, ADD));
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; return o;
}

// A dome of ice seen from inside, or a shell seen from outside.
export function domeMat(bag, X, o = {}) {
  return bag.own(shader(`varying vec3 vL; varying vec3 vW; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `uniform vec3 uC, uC2; uniform vec4 uK; uniform sampler2D tData; varying vec3 vL; varying vec3 vW;
    void main(){ vec3 d = normalize(vL); vec3 V = normalize(cameraPosition-vW); float f = abs(dot(d,V));
      vec2 p = vec2(atan(d.z,d.x)*0.15915, asin(clamp(d.y,-1.0,1.0))*0.3183)*vec2(uK.y,uK.y*0.5);
      vec4 h = hexc(p); float e = smoothstep(0.45,0.5,hexd(h.xy)); float r = h21(h.zw);
      float w = pow(0.5+0.5*sin(d.y*8.0+uTime*0.8+r*1.5),10.0);
      vec3 D = texture2D(tData, p*0.15).rgb;
      float rim = uK.w>0.5 ? pow(1.0-f,3.0) : 0.15+0.5*(1.0-abs(d.y));
      float c = (e*(0.2+w*0.8)+step(0.93,r)*0.1*(0.5+0.5*sin(uTime+r*90.0))+D.r*0.12)*rim + (uK.w>0.5?rim*0.35+0.01:0.0);
      gl_FragColor = vec4(mix(uC,uC2,sat(w+r*0.3))*c*uK.x,1.0); }`,
    { uC: C(o.c), uC2: C(o.c2 || o.c), uK: new THREE.Vector4(o.k ?? 1, o.n ?? 60, 0, o.outside ? 1 : 0), tData: o.tex || X.circuit }, { ...ADD, side: o.outside ? THREE.FrontSide : THREE.BackSide }));
}

// A seething mass of darkness.
export function shadowMat(bag, X, o = {}) {
  return bag.own(shader(`uniform float uTime, uAmp; varying vec3 vL; varying vec3 vN; varying vec3 vW;
    float w(vec3 p){ return sin(p.x*3.1+uTime*1.3)*sin(p.y*2.7-uTime*1.1)*sin(p.z*3.3+uTime*0.9)+0.5*sin(p.x*7.0-uTime*2.0+p.y*5.0)*sin(p.z*6.0+uTime*1.7); }
    void main(){ vec3 n = normalize(position); vL = n; vec3 p = position*(1.0+w(n)*uAmp); vec4 q = modelMatrix*vec4(p,1.0); vW = q.xyz; vN = normalize(mat3(modelMatrix)*n); gl_Position = projectionMatrix*viewMatrix*q; }`,
    `uniform vec3 uC; uniform float uK; uniform sampler2D tC; varying vec3 vL; varying vec3 vN; varying vec3 vW;
    void main(){ vec3 V = normalize(cameraPosition-vW); float f = 1.0-sat(dot(normalize(vN),V));
      vec3 n = texture2D(tC, vL.xy*0.6+uTime*0.03).rgb*0.5+texture2D(tC, vL.zy*0.9-uTime*0.04).rgb*0.5;
      float c = pow(f,3.0)*2.0 + n.g*n.g*pow(f,1.5)*3.0 + smoothstep(0.6,0.8,n.g)*0.3*f;
      gl_FragColor = vec4(uC*c*uK,1.0); }`, { uC: C(o.c || '#3050ff'), uK: o.k ?? 1, uAmp: o.amp ?? 0.12, tC: X.E.tCloud.value }));
}
