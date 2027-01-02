import { restage, cmds, walk, place, face, look, pose, act, show, cam, set, sfx, fx, post, flash, shake, heard, over, music, shot, close, orbit, look2, mood, drive } from '../stage.js';

const white = [{ fade: 1, dur: 0.6, color: 0xfff0d8 }];
const fromWhite = [{ fade: 1, dur: 0, color: 0xfff0d8 }, { fade: 0, dur: 1, bg: true }];
const desks = (ids, d = 2) => ids.map((i, n) => set('desk' + i, 1, d + n * 0.3, { bg: true }));
const ENG = [-2.3, 1.5, -3.0];

const cups = (g, v) => { for (let i = 0; i < 6; i++) g.things['cupF' + i].v = Math.max(g.things['cupF' + i].v, Math.min(1, v * 1.6)); g.things.tear.v = Math.max(g.things.tear.v, v); };

const scenes = {
  'remember/supper': s => restage(s, {
    set: { init: [mood('emma', 'smile'), mood('me', 'tender')] },
    beats: {
      0: cmds(fromWhite, cam(shot([2.6, 1.5, -2.2], [0.2, 1.3, 3], { to: [2.3, 1.45, -1.8], dur: 6, fov: 45, ap: 0.4 })), walk('emma', 'arrive', { speed: 1.5 }), 3.0,
        place('emma', 'arrive'), look2('me', 'emma'), look('me', 'emma'), cam(close('emma', { from: 'me', ang: 0.4, dist: 1.3, push: 0.1, dur: 3 })), 1.6,
        walk('schreber', [1.6, 0, -1.3], { speed: 2.2 }), 0.5, look('me', null), face('schreber', 'me'), 'dinner:1'),
      1: cmds(pose('me'), place('me', 'start'), shake(0.6), flash(0.6, 0x80b0ff), sfx('thunder'), set('chill', 1, 0.3, { bg: true }), post({ warp: 0.6, memory: 0.1 }, 0.4), music('battle'),
        act('emma', 'gasp'), mood('emma', 'fear'), walk('emma', [-1.6, 0, 2.4], { speed: 1.5, yaw: 2.6 }), 'dinner:2', look2('me', 'schreber'), 'dinner:3'),
      2: b => ({ ...b, at: [0, 1.4, -3], stay: true, gain: 0.7, each: cups, pre: [place('me', [1.0, 0, 1.2, -2.9]), place('schreber', [2.4, 0, 0.6, -2.2]), place('emma', [-2.0, 0, 2.6, 2.6], { pose: 'cower' })],
        cam: shot([1.9, 1.5, 5.0], [-0.3, 1.9, -3], { to: [1.6, 1.3, 4.2], dur: 6, fov: 62, roll: 0.06 }), begin: [sfx('groan'), sfx('transform')], steps: [[sfx('grind'), shake(0.3)], [sfx('glassBreak'), fx('glassShatter', [0, 2, -1], 1)], [sfx('rise'), shake(0.5)]] }),
      3: cmds(set('tear', 1, 0.2), act('me', 'tuneBurst'), fx('shockwave', [0, 1.5, -3], 3), sfx('crash'), shake(0.8), cam(close('me', { ang: -0.5, dist: 1.8, up: -0.4, drop: 0.25, fov: 50, push: 0.3, dur: 1.5, roll: 0.15, ap: 0.2 })), 1.3, white),
    },
    say: {
      dinner: { 1: close('schreber', { from: 'me', ang: 0.5, dist: 1.3, up: -0.15, push: 0.15 }),
        2: shot([-4.5, 3.6, 4.8], [0.5, 1.0, -0.5], { to: [-4, 3.3, 4.2], dur: 3, fov: 58, roll: -0.18 }),
        3: close('schreber', { from: 'me', ang: -0.35, dist: 1.0, push: 0.25, dur: 3, roll: 0.1 }) },
    },
  }),

  'remember/school': s => restage(s, {
    beats: {
      0: cmds(fromWhite, cam(shot([-2.6, 1.4, 4.6], [0, 1.5, -3.5], { to: [-2.2, 1.6, 4.0], dur: 5, fov: 55 })), walk('me', [0, 0, 2.6], { speed: 1.2 }), act('schreber', 'wave'), 2.4),
      1: { r: 1.2 },
      2: cmds(place('me', [0.6, 0, -1.5, -2.2]), face('schreber', 'me'), cam(shot([1.6, 1.6, -0.2], [-1.6, 1.4, -3.2], { to: [1.2, 1.6, -0.6], dur: 6, fov: 48 })),
        face('schreber', 'engineM'), act('schreber', 'point'), 0.6, show('engineM'), sfx('transform'), set('engineM', 1, 1.6, { ease: 'out', bg: true }), fx('spiral', 'engineM', 0.8), 1.2,
        look('me', 'engineM'), 'machine:1', look('me', null), look2('me', 'schreber'), 'machine:2'),
      3: b => ({ ...b, stay: true, time: 4, pre: [place('me', [-0.2, 0, -1.2, -2.28]), place('schreber', [-0.4, 0, -4.1, -0.6])], each: drive('grip'),
        cam: shot([1.8, 1.7, 0.0], [-1.6, 1.4, -2.6], { to: [3.6, 2.6, 3.8], at2: [-1.2, 1.3, -1.5], dur: 8, fov: 58 }), begin: [over('machine:3'), sfx('machineStart')],
        steps: [[desks([0, 1]), sfx('creak'), sfx('tuneLift')], [desks([2, 3]), sfx('creak'), fx('paper', [-1, 1.5, 0], 1)], [desks([4, 5]), sfx('tuneHover'), shake(0.2)]] }),
      4: cmds(desks([0, 1, 2, 3, 4, 5], 0.5), set('grip', 1, 0.3, { bg: true }), heard, cam(orbit(ENG, 2.6, 0.2, 0.3, 1.3, { dur: 3, fov: 50 })), 1.6,
        post({ warp: 0.8, memory: 0 }, 0.5), flash(0.6, 0x80b0ff), sfx('sting'), set('wrong', 1, 0.4, { bg: true }), shake(0.4), act('schreber', 'startle'), mood('schreber', 'fear'), pose('me', 'dazed'),
        'wrong', post({ warp: 0 }, 0.5), white),
    },
    say: {
      machine: { 1: shot([-0.6, 1.7, -1.3], [-2.3, 1.5, -3.0], { to: [-1.0, 1.8, -1.2], dur: 6, fov: 45, ap: 0.5 }), 2: close('schreber', { from: 'me', ang: 0.4, dist: 1.2, push: 0.15 }) },
      wrong: { 1: shot([3.8, 3.2, 4.2], [-1.2, 1.2, -2.2], { to: [3.2, 2.8, 3.4], dur: 3, fov: 60, roll: 0.15, roll2: 0.25 }) },
    },
  }),
};
export default scenes;
