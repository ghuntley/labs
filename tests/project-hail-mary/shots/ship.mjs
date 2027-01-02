// The decks of the Hail Mary, for tests/project-hail-mary/shots.mjs (LIST=...).
export const SHOTS = [
  ['dorm-wide', 'dorm+bodies', 'grace=toga@floor', { wide: true }],
  ['dorm-wall', 'dorm+bodies', '', { cam: { x: -1.2, y: 1.5, z: -2.2, size: 1.1, yaw: 0.5, pitch: 0.05 } }],
  ['dorm-up', 'dorm+bodies', '', { cam: { x: 0, y: 2.6, z: -1.8, size: 1.2, yaw: 0, pitch: -0.3 } }],
  ['lab-wide', 'lab', 'grace@table', { wide: true }],
  ['lab-wall', 'lab', '', { cam: { x: 1.4, y: 1.4, z: -2.4, size: 1.0, yaw: -0.5, pitch: 0.05 } }],
  ['lab-rocky', 'lab+rocky', 'grace@table rocky@tube', { say: 'grace' }],
  ['lab-tanks', 'lab+rocky+tanks', 'grace=hurt@table rocky@tube', { wide: true }],
  ['lab-wreck', 'lab+rocky+wreck', 'grace=hurt@table', { wide: true }],
  ['pit-wide', 'cockpit', 'grace@seat', { wide: true }],
  ['pit-rocky', 'cockpit+rocky+adrian', 'grace@seat rocky@bulb', { say: 'grace' }],
  ['pit-red', 'cockpit+rocky+red+wreck', 'grace=hurt@floor rocky=burnt@near', { poses: { rocky: 'down' } }],
  ['dorm-rocky', 'dorm+rocky', 'grace=hurt@left rocky@right', { say: 'grace' }],
  ['airlock', 'airlock', 'grace=eva@door', { wide: true }],
  ['deck', 'lab', '', { cam: { x: 0, y: 0.2, z: 0.5, size: 1.2, yaw: 0.3, pitch: 0.5 } }],
];
