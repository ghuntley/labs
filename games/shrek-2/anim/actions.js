// Full-body one-shots outside combat: travel, handling things, affection, performance, falling down.
import { easeInOut, easeOut } from '../core/math.js';
import { once, keys, hold } from './clip.js';
import * as K from './shapes.js';
import S, { air } from './stances.js';
import { meet, slide, grasp, spot, mouthOf } from './pairs.js';
import { armed } from './hold.js';

const { L, R, C, sin, cos, ease, seg, env, bump, lerp, clamp, TAU, palmUp, palmDown, palmFwd, lowElbows, crossed, vee, together, floorSit, supine, prone, kneel, squat, sprawl, stand, hop, freeHand, face } = K;
// Build a whole pose from scratch.
const whole = (P, c, fn) => { stand(P, c); fn(P); };
const M = {};
const both = [L, R];
const secs = (u, c) => u * (c.dur || 1);
const clock = (u, c) => (c.mv?.hold ? c.t : secs(u, c));
const wOf = (u, c, a = 0.1, b = 0.95) => (c.mv?.hold ? ease(seg(u, a, a + 0.15)) : env(u, a, b, 0.15, 0.2));
const act = (fn, over, o = {}) => hold(fn, { over: (P, u, c) => over(P, u, c, wOf(u, c), clock(u, c)), ...o });
const low = (P, s) => P.elbow(s, 0.5, -0.8, -0.4);
const key = fn => (P, c) => { stand(P, c); fn(P, c, P.B); };
// Height to add to a leap when nothing else lifts the body.
const lift = (c, f) => (c.lifted ? 0 : f);

// ------------------------------------------------------------ travel
const tuck = (P, k = 1) => { P.legs(1.7 * k, 0.12, 2.1 * k, 0.6); P.spine(0.5 * k); P.head(0.4 * k); P.mids(0.6, -0.6, 0.35); P.elbows(0.6, -0.5, 0); P.grips(0.6); P.look(0); };
const crouchK = key(P => { squat(P, 0.35); P.arms(0.3, -0.7, -0.4); P.spine(0.4); P.head(-0.2); P.squash(0.6); });
const landK = key(P => { squat(P, 0.3); P.arms(0.45, -0.55, 0.35); P.spine(0.35); P.squash(0.8); });

M.jump = keys([[0, null], [0.2, key((P, c) => { if (!c.lifted) crouchK(P, c); else { air(P, 0, c, 5); P.squash(-0.6); } }), 'o'],
  [0.5, key((P, c) => { air(P, 0, c, 5); P.arms(0.45, 0.6, 0.2); P.squash(-0.5); hop(P, lift(c, 0.5)); }), 'o'],
  [0.8, key((P, c) => { air(P, 0, c, -3); hop(P, lift(c, 0.2)); }), 'i'], [1, null]], { out: 0.15 });
M.land = keys([[0, null], [0.25, landK, 'snap'], [1, null]], { soft: true });
M.land_hard = keys([[0, null], [0.15, key(P => { squat(P, 0.55); P.foot(L, 0.2, 0, 0.2).foot(R, 0.2, 0, -0.3); P.spine(0.6); P.arm(R, 0.1, -0.95, 0.4); palmDown(P, R); P.arm(L, 0.7, -0.1, -0.4); P.head(-0.2); P.squash(1); }), 'snap'],
  [0.5, key(P => { squat(P, 0.5); P.foot(L, 0.2, 0, 0.2).foot(R, 0.2, 0, -0.3); P.spine(0.55); P.arm(R, 0.1, -0.95, 0.4); palmDown(P, R); P.arm(L, 0.7, -0.1, -0.4); P.head(-0.25); })], [1, null]]);

// A full turn about an axis, applied on top of keyed poses.
const turnAbout = (ch, a, b, turns = 1, e = easeInOut) => (P, u) => { P.v[C[ch]] += e(seg(u, a, b)) * TAU * turns; };
const rollK = key((P, c, B) => { tuck(P); P.hips(0, Math.max(B.leg * 0.55, B.front * 1.2 + B.torso * 0.3), 0); });
M.roll = keys([[0, null], [0.15, rollK, 'o'], [0.8, rollK], [1, null]], { over: turnAbout('pitch', 0.08, 0.85, 1, t => t), out: 0.15 });
const flipK = key((P, c) => { tuck(P); hop(P, lift(c, 0.9)); });
M.flip = keys([[0, null], [0.12, crouchK, 'o'], [0.28, flipK, 'o'], [0.72, flipK], [0.88, landK, 'i'], [1, null]], { over: turnAbout('pitch', 0.18, 0.8) });
M.cartwheel = keys([[0, null], [0.15, star, 'o'], [0.85, star], [1, null]], { over: (P, u, c) => { const k = env(u, 0, 1, 0.15); P.v[C.roll] -= easeInOut(seg(u, 0.1, 0.9)) * TAU; P.v[C.hy] += bump(u, 0.1, 0.9) * 0.1 * P.B.leg * k; } });
function star(P, c) { stand(P, c); P.legs(0, 0.6, 0.05); P.arms(0.6, 0.8, 0); P.opens(); P.look(0); P.shift(0, 0.1, 0); }

