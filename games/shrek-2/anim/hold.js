// How hand props are carried and turned in the hand. Conventions are in README.md.
import { lerp } from '../core/math.js';
import { sin } from './pose.js';
import { V, Q, align, Y, Z } from './skel.js';

const KIND = {};
const put = (k, s) => { for (const n of s.split(' ')) KIND[n] = k; };
put('blade', 'sword rapier knife');
put('club', 'club axe hammer torch');
put('pole', 'spear halberd pitchfork');
put('staff', 'broom cane');
put('wand', 'wand rose flower quill spoon fork drumstick match key');
put('bow', 'bow');
put('cup', 'mug tankard goblet teacup bottle potion potion_red potion_green vial milk pepper dynamite');
put('dangle', 'lantern basket suitcase bucket bag');
put('tray', 'tray');
put('aim', 'crossbow trumpet megaphone spray');
put('read', 'book diary scroll card letter clipboard hand_mirror');
put('shield', 'shield');
export const gripOf = id => KIND[id] || 'palm';
const LONG = new Set(['blade', 'club', 'pole', 'staff', 'wand', 'bow']);
export const armed = id => /^(blade|club|pole)$/.test(KIND[id] || '');

// Carrying pose for one hand. m: how much the body is moving.
export function holdProp(P, s, id, c, m = 0) {
  const B = P.B, k = gripOf(id), sw = sin(c.me.gait.ph * 6.283) * 0.04 * m, o = B.hangOut;
  switch (k) {
    case 'blade': P.arm(s, o + 0.12, -0.7, 0.3 + sw).elbow(s, 0.5, 0, -1).wield(s, 0.2, lerp(-0.35, 0.6, m), 0.9, 0, -0.8, 0.5).fist(s); break;
    case 'club': P.arm(s, o + 0.12, -0.55, 0.42 + sw).elbow(s, 0.5, -0.3, -1).wield(s, 0.1, 1, 0.25, 0, -0.2, 1).fist(s); break;
    case 'pole': P.arm(s, o + 0.15, -0.5, 0.35).elbow(s, 0.6, -0.2, -1).wield(s, 0.03, 1, 0.05 + m * 0.15, -0.2, 0, 1).fist(s); break;
    case 'staff':
      if (id === 'cane') P.arm(s, o + 0.1, -0.5, 0.5 + sw).elbow(s, 0.5, -0.3, -1).wield(s, 0.1 + sin(c.t * 3) * 0.15 * m, 0.65, -0.75, 0, 0.75, 0.65);
      else P.arm(s, o + 0.1, -0.5, 0.4).elbow(s, 0.6, -0.2, -1).wield(s, 0.1, 1, -0.1, -0.2, 0, 1);
      P.fist(s); break;
    case 'wand': P.arm(s, o + 0.1, -0.45, 0.5 + sw).elbow(s, 0.5, -0.5, -0.6).wield(s, 0.25, 0.8, 0.55, -0.2, -0.4, 1).grip(s, 0.8); break;
    case 'bow': P.arm(s, o + 0.12, -0.7, 0.3).elbow(s, 0.5, 0, -1).wield(s, 0.1, 0.8, 0.6, 0, -0.6, 0.8).fist(s); break;
    case 'cup': P.arm(s, o * 0.6 + 0.02, -0.5, 0.5).elbow(s, 0.4, -0.5, -0.8).blade(s, 0, 1, 0, -0.3, 0, 1).grip(s, 0.75); break;
    case 'dangle':
      if (id === 'lantern') P.arm(s, o + 0.15, -0.3, 0.62).elbow(s, 0.5, -0.6, -0.5).aim(s, 0, -0.3, 1, -0.3, -1, 0);
      else P.hang(s, 0.04 + sw * 1.5, 0.16);
      P.fist(s); break;
    case 'tray': P.arm(s, o * 0.5 + 0.12, -0.28, 0.5).elbow(s, 0.4, -1, -0.3).aim(s, -0.2, 0, 1, 0, 1, 0).grip(s, 0.15); break;
    case 'aim':
      if (id === 'crossbow') {
        P.mid(s, 0.6, -0.5, 0.2).elbow(s, 0.6, -0.5, -0.6).aim(s, -0.3, -0.3, 1, -1, 0, 0).fist(s);
        if (s < 0 && !c.propL) P.mid(1, -0.2, -0.62, 0.55).elbow(1, 0.5, -1, 0).aim(1, -0.5, 0, 1, 0, 1, 0).grip(1, 0.6);
      } else if (id === 'megaphone') {
        // Held up beside the chin while speaking, lowered otherwise.
        const on = Math.min(1, c.life.talk || 0);
        P.arm(s, o + 0.12 - on * 0.12, lerp(-0.7, -0.2, on), 0.4 + on * 0.15).elbow(s, 0.6, -0.6, -0.6).aim(s, 0.35 - on * 0.1, lerp(-0.35, 0.15, on), 1, -1, 0, 0).fist(s);
      } else P.arm(s, o + 0.05, -0.55, 0.45).elbow(s, 0.5, -0.4, -0.8).aim(s, -0.1, 0.2, 1, -1, 0, 0).fist(s);
      break;
    case 'read': P.mid(s, 0.6, -0.45, 0.42).elbow(s, 0.5, -0.6, -0.5).aim(s, -0.6, 0.5, 0.6, -0.3, 0.6, -0.7).grip(s, 0.4); break;
    case 'shield': P.arm(s, o + 0.1, -0.45, 0.45).elbow(s, 0.6, -0.5, -0.5).fist(s); break;
    default: P.arm(s, o * 0.7 + 0.05, -0.5, 0.5).elbow(s, 0.4, -0.5, -0.8).aim(s, -0.3, 0.1, 1, 0, 1, 0).grip(s, 0.4);
  }
}

