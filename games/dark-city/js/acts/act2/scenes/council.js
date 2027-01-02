import { cut, walk, place, face, pose, act, show, set, ease, sfx, fx, all, seq, shake, glide } from '../../../core/dsl.js';
import { on, ots, two, shot, cam, talk, later, mood, turn } from '../lib/stage.js';
import { hid } from '../../../story/kit.js';

// The principals gather in a loose knot on the lit floor, the ranks behind them.
const P = { s1: [-1.6, 0, 3.2, 1.2], hand: [1.5, 0, 2.6, -1.3], wall: [2.6, 0, 4.4, -1.2], sleep: [0.6, 0, 4.6, -0.4], s2: [-2.8, 0, 5.2, 1.0] };
const extras = { s3: ['stranger3', [-4.6, 0, 1.2, 0.9]], s4: ['stranger', [4.8, 0, 1.0, -0.9]], s5: ['stranger2', [-5, 0, 7.5, 2.0]], s6: ['stranger3', [5.8, 0, 7.4, -2.0]], s7: ['stranger', [-6.5, 0, 4.5, 1.6]], s8: ['stranger2', [6.8, 0, 4.0, -1.6]] };
const turnAll = (ids, to) => ids.map(i => face(i, to));
const ALL = ['s1', 'hand', 'wall', 'sleep', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];

