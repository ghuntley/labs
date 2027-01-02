// Staging at police headquarters.
import { cam, sfx, act, pose, place, face, hold, move } from '../../../core/dsl.js';
import { edit, shot, close, mid, ots, two, cuts, inspect } from '../stage.js';
import { PRECINCT as P } from '../precinct.js';

const [tx, ty, tz] = P.trap, [dx, dz] = P.desk, [lx, ly, lz] = P.list;
const D = (x, y, z) => [dx + x, y, dz + z];
const him = shot(D(0.4, 1.25, 0.5), D(0, 1.14, -0.75), 30, { ap: 0.5 });
const himTight = shot(D(-0.3, 1.2, 0.35), D(0, 1.18, -0.75), 30, { ap: 0.55, push: 0.15 });
const her = shot(D(-0.4, 1.22, -0.2), D(0, 1.1, 0.95), 30, { ap: 0.5 });
const herTight = shot(D(0.3, 1.18, -0.1), D(0, 1.14, 0.95), 30, { ap: 0.55, push: 0.15 });
const side = shot(D(2.6, 1.35, 0.2), D(0, 1.0, 0.1), 40, { push: 0.3 });
const overHim = shot(D(0.55, 1.45, -1.6), D(0, 1.05, 1.0), 36, { ap: 0.4 });
const overHer = shot(D(-0.55, 1.45, 1.9), D(0, 1.1, -0.8), 36, { ap: 0.4 });
const me1 = [-5.3, 0, -2.3, 1.3], hu1 = [-4.1, 0, -2.0, -1.84];

export default {
  'precinct/files': edit(e => {
    e.cast({ cop: ['cop', 'copdesk', { pose: 'read', hold: 'clipboard' }] });
    e.cover('mess', { 1: 'wreck', 2: shot([-6.0, 0.6, -2.7], [-4.7, 1.4, -1.1], 46, { roll: 0.06 }), 3: mid('husselbeck', 0.5, { abs: -2.6, exact: true }), 4: [close('me', -0.3, { abs: 2.6, exact: true }), act('me', 'sigh')] });

    e.item('cabinet', (c, it) => { it.act = null; return [place('me', [-3.55, 0, -2.5, Math.PI / 2]), cam(shot([-3.9, 1.75, -1.6], [-3.0, 1.2, -2.5], 40)), act('me', 'pull'), ...c]; });
    e.swap({ sfx: 'latch' }, sfx('drawer'));
    e.swap({ act: ['me', 'hit'] }, [place('me', [-3.75, 0, -2.2, 1.8]), cam(shot([tx - 0.12, ty + 0.42, tz - 0.12], [tx, ty, tz], 36, { ap: 0.4, push: 0.06 })), 0.8]);
    e.after({ sfx: 'click' }, 0.5, cam(mid('me', 0.9, { abs: 1.8, exact: true, d: 1.6 })), act('me', 'recoil'), 0.8);
    e.cover('trap', { 1: close('me', 0.9, { abs: 1.8, exact: true, d: 1.3 }) });
    e.item('wMap', (c, it) => { it.act = null; return [place('me', [-6.3, 0, -4.4, 2.5]), ...c]; });
    e.cover('notes', { 1: cuts([2.4, shot([-5.6, 1.9, -4.3], [-5.3, 1.95, -6], 44, { to: [-4.6, 1.9, -4.4], at2: [-4.5, 1.9, -6], dur: 3 })], [5, shot([-4.7, 1.3, -2.75], [-4.75, 0.8, -3.35], 40, { ap: 0.5 })]) });
    e.item('wWall', (c, it) => { it.act = null; return [place('me', [-6.9, 0, -1.7, -2.2]), cam(shot([-5.6, 1.8, -2.4], [-8, 1.95, -3.1], 52, { push: 0.4 })), 2, ...c]; });

    e.swap({ move: ['husselbeck', [-4.2, 0, -2]] }, [place('me', me1), cam(shot([-6.4, 1.6, -0.8], [-4.5, 1.5, -2.2], 42)), hold('husselbeck', 'papers'), move('husselbeck', hu1, { yaw: -1.84 })]);
    e.cover('prints:1-2', { 1: ots('husselbeck', 'me'), 2: [close('me', 0.4, { from: 'husselbeck' }), hold('husselbeck'), hold('me', 'papers')] });
    e.before(c => c?.clue?.[0] === 'An impossible print', ...inspect('print', 2.6));
    e.cover('prints:3', { 1: [two('me', 'husselbeck', { side: 1 }), hold('me')] });

    e.beat(5).cmds.unshift(place('me', [-1.0, 0, 2.0, 1.45]), face('emma', 'me'));
    e.cover('emma', { 1: shot([-1.6, 1.6, 0.7], [0.3, 1.45, 2.2], 40), 2: close('me', -0.4, { from: 'emma' }), 3: [close('emma', 0.4, { from: 'me', push: 0.2 })] });
    e.after('emma', cam(close('me', -0.3, { from: 'emma', d: 1.1 })), 1.0);

    e.set('solve', { cam: side });
    const R = e.beat('solve').rounds;
    R[0].ask = [cam(side)]; R[1].ask = [cam(shot(D(0.5, 1.0, 0.2), D(0, 0.68, 0.75), 30, { ap: 0.6 })), pose('emma', 'sitTable')]; R[2].ask = [cam(overHim), pose('emma', 'sit')];
    e.cover('interview:1-2', { 1: him, 2: her });
    e.cover('interview:3-6', { 1: overHer, 2: her, 3: cuts([2, shot(D(0.45, 0.95, 0.25), D(0, 0.7, 0.7), 28, { ap: 0.6 })], [5, himTight]), 4: [herTight, pose('emma', 'sit')] });
    e.cover('list', { 1: cuts([1.6, shot([lx + 0.02, ly + 0.36, lz + 0.14], [lx, ly, lz - 0.02], 40, { ap: 0.3 })], [5, overHim]), 2: her, 3: herTight, 4: himTight, 5: close('emma', 0.2, { from: 'me', d: 1.0 }), 6: shot(D(0.2, 0.95, 0.4), D(0, 1.2, -0.75), 34, { roll: -0.07, ap: 0.5 }) });

    e.swap({ move: ['emma', 'bDoor'] }, [cam(shot(D(2.4, 1.6, -1.6), [4.2, 1.3, 0.5], 42)), move('emma', [4.3, 0, -0.9], { gait: 'walkFast' }), face('emma', 'me')]);
    e.cover('leave', { 1: [mid('me', 0.4, { from: 'emma' }), act('me', 'give')], 2: close('emma', -0.35, { from: 'me' }), 3: close('me', 0.3, { from: 'emma' }) });
    e.before({ move: ['emma', 'exit'] }, cam(shot([5.2, 1.6, -2.6], [3.8, 1.3, 2], 40)));
  }),
};
