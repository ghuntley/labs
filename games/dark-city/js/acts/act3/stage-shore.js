// Staging on the remembered shore.
import { walk, place, look, act, sfx, fx, flash, post, side } from '../../core/dsl.js';
import { shot, frame, restage, beat, nth, cam } from './shots.js';

const blink = flash(0.5, 0xfff0d0);

export default {
  'imprint/rush': s => restage(s, {
    'rush:1': [[frame('me', { abs: true, a: [1.5, 2.1], d: 3.2, h: -0.3, drop: 0.3, fov: 48, hand: 2, roll: 0.06, dur: 3, fit: false }), act('me', 'point')]],
  }, s => {
    s.cast = { mother: ['mother', [-14, 0, 17.6, Math.PI]], father: ['father', [13, 0, -15, -1.57]] };
    s.init = [place('me', [-14, 0, 2, 0]), { mood: ['me', 'joy'] }, { mood: ['mother', 'warm'] }];
    nth(s, 0, c => [c[0], c[1],
      // the house, rushing up out of nowhere
      cam(shot([-14, 1.3, -6], [-14, 3.2, 22], { to: [-14, 1.5, 9], at2: [-14, 2.6, 22], fov: [60, 46], dur: 2.6, ap: 0, hand: 2 })),
      walk('me', [-14, 0.4, 14], { gait: 'run', direct: true }), sfx('whooshMemory', null, 0.6), side(1, act('mother', 'wave')), 2.4,
      blink, sfx('whooshMemory', null, 0.5),
      place('me', [-17, 0, -15, 1.57]), place('mother', [-12, 0, -12.5, -1.9]), look('mother', 'me'),
      cam('low'), walk('me', [-13, 0, -15.5], { gait: 'run', direct: true, yaw: 2.9 }), 1.2,
      c[c.length - 1], place('me', [-13, 0, -15.5, 1.57])]);
    beat(s, 'go', b => ({ pre: [b.pre, side(0.8, act('father', 'wave'), 3, act('father', 'wave'))] }));
    nth(s, 2, c => [cam(frame('me', { abs: true, a: 1.3, d: [3, 1.6], h: -0.2, drop: 0.2, fov: 50, roll: [0, 0.15], dur: 1.2, fit: false, hand: 3 })),
      walk('me', [20, 0, -17], { gait: 'run', direct: true }), fx('splash', [14, -0.2, -20], 1), { ...post({ warp: 1 }, 1), bg: true }, 0.8, ...c]);
    return s;
  }),
};
