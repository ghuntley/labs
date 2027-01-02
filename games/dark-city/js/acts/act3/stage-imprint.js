// Staging in the Limbo Room and beneath the city.
import { walk, move, place, face, look, pose, act, hold, hide, swap, sfx, post, fadeOut, fadeIn } from '../../core/dsl.js';
import { guest } from './guest.js';
import { shot, frame, close, mid, restage, beat, nth, watched, cam, rel, toward, turn, mood, upper, later, maybe, cuts, near, from } from './shots.js';

const clueOf = c => c.filter(x => x?.clue);
const said = c => c.filter(x => x?.say);
const black = { fade: 1, dur: 0 };
const ease = (p, dur) => ({ ...post(p, dur), bg: true });
const below = guest({ color: 0x90e8e0, k: 0.8 });

// ---------------------------------------------------------------- the club
const singer = (o = {}) => close('emma', { a: 0.6, d: 1.4, h: 0.1, fov: 30, drop: 0.06, ...o });
const watcher = (o = {}) => close('me', { with: 'emma', a: -0.55, d: 1.3, fov: 30, drop: 0.04, ...o });
const overShoulder = (o = {}) => from(g => { const p = toward(g, 'me', 'emma', -1.1, -0.55); return [p[0], 1.8, p[2]]; }, 'emma', { off: [0, -0.3, 0], fov: [30, 24], dur: 6, ap: 0.5, ...o });

// ---------------------------------------------------------------- the chamber
// Round the table of the city, which stands at (0, -3).
const ring = (a, r = 3.5, y = 0) => [Math.sin(a) * r, y, -3 + Math.cos(a) * r, a + Math.PI];
const across = (who, o = {}) => from(g => { const p = toward(g, who, [0, 0, -3], 1.9, o.left ?? 0.8); return [p[0], o.y ?? 1.8, p[2]]; }, who, { off: [0, o.drop ?? -0.12, 0], fov: 32, ap: 0.5, push: 0.12, dur: 6, fit: false, ...o });
const onTable = (o = {}) => shot([1.2, 2.6, 0.6], [0.6, 1.2, -3], { to: [0.6, 2.3, -0.2], fov: 50, dur: 7, ap: 0.2, ...o });

// Round the slab at (0, -4).
const slabCam = (pos, o = {}) => shot(pos, 'hand', { off: [0, 0, 0], fov: 36, ap: 0.5, dur: 6, ...o });
const allLook = (ids, to) => ids.map(i => look(i, to));
const lieDown = [{ actor: ['hand', { fixed: true }] }, swap('hand', 'hand_bare'), place('hand', 'slabTop', { pose: 'lieStrapped' })];
const doc = [0.95, 0.3, -4.55, -1.75]; // the doctor at the head of the slab

