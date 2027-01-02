import { restage, cmds, walk, place, face, pose, cam, set, fadeIn, fadeOut, act, shot, close, look2 } from '../stage.js';

const EZ = -99;
// Faces against open sky, from a little below.
const sky = (id, from, o = {}) => close(id, { from, ang: 0.45, dist: 1.05, up: -0.22, drop: 0.08, fov: 36, ap: 0.5, push: 0.08, ...o });
const backs = shot([0, 1.6, EZ + 5], [0, 1.25, EZ + 1], { to: [0, 1.6, EZ + 4.4], dur: 8, fov: 40, ap: 0.2 });

export default {
  'dawn/pier': s => restage(s, {
    set: { cam: { dist: 4.2, h: 1.7 }, cast: { anna: ['anna', [0.7, 0, EZ + 0.75, Math.PI], 'leanRail'] } },
    beats: {
      0: cmds({ fade: 1, dur: 0, color: 0xfff4e0 }, cam(shot([0.4, 2.0, -4], [0, 1.0, -80], { to: [0.2, 1.8, -9], dur: 7, fov: 48, ap: 0 })), walk('me', [0, 0, -20], { speed: 1.2 }), fadeIn(3), 1.5,
        cam(shot([1.0, 2.6, -24], [0, 9, 20], { to: [0.8, 3.2, -27], dur: 5, fov: 60, ap: 0 })), 3, place('me', [0, 0, -22, Math.PI])),
      2: cmds(place('me', 'meet'), pose('anna'), face('anna', Math.PI), face('me', Math.PI), cam(backs), 2, 'meet:1-2', look2('me', 'anna'), 'meet:3-6'),
      3: cmds(cam(shot([0.3, 1.6, EZ + 9], [0, 1.3, EZ], { to: [0.2, 1.7, EZ + 11], dur: 6, fov: 45 })), walk('anna', [0.5, 0, EZ + 14], { gait: 'walkSlow' }), walk('me', [-0.5, 0, EZ + 14], { gait: 'walkSlow' }), 4.5,
        set('late', 1, 0), place('anna', [0.4, 0, EZ + 12, 0]), place('me', [-0.4, 0, EZ + 13, 0]), walk('anna', [0.4, 0, EZ + 40], { gait: 'walkSlow' }), walk('me', [-0.4, 0, EZ + 41], { gait: 'walkSlow' }),
        cam('end'), 9, fadeOut(3.5)),
    },
    say: {
      meet: {
        1: shot([2.8, 1.45, EZ + 0.6], [0.7, 1.45, EZ + 0.9], { to: [2.5, 1.45, EZ + 0.6], dur: 5, fov: 36, ap: 0.4 }),
        2: shot([-2.8, 1.6, EZ + 0.8], [-0.6, 1.62, EZ + 1.2], { to: [-2.5, 1.6, EZ + 0.85], dur: 5, fov: 36, ap: 0.4 }),
        3: [sky('anna', 'me', { ang: 0.5, dist: 1.2 }), act('anna', 'nod')],
        4: sky('me', 'anna', { ang: -0.5 }),
        5: sky('anna', 'me', { ang: 0.4, dist: 0.95 }),
        6: sky('me', 'anna', { ang: -0.4, dist: 0.95, push: 0.12 }),
      },
    },
  }),
};
