// Chooses the solver for a model and adds the secondary behaviours bipeds share.
import * as THREE from '../../vendor/three.module.min.js';
import { BipedRig } from './biped.js';
import { C } from './pose.js';
import { V3 } from './skel.js';
import { makeCreatureRig } from './creatures.js';

const a = V3(), b = V3(), d = V3(), e = V3(), qi = new THREE.Quaternion(), DOWN = V3(0, -1, 0);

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
  const n = rig.tail.length, sp = 2 + rig._wag * 9, amp = (0.08 + rig._wag * 0.3) * (rig.I.tailK ?? 1) * Math.min(1, 3.5 / Math.max(1, n));
  const ph = rig._wagPh = ((rig._wagPh ?? t * 2) + sp * dt) % 6283.185;
  rig.tail.forEach((b_, i) => S.add(b_, (i === 0 ? up * 0.6 : up * 0.1) * (rig.I.tailUpK ?? 1), Math.sin(ph - i * 0.9) * amp * (0.5 + i / n), 0));
}

function bipedExtras(rig, S, info, fig) {
  commonExtras(rig, S, info);
  rig.fidgets = info.fidgets;
  const legs = rig.sides.filter(s => s.leg.ok);
  rig.bindSprings = sp => {
    for (const o of sp.list) {
      if (o.skirt) {
        rig.hasSkirt = true; o.up = sp.byBone.get(S.par[o.i]);
        const first = o.bone.endsWith('1'), pan = o.skirt, side = pan === 'L' || pan === 'R';
        o.drive = (dir, o) => {
          // follow the thighs so legs stay inside the cloth
          const sit = rig.sitK || 0, legK = o.legK ?? 1, kick = rig.kickK || 0;
          o.snap = kick;
          if (!first) { // below the knee the cloth hangs
            if (kick > 0.01 && o.up?.push > 0.01) { // ...and gathers up the kicking leg
              const g = kick * o.up.push; S.p[o.i].multiplyScalar(1 - 0.35 * g); S.fk(o.i); S.scale(o.i, 1, 1 - 0.65 * g, 1);
            }
            if (sit > 0.01) dir.lerp(DOWN, (pan === 'B' ? 0.9 : 0.85) * sit).normalize();
            else { qi.copy(S.wq[rig.hips]); a.copy(o.dir).applyQuaternion(qi); dir.lerp(a, 0.35).normalize(); }
            return;
          }
          const ow = o.ow ||= V3(S.rest[o.i].x + o.tip.x, 0, S.rest[o.i].z + o.tip.z).normalize();
          qi.copy(S.wq[rig.hips]).invert();
          d.set(0, 0, 0); let best = 0;
          for (const L of legs) {
            if (side && (pan === 'L') !== (L.k > 0)) continue;
            a.subVectors(S.wp[L.leg.b], S.wp[L.leg.a]).normalize().applyQuaternion(qi);
            b.subVectors(S.rest[L.leg.b], S.rest[L.leg.a]).normalize();
            a.sub(b); // swing in hip space
            const out = a.x * ow.x + a.z * ow.z;
            if (side) {
              // sideways: only what the skirt's slack can't absorb; fore and aft: partly
              const sx = Math.max(0, out - 0.06) * 0.7 * L.k, sz = a.z * (a.z > 0 ? 0.55 : 0.4);
              d.set(sx, a.y * 0.5, sz);
            } else if (out > best) { best = out; const k = Math.max(0, out - 0.04) / Math.max(out, 1e-4) * (pan === 'B' ? 0.6 : 0.75); d.set(a.x * k * 0.5, a.y * k * 0.6, a.z * k); }
          }
          if (sit > 0.01) { // seated: drape over the lap
            e.set(0, 0, 0); for (const L of legs) { if (side && (pan === 'L') !== (L.k > 0)) continue; a.subVectors(S.wp[L.leg.b], S.wp[L.leg.a]).normalize().applyQuaternion(qi); b.subVectors(S.rest[L.leg.b], S.rest[L.leg.a]).normalize(); e.add(a.sub(b)); }
            if (!side) e.multiplyScalar(0.5);
            const k = pan === 'F' ? 1.0 : pan === 'B' ? 0.6 : 0.9; e.multiplyScalar(k); if (side) e.x *= 0.6;
            d.lerp(e, Math.min(1, sit));
          }
          d.multiplyScalar(legK).applyQuaternion(S.wq[rig.hips]);
          dir.addScaledVector(d, 1.05).normalize();
          o.push = 0;
          if (kick > 0.01) { // a kick carries the cloth over the raised leg at once
            const L = rig.kickLeg; a.subVectors(S.wp[L.leg.c], S.wp[L.leg.a]).normalize();
            qi.copy(S.wq[rig.hips]).invert(); b.copy(a).applyQuaternion(qi); b.y = 0; b.normalize();
            const along = b.x * ow.x + b.z * ow.z; o.push = Math.max(0, Math.min(1, (along + 0.1) * 1.6));
            if (o.push > 0) { e.copy(ow).applyQuaternion(S.wq[rig.hips]); a.addScaledVector(e, 0.25).normalize(); dir.lerp(a, kick * o.push * 0.85).normalize(); }
          }
        };
      } else if (o.cape || o.bone.startsWith('hair') || o.bone.startsWith('braid')) {
        const back = o.cape ? 1 : 0;
        if (back) o.collide = (dir, root, o) => { // stay behind the back plane
          qi.copy(S.wq[rig.chest]).invert(); a.copy(dir).applyQuaternion(qi); if (a.z > 0.05) { a.z = 0.05; a.normalize(); dir.copy(a).applyQuaternion(S.wq[rig.chest]); }
          const E = o.env; if (!E || (rig.sitK || 0) > 0.3) return;
          // and outside the skirt underneath, measured in hip space
          const h = rig.hips; qi.copy(S.wq[h]).invert();
          b.copy(root).addScaledVector(dir, o.len).sub(S.wp[h]).applyQuaternion(qi).add(S.rest[h]);
          const R = E.r[Math.max(0, Math.min(31, Math.floor(b.y / E.H * 32)))]; if (!R) return;
          const dx = b.x, dz = b.z - E.zc, l = Math.hypot(dx, dz) || 1e-4; if (l >= R) return;
          b.x = dx * R / l; b.z = E.zc + dz * R / l;
          b.sub(S.rest[h]).applyQuaternion(S.wq[h]).add(S.wp[h]).sub(root).normalize(); dir.copy(b);
        };
      }
    }
  };
  rig.driveSprings = (sp, P, f) => {
    rig.sitK = P[C.seatK];
    if (!rig.hasSkirt) return;
    // how much one leg is thrown out in a kick
    let k = 0;
    if (P[C.plant] < 0.5 || P[C.air] > 0.5) {
      const clip = f.lastA?.act?.clip || '';
      if (/kick|sweep/.test(clip) || (rig.kickK > 0.01 && !clip)) {
        const l = P[C.fyL], r = P[C.fyR]; rig.kickLeg = rig.side[l > r ? 'L' : 'R'];
        if (rig.kickLeg.leg.ok && /kick|sweep/.test(clip)) k = Math.max(0, Math.min(1, (Math.max(l, r) - 0.15) * 2.2));
      }
    }
    const dt = f.dt || 0; rig.kickK = (rig.kickK || 0) + (k - (rig.kickK || 0)) * (1 - Math.exp(-(k > (rig.kickK || 0) ? 40 : 12) * dt));
    if (!rig.kickLeg) rig.kickK = 0;
  };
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
    // whatever is carried rests between the hands
    const cs = fig.sockets.carry;
    if (cs?.userData.restP && rig.side.L.arm.ok && rig.side.R.arm.ok && !info.fixedCarry) {
      const base = fig.st.baseName, hold = /^(carry|hold_baby|rock_baby)$/.test(base) || (fig.st.moveW > 0.5 && fig.st.gait === 'carry_walk') || fig.load?.w > 0.5;
      rig.carryW = (rig.carryW ?? (hold ? 1 : 0)) + ((hold ? 1 : 0) - (rig.carryW ?? 0)) * (1 - Math.exp(-10 * dt));
      if (rig.carryW > 0.001) {
        a.addVectors(S.wp[rig.side.L.hand], S.wp[rig.side.R.hand]).multiplyScalar(0.5);
        const cradle = base === 'hold_baby' || base === 'rock_baby';
        b.set(0, (cradle ? 0.0 : 0.06) * rig.A, (cradle ? 0.16 + rig.wide * 0.1 : 0.12) * rig.A).applyQuaternion(S.wq[rig.chest]); a.add(b);
        qi.copy(S.wq[rig.chest]).invert(); a.sub(S.wp[rig.chest]).applyQuaternion(qi);
        cs.position.lerpVectors(cs.userData.restP, a, rig.carryW);
      } else cs.position.copy(cs.userData.restP);
    }
    if (info.extra) for (const fn of info.extra) fn(rig, S, P, fig, dt, act);
  };
}
const HATQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.4, 0, 0.3));
