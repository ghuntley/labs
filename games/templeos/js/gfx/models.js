// Blender-built models. Every model draws through one instanced PBR material
// whose surface comes from vertex data; joints swing in the vertex shader.
import * as THREE from './three.js';
import { loadPack, tex, ready } from './assets.js';

export const U = { uTime: { value: 0 }, uWind: { value: 1 }, uDetail: { value: null }, uDetailK: { value: 1 }, uGlow: { value: 1 } };
export const models = new Map();
const KITS = ['temple', 'beasts', 'craft', 'nature', 'props'];

const srgb = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

function decode(name, e, pk) {
  const n = e.n, raw = pk.u8(e.v), at = (k, i) => raw[k * n + i];
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), col = new Uint8Array(n * 4), att = new Uint8Array(n * 4);
  const i8 = v => (v > 127 ? v - 256 : v);
  let cards = false;
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) { let q = at(a * 2, i) | (at(a * 2 + 1, i) << 8); if (q > 32767) q -= 65536; pos[i * 3 + a] = q / 32767 * e.s + e.c[a]; }
    nrm[i * 4] = i8(at(8, i)); nrm[i * 4 + 1] = i8(at(9, i)); nrm[i * 4 + 2] = i8(at(10, i)); nrm[i * 4 + 3] = at(6, i);
    col[i * 4] = at(12, i); col[i * 4 + 1] = at(13, i); col[i * 4 + 2] = at(14, i); col[i * 4 + 3] = at(11, i);
    const layer = at(15, i);
    att[i * 4] = at(16, i); att[i * 4 + 1] = at(17, i); att[i * 4 + 2] = at(18, i); att[i * 4 + 3] = at(7, i);
    if (layer >= 8) { cards = true; att[i * 4] = layer; }
    else att[i * 4] = (at(16, i) & 0xf8) | layer; // roughness in the top five bits, detail layer below
  }
  const idx = n < 65536 ? pk.u16(e.i) : pk.u32(e.i);
  const mk = (index, card) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aN', new THREE.BufferAttribute(nrm, 4, false));
    g.setAttribute('aC', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aA', new THREE.BufferAttribute(att, 4, false));
    if (card) {
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const l = at(15, i) - 8; if (l < 0) continue; uv[i * 2] = ((l % 4) + .01 + .98 * at(17, i) / 255) / 4; uv[i * 2 + 1] = ((l >> 2) + .99 - .98 * at(18, i) / 255) / 2; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const lo = new THREE.Vector3(...e.lo), hi = new THREE.Vector3(...e.hi);
    g.boundingBox = new THREE.Box3(lo, hi); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    return g;
  };
  const m = { name, ...e, lo: new THREE.Vector3(...e.lo), hi: new THREE.Vector3(...e.hi) };
  m.size = m.hi.clone().sub(m.lo);
  if (cards) {
    const a = [], b = [];
    for (let i = 0; i < idx.length; i += 3) (at(15, idx[i]) >= 8 ? b : a).push(idx[i], idx[i + 1], idx[i + 2]);
    const T = idx.constructor;
    m.solid = a.length ? mk(new T(a), false) : null; m.leaf = mk(new T(b), true);
  } else m.solid = mk(idx, false);
  if (e.j) {
    const J = [];
    for (let i = 0; i < 8; i++) { const j = e.j[i] || [0, 0, 0, 0, 1, 0, 0, 0, 0, 0]; J.push(new THREE.Vector4(j[0], j[1], j[2], j[6]), new THREE.Vector4(j[3], j[4], j[5], j[7]), new THREE.Vector4(j[8], j[9], 0, 0)); }
    m.joints = { value: J };
  }
  return m;
}

