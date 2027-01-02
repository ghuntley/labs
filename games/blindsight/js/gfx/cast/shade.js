// Shading for people, laid over three's standard material so that scene lights and baked light both reach it.
import * as THREE from '../three.js';
import { bind } from '../core/lighting.js';
import { U, settings, noiseTexture } from '../materials.js';
import { BOUNCE_PARS, BOUNCE } from '../surface.js';
import { TUNING as K } from './tuning.js';

// Pre-integrated scattering: diffuse light over a curved patch of skin, per colour, by angle and curvature.
let LUT = null;
function scatterLUT() {
  if (LUT) return LUT;
  const W = 64, H = 16, px = new Uint8Array(W * H * 4);
  // sum of gaussians fitted to measured skin (d'Eon and Luebke), variances in mm^2
  const G = [[0.0064, 0.233, 0.455, 0.649], [0.0484, 0.1, 0.336, 0.344], [0.187, 0.118, 0.198, 0], [0.567, 0.113, 0.007, 0.007], [1.99, 0.358, 0.004, 0], [7.41, 0.078, 0, 0]];
  for (let y = 0; y < H; y++) {
    const inv = 0.02 + (y / (H - 1)) * 0.5; // 1/radius in 1/mm
    for (let x = 0; x < W; x++) {
      const th = Math.acos((x / (W - 1)) * 2 - 1);
      for (let c = 0; c < 3; c++) {
        let e = 0, tot = 0;
        for (let i = -60; i <= 60; i++) {
          const a = (i / 60) * Math.PI, d = Math.abs(2 * Math.sin(a / 2)) / inv; let w = 0;
          for (const g of G) w += g[c + 1] * Math.exp(-(d * d) / (2 * g[0] * 2.5)) / Math.sqrt(g[0]);
          e += w * Math.max(0, Math.cos(th + a)); tot += w;
        }
        px[(y * W + x) * 4 + c] = Math.round(255 * Math.min(1, e / tot));
      }
      px[(y * W + x) * 4 + 3] = 255;
    }
  }
  LUT = new THREE.DataTexture(px, W, H); LUT.magFilter = LUT.minFilter = THREE.LinearFilter; LUT.needsUpdate = true;
  return LUT;
}

const f = v => Number(v).toFixed(4);
const COMMON_V = `varying vec3 vRest; varying vec2 vCUv; varying vec4 vInfo; attribute vec4 aInfo;`;
const COMMON_F = `
varying vec3 vRest; varying vec2 vCUv; varying vec4 vInfo;
uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uAura; uniform vec3 uFill; uniform vec3 uRim; uniform vec3 uTint; uniform sampler2D tNoise;
uniform vec4 uLamp; // light carried inside a helmet: rgb, strength
uniform vec4 uKey;  // dominant direction of the baked light (world) and its strength
float cCaus = 0., cFib = 0., cForm = 1., cGlint = 0., cAO = 1., cSSS = 0., cThin = 0., cSheen = 0., cKind = 0., cSkin = 0., cGlow = 0., cSpec = 1.;
vec3 cN = vec3(0., 0., 1.), cT = vec3(0., 1., 0.), cE = vec3(0.);
float cLum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
vec3 cSafe(vec3 v){ float l = dot(v,v); return l > 1e-10 ? v*inversesqrt(l) : vec3(0.,0.,1.); }
mat3 cFrame(vec3 N, vec3 p, vec2 uv){
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1,N), b = cross(N,q0); vec3 T = a*s0.x+b*s1.x, B = a*s0.y+b*s1.y;
  float d = max(dot(T,T),dot(B,B)); float s = d > 0. ? inversesqrt(d) : 0.; return mat3(T*s,B*s,N);
}`;

