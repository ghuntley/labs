// Sitting, reclining, lying and kneeling.
import { SEAT } from '../../core/moves.js';
import { readHold, phoneHold } from './holding.js';
import { MOVES, pose, upper, life, breathe, onLap, chatter, beat, PALM_UP, PALM_DOWN, FIST, ss, wave, n1 } from './lib.js';

const seatH = (p, d) => (typeof p?.seat === 'number' ? p.seat : d);
const S = (name, fn, o = {}) => pose(name, { fn: (P, t, p, A) => (A.seat && A.seat.name === name && !P.over ? A.seat.pose(P, p, A) : fn(P, t, p, A)), seat: true, clip: null, ...o });

// A plain seat with the recorded upper body of someone sitting.
function chair(P, t, p, A, o = {}) {
  P.sit(seatH(p, o.h ?? SEAT.sit), o);
  if (o.clip !== null) upper(P, A, o.clip || 'sit', t, o.k ?? 0.8, 'upper', 0.3);
  return P;
}
const talkHead = (P, t, A, k = 1) => P.head(n1(t * 1.5, A.seed) * 0.06 * k, n1(t * 0.7, A.seed + 4) * 0.12 * k, n1(t * 0.6, A.seed + 8) * 0.05 * k);

S('sit', (P, t, p, A) => { chair(P, t, p, A, { clip: A.seed % 2 ? 'sit2' : 'sit' }); onLap(P, 0.62, 0.85); });
S('sitTalk', (P, t, p, A) => {
  chair(P, t, p, A, { lean: 0.06 }); onLap(P, 0.62, 0.9);
  upper(P, A, 'talk', t, 0.75, 'talk', 0.7);
  chatter(P, t, A.seed, 0.8, 0.7); talkHead(P, t, A);
});
S('sitAngry', (P, t, p, A) => {
  chair(P, t, p, A, { back: 0.0, lean: 0.22, spread: 0.2, clip: null });
  upper(P, A, 'talkAngry', t, 0.8, 'talk', 0.5);
  const b = Math.abs(Math.sin(t * 5));
  P.spine(0.08 + 0.05 * b, n1(t, A.seed) * 0.15); P.shoulders(0.08);
  P.arm(1, [0.18, -0.08 + b * 0.1, 0.4], { ...FIST, f: [-0.2, 0.6, 0.8], p: [-1, 0, 0], g: Math.floor(t / 1.6) % 2 ? 'point' : 'fist' });
  P.arm(0, [0.2, -0.2 + (1 - b) * 0.06, 0.32], { ...PALM_UP, g: 'claw', w: 0.8 });
  talkHead(P, t * 1.5, A, 1.3);
});
S('sitLaugh', (P, t, p, A) => {
  const rock = wave(t, 0.45, A.seed), sh = Math.sin(t * 28) * 0.5 + 0.5;
  chair(P, t, p, A, { back: 0.15 + 0.1 * rock, lean: -0.1 - 0.12 * rock, clip: null });
  P.spine(0.02 * sh); P.shoulders(0.05 + 0.06 * sh); P.head(-0.2 - 0.15 * rock + 0.04 * sh, 0, 0.08 * rock);
  onLap(P, 0.7, 1);
  P.hand(1, P.belly(-0.05, 0.02, 0.04), { f: [1, 0, 0.2], p: [0, 0, -1], e: [-1, -0.5, 0], g: 'flat', w: ss(-0.3, 0.3, rock) });
  P.emote('laugh', 0.9).look(0.5);
});
S('sitSlouch', (P, t, p, A) => {
  chair(P, t, p, A, { back: 0.38, fwd: 0.1, spread: 0.24, reach: [0.62, 0.5], clip: null, lean: -0.05 });
  P.spine(0.05, 0, 0.05); P.head(0.12, 0, -0.08); P.shoulders(0.06, 0.1); breathe(P, t, 1.3, A.seed);
  onLap(P, 0.35, 1, 0);
  P.reachTo(1, P.H(-0.3, 0.12, 0.12), { f: [0, -0.3, 1], p: [-0.5, -1, 0], e: [0.8, -0.3, -0.6], g: 'relaxed' });
  if (A.talk > 0.05 && !A.acts) { chatter(P, t, A.seed, 0.5, 0.5 * A.talk, -0.25); talkHead(P, t, A, 0.6); }
});
S('sitForward', (P, t, p, A) => {
  chair(P, t, p, A, { back: -0.12, fwd: 0.06, spread: 0.22, reach: 0.4, clip: null, lean: 0.3 });
  P.level(0.8); breathe(P, t, 1, A.seed);
  for (let i = 0; i < 2; i++) P.reachTo(i, add(P.lap(i, 0.95, 0.02, (i ? 1 : -1) * 0.08), 0, 0, 0.1), { f: [-0.6, -0.2, 0.8], p: [-1, 0, 0], e: [0.8, -0.6, 0], g: 'loose' });
  if (A.talk > 0.05 && !A.acts) { chatter(P, t, A.seed, 0.8, 0.8 * A.talk, -0.25); talkHead(P, t, A); }
});
const add = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];

