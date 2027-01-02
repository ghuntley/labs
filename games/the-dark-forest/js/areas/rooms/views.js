// What lies outside each room's windows: a sector of a photographed panorama set behind every wall
// that has windows, seen through glass that mirrors a little of the room and, in rain, carries drops.
import * as THREE from '../../gfx/three.js';
import { tex } from '../../gfx/assets.js';
import { U, patch } from '../../gfx/materials.js';
import { VIEWDATA } from './viewdata.js';

// set, set.look or set.prop -> [view, gain, share of the look's window colour, distance outside in metres, shift, lift in radians, scale]
export const VIEWS = {
  villa: ['alps', 1.1, 0.15, 200, 0, -0.14, 0.85],
  'villa.rain': ['pines', 1.8, 0.5, 40, 0, -0.06, 0.8],
  office: ['towers', 1.0, 0.15, 400, 0, -0.02, 1.25],
  hospital: ['blocks', 1.0, 0.15, 80, 0, -0.04, 0.8],
  'hospital.sunset': ['roofs', 0.9, 0.4, 200, 0, -0.04, 0.75],
  flat: ['bund', 2.2, 0.2, 300, 0.05, 0, 0.8],
  'flat.future': ['pines', 1.4, 0.8, 40, 0.2, -0.04, 0.8],
  study: ['garden', 0.6, 0.25, 40, 0.08, 0, 1],
};
export const viewFor = (L, o = {}) => {
  if (!L.items.some(i => i.win || i.m === 'window')) return null;
  return (o.props || []).map(p => VIEWS[`${L.id}.${p}`]).find(Boolean) || VIEWS[`${L.id}.${L.lookName}`] || VIEWS[L.id] || VIEWS.hospital;
};

const VU = {
  tView: { value: null }, uView: { value: new THREE.Vector4(1, 0.2, 60, 0) }, uViewG: { value: new THREE.Vector4(2, -0.5, 1.3, 0) }, uViewC: { value: new THREE.Vector3() },
  uFlashV: { value: 0 },
};
const loaded = new Map();
export async function loadView(s) {
  const t = await tex(`rooms/view_${s[0]}.webp`, { srgb: false, repeat: false });
  if (t.wrapS !== THREE.MirroredRepeatWrapping) { t.wrapS = THREE.MirroredRepeatWrapping; t.needsUpdate = true; }
  loaded.set(s[0], t);
}
export function useView(v, s) {
  VU.tView.value = s ? loaded.get(s[0]) : null;
  if (!s) return;
  const B = v.L.bounds, g = VIEWDATA[s[0]];
  VU.uView.value.set(s[1], s[2], s[3], s[4]); VU.uViewG.value.set(g[0] * s[6], g[1] * s[6], g[2] * s[6], s[5]);
  VU.uViewC.value.set((B.x0 + B.x1) / 2, 1.6, (B.z0 + B.z1) / 2);
  VU.uFlashV.value = 0;
}
export function flashView(v) { VU.uFlashV.value = v.R.sky.u.uFlash.value * v.opts.flash; }

const HEAD = `
uniform sampler2D tView; uniform vec4 uView, uViewG; uniform vec3 uViewC, uPane; uniform float uRain, uFlashV;
varying vec3 vNW; varying vec2 vQ;
float vh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 outsideAt(vec2 uv, float lod){
  // beyond the top and bottom the edge colour carries on, ever softer
  float over=max(max(-uv.y,uv.y-1.),0.); lod=max(lod,min(over*40.,7.));
  return (exp2(textureLod(tView,vec2(uv.x,clamp(uv.y,.004,.996)),lod).rgb*5.6147)-1.)*.25; }
// beads clinging to the glass: xy is the offset inside a bead, z its cover
vec3 beads(vec2 w, float s, float keep){
  vec2 g=w*s, id=floor(g), f=fract(g)-.5; float k=vh(id);
  vec2 q=f-(vec2(vh(id+3.1),vh(id+7.7))-.5)*.45; float r=.12+.2*vh(id+1.3);
  float m=(1.-smoothstep(r*.7,r,length(q*vec2(1.,.85))))*step(keep,k);
  return vec3(q/r*m,m);
}
// a drop sliding down, leaving a cleared trail: xy offset, z cover, w trail
vec4 runner(vec2 w, float s, float seed){
  float col=floor(w.x*s), k=vh(vec2(col,seed));
  float t=uTime*(.12+.2*k)+k*17.; float y=w.y*s*.16+t+.12*sin(t*5.+k*9.);
  vec2 id=vec2(col,floor(y)); float k2=vh(id+seed*3.);
  vec2 f=vec2(fract(w.x*s)-.5,(fract(y)-.3)/.16);
  float x=(k2-.5)*.4+sin(w.y*14.+k*20.)*.08+sin(w.y*5.+k2*9.)*.06;
  vec2 q=vec2(f.x-x,f.y); float on=step(.45,k2);
  float m=(1.-smoothstep(.13,.2,length(q*vec2(1.,.8))))*on;
  float tr=(1.-smoothstep(.04,.12,abs(q.x)))*smoothstep(0.,.2,q.y)*(1.-smoothstep(.5,4.,q.y))*on;
  return vec4(q/.2*m,m,tr);
}`;

