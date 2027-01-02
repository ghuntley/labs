// Staging before the face of Neptune.
import { walk, move, place, look, act, show, sfx, fx, shift, along, all, seq, fadeOut } from '../../core/dsl.js';
import { board } from '../../story/kit.js';
import { T } from './tuning.js';
import { shot, close, restage, beat, cutOf, item, nth, cam, vis, isCam, live } from './shots.js';

const car = o => ({ prop: ['rescue', o] });
// A shot carried by the car.
const riding = (pos, at, o = {}) => ({ dur: o.dur || 4, fn(g) { const t = g.things.rescue, c = Math.cos(t.yaw), s = Math.sin(t.yaw), W = p => [t.pos[0] + p[0] * c + p[2] * s, t.pos[1] + p[1], t.pos[2] - p[0] * s + p[2] * c]; return { pos: W(pos), at: W(at), fov: o.fov || 45, ap: o.ap ?? 0.3, roll: (o.roll || 0) * live.motion }; } });

export default {
  'neptune/gate': s => restage(s, {
    gate: [[cam('face'), look('me', [0, 7, 0])]],
  }, s => {
    s.secrets = s.secrets.map(m => ({ ...m, at: [5.2, 0, 8.5] }));
    nth(s, 0, () => [cam('main'), walk('me', [0.2, 0, 26], { gait: 'walkSlow' }), 4.5]);
    beat(s, 'go', 0, { via: ['bend'], r: 3 });
    cutOf(s, 'gate', c => [place('me', [0, 0, 8.5, 3.14]), cam(shot([1.4, 0.6, 11.5], [0, 5, 0], { to: [1.2, 0.8, 11], at2: [0, 8.5, 0], fov: 60, dur: 3.5, ap: 0 })), 3,
      cam(close('me', { a: 0.5, d: 1.5, h: -0.5, fov: 40, roll: 0.06 })), look('me', [0, 7, 0]), 1.2, ...c.filter(x => !isCam(x)), look('me', null)]);
    item(s, 'gate', c => [place('me', [0.9, 0, 1.1, 3.14]), cam(shot([-1.6, 1.5, 3.4], [0.6, 1.6, 0.4], { to: [-1.4, 1.5, 3.1], fov: 45, ap: 0.4, dur: 3 })), c[0], 0.3, vis({ rattle: 1 }), c[1], 0.6, vis({ rattle: 0 }), 0.4]);
    beat(s, 'tune', b => ({ r: 10, begin: [b.begin, sfx('grind', 'gate', 0.6)] }));
    beat(s, 'go', 1, { at: 'inside', r: 1.6, then: [cam(shot([0.8, 1.6, 5.5], [0, 1.5, -2], { to: [0.6, 1.6, 4.5], fov: 45, dur: 2.5 })), walk('me', [0.5, 0, -4.2], { direct: true }), sfx('creak'), 1.2, fadeOut(0.8)] });
    return s;
  }),

  'rooftops/rescue': s => restage(s, {
    'cornered:1': [[close('me', { a: 0.4, d: 1.3, h: -0.2, roll: T.rollRad, hand: 2.5, push: 0.15, dur: 4 }), { actor: ['me', { tremble: 0.5 }] }]],
    'cornered:2': [[riding([1.5, 1.3, 0.5], [0.4, 1.25, 0.05], { fov: 40, roll: -0.08 })]],
  }, s => {
    s.init = [s.init[0], shift('rescue', [0.6, 0, 44], 0, { yaw: Math.PI })];
    cutOf(s, 'cornered:1', c => [place('me', [0, 0, -1, 0]), cam(shot([1.8, 0.7, 9], [0, 2.2, 0], { to: [1.5, 0.8, 8.5], fov: 55, roll: 0.08, dur: 3 })), c[0], c[1],
      move('me', [0.3, 0, 6.5], { gait: 'run', direct: true }), act('me', 'stumble'),
      cam(shot([1.2, 2.3, 3.6], [0, 1.2, 11], { to: [1.0, 2.2, 4.2], fov: 55, roll: -0.1, dur: 3 })),
      place('s3', [-3, 0, 14, 2.8]), place('s4', [3.2, 0, 14, -2.8]), walk('s1', [-2.2, 0, 10]), walk('s2', [2.6, 0, 10.5]), walk('s3', [-0.8, 0, 11.5]), walk('s4', [1.2, 0, 12]), act('me', 'lookAround'), 2, c[c.length - 1]]);
    beat(s, 'fight', { pre: { actor: ['me', { tremble: 0 }] } });
    cutOf(s, 'cornered:2', c => [
      place('me', [-1.2, 0, 6, 0.2]), place('s1', [-4.5, 0, 4, 1.2]), place('s2', [4.5, 0, 4.5, -1.2]), place('s3', [-4.5, 0, 9, 2]), place('s4', [5.5, 0, 13.5, -2.4]),
      shift('rescue', [0.8, 0, 34], 0, { yaw: Math.PI }), show('rescue'), show('bumstead'), board('bumstead', 'drive', 'rescue'), car({ speed: 14 }),
      cam(shot([1.2, 0.8, 16.5], [0.8, 1, 30], { fov: 36, roll: 0.1, hand: 2 })), sfx('horn'), sfx('carStart'),
      along('rescue', [[0.8, 0, 22]], { dur: 1.3 }),
      cam(shot([-3.5, 1.4, 8], [2, 1, 13], { fov: 50, roll: -0.08, hand: 2 })), sfx('brakes'),
      all(along('rescue', [[0.9, 0, 15], [1.6, 0, 12.8], [3.0, 0, 11.2], [4.2, 0, 10.8]], { dur: 1.3, ease: 'out' }), seq(0.4, fx('dust', [1, 0.2, 13], 0.8), act('s4', 'recoil'), act('s3', 'recoil'))),
      car({ speed: 0, doorOpen: 1 }), sfx('carDoor'), c[c.length - 1]]);
    beat(s, 'go', { at: [3.6, 0, 9.2], r: 2.5, then: [sfx('carDoor'), board('me', 'pass', 'rescue'), car({ doorOpen: 0 }),
      cam(riding([0, 1.3, 2.0], [0, 1.2, 0], { fov: 40 })), sfx('carStart'), 1.0,
      cam(shot([-3.5, 2.4, 5], [1.5, 1, 14], { to: [-3, 2.8, 6], at2: [0.5, 1, 22], fov: 52, dur: 3.5 })), car({ speed: 10 }), place('s4', [6, 0, 14, -2.4]),
      all(along('rescue', [[5.2, 0, 11.2], [5.4, 0, 12.4], [4.4, 0, 13.4], [2.4, 0, 14.2], [1.0, 0, 16], [0.8, 0, 22], [0.8, 0, 48]], { dur: 3.6, ease: 'in' }), seq(0.8, walk('s1', [0, 0, 16], { gait: 'glide' }), walk('s2', [1.5, 0, 17], { gait: 'glide' }), 2, fadeOut(0.8)))] });
    return s;
  }),
};
