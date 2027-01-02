import { cut, run, move, place, face, pose, act, hold, show, hide, set, sfx, fx, music, all, seq, side, shake, strain } from '../../../core/dsl.js';
import { VIEW } from '../sets/baths.js';
import { on, ots, two, shot, cam, talk, beats, after, turn, mood, upper } from '../lib/stage.js';

const K = 0.14;
// On the pavement: the camera keeps to the kerb side of the pair.
const doc = (s = 'mcu', o = {}) => on('schreber', s, { abs: 0.55, exact: true, ...o });
const cop = (s = 'mcu', o = {}) => on('bumstead', s, { abs: Math.PI - 0.55, exact: true, ...o });
const fromBooth = (fov = 26) => shot([-8.85, 1.25, 13.4], [-8.6, 1.5, 22.8], { fov, fov2: fov - 4, dur: 6, ap: 0.6 });

// In the baths. The doctor's eyes sit just above the water.
const [SX, SZ] = VIEW.swim, [HX, HZ] = VIEW.edge, EYE = 0.0, MID = [4.7, 0.75, -1.5];
const afloat = (a = 1.15, d = 1.3, o = {}) => {
  const p = k => [SX + Math.sin(a) * d * k, o.y ?? 0.22, SZ + Math.cos(a) * d * k];
  return shot(p(1), [SX, EYE - (o.drop ?? 0.04), SZ], { to: p(1 - (o.push ?? 0.12)), dur: 6, fov: o.fov || 36, ap: 0.7, roll: o.roll || 0 });
};
const lord = (s = 'mcu', o = {}) => on('hand', s, { abs: -1.15, exact: true, up: -0.5, ...o });
const pair = (o = {}) => shot([2.0, 0.3, 0.9], MID, { to: [2.4, 0.3, 0.5], dur: 7, fov: 50, ap: 0.3, ...o });
const overWater = shot([2.7, 0.12, -0.5], [HX, 1.2, HZ], { to: [3.0, 0.12, -0.65], dur: 6, fov: 50, ap: 0.4 });
const spy = shot(VIEW.spy, MID, { fov: 30, fov2: 26, dur: 6, ap: 0.5 });
const grille = (fov = 36) => shot(VIEW.grille, MID, { fov, fov2: fov - 5, dur: 6, ap: 0.25 });
const peeper = shot([8.4, 1.6, 3.6], [10.0, 1.6, 5.05], { to: [8.6, 1.6, 3.78], dur: 4, fov: 30, ap: 0.6 });
const LADDER = VIEW.ladder;

