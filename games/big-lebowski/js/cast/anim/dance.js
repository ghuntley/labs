// Dancing, flying and hanging in the air.
import { pose, clip, wave, ss, lerp, n1 } from './lib.js';
import { keys } from './poser.js';

for (const n of ['dance', 'dance2', 'dance3', 'jig']) clip(n, n, { fn: P => P.emote('smile', 0.6).look(0.3) });
for (const n of ['cheer', 'cheer2']) clip(n, n, { fn: P => P.emote('laugh', 0.7).look(0.3) });

const D = (name, fn, o = {}) => pose(name, { fn, clip: null, full: true, ...o });
const F = (name, fn) => pose(name, { fn, clip: null, full: true, air: true, mask: 'arms' });
const side = i => (i ? -1 : 1);
const TAU = Math.PI * 2;

D('strut', (P, t, p, A) => {
  // hip swivels and a pointing finger, then a turn
  const b = t * 2, ph = b * Math.PI, s = Math.sin(ph), bob = Math.abs(Math.cos(ph));
  const cyc = (t % 8) / 8, turn = ss(0.75, 0.9, cyc) * TAU, which = Math.floor(b / 4) % 2;
  P.clear();
  P.hip(s * 0.07, P.hip0 - 0.07 - 0.03 * bob, 0);
  P.tilt(0, s * 0.35, -s * 0.12); P.spine(-0.08, -s * 0.5, s * 0.18); P.head(-0.15, s * 0.15, -s * 0.1);
  P.shoulders(0.05);
  for (let i = 0; i < 2; i++) { const up = Math.max(0, s * side(i)); P.foot(i, side(i) * 0.2 * P.k, P.ankle + up * 0.04, up * 0.08, { yaw: 0.35, pitch: up * 0.4, knee: [0.3 - up * 0.6, 0, 1] }); }
  const hi = which, lo = 1 - which, pump = 0.5 + 0.5 * Math.sin(ph * 2);
  P.arm(hi, [lerp(0.0, 0.45, pump), lerp(-0.3, 0.4, pump), lerp(0.35, 0.15, pump)], { f: [lerp(-0.6, 0.6, pump), lerp(-0.8, 0.8, pump), 0.3], p: [0, -0.5, 1], e: [1, -0.5, 0], g: 'point' });
  P.reachTo(lo, P.on('hips', side(lo) * (P.m.belly.w + 0.03), 0.1, 0.02), { f: [-0.3, -0.7, 0.6], p: [-1, 0, 0], e: [1, 0.1, -0.4], g: 'relaxed' });
  P.turn('hips', 0, turn);
  P.emote('smirk', 0.9).emote('squint', 0.3).look(0.3);
});

// Earnest modern dance: slow, searching shapes.
const SHAPES = [
  // hip y, lean, twist, roll, left hand, right hand, head
  [-0.25, 0.9, 0, 0, [0.1, -0.2, 0.3], [0.1, -0.2, 0.3], 0.5],
  [-0.05, -0.2, 0.3, 0.1, [0.5, 0.4, 0.1], [0.6, -0.1, 0.2], -0.4],
  [-0.15, 0.2, -0.5, -0.3, [0.6, 0.0, 0.0], [0.2, 0.55, 0.1], -0.1],
  [-0.4, 0.3, 0, 0, [0.55, 0.1, 0.3], [0.55, 0.1, 0.3], -0.3],
  [0.0, -0.1, 0.4, 0, [0.1, 0.6, 0.05], [0.1, 0.6, 0.05], -0.5],
  [-0.2, 0.5, 0.2, 0.35, [0.3, -0.4, 0.4], [0.6, 0.2, -0.1], 0.3],
];
const flatS = SHAPES.map(s => s.flat());
const MK = [...flatS, flatS[0], flatS[1]].map((s, i) => [i * 2.2, s]);
D('modern', (P, t, p, A) => {
  const span = SHAPES.length * 2.2, u = ((t + A.seed) % span + span) % span;
  const v = keys(MK, u), fl = wave(t, 0.7) * 0.04;
  P.clear();
  const x = wave(t, 0.11) * 0.2;
  P.hip(x, P.hip0 + v[0] * P.k, 0); P.tilt(v[1] * 0.3, v[2] * 0.4, v[3] * 0.3);
  P.spine(v[1] * 0.7, v[2] * 0.6, v[3] * 0.7); P.head(v[10], v[2] * 0.5, v[3] * 0.5);
  P.foot(0, 0.3 * P.k, P.ankle, 0.1, { yaw: 0.6, knee: [0.8, 0, 1] });
  P.foot(1, -0.3 * P.k, P.ankle + Math.max(0, x) * 0.3, -0.1, { yaw: 0.6, pitch: Math.max(0, x) * 2, knee: [0.8, 0, 1] });
  for (let i = 0; i < 2; i++) { const h = v.slice(4 + i * 3, 7 + i * 3); P.arm(i, [h[0], h[1] + fl * side(i), h[2]], { f: [h[0], h[1] + 0.2, h[2]], p: [0, -0.5, 1], e: [0.5, -1, -0.5], g: 'splay' }); }
  P.emote('awe', 0.5).emote('browSad', 0.5).look(0);
});

