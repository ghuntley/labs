// Full-body moves for the late set pieces, written against the cast's own poser.
// Loaded only when that poser exists; poses.js keeps plainer stand-ins otherwise.
import { MOVES, pose, breathe, onLap, ss, lerp, wave, mix3, n1, clamp } from '../../../cast/anim/lib.js';
import { GRIPS } from '../../../cast/anim/grips.js';
import '../../../cast/anim/animator.js';

const side = i => (i ? -1 : 1);
const add = (a, d, k = 1) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
const M = (name, fn, o = {}) => { if (!MOVES[name]) pose(name, { fn, ...o }); };
const FULL = (name, fn, o = {}) => M(name, fn, { clip: null, full: true, ...o });
const SEAT = (name, fn, o = {}) => M(name, fn, { clip: null, seat: true, ...o });
const sink = (P, x, y, z = 0, w = 0) => { if (P.over) return; P.keepFeet(); P.shift(x, y, z); P.putFeet(w); };
const grip = (n, kind, o = {}) => { GRIPS[n] ||= { kind, ...o }; };

grip('late_ball', 'ball'); grip('late_record', 'sheet'); grip('late_reflex', 'club'); grip('late_spoon', 'club'); grip('late_mug', 'cup');
grip('late_card', 'small'); grip('late_shopbag', 'hang'); grip('late_shopbag2', 'hang');

// Both hands on a bar whose long axis is `a` radians up from hanging (0 down, PI/2 ahead, PI up).
function bar(P, a, twist = 0, r = 0.4) {
  const c = P.C(0, 0, 0.05), R = r * P.reach;
  const dir = [Math.sin(twist) * 0.5, -Math.cos(a), Math.sin(a)], tan = [0, Math.sin(a), Math.cos(a)];
  const at = [c[0] - 0.06 + dir[0] * R, c[1] + dir[1] * R, c[2] + dir[2] * R];
  P.hand(1, at, { f: tan, p: [1, 0, 0], e: [-1, -0.5, 0], g: 'grip' });
  P.hand(0, add(at, dir, -0.11), { f: tan, p: [-1, 0, 0], e: [1, -0.5, 0], g: 'grip' });
}
// p.hit (0..1) carries the same pose through the blow without waiting on a blend.
M('late_heave', (P, t, p) => {
  if (p.hit > 0) return MOVES.late_smash.fn(P, t, { k: p.hit });
  const k = ss(0, 1, p.k || 0), j = Math.sin(t * 45) * 0.02 * k;
  sink(P, 0, -0.06, -0.04 * k, 0.08);
  P.spine(0.15 - 0.4 * k, -0.25 * k); P.head(-0.1 + 0.2 * k, 0.2 * k); P.shoulders(0.15 * k);
  bar(P, lerp(1.5, 3.65, k) + j, -0.3 * k);
  P.emote('rage', 0.5 + 0.4 * k).look(0.5);
});
pose('late_smash', { fn: (P, t, p) => {
  const k = p.k ?? 1, shake = Math.sin(t * 60) * 0.015;
  sink(P, 0, -0.06 - 0.1 * k, 0.1 * k, 0.1);
  P.spine(lerp(-0.25, 0.6, k), 0.2 * k); P.head(-0.4 * k);
  bar(P, lerp(3.65, 1.25, k) + shake, 0, 0.45);
  P.emote('rage', 1).look(0.3);
} });
M('late_shield', (P, t) => {
  const s = wave(t, 1.3);
  sink(P, s * 0.04, -0.12, 0, 0.16);
  P.spine(0.12, 0, s * 0.05); P.head(-0.1, n1(t * 1.5) * 0.3);
  P.arms([0.68, 0.12 + s * 0.05, 0.12], { f: [1, 0.4, 0.2], p: [0, 0, 1], e: [0.3, -1, -0.2], g: 'splay' });
  P.emote('fear', 0.8);
});

