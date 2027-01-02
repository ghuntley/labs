// Turns raw takes into canonical motion: joint positions and rotations away from a neutral T-pose.
import * as THREE from '../../../../games/shrek-2/vendor/three.module.min.js';
import { raw, s100Cut, JOINTS } from './source.mjs';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = () => new THREE.Quaternion();
export const P = (t, k, i) => V().fromArray(t.P[k], i * 3);
export const R = (t, k, i) => Q().fromArray(t.Q[k], i * 4);
const Y = V(0, 1, 0);
export const yawQ = a => Q().setFromAxisAngle(Y, a);

// Rotation whose X axis is `x` and Y axis is near `y`.
export function frame(x, y) {
  const a = x.clone().normalize(), c = V().crossVectors(a, y).normalize(), b = V().crossVectors(c, a);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, c));
}
function meanQ(list) {
  const o = new THREE.Quaternion(0, 0, 0, 0), r = list[0];
  for (const q of list) { const s = q.dot(r) < 0 ? -1 : 1; o.x += q.x * s; o.y += q.y * s; o.z += q.z * s; o.w += q.w * s; }
  return o.normalize();
}
const facing = (t, i) => { const l = P(t, 'thighL', i).sub(P(t, 'thighR', i)).add(P(t, 'armL', i).sub(P(t, 'armR', i))); return Math.atan2(-l.z, l.x); };

// Takes of relaxed standing that define "upright" for each family of skeletons.
const CAL = {
  s100: ['s100:Neutral_ID'], 'rb:m': ['rb:m_idle_breathe_01', 'rb:m_idle_neutral_01'], 'rb:f': ['rb:f_idle_breathe_01', 'rb:f_idle_neutral_01'],
  'accad:Male2': ['accad:Male2_A1_Stand'], 'accad:Male1': ['accad:Male1_A1_Stand'], 'accad:Female1': ['accad:Female1_A01_Stand'],
};
const HINGE = { 'accad:Male2': ['accad:Male2_E8_Bounce', 'accad:Male2_B3_Walk', 'accad:Male2_E4_CrossRight'], 'accad:Male1': ['accad:Male1_B3_Walk', 'accad:Male1_A5_PickUpBox'] };
const family = t => (t.kind === 'rb' ? 'rb:' + t.name[0] : t.kind === 'accad' ? 'accad:' + t.name.split('_')[0] : t.kind);
const cache = {};

function measure(t, i) {
  const d = (a, b) => P(t, a, i).distanceTo(P(t, b, i));
  const mid = P(t, 'thighL', i).add(P(t, 'thighR', i)).multiplyScalar(0.5), sh = P(t, 'armL', i).add(P(t, 'armR', i)).multiplyScalar(0.5);
  return { arm: (d('armL', 'foreL') + d('foreL', 'handL') + d('armR', 'foreR') + d('foreR', 'handR')) / 2, leg: (d('thighL', 'shinL') + d('shinL', 'footL') + d('thighR', 'shinR') + d('shinR', 'footR')) / 2,
    shx: d('armL', 'armR') / 2, hipx: d('thighL', 'thighR') / 2, torso: mid.distanceTo(sh), foot: d('footL', 'toeL') };
}

