// Fixed views of every tunnelling level, part played.
const play = (n, extra = '') => `T => { const m = T.G.m; T.G.pilot = false; for (let i = 0; i < ${n} && !m.over; i++) { m.solve(); m.touch(); m.update(0.3); T.skip(0.1); } ${extra} T.skip(1.5); }`;
export const SHOTS = [
  ['t1-survey', { op: 91, pilot: false }, null, 0, play(2)],
  ['t2-incline', { op: 99, pilot: false }, null, 0, play(7)],
  ['t3-dam', { op: 101, pilot: false }, null, 0, play(14, 'm.water = 1.8;')],
  ['t4-traps', { op: 102, pilot: false }, null, 0, play(6)],
  ['t5-secret', { op: 105, pilot: false }, null, 0, play(8)],
  ['t6-chambers', { op: 108, pilot: false }, null, 0, play(5)],
  ['t7-escape', { op: 113, pilot: false }, null, 0, play(5)],
  ['t8-melt', { op: 141, pilot: false }, null, 0, play(10)],
  ['t9-molten', { op: 141, pilot: false }, null, 0, play(60)],
];
