// Staging in the sixth floor corridor.
import { cam, set, ease, sfx, act, place, walk, show, over, fadeOut } from '../../../core/dsl.js';
import { edit, shot, handheld } from '../stage.js';
import { HALL } from '../corridor.js';

const Z0 = HALL.Z0;
export default {
  'waking/corridor': edit(e => {
    e.beat(0).cmds = [
      place('me', [-0.3, 0, 5.6, Math.PI]), set('d614leaf', 0, 0), cam(shot([-0.7, 1.7, 6.75], [-1.33, 1.68, 6.5], 30, { ap: 0.5, push: 0.12, dur: 2 })), 1.1, place('me', 'start'),
      cam(shot([0.75, 1.6, 5.2], [-0.4, 1.6, 6.3], 36, { ap: 0.5 })), sfx('doorClose', null, 0.5), 0.3,
      sfx('elevator', [0, 1.5, Z0]), act('me', 'startle'), over('corridor:1'), 1.0,
      cam(shot([0.35, 1.75, 7.6], [0, 1.4, Z0], 30, { push: 1.0, dur: 4 })), 1.6,
      show(['hand', 'wall', 'quick', 'sleep']), cam('lift'), sfx('deskBell', [0, 2, Z0], 0.6), 0.4, sfx('door', [0, 1, Z0]), ease('spill', 1, 1.0), set('gate', 1, 1.1),
      walk('hand', [-0.1, 0, -10.5], { gait: 'walkSlow', direct: true }), walk('sleep', [0.5, 0, -10.0], { gait: 'walk', direct: true }), 0.5,
      walk('wall', [-0.6, 0, -11.6], { gait: 'walkSlow', direct: true }), walk('quick', [0.6, 0, -11.8], { gait: 'walkSlow', direct: true }), 1.2, cam(shot([-0.6, 0.7, -7.6], [0, 1.5, -12], 40, { roll: 0.06, push: 0.4, dur: 3 })), 1.8,
      cam(handheld(shot([0.3, 1.7, 5.2], [-0.4, 1.66, 6.3], 30, { ap: 0.5, roll: 0.07 }))), { mood: ['me', 'fear'] }, 0.9];
    e.set('chase', { via: ['stairDoorAt', 'landing'], r: 1.1, speed: 3.6,
      then: [cam(shot([9.6, -0.6, HALL.SZ + 0.6], [5.5, -0.3, HALL.SZ - 0.6], 50, { roll: -0.08 })), place('me', [5.2, -0.6, HALL.SZ - 0.6, Math.PI / 2]), walk('me', [9.2, -2.6, HALL.SZ - 0.4], { gait: 'run', direct: true }),
        place('hand', [2.2, 0, HALL.SZ, Math.PI / 2]), walk('hand', [3.9, 0, HALL.SZ - 0.5], { gait: 'walkSlow', direct: true }), 1.0, fadeOut(0.6)] });
  }),
};
