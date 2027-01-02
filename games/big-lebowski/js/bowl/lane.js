// Fixed geometry of the lanes in the `alley` set. Lane i is centred on x = i * pitch.
// The foul line is z = 0 and balls roll toward -Z.
export const LANE = { pitch: 1.7, width: 1.054, length: 18.288, approach: 4.6, gutter: 0.235, first: -5, last: 6, ballR: 0.1085, pinGap: 0.3048 };
export const laneX = i => i * LANE.pitch;
// Pin spots 1..10 in lane space: [x, distance down the lane].
export const SPOTS = (() => { const out = [], r = LANE.pinGap * Math.sqrt(3) / 2; for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) out.push([(k - row / 2) * LANE.pinGap, LANE.length + row * r]); return out; })();
// Regulation detail used by the simulation and the view. Metres, kilograms, seconds.
export const SPEC = {
  half: LANE.width / 2, boards: 39, board: LANE.width / 39,
  ballKg: 6.8, ballR: 0.109, pinKg: 1.55, pinH: 0.381, pinR: 0.0605, pinCg: 0.147, pinBase: 0.026,
  deck: LANE.length + 0.868,          // tail plank: where the deck ends and the pit begins
  kick: LANE.width / 2 + LANE.gutter, // inner face of the kickbacks
  kickFrom: LANE.length - 0.45, kickH: 0.62,
  channel: 0.09,                      // depth of the flat channels beside the deck
  trough: 0.05,                       // depth of the round gutters along the lane
  pit: 0.32, pitEnd: LANE.length + 1.75,
  arrows: 4.6, dots: 2.1, oil: 13.6,
  pocket: 0.064,                      // ball centre offset at the head pin for the 1-3 pocket
};
// Radius of a pin at heights above its base: [height, radius].
export const PROFILE = [[0, 2.03], [0.75, 2.83], [1.5, 3.42], [2.25, 3.91], [3.375, 4.51], [4.5, 4.766], [5.875, 4.563], [7.25, 3.703], [8.0, 3.0], [8.625, 2.472],
  [9.375, 1.965], [10, 1.797], [10.875, 1.87], [11.75, 2.094], [12.625, 2.406], [13.5, 2.547], [14.1, 2.36], [14.6, 1.75], [14.9, 0.95], [15, 0]].map(([h, d]) => [h * 0.0254, d * 0.0127]);
export const ALLPINS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const maskOf = pins => pins.reduce((m, p) => m | (1 << (p - 1)), 0);
export const pinsOf = m => ALLPINS.filter(p => m & (1 << (p - 1)));
// Left-right mirror of a rack.
const MIRROR = [0, 1, 3, 2, 6, 5, 4, 10, 9, 8, 7];
export const mirrorPins = pins => pins.map(p => MIRROR[p]).sort((a, b) => a - b);
// Board number (1 at the right edge, 20 in the middle) to lane x and back.
export const boardX = b => SPEC.half - (b - 0.5) * SPEC.board;
export const xBoard = x => (SPEC.half - x) / SPEC.board + 0.5;
