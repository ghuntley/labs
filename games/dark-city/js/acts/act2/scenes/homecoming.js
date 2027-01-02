import { cut, walk, move, place, face, look, pose, act, hold, show, hide, set, sfx, fx, music, all, seq, side, fadeOut, fadeIn, shake, post } from '../../../core/dsl.js';
import { on, ots, two, shot, push, cam, talk, direct, beats, items, after, turn, mood, upper } from '../lib/stage.js';
import { STREET } from '../sets/home.js';

// At the kitchen table John sits facing south and Emma stands across from him.
const EM = [-1.35, 0, -0.15, -2.95];
const jSit = (s = 'mcu', o = {}) => on('me', s, { abs: 0.55, exact: true, ...o });
const eStand = (s = 'mcu', o = {}) => on('emma', s, { abs: 2.95, exact: true, up: -0.3, ...o });
const table2 = (o = {}) => shot([1.3, 1.35, -0.3], [-1.6, 1.05, -1.1], { to: [0.9, 1.3, -0.4], dur: 8, fov: 46, ap: 0.3, ...o });
// Standing in the middle of the room, the camera stays to the south of them.
const J2 = [0.35, 0, 0.7, -1.57], E2 = [-0.85, 0, 0.7, 1.57];
const john = (s = 'mcu', o = {}) => on('me', s, { abs: -1.2, exact: true, ...o });
const emma = (s = 'mcu', o = {}) => on('emma', s, { abs: 1.2, exact: true, ...o });
const both = (o = {}) => two('emma', 'me', { a: -1.57, d: 2.5, drop: 0.25, ...o });
const [cx, cy, cz] = STREET.car;