const VERT_PARS = `
attribute vec4 aN; attribute vec4 aC; attribute vec4 aA; attribute vec4 iT; attribute vec4 iA;
uniform float uTime; uniform float uWind;
varying vec4 vC; varying vec4 vA; varying vec3 vP; varying vec3 vON; varying float vFlash; varying float vGlow;
#ifdef JOINTS
uniform vec4 uJ[24];
vec3 rotA(vec3 v, vec3 k, float a){ float c=cos(a), s=sin(a); return v*c+cross(k,v)*s+k*dot(k,v)*(1.0-c); }
float jAng(int j){ vec4 A=uJ[j*3], B=uJ[j*3+1], C=uJ[j*3+2];
  if(C.x<0.5) return A.w*sin(iA.x+B.w)*iA.y;
  if(C.x<1.5) return iA.x*A.w;
  if(C.x<2.5) return A.w*sin(iA.x+B.w)*iA.y;
  return iA.z*A.w; }
void joint(inout vec3 p, inout vec3 n){ int j=int(aN.w+0.5)-1;
  for(int k=0;k<2;k++){ if(j<0) break; float a=jAng(j); vec3 o=uJ[j*3].xyz, ax=uJ[j*3+1].xyz; p=o+rotA(p-o,ax,a); n=rotA(n,ax,a); j=int(uJ[j*3+2].y+0.5)-1; } }
#endif
vec3 sway(vec3 p){
#ifdef LEAF
  vec3 w=(instanceMatrix*vec4(0,0,0,1)).xyz; float h=max(p.y,0.0); float ph=uTime*1.6+w.x*.37+w.z*.21;
  float k=uWind*(0.012*h+0.02);
  p.x+=sin(ph+p.y*.8)*k+sin(ph*3.1+p.z*4.0)*.012*uWind; p.z+=cos(ph*.8+p.x)*.7*k;
#endif
  return p; }
`;
const VERT_MAIN = `
vec3 objectNormal=aN.xyz/127.0; vec3 kP=position;
#ifdef JOINTS
joint(kP,objectNormal);
#endif
kP=sway(kP);
`;
const FRAG_PARS = `
uniform sampler2D uDetail; uniform float uDetailK; uniform float uGlow;
varying vec4 vC; varying vec4 vA; varying vec3 vP; varying vec3 vON; varying float vFlash; varying float vGlow;
vec3 det(vec2 uv,float l){ vec2 c=vec2(mod(l,4.0),floor(l/4.0)); vec2 f=fract(uv); vec2 g=vec2(4.0,2.0);
  return textureGrad(uDetail,(c+f)/g,dFdx(uv)/g,dFdy(uv)/g).rgb; }
`;

function patchVert(sh, m, leaf) {
  Object.assign(sh.uniforms, U); if (m.joints) sh.uniforms.uJ = m.joints;
  sh.vertexShader = (m.joints ? '#define JOINTS\n' : '') + (leaf ? '#define LEAF\n' : '') + sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_PARS)
    .replace('#include <beginnormal_vertex>', VERT_MAIN)
    .replace('#include <begin_vertex>', `vec3 transformed=kP;
      vC=vec4(pow(aC.rgb,vec3(2.2))*mix(vec3(1.0),iT.rgb,${leaf ? '1.0' : 'aC.a'}),1.0); vFlash=iT.a; vGlow=iA.w;
      float r=floor(aA.x/8.0); vA=vec4(r/31.0,aA.y/255.0,aA.z/255.0*8.0,aA.w/255.0); vC.a=aA.x-r*8.0; vP=position; vON=aN.xyz/127.0;`);
}

function solidMat(m) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  mat.customProgramCacheKey = () => 'kit' + (m.joints ? 'j' : '');
  mat.onBeforeCompile = sh => {
    patchVert(sh, m, false);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', `
        diffuseColor.rgb=vC.rgb; float kR=vA.x, kM=vA.y, kAO=vA.w; vec3 kD=vec3(0.0);
        float layer=floor(vC.a+0.5);
        if(layer>0.5&&uDetailK>0.0){
          float sc=layer<1.5?0.9:layer<2.5?0.45:layer<3.5?1.1:layer<4.5?2.5:layer<6.5?3.0:1.6;
          vec3 an=abs(vON); vec3 w=pow(an,vec3(6.0)); w/=w.x+w.y+w.z+1e-4; vec3 q=vP*sc;
          vec3 dx=det(q.zy,layer), dy=det(q.xz,layer), dz=det(q.xy,layer);
          float cav=dx.b*w.x+dy.b*w.y+dz.b*w.z;
          kD=vec3(0.0,dx.g-.5,dx.r-.5)*w.x+vec3(dy.r-.5,0.0,dy.g-.5)*w.y+vec3(dz.r-.5,dz.g-.5,0.0)*w.z;
          float str=(layer>6.5?0.35:layer<1.5?0.5:1.0)*uDetailK; kD*=str*1.6;
          diffuseColor.rgb*=1.0+(cav-.5)*(kM>.5?0.5:0.9)*uDetailK;
          kR=clamp(kR+(cav-.5)*0.5,0.05,1.0);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kM;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(mat3(viewMatrix)*kD));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=vC.rgb*vA.z*uGlow*vGlow+vec3(1.0,.85,.7)*vFlash;')
      .replace('#include <aomap_fragment>', `{ float ao=mix(0.25,1.0,kAO); reflectedLight.indirectDiffuse*=ao;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao,material.roughness);
        reflectedLight.directDiffuse*=mix(0.7,1.0,kAO); }`);
  };
  return mat;
}
function leafMat(m) {
  const mat = new THREE.MeshStandardMaterial({ map: tex('foliage', { repeat: false }), alphaTest: .42, side: THREE.DoubleSide, roughness: .75, metalness: 0 });
  mat.customProgramCacheKey = () => 'leaf';
  mat.onBeforeCompile = sh => {
    patchVert(sh, m, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb*=vC.rgb*2.1; float kAO=vA.w;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float tr=pow(saturate(dot(-geometryViewDir,directionalLights[0].direction)),3.0); reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*(0.12+0.35*tr)*kAO; }
        #endif
        reflectedLight.directSpecular*=0.3; reflectedLight.indirectSpecular*=0.4;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.6,1.3,kAO); reflectedLight.directDiffuse*=mix(.7,1.0,kAO);');
  };
  return mat;
}
function depthMat(m, leaf) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(leaf ? { map: tex('foliage', { repeat: false }), alphaTest: .42, side: THREE.DoubleSide } : {}) });
  mat.customProgramCacheKey = () => 'kitd' + (m.joints ? 'j' : '') + (leaf ? 'l' : '');
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); if (m.joints) sh.uniforms.uJ = m.joints;
    sh.vertexShader = (m.joints ? '#define JOINTS\n' : '') + (leaf ? '#define LEAF\n' : '') + sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <begin_vertex>', VERT_MAIN + 'vec3 transformed=kP;');
  };
  return mat;
}

