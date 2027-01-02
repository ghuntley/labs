// Staging in May's rooms.
import { cam, set, ease, sfx, act, pose, place, face, look, hold, walk, move, show, hide, side, swap, amb, music, say } from '../../../core/dsl.js';
import { edit, shot, on, resume } from '../stage.js';
import { MAY } from '../may.js';

const [rx, ry, rz] = MAY.radio, [sx, sz] = MAY.seat, [tx, tz] = MAY.teddy, [vx, vz] = MAY.stool;
const fx_ = Math.sin(MAY.seatYaw), fz = Math.cos(MAY.seatYaw);
// A point `d` ahead of the seated John and `q` to his left.
const J = (d, y, q = 0) => [sx + fx_ * d + fz * q, y, sz + fz * d - fx_ * q];
const john = shot(J(1.5, 1.2, 0.5), J(0.1, 1.12), 34, { ap: 0.5 });
const johnTight = shot(J(1.1, 1.22, -0.3), J(0.1, 1.18), 32, { ap: 0.55, push: 0.12 });
const johnLow = shot(J(1.3, 1.5, 0.2), J(0.2, 1.05), 34, { ap: 0.5 });
// May at her mirror, through the beads.
const through = shot([1.9, 1.3, 0.2], [vx, 1.1, vz - 0.2], 32, { ap: 0.35, push: 0.3 });
const atMirror = shot([vx + 0.75, 1.3, vz + 0.75], [vx - 0.05, 1.15, vz - 0.3], 38, { ap: 0.45 });
const seated = place('may', 'vanity', { pose: 'sit' });
const changed = [swap('may', 'may_robe'), seated];

export default {
  'precinct/may': edit(e => {
    e.cast({ may: ['may', [-1.6, 0, 1.3, 2.6]] });
    const byRadio = [-2.45, 0, 0.75, -1.75];
    e.beat(0).cmds = [set('entry', 0.8, 0), place('me', [-1, 0, 2.6, Math.PI]), cam(shot([1.2, 1.5, 0.4], [-1.5, 1.3, 1.8], 46, { push: 0.3 })),
      walk('me', [-0.9, 0, 1.5], { gait: 'walkSlow' }), walk('may', byRadio, { yaw: -1.75 }), 0.8, ease('entry', 0, 1.0), 1.0, sfx('doorClose', null, 0.6), place('may', byRadio),
      cam(shot([rx + 0.7, ry + 0.3, rz - 0.5], [rx, ry + 0.13, rz], 36, { ap: 0.5, push: 0.08 })), act('may', 'reach'), 0.5, ease('radio', 1), sfx('radioOn'), amb('club'), 0.9,
      face('may', 'me'), face('me', 'may'), say('radio', { on: { 1: [cam(shot([-1.3, 1.55, 0.6], [-2.45, 1.5, 0.75], 36, { ap: 0.45 }))] } }),
      walk('may', ['way1', 'way2', 'way3', 'vanity'], { yaw: Math.PI, pose: 'sit' }),
      place('me', [-0.6, 0, 0.9, 2.4]), cam(shot([-2.3, 2.0, 2.7], [1.4, 1.0, -1.0], 56, { push: 0.1, ap: 0.1 })), 2.4, side(3.5, sfx('beads', [3.5, 1, -1], 0.7), 1.5, swap('may', 'may_robe'))];

    e.set(1, { pre: [resume(2.4)] });
    e.item('teddy', (c, it) => { it.act = null; return [place('me', [tx - 0.55, 0, tz - 0.3, 1.07]), cam(shot([tx + 0.3, 0.45, tz - 0.75], [tx, 0.15, tz], 38, { ap: 0.5 })), 0.6, act('me', 'pickUp'), 0.6, hide('teddy'), hold('me', 'teddy'), pose('me', 'examine'),
      say('teddy', { on: { 1: [cam(shot([tx + 0.5, 1.55, tz + 0.75], [tx - 0.4, 1.45, tz - 0.2], 38, { ap: 0.45 }))] } }), hold('me'), pose('me'), show('teddy'), resume(2.6)]; });
    e.item('chair', (c, it) => { it.act = null; return [...changed, place('me', 'chair', { pose: 'sit' }), hold('me', 'wallet'), cam(john), 0.8,
      say('wallet', { on: { 1: [cam(johnLow), { vision: 'a1wallet', inset: true }], 2: [{ vision: null }, cam(johnTight)] } }), { vision: null }, hold('me'), c.find(x => x?.clue)]; });

    e.beat(2).cmds.unshift(...changed);
    e.cover('name', { 1: through, 2: [john, look('me', 'may')], 3: atMirror });
    e.set('choose', { cam: john });
    e.cover('danger', { 1: [shot([2.3, 1.3, 0.9], J(0, 1.1), 36, { ap: 0.45 }), look('me', 'may')], 2: [shot([vx - 0.75, 1.25, vz - 0.35], [vx, 1.12, vz], 36, { ap: 0.5 }), look('may', 'me')] });

    // the child
    const me = [0.5, 0, 0.2, 1.25];
    e.beat(4).cmds = [look('me'), look('may'), place('me', me, { pose: null }), show('girl', [3.05, 0, 1.75, Math.PI]), cam(shot([0.9, 1.0, 1.0], [2.7, 0.95, 1.4], 42, { ap: 0.4 })), sfx('creak', [2.5, 0.5, 1.5], 0.5), 0.6,
      move('girl', ['nookIn', 'nook'], { gait: 'walkSlow' }), face('girl', 'me'), face('me', 'girl'), music('sorrow'),
      say('child:1', { on: { 1: [cam(shot([1.7, 1.15, 0.75], [0.5, 1.6, 0.2], 38, { ap: 0.5 }))] } }),
      cam(on('girl', { d: 1.3, from: 'me', ang: 0.1, up: 0.25, drop: 0.08, fov: 34, ap: 0.45, exact: true })), 1.6,
      say('child:2', { on: { 1: [cam(shot([1.45, 1.65, 0.75], [0.5, 1.62, 0.2], 32, { ap: 0.55, push: 0.15 })), { mood: ['me', 'guilty'] }] } })];

    e.beat(5).pre = [side(1.5, walk('girl', ['nookIn', [3.05, 0, 1.75]], { gait: 'walkSlow' }), 1.5, hide('girl'))];
    e.beat(5).then = [hide('girl'), place('me', [-1, 0, 2.5, 0]), cam(shot([-0.6, 1.6, 0.6], [-1.1, 1.4, 3], 44)), ease('entry', 0.8, 0.6), sfx('door'), 0.5, walk('me', [-1, 0, 4.2], { direct: true, gait: 'walkSlow' }), 1.6, set('entry', 0, 0.4), sfx('doorClose'), hide('me'), { control: null },
      show('may', [4.3, 0, -1.0, -Math.PI / 2]), pose('may'), cam(shot([0.6, 1.5, -0.4], [3.2, 1.35, -1.0], 40, { push: 0.3 })), sfx('beads', [3.5, 1, -1]), move('may', [2.7, 0, -1.0], { direct: true, yaw: -1.2 }),
      act('may', 'lookAround'), 0.8, say('gone', { on: { 1: [cam(shot([1.5, 1.55, -0.6], [2.7, 1.52, -1.0], 34, { ap: 0.5 })), act('may', 'sigh')] } }), 1];
  }),
};