const up = V(), fw = V(), fing = V(), thumb = V(), q = Q(), qi = Q();
// Turn an ordinary (+Y up) prop in the hand once the body is solved.
// `tilt` 0..1 lets a cup follow the hand, as when drinking.
export function seatProp(B, s, h, tilt = 0) {
  const obj = h?.obj; if (!obj || !obj.parent) return;
  const k = gripOf(h.id), i = s > 0 ? 0 : 1;
  const hand = B.S.j[s > 0 ? 'hand_l' : 'hand_r'];
  if (obj.parent.parent !== hand.bone) return;
  if (LONG.has(k)) {
    if (B.edgeW[i] > 0.01 && k !== 'bow') {
      thumb.set(0, 0, 1).applyQuaternion(hand.q); q.setFromUnitVectors(thumb, B.edge[i]); q.multiply(hand.q);
      qi.multiplyQuaternions(hand.q, obj.parent.quaternion).invert(); obj.quaternion.multiplyQuaternions(qi, q);
      if (B.edgeW[i] < 1) obj.quaternion.slerp(q.identity(), 1 - B.edgeW[i]);
    } else obj.quaternion.identity();
    return;
  }
  fing.set(s, 0, 0).applyQuaternion(hand.q); thumb.set(0, 0, 1).applyQuaternion(hand.q);
  fw.set(0, 0, 1).applyQuaternion(B.cq); fw.y = 0; if (fw.lengthSq() < 1e-4) fw.set(0, 0, 1); fw.normalize();
  up.copy(Y);
  if (k === 'aim') align(q, Z, Y, fing, up.copy(thumb).lerp(Y, 0.5));
  else if (k === 'read') align(q, Z, Y, fw.subVectors(hand.p, B.eyes).normalize(), Y);
  else {
    if (k === 'cup') { up.lerp(thumb, 0.2 + 0.8 * tilt).normalize(); fw.copy(fing); }
    else if (k === 'dangle') up.lerp(fing.negate(), 0.15).normalize();
    else if (k === 'shield') { fw.x += s * 0.8; fw.normalize(); }
    align(q, Y, Z, up, fw);
  }
  qi.multiplyQuaternions(hand.q, obj.parent.quaternion).invert();
  obj.quaternion.multiplyQuaternions(qi, q);
}
