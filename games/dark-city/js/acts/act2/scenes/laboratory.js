import { cut, over, walk, move, place, face, look, pose, act, hold, show, hide, set, ease, sfx, fx, music, all, seq, shake, flash, post, strain, lift, glide } from '../../../core/dsl.js';
import { on, ots, two, shot, push, orbit, cam, talk, direct, beats, items, later, after, turn, mood } from '../lib/stage.js';
import { chime } from '../../../story/kit.js';

const BZ = -15.2, RZ = -11;
// A close look down onto an inspection bench.
const over1 = (x, z, s) => shot([x - s * 0.9, 1.95, z + 0.7], [x, 1.0, z], { to: [x - s * 0.7, 1.75, z + 0.2], dur: 5, fov: 42, ap: 0.6 });
const vessel = (a = 0.5, d = 1.5) => shot([Math.sin(a) * d, 1.75, BZ - 0.2 + Math.cos(a) * d], [0, 1.55, BZ - 0.2], { to: [Math.sin(a + 0.3) * d * 0.9, 1.7, BZ - 0.2 + Math.cos(a + 0.3) * d * 0.9], dur: 6, fov: 42, ap: 0.6 });
// The doctor hangs head down; the camera turns over with him.
const doc = (s = 'mcu', o = {}) => ({ fn(g, t) {
  const a = g.me, b = g.actor('book'), yaw = Math.atan2(b.p[0] - a.p[0], b.p[2] - a.p[2]) + (o.a ?? 0.5), d = (s === 'cu' ? 1.0 : 1.4) * (1 - (o.push || 0.1) * Math.min(1, t / 6));
  const h = g.things.hang.head, at = h ? [h[0], h[1] + 0.08, h[2]] : [a.p[0], a.p[1] + 0.3, a.p[2]];
  return { pos: [at[0] + Math.sin(yaw) * d, at[1] - 0.1, at[2] + Math.cos(yaw) * d], at, fov: 38, ap: 0.6, roll: Math.PI - 0.08 };
} });
const master = (s = 'mcu', o = {}) => on('book', s, { to: 'me', a: -0.45, up: 0.35, ...o });

