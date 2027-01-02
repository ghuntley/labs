// Staging in the night street and in the inspector's car.
import { walk, move, place, face, look, pose, act, hold, show, shift, sfx, fadeOut, post } from '../../core/dsl.js';
import { T } from './tuning.js';
import { guest } from './guest.js';
import { shot, frame, close, mid, ots, two, restage, beat, nth, item, cam, put, sendOff, rel, toward, turn, meet, mood, upper, later, cuts, near, from, headOf, live } from './shots.js';

const K = 0.14; // kerb height
const clueOf = c => c.filter(x => x?.clue);
const said = c => c.filter(x => x?.say);
const pick = (c, key) => c.find(x => x?.[key]);
// Where a piece of street furniture stands, whichever version of the street this is.
const furniture = (g, id, or) => { const o = g.kit.ops.find(o => o.t === 'street' && o.id === id); return o ? [o.x, o.y, o.z, o.yaw] : or; };
const stand = g => furniture(g, 'newsstand', [9, K, -8, -Math.PI / 2]);
const booth = g => furniture(g, 'phoneBooth', [-9.6, K, 14, Math.PI / 2]);
const at = (ref, f, l, u, t) => g => rel(g, ref(g), f, l, u, t);
const camAt = (ref, f, l, u) => g => rel(g, ref(g), f, l, u);

// ---------------------------------------------------------------- the car
// A camera riding with the car. pos is [x, y, z] in the car's frame.
function aboard(pos, who, o = {}) {
  return { dur: o.dur || 6, fn(g, t) {
    live.visit?.(g);
    const c = g.things.car, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), u = Math.min(1, t / (o.dur || 6));
    const W = p => [c.pos[0] + p[0] * cs + p[2] * sn, c.pos[1] + p[1], c.pos[2] - p[0] * sn + p[2] * cs];
    const q = o.to ? pos.map((v, i) => v + (o.to[i] - v) * u) : pos, j = T.carSwayM * live.motion;
    const P = W([q[0] + Math.sin(t * 1.3) * j, q[1] + Math.sin(t * 2.1) * j * 0.6, q[2]]);
    let A = Array.isArray(who) ? W(who) : who.includes('+') ? (() => { const [a, b] = who.split('+').map(w => headOf(g.actor(w))); return a.map((v, i) => (v + b[i]) / 2); })() : headOf(g.actor(who));
    A = [A[0], A[1] - (o.drop ?? 0.06), A[2]];
    return { pos: P, at: A, fov: o.fov || 40, ap: o.ap ?? 0.4, roll: (o.roll || 0) * live.motion };
  } };
}
// A camera inside the cabin, placed from a rider's head: [across toward the other seat, up, forward].
function cabin(who, off, o = {}) {
  return { dur: o.dur || 6, fn(g, t) {
    live.visit?.(g);
    const c = g.things.car, a = g.actor(who), H = headOf(a), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), u = Math.min(1, t / (o.dur || 6)), k = 1 - (o.push ?? 0.1) * u;
    const inward = a.seat[0] > 0 ? -1 : 1, x = off[0] * inward * k, z = off[2] * k, j = T.carSwayM * live.motion;
    return { pos: [H[0] + x * cs + z * sn + Math.sin(t * 1.3) * j, H[1] + off[1] * k + Math.sin(t * 2.1) * j * 0.6, H[2] - x * sn + z * cs], at: [H[0], H[1] - (o.drop ?? 0.05), H[2]], fov: o.fov || 42, ap: o.ap ?? 0.4, roll: (o.roll || 0) * live.motion };
  } };
}
const onEmma = (o = {}) => cabin('me', [0.62, 0.02, 0.32], o);
const onFrank = (o = {}) => cabin('bumstead', [0.62, -0.02, 0.36], o);
const bellows = (o = {}) => aboard([0.75, 1.45, 2.0], 'bumstead', { drop: 0.22, fov: 26, to: [0.7, 1.45, 1.8], ...o });
const screen = (o = {}) => aboard([0, 1.45, 2.3], 'me+bumstead', { fov: 32, drop: 0.08, ...o });
const backSeat = (o = {}) => aboard([0, 1.38, -1.05], [0, 1.2, 3], { fov: 58, ap: 0.2, ...o });

