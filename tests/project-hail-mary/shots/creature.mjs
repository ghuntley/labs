// Rocky in his looks and poses, for tests/project-hail-mary/shots.mjs (LIST=...).
const pose = (g, t = 0.8, extra = '') => `async X => { const r = X.view.get('rocky').r; ${g ? `r.gesture('${g}', 3);` : ''} ${extra} await X.skip(${t}); }`;
const one = (name, look, o = {}) => [name, o.set || 'lab', `rocky=${look}@${o.spot || 'floor'}`, { close: 'rocky', size: 0.62, ...o }];
export const SHOTS = [
  one('front', 'rocky'), one('top', 'rocky', { cam: { pitch: 0.7 } }), one('low', 'rocky', { cam: { pitch: -0.02 }, size: 0.5 }),
  one('near', 'rocky', { size: 0.3, cam: { pitch: 0.45 } }),
  one('wave', 'rocky', { setup: pose('wave') }), one('fist', 'rocky', { setup: pose('fist') }), one('jazz', 'rocky', { setup: pose('jazz', 0.7) }),
  one('talk', 'rocky', { setup: pose('', 1.2, "r.emote('joy'); r.say('amaze amaze amaze', 5);") }), one('sad', 'rocky', { setup: pose('', 1.2, "r.emote('sad'); r.say('bad bad bad', 5);") }),
  one('sleep', 'rocky', { poses: { rocky: 'sleep' } }), one('float', 'rocky', { set: 'tunnel', spot: 'far' }),
  one('ball', 'ball', { spot: 'ball', size: 0.9 }), one('burnt', 'burnt', { set: 'dorm+rocky', spot: 'right', poses: { rocky: 'down' } }),
  one('scarred', 'scarred'), one('party', 'party'),
  one('walk', 'rocky', { setup: "async X => { const a = X.view.get('rocky'); a.go(a.pos.x + 1.5, a.pos.y, a.pos.z); await X.skip(0.5); const h = a.head(); X.each = () => { const q = a.head(); X.st.look({ x: q.x, y: q.y, z: q.z }, true); }; }" }),
];