export default {
  'homecoming/home': sc => {
    const B = sc.beats;
    return beats(direct(sc, {
      sorry: { 1: [jSit('cu', { push: 0.12 }), act('me', 'sigh')], 2: [eStand('cu', { push: 0.12 }), act('emma', 'sigh')] },
      doubt2: { 1: [jSit('mcu', { abs: 0.8 }), act('me', 'shake')], 2: [table2(), act('emma', 'shrug')] },
      police: {
        1: [emma('mcu'), pose('emma', 'nervous')],
        2: [john('mcu'), act('me', 'shrug')],
        3: [both({ a: -1.3, d: 2.6 }), pose('emma'), look('me', [0, 0.5, 2])],
        4: [emma('cu'), act('emma', 'shake')],
        5: [look('me', null), ots('me', 'emma', { s: 1 }), after(3.5, cam(john('cu', { push: 0.15 })))],
        6: [john('cu', { abs: -1.3, up: -0.15, push: 0.15 }), act('me', 'shake')],
        7: [emma('cu', { push: 0.15, dur: 4 })],
        8: [both({ a: -1.7, d: 2.4, push: 0.15 })],
      },
    }), {
      0: cut({ fade: 1, dur: 0 }, place('me', [1.5, 0, 3.0, Math.PI]), cam(shot([-2.6, 1.5, 0.6], [1.2, 1.3, 2.6], { to: [-2.3, 1.5, 0.4], at2: [0.6, 1.3, 1.6], dur: 6, fov: 48, ap: 0.3 })),
        sfx('keys'), sfx('doorClose'), fadeIn(1.0), walk('me', [0.9, 0, 1.7], { speed: 0.8, yaw: -2.6 }), 0.8, act('me', 'lookAround'),
        talk('keys', { 1: [after(1.6, cam(shot([2.8, 2.2, 2.6], [-1.6, 1.0, -1.4], { to: [2.4, 2.0, 2.2], dur: 5, fov: 55, ap: 0.1 })))] }), 1.2),
      1: b => items(b, {
        0: it => ({ ...it, cmds: [place('me', [2.95, 0, 2.75, 2.1]), talk('photo', { 1: [shot([3.0, 1.2, 2.08], [3.62, 1.07, 2.25], { to: [3.15, 1.16, 2.12], dur: 5, fov: 36, ap: 0.7, face: false }), after(1.8, cam(on('me', 'cu', { abs: 1.75, exact: true, d: 0.9, up: -0.2 })))] }), it.cmds[2]] }),
        1: it => ({ ...it, cmds: [place('me', [-1.9, 0, 2.0, 0.4]), cam(shot([-0.6, 1.7, 1.9], [-1.2, 1.72, 3.5], { to: [-1.15, 1.72, 2.75], dur: 4, fov: 44, ap: 0.5 })), 3.2, it.cmds[0]] }),
      }),
      2: cut(fadeOut(0.6), place('me', 'seatA', { pose: 'sitTable' }), show('emma'), cam(shot([0.6, 1.45, -2.4], [-3.6, 1.3, 1.3], { fov: 40, ap: 0.4 })), fadeIn(0.6),
        sfx('creak', 'bath', 0.5), move('emma', 'bathOut'), turn('emma', 'me'), act('emma', 'gasp'), music('romance'),
        talk('arrive', {
          1: [on('emma', 'mcu', { to: 'me', a: -0.3, push: 0.15, dur: 2 })],
          2: [table2({ pos: [1.6, 1.6, 1.6], to: [1.2, 1.5, 1.2], at: [-1.8, 1.1, -0.6] }), walk('emma', EM, { speed: 1.4, yaw: EM[3] })],
          3: [place('emma', EM), eStand('mcu', { abs: 2.85 }), pose('emma', 'talkAngry')],
          4: [pose('emma', 'armsCrossed'), jSit('mcu'), hold('me', 'key'), act('me', 'give')],
          5: [hold('me'), jSit('cu', { abs: 0.4, push: 0.12 })],
          6: [pose('emma'), eStand('cu', { push: 0.15 }), act('emma', 'sigh')],
        })),
      3: { cam: eStand('cu', { abs: 2.9, side: 0.15 }) },
      4: cut(hold('emma', 'card'),
        talk('card:1-2', {
          1: [table2(), act('emma', 'give')],
          2: [hold('emma'), show('card'), eStand('mcu', { abs: 3.05 })],
        }), cam(shot([-1.55, 1.1, -1.12], [-1.6, 0.78, -1.3], { to: [-1.57, 1.0, -1.18], dur: 3, fov: 32, ap: 0.6, face: false })), 1.2,
        talk('card:3', { 1: jSit('cu', { push: 0.1 }) }), B[4].cmds[1],
        fadeOut(0.4), pose('me'), place('me', J2), place('emma', E2), cam(both({ d: 2.9 })), fadeIn(0.5),
        talk('nightmare', {
          1: [both({ d: 2.9, push: 0.15 }), act('me', 'sigh')],
          2: [ots('me', 'emma', { s: 1 }), act('me', 'shrug')],
          3: [emma('cu', { push: 0.18, dur: 5 }), look('emma', [0, 0.6, 1.5]), after(2.2, look('emma', null)), after(3.4, cam(john('cu', { push: 0.1 })))],
        }), look('emma', null)),
      6: cut(place('me', [-0.5, 0, 0.7, -1.57], { pose: 'embrace' }), pose('emma', 'embrace'),
        cam({ fn: (g, t) => { const a = -0.9 + t * 0.25, d = 2.1; return { pos: [-0.67 + Math.sin(a) * d, 1.55, 0.7 + Math.cos(a) * d], at: [-0.67, 1.45, 0.7], fov: 40, ap: 0.6 }; } }), 2.6,
        show('car'), look('me', [cx, cy, cz]), act('me', 'turnLook'), 0.6,
        pose('me'), pose('emma'), look('me', null), place('me', 'window'), place('emma', [-0.05, 0, -2.2, -2.2]), music('tension'),
        talk('car', {
          1: [shot([-2.6, 1.6, -1.6], [-0.5, 1.5, -2.6], { to: [-2.4, 1.6, -1.7], dur: 4, fov: 46, ap: 0.4 })],
          2: [shot([-0.6, 1.6, -3.9], [cx, cy + 0.6, cz], { fov: 46, fov2: 34, dur: 4, ap: 0.1, face: false })],
          3: [on('emma', 'mcu', { abs: -2.0, exact: true, d: 1.3, push: 0.15 }), mood('emma', 'anxious'), act('emma', 'gasp')],
        })),
    });
  },
};
