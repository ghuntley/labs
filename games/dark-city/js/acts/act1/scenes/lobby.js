// Staging in the hotel lobby.
import { cam, ease, sfx, act, pose, place, face, look, hold, walk, seq } from '../../../core/dsl.js';
import { edit, shot, close, mid, two, watch, cuts } from '../stage.js';
import { LOBBY as L } from '../lobby.js';
import { T } from '../tune.js';

const { X, dz, top } = L, [lx, ly, lz] = L.ledger, [cx, cy, cz] = L.clock, [bx, bz] = L.booth, [fx, fz] = L.fallen, lift = L.lift[1];
const guest = [-X + 0.85, 0, dz, -Math.PI / 2];
// D(out, up, along): a point measured from the grille
const D = (o, u, a = 0) => [-X + o, u, dz + a];
const clockShot = shot([cx + 1.5, cy - 0.15, cz + 0.25], [cx, cy, cz], 34, { push: 0.3, dur: 5, ap: 0.4 });
const book = shot([lx + 0.22, ly + 0.42, lz + 0.12], [lx - 0.02, ly, lz + 0.1], 40, { push: 0.1, ap: 0.4 });
const grille = shot(D(1.9, 1.6, 2.3), D(0.1, 1.5, 0), 40, { push: 0.3 });
const clerkA = shot(D(0.75, 1.62, 0.45), D(-0.5, 1.55, 0), 34, { ap: 0.5 });
const clerkB = shot(D(0.55, 1.45, -0.4), D(-0.5, 1.58, 0), 34, { ap: 0.5, push: 0.15 });
const guestA = shot(D(-0.75, 1.62, -0.62), D(0.85, 1.6, 0), 36, { ap: 0.5 });
const guestB = shot(D(-0.3, 1.5, 0.5), D(0.85, 1.62, 0), 36, { ap: 0.5 });
const across = shot(D(1.8, 1.5, -2.3), D(0.1, 1.5, 0.1), 40, { push: 0.3, ap: 0.3 });
const along = shot(D(2.0, 1.4, 2.6), D(0.1, 1.55, -0.3), 40, { push: 0.4 });

