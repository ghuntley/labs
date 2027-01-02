// Staging on the waterfront.
import { cam, sfx, fx, act, place, hold, show, hide, shift, walk } from '../../../core/dsl.js';
import { edit, shot, cuts } from '../stage.js';
import { QUAY } from '../bridge.js';

const [rx, rz] = QUAY.rail, D = QUAY.drop;
export default {
  'lobby/bridge': edit((e, s) => {
    s.secrets = s.secrets.map(q => ({ ...q, at: [-0.2, 0, 6] }));
    e.beat(0).cmds = [cam('wide'), walk('me', [QUAY.start[0], 0, QUAY.start[1] - 5]), 3.6];
    e.set('go', { via: [[-1.1, 0, -11]] });
    e.cover('river', { 1: cuts([2.2, shot([7.5, 0.4, rz + 2.5], [rx - 0.5, 1.3, rz], 40, { push: 0.5, dur: 3 })], [5, shot([rx + 1.3, 1.65, rz + 0.6], [rx, 1.64, rz], 32, { ap: 0.5 })]) });
    e.set('tune', { cam: shot([rx - 2.2, 1.8, rz + 1.6], [rx + 3, 0.6, rz - 0.5], 46, { push: 0.3, dur: 2 }) });
    e.beat(4).cmds = [place('me', 'rail'), cam(shot([rx - 1.5, 1.3, rz - 3.2], [rx + 0.8, 1.2, rz], 46)), act('me', 'throw'), 0.35, hold('me'), show('suitcase'), sfx('whoosh'),
      cam('drop'), shift('suitcase', D, 1.1, { ease: 'in', arc: 1.2 }), hide('suitcase'), fx('splash', D, 2), sfx('splash'), 1.8,
      cam(shot([rx + 1.5, 1.5, rz - 0.7], [rx, 1.6, rz], 34, { ap: 0.5, push: 0.2, dur: 3 })), { mood: ['me', 'weary'] }, 1.8];
  }),
};
