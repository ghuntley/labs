// Shaders of cyberspace: the void, data constructs, the mirrored floor and walls of ice.
import * as THREE from '../three.js';
import { U } from '../materials.js';
import { C, shader, share, ADD, FOG } from './common.js';

// The void behind everything. Shared by the sky and by every reflective surface.
export const ENV = `
uniform vec3 eTop, eHor, eBot, eGlow, eGlow2, eDir; uniform vec4 eP; // nebula, horizon sharpness, stars, aurora
uniform sampler2D tCloud;
vec3 envBase(vec3 d){
  float h = d.y; vec3 c = h>0.0 ? mix(eHor, eTop, pow(sat(h),0.45)) : mix(eHor, eBot, pow(sat(-h*1.5),0.5));
  c += eHor*exp(-abs(h)*eP.y)*0.8;
  float g = sat(dot(d,eDir)); c += eGlow*(pow(g,5.0)*0.5+pow(g,40.0)*1.5);
  return c; }
`;
export function envU(o) {
  return { eTop: { value: C(o.top, o.k ?? 1) }, eHor: { value: C(o.hor, o.k ?? 1) }, eBot: { value: C(o.bot ?? o.top, o.k ?? 1) }, eGlow: { value: C(o.glow ?? '#000000', o.gk ?? 1) }, eGlow2: { value: C(o.glow2 ?? o.hor, o.g2k ?? 1) },
    eDir: { value: new THREE.Vector3(...(o.dir || [0, 0.1, -1])).normalize() }, eP: { value: new THREE.Vector4(o.neb ?? 1, o.sharp ?? 14, o.stars ?? 1, o.aurora ?? 0) }, tCloud: { value: o.cloud }, eNeb: { value: C(o.nebc ?? o.hor, o.nk ?? 1) } };
}

