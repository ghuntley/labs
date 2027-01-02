// Shared uniforms, textures and shader pieces for the effects module.
import * as THREE from '../three.js';
import { hub } from '../core/hub.js';
import { U, noiseTexture } from '../materials.js';
import { tex } from '../assets.js';
import { VFX, tier } from './tuning.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
export const rr = (a, b) => a + Math.random() * (b - a);
export const TAU = Math.PI * 2;

function flat(r, g, b) { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; }

// One set of uniforms every effects material shares.
export const G = {
  uT: { value: 0 },                       // seconds, slowed by the motion comfort setting
  uRaw: { value: 0 },                     // seconds
  uGain: { value: 1 },                    // emissive gain against exposure
  uFlash: { value: 1 },                   // comfort
  uMove: { value: 1 },
  uRes: { value: new THREE.Vector2(1280, 720) },
  uPx: U.uPx,                             // world size of a pixel one metre away
  tN: { value: null },                    // R fbm, G filaments, B billows
  tVA: { value: flat(128, 128, 0) }, tVB: { value: flat(128, 128, 128) }, tBlast: { value: flat(0, 0, 0) },
  uReady: { value: 0 },
};
export const ready = { vol: false };

export function noise() { return G.tN.value ||= noiseTexture(); }

let loading = null;
export function loadAtlas() {
  noise();
  if (loading) return loading;
  const max = tier(VFX.atlasMaxPx, hub.level), o = { srgb: false, repeat: false, flip: false, max };
  const get = (n, u, opt = o) => tex(`vfx/${n}.webp`, opt).then(t => { u.value = t; });
  return loading = Promise.all([get('noise', G.tN, { srgb: false, repeat: true }), get('vapour_a', G.tVA), get('vapour_b', G.tVB), get('blast', G.tBlast)])
    .then(() => { ready.vol = true; G.uReady.value = 1; })
    .catch(e => { loading = null; console.warn('[vfx] atlas', e); });
}

export const comfort = k => { const v = hub.comfort?.[k]; return v === undefined ? 1 : Math.max(0, Math.min(1, v)); };
export const flashK = () => VFX.flashFloor + (1 - VFX.flashFloor) * comfort('flash');

export function stepShared(dt, R) {
  const mo = comfort('motion');
  G.uRaw.value += dt; G.uT.value += dt * (0.25 + 0.75 * mo);
  G.uFlash.value = comfort('flash'); G.uMove.value = mo;
  if (R) {
    G.uRes.value.set(R.w || 1280, R.h || 720);
    const e = R.post?.grade?.uExp?.value || VFX.exposureRef;
    G.uGain.value = Math.min(1.6, Math.max(0.5, Math.pow(VFX.exposureRef / e, VFX.exposureFollow)));
  }
}

// Premultiplied output: rgb is added, alpha darkens what is behind.
export const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export const LIB = /* glsl */`
#define TAU 6.2831853
uniform float uT, uRaw, uGain, uFlash, uMove;
float sat(float x){ return clamp(x,0.,1.); }
float h11(float n){ n=fract(n*.1031); n*=n+33.33; n*=n+n; return fract(n); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec3 nrmz(vec3 v){ float l=dot(v,v); return l>1e-12?v*inversesqrt(l):vec3(0.,1.,0.); }
float ang(vec2 p){ return abs(p.x)+abs(p.y)<1e-6?0.:atan(p.y,p.x); }
// antialiased line of half width w at distance d
float ln(float d,float w){ float f=max(fwidth(d),1e-5); return 1.-smoothstep(w-f*.5,w+f*.5,abs(d)); }
float lnk(float d,float w){ float f=max(fwidth(d),1e-5); float W=max(w,f*.6); return (1.-smoothstep(W-f*.5,W+f*.5,abs(d)))*min(1.,w/W*1.3); }
float fill(float d){ float f=max(fwidth(d),1e-5); return 1.-smoothstep(-f*.5,f*.5,d); }
float sdBox(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
// colour of glowing matter, t in 0..~3
vec3 heat(float t){ t=max(t,0.); vec3 c=vec3(1.,.16,.02)*smoothstep(0.,.5,t); c=mix(c,vec3(1.,.45,.1),smoothstep(.3,1.1,t)); c=mix(c,vec3(1.,.78,.45),smoothstep(.9,2.,t)); return mix(c,vec3(1.,.95,.88),smoothstep(1.8,3.2,t)); }
vec4 outp(vec3 c,float a){ return vec4(clamp(c,0.,60.),sat(a)); }
`;

export const shared = () => ({ uT: G.uT, uRaw: G.uRaw, uGain: G.uGain, uFlash: G.uFlash, uMove: G.uMove, tN: (noise(), G.tN), uRes: G.uRes, uPx: G.uPx });

// A premultiplied shader material with the usual uC, uC2, uA uniforms.
export function shader({ vert, frag, u = {}, c = 0xffffff, c2 = c, a = 1, side = THREE.DoubleSide, defines, depth = true, order }) {
  const m = new THREE.ShaderMaterial({
    ...PREMUL, side, depthTest: depth, forceSinglePass: true, defines: defines || {},
    uniforms: { ...shared(), uC: { value: new THREE.Color(c) }, uC2: { value: new THREE.Color(c2) }, uA: { value: a }, ...u },
    vertexShader: LIB + vert,
    fragmentShader: LIB + 'uniform sampler2D tN; uniform vec3 uC, uC2; uniform float uA;\n' + frag,
  });
  return m;
}

export const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW;
void main(){ vUv=uv; vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vN=nrmz(normalMatrix*normal); vV=nrmz(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
export const VARY = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vW;\n';
// A quad that faces the eye and keeps the object's scale.
export const BILL = `varying vec2 vP; varying float vD;
void main(){ vP=position.xy; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[0].xyz); mv.xy+=position.xy*s; vD=-mv.z; gl_Position=projectionMatrix*mv; }`;
export const BVARY = 'varying vec2 vP; varying float vD;\n';

export const surface = (frag, o = {}) => shader({ vert: o.vert || VERT, frag: VARY + frag, ...o });
export const billboard = (frag, o = {}) => shader({ vert: o.vert || BILL, frag: BVARY + frag, ...o });

export function add(parent, geo, mat, order = 12, own = true) {
  const m = new THREE.Mesh(geo, mat); m.userData.own = own; m.userData.ownMat = true; m.renderOrder = order; parent.add(m); return m;
}

let GEO;
export function geos() {
  return GEO ||= {
    quad: new THREE.PlaneGeometry(2, 2),
    floor: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    ball: new THREE.SphereGeometry(1, 48, 32),
    ico: new THREE.IcosahedronGeometry(1, 5),
    ring: new THREE.RingGeometry(0.6, 1.45, 128, 1),
    disc: new THREE.CircleGeometry(1, 96),
    tube: new THREE.CylinderGeometry(1, 1, 1, 24, 8, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
    cone: new THREE.CylinderGeometry(1, 0.3, 1, 48, 1, true).translate(0, 0.5, 0),
  };
}

export function quadInstances(max, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = {};
  for (const [k, n] of Object.entries(attrs)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); A[k] = a; }
  g.instanceCount = 0;
  return { g, A, flush(n) { g.instanceCount = n; if (!n) return; for (const k in A) { const a = A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } };
}

// Frame of an 8x8 atlas; f is the frame index, q in 0..1 with y up.
export const ATLAS = `vec2 cell(float f,vec2 q){ f=floor(f+.5); vec2 c=vec2(mod(f,8.),floor(f/8.)); q=clamp(q,.004,.996); return (c+vec2(q.x,1.-q.y))/8.; }\n`;
