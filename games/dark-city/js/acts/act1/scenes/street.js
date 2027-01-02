// Staging in the night street.
import { cam, set, sfx, fx, act, pose, place, face, walk, move, side, over, post, say, debris, shake } from '../../../core/dsl.js';
import { edit, shot, cuts } from '../stage.js';
import { STREET } from '../street.js';

const K = STREET.K, P = (x, y, z) => [x, K + y, z];
const [bx, bz] = STREET.boards;

export default {
  'inspector/names': edit(e => {
    e.beat(0).cmds = [cam('canyon'), sfx('trainPass', [0, 8, -68], 0.6), 3.2, cam(shot(P(-4.2, 1.5, -38.6), P(-10, 1.8, -40), 46, { push: 0.5, dur: 5 })), place('me', [-10.1, K, -40, 1.57]), move('me', [-8.4, K, -39.8], { yaw: 1.2, gait: 'walkSlow' }), act('me', 'lookAround'), 1.0];
    // the sweeper waits near the end of the walk, where his answer is heard
    e.cast({ man: ['sweeper', [-9.6, K, 6.2, 1.2], { pose: 'sweep', hold: 'broom' }] });
    e.set('go', { each: [[over('try1'), act('me', 'shrug')], [over('try2'), act('me', 'wave')], [over('try3'), pose('man'), face('man', 'me'), side(4, pose('man', 'sweep'))]] });
    e.beat(3).cmds = [place('me', [-8.4, K, 10, 1.2]), cam('neon'), 2.6,
      say('try4', { on: { 1: [cam(shot(P(-7.1, 1.62, 10.9), P(-8.4, 1.64, 10), 32, { ap: 0.5, push: 0.2 }))] } }), 0.6];
  }),

  'automat/print': edit(e => {
    const me = [-8.4, K, 9.8, 0.9];
    e.init(place('me', me));
    e.set('tune', { cam: shot(P(-7.0, 1.7, 11.3), P(-8.3, 1.45, 9.9), 38, { ap: 0.45, push: 0.3, dur: 3 }) });
    const clue = e.beat(1).cmds.find(c => c?.clue);
    e.beat(1).cmds = [pose('me', 'examine'), cam(shot(P(-7.5, 1.65, 10.8), P(-8.4, 1.6, 9.8), 32, { ap: 0.5, roll: 0.05 })), post({ warp: 0.5 }, 0.5), fx('spiral', 'me', 0.4), 0.8,
      { vision: 'a1fingers', inset: true }, say('print'), 0.6, { vision: null }, post({ warp: 0 }, 1), clue, pose('me'),
      cam(shot(P(-6.4, 2.6, 12.4), [10, 3.4, 20.5], 46, { push: 0.8, dur: 4, ap: 0.1 })), face('me', 'automat'), 2.2];
    e.beat(2).then = [place('me', [8.9, K, 24.9, 0.7]), cam(shot(P(5.6, 1.55, 26.2), P(9.5, 1.3, 25.7), 46, { ap: 0.15 })), face('may', 'me'), face('me', 'may'), 0.6,
      cam(shot(P(9.0, 1.55, 25.1), P(10.15, 1.52, 26.4), 34, { ap: 0.5 })), act('may', 'nod'), 1.3,
      cam('neon'), place('me', [8.4, K, 20.6, 1.57]), walk('me', [10.3, K, 20.25]), 1.2, sfx('door')];
  }),

  'billboard/below': edit(e => {
    e.with({ me: ['john', [8.2, K, 3.2, -2.1]] });
    e.beat(0).cmds = [cam(shot(P(6.9, 1.4, 2.7), P(8.2, 1.66, 3.2), 34, { ap: 0.5 })), 1.2,
      say('sign', { on: { 1: [cam(cuts([3.5, 'up'], [5, shot([2, 19, -6], [STREET.sign[0], STREET.sign[1], STREET.sign[2]], 40, { push: 1.5, dur: 5 })]))] } }), 0.8];
    e.set('go', { via: [[-9, K, 0]] });
    const hit = [bx, 1.4, bz + 0.3];
    e.set('tune', { at: 'boards', drive: 'boards', r: 5, begin: [over('boards'), place('me', [bx - 0.9, 0, bz + 1.5, 2.6])],
      cam: shot([bx + 2.6, 1.5, bz + 4.2], [bx - 0.2, 1.4, bz + 0.4], 46, { push: 0.5, dur: 5, roll: 0.04 }),
      steps: [[sfx('woodBreak', hit), debris(hit, 'wood', 6), fx('splinters', hit, 1), act('me', 'pry')], [sfx('woodBreak', hit), debris(hit, 'wood', 6), fx('splinters', hit, 1), act('me', 'tear')]],
      then: [set('boards', 1, 0), fx('dust', hit, 1), shake(0.3), cam(shot([bx + 3.4, 1.2, bz + 3.0], [bx, 1.5, bz + 0.3], 46)), 0.6, walk('me', [bx, 0, bz + 0.4]), sfx('door'), 1.2] });
  }),
};