function table(P, t, p, A, y = 0.76) {
  chair(P, t, p, A, { back: 0.02, lean: 0.14, clip: null });
  life(P, A, 'sitTable', t, 1, 'torso');
  return seatH(p, SEAT.sit) + (y - SEAT.sit);
}
const onTable = (P, i, y, x = 0.14, z = 0.4, o = {}) => P.reachTo(i, [(i ? -1 : 1) * x, y + 0.03, z], { f: [-0.5, 0, 1], p: [-0.4, -1, 0], e: [0.8, -0.6, -0.3], g: 'relaxed', ...o });
S('sitTable', (P, t, p, A) => {
  const y = table(P, t, p, A); breathe(P, t, 1, A.seed);
  onTable(P, 0, y); onTable(P, 1, y, 0.12, 0.42);
  if (A.talk > 0.05 && !A.acts) { const [x, dy, z, on] = beat(t, A.seed); onTable(P, 1, y + (0.08 + dy) * on, 0.16 + x, 0.4 + z, { p: [-0.8, 0.3, 0], g: 'open', w: 1 }); talkHead(P, t, A); }
});
S('sitThink', (P, t, p, A) => {
  chair(P, t, p, A, { back: -0.05, lean: 0.25, clip: null }); breathe(P, t, 1, A.seed); P.head(0.05, 0.1, 0.1);
  onLap(P, 0.7, 1, 0);
  P.touch(1, 'chin', [0.0, -0.03, 0.03], { f: [-0.3, 1, -0.2], p: [0, 0.3, -1], e: [0.2, -1, 0.5], g: 'loose' });
  P.emote('focus', 0.4);
});
S('sitRead', (P, t, p, A) => {
  chair(P, t, p, A, { lean: 0.08, clip: null }); P.head(0.35, n1(t * 0.8, 2) * 0.05); breathe(P, t, 0.6);
  readHold(P, A, 0, -0.22, 0.36); P.look(0);
}, { owns: ['sheet', 'small'] });
S('sitPhone', (P, t, p, A) => {
  chair(P, t, p, A, { back: 0.15, clip: null }); breathe(P, t); if (!A.acts) talkHead(P, t * 0.6, A); P.head(0, 0, 0.12);
  onLap(P, 0.6, 1, 0); phoneHold(P, A);
}, { owns: ['phone'] });
S('sitCry', (P, t, p, A) => {
  const sob = Math.max(0, Math.sin(t * 9)) * ss(0, 0.5, Math.sin(t * 1.3));
  chair(P, t, p, A, { back: -0.15, lean: 0.4, clip: null, spread: 0.2 });
  P.spine(0.04 * sob); P.shoulders(0.1 + 0.08 * sob, 0.15); P.head(0.35);
  for (let i = 0; i < 2; i++) P.touch(i, 'eye', [0.0, -0.03, 0.05], { f: [-0.2, 1, -0.1], p: [0, 0, -1], e: [0.3, -1, 0.3], g: 'flat' });
  P.emote('grief', 1).look(0);
});
S('slump', (P, t, p, A) => {
  chair(P, t, p, A, { back: 0.2, fwd: 0.06, lean: 0.45, clip: null, spread: 0.2 });
  P.spine(0.3, 0, 0.08); P.head(0.6, 0.2, 0.25); P.shoulders(-0.05, 0.2); breathe(P, t, 0.5);
  for (let i = 0; i < 2; i++) P.hang(i, 0.05, 0.25);
  P.look(0);
});
S('sitStool', (P, t, p, A) => {
  const h = seatH(p, SEAT.sitStool);
  chair(P, t, p, A, { h, back: 0.04, lean: 0.12, clip: null, nofeet: true });
  life(P, A, 'sit', t, 1, 'torso'); breathe(P, t, 1, A.seed);
  // one foot on the rung, the other hanging
  const hy = h + P.seatLift - P.drop, sp = 0.15 * P.k + P.broad * 0.5;
  P.foot(0, sp, hy - P.shin * 0.95, P.thigh * 0.95, { knee: [0.25, 0.3, 1], pitch: 0.1 });
  P.foot(1, -sp * 1.1, hy - P.shin * 1.12, P.thigh * 0.85, { knee: [0.3, 0.2, 1], pitch: 0.4 });
  const bar = h + 0.34;
  P.reachTo(0, [0.2, bar, 0.4], { f: [-0.6, 0, 1], p: [-0.3, -1, 0], e: [1, -0.5, -0.2], g: 'relaxed' });
  P.reachTo(1, [-0.16, bar, 0.38], { f: [-0.5, 0, 1], p: [-0.6, -0.8, 0], e: [1, -0.5, -0.2], g: 'loose' });
  if (A.talk > 0.05 && !A.acts) { chatter(P, t, A.seed, 0.7, 0.6 * A.talk, -0.15); talkHead(P, t, A); }
});
S('sitChair', (P, t, p, A) => {
  const h = seatH(p, SEAT.sitChair);
  P.sit(h, { back: 0.08, spread: 0.12, reach: 0.44, floor: Math.max(0, h - 0.4), lean: -0.03 });
  breathe(P, t, 1, A.seed); P.head(-0.05);
  // armrests and joystick of the powered chair
  const ax = Math.max(0.285, P.m.belly.w + 0.04);
  P.reachTo(0, [ax, h + 0.26, 0.14], { f: [0, -0.15, 1], p: [-0.2, -1, 0], e: [0.5, -0.6, -0.8], g: 'relaxed' });
  P.reachTo(1, [-ax, h + 0.31, 0.22], { f: [-0.2, -0.1, 1], p: [-0.5, -1, 0], e: [0.5, -0.6, -0.8], g: 'loose' });
  if (A.talk > 0.05 && !A.acts) { const [x, dy, z, on] = beat(t, A.seed, 1.2); P.arm(0, [0.22 + x, -0.12 + dy, 0.32 + z], { ...PALM_UP, w: A.talk * on }); talkHead(P, t, A); }
});
S('sitBed', (P, t, p, A) => {
  const h = seatH(p, SEAT.sitBed);
  P.sit(h, { back: 0.3, lean: 0.05, nofeet: true });
  for (let i = 0; i < 2; i++) P.foot(i, (i ? -1 : 1) * 0.14, h + 0.08, P.legLen * 0.92, { knee: [0.2, 1, 0.2], pitch: -1.0, yaw: 0.3 });
  breathe(P, t, 1, A.seed); onLap(P, 0.5);
  if (A.talk > 0.05 && !A.acts) chatter(P, t, A.seed, 0.7, 0.6 * A.talk);
});
function car(P, t, p, A) {
  const h = seatH(p, SEAT.sit);
  P.sit(h, { back: 0.28, spread: 0.15, reach: 0.62, floor: h - 0.25, lean: 0.02 });
  P.spine(n1(t * 1.2, 3) * 0.01, 0, n1(t * 0.8, 5) * 0.02); breathe(P, t, 0.8, A.seed);
  return h;
}
S('sitCar', (P, t, p, A) => {
  car(P, t, p, A); onLap(P, 0.6);
  if (A.talk > 0.05 && !A.acts) { chatter(P, t, A.seed, 0.7, 0.6 * A.talk); talkHead(P, t, A); }
});
S('drive', (P, t, p, A) => {
  const h = car(P, t, p, A);
  const st = (typeof p?.steer === 'number' ? p.steer : n1(t * 0.4, A.seed) * 0.3) * 1.2, cy = h + 0.5, cz = 0.42 + P.deep * 0.5, r = 0.18;
  for (let i = 0; i < 2; i++) {
    const a = (i ? Math.PI + 0.4 : -0.4) + st;
    P.hand(i, [Math.cos(a) * r, cy - Math.sin(a) * r * 0.9, cz - Math.sin(a) * r * 0.4], { f: [0, 0.5, 1], p: [-Math.cos(a), 0, 0.3], e: [i ? -0.7 : 0.7, -1, -0.2], g: 'grip' });
  }
  P.spine(0, 0, -st * 0.05); P.look(0.6);
});