M.leap = keys([[0, null], [0.12, crouchK, 'o'],
  [0.35, key((P, c) => { P.leg(L, 1.2, 0.1, 1.1, 0.3).leg(R, -0.6, 0.1, 0.6, 0.9); P.arm(R, 0.3, 0.5, 0.6).arm(L, 0.4, -0.3, -0.6); P.spine(0.15); P.rot(0.15); hop(P, lift(c, 1)); }), 'o'],
  [0.7, key((P, c) => { P.leg(L, 0.9, 0.1, 0.6, 0.3).leg(R, 0.1, 0.1, 1.0, 0.6); P.arms(0.5, 0.1, 0.4); P.spine(0.15); hop(P, lift(c, 0.5)); })],
  [0.9, landK, 'i'], [1, null]]);
M.vault = keys([[0, null], [0.15, crouchK, 'o'],
  [0.45, key((P, c) => { P.rot(0.3, 0, 0.5); P.legs(1.3, 0.1, 1.6); P.arm(L, 0.2, -0.95, 0.2); palmDown(P, L); P.arm(R, 0.6, 0.5, 0); hop(P, lift(c, 0.9)); }), 'o'],
  [0.7, key((P, c) => { P.rot(0.1, 0, 0.2); P.legs(0.6, 0.1, 0.6); P.arms(0.5, 0, 0.2); hop(P, lift(c, 0.4)); })], [0.88, landK, 'i'], [1, null]]);
M.dive = keys([[0, null], [0.15, crouchK, 'o'],
  [0.4, key((P, c) => { P.rot(1.3); P.legs(0, 0.05, 0.05, 1); P.arms(0, 0.97, 0.1); P.head(-0.4); P.look(0); hop(P, lift(c, 0.4)); }), 'o'],
  [0.75, key((P, c) => { P.rot(1.8); P.legs(0, 0.05, 0.05, 1); P.arms(0, 0.97, 0.1); P.look(0); hop(P, lift(c, -0.3)); })], [1, null]]);
const slideK = key((P, c, B) => { P.hips(0, B.seatUp * 1.6 + B.leg * 0.12, 0); P.rot(-0.8); P.spine(0.4); P.head(0.3); P.leg(L, 0.75, 0.1, 0.15, -0.2).leg(R, 1.3, 0.3, 1.9, 0.3); P.arm(L, 0.5, -0.7, -0.4).arm(R, 0.5, 0.1, 0.5); P.set('level', 0.3); });
M.slide = keys([[0, null], [0.18, slideK, 'o'], [0.75, slideK], [1, null]]);
M.stumble = keys([[0, null], [0.25, key(P => { P.rot(0.35); P.spine(0.3); P.stance(L, 0.45, 0.1, 0.15); P.shift(0, 0, 0.15); P.arm(L, 0.6, 0.4, 0.4).arm(R, 0.6, -0.1, 0.6); P.opens(); }), 'o'],
  [0.55, key(P => { P.rot(0.15); P.spine(0.2, 0, 0.15); P.stance(R, 0.35, 0.15, 0.15); P.arm(L, 0.8, -0.1, 0.2).arm(R, 0.8, 0.4, 0.1); P.opens(); })], [1, null]], { face: 'surprise' });
M.climb_up = keys([[0, null], [0.2, key(P => { P.arms(0.15, 0.5, 0.6); P.elbows(1, 0, -0.3); P.aims(0, 0, 1, 0, -1, 0); P.leg(L, 1.4, 0.2, 1.8).leg(R, 0.2, 0.1, 0.5); P.spine(0.3); }), 'o'],
  [0.6, key(P => { P.arms(0.2, -0.7, 0.5); P.aims(0, 0, 1, 0, -1, 0); P.leg(L, 1.3, 0.2, 1.7).leg(R, 0.8, 0.2, 1.5); P.spine(0.5); })], [1, null]]);
M.twirl = keys([[0, null], [0.12, key(P => { squat(P, 0.12); P.arms(0.2, -0.6, 0.3); P.twist(-0.3); }), 'o'],
  [0.3, twirlK, 'o'], [0.75, twirlK], [0.9, key(P => { P.arms(0.7, 0.2, 0.3); P.opens(); P.spine(-0.08); }), 'o'], [1, null]], { over: turnAbout('yaw', 0.1, 0.85), face: 'grin', faceW: 0.7 });
function twirlK(P, c) { stand(P, c); P.arm(R, 0.2, 0.92, 0.1).arm(L, 0.8, -0.1, 0.2); P.elbow(R, 1, 0, 0); P.opens(); P.leg(L, 0, 0.02, 0.05, 0.7).leg(R, 0.6, 0.3, 1.6, 0.8); P.shift(0, 0.06, 0); P.look(0); }
M.mount = keys([[0, null], [0.2, crouchK, 'o'], [0.55, key((P, c) => { P.leg(L, 0.8, 0.2, 1.2).leg(R, 0.6, 1.0, 0.5); P.arms(0, -0.3, 0.7); P.fists(); P.spine(0.3); hop(P, lift(c, 0.8)); }), 'o'], [1, null]]);
M.dismount = keys([[0, null], [0.35, key((P, c) => { P.leg(L, 0.5, 0.2, 0.8).leg(R, 0.4, 0.9, 0.5); P.arms(0.5, 0, 0.3); hop(P, lift(c, 0.5)); }), 'o'], [0.7, landK, 'i'], [1, null]]);
M.takeoff = keys([[0, null], [0.3, crouchK, 's'], [0.55, key((P, c) => { P.legs(-0.1, 0.05, 0.15, 1); vee(P); P.spine(-0.15); P.head(-0.3); P.squash(-0.6); hop(P, lift(c, 0.5)); }), 'o'], [1, null]]);