function kicks(P, t, hz, high) {
  const b = t * hz, i = Math.floor(b) % 2, u = b % 1, k = Math.sin(u * Math.PI) ** 1.5;
  P.clear();
  P.hip(side(1 - i) * 0.04 * k, P.hip0 - 0.03 - 0.03 * (1 - k), -0.03 * k);
  P.tilt(-0.08 * k * high); P.spine(-0.05); P.head(-0.1, 0, side(i) * 0.08 * k);
  for (let j = 0; j < 2; j++) {
    const a = j === i ? k * high : 0, h = P.at(j ? 'thighR' : 'thighL'), L = P.legLen * (0.98 - 0.15 * (1 - k) * (j === i ? 1 : 0));
    if (j === i && a > 0.01) P.foot(j, h[0] + side(j) * 0.03, Math.max(P.ankle, h[1] - Math.cos(a) * L), h[2] + Math.sin(a) * L, { pitch: 0.9 - a, toe: 0, yaw: 0.1 });
    else P.foot(j, side(j) * 0.1 * P.k, P.ankle, 0, { yaw: 0.3 });
  }
  return [k, i, b];
}
D('kickline', (P, t) => {
  kicks(P, t, 1.8, 1.5);
  P.arms([0.5, -0.02, -0.02], { f: [1, -0.2, 0], p: [0, -1, 0], e: [0, 0, -1], g: 'relaxed' });
  P.emote('grin', 0.9).look(0);
}, { sync: true });
D('chorus', (P, t) => {
  const cyc = t % 8;
  if (cyc < 4) {
    const [k, i] = kicks(P, t, 2, 0.8);
    for (let j = 0; j < 2; j++) { const up = j === i ? 1 - k : k; P.arm(j, [0.35 + 0.1 * up, -0.25 + 0.6 * up, 0.2], { f: [0.5, up * 2 - 1, 0.3], p: [0, 0, 1], e: [1, -0.6, 0], g: 'splay' }); }
  } else {
    const ph = t * TAU, s = Math.sin(ph);
    P.clear(); P.hip(s * 0.12, P.hip0 - 0.06 - 0.03 * Math.abs(Math.cos(ph)), 0); P.tilt(0, s * 0.2, -s * 0.08); P.spine(-0.05, -s * 0.2, s * 0.12); P.head(-0.1, s * 0.3);
    P.stand(0.18, 0, { yaw: 0.4 });
    for (let j = 0; j < 2; j++) { const a = ph + j * Math.PI; P.arm(j, [0.3 + Math.cos(a) * 0.15, 0.2 + Math.sin(a) * 0.2, 0.25], { f: [0.4, 1, 0.2], p: [0, 0, 1], e: [1, -0.6, 0], g: 'splay' }); }
  }
  P.emote('grin', 0.9).look(0);
}, { sync: true });
D('waltz', (P, t, p, A) => {
  const b = t * 2.4, bar = b / 3, ph = bar * Math.PI, rise = Math.sin((b % 3) / 3 * Math.PI);
  const lead = A.sex === 'm';
  P.clear();
  const turn = bar * (Math.PI / 2);
  P.hip(0, P.hip0 - 0.06 + 0.04 * rise, 0); P.tilt(-0.03); P.spine(-0.06, 0, 0.05 * Math.sin(ph)); P.head(-0.1, 0.5);
  const st = Math.sin(ph);
  for (let i = 0; i < 2; i++) { const z = st * side(i) * 0.18, l = Math.max(0, Math.cos(ph) * side(i)) * 0.04; P.foot(i, side(i) * (0.1 + 0.05 * Math.cos(ph)), P.ankle + l, z, { yaw: 0.2 }); }
  P.arm(0, [0.5, 0.08, 0.22], { f: [1, 0.3, 0.3], p: lead ? [0, 0.3, 1] : [0, -0.3, 1], e: [0.3, -1, 0], g: 'cup' });
  if (lead) P.arm(1, [0.12, -0.12, 0.48], { f: [-0.8, 0.3, 0.5], p: [0, 0, -1], e: [1, -0.3, 0], g: 'flat' });
  else P.arm(1, [0.18, 0.05, 0.38], { f: [-0.3, -0.2, 1], p: [0, -1, 0], e: [1, -0.5, 0], g: 'relaxed' });
  P.turn('hips', 0, turn);
  P.emote('smile', 0.7).look(0);
}, { sync: true });

