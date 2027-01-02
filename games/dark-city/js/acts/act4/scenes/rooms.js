import { glimpse, inspect } from '../../../story/kit.js';
import { restage, cmds, walk, move, place, face, pose, act, hold, show, cam, set, sfx, fx, music, clue, shake, fadeOut, look, shot, close, mid, ots, orbit, upper, mood, drive, quiet } from '../stage.js';

const pages = (v, d = 2) => [0, 1, 2, 3, 4].map(i => set('pg' + i, v, d + i * 0.3, { bg: true }));
const phone = (who, on = true) => upper(who, on ? 'holdPhone' : null);

// Across the table. The camera keeps to the east side of the line between them.
const J = (o = {}) => close('me', { abs: 0.45, dist: 1.15, up: 0.05, ...o });
const B = (o = {}) => close('bumstead', { abs: Math.PI - 0.45, dist: 1.15, up: 0.05, ...o });
const Jo = (o = {}) => ots('me', 'bumstead', { side: 1, off: 0.45, ...o });
const Bo = (o = {}) => ots('bumstead', 'me', { side: -1, off: 0.45, ...o });
const wide = (o = {}) => shot([2.4, 1.45, 0.3], [0, 1.15, 0], { to: [2.1, 1.4, 0.25], dur: 8, fov: 50, ...o });
const ask = c => ({ ask: [cam(c)] });
const rounds = (b, cams) => ({ ...b, keepCam: true, cam: cams[0], rounds: b.rounds.map((r, i) => ({ ...r, ...ask(cams[i % cams.length]) })) });

// Through the glass.
const thru = (who, o = {}) => { const s = who === 'me' ? 1 : -1, x = o.x ?? 0.4, d = o.d ?? 1.25, y = who === 'me' ? 1.2 : 1.1; return shot([x, y + 0.12, s * d], [0, y - 0.04, -s * 0.72], { to: [x * 0.92, y + 0.12, s * (d - 0.12)], dur: 8, fov: (o.fov ?? 30) * 0.8, ap: 0.6 }); };