// Earnest modern dance. Each figure is a whole-body shape; the body flows from one to the next.
// [hip drop, hip x, lean, twist, roll, head pitch, head yaw, left hand, right hand, stance, left lift, right lift]
const FIG = [
  [-0.06, 0.1, -0.15, 0.5, -0.25, -0.45, 0.5, [0.55, 0.45, 0.1], [0.6, -0.15, 0.25], 0.25, 0, 0.15],
  [-0.18, -0.12, 0.15, -0.4, 0.35, -0.1, -0.6, [0.65, 0.05, 0.05], [0.62, 0.2, 0.0], 0.35, 0.1, 0],
  [-0.42, 0, 0.85, 0, 0, 0.35, 0, [0.15, -0.1, 0.45], [0.15, -0.1, 0.45], 0.32, 0, 0],
  [0.0, 0, -0.3, 0, 0, -0.6, 0, [0.18, 0.62, 0.05], [0.18, 0.62, 0.05], 0.1, 0, 0],
  [-0.2, 0.05, 0.3, 0.6, 0.2, 0.1, -0.7, [0.4, 0.35, 0.35], [0.3, -0.2, 0.45], 0.28, 0.25, 0],
].map(f => f.flat());
FULL('late_modern', (P, t, p, A) => {
  const want = FIG[p.m || 0] || FIG[0];
  if (!A.fig) { A.fig = want.slice(); A.figT = t; }
  const dt = clamp(t - A.figT, 0, 0.1); A.figT = t;
  const e = 1 - Math.exp(-dt * 3.2); for (let i = 0; i < want.length; i++) A.fig[i] += (want[i] - A.fig[i]) * e;
  const v = A.fig, s = wave(t, 0.35), c = wave(t, 0.35, 0.25), w = wave(t, p.m === 4 ? 1.4 : 0.7) * (p.m === 1 || p.m === 4 ? 0.14 : 0.05);
  P.clear();
  P.hip(v[1] + s * 0.06, P.hip0 + v[0] * P.k - 0.03 - 0.02 * c, 0);
  P.tilt(v[2] * 0.35, v[3] * 0.4, v[4] * 0.3); P.spine(v[2] * 0.7 + c * 0.06, v[3] * 0.6 + s * 0.15, v[4] * 0.7 + c * 0.08); P.head(v[5], v[6] + s * 0.2, v[4] * 0.5);
  for (let i = 0; i < 2; i++) {
    const lift = v[14 + i];
    P.foot(i, side(i) * v[13] * P.k, P.ankle + lift + (p.m === 3 ? 0.05 : 0), i ? -0.12 - lift : 0.1 - lift * 0.8, { yaw: 0.6, pitch: lift * 3 + (p.m === 3 ? 0.5 : 0), knee: [0.8, 0, 1] });
    const h = v.slice(7 + i * 3, 10 + i * 3);
    P.arm(i, [h[0] + c * 0.04, h[1] + w * side(i), h[2] + s * 0.05 * side(i)], { f: [h[0], h[1] + 0.2, h[2]], p: [0, -0.5, 1], e: [0.5, -1, -0.5], g: 'splay' });
  }
  P.emote('awe', 0.5).emote('browSad', 0.6).look(0);
});

