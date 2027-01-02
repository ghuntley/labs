// Staging in the Limbo Room.
import { cam, sfx, act, face, place, hold, show, hide, walk, seq } from '../../../core/dsl.js';
import { edit, shot, close, cuts } from '../stage.js';
import { CLUB } from '../club.js';

const [x, z] = CLUB.stage, y = CLUB.y + 1.57;
// P(right, up, out) from the singer's face
const P = (r, u, o) => [x + 0.06 + r, y + u, z + o];
const face1 = shot(P(0.45, 0.02, 1.2), P(0, -0.1, 0), 32, { to: P(0.3, 0, 1.7), dur: 6, ap: 0.6 });
const band = shot(P(0.5, -0.25, 4.2), P(0.2, -0.3, -0.4), 38, { to: P(-0.3, -0.2, 3.6), dur: 6, ap: 0.35 });
const behind = shot(P(-0.2, 0.1, -1.8), [x - 0.8, 1.75, 6], 46, { to: P(-0.1, 0.08, -1.5), dur: 6, ap: 0.4 });
const profile = shot(P(1.1, -0.12, 1.1), P(-0.15, -0.1, -0.1), 34, { to: P(0.8, -0.1, 1.3), dur: 6, ap: 0.6 });
const overTables = shot([1.3, 1.3, 1.4], P(0, -0.4, 0), 30, { to: [0.9, 1.3, 1.0], dur: 6, ap: 0.5 });
const [wx, wz] = CLUB.wing;

export default {
  'limbo/club': edit(e => {
    e.cast({ p1: ['man', 't0_0', 'sitTable'], p3: ['man3', 't3_0', 'sitSlump'], p5: ['woman2', 't2_1', 'sit'] });
    e.swap({ cam: 'wide' }, [cam(face1), 1.2]);
    e.cover('song', { 1: cuts([2.4, band], [6, behind]) });
    e.set('rhythm', { cam: 'singer', sfx: 'beat', cues: [[0.25, cam(profile)], [0.45, cam(overTables)], [0.65, cam(shot(P(-2.0, -0.9, 2.2), P(0.2, -0.2, -0.3), 42, { to: P(-1.5, -0.8, 2.0), dur: 5, ap: 0.4, roll: 0.05 }))], [0.82, cam(shot(P(-0.6, 0, 1.6), P(0, -0.1, 0), 32, { to: P(-0.4, 0, 1.2), dur: 4, ap: 0.6 }))]] });
    e.swap({ sfx: 'found' }, [cam(band), sfx('applause'), act('me', 'nod'), 1.6]);
    e.swap({ place: ['waitress', 'waitress'] }, [place('waitress', [CLUB.waitress[0], 0, CLUB.waitress[1], Math.PI - 0.3]), cam(shot([9.6, 1.55, -4.4], [10.6, 1.4, -8], 46, { push: 0.4 })), hold('waitress', 'card')]);
    e.after({ fade: 0 }, 1.4);
    e.item('waitress', c => [place('me', [wx, 0, wz + 0.2, -0.35]), face('waitress', 'me'), ...c, hold('me')]);
    e.swap({ act: ['waitress', 'give'] }, [cam(shot([9.3, 1.55, -5.3], [10.8, 1.45, -7.0], 42)), act('waitress', 'give')]);
    e.drop({ hold: ['me', 'card'] });
    e.cover('card', {
      1: shot([9.3, 1.55, -5.3], [10.8, 1.45, -7.0], 42),
      2: [cuts([2.2, close('waitress', 0.6, { from: 'me', exact: true })], [6, shot([10.8, 1.41, -7.11], [10.75, 1.2, -6.95], 30, { push: 0.04, ap: 0.3, roll: 0.06 })]), seq(1.2, hold('waitress'), hold('me', 'card'), 1.0, hold('me'), show('card'))],
      3: [close('me', -0.5, { from: 'waitress', d: 1.15, exact: true }), hide('card'), hold('me', 'card')],
    });
    e.after('card', hide('card'));
    e.set('go', { pre: [walk('waitress', [6.2, 0, -2.5])] });
  }),
};
