// Chooses the solver for a model and adds the secondary behaviours bipeds share.
import * as THREE from '../../vendor/three.module.min.js';
import { BipedRig } from './biped.js';
import { C, SIDE } from './pose.js';
import { V3 } from './skel.js';
import { makeCreatureRig } from './creatures.js';

const a = V3(), b = V3(), d = V3(), qi = new THREE.Quaternion(), DOWN = V3(0, -1, 0);

export function makeRig(S, info, fig) {
  const rig = info.rig === 'biped' || !info.rig ? new BipedRig(S, info) : makeCreatureRig(S, info, fig);
  if (rig.kind === 'biped') bipedExtras(rig, S, info, fig);
  return rig;
}

export function commonExtras(rig, S, info) {
  rig.ears = ['L', 'R'].map(s => S.i('ear' + s)); rig.tail = []; for (let i = 1; i < 12; i++) { const t = S.i('tail' + i); if (t < 0) break; rig.tail.push(t); }
  rig.hat = S.i('hat');
}
// ears and tail driven by pose channels and mood
export function driveCommon(rig, S, P, fig, dt) {
  const t = fig.t, mood = fig.face?.ok ? fig.face.get('ear') : 0, perk = Math.max(-1, Math.min(1, P[C.ear] + mood * 0.7));
  rig._perk = (rig._perk ?? 0) + (perk - (rig._perk ?? 0)) * (1 - Math.exp(-8 * (dt || 1)));
  const pk = rig._perk, tw = (Math.sin(t * 0.7 + fig.seed) > 0.97 ? Math.sin(t * 40) * 0.25 : 0);
  const eg = rig.I.earK ?? 1;
  rig.ears.forEach((e, i) => { if (e < 0) return; const k = i ? -1 : 1; S.add(e, (pk < 0 ? pk * 0.5 : -pk * 0.15) * eg, 0, k * ((pk < 0 ? pk * 0.45 : pk * 0.15) + (i ? tw : 0)) * eg); });
  const wag = Math.max(P[C.wag], rig.I.wag ?? 0.15), up = P[C.tailUp];
  rig._wag = (rig._wag ?? 0) + (wag - (rig._wag ?? 0)) * (1 - Math.exp(-5 * (dt || 1)));
  const n = rig.tail.length, sp = 2 + rig._wag * 9, amp = (0.08 + rig._wag * 0.3) * (rig.I.tailK ?? 1);
  rig.tail.forEach((b_, i) => S.add(b_, (i === 0 ? up * 0.6 : up * 0.1) * (rig.I.tailUpK ?? 1), Math.sin(t * sp - i * 0.9) * amp * (0.5 + i / n), 0));
}

function bipedExtras(rig, S, info, fig) {
  commonExtras(rig, S, info);
  rig.fidgets = info.fidgets;
  const legs = rig.sides.filter(s => s.leg.ok);
  rig.bindSprings = sp => {
    for (const o of sp.list) {
      if (o.skirt) {
        const first = o.bone.endsWith('1');
        o.drive = (dir, o) => {
          // follow the thighs so legs stay inside the cloth
          if (!first) { if (rig.sitK > 0.01 && o.skirt !== 'B') dir.lerp(DOWN, 0.75 * rig.sitK).normalize(); return; }
          d.set(0, 0, 0);
          for (const L of legs) {
            const w = o.skirt === 'L' ? (L.k > 0 ? 1 : 0) : o.skirt === 'R' ? (L.k < 0 ? 1 : 0) : 0.5;
            if (!w) continue;
            a.subVectors(S.wp[L.leg.b], S.wp[L.leg.a]).normalize();
            b.subVectors(S.rest[L.leg.b], S.rest[L.leg.a]).normalize().applyQuaternion(S.wq[rig.hips]);
            // only the part of the swing that pushes this panel outward
            const ow = (o.ow ||= V3()).copy(o.restOut || (o.restOut = V3(S.rest[o.i].x + o.tip.x, 0, S.rest[o.i].z + o.tip.z).normalize())).applyQuaternion(S.wq[rig.hips]);
            const delta = b.subVectors(a, b); const along = delta.dot(ow);
            const kk = (o.legK ?? 1) * (along > 0 ? 1 : 0.25) * (w === 1 ? 0.85 : Math.max(0.35, along > 0 ? 0.9 : 0.3));
            d.addScaledVector(delta, w < 1 ? kk * (along > 0 ? 0.75 : 0.3) : kk);
          }
          dir.addScaledVector(d, 1.1).normalize();
        };
      } else if (o.cape || o.bone.startsWith('hair') || o.bone.startsWith('braid')) {
        const back = o.cape ? 1 : 0;
        if (back) o.collide = (dir, root, o) => { // stay behind the back plane
          qi.copy(S.wq[rig.chest]).invert(); a.copy(dir).applyQuaternion(qi); if (a.z > 0.05) { a.z = 0.05; a.normalize(); dir.copy(a).applyQuaternion(S.wq[rig.chest]); } };
      }
    }
  };
  rig.driveSprings = (sp, P) => { rig.sitK = P[C.seatK]; };
  rig.post = (P, fig, dt, act) => {
    driveCommon(rig, S, P, fig, dt);
    // hat in hand
    if (rig.hat >= 0) {
      const want = act.data?.hatOff ? 1 : fig.hatOff || 0;
      if (act.data?.hatOff === false && !/hat_/.test(act.act?.clip || '')) fig.hatOff = 0;
      if (want && rig.side.R.arm.ok) {
        // carry the hat in the right hand, crown outward
        qi.copy(S.wq[rig.head]).invert();
        S.p[rig.hat].copy(S.wp[rig.side.R.hand]).sub(S.wp[rig.head]).applyQuaternion(qi);
        S.q[rig.hat].copy(S.wq[rig.chest]).premultiply(qi).multiply(HATQ);
      }
    }
    if (info.extra) for (const fn of info.extra) fn(rig, S, P, fig, dt, act);
  };
}
const HATQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.4, 0, 0.3));