let shared = {};
function mats(m) {
  if (m.mat) return m.mat;
  if (m.joints) return m.mat = { s: solidMat(m), d: depthMat(m, false) };
  shared.s ||= solidMat(m); shared.d ||= depthMat(m, false);
  if (m.leaf) { shared.l ||= leafMat(m); shared.ld ||= depthMat(m, true); }
  return m.mat = shared;
}

export async function loadKits(list = KITS) {
  U.uDetail.value ||= tex('detail', { srgb: false });
  const leaf = tex('foliage', { repeat: false });
  await Promise.all([ready(U.uDetail.value, leaf, tex('puff', { srgb: false, repeat: false }), tex('noise', { srgb: false }), tex('water_n', { srgb: false })), ...list.map(async k => {
    const pk = await loadPack(k + '.bin');
    for (const [name, e] of Object.entries(pk.meta)) if (!models.has(name)) models.set(name, decode(name, e, pk));
  })]);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** A growable instanced batch of one model. */
export class Batch {
  constructor(name, parent, cap = 16, shadow = true) {
    this.m = models.get(name); if (!this.m) throw new Error('no model ' + name);
    this.parent = parent; this.shadow = shadow; this.n = 0; this.meshes = []; this.alloc(cap);
  }
  alloc(cap) {
    const old = this.meshes; this.cap = cap; this.meshes = [];
    this.T = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const M = mats(this.m); let im = null;
    for (const [g, mat, d] of [[this.m.solid, M.s, M.d], [this.m.leaf, M.l, M.ld]]) {
      if (!g) continue;
      const geo = new THREE.BufferGeometry();
      for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]);
      geo.setIndex(g.index); geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox;
      geo.setAttribute('iT', this.T); geo.setAttribute('iA', this.A);
      const mesh = new THREE.InstancedMesh(geo, mat, cap);
      if (im) mesh.instanceMatrix = im; else { im = mesh.instanceMatrix; im.setUsage(THREE.DynamicDrawUsage); }
      mesh.customDepthMaterial = d; mesh.castShadow = this.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      this.parent.add(mesh); this.meshes.push(mesh);
    }
    this.im = im;
    if (old.length) { im.array.set(old[0].instanceMatrix.array); this.T.array.set(old[0].geometry.attributes.iT.array); this.A.array.set(old[0].geometry.attributes.iA.array); this.drop(old); }
  }
  drop(list) { for (const o of list) { this.parent.remove(o); for (const k of Object.keys(o.geometry.attributes)) if (k[0] !== 'i') o.geometry.deleteAttribute(k); o.geometry.setIndex(null); o.geometry.dispose(); o.dispose(); } }
  begin() { this.n = 0; }
  /** o: {x,y,z,ry,rx,rz,s,sx,sy,sz,tint,flash,ph,amp,aim,glow,q} */
  add(o) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, s = o.s ?? 1;
    _p.set(o.x || 0, o.y || 0, o.z || 0); _s.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1));
    if (o.q) _q.copy(o.q); else _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    _m.compose(_p, _q, _s); _m.toArray(this.im.array, i * 16);
    const T = this.T.array, A = this.A.array, k = i * 4;
    if (o.tint !== undefined) { _c.set(o.tint); T[k] = _c.r; T[k + 1] = _c.g; T[k + 2] = _c.b; } else T[k] = T[k + 1] = T[k + 2] = 1;
    T[k + 3] = o.flash || 0;
    A[k] = o.ph || 0; A[k + 1] = o.amp ?? 1; A[k + 2] = o.aim || 0; A[k + 3] = o.glow ?? 1;
    return i;
  }
  end() {
    for (const o of this.meshes) { o.count = this.n; o.visible = this.n > 0; }
    if (!this.n) return;
    for (const [a, w] of [[this.im, 16], [this.T, 4], [this.A, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * w); a.needsUpdate = true; }
  }
  dispose() { this.drop(this.meshes); this.meshes = []; }
}

