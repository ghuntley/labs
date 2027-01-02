// Per-shot lighting for characters: a soft key from one side of the lens and a rim from behind,
// placed around whoever the cinematic camera is looking at.
import { THREE } from './core.js';
import { eyeOf } from '../director.js';

export function shotRig(S, o) {
  if (S.fb || S.q.detail < 1) return;
  const mk = (color, radius) => S.R.addLight({ type: 'spot', pos: [0, -50, 0], target: [0, -51, 0], color, intensity: 0, range: 5, angle: 0.6, penumbra: 0.9, radius, only: 'chars', volumetric: 0, bounce: 0, priority: 6, noDim: true, parent: S.root, temp: !!S.guest, beam: false });
  const key = mk(o.key || '#dfe8ff', 0.3), rim = mk(o.rim || '#80b8ff', 0.15);
  const at = new THREE.Vector3(), f = new THREE.Vector3(), side = new THREE.Vector3();
  let cuts = -1, subj = null, flip = 1;
  S.ups.push((dt, g) => {
    const C = g.cam, on = C.mode !== 'follow' && g.btr?.rig !== false;
    if (!on) { key.intensity = rim.intensity = 0; cuts = -1; return; }
    if (C.cuts !== cuts || !subj || subj.removed) {
      cuts = C.cuts; subj = null; let best = 1e9;
      const d = Math.hypot(C.look[0] - C.pos[0], C.look[1] - C.pos[1], C.look[2] - C.pos[2]);
      if (d < 7) for (const a of g.actors.values()) {
        if (!a.visible) continue; const e = eyeOf(a);
        const s = Math.hypot(e[0] - C.look[0], e[1] - C.look[1], e[2] - C.look[2]) - (a.speaking ? 0.5 : 0) + (a.data.jacked ? 0.3 : 0);
        if (s < best && s < 1.6) { best = s; subj = a; }
      }
      if (subj) {
        // Key from the side the face turns toward.
        f.set(C.look[0] - C.pos[0], 0, C.look[2] - C.pos[2]).normalize();
        flip = (-f.z * Math.sin(subj.yaw) + f.x * Math.cos(subj.yaw)) >= 0 ? 1 : -1;
      }
    }
    if (!subj || !subj.visible) { key.intensity = rim.intensity = 0; return; }
    const fig = S.V.figure(subj);
    if (fig?.bones?.head) fig.bones.head.getWorldPosition(at); else at.fromArray(eyeOf(subj));
    f.set(at.x - C.pos[0], 0, at.z - C.pos[2]); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
    side.set(-f.z * flip, 0, f.x * flip);
    // Follow the exposure partway, so faces keep the same modelling in dark and bright sets.
    const k = (g.btr?.rig ?? 1) * Math.min(1.5, Math.max(0.4, Math.sqrt((o.at || 3) / (S.R.exposure || 3))));
    key.position.copy(at).addScaledVector(f, -0.7).addScaledVector(side, 1.3); key.position.y += 0.8;
    rim.position.copy(at).addScaledVector(f, 1.1).addScaledVector(side, -0.9); rim.position.y += 0.7;
    key.target.position.copy(at); rim.target.position.copy(at);
    key.intensity = (o.k ?? 5) * k; rim.intensity = (o.r ?? 7) * k;
  });
}
