// The skin of every warship and craft: baked plating, fine relief up close, lit ports,
// the red heat that spreads from a breach, and the light of nearby fireballs.
import * as THREE from '../../gfx/three.js';
import { patch, settings, surfaceSpec } from '../../gfx/materials.js';
import { tex } from '../../gfx/assets.js';

export const BLASTS = 6;
// Shared by every hull in the scene.
export const HULL = {
  uBP: { value: Array.from({ length: BLASTS }, () => new THREE.Vector4(0, 0, 0, 1)) }, // position, reach
  uBC: { value: Array.from({ length: BLASTS }, () => new THREE.Vector3()) },
  uFill: { value: new THREE.Vector4(0, -1, 0, 0) }, // direction and strength of light thrown back by a planet
  uFillC: { value: new THREE.Color(0.5, 0.4, 0.3) },
  uEdge: { value: new THREE.Color(0.05, 0.07, 0.1) },
  uPorts: { value: 2.2 },
};

export const HEAT_GLSL = `
vec3 blackbody(float t){ t=clamp(t,0.,1.5);
  vec3 c=mix(vec3(.35,.01,0.),vec3(1.,.16,.02),smoothstep(0.,.35,t));
  c=mix(c,vec3(1.,.52,.14),smoothstep(.3,.65,t)); c=mix(c,vec3(1.,.86,.66),smoothstep(.6,1.,t)); c=mix(c,vec3(.85,.92,1.),smoothstep(1.,1.4,t));
  return c*(t*t*6.+t*.3); }`;

const VHEAD = `
attribute vec4 iHull; attribute vec3 iHit;
uniform vec4 uHull; uniform vec3 uHit;
varying vec4 vHull; varying vec3 vHit; varying vec3 vO; varying vec3 vON; varying vec2 vB;`;
const VBEGIN = `
vB=uv; vO=position; vON=normal;
#ifdef USE_INSTANCING
vHull=iHull; vHit=iHit;
#else
vHull=uHull; vHit=uHit;
#endif`;

const FHEAD = `
uniform sampler2D tOrm, tEmit, tDetail; uniform vec4 uK; // emission, detail scale, detail strength, has emission
uniform vec4 uBP[${BLASTS}]; uniform vec3 uBC[${BLASTS}]; uniform vec4 uFill; uniform vec3 uFillC, uEdge; uniform float uPorts, uGlow;
varying vec4 vHull; varying vec3 vHit; varying vec3 vO; varying vec3 vON; varying vec2 vB;
${HEAT_GLSL}
float hh(float n){ return fract(sin(n*91.345)*47453.5453); }`;