async function calibrate(t) {
  const fam = family(t);
  if (cache[fam]) return cache[fam];
  const C = {};
  if (CAL[fam]) {
    const takes = [];
    for (const s of CAL[fam]) { const c = s.startsWith('s100') ? s100Cut(s.slice(5)) : [0, 8]; takes.push(await raw(s, c[0], Math.min(c[1], c[0] + 8))); }
    const acc = {}; let ankle = 0, stand = 0, n = 0;
    for (const k of takes) for (let i = 0; i < k.n; i += 3) {
      const inv = yawQ(-facing(k, i));
      for (const j of ['hips', 'chest', 'neck', 'head']) (acc[j] ||= []).push(R(k, j, i).premultiply(inv));
      for (const s of 'LR') {
        const f = P(k, 'toe' + s, i).sub(P(k, 'foot' + s, i));
        (acc['foot' + s] ||= []).push(R(k, 'foot' + s, i).premultiply(yawQ(-Math.atan2(f.x, f.z))));
      }
      const fy = (P(k, 'footL', i).y + P(k, 'footR', i).y) / 2, hy = (P(k, 'thighL', i).y + P(k, 'thighR', i).y) / 2;
      ankle += fy; stand += hy - fy; n++;
    }
    for (const j in acc) C[j] = meanQ(acc[j]).invert();
    const m = measure(takes[0], 0);
    const cal = { C, m, ankle: ankle / n, stand: stand / n, clav: {} };
    // Resting elevation of each collarbone.
    for (const s of 'LR') {
      const sum = V();
      for (const k of takes) for (let i = 0; i < k.n; i += 3) sum.add(P(k, 'arm' + s, i).sub(P(k, 'clav' + s, i)).applyQuaternion(R(k, 'chest', i).multiply(C.chest).invert()).normalize());
      cal.clav[s] = sum.normalize();
    }
    // Hinge axes, so straight limbs and fingerless hands keep a sensible twist.
    const more = [...takes]; for (const s of HINGE[fam] || []) more.push(await raw(s));
    if (fam.startsWith('rb')) more.push(await raw(`rb:${fam[3]}_walk_neutral`), await raw(`rb:${fam[3]}_cheer_01`));
    if (fam === 's100') { const c = s100Cut('Neutral_FR'); more.push(await raw('s100:Neutral_FR', c[0], c[0] + 8)); }
    cal.hinge = hinges(more);
    if (!takes[0].P.m1L) {
      cal.hand = {};
      for (const s of 'LR') {
        const sg = s === 'L' ? 1 : -1;
        if (fam === 's100' || fam === 'accad:Female1') { const r = takes[0].rest; cal.hand[s] = handFromT(r, s); continue; }
        // Fingerless and oddly built: the hand follows the forearm's twist.
        const rel = []; for (const k of more) for (let i = 0; i < k.n; i += 2) rel.push(R(k, 'fore' + s, i).invert().multiply(R(k, 'hand' + s, i)));
        const k = takes[0], dl = P(k, 'hand' + s, 0).sub(P(k, 'fore' + s, 0)).applyQuaternion(R(k, 'fore' + s, 0).invert()).normalize();
        const F = frame(dl, cal.hinge['fore' + s]).multiply(frame(V(sg, 0, 0), V(0, -sg, 0)).invert());
        cal.hand[s] = meanQ(rel).invert().multiply(F);
      }
    }
    return (cache[fam] = cal);
  }
  // A T-pose is the reference.
  const r = t.rest, inv = yawQ(-facing(r, 0));
  for (const j of JOINTS) C[j] = R(r, j, 0).premultiply(inv).invert();
  const m = measure(r, 0), cal = { C, m, clav: {}, hand: {}, hinge: {} };
  const fy = (P(r, 'footL', 0).y + P(r, 'footR', 0).y) / 2, hy = (P(r, 'thighL', 0).y + P(r, 'thighR', 0).y) / 2;
  cal.stand = Math.min(hy - fy, m.leg * 0.995); cal.ankle = fy;
  for (const s of 'LR') {
    const sg = s === 'L' ? 1 : -1;
    cal.clav[s] = P(r, 'arm' + s, 0).sub(P(r, 'clav' + s, 0)).applyQuaternion(inv).normalize();
    cal.hand[s] = handFromT(r, s);
    cal.hinge['arm' + s] = V(0, -sg, 0).applyQuaternion(C['arm' + s]); cal.hinge['fore' + s] = V(0, -sg, 0).applyQuaternion(C['fore' + s]);
    cal.hinge['thigh' + s] = V(1, 0, 0).applyQuaternion(C['thigh' + s]);
  }
  return cal;
}
function handFromT(r, s) {
  const sg = s === 'L' ? 1 : -1, inv = yawQ(-facing(r, 0));
  const d = P(r, 'hand' + s, 0).sub(P(r, 'fore' + s, 0)).applyQuaternion(inv).normalize();
  // Canonical hand: fingers along ±X, back of the hand up.
  return R(r, 'hand' + s, 0).premultiply(inv).invert().multiply(frame(d, V(0, 1, 0)).multiply(frame(V(sg, 0, 0), V(0, 1, 0)).invert()));
}
function hinges(takes) {
  const H = {};
  for (const s of 'LR') for (const [a, b, c] of [['arm', 'fore', 'hand'], ['thigh', 'shin', 'foot']]) {
    const ha = V(), hb = V();
    for (const t of takes) for (let i = 0; i < t.n; i += 2) {
      const u = P(t, b + s, i).sub(P(t, a + s, i)).normalize(), l = P(t, c + s, i).sub(P(t, b + s, i)).normalize(), h = V().crossVectors(u, l);
      if (h.length() < 0.35) continue;
      ha.add(h.clone().applyQuaternion(R(t, a + s, i).invert())); hb.add(h.clone().applyQuaternion(R(t, b + s, i).invert()));
    }
    H[a + s] = ha.lengthSq() ? ha.normalize() : null; H[b + s] = hb.lengthSq() ? hb.normalize() : null;
  }
  return H;
}

