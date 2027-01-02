// Shared lighting uniforms, parallax occlusion mapping and the hook every lit material goes through.
import * as THREE from './three.js';
import { cfg } from './assets.js';

export const G = {
  uTime: { value: 0 },
  uFogC: { value: new THREE.Color() },
  uFogS: { value: new THREE.Color() },
  uFogP: { value: new THREE.Vector4(0.002, 0.02, 0, 0.97) }, // density, height falloff, base height, max
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) },
  uBounce: { value: new THREE.Color(0.1, 0.1, 0.1) }, // sunlight thrown back up off the ground
  uRim: { value: new THREE.Color(0.2, 0.2, 0.2) },
  uMoss: { value: new THREE.Vector4(0.05, 0.08, 0.02, 0) }, // growth or settled dust on upward faces, and its amount
  uWet: { value: 0 },
  uWind: { value: 1 },
  tNoise: { value: null },
  tCamo: { value: null },
  tWear: { value: null },
  tSA: { value: null },
  tSN: { value: null },
  tMarks: { value: null },
  uCloudShadow: { value: 0.5 },
};

export const NOISE = /* glsl */`
float h12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float h13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
`;

export const FOG = /* glsl */`
uniform vec3 uFogC, uFogS, uSunDir; uniform vec4 uFogP;
float fogAmt(vec3 wp){
  vec3 d=wp-cameraPosition; float L=length(d);
  float k=uFogP.y; float h0=clamp((cameraPosition.y-uFogP.z)*k,-2.,20.); float dy=d.y*k;
  float integ=abs(dy)>1e-3?(1.-exp(-clamp(dy,-10.,30.)))/dy:1.;
  return min(1.-exp(-uFogP.x*exp(-h0)*integ*L),uFogP.w);
}
vec3 fogCol(vec3 wp){ vec3 d=normalize(wp-cameraPosition); float s=max(dot(d,uSunDir),0.); return uFogC+uFogS*(pow(s,5.)*.7+pow(s,24.)*.6); }
vec3 applyFog(vec3 c, vec3 wp){ return mix(c,fogCol(wp),fogAmt(wp)); }
`;

// ---------- parallax occlusion mapping
// Tiers: 0 off, 1 light for phones, 2 full with self-shadowing, 3 finest.
export const POM_TIERS = [
  { steps: 0, range: 1, shadow: 0, refine: 0 },
  { steps: 8, range: 50, shadow: 0, refine: 0 },
  { steps: 16, range: 110, shadow: 6, refine: 3 },
  { steps: 24, range: 160, shadow: 10, refine: 4 },
];
export const pomTier = () => POM_TIERS[cfg.pom] || POM_TIERS[0];
export const glf = v => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };

// Same frame as frame() in tests/hammers-slammers/art/kit.py
export const FACE = /* glsl */`
void faceFrame(vec3 n, out vec3 T, out vec3 B){
  T=abs(n.y)>.97?normalize(vec3(1.,0.,0.)-n*n.x):normalize(cross(vec3(0.,1.,0.),n)); B=cross(n,T);
}
`;
// Tangent frames. T and B point along +u and +v.
export const FRAME = FACE + /* glsl */`
void uvFrame(vec3 P, vec3 N, vec2 uv, out vec3 T, out vec3 B){
  vec3 p1=dFdx(P), p2=dFdy(P); vec2 d1=dFdx(uv), d2=dFdy(uv);
  float det=d1.x*d2.y-d2.x*d1.y; det=abs(det)<1e-14?1e-14:det;
  T=(p1*d2.y-p2*d1.y)/det; B=(p2*d1.x-p1*d2.x)/det;
  T-=N*dot(N,T); B-=N*dot(N,B);
  T*=inversesqrt(max(dot(T,T),1e-20)); B*=inversesqrt(max(dot(B,B),1e-20));
}
vec3 bumpN(vec3 T, vec3 B, vec3 N, vec2 d){ return normalize(N+T*d.x+B*d.y); }
// Travel across the full relief depth for a view vector v (toward the eye) in tangent space.
vec2 pomShift(vec3 v, float depth){ return -v.xy/max(v.z,.14)*depth; }
// True when a ray leaving a face's rectangle exits through a side turned away from the eye.
bool pomClip(vec2 p, vec2 lo, vec2 hi){ return p.x<lo.x||p.y<lo.y||p.x>hi.x||p.y>hi.y; }
`;