export function voidSky(bag, E, q) {
  const m = bag.own(shader(`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
    `${ENV} varying vec3 vD; uniform vec3 eNeb;
    void main(){ vec3 d = normalize(vD); vec3 c = envBase(d); float h = abs(d.y);
      vec2 p = d.xz/(h+0.12);
      vec3 n = texture2D(tCloud, p*0.035+uTime*0.0008).rgb;
      ${q.lite ? '' : `vec3 n2 = texture2D(tCloud, p*0.11+n.r*0.2-uTime*0.001).rgb; n = n*0.65+n2*0.35;`}
      float neb = smoothstep(0.35,0.85,n.r)*eP.x;
      c += eNeb*neb*(0.4+n.b)*smoothstep(0.0,0.25,h+0.05);
      c += eGlow2*n.g*n.g*eP.x*0.8*smoothstep(0.02,0.3,h);
      if (eP.w>0.0 && d.y>0.0){ float a = atan(d.z,d.x); float w = texture2D(tCloud, vec2(a*0.6+uTime*0.004, 0.3)).r; float cur = texture2D(tCloud, vec2(a*3.0+w, uTime*0.01)).b;
        float band = exp(-pow(abs(d.y-0.18-w*0.25)*7.0,2.0)); c += mix(eGlow2,eGlow,cur)*band*cur*eP.w*2.0; }
      if (eP.z>0.0){ vec3 s = d*160.0; vec3 id = floor(s); float r = h31(id); vec3 f = fract(s)-0.5;
        c += mix(eGlow2,vec3(1.0),0.5)*step(0.985,r)*(1.0-smoothstep(0.1,0.4,max(abs(f.x),max(abs(f.y),abs(f.z)))))*(0.4+0.6*sin(uTime*1.5+r*900.0))*eP.z*2.5; }
      gl_FragColor = vec4(c,1.0); }`, sh(E), { side: THREE.BackSide, depthWrite: false }));
  const o = new THREE.Mesh(bag.own(new THREE.SphereGeometry(10, 32, 16)), m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
export const sh = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, share(v)]));

// Lighting shared by the constructs of a course.
export function lightU(o = {}) {
  return { uKeyD: { value: new THREE.Vector3(...(o.key || [0.4, 0.8, 0.4])).normalize() }, uKeyC: { value: C(o.keyC || '#ffffff', o.keyK ?? 1) }, uAmbT: { value: C(o.top || '#404860', o.ambK ?? 1) }, uAmbB: { value: C(o.bot || '#101018', o.ambK ?? 1) },
    uFloor: { value: new THREE.Vector4(o.floor ?? -30, o.bounce ?? 0.5, o.fall ?? 30, 0) }, uPulse: { value: new THREE.Vector4(0, 0, 0, 0) }, uPulseC: { value: C('#ffffff') } };
}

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

// o: style 0 circuitry, 1 windows, 2 glass with inner depth, 3 obsidian, 4 pixels, 5 frosted, 6 crystal, 7 flowing bands
export function dataMat(bag, X, o = {}) {
  const q = X.q, style = o.style ?? 0;
  const d = { STYLE: style }; if (o.inst !== false) d.INST = 1; if (q.lite) d.LITE = 1; else if (q.detail > 1) d.HIGH = 1;
  const m = shader(SVS, `${ENV} ${FOG}
    uniform sampler2D tData; uniform vec3 uKeyD, uKeyC, uAmbT, uAmbB, uTint, uBodyC, uPulseC, uAlt;
    uniform vec4 uFloor, uPulse, uK, uS, uT; // uK: body, edge, pattern, glow | uS: scale, edge width, rough, metal | uT: flow speed, scan, inner depth, alt mix
    varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec3 vA; varying vec3 vC; varying vec4 vI; varying vec3 vO;
    void main(){
      vec3 V = cameraPosition-vW; float dist = length(V); V/=dist; vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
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
      float ew = uS.y; float edge = (1.0-smoothstep(ew, ew+px*1.5, ed))*clamp(ew*2.5/px,0.12,1.0);
      float halo = exp(-ed/(ew*6.0+0.05))*clamp(ew*12.0/px,0.2,1.0);
      vec2 st = uv/uS.x + h22(vec2(seed*91.0, floor(fw.x)));
      float near = 1.0-smoothstep(250.0,900.0,dist);
      float ao = sat(vA.x); float rough = uS.z, metal = uS.w;
      vec3 body = uBodyC; vec3 em = vec3(0.0);
      float t = uTime*uT.x;
      float scan = uT.y>0.0 ? smoothstep(0.92,1.0,fract(vW.y*0.006-uTime*0.12+vI.x))*uT.y : 0.0;
      float hgt = vW.y-uFloor.x;
#if STYLE==0 || STYLE==3
      vec3 D = texture2D(tData, st).rgb;
      #ifdef HIGH
      // relief: the panelling stands proud of the traces
      vec2 so = st - vt*0.012*(1.0-D.b); D = texture2D(tData, so).rgb; st = so;
      float hx = texture2D(tData, st+vec2(0.002,0.0)).b-D.b, hy = texture2D(tData, st+vec2(0.0,0.002)).b-D.b;
      N = normalize(N - (T*hx+B*hy)*2.5*near);
      #endif
      float flow = texture2D(uNoise, st*0.35+vec2(0.0,t*0.05)).r; float pulse = smoothstep(0.55,0.75,flow);
      float blink = step(0.35, fract(D.g*13.7+floor(uTime*(0.5+D.g*2.0))*0.37));
      body *= 0.5+D.b; rough = mix(rough*1.6, rough, D.b); ao *= 0.55+0.45*smoothstep(0.0,0.4,D.b);
      #if STYLE==0
      em += tint*(D.r*(0.12+pulse*1.6) + D.g*blink*0.9)*uK.z;
      #else
      em += tint*(D.r*pulse*pulse*1.5 + D.g*step(0.93,fract(D.g*7.1+uTime*0.05))*1.5)*uK.z;
      #endif
#elif STYLE==1
      vec3 D = texture2D(tData, uv/uS.x*vec2(1.0,1.0)+floor(h22(vec2(seed,3.0))*8.0)/8.0).rgb;
      float fl = 0.75+0.25*sin(uTime*2.0+D.g*40.0);
      float colm = smoothstep(0.7,1.0,fract(h11(floor(st.x*8.0))*7.0+vW.y*0.01-t*0.2));
      em += mix(tint,uAlt,step(0.8,fract(D.g*5.3))*uT.w)*(D.g*fl*1.6 + D.r*0.03 + D.b*(0.06+colm*0.7))*uK.z;
      body *= 0.6+0.6*D.b; rough = mix(rough, 0.08, D.r);
#elif STYLE==2
      // layers of circuitry seen through smoked glass
      vec3 D0 = texture2D(tData, st).rgb; em += tint*D0.r*0.35*uK.z;
      #ifndef LITE
      for (int i=1;i<=3;i++){ float z = float(i)*uT.z; vec2 s2 = st*0.7 - vt*z/uS.x + float(i)*0.31;
        vec3 D = texture2D(tData, s2+vec2(t*0.01*float(i),0.0)).rgb; float k = 1.0/(1.0+float(i)*0.8);
        em += mix(tint,uAlt,float(i)/3.0*uT.w)*(D.g*1.2+D.r*0.5*(0.5+0.5*sin(t*2.0+D.b*9.0)))*k*uK.z; }
      #else
      em += tint*D0.g*0.8*uK.z;
      #endif
      em += tint*0.03*uK.z;
#elif STYLE==4
      vec2 g = uv/uS.x; vec2 id = floor(g), f = fract(g); float r = h21(id+seed*17.0);
      float big = h21(floor(g/4.0)+floor(t*0.5+r*0.2)*0.13+seed);
      float on = step(0.62, big*0.75+r*0.45); float cellm = (1.0-smoothstep(0.38,0.5,max(abs(f.x-0.5),abs(f.y-0.5))));
      cellm = mix(cellm, 0.6, sat(fwidth(g.x)*1.5));
      vec3 rc = mix(tint, hue(fract(vW.y*0.012+vW.z*0.004+big*0.25+t*0.03+seed*0.3)), uT.w);
      float sweep = 0.5+1.0*smoothstep(0.7,1.0,sin(vW.z*0.05+vW.y*0.08-t*2.0)*0.5+0.5);
      em += rc*rc*on*cellm*(0.15+1.1*r*r)*sweep*uK.z + rc*rc*0.04*cellm;
      body *= 0.5+cellm;
#elif STYLE==5
      // frosted glass with slow shapes moving inside
      vec2 s2 = uv/uS.x - vt*uT.z/uS.x;
      float a = texture2D(tCloud, s2*0.5+vec2(t*0.02,t*0.013)+seed).r, b = texture2D(tCloud, s2*1.3-vt*uT.z/uS.x*1.5-vec2(t*0.03,0.0)).b;
      float inner = pow(sat(dot(N,V)),1.5);
      float rimf = pow(1.0-sat(dot(N,V)),3.0);
      em += tint*(0.12+inner*inner*1.3)*(0.6+0.8*a)*(1.0-0.45*smoothstep(0.5,0.75,b)*uT.w)*uK.z;
      em += mix(tint,vec3(1.0),0.3)*rimf*0.7*uK.z;
      em += tint*gridl(uv/(uS.x*0.5),0.008)*0.12*uK.z;
#elif STYLE==6
      vec3 D = texture2D(tData, st).rgb; vec3 D2 = texture2D(tData, st*0.6-vt*uT.z/uS.x).rgb;
      float facet = h21(floor(N.xz*7.0+N.y*3.0)+seed);
      em += tint*(D.r*0.8 + D2.r*0.6 + D2.g*0.25 + facet*0.25)*(0.6+0.4*sin(t+facet*20.0))*uK.z;
      em += mix(tint,uAlt,uT.w)*pow(sat(1.0-hgt/uFloor.z),2.0)*0.6*uK.z;
      body *= 0.5+facet;
#else
      float s = uv.y/uS.x; float lane = floor(uv.x/max(fw.x,0.01)*6.0); float r = h11(lane+seed*31.0);
      float run = fract(s*0.1*(0.5+r)-t*(0.2+r*0.3)+r*9.0);
      vec3 pc = hue(fract(s*0.02+t*0.05+r*0.3)); pc = mix(tint, pc*pc, uT.w);
      float lanes = (1.0-smoothstep(0.3,0.5,abs(fract(uv.x/max(fw.x,0.01)*6.0)-0.5)));
      em += pc*(pow(run,8.0)*2.2*lanes + 0.04 + gridl(vec2(uv.x,uv.y)/(uS.x*0.5),0.015)*0.15)*uK.z;
#endif
      // light runs along the edges unevenly, so that forms read as built things and not as wireframes
      float erun = 0.45+0.9*smoothstep(0.35,0.7,texture2D(uNoise, (vW.xy+vW.z*0.7)*0.004+vec2(0.0,uTime*0.01)).g);
      em += tint*(edge*uK.y*0.75 + halo*uK.y*0.08)*erun;
      em += tint*max(vA.y,0.0)*uK.w*0.7;
      em += tint*scan*(0.3+edge);
      em *= vI.y*mix(1.0,0.55,smoothstep(150.0,1000.0,dist));
      // a ring of light running out from the player's successes
      if (uPulse.w>0.0){ float pr = abs(length(vW-uPulse.xyz)-(1.0-uPulse.w)*400.0); em += uPulseC*exp(-pr*0.08)*uPulse.w*(0.5+edge*3.0); }

#ifndef LITE
      // micro-bevel: the normal rolls over toward each edge and catches the light
      if (vF.w>0.0){ float bw = max(ew*2.5, px*1.5); vec2 lo = uv, hi = fw-uv;
        vec2 bv = vec2(sat(1.0-hi.x/bw)-sat(1.0-lo.x/bw), sat(1.0-hi.y/bw)-sat(1.0-lo.y/bw));
        N = normalize(N+(T*bv.x+B*bv.y)*0.9); }
#endif
      float nv = max(dot(N,V),1e-3);
      vec3 alb = body*mix(vec3(1.0),tint,0.5)*uK.x;
      vec3 amb = mix(uAmbB,uAmbT,N.y*0.5+0.5);
      // light thrown back up off the floor
      amb += tint*uFloor.y*exp(-max(hgt,0.0)/uFloor.z)*(0.6-0.4*N.y);
      float nl = max(dot(N,uKeyD),0.0);
      vec3 col = alb*(1.0-metal*0.7)*(amb*ao+uKeyC*nl*ao);
#ifndef LITE
      vec3 f0 = mix(vec3(0.04), alb*2.0+0.04, metal);
      vec3 R = reflect(-V,N); float fr = pow(1.0-nv,5.0);
      vec3 F = f0+(max(vec3(1.0-rough),f0)-f0)*fr;
      vec3 env = envBase(R)*(1.0+ (1.0-rough)); 
      env += tint*0.15*exp(-abs(R.y)*6.0);
      col += env*F*ao*(1.5-rough);
      vec3 H = normalize(V+uKeyD); float sp = pow(max(dot(N,H),0.0), mix(400.0,12.0,rough))*(1.0-rough)*4.0;
      col += uKeyC*F*sp*nl*4.0;
      col += tint*pow(1.0-nv,4.0)*0.25*uK.y;
#endif
      col += em;
      col = clamp(col,0.0,40.0);
      gl_FragColor = vec4(mix(col, fogCol(-V), fogAmt(vW,dist)*(uFloor.w>0.0?uFloor.w:1.0)), 1.0);
    }`, {
    ...sh(X.E), ...sh(X.F), ...sh(X.L), tData: o.tex || X.circuit,
    uTint: C(o.tint || '#ffffff'), uBodyC: C(o.bodyC || '#30343c'), uAlt: C(o.alt || '#ffffff'),
    uK: new THREE.Vector4(o.body ?? 1, o.edge ?? 1.5, o.pat ?? 1, o.glow ?? 3),
    uS: new THREE.Vector4(o.scale ?? 24, o.ew ?? 0.12, o.rough ?? 0.3, o.metal ?? 0.6),
    uT: new THREE.Vector4(o.flow ?? 1, o.scan ?? 0, o.depth ?? 3, o.mix ?? 0.5),
    uMove: new THREE.Vector4(...(o.move || [1, 0, 0, 0])), uGrow: new THREE.Vector4(...(o.grow || [0, 0, 0, 0])),
  }, { defines: d, side: o.side ?? THREE.FrontSide });
  if (o.fogK) m.uniforms.uFloor = { value: X.L.uFloor.value.clone().setW(o.fogK) };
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
      float c = ln(ed,uK.w)*uK.x + f*uK.y + uK.z + gridl(uv/uK.w*0.02,0.01)*0.15*uK.x;
      c *= 0.75+0.25*sin(vW.y*0.3-uTime*3.0+vI.x*6.0);
      gl_FragColor = vec4(vC*uTint*c*vI.y*(1.0-fogAmt(vW,dist)),1.0); }`,
    { ...sh(X.F), uTint: C(o.tint || '#ffffff'), uK: new THREE.Vector4(o.edge ?? 2, o.rim ?? 0.5, o.fill ?? 0.03, o.ew ?? 0.15), uMove: new THREE.Vector4(...(o.move || [1, 0, 0, 0])), uGrow: new THREE.Vector4(...(o.grow || [0, 0, 0, 0])) },
    { ...ADD, defines: o.inst === false ? {} : { INST: 1 } }));
}