SEAT('sitDesk', (P, t, p) => {
  const h = p.seat ?? 0.45, top = p.top ?? 0.8, u = 1 - ss(0, 1, p.k || 0) * 0.7;
  P.sit(h, { back: -0.3 * u, fwd: 0.1, lean: 0.2 + 0.7 * u, spread: 0.2 });
  P.spine(0.4 * u); P.head(-0.3 * u, 1.0 * u, 0.1); breathe(P, t, 1.5);
  for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * 0.12, top + 0.04, 0.7 + i * 0.06], { f: [-1, 0, 0.4], p: [0, -1, 0], e: [1, 0, 0], g: 'relaxed' });
  P.look(0);
});
SEAT('sitStiff', (P, t, p) => {
  P.sit(p.seat ?? 0.45, { back: 0.05, lean: 0.02, spread: 0.14, reach: 0.44 });
  breathe(P, t, 0.4); onLap(P, 0.7, 1); P.look(0);
});
// Kneeling over a plank, hammer in the right hand and, with p.phone, a receiver at the left ear.
SEAT('kneelHammer', (P, t, p) => {
  const k = p.k || 0;
  P.clear(); P.hip(0, P.thigh + 0.0, -0.08); P.tilt(0.35); P.spine(0.55 - k * 0.08); P.head(-0.25, 0, p.phone ? -0.15 : 0);
  for (let i = 0; i < 2; i++) P.leg(i, 0.55, 0.14, 1.95, 0.8);
  breathe(P, t, 1.2);
  const z = p.z ?? 0.6, y = p.y ?? 0.1;
  P.reachTo(1, [-0.12, y + 0.12 + k * 0.32, z - 0.22 - k * 0.08], { f: [0, -0.2 + k * 1.1, 1], p: [-1, 0, 0], e: [1, 0, -0.4], g: 'grip' });
  if (p.phone) P.touch(0, 'ear', [0.05, -0.04, 0.03], { f: [0, 1, -0.3], p: [-1, 0, 0], e: [0.7, -1, 0.3], g: 'phone' });
  else P.reachTo(0, [0.12, y + 0.04, z - 0.02], { f: [-0.4, -0.2, 1], p: [0, -1, 0], e: [1, 0.2, -0.3], g: 'flat' });
  P.look(0.2).emote('effort', 0.3 + k * 0.3);
});

M('late_toss', (P, t, p) => {
  const k = p.k || 0;
  sink(P, 0, -0.14 * (1 - k), 0, 0.06);
  P.spine(0.3 - 0.45 * k); P.head(-0.3 - 0.4 * k);
  P.arms([0.3, lerp(-0.5, 0.45, k), 0.42 - k * 0.15], { f: [0, k, 1], p: [-0.6, 0.6, 0], e: [1, -0.6, 0], g: 'grip' });
  P.look(0).emote('laugh', 0.7);
});
// Thrown skyward off a blanket, arms and legs flung out.
FULL('late_flung', (P, t, p) => {
  const k = p.k || 0, s = wave(t, 0.4);
  P.clear(); P.hip(0, 0.2, 0); P.tilt(-1.35 + s * 0.15, 0, s * 0.2); P.spine(0.25 - k * 0.3); P.head(0.2);
  for (let i = 0; i < 2; i++) { P.swing(i, 0.8 + k * 0.8, 1.1, 0.3); P.fingers(i, 'splay'); P.leg(i, 0.5 + 0.3 * wave(t, 0.6, i * 0.5), 0.35, 0.5 + 0.3 * s, 0.6); }
  P.emote('laugh', 1).look(0);
}, { air: true });

