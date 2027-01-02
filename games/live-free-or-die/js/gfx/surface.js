// Physically based surfaces: plated hulls, mirrors, and rock that can be heated until it runs.
import * as THREE from './three.js';
import { COMMON, ENV, BRDF, SHADOW, POM } from './glsl.js';

export function makeEnvUniforms() {
  const v4 = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
    uEnv: { value: null }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uEnvGain: { value: 1 },
    uFog: { value: new THREE.Vector4(0, 0, 0, 0) }, uFogSun: { value: new THREE.Vector4(0, 0, 0, 0.001) }, uFogP: { value: new THREE.Vector4(0, 1, 0, 0.6) },
    uBounce: { value: new THREE.Vector4(0, 0, 0, 1) }, uBounceDir: { value: new THREE.Vector3(0, -1, 0) }, uRim: { value: new THREE.Vector4(0, 0, 0, 3) },
    uTime: { value: 0 }, uKey: { value: new THREE.Vector4(0, 0, 0, 0) }, uPL: { value: v4(6) }, uPC: { value: v4(6) }, uPLn: { value: 0 },
    uShMap: { value: null }, uShMat: { value: new THREE.Matrix4() }, uShP: { value: new THREE.Vector4(0, 0, 0, 0) },
    uShMap2: { value: null }, uShMat2: { value: new THREE.Matrix4() }, uShP2: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}

const VERT = /* glsl */`
attribute vec4 aux;
attribute vec4 iM0; attribute vec4 iM1; attribute vec4 iM2;
attribute vec4 iA; // x seed or heat, y flash, z damage, w glow
attribute vec4 iB; // rgb tint, w seed or texture scale
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec2 vUv;
varying vec4 vA; varying vec4 vB; varying vec4 vAux;
#ifdef ROCK
varying mat3 vRot;
uniform float uRound;
#endif
#ifdef BOX
uniform float uBevel;
#endif
void main(){
  vec3 p = position, n = normal;
#ifdef BOX
  // A chamfer of fixed width in world units, however the box is stretched.
  vec3 sc = max(vec3(length(vec3(iM0.x,iM1.x,iM2.x)), length(vec3(iM0.y,iM1.y,iM2.y)), length(vec3(iM0.z,iM1.z,iM2.z))), vec3(1e-5));
  float bw = min(uBevel, min(sc.x, min(sc.y, sc.z))*.3);
  vec3 sg = sign(p), inner = sc*.5-bw;
  vec3 wp = sg*inner + n*bw; p = wp/sc;
#endif
#ifdef ROCK
  vRot = mat3(normalize(vec3(iM0.x,iM1.x,iM2.x)), normalize(vec3(iM0.y,iM1.y,iM2.y)), normalize(vec3(iM0.z,iM1.z,iM2.z)));
  float rd = clamp(uRound + iA.z, 0., 1.);
  vec3 sp = normalize(p); p = mix(p, sp, rd); n = normalize(mix(n, sp, rd));
#endif
  vL = p; vLN = n;
  vec4 q = vec4(p,1.);
  vec3 w = vec3(dot(iM0,q), dot(iM1,q), dot(iM2,q));
#ifdef BOX
  vL = wp; n /= sc;
#endif
  vN = vec3(dot(iM0.xyz,n), dot(iM1.xyz,n), dot(iM2.xyz,n));
  vW = w; vUv = uv; vA = iA; vB = iB; vAux = aux;
  gl_Position = projectionMatrix * viewMatrix * vec4(w,1.);
}
`;

