// Moves that particular scenes call for, under the names and with the params those scenes declare in js/vocab.
// A version written here takes the place of the one the scene brings.
import { pose, breathe, clamp, ss, wave, n1 } from './lib.js';
import { keys } from './poser.js';
import { heldAs, put, grasp, barHold, add, sub, norm } from './holding.js';

const M = (name, fn, o = {}) => pose(name, { fn, scene: true, ...o });
/** Draws a hand target toward its shoulder so that the elbow keeps a bend. */
function within(P, i, to, k = 0.95) {
  const sh = P.at(i ? 'upperArmR' : 'upperArmL'), d = sub(to, sh), l = Math.hypot(...d), max = (P.armLen + 0.05) * k;
  return l > max ? add(sh, d, max / l) : to;
}

// ------------------------------------------------------------ two-handed blows with a crowbar
// u runs from rest (0) over the top of the wind-up (1) to the end of the blow (2).
// [u, [hand x, y, z from the shoulders, shaft angle from hanging, lean, twist, sink, step in]]
const BLOW = [
  [0, [-0.14, -0.36, 0.36, 2.0, 0.12, -0.1, 0.06, 0]],
  [0.5, [-0.2, -0.02, 0.3, 2.9, 0.0, -0.3, 0.05, -0.02]],
  [1, [-0.16, 0.3, 0.1, 3.9, -0.22, -0.4, 0.03, -0.06]],
  [1.5, [-0.1, 0.12, 0.4, 2.4, 0.15, -0.05, 0.1, 0.04]],
  [2, [-0.06, -0.42, 0.46, 1.25, 0.55, 0.2, 0.18, 0.12]],
];
function blow(P, t, A, u, shake = 0) {
  const [x, y, z, a, lean, twist, sink, step] = keys(BLOW, clamp(u, 0, 2));
  if (!P.over) {
    // a wide stance, left foot forward
    const k = P.k;
    P.hip(0, P.hip0 - sink * k, step * k); P.tilt(lean * 0.35, twist * 0.4);
    P.foot(0, 0.17 * k, P.ankle, 0.2 * k, { yaw: 0.2 }); P.foot(1, -0.2 * k, P.ankle + 0.03 * ss(1.3, 2, u), -0.24 * k, { yaw: 0.6, pitch: 0.3 * ss(1.3, 2, u) });
  }
  P.upright(1); P.spine(lean * 0.7, twist * 0.6); P.head(-lean * 0.6, -twist * 0.9); P.shoulders(0.12 * ss(0.4, 1, u) * (1 - ss(1.2, 1.8, u)));
  const c = P.C(0, 0, 0), r = P.reach, ang = a + shake;
  const at = [c[0] + x * r, c[1] + y * r, c[2] + z * r + P.deep * 0.6];
  // the shaft leans out over the right shoulder at the top
  const out = -0.25 * ss(0.3, 1, u) * (1 - ss(1, 1.8, u));
  barHold(P, A, at, [out, -Math.cos(ang), Math.sin(ang)], [0, Math.sin(ang), Math.cos(ang)], { e: [-1, -0.6, 0.2], eL: [1, -0.8, 0.2], gap: 0.1 });
}
// p.k winds up; p.hit carries the same pose through the blow.
M('late_heave', (P, t, p, A) => {
  if (p.hit > 0) return smash(P, t, p.hit, A);
  const k = ss(0, 1, p.k || 0);
  blow(P, t, A, k, Math.sin(t * 45) * 0.02 * k);
  P.emote('rage', 0.5 + 0.4 * k).look(0.5);
}, { owns: true });
function smash(P, t, k, A) { blow(P, t, A, 1 + clamp(k, 0, 1), Math.sin(t * 60) * 0.015); P.emote('rage', 1).look(0.3); }
M('late_smash', (P, t, p, A) => smash(P, t, p.k ?? 1, A), { owns: true });

