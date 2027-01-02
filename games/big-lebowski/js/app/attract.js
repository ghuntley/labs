// The living backdrop behind the title screen: an unhurried evening at the lanes.
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const ease = u => u * u * (3 - 2 * u);

// Slow moves, each held for `sec`. Subjects sit right of centre, clear of the menu.
const SHOTS = [
  { sec: 14, pos: [[-2.4, 1.9, 9.8], [-1.6, 1.8, 8.6]], at: [[-2.2, 0.7, -4], [-1.4, 0.7, -4]], fov: 46, dof: 0.25 },
  { sec: 11, pos: [[-2.6, 0.32, -3], [-1.2, 0.4, -4.5]], at: [[-2.4, 0.35, -18], [-1.6, 0.35, -18]], fov: 36, dof: 0.35 },
  { sec: 12, pos: [[1.9, 1.35, 4.4], [1.3, 1.3, 4.8]], at: [[1.75, 1.0, 7.3], [1.6, 1.0, 7.3]], fov: 40, dof: 0.5 },
  { sec: 11, pos: [[2.6, 0.45, -14.6], [2.0, 0.5, -15.3]], at: [[0.9, 0.22, -18.6], [0.8, 0.22, -18.6]], fov: 30, dof: 0.4 },
  { sec: 13, pos: [[8.5, 2.6, 11.5], [6.5, 2.3, 10.8]], at: [[-3, 0.8, -6], [-2, 0.8, -6]], fov: 50, dof: 0.15 },
];
const TOTAL = SHOTS.reduce((s, x) => s + x.sec, 0);

function camera(dt, g) {
  let t = g.time % TOTAL, i = 0;
  while (t >= SHOTS[i].sec) t -= SHOTS[i++].sec;
  const S = SHOTS[i], u = ease(t / S.sec);
  g.fadeV = Math.max(0, 1 - Math.min(t, S.sec - t) / 0.7) * (g.time < 1 ? 0 : 0.85);
  return { pos: mix(S.pos[0], S.pos[1], u), at: mix(S.at[0], S.at[1], u), fov: S.fov, dof: S.dof };
}

function* bowler(g, who, lane, delay, o = {}) {
  yield delay;
  for (;;) {
    yield g.bowl({ who, lane, cpu: 0.8, bg: true, rolls: 1, vol: 0, ...o });
    yield 2 + g.rand() * 4;
  }
}

function* regulars(g) {
  const dude = g.a('dude'), walter = g.a('walter');
  for (;;) {
    yield 5 + g.rand() * 4; dude.act('drink', 1.6);
    yield 4 + g.rand() * 3; walter.act(g.rand() < 0.5 ? 'point' : 'shrug', 1.3);
    yield 3; dude.act('nod', 1);
  }
}

export const attract = {
  lines: '',
  scenes: [{
    id: 'attract', set: 'alley', look: 'night', inside: 'lounge', me: null,
    cast: {
      dude: ['score', 'sit', { hold: 'drink', mood: 'mellow' }], walter: ['seat2', 'sitTalk'],
      donny: ['lane1', 'idle'], b1: ['ap4', 'idle', { model: 'bowler2', extra: true }], b2: ['ap8', 'idle', { model: 'bowler3', extra: true }],
    },
    cam: camera,
    *run(g) {
      g.spawn(bowler(g, 'donny', 1, 0.5), true);
      g.spawn(bowler(g, 'b1', -1, 4), true);
      g.spawn(bowler(g, 'b2', 3, 7.5), true);
      g.spawn(regulars(g), true);
      for (;;) yield 100;
    },
  }],
};
