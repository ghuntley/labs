// How hand props are carried and turned in the hand. Conventions are in README.md.
import * as THREE from '../vendor/three.module.min.js';
import { lerp, clamp } from '../core/math.js';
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

// ---------------------------------------------------------------- measured props
// Bounds and landmarks of a held prop in its own frame. Null until its geometry has loaded.
// { id, kind, min, max, mid, size, long, handled, two, rim, rimR, back, tip }
const shapes = new WeakMap(), bx = new THREE.Box3(), b2 = new THREE.Box3(), inv = new THREE.Matrix4(), mm = new THREE.Matrix4(), pv = V();
const TWO = new Set(['book', 'diary', 'scroll', 'clipboard', 'blanket', 'towel']);
export function shapeOf(h) {
  const obj = h?.obj; if (!obj) return null;
  let S = shapes.get(obj); if (S) return S;
  if (!obj.children.length) return null;
  obj.updateMatrixWorld(true); inv.copy(obj.matrixWorld).invert(); bx.makeEmpty();
  const meshes = [];
  obj.traverse(o => { if (!o.isMesh || !o.geometry?.attributes?.position || o.isInstancedMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const M = mm.multiplyMatrices(inv, o.matrixWorld).clone(); meshes.push([o.geometry.attributes.position, M]); bx.union(b2.copy(o.geometry.boundingBox).applyMatrix4(M)); });
  if (bx.isEmpty()) return null;
  const kind = gripOf(h.id), size = bx.getSize(V()), mid = bx.getCenter(V()), long = LONG.has(kind);
  // The ends of the prop along its main axis.
  const ax = long || kind === 'aim' ? 'z' : 'y', len = size[ax] || 1e-3, hi = new THREE.Box3(), lo = new THREE.Box3();
  for (const [P, M] of meshes) {
    const step = Math.max(1, P.count >> 11);
    for (let i = 0; i < P.count; i += step) {
      pv.fromBufferAttribute(P, i).applyMatrix4(M);
      if (pv[ax] > bx.max[ax] - len * 0.08) hi.expandByPoint(pv);
      if (pv[ax] < bx.min[ax] + len * 0.08) lo.expandByPoint(pv);
    }
  }
  if (hi.isEmpty()) hi.copy(bx); if (lo.isEmpty()) lo.copy(bx);
  const tip = hi.getCenter(V()), back = lo.getCenter(V()), hs = hi.getSize(V());
  tip[ax] = bx.max[ax]; back[ax] = bx.min[ax];
  S = { id: h.id, kind, min: bx.min.clone(), max: bx.max.clone(), mid, size, long, tip, back,
    rim: tip, rimR: ax === 'y' ? Math.min(hs.x, hs.z) / 2 : 0,
    handled: kind === 'cup' && bx.min.z > -size.z * 0.25, two: TWO.has(h.id),
    bottle: kind === 'cup' && bx.min.z <= -size.z * 0.25 && Math.min(hs.x, hs.z) < size.x * 0.8 };
  shapes.set(obj, S); return S;
}
const shape = (c, s) => c.shapes?.[s > 0 ? 0 : 1] || null;

// Carrying pose for one hand. m: how much the body is moving.
export function holdProp(P, s, id, c, m = 0) {
  const B = P.B, k = gripOf(id), sw = sin(c.me.gait.ph * 6.283) * 0.04 * m, o = B.hangOut, S = shape(c, s);
  if (S) {
    const other = s < 0 ? !c.propL : !c.prop;
    if (S.two && other && !c.mounted) { // broad things take both hands
      const half = Math.min(S.size.x / 2, B.arm * 0.6), y = B.sh.y - B.arm * (k === 'read' ? 0.5 : 0.55), z = B.frontAt(y) + S.size.z / 2 + B.arm * 0.3;
      for (const q of [s, -s]) {
        P.hand(q, q * (half + B.armR * 0.3), y, z - B.palm * 0.6).elbow(q, 0.6, -0.7, -0.4);
        if (k === 'read') P.aim(q, -0.3, 0.5, 0.8, -0.8, 0.3, -0.4).grip(q, 0.45); else P.aim(q, -0.2, 0.1, 1, -0.5, 0.85, 0).grip(q, 0.35);
      }
      if (k === 'read') P.nod(0.12);
      return;
    }
    if (k === 'dangle' && id !== 'lantern') {
      // Hang clear of the leg.
      const out = Math.max(0.1, (B.wide + S.size.x / 2 + B.armR - B.sh.x) / B.arm - o + 0.04);
      P.hang(s, 0.04 + sw * 1.5, Math.min(0.5, out)); P.fist(s); return;
    }
    if ((k === 'pole' || id === 'broom') && m < 0.5 && S.min.z < -B.H * 0.15 && !c.aloft && !c.seated) {
      // Stand it on the floor.
      const y = clamp(-S.min.z, B.sh.y - B.arm * 0.8, B.sh.y - B.arm * 0.2);
      P.hand(s, s * (B.sh.x + (o + 0.15) * B.arm), lerp(y, B.sh.y - 0.5 * B.arm, m * 2), B.sh.z + 0.35 * B.arm).elbow(s, 0.6, -0.2, -1).wield(s, 0.03, 1, 0.03, -0.2, 0, 1).fist(s); return;
    }
    if (k === 'tray' || (k === 'palm' && S.size.x > B.arm * 0.35 && S.size.y < S.size.x)) {
      const y = B.sh.y - B.arm * 0.35;
      P.hand(s, s * (Math.max(B.sh.x, B.wide * 0.8) + S.size.x * 0.25), y, B.frontAt(y) + S.size.z * 0.5 + B.arm * 0.15).elbow(s, 0.5, -1, -0.3).aim(s, -0.2, 0, 1, 0, 1, 0).grip(s, 0.15); return;
    }
  }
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
export function seatProp(B, s, h, tilt = 0, K = null) {
  const obj = h?.obj; if (!obj || !obj.parent) return;
  const k = gripOf(h.id), i = s > 0 ? 0 : 1;
  const hand = B.S.j[s > 0 ? 'hand_l' : 'hand_r'];
  if (obj.parent.parent !== hand.bone) return;
  const pin = K?.pin?.[i];
  if (pin && pin.w > 0.01) {
    // Placed outright by a contact, in model space.
    seat(B, s, h, tilt, obj, k, i, hand);
    qi.multiplyQuaternions(hand.q, obj.parent.quaternion).invert();
    q.multiplyQuaternions(qi, pin.q); obj.quaternion.slerp(q, pin.w);
    fw.copy(obj.parent.position).applyQuaternion(hand.q).add(hand.p); obj.position.subVectors(pin.p, fw).applyQuaternion(qi).multiplyScalar(pin.w);
    obj.userData.pinned = true; return;
  }
  if (obj.userData.pinned) { obj.position.set(0, 0, 0); obj.userData.pinned = false; }
  seat(B, s, h, tilt, obj, k, i, hand);
}
function seat(B, s, h, tilt, obj, k, i, hand) {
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