// ------------------------------------------------------------ kneeling over a plank with a hammer
// p.k lifts the hammer; p.y and p.z place the work; p.phone puts a receiver to the left ear.
M('kneelHammer', (P, t, p, A) => {
  const k = clamp(p.k || 0, 0, 1), z = p.z ?? 0.6, y = p.y ?? 0.1;
  P.clear();
  // both knees on the floor, shins laid back along it
  const lean = 0.45, tilt = 0.4, ky = 0.07;
  P.hip(0, ky + P.thigh * Math.cos(lean) + P.drop, -0.12); P.tilt(tilt);
  for (let i = 0; i < 2; i++) P.leg(i, lean + tilt, 0.16, Math.PI / 2 + lean - 0.08, 0.9);
  P.spine(0.75 - k * 0.1); P.head(-0.45, 0, p.phone ? -0.15 : 0);
  breathe(P, t, 1.2);
  const h = heldAs(A, 'club'), L = Math.min(h.top, 0.4), a0 = -0.45, a = a0 + k * 1.5;
  const rest = add([-0.1, y + 0.07, z], [0, Math.sin(a0), Math.cos(a0)], -L);
  put(P, h, add(rest, [0, 0.14, -0.05], k), [0, Math.sin(a), Math.cos(a)], [0, -Math.cos(a), Math.sin(a)], { e: [-1, 0.1, -0.5], g: 'grip' });
  if (p.phone) { P.touch(0, 'ear', [0.06 + (P.m.hair?.side || 0) * 0.5, -0.06, 0.05], { f: [0, 0.75, -0.65], p: [-1, 0, 0], e: [0.7, -1, 0.3], g: 'phone' }); P.along = true; }
  else P.reachTo(0, [0.14, y + 0.04, z - 0.04], { f: [-0.4, -0.2, 1], p: [0, -1, 0], e: [1, 0.2, -0.3], g: 'flat' });
  P.look(0.2).emote('effort', 0.3 + k * 0.3);
}, { clip: null, seat: true, owns: true });

// ------------------------------------------------------------ a long embrace between two people standing 0.38 m apart
// p.pat pats the other's back; p.gap is the distance between them.
M('late_hug', (P, t, p, A) => {
  const s = wave(t, 0.25, A.seed), pat = p.pat ? Math.max(0, Math.sin(t * 5)) * 0.05 * ss(0.0, 0.4, n1(t * 0.5, 2)) : 0;
  // the one who pats reaches over the shoulders, the other under the arms
  const over = !!p.pat, gap = p.gap ?? 0.38;
  // broad bellies meet halfway, so each gives a little ground
  const give = Math.max(0, P.m.belly.front - gap / 2) * 0.6;
  if (!P.over) { P.keepFeet(); P.shift(0.02, -0.015, -give); P.putFeet(); }
  P.upright(0.7);
  P.spine(0.14 + give * 1.5, 0.1, s * 0.03 + 0.05); P.head(0.1, 0.8, 0.1); P.shoulders(0.08, 0.3);
  const c = P.C(0, 0, 0), back = gap + 0.17;
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1, y = c[1] + (over ? 0.0 : -0.2) - i * 0.07;
    // the other stands a little to this one's right; hands rest on the near shoulder blade
    const to = within(P, i, [sg * 0.15 - 0.08, y, back + (i ? pat : 0)], 0.9);
    P.hand(i, to, { f: norm([-sg, -0.25, 0.35]), p: [-sg * 0.5, 0, -1], e: [sg * 1.2, over ? 0.0 : -0.7, 0.0], g: 'relaxed' });
  }
  P.look(0);
});

// ------------------------------------------------------------ a reflex hammer tapped on a knee
// p.at is the knee in this body's frame; p.k lifts the hammer.
M('late_tap', (P, t, p, A) => {
  const c = p.at || [0, 0.8, 0.7], k = clamp(p.k || 0, 0, 1), low = clamp((1.1 - c[1]) / 0.5, 0, 1);
  if (!P.over) {
    const s = P.k;
    P.hip(0, P.hip0 - 0.06 - 0.16 * low, 0.02); P.tilt(0.15 + 0.25 * low, 0.15);
    P.foot(0, 0.16 * s, P.ankle, 0.16 * s, { yaw: 0.2 }); P.foot(1, -0.16 * s, P.ankle, -0.18 * s, { yaw: 0.5, knee: [0.4, 0, 1] });
  }
  P.upright(1); P.spine(0.25 + 0.3 * low, 0.15); P.level(0.8, 0.35); P.shoulder(1, 0, 0.2);
  const h = heldAs(A, 'club'), L = Math.min(h.top, 0.3) * 0.85;
  // the shaft lies across from the right and the head swings forward into the knee
  const hit = [c[0] + 0.04, c[1] - 0.03, c[2] - 0.03], a = k * 1.0, U0 = norm([0.9, 0.15, 0.35]);
  const U = norm([0.9, 0.15 + 0.6 * k, 0.35 - 0.4 * k]);
  const at = add(add(hit, U0, -L), [0, 0.04, -0.08], k);
  put(P, h, at, U, [0, -Math.sin(a) * 0.8 - 0.2, Math.cos(a)], { e: [-1, -0.5, -0.4] });
  P.reachTo(0, [c[0] + 0.1, c[1] + 0.1, c[2] - 0.02], { f: [-0.4, -0.3, 1], p: [-0.2, -1, 0], e: [1, -0.3, -0.3], g: 'relaxed' });
  P.look(0.2);
}, { owns: ['club'] });