export default {
  'laboratory/works': sc => {
    const B = sc.beats;
    const look1 = (i, g, x, z, s) => it => ({ ...it, cmds: [place('me', [x - s * 1.0, 0, z + 0.9, s < 0 ? -2.2 : 2.2]), talk(g, { 1: [over1(x, z, s), act('me', 'reach')] }), ...it.cmds.slice(1)] });
    const mixStep = (i, v, a) => r => ({ ...r, ok: [cam(vessel(a, 1.7)), act('me', 'reach'), all(set('vial' + i, 1, 2.2, { ease: 'linear' }), seq(0.9, sfx('pour'), set('mix', v, 1))), fx('pulse', 'mix', 0.4), 'mix' + (i + 1)] });
    return beats(sc, {
      0: cut({ fade: 1, dur: 0 }, cam(shot([-6.9, 2.3, 20.5], [-5.6, 1.1, 8], { to: [-6.8, 2.2, 17.5], dur: 8, fov: 48, ap: 0.3 })), { fade: 0, dur: 1.2 }, 0.5,
        talk('order', { 1: null, 2: shot([1.5, 4.0, 23], [-1.5, 0.8, 6], { to: [1.0, 3.4, 18], at2: [-0.5, 1.2, 0], dur: 8, fov: 60, ap: 0 }) })),
      1: b => items(b, { 0: look1(0, 'albums', -3.1, 17, -1), 1: look1(1, 'letters', 3.1, 11.5, 1), 2: look1(2, 'wallets', -3.1, 6, -1) }),
      3: cut(place('me', 'bench'), place('guard', [2.6, 0, BZ + 3.6, -2.4]), pose('me', 'work'),
        talk('warm:1-3', {
          1: shot([-1.9, 1.75, BZ + 0.2], [0, 1.45, BZ + 1.0], { to: [-1.7, 1.7, BZ + 0.5], dur: 6, fov: 42, ap: 0.5 }),
          2: [pose('me', 'holdUp'), hold('me', 'syringe'), on('me', 'mcu', { abs: 2.6, up: -0.1, d: 1.5 })],
          3: vessel(-0.6, 1.6),
        }), hold('me'), pose('me'), turn('me', 'guard'),
        talk('warm:4', { 1: [ots('me', 'guard', { s: 1, back: 0.9 }), act('me', 'shrug')] }), face('me', 'mix')),
      4: b => ({ ...b, cam: shot([1.7, 2.1, BZ + 2.6], [-0.2, 1.35, BZ], { fov: 48, ap: 0.3 }), pre: [place('me', [-0.9, 0, BZ + 1.35, 2.7])],
        rounds: b.rounds.map((r, i) => mixStep(i, [0.4, 0.7, 1][i], [0.7, -0.7, 0.2][i])(r)),
        no: [cam(on('me', 'mcu', { a: 0.6 })), act('me', 'shake'), 'wrong'] }),
      5: b => ({ ...b, stay: true, cam: shot([0.2, 1.9, BZ + 0.6], [2.4, 1.3, BZ + 1.6], { fov: 55, ap: 0.2 }),
        pre: [place('me', [1.5, 0, BZ + 1.2, 2.9]), pose('me', 'work'), place('guard', [3.6, 0, BZ + 3.8, 1.2])],
        each: (g, v) => { const t = g.task, w = g.actor('guard'); if (t && w) { w.faceTo = t.surge || (t.ph > 0.6) ? -2.3 : 1.3; } },
        then: [pose('me')] }),
      6: cut(hide('secret'), act('me', 'pickUp'), sfx('latch'), B[6].cmds[2], face('guard', 1.3)),
      7: cut(place('me', [0, 0, BZ + 1.3, 3.14], { pose: 'work' }), place('guard', [4.5, 0, RZ - 1, -1.6]), show('book', [0, 0, RZ + 6.5, 3.14]), music('dread'), ease('lines', 0.15, 3),
        talk('book:1', { 1: [shot([0.9, 1.7, BZ + 0.6], [0, 1.6, RZ + 6], { to: [0.8, 1.7, BZ + 0.9], dur: 4, fov: 30, ap: 0.5 }), walk('book', [0, 0, RZ + 4], { speed: 1.5 })] }),
        pose('me'), face('me', 'book'), act('me', 'startle'),
        talk('book:2', { 1: on('me', 'cu', { to: 'book', a: 0.4, push: 0.15 }) }),
        cam(shot([5.5, 1.0, RZ + 1], [0, 1.8, RZ], { to: [5, 1.2, RZ], dur: 4, fov: 50 })),
        all(move('book', 'confront', { speed: 2.2 }), move('me', 'docC', { speed: 1.2 })), turn('me', 'book'), turn('book', 'me')),
      8: cut(pose('book', 'command'), strain('book', 1), { beam: ['book', 'me', 'alien'] }, sfx('tuneLift'), pose('me', 'float'),
        cam(shot([4.2, 0.8, RZ + 2.5], [0, 2.2, RZ], { to: [3.6, 1.0, RZ + 2], at2: [0, 2.8, RZ], dur: 4, fov: 55, roll: -0.08 })),
        all(lift('me', 2.0, 1.8), seq(0.6, set('hang', 1, 1.4))),
        talk('book:3', { 1: [{ beam: null }, master('mcu', { push: 0.15 })] }), { beam: ['book', 'me', 'alien'] }),
      9: b => ({ ...b, cam: shot([3.5, 1.2, RZ + 3.8], [0, 2.4, RZ], { fov: 55, ap: 0.1 }) }),
      10: b => direct({ beats: [{ ...b, cam: two('me', 'book', { a: 1.4, d: 5, drop: 0.2 }) }] }, {
        'book:5-6': { 1: doc('mcu', { push: 0.15 }), 2: [doc('cu', { a: -0.4, push: 0.2 }), { actor: ['me', { tremble: 0.8 }] }] },
        'book:5': { 1: doc('mcu') }, 'book:6': { 1: [doc('cu', { a: -0.4, push: 0.2 }), { actor: ['me', { tremble: 0.8 }] }] },
      }).beats[0],
      11: cut({ actor: ['me', { tremble: 0 }] }, { beam: null },
        talk('book:7-8', { 1: master('cu', { push: 0.15, up: 0.3 }), 2: [{ beam: ['book', 'me', 'alien'] }, shot([0.5, 7.5, RZ + 0.5], [0, 1, RZ], { to: [1.5, 9, RZ + 1.5], dur: 6, fov: 60, ap: 0 })] }),
        cam(shot([4, 1.2, RZ + 2], [0, 1.6, RZ], { fov: 50 })),
        { beam: null }, strain('book', 0), pose('book'), all(set('hang', 0, 0.35), lift('me', 0, 0.45, { land: true, ease: 'in' })), pose('me', 'kneel'), sfx('bodyFall'), shake(0.3), fx('dust', 'me', 0.8),
        chime(), talk('book:9', { 1: [look('book', [0, 12, RZ]), on('book', 'ms', { a: 0.3, up: -0.9, d: 2.6, fov: 50 })] }), look('book', null), pose('me')),
    });
  },
};