// ------------------------------------------------------------ handling things
// Bend to the floor in front.
const toFloor = (both2, d = 1) => key((P, c, B) => {
  squat(P, 0.5 * d); P.rot(0.25 * d); P.spine(0.75 * d); P.head(-0.1);
  const z = B.front + B.leg * 0.45, y = B.leg * 0.2 + (1 - d) * B.leg * 0.3;
  P.arm(R, 0, -0.9, 0.4); P.reach(R, -B.sh.x * 0.6, y, z); P.aim(R, 0, -0.6, 1, 0, -1, -0.3); P.grip(R, 0.5);
  if (both2) { P.arm(L, 0, -0.9, 0.4); P.reach(L, B.sh.x * 0.6, y, z); P.aim(L, 0, -0.6, 1, -0.5, -1, 0); P.grip(L, 0.5); }
  else P.arm(L, 0.1, -0.6, 0.4);
});
const holding = key(P => { P.mids(0.9, -0.5, 0.45); P.elbows(0.5, -0.6, -0.6); P.aims(0, 0.1, 1, -1, 0.4, 0); P.grips(0.5); P.spine(-0.06); });
M.pickup = keys([[0, null], [0.4, toFloor(true), 's'], [0.52, toFloor(true)], [0.85, holding, 's'], [1, null]]);
M.lift = keys([[0, null], [0.35, toFloor(true, 0.8), 'o'], [0.75, key(P => { holding(P, {}); P.nudge(L, 0, 0.15, 0).nudge(R, 0, 0.15, 0); P.spine(-0.12); }), 'o'], [1, null]], { face: 'effort', faceW: 0.6 });
M.put_down = keys([[0, null], [0.15, holding, 'o'], [0.5, toFloor(true), 's'], [0.6, toFloor(true)], [1, null]]);
M.interact = act((P, c) => { const s = freeHand(c); P.mid(s, 0.6, -0.4, 0.75); low(P, s); P.aim(s, -0.1, -0.2, 1, -0.3, -1, 0); P.grip(s, 0.5); P.bend(0.15); P.nod(0.15); },
  (P, u, c, w, t) => P.nudge(freeHand(c), sin(t * 10) * 0.05 * w, 0, cos(t * 10) * 0.04 * w), { soft: true });
M.reach = hold((P, c) => {
  const s = freeHand(c); P.arm(s, -0.05, -0.1, 0.97); P.elbow(s, 0.5, -1, 0); P.aim(s, -0.1, 0.1, 1, -0.5, -0.8, 0); P.grip(s, 0.15); P.bend(0.15); K.lead(P, s, 0.2);
  if (!c.upper && !c.aloft) { P.step(s, 0, 0, 0.25); P.shift(0, 0, 0.1); }
}, { rise: 0.4, ease: 's', soft: true });
M.open_door = keys([[0, null], [0.3, P => { P.mid(R, 0.6, -0.5, 0.7); low(P, R); P.fist(R); P.bend(0.1); }, 'o'],
  [0.7, P => { P.arm(R, 0.5, -0.4, 0.6); low(P, R); palmFwd(P, R); P.open(R); P.twist(-0.25); }], [1, null]], { soft: true });

// ------------------------------------------------------------ together
M.handshake = act((P, c) => { stand(P, c); P.mid(R, 0.3, -0.5, 0.7); low(P, R); P.aim(R, -0.1, 0, 1, -1, 0, 0); P.grip(R, 0.6); if (c.pair) { slide(P, c.pair.ux * c.pair.close, c.pair.uz * c.pair.close); grasp(P, c.pair, R); } },
  (P, u, c, w, t) => { const k = sin(t * 14) * 0.06 * w; P.nudge(R, 0, k, 0); P.v[K.armAt(R) + K.A.wy] += k * P.B.arm; if (c.pair) P.nod(0.06 * w + k * 0.3); }, { face: 'smile', faceW: 0.6 });

function embrace(P, c, k = 1) {
  stand(P, c); const p = c.pair, B = P.B;
  P.arms(0.25, -0.2, 0.8); P.elbows(1, -0.3, 0); P.aims(-0.8, 0.1, 0.6, -0.3, 0, -1); P.grips(0.3);
  P.spine(0.08); P.head(0.05, 0.45, 0.15); P.look(0);
  if (p) {
    const dy = p.O.sh + p.y - B.sh.y;
    if (dy < 0) { P.shift(0, clamp(dy / B.leg, -0.3, 0) * 0.5, 0); P.bend(clamp(-dy / B.H, 0, 0.3)); }
    if (p.live) {
      // Heads pass cheek to cheek, each over the other's right shoulder.
      P.spine(P.v[C.bend] * 0.6 + 0.04, 0, 0.1); P.head(dy < 0 ? 0.15 : -0.05, 0.5, 0.22);
      if (dy > 0) { hop(P, Math.min(dy, B.leg * 0.06) / B.leg); P.ankles(0.3); }
    }
    P.spin(p.yaw); slide(P, p.ux * p.close * k, p.uz * p.close * k); grasp(P, p);
  }
}
M.hug = keys([[0, null], [0.15, key(P => { P.arms(0.7, -0.1, 0.5); P.opens(); }), 'o'], [0.35, (P, c) => embrace(P, c)], [0.8, (P, c) => embrace(P, c)], [1, null]],
  { face: 'smile', over: (P, u, c) => P.lean(sin(clock(u, c) * 3) * 0.05 * wOf(u, c, 0.3, 0.85)) });