// Seated moves that scenes brought with them, now taken up by the same sitter. Without one, their plainer kin play.
for (const [n, kin, o] of [['sitArms', 'sit'], ['sitBall', 'sit', { owns: ['ball'] }], ['sitPolish', 'sit', { owns: ['ball'] }], ['sitSprawl', 'sitSlouch'],
  ['sitHunch', 'sitStool'], ['sitDespair', 'sitStool'], ['sitTurned', 'sitStool'], ['sitStoolPhone', 'sitStool', { owns: ['phone'] }], ['sitCarPhone', 'sitPhone', { owns: ['phone'] }]])
  S(n, (P, t, p, A) => MOVES[kin].fn(P, t, p, A), { scene: true, ...o });

// ------------------------------------------------------------ low seats and lying
S('sitGround', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.06 + P.seatLift, 0); P.tilt(-0.25); P.spine(0.45); P.head(-0.15);
  for (let i = 0; i < 2; i++) P.foot(i, (i ? -1 : 1) * 0.17, P.ankle, 0.5 * P.k, { knee: [0.3, 1, 0.3] });
  breathe(P, t, 1, A.seed);
  for (let i = 0; i < 2; i++) P.reachTo(i, add(P.lap(i, 1, 0.02), (i ? 0.06 : -0.06), -0.05, 0.12), { f: [-0.5, -0.6, 0.6], p: [-0.5, -0.5, -0.5], e: [0.8, -0.5, 0], g: 'relaxed' });
});
function recline(P, h, back, o = {}) {
  P.clear(); P.hip(0, h + P.seatLift, o.z || 0); P.tilt(-back); P.spine(back * 0.35); P.head(back * 0.55);
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, bend = o.bend?.[i] || 0;
    P.foot(i, s * (0.13 + bend * 0.1), h + 0.07, (o.z || 0) + P.legLen * (0.95 - bend * 0.4), { knee: [0.2 + bend * 0.5, 1, 0.2], pitch: -1.1 + bend, yaw: 0.3 });
  }
}
S('recline', (P, t, p, A) => { recline(P, seatH(p, 0.1), 0.85, { bend: [0.5, 0] }); breathe(P, t, 1, A.seed); for (let i = 0; i < 2; i++) P.reachTo(i, P.H((i ? -1 : 1) * 0.3, 0.0, 0.05), { ...PALM_DOWN, e: [0.8, 0, -0.6] }); });
S('lounge', (P, t, p, A) => {
  const h = seatH(p, SEAT.lounge); recline(P, h, 0.75, { bend: [0.55, 0.05] }); breathe(P, t, 1, A.seed);
  P.touch(0, 'nape', [0.06, 0.06, -0.03], { f: [-1, 0.2, -0.3], p: [0, 0, 1], e: [1, 0.4, 0.2], g: 'relaxed' });
  P.reachTo(1, [-0.3, h + 0.2, 0.1], { ...PALM_DOWN, g: 'relaxed', e: [0.8, -0.2, -0.6] });
});
S('bath', (P, t, p, A) => {
  recline(P, seatH(p, 0.0), 0.6, { bend: [0.45, 0.5] }); breathe(P, t, 1.2, A.seed); P.head(-0.1 + n1(t * 0.5) * 0.04);
  for (let i = 0; i < 2; i++) P.reachTo(i, [(i ? -1 : 1) * 0.36, 0.45, 0.12], { f: [0.2, -0.2, 1], p: [0, -1, 0], e: [1, 0.2, -0.5], g: 'relaxed' });
  if (A.talk > 0.05 && !A.acts) talkHead(P, t, A, 0.7);
});
pose('float', { clip: null, air: true, fn: (P, t, p, A) => {
  const b = wave(t, 0.25);
  recline(P, 0.3 + b * 0.015, 1.15, { bend: [0.3, 0.25] }); P.turn('hips', 0, 0, wave(t, 0.18) * 0.04);
  for (let i = 0; i < 2; i++) P.reachTo(i, P.H((i ? -1 : 1) * 0.38, -0.08, 0.05), { f: [0.3, -0.6, 0.6], p: [-0.5, -1, 0], e: [1, 0.3, -0.3], g: 'relaxed' });
  breathe(P, t, 1, A.seed);
} });