const FRAG_HEAD = /* glsl */`
${COMMON}
${ENV}
${BRDF}
${SHADOW}
${POM}
uniform float uDepth;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying vec2 vUv;
varying vec4 vA; varying vec4 vB; varying vec4 vAux;
uniform sampler2D tA; uniform sampler2D tM; uniform sampler2D tN; uniform sampler2D tNoise;
uniform vec3 uGlow; uniform float uNStr;
mat3 cotangent(vec3 N, vec3 p, vec2 uv){
  vec3 dp1=dFdx(p), dp2=dFdy(p); vec2 du1=dFdx(uv), du2=dFdy(uv);
  vec3 dp2perp=cross(dp2,N), dp1perp=cross(N,dp1);
  vec3 T=dp2perp*du1.x+dp1perp*du2.x; vec3 B=dp2perp*du1.y+dp1perp*du2.y;
  float m=max(dot(T,T),dot(B,B)); float inv = m>0. ? inversesqrt(m) : 0.;
  return mat3(T*inv,B*inv,N);
}
// Relief under a tangent-mapped point. Fades out with distance so far surfaces cost nothing.
float reliefShadow = 1.;
vec2 relief(vec2 uv, vec3 ng, vec3 v, float depth, out vec2 gx, out vec2 gy, out bool clipped, float clip){
  gx = dFdx(uv); gy = dFdy(uv); clipped = false;
#ifdef POM_N
  float foot = max(length(gx), length(gy));
  float k = (1.-smoothstep(.004, .012, foot))*step(1e-6, depth);
  if (k > 0.) {
    vec3 p = vW-cameraPosition; vec3 dp1 = dFdx(p), dp2 = dFdy(p);
    vec3 c2 = cross(dp2, ng), c1 = cross(ng, dp1);
    vec3 T = c2*gx.x + c1*gy.x, B = c2*gx.y + c1*gy.y;
    float m = max(dot(T,T), dot(B,B)); if (m <= 0.) return uv;
    float inv = inversesqrt(m); T *= inv; B *= inv;
    vec3 vt = vec3(dot(v,T), dot(v,B), dot(v,ng));
    vec3 hit = pomMarch(uv, vt, depth*k, gx, gy);
    if (clip > 0. && (any(lessThan(hit.xy, vec2(0.))) || any(greaterThan(hit.xy, vec2(clip))))) clipped = true;
    reliefShadow = pomShadow(hit, vec3(dot(uSunDir,T), dot(uSunDir,B), dot(uSunDir,ng)), depth*k, gx, gy);
    return hit.xy;
  }
#endif
  return uv;
}
// Colour of hot metal, 0 cold .. 1 white hot.
vec3 blackbody(float t){
  t = max(t, 0.);
  return vec3(1.,.10,.02)*smoothstep(.2,.65,t)*1.1 + vec3(1.,.36,.06)*smoothstep(.55,1.,t)*1.8 + vec3(1.,.75,.45)*smoothstep(.95,1.5,t)*3.;
}
`;

