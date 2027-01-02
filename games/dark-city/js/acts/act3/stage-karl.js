// Staging in Uncle Karl's rooms.
import { place, face, look, act, sfx, shake, shift, ride, show, set, post } from '../../core/dsl.js';
import { T } from './tuning.js';
import { SEAT } from './karl.js';
import { shot, close, mid, ots, restage, beat, cutOf, item, nth, opt, cam, isCam } from './shots.js';

const SCREEN = [-1, 1.7, -3.35];
const chair = (x, z, yaw) => [show('chairK'), shift('chairK', [x, 0, z], 0, { yaw }), ride('karl', 'chairK', [0, 0.05, 0], 'sitWheelchair')];
const roll = (x, z, yaw, dur = 2, o) => shift('chairK', [x, 0, z], dur, { yaw, ...o });
const turnTo = (who, dur = 1) => g => { const t = g.things.chairK, a = g.actor(who), y0 = t.yaw; let d = Math.atan2(a.p[0] - t.pos[0], a.p[2] - t.pos[2]) - y0; d = Math.atan2(Math.sin(d), Math.cos(d)); const f = g.tween(dur, u => { t.yaw = y0 + d * u; }); if (f) g.tweens.push(f); };

// From behind the sitters onto the screen, and close on the picture itself.
const behind = (o = {}) => shot([-0.75, 1.7, 2.9], [-1, 1.45, -3.3], { to: [-0.85, 1.65, 2.5], fov: 46, ap: 0.25, dur: 8, ...o });
const picture = (o = {}) => shot([-1, 1.7, -0.3], SCREEN, { to: [-1, 1.7, -0.7], fov: 40, ap: 0, dur: 8, hand: 0.3, ...o });
// Faces lit by the screen.
const onJ = (o = {}) => close('me', { abs: true, a: 3.14 + 0.75, d: 1.15, h: 0.05, drop: 0.04, fov: 32, x: -0.08, ...o });
const onK = (o = {}) => close('karl', { abs: true, a: 3.14 - 0.8, d: 1.15, h: 0.1, drop: 0.04, fov: 32, x: 0.08, ...o });
const both = (o = {}) => shot([-1, 1.45, -2.6], [-1, 1.05, 1], { to: [-1, 1.45, -2.2], fov: 40, ap: 0.3, dur: 8, ...o });

// In the boyhood room.
const kC = (o = {}) => close('karl', { with: 'me', a: 0.4, d: 1.35, h: 0.2, ...o });
const jC = (o = {}) => close('me', { with: 'karl', a: -0.4, d: 1.3, h: -0.15, ...o });