export default {
  'interrogation/grill': s => restage(s, {
    set: { init: [...s.init, look('me', 'bumstead'), hold('bumstead', 'photo')] },
    beats: {
      0: cmds(cam(shot([2.3, 1.9, 2.3], [-0.2, 1.0, -0.5], { to: [2.0, 1.6, 1.9], dur: 5, fov: 52 })), 2, act('bumstead', 'give'), 'photo:1', hold('bumstead'), inspect('may', 'photo:2')),
      1: cmds(cam(shot([1.3, 1.2, 1.3], [0.1, 1.0, -0.2], { fov: 45, roll: 0.06 })), act('bumstead', 'smash'), 0.3, show(['book', 'pg0', 'pg1', 'pg2', 'pg3', 'pg4']), sfx('thud', 'book'), sfx('paper'), shake(0.2), fx('dust', 'book', 0.4),
        'pages:1', cam('top'), 'pages:2', 'pages:3', inspect('a4guide1', 'pages:4'), clue('Drawings from nowhere', 'The guidebook that was blank in your hands is now full of a child\'s pictures.'), 'pages:5-6', shake(0.3)),
      2: cmds(walk('bumstead', 'pace1'), cam(shot([-1.6, 1.5, -1.9], [1.2, 1.3, 0.8], { to: [-1.4, 1.5, -1.7], dur: 6, fov: 48 })), 'puzzle:1-2'),
      3: { cam: J({ dist: 1.4 }) },
      4: cmds(place('bumstead', 'bSeat', { pose: 'sit' })),
      5: b => rounds(b, [wide(), Bo(), Jo()]),
      6: b => rounds(b, [B({ dist: 1.5 }), J({ dist: 1.3 })]),
      7: cmds('day:7-9', pose('bumstead'), place('bumstead', 'lean'), sfx('thud'), shake(0.3), 'day:10', look('me', null),
        cam(shot([1.8, 1.6, 2.0], [-1.2, 1.3, 0.3], { fov: 50 })), move('bumstead', 'pace2', { speed: 1.6 }), face('bumstead', [-2.8, 0, 0.5]), 'float:1', 'float:2'),
      8: b => ({ ...b, cam: shot([2.0, 1.3, 1.5], [0.1, 1.3, -0.2], { to: [1.7, 1.4, 1.2], dur: 8, fov: 48 }), pre: [pages(1, 5), sfx('page'), sfx('tuneHover')] }),
      9: cmds(pages(1, 0.5), face('bumstead', 'book'), act('bumstead', 'gasp'), mood('bumstead', 'awe'), cam(orbit([0.1, 1.45, 0], 2.1, 0.1, 0.9, 1.9, { dur: 5, fov: 50 })), 4, cam(close('bumstead', { from: 'me', ang: -0.5, dist: 1.2, push: 0.15, dur: 3 })), 2.5),
    },
    say: {
      photo: { 1: mid('bumstead', { from: 'me', ang: -0.5, up: -0.3 }) },
      pages: { 1: Bo({ up: -0.2 }), 2: '-', 3: mid('bumstead', { from: 'me', ang: -0.4, up: -0.35, push: 0.15 }), 5: close('bumstead', { from: 'me', ang: -0.35, up: -0.3, roll: 0.1, push: 0.25, dur: 2 }), 6: J({ roll: -0.1, up: 0.2, push: 0.2, dur: 2 }) },
      puzzle: { 1: '-', 2: mid('bumstead', { from: 'me', ang: 0.4, push: 0.15 }), 3: J({ abs: 0.7 }) },
      appeal: { 1: J({ abs: 0.7 }), 2: close('bumstead', { from: 'me', ang: 0.4 }) },
      beach: { 1: Jo(), 2: B(), 3: J(), 4: B({ abs: Math.PI - 0.6 }), 5: J({ dist: 1.0, push: 0.15 }), 6: B({ push: 0.15 }), 7: J({ dist: 0.95 }), 8: [B({ roll: 0.06 }), act('bumstead', 'shake')], 9: wide({ pos: [2.2, 1.2, -0.8], to: [2.0, 1.2, -0.6] }) },
      day: { 1: J({ push: 0.15 }), 2: B(), 3: J({ dist: 1.0 }), 4: Jo({ push: 0.3, dur: 6 }), 5: B({ dist: 1.0, push: 0.2, dur: 3 }), 6: orbit([0, 1.25, -0.9], [1.5, 1.1], 0.05, 0.9, 0.3, { dur: 9, fov: 38, ap: 0.6 }),
        7: B({ roll: -0.06 }), 8: J({ roll: 0.08, dist: 1.0 }), 9: J({ dist: 0.95, push: 0.15 }), 10: close('bumstead', { from: 'me', ang: -0.4, up: -0.35, roll: -0.12, dist: 1.2 }) },
      float: { 1: '-', 2: J({ abs: -0.5, dist: 1.1, push: 0.2, dur: 3 }) },
    },
  }),

  'glass/visit': s => restage(s, {
    set: { init: [...s.init, look('me', 'emma'), look('emma', 'me')] },
    beats: {
      0: cmds(cam(shot([3.2, 1.7, 2.6], [0, 1.2, 0], { to: [2.2, 1.55, 2.4], dur: 5, fov: 45 })), 3, 'sorry'),
      1: { cam: thru('me', { fov: 34 }) },
      2: cmds('strangers:3', glimpse(['shadowKiss#1', 'shadowKiss', 'couple'], 'strangers:4', { each: 2 }), walk('cop', 'guard2'), 0.6, 'time:1-2', music('romance'), 'time:3-4'),
      3: b => ({ ...b, time: 4, decay: 0, each: quiet(drive('pane'), 0.35), cam: shot([0.55, 1.45, 1.5], [-0.05, 1.2, -0.4], { to: [0.5, 1.42, 1.25], dur: 6, fov: 40, ap: 0.3 }),
        begin: [phone('me', false), phone('emma', false), show('sets'), sfx('phoneHang'), act('me', 'reach'), act('emma', 'reach')] }),
      4: cmds(set('pane', 1, 0), fx('glassDust', 'pane', 0.8), sfx('glassDust'), cam(thru('me', { fov: 30 })), act('me', 'reach'), act('emma', 'reach'), 3,
        clue('What cannot be faked', 'The memories were planted. What passed between you through the glass was not.'),
        cam(thru('emma', { fov: 28 })), mood('emma', 'tender'), 2, act('cop', 'pull'), fadeOut(1.5)),
    },
    say: {
      sorry: { 1: thru('emma', { fov: 34 }), 2: thru('emma', { fov: 28 }), 3: thru('me'), 4: thru('me', { x: 0.55, fov: 34 }), 5: thru('emma', { x: 0.55, fov: 34 }) },
      strangers: { 1: thru('me', { fov: 28 }), 2: thru('emma', { fov: 26 }), 3: thru('emma', { fov: 26, x: 0.5 }) },
      time: { 1: shot([-0.5, 1.4, -0.8], [0.75, 1.55, -1.7], { fov: 40, ap: 0.4 }), 2: thru('emma', { fov: 32 }), 3: thru('emma', { fov: 25 }), 4: thru('me', { fov: 25 }) },
    },
  }),
};