// Where two mouths meet, measured from this body.
const meetAt = (B, p) => (p.mutual ? (p.d + B.mouth.z - p.O.mouthZ) / 2 : p.d - p.O.mouthZ);
function kissK(P, c) {
  stand(P, c); const p = c.pair, B = P.B;
  P.arms(0.15, -0.35, 0.75); P.elbows(1, -0.6, 0); P.aims(-0.7, 0, 0.7, -0.3, 0, -1); P.grips(0.3);
  P.spine(0.12); P.head(0.05, 0, 0.3); P.look(0);
  if (!p) return;
  const dy = (p.O.mouth + p.y - B.mouth.y) * p.share;
  if (dy < 0) { const d = Math.min(-dy, B.leg * 0.35); P.v[C.hy] -= d; P.bend(clamp(-dy / B.H, 0, 0.4)); P.nod(clamp(-dy / B.H, 0, 0.4)); }
  else { P.nod(-clamp(dy / B.H * 1.5, 0, 0.5)); P.bend(-0.08); hop(P, Math.min(dy, B.leg * 0.08) / B.leg); P.ankles(0.4); }
  if (!p.lead) { P.arms(0.1, 0.05, 0.75); }
  if (p.live) { P.v[C.hy] *= 0.5; for (const s of both) P.v[K.legAt(s) + 1] = B.ankle.y + (P.v[K.legAt(s) + 1] - B.ankle.y) * 0.5; P.v[C.tilt] = 0.35; }
  P.spin(p.yaw); meet(P, p, meetAt(B, p) - B.headR * (p.live ? 0.05 : 0.25)); grasp(P, p, 0, 0.8);
}
M.kiss = keys([[0, null], [0.35, kissK], [0.8, kissK], [1, null]], { face: 'kiss', faceW: 1 });

// The dip: the follower leans back over the leader's arm. Both sides agree on where the mouths meet.
// Round bodies cannot fold as far over each other.
const dipOf = (p, B) => { const k = p?.live ? 1 - Math.max(B.stout, p.O.stout) * 0.55 : 1; return { DIP: 0.6 * k, DIP_DROP: 0.18 * k }; };
function dipPoint(p, B) {
  const { DIP, DIP_DROP } = dipOf(p, B);
  // Measured from the leader, in this body's units.
  const F = p.lead ? p.O : { hip: B.hip.y, leg: B.leg, up: B.mouth.y - B.hip.y, mouthZ: B.mouth.z };
  const back = F.up * sin(DIP) - F.mouthZ * cos(DIP), y = F.hip - F.leg * DIP_DROP + F.up * cos(DIP) + F.mouthZ * sin(DIP);
  const f = p.d * 0.5 + back * 0.8;   // from the leader
  return p.lead ? { f, y: y + p.y, F } : { f: p.d - f, y, F };
}
function dipK(P, c) {
  stand(P, c); const p = c.pair, B = P.B, { DIP, DIP_DROP } = dipOf(p, B); P.look(0);
  if (c.follow) {
    P.shift(0, -DIP_DROP, 0); P.rot(-DIP); P.set('level', 0); P.head(0.15, 0, 0.2);
    P.foot(L, 0.05, 0, 0.3); P.leg(R, 1.0, 0.1, 1.6, 0.9);
    if (p?.live) {
      // Arch back over the supporting arm; a skirted leg stays nearer the other.
      P.spine(-0.12 * (1 - B.stout)); P.head(0.05, 0, 0.25);
      if (B.skirt) P.leg(R, 0.75, 0.06, 1.1, 0.9); else P.leg(R, 0.9, 0.1, 1.4, 0.9);
    }
    P.arm(L, 0.15, 0.35, 0.8).arm(R, 0.75, 0.1, -0.2); P.elbows(1, -0.4, 0); P.grips(0.3); P.aim(R, 0.6, 0.3, 0, 0, 1, 0);
    if (p) { P.spin(p.yaw); const q = dipPoint(p, B); meet(P, p, q.f, B.H * 0.4); const s = spot(p, q.f - p.O.up * 0.3, q.y - p.O.up * 0.15, p.O.shx * 0.8); P.reach(L, ...s, 0.9); }
    return;
  }
  P.stance(R, 0.4, 0.15, 0.2); P.shift(0, 0, 0.1); P.rot(0.3); P.spine(0.35); P.head(0.1, 0, 0.25);
  P.arm(R, 0.2, -0.4, 0.85).arm(L, 0.5, -0.3, 0.5); P.elbow(R, 1, -0.5, 0); P.aim(R, -0.6, 0, 0.8, 0, 1, 0); P.grips(0.3);
  if (p?.live) {
    // Stand a little to one side so the legs pass the follower's.
    P.stance(R, 0.3, 0.2, 0.15); P.shift(-0.08, 0, -0.05); P.step(L, 0.1, 0, -0.1); P.step(R, 0.15, 0, -0.05); P.twist(0.15);
  }
  if (p) {
    const q = dipPoint(p, B);
    // Bend until the mouth comes down to the follower's.
    for (let i = 0; i < 4; i++) { const e = mouthOf(P).y - q.y; P.v[C.pitch] = clamp(P.v[C.pitch] + e / B.H * 2.2, 0, 0.8); P.v[C.hy] = clamp(P.v[C.hy] - e * 0.5, -B.leg * 0.45, 0); }
    P.spin(p.yaw); meet(P, p, q.f - B.headR * (p.live ? 0.1 : 0.4), B.H * 0.6);
    P.reach(R, ...spot(p, q.f - q.F.up * 0.4, q.y - q.F.up * 0.5, -p.O.wide * 0.5), 0.9);
    P.reach(L, ...spot(p, q.f - q.F.up * 0.7, q.y - q.F.up * 0.75, p.O.wide), 0.9);
  }
}
const dipIn = (P, c) => (c.pair ? embrace(P, c) : stand(P, c));
M.dip_kiss = keys([[0, null], [0.12, dipIn, 'o'], [0.38, dipK, 'io'], [0.8, dipK], [1, null]], { face: 'kiss', faceW: 1, out: 0.4 });