// Giant shears held up in front, blades toward the sky. p.k opens them.
M('late_hold', (P, t, p) => {
  const k = p.k || 0, x = 0.06 + k * 0.1, c = P.over ? 0 : -0.16;
  P.spine(0.1); P.shoulders(0.08);
  P.arm(0, [c + x, -0.24 + k * 0.06, 0.4], { f: [-0.2, 0.5, 1], p: [-1, 0, 0], e: [1, -0.7, -0.2], g: 'grip' });
  P.arm(1, [-c + x, -0.24 - k * 0.06, 0.4], { f: [-0.2, 0.5, 1], p: [-1, 0, 0], e: [1, -0.7, -0.2], g: 'grip' });
  P.emote('grin', 0.8).emote('angry', 0.5);
}, { mask: 'arms' });
M('late_hair', (P, t) => {
  sink(P, 0, -0.05, -0.05); P.spine(-0.1); P.shoulders(0.15);
  for (let i = 0; i < 2; i++) P.touch(i, 'top', [0.1, -0.06, -0.02], { f: [-0.8, 0.4, 0.2], p: [-0.6, -0.8, 0], e: [1, -0.3, 0.4], g: 'claw' });
  P.emote('fear', 1);
});
// The ball lifted to the stars in both hands.
M('late_raise', (P, t, p) => {
  const k = ss(0, 1, p.k ?? 1);
  P.spine(0.1 - 0.28 * k); P.head(0.2 - 0.75 * k); P.shoulders(0.2 * k);
  const c = P.C(0, lerp(-0.22, 0.62, k), lerp(0.36, 0.12, k) + Math.sin(k * Math.PI) * 0.12);
  for (let i = 0; i < 2; i++) P.reachTo(i, [c[0] + side(i) * 0.11, c[1] - 0.05, c[2]], { f: [0, lerp(0.2, 1, k), lerp(1, 0.2, k)], p: [-1, 0.4, 0], e: [1, -0.6, 0], g: 'cup', soft: 0 });
  P.ball = c; P.look(0).emote('awe', 0.4 + k * 0.5);
});
// Maude rides along behind the bowler, hands on his shoulders.
FULL('late_partner', (P, t, p) => {
  const u = p.k || 0, st = Math.sin(u * 12);
  P.clear(); P.hip(0, P.hip0 - 0.08 - u * 0.15, 0); P.tilt(0.15 + u * 0.2); P.spine(0.15 + u * 0.2); P.head(-0.3);
  P.foot(0, 0.14, P.ankle + Math.max(0, st) * 0.06 * (u < 1 ? 1 : 0), 0.15 + st * 0.15, {});
  P.foot(1, -0.14, P.ankle + 0.05 + u * 0.15, -0.25 - u * 0.35 - st * 0.1, { pitch: 0.6 });
  P.arm(0, [0.12, -0.05, 0.5], { f: [0, 0, 1], p: [0, -1, 0], g: 'flat' });
  P.arm(1, [0.3 + u * 0.3, -0.1 + u * 0.3, 0.45 - u * 0.4], { f: [0.5, 0.3, 0.6], p: [0, -1, 0], g: 'open' });
  P.emote('focus', 0.6).look(0.4);
});
// Tipping a can out over the sea.
M('late_scatter', (P, t, p, A) => {
  const k = ss(0, 1, p.k || 0), s = A.held?.ext || A.held?.size || [0.16, 0.18, 0.16], hw = clamp(s[0] / 2, 0.06, 0.2);
  P.spine(0.05 - 0.15 * k); P.head(0.15 - 0.4 * k);
  const c = P.C(0, lerp(-0.28, 0.3, k), lerp(0.32, 0.5, k));
  for (let i = 0; i < 2; i++) P.reachTo(i, [c[0] + side(i) * (hw + 0.01), c[1], c[2]], { f: [0, 0.2 - k * 0.6, 1], p: [-1, 0.2, 0], e: [1, -0.8, -0.2], g: 'cup' });
  P.prop = c; P.look(0.3);
}, { mask: 'arms' });
// A long, awkward embrace.
M('late_hug', (P, t, p, A) => {
  const s = wave(t, 0.25, A.seed), pat = p.pat ? Math.max(0, Math.sin(t * 5)) * 0.04 * ss(0.2, 0.5, n1(t * 0.4, 2)) : 0;
  P.spine(0.08, 0.1, s * 0.03); P.head(0.15, 0.65, 0.15); P.shoulders(0.08, 0.2);
  P.arm(0, [-0.08, 0.02, 0.5], { f: [-1, -0.1, -0.4], p: [0, -0.3, -1], e: [1, -0.1, 0.3], g: 'flat' });
  P.arm(1, [-0.06, -0.2, 0.5 + pat], { f: [-1, 0.1, -0.4], p: [0, 0, -1], e: [1, -0.6, 0.3], g: 'flat' });
  P.look(0);
});
// Sprawled face down across a glass table, one cheek on the pane.
SEAT('lieGlass', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.12 + P.deep * 0.7, -0.05); P.tilt(Math.PI / 2);
  P.leg(0, -0.05, 0.12, 0.15, 0.9); P.leg(1, -0.1, 0.15, 0.4, 0.9); P.head(-0.1, 0.3, 0.1);
  P.arms([0.4, 0.22, 0.06], { f: [-0.3, 0.9, 0.1], p: [0, 0, 1], e: [1, -0.6, 0], g: 'relaxed' });
  breathe(P, t, 1, A.seed); P.look(0);
}, { lie: true });

