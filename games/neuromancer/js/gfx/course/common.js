// Shared pieces of the course renderers: uniforms, shader snippets and resource bookkeeping.
import * as THREE from '../three.js';
import { U } from '../materials.js';
import { loadTex } from '../assets.js';

export const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
export const rgb = (c, k = 1) => { const q = C(c, k); return [q.r, q.g, q.b]; };
export const uni = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && v.isUniformShared ? v.u : { value: v }]));
export const share = u => ({ isUniformShared: true, u });

export const tex = (n, o = {}) => loadTex(`course/${n}.webp`, { srgb: false, repeat: true, ...o });

export const GLSL = `
uniform float uTime; uniform sampler2D uNoise;
#define PI 3.14159265
float sat(float x){ return clamp(x,0.0,1.0); }
float lum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
float h11(float p){ p = fract(p*0.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }
// antialiased line of half width w at distance d
float ln(float d, float w){ float f = max(fwidth(d),1e-5); return (1.0-smoothstep(w-f, w+f, abs(d)))*min(1.0, w*2.0/f+0.15); }
float gridl(vec2 p, float w){ vec2 q = abs(fract(p-0.5)-0.5); vec2 f = max(fwidth(p),vec2(1e-5)); vec2 a = (1.0-smoothstep(vec2(w)-f, vec2(w)+f, q))*min(vec2(1.0), w*2.0/f+0.1); return max(a.x,a.y)*(1.0-smoothstep(0.3,0.8,max(f.x,f.y))); }
vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0,0.0,1.0); }
vec4 hexc(vec2 p){ const vec2 s = vec2(1.0,1.7320508); vec4 c = floor(vec4(p,p-vec2(0.5,1.0))/s.xyxy)+0.5; vec4 h = vec4(p-c.xy*s, p-(c.zw+0.5)*s); return dot(h.xy,h.xy)<dot(h.zw,h.zw) ? vec4(h.xy,c.xy) : vec4(h.zw,c.zw+0.5); }
float hexd(vec2 p){ p = abs(p); return max(dot(p,vec2(0.5,0.8660254)),p.x); }
`;

// Atmosphere shared by every surface of one course.
export const FOG = `
uniform vec4 uFogC; uniform vec4 uFogP; uniform vec3 uFogG; uniform vec3 uGlowD; // colour, density | height falloff, base, start, max | glow toward uGlowD
vec3 fogCol(vec3 d){ return uFogC.rgb + uFogG*pow(sat(dot(d,uGlowD)),6.0); }
float fogAmt(vec3 p, float d){ float f = uFogC.a*max(d-uFogP.z,0.0);
  if (uFogP.x>0.0){ float y0 = cameraPosition.y-uFogP.y, dy = p.y-cameraPosition.y; float k = abs(dy)>0.01 ? (1.0-exp(-uFogP.x*dy))/(uFogP.x*dy) : 1.0; f *= exp(-uFogP.x*max(y0,-30.0))*min(k,8.0); }
  return min(1.0-exp(-f), uFogP.w); }
`;
export function fogU({ c = '#000000', k = 1, d = 0.002, h = 0, y = 0, start = 0, max = 1, glow = '#000000', gk = 1, dir = [0, 0, -1] } = {}) {
  const f = C(c, k);
  return { uFogC: { value: new THREE.Vector4(f.r, f.g, f.b, d) }, uFogP: { value: new THREE.Vector4(h, y, start, max) }, uFogG: { value: C(glow, gk) }, uGlowD: { value: new THREE.Vector3(...dir).normalize() } };
}

export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

export function shader(vs, fs, u = {}, o = {}) {
  return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: GLSL + fs, uniforms: { uTime: U.uTime, uNoise: U.uNoise, ...uni(u) }, ...o });
}

// Keeps track of what a course creates so that all of it is freed.
export class Bag {
  constructor() { this.items = new Set(); this.cache = new Map(); }
  own(o) { this.items.add(o); return o; }
  get(key, make) { let v = this.cache.get(key); if (!v) { v = this.own(make()); this.cache.set(key, v); } return v; }
  dispose() { for (const o of this.items) o.dispose?.(); this.items.clear(); this.cache.clear(); }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function mat4(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, out = _m) {
  return out.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

// Collects instances, then builds one InstancedMesh.
export class Many {
  constructor(geo, mat, extra = 0) { this.geo = geo; this.mat = mat; this.M = []; this.Cc = []; this.X = []; this.extra = extra; }
  add(m, c = [1, 1, 1], x) { for (let i = 0; i < 16; i++) this.M.push(m.elements[i]); if (c.isColor) this.Cc.push(c.r, c.g, c.b); else this.Cc.push(c[0], c[1], c[2]); if (this.extra) for (let i = 0; i < this.extra; i++) this.X.push(x?.[i] ?? 0); return this; }
  get n() { return this.M.length / 16; }
  build(bag) {
    const n = this.n; if (!n) return null;
    let g = this.geo;
    if (this.extra) { g = bag.own(this.geo.clone()); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(this.X), this.extra)); }
    const im = bag.own(new THREE.InstancedMesh(g, this.mat, n));
    im.instanceMatrix.array.set(this.M); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.Cc), 3);
    im.computeBoundingSphere(); return im;
  }
}

// A flat stand-in for the irradiance volume, so that open courses get volumetric haze too.
export function haze(R, { d = 0.004, c = '#202838', k = 1, far = 200, h = 0, y = 0, noise = 0.5, g = 0.6, sunD = [0, 1, 0], sunC = [0, 0, 0] } = {}) {
  if (!R.q.vol) return null;
  const col = C(c, k), f = THREE.DataUtils.toHalfFloat, t = new THREE.Data3DTexture(new Uint16Array([f(col.r), f(col.g), f(col.b), f(1)]), 1, 1, 1);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.needsUpdate = true;
  return { tex: t, noise: U.uNoise.value, lo: [-1e5, -1e5, -1e5], hi: [1e5, 1e5, 1e5], density: d, falloff: h, base: y, amb: 1, far, g, noiseK: noise,
    sunD: new THREE.Vector3(...sunD).normalize(), sunC: new THREE.Vector3(...sunC), out: new THREE.Vector3(col.r, col.g, col.b), lights: [], all: [] };
}
export const volLight = (x, y, z, r, c, i, soft = 4) => ({ p: [x, y, z, r], c: [c[0] * i, c[1] * i, c[2] * i, soft], d: [0, -1, 0, -2] });
