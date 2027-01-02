// Fixed geometry of the lanes in the `alley` set. Lane i is centred on x = i * pitch.
// The foul line is z = 0 and balls roll toward -Z.
export const LANE = { pitch: 1.7, width: 1.054, length: 18.288, approach: 4.6, gutter: 0.235, first: -5, last: 6, ballR: 0.1085, pinGap: 0.3048 };
export const laneX = i => i * LANE.pitch;
// Pin spots 1..10 in lane space: [x, distance down the lane].
export const SPOTS = (() => { const out = [], r = LANE.pinGap * Math.sqrt(3) / 2; for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) out.push([(k - row / 2) * LANE.pinGap, LANE.length + row * r]); return out; })();