// The floor of cyberspace: a dark mirror carrying the grid.
export function floorMat(bag, X, o = {}) {
  const q = X.q;
  return bag.own(shader(`varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${ENV} ${FOG} uniform vec3 uC, uC2, uPulseC; uniform vec4 uG, uPulse, uH; uniform sampler2D tRefl, tData; uniform mat4 uReflM; uniform vec4 uReflK; varying vec3 vW;
    // uG: cell, strength, checker, reflection | uH: style, circuitry, lane half width, opacity
    void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec2 p = vW.xz; float s = uG.x;
      vec2 cell = floor(p/s); float r = h21(cell);
      float c = gridl(p/s, 0.005)*0.4 + gridl(p/(s*5.0), 0.003)*1.2;
      float chk = mod(cell.x+cell.y,2.0)*uG.z;
      vec3 em = uC*(c+chk*(0.6+0.4*r));
      // nodes and travelling pulses
      vec2 nd = abs(fract(p/(s*5.0)-0.5)-0.5)*s*5.0; em += uC*exp(-length(nd)*1.5)*1.5;
      float lane = floor(p.x/s); float lr = h11(lane*1.7); float run = fract(p.y*0.004+uTime*(0.3+lr*0.5)*(lr>0.5?1.0:-1.0)+lr*10.0);
      em += uC2*pow(run,40.0)*step(0.6,lr)*ln(fract(p.x/s)-0.5,0.02)*4.0*(1.0-smoothstep(300.0,900.0,d));
      float lane2 = floor(p.y/s); float lr2 = h11(lane2*2.3); float run2 = fract(p.x*0.004-uTime*(0.2+lr2*0.4)+lr2*10.0);
      em += uC2*pow(run2,40.0)*step(0.75,lr2)*ln(fract(p.y/s)-0.5,0.02)*3.0*(1.0-smoothstep(300.0,900.0,d));
      if (uH.y>0.0){ vec3 D = texture2D(tData, p/(s*6.0)).rgb; float fl = smoothstep(0.5,0.8,texture2D(uNoise,p*0.002+uTime*0.01).r); em += uC*(D.r*(0.05+fl*0.5)+D.g*0.15)*uH.y*smoothstep(uH.z*0.5,uH.z*2.0,abs(p.x)+uH.z*0.6); }
      if (uH.x>0.5 && uH.x<1.5){ vec4 h = hexc(p/s); em = uC*(smoothstep(0.475,0.5,hexd(h.xy))*0.6*(1.0-smoothstep(150.0,500.0,d)) + step(0.92,h21(h.zw))*(0.5+0.5*sin(uTime+h21(h.zw)*50.0))*0.3); }
      if (uH.x>1.5 && uH.x<2.5){ vec2 g = floor(p/(s*0.25)); vec2 gf = abs(fract(p/(s*0.25))-0.5); float b = h21(floor(g/4.0)+floor(uTime*0.5)*0.1); vec3 rc = hue(fract(b*0.3+p.y*0.003)); em = em*0.5 + rc*rc*step(0.8,b*0.6+h21(g)*0.5)*step(max(gf.x,gf.y),0.4)*0.3*(1.0-smoothstep(100.0,400.0,d)); }
      if (uH.x>2.5){ em += uC*step(0.97,r)*0.4*(0.5+0.5*sin(uTime*2.0+r*100.0)); }
      // ripples spreading from beneath the craft
      float rr = length(p-cameraPosition.xz+vec2(0.0,10.0)); em += uC*exp(-abs(fract(rr*0.01-uTime*0.25)-0.5)*30.0)*0.25*exp(-rr*0.006)*(0.3+c*2.0);
      if (uPulse.w>0.0){ float pr = abs(length(vW-uPulse.xyz)-(1.0-uPulse.w)*400.0); em += uPulseC*exp(-pr*0.1)*uPulse.w*(0.3+c*3.0); }
      em *= uG.y;
      float nv = max(V.y,0.0); float fr = 0.03+0.97*pow(1.0-nv,5.0);
      vec3 R = reflect(-V,vec3(0.0,1.0,0.0)); vec3 refl = envBase(R);
      ${q.refl ? `if (uReflK.x>0.0){ vec4 rc = uReflM*vec4(vW,1.0); vec2 ruv = rc.xy/rc.w; float ro = (r-0.5)*0.004+ (texture2D(uNoise,p*0.05).r-0.5)*0.006;
        refl = textureLod(tRefl, ruv+vec2(ro,0.0), 1.5).rgb*0.5+textureLod(tRefl, ruv+vec2(ro,0.012), 2.5).rgb*0.25+textureLod(tRefl, ruv+vec2(ro,-0.012), 2.5).rgb*0.25; refl = min(refl,vec3(20.0)); }` : ''}
      vec3 col = refl*mix(fr,1.0,0.25)*uG.w*(0.7+0.5*r) + em + eBot*0.2;
      float fa = fogAmt(vW,d);
      gl_FragColor = vec4(mix(col,fogCol(-V),fa),1.0); }`,
    { ...sh(X.E), ...sh(X.F), uPulse: share(X.L.uPulse), uPulseC: share(X.L.uPulseC), uC: C(o.c), uC2: C(o.c2 || o.c), uG: new THREE.Vector4(o.s ?? 10, o.k ?? 0.6, o.check ?? 0.04, o.refl ?? 0.8), uH: new THREE.Vector4(o.style ?? 0, o.circ ?? 0.5, o.lane ?? 20, 1),
      tRefl: share(U.uRefl), uReflM: share(U.uReflM), uReflK: share(U.uReflK), tData: X.circuit }));
}