// ------------------------------------------------------------ stirring a cup on the counter
// p.at is the foot of the cup; p.a the angle of the spoon, which stands in the cup leaning away to the right.
M('late_stir', (P, t, p) => {
  const c = p.at || [-0.05, 0.74, 0.5], a = p.a || 0, ca = Math.cos(a), sa = Math.sin(a);
  P.upright(0.6); P.spine(0.22, 0.1); P.level(0.7, 0.4); P.shoulder(1, 0, 0.2);
  // the top of the spoon's handle
  const rz = -0.2 + (a ? ca * 0.1 : 0), rx = a ? 0.3 + sa * 0.1 : 0, L = 0.125;
  const top = [c[0] + (a ? ca * 0.015 : 0) + Math.sin(rz) * L, c[1] + 0.03 + Math.cos(rz) * Math.cos(rx) * L, c[2] + (a ? sa * 0.015 : 0) - Math.cos(rz) * Math.sin(rx) * L];
  // pinched between thumb and forefinger
  const h = heldAs(null, 'pen');
  grasp(P, h, top, [0.3, -1, 0.3], [0.7, -0.2, 0.7], { e: [-1, -0.6, -0.3] });
  P.reachTo(0, [c[0] + 0.075, c[1] + 0.05, c[2] - 0.02], { f: [-0.5, 0, 1], p: [-1, -0.1, 0.3], e: [1, -0.6, -0.3], g: 'cup' });
  P.look(0);
}, { mask: 'upperFull' });

// ------------------------------------------------------------ a ferret held up for inspection
// Its origin is at (0, 1.2, 0.45), lying across with its head to the left.
M('late_present', (P, t) => {
  P.spine(-0.04); P.head(0.05); P.shoulders(0, 0.15);
  P.reachTo(0, [0.06, 1.31, 0.44], { f: [-0.5, 0.1, 1], p: [0, 1, -0.1], e: [0.7, -1, -0.3], g: 'can', soft: 0 });
  P.reachTo(1, [-0.06, 1.29, 0.43], { f: [-0.6, 0.1, 1], p: [0, 1, -0.1], e: [0.7, -1, -0.3], g: 'can', soft: 0 });
  P.emote('grin', 0.5).look(0.5);
});

// ------------------------------------------------------------ holding a big man back from behind
// He stands 0.36 m ahead and 0.1 m to the right. p.k is how hard he pulls.
M('late_restrain', (P, t, p) => {
  const k = clamp(p.k || 0, 0, 1), j = n1(t * 4) * 0.02;
  if (!P.over) {
    const s = P.k;
    P.hip(0, P.hip0 - 0.1 - k * 0.04, -0.04); P.tilt(-0.05 - k * 0.08);
    P.foot(0, 0.18 * s, P.ankle, 0.2 * s, { yaw: 0.3, knee: [0.4, 0, 1] }); P.foot(1, -0.18 * s, P.ankle, -0.36 * s, { yaw: 0.5, pitch: 0.3, knee: [0.3, 0, 1] });
  }
  P.upright(1); P.spine(0.22 - k * 0.1, j * 4); P.head(0.05, 0.5); P.shoulders(0.1, 0.3);
  // fists hooked round his upper arms and ribs
  P.hand(0, within(P, 0, [0.2, 1.3 + j, 0.44]), { f: [-0.8, 0, 0.6], p: [-0.6, 0, -0.8], e: [1, -0.5, 0], g: 'grip' });
  P.hand(1, within(P, 1, [-0.36, 1.26 - j, 0.4]), { f: [0.6, 0, 0.8], p: [0.8, 0, -0.6], e: [-1, -0.5, 0], g: 'grip' });
  P.emote('effort', 0.8).look(0.3);
});

