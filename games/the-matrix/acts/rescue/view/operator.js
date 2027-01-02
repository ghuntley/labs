// The camera operator: eases the drawn camera of a composed shot onto the subject's real eyes,
// so tight close-ups hold whatever the animation does. Runs in every set a rescue beat visits.
import * as THREE from '../../../vendor/three.module.min.js';
import { eyesOf } from '../coverage.js';
import { TUNE as T } from '../tuning.js';

const L = new THREE.Vector3(), R = new THREE.Vector3(), D = new THREE.Vector3(), look = new THREE.Vector3();

export function realEyes(fig, out) {
  const b = fig?.bones; if (!b?.head) return null;
  fig.root.updateMatrixWorld(true);
  if (b.eyeL && b.eyeR) return b.eyeL.getWorldPosition(out).add(b.eyeR.getWorldPosition(R)).multiplyScalar(0.5);
  const k = (fig.height || 1.8) / 1.8;
  return b.head.localToWorld(out.set(0, 0.08 * k, 0.08 * k));
}

export function operate(V) {
  let key = null, age = 0; const off = new THREE.Vector3();
  return (dt, rdt, g) => {
    const c = g.cam, s = c.s || c.custom, on = s?.rescue?.on;
    if (!on || c.blend || c.mode === 'follow') { key = null; return; }
    // Leave the lens alone when something else has taken it over for this frame.
    const cam = V.camera;
    if (Math.abs(cam.position.x - c.pos[0]) > 0.3 || Math.abs(cam.position.z - c.pos[2]) > 0.3) return;
    const a = on.a, fig = a.visible && !a.removed ? V.figure(a) : null;
    if (!fig || !realEyes(fig, L)) return;
    const e = on.live ? eyesOf(a) : on.eye;
    D.set(L.x - e[0], L.y - e[1], L.z - e[2]);
    if (D.length() > T.coverLockM * 2) D.set(0, 0, 0); else D.clampLength(0, T.coverLockM);
    D.multiplyScalar(on.k);
    if (key !== s || age < 0.15) { if (key !== s) { key = s; age = 0; } off.copy(D); }
    else off.lerp(D, 1 - Math.exp(-T.coverLockK * rdt));
    age += rdt;
    cam.position.add(off);
    const sw = V.settings?.motion ?? 1, sh = V.settings?.shake ?? 1;
    cam.up.set(0, 1, 0); cam.lookAt(look.fromArray(c.look).add(off)); cam.rotateZ(c.roll * sw + c.shake[2] * sh);
    cam.updateMatrixWorld();
  };
}