// A marcher over a height expression of `uv`, 1 at the outer shell and 0 at full depth.
// March() returns hit uv, depth 0..1 and 1 on a hit. `sag` drops the shell with squared travel,
// which models a curved surface: a ray that climbs back out has missed the silhouette.
export function pomCode(H, name = 'pom', scale = 1) {
  const t = pomTier(), S = Math.max(4, Math.round(t.steps * scale)), K = t.shadow;
  return /* glsl */`
float ${name}H(vec2 uv){ return ${H}; }
vec4 ${name}March(vec2 uv, vec2 shift, float facing, float sag){
  float steps=floor(mix(${glf(S)},${glf(Math.max(4, S >> 1))},clamp(facing,0.,1.)));
  float dt=1./steps, t=0., prev=0., gap=1.-${name}H(uv), pg=gap;
  if(gap<=.003) return vec4(uv,0.,1.);
  for(int i=0;i<${S};i++){
    if(float(i)>=steps) break;
    prev=t; pg=gap; t+=dt;
    vec2 o=shift*t; float z=t-sag*dot(o,o);
    if(z<0.) return vec4(uv+o,z,0.);
    gap=1.-${name}H(uv+o)-z;
    if(gap<=0.) break;
  }
  if(gap>0.) return vec4(uv+shift,1.,sag>0.&&1.-sag*dot(shift,shift)<.5?0.:1.);
  float a=prev, b=t;
  ${t.refine ? `for(int i=0;i<${t.refine};i++){ float m=(a+b)*.5; vec2 o=shift*m; float g=1.-${name}H(uv+o)-(m-sag*dot(o,o)); if(g>0.){a=m;pg=g;}else{b=m;gap=g;} }` : ''}
  float f=mix(a,b,clamp(pg/max(pg-gap,1e-4),0.,1.));
  return vec4(uv+shift*f,f,1.);
}
// Soft self-shadowing of the relief. l points to the sun in tangent space.
float ${name}Shadow(vec3 hit, vec3 l, float depth){
  ${K ? `if(l.z<=.02||hit.z<.02) return 1.;
  vec2 sh=l.xy/max(l.z,.15)*depth; float occ=0.;
  for(int i=1;i<=${K};i++){ float k=float(i)/${glf(K)}*hit.z; float d=(hit.z-k)-(1.-${name}H(hit.xy+sh*k)); occ=max(occ,d*(1.-float(i)/${glf(K + 2)})); }
  return 1.-clamp(occ*7.,0.,.85);` : 'return 1.;'}
}
`;
}

