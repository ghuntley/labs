// A reflection probe captured inside the room on stage, so that polished floors, brass and
// glass mirror the room they stand in. Reflections are corrected against the room's box.
import * as THREE from '../three.js';
import { LU } from '../lighting.js';
import { T } from '../../../core/tuning.js';

let rt = null;
export function clearProbe() { LU.uProbeC.value.w = 0; if (rt) { rt.dispose(); rt = null; } }

export function captureProbe(R, S, hide = []) {
  clearProbe();
  if (!R.q.probe || !S.indoor || !S.shellOf) return false;
  const sh = S.shellOf, hw = sh.w / 2, hd = sh.d / 2, H = Math.min(sh.h, 14);
  // an open spot near the middle
  let at = null;
  for (const [x, z] of [[0, 0], [0.3, 0.2], [-0.3, -0.2], [0.4, -0.4], [-0.4, 0.4], [0, 0.6], [0, -0.6]]) {
    const p = new THREE.Vector3(x * hw, Math.min(1.7, H * 0.55), z * hd);
    if (!S.block.at(p.x, p.y, p.z) && !S.block.at(p.x + 0.4, p.y, p.z) && !S.block.at(p.x - 0.4, p.y, p.z) && !S.block.at(p.x, p.y, p.z + 0.4) && !S.block.at(p.x, p.y, p.z - 0.4)) { at = p; break; }
  }
  if (!at) return false;
  const was = hide.map(o => o.visible), f = R.focus.clone(); hide.forEach(o => o.visible = false);
  R.focus.copy(at); R.updateLights(0);
  if (R.sunDir) { const r = R.look.shadowR; R.sun.aim(R.sunDir, R.focus, r * 0.45, r); }
  // the same size as the stock probes, or every shader would be rebuilt
  const size = R.envMap?.image?.[0]?.width || 256, sm = R.r.shadowMap;
  try {
    sm.autoUpdate = false; sm.needsUpdate = true;
    rt = R.pmrem.fromScene(R.scene, 0, 0.1, 80, { size, position: at });
  } finally { sm.autoUpdate = true; hide.forEach((o, i) => o.visible = was[i]); R.focus.copy(f); R.keySnap = true; }
  R.scene.environment = rt.texture; R.scene.environmentIntensity = T.probeK; R.scene.environmentRotation.set(0, 0, 0);
  LU.uProbeC.value.set(at.x, at.y, at.z, 1);
  const k = sh.boxed ? 1 : 0.85;
  LU.uProbeLo.value.set(-hw * k, 0, -hd); LU.uProbeHi.value.set(hw * k, H * (sh.boxed ? 1 : 0.85), hd);
  return true;
}
