// Stub of the gpu material API. See kit/webgpu/api.md.
import * as THREE from '../three.gpu.js';
import * as T from '../tsl.js';
import { registerMaterial } from '../core/engine.js';
export const KIT_SUN = 0, KIT_POINT = 1, KIT_SPOT = 2, KIT_AREA = 3, KIT_KEY = 4;
const libs = new WeakMap(); let active = null;
export function kitLib(engine) {
  if (libs.has(engine)) return libs.get(engine);
  const one = () => T.float(1), zero = () => T.vec3(0), up = () => T.vec3(0, 1, 0);
  const k = { KIT_Q: engine.q.level, KIT_SHADOWS: false, KIT_TAA: false, KIT_BAKED: false, KIT_CHAR: false, KIT_HOST: false, KIT_SUN, KIT_POINT, KIT_SPOT, KIT_AREA, KIT_KEY,
    kitTime: () => T.time, kitWind: zero, kitWet: () => T.float(0), kitSnow: () => T.float(0), kitRain: () => T.float(0), kitExposure: one, kitSunDir: up, kitSunColor: () => T.vec3(3), kitNoise: () => T.float(0.5), kitScreenUv: () => T.screenUV, kitCameraPos: () => T.cameraPosition,
    kitSunShadow: one, kitSun: () => ({ L: up(), color: T.vec3(3), unshadowed: T.vec3(3), shadow: one(), dist: T.float(1e4), radius: T.float(0), diffuse: one(), specular: one(), type: T.int(0), valid: T.bool(true), isSun: true }),
    kitLightCount: () => T.int(0), kitGetLight: () => k.kitSun(), kitEachLight() {}, kitLightSum: zero, kitIrradiance: () => T.vec3(1), kitSkyVis: one, kitEnv: () => T.vec3(0.3), kitReflection: () => T.vec3(0.3), kitPlanarReflection: () => T.vec4(0),
    kitGatherIndirect: () => ({ E: T.vec3(1), radiance: T.vec3(0.3), R: up(), dir: up(), ao: one(), specOcc: one() }), kitBRDF() {}, kitAmbient() {}, kitShade: s => s.albedo,
    kitSurface: (P, N, albedo, rough, metal) => ({ P, N, Ng: N, V: up(), albedo, rough, metal, ao: one(), alpha: one(), specular: one(), emissive: zero(), sunVis: one(), thickness: one(), bakeE: zero(), bakeD: zero(), baked: T.float(0), custom0: T.vec4(0), custom1: T.vec4(0), uv: T.uv(), vary: {} }),
    kitEnvBRDF: f0 => f0, kitD_GGX: one, kitV_Smith: one, kitF_Schlick: f0 => f0, kitSH: c0 => c0, kitFog: () => T.vec4(0), kitApplyFog: c => c, kitFinish: (c, a) => T.vec4(c, a),
    kitHasScene: () => false, kitSceneDepth: () => T.float(1e4), kitSceneColor: zero, kitViewDepth: () => T.float(1), fn: f => T.Fn(f)() };
  libs.set(engine, k); active = k; return k;
}
export const defineFamily = (name, make) => registerMaterial('gpu', name, (p, e) => make(p, e, kitLib(e)));
export function defineBakeDecoder() {}
const attach = (m, u = {}) => { m.userData.kit = { uniforms: u, set(n, v) { if (u[n]) u[n].value = v; }, get: n => u[n]?.value, setLight() {}, setBake() {} }; return m; };
export function lit(engine, p = {}, h = {}) {
  const color = Array.isArray(p.color) ? new THREE.Color(...p.color) : p.color ?? 0xffffff;
  return attach(new THREE.MeshStandardNodeMaterial({ color, map: p.map || null, normalMap: p.normalMap || null, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 }), h.uniforms);
}
export function kitShader(engine, s = {}) {
  const k = kitLib(engine), m = new THREE.MeshBasicNodeMaterial({ transparent: !!s.transparent });
  m.colorNode = T.Fn(() => T.vec4(s.fragment({ P: T.positionWorld, N: T.normalWorld, V: T.cameraPosition.sub(T.positionWorld).normalize(), uv: T.uv() }, k)))();
  return attach(m, s.uniforms);
}
export const kitTime = () => active.kitTime();
