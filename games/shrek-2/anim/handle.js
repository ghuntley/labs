// Contact with held props and with one's own body. Entries join TOUCH in touch.js.
import { clamp, lerp } from '../core/math.js';
import { C } from './body.js';
import { shaveAt } from './stances.js';
import { V, Q, align, Y, Z } from './skel.js';
import { mkHit, skullOf } from './proxy.js';
import { ease, seg, sin, frac, env } from './pose.js';

const L = 0, R = 1, side = k => (k ? -1 : 1);
const p = V(), f = V(), n = V(), u = V(), w = V(), x = V(), at = V(), pole = V(), pole2 = V(), g = V(), t1 = V(), t2 = V(), t3 = V(), q = Q(), H = mkHit();
const UP = V(0, 1, 0), FWD = V(0, 0, 1);
const held = c => (!c.prop && c.propL ? L : R), spare = c => (c.prop && !c.propL ? L : R);
const busy = (c, k) => !!(k ? c.prop : c.propL);
const shape = (c, k) => c.shapes?.[k] || null;
const span = (a, b, c0 = 0.8, c1 = 0.95) => (t, c) => ease(seg(t, a, b)) * (c.mv?.hold || c.mv?.loop ? 1 : 1 - ease(seg(t, c0, c1)));
const prog = c => (c.mv?.hold ? Math.min(c.u, 0.7) : c.u);

// A direction in the chest's frame (x toward hand k's side, y up, z ahead).
const chest = (K, k, out, o, up, fw) => out.set(side(k) * o, up, fw).applyQuaternion(K.B.cq).normalize();
const head = (K, k, out, o, up, fw) => out.set(side(k) * o, up, fw).applyQuaternion(K.B.S.j.head.q).normalize();
// A point carried by the chest: x in shoulder half-widths, y and z in arm lengths from the shoulder and the body's front.
function front(K, k, out, ox, oy, oz) { const B = K.B, y = B.sh.y + oy * B.arm; return B.onChest(out, side(k) * ox * B.sh.x, y, B.frontAt(Math.min(y, B.sh.y)) + oz * B.arm); }
const on = (out, o, qq, lx, ly, lz) => out.set(lx, ly, lz).applyQuaternion(qq).add(o);
// Origin that puts local point l of a prop turned by qq at world point `to`.
const seatAt = (out, to, qq, l) => out.copy(l).applyQuaternion(qq).negate().add(to);
// Level frame of the body.
const level = (K, out) => { out.set(0, 0, 1).applyQuaternion(K.B.cq); out.y = 0; return out.lengthSq() < 1e-4 ? out.set(0, 0, 1) : out.normalize(); };
const mouthR = B => Math.max(skullOf(B).r, B.palm);

// ---------------------------------------------------------------- food and drink
function drink(K, c, tilt) {
  const k = held(c), S = shape(c, k), B = K.B, me = K.me;
  if (!S || S.kind !== 'cup') return;
  // The cup tips back toward the face, a little from the side it is held on.
  const a = lerp(S.bottle ? 1.1 : 0.45, S.bottle ? 1.95 : 1.05, tilt);
  head(K, k, w, 0.3, 0, 1); w.y = 0; w.normalize();
  u.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(w, -Math.sin(a)).normalize();
  // Its handle points out to the side and forward, leaving the face in view.
  x.crossVectors(UP, w).multiplyScalar(side(k)).addScaledVector(w, 0.9 + B.stout * 0.6).normalize();
  if (S.handled) align(q, Y, Z, u, t1.copy(x).negate()); else align(q, Y, Z, u, w);
  // The lowest point of the rim rests on the lower lip.
  t2.set(0, -1, 0).applyQuaternion(q2.copy(q).invert()); t2.y = 0; if (t2.lengthSq() < 1e-6) t2.set(0, 0, -1); t2.normalize();
  t3.copy(S.rim).addScaledVector(t2, S.rimR * 0.95);
  g.copy(me.lips).addScaledVector(head(K, k, t1, 0, -1, 0.3), mouthR(B) * 0.06);
  seatAt(p, g, q, t3);
  chest(K, k, pole, 0.8 + B.stout * 0.4, lerp(-1, -0.7, tilt), -0.2);
  f.copy(w).negate().addScaledVector(x, -1.2);
  if (S.handled) f.copy(x).negate();
  // Short arms hold a bottle nearer its neck.
  at.set(0, S.handled ? 0 : lerp(0, S.max.y * 0.5, clamp((K.reachOf(k, p) - 0.85) * 4)), 0);
  K.prop(k, p, q, f, null, 1, { at, axis: u, pole, curl: 0.75 });
}
const q2 = Q();