// Stirring a cup on the counter. p.at is the cup in the sitter's frame, p.a the angle of the spoon.
M('late_stir', (P, t, p) => {
  const c = p.at || [-0.05, 0.74, 0.5], a = p.a || 0;
  P.spine(0.18); P.head(0.35);
  P.reachTo(1, [c[0] - 0.03 + Math.cos(a) * 0.02, c[1] + 0.2, c[2] - 0.05 + Math.sin(a) * 0.02], { f: [-0.3, -0.5, 1], p: [-1, -0.3, 0], e: [1, -0.5, -0.4], g: 'pinch' });
  P.reachTo(0, [c[0] + 0.09, c[1] + 0.04, c[2] - 0.04], { f: [-0.5, 0, 1], p: [-1, -0.2, 0], e: [1, -0.6, -0.3], g: 'cup' });
  P.look(0);
});
// Holding a small animal up for inspection, its belly near (0, 1.2, 0.45).
M('late_present', (P, t) => {
  const y = 1.19 + wave(t, 0.7) * 0.01; P.spine(-0.06); P.head(-0.05);
  for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * 0.13, y, 0.45], { f: [-0.7, 0.1, 1], p: [-0.3, 1, 0], e: [0.8, -1, -0.2], g: 'cup' });
  P.emote('grin', 0.5).look(0.5);
});
// Thrashing in the bath. p.k is the strength of a splash, p.s its side.
SEAT('bathFlail', (P, t, p) => {
  const k = p.k || 0, s = p.s || 0;
  P.clear(); P.hip(0, P.seatLift + 0.04, -0.04); P.tilt(-0.3 + k * 0.15, 0, Math.sin(t * 9) * 0.05); P.spine(0.35 + k * 0.2, s * 0.3); P.head(0.1, s * 0.4);
  for (let i = 0; i < 2; i++) {
    P.foot(i, side(i) * 0.16, 0.08, P.legLen * 0.75, { knee: [0.4, 1, 0.2], pitch: -0.6, yaw: 0.3 });
    const w = Math.sin(t * 13 + i * 2.4);
    P.reachTo(i, [side(i) * (0.2 + 0.06 * w) + s * 0.15, 0.58 + 0.1 * w * (1 - k) + 0.1 * k, 0.36 + k * 0.12], { f: [-0.2, 0.2 + k * 0.6, 1], p: [-0.3, -1 + k, k], e: [1, -0.3, -0.4], g: 'splay' });
  }
  P.emote('fear', 0.9).look(0);
});
// Perched on an examination table. p.k kicks the right leg out.
SEAT('sitExam', (P, t, p, A) => {
  const k = p.k || 0, h = 0.45;
  P.sit(h, { back: 0.05, lean: 0.08, spread: 0.16, nofeet: true }); breathe(P, t, 1 + (p.b || 0) * 2, A.seed); P.spine(-(p.b || 0) * 0.12); P.shoulders((p.b || 0) * 0.12);
  const hy = h + P.seatLift - P.drop, sp = 0.16 * P.k + P.broad * 0.5;
  P.foot(0, sp, hy - P.shin * 0.98, P.thigh * 0.98, { knee: [0.25, 0.3, 1], pitch: 0.3 });
  const a = k * 1.3;
  P.foot(1, -sp, hy - Math.cos(a) * P.shin * 0.98, P.thigh * 0.98 + Math.sin(a) * P.shin, { knee: [0.25, 0.6, 1], pitch: 0.3 - k * 1.3 });
  for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * (0.27 + P.broad), h + 0.03, 0.02], { f: [0, -0.2, 1], p: [0, -1, 0], e: [0.6, 0, -1], g: 'relaxed' });
});
// Tapping a knee with a reflex hammer. p.at is the knee in the doctor's frame, p.k the lift.
M('late_tap', (P, t, p) => {
  const c = p.at || [0, 0.8, 0.7], k = p.k || 0;
  sink(P, 0, -0.12, -0.05); P.spine(0.55); P.head(0.05);
  P.reachTo(1, [c[0], c[1] + 0.1 + k * 0.14, c[2] - 0.2 - k * 0.06], { f: [0, -0.3 + k * 0.8, 1], p: [-1, 0, 0], e: [1, -0.6, -0.3], g: 'grip' });
  P.reachTo(0, [c[0] + 0.12, c[1] + 0.1, c[2] - 0.05], { f: [-0.3, -0.2, 1], p: [0, -1, 0], e: [1, -0.4, -0.3], g: 'relaxed' });
  P.look(0.2);
});
// A bandaged foot stuck out from under a booth table.
SEAT('sitLame', (P, t, p, A) => {
  MOVES.sitTable.fn(P, t, p, A);
  const i = p.leg ?? 0;
  P.foot(i, side(i) * 0.4, P.ankle + 0.02, 0.6, { knee: [0.6, 0.6, 1], turn: side(i) * 0.5, pitch: -0.1 });
});
// Hauling a grown man up under the arms. The other stands 0.5 m ahead.
M('late_haul', (P, t) => {
  const j = n1(t * 3) * 0.02;
  sink(P, 0, -0.08, -0.06, 0.1); P.spine(-0.12 + j, j * 3); P.head(0.05); P.shoulders(0.2);
  for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * 0.2, 1.45 + j, 0.5], { f: [-0.2, 0.6, 1], p: [-1, 0.3, 0], e: [1, -0.8, -0.2], g: 'grip' });
  P.emote('rage', 0.7).emote('effort', 0.6).look(0.4);
});
// Held up off the floor, legs hanging useless.
FULL('late_dangle', (P, t) => {
  const s = wave(t, 0.8);
  P.clear(); P.hip(s * 0.02, P.hip0 + 0.22, 0); P.tilt(0.12, 0, s * 0.04); P.spine(0.05); P.shoulders(0.35, 0.1); P.head(-0.15, n1(t) * 0.25);
  for (let i = 0; i < 2; i++) { P.leg(i, 0.3 + 0.06 * wave(t, 0.8, i * 0.4), 0.05, 0.55, 0.9); P.arm(i, [0.2, -0.02, 0.3], { f: [-0.4, 0.4, 0.6], p: [0, -0.5, 1], e: [1, -0.3, 0], g: 'grip' }); }
  P.emote('fear', 1).look(0.5);
}, { air: true });
// Crumpled on the carpet, half on one side, propped on an elbow.
SEAT('lieHeap', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.18 * P.k + P.broad * 0.5, -0.05); P.tilt(-Math.PI / 2 + 0.25, 0, 0); P.rot('hips', 0, -1.0, 0);
  P.leg(0, 0.7, -0.05, 1.0, 0.5); P.leg(1, 0.5, 0.08, 0.8, 0.5); P.spine(0.25); P.head(0.2, 0.5, 0.1);
  P.arm(1, [0.25, -0.2, 0.15], { f: [-0.5, 0.6, 0.6], p: [0, 0, 1], e: [1, -0.6, -0.3], g: 'relaxed' });
  P.arm(0, [0.0, -0.25, 0.3], { f: [-0.8, 0.2, 0.4], p: [-0.4, 0, -1], g: 'relaxed' });
  breathe(P, t, 1.6, A.seed); P.emote('browSad', 0.8).look(0);
}, { lie: true });
// Holding someone back from behind, arms round their chest.
M('late_restrain', (P, t, p) => {
  const k = p.k || 0, j = n1(t * 4) * 0.03;
  sink(P, 0, -0.1, -0.1, 0.1); P.spine(-0.15 - k * 0.1, j * 4); P.head(0.15, 0.5);
  for (let i = 0; i < 2; i++) P.reachTo(i, [side(i) * 0.14 - 0.08, 1.25 + i * 0.08 + j, 0.6], { f: [-1, 0, 0.3], p: [0, 0, -1], e: [1, -0.3, 0.2], g: 'grip' });
  P.emote('effort', 0.8).look(0.3);
});