// Surface library lookups with explicit gradients, safe inside branches and loops.
// Callers work in metres with +v up; the maps are stored top row first.
export const SURF = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tSA, tSN;
float sL=0., sK=1.; vec2 sDx=vec2(0.), sDy=vec2(0.), sOff=vec2(0.);
vec3 sUV(vec2 p){ return vec3(vec2(p.x,-p.y)*sK+sOff,sL); }
vec4 sA(vec2 p){ return textureGrad(tSA,sUV(p),sDx,sDy); }
vec4 sN(vec2 p){ return textureGrad(tSN,sUV(p),sDx,sDy); }
vec3 sAlb(vec4 a){ return a.rgb*a.rgb*2.; }
`;
export const surfCode = () => (cfg.lean ? SURF.replace(/textureGrad\((t\w+),sUV\(p\),sDx,sDy\)/g, 'texture($1,sUV(p))') : SURF);

// Relief self-shadowing and subsurface scattering act on the shadowed sunlight only.
const LIGHTS = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin, at = src.indexOf('getDirectionalLightInfo'), call = 'RE_Direct( directLight,';
  const i = src.indexOf(call, at);
  return src.slice(0, i) + `directLight.color*=gSun;
      if(gSSS.a>0.){ float nl=dot(geometryNormal,directLight.direction);
        float wrapL=max((nl+.6)/1.6-max(nl,0.),0.);
        vec3 th=normalize(directLight.direction+geometryNormal*.4);
        float tr=pow(clamp(dot(geometryViewDir,-th),0.,1.),3.)+.3*max(-nl,0.);
        reflectedLight.directDiffuse+=directLight.color*gSSS.rgb*gSSS.a*(wrapL*.6+tr*.8)*.3183; }
      ` + src.slice(i);
})();

// Adds world-space position, atmosphere fog and optional custom code to a built-in material.
// o: { key, uniforms, vhead, vbegin, vnormal, fhead, fcolor, frough, fmetal, fnormal, femit, flight, fend, rim, bounce }
// Hooks may set the per-pixel terms gAO, gSun, gRim and gSSS (tint, amount).
export function patch(mat, o = {}) {
  mat.fog = false;
  const rim = glf(o.rim ?? 0), bounce = glf(o.bounce ?? 1);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, o.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = 'varying vec3 vW; varying vec3 vWN;\nuniform float uTime, uWind;\n' + NOISE + (o.vhead || '') + '\n' + v;
    if (o.vnormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnormal);
    if (o.vbegin) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vbegin);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w4=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      w4=instanceMatrix*w4;
      #endif
      vW=(modelMatrix*w4).xyz; vWN=vec3(0.,1.,0.);
      ${o.vworld || ''} }`);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      #ifndef FLAT_SHADED
      vWN=inverseTransformDirection(transformedNormal,viewMatrix);
      #endif`);
    f = `varying vec3 vW; varying vec3 vWN;
uniform float uTime, uWet, uCloudShadow; uniform vec3 uSunCol, uAmb, uBounce, uRim; uniform vec4 uMoss; uniform sampler2D tNoise;
float gAO=1., gSun=1., gRim=${rim}; vec4 gSSS=vec4(0.);
` + NOISE + FOG + (o.fhead || '') + '\n' + f;
    const rep = (a, b) => { f = f.replace(a, () => b); };
    if (o.fcolor) rep('#include <color_fragment>', '#include <color_fragment>\n' + o.fcolor);
    if (o.frough) rep('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.frough);
    if (o.fmetal) rep('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.fmetal);
    if (o.fnormal) rep('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fnormal);
    if (o.femit) rep('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.femit);
    const lean = cfg.lean;
    if (!lean) rep('#include <lights_fragment_begin>', LIGHTS);
    rep('#include <aomap_fragment>', `#include <aomap_fragment>
      ${lean ? 'reflectedLight.indirectDiffuse=(reflectedLight.indirectDiffuse+material.diffuseColor*uBounce*.4)*gAO;' : `{ vec3 wn=inverseTransformDirection(normal,viewMatrix);
        reflectedLight.indirectDiffuse+=material.diffuseColor*uBounce*(.55-.45*wn.y)*${bounce}; // bounce off the ground
        reflectedLight.indirectDiffuse*=gAO;
        reflectedLight.indirectSpecular*=mix(gAO,1.,.25*(1.-material.roughness));
        if(gRim>0.){ float fr=pow(1.-clamp(dot(nonPerturbedNormal,geometryViewDir),0.,1.),3.);
          float side=.3+.7*clamp(dot(wn,uSunDir)*.6+.5,0.,1.);
          reflectedLight.indirectSpecular+=uRim*(fr*side*gRim*gAO*clamp(wn.y+.7,0.,1.)); }
      }`}
      ${o.flight || ''}
      if(uCloudShadow>0.){ float cs=1.-uCloudShadow*smoothstep(.45,.7,texture2D(tNoise,vW.xz*.0011+uTime*.004).r); reflectedLight.directDiffuse*=cs; reflectedLight.directSpecular*=cs; }`);
    rep('#include <fog_fragment>', (o.fend || '') + '\ngl_FragColor.rgb=applyFog(gl_FragColor.rgb,vW);');
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  const lean = cfg.lean ? 'L' : '';
  mat.customProgramCacheKey = () => 'hs:' + (o.key || 'base') + ':' + rim + ':' + bounce + lean;
  return mat;
}
export const std = (p = {}, o) => patch(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...p }), o);
