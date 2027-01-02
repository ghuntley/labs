// Public entry for gpu material families. Import only from files under a gpu/ folder.
//   import { defineFamily, lit, kitShader, kitLib } from '../../webgpu/lighting.js';
import { registerMaterial, hasMaterial } from '../core/engine.js';
export { lit, kitShader, defineBakeDecoder } from './material.js';
export { crowdSkin } from './crowd.js';
export { createStrands, growStrands } from './strands.js';
export { kitSkinDetail, kitEye, kitEyeVertex, fitEye, kitUvFrame, kitSkinTransmit } from './character.js';
export * from './tsl-kit.js';

const libs = new WeakMap(); let active = null;
export function bindLib(engine, lib) { libs.set(engine, lib); active = lib; }
export function kitLib(engine) {
  const k = engine ? libs.get(engine) : active;
  if (!k) throw new Error('kit: kitLib() needs an engine created on the gpu backend');
  return k;
}
const standIns = new Set(), owners = new Set();
export function defineFamily(name, make) { standIns.delete(name); owners.add(name); registerMaterial('gpu', name, (p, e) => make(p || {}, e, kitLib(e))); }
export function defineFallback(name, make, builtin = false) {
  if (hasMaterial('gpu', name)) return;
  if (!builtin) standIns.add(name);
  registerMaterial('gpu', name, (p, e) => make(p || {}, e, kitLib(e)));
}
export const isStandIn = name => standIns.has(name);
export const isOwned = name => owners.has(name);
// Families registered by their owners and the stand-ins still in place.
export const familyStatus = () => ({ owned: [...owners], standIns: [...standIns] });

// Module-level forms bound to the most recent engine.
const fwd = n => (...a) => kitLib()[n](...a);
export const kitTime = fwd('kitTime'), kitWind = fwd('kitWind'), kitWet = fwd('kitWet'), kitSnow = fwd('kitSnow'), kitRain = fwd('kitRain'), kitExposure = fwd('kitExposure');
export const kitSunDir = fwd('kitSunDir'), kitSunColor = fwd('kitSunColor'), kitNoise = fwd('kitNoise'), kitScreenUv = fwd('kitScreenUv'), kitCameraPos = fwd('kitCameraPos');
export const kitSunShadow = fwd('kitSunShadow'), kitSun = fwd('kitSun'), kitLightCount = fwd('kitLightCount'), kitGetLight = fwd('kitGetLight'), kitEachLight = fwd('kitEachLight'), kitLightSum = fwd('kitLightSum');
export const kitIrradiance = fwd('kitIrradiance'), kitSkyVis = fwd('kitSkyVis'), kitEnv = fwd('kitEnv'), kitReflection = fwd('kitReflection'), kitPlanarReflection = fwd('kitPlanarReflection'), kitGatherIndirect = fwd('kitGatherIndirect');
export const kitBRDF = fwd('kitBRDF'), kitAmbient = fwd('kitAmbient'), kitShade = fwd('kitShade'), kitSurface = fwd('kitSurface');
export const kitFog = fwd('kitFog'), kitApplyFog = fwd('kitApplyFog'), kitFinish = fwd('kitFinish');
export const kitHasScene = fwd('kitHasScene'), kitSceneDepth = fwd('kitSceneDepth'), kitSceneColor = fwd('kitSceneColor'), kitViewDepth = fwd('kitViewDepth');
export const kitShadeSplit = fwd('kitShadeSplit'), kitBeginSurface = fwd('kitBeginSurface'), kitAmbientE = fwd('kitAmbientE');
