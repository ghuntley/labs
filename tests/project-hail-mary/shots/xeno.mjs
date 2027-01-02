// Rocky's quarters aboard the ship, for tests/project-hail-mary/shots.mjs (LIST=...).
export const SHOTS = [
  ['lab', 'lab+rocky', 'grace@table rocky@tube', { say: 'grace' }],
  ['lab-near', 'lab+rocky', 'rocky@tube', { cam: { x: 1.6, y: 1.5, z: -0.8, size: 1.3, yaw: -0.2, pitch: 0.1 } }],
  ['lab-wide', 'lab+rocky', 'grace@table rocky@tube', { wide: true }],
  ['lab-dim', 'lab+rocky+dim', 'grace=hurt@table rocky@tube'],
  ['pit', 'cockpit+rocky+adrian', 'grace@seat rocky@bulb', { say: 'grace' }],
  ['pit-near', 'cockpit+rocky+adrian', 'rocky@bulb', { cam: { x: 1.25, y: 1.1, z: -0.55, size: 1.0, yaw: -0.3, pitch: 0.1 } }],
  ['pit-red', 'cockpit+rocky+adrian+red', 'grace@seat rocky@bulb'],
  ['dorm', 'dorm+rocky', 'grace=hurt@left rocky@right', { say: 'grace' }],
  ['dorm-near', 'dorm+rocky', 'rocky=burnt@inlock', { poses: { rocky: 'down' }, cam: { x: 0.9, y: 1.0, z: -0.8, size: 1.3, yaw: -0.3, pitch: 0.15 } }],
  ['ball', 'lab+zero', 'grace@float rocky=ball@ball', { poses: { grace: 'float' } }],
];