export default {
  'bathhouse/outside': sc => ({
    ...beats(sc, {
      1: cut(place('me', [-9.75, K, 15.2, 0.15], { pose: 'crouch' }), place('schreber', [-8.7, K, 22.6, 0.1]), place('bumstead', [-8.5, K, 24.1, Math.PI + 0.1]),
        talk('foyer', {
          1: [fromBooth(30), act('schreber', 'shrug')],
          2: [cop('mcu'), pose('bumstead', 'think')],
          3: [two('schreber', 'bumstead', { a: 1.45, d: 3.6, up: -0.3 }), pose('bumstead')],
          4: [doc('cu', { up: -0.1, push: 0.12 }), act('schreber', 'shake')],
          5: [cop('cu', { up: -0.15, push: 0.15 }), after(1.2, cam(on('me', 'cu', { abs: 0.6, exact: true, drop: 0.25 })))],
          6: [ots('schreber', 'bumstead', { s: -1 }), act('schreber', 'point')],
          7: [cop('mcu', { abs: Math.PI - 0.8 }), pose('bumstead', 'armsCrossed')],
          8: [doc('mcu', { abs: 0.8, push: 0.2, roll: 0.05 }), pose('schreber', 'talk')],
          9: [pose('bumstead'), cop('cu', { push: 0.15, dur: 4 })],
          10: [pose('schreber'), shot([-4.2, 0.7, 19.5], [-8.6, 1.4, 23.4], { to: [-4.6, 0.8, 20.2], dur: 5, fov: 38, ap: 0.3 }), act('schreber', 'nod')],
        })),
      2: run(pose('me'), side(seq(move('bumstead', [[-7.4, K, 25], [-2, 0, 30], [8.4, K, 36]]), hide('bumstead')))),
      3: { each: [[act('schreber', 'lookAround')], [act('schreber', 'turnLook')]] },
    }),
  }),

  'bathhouse/baths': sc => {
    const B = sc.beats;
    return {
      ...beats(sc, {
        0: cut({ fade: 1, dur: 0 }, place('b1', [-6.2, 0, 3.5, 0.3]), place('b2', [-5.6, 0, -1.5, 0.2]),
          cam(shot([-2.5, 1.2, 3.8], [-1, 4.5, -6], { to: [-1.2, 1.5, 3.6], at2: [3.6, 0.6, -1.8], dur: 7, fov: 62, ap: 0 })), { fade: 0, dur: 1.5 },
          side(seq(move('b1', 'hallIn'), hide('b1'))), side(seq(move('b2', 'hallIn', { speed: 1.8 }), hide('b2'))), 1.5,
          talk('closing', { 1: [after(2.6, cam(afloat(1.0, 2.2, { y: 0.35, fov: 40 })))] }), 0.6),
        2: cut(hide(['b1', 'b2']), place('me', VIEW.hide, { pose: 'nervous' }), show('hand', [5.0, 0, 3.0, Math.PI]),
          cam(shot([2.4, 0.25, -2.4], [5.2, 1.0, 1.2], { to: [2.7, 0.25, -2.4], at2: [HX, 1.1, HZ], dur: 4, fov: 46, ap: 0.3 })),
          move('hand', 'edge', { speed: 1.6 }), turn('hand', 'schreber'),
          talk('arrive', {
            1: [lord('ms', { up: -0.9, d: 2.4, fov: 44 }), sfx('sting', null, 0.5)],
            2: [pair(), act('hand', 'shake'), after(3.2, cam(spy))],
            3: [afloat(1.2, 1.2), act('schreber', 'startle')],
            4: lord('cu', { up: -0.35 }),
            5: [afloat(1.9, 1.3, { y: 0.7 }), act('schreber', 'shake')],
            6: [overWater, pose('hand', 'command')],
          }),
          pose('hand'), hold('hand', 'syringe'), upper('hand', 'holdUp'),
          talk('syringe', {
            1: [lord('mcu', { abs: -1.0, up: -0.2, push: 0.15 }), after(3.4, cam(peeper))],
            2: [afloat(1.1, 1.1, { y: 0.5, roll: 0.07, push: 0.2 }), { actor: ['schreber', { tremble: 0.5 }] }, act('schreber', 'recoil')],
          }), upper('hand'), { actor: ['schreber', { tremble: 0 }] }, pose('me')),
        5: cut(place('me', [10.05, 0, -2.0, Math.PI / 2], { pose: 'kneel' }), cam(shot([11.3, 1.5, -0.6], [10.4, 0.8, -2.0], { fov: 44, ap: 0.4 })),
          act('me', 'reach'), sfx('latch'), all(set('bag', 1, 0.6), 1.0), show('case'), sfx('cloth'),
          talk('bag', { 1: [shot([10.15, 1.05, -1.45], [10.6, 0.5, -1.72], { to: [10.3, 0.9, -1.55], dur: 5, fov: 40, ap: 0.7 })] }), 0.8,
          B[5].cmds[3], hold('hand'), pose('me')),
        7: cut(hide('wall'), place('me', VIEW.hide2, { pose: 'crouch' }), place('hand', 'edge'), turn('hand', 'schreber'),
          talk('stray', {
            1: grille(34),
            2: [afloat(1.3, 1.3), act('schreber', 'shake')],
            3: afloat(2.0, 1.6, { y: 0.9, fov: 40 }),
            4: [lord('cu', { abs: -1.3, up: -0.3, push: 0.2, roll: -0.06 }), music('dread')],
            5: [afloat(1.1, 1.0, { y: 0.15, push: 0.15 }), act('schreber', 'gasp'), after(2.4, cam(shot([10.9, 1.2, -6.2], [9.7, 0.95, -7.15], { to: [10.75, 1.17, -6.32], dur: 3, fov: 34, ap: 0.6 })))],
          }), B[7].cmds[3],
          talk('template', {
            1: [pair({ pos: [2.2, 0.5, -4.4], to: [2.6, 0.5, -4.0] }), act('hand', 'point')],
            2: [afloat(1.9, 1.3), act('schreber', 'nod')],
            3: [lord('cu', { abs: -1.9, up: -0.25, push: 0.2 })],
            4: [grille(30), after(3, cam(shot([0.5, 2.6, -6.5], [0, 3.3, -12], { to: [0.3, 2.9, -8.5], dur: 4, fov: 30, ap: 0.4 }))), sfx('clockTick')],
          })),
        8: cut(place('me', [10.1, 0, -7.0, 2.8], { pose: null }), cam(shot([11.6, 0.6, -8.0], [10.3, 0.35, -7.5], { fov: 46, ap: 0.5 })),
          act('me', 'stumble'), sfx('bucket', 'bucket', 0.8), all(set('bucket', 1, 0.3), 0.8), shake(0.2), music('tension'),
          talk('bucket:1', { 1: [on('me', 'cu', { abs: 2.2, exact: true, d: 1.1 }), mood('me', 'fear'), after(0.9, face('hand', 'grille'), cam(shot([8.6, 1.6, -6.0], [HX, 1.6, HZ], { fov: 22, fov2: 18, dur: 2, ap: 0.6 })))] }), 1.0, mood('me', 'calm')),
        10: cut({ control: 'schreber' }, hide('john'), turn('hand', 'schreber'), cam(overWater),
          pose('hand', 'tunePush'), strain('hand', 1), sfx('tunePush'),
          cam(shot([2.0, 1.1, -3.6], [5.0, 1.3, -2.6], { to: [2.3, 1.2, -3.5], dur: 3, fov: 55, ap: 0.3 })),
          fx('ripple', LADDER), sfx('creak', LADDER), set('ladder', 1, 1.6, { ease: 'linear' }), hide('ladder'), sfx('glassDust', LADDER), strain('hand', 0), pose('hand'),
          talk('bucket:2', { 1: [lord('mcu', { up: -0.7, push: 0.15 }), after(2.8, cam(afloat(1.2, 1.4, { y: 1.0 })))] }),
          cam(shot([1.0, 0.4, 0.6], [4.6, 0.8, -1.4], { to: [-1.5, 2.2, 2.0], at2: [SX, 0.2, SZ], dur: 5, fov: 50, ap: 0.1 })),
          side(seq(move('hand', 'hallIn', { speed: 2.5 }), hide('hand'))), 2.5, { fade: 1, dur: 1 }),
      }),
    };
  },
};
