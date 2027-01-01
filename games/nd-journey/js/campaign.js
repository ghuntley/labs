// Gaz's errand: nine legs from the couch, out to the edge of forever and home.
import { generate } from './level.js';
import { THEME_IDS } from './themes.js';
import { T } from './tuning.js';
import { hash } from './util.js';

// Leg one is laid out by hand. Cells are 2 u; hidden stops are [W, V].
function firstLeg(B) {
  const o = [0, 0];
  B.ground([-6, -2, 6, 5], o, {}, { role: 'start' });
  B.start = B.point(-5, 0, o);
  // 1. One hop along W onto a stepping stone that carries on east.
  B.ground([-2, -1, 2, 2], o, { 0: [0, 1] }, { role: 'shaft', axis: 2, r: 0.7 });
  B.ground([-2, -3, 8, 6], [1, 0]);
  // 2. A chasm. The bridge across is one step along V.
  B.ground([4, 0, 2, 2], [1, 0], { 1: [0, 1] }, { role: 'shaft', axis: 3, r: 0.7 });
  B.ground([4, 0, 8, 2], [1, 1], {}, { role: 'bridge', axis: 3 });
  B.ground([10, 0, 2, 2], [1, 0], { 1: [0, 1] }, { role: 'shaft', axis: 3, r: 0.7 });
  B.ground([10, -2, 4, 6], [1, 0]);
  // 3. A wall that is only one slice thick in W.
  B.ground([13, -1, 3, 3], [1, 0], {}, { role: 'hall', r: 0.5 });
  B.ground([15, -3, 10, 6], [1, 0], { 0: [0, 1] }, { role: 'deep', axis: 2 });
  B.wall([19, -3, 1, 6], [1, 0], {}, { axis: 2 });
  B.ground([24, -1, 3, 3], [1, 0], {}, { role: 'hall', r: 0.5 });
  B.ground([26, -3, 6, 6], [1, 0], {}, { role: 'goal' });
  B.goal = B.point(29, 0, [1, 0]);
  // Donuts for the curious.
  B.ground([1, -3, 2, 2], [1, 0], { 0: [1, 2] }, { role: 'shaft', axis: 2, secret: true, r: 0.7 });
  B.ground([0, -6, 4, 5], [2, 0], {}, { role: 'nook' });
  B.donuts.push(B.point(1, -6, [2, 0]));
  B.ground([7, 1, 2, 4], [1, 1], {}, { role: 'nook' });
  B.donuts.push(B.point(8, 4, [1, 1]));
  B.ground([11, -2, 2, 2], [1, 0], { 1: [-1, 0] }, { role: 'shaft', axis: 3, secret: true, r: 0.7 });
  B.ground([10, -6, 4, 6], [1, -1], {}, { role: 'nook' });
  B.donuts.push(B.point(12, -6, [1, -1]));
  for (const [i, j, at] of [[-3, 0, o], [1, 1, [1, 0]], [2, 1, [1, 0]], [3, 1, [1, 0]], [6, 0, [1, 1]], [7, 0, [1, 1]], [8, 0, [1, 1]], [9, 0, [1, 1]],
    [16, 0, [1, 0]], [18, 0, [0, 0]], [19, 0, [0, 0]], [20, 0, [0, 0]], [22, 0, [1, 0]], [23, 0, [1, 0]], [26, 0, [1, 0]]]) B.snacks.push(B.point(i, j, at));
  B.lessons.push(
    { id: 'move', at: B.point(-5, 0, o) },
    { id: 'rip', at: B.point(-3, 0, o), r: 5 },
    { id: 'shift', at: B.point(-1.5, -0.5, o), r: 3 },
    { id: 'axis', at: B.point(3, 0.5, [1, 0]), r: 6 },
    { id: 'back', at: B.point(10.5, 0.5, [1, 1]), r: 3 },
    { id: 'wall', at: B.point(17, 0, [1, 0]), r: 5 },
    { id: 'home', at: B.point(26, 0, [1, 0]), r: 5 },
  );
}