const DIRECT = `
float cStrand(vec3 T, vec3 H, float e){ float th = dot(T,H); return pow(max(1.-th*th, 1e-4), e*.5)*smoothstep(-1.,0.,th); }
#define SHINE ${f(K.shineGain)}
void RE_Direct_Cast(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight rl){
  float nl = dot(N, L.direction), ng = dot(cN, L.direction), l1 = saturate(nl);
  vec3 alb = m.diffuseContribution, C = L.color;
  vec3 H = cSafe(L.direction+V);
#if defined(C_HAIR)
  C /= 1.+cLum(C)*${f(K.skinRolloff)};
  float d = saturate((ng+.5)/1.5);
  rl.directDiffuse += C*d*d*alb*RECIPROCAL_PI*cAO;
  float vis = saturate(ng*1.2+.1)*cAO*cAO*(1.-uCrop*.7);
  float s1 = cStrand(cSafe(cT+cN*.1), H, 60.), s2 = cStrand(cSafe(cT-cN*.15), H, 18.);
  rl.directSpecular += C*(s1*(alb*.2+.006) + alb*s2*.3)*vis*${f(K.hairSpec)};
  rl.directDiffuse += C*alb*pow(saturate(dot(V,-L.direction)), 4.)*${f(K.hairThrough)}*RECIPROCAL_PI*2.;
#elif defined(C_LASH)
  rl.directDiffuse += C*saturate(ng*.5+.5)*alb*RECIPROCAL_PI;
#elif defined(C_EYE)
  rl.directDiffuse += C*saturate((nl+.4)/1.4)*alb*RECIPROCAL_PI;
  float nh = saturate(dot(cN,H));
  rl.directSpecular += min(C*D_GGX(.09, nh)*.25*.04*saturate(ng*3.+.3)*${f(K.eyeSpec)}, vec3(20.));
  // light focused through the cornea brightens the far side of the iris
  rl.directDiffuse += C*alb*cCaus*saturate(dot(-cT, L.direction)+.2)*RECIPROCAL_PI*.4;
  // a tapetum throws light back toward its source
  cE += uShineC*min(cLum(C), 4.)*pow(saturate(dot(L.direction,V)), 6.)*cGlow*SHINE;
#else
  float self = smoothstep(-.4,.1,ng);
  // a strong key is eased on skin so that faces keep their colour
  if (cSkin > 0.) C /= 1.+cLum(C)*${f(K.skinRolloff)};
  vec3 dif = vec3(l1);
  if (cSkin > 0.) {
    #ifdef C_SKIN
    vec3 s = texture2D(tLUT, vec2(ng*.5+.5, cSSS)).rgb;
    s = mix(vec3(saturate(ng)), s, ${f(K.scatter)});
    // fine relief shows in green and blue; red has wandered further
    dif = max(s + (l1-saturate(ng))*vec3(.25,.7,.85), 0.);
    #else
    vec3 w = vec3(.45,.2,.13); dif = saturate((vec3(nl)+w)/(1.+w)); dif *= dif*(1.5-.5*dif);
    #endif
    float back = pow(saturate(dot(V, -cSafe(L.direction+cN*.4))), 3.) + .3*saturate(-ng);
    rl.directDiffuse += C*back*cThin*vec3(1.,.28,.14)*alb*RECIPROCAL_PI*${f(K.through)};
  } else if (cSheen > 0.) dif = vec3(saturate((nl+.15)/1.15));
  rl.directDiffuse += C*dif*alb*RECIPROCAL_PI*mix(vec3(1.), mix(vec3(cAO), pow(vec3(max(cAO,.02)), vec3(.7,1.,1.1)), cSkin), mix(.45, .4, cSkin));
  vec3 sp = BRDF_GGX(L.direction, V, N, m);
  if (cSkin > 0.) { PhysicalMaterial m2 = m; m2.roughness = min(m.roughness*1.5, 1.); sp = mix(sp, BRDF_GGX(L.direction, V, N, m2), .35)*${f(K.skinSpec)}; }
  rl.directSpecular += C*l1*sp*self*cSpec*mix(1., cAO, .6);
  if (cSheen > 0.) { float nh = saturate(dot(N,H)); rl.directSpecular += C*(alb*1.4+.015)*(pow(1.-nh,4.)*.5+.06)*cSheen*l1*.5; }
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const FX_PRE = `
float cNz = texture2D(tNoise, vRest.xy*1.3+vRest.z*.7).r;
if (uFx2.y > 0. && cNz < uFx2.y*1.1-.05) discard;`;
const FX_MEAT = `
if (uFx.y > 0.) { // an abstract fibrous figure
  float wv = texture2D(tNoise, vRest.xy*1.7+vRest.z).r;
  float fib = .5+.5*sin((vRest.x+vRest.z*.6)*420.+wv*14.), fib2 = texture2D(tNoise, vec2(vRest.x*14.+vRest.z*9., vRest.y*2.)).g;
  float vein = 1.-smoothstep(0., .025, abs(texture2D(tNoise, vRest.xy*3.+vRest.z).r-.5));
  cFib = fib;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.12,.015,.015), vec3(.42,.1,.08), fib*.5+fib2*.5)*(1.-vein*.6), uFx.y);
  roughnessFactor = mix(roughnessFactor, .35, uFx.y); metalnessFactor *= 1.-uFx.y;
}`;
const FX_POST = `{
  float nv = saturate(dot(nonPerturbedNormal, geometryViewDir));
  vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  if (uFx2.w < .5) { // the scene's flat fill, given a direction so that faces keep their form
    float kd = saturate(dot(nonPerturbedNormal, normalize(vec3(-.45,.6,.65)))*.6+.4);
    outgoingLight += material.diffuseContribution*uFill*vec3(1.08,.98,.9)*(.15+1.1*kd*kd)*cAO*cAO*cForm;
  }
  float edge = pow(1.-nv, 4.);
  vec3 back = normalize(vec3(.35, .55, -.75));
  float lean = .3 + saturate(dot(nonPerturbedNormal, back)*.8+.35);
  outgoingLight += uRim*edge*lean*(.4+.6*cAO)*(diffuseColor.rgb*2.+.06)*RIMK;
  outgoingLight += cE*(1.-uFx.y);
  if (uFx.y > 0.) outgoingLight = mix(outgoingLight, outgoingLight*.6 + vec3(.4,.04,.04)*(.05+.7*pow(1.-nv,2.))*(.6+.8*cFib), uFx.y);
  outgoingLight += uAura*uFx.z*(.25+2.*pow(1.-nv,2.))*(.7+.6*cNz);
  if (uFx.x > 0.) {
    float sh = .82+.18*sin(vRest.y*420.-uFx.w*6.), band = smoothstep(.92,1.,fract(vRest.y*.7-uFx.w*.4));
    outgoingLight = mix(outgoingLight, uAura*(.06+1.5*pow(1.-nv,2.)+cLum(diffuseColor.rgb)*1.3+band*.3)*sh, uFx.x);
  }
  if (uFx2.y > 0.) outgoingLight += uAura*4.*(1.-smoothstep(0.,.12,cNz-(uFx2.y*1.1-.05)));
  outgoingLight += vec3(1.,.9,.8)*uFx2.x;
  if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb*.1;
  outgoingLight = min(outgoingLight, vec3(60.));
}`;

const KINDS = {
  skin: {
    rim: K.skinRim, bind: 'skin',
    pars: `uniform sampler2D tNrm, tHead, tPore, tWr, tLUT; uniform vec3 uWr;`,
    surf: `
      vec3 nm = texture2D(tNrm, vCUv).rgb, hm = texture2D(tHead, vCUv).rgb;
      cAO = hm.r; cSSS = hm.g; cThin = hm.b; cSkin = step(.05, hm.g);
      cForm = mix(1., .62+.5*cAO, ${f(K.skinForm)});
      diffuseColor.rgb = max(mix(vec3(cLum(diffuseColor.rgb)), diffuseColor.rgb, ${f(K.skinSat)}), 0.)*${f(K.skinGain)};
      roughnessFactor = nm.b*${f(K.skinRough)}; cSpec = mix(.3, 1., cSkin)*smoothstep(.3,.85,cAO);
      vec2 mn = nm.xy*2.-1.;
      #ifdef C_FINE
      vec3 wr = texture2D(tWr, vCUv).rgb; float wh = dot(wr, uWr);
      diffuseColor.rgb *= 1.-wh*.18;
      vec2 pq = vCUv*16.; vec3 pr = texture2D(tPore, pq).rgb, pr2 = texture2D(tPore, pq.yx*.37+.3).rgb;
      float near = (1.-smoothstep(.8, 2.5, length(vViewPosition)))*cSkin*(1.-smoothstep(.68,.8,nm.b));
      mn += ((pr.xy*2.-1.)+(pr2.yx*2.-1.)*.6)*${f(K.poreStrength)}*near;
      roughnessFactor += (pr.z-.5)*.22*near; diffuseColor.rgb *= 1.+(pr.z-.5)*.1*near;
      #endif`,
    normal: `
      #ifdef C_FINE
      { float hx = dFdx(wh), hy = dFdy(wh);
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        if (abs(det) > 1e-12) normal = cSafe(abs(det)*normal - sign(det)*(hx*r1+hy*r2)*-.0006*${f(K.wrinkleStrength)}); }
      #endif
      cN = normal; normal = cSafe(cFrame(normal, -vViewPosition, vCUv)*vec3(mn, sqrt(max(1.-dot(mn,mn),.05))));`,
    light: `{ vec3 ao3 = pow(vec3(max(cAO,.02)), vec3(.75,1.05,1.15));
        reflectedLight.indirectDiffuse *= mix(vec3(1.), ao3, cSkin*${f(K.skinForm)});
        if (uKey.w > 0.) { vec3 L = normalize((viewMatrix*vec4(uKey.xyz,0.)).xyz), H = cSafe(L+geometryViewDir);
          float r0 = material.roughness; material.roughness = max(r0, .38);
          reflectedLight.indirectSpecular += min(BRDF_GGX(L, geometryViewDir, normal, material)*saturate(dot(normal,L)), vec3(2.))*irradiance*uKey.w*cSpec*cAO; material.roughness = r0; } }
      if (uLamp.w > 0.) reflectedLight.directDiffuse += uLamp.rgb*uLamp.w*material.diffuseContribution*(.4+.6*saturate(dot(cN, normalize(vec3(.3,-.2,1.)))))*cAO;`,
  },
  body: {
    rim: 1, bind: 'cloth',
    pars: `uniform sampler2D tNrm, tWeave; uniform float uWeave;`,
    surf: `
      vec3 nm = texture2D(tNrm, vCUv).rgb; cKind = floor(vInfo.x*255.+.5); cAO = vInfo.y;
      roughnessFactor = nm.b; metalnessFactor = vInfo.z; vec2 mn = nm.xy*2.-1.;
      if (cKind == 1.) { cSkin = 1.; cThin = .15; diffuseColor.rgb = max(mix(vec3(cLum(diffuseColor.rgb)), diffuseColor.rgb, ${f(K.skinSat)}), 0.)*${f(K.skinGain)}; }
      else {
        diffuseColor.rgb *= uTint;
        if (cKind == 0. || cKind == 6.) {
          cSheen = ${f(K.clothSheen)}*(1.-metalnessFactor); cSpec = .6+metalnessFactor*.4;
          #ifdef C_FINE
          vec2 wq = vCUv*uWeave*(cKind == 6. ? .5 : 1.); vec3 wv = texture2D(tWeave, wq).rgb;
          float near = 1.-smoothstep(.15, .6, length(fwidth(wq)));
          mn += (wv.xy*2.-1.)*${f(K.weaveStrength)}*near; diffuseColor.rgb *= 1.+(wv.z-.5)*.12*near;
          #endif
        }
        if (cKind == 5.) { cGlow = 1.; cE = diffuseColor.rgb*(${f(K.glowGain)}+2.*uFx2.z); diffuseColor.rgb *= .2; }
      }`,
    normal: `cN = normal; normal = cSafe(cFrame(normal, -vViewPosition, vCUv)*vec3(mn, sqrt(max(1.-dot(mn,mn),.05))));`,
  },
  mouth: {
    rim: 0, bind: 'prop', pars: `uniform float uOpen;`,
    surf: `roughnessFactor = .35; cAO = 1.; cSpec = .4;`,
    normal: `cN = normal; normal = cSafe(mix(normal, vec3(0.,.2,1.), .35));`,
    light: `float mk = ${f(K.mouthLight)}*(.6+.4*uOpen); reflectedLight.directDiffuse *= mk*vec3(1.,.95,.9)/(1.+cLum(reflectedLight.directDiffuse)*1.5); reflectedLight.indirectDiffuse *= mk; reflectedLight.directSpecular *= .6*mk; reflectedLight.indirectSpecular *= .4;
      reflectedLight.directDiffuse += uLamp.rgb*uLamp.w*material.diffuseContribution*mk;`,
  },
  eye: {
    rim: 0, bind: 'eye',
    vpars: `attribute vec3 aEye; varying vec3 vEye; varying vec3 vEyeV;`,
    // aEye: position on the unit eyeball
    vert: `vEye = aEye; mat3 toV = mat3(modelViewMatrix)*mat3(skinMatrix);
      vec3 vp = (modelViewMatrix*vec4(transformed,1.)).xyz; vEyeV = normalize((inverse(toV))*(-vp));`,
    pars: `uniform sampler2D tEye; uniform vec3 uIris, uIris2, uShineC; uniform vec4 uLid; uniform vec4 uEyeK; uniform mat3 uGazeInv; varying vec3 vEye; varying vec3 vEyeV;
float hd0y(mat3 m, vec3 e){ return (m*e).y; }`,
    surf: `
      vec3 e = normalize(vEye), ev = normalize(vEyeV);
      // the iris lies behind the cornea
      vec2 q = e.xy; float r0 = length(q);
      const float IR = ${f(K.irisSize)};
      float inI = 1.-smoothstep(IR*.9, IR*1.05, r0);
      vec3 rf = refract(-ev, normalize(vec3(q*1.6, 1.)), .73);
      vec2 qi = q + rf.xy/max(-rf.z,.4)*${f(K.irisDepth)}*.3*(1.-smoothstep(IR*.3,IR,r0));
      float ri = length(qi)/IR;
      vec3 tx = texture2D(tEye, .5+ (inI > 0. ? qi/IR*.25 : q*.42)).rgb;
      float front = step(0., e.z);
      vec3 iris = mix(uIris, uIris2, tx.g*.7)*tx.r*2.*${f(K.irisGain)};
      iris *= mix(1., .25, smoothstep(.7,1.,ri));
      iris *= .8+.6*smoothstep(.1,-.35, hd0y(uGazeInv, e));
      float pup = 1.-smoothstep(uEyeK.x-.04, uEyeK.x+.04, ri);
      iris = mix(iris, vec3(.01), pup);
      vec3 scl = mix(vec3(.50,.43,.40), vec3(.48,.22,.18), tx.b*.5+smoothstep(.55,.95,r0)*.6)*${f(K.scleraGain)};
      float im = (1.-smoothstep(.94,1.06,ri))*front;
      diffuseColor.rgb = mix(scl, iris, im);
      // shade cast by the lids, fixed to the head
      vec3 hd = uGazeInv*e; float hx = hd.x*sign(vRest.x);
      float t = clamp((hx-uLid.x)/(uLid.y-uLid.x), 0., 1.), arc = sin(t*3.14159);
      float top = mix(0., uLid.z, pow(max(arc,1e-3),.6)), bot = mix(0., uLid.w, pow(max(arc,1e-3),.6));
      float occ = smoothstep(top+.12, top-.22, hd.y)*.7+.3;
      occ *= .45+.55*smoothstep(0., .45, arc);
      occ *= mix(.72, 1., smoothstep(bot-.05, bot+.18, hd.y));
      diffuseColor.rgb *= occ; cAO = occ; roughnessFactor = .08;
      cGlow = uEyeK.y*im*(.6+.4*pup); cCaus = im*(1.-pup)*smoothstep(.3,.8,ri);
      vec2 gl = hd.xy-vec2(.13, .1);
      float tear = exp(-pow((hd.y-bot-.03)/.035, 2.))*smoothstep(.2,.6,arc);
      cE = uShineC*cGlow*${f(K.shineFloor)}; cGlint = (smoothstep(.1,.04,length(gl)) + tear*.25)*${f(K.eyeGlint)}*max(occ,.5)*uEyeK.z;`,
    normal: `cN = normal; cT = cSafe(dFdx(-vViewPosition)*dFdx(e.x)+dFdy(-vViewPosition)*dFdy(e.x))*e.x + cSafe(dFdx(-vViewPosition)*dFdx(e.y)+dFdy(-vViewPosition)*dFdy(e.y))*e.y; cT = cSafe(cT);`,
    light: `reflectedLight.indirectSpecular *= cAO*cAO*1.1; reflectedLight.directSpecular *= smoothstep(.2,.6,cAO);
      reflectedLight.directDiffuse *= ${f(K.eyeLift)}; reflectedLight.indirectDiffuse *= ${f(K.eyeLift)};
      cE += cGlint*(.05+min(cLum(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse), .6)*4.);
      reflectedLight.directDiffuse += uLamp.rgb*uLamp.w*material.diffuseContribution;`,
  },
  hair: {
    rim: 0.8, bind: 'hair',
    vpars: `attribute vec3 aTan; attribute float aSway; uniform vec3 uSway; varying vec3 vTan;`,
    pre: `transformed += uSway*aSway;`,
    vert: `vTan = normalize(mat3(modelViewMatrix)*mat3(skinMatrix)*aTan);`,
    pars: `uniform sampler2D tHair; uniform vec3 uHairC, uHairR, uHairT; uniform float uHairV, uFrame, uCrop; varying vec3 vTan;
      vec3 hTile(vec2 q){ vec2 d = q*vec2(.25,1.); return textureGrad(tHair, vec2(.75+fract(q.x)*.25, fract(q.y)), dFdx(d), dFdy(d)).rgb; }`,
    surf: `
      float along = vInfo.x, kind = vInfo.w, a; vec3 hx;
      if (kind > 1.5) { // a loose strand
        a = (1.-abs(vCUv.x*2.-1.)*.6)*smoothstep(0.,.15,vCUv.y)*(1.-smoothstep(.6,1.,vCUv.y))*.85;
        hx = vec3(a, .45+.3*vInfo.z, fract(vInfo.z*7.13));
      } else if (kind > .5) { // the underlayer, strands projected from three sides
        vec3 an = abs(inverseTransformDirection(normalize(vNormal), viewMatrix));
        vec3 bw = pow(an, vec3(4.)); bw /= bw.x+bw.y+bw.z;
        float sc = mix(9., 22., uCrop);
        vec3 p = vRest*sc;
        hx = hTile(vec2(p.z*2., p.y+p.x*.5))*bw.x + hTile(vec2(p.x*2., p.z))*bw.y + hTile(vec2(p.x*2., p.y))*bw.z;
        float cov = vCUv.x;
        a = saturate(cov*cov*1.5 - (1.-hx.r)*.4*(1.-cov) - .05)*mix(1., .3+.45*hx.r, uCrop);
        hx.g = mix(hx.g, .5, .6*uCrop);
      } else {
        hx = texture2D(tHair, vCUv).rgb;
        // keep coverage as the texture shrinks with distance
        vec2 dx = dFdx(vCUv*2048.), dy = dFdy(vCUv*2048.); float mip = max(0., .5*log2(max(dot(dx,dx),dot(dy,dy))));
        a = saturate(hx.r*(1.+mip*.12))*smoothstep(0., .05, along)*(1.-smoothstep(.93,1.,along));
      }
      #ifdef C_SOFT
      diffuseColor.a = saturate(a*1.3)*.8; if (a < .05 || a > .6) discard;
      #elif defined(C_DITHER)
      float dn = fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588238, vec2(.06711056,.00583715))));
      if (smoothstep(.08, .72, a) < dn*.98+.01) discard;
      #elif defined(C_A2C)
      diffuseColor.a = saturate((a-.4)/max(fwidth(a),.2)+.5); if (diffuseColor.a < .05) discard;
      #else
      if (a < .4) discard;
      #endif
      cAO = mix(.5, 1., vInfo.y)*mix(.7, 1., smoothstep(0.,.35,along))*mix(.85, 1.1, hx.g);
      vec3 hc = mix(mix(uHairR, uHairC, smoothstep(0., .3, along)), uHairT, smoothstep(.45, 1., along));
      float cv = (vInfo.z-.5)*uHairV;
      hc *= (1.+cv*.4)*mix(vec3(1.), vec3(1.06,.99,.93), saturate(cv*2.));
      diffuseColor.rgb = hc*(.6+.85*hx.g)*uTint;
      roughnessFactor = .6;`,
    normal: `normal = normalize(vNormal); nonPerturbedNormal = normal; cN = normal; cT = cSafe(vTan+normal*(hx.b-.5)*.3);`,
    light: `reflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= .08*cAO;
      { vec3 L = uKey.w > 0. ? normalize((viewMatrix*vec4(uKey.xyz,0.)).xyz) : normalize(viewMatrix[1].xyz);
        vec3 H = cSafe(L+geometryViewDir); float s2 = cStrand(cSafe(cT-cN*.15), H, 16.), s1 = cStrand(cSafe(cT+cN*.1), H, 40.);
        float vis = cAO*saturate(dot(cN,L)+.3)*${f(K.hairSpec)}*(1.-uCrop*.7);
        reflectedLight.indirectDiffuse += irradiance*(material.diffuseContribution*s2*.3 + (material.diffuseContribution*.2+.004)*s1)*vis; }`,
  },
  lash: {
    rim: 0, bind: 'hair', pars: `uniform sampler2D tLash;`,
    surf: `diffuseColor.a = texture2D(tLash, vCUv).r*.9; if (diffuseColor.a < .03) discard; roughnessFactor = .6;`,
    normal: `normal = normalize(vNormal); nonPerturbedNormal = normal; cN = normal;`,
    light: `reflectedLight.indirectSpecular = vec3(0.);`,
  },
  glass: {
    rim: 0, bind: 'prop', pars: `uniform float uOpacity;`,
    surf: `roughnessFactor = .06; diffuseColor.a = uOpacity;`,
    normal: `cN = normal;`,
    post: `{ float fr = .04+.96*pow(1.-saturate(dot(normal,geometryViewDir)),5.);
      vec3 sp = reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      outgoingLight = (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*uOpacity + sp*1.5;
      diffuseColor.a = saturate(uOpacity+fr*.8); }`,
  },
};