// ------------------------------------------------------------ in the air
// Prone bodies lie with the hips a little above their position, head toward +Z.
function prone(P, t, y = 0.4, pitch = Math.PI / 2) {
  P.clear(); P.hip(0, y + wave(t, 0.4) * 0.03, 0); P.tilt(pitch, 0, 0); P.rot('hips', 0, wave(t, 0.25) * 0.08);
}
F('fly', (P, t) => {
  prone(P, t, 0.5, 1.45); P.spine(-0.2); P.head(-1.0);
  for (let i = 0; i < 2; i++) { P.swing(i, 2.9, 0.12, 0.05); P.fingers(i, 'fist'); P.leg(i, -0.05 + wave(t, 0.8, i * 0.5) * 0.06, 0.05, 0.1 + 0.08 * wave(t, 0.8, i * 0.5), 1.0); }
  P.emote('smile', 0.5).look(0);
});
F('glide', (P, t) => {
  prone(P, t, 0.3); P.spine(-0.12); P.head(-0.85);
  for (let i = 0; i < 2; i++) { P.swing(i, -0.1, 0.3 + P.broad * 2 + wave(t, 0.5) * 0.04, 0.1); P.leg(i, 0, 0.08, 0.08 + 0.05 * wave(t, 0.6, i * 0.3), 1.0); }
  P.look(0);
});
F('swim', (P, t) => {
  const u = (t * 0.45) % 1;
  const out = keys([[0, 0.08], [0.35, 0.6], [0.55, 0.2], [0.7, 0.1], [1, 0.08]], u);
  const fwd = keys([[0, 0.55], [0.35, 0.2], [0.55, -0.05], [0.7, 0.1], [1, 0.55]], u);
  const kick = keys([[0, 0.1], [0.4, 0.1], [0.65, 1], [0.85, 0.3], [1, 0.1]], u);
  prone(P, t, 0.4 + 0.04 * kick, 1.45 - 0.1 * kick); P.spine(-0.15); P.head(-0.9);
  P.arms([out, fwd, 0.15 + 0.1 * (1 - Math.abs(u - 0.5) * 2)], { f: [out * 1.5 - 0.3, 1, 0], p: [0.5, 0, 1], e: [1, 0, -0.3], g: 'flat' });
  for (let i = 0; i < 2; i++) P.leg(i, 0.5 * kick, 0.08 + 0.45 * kick, 1.5 * kick, 0.9);
  P.emote('smile', 0.4).look(0);
});
F('sling', (P, t, p, A) => {
  prone(P, t, 0.3, 1.6); P.spine(-0.1); P.head(-0.7);
  const a = t * 5;
  P.arm(1, [0.2 + Math.cos(a) * 0.12, 0.25 + Math.sin(a * 0.7) * 0.1, 0.5], { f: [0, 0.2, 1], p: [-1, 0, 0], e: [1, 0, -0.3], g: 'grip' });
  P.arm(0, [0.35, 0.15, 0.4], { f: [0.2, 0.5, 1], p: [0, 0, 1], e: [1, 0, -0.3], g: 'open' });
  for (let i = 0; i < 2; i++) P.leg(i, -0.05, 0.12, 0.25 + 0.1 * wave(t, 0.5, i * 0.5), 0.8);
  P.emote('focus', 0.6).look(0);
});
F('dangle', (P, t, p, A) => {
  const s = wave(t, 0.6);
  P.clear(); P.hip(s * 0.03, P.hip0 + 0.3, 0); P.tilt(0.05, 0, s * 0.06); P.spine(0.1); P.shoulders(0.3, 0.1); P.head(0.1, n1(t) * 0.3);
  for (let i = 0; i < 2; i++) { const k = wave(t, 1.3, i * 0.5); P.leg(i, 0.25 + 0.3 * k, 0.06, 0.5 + 0.3 * k, 0.7); P.arm(i, [0.12, 0.0, 0.25], { f: [-0.5, 0.5, 0.5], p: [0, 0, 1], e: [1, -0.6, 0], g: 'grip' }); }
  P.emote('fear', 0.8);
});
F('tumble', (P, t) => {
  P.clear(); P.hip(0, P.hip0, 0); P.tilt(t * 3.2, t * 0.7, Math.sin(t) * 0.5); P.spine(0.4); P.head(0.2);
  for (let i = 0; i < 2; i++) { const k = wave(t, 1.1, i * 0.4); P.leg(i, 0.9 + 0.4 * k, 0.3, 1.2 + 0.4 * k, 0.5); P.swing(i, 1.2 + 0.8 * k, 0.9, 0.6); P.fingers(i, 'splay'); }
  P.emote('gasp', 0.9).look(0);
});
