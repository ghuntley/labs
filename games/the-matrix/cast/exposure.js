// Follows the renderer's exposure so highlight limits on characters hold in dark and bright scenes alike.
import * as THREE from '../vendor/three.module.min.js';
import { TUNING as T } from './tuning.js';

// uExp: x exposure, y strength of the diffuse shoulder, z scale on every specular limit.
export const EXPOSURE = { uExp: { value: new THREE.Vector3(1, 0, 1) } };
export const EXPOSURE_PARS = 'uniform vec3 uExp;\n#define vExp uExp\n';

/** Keeps EXPOSURE in step with R. Returns a function that stops following. */
export function followExposure(R) {
  const u = EXPOSURE.uExp.value; u.set(1, 0, 1);
  if (!R?.fxLight || !R.onBeforeRender) return () => {};
  const sync = () => {
    const e = R.exposure ?? R.fxLight.sceneExposure;
    // When the renderer limits lamp light on characters itself, ours steps back.
    const shared = !!R.charLimits && R.charLimits.light > 0;
    const k = shared ? T.limitShare : 1, ks = shared ? T.specShare : 1;
    u.set(Math.min(16, Math.max(0.1, e > 0 ? e : 1)), T.lightShoulder * k, 1 / Math.max(0.05, T.specLimit * ks));
  };
  sync();
  const off = R.onBeforeRender(sync);
  return () => { if (typeof off === 'function') off(); u.set(1, 0, 1); };
}
