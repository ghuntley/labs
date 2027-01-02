// Small helpers and the state every shader of one engine shares.
import * as THREE from './three.js';
import { Fn, float, int, vec2, vec3, vec4, uniform, uniformArray, renderGroup, exp2, fract, dot, max, min, screenCoordinate, interleavedGradientNoise } from '../vendor/three.tsl.js';
import * as A from './assets.js';

export const INV_PI = 1 / Math.PI;
export const hdrNode = e => exp2(e.mul(14)).sub(1).div(256);
export const lum = c => dot(c, vec3(0.2126, 0.7152, 0.0722));
export const lumJS = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const num = (v, d = 0) => (v === undefined || v === null ? d : v === true ? 1 : v === false ? 0 : Number.isFinite(+v) ? +v : d);

// '#rrggbb' (sRGB), [r,g,b] (linear) or a number -> linear triple.
const _c = new THREE.Color();
export function rgb(v, d = [1, 1, 1]) {
  if (v === undefined || v === null) return d;
  if (Array.isArray(v)) return v.length >= 3 ? [+v[0], +v[1], +v[2]] : d;
  if (v.isColor) return [v.r, v.g, v.b];
  try { _c.set(v); return [_c.r, _c.g, _c.b]; } catch { return d; }
}
// As rgb(), but a plain number is a colour temperature, as in the art pipeline.
export const lightRGB = (v, d = [1, 1, 1]) => (typeof v === 'number' ? kelvin(v) : rgb(v, d));
export function kelvin(t) {
  t /= 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = [r, g, b].map(x => { x = clamp(x, 0, 255) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }), m = Math.max(...c);
  return c.map(x => x / m + (1 - x / m) * 0.2);
}

// Soft ceiling on the brightness of a colour, keeping its hue.
export function rolloff(c, knee, room = 1) {
  const l = lumJS(c[0], c[1], c[2]);
  if (l <= knee) return c.slice(0, 3);
  const over = l - knee, k = (knee + over / (1 + over / (knee * room))) / l;
  return [c[0] * k, c[1] * k, c[2] * k];
}
export const rolloffNode = Fn(([c, knee, room]) => {
  const l = max(lum(c), 1e-5), over = max(l.sub(knee), 0);
  return c.mul(min(l, knee).add(over.div(over.div(knee.mul(room)).add(1))).div(l));
}, { c: 'vec3', knee: 'float', room: 'float', return: 'vec3' });

export const hash12 = Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
}, { p: 'vec2', return: 'float' });
export const hash22 = Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.xx.add(q.yz).mul(q.zy));
}, { p: 'vec2', return: 'vec2' });
export const hash13 = Fn(([p]) => {
  const q = fract(p.mul(0.1031)).toVar();
  q.addAssign(dot(q, q.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
}, { p: 'vec3', return: 'float' });

// Karis' analytic fit of the split-sum environment BRDF.
export const envBRDF = Fn(([f0, r, nv]) => {
  const q = vec4(-1, -0.0275, -0.572, 0.022).mul(r).add(vec4(1, 0.0425, 1.04, -0.04));
  const a = min(q.x.mul(q.x), exp2(nv.mul(-9.28))).mul(q.x).add(q.y);
  return max(f0.mul(a.mul(-1.04).add(q.z)).add(a.mul(1.04).add(q.w)), vec3(0));
}, { f0: 'vec3', r: 'float', nv: 'float', return: 'vec3' });

// GGX specular times N.L.
export const ggx = Fn(([N, V, L, r, f0]) => {
  const H = V.add(L).normalize(), nl = dot(N, L).saturate(), nv = max(dot(N, V), 1e-3), nh = dot(N, H).saturate(), vh = dot(V, H).saturate();
  const a = r.mul(r), a2 = a.mul(a), d = nh.mul(nh).mul(a2.sub(1)).add(1);
  const D = a2.mul(INV_PI).div(d.mul(d));
  const vis = float(0.5).div(max(nl.mul(nv.mul(a.oneMinus()).add(a)).add(nv.mul(nl.mul(a.oneMinus()).add(a))), 1e-4));
  const f = vh.oneMinus(), f2 = f.mul(f), F = f0.add(f0.oneMinus().mul(f2.mul(f2).mul(f)));
  return F.mul(D.mul(vis).mul(nl));
}, { N: 'vec3', V: 'vec3', L: 'vec3', r: 'float', f0: 'vec3', return: 'vec3' });

export const hg = Fn(([c, g]) => {
  const g2 = g.mul(g);
  return g2.oneMinus().div(max(g2.add(1).sub(g.mul(c).mul(2)), 1e-3).pow(1.5).mul(4 * Math.PI));
}, { c: 'float', g: 'float', return: 'float' });

export const U1 = v => uniform(v).setGroup(renderGroup);
export const U2 = (x = 0, y = 0) => U1(new THREE.Vector2(x, y));
export const U3 = (x = 0, y = 0, z = 0) => U1(new THREE.Vector3(x, y, z));
export const U4 = (x = 0, y = 0, z = 0, w = 0) => U1(new THREE.Vector4(x, y, z, w));
export const UA = (n, type = 'vec4') => {
  const C = type === 'mat4' ? THREE.Matrix4 : type === 'vec3' ? THREE.Vector3 : THREE.Vector4;
  const arr = Array.from({ length: n }, () => new C());
  const node = uniformArray(arr, type); node.setGroup?.(renderGroup);
  return { arr, node, at: i => node.element(i) };
};

export function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// Shared tiling noise, loaded once per engine.
export function sharedTextures(q) {
  const T = { noise: solid(128, 128, 128), grime: solid(128, 128, 128), waves: solid(128, 128, 128), detail: solid(128, 128, 0), owned: [] };
  T.owned.push(T.noise, T.grime, T.waves, T.detail);
  let job = null;
  T.load = () => job ||= Promise.all(['noise', 'grime', 'waves', 'detail'].map(k => A.texture(`gfx/${k}.webp`, { max: q.level < 2 ? 256 : 0, aniso: Math.min(4, q.aniso) }).then(t => { T[k] = t; T.owned.push(t); }).catch(e => console.warn('gfx texture', k, e))));
  T.dispose = () => { for (const t of T.owned) t.dispose(); };
  return T;
}

// Per-pixel noise that changes every frame when temporal filtering is on.
export const dither = (G, ox = 0, oy = 0) => interleavedGradientNoise(screenCoordinate.xy.add(vec2(ox, oy)).add(G.frame.mul(5.588238)));

// Several vec4 arrays packed into one uniform buffer: WebGPU allows only twelve per stage.
export function pack(sizes) {
  const total = sizes.reduce((a, b) => a + b, 0), all = UA(total); let o = 0;
  return sizes.map(n => { const off = o; o += n; return { arr: all.arr.slice(off, off + n), at: i => all.node.element(typeof i === 'number' ? i + off : off ? int(i).add(off) : i) }; });
}
