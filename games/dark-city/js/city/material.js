// Uniforms and materials shared by everything the city draws.
import * as THREE from '../vendor/three.js';
import { hostMaterial, depthMaterials, isBare, setting } from './host.js';
import { vertexHead, vertexMain, fragHead, fragBody, SURFACE, LIGHT, depthHooks } from './glsl.js';
import { TUNE } from './tuning.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v3 = (a = [0, 0, 0]) => ({ value: new THREE.Vector3(...a) });

export function cityUniforms(R) {
  const bare = isBare(R);
  return {
    uCyT: v4(0, 0, TUNE.wetDefault, 1),
    uCyK: v4(TUNE.windowK, TUNE.shopK, TUNE.signK, TUNE.glowK),
    uCyL: v4(TUNE.streetGlowK, TUNE.streetGlowM, TUNE.skyFillK, TUNE.floodK),
    uCyS: v4(setting(R, 'shake'), setting(R, 'flash'), setting(R, 'motion'), 0),
    uCyM: v4(TUNE.telescopeDepthM, TUNE.slideM, TUNE.rippleM, TUNE.morphBandM),
    uCyN: v4(TUNE.twistStep, TUNE.morphSwellM, TUNE.tremorM, TUNE.telescopeOvershoot),
    uCyW: v4(0, 0, 0, bare ? 1 : 0.35),
    uGlowC: v3(TUNE.glowColor), uStrainC: v3(TUNE.strainColor),
    uStreetC: v3([1.0, 0.72, 0.42]), uSkyC: v3([0.32, 0.42, 0.46]), uSkyH: v3([0.10, 0.12, 0.11]),
  };
}

const NONE = {};
export function refreshUniforms(R, U, s) {
  const on = TUNE.on, L = on.cityLight ? (s.light ?? 1) : 0, g = s.gain || NONE;
  U.uCyT.value.set(s.time, s.day, s.wet, 1 - s.day);
  U.uCyK.value.set(TUNE.windowK * (g.window ?? 1), TUNE.shopK * (g.shop ?? 1), TUNE.signK * (g.sign ?? 1), on.glow ? TUNE.glowK * (g.glow ?? 1) : 0);
  U.uCyL.value.set(TUNE.streetGlowK * L * (g.street ?? 1), TUNE.streetGlowM * (g.streetReach ?? 1), TUNE.skyFillK * L * (1 + s.day) * (g.fill ?? 1), TUNE.floodK * L * (g.flood ?? 1));
  U.uCyS.value.set(on.tremor ? setting(R, 'shake') : 0, on.flicker ? setting(R, 'flash') : 0, setting(R, 'motion'), s.ground || 0);
  U.uCyM.value.set(on.telescope ? TUNE.telescopeDepthM : 0, on.slide ? TUNE.slideM : 0, TUNE.rippleM * setting(R, 'motion'), TUNE.morphBandM);
  U.uCyN.value.set(TUNE.twistStep, TUNE.morphSwellM, TUNE.tremorM * (on.tremor ? setting(R, 'shake') : 0), TUNE.telescopeOvershoot);
  U.uGlowC.value.set(...(g.glowColor || TUNE.glowColor)); U.uStrainC.value.set(...(g.strainColor || TUNE.strainColor));
  if (g.streetColor) U.uStreetC.value.set(...g.streetColor);
  const d = s.day;
  U.uSkyC.value.set(0.32 + (0.5 - 0.32) * d, 0.42 + (0.65 - 0.42) * d, 0.46 + (0.9 - 0.46) * d);
  U.uSkyH.value.set(0.10 + 0.7 * d, 0.12 + 0.62 * d, 0.11 + 0.55 * d);
}

export function buildingMaterials(R, T, U, tables, signs) {
  const level = R.q?.level ?? 2;
  const uniforms = { ...T.uniforms, ...U, tBld: tables.b.uniform, tSigns: { value: signs.tex } };
  const make = cut => {
    const hooks = { defines: '#define CY_HASNORMAL' + (cut ? '\n#define CY_CUT' : ''), uniforms, vhead: vertexHead(), vertex: vertexMain(),
      fhead: fragHead(level, T.textured) + fragBody(), surface: SURFACE, light: LIGHT, ...depthHooks() };
    const key = `bld${level}${T.textured ? 't' : ''}${cut ? 'c' : ''}`;
    const mat = hostMaterial(R, key, hooks, { lambert: level === 0, units: 7 });
    const [depth, dist] = depthMaterials(key, hooks);
    return { mat, depth, dist };
  };
  return [make(false), make(true)];
}