function eat(K, c, bite, low) {
  const k = held(c), S = shape(c, k), B = K.B, me = K.me, r = mouthR(B);
  if (!S) return false;
  chest(K, k, pole, 0.7, -0.8, 0.1);
  const away = (1 - bite) * r * 1.1;
  g.copy(me.lips).addScaledVector(head(K, k, t1, 0.35, -0.6, 1), away).addScaledVector(head(K, k, t1, 0, -0.3, 1), r * 0.08);
  if (low && bite < 1) g.lerp(low, 1 - bite);
  if (S.long) {
    // Utensils and drumsticks arrive tip first from the side.
    head(K, k, u, -0.55, 0.75, -0.5);
    if (low) u.lerp(chest(K, k, t1, -0.3, -0.6, 1), 1 - bite).normalize();
    align(q, Z, Y, u, UP);
    t3.copy(S.tip); t3.z -= S.size.z * (S.id === 'drumstick' ? 0.15 : 0.05);
    seatAt(p, g, q, t3);
    at.set(0, 0, t3.z * 0.5 * clamp((K.reachOf(k, p) - 0.85) * 4));
    K.prop(k, p, q, head(K, k, f, -0.3, 0.3, -1), null, 1, { at, axis: u, pole, curl: 0.8 });
  } else if (S.kind === 'aim' || S.kind === 'cup') {
    // Sprayed from a hand's breadth away.
    g.copy(me.lips).addScaledVector(head(K, k, t1, 0.1, -0.1, 1), r * 0.9 + away * 0.5);
    head(K, k, u, -0.1, 0.1, -1); align(q, Z, Y, u, UP);
    t3.set(0, S.max.y * 0.8, S.max.z); seatAt(p, g, q, t3);
    K.prop(k, p, q, f.copy(u), null, 1, { axis: t2.set(0, 1, 0).applyQuaternion(q), pole, curl: 0.8 });
  } else if (S.kind === 'palm') {
    // The near edge of the food meets the teeth; the hand cups it from below and outside.
    head(K, k, u, 0.1, 1, 0.7); head(K, k, w, -0.3, 0.3, -1);
    align(q, Y, Z, u, w);
    t3.set(S.mid.x, lerp(S.min.y, S.max.y, 0.5), lerp(S.mid.z, S.max.z, 0.75));
    seatAt(p, g, q, t3);
    at.set(S.mid.x - side(k) * S.size.x * 0.25, S.min.y + S.size.y * 0.2, S.mid.z);
    K.prop(k, p, q, head(K, k, f, -0.5, 0.6, -0.6), head(K, k, n, -0.6, 0.5, -0.6), 1, { at, pole, curl: 0.55 });
  } else return false;
  return true;
}
// The rhythm of `eat` in gestures.js.
const biteAt = t => (t < 0.25 ? 1 : t < 0.33 ? lerp(1, 0.8, ease(seg(t, 0.25, 0.33))) : t < 0.45 ? lerp(0.8, 0.1, ease(seg(t, 0.33, 0.45))) : t < 0.6 ? lerp(0.1, 1, ease(seg(t, 0.45, 0.6))) : t < 0.68 ? lerp(1, 0.8, ease(seg(t, 0.6, 0.68))) : lerp(0.8, 0.1, ease(seg(t, 0.68, 0.82))));