export const FRAME = { value: 0 };

// Uniforms every material of one figure shares.
export function figureUniforms(o, env) {
  return {
    uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) },
    uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uFill: env.fill, uRim: env.rim, tNoise: { value: noiseTexture() }, uLamp: { value: new THREE.Vector4() }, uKey: { value: new THREE.Vector4() }, uFrame: FRAME,
  };
}

export function material(kind, shared, own = {}, { map = null, color = 0xffffff, fine = true, mode = '' } = {}) {
  const D = KINDS[kind], m = new THREE.MeshStandardMaterial({ map, color, roughness: 0.5, metalness: 0 });
  const defs = { ['C_' + kind.toUpperCase()]: 1, RIMK: f(D.rim) };
  if (fine) defs.C_FINE = 1;
  if (mode) defs['C_' + mode] = 1;
  m.defines = { ...m.defines, ...defs };
  if (kind === 'hair' || kind === 'lash') m.side = THREE.DoubleSide;
  if (mode === 'A2C') m.alphaToCoverage = true;
  if (kind === 'lash' || mode === 'SOFT') { m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; }
  if (kind === 'glass') { m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
  const u = { ...shared, ...own, tLUT: { value: scatterLUT() } };
  const lit = settings.lit;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    if (lit) Object.assign(sh.uniforms, { uBounce: U.uBounce, uBounce2: U.uBounce2, uGroundC: U.uGroundC, uRimC: U.uRimC });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${COMMON_V}\n${D.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position; vCUv = uv; vInfo = aInfo;\n${D.pre || ''}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${D.vert || ''}`);
    let s = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON_F}\n${D.pars || ''}\n${lit ? BOUNCE_PARS : ''}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <map_fragment>', `${FX_PRE}\n#include <map_fragment>`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${D.surf}\n${FX_MEAT}`)
      .replace('#include <normal_fragment_maps>', D.normal)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= mix(vec3(cAO), pow(vec3(max(cAO,.02)), vec3(.75,1.,1.1)), cSkin);
        reflectedLight.indirectSpecular *= cAO*cAO*cSpec*mix(1., ${f(K.skinEnvSpec)}, cSkin);
        ${D.light || ''}`);
    if (lit) s = s.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${BOUNCE}`);
    s = s.replace('#include <opaque_fragment>', `${D.post || ''}\n${FX_POST}\n#include <opaque_fragment>`);
    sh.fragmentShader = s;
  };
  m.customProgramCacheKey = () => `cast:${kind}:${fine ? 1 : 0}:${mode}:${lit ? 1 : 0}`;
  m.userData.u = u;
  m.userData.light = bind(m, { mode: 'object', kind: D.bind });
  return m;
}

