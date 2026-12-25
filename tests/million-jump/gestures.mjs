// A real-time line in tenths of a second after Go. No pose feedback:
// one flick per jump, then let go and roll through the banks.
const pops = [11, 24, 37, 50, 64, 75, 85, 96];
const carves = [
  [12, 15, 1], // right to 01
  [25, 30, -1],
  [38, 43, 1],
  [51, 57, -1],
  [65, 68, 1], // line up the purple boxes
];
export function gestures(t) {
  const turn = carves.find(([start, end]) => start <= t && t < end);
  return { hold: !pops.includes(t) && t < pops.at(-1), steer: turn?.[2] ?? 0 };
}