// ---------------------------------------------------------------- two hands
// Something to read, held by its edges and turned to the eyes.
function read(K, c, k, deep) {
  const S = shape(c, k), B = K.B, o = 1 - k, both = !busy(c, o) && S.id !== 'hand_mirror' && (S.two || deep);
  const half = Math.min(S.size.x / 2, B.arm * 0.55);
  front(K, k, g, both ? 0 : 0.5, deep ? -0.38 : -0.5, deep ? 0.5 : 0.42);
  // Broad bodies hold it nearer, where both hands reach.
  if (both) for (let i = 0; i < 8; i++) {
    t1.copy(g).addScaledVector(K.me.left, side(k) * half); t2.copy(g).addScaledVector(K.me.left, -side(k) * half);
    if (Math.max(K.reachOf(k, t1), K.reachOf(o, t2)) < 0.85) break;
    g.addScaledVector(K.me.fwd, -B.arm * 0.04).addScaledVector(K.me.up, B.arm * 0.015);
  }
  g.y += sin(c.t * 1.3) * B.arm * 0.008;
  // Readable faces look along −Z.
  w.subVectors(g, B.eyes).normalize();
  align(q, Z, Y, w, chest(K, k, t1, 0, 1, 0.3));
  if (S.id === 'hand_mirror') { front(K, k, g, 0.3, -0.15, 0.6); w.subVectors(g, B.eyes).normalize(); align(q, Z, Y, w, UP); K.prop(k, g, q, chest(K, k, f, -0.5, 0, 1), null, 1, { axis: t2.set(0, 1, 0).applyQuaternion(q), pole: chest(K, k, pole, 0.6, -1, 0), curl: 0.8 }); return; }
  seatAt(p, g, q, S.mid);
  for (const h of both ? [k, o] : [k]) {
    // In the prop's frame its +X is the holder's left.
    const s = side(h), ly = lerp(S.min.y, S.max.y, S.id === 'scroll' ? 0.1 : 0.35);
    at.set(S.mid.x + s * (both ? half * 0.95 : half * 0.8), ly, S.mid.z + S.size.z * 0.3);
    f.set(-s * 0.6, 0.6, 0.5).applyQuaternion(q); n.set(-s * 0.3, 0.2, -1).applyQuaternion(q);
    const pl = chest(K, h, h === k ? pole : pole2, 0.6, -0.8, -0.3);
    if (h === k) K.prop(k, p, q, f, n, 1, { at, pole: pl, curl: 0.5 });
    else { on(t3, p, q, at.x, at.y, at.z); K.hold(h, t3, B.handQ(q2, h, f, n), 1, { pole: pl, curl: 0.5 }); }
  }
}
// A broad flat load on both palms.
function tray(K, c, k) {
  const S = shape(c, k), B = K.B, o = 1 - k, half = Math.min(S.size.x * 0.4, B.arm * 0.5);
  front(K, k, g, 0, -0.55, 0.25 + S.size.z / 2 / B.arm);
  align(q, Y, Z, UP, level(K, w));
  t3.set(S.mid.x, S.min.y, S.mid.z); seatAt(p, g, q, t3);
  for (const h of [k, o]) {
    const s = side(h);
    at.set(S.mid.x + s * half, S.min.y, S.mid.z - S.size.z * 0.1);
    chest(K, h, f, -0.3, 0, 1); chest(K, h, n, -0.4, 1, 0);
    const pl = chest(K, h, h === k ? pole : pole2, 0.6, -0.7, -0.5);
    if (h === k) K.prop(k, p, q, f, n, 1, { at, pole: pl, curl: 0.35 });
    else { on(t3, p, q, at.x, at.y, at.z); K.hold(h, t3, B.handQ(q2, h, f, n), 1, { pole: pl, curl: 0.35 }); }
  }
}
// A horn at the lips.
function horn(K, c, k) {
  const S = shape(c, k), B = K.B, o = 1 - k, wt = 1;
  head(K, k, u, 0, 0.12, 1);
  align(q, Z, Y, u, UP);
  seatAt(p, K.me.lips, q, S.back);
  chest(K, k, pole, 0.8, -0.9, 0);
  chest(K, k, f, -0.5, 0.5, 1); chest(K, k, n, -1, 0, -0.3);
  at.set(0, S.back.y - S.size.z * 0.03, S.back.z + S.size.z * 0.3);
  K.prop(k, p, q, f, n, wt, { at, pole, curl: 0.75 });
  if (!busy(c, o)) {
    on(t3, p, q, 0, S.back.y - S.size.z * 0.04, S.back.z + S.size.z * 0.2);
    K.within(o, t3, 0.95);
    K.hold(o, t3, B.handQ(q2, o, chest(K, o, f, -0.6, 0.5, 1), chest(K, o, n, -1, 0.2, -0.3)), wt, { pole: chest(K, o, pole2, 0.8, -0.9, 0), curl: 0.75 });
  }
}
// Crossbow: stock to the shoulder or carried low across the body, the other hand under the fore-end.
function crossbow(K, c, k, aim, kick = 0) {
  const S = shape(c, k), B = K.B, o = 1 - k, len = S.size.z;
  if (aim) {
    level(K, w); w.set(0, 0.02 + kick * 0.25, 1).normalize();
    g.copy(B.arms[k].a.p); g.x *= 0.75; g.y -= B.arm * 0.12 - kick * B.arm * 0.05;
    g.addScaledVector(w, Math.min(-S.min.z, B.arm * 0.5) + B.armR - kick * B.arm * 0.08);
  } else {
    chest(K, k, w, -0.55, -0.35, 1); w.y = -0.3; w.normalize();
    front(K, k, g, 0.6, -0.55, 0.3);
  }
  align(q, Z, Y, w, UP);
  K.prop(k, g, q, f.copy(w).addScaledVector(UP, -0.3), null, 1, { axis: t2.set(0, 1, 0).applyQuaternion(q), pole: chest(K, k, pole, 1, -0.5, -0.3), curl: 0.9 });
  if (busy(c, o)) return;
  let d = len * 0.32; on(t3, g, q, 0, -len * 0.03, d);
  while (d > len * 0.1 && K.reachOf(o, t3) > 0.93) { d -= len * 0.04; on(t3, g, q, 0, -len * 0.03, d); }
  f.crossVectors(UP, w).multiplyScalar(-side(o)).addScaledVector(w, 0.6).normalize();
  K.hold(o, t3, B.handQ(q2, o, f, UP), 1, { pole: chest(K, o, pole2, 0.4, -1, 0), curl: 0.7 });
}
// Bow drawn: the bow upright ahead, the string hand back at the cheek.
function bow(K, c, draw = 1) {
  const B = K.B, k = c.propL === 'bow' ? L : R, o = 1 - k, S = shape(c, k);
  if (!S) return;
  u.set(0, 0, 1); // toward the target
  // The string side of the bow is its −Y.
  align(q, Z, Y, UP, FWD);
  t2.copy(K.me.lips).add(t1.set(side(o) * K.me.hr * 0.7, -K.me.hr * 0.2, K.me.hr * 0.2));
  g.copy(B.arms[k].a.p); g.z += B.arm * 1.3; g.y = lerp(g.y, t2.y, 0.4); g.x = t2.x; K.within(k, g, 1.08);
  K.prop(k, g, q, FWD, null, 1, { axis: UP, pole: pole.set(side(k), -1, 0), curl: 0.95 });
  t3.copy(t2); t3.y = lerp(t2.y, g.y, 0.5);
  t3.lerp(t1.copy(g).addScaledVector(u, -B.arm * 0.3), 1 - draw);
  K.hold(o, t3, B.handQ(q2, o, FWD, n.set(-side(o), 0, 0)), 1, { pole: pole2.set(side(o) * 0.2, 0, -1), curl: 0.7 });
}
// Broom: bristles on the floor, both hands on the shaft.
function sweep(K, c, t) {
  const k = held(c), S = shape(c, k), B = K.B, o = 1 - k, sw = sin(t * 4.5);
  const len = -S.min.z;
  // Bristles sweep an arc in front.
  g.set(sw * B.arm * 0.7 - side(k) * B.sh.x * 0.5, S.size.y * 0.3, B.front + B.arm * 1.15 - Math.abs(sw) * B.arm * 0.15);
  front(K, k, t1, 0.7 + sw * 0.3 * side(k), -0.25, 0.45);
  u.subVectors(t1, g).normalize();
  align(q, Z, Y, u, t2.set(1, 0, 0));
  // The upper hand slides along the shaft to a comfortable height.
  const d = clamp(t1.distanceTo(g), len * 0.6, len + S.max.z * 0.8);
  p.copy(g).addScaledVector(u, len);
  at.set(0, 0, d - len);
  K.prop(k, p, q, chest(K, k, f, -0.6, 0, 1), null, 1, { at, axis: u, pole: chest(K, k, pole, 1, -0.4, -0.3), curl: 0.9 });
  if (busy(c, o)) return;
  let e = d - B.arm * 0.5; t3.copy(g).addScaledVector(u, e);
  while (e < d - B.arm * 0.2 && K.reachOf(o, t3) > 0.93) { e += B.arm * 0.05; t3.copy(g).addScaledVector(u, e); }
  K.shaft(o, t3, u, chest(K, o, f, -0.5, -0.2, 1), 1, { pole: chest(K, o, pole2, 0.8, -0.6, -0.3), curl: 0.9 });
}
// A pole levelled in both hands.
function level2(K, c, k) {
  const S = shape(c, k), B = K.B, o = 1 - k;
  if (busy(c, o)) return;
  g.copy(B.arms[k].a.p); g.y -= B.arm * 0.6; g.z += B.arm * 0.05; g.x *= 0.8;
  t1.set(g.x * 0.3, g.y + B.arm * (0.18 + sin(c.t * 5) * 0.02), Math.max(g.z, B.arms[o].a.p.z) + B.arm * 0.6);
  u.subVectors(t1, g).normalize();
  align(q, Z, Y, u, UP);
  K.prop(k, g, q, f.set(0, -1, 0.3), null, 1, { axis: u, pole: pole.set(side(k), 0, -1), curl: 0.95 });
  t3.copy(g).addScaledVector(u, Math.min(S.max.z * 0.6, g.distanceTo(t1)));
  K.within(o, t3, 0.95);
  K.shaft(o, t3, u, f.set(-side(o), 0, 0.3), 1, { pole: pole2.set(side(o) * 0.5, -1, 0), curl: 0.95 });
}
// A pole or broom stood on the floor.
function plant(K, c, k, wt) {
  const S = shape(c, k), B = K.B, s = side(k);
  const len = -S.min.z, y = clamp(len, B.sh.y - B.arm * 0.75, B.sh.y - B.arm * 0.25);
  g.set(s * (Math.max(B.sh.x, B.wide) + B.armR * 1.5 + B.arm * 0.12), y, B.sh.z + B.arm * 0.45);
  u.set(s * 0.03, 1, 0.04).normalize();
  align(q, Z, Y, u, FWD);
  p.copy(g).addScaledVector(u, len - y);
  at.set(0, 0, y - len);
  K.prop(k, p, q, f.set(-s * 0.4, 0, 1), null, wt, { at, axis: u, pole: pole.set(s * 0.6, -0.3, -1), curl: 0.9 });
}