export default {
  'lobby/lobby': edit(e => {
    e.cast({ clerk: ['clerk', [-X - 0.72, 0, dz, Math.PI / 2], { asleep: true, pose: 'sitSlump' }], woman: ['woman', 'booth', { asleep: true, pose: 'sleepWall' }], g3: ['man3', 's4', { asleep: true, hold: 'suitcase' }] });
    e.swap({ cam: 'wide' }, [cam(shot(D(4.6, 1.9, 0.6), D(0, 2.0, 0), 44, { push: 0.8, dur: 4 })), 2.6, cam(shot([0.9, 1.0, -4.5], [0.1, 2.0, -10], 42, { push: 0.3 })), walk('me', [0.2, 0, -6.8], { gait: 'walkSlow' })]);
    e.swap(3, 2.2);

    e.item('g3', c => [cam(shot([0.3, 1.0, -1.9], [-0.9, 1.45, -3.4], 42, { roll: -T.tiltRad })), T.insertSec, ...c]);
    e.swap(c => c?.cam?.on === 'clock', cam(clockShot));
    e.item('clock', c => [c[0], T.holdSec, ...c.slice(1)]);

    e.swap({ sfx: 'door' }, [place('me', [bx - 1.5, 0, bz - 1.0, 1.0]), cam(shot([bx - 3.4, 1.3, bz + 1.8], [bx - 0.6, 1.2, bz], 44)), act('me', 'openDoor'), sfx('door'), ease('boothDoor', 1, 0.5), 0.3, act('woman', 'collapse')]);
    e.swap({ pose: ['woman', 'lie'] }, [0.5, cam(shot([fx - 0.6, 2.6, fz + 1.6], [fx, 0.3, fz - 0.2], 46, { roll: 0.2 })), pose('woman', 'lieSide')]);
    e.swap({ place: ['woman', [5.4, 0, -3.4, 1.57]] }, place('woman', [fx, 0, fz, 1.4]));
    e.cover('booth', { 1: [shot([fx - 0.9, 0.4, fz + 1.3], [bx - 1.6, 0.8, bz - 0.8], 48, { roll: T.tiltRad }), pose('me', 'crouch')] });
    e.after('booth', pose('me'));

    e.before({ freeze: false }, 0.8);
    e.after({ freeze: false }, sfx('clockStart'));
    e.swap({ pose: ['clerk', null] }, place('clerk', 'clerk', { pose: null }));
    e.swap(c => c?.place?.[0] === 'woman' && c.place[1] === 'boothout', [cam(shot([1.6, 1.6, 2.5], [-0.5, 1.3, -6], 46)), place('woman', [fx, 0, fz - 0.6, -0.6], { pose: null }), act('woman', 'getUp')]);

    e.swap({ move: ['me', 'desk'] }, [cam(shot(D(3.6, 1.6, 4.6), D(0, 1.5, 0.3), 40, { push: 0.5 })), act('clerk', 'wave'), walk('me', guest, { yaw: -Math.PI / 2 })]);
    e.cover('clerk', { 1: shot(D(3.6, 1.6, 4.6), D(0, 1.5, 0.3), 40, { push: 0.6 }), 2: [clerkA, place('me', guest)], 3: [guestA, act('me', 'shake')], 4: [along, act('clerk', 'point')] });
    e.item('ledger', (c, it) => { it.act = null; });
    e.swap(c => c?.cam?.on === 'ledger', [place('me', guest), cam(book), sfx('page')]);
    e.cover('ledger', { 1: cuts([2.2, book], [5, shot(D(1.9, 0.7, -0.9), D(0.85, 0.75, -0.2), 38, { ap: 0.5 })]) });
    e.set('choose', { cam: grille });
    e.cover('ask', { 1: guestB, 2: [clerkB, act('clerk', 'shrug')] });
    e.cover('pay', { 1: guestA, 2: [across, act('clerk', 'point')] });
    e.opt(0, c => [...c, face('me', 0.2)]); e.opt(1, c => [...c, face('me', 0.2)]);
  }),

  'inspector/lobby': edit(e => {
    e.cast({ clerk2: ['clerk2', 'clerk', { pose: 'holdPhone', hold: 'phone' }], cop: ['cop', 'p1', { hold: 'notebook' }], cop2: ['cop2', 'p2', 'armsCrossed'] });
    e.swap({ move: ['me', 'mid'] }, [cam(watch([-0.8, 1.5, 0.5], 'me', 36, { drop: 0.25 })), walk('me', [0, 0, 3.6], { gait: 'walkSlow' }), 2.4]);
    e.cover('clerk2:1', { 1: cuts([2.6, clerkA], [5, shot(D(0.95, 1.75, -0.5), D(-0.5, 1.5, 0.05), 38, { ap: 0.4 })]) });
    e.cue('clerk2:1', { 1: seq(3.5, pose('clerk2'), hold('clerk2'), sfx('phoneHang', 'clerk', 0.5)) });
    e.beat(2).cmds.unshift(pose('clerk2'), hold('clerk2'), place('me', guest), face('cop', 'me'));
    e.cover('clerk2:2-3', { 1: guestA, 2: [mid('cop', 0.5, { from: 'me' }), look('me', 'cop')] });
    e.after('clerk2:2-3', look('me', null));
    e.item('ledger', (c, it) => { it.act = null; });
    e.swap(c => c?.cam?.on === 'ledger', [place('me', guest), cam(book), 0.6]);
    e.cover('book', { 1: book }); e.after('book', cam(guestB), 1.0);
    e.item('husselbeck', c => [place('me', [X - 2.3, 0, lift - 1.3, 1.1]), ...c]);
    e.cover('lace:1-2', { 1: two('me', 'husselbeck', { side: -1 }), 2: [close('husselbeck', 0.4, { from: 'me' }), act('husselbeck', 'startle')] });
    e.cover('lace:3', { 1: close('me', -0.4, { from: 'husselbeck' }) });
    e.before({ pose: ['husselbeck', 'kneel'] }, cam(shot([X - 3.6, 1.5, lift + 1.6], [X - 1.4, 0.9, lift - 0.9], 44)), 0.2);
    e.swap({ move: ['husselbeck', 'lift'] }, [cam(shot([-1.6, 1.5, lift + 2.6], [X, 1.4, lift - 0.2], 44, { push: 0.5 })), sfx('elevator'), ease('gate', 1, 1.2), walk('husselbeck', [X - 0.6, 0, lift + 0.4])]);
    e.swap({ move: ['me', [-2.6, 0, -5]] }, walk('me', [X - 1.3, 0, lift - 0.5]));
    e.cover('stairs', { 1: [shot([X - 3.4, 1.55, lift + 1.2], [X - 0.8, 1.5, lift], 40), face('husselbeck', 'me')], 2: close('me', -0.6, { from: 'husselbeck', exact: true }) });
  }),
};
