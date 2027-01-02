import { cut, walk, move, place, look, pose, act, hold, set, ease, sfx, music, all, shake, post, fadeIn, fadeOut } from '../../../core/dsl.js';
import { on, ots, two, shot, cam, talk, direct, beats, items, after, turn } from '../lib/stage.js';

const ED = [-0.5, 0, -3.1, 0.45], FR = [0.15, 0, -1.75, 0.45 + Math.PI];
// The camera keeps to the west of the pair, with the low lamp behind Eddie.
const eddie = (s = 'mcu', o = {}) => on('walenski', s, { abs: 0.1, exact: true, ...o });
const frank = (s = 'mcu', o = {}) => on('me', s, { abs: 0.45 + Math.PI + 0.5, exact: true, ...o });
const both = (o = {}) => two('walenski', 'me', { a: -1.57, d: 2.6, drop: 0.3, ...o });
const whirl = (dur = 5, turnBy = 1.2) => ({ fn: (g, t) => { const u = Math.min(1, t / dur); return { pos: [0, 1.3 + u * 0.3, -2.6], at: [0, 3.1, -2.62], fov: 84 - u * 10, ap: 0, roll: u * turnBy }; } });
const mark = [place('walenski', ED, { pose: null }), place('me', FR, { pose: null })];

export default {
  'walenski/eddie': sc => beats(direct(sc, {
    trust: { 1: [frank('mcu'), act('me', 'give')], 2: [eddie('cu', { push: 0.12 }), act('walenski', 'shake')] },
    wife: { 1: [frank('mcu', { abs: 0.45 + Math.PI + 0.7 }), act('me', 'point')], 2: [eddie('cu', { push: 0.15, roll: 0.05 }), look('walenski', [0, 1.5, 0]), after(1.8, look('walenski', null))], 3: frank('cu') },
    past: {
      1: [look('walenski', null), eddie('mcu', { up: -0.2 })],
      2: [frank('mcu'), act('me', 'shrug')],
      3: [eddie('cu', { push: 0.15, dur: 6 }), act('walenski', 'facepalm')],
      4: [both({ d: 2.4, up: 0.6, push: 0.15 }), pose('walenski', 'talkSad')],
      5: [pose('walenski'), eddie('ecu', { d: 0.9, push: 0.15, roll: -0.06 }), { actor: ['walenski', { tremble: 0.4 }] }],
    },
  }), {
    0: cut({ fade: 1, dur: 0 }, place('kate', [-0.7, 0, 2.0, 0.8]), place('me', [0.5, 0, 3.3, Math.PI]), cam(shot([1.6, 1.6, 0.9], [-0.1, 1.4, 2.6], { to: [1.4, 1.6, 1.1], dur: 6, fov: 50, ap: 0.3 })),
      sfx('buzzer'), fadeIn(0.8), turn('kate', 'me'),
      talk('kate', {
        1: [walk('me', [0.3, 0, 2.7], { speed: 0.9, yaw: -2.2 })],
        2: [place('me', [0.3, 0, 2.7, -2.2]), on('me', 'mcu', { to: 'kate', a: -0.45 })],
        3: [on('kate', 'cu', { to: 'me', a: 0.45, push: 0.12 }), act('kate', 'shake')],
      }), walk('kate', [-0.9, 0, 0.9], { speed: 1.2, yaw: 1.2 })),
    1: b => items(b, { 0: it => ({ ...it, cmds: [place('me', [0.15, 0, 0.85, Math.PI]), place('kate', [-0.85, 0, 0.75, 1.9]),
      talk('door:1', { 1: [shot([1.5, 1.6, 2.2], [-0.2, 1.4, 0.4], { to: [1.3, 1.6, 2.0], dur: 4, fov: 44, ap: 0.4 }), act('me', 'knock'), sfx('knock', 'door')] }),
      act('kate', 'reach'), sfx('keys', 'door'), 0.6,
      talk('door:2', { 1: [on('me', 'cu', { abs: -2.2, exact: true, d: 1.0, push: 0.12 })] }),
      cam(shot([0.9, 1.7, 2.6], [0, 1.3, -2], { to: [0.6, 1.65, 2.0], dur: 3, fov: 46, ap: 0.3 })), set('door', 1, 1.4, { sfx: 'creak' })] }) }),
    2: b => ({ ...b, then: [set('door', 0, 0.6, { sfx: 'doorClose' }), music('dread'), place('me', [-0.3, 0, -0.8, Math.PI]),
      talk('walls', { 1: [shot([0.7, 1.6, -1.2], [-2.4, 1.4, -3.8], { to: [0.9, 1.7, -1.3], at2: [1.0, 1.5, -5], dur: 5, fov: 66, ap: 0.1 }), act('me', 'lookAround')] }),
      cam(shot([1.6, 1.9, -1.4], [-1.2, 1.3, -4.8], { to: [1.3, 1.8, -1.7], dur: 3, fov: 55, ap: 0.2 })), 1.6] }),
    3: b => items(b, {
      0: it => ({ ...it, cmds: [place('me', [1.1, 0, -4.2, -2.6]), cam(shot([0.2, 1.6, -3.7], [0.5, 1.55, -5.2], { to: [0.4, 1.58, -4.3], dur: 4, fov: 46, ap: 0.4 })), 3, ...it.cmds] }),
      1: it => ({ ...it, cmds: [place('me', [1.5, 0, -1.3, 2.3]), talk('walls2', { 1: [shot([0.9, 1.0, -2.2], [2.6, 1.3, -2.2], { to: [1.2, 1.4, -2.2], at2: [2.6, 1.75, -2.2], dur: 4, fov: 58, ap: 0.3 })] }), 0.8] }),
      2: it => ({ ...it, cmds: [place('me', [-1.6, 0, -1.0, -2.2]), cam(shot([-1.3, 1.35, -1.7], [-2.6, 1.3, -1.7], { to: [-1.6, 1.33, -1.7], dur: 3, fov: 46, ap: 0.4 })), 1.8, cam(whirl(3, 0.8)), ease('spin', 0.4, 1), 2.6, ease('spin', 0, 0.5), ...it.cmds.slice(2)] }),
    }),
    4: cut(pose('walenski'), place('me', FR), cam(both({ d: 2.8, a: -1.3 })), move('walenski', ED, { speed: 1.1, yaw: ED[3] }), turn('me', 'walenski'),
      talk('case', {
        1: [hold('me', 'papers'), frank('ms', { d: 2.0 }), act('me', 'give')],
        2: [frank('mcu')],
        3: [hold('me'), eddie('mcu')],
        4: [ots('me', 'walenski', { s: 1 })],
        5: [both({ push: 0.15 }), pose('walenski', 'talkSad'), after(3, cam(eddie('cu', { push: 0.12 })))],
        6: [pose('walenski'), shot([1.8, 2.0, -0.6], [-0.4, 1.3, -3], { to: [1.5, 1.9, -0.9], dur: 5, fov: 58, ap: 0.2 }), act('walenski', 'point')],
      })),
    5: { cam: eddie('mcu', { side: 0.25 }) },
    7: cut(mark, talk('saw:1', { 1: [frank('cu', { push: 0.2, dur: 3 })] }),
      cam(eddie('mcu', { up: -0.35, roll: 0.1, push: 0.2, dur: 3 })), shake(0.3), act('walenski', 'facepalm'), sfx('sting', null, 0.6),
      talk('saw:2', { 1: [{ actor: ['walenski', { tremble: 0.8 }] }, pose('walenski', 'talkAngry'), ease('spin', 1, 2), post({ warp: 0.25 }, 2)] }),
      cam(shot([1.4, 1.9, -1.5], [-0.5, 0.8, -3.1], { to: [1.1, 2.1, -1.8], dur: 3, fov: 50, ap: 0.3 })), pose('walenski', 'sitGround'), sfx('bodyFall', 'walenski', 0.4), 1.4,
      place('me', [1.0, 0, -1.2, -2.5]), cam(whirl(4, 2.2)), post({ warp: 0.4 }, 2), 2.6, all(fadeOut(1.2), post({ warp: 0 }, 1.2))),
  }),
};
