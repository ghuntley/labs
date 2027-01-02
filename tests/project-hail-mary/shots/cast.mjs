// Close views of the cast for tests/project-hail-mary/shots.mjs (LIST=...).
const body = (name, look, turn = 0.5, set = 'lab', spot = 'table') => [name, set, `a=${look}@${spot}`, { setup: `X => { const k = X.view.get('a'); k.turnTo(X.view.yaw + ${turn}, true); k.snap(); const h = k.head(); X.st.look({ x: h.x, y: h.y - 0.62, z: h.z, size: 1.0, yaw: X.view.yaw, pitch: 0.05 }, true); }` }];
const bust = (name, look, turn = 0.5, set = 'lab', spot = 'table') => [name, set, `a=${look}@${spot}`, { setup: `X => { const k = X.view.get('a'); k.turnTo(X.view.yaw + ${turn}, true); k.snap(); const h = k.head(); X.st.look({ x: h.x, y: h.y - 0.2, z: h.z, size: 0.42, yaw: X.view.yaw, pitch: 0.05 }, true); }` }];
export const SHOTS = [
  bust('grace-bust', 'grace', -0.6), bust('grace-bust2', 'grace', 0.7), body('grace-body', 'grace', -0.4), body('yellow', 'yellow', -0.9),
  bust('hurt', 'hurt', -0.5), bust('stratt-bust', 'stratt', 0.4), body('stratt-body', 'stratt', 0.3), bust('ilyukhina', 'ilyukhina', -0.5), bust('yao', 'yao', -0.5),
  body('toga', 'toga', 0.4, 'dorm+bodies', 'floor'), bust('toga-bust', 'toga', 0.4, 'dorm+bodies', 'floor'), body('eva', 'eva', 0.5), bust('teacher', 'teacher', 0.4), bust('old', 'old', 0.4),
];
SHOTS.push(['toga-back', 'dorm+bodies', 'a=toga@floor', { setup: `X => { const k = X.view.get('a'); k.turnTo(X.view.yaw + 2.6, true); k.snap(); const h = k.head(); X.st.look({ x: h.x, y: h.y - 0.62, z: h.z, size: 1.0, yaw: X.view.yaw, pitch: 0.05 }, true); }` }],
  ['toga-sit', 'cockpit', 'grace=toga@seat', { poses: { grace: 'sit' } }], ['toga-lie', 'dorm+bodies+wake', 'grace=toga@bed', { poses: { grace: 'lie' } }]);