// Hulls: aux.x material, aux.y tone, uv = (baked occlusion, emissive)
const HULL_FRAG = FRAG_HEAD + /* glsl */`
uniform float uScale; uniform vec3 uWin; uniform vec3 uPal[6]; uniform vec2 uRM; uniform float uHeat; uniform sampler2D tDecal; uniform vec2 uWear; // weathering, decals
void main(){
  vec3 ng = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) ng = -ng;
  vec3 ln = normalize(vLN); vec3 an = abs(ln);
  vec2 uv;
  if (an.y >= an.x*.9 && an.y >= an.z) uv = vL.zx;
  else if (an.x >= an.z) uv = vL.zy;
  else uv = vL.xy;
  int mi = int(vAux.x+.5);
  float ao = vUv.x, em = vUv.y, tone = vAux.y/255.;
  if (mi == 6) {
    // mirror: polished metal with a faint ripple from panel to panel
    vec2 cell = floor(vL.xy/(uScale*.5));
    float h = hash12(cell);
    vec3 n = normalize(ng + (hash33(vec3(cell, 1.))-.5)*.03);
    vec3 R = reflect(-v, n);
    vec3 f0 = vec3(.92,.93,.95)*vB.rgb;
    vec3 col = shade(vW, n, ng, v, f0, .12+.1*h, 1., 1., 1.);
    // a broad soft source keeps mirrors readable against black sky
    col += f0*(vec3(.05,.06,.08)*(.6+.8*h) + uSunCol*.03*(.5+h)) + textureLod(uEnv, R, .5).rgb*uEnvGain*.6*f0;
    col += uGlow*vA.w*.35*(.7+.6*h);
    col += vA.y*vec3(1.,.8,.6);
    gl_FragColor = vec4(applyFog(col, vW), 1.); return;
  }
  vec2 st0 = uv/uScale + tone*vec2(7.31, 3.17); vec2 gx, gy; bool cut;
  mat3 tbn = cotangent(ng, vW-cameraPosition, uv);
  vec2 st = relief(st0, ng, v, mi < 4 ? uDepth : 0., gx, gy, cut, 0.);
  vec3 A = textureGrad(tA, st, gx, gy).rgb;
  vec3 M = textureGrad(tM, st, gx, gy).rgb;
  vec3 nm = textureGrad(tN, st, gx, gy).xyz*2.-1.;
  float albT = A.r;
#ifdef DETAIL
  vec2 st2 = st*4.7+.37;
  float a2 = textureGrad(tA, st2, gx*4.7, gy*4.7).r; vec2 n2 = textureGrad(tN, st2, gx*4.7, gy*4.7).xy*2.-1.;
  albT *= mix(1., .4+a2, .5);
  nm.xy += n2*.6;
#endif
  float macro = texture2D(tNoise, uv/(uScale*7.)).r;
  vec3 pal = uPal[0];
  if (mi==1) pal=uPal[1]; else if (mi==2) pal=uPal[2]; else if (mi==3) pal=uPal[3]; else if (mi==4) pal=uPal[4]; else if (mi==5) pal=uPal[5];
  vec3 alb = pal * vB.rgb * albT * 1.65 * (.88+.24*tone) * (.88+.24*macro);
  float rough = clamp(M.g*uRM.x, .12, 1.), metal = sat(M.b + uRM.y);
  if (mi == 2) { rough *= .8; metal = sat(metal+.3); }
  ao *= M.r;
  vec3 n = normalize(tbn*vec3(nm.xy*uNStr, 1.));
  if (mi < 4) {
    vec2 wuv = uv/uScale;
    // decals: one marking in some cells of a coarse grid over the hull
    vec2 dc = wuv*1.6, di = floor(dc), df = fract(dc); float dh = hash12(di+floor(tone*9.)*13.);
    vec2 dgx = gx*1.6*.25, dgy = gy*1.6*.25;
    if (dh < .22*uWear.y && mi != 2) {
      float id = floor(hash12(di+7.1)*16.); vec2 cell = vec2(mod(id,4.), floor(id/4.));
      vec3 D = textureGrad(tDecal, (cell+clamp((df-.15)/.7, 0., 1.))*.25, dgx*1.4, dgy*1.4).rgb*step(max(abs(df.x-.5),abs(df.y-.5)), .35);
      alb = mix(alb, vec3(.75), D.r*.8); alb = mix(alb, uPal[3]*1.2, D.g*.85);
      rough = mix(rough, .5, max(D.r,D.g)); metal *= 1.-max(D.r,D.g)*.8;
    }
    // weathering: grime streaks and soot settling in recesses
    float grime = textureGrad(tDecal, wuv*vec2(.35,.2)+tone, gx*.35, gy*.2).b;
    float dirt = sat((grime*.7 + (1.-ao)*1.2 + (macro-.5)*.8)*uWear.x);
    alb = mix(alb, alb*vec3(.45,.40,.35), dirt*.7); rough = mix(rough, .85, dirt*.6); metal *= 1.-dirt*.5;
    // surface imperfections: smudges and fine scratches that break up reflections
    float smudge = textureGrad(tNoise, wuv*2.3+.5, gx*2.3, gy*2.3).g;
    float scr = textureGrad(tNoise, vec2(wuv.x*1.5+wuv.y*.7, wuv.y*14.), gx*4., gy*8.).b;
    rough = clamp(rough + (smudge-.5)*.3 - smoothstep(.7,.9,scr)*.15, .08, 1.);
    // edge wear: paint chipped back to bare metal along chamfers and raised seams
    float chip = textureGrad(tNoise, wuv*6., gx*6., gy*6.).b;
    float edge = sat(vAux.z/255. + smoothstep(.62,.7,A.r)*.5)*smoothstep(.35,.6,chip+.25)*(.5+uWear.x);
    alb = mix(alb, vec3(.62,.62,.64), sat(edge)*.8); metal = mix(metal, 1., sat(edge)); rough = mix(rough, .3, sat(edge));
  }
  vec3 emis = vec3(0.);
  if (mi < 3) emis += uWin * A.g * em * (an.y < .6 ? 1. : .3) * smoothstep(.35,.6,macro+em*.3);
  if (mi == 4) { emis = uGlow*(.8+.4*A.r)*vA.w; alb*=.1; }
  if (mi == 5) { emis = pal*(1.+3.*em)*max(vA.w, .3); alb*=.1; }
  if (vA.z > 0.) {
    vec2 q = uv/(uScale*2.) + vB.w;
    float d = texture2D(tNoise, q).r*.7 + texture2D(tNoise, q*3.).g*.3;
    float b = smoothstep(1.-vA.z*.8, 1.15-vA.z*.75, d);
    alb *= 1.-.85*b; rough = mix(rough, .85, b);
    emis = emis*(1.-b) + vec3(5.,1.3,.25)*b*smoothstep(.6,.9,texture2D(tNoise,q*4.+uTime*.01).b)*(.6+.4*sin(uTime*9.+d*30.));
  }
  emis += blackbody(uHeat*(.8+.4*macro));
  float sh = shadowAt(vW, ng, true)*reliefShadow;
  sh *= smoothstep(-.05,.1,dot(ng,uSunDir));
  vec3 col = shade(vW, n, ng, v, alb, rough, metal, ao, sh*(.6+.4*ao)) + emis;
  col += vA.y*vec3(1.,.7,.5)*(.3+1.5*pow(1.-sat(dot(ng,v)),2.));
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

// Rock and cast metal. iA.x heat, iA.y flash, iA.z roundness, iA.w metalness. iB.rgb tint, iB.w texture scale.
const ROCK_FRAG = FRAG_HEAD + /* glsl */`
varying mat3 vRot;
uniform vec4 uSpot;      // local direction of a hot spot, w = radius
uniform float uSpotK;
uniform float uSeed;
uniform float uRough;
uniform vec4 uSSS; uniform float uSnow;
#ifdef FIELD
uniform sampler2D tField; // heat over longitude and latitude
#endif
#ifdef HOLE
uniform float uHole;
#endif
uniform sampler2D tMelt;
vec3 meltAt(vec3 p, vec3 w, vec3 gx, vec3 gy){
  return textureGrad(tMelt,p.zy,gx.zy,gy.zy).rgb*w.x + textureGrad(tMelt,p.xz,gx.xz,gy.xz).rgb*w.y + textureGrad(tMelt,p.xy,gx.xy,gy.xy).rgb*w.z;
}
float rockH(vec3 p, vec3 w, float lod){
  return textureLod(tH, p.zy, lod).r*w.x + textureLod(tH, p.xz, lod).r*w.y + textureLod(tH, p.xy, lod).r*w.z;
}
void main(){
  vec3 ng = normalize(vN); vec3 ln = normalize(vLN);
#ifdef HOLE
  if (ln.z < 0. && length(normalize(vL).xy) < uHole) discard;
#endif
  vec3 v = normalize(cameraPosition - vW);
  vec3 w = pow(abs(ln), vec3(5.)); w /= w.x+w.y+w.z;
  vec3 p = vL*vB.w + uSeed; vec3 gx = dFdx(p), gy = dFdy(p);
  float rsh = 1.;
#ifdef POM_N
  // Curved relief mapping through a shell beneath the mesh. Rays that leave the shell
  // without striking anything are discarded, which carves the silhouette.
  {
    float foot = max(length(gx), length(gy));
    float lod = max(log2(foot*512.), 0.);
    float D = uDepth*(1.-smoothstep(.01, .03, foot))*(1.-.7*sat(vA.x))*(1.-.5*vA.w);
    if (D > 1e-4) {
      vec3 rd = -(transpose(vRot)*v); float R = length(vL);
      float b = dot(vL, rd); float inner = R-D; float disc = b*b-(R*R-inner*inner);
      bool through = disc < 0. && b < 0.;
      float tmax = disc >= 0. ? -b-sqrt(disc) : (b < 0. ? -2.*b : D*2.);
      tmax = min(tmax, D*8.);
      float n = mix(float(POM_N), float(POM_N)*.5, sat(-dot(rd, ln)));
      float dt = tmax/n, t = 0., tp = 0.; bool hit = false;
      for (int i=0;i<=POM_N;i++){
        if (float(i) > n) break;
        t = dt*float(i); vec3 q = vL+rd*t;
        if (R-length(q) >= (1.-rockH(q*vB.w+uSeed, w, lod))*D) { hit = true; break; }
        tp = t;
      }
      if (!hit && through) discard;
      for (int i=0;i<4;i++){ float tm = .5*(t+tp); vec3 q = vL+rd*tm; if (R-length(q) >= (1.-rockH(q*vB.w+uSeed, w, lod))*D) t = tm; else tp = tm; }
      vec3 q = vL+rd*t; p = q*vB.w+uSeed;
      vec3 ld = transpose(vRot)*uSunDir;
      if (dot(ld, ln) > 0.) for (int i=1;i<=POM_N/3;i++){
        float s = D*3.*float(i)/float(POM_N/3); vec3 o = q+ld*s;
        float gap = (1.-rockH(o*vB.w+uSeed, w, lod+1.))*D - (R-length(o));
        rsh = min(rsh, sat(1.+gap/D*5.));
      }
    }
  }
#endif
  vec3 ax = textureGrad(tA,p.zy,gx.zy,gy.zy).rgb, ay = textureGrad(tA,p.xz,gx.xz,gy.xz).rgb, az = textureGrad(tA,p.xy,gx.xy,gy.xy).rgb;
  vec3 nx = textureGrad(tN,p.zy,gx.zy,gy.zy).rgb, ny = textureGrad(tN,p.xz,gx.xz,gy.xz).rgb, nz = textureGrad(tN,p.xy,gx.xy,gy.xy).rgb;
  vec3 alb = ax*w.x+ay*w.y+az*w.z;
  float cav = nx.z*w.x+ny.z*w.y+nz.z*w.z;
#ifdef CAST
  // cast iron: r tone, g lamps, b roughness. Broad weathering and heat tint break up the tiling.
  vec3 cd = normalize(vL);
  float big = texture2D(tNoise, cd.xy*.45+cd.z*.3).r*.6 + texture2D(tNoise, cd.zy*1.3+.4).g*.4;
  float lamps = alb.g, crough = alb.b;
  vec3 temper = mix(vec3(.66,.65,.64), vec3(.56,.50,.45), smoothstep(.45,.7,big));
  temper = mix(temper, vec3(.50,.54,.62), smoothstep(.45,.3,big));
  alb = temper*alb.r*1.25*(.75+.5*big);
#endif
  float metal = vA.w;
  float heat = vA.x;
  vec3 dir = normalize(vL);
#ifdef FIELD
  vec2 fuv = vec2(atan(dir.x, dir.z)/6.2831853, asin(clamp(dir.y,-1.,1.))/PI+.5);
  heat += texture2D(tField, fuv).r*1.3;
#endif
  if (uSpotK > 0.) { float d = length(dir-uSpot.xyz)/uSpot.w; heat += uSpotK*exp(-d*d*1.5); }
#ifdef CAST
  float k = uNStr;
#else
  float k = uNStr*(1.-.6*sat(heat))*(1.-.5*metal);
#endif
  vec2 tx=(nx.xy*2.-1.)*k, ty=(ny.xy*2.-1.)*k, tz=(nz.xy*2.-1.)*k;
  vec3 off = vec3(0.,tx.y,tx.x)*w.x + vec3(ty.x,0.,ty.y)*w.y + vec3(tz.x,tz.y,0.)*w.z;
#ifdef DETAIL
  vec3 q = p*5.1;
  vec3 mx = textureGrad(tN,q.zy,gx.zy*5.1,gy.zy*5.1).rgb, my = textureGrad(tN,q.xz,gx.xz*5.1,gy.xz*5.1).rgb, mz = textureGrad(tN,q.xy,gx.xy*5.1,gy.xy*5.1).rgb;
  off += (vec3(0.,mx.y*2.-1.,mx.x*2.-1.)*w.x + vec3(my.x*2.-1.,0.,my.y*2.-1.)*w.y + vec3(mz.xy*2.-1.,0.)*w.z)*.6*k;
  alb *= .75+.35*(mx.z*w.x+my.z*w.y+mz.z*w.z);
#endif
  vec3 n = normalize(vRot*normalize(ln+off));
  alb *= vB.rgb;
  float ao = mix(vUv.x, 1., vA.z)*mix(.5,1.,cav);
  float snow = 0.;
  if (uSnow > 0.) { snow = smoothstep(.35,.6,n.y+(texture2D(tNoise,vW.xz*.3).g-.5)*.5)*uSnow; alb = mix(alb, vec3(.72,.76,.84), snow); n = normalize(mix(n, ng, snow*.7)); }
  float sh = shadowAt(vW, ng, true)*rsh;
  float wrap = smoothstep(-.15,.25,dot(ng,uSunDir));
  float l = luma(alb);
#ifdef CAST
  vec3 col = shade(vW, n, ng, v, alb, clamp(crough+(big-.5)*.3, .15, 1.), metal, ao, sh*wrap);
  col += vec3(2.6,1.7,.9)*lamps*smoothstep(.35,.6,big+.1)*(1.-.8*sat(dot(ng,uSunDir)*3.))*uGlow;
#else
  vec3 col = shade(vW, n, ng, v, mix(alb, vec3(l)*vB.rgb*1.6, metal), mix(uRough*(.85+.3*(1.-cav)), .32+.3*(1.-cav), metal), metal, ao, sh*wrap);
  col += alb*shIrr(n)*uEnvGain*.4*ao*(1.-metal);
#endif
  col += subsurface(n, v, alb, uSSS.rgb, uSSS.w*(1.-metal), sh);
  if (snow > 0.) col += subsurface(n, v, alb, vec3(.6,.8,1.), .5*snow, sh);
  if (heat > .05) {
    // The crust opens along its veins, breaks into drifting plates and at last runs freely.
    vec3 mq = vL*max(vB.w, .8)*.5 + uSeed*.37; vec3 mgx = dFdx(mq), mgy = dFdy(mq);
    vec3 mw = pow(abs(ln), vec3(8.)); mw /= mw.x+mw.y+mw.z;
    vec2 drift = vec2(uTime*.006, uTime*.004);
    vec3 M = meltAt(mq, mw, mgx, mgy);
    vec3 F = meltAt(mq*1.3 + vec3(drift, .37) + (M.g-.5)*.12, mw, mgx*1.3, mgy*1.3);
    float open = (heat-.15)*1.05;
    float run = smoothstep(-.14, .14, open-M.r);
    float edge = exp(-abs(open-M.r)*6.);
    float flow = F.g*.65 + M.g*.35;
    float tm = .52 + .42*sat((heat-.35)/1.1) + (flow-.5)*.6 + (F.b-.5)*.06 - M.r*.15;
    float tc = heat*.66 + (M.b-.5)*.15 + (1.-cav)*.2 - M.r*.2;
    float t = mix(tc, tm, run) + edge*.08;
    float limb = .7+.3*sat(dot(ng,v)*1.6);
    col = col*(1.-.6*sat(heat*1.5))*(1.-run*.92) + blackbody(t)*uGlow*limb;
  }
  col += vA.y*vec3(1.,.8,.6)*(.2+pow(1.-sat(dot(ng,v)),2.));
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

// General PBR surface for props. iA.x heat, iA.y flash, iA.z emission, iA.w roughness offset. iB.rgb tint, iB.w texture scale.
// tA base colour, tN normal xy + roughness. uPBR: roughness, metalness, texture weight, emission.
const PBR_FRAG = FRAG_HEAD + /* glsl */`
uniform vec4 uPBR; uniform vec3 uCol; uniform vec4 uSSS; uniform vec4 uImp; // weathering, seams per unit, edge wear, imperfections
void main(){
  vec3 ng = normalize(vN); if (!gl_FrontFacing) ng = -ng;
  vec3 v = normalize(cameraPosition - vW);
  vec3 ln = normalize(vLN); vec3 an = abs(ln);
  vec2 uv = (an.y >= an.x && an.y >= an.z ? vL.xz : an.x >= an.z ? vL.zy : vL.xy)*(vB.w > 0. ? vB.w : 1.);
#ifdef UV
  uv = vUv*(vB.w > 0. ? vB.w : 1.);
#endif
  mat3 tbn = cotangent(ng, vW-cameraPosition, uv); vec2 gx, gy; bool cut;
  float clip = 0.;
#ifdef CLIP
  clip = vB.w > 0. ? vB.w : 1.;
#endif
  uv = relief(uv, ng, v, uDepth*uPBR.z, gx, gy, cut, clip);
  if (cut) discard;
  vec3 A = mix(vec3(1.), textureGrad(tA, uv, gx, gy).rgb, uPBR.z);
  vec3 N = textureGrad(tN, uv, gx, gy).rgb;
  vec3 n = normalize(tbn*vec3((N.xy*2.-1.)*uNStr*uPBR.z, 1.));
  vec3 alb = A*uCol*vB.rgb;
  float rough = clamp(mix(uPBR.x, N.z*uPBR.x*1.6, uPBR.z*.7) + vA.w, .06, 1.);
  float metal = uPBR.y, ao = 1.;
  vec2 iu = uv*1.7 + vL.xy*.37;
  vec3 nz = textureGrad(tNoise, iu, gx*1.7, gy*1.7).rgb;
  rough = clamp(rough + (nz.g-.5)*.25*uImp.w, .05, 1.);
  float dirt = sat((nz.r-.45)*2. + (1.-sat(ng.y*.5+.5))*.3)*uImp.x;
  alb *= 1.-.45*dirt; rough = mix(rough, .9, dirt*.5);
  if (uImp.y > 0.) { // panel seams
    vec2 s = abs(fract(uv*uImp.y)-.5); float w = max(fwidth(uv.x)*uImp.y, .004);
    float seam = smoothstep(.5-w*1.5-.006, .5, max(s.x, s.y)); alb *= 1.-.7*seam; ao -= .5*seam;
  }
  if (uImp.z > 0.) { // edge wear on the bevels of a box
    vec3 e = abs(ln); float bev = 1.-max(e.x, max(e.y, e.z));
    float wear = sat(bev*6.) * smoothstep(.3,.6,nz.b) * uImp.z;
    alb = mix(alb, vec3(.6), wear); metal = mix(metal, 1., wear); rough = mix(rough, .3, wear);
  }
  float sh = shadowAt(vW, ng, true)*reliefShadow;
  vec3 col = shade(vW, n, ng, v, alb, rough, metal, ao, sh) + subsurface(n, v, alb, uSSS.rgb, uSSS.w, sh) + blackbody(vA.x) + alb*(uPBR.w + vA.z);
  col += vA.y*vec3(1.,.8,.6)*(.2+pow(1.-sat(dot(ng,v)),2.));
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;

// Foliage cards. tA: r shade, g snow, a coverage. aux.x occlusion. uPBR.w snow cover.
const LEAF_FRAG = FRAG_HEAD + /* glsl */`
uniform vec4 uPBR; uniform vec3 uCol; uniform vec4 uSSS;
void main(){
  vec4 A = texture2D(tA, vUv);
  vec2 gx = dFdx(vUv), gy = dFdy(vUv); float lod = max(0., .5*log2(max(dot(gx,gx), dot(gy,gy))*524288.));
  if (A.a < .45/(1.+lod*.35)) discard;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
  float ao = vAux.x/255.;
  float snow = smoothstep(.25,.6,vUv.x > .5 ? A.r*.75 : A.g)*uPBR.w;
  vec3 alb = mix(uCol*vB.rgb*(.35+1.3*A.r), vec3(.75,.8,.9)*(.7+.4*A.r), snow);
  float sh = shadowAt(vW, n, true);
  float nl = dot(n, uSunDir);
  vec3 col = alb/PI*uSunCol*sat((nl+.4)/1.4)*sh*(.4+.6*ao);
  col += alb*(shIrr(n)*uEnvGain + uBounce.rgb*sat(.5-.5*n.y) + uKey.rgb)*ao;
  col += subsurface(n, v, alb, mix(uSSS.rgb, vec3(.6,.8,1.), snow), uSSS.w, sh)*ao;
  for (int i=0;i<6;i++){ if (i>=uPLn) break; vec3 L = uPL[i].xyz-vW; float r=uPL[i].w; float att = sat(1.-dot(L,L)/(r*r)); col += alb/PI*uPC[i].rgb*att*att*(.5+.5*ao); }
  col += alb*vA.z;
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}
`;
const LEAF_DEPTH = `uniform sampler2D tA; varying vec2 vUv; void main(){ if (texture2D(tA, vUv).a < .4) discard; gl_FragColor = vec4(1.); }`;
const DEPTH_FRAG = `void main(){ gl_FragColor = vec4(1.); }`;

export function surfaceMaterial(env, kind, o = {}) {
  const defines = {};
  if (o.shadows) defines.SHADOWS = 1;
  if (o.detail) defines.DETAIL = 1;
  if (kind === 'rock') defines.ROCK = 1;
  if (o.field) defines.FIELD = 1;
  if (o.hole) defines.HOLE = 1;
  if (o.cast) defines.CAST = 1;
  if (o.uv) defines.UV = 1;
  if (o.bevel) defines.BOX = 1;
  if (o.clip) defines.CLIP = 1;
  if (o.pom && o.h) defines.POM_N = o.pom;
  const U = v => ({ value: v });
  const uniforms = {
    ...env, tMelt: U(o.melt || null), tA: U(o.a), tM: U(o.m || null), tN: U(o.n), tNoise: U(o.noise),
    uGlow: U(new THREE.Color(...(o.glow || [1, 1, 1]))), uNStr: U(o.nstr ?? 1),
    uScale: U(o.scale || 120), uWin: U(new THREE.Color(...(o.win || [1, 0.9, 0.7]))), uRM: U(new THREE.Vector2(...(o.rm || [1, 0.2]))), uHeat: U(0),
    uPal: U((o.pal || [[.5, .5, .5], [.3, .3, .3], [.1, .1, .1], [.4, .4, .4], [1, 1, 1], [1, 0, 0]]).map(c => new THREE.Color(...c))),
    tDecal: U(o.decal || null), uWear: U(new THREE.Vector2(o.wear ?? 0.5, o.decals ?? 1)), uSSS: U(new THREE.Vector4(...(o.sss || [1, 0.5, 0.3]), o.sssK || 0)), uImp: U(new THREE.Vector4(o.wear ?? 0.3, o.seams || 0, o.edge || 0, o.imp ?? 1)),
    uRound: U(o.round || 0), uSnow: U(o.snow || 0), uBevel: U(o.bevel || 0), uSpot: U(new THREE.Vector4(0, 0, 1, 0.3)), uSpotK: U(0), tH: U(o.h || null), uDepth: U(o.depth ?? (kind === 'rock' ? 0.07 : kind === 'pbr' ? 0.04 : 0.012)), uSeed: U(o.seed || 0), uRough: U(o.rough ?? 0.85), uPBR: U(new THREE.Vector4(o.rough ?? 0.5, o.metal ?? 0, o.texK ?? 1, o.emis ?? 0)), uCol: U(new THREE.Color(...(o.col || [1, 1, 1]))), tField: U(o.field || null), uHole: U(o.hole || 0),
  };
  const mat = new THREE.ShaderMaterial({ defines, uniforms, vertexShader: VERT, fragmentShader: kind === 'rock' ? ROCK_FRAG : kind === 'pbr' ? PBR_FRAG : kind === 'leaf' ? LEAF_FRAG : HULL_FRAG, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  mat.depth = new THREE.ShaderMaterial({ defines: kind === 'rock' ? { ROCK: 1 } : o.bevel ? { BOX: 1 } : {}, uniforms: { uRound: uniforms.uRound, uBevel: uniforms.uBevel, tA: uniforms.tA }, vertexShader: VERT, fragmentShader: kind === 'leaf' ? LEAF_DEPTH : DEPTH_FRAG, colorWrite: false, side: THREE.DoubleSide });
  return mat;
}

// A batch of instances of one model.
export class Batch {
  constructor(geo, mat, max) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.data = new Float32Array(max * 20);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, 20, 1).setUsage(THREE.DynamicDrawUsage);
    ['iM0', 'iM1', 'iM2', 'iA', 'iB'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0;
    this.geo = g; this.max = max; this.n = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  begin() { this.n = 0; }
  push(m, a0 = 0, a1 = 0, a2 = 0, a3 = 1, r = 1, g = 1, b = 1, seed = 0) {
    if (this.n >= this.max) return;
    const d = this.data, o = this.n++ * 20, e = m.elements;
    d[o] = e[0]; d[o + 1] = e[4]; d[o + 2] = e[8]; d[o + 3] = e[12];
    d[o + 4] = e[1]; d[o + 5] = e[5]; d[o + 6] = e[9]; d[o + 7] = e[13];
    d[o + 8] = e[2]; d[o + 9] = e[6]; d[o + 10] = e[10]; d[o + 11] = e[14];
    d[o + 12] = a0; d[o + 13] = a1; d[o + 14] = a2; d[o + 15] = a3;
    d[o + 16] = r; d[o + 17] = g; d[o + 18] = b; d[o + 19] = seed;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 20); this.buf.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); }
}

// Plain three.js geometry dressed for these materials.
export function prep(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.aux) g.setAttribute('aux', new THREE.BufferAttribute(new Uint8Array(n * 4), 4));
  const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv[i * 2] = 1;
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
