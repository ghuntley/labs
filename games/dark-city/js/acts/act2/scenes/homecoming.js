import { cut, walk, move, place, look, pose, act, hold, show, hide, set, sfx, fx, music, all, seq, fadeOut, fadeIn, shake, debris } from '../../../core/dsl.js';
import { on, ots, two, shot, cam, talk, direct, beats, items, after, turn, mood } from '../lib/stage.js';
import { STREET } from '../sets/home.js';
import { TOP, ROUTE, DOORWAY } from '../sets/stairwell.js';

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

// On the top landing Bumstead comes out of the corridor to the east.
const T = (x, y, z) => [x, TOP + y, z];
const cop = (s = 'mcu', o = {}) => on('bumstead', s, { abs: -2.0, exact: true, ...o });
const quarry = (s = 'mcu', o = {}) => on('me', s, { abs: 2.0, exact: true, ...o });
const wife = (s = 'mcu', o = {}) => on('emma', s, { abs: 2.1, exact: true, ...o });
const [dx, , dz] = DOORWAY, SPOT = [dx + 0.2, 1.2, dz];
const wallCam = (o = {}) => shot([dx + 3.9, 1.6, dz + 0.9], [dx, 1.2, dz - 0.1], { fov: 52, ap: 0.2, ...o });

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

  'homecoming/stairs': sc => {
    const B = sc.beats;
    return {
      ...beats(sc, {
        0: cut(place('me', [0.6, TOP, 2.2, 1.7], { pose: 'handsUp' }), place('emma', [0.3, TOP, 1.3, 1.4]), place('bumstead', [4.6, TOP, 1.9, -1.57], { pose: 'aim' }),
          cam(shot(T(-2.2, 1.8, 3.0), T(3.5, 1.3, 1.7), { to: T(-1.8, 1.75, 2.9), dur: 4, fov: 46, ap: 0.3 })), walk('bumstead', [3.3, TOP, 1.9], { speed: 1.2, yaw: -1.57, pose: 'aim' }),
          talk('halt:1-8', {
            1: [after(1.2, cam(cop('mcu', { up: -0.2 })))],
            2: [place('bumstead', [3.3, TOP, 1.9, -1.57], { pose: 'aim' }), place('emma', [1.4, TOP, 1.4, 1.35]), wife('mcu'), act('emma', 'give')],
            3: [cop('mcu', { abs: -1.9, d: 1.5 }), act('bumstead', 'point')],
            4: [quarry('mcu')],
            5: [shot(T(-1.6, 2.3, 0.4), T(2.2, 1.2, 2.0), { to: T(-1.2, 2.2, 0.6), dur: 5, fov: 50, ap: 0.2 })],
            6: [quarry('cu', { push: 0.12 }), act('me', 'shake')],
            7: [cop('cu', { push: 0.1 })],
            8: [quarry('cu', { abs: 1.3, push: 0.2, roll: 0.05, dur: 5 }), { actor: ['me', { tremble: 0.4 }] }],
          }), pose('me'), { actor: ['me', { tremble: 0 }] },
          talk('halt:9-10', {
            1: [ots('me', 'bumstead', { s: -1 }), act('me', 'shrug')],
            2: [place('emma', [2.2, TOP, 1.7, 1.45]), shot(T(4.8, 1.8, 1.2), T(1.8, 1.4, 1.9), { to: T(4.6, 1.75, 1.3), dur: 3, fov: 46, ap: 0.4 })],
          }),
          cam(shot(T(1.6, 1.3, 3.1), T(2.9, 1.3, 1.9), { fov: 52, roll: -0.08, ap: 0.3 })), place('emma', [2.7, TOP, 1.85, 1.57]), act('emma', 'shove'), pose('bumstead'), act('bumstead', 'stumble'), sfx('punch', 'bumstead', 0.5), shake(0.25),
          talk('halt:11', { 1: [music('chase'), turn('emma', -2.2), wife('cu', { abs: -1.9, d: 1.0, roll: 0.08 }), walk('me', [1.8, TOP, 0.3], { gait: 'run', speed: 4 })] }),
          place('me', [1.8, TOP - 0.8, -1.6, Math.PI]), place('emma', [1.2, TOP, 2.8, 2.4]), place('bumstead', [2.4, TOP, 1.6, -2.9]),
          cam(shot(T(0.2, 2.6, -3.6), T(1.8, -0.4, -1.6), { fov: 60, roll: 0.2, ap: 0 })), walk('me', [1.8, TOP - 2.2, -5.0], { gait: 'run', speed: 4.5 }), 0.5,
          talk('halt:12', { 1: [cop('mcu', { abs: -2.5 }), act('bumstead', 'sigh')] }),
          place('me', [1.8, TOP - 1.5, -3.0, Math.PI]), place('bumstead', [2.6, TOP, 1.6, -2.6])),
        1: { via: ROUTE, r: 1.8, dy: 1.5, speed: 3.8 },
        2: cut(place('me', 'store'), place('bumstead', 'l2'), cam(shot([dx + 0.6, 1.9, dz - 1.2], [dx + 3.5, 1.2, dz + 0.3], { to: [dx + 0.8, 1.8, dz - 1.0], dur: 4, fov: 55, ap: 0.3, roll: 0.06 })),
          act('me', 'lookAround'), mood('me', 'panic'), talk('dead:1', { 1: [on('me', 'mcu', { abs: -1.1, exact: true, d: 1.5, push: 0.15 })] })),
        3: { drive: 'strain', scale: 0.8, steps: [[fx('grit', SPOT, 0.6), sfx('grind', SPOT, 0.4)], [fx('dust', SPOT, 0.8, { normal: [1, 0, 0] }), sfx('groan', SPOT, 0.5)], [fx('pulse', SPOT, 0.6), debris(SPOT, 'brick', 6, 0.08)]] },
        4: cut(place('me', [dx + 2.3, 0, dz - 0.75, -1.9]), set('strain', 0, 0.1), cam(wallCam({ to: [dx + 3.5, 1.5, dz + 0.8], dur: 4 })),
          show(['exitdoor', 'exitglow']), sfx('grind'), sfx('transform', SPOT, 0.8), shake(0.35), pose('me', 'tune'),
          all(set('form', 1, 3.2, { ease: 'linear' }), seq(0.3, fx('dust', SPOT, 0.7, { normal: [1, 0, 0] }), debris(SPOT, 'brick', 8, 0.08), 0.9, sfx('rise', SPOT, 0.7), fx('riseDust', [dx + 0.3, 0, dz], 0.6), 1.2, sfx('settle', SPOT), fx('grit', SPOT, 0.8))),
          pose('me'), mood('me', 'awe'),
          talk('door', { 1: [on('me', 'cu', { abs: -1.3, exact: true, d: 1.1, push: 0.12 })] }),
          cam(wallCam({ pos: [dx + 3.6, 1.4, dz + 0.7], to: [dx + 3.1, 1.4, dz + 0.5], dur: 3 })), sfx('door'), set('exitdoor', 1, 0.8), B[4].cmds[7]),
        5: b => ({ ...b, then: [hide('me'), show('cardDrop'), { control: null }, cam(wallCam({ pos: [dx + 3.8, 1.6, dz - 0.8] })),
          sfx('doorClose'), set('exitdoor', 0, 0.3), sfx('grind', SPOT, 0.7), all(set('form', 0, 1.4, { ease: 'linear' }), seq(0.8, fx('dust', SPOT, 1, { normal: [1, 0, 0] }), sfx('thud', SPOT))), hide(['exitdoor', 'exitglow']),
          cam(shot([dx + 0.5, 2.3, dz + 1.4], [dx + 4.5, 1.2, dz], { fov: 55, ap: 0.2 })), place('bumstead', 'storeIn', { pose: 'aim' }), move('bumstead', 'store', { speed: 2.5 }), pose('bumstead'), act('bumstead', 'lookAround'),
          talk('empty:1', { 1: [on('bumstead', 'mcu', { abs: -1.2, exact: true })] }),
          cam(shot([-5.2, 0.6, 2.8], [-6.1, 0.6, 1.6], { fov: 46, ap: 0.4 })), act('bumstead', 'pickUp', { dur: 0.8 }), hide('cardDrop'), hold('bumstead', 'card'),
          talk('empty:2', { 1: [on('bumstead', 'cu', { abs: -1.1, exact: true, up: -0.1, push: 0.15 })] }), 0.6] }),
      }),
      init: [],
    };
  },
};
