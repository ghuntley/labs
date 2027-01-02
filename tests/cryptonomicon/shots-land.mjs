// Fixed comparison shots of the outdoors: streets, jungle, ships, vehicles, ruins and driving courses.
//   LIST=tests/cryptonomicon/shots-land.mjs node tests/cryptonomicon/shots.mjs
// A camera given as heights above the ground at each end.
const cam = (from, at, fov = 55) => `(T) => ({ from: [${from[0]}, T.W.h(${from[0]}, ${from[2]}) + ${from[1]}, ${from[2]}], at: [${at[0]}, T.W.h(${at[0]}, ${at[2]}) + ${at[1]}, ${at[2]}], fov: ${fov}, hide: true })`;
const at = (from, to, fov) => [null, 0, cam(from, to, fov)];

export const SHOTS = [
  ['01-shanghai', { ch: 0, step: 0 }, ...at([2.5, 2.6, 20], [-1, 4.5, -10])],
  ['02-shopfront', { ch: 0, step: 0 }, ...at([4, 1.8, 4], [11, 3.2, -6], 60)],
  ['03-manila', { ch: 3, step: 10 }, ...at([-3, 2.4, 18], [3, 4, -12])],
  ['04-night', { ch: 92, step: 3 }, ...at([-2, 2.4, 20], [2, 5, -12])],
  ['05-jungle', { ch: 79, step: 0 }, ...at([1.5, 2.0, 6], [-2, 3.2, -14], 60)],
  ['06-camp', { ch: 71, step: 0 }, ...at([1, 2.4, 15], [-1, 3, -10], 60)],
  ['07-dig', { dig: true, seed: 11, skip: 4 }, ...at([6, 2.6, 24], [-2, 5, -40], 60)],
  ['08-estate', { ch: 14, step: 2 }, ...at([-6, 2.2, 14], [2, 5, -20], 60)],
  ['09-truck', { ch: 24, step: 0 }, ...at([3.2, 1.6, -2.2], [7, 1.2, 4], 50)],
  ['10-deck', { ch: 1, step: 16 }, ...at([1.5, 2.6, 13], [-0.5, 2.5, -30], 60)],
  ['11-boat', { ch: 10, step: 6 }, ...at([1.2, 2.4, 8.5], [-0.5, 1.4, -6], 65)],
  ['12-docks', { ch: 22, step: 0 }, ...at([4, 2.6, 12], [-10, 6, -40], 60)],
  ['13-ruins', { ch: 83, step: 3 }, ...at([1, 2.4, 17], [-3, 4, -15], 60)],
  ['14-beach', { ch: 9, step: 0 }, ...at([-2, 2.2, 12], [6, 1.5, -20], 60)],
  ['15-drive', { op: 0, skip: 5 }],
  ['16-jeep', { op: 83, skip: 5 }],
];
