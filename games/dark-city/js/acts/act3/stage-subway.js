// Staging under the city.
import { walk, place, face, look, pose, act, show, hide, sfx, fx, all, seq, post, shake, flash, shift, hold, music, amb, fadeOut, over } from '../../core/dsl.js';
import { T } from './tuning.js';
import { shot, frame, close, mid, wide, low, high, ots, two, restage, beat, cutOf, item, cam, vis, bg, isCam, talk } from './shots.js';

// Eddie and John by the exhibition poster.
const onE = (o = {}) => ots('walenski', 'me', { sh: 1, fov: 34, ...o });
const onJ = (o = {}) => ots('me', 'walenski', { sh: -1, fov: 34, ...o });
const cE = (o = {}) => close('walenski', { with: 'me', a: 0.45, d: 1.2, ...o });
const cJ = (o = {}) => close('me', { with: 'walenski', a: -0.45, d: 1.2, ...o });

export default {
  'subway/map': s => restage(s, {}, s => {
    s.beats[0] = { ...s.beats[0], cmds: [cam('main'), sfx('trainStop'), walk('me', [-2.2, 0, 2.5, 0.6], { gait: 'walkSlow' }), act('me', 'lookAround'), 3.2] };
    item(s, 'mapA', c => [place('me', [0.9, 0, 20.9, -2.2]), cam(shot([2.4, 1.75, 18.9], [0.2, 1.6, 20.2], { to: [2.0, 1.7, 19.2], fov: 42, ap: 0.4, dur: 3 })), act('me', 'point'), 1.4,
      cam(shot([1.3, 1.6, 20], [0.08, 1.58, 20], { to: [0.95, 1.57, 19.55], at2: [0.08, 1.57, 19.5], fov: 40, ap: 0.3, dur: 4, hand: 0.2 })), ...c.filter(x => !x.place && !(x && typeof x === 'object' && 'vision' in x) && x.sfx !== 'paper')]);
    s.beats[2] = { ...s.beats[2], cmds: [cam(shot([-2.4, 1.0, 24], [-6, 1.8, 0], { to: [-2.5, 1.1, 22.5], fov: 50, dur: 4 })), shift('trainA', [-6, -1.1, -140], 7, { ease: 'in', bg: true }), shift('trainA2', [-6, -1.1, -123.5], 7, { ease: 'in', bg: true }), sfx('trainDoor'), 0.6, sfx('trainPass'), fx('steamPuff', [-5, -0.5, 10], 2), 3.2] };
    return s;
  }),

  'subway/loop': s => restage(s, {
    'change:1': [[shot([-1.2, 3.4, 18.5], 'me', { to: [-1.3, 3.0, 18], fov: 50, off: [0, -0.4, 0] }), act('me', 'lookAround')]],
    'change:2-3': [two('me', 'man', { abs: true, a: 0.5, d: 3.4 }), [ots('man', 'me', { sh: 1 }), act('man', 'shrug')]],
    'seven:2-3': [[ots('woman', 'me', { sh: -1 }), act('woman', 'point')], close('me', { with: 'woman', a: -0.5 })],
    express: [[mid('me', { with: 'cabbie', a: 0.6, d: 2.4, h: -0.3, roll: 0.08, hand: 2 }), act('me', 'point')], [close('cabbie', { with: 'me', a: -0.4, d: 1.5, fov: 32 }), act('cabbie', 'shrug')]],
    'walenski:1': [shot([26.6, 1.5, -13.8], [25.3, 1.4, -19.2], { to: [26.5, 1.5, -14.8], fov: 40, ap: 0.4, dur: 5 })],
    'walenski:2-7': [
      shot([27.6, 1.5, -18.6], [25.6, 1.45, -16.8], { to: [27.5, 1.5, -18.3], fov: 50, ap: 0.35 }),
      onJ(),
      [onE(), act('walenski', 'laugh')],
      [cE({ push: 0.2, dur: 8, roll: 0.05, a: 0.8 }), { actor: ['walenski', { tremble: 0.4 }] }],
      cJ({ roll: -0.05 }),
      [cE({ a: 1.0, d: 1.1, push: 0.15, dur: 8 }), { actor: ['walenski', { tremble: 0 }] }],
    ],
    'walenski:8-9': [onE({ fov: 30 }), cE({ a: 0.25, d: 1.0, push: 0.18, dur: 6 })],
  }, s => {
    s.cast = { ...s.cast, cabbie: ['man3', [25.6, 0, -3.2, 0.6]], sweeper: ['sweeper', [-1.8, 0, -8, 0.8], { pose: 'sweep', hold: 'broom' }], dozer: ['man2', [0.6, 0, 0, 1.57], { pose: 'sleepSlump' }] };
    cutOf(s, 'express', c => [place('cabbie', [25.6, 0, -3.2, 0.5]), place('me', [26.6, 0, -1.2, -2.7]), ...c]);
    beat(s, 'choose', { cam: shot([27.9, 1.5, -17.8], [25.8, 1.4, -17], { fov: 50 }) });
    cutOf(s, 'lost', c => {
      const i = c.findIndex(x => x.fade === 1);
      // He walks away into the dark. Nothing of what follows is shown.
      return [c[0], cam(shot([27.2, 1.7, -13.5], [25.8, 1.4, -22], { fov: 45, dur: 4 })), walk('walenski', [26.2, 0, -27], { gait: 'walkSlow' }), 1.6, ...c.slice(i)];
    });
    return s;
  }),
};