export default {
  'neptune/slides': s => restage(s, {
    'slides:1': [[onJ({ d: 1.6, a: 3.14 + 0.5, push: 0.15 }), look('me', SCREEN), look('karl', SCREEN)]],
    'slides:2-3': [[behind(), look('me', 'karl')], [onK(), look('karl', 'me'), act('karl', 'nod')]],
    gentle: [[onJ({ a: 3.14 + 1.0 }), act('me', 'nod')], [onK({ a: 3.14 - 1.0 }), act('karl', 'shake')]],
    'slides:4-5': [[onJ({ a: 3.14 + 1.0, d: 1.1 }), look('me', 'karl')], [onK(), look('karl', 'me'), act('karl', 'shrug')]],
    'slides:4-7': [[onJ({ a: 3.14 + 1.0, d: 1.1 }), look('me', 'karl')], [onK(), look('karl', 'me'), act('karl', 'shrug')], [both(), act('me', 'reach')], [onK({ a: 3.14 - 1.0, d: 1.1 }), act('karl', 'sigh')]],
    bright: [[look('me', SCREEN), look('karl', SCREEN)], [onK({ d: 1.5, a: 3.14 - 0.55 }), look('karl', SCREEN)]],
    book: [[onK({ d: 1.6, a: 3.14 - 0.6 }), act('karl', 'laugh')]],
    boat: [[onK({ d: 1.5 }), act('karl', 'laugh')]],
    mother: [[onJ({ d: 1.15, push: 0.2, dur: 5, a: 3.14 + 0.45 }), look('me', SCREEN)]],
    parents: [[onJ({ a: 3.14 + 1.0 }), look('me', 'karl'), look('karl', 'me')], [onK({ a: 3.14 - 1.0, d: 1.2, push: 0.15, dur: 8 }), act('karl', 'sigh')], [both({ fov: 38 })]],
    'scar:1-2': [[shot([-1, 1.7, -1.2], SCREEN, { to: [-1, 1.7, -1.7], fov: 38, ap: 0, dur: 5 }), look('me', SCREEN)], [onK({ d: 1.4 }), look('karl', 'me')]],
    'scar:3-4': [[onK({ a: 3.14 - 1.3, d: 1.3, h: 0.45 }), { actor: ['karl', { tremble: 0.3 }] }], [onJ({ a: 3.14 + 1.5, d: 1.2, h: -0.25, roll: T.rollRad, hand: 3, push: 0.2, dur: 3 }), shake(0.3), act('me', 'shake')]],
  }, s => {
    s.init = chair(...SEAT.karl);
    // let each new slide be seen before anyone speaks
    const dwell = c => { const out = []; for (let i = 0; i < c.length; i++) { out.push(c[i]); if (c[i]?.set?.[0] === 'screen' && c[i + 1]?.say) { const n = c[i].set[1]; out.push(cam(n % 2 ? behind() : picture()), 1.3); } } return out; };
    nth(s, 0, c => [cam(behind()), c[0], 0.8, ...dwell(c.slice(1))]);
    beat(s, 'choose', 0, { cam: both() });
    beat(s, 'choose', 1, { cam: behind() });
    const bright = (v) => c => c.map(x => (x?.say === 'bright' ? { ...x, on: { ...x.on, 1: [cam(v), ...x.on[1]] } } : x)).filter(x => !isCam(x));
    opt(s, 1, 0, c => dwell(bright(picture())(c)));
    opt(s, 1, 1, c => [cam(picture({ fov: 34 })), ...bright(shot([-0.8, 1.7, -1.3], SCREEN, { to: [-1, 1.7, -1.8], fov: 38, ap: 0 }))(c)]);
    nth(s, 3, dwell);
    nth(s, 4, c => [c[0], c[1], cam(picture()), 1.6]);
    beat(s, 'tune', { cam: shot([-1, 1.7, -0.4], SCREEN, { to: [-1, 1.7, -1.1], fov: 40, ap: 0, dur: 6 }) });
    cutOf(s, 'scar:1-2', c => {
      const i = c.findIndex(isCam);
      return [...c.slice(0, i).map(x => (x?.place ? place('me', [0.5, 0, -0.3, -2.0]) : x)), cam(close('me', { a: 0.5, d: 1.5, h: 0.1, drop: 0.35, fov: 40, roll: -0.08, dur: 3 })), 1.2,
        cam(close('me', { a: -0.3, d: 1.0, h: -0.2, fov: 34, roll: 0.1, push: 0.15, dur: 2 })), 1.2, ...c.slice(i + 2, -1).flatMap(x => (x?.face?.[0] === 'karl' ? [x, turnTo('me', 0.6)] : [x]))];
    });
    return s;
  }),

  'guidebook/room': s => restage(s, {
    room: [[shot([0.2, 1.6, -2.6], [2.2, 1.25, 0.1], { to: [0.6, 1.55, -2.3], fov: 46, ap: 0.3 }), act('karl', 'point')], [kC({ a: 0.4 }), act('karl', 'nod')]],
    'clock:1': [cam('clock')],
    'clock:2-4': [[kC({ a: 0.3 }), act('karl', 'nod')], [jC({ a: -0.35 }), act('me', 'point')], [kC({ a: 0.5, d: 1.2 }), act('karl', 'laugh')]],
    'clock:5': [[close('me', { abs: true, a: 0.75, d: 1.15, h: -0.1, roll: [0, T.rollRad], hand: 2, push: 0.2, dur: 5 }), look('me', [8.4, 1.7, 1.5]), act('me', 'shake'), post({ warp: 0.25 }, 2)]],
    'clock:6': [[look('me', null), post({ warp: 0 }, 1, { bg: true }), shot([7.0, 1.7, -0.5], [3.3, 1.05, 0.1], { to: [6.6, 1.65, -0.45], fov: 36, ap: 0.35 }), act('karl', 'reach')]],
  }, s => {
    s.init = chair(2.7, 0.1, 1.57);
    nth(s, 0, c => [place('me', [1.2, 0, 0.3, 1.45]), turnTo('me', 0), ...c.slice(1)]);
    item(s, 'clock', c => {
      const out = [];
      for (const x of c) {
        if (isCam(x)) { out.push(place('me', [6.5, 0, -1.5, -2.8]), roll(3.3, 0.05, 1.57, 0), cam(shot([5.2, 1.6, -0.6], [6.3, 1.95, -2.3], { fov: 40, ap: 0.4 })), sfx('clockTick'), 1.2); continue; }
        if (x?.face && x.face[1] === 'karl') { out.push(x, turnTo('me', 0.8), 0.5); continue; }
        if (x?.place?.[1] === 'winF') { out.push(place('me', [7.2, 0, 0.7, 1.2]), cam(shot([5.6, 1.6, -0.4], [8.2, 1.6, 1], { fov: 45, ap: 0.3 })), 1); continue; }
        out.push(x);
      }
      return out;
    });
    nth(s, 3, () => [roll(1.2, 2.2, 0, 3)]);
    item(s, 'guide', c => [place('me', [5.9, 0, 1.25, 0.15]), cam(shot([7.5, 1.5, 0.6], [6, 1.1, 1.7], { to: [7.2, 1.45, 0.8], fov: 42, ap: 0.45, dur: 4 })), 1.2, ...c.slice(1),
      cam(close('me', { a: 0.9, d: 1.4, h: -0.1, roll: 0.06, push: 0.15, dur: 3 })), act('me', 'sigh'), 2]);
    return s;
  }),

  'guidebook/caught': s => restage(s, {
    'caught:1': [[kC({ a: -0.5, d: 1.4 }), act('karl', 'startle')]],
    'caught:3-5': [[ots('karl', 'me', { sh: -1, fov: 34 }), act('karl', 'reach')], [jC({ a: 0.3, d: 1.15, roll: 0.05, push: 0.15 })], [kC({ a: -0.45, d: 1.2, push: 0.12 }), act('karl', 'shrug')]],
    sleep: [[mid('karl', { with: 'me', a: -0.6, d: 1.8, h: 0.5 }), act('me', 'reach')], [close('me', { with: 'karl', a: 0.2, d: 1.1, h: -0.2, roll: T.rollRad, push: 0.2, dur: 4 })]],
  }, s => {
    s.init = [...chair(1.25, 2.35, 0), set('phone', 1, 0)];
    beat(s, 'go', { r: 1.2 });
    cutOf(s, 'caught:1', c => [cam(shot([3.6, 1.5, -0.2], [1.3, 1.1, 2.4], { fov: 40, ap: 0.35 })), place('me', [2.7, 0, 1.0, -2.4]), 0.6, c[0], set('phone', 0, 0), sfx('phoneHang'),
      turnTo('me', 0.8), 0.8, ...c.slice(6)]);
    cutOf(s, 'sleep', c => [cam(shot([0.2, 1.5, 0.2], [1.8, 1.2, 1.8], { to: [0.4, 1.5, 0.5], fov: 48, ap: 0.3, dur: 5 })), ...c.slice(0, -2),
      cam(shot([3.2, 1.3, 0.6], [-3.8, 1.2, 2.2], { to: [2.8, 1.3, 0.7], fov: 40, roll: -T.rollRad, dur: 2, hand: 2 })), face('me', [-4, 0, 2.2]), act('me', 'turnLook'), ...c.slice(-2), shake(0.2), 1.6]);
    return s;
  }),
};
