import { board } from '../../../story/kit.js';
import { restage, cmds, walk, place, face, look, pose, act, cam, set, shift, sfx, amb, clue, shake, music, all, seq, shot, close, mid, look2, mood, unfollow, followMe, route } from '../stage.js';
import { wayX } from '../outskirts.js';

const N = Math.PI;
const on = (dx, z, yaw = N) => [wayX(z) + dx, 0, z, yaw];
// Should anyone reach the slabs before they have moved, they give way at once.
const giveWay = g => { g.things.shift.tick = (t, dt) => { if (t.v < 1 && g.me && g.me.p[2] < -16) t.v = Math.min(1, t.v + dt * 0.6); }; };

const speed = v => ({ prop: ['car', { speed: v }] });
const flee = g => { const a = g.actor('schreber'); if (g.fast) return; g.moveTo(a, 'run2', { speed: 3.0, gait: 'run' }); };

export default {
  'syringe/bridge': s => restage(s, {
    set: { init: [shift('car', [-1.6, 0, -26], 0, { yaw: 0 }), board('bumstead'), board('me', 'pass'), board('schreber', 'back'), mood('schreber', 'anxious')] },
    beats: {
      0: cmds(cam('main'), speed(9), all(shift('car', [-1.6, 0, 4], 4.2, { ease: 'out', yaw: 0.12 }), seq(2.6, sfx('brakes'), speed(2))), speed(0),
        cam(shot([3.8, 0.9, 11], [-1.6, 1.1, 4.5], { to: [3.4, 1.0, 10.4], dur: 4, fov: 45 })), sfx('carDoor'), place('bumstead', 'b1'), place('me', 'start'), 0.5, sfx('carDoor'), place('schreber', 's1'),
        walk('bumstead', [-0.6, 0, 7.5], { speed: 1.3 }), walk('me', [-3.0, 0, 7.2], { speed: 1.2 }), act('schreber', 'lookAround'), 1.8),
      1: { r: 2.5, pre: [walk('bumstead', 'brink2', { speed: 1.6 }), walk('schreber', [2.2, 0, 6], { speed: 1.0, yaw: 0 })] },
      2: cmds(place('bumstead', 'brink2'), place('me', 'brink'), place('schreber', [2.2, 0, 6, 0]), cam(shot([2.6, 2.0, 9.5], [-0.5, 0.8, 40], { to: [2.2, 2.8, 11.5], at2: [0, 1.5, 50], dur: 5, fov: 52 })), 2.6, 'bridge:1',
        clue('The missing bridge', 'Where a bridge stood yesterday there is only black water.'),
        cam(shot([6.5, 1.2, 21], [12.5, -1.5, 17.2], { to: [7.5, 0.9, 20.6], dur: 3, fov: 42 })), look('me', [12.5, -1.5, 17]), 1.8, look('me', null),
        cam(shot([3.4, 1.3, 0.5], [2.2, 1.4, 6], { fov: 45, roll: 0.08 })), face('schreber', N), 0.5, sfx('stepGravel'), music('chase'), flee, 1.0, face('me', N)),
      3: { r: 2.4, pre: [flee] },
      4: cmds(place('schreber', [1.5, 0, -16.5, N], { pose: null }), place('me', [1.4, 0, -14.6, N]), place('bumstead', [-1, 0, -6, N]),
        cam(shot([4.6, 1.1, -17.5], [1.5, 1.0, -15.8], { fov: 48, roll: -0.1 })), act('me', 'shove'), 0.25, sfx('bodyFall'), act('schreber', 'stumble'), shake(0.3), 0.5,
        place('schreber', [1.5, 0, -17, 0.2], { pose: 'sitGround' }), place('me', [1.2, 0, -15.9, N + 0.25], { pose: 'crouch' }), music('mystery'),
        walk('bumstead', [0, 0, -12.5], { speed: 2.5 }), 'bridge:2-3', pose('me'), pose('schreber'), act('schreber', 'getUp'), 1.2),
    },
    say: {
      bridge: { 1: close('bumstead', { ang: 0.6, dist: 1.4, up: -0.15, push: 0.12 }),
        2: close('me', { from: 'schreber', ang: 0.55, dist: 1.3, up: -0.35, roll: 0.08 }),
        3: close('schreber', { from: 'me', ang: -0.6, dist: 1.3, up: 0.45, push: 0.12 }) },
    },
  }),

  'edge/outskirts': s => restage(s, {
    set: { me: ['john', on(0.2, 13)], cast: { bumstead: ['bumstead', on(1.0, 15), { follow: 'me' }], schreber: ['schreber', on(-0.8, 17.5), { gait: 'limp' }] },
      secrets: [{ ...s.secrets[0], at: 'false' }], cam: { dist: 3.6 }, init: [giveWay, mood('schreber', 'fear'), mood('me', 'tense')] },
    beats: {
      0: cmds(unfollow('bumstead'), sfx('slosh'), cam(shot([-3.5, 0.2, 28], [0.5, 1.2, 16], { to: [-2.6, 1.0, 25], at2: [0.3, 2.0, 10], dur: 6, fov: 50 })),
        place('me', on(0.3, 17)), place('bumstead', on(1.3, 18.3)), place('schreber', on(-0.9, 19.2)),
        walk('me', on(0.3, 11.5), { speed: 1.4 }), walk('bumstead', on(1.2, 13), { speed: 1.4 }), walk('schreber', on(-0.8, 15.5), { speed: 1.0 }), 4,
        place('me', on(0.3, 11.5, 0.3)), place('bumstead', on(1.2, 12.6, -0.5)), place('schreber', on(-0.8, 14.6, 2.8)), look2('me', 'schreber'), face('bumstead', 'schreber'),
        'far:1', walk('bumstead', on(0.2, 13.8), { speed: 1.3 }), 0.8, 'far:2', act('bumstead', 'push'), 0.6, face('schreber', N), face('me', N), face('bumstead', N), followMe('bumstead', 'schreber')),
      1: { r: 4, pace: 1.3, via: ['m1', 'm1b', 'm2', 'm2b'], each: [
        [sfx('wave', null, 0.3), sfx('grind'), sfx('groan', null, 0.7), shake(0.25), set('shift', 1, 4.5, { ease: 'linear', bg: true })], [],
        [sfx('wave', null, 0.6), amb('sea'), sfx('wind', null, 0.5)]] },
      2: cmds(set('shift', 1, 0), unfollow('schreber', 'bumstead'), place('me', [0.2, 0, -71, N]), place('bumstead', [1.2, 0, -68.5, N]), place('schreber', [-0.9, 0, -67, N]),
        cam('main'), walk('me', [0.2, 0, -75], { speed: 1.1 }), walk('bumstead', [1.5, 0, -73.5], { speed: 1.4 }), walk('schreber', [-1.3, 0, -72.8], { speed: 1.6 }), sfx('wave', null, 0.8), 3.6,
        place('me', [0.2, 0, -75, N]), place('bumstead', [1.5, 0, -73.5, N]), place('schreber', [-1.3, 0, -72.8, N]), look('me', [0, 3, -84]), 'sound', look('me', null)),
      3: { r: 2.2, then: [place('me', [0.1, 0, -82, N]), cam(shot([3.0, 1.3, -78.5], [0, 1.6, -84], { to: [2.4, 1.4, -79.5], dur: 4, fov: 48 })), act('me', 'push'), 0.4,
        set('door', 1, 1.6, { sfx: 'creak', bg: true }), sfx('door'), sfx('wave'), 1.0, route('me', [[0, 0, -88]], { speed: 1.6 }),
        place('bumstead', [-0.2, 0, -79.5, N]), place('schreber', [-1.2, 0, -78.8, N]), route('bumstead', [[0.3, 0, -86]], { speed: 1.8 }), route('schreber', [[-0.3, 0, -85]], { speed: 1.4 }), 2.2] },
    },
    say: {
      far: { 1: [mid('schreber', { from: 'me', ang: 0.5, dist: 2.0, push: 0.15, up: -0.1 }), act('schreber', 'shake')], 2: close('bumstead', { from: 'schreber', ang: -0.45, dist: 1.3, up: -0.2 }) },
      sound: { 1: close('me', { ang: 0.5, dist: 1.2, up: -0.1, push: 0.15, dur: 3 }) },
    },
  }),
};