// What idle hands do with what they hold.
export function idleHold(c, base) {
  if (!c.shapes || !(base.free || base.props)) return null;
  for (const k of [R, L]) {
    const S = shape(c, k); if (!S) continue;
    const other = !busy(c, 1 - k);
    if ((S.two && other && !c.mounted) || S.id === 'crossbow' || ((S.kind === 'pole' || S.id === 'broom') && c.moving < 0.5 && !c.aloft && !base.lock && S.min.z < -c.B.H * 0.15)) return HOLD;
  }
  return null;
}
const HOLD = { fn(K, ph, c) {
  if (ph === 'body') return;
  for (const k of [R, L]) {
    const S = shape(c, k); if (!S) continue;
    const other = !busy(c, 1 - k);
    if (S.two && other && !c.mounted) { if (S.kind === 'read') read(K, c, k, false); else tray(K, c, k); return; }
    if (S.id === 'crossbow') { crossbow(K, c, k, false); return; }
    if (S.kind === 'pole' || S.id === 'broom') { const wt = 1 - ease(seg(c.moving, 0.1, 0.5)); if (wt > 0.01 && !c.aloft) plant(K, c, k, wt); }
  }
} };

// ---------------------------------------------------------------- one's own body
const freeK = (K, c, k) => (busy(c, k) ? 0 : (1 - clamp(K.D.act.took[k] * 1.6)) * (1 - (K.over || 0)) * (1 - (K.fid || 0)));
// Palm on the hip.
export function hip(K, k, wt) {
  if (wt <= 0.01) return;
  const s = side(k);
  K.me.spot(0.3, s * 1.45, H);
  p.copy(H.p); n.copy(H.n);
  f.copy(K.me.fwd).addScaledVector(K.me.up, -0.5);
  chest(K, k, pole, 1, 0.1, -0.5);
  K.palm(k, p, n, f, wt, { pole, curl: 0.35 });
}
// Palm flat on one's own trunk.
function own(K, k, h, ang, wt = 1, lift = 0, rise = 0.2) {
  if (wt <= 0.01) return;
  const s = side(k);
  K.me.spot(h, s * ang, H);
  p.copy(H.p); n.copy(H.n);
  f.copy(K.me.left).multiplyScalar(-s).addScaledVector(K.me.up, rise);
  chest(K, k, pole, 1, -0.5, -0.2);
  K.palm(k, p, n, f, wt, { pole, lift, curl: 0.25 });
}
// Palm at the face: a point offset from the lips in head radii (out, up, ahead).
function atFace(K, k, o, up, fw, wt = 1, o2 = {}) {
  const r = K.me.hr, s = side(k), hq = K.B.S.j.head.q;
  p.set(s * o * r, up * r, fw * r).applyQuaternion(hq).add(K.me.lips);
  head(K, k, n, o2.n?.[0] ?? 0, o2.n?.[1] ?? 0, o2.n?.[2] ?? 1);
  head(K, k, f, o2.f?.[0] ?? -0.3, o2.f?.[1] ?? 1, o2.f?.[2] ?? -0.1);
  chest(K, k, pole, 0.5, -1, 0.2);
  K.palm(k, p, n, f, wt, { pole, curl: o2.curl ?? 0.2, idx: o2.idx, grip: o2.grip });
}
// Palms pressed together in front of the chest.
function together(K, y, z, gap = 0, wt = 1, curl = 0.1) {
  const B = K.B;
  front(K, L, g, 0, y, z);
  for (let i = 0; i < 10 && K.reachOf(L, g) > 0.97; i++) g.addScaledVector(K.me.fwd, -B.arm * 0.03).addScaledVector(K.me.up, B.arm * 0.01);
  for (const k of [L, R]) {
    const s = side(k);
    chest(K, k, n, 1, 0, 0);
    p.copy(g).addScaledVector(n, gap * B.arm);
    chest(K, k, f, -0.15, 0.8, 0.6);
    K.palm(k, p, n, f, wt, { pole: chest(K, k, pole, 0.7, -0.8, -0.2), curl });
  }
}
const hands = fn => (K, ph, c) => { if (ph === 'hands') fn(K, c); };
const has = (c, ...kinds) => { const S = shape(c, held(c)); return !!S && (!kinds.length || kinds.includes(S.kind) || kinds.includes(S.id)); };
const clockOf = (K, c) => (c.mv && K.entry === HANDLE[c.mv.name] ? c.t : K.D.baseT);

