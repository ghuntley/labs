// Staging in the Limbo Room.
import { cam, sfx, act, place, hold, walk, seq, all, say } from '../../../core/dsl.js';
import { edit, shot, resume, cuts } from '../stage.js';
import { CLUB } from '../club.js';

const [x, z] = CLUB.stage, y = CLUB.y + 1.57;
// P(right, up, out) from the singer's face
const P = (r, u, o) => [x + 0.06 + r, y + u, z + o];
const face1 = shot(P(0.45, 0.02, 1.2), P(0, -0.1, 0), 32, { to: P(0.3, 0, 1.7), dur: 6, ap: 0.6 });
const band = shot(P(0.5, -0.25, 4.2), P(0.2, -0.3, -0.4), 38, { to: P(-0.3, -0.2, 3.6), dur: 6, ap: 0.35 });
const behind = shot(P(-0.2, 0.1, -1.8), [x - 0.8, 1.75, 6], 46, { to: P(-0.1, 0.08, -1.5), dur: 6, ap: 0.4 });
const profile = shot(P(1.1, -0.12, 1.1), P(-0.15, -0.1, -0.1), 34, { to: P(0.8, -0.1, 1.3), dur: 6, ap: 0.6 });
const overTables = shot([1.3, 1.3, 1.4], P(0, -0.4, 0), 30, { to: [0.9, 1.3, 1.0], dur: 6, ap: 0.5 });
// Emma and the waitress face each other across the passage behind the stage.
const em = [10.75, 0, -6.9, -1.0], wt = [9.75, 0, -6.3, Math.PI - 1.0];
const pair = shot([10.3, 1.5, -4.0], [10.25, 1.35, -6.6], 40, { push: 0.3, ap: 0.25 });

export default {
  'limbo/club': edit(e => {
    e.cast({ p1: ['man', 't0_0', 'sitTable'], p3: ['man3', 't3_0', 'sitSlump'], p5: ['woman2', 't2_1', 'sit'] });
    e.swap({ cam: 'wide' }, [cam(face1), 1.2]);
    e.cover('song', { 1: cuts([2.4, band], [6, behind]) });
    e.set('rhythm', { cam: 'singer', sfx: 'beat', cues: [[0.25, cam(profile)], [0.45, cam(overTables)], [0.65, cam(shot(P(-2.0, -0.9, 2.2), P(0.2, -0.2, -0.3), 42, { to: P(-1.5, -0.8, 2.0), dur: 5, ap: 0.4, roll: 0.05 }))], [0.82, cam(shot(P(-0.6, 0, 1.6), P(0, -0.1, 0), 32, { to: P(-0.4, 0, 1.2), dur: 4, ap: 0.6 }))]] });
    e.swap({ sfx: 'found' }, [cam(band), sfx('applause'), act('me', 'nod'), 1.6]);
    e.swap({ place: ['waitress', 'waitress'] }, [place('me', [10.0, 0, -7.0, 0.3]), place('waitress', [11.0, 0, -5.3, -2.6]), cam(shot([9.0, 1.6, -4.2], [10.5, 1.35, -6.2], 46, { push: 0.3 })), hold('waitress', 'card')]);
    e.with({ cam: { dist: 2.4 } }); e.set(3, { pre: [resume(0.1, 0)] });
    e.after({ fade: 0 }, 1.4);
    e.item('waitress', c => [place('me', em), place('waitress', wt), cam(pair),
      say('card:1'), act('waitress', 'give'), cam(shot([11.2, 1.55, -5.9], [9.75, 1.47, -6.3], 34, { ap: 0.5 })),
      all(say('card:2'), seq(1.2, hold('waitress'), hold('me', 'card'), 0.8, sfx('paper', null, 0.5), { vision: 'a1card', inset: true }, 1.6)),
      { vision: null }, hold('waitress'), hold('me', 'card'), cam(shot([10.0, 1.58, -5.7], [10.75, 1.5, -6.9], 34, { ap: 0.5 })), say('card:3'),
      ...c.filter(x => x?.clue), hold('me')]);
    e.set('go', { pre: [resume(-0.3, 0.3), walk('waitress', [6.2, 0, -2.5])] });
  }),
};