// Canonical motion: frames of { p: {joint: Vector3}, q: {hips, chest, head, footL, footR}, hand: {L: {f, n, curl, idx}} }.
export async function load(src, from, to) {
  if (src.startsWith('s100:') && from === undefined) [from, to] = s100Cut(src.slice(5));
  const t = await raw(src, from, to), cal = await calibrate(t);
  const m = t.kind === 'cmu' ? cal.m : measure(t, 0);
  const frames = [];
  for (let i = 0; i < t.n; i++) {
    const F = { p: {}, q: {}, hand: {}, hinge: {} };
    for (const j of JOINTS) F.p[j] = P(t, j, i);
    F.p.mid = F.p.thighL.clone().add(F.p.thighR).multiplyScalar(0.5);
    F.p.sh = F.p.armL.clone().add(F.p.armR).multiplyScalar(0.5);
    for (const j of ['hips', 'chest', 'neck', 'head', 'footL', 'footR']) F.q[j] = R(t, j, i).multiply(cal.C[j]);
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1;
      for (const j of ['arm', 'thigh']) F.hinge[j + s] = cal.hinge[j + s] ? cal.hinge[j + s].clone().applyQuaternion(R(t, j + s, i)) : null;
      if (t.P['m1' + s]) {
        const w = F.p['hand' + s], m1 = P(t, 'm1' + s, i), f = m1.clone().sub(w).normalize(), across = P(t, 'i1' + s, i).sub(P(t, 'p1' + s, i)).normalize();
        // Left hand: fingers +X, thumb +Z, palm -Y  =>  n = s * (f × across)
        const n = V().crossVectors(f, across).multiplyScalar(sg).normalize();
        const bend = (a, b, c) => { const d1 = b.clone().sub(a).normalize(), d2 = c.clone().sub(b).normalize(); return Math.min(1, Math.max(0, (f.angleTo(d1) + d1.angleTo(d2)) / 2.4)); };
        F.hand[s] = { f, n, idx: bend(P(t, 'i1' + s, i), P(t, 'i2' + s, i), P(t, 'i3' + s, i)), curl: bend(m1, P(t, 'm2' + s, i), P(t, 'm3' + s, i)) };
      } else {
        const q = R(t, 'hand' + s, i).multiply(cal.hand[s]);
        F.hand[s] = { f: V(sg, 0, 0).applyQuaternion(q), n: V(0, -1, 0).applyQuaternion(q), idx: -1, curl: -1 };
      }
    }
    frames.push(F);
  }
  return { src, kind: t.kind, fps: t.fps, frames, m, cal };
}
