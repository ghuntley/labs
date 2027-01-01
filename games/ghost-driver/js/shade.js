// Shared lighting and the ink-and-moonlight surface shader.
import { THREE } from './kit.js';

export const MAXL = 8;

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5;} return s; }
`;

export function makeShared() {
  const v3 = () => ({ value: new THREE.Vector3() });
  return {
    uTime: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(-0.5, 0.5, -0.7).normalize() },
    uMoonCol: v3(), uSkyCol: v3(), uGroundCol: v3(), uInk: v3(),
    uFogCol: v3(), uFogGlow: v3(), uFog: { value: new THREE.Vector2(0.004, 0) },
    uZenith: v3(), uHorizon: v3(),
    uLP: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) },
    uLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
    uHead: { value: new THREE.Vector4() }, uHeadDir: { value: new THREE.Vector3(0, 0, -1) },
    uHatch: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) },
    uOrigin: { value: new THREE.Vector3() },
    uOther: { value: 0 },
    uLamp: { value: new THREE.Vector4(0, 0, 0, 0) }, // spacing, side x, strength, phase
    uLampCol: v3(),
  };
}

export const COMMON = /* glsl */`
uniform float uTime; uniform vec3 uMoonDir, uMoonCol, uSkyCol, uGroundCol, uInk, uFogCol, uFogGlow, uZenith, uHorizon;
uniform vec2 uFog; uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}];
uniform vec4 uHead; uniform vec3 uHeadDir; uniform float uHatch; uniform vec2 uRes; uniform vec3 uOrigin; uniform float uOther;
${NOISE}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d);
  float f = 1. - exp(-max(0., L - 20.) * uFog.x);
  f = clamp(f + uFog.y * (1. - exp(-L*0.01)) * exp(-max(wp.y + uOrigin.y, 0.)*0.05), 0., 1.);
  float g = pow(max(dot(d/L, uMoonDir), 0.), 6.);
  return mix(c, uFogCol + uFogGlow*g, f);
}
vec3 envCol(vec3 r){
  float y = r.y;
  vec3 c = mix(uHorizon*1.6, uZenith*1.4, smoothstep(0., .6, y));
  c = mix(c, uGroundCol*.6, smoothstep(0.02, -.15, y));
  // long soft strips read as studio-like streaks on paint
  float az = atan(r.z, r.x);
  float strip = smoothstep(.75, 1., sin(az*5. + uTime*.0)) * smoothstep(.05,.25,y) * smoothstep(.7,.35,y);
  c += uMoonCol * strip * .5;
  c += uMoonCol * 2.5 * pow(max(dot(r, uMoonDir), 0.), 60.);
  c += uHorizon * 1.5 * exp(-abs(y-.04)*18.);
  return c;
}
vec3 lights(vec3 wp, vec3 n, float wrap){
  vec3 acc = vec3(0);
  for (int i=0;i<NL;i++){
    vec3 d = uLP[i].xyz - wp; float r = uLP[i].w;
    float d2 = dot(d,d); if (d2 > r*r) continue;
    float dist = sqrt(d2); float a = 1. - dist/r; a *= a;
    acc += uLC[i] * a * max(0., (dot(n, d/dist)+wrap)/(1.+wrap));
  }
  if (uHead.w > 0.) {
    vec3 d = wp - uHead.xyz; float along = dot(d, uHeadDir);
    if (along > 0. && along < 90.) {
      vec3 side = d - uHeadDir*along;
      float w = 1.5 + along*.32;
      float q = length(side*vec3(1.,2.2,1.))/w;
      float a = smoothstep(1., .2, q) * (1.-along/90.) * smoothstep(0., 6., along);
      acc += vec3(.75,.85,1.) * a * uHead.w * (.35 + .65*max(dot(n, -normalize(d)), 0.));
    }
  }
  return acc;
}
float hatch(float l){
  vec2 fc = gl_FragCoord.xy / max(uRes.y/720., .75);
  float a = abs(fract((fc.x+fc.y)*.16)-.5)*2.;
  return smoothstep(l*1.6-.1, l*1.6+.1, a);
}
`;

const VERT = /* glsl */`
attribute vec2 mat;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM; varying vec3 vL;
#ifdef PAINT
attribute float paint; varying float vPaint;
#endif
#ifdef INST
attribute vec4 iTint; varying vec4 vT;
#endif
uniform float uTime; uniform float uSway;
void main(){
  vec4 p = vec4(position,1.); vec3 n = normal;
  vL = position;
  #ifdef USE_INSTANCING
    p = instanceMatrix*p; n = mat3(instanceMatrix)*n;
  #endif
  vec4 w = modelMatrix*p;
  #ifdef SWAY
    w.x += sin(uTime*1.3 + w.z*.05 + w.x*.1) * uSway * max(position.y-2.,0.)*.1;
  #endif
  vW = w.xyz; vN = mat3(modelMatrix)*n; vC = color; vM = mat;
  #ifdef PAINT
  vPaint = paint;
  #endif
  #ifdef INST
  vT = iTint;
  #endif
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const FRAG = /* glsl */`
${COMMON}
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vM; varying vec3 vL;
uniform vec3 uTint; uniform float uFlash; uniform float uGhost; uniform vec3 uGhostCol; uniform float uGlowK; uniform vec3 uRim; uniform float uFade;
#ifdef PAINT
varying float vPaint;
#endif
#ifdef INST
varying vec4 vT;
#endif
void main(){
  #ifdef GHOSTABLE
  if (uFade < 1.) { if (h21(floor(gl_FragCoord.xy*.5)) > uFade) discard; }
  #endif
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 V = normalize(cameraPosition - vW);
  vec3 alb = vC; float gloss = vM.x, glow = vM.y;
  vec3 tint = uTint; float flash = uFlash; float gk = uGlowK;
  #ifdef INST
  tint = vT.rgb; flash = vT.a;
  #endif
  #ifdef PAINT
  alb = mix(alb, alb*tint, vPaint);
  #endif
  #ifdef TERRAIN
  vec2 q = (vW.xz + uOrigin.xz);
  float nz = vnoise(q*.35)*.6 + vnoise(q*1.7)*.4;
  float strata = vnoise(vec2(q.x*.08+q.y*.08, (vW.y+uOrigin.y)*1.3));
  alb *= mix(.65, 1.25, mix(strata, nz, smoothstep(.5,.9,n.y)));
  #endif
  float ndl = dot(n, uMoonDir);
  // two-step ink ramp with a hatched penumbra
  float lit = smoothstep(.0, .3, ndl)*.75 + smoothstep(.45,.7,ndl)*.25;
  float dist = length(cameraPosition - vW);
  #ifdef HATCH
  float pen = smoothstep(-.25, .45, ndl);
  float hmask = hatch(pen);
  float near = (1.-smoothstep(30., 120., dist)) * uHatch;
  float mid = smoothstep(.0,.25,pen)*(1.-smoothstep(.75,1.,pen));
  lit = mix(lit, (1.-hmask)*.8, near*mid*.6);
  #endif
  vec3 amb = mix(uGroundCol, uSkyCol, n.y*.5+.5);
  #ifdef TERRAIN
  lit = smoothstep(-.1,.6,ndl);
  #endif
  vec3 col = alb * (amb + uMoonCol*lit);
  vec3 dyn = lights(vW, n, .3);
  #ifdef PAINT
  // keep saturated paint saturated under coloured moonlight
  float lum = dot(amb + uMoonCol*lit, vec3(.3,.5,.2));
  col = mix(col, alb*lum*1.5, vPaint*.7);
  dyn = min(dyn, vec3(2.5));
  #endif
  col += alb * dyn;
  float fres = pow(1.-max(dot(n,V),0.), 4.);
  if (gloss > 0.01) {
    vec3 r = reflect(-V, n);
    float f = mix(.04, 1., fres);
    float glass = step(.95, gloss);
    vec3 env = envCol(r) * gloss * mix(mix(.05,.06,glass), mix(.9,.35,glass), f);
    #ifdef PAINT
    env *= mix(vec3(1.), mix(vec3(.3), alb*1.4+.06, .7), vPaint);
    #endif
    col += env;
    float sp = pow(max(dot(r, uMoonDir),0.), 40.);
    col += uMoonCol * smoothstep(.3,.6,sp) * gloss * .45;
    for (int i=0;i<NL;i++){ vec3 d=uLP[i].xyz-vW; float L=length(d); if(L>uLP[i].w) continue; float a=1.-L/uLP[i].w;
      col += min(uLC[i],vec3(1.5))*a*a*gloss*pow(max(dot(r,d/L),0.),24.)*1.2; }
  }
  col += uRim * smoothstep(.5,.9,fres) * (.4+.6*max(n.y+.3,0.));
  col = mix(col, alb*glow*gk, step(.001, glow));
  col += vec3(flash);
  #ifdef GHOSTABLE
  if (uGhost > 0.) {
    float e = pow(1.-abs(dot(n,V)), 2.);
    float scan = .6+.4*sin(vL.y*60. - uTime*20. + vL.z*4.);
    float nz = vnoise(vec2(vL.z*3.-uTime*8., vL.y*6.+vL.x*3.));
    vec3 g = uGhostCol*(.15 + e*2.6 + nz*.5)*scan;
    col = mix(col, g, uGhost);
  }
  #endif
  gl_FragColor = vec4(applyFog(col, vW), 1.);
}`;

export function surface(shared, { nl = MAXL, hatch = true, defines = {}, side = THREE.FrontSide, extra = {} } = {}) {
  const d = { NL: nl, ...defines };
  if (hatch) d.HATCH = 1;
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines: d, vertexColors: true, side,
    uniforms: { ...shared, uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: 0 }, uGhost: { value: 0 },
      uGhostCol: { value: new THREE.Vector3(1, 0.1, 0.1) }, uGlowK: { value: 1 }, uRim: { value: new THREE.Vector3() },
      uFade: { value: 1 }, uSway: { value: 0 }, ...extra },
  });
}