// Lying bodies are centred on their position.
const lying = (P, A, t) => { if (!A.eyesShut) breathe(P, t, 1, A.seed); P.look(0); };
S('lie', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.13 * P.k + (p?.seat || 0), 0.05); P.tilt(-Math.PI / 2);
  P.leg(0, 0.05, 0.08, 0.08, 0.5); P.leg(1, 0.12, 0.1, 0.25, 0.5);
  P.swing(0, 0.05, 0.3 + P.broad, 0.2); P.swing(1, 0.1, 0.25 + P.broad, 0.4); P.head(0.1, 0.2);
  lying(P, A, t);
}, { lie: true });
S('lieFront', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.12 + P.deep * 0.7, -0.05); P.tilt(Math.PI / 2);
  P.leg(0, -0.02, 0.1, 0.1, 0.9); P.leg(1, -0.02, 0.12, 0.2, 0.9); P.head(-0.1, 1.2);
  P.arms([0.3, 0.2, -0.02], { f: [-0.6, 0.8, 0], p: [0, 0, 1], e: [1, -0.5, 0], g: 'relaxed' });
  lying(P, A, t);
}, { lie: true });
S('lieSide', (P, t, p, A) => {
  P.clear(); P.hip(0, 0.2 * P.k + P.broad * 0.6, -0.05); P.tilt(-Math.PI / 2, 0, 0); P.rot('hips', 0, -1.5, 0);
  P.leg(0, 0.9, -0.05, 1.2, 0.4); P.leg(1, 0.75, 0.05, 1.1, 0.4); P.spine(0.2); P.head(0.15, 0, 0.15);
  P.arm(1, [0.1, 0.0, 0.3], { f: [-0.6, 0.8, 0.2], p: [-0.6, 0, -0.8], g: 'relaxed' });
  P.arm(0, [-0.02, -0.12, 0.27], { f: [-0.8, 0.3, 0.4], p: [-0.4, 0, -1], g: 'relaxed' });
  lying(P, A, t);
}, { lie: true });