// Baked light as people receive it: a little more direction, a little less of a cool cast.
export function shapeLight(s, o, key) {
  const sh = s.sh, lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, l0 = Math.max(lum(sh[0], sh[1], sh[2]), 1e-5);
  const tot = [sh[0], sh[1], sh[2]]; for (const q of s.keys) for (let c = 0; c < 3; c++) tot[c] += q.col[c] * 0.3;
  const lt = Math.max(lum(...tot), 1e-5), wk = tot[2] > tot[0] ? K.lightCool : K.lightWarmth;
  const bal = [0, 1, 2].map(c => 1 + (Math.min(1.6, Math.max(0.7, lt / Math.max(tot[c], 1e-5))) - 1) * wk);
  let dx = lum(sh[3], sh[4], sh[5]), dy = lum(sh[6], sh[7], sh[8]), dz = lum(sh[9], sh[10], sh[11]);
  const dl = Math.hypot(dx, dy, dz), k = Math.min(K.lightContrast, Math.max(1, l0 * 1.1 / Math.max(dl, 1e-5)));
  for (let i = 0; i < 12; i++) o.sh[i] = sh[i] * bal[i % 3] * (i < 3 ? 1 : k);
  let best = dl, w = Math.min(1, dl / l0);
  o.keys = s.keys.map(q => {
    const l = lum(...q.col); if (l > best) { best = l; [dx, dy, dz] = q.dir; w = 0; }
    return { ...q, col: q.col.map((v, c) => v * bal[c]) };
  });
  const n = Math.hypot(dx, dy, dz) || 1;
  key.set(dx / n, dy / n, dz / n, Math.max(0.05, w * K.keySpec));
  o.sun = s.sun; o.spec = s.spec; o.rim = s.rim;
  return o;
}

// Shadow caster for hair that follows the cut-out of the strands.
export function hairDepth({ tHair, uSway }) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tHair, uSway });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; attribute vec4 aInfo; uniform vec3 uSway; varying vec3 vHUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHUv = vec3(uv, aInfo.w); transformed += uSway*aSway;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tHair; varying vec3 vHUv;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif ((vHUv.z > .5 ? vHUv.x : texture2D(tHair, vHUv.xy).r) < ${f(K.hairShadowCut)}) discard;`);
  };
  m.customProgramCacheKey = () => 'cast:hairdepth';
  return m;
}
