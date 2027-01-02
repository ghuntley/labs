// Light shared by every lit material: subsurface scattering, light passing
// through thin things, rim light, bounced light and shadows inside relief.
import * as THREE from './three.js';
import { LOOK } from '../../core/tuning.js';

const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });

/** Uniforms every patched material reads. */
export const L = {
  uSunW: v3(0, 1, 0),
  uBounce: v4(0, 0, 0, .15), // light thrown up by the ground, 1/reach
  uBounce2: v4(), // light thrown back by sunlit walls, floor height
  uRimL: v4(), // rim colour, strength
  uLook: v4(1, 1, 1, 1), // imperfection, weathering, edge wear, decals
  uLook2: v4(1, 1, 0, 0), // scatter, seams, lamp bounce, relief shadow
  uDust: v4(.3, .26, .2, 0), // colour of settled dirt, moss
  uWet: { value: 0 },
};
/** Quality switches baked into shader programs. */
export const Q = { level: 1, lean: 0, pom: 16, clip: 1, selfShadow: 6, key: '' };
export function setQuality(q) {
  Q.level = q.surf ?? 1; Q.lean = q.lean || 0; Q.pom = q.pom || 0; Q.clip = q.clip || 0; Q.selfShadow = q.selfShadow || 0;
  Q.key = `${Q.level}.${Q.lean}.${Q.pom}.${Q.clip}.${Q.selfShadow}`;
  syncLook();
}
export function syncLook() {
  L.uLook.value.set(LOOK.imperfection, LOOK.weathering, LOOK.edgeWear, LOOK.decals);
  L.uLook2.value.set(LOOK.scatter, LOOK.seams, LOOK.lampBounce * LOOK.bounce, LOOK.reliefShadow);
}
export const defines = () => `#define SURF ${Q.level}\n#define LEAN ${Q.lean}\n#define POM ${Q.pom}\n#define POMCLIP ${Q.clip}\n#define POMSH ${Q.selfShadow}\n`;
export const glf = v => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(5)));

const PARS = `
uniform vec3 uSunW; uniform vec4 uBounce,uBounce2,uRimL,uLook,uLook2,uDust; uniform float uWet;
vec3 gScatter=vec3(0.); float gTrans=0., gRim=0., gSunVis=1., gSheen=0., gFres=0., gThrough=0.;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 toWorld(vec3 v){ return (vec4(v,0.)*viewMatrix).xyz; }
`;
const DIRECT = `
void RE_Direct_Look(const in IncidentLight l,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 Nc,const in PhysicalMaterial m,inout ReflectedLight o){
  RE_Direct_Physical(l,P,N,V,Nc,m,o);
  float nl=dot(N,l.direction); vec3 c=l.color*m.diffuseColor*RECIPROCAL_PI;
#ifdef SSS
  // light that entered beside the terminator and leaves on the dark side
  vec3 w=gScatter*uLook2.x;
  vec3 s=clamp((nl+w)/(1.+w),0.,1.);
  o.directDiffuse+=max(s*s*(1.5-.5*s)-saturate(nl),0.)*c;
  // light through leaves, cloth and ears
  float b=saturate(dot(V,-l.direction)); b*=b*b;
  o.directDiffuse+=c*((b*1.6+saturate(-nl)*.35)*gTrans*uLook2.x);
#endif
#ifdef SHEEN
  o.directDiffuse+=c*.8*gFres*saturate(nl+.3)*gSheen;
#endif
  o.indirectDiffuse+=c*(uLook2.z*(.14-.11*nl));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Look
`;
const BEGIN = THREE.ShaderChunk.lights_fragment_begin;
const swap = (s, a, b) => { const o = s.replace(a, b); if (o === s) throw new Error('unexpected lighting chunk'); return o; };
const SHADOWED = /(vDirectionalShadowCoord\[ i \] \) : 1\.0;\s*#endif)/;
const LIT = swap(BEGIN, SHADOWED, '$1\n directLight.color*=gSunVis;');
// the far side of a body shadows itself; let some light carry through
const LIT_SSS = swap(swap(BEGIN, /(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1\n vec3 sunRaw=directLight.color;'), SHADOWED, `$1
    directLight.color=max(directLight.color,sunRaw*(gThrough*saturate(.2-dot(nonPerturbedNormal,directLight.direction)*2.5)))*gSunVis;`);

const AFTER = `
{ vec3 wn=toWorld(geometryNormal); vec3 alb=material.diffuseColor*RECIPROCAL_PI;
  vec3 wp=cameraPosition+toWorld(geometryPosition);
  float near=exp(-max(wp.y-uBounce2.w,0.)*uBounce.w);
  // one bounce off the ground below and off sunlit walls opposite
  irradiance+=uBounce.rgb*(.5-.5*wn.y)*(.35+.65*near);
  irradiance+=uBounce2.rgb*saturate(.4-.6*dot(wn,uSunW))*(1.-abs(wn.y)*.85)*(.4+.6*near);
}
`;
const RIM = `
#ifdef RIM
{ float f=1.-saturate(dot(nonPerturbedNormal,geometryViewDir)); f=smoothstep(.35,1.,f); f*=f; vec3 wn=toWorld(nonPerturbedNormal);
  // from behind and above on the sun's side, with a weaker fill opposite
  vec3 sv=(viewMatrix*vec4(uSunW,0.)).xyz; float sx=sv.x<0.?-1.:1.;
  float k=saturate(dot(nonPerturbedNormal,normalize(vec3(sx*.7,.55,-.45)))*1.1+.25)+.3*saturate(dot(nonPerturbedNormal,normalize(vec3(-sx*.8,.3,-.5))));
  k*=.85+.35*dot(wn,uSunW);
  reflectedLight.indirectDiffuse+=uRimL.rgb*(uRimL.a*gRim*f*k)*(diffuseColor.rgb*1.3+.12); }
#endif
#ifdef SHEEN
reflectedLight.indirectDiffuse*=1.+gFres*gSheen*.8;
#endif
`;

/**
 * Extend a standard material's lighting. sss: scattering and transmission.
 * sheen: cloth. rim: edge light (a number sets it, true leaves it to the material).
 */
export function light(sh, { rim = 0, sss = false, sheen = false } = {}) {
  Object.assign(sh.uniforms, L);
  const defs = (sss ? '#define SSS\n' : '') + (sheen ? '#define SHEEN\n' : '') + (rim ? '#define RIM\n' : '');
  const pre = (typeof rim === 'number' && rim ? `gRim=${glf(rim)};\n` : '') + (rim || sheen ? '{ float f=1.-saturate(dot(nonPerturbedNormal,normalize(vViewPosition))); gFres=f*f*f; }\n' : '') + (sss ? 'gThrough=.3*saturate(gTrans*2.+gScatter.r*.6);\n' : '');
  sh.fragmentShader = defs + sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + PARS)
    .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
    .replace('#include <lights_fragment_begin>', pre + (sss ? LIT_SSS : LIT))
    .replace('#include <lights_fragment_end>', AFTER + '#include <lights_fragment_end>\n' + RIM);
  return sh;
}