// ------------------------------------------------------------ kneeling
function kneel(P, lean = 0.1, h = 0) {
  P.clear(); P.hip(0, P.thigh + 0.07 + h, -0.05); P.tilt(lean * 0.4); P.spine(lean * 0.6);
  for (let i = 0; i < 2; i++) P.leg(i, 0.12 + lean * 0.4, 0.1, 1.6, 0.9);
}
S('kneelUp', (P, t, p, A) => { kneel(P, 0.05); breathe(P, t, 1, A.seed); P.hang(0); P.hang(1); });
S('kneelReach', (P, t, p, A) => { kneel(P, 0.45, -0.06); P.head(-0.1); breathe(P, t); P.arms([0.14, -0.25, 0.42], { f: [-0.2, -0.5, 1], p: [-0.4, -1, 0], g: 'relaxed' }); });
S('kneelHold', (P, t, p, A) => {
  kneel(P, 0.25, -0.18); for (let i = 0; i < 2; i++) P.leg(i, 0.85, 0.4, 2.1, 0.5);
  P.head(0.25); breathe(P, t, 1.5); P.arms([0.18, -0.22, 0.38], { f: [-0.3, -0.5, 1], p: [-0.5, -1, 0], g: 'cup' });
});
S('kneelDunk', (P, t, p, A) => {
  const k = 0.5 + 0.5 * Math.sin(t * 7) * ss(0.2, 0.6, n1(t * 0.8));
  kneel(P, 0.9 + 0.1 * k, -0.08); P.head(0.2 + 0.2 * k); P.shoulders(0.15);
  for (let i = 0; i < 2; i++) P.reachTo(i, [(i ? -1 : 1) * 0.2, 0.42, 0.5], { f: [0, 0, 1], p: [0, -1, 0], e: [1, 0.3, -0.3], g: 'claw' });
  P.emote('grimace', 0.8).look(0);
});
pose('kneel', { clip: 'kneel', seat: true });
pose('crouch', { clip: 'crouch', seat: true });
pose('fall', { clip: 'fall', loop: false, dur: 0, seat: true, lie: true, hold: true });