/** Decides which instances are worth drawing: those in view, plus any near enough to cast a visible shadow. */
export class Culler {
  constructor() { this.f = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.s = new THREE.Sphere(); this.focus = new THREE.Vector3(); this.reach = 0; this.eye = new THREE.Vector3(); this.min = .0025; }
  set(cam, focus, reach) { this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m); this.eye.copy(cam.position); if (focus) this.focus.copy(focus); this.reach = reach; }
  sees(x, y, z, r, shadow) {
    const c = this.s.center.set(x, y, z); this.s.radius = r;
    if (c.distanceToSquared(this.eye) * this.min * this.min > r * r) return false;
    return this.f.intersectsSphere(this.s) || (shadow && this.reach > 0 && Math.abs(x - this.focus.x) < this.reach + r && Math.abs(z - this.focus.z) < this.reach + r);
  }
}
const radius = (m, o) => { const b = (m.solid || m.leaf).boundingSphere; return (b.radius + b.center.length()) * (o.s ?? 1) * Math.max(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); };

/** Immediate-mode collection of batches: call put() per object each frame. */
export class Herd {
  constructor(parent, shadow = true) { this.parent = parent; this.b = new Map(); this.shadow = shadow; this.cull = null; }
  begin() { for (const b of this.b.values()) b.begin(); }
  put(name, o) {
    let b = this.b.get(name); if (!b) { if (!models.has(name)) return; b = new Batch(name, this.parent, 8, this.shadow); this.b.set(name, b); }
    if (this.cull && !this.cull.sees(o.x || 0, o.y || 0, o.z || 0, radius(b.m, o), this.shadow)) return;
    b.add(o);
  }
  end() { for (const b of this.b.values()) b.end(); }
  dispose() { for (const b of this.b.values()) b.dispose(); this.b.clear(); }
}
/** Static scatter. cull() repacks the visible instances when the view has moved. */
export function scatter(parent, list, shadow = true) {
  const h = new Herd(parent, shadow); for (const o of list) h.put(o.m, o); h.end();
  const sets = [...h.b.values()].filter(b => b.n > 12).map(b => {
    const M = b.im.array.slice(0, b.n * 16), S = new Float32Array(b.n * 4), bs = (b.m.solid || b.m.leaf).boundingSphere;
    for (let i = 0; i < b.n; i++) { _m.fromArray(M, i * 16); _p.copy(bs.center).applyMatrix4(_m); S.set([_p.x, _p.y, _p.z, bs.radius * _m.getMaxScaleOnAxis() * 1.1 + .5], i * 4); }
    return { b, n: b.n, M, S, T: b.T.array.slice(0, b.n * 4), A: b.A.array.slice(0, b.n * 4), on: new Uint8Array(b.n).fill(1) };
  });
  h.cull = c => {
    for (const s of sets) {
      let changed = false;
      for (let i = 0; i < s.n; i++) { const v = c.sees(s.S[i * 4], s.S[i * 4 + 1], s.S[i * 4 + 2], s.S[i * 4 + 3], shadow) ? 1 : 0; if (v !== s.on[i]) { s.on[i] = v; changed = true; } }
      if (!changed) continue;
      const b = s.b; let k = 0;
      for (let i = 0; i < s.n; i++) if (s.on[i]) { b.im.array.set(s.M.subarray(i * 16, i * 16 + 16), k * 16); b.T.array.set(s.T.subarray(i * 4, i * 4 + 4), k * 4); b.A.array.set(s.A.subarray(i * 4, i * 4 + 4), k * 4); k++; }
      b.n = k; b.end();
    }
  };
  return h;
}
export { srgb };
