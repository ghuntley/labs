// Engine-independent TSL helpers: BRDF terms, noise, normal mapping and small conveniences.
import * as THREE from '../three.gpu.js';
import { Fn, float, int, vec2, vec3, vec4, uniform, texture, attribute, normalMap, cameraWorldMatrix, cameraViewMatrix, max, min, mix, dot, exp2, fract, floor, sin, cos, Loop } from '../tsl.js';

export const KIT_SUN = 0, KIT_POINT = 1, KIT_SPOT = 2, KIT_AREA = 3, KIT_KEY = 4;
export const INV_PI = 1 / Math.PI, KIT_PI = Math.PI, KIT_INV_PI = INV_PI;

// Coerces numbers, arrays and nodes to a typed node.
const T = { float, vec2, vec3, vec4, int };
export function toNode(v, type) {
  if (v && v.isNode) return v;
  if (Array.isArray(v)) return T[type](...v);
  return T[type](v);
}
export const f1 = v => typeof v === 'number' ? float(v) : float(v);
export const f3 = v => Array.isArray(v) ? vec3(v[0], v[1], v[2]) : vec3(v);

export const kitLuma = c => dot(c, vec3(0.2126, 0.7152, 0.0722));
export const kitLum = kitLuma, kitSat = x => f1(x).saturate();
export const kitSafeNormalize = v => { const l = dot(v, v); return v.mul(max(l, 1e-12).inverseSqrt()); };
export const kitNorm = kitSafeNormalize;
export const kitFresnel = (N, V, power = 5) => dot(N, V).abs().oneMinus().saturate().pow(power);

export const kitD_GGX = Fn(([NoH, a]) => { const a2 = a.mul(a), d = NoH.mul(NoH).mul(a2.sub(1)).add(1); return a2.div(max(d.mul(d).mul(Math.PI), 1e-7)); }, { NoH: 'float', a: 'float', return: 'float' });
export const kitV_Smith = Fn(([NoV, NoL, a]) => {
  const a2 = a.mul(a), gv = NoL.mul(NoV.mul(NoV).mul(a2.oneMinus()).add(a2).sqrt()), gl = NoV.mul(NoL.mul(NoL).mul(a2.oneMinus()).add(a2).sqrt());
  return float(0.5).div(max(gv.add(gl), 1e-5));
}, { NoV: 'float', NoL: 'float', a: 'float', return: 'float' });
export const kitF_Schlick = Fn(([f0, VoH]) => { const f = VoH.saturate().oneMinus().pow(5); return f0.add(vec3(f0.g.mul(50).saturate()).sub(f0).mul(f)); }, { f0: 'vec3', VoH: 'float', return: 'vec3' });
// Karis' analytic fit of the split-sum environment BRDF.
export const envBRDFApprox = Fn(([rough, NoV]) => {
  const r = vec4(rough).mul(vec4(-1, -0.0275, -0.572, 0.022)).add(vec4(1, 0.0425, 1.04, -0.04));
  const a004 = min(r.x.mul(r.x), exp2(NoV.mul(-9.28))).mul(r.x).add(r.y);
  return vec2(-1.04, 1.04).mul(a004).add(r.zw);
}, { rough: 'float', NoV: 'float', return: 'vec2' });
export const kitEnvAB = envBRDFApprox;
export const kitEnvBRDF = (f0, rough, NoV) => { const ab = envBRDFApprox(rough, NoV), c = f3(f0); return c.mul(ab.x).add(ab.y.mul(c.g.mul(50).saturate())); };
export const kitSpecOcc = (NoV, ao, rough) => max(f1(NoV).add(ao), 1e-4).pow(exp2(f1(rough).mul(-16).sub(1))).sub(1).add(ao).saturate();
// Multi-bounce ambient occlusion (Jimenez).
export const kitMultiBounce = (v, alb) => { const a = alb.mul(2.0404).sub(0.3324), b = alb.mul(-4.7951).add(0.6417), c = alb.mul(2.7552).add(0.6903); return max(vec3(v), a.mul(v).add(b).mul(v).add(c).mul(v)); };
export const kitF0 = s => s.f0 || mix(vec3(0.04).mul(s.specular), s.albedo, s.metal);
export const kitAtten = Fn(([d2, range, radius, decay]) => {
  const r2 = d2.div(max(range.mul(range), 1e-6)), w = r2.mul(r2).oneMinus().saturate(), q = max(d2, radius.mul(radius).add(0.01));
  return w.mul(w).div(decay.equal(2).select(q, q.pow(decay.mul(0.5))));
}, { d2: 'float', range: 'float', radius: 'float', decay: 'float', return: 'float' });
export const kitSH = (c0, cx, cy, cz, n) => max(vec3(0), c0.add(cx.mul(n.x)).add(cy.mul(n.y)).add(cz.mul(n.z)));

