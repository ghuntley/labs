// Exposure-relative limits for character light. The renderer's tone curve doubles the scene before ACES,
// so uExp.x is about twice the renderer's own exposure.
import * as THREE from '../../gfx/three.js';
import { TUNING as T } from './tuning.js';

// uExp: x exposure, y strength of the diffuse shoulder, z scale on every specular limit.
// uSkinG: x target brightness of fair skin (exposed units), y compression, z strength, w colour balance.
// uSkinC: rgb gain on skin for the current grade, w strength of the shaping light.
// uEyeG: rgb gain on eyes for the current grade, w most that dim skin may be lifted.
export const EXPOSURE = {
  uExp: { value: new THREE.Vector3(2, 1, 1) }, uSkinG: { value: new THREE.Vector4(0.2, 0.5, 1, 0.5) },
  uSkinC: { value: new THREE.Vector4(1, 1, 1, 1) }, uEyeG: { value: new THREE.Vector4(1, 1, 1, 2) },
};
export const EXPOSURE_PARS = 'uniform vec3 uExp; uniform vec4 uSkinG; uniform vec4 uSkinC; uniform vec4 uEyeG;\n#define vExp uExp\n';

/** e: the renderer's exposure. key: how bright the scene is meant to look. */
export function setExposure(e, key = 0.12) {
  EXPOSURE.uExp.value.set(Math.min(16, Math.max(0.1, e * T.expScale)), T.lightShoulder, 1 / Math.max(0.05, T.specLimit));
  const target = T.skinTarget * Math.pow(Math.min(0.3, Math.max(0.05, key)) / 0.1, T.skinFollow);
  EXPOSURE.uSkinG.value.set(target, T.skinCompress, T.skinGuard, T.skinBalance);
  EXPOSURE.uSkinC.value.set(1, 1, 1, T.skinShape);
  EXPOSURE.uEyeG.value.set(1, 1, 1, T.skinLiftMax);
}
setExposure(1.1);