const PRE = `
vec3 vOut; float vWet=0.;
{
  vec3 d=normalize(vW-cameraPosition), n=normalize(vNW); if(dot(n,d)>0.) n=-n;
  vec3 rt=normalize(vec3(n.z,0.,-n.x)+1e-5);
  vec2 w=vec2(dot(vW,rt),vW.y);
  // meet a cylinder around the room, so that the view shifts a little as one walks
  vec2 o=vW.xz-uViewC.xz; float a=dot(d.xz,d.xz)+1e-5, b=dot(o,d.xz), c=dot(o,o)-uView.z*uView.z;
  vec3 q=normalize(vW+d*((-b+sqrt(max(b*b-a*c,0.)))/a)-uViewC);
  float side=atan(dot(q,rt),max(dot(q,-n),1e-3)), el=asin(clamp(q.y,-1.,1.));
  // each window on a wall looks a little toward the heart of the view, and windows set high look a little lower
  vec3 wc=vW-rt*((vQ.x-.5)*1.5)-vec3(0.,(vQ.y-.5)*1.9,0.)-uViewC;
  float far=max(dot(wc,-n),2.);
  side-=atan(dot(wc,rt),far)*.6; el-=atan(wc.y,far)*.8;
  vec2 uv=vec2(.5+side/uViewG.x+uView.w+(abs(n.x)>.7?.22:0.), (el-uViewG.w-uViewG.y)/uViewG.z);
  vec2 px=fwidth(uv)*vec2(textureSize(tView,0)); float lod=max(0.,log2(max(max(px.x,px.y),1e-4)));
  float pl=dot(uPane,vec3(.2126,.7152,.0722));
  vec3 tint=mix(vec3(1.),uPane/max(pl,1e-3),uView.y)*pl*uView.x;
  vec3 col;
  if(uRain>0.){
    vec4 r1=runner(w,16.,1.), r2=runner(w+3.7,27.,2.);
    vec3 b1=beads(w,55.,.55), b2=beads(w+1.3,120.,.4);
    float tr=max(r1.w,r2.w); vec2 off=r1.xy+r2.xy+(b1.xy+b2.xy*.6)*(1.-tr);
    vWet=clamp(r1.z+r2.z+(b1.z+b2.z*.7)*(1.-tr),0.,1.);
    vec3 mist=outsideAt(uv,lod+2.2-tr*1.8);
    vec3 lens=outsideAt(uv-off*.05,lod+1.);
    col=mix(mist*1.05,lens*1.25+vec3(.04),vWet);
    // rain falling beyond the glass
    vec2 s=vec2(uv.x*900.+uv.y*60.,uv.y*9.+uTime*7.); float k=vh(vec2(floor(s.x),floor(s.y)));
    col+=vec3(.12)*step(.93,k)*(1.-smoothstep(0.,.5,abs(fract(s.x)-.5)))*sin(fract(s.y)*3.14);
    col*=1.+uFlashV*3.;
  } else col=outsideAt(uv,lod);
  // dust gathers toward the frame and veils the view slightly
  vec2 e=min(vQ,1.-vQ); float edge=1.-smoothstep(0.,.12,min(e.x,e.y));
  float dust=texture2D(uNoise,w*.9).g*.6+texture2D(uGrime,w*.7).r*.4;
  col=col*tint;
  col=mix(col,tint*(.6+.4*dust),.03+.1*edge*dust);
  vOut=col;
}`;

export async function windowMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, emissive: 0xffffff });
  patch(m, 'view', {
    uniforms: { ...VU, uPane: U.uPane, uRain: U.uRain },
    vhead: '\nvarying vec3 vNW; varying vec2 vQ;',
    vbegin: `vQ=uv; vNW=normal;
      #ifdef USE_INSTANCING
      vNW=mat3(instanceMatrix)*vNW;
      #endif
      vNW=mat3(modelMatrix)*vNW;`,
    fhead: HEAD, pre: PRE,
    rough: 'roughnessFactor = .05 + .12*texture2D(uGrime, (vW.xy+vW.z)*.7).r;',
    light: 'totalEmissiveRadiance = vOut; reflectedLight.directDiffuse = vec3(0.); reflectedLight.indirectDiffuse = vec3(0.); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.4))*.3; reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(1.));',
  });
  return m;
}
