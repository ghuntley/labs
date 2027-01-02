// Staging in the Automat.
import { cam, set, sfx, fx, act, pose, place, face, look, hold, walk, move, side, seq, post, show } from '../../../core/dsl.js';
import { edit, shot, C, on, close, mid, low, ots, two, watch, cuts, handheld } from '../stage.js';
import { AUTO } from '../automat.js';
import { T } from '../tune.js';

const F = AUTO.F, [sx, sy, sz] = AUTO.slot, face2wall = AUTO.yaw + Math.PI;
const stand = (d, side, turn = 0) => { const p = F(d, side, 0); return [p[0], 0, p[2], face2wall + turn]; };
const aisle = shot([0.3, 1.5, 6.8], [0.2, 1.6, -4], 34, { push: 1.2, dur: 10 });

export default {
  'automat/automat': edit((e, s) => {
    s.secrets = s.secrets.map(q => ({ ...q, at: [-1.9, 0, -3.6] }));
    e.cast({ cop: ['cop', 't3_0', 'sitTable'], cop2: ['cop2', 't3_1', 'sitTable'], diner: ['woman2', 't0_1', 'sitTable'], diner2: ['man3', 't1_0', 'sitSlump'] });
    e.set('go', { pre: [side(seq(9, set('refill', 1, 0.5), sfx('latch', 'refill', 0.5), walk('cust', [1.2, 0, 6.5]), 6, set('refill', 0, 0.8)))] }, 0);
    e.before({ place: ['me', 'slotF'] }, cam(shot([-1.2, 1.7, -1.2], [sx, 1.5, sz], 40)));
    e.swap({ place: ['me', 'slotF'] }, place('me', stand(0.8, -0.35, -0.35)));
    e.cover('hello', {
      1: shot(F(1.9, 1.3, 1.6), F(0.4, -0.2, 1.5), 40),
      2: shot(F(0.7, 0.25, sy + 0.05), [sx, sy - 0.03, sz], 36, { ap: 0.5 }),
      3: shot(F(0.3, 0.75, 1.62), F(0.8, -0.35, 1.62), 40, { ap: 0.5 }),
      4: shot(F(2.6, -1.6, 1.3), F(0.3, 0, 1.6), 44),
      5: [shot(F(0.45, -1.5, 1.7), F(0.8, -0.35, 1.6), 38, { ap: 0.5 }), act('me', 'shrug')],
      6: aisle,
    });
    e.cover('locked:1', { 1: shot(F(1.0, 0.9, 1.5), F(0.3, -0.1, 1.45), 42) });
    e.cover('locked:2', { 1: shot(F(0.35, 0.9, 1.45), F(0.75, -0.2, 1.62), 42, { roll: 0.05 }) });
    e.item('slot', c => [place('me', stand(0.75, -0.2, -0.2)), ...c]);
    e.set('tune', b => ({ begin: [place('me', stand(0.95, -0.45, -0.45)), ...b.begin], cam: shot(F(1.5, 0.75, sy + 0.2), F(0.2, -0.1, sy + 0.05), 40, { to: F(0.95, 0.5, sy + 0.1), dur: 5, roll: 0.02, roll2: 0.09, ap: 0.4 }) }));
    e.before({ set: ['slot', 1] }, cam('slot'), set('strain', 1, 0));
    e.after({ set: ['slot', 1] }, set('strain', 0, 1.2, { bg: true }), 0.7);
    e.before('opened', 0.8);
    e.cover('opened', { 1: shot(F(0.5, 0.9, 1.55), F(0.95, -0.45, 1.58), 38, { ap: 0.5 }) });

    e.before({ face: ['cop', 'me'] }, place('me', 'stop'), cam(shot([-0.9, 1.5, -0.6], [0.4, 1.5, 2.5], 42)));
    e.cover('cops', { 1: ots('cop', 'me', { up: -0.1 }), 2: close('me', -0.4, { from: 'cop' }), 3: low('cop', 0.3, { from: 'me', d: 1.5 }) });
    e.before({ show: 'may' }, cam(shot([0.9, 1.6, 1.2], [0, 1.4, 7.5], 40)), set('entry', 1, 0.4));
    e.after({ move: ['may', 'mayIn'] }, set('entry', 0, 0.6, { bg: true }));
    e.cover('may', { 1: mid('may', 0.35, { from: 'cop' }), 2: ots('cop', 'may'), 3: [close('may', -0.3, { from: 'cop' }), pose('may', 'handsHips')], 4: [mid('cop', 0.5, { from: 'may' }), act('cop', 'shrug')], 5: [close('may', 0.2, { from: 'me' }), pose('may'), face('may', 'me')] });
    e.before({ move: ['may', 'exit'] }, set('entry', 1, 0.5, { bg: true }));
  }),
};