// Hashes without sine, stable across GPUs (Dave Hoskins).
export const kitHash = Fn(([p]) => {
  const q = fract(vec3(p).mul(0.1031)).toVar(); q.addAssign(dot(q, q.zyx.add(31.32))); return fract(q.x.add(q.y).mul(q.z));
}, { p: 'vec3', return: 'float' });
export const hash2 = Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar(); q.addAssign(dot(q, q.yzx.add(33.33))); return fract(q.x.add(q.y).mul(q.z));
}, { p: 'vec2', return: 'float' });
export const kitValueNoise = Fn(([p]) => {
  const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
  const h = (x, y, z) => kitHash(i.add(vec3(x, y, z)));
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y), mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z);
}, { p: 'vec3', return: 'float' });
export const noise2 = Fn(([p]) => {
  const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
  const h = (x, y) => hash2(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
}, { p: 'vec2', return: 'float' });
export function kitFbm(p, octaves = 4) {
  const q = vec3(p).toVar(), s = float(0).toVar(), a = float(0.5).toVar();
  Loop({ start: int(0), end: int(octaves), name: 'kOct' }, () => { s.addAssign(kitValueNoise(q).mul(a)); q.assign(q.mul(2.03).add(17.1)); a.mulAssign(0.5); });
  return s.div(1 - Math.pow(0.5, octaves));
}

export const viewToWorldDir = v => vec3(v).transformDirection(cameraWorldMatrix);
export const worldToViewDir = v => vec3(v).transformDirection(cameraViewMatrix);
// Tangent-space normal map sample -> world-space normal.
export const kitNormalMap = (texNode, scale = 1) => viewToWorldDir(normalMap(texNode.isTexture ? texture(texNode) : texNode, typeof scale === 'number' ? vec2(scale) : vec2(scale)));
export function kitTriplanar(tex, P, N, scale = 1) {
  const t = tex.isNode ? tex : texture(tex), w0 = N.abs().pow(4), w = w0.div(w0.x.add(w0.y).add(w0.z).max(1e-4)), q = P.mul(scale);
  return t.sample(q.zy).mul(w.x).add(t.sample(q.xz).mul(w.y)).add(t.sample(q.xy).mul(w.z));
}
// A vertex attribute, or `fallback` when the geometry does not have it.
export const kitAttr = (name, type = 'vec4', fallback = 0) => Fn((b) => b.hasGeometryAttribute(name) ? attribute(name, type) : toNode(fallback, type), type)();

// Bends the world down away from `origin`, as on a small planet of the given radius.
export function kitCurveWorld(P, { origin = vec3(0), radius = 500, axis = null } = {}) {
  const d = P.sub(origin), r = float(radius);
  const h = axis ? dot(d, axis) : d.xz.length();
  return P.sub(vec3(0, h.mul(h).div(r.mul(2)), 0));
}

export function kitUniform(v) {
  if (v?.isNode) return v;
  if (typeof v === 'number') return uniform(v);
  if (typeof v === 'boolean') return uniform(v ? 1 : 0);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return uniform(v.length === 2 ? new THREE.Vector2(...v) : v.length === 3 ? new THREE.Vector3(...v) : new THREE.Vector4(...v));
  if (typeof v === 'string') return uniform(new THREE.Color(v));
  return uniform(v?.clone ? v.clone() : v);
}
export function setUniform(u, v) {
  const c = u.value;
  if (typeof c === 'number' || typeof c === 'boolean') { u.value = typeof v === 'boolean' ? +v : v; return; }
  if (Array.isArray(v) || ArrayBuffer.isView(v)) { if (c.isColor) c.setRGB(v[0], v[1], v[2]); else c.fromArray(v); return; }
  if (c.isColor && (typeof v === 'number' || typeof v === 'string')) { c.set(v); return; }
  if (typeof v === 'number' && c.setScalar) { c.setScalar(v); return; }
  if (c.copy && v) c.copy(v); else u.value = v;
}

export const equirect = d => vec2(d.z.atan(d.x).mul(0.5 / Math.PI).add(0.5), d.y.clamp(-1, 1).acos().mul(INV_PI));   // v = 0 up
export const equirectDir = uv => { const phi = uv.x.sub(0.5).mul(2 * Math.PI), th = uv.y.mul(Math.PI), s = sin(th); return vec3(cos(phi).mul(s), cos(th), sin(phi).mul(s)); };
export const ign = p => fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715)))));
export const kitIGN = ign;
