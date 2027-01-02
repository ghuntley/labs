// Staging in Dr. Schreber's office.
import { cam, set, ease, sfx, act, place, hold, walk } from '../../../core/dsl.js';
import { edit, shot, close, mid, low, ots, cuts } from '../stage.js';
import { OFFICE as O } from '../office.js';

const [mx, my, mz] = O.maze;
const M = (x, y, z) => [mx + x, y, mz + z];
const [nx, nz] = O.near, [dx, dz] = O.doc2, toDoc = Math.atan2(dx - nx, dz - nz);
const pair = [place('me', [nx, 0, nz, toDoc]), place('schreber', [dx, 0, dz, toDoc + Math.PI])];
const axial = shot(M(0, 1.5, 5.2), M(0, 1.5, -2), 44, { push: 0.8, dur: 8 });
const across = shot(M(0.5, 1.25, 1.9), M(0, 1.45, -1.5), 34, { push: 0.3, ap: 0.4 });
const overMaze = shot(M(1.9, 2.3, 2.6), M(0, 1.0, -0.6), 44, { to: M(1.5, 2.1, 2.2), dur: 8 });
const docA = close('schreber', -0.45, { from: 'me', d: 1.2 }), docB = ots('schreber', 'me', { side: -1 });
const emA = close('me', 0.45, { from: 'schreber', d: 1.2 }), emB = ots('me', 'schreber', { side: 1 });
const both = shot(M(1.6, 1.35, 1.3), M(-1.6, 1.35, -0.3), 36, { push: 0.4, ap: 0.35 });
const above = shot(M(0, my + 2.9, 0.35), M(0, my, 0), 44, { to: M(0, my + 2.2, 0.25), dur: 6, roll: 0.01, roll2: 0.35, ap: 0 });

export default {
  'limbo/office': edit(e => {
    e.cast({ schreber: ['schreber', 'doc', 'read'] });
    e.init(hold('me', 'card'));
    e.beat(1).cmds.unshift(set('entry', 1, 0), place('me', [0.1, 0, 5.6, Math.PI]), cam(shot([0.5, 1.6, 8.2], [0, 1.5, 0], 40, { push: 1.0, dur: 4 })), ease('doors', 1, 1.6), sfx('creak', [0, 1, 4.6], 0.7), walk('me', [0.1, 0, 3.3], { gait: 'walkSlow' }), 1.8);
    e.swap({ move: ['me', 'guest'] }, walk('me', 'guest', { gait: 'walkSlow' }));
    e.cover('office', { 1: [axial, hold('me')], 2: [across, act('schreber', 'nod')], 3: [overMaze, place('me', 'guest')] });
    e.item('maze', (c, it) => { it.act = null; return [place('me', 'guest'), ...c]; });
    e.cover('maze', { 1: mid('me', 0.5, { from: 'schreber', up: -0.3 }), 2: cuts([2, low('schreber', 0.3, { from: 'me', d: 2.2, roll: 0 })], [5, shot(M(0.9, my + 0.5, 1.3), M(-0.1, my + 0.1, -0.2), 44, { push: 0.3, ap: 0.5 })]) });
    // The view walks `task.rings` as a list of shockwaves; an empty list that counts as five satisfies both readers.
    e.set(3, { pre: [g => { const t = g.task; if (t && typeof t.rings === 'number') { const n = t.rings; t.rings = Object.assign([], { [Symbol.toPrimitive]: () => n }); } }] });
    e.before({ clue: true }, ...pair, cam(both));
    e.cover('doubt', { 1: both, 2: docB, 3: docA, 4: [emA, act('me', 'sigh')] });
    e.set('choose', { cam: emB });
    e.cover('press', { 1: emB, 2: [docA, act('schreber', 'shake')] });
    e.cover('gone', { 1: docB, 2: cuts([2.5, emA], [6, shot(M(2.6, 2.6, 3.4), M(-1, 1.1, -0.4), 46, { push: 0.4 })]) });
    e.cover('warning', { 1: [mid('schreber', -0.5, { from: 'me' }), act('schreber', 'give')], 2: close('schreber', -0.3, { from: 'me', d: 1.3, push: 0.25, dur: 6, roll: 0.04 }), 3: cuts([3, docB], [6, close('me', 0.3, { from: 'schreber', d: 1.1, push: 0.2 })]) });
    e.before('search', place('schreber', 'doc'), place('me', [0.5, 0, mz + 1.6, Math.PI + 0.3]));
    e.cover('search', { 1: shot(M(0.1, 1.3, 2.6), M(0, 1.4, -1.5), 34, { push: 0.5, dur: 6, ap: 0.4 }) });
    const last = e.beat(7).cmds; last.splice(last.findIndex(c => c?.cam === 'maze'), 2, cam(above), 3.5);
  }),
};
