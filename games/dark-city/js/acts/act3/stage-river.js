// Staging by the river.
import { walk, move, place, face, look, pose, act, show, hide, shift } from '../../core/dsl.js';
import { shot, close, ots, two, restage, beat, cutOf, cam, meet } from './shots.js';

// Emma to the east, Mr. Hand to the west. The camera keeps to the landward side.
const onE = (o = {}) => close('me', { with: 'hand', a: 0.5, d: 1.2, fov: 32, drop: 0.05, x: -0.08, ...o });
const onH = (o = {}) => close('hand', { with: 'me', a: -0.5, d: 1.25, fov: 32, drop: 0.05, x: 0.08, h: -0.08, ...o });
const profH = (o = {}) => onH({ a: -0.95, d: 1.35, fov: 32, x: 0.15, ...o });
const overE = (o = {}) => ots('hand', 'me', { sh: 1, fov: 32, ...o });
const overH = (o = {}) => ots('me', 'hand', { sh: -1, fov: 32, ...o });
const pair = (o = {}) => two('hand', 'me', { abs: true, a: 0.25, d: 4.6, h: 0.1, fov: 40, ...o });
const WATER = -2.4;

export default {
  'imprint/rush2': s => restage(s, {
    'rush:2': [[close('emma', { with: 'me', a: 0.35, d: 1.3, fov: 36, push: 0.2, dur: 4, hand: 1.5 }), act('emma', 'reach')]],
  }, s => {
    s.me = ['john', [9, 0, 4.5, -1.3]];
    s.cast = { emma: ['emma_young', [1.5, 0, 2.2, 1.3]] };
    beat(s, 'go', { pre: [walk('emma', [3, 0, 2.6], { gait: 'walkSlow' })] });
    cutOf(s, 'rush:2', c => [place('me', [4.4, 0, 3, -1.8]), place('emma', [3.1, 0, 2.7, 1.35]), cam(two('emma', 'me', { abs: true, a: [0.6, 0.2], d: 3.4, fov: 42, dur: 3 })), 1.2, ...c.slice(2)]);
    return s;
  }),

  'riverside/river': s => restage(s, {
    'river:1': [cam('main')],
    'river:2': [shot([-0.8, 1.5, 3.6], 'hand', { to: [-1.3, 1.55, 3.8], off: [0, -0.35, 0], fov: 38, ap: 0.4, dur: 5 })],
    'river:3': [[onE({ d: 1.5 }), act('me', 'startle')]],
    'river:4-6': [[pair(), act('hand', 'nod')], [onE(), act('me', 'sigh')], [profH(), look('hand', [4, 1.6, -12])]],
    wary: [[onE({ d: 1.1 }), look('hand', null)], [onH(), act('hand', 'shrug')]],
    shared: [
      [look('hand', null), shot([1.0, 3.2, 8.4], [-2, 1.2, 1], { to: [0.2, 2.9, 8.0], fov: 48, dur: 9, ap: 0.1 })],
      [onH({ d: 1.15, push: 0.15, dur: 7 })],
      [onE({ push: 0.12 }), act('me', 'nod')],
      [onH({ a: -0.4, d: 1.1, push: 0.15, dur: 6 }), walk('hand', [-2.9, 0, 1.9], { gait: 'walkSlow', yaw: 1.4 })],
    ],
    'ferry:2': [[onE({ d: 1.15, push: 0.15 }), act('me', 'gasp')]],
    'ferry:3-6': [[overE()], [overH(), act('me', 'shake')], [profH({ push: 0.12, dur: 6 }), look('hand', [6, 1.6, -12])], [look('hand', null), onE({ d: 1.1, roll: 0.05 })]],
    'ferry:7': [[onH({ a: -0.25, d: 1.05, h: -0.15, fov: 32, push: 0.2, dur: 4 })]],
    sign: [cam('neon')],
  }, s => {
    s.secrets = s.secrets.map(m => ({ ...m, at: [14, 0, 1.2] }));
    s.cast = { hand: { is: 'hand', at: 'handIn', hide: true } };
    cutOf(s, 'river:1', c => [place('me', [13, 0, 4.5, -1.57]), walk('me', [6, 0, 4.2], { gait: 'walkSlow' }), ...c]);
    cutOf(s, 'river:2', c => {
      const i = c.findIndex(x => x?.move);
      return [c[0], cam(shot([1.5, 1.4, 6.5], [-2.5, 1.1, 2.5], { to: [1.2, 1.4, 6], fov: 42, ap: 0.3, dur: 4 })), 1.5, show('hand', 'handIn'), walk('hand', [-5.5, 0, 5.2], { gait: 'walkSlow' }), ...c.slice(3, 5),
        pose('me'), place('me', 'byBench'), place('hand', [-5.5, 0, 5.2, 1]), meet('me', 'hand'), c[8],
        cam(shot([2.5, 1.6, 5.5], [-3.5, 1.3, 3], { fov: 42, ap: 0.3 })), move('hand', [-3.6, 0, 2.6], { gait: 'walkSlow', yaw: 1.67 }), face('me', 'hand'), ...c.slice(i + 1)];
    });
    beat(s, 'choose', { cam: pair({ d: 5 }) });
    cutOf(s, 'ferry:2', c => [c[0], shift('ferry', [-60, WATER, -75], 0), c[1], shift('ferry', [-15, WATER, -75], 9, { bg: true, ease: 'out' }), c[3], cam('water'), 4.5, c[6], c[7], meet('me', 'hand'), c[c.length - 1]]);
    cutOf(s, 'ferry:7', c => [...c.slice(0, 3), cam(shot([5.5, 1.5, 2.2], [-3, 1.4, 3], { to: [5.2, 1.5, 2.4], fov: 42, ap: 0.3, dur: 4 })), walk('hand', [-12, 0, 6.5], { gait: 'walk' }), look('me', 'hand'), 3, hide('hand'), look('me', null)]);
    cutOf(s, 'sign', c => [place('me', [-23, 0, 2.4, -0.9]), cam(close('me', { a: 0.5, d: 1.4, h: -0.3, fov: 38 })), look('me', [-40, 15, 20]), 1.2, ...c, look('me', null)]);
    return s;
  }),
};