export default {
  'imprint/club': s => restage(s, {}, s => {
    s.me = ['bumstead', [0, 0, 7.2, Math.PI]]; s.init = [guest({ k: 0.8 })];
    s.cast = { ...s.cast, p1: ['man', 't0_0', 'sitTable'], p3: ['man3', 't3_0', 'sitSlump'] };
    nth(s, 0, () => [cam(singer({ a: [0.5, 0.3], d: [1.2, 1.7], dur: 4 })), 2.2, cam('wide'), walk('me', [1.2, 0, 5.6], { gait: 'walkSlow', yaw: 2.6 }), 2.6]);
    nth(s, 2, c => [c[0], place('me', 'bar', { pose: 'sit' }), turn('me', 'emma'), look('me', 'emma'),
      cam(watcher({ d: 1.8, a: -0.7, push: 0.15, dur: 3 })), 1.6]);
    beat(s, 'tune', { cam: overShoulder(), steps: [cam(singer({ a: [-0.3, 0.2], d: 1.4, dur: 5 })), cam(watcher({ a: -0.4, push: 0.15, dur: 4 }))] });
    nth(s, 4, c => [cam(frame('emma', { a: 0.25, d: [3.2, 2.8], h: -0.5, drop: 0.35, fov: 38, dur: 4 })), ...c, 1.8]);
    beat(s, 'find', b => ({
      pre: [look('me', null), face('me', 1.57), look('me', [7.05, 1.1, 3.65])],
      items: b.items.map((it, i) => ({ ...it, cmds: i === 0
        ? [turn('me', 1.57), cam(near('bar', [-0.2, 0.9, 1.75], [-0.65, 0, 1.1], { push: 0.2, dur: 3, fov: 38, ap: 0.5 })), 0.8, hold('me', 'papers'), upper('me', 'read'), look('me', null), ...it.cmds, cam(close('me', { a: 0.7, d: 1.3, h: 0.1, fov: 34 })), act('me', 'sigh'), 1.2, upper('me'), hold('me')]
        : [hold('me', 'photo'), upper('me', 'examine'), cam(close('me', { a: -0.6, d: 1.2, h: -0.1, fov: 34, roll: 0.05 })), 0.7, ...it.cmds, upper('me'), hold('me')] })),
    }));
    nth(s, 6, () => [turn('me', 'emma'), look('me', 'emma'), cam(overShoulder({ fov: [26, 34], dur: 3 })), 1.6,
      cam(from(g => rel(g, 'stage', -1.6, -0.7, 1.75), 'me', { fov: 40, ap: 0.3, push: 0.05, dur: 3 })), 1.8, fadeOut(0.8)]);
    return s;
  }),

  'imprint/plan': s => restage(s, {
    'plan:1': [[cuts([3, onTable()], [6, across('book', { left: 0.9, y: 1.6, fov: 38, drop: -0.25 })]), act('book', 'reach')]],
    'plan:2-3': [
      [across('s1', { left: -0.8, fov: 36 }), act('s1', 'shake'), ...allLook(['book', 'hand', 'wall'], 's1')],
      [close('s1', { with: 'book', a: -0.4, d: 1.3, h: -0.2, fov: 34, roll: -0.06 }), act('s1', 'recoil')],
    ],
    'plan:4-5': [
      [close('book', { with: 's1', a: 0.45, d: 1.4, h: -0.25, fov: 34 }), ...allLook(['book'], [0, 1, -3])],
      [look('book', null), close('book', { a: [0.6, 0.2], d: 1.25, h: -0.3, fov: 32, push: 0.15, dur: 6 })],
    ],
    'plan:6': [[close('hand', { with: 'book', a: -0.35, d: 1.3, h: -0.2, fov: 32, push: 0.18, dur: 4 }), ...allLook(['book', 's1', 'wall', 'sleep', 's2', 's3', 's4'], 'hand')]],
  }, s => {
    s.cast = { book: ['book', ring(1.25), { hold: 'cane' }], s1: ['stranger', ring(-1.2)], hand: ['hand', ring(-0.15, 3.6)], wall: ['wall', ring(0.55, 3.7)], sleep: ['sleep', ring(0.2, 4.3)],
      s2: ['stranger2', ring(-0.7, 4.2)], s3: ['stranger3', ring(-2.2, 4.2)], s4: ['stranger', ring(2.3, 4.3)] };
    s.init = [below];
    nth(s, 0, () => [black, cam('vast'), fadeIn(1), 2.6, cam(shot([-5, 1.0, 4.5], [0, 1.6, -3], { to: [-4.2, 1.3, 3.4], fov: 50, dur: 4, ap: 0.1 })), 2]);
    watched(s, 0, c => c, shot([3.5, 3.8, 2.5], [0, 1.2, -3], { fov: 46 }));
    watched(s, 1, c => [walk('s1', ring(-1.2, 3.2), { speed: 1 }), ...c], mid('s1', { with: 'book', a: -0.6, d: 2.6 }));
    watched(s, 2, c => [...c, look('book', null)], mid('book', { a: 0.5, d: 2.6, h: -0.3 }));
    watched(s, 3, c => [cam(across('hand', { left: -1, y: 1.5, fov: 42, drop: -0.3 })), move('hand', ring(0.05, 3.2), { speed: 1.2, yaw: 2.2 }), turn('hand', 'book'), ...c,
      maybe('ranks', 1, 1.2), sfx('alienClick', null, 0.7), cam(shot([0.5, 7.5, 3.5], [0, 1, -3], { to: [0.3, 9, 4.5], fov: 50, dur: 3, ap: 0 })), 1.8, maybe('ranks', 0, 1)],
    mid('hand', { with: 'book', a: -0.6, d: 2.8 }));
    return s;
  }),

  'imprint/dose': s => restage(s, {
    volume: [
      [close('book', { with: 'me', a: 0.4, d: 1.6, h: -0.4, fov: 36 })],
      [close('me', { with: 'book', a: 0.5, d: 1.5, fov: 36, drop: 0.15 }), upper('me', 'holdUp'), later(2.5, upper('me'))],
    ],
    object: [
      [close('s1', { with: 'book', a: 0.5, d: 1.5, h: -0.15, fov: 36, roll: 0.05 }), act('s1', 'recoil')],
      [mid('wall', { with: 'hand', a: -0.5, d: 1.9, h: -0.2, fov: 38 })],
      [turn('hand', 'wall'), close('hand', { with: 'wall', a: 0.45, d: 1.35, h: -0.15, fov: 34 })],
      [close('hand', { with: 'wall', a: [0.3, 0.1], d: 1.15, h: -0.1, fov: 30, push: 0.12 })],
      [mid('s1', { with: 'book', a: 0.7, d: 1.8, h: -0.3, fov: 38 }), act('s1', 'shake')],
      [close('wall', { with: 's1', a: -0.5, d: 1.4, fov: 34 })],
      [shot([1.9, 1.2, -5.6], 'book', { off: [0, -0.3, 0], to: [1.7, 1.25, -5.8], fov: 42, ap: 0.3, dur: 6 }), maybe('dais', 1.4, 2)],
      [close('s1', { with: 'book', a: 0.5, d: 1.5, h: 0.1, fov: 36, roll: -0.06 })],
      [close('book', { a: 0.15, d: 1.5, h: -0.5, fov: 38, push: 0.15, dur: 3 }), maybe('ranks', 1, 1.5), sfx('alienClick', null, 0.6)],
    ],
    sting: [[close('me', { a: 0.5, d: 1.2, h: -0.35, fov: 36 })]],
  }, s => {
    s.init = [below];
    s.me = ['schreber', [5.5, 0, 6.5, -2.6], { gait: 'limp', hold: 'syringe' }];
    s.cast = { ...s.cast, hand: ['hand', [-1.5, 0.3, -3.2, 1.3]], wall: ['wall', [2.9, 0.3, -1.6, -1.9]], s1: ['stranger', [-2.9, 0.3, -1.2, 2.3]], sleep: ['sleep', [2.2, 0, 0.9, -2.7]] };
    nth(s, 0, () => [cam('main'), walk('me', [4.6, 0, 4.8]), 2.4, cam(frame('me', { a: 0.5, d: 2.4, h: -0.4, drop: 0.4, fov: 44, dur: 3 })), walk('me', [4.0, 0, 3.6]), 1.6]);
    nth(s, 2, c => [place('me', [1.5, 0.3, -4.3, -2.6]), turn('book', 'me'), ...allLook(['hand', 'wall', 's1'], 'me'), ...c, upper('me'), ...allLook(['hand', 'wall', 's1'], null)]);
    nth(s, 3, c => {
      const [obj, sting] = said(c), on = { ...obj.on };
      const part = (r, a, b) => ({ say: r, on: Object.fromEntries(Object.entries(on).filter(([i]) => i >= a && i <= b).map(([i, v]) => [i - a + 1, v])) });
      on[7] = on[7].filter(x => !x?.place && !x?.swap);
      return [turn('book', 's1'), turn('me', 'hand'), part('object:1-6', 1, 6),
        // he gives himself up to the slab
        cam(shot([1.8, 2.6, -1.2], [-0.6, 1.4, -4], { to: [1.5, 2.8, -1.6], fov: 44, dur: 3 })), move('hand', [-0.9, 0.3, -3.8], { speed: 1.2 }),
        { fade: 1, dur: 0.3 }, ...lieDown, place('me', doc), place('book', [-1.7, 0.3, -5.9, 0.75]), place('wall', [2.4, 0.3, -2.6, -2.1]), place('s1', [-2.2, 0.3, -2.4, 2.3]), sfx('latch'),
        cam(slabCam([-0.9, 2.1, -3.9], { to: [-0.75, 2.0, -4.05], fov: 38, dur: 3 })), { fade: 0, dur: 0.4 }, 1.0,
        part('object:7-9', 7, 9), pose('book'), maybe('ranks', 0, 2), maybe('dais', 1, 2), sting];
    });
    beat(s, 'balance', b => ({
      cam: shot([-1.2, 1.95, -3.5], [0.3, 1.55, -4.6], { to: [-1.0, 1.9, -3.7], fov: 42, ap: 0.4, dur: 8 }),
      pre: [b.pre, place('me', doc), hold('me', 'syringe'), hide('dose'), pose('me', 'work')],
      steps: [[pose('me'), act('me', 'inject'), 0.5, b.steps[0]], [b.steps[1], cam(slabCam([-0.75, 1.95, -4.1], { to: [-0.6, 1.9, -4.25], fov: 36, roll: 0.08, dur: 4 })), ease({ warp: 0.25 }, 2)]],
    }));
    nth(s, 5, c => [cam(slabCam([0.3, 1.95, -3.8], { to: [0.2, 1.85, -4.1], fov: [40, 30], roll: [0, 0.2], dur: 1.5, hand: 3 })), pose('me'), hold('me'), ...c.filter(x => !x?.flash).map(x => (x?.post ? { ...x, dur: 1, bg: true } : x)), 0.9, ...c.filter(x => x?.flash), 0.3]);
    return s;
  }),

  'imprint/woken': s => restage(s, {
    'done:1': [[close('book', { a: -0.4, d: 1.6, h: -0.3, fov: 36 })]],
    'done:2-3': [
      [slabCam([0.75, 2.05, -4.3], { to: [0.62, 2.0, -4.4], fov: 34, dur: 4 }), act('hand', 'laugh')],
      [slabCam([-0.55, 2.0, -4.3], { to: [-0.45, 1.95, -4.42], fov: 32, roll: [0, 0.12], dur: 5 }), sfx('sting', null, 0.5)],
    ],
  }, s => {
    s.cast = { ...s.cast, hand: ['hand_bare', 'slabTop', { pose: 'lieStrapped', fixed: true }], schreber: ['schreber', doc, { gait: 'limp', hold: 'syringe' }], book: ['book', [-1.3, 0.3, -5.6, 0.9], { hold: 'cane' }] };
    s.init = [below];
    const over = slabCam([-0.9, 2.1, -3.4], { off: [0.2, 0, 0.2], fov: 42 });
    watched(s, 0, c => [cam(shot([1.9, 2.0, -3.4], [0.4, 1.55, -4.6], { to: [1.6, 1.95, -3.6], fov: 40, ap: 0.4, dur: 3 })), act('schreber', 'pull'), sfx('inject', null, 0.5), 0.8, hold('schreber'),
      walk('schreber', [1.9, 0.3, -3.6], { yaw: -2.2 }), look('book', 'hand'), ...said(c), 0.4], over);
    watched(s, 1, c => [cam(slabCam([0.9, 2.0, -3.8], { to: [0.75, 1.95, -4.0], fov: 36, dur: 2 })), { actor: ['hand', { tremble: 0.6 }] }, 1.0, { actor: ['hand', { tremble: 0 }] }, look('hand', 'book'),
      ...said(c), ...clueOf(c), cam(close('book', { with: 'hand', a: 0.5, d: 1.4, h: -0.3, fov: 34 })), mood('book', 'cold'), 1.4, fadeOut(0.8)], over);
    return s;
  }),
};
