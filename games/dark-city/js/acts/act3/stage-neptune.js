// Staging in and around Neptune's Kingdom.
import { walk, place, face, look, pose, act, show, hide, sfx, fx, all, seq, post, shake, flash, debris, set, ease, shift, hold, music, cam as cam0 } from '../../core/dsl.js';
import { T } from './tuning.js';
import { shot, frame, close, mid, wide, low, high, ots, two, restage, beat, cutOf, item, cam, vis, bg, isCam, talk } from './shots.js';

export default {
  'neptune/hall': s => restage(s, {
    inside: [[frame('me', { a: 0.5, d: [3, 2.4], h: -0.3, fov: 48, ap: 0.3 }), act('me', 'lookAround')]],
    'karl:1': [shot([1.5, 1.0, -9.4], [0, 1.05, -12], { to: [1.3, 1.0, -10.0], fov: 42, ap: 0.5, roll: 0.1, dur: 2 })],
    'karl:2': [[close('karl', { a: 0.3, d: 1.3, h: 0.15 }), act('karl', 'startle')]],
    'karl:3-4': [[two('karl', 'me', { side: 1, a: 0.5, d: 3.2, h: 0.1 }), act('karl', 'laugh')], close('me', { a: -0.5, h: -0.25, d: 1.5, drop: 0.15 })],
  }, s => {
    cutOf(s, 'inside', c => [c[0], 3, walk('me', [0.3, 0, 11.5, 3.14], { gait: 'walkSlow' }), ...c.slice(1)]);
    item(s, 'counterF', c => [place('me', [3.5, 0, 11.6, 1.4]), cam(shot([3.7, 1.9, 10.2], [4.55, 1.1, 11.1], { to: [3.9, 1.75, 10.4], fov: 40, ap: 0.6, dur: 3 })), sfx('page'), 1.6, ...c]);
    item(s, 't1', c => [place('me', [-2.7, 0, 9.3, -1.9]), cam(shot([-1.6, 1.5, 7.4], [-3.6, 1.55, 8.6], { to: [-2.0, 1.5, 7.7], fov: 45, ap: 0.4, dur: 4 })), ...c, 1]);
    item(s, 't2', c => [place('me', [2.6, 0, 2.6, 1.8]), cam(shot([1.2, 1.3, 0.6], [3.6, 1.6, 2.2], { to: [1.7, 1.4, 1.0], fov: 48, ap: 0.4, dur: 4 })), 2, ...c]);
    cutOf(s, 'karl:1', c => [cam(shot([-1.2, 1.6, -8.2], [0, 1.2, -14], { to: [-1.0, 1.5, -8.8], fov: 45, dur: 2 })), sfx('creak'), ...c.map(x => (x === 1 ? [cam(mid('me', { a: 0.6, d: 2 })), act('me', 'gasp'), 1] : x))]);
    return s;
  }),

  'rooftops/tank': s => restage(s, {
    below: [shot([-2.2, 0.5, 4.5], [-0.3, 1.3, 11], { to: [-2.1, 0.6, 3.8], at2: [0, 1.3, 8], fov: 45, roll: 0.1, dur: 4 })],
    tank: [shot([-1.9, 1.6, -3.6], [0, 1.6, -5.6], { to: [-1.6, 1.6, -3.9], fov: 40, ap: 0.5, roll: -0.08, dur: 3 })],
  }, s => {
    cutOf(s, 'below', c => [cam(close('me', { a: 0.7, d: 1.4, roll: 0.08 })), sfx('doorSlam', [0, 1, 15]), act('me', 'turnLook'), 0.8, ...c.filter(x => !isCam(x))]);
    cutOf(s, 'tank', c => [...c.slice(0, -1), pose('me', 'crouch'), cam(shot([2.6, 1.2, -6.8], [0, 1.2, 0], { fov: 50, dur: 2 })), 1.2, pose('me'), c[c.length - 1]]);
    beat(s, 'tune', { vista: { tip: 1 }, cam: shot([2.9, 1.0, -7.4], [0, 1.3, -2.5], { to: [2.7, 1.1, -6.8], fov: 52, roll: 0.07, dur: 6 }) });
    const i = s.beats.findIndex(b => b.cmds?.some(c => c.set?.[0] === 'bigTank'));
    s.beats[i] = { ...s.beats[i], cmds: [cam(shot([2.9, 1.3, -0.6], [0, 0.9, -3], { fov: 60, roll: -0.1, hand: 3 })), ...s.beats[i].cmds.slice(0, -1), 0.5, cam(shot([-2.6, 2.6, -7], [0, 0.3, -1], { to: [-2.4, 2.8, -7.6], fov: 55, dur: 2 })), 1.3] };
    return s;
  }),
};
