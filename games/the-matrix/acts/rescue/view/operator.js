// The camera operator: eases the drawn camera of a composed shot onto the subject's real eyes,
// so tight close-ups hold whatever the animation does. Runs in every set a rescue beat visits.
import * as THREE from '../../../vendor/three.module.min.js';
import { eyesOf } from '../coverage.js';
import { TUNE as T } from '../tuning.js';
import { bare } from './kit.js';

const L = new THREE.Vector3(), R = new THREE.Vector3(), D = new THREE.Vector3(), look = new THREE.Vector3();

export function realEyes(fig, out) {
  const b = fig?.bones; if (!b?.head) return null;
  fig.root.updateMatrixWorld(true);
  if (b.eyeL && b.eyeR) return b.eyeL.getWorldPosition(out).add(b.eyeR.getWorldPosition(R)).multiplyScalar(0.5);
  const k = (fig.height || 1.8) / 1.8;
  return b.head.localToWorld(out.set(0, 0.08 * k, 0.08 * k));
}

// Stand-in for the renderer's shot lighting where that is missing: one soft key on the subject of a
// close shot, from the side the set's light comes from. Only sets that ask for it (`env.shotLight`) get it.
function standIn(V) {
  const Rn = V.R;
  if (!Rn?.addLight || Rn.shotLight || bare(Rn) || Rn.q.detail < 1) return null;
  let l = null, home = null;
  const to = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3();
  return g => {
    const env = g.setDef?.env?.shotLight; if (!env || !env.from) return;
    if (home !== V.root) {
      home = V.root;
      l = Rn.addLight({ type: 'spot', pos: [0, 2, 0], target: [0, 1, 0], color: env.color || '#e8f0f0', intensity: 0, range: 4, angle: 0.45, penumbra: 1, radius: 0.4, only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, priority: 5, temp: true, parent: V.root, shotRig: true });
    }
    if (!l) return;
    const c = g.cam, d = { ...env, ...(g.shotLight || {}), ...(c.light && typeof c.light === 'object' ? c.light : {}) };
    const a = c.subject, fig = a && V.figure(a);
    if (c.mode === 'follow' || c.light === false || d.off || !fig || !realEyes(fig, at)) { l.intensity = 0; return; }
    if (d.at) at.fromArray(d.at);
    to.subVectors(V.camera.position, at); const dist = to.length(), span = dist * 2 * Math.tan(V.camera.fov * Math.PI / 360);
    const w = 1 - THREE.MathUtils.smoothstep(span, 1.3, 3.2);
    to.y = 0; to.normalize(); side.set(to.z, 0, -to.x);   // screen right
    dir.fromArray(d.from).sub(at); dir.y = 0; dir.normalize();
    const s = d.side === 'left' || d.side === -1 ? -1 : d.side === 'right' || d.side === 1 ? 1 : dir.dot(side) >= 0 ? 1 : -1;
    const ang = (d.angle ?? 65) * Math.PI / 180, el = (d.elevation ?? 28) * Math.PI / 180;
    dir.copy(to).multiplyScalar(Math.cos(ang)).addScaledVector(side, s * Math.sin(ang)).multiplyScalar(Math.cos(el)); dir.y = Math.sin(el);
    l.position.copy(at).addScaledVector(dir, 1.6); l.target?.position.copy(at);
    l.color.set(d.color || '#e8f0f0');
    l.intensity = w * (env.standIn ?? 6) * (d.key ?? 1) * (d.gain ?? 1) / Math.max(0.5, Rn.steadyExposure || 1);
  };
}

export function operate(V) {
  let key = null, age = 0; const off = new THREE.Vector3();
  const lamp = standIn(V);
  return (dt, rdt, g) => { follow(rdt, g); lamp?.(g); };
  function follow(rdt, g) {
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
  }
}