// ------------------------------------------------------------ hauling a grown man up under the arms
// The other is held 0.52 m ahead, facing back.
const LIFT = 1.5;
M('late_haul', (P, t) => {
  const j = n1(t * 3) * 0.015;
  if (!P.over) {
    const s = P.k;
    P.hip(0, P.hip0 - 0.08, -0.03); P.tilt(-0.1);
    P.foot(0, 0.2 * s, P.ankle, 0.12 * s, { yaw: 0.3, knee: [0.4, 0, 1] }); P.foot(1, -0.2 * s, P.ankle, -0.2 * s, { yaw: 0.4, knee: [0.4, 0, 1] });
  }
  P.upright(1); P.spine(0.1 + j, j * 3); P.head(-0.15); P.shoulders(0.18, 0.3);
  for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1; P.hand(i, within(P, i, [sg * 0.22, LIFT + j, 0.47], 0.97), { f: [-sg * 0.5, 0.3, 1], p: [-sg, 0.5, 0], e: [sg, -0.8, 0], g: 'grip' }); }
  P.emote('rage', 0.7).emote('effort', 0.6).look(0.4);
});
// Held up off the floor, legs hanging useless.
M('late_dangle', (P, t) => {
  const s = wave(t, 0.8), j = n1(t * 3) * 0.015;
  P.clear(); P.hip(s * 0.015, P.hip0, 0); P.tilt(0.05, 0, s * 0.03); P.spine(0.05); P.shoulders(0.3, 0.1); P.head(0.1, n1(t) * 0.2);
  // the armpits ride in the lifter's hands
  P.shift(0, clamp(LIFT + 0.1 + j - P.C(0, 0, 0)[1], 0.08, 0.3), 0.02);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    P.leg(i, 0.25 + 0.06 * wave(t, 0.8, i * 0.4), 0.06, 0.5, 0.9);
    P.hand(i, [sg * 0.2, LIFT + 0.04 + j, 0.3], { f: [-sg * 0.5, -0.2, 1], p: [0, -1, 0], e: [sg, 0.2, -0.2], g: 'grip' });
  }
  P.emote('fear', 1).look(0.5);
}, { clip: null, full: true, air: true });

// ------------------------------------------------------------ crumpled on the carpet, half on one side
M('lieHeap', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.17 * P.k + P.broad * 0.6, 0.05); P.tilt(-Math.PI / 2 + 0.12); P.rot('hips', 0, -1.1, 0);
  P.spine(0.2, 0.25, 0.12); P.head(0.1, 0.5, 0.15);
  // legs folded on the floor, the upper knee ahead of the lower
  const h = P.at('hips'), s = P.k;
  P.foot(1, h[0] - 0.12, 0.07, h[2] + 0.68 * s, { knee: [1, -0.1, 0.2], yaw: 1.3, pitch: 0.3, toe: 0 });
  P.foot(0, h[0] - 0.2, 0.14, h[2] + 0.55 * s, { knee: [-1, 0.3, 0.3], turn: -1.2, yaw: 0, pitch: 0.3, toe: 0 });
  const c = P.C(0, 0, 0);
  // the lower arm flung out along the floor, the upper across the belly
  P.hand(1, [c[0] - 0.42, 0.05, c[2] - 0.12], { f: [-0.6, 0, -0.8], p: [0, 1, 0], e: [0, 0.3, 1], g: 'relaxed' });
  P.hand(0, P.belly(-0.06, 0.02, 0.05), { f: P.dir('spine', -1, -0.3, 0), p: P.dir('spine', 0, 0, -1), e: P.dir('spine', 1, -0.3, 0.2), g: 'relaxed' });
  breathe(P, t, 1.6, A.seed); P.emote('browSad', 0.8).look(0);
}, { clip: null, seat: true, lie: true });