// Short-armed bodies lift and bring forward the shoulder to reach their mouth.
function strain(K, c) {
  const k = held(c), B = K.B, far = clamp((B.arms[k].a.p.distanceTo(K.me.lips) / B.arm - 0.7) * 3) * K.w;
  if (far <= 0) return;
  K.v[k ? C.shR : C.shL] += far * 0.2; K.v[k ? C.fwdR : C.fwdL] += far * 0.3;
}
export const HANDLE = {
  drink: { ok: c => has(c, 'cup'), w: span(0.08, 0.25, 0.8, 0.97), fn: (K, ph, c) => (ph === 'body' ? strain(K, c) : drink(K, c, ease(seg(prog(c), 0.22, 0.7)))) },
  eat: { ok: c => has(c, 'wand', 'palm', 'aim', 'cup'), w: span(0.05, 0.22, 0.82, 0.98), fn: (K, ph, c) => (ph === 'body' ? strain(K, c) : eat(K, c, c.mv?.hold ? 0.5 + 0.5 * sin(c.t * 5) : biteAt(c.u))) },
  read: { ok: c => has(c, 'read'), fn: hands((K, c) => read(K, c, held(c), true)) },
  play_trumpet: { ok: c => has(c, 'trumpet'), fn: hands((K, c) => horn(K, c, held(c))) },
  crossbow_aim: { ok: c => has(c, 'crossbow'), fn: hands((K, c) => crossbow(K, c, held(c), true)) },
  crossbow_fire: { ok: c => has(c, 'crossbow'), fn: hands((K, c) => { const I = K.entry.info, h = I?.hits?.length ? I.hits[0] / I.dur : 0.3; crossbow(K, c, held(c), true, c.u > h ? Math.sin(seg(c.u, h, 1) * Math.PI) * (1 - seg(c.u, h, 1)) * 1.5 : 0); }) },
  bow_aim: { ok: c => c.propL === 'bow' ? !!shape(c, L) : has(c, 'bow'), fn: hands((K, c) => bow(K, c)) },
  bow_fire: { ok: c => c.propL === 'bow' ? !!shape(c, L) : has(c, 'bow'), w: span(-1, 0, 0.6, 1), fn: hands((K, c) => bow(K, c)) },
  sweep_floor: { ok: c => has(c, 'broom'), fn: hands((K, c) => sweep(K, c, clockOf(K, c))) },
  fence_idle: { ok: c => has(c, 'pole'), fn: hands((K, c) => level2(K, c, held(c))) },

  hands_hips: { fn: hands((K, c) => { hip(K, L, freeK(K, c, L)); hip(K, R, freeK(K, c, R)); }) },
  idle_proud: { fn: hands((K, c) => { const m = 1 - clamp(c.moving * 2); hip(K, L, freeK(K, c, L) * m); hip(K, R, freeK(K, c, R) * m); }) },
  idle_bored: { fn: hands((K, c) => hip(K, L, freeK(K, c, L) * (1 - clamp(c.moving * 2)))) },
  clap: { ok: c => !c.prop && !c.propL, fn: hands((K, c) => together(K, -0.28, 0.45, Math.abs(sin(clockOf(K, c) * 9)) * 0.22, 1, 0.05)) },
  beg: { ok: c => !c.prop && !c.propL, fn: hands((K, c) => together(K, -0.22 + sin(clockOf(K, c) * 5) * 0.02, 0.4, 0, 1, 0.45)) },
  plead: { ok: c => !c.prop && !c.propL, w: span(0.05, 0.2, 0.75, 0.95), fn: hands(K => together(K, -0.15, 0.4, 0, 1, 0.45)) },
  facepalm: { w: span(0.15, 0.3, 0.8, 0.97), fn: hands((K, c) => { const B = K.B, r = K.me.hr; atFace(K, spare(c), 0.1, ((B.eye.y - B.mouth.y) / r) * 0.9, 0.12 + K.me.nose / r * 0.5, 1, { curl: 0.15 }); }) },
  cry: { fn: hands((K, c) => { const B = K.B, r = K.me.hr; for (const k of [L, R]) if (!busy(c, k)) atFace(K, k, 0.45, ((B.eye.y - B.mouth.y) / r) * 0.7, 0.05, 1, { n: [0.4, 0, 1], f: [-0.2, 1, -0.2], curl: 0.3 }); }) },
  gasp: { w: span(0.03, 0.15, 0.75, 0.95), fn: hands((K, c) => { const k = spare(c); atFace(K, k, 0.1, -0.1, 0.25, 1, { curl: 0.25 }); if (!busy(c, 1 - k)) own(K, 1 - k, 0.75, 0.35, 1, 0, 0.4); }) },
  yawn: { w: span(0.1, 0.3, 0.75, 0.95), fn: hands((K, c) => atFace(K, spare(c), 0.15, -0.15, 0.45, 1, { curl: 0.3 })) },
  cough: { w: span(0.08, 0.25, 0.75, 0.95), fn: hands((K, c) => atFace(K, spare(c), 0.1, -0.15, 0.35, 1, { n: [0.6, 0, 1], f: [-0.5, 0.8, -0.3], curl: 0.9, grip: true })) },
  blow_kiss: { w: (t, c) => ease(seg(t, 0.15, 0.35)) * (1 - ease(seg(t, 0.5, 0.62))), fn: hands((K, c) => atFace(K, spare(c), 0.05, -0.3, 0.15, 1, { curl: 0.3 })) },
  shush: { w: span(0.08, 0.25, 0.75, 0.95), fn: hands((K, c) => atFace(K, spare(c), 0, -(K.B.palm / K.me.hr) * 1.1, 0.15, 1, { n: [1, 0, 0.4], f: [-0.05, 1, -0.1], curl: 1, idx: 0 })) },
  whistle: { w: span(0.08, 0.25, 0.75, 0.95), fn: hands((K, c) => atFace(K, spare(c), 0.1, -0.25, 0.25, 1, { curl: 0.6, idx: 0.2 })) },
  whisper: { w: span(0.08, 0.25, 0.75, 0.95), fn: hands((K, c) => atFace(K, spare(c), 0.5, 0, 0.35, 1, { n: [1, 0, 0], f: [0, 1, 0.3], curl: 0.2 })) },
  burp: { ok: c => !c.propL, w: span(0.08, 0.25, 0.75, 0.95), fn: hands(K => own(K, L, 0.35, 0.4)) },
  think: { ok: c => !c.prop, fn: hands((K, c) => {
    if (c.a.data?.shave) {
      const S0 = shaveAt(c), k = S0.s > 0 ? L : R;
      if (S0.chin) atFace(K, k, 0.1, lerp(-0.25, -0.6, S0.k), lerp(0.1, -0.15, S0.k), 1, { n: [0.3, -0.6, 1], f: [-0.4, 1, -0.4], curl: 0.8, grip: true });
      else atFace(K, k, lerp(0.75, 0.55, S0.k), lerp(0.45, -0.35, S0.k), lerp(-0.25, 0, S0.k) + 0.1, 1, { n: [1, 0, 0.6], f: [-0.5, 0.6, -0.6], curl: 0.8, grip: true });
      hip(K, 1 - k, 1); return;
    }
    atFace(K, R, 0.05, -0.55, -0.05, freeK(K, c, R), { n: [0, -0.6, 1], f: [-0.3, 1, -0.4], curl: 0.7, idx: 0.3, grip: true });
    // The other forearm props up the elbow.
    if (!busy(c, L) && K.hands[R].on) {
      const B = K.B; front(K, R, g, 0.25, -0.55, 0.3);
      g.x = lerp(g.x, K.hands[R].p.x, 0.5); g.y = Math.min(g.y, K.hands[R].p.y - B.arms[R].l2 * 0.9);
      K.palm(L, g, t1.copy(K.me.up).negate(), chest(K, L, f, -1, 0, 0.1), freeK(K, c, L), { pole: chest(K, L, pole2, 0.6, -0.6, 0.3), curl: 0.4 });
    }
  }) },
  lie: { ok: c => !(c.st.float || c.B.id === 'godmother'), fn: hands((K, c) => { own(K, L, 0.4, 0.3, freeK(K, c, L)); own(K, R, 0.48, 0.3, freeK(K, c, R)); }) },
  sleep: { fn: hands((K, c) => own(K, L, 0.45, 0.3, freeK(K, c, L))) },
};