// ------------------------------------------------------------ getting down and up
const from = name => (P, c) => { P.rest(); S[name].fn(P, c.t, c); };
const sitK = (P, c) => { P.rest(); const seat = c.seat; c.seat = c.a.data?.seat != null ? seat : Math.min(0.48, P.B.H * 0.27); S.sit.fn(P, c.t, c); c.seat = seat; };
const halfSit = key(P => { squat(P, 0.35); P.shift(0, 0, -0.1); P.spine(0.45); P.arms(0.2, -0.6, 0.5); });
M.sit_down = keys([[0, null], [0.45, halfSit], [1, sitK]], { force: true });
M.stand_up = keys([[0, sitK], [0.45, halfSit], [1, key((P, c) => S.idle.fn(P, c.t, c))]], { force: true });
const lieK = (P, c) => { P.rest(); supine(P, c.a.data?.seat != null ? c.seat : 0); };
const floorK = (P, c) => { P.rest(); floorSit(P, c.a.data?.seat != null ? c.seat : 0); P.arms(0.3, -0.8, -0.2); P.spine(0.15); };
M.lie_down = keys([[0, null], [0.3, halfSit], [0.6, floorK], [1, lieK]], { force: true, down: true });
const downK = (P, c) => { P.rest(); if (c.front) prone(P); else sprawl(P); };
const riseK = (P, c) => { if (c.front) { P.rest(); kneel(P, true); P.spine(0.6); P.arms(0.1, -0.9, 0.3); } else floorK(P, c); };
M.get_up = keys([[0, downK], [0.4, riseK], [0.7, halfSit], [1, null]], { force: true });
M.wake = keys([[0, lieK], [0.3, (P, c) => { lieK(P, c); P.arms(0.4, 0.9, 0.2); P.jaw(0.7); }], [0.7, (P, c) => { floorK(P, c); P.arms(0.4, 0.8, 0); P.spine(-0.1); P.jaw(0.5); }], [1, null]], { force: true, face: 'yawn', faceW: 0.7 });
M.kneel_down = keys([[0, null], [0.4, halfSit], [1, from('kneel')]], { force: true });

// ------------------------------------------------------------ reactions and performance
M.startle = keys([[0, null], [0.12, (P, c) => { if (!c.upper && !c.aloft) { stand(P, c); hop(P, 0.25); P.ankles(0.5); } P.spine(-0.2); P.head(-0.2); P.arms(0.6, 0.35, 0.3); P.aims(0.5, 1, 0, 0, 0, 1); P.opens(); P.shrug(0.3); P.squash(-0.8); }, 'snap'],
  [0.35, (P, c) => { if (!c.upper && !c.aloft) { stand(P, c); P.stance(L, 0.25, 0.12, 0.12); P.shift(0, 0, -0.15); } P.spine(-0.12); P.mids(0.9, -0.15, 0.45); lowElbows(P); palmFwd(P, L); palmFwd(P, R); P.opens(); P.shrug(0.2); }, 'o'],
  [0.65, (P, c) => { if (!c.upper && !c.aloft) { stand(P, c); P.stance(L, 0.25, 0.12, 0.1); P.shift(0, 0, -0.12); } P.spine(-0.08); P.mids(0.9, -0.25, 0.4); lowElbows(P); palmFwd(P, L); palmFwd(P, R); P.opens(); P.shrug(0.15); }], [1, null]], { face: 'shock', faceW: 1, soft: true });
M.recoil = keys([[0, null], [0.18, (P, c) => { if (!c.upper && !c.aloft) { stand(P, c); P.stance(L, 0.3, 0.1, 0.1); P.shift(0, 0, -0.2); P.rot(-0.12); } P.spine(-0.3, 0.3, 0); P.head(-0.2, 0.3, 0); P.mids(0.7, -0.1, 0.45); lowElbows(P); palmFwd(P, L); palmFwd(P, R); P.opens(); P.shrug(0.2); }, 'snap'],
  [0.55, (P, c) => { if (!c.upper && !c.aloft) { stand(P, c); P.stance(L, 0.3, 0.1, 0.08); P.shift(0, 0, -0.15); P.rot(-0.06); } P.spine(-0.18, 0.2, 0); P.head(-0.1, 0.2, 0); P.mids(0.8, -0.3, 0.4); lowElbows(P); palmFwd(P, L); palmFwd(P, R); P.opens(); }], [1, null]], { face: 'surprise', soft: true });