// A transparent lattice hanging in space.
export function latticeMat(bag, X, o = {}) {
  return bag.own(shader(`varying vec3 vW; varying vec2 vP; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${FOG} uniform vec3 uC; uniform vec4 uG; varying vec3 vW; varying vec2 vP;
    void main(){ float d = length(cameraPosition-vW); vec2 p = uG.w>0.5 ? vW.xz : vP; float s = uG.x;
      float c = gridl(p/s,0.008)*0.5+gridl(p/(s*4.0),0.004)*1.2; vec2 cell = floor(p/s); c += mod(cell.x+cell.y,2.0)*uG.z;
      c *= 0.6+0.8*texture2D(uNoise,p*0.0015+uTime*0.005).r;
      gl_FragColor = vec4(uC*c*uG.y*(1.0-fogAmt(vW,d))*smoothstep(10.0,80.0,d),1.0); }`, { ...sh(X.F), uC: C(o.c), uG: new THREE.Vector4(o.s ?? 20, o.k ?? 0.3, o.check ?? 0.02, o.world === false ? 0 : 1) }, ADD));
}

// A wall of intrusion countermeasures with one way through.
export function iceMat(bag, X, color, o = {}) {
  return bag.own(shader(`varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `uniform vec3 uC, uH; uniform vec4 uA; uniform sampler2D tData, tCrack; varying vec2 vP; varying vec3 vW; // uA: alpha, flash, open, style
    void main(){ vec2 q = vP-uH.xy; float r = length(q); float d = r-uH.z; if (d<0.0) discard;
      float dist = length(cameraPosition-vW);
      vec4 h = hexc(vP/3.2); float e = hexd(h.xy); float id = h21(h.zw);
      float line = smoothstep(0.44,0.5,e);
      vec4 h2 = hexc(vP/0.8+0.3); float fine = smoothstep(0.4,0.5,hexd(h2.xy))*(1.0-smoothstep(30.0,120.0,dist));
      float wave = pow(0.5+0.5*sin(r*0.25-uTime*4.0+id*2.0),8.0);
      float on = step(0.72, fract(id*7.0+floor(uTime*1.5+id*4.0)*0.618));
      vec3 D = texture2D(tData, vP/40.0).rgb;
      float c = 0.05 + line*(0.5+wave*1.2) + fine*0.12*(0.3+on) + on*0.18*(0.5+D.g*2.0) + D.r*0.25;
      if (uA.w>0.5){ vec3 K = texture2D(tCrack, vP/50.0).rgb; c = 0.05+K.r*(0.8+wave)+K.g*0.12*on+D.g*0.1; }
      float ang = atan(q.y,q.x);
      c += (exp(-d*0.8)*3.0 + exp(-d*0.15)*0.5)*mix(0.4,1.0,smoothstep(15.0,50.0,dist));
      c += ln(d-1.5,0.12)*step(0.5,fract(ang*3.8197+uTime*0.5))*2.0;
      c += step(0.96,fract(ang*1.90986))*exp(-d*0.08)*0.8;
      float out_ = 1.0-smoothstep(30.0,75.0,length(vP*vec2(0.8,1.2)));
      float brk = uA.z>0.0 ? step(uA.z*1.2, id*0.6+sat(d/60.0)*0.6) : 1.0;
      c *= out_*brk;
      gl_FragColor = vec4(uC*c*uA.x*(1.0+uA.y*1.5),1.0); }`, { uC: C(color), uH: new THREE.Vector3(), uA: new THREE.Vector4(1, 0, 0, o.style || 0), tData: X.circuit, tCrack: X.cracks }, ADD));
}

// The seal across a locked gate.
export function lockMat(bag, X, color) {
  return bag.own(shader(`varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    `uniform vec3 uC; uniform vec2 uS; uniform sampler2D tCrack; varying vec2 vP; // damage, flash
    void main(){ float r = length(vP); if (r>1.0) discard; float a = atan(vP.y,vP.x)/6.2832;
      vec4 h = hexc(vP*5.0); float c = 0.25+smoothstep(0.4,0.5,hexd(h.xy))*0.8;
      c += ln(r-0.7,0.03)*step(fract(a+0.25), 1.0-uS.x)*3.0;
      c += ln(r-0.35,0.02)*step(0.5,fract(a*8.0-uTime))*2.0;
      vec2 p = abs(rot(0.785)*vP); c += (1.0-smoothstep(0.03,0.05,min(p.x,p.y)))*step(r,0.25)*2.0;
      float k = texture2D(tCrack, vP*0.5+0.5).r; c += k*uS.x*4.0;
      gl_FragColor = vec4(mix(uC,vec3(1.0),k*uS.x*0.5)*(c+uS.y*1.5),1.0); }`, { uC: C(color), uS: new THREE.Vector2(), tCrack: X.cracks }, ADD));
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