function make(name, s, [map, nrm, orm, emit, det]) {
  const fine = !!det && settings.detail;
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 1, metalness: 1 });
  mat.defines.NO_FIELD = '';
  const uniforms = { ...HULL, tOrm: { value: orm }, tEmit: { value: emit || map }, tDetail: { value: det || orm },
    uK: { value: new THREE.Vector4(s.emitK ?? 1, s.detail ?? 0.22, s.detailK ?? 1, emit ? 1 : 0) },
    uHull: { value: new THREE.Vector4(0, 0.37, 0, 1) }, uHit: { value: new THREE.Vector3(0, 0, -8) } };
  patch(mat, `spacehull${fine ? 1 : 0}${s.wreck ? 'w' : ''}`, {
    uniforms, vhead: VHEAD, vbegin: VBEGIN, fhead: FHEAD,
    map: `vec4 alb=texture2D(map,vB); vec3 orm=texture2D(tOrm,vB).rgb; vec3 nm=texture2D(normalMap,vB).rgb;
      vec3 on=normalize(vON); vec3 an=abs(on);
      float dH=.5, dA=1., dK=0., dR=0.;
      ${fine ? `{
        // fine plating projected in the hull's own frame, for when the camera comes close
        vec3 w=pow(an,vec3(6.)); w/=w.x+w.y+w.z;
        vec3 q=vO*uK.y; float px=length(fwidth(q));
        dK=(1.-smoothstep(.004,.02,px))*uK.z;
        if(dK>.01){
          vec2 tq=w.x>w.y&&w.x>w.z?q.zy:w.y>w.z?q.zx:q.xy;
          vec3 dt=texture2D(tDetail,tq).rgb;
          dH=dt.r; dA=mix(1.,dt.g*1.25,dK); dR=(dt.b-.5)*dK;
        } }` : ''}
      diffuseColor.rgb*=alb.rgb*dA;`,
    color: `float vary=hh(vHull.y); diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.86,.9,.98),vec3(1.06,1.,.92),vary)*(.85+.3*hh(vHull.y+3.)),vHull.z);`,
    rough: `nT=nm; roughnessFactor=nm.b+dR*.3;`,
    metal: `metalnessFactor=orm.g;`,
    normal: `vec3 mapN=vec3((nm.xy*2.-1.)*normalScale,0.); mapN.z=sqrt(max(1.-dot(mapN.xy,mapN.xy),.05));
      normal=normalize(tbn*mapN);
      ${fine ? `if(dK>.01){ // bump from the screen slope of the plating's height
        vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1);
        vec2 dh=vec2(dFdx(dH),dFdy(dH))*dK*.012/uK.y*length(sx)/max(length(dFdx(vO)),1e-6);
        vec3 g=sign(dt)*(dh.x*r1+dh.y*r2); normal=normalize(abs(dt)*normal-g+normal*1e-12); }` : ''}`,
    light: `{
      float ao=orm.r;
      reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(1.,ao,.45); reflectedLight.directSpecular*=mix(1.,ao,.5);
      vec3 wN=inverseTransformDirection(normal,viewMatrix), wV=normalize(cameraPosition-vW);
      vec3 dif=diffuseColor.rgb*(1.-metalnessFactor*.7), spc=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
      float sh=mix(8.,90.,1.-roughnessFactor);
      // planetshine
      if(uFill.w>0.){ float l=saturate(dot(wN,uFill.xyz)*.6+.4); reflectedLight.indirectDiffuse+=(dif+spc*.35)*uFillC*l*uFill.w*ao; }
      // fireballs
      for(int i=0;i<${BLASTS};i++){ if(uBC[i].r<=0.) continue; vec3 L=uBP[i].xyz-vW; float d=length(L); L/=max(d,1e-3);
        float a=uBP[i].w*uBP[i].w/(d*d+uBP[i].w*uBP[i].w*.5); a*=1.-smoothstep(4.,8.,d/uBP[i].w);
        float nl=saturate(dot(wN,L)*.85+.15); vec3 H=normalize(L+wV);
        reflectedLight.directDiffuse+=dif*uBC[i]*a*nl*mix(1.,ao,.6);
        reflectedLight.directSpecular+=spc*uBC[i]*a*(pow(saturate(dot(wN,H)),sh)*(sh*.08)+nl*.12)*ao; }
      float fr=pow(1.-saturate(dot(normal,geometryViewDir)),4.);
      reflectedLight.indirectSpecular+=uEdge*fr*ao;
      vec3 em=uK.w>.5?texture2D(tEmit,vB).rgb:vec3(0.);
      float heat=vHull.x;
      em*=uK.x*uPorts*uGlow*vHull.w*(1.-saturate(heat*3.));
      ${s.wreck ? `if(heat>0.){ float fl=.85+.15*sin(uTime*3.+vO.x*2.+vHull.y*9.); em+=blackbody(saturate(orm.b*1.25-.25)*heat*fl)*1.1; }` : `if(heat>0.){
        // heat runs out from the breach, fastest along seams and trenches
        float d=length(vO-vHit)/22.;
        float n1=texture2D(uNoise,vO.zy*.06+vO.x*.03+vHull.y).r;
        float front=heat*1.5-(d+(n1-.5)*.5)+(orm.b-.5)*.35;
        float t=saturate(front*1.4)*(.3+.6*heat)*(.45+.8*orm.b);
        float core=exp(-d*10.)*heat;
        em+=blackbody(min(t*.7+core*.35,.95))*(.35+heat*.5);
        float ch=saturate(front*2.); reflectedLight.directDiffuse*=1.-ch*.8; reflectedLight.directSpecular*=1.-ch*.8; reflectedLight.indirectSpecular*=1.-ch*.8; reflectedLight.indirectDiffuse*=1.-ch*.8;
      }`}
      totalEmissiveRadiance+=em; }`,
  });
  mat.userData.u = uniforms; mat.userData.hull = true;
  return mat;
}

export async function hullMaterial(name) {
  const s = surfaceSpec(name), o = { repeat: false }, d = { repeat: false, srgb: false };
  const maps = await Promise.all([tex(s.map, o), tex(s.nrm, d), tex(s.orm, d), s.emit ? tex(s.emit, o) : null, settings.detail && s.detail !== 0 ? tex('space/plating.webp', { srgb: false }) : null]);
  return make(name, s, maps);
}

// A copy of a hull's material whose heat can be driven alone.
export function ownHull(mat) {
  if (!mat.userData.hull) return mat;
  const u = mat.userData.u, c = make(mat.name, surfaceSpec(mat.name), [mat.map, mat.normalMap, u.tOrm.value, u.uK.value.w ? u.tEmit.value : null, settings.detail ? u.tDetail.value : null]);
  c.name = mat.name; return c;
}