// Eating at a table: the fork goes from plate to mouth.
export function dine(K, c, table) {
  const t = K.D.baseT, ph = frac(t / 3), bite = env(ph, 0.2, 0.7, 0.2), B = K.B;
  const low = lowAt;
  if (table) low.set(-B.sh.x * 0.5, table.y + B.arm * 0.08, table.z + B.arm * 0.1); else front(K, R, low, 0.5, -0.5, 0.5);
  if (shape(c, R)) { eat(K, c, bite, low); return; }
  if (c.prop) return;
  const r = K.me.hr;
  t3.set(-0.1 * r, -0.25 * r, 0.3 * r).applyQuaternion(B.S.j.head.q).add(K.me.lips);
  p.lerpVectors(low, t3, bite);
  chest(K, R, n, 0.5, lerp(1, 0, bite), bite); chest(K, R, f, -0.3, lerp(-0.2, 0.8, bite), lerp(1, -0.4, bite));
  K.palm(R, p, n, f, freeK(K, c, R), { pole: chest(K, R, pole, 0.6, -0.8, -0.2), curl: 0.6 });
}
const lowAt = V();

// Hands that rest on the hips in a character's own stance.
const IDLE = { fn(K, ph, c) {
  if (ph === 'body') return;
  const k = c.st.idle === 'swagger' ? L : R;
  hip(K, k, freeK(K, c, k) * (1 - clamp(c.moving * 2)));
} };
export const idleBody = (c, base) => ((base.name === 'idle' || base.name === 'listen') && (c.st.idle === 'swagger' || c.st.idle === 'preen') && c.moving < 0.5 ? IDLE : null);