const bowK = key((P, c) => {
  P.rot(0.35); P.spine(0.55); P.head(0.1); P.look(0); P.foot(R, 0, 0, 0.2).foot(L, 0.05, 0, -0.15);
  P.mid(R, -0.2, -0.55, 0.15); P.elbow(R, 1, -0.3, 0); P.aim(R, -1, 0, 0, 0, 0, -1);
  if (c.st.name === 'cat' || c.st.name === 'prince') { P.arm(L, 0.85, 0.1, -0.3); P.aim(L, 1, 0.2, -0.2, 0, 0.5, 1); P.open(L); P.rot(0.45); }
  else P.arm(L, 0.2, -0.8, -0.4);
});
const curtsyK = key(P => { P.drop(0.25); P.foot(R, -0.15, 0.03, -0.35).foot(L, 0, 0, 0.1); P.ankle(R, 0.5); P.spine(0.2); P.head(0.25); P.arms(0.55, -0.7, 0.2); P.elbows(1, 0, -0.3); P.grips(0.5); P.look(0.2); });
M.bow = keys([[0, null], [0.15, key((P, c) => { if (c.st.name === 'cat' || c.st.name === 'prince') { P.arm(R, 0.6, 0.3, 0.4); P.arm(L, 0.6, 0, 0); palmUp(P, R); P.spine(-0.1); } }), 'o'],
  [0.4, (P, c) => (c.st.lead === 0 ? curtsyK : bowK)(P, c)], [0.7, (P, c) => (c.st.lead === 0 ? curtsyK : bowK)(P, c)], [1, null]]);
M.curtsy = hold(curtsyK, { rise: 0.35, ease: 's' });

const roarK = key((P, c) => { if (!c.aloft && !c.upper) P.stance(L, 0.3, 0.25, 0.18); P.spine(0.3); P.head(-0.25); P.arms(0.6, -0.35, 0.1); P.elbows(1, 0.3, -0.6); P.aims(0.3, -0.3, 1, -0.3, -1, 0); P.grips(0.6, 0.5); P.shrug(0.2); P.jaw(1); P.look(0); });
M.roar = keys([[0, null], [0.14, key(P => { P.spine(-0.25); P.head(-0.3); P.arms(0.4, 0.1, 0.3); P.shrug(0.25); P.squash(-0.5); }), 'o'], [0.25, roarK, 'snap'], [0.8, roarK], [1, null]],
  { face: 'roar', faceW: 1, over: (P, u, c) => { const w = wOf(u, c, 0.22, 0.85), t = clock(u, c); P.turn(sin(t * 30) * 0.05 * w); P.nudge(L, 0, sin(t * 40) * 0.03 * w, 0).nudge(R, 0, cos(t * 37) * 0.03 * w, 0); } });
const huffIn = key(P => { P.spine(-0.3); P.head(-0.3); P.shrug(0.3); P.arms(0.6, 0.1, 0.1); P.squash(-0.8); P.hunch(-0.15); });
const huffOut = key(P => { P.stance(L, 0.3, 0.15, 0.12); P.spine(0.4); P.head(-0.1); P.arms(0.4, -0.6, -0.4); P.fists(); P.squash(0.5); });
M.huff = keys([[0, null], [0.4, (P, c) => (c.B.id === 'wolf' ? huffIn(P, c) : grumble(P, c)), 's'], [0.55, (P, c) => (c.B.id === 'wolf' ? huffOut(P, c) : grumble(P, c)), 'snap'], [0.85, (P, c) => (c.B.id === 'wolf' ? huffOut(P, c) : grumble(P, c))], [1, null]],
  { over: (P, u, c) => face(c, c.B.id === 'wolf' ? (u < 0.45 ? 'puff' : 'blow') : 'angry') });
const grumble = key(P => { crossed(P); P.spine(-0.08, -0.2, 0); P.head(-0.15, -0.6, 0); P.shrug(0.15); P.look(0); });
M.fart = keys([[0, null], [0.25, key(P => { P.rot(0, 0, 0.12); P.leg(R, 0.5, 0.4, 1.2); P.v[C.plant] = 1; P.spine(0.1, 0, 0.1); P.arms(0.4, -0.6, 0.1); P.shrug(0.15); }), 'o'],
  [0.6, key(P => { P.rot(0, 0, 0.1); P.leg(R, 0.4, 0.4, 1.1); P.v[C.plant] = 1; P.spine(0.05, 0, 0.1); P.head(-0.1); P.arms(0.4, -0.6, 0.1); })], [1, null]], { over: (P, u, c) => face(c, u < 0.4 ? 'effort' : 'smirk') });