export default {
  'council/council': sc => ({
    ...sc,
    cast: { s1: ['stranger', P.s1], hand: ['hand', P.hand], wall: ['wall', P.wall], sleep: ['sleep', P.sleep], s2: ['stranger2', P.s2], ...extras, book: hid('book', 'throne', { hold: 'cane' }) },
    beats: [
      cut({ fade: 1, dur: 0 }, cam(shot([13, 15, 17], [-3, 9, -12], { to: [9, 6, 15], at2: [-1, 6, -8], dur: 7, fov: 60, ap: 0 })), { fade: 0, dur: 2 }, sfx('alienClick', null, 0.6), 4.5,
        cam(shot([-6.5, 0.7, 11.5], [0.5, 4.5, -6], { to: [-5, 0.9, 10], dur: 6, fov: 58, ap: 0.1 })), 3),
      { ...sc.beats[1], points: [
        { ...sc.beats[1].points[0], cam: shot([4.5, 2.2, 9.5], [0, 1.4, 3], { fov: 45 }), cmds: [
          talk('alarm', {
            1: [on('s1', 'mcu', { to: 'hand', a: 0.55, up: -0.25 })],
            2: [turn('wall', 's1'), on('wall', 'mcu', { to: 's1', a: -0.5, up: -0.2 })],
            3: [on('s1', 'cu', { to: 'wall', a: 0.35, roll: 0.06 }), act('s1', 'shake')],
            4: [turn('hand', 's1'), on('hand', 'ms', { to: 's1', a: -0.6, up: -0.3 })],
          })] },
        { ...sc.beats[1].points[1], cam: on('hand', 'ms', { a: 0.5 }), cmds: [
          talk('strays', {
            1: [on('hand', 'mcu', { to: 's1', a: -0.5, up: -0.3, swing: -0.3, push: 0.2, dur: 7 })],
            2: [turn('hand', 'wall'), on('hand', 'cu', { to: 'wall', a: 0.35, up: -0.15, push: 0.15 })],
          }), sc.beats[1].points[1].cmds[1]] },
        { ...sc.beats[1].points[2], cam: on('wall', 'ms', { a: -0.6 }), cmds: [
          talk('doctor', {
            1: [turn('s1', 'hand'), two('s1', 'hand', { a: -1.75, up: -0.5, d: 4.5 })],
            2: [turn('hand', 's1'), on('hand', 'cu', { to: 's1', a: -0.4 })],
            3: on('s1', 'mcu', { to: 'wall', a: 0.6, up: 0.2 }),
            4: [on('wall', 'cu', { to: 's1', a: -0.35, up: -0.2, push: 0.2, dur: 6 }), face('wall', 's1'), later(2.5, act('s1', 'recoil'))],
          })] },
        { ...sc.beats[1].points[3], cam: shot([1, 1.6, 8], [0, 3, -8], { fov: 50 }), cmds: [
          talk('book:1', { 1: on('hand', 'mcu', { to: 'wall', a: 0.5 }) }),
          // their master comes down out of the dark beneath the face
          show('book', [0, 5, -16, 0]), pose('book', 'float'), sfx('sting'), ease('dais', 0.4, 1),
          cam(shot([0.8, 0.6, 6.5], [0, 5, -12], { to: [0.5, 0.8, 4.5], at2: [0, 2.5, -6], dur: 4.5, fov: 55, ap: 0.1 })),
          ...turnAll(ALL, [0, 0, -6]), ease('ranks', 1, 1.6), ease('dais', 1.3, 3),
          glide('book', [0, 0.3, -5.5], 4, { land: true, ease: 'out' }), pose('book'), fx('ripple', [0, 0.4, -5.5], 2), sfx('thud', 'book', 0.6),
          ease('ranks', 0, 2), ease('dais', 1, 2),
          talk('book:2-4', {
            1: [on('book', 'ms', { a: 0.25, up: -0.9, d: 2.8, fov: 50, push: 0.15 }), walk('hand', [0.9, 0, -2.2], { speed: 1.8 })],
            2: [place('hand', [0.9, 0.3, -2.6, 3.45]), ots('hand', 'book', { s: 1, up: 0.2 }), act('hand', 'nod')],
            3: [on('book', 'cu', { to: 'hand', a: -0.3, up: -0.3, push: 0.15 }), pose('book', 'command')],
          }), pose('book')] },
        { ...sc.beats[1].points[4], cam: shot([3, 2.5, 4], [0, 1.6, -5.5], { fov: 45 }), cmds: [
          talk('orders:1', { 1: [shot([-2.5, 5.5, -10], [0.5, 0.5, 3], { to: [-1.5, 8, -11], dur: 7, fov: 58, ap: 0, roll: 0.06, roll2: 0 }), pose('book', 'command'),
            walk('s3', [-14, 0, 4], { speed: 2.2 }), walk('s4', [14, 0, 4], { speed: 2.2 }), walk('s5', [-1, 0, 17], { speed: 2.4 }), walk('s6', [1, 0, 17], { speed: 2.4 }), walk('s7', [0, 0, 17.5], { speed: 2.2 }), walk('s8', [12, 0, 12], { speed: 2.2 })] }),
          pose('book'),
          talk('orders:2', { 1: [on('book', 'cu', { a: 0.15, up: -0.25, push: 0.25, dur: 4, roll: -0.05 })] }),
          cam(on('hand', 'cu', { a: 0.5, up: -0.1, push: 0.15, dur: 3 })), mood('hand', 'cold'), 2.5] },
      ] },
    ],
  }),

  'laboratory/lever': sc => ({
    ...sc,
    init: [set('clock', 0, 0)],
    cast: { ...sc.cast, book: ['book', 'bookF', { hold: 'cane' }], s1: ['stranger', P.s1], hand: ['hand', [2, 0, 1.5, 3.4]], wall: ['wall', [3.6, 0, 2.6, 3.6]], sleep: ['sleep', [1, 0, 2.8, 3.3]] },
    beats: [cut(
      cam(shot([-3, 4, 2], [0, 14, -25], { to: [-1.5, 7, -4], dur: 7, fov: 52, ap: 0 })),
      sfx('grind'), ease('clock', 1, 4), 2.2, sfx('clockTickBig'), 1.2, sfx('clockChime'), 1.6,
      talk('book:10', { 1: [on('book', 'ms', { a: 0.2, up: -1.0, d: 2.6, fov: 52, push: 0.12, lift: 0.3 }), pose('book', 'command')] }),
      cam('lever'), act('keeper', 'pull'), 0.35, all(set('lever', 1, 0.45, { ease: 'in' }), seq(0.4, sfx('switchThrow'))),
      { freeze: true }, sfx('clockStop'), sfx('machineStop'), ease('engine', 0, 1.5), shake(0.3),
      cam(shot([2.2, 16.5, -16], [0.4, 18.2, -25], { to: [1.6, 16.8, -18], dur: 3, fov: 42, ap: 0.2 })), ease('dais', 0.5, 2), 2.2,
    )],
  }),
};