export const LEGS = [
  { n: 4, name: 'Munchies', from: 'couch', to: 'fridge', theme: 'lounge', build: firstLeg, seed: 1, par: 60,
    intro: 'The fridge is right there. Well. Right there-ish.', outro: 'Fridge is empty. Course it is.' },
  { n: 5, name: 'Checking the Mail', from: 'fridge', to: 'letterbox', theme: 'garden', seed: 42, length: 5, pieces: ['room', 'gate', 'room', 'plaza'], deep: 1, hop: 1, walk: 0.5,
    intro: 'Someone’s added a fifth direction overnight. Council won’t like it.', outro: 'Bills. In five dimensions, still bills.', tip: 'three' },
  { n: 6, name: 'Servo Run', from: 'letterbox', to: 'servo', theme: 'servo', seed: 11, length: 6, pieces: ['gate', 'room', 'plaza', 'room'], hazards: 3, hazardKinds: ['sweep'], hazardSpeed: 0.8, hop: 2,
    intro: 'Buzzkills about. They hate fun in every direction.', outro: 'Pie warmer’s been off since the third dimension.', tip: 'buzz' },
  { n: 7, name: 'Late Night Kebab', from: 'servo', to: 'kebab', theme: 'kebab', seed: 4, length: 6, pieces: ['plaza', 'room', 'gate', 'vault'], hazards: 4, hazardKinds: ['sweep', 'loom'], hazardSpeed: 0.9,
    intro: 'Garlic sauce. I can smell it from four axes away.', outro: 'Closed. The sign says “back in 5”, no units.', tip: 'loom' },
  { n: 8, name: 'Spin Cycle', from: 'kebab', to: 'laundry', theme: 'suds', seed: 7, length: 7, pieces: ['vault', 'room', 'plaza', 'gate'], hazards: 5, hazardKinds: ['sweep', 'loom', 'orbit'], mix: true,
    intro: 'This is where the odd socks go. All of them. Everywhere.', outro: 'Found one sock. It exists in a direction I don’t.' },
  { n: 9, name: 'One Small Stagger', from: 'laundry', to: 'moon', theme: 'moon', seed: 29, length: 7, pieces: ['gate', 'plaza', 'room', 'vault'], hazards: 6, mix: true, hop: 3,
    intro: 'Took a wrong turn at the dryer. That’s the Moon.', outro: 'No atmosphere. Heaps of vibe.' },
  { n: 10, name: 'The Mycelium', from: 'moon', to: 'throne', theme: 'shroom', seed: 29, length: 7, pieces: ['plaza', 'vault', 'gate', 'room'], hazards: 7, mix: true, hop: 3, tight: true, hazardSpeed: 1.1,
    intro: 'Ten dimensions. String theorists owe me an apology.', outro: 'The mushroom king says I’ve got his eyes.' },
  { n: 11, name: 'Edge of Forever', from: 'throne', to: 'edge', theme: 'edge', seed: 4, length: 8, pieces: ['vault', 'gate', 'plaza', 'room'], hazards: 8, mix: true, hop: 3, tight: true, hazardSpeed: 1.15,
    intro: 'Eleven dimensions. Even my beard has a beard here.', outro: 'The edge of forever. Hang on, is that my armchair?' },
  { n: 12, name: 'Home Again', from: 'edge', to: 'couch', theme: 'lounge', seed: 6, length: 8, pieces: ['plaza', 'gate', 'vault', 'room'], hazards: 8, mix: true, hop: 3, tight: true, hazardSpeed: 1.15,
    intro: 'Right. Seen infinity. Time for a sit down.', outro: 'Home. The couch was inside me all along. No wait, I’m on it.' },
];

const PLACES = ['couch', 'fridge', 'letterbox', 'servo', 'kebab', 'laundry', 'moon', 'throne', 'edge', 'telly', 'van', 'bath'];
const NAMES = ['Further Out', 'The Long Way Round', 'Sideways Again', 'Parallel Parking', 'Non-Euclidean Errand', 'A Quick Detour', 'Perpendicular Parking', 'The Scenic Route', 'Wrong Turn at W', 'Hypercommute'];

// A fresh course of any size, for endless drift and races.
export function wildSpec(n, seed, o = {}) {
  const h = hash(seed, n, 77), i = h % PLACES.length, j = (i + 1 + (h >>> 8) % (PLACES.length - 1)) % PLACES.length;
  const heat = Math.max(0, n - 4);
  return {
    n, seed, name: NAMES[(h >>> 4) % NAMES.length], from: PLACES[i], to: PLACES[j], theme: THEME_IDS[(h >>> 12) % THEME_IDS.length],
    length: o.length ?? Math.min(7, 4 + (heat >> 1)), pieces: heat < 1 ? ['room', 'gate', 'room', 'plaza'] : ['gate', 'room', 'plaza', 'vault', 'room'], mix: true,
    deep: heat < 1 ? 1 : 2, hop: heat < 2 ? 1 : heat < 5 ? 2 : 3, tight: heat > 4, room: heat > 5 ? [4, 6] : [5, 6],
    hazards: o.hazards ?? Math.min(9, heat === 0 ? 1 : 1 + heat), hazardKinds: heat < 2 ? ['sweep'] : heat < 3 ? ['sweep', 'loom'] : ['sweep', 'loom', 'orbit'],
    hazardSpeed: Math.min(1.3, 0.85 + heat * 0.05), donuts: o.donuts ?? 2, ...o.extra,
  };
}

export const buildLeg = i => generate({ ...LEGS[i], leg: i });
export const buildWild = (n, seed, o) => generate(wildSpec(Math.min(n, T.maxDims), seed, o));

// The little parlour behind the title screen.
export function parlour() {
  return generate({ n: 5, seed: 3, name: 'Parlour', theme: 'lounge', from: 'couch', to: 'fridge', lax: true, parlour: true, build(B) {
    B.ground([-3, -2, 6, 4], [0, 0, 0], {}, { role: 'start', r: 3.2 });
    B.ground([1, -1, 2, 2], [0, 0, 0], { 0: [0, 1] }, { role: 'shaft', axis: 2, r: 0.7 });
    B.ground([1, -3, 6, 5], [1, 0, 0], {}, { r: 2.5 });
    B.ground([5, 0, 2, 2], [1, 0, 0], { 1: [0, 1] }, { role: 'shaft', axis: 3, r: 0.7 });
    B.ground([5, 0, 5, 5], [1, 1, 0], {}, { role: 'goal', r: 2 });
    B.start = B.point(-1, 0, [0, 0, 0]); B.goal = B.point(8, 3, [1, 1, 0]);
    for (const i of [3, 4, 5]) B.snacks.push(B.point(i, -1, [1, 0, 0]));
  } });
}