M.celebrate = once((P, u, c) => {
  const t = secs(u, c), h = Math.abs(sin(u * Math.PI * 3)), k = ease(seg(u, 0.55, 0.7));
  whole(P, c, Q => { stand(Q, c); Q.drop(0.12 * (1 - h)); if (!c.upper) hop(Q, h * 0.35 * (1 - k)); vee(Q, 1, sin(t * 10) * 0.12); Q.fists(); Q.spine(-0.12, sin(t * 6) * 0.25, 0); Q.head(-0.2); Q.jaw(0.6);
    if (k > 0) { Q.arm(R, 0.3, 0.9, 0.2); Q.akimbo(L); Q.shift(sin(t * 8) * 0.08 * k, 0, 0); } });
}, { face: 'laugh', soft: true });
M.tantrum = once((P, u, c) => {
  const t = secs(u, c), w = sin(t * 14);
  whole(P, c, Q => { stand(Q, c); if (!c.upper) { Q.step(L, 0.05, Math.max(0, w) * 0.25, 0).step(R, 0.05, Math.max(0, -w) * 0.25, 0); Q.drop(0.08); }
    Q.arm(L, 0.35, -0.5 + w * 0.25, 0.3).arm(R, 0.35, -0.5 - w * 0.25, 0.3); Q.fists(); Q.elbows(1, 0, -0.5); Q.spine(0.2, 0, w * 0.1); Q.head(0.1, sin(t * 9) * 0.3, 0); Q.shrug(0.2); Q.jaw(0.6); });
}, { face: 'rage' });
M.hairball = once((P, u, c) => {
  const t = secs(u, c), h = Math.pow(Math.max(0, sin(t * 11)), 2);
  whole(P, c, Q => { stand(Q, c); if (!c.upper) { squat(Q, 0.3); Q.rot(0.35); } Q.spine(0.5 + h * 0.3); Q.head(-0.3 + h * 0.4); Q.arms(0.1, -0.8, 0.5); Q.shrug(0.1 + h * 0.25); Q.jaw(0.3 + h * 0.7); Q.squash(h); Q.look(0); });
}, { face: 'disgust' });
M.plead = act(key((P, c) => { together(P, -0.15, 0.35, 0.12); P.aims(0, 1, 0.3, -1, 0, 0); P.spine(0.05); P.head(-0.25, 0, 0.18); P.shrug(0.15); if (!c.upper) { P.drop(0.1); P.feet(-0.03, 0, 0); P.knees(-0.3, 0, 1); } }),
  (P, u, c, w, t) => { P.tilt(sin(t * 2.5) * 0.06 * w); c.hat = 1; }, { face: 'pleading', faceW: 1, rise: 0.2 });
M.shake_off = once((P, u, c) => {
  const t = secs(u, c), w = sin(t * 28) * (1 - u * 0.6);
  P.twist(w * 0.4); P.turn(sin(t * 28 - 1) * 0.5); P.lean(w * 0.1); P.shrug(0.1 + w * 0.1);
  for (const s of both) P.nudge(s, 0.2, 0.2 + w * 0.1 * s, 0.1);
}, { face: 'pain', faceW: 0.5 });
M.transform = once((P, u, c) => {
  const t = secs(u, c), k = ease(seg(u, 0.35, 0.6));
  whole(P, c, Q => {
    Q.legs(lerp(0.8, 0.1, k), 0.1, lerp(1.2, 0.2, k), 0.9); Q.shift(0, 0.15 * bump(u, 0, 1) * (c.lifted ? 0 : 1), 0);
    Q.spine(lerp(0.4, -0.3, k)); Q.head(lerp(0.3, -0.4, k)); Q.arms(lerp(-0.2, 0.8, k), lerp(-0.3, 0.3, k), lerp(0.4, 0, k)); Q.grips(lerp(0.8, 0, k)); Q.look(0);
    Q.twist(sin(t * 25) * 0.06 * (1 - k)); Q.v[C.yaw] = easeInOut(seg(u, 0.2, 0.8)) * TAU;
  });
}, { face: 'awe', in: 0.2, out: 0.3 });
const heroK = key((P, c) => {
  P.feet(0.25, 0, 0); P.foot(L, 0.2, 0, 0.2); P.spine(-0.12, 0.15, 0); P.head(-0.15, 0.35, 0); P.hunch(-0.12); P.akimbo(L); P.look(0.3);
  if (armed(c.prop)) { P.arm(R, 0.4, 0.8, 0.3); P.wield(R, 0.3, 1, 0.2, 0.3, 0, 1); P.fist(R); P.elbow(R, 1, -0.5, 0); }
  else if (c.st.name === 'cat') { P.arm(R, 0.8, 0.4, 0.3); P.open(R); }
  else P.akimbo(R);
});
M.pose_hero = keys([[0, null], [0.2, key(P => { squat(P, 0.15); P.twist(-0.3); }), 'o'], [0.5, heroK, 'b'], [1, heroK]], { face: 'smirk' });

// ------------------------------------------------------------ falling
const down = (P, c) => { P.rest(); sprawl(P); };
const downF = P => { P.rest(); prone(P); P.arm(L, 0.6, 0.5, 0).arm(R, 0.5, -0.5, 0); };
const bounce = (fn, h = 0.12) => (P, c) => { fn(P, c); P.v[C.hy] += h * P.B.leg; P.v[C.pitch] *= 0.93; };
const FALL = { down: true, force: true, face: 'sleep', faceW: 1 };
const falling = (fn, o = {}) => ({ ...FALL, ...o, over: (P, u, c) => { if (u < 0.6) face(c, o.early || 'pain', 1); fn?.(P, u, c); } });
const buckle = key(P => { P.drop(0.4); P.knees(-0.2, 0, 1); P.spine(0.3, 0, 0.15); P.head(0.4, 0, 0.2); P.hangs(0.2, 0.1); P.look(0); });
M.collapse = keys([[0, null], [0.3, buckle, 's'], [0.5, key(P => { kneel(P, true); P.spine(0.1); P.rot(-0.3); P.head(0.2); })], [0.72, down, 'i'], [0.8, bounce(down, 0.08), 'o'], [0.9, down, 'i'], [1, down]], falling());
M.faint = keys([[0, null], [0.25, key(P => { P.atMouth(R, 0.2, 1.5, 0.5, -1, 0.2, 0, 0, 0, 1); P.elbow(R, 1, 0.2, 0.3); P.spine(-0.2, 0, 0.1); P.head(-0.35, 0, 0.2); P.arm(L, 0.5, -0.5, 0.2); }), 'o'],
  [0.45, key(P => { P.atMouth(R, 0.2, 1.5, 0.5, -1, 0.2, 0, 0, 0, 1); P.elbow(R, 1, 0.2, 0.3); P.rot(-0.5); P.shift(0, -0.2, -0.2); P.head(-0.2); P.arm(L, 0.6, 0, 0.3); }), 'i'],
  [0.7, swoon, 'i'], [0.78, bounce(swoon, 0.08), 'o'], [0.88, swoon, 'i'], [1, swoon]], falling(null, { early: 'dizzy' }));