export default {
  'subway/card': s => restage(s, {
    'directory:2': [[close('me', { a: 1.0, d: 1.3, fov: 34, push: 0.1 }), act('me', 'nod')]],
    'vendor:1-2': [[two('clerk', 'me', { sh: 1, a: 0.3, d: 3.4, fov: 42, drop: 0.35 })], [close('clerk', { with: 'me', a: 0.5, d: 1.4, fov: 34 }), act('clerk', 'point')]],
    'vendor:3-5': [
      [ots('clerk', 'me', { sh: 1, fov: 32 })],
      [ots('me', 'clerk', { sh: -1, fov: 32 })],
      [close('clerk', { with: 'me', a: 0.4, d: 1.25, h: -0.1, fov: 32, push: 0.12 }), act('clerk', 'shrug')],
    ],
    'vendor:6': [[cuts([1.6, close('clerk', { with: 'me', a: 0.2, d: 1.05, fov: 30, roll: 0.06, push: 0.15, dur: 2 })], [5, close('me', { with: 'clerk', a: -0.35, d: 1.1, fov: 30, roll: -0.06, push: 0.15, dur: 3 })]), { ...post({ warp: 0.2 }, 1), bg: true }, mood('me', 'tense')]],
  }, s => {
    s.me = ['john', [-9.3, K, 4, 0.5], { hold: 'postcard' }];
    s.cast = { clerk: ['newsvendor', [8.6, K, -6.2, -1.57], { hold: 'papers' }] };
    s.init = [guest(), put('clerk', at(stand, 1.3, -1.9, 0, 0.2))];
    beat(s, 'tune', { cam: mid('me', { a: 0.7, d: 1.8, h: -0.1, fov: 40, push: 0.12, dur: 3 }) });
    nth(s, 1, c => [cam(close('me', { a: 0.5, d: 1.2, h: 0.05, fov: 34 })), pose('me', 'read'), 0.6, ...c, pose('me'), turn('me', 'booth'), cam(from(g => { const p = toward(g, 'me', 'booth', -2.2, 0.7); return [p[0], p[1] + 1.9, p[2]]; }, 'booth', { off: [0, 0.5, 0], fov: 46, ap: 0.2, push: 0.05, dur: 2 })), 1.0]);
    item(s, 'booth', c => {
      const i = c.findIndex(x => x?.say === 'directory:2');
      return [put('me', at(booth, 1.05, 0, 0, Math.PI)), cam(from(camAt(booth, 2.4, 1.6, 1.5), 'me', { off: [0, -0.2, 0], fov: 42, ap: 0.3, push: 0.1, dur: 3 })), act('me', 'reach'), 0.6, hold('me', 'book'), pose('me', 'read'), ...c.slice(1, i), c[i], pose('me'), hold('me'), ...clueOf(c)];
    });
    item(s, 'clerk', c => {
      const L = said(c);
      return [put('me', at(stand, 1.5, -3.4, 0)), put('clerk', at(stand, 1.3, -1.9, 0)), meet('me', 'clerk'), look('clerk', null), L[0], look('me', 'clerk'), cam(close('me', { with: 'clerk', a: -0.5, d: 1.3, fov: 34, push: 0.1, dur: 2 })), 1.1,
        L[1], pick(c, 'music'), sfx('sting', null, 0.5), L[2], { ...post({ warp: 0 }, 1), bg: true }, look('me', null), ...clueOf(c)];
    });
    beat(s, 'go', b => ({ pre: [b.pre, mood('me', 'calm')], then: [cam(near('subway', [-5, -2.5, 1.6], [2, 0, 1.5], { fov: 48, push: 0.08, dur: 3 })), sendOff('me', g => rel(g, 'subway', 2.5), { direct: true }), sfx('trainPass', null, 0.4), 1.2, fadeOut(0.7)] }));
    return s;
  }),

  'neptune/tail': s => restage(s, {
    emma1: [[close('me', { with: 'bumstead', a: 0.45, d: 1.3, fov: 34, hand: 1.2 })], [close('bumstead', { with: 'me', a: -0.4, d: 1.4, h: -0.15, fov: 34, push: 0.1 })]],
  }, s => {
    s.me = ['emma', [8.6, K, 20, 0]];
    s.init = [guest(), mood('me', 'anxious')];
    // someone keeps pace behind her
    beat(s, 'go', { at: [15.2, 0, 31.2], r: 2.2, pre: [show('bumstead', [8.4, K, 6, 0]), later(2, walk('bumstead', [8.3, K, 27], { speed: 1.5 }))] });
    nth(s, 1, c => [place('me', [15.3, 0, 31.6, 1.57]), cam(shot([12.5, 1.3, 29.6], [20, 3.2, 32.6], { to: [13, 1.4, 29.8], at2: [21, 4.2, 32.8], fov: 50, dur: 3, ap: 0.1 })), look('me', [22, 4.5, 33]), 1.6,
      look('me', null), show('bumstead', [11.2, 0, 30.6, 1.57]), sfx('step', [11.5, 0, 30.6]), sfx('sting', null, 0.5),
      cam(shot([16.6, 1.6, 30.6], [11.5, 1.5, 30.8], { fov: 40, ap: 0.4, roll: 0.05 })), turn('me', 'bumstead'), act('me', 'startle'), move('bumstead', [13.6, 0, 31.0], { speed: 1.6 }), meet('me', 'bumstead'),
      ...said(c), 0.5,
      cam(shot([13.5, 1.6, 29.2], [18, 2.0, 32.6], { to: [14, 1.8, 29.3], at2: [19.5, 3.0, 32.7], fov: 52, dur: 4, ap: 0.1 })), place('me', [16.4, 0.26, 32.7, 1.57]), walk('me', [20, 2.56, 32.7], { direct: true, speed: 1.3 }),
      place('bumstead', [14.6, 0, 32.4, 1.4]), walk('bumstead', [17.5, 0.96, 32.7], { direct: true, speed: 1.3 }), 2.2, fadeOut(0.8)]);
    return s;
  }),

  'drawing/outside': s => restage(s, {
    home: [[two('cop', 'me', { abs: true, a: -0.75, d: 3.0, fov: 42 }), act('cop', 'nod')], [close('me', { with: 'cop', a: 0.5, d: 1.3, fov: 34 }), later(1.2, look('me', 'bumstead'))]],
  }, s => {
    s.me = ['emma', [8.8, K, 22.5, Math.PI]];
    s.cast = { cop: ['cop', [8.5, K, 20.6, 0.1]], c2: ['cop2', [7.9, K, 27.5, 0.3], { pose: 'armsCrossed' }], bumstead: ['bumstead', [7.6, K, 14.5, 0.4]] };
    s.init = [guest(), ...s.init, mood('me', 'weary')];
    nth(s, 0, c => [cam(shot([3, 1.2, 30], [8.5, 2.6, 20], { to: [3.6, 1.3, 28.5], fov: 46, dur: 4, ap: 0.1 })), walk('me', [8.8, K, 22], { gait: 'walkSlow' }), 2.4, place('me', [8.8, K, 22, Math.PI]), meet('me', 'cop'), ...said(c), look('me', null), face('me', 'bumstead')]);
    beat(s, 'go', { r: 2.6, pre: [look('bumstead', 'me')], then: [put('me', g => toward(g, 'bumstead', 'me', 1.4)), meet('me', 'bumstead'), cam(from(g => { const p = toward(g, 'car', 'bumstead', 5.5, 2.5); return [p[0], 1.6, p[2]]; }, 'bumstead', { off: [0, -0.3, 0], fov: 44, ap: 0.3, push: 0.06, dur: 3 })),
      act('bumstead', 'nod'), 0.8, { prop: ['car', { doorOpen: 1 }] }, sfx('carDoor'), 0.8, fadeOut(0.6)] });
    return s;
  }),

  'drawing/car': s => restage(s, {
    'accordion:1-2': [[onEmma()], [cuts([3, bellows()], [6, onFrank({ push: 0.15 })])]],
    'accordion:3-7': [
      [onEmma({ push: 0.15 }), look('me', 'bumstead')],
      [onFrank(), look('bumstead', null), act('bumstead', 'shake')],
      [screen({ to: [0, 1.42, 2.0] }), look('bumstead', 'me')],
      [onEmma({ fov: 36, push: 0.15 })],
      [look('bumstead', null), cuts([2.2, onFrank({ fov: 36 })], [6, backSeat()])],
    ],
  }, s => {
    // the car stands still while he plays, a little way down its own lane
    s.init = [guest({ k: 0.9 }), g => g.exec(shift('car', rel(g, 'car', 50).slice(0, 3), 0)), ...s.init, { prop: ['car', { lights: 1, cabin: 1.5 }] }, { ride: ['bumstead', 'car', [0.4, 0.08, 0.1, -0.5]], pose: 'sit' }, upper('bumstead', 'playAccordion'), look('me', 'bumstead')];
    beat(s, 'rhythm', { cam: aboard([3.5, 1.6, 6], [0, 1, 0], { to: [2.6, 1.5, 4.5], fov: 40, ap: 0.2, dur: 5 }), cues: [[0.2, cam(screen({ to: [0.2, 1.42, 2.0] }))], [0.45, cam(bellows())], [0.7, cam(onEmma())]] });
    nth(s, 1, c => { const L = said(c).map(l => ({ ...l, on: Object.fromEntries(Object.entries(l.on).map(([i, v]) => [i, v.filter(x => typeof x?.cam !== 'string')])) })); return [L[0], upper('bumstead'), hold('bumstead'), pick(c, 'music'), L[1], ...clueOf(c), cam(aboard([2.5, 2.2, -6], [0, 1, 2], { to: [3.5, 4, -10], fov: 45, ap: 0, dur: 3 })), 1.2, fadeOut(1)]; });
    return s;
  }),
};