function swoon(P) { P.rest(); supine(P); P.atMouth(R, 0.3, 1.6, 0.4, -1, 0.2, 0, 0, 0, 1); P.elbow(R, 1, 0, 0); P.arm(L, 0.6, -0.5, -0.1); P.leg(L, 0.4, 0.1, 0.8); P.head(0.1, 0.4, 0); }
const struck = key(P => { P.rot(-0.4); P.spine(-0.3); P.head(-0.3); P.shift(0, -0.1, -0.3); P.leg(L, 0.7, 0.1, 0.4).leg(R, 0.2, 0.1, 0.5); P.arms(0.5, 0.3, 0.6); P.opens(); P.look(0); });
M.knockdown = keys([[0, null], [0.2, struck, 'snap'], [0.5, down, 'i'], [0.62, bounce(down), 'o'], [0.75, down, 'i'], [1, down]], falling());
M.launched = keys([[0, null], [0.15, key((P, c) => { P.rot(-1.0); P.spine(0.3); P.legs(0.9, 0.2, 0.5); P.arms(0.5, 0.5, 0.6); P.opens(); hop(P, lift(c, 0.8)); }), 'snap'],
  [0.4, key((P, c) => { P.rot(-1.7); P.spine(0.2); P.leg(L, 1.0, 0.25, 0.4).leg(R, 0.6, 0.25, 0.8); P.arms(0.7, 0.5, 0.4); P.opens(); hop(P, lift(c, 0.9)); })],
  [0.65, down, 'i'], [0.75, bounce(down, 0.2), 'o'], [0.87, down, 'i'], [1, down]], falling());
M.tossed = keys([[0, null], [0.1, tumble, 'o'], [0.6, tumble], [0.75, down, 'i'], [0.85, bounce(down, 0.15), 'o'], [1, down]], falling((P, u) => { P.v[C.pitch] -= easeOut(seg(u, 0.05, 0.7)) * TAU; }));
function tumble(P, c) { stand(P, c); P.leg(L, 0.8, 0.4, 0.8).leg(R, 0.2, 0.4, 1.0); P.arms(0.8, 0.4, 0.2); P.opens(); P.spine(0.2); P.look(0); }
const wobble = s => key(P => { P.spine(0.05, 0, 0.15 * s); P.head(0.1, 0, 0.3 * s); P.shift(0.08 * s, -0.08, 0); P.hangs(0.1, 0.15); P.look(0); });
M.ko = keys([[0, null], [0.12, key(P => { P.spine(-0.3); P.head(-0.4); P.arms(0.5, 0, 0.3); P.shift(0, 0, -0.1); }), 'snap'], [0.3, wobble(1)], [0.45, wobble(-1)],
  [0.7, down, 'i'], [0.8, bounce(down), 'o'], [0.9, down, 'i'], [1, down]], falling(null, { early: 'dizzy' }));
M.ko_front = keys([[0, null], [0.15, key(P => { P.spine(0.4); P.head(0.3); P.mids(0.4, -0.6, 0.15); P.drop(0.1); }), 'snap'], [0.4, key(P => { P.rot(0.3); P.spine(0.2); P.hangs(0.3, 0.1); P.drop(0.15); P.look(0); })],
  [0.65, downF, 'i'], [0.75, bounce(downF), 'o'], [0.87, downF, 'i'], [1, downF]], falling(null, { front: true }));
M.trip = keys([[0, null], [0.25, key(P => { P.rot(0.5); P.leg(L, 0.6, 0.1, 0.8).leg(R, -0.6, 0.1, 0.6); P.arms(0.6, 0.5, 0.5); P.opens(); P.head(-0.4); P.shift(0, -0.1, 0.2); }), 'o'],
  [0.55, downF, 'i'], [0.65, bounce(downF), 'o'], [0.78, downF, 'i'], [1, downF]], falling(null, { front: true, early: 'shock' }));
function flat(P) { P.rest(); const B = P.B; supine(P); P.hips(0, B.lieUp * 0.6, P.v[C.hz]); P.legs(0, 0.6, 0.05); P.arms(0.9, 0.4, 0); P.opens(); P.head(0); P.squash(1); }
M.flattened = keys([[0, null], [0.15, flat, 'snap'], [0.3, bounce(flat, 0.06), 'o'], [0.45, flat, 'i'], [1, flat]], falling(null, { face: 'dizzy', pancake: true }));

export default M;
