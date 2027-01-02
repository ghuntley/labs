// Staging above the Automat and in the Murdochs' apartment.
import { walk, place, look, pose, act, hold, show, hide, swap, sfx, heard, iff, fadeOut, fadeIn } from '../../core/dsl.js';
import { guest } from './guest.js';
import { shot, close, mid, ots, two, restage, beat, nth, item, watched, cam, put, send, rel, toward, turn, meet, mood, upper, later, maybe, cuts, near, from } from './shots.js';

const clueOf = c => c.filter(x => x?.clue);
const said = c => c.filter(x => x?.say);
const black = { fade: 1, dur: 0 };
const up = (p, y) => [p[0], y, p[2]];

// ---------------------------------------------------------------- May's
const H1 = [-1.6, 0, -0.1, 2.8], W1 = [0.2, 0, 0.9, -2.4], M1 = [-2.3, 0, -1.5, 0.5];
const onHand = (o = {}) => close('hand', { with: 'wall', a: 0.5, d: 1.25, h: -0.12, fov: 32, ...o });
const onWall = (o = {}) => close('wall', { with: 'hand', a: -0.5, d: 1.3, h: -0.1, fov: 32, ...o });

// beside the bed
const E1 = [4.7, 0, 0.2, 1.7], G1 = [6.3, 0, -0.2, -1.3], G2 = [5.6, 0, 0.1, -1.5];
// afterwards, by the window, away from what lies on the floor
const E2 = [2.5, 0, -1.5, -1.0], G3 = [2.8, 0, -0.95, -1.2], B2 = [1.3, 0, -2.2, 1.2];

// ---------------------------------------------------------------- home
// Places hang off `byphoto`, the mark before the dresser: [fwd, left] with fwd toward the dresser.
const at = (g, f, l, turn = 0) => rel(g, 'byphoto', f, l, 0, turn);
const eye = (f, l, y = 1.6) => g => up(rel(g, 'byphoto', f, l), g.pos('byphoto')[1] + y);
const byPhoto = g => at(g, 0.1, -0.4, 1.25); // beside the photograph and turned across it, so that both read from the room
const photoCam = (o = {}) => ({ ...near('photo', [0.6, 0.14, 0.24], [0, 0, 0.17], { fov: 34, ap: 0.6, push: 0.15, dur: 4, ...o }), face: false });
const flatWide = (o = {}) => from(eye(-1.9, 2.3, 1.65), 'hand', { off: [0, -0.5, 0], fov: 46, ap: 0.15, ...o });
// Hand and the photograph together, from the open side of the room.
const beside = (k = 0.3, o = {}) => ({ dur: 6, fn(g, t, rig) {
  const v = from(eye(-0.45, 1.35, 1.5), 'hand', { fov: 40, ap: 0.4, push: 0.1, dur: 6, ...o }).fn(g, t, rig), p = g.aim('photo');
  v.at = v.at.map((c, i) => c + (p[i] - c) * k); return v;
} });
const onPhone = g => at(g, 0.05, -0.3, 2.1);
const lift = v => g => { const th = g.things.phone; if (th) { th.drive = x => ({ open: x }); g.exec({ set: ['phone', v], dur: 0 }); } };

export default {
  'subway/may': s => restage(s, {
    'may:1-3': [
      [shot([-2.9, 1.0, -1.9], 'hand', { off: [0, -0.15, 0], fov: 46, ap: 0.4, push: 0.08, dur: 4 }), look('hand', 'may')],
      [onWall({ with: 'hand' })],
      [onHand({ with: 'may', a: -0.6 }), later(1.2, look('hand', 'wall'))],
    ],
    'may:4-7': [
      [ots('wall', 'hand', { sh: -1, fov: 34 })],
      [onHand({ push: 0.12, dur: 6 })],
      [cuts([1.8, onWall()], [4, mid('sleep', { with: 'hand', a: 0.5, d: 1.7, h: 0.2, fov: 38 })])],
      [onHand({ a: 0.3, d: 1.1, roll: 0.05 }), act('hand', 'shake')],
    ],
    'if:1-3': [
      [onWall({ a: -0.4 })],
      [close('hand', { with: 'may', a: [-0.9, -0.5], d: 1.2, h: -0.1, fov: 32, dur: 6 }), look('hand', 'may')],
      [close('hand', { with: 'may', a: -0.35, d: 1.0, h: -0.15, fov: 30, roll: [0.04, 0.1], push: 0.15, dur: 5 })],
    ],
    'if:4': [[close('hand', { with: 'may', a: -0.45, d: 1.15, h: -0.25, fov: 32, push: 0.12, dur: 5 })]],
  }, s => {
    s.cast = { hand: ['hand', H1], wall: ['wall', W1], sleep: ['sleep', [1.6, 0, -0.2, -1.9]], may: ['may_robe', M1, { pose: 'sitGround', mood: 'fear' }] };
    s.init = [guest({ color: 0xffc0a0 }), turn('hand', 'may'), turn('may', 'hand'), turn('wall', 'hand'), turn('sleep', 'hand'), look('may', 'hand')];
    nth(s, 0, () => [black, cam(shot([2.8, 2.3, 0.8], [-1.2, 0.9, -1], { to: [2.4, 2.1, 0.6], fov: 58, dur: 4, ap: 0.1 })), fadeIn(0.8), 1.4]);
    watched(s, 0, c => c, shot([0.9, 1.6, 2.0], [-1.6, 1.1, -0.8], { fov: 50 }));
    watched(s, 1, c => [meet('hand', 'wall'), look('hand', null), ...said(c)], mid('wall', { with: 'hand', a: -0.6, d: 2.2 }));
    watched(s, 2, c => {
      const L = said(c);
      const [first, ...rest] = [L[0].on[1], L[0].on[2], L[0].on[3]];
      return [{ say: 'if:1', on: { 1: first } },
        // he takes off the hat
        cam(shot([-0.4, 2.3, 1.9], [-1.8, 1.0, -0.6], { fov: 46, ap: 0.2, push: 0.06, dur: 2 })), swap('hand', 'hand_bare'), sfx('cloth', null, 0.6), turn('hand', 'may'), 1.0,
        { say: 'if:2-3', on: { 1: rest[0], 2: rest[1] } },
        cam(shot([0.6, 2.2, -0.2], [-1.0, 1.0, 2.0], { fov: 55, ap: 0.1 })), maybe('entry', 0.8, 0.6), walk('wall', 'door', { speed: 1.5 }), later(0.4, walk('sleep', [-1.2, 0, 2.3], { speed: 1.5 })), 1.6,
        L[1], cam(shot([-1.2, 0.8, -1.75], 'hand', { off: [0, -0.25, 0], fov: 46, ap: 0.4, push: 0.12, dur: 2, roll: 0.08 })), hide(['wall', 'sleep']), maybe('entry', 0, 0.5), sfx('doorClose'), 0.4, fadeOut(1.2), 0.8];
    }, mid('hand', { with: 'wall', a: 0.7, d: 2.2 }));
    return s;
  }),

  'drawing/may': s => restage(s, {
    why: [
      [close('bumstead', { with: 'me', a: 0.5, d: 1.4, h: -0.35, fov: 34 })],
      [close('me', { with: 'bumstead', a: -0.5, d: 1.25, h: 0.25, fov: 34, push: 0.1, dur: 6 }), act('me', 'shake')],
      [close('me', { with: 'bumstead', a: [-0.3, -0.15], d: 1.1, h: 0.15, fov: 32, dur: 5 })],
      [ots('bumstead', 'me', { sh: 1, fov: 36 }), act('bumstead', 'nod')],
    ],
    sound: [[close('me', { a: 0.5, d: 1.3, fov: 34, roll: 0.05, push: 0.12, dur: 3 }), look('me', [4, 1.2, -1])]],
    child: [
      [close('me', { with: 'girl', a: -0.5, d: 1.2, fov: 36 }), act('me', 'gasp')],
      [close('me', { with: 'girl', a: -0.35, d: 1.1, fov: 34, push: 0.1 }), mood('me', 'tender'), act('me', 'reach')],
    ],
    'found:1-2': [
      [close('bumstead', { with: 'me', a: -0.45, d: 1.4, h: -0.2, fov: 36 }), act('bumstead', 'startle')],
      [two('me', 'girl', { abs: true, a: -1.1, d: 2.2, k: 0.5, drop: 0.12, fov: 42, ap: 0.4 })],
    ],
  }, s => {
    s.init = [guest({ color: 0xd0dcf0 }), ...s.init, mood('me', 'anxious')];
    s.cast = { bumstead: ['bumstead', [0.1, 0, -1.3, -2.2]], girl: { is: 'girl', at: G1, hide: true, pose: 'sitGround', mood: 'fear' } };
    nth(s, 0, c => [turn('bumstead', 'me'), look('me', 'bumstead'), cam(shot([-2.8, 1.7, -0.6], [-0.5, 1.1, -1.9], { to: [-2.6, 1.6, -0.8], fov: 50, dur: 4, ap: 0.2 })), 1.4, ...said(c),
      cam(shot([-2.6, 1.8, -1.6], [-0.8, 1.2, 1.5], { fov: 50, ap: 0.1 })), walk('bumstead', [[-0.3, 0, -0.3], [-1.1, 0, 0.6], [-1, 0, 2.5]], { speed: 1.8 }), maybe('entry', 0.8, 0.8), 1.8, hide('bumstead'), maybe('entry', 0.2, 0.4), sfx('doorClose'), look('me', null)]);
    nth(s, 1, c => [pose('me'), place('me', [-2.2, 0, -1.3, 1.2]), ...c.filter(x => x?.over || x?.music)]);
    beat(s, 'go', { at: [1.9, 0, -0.4], r: 1.3, then: [heard, sfx('creak', [6, 1, -1]), cam(shot([1.2, 1.5, -0.6], [5, 1.1, -1], { to: [1.8, 1.5, -0.8], fov: 44, dur: 2.5, ap: 0.3 })), 0.8, sfx('paper', [6, 1, -1]), place('me', [1.9, 0, -0.6, 1.8]), ...said(s.beats[2].then), look('me', null)] });
    item(s, 'teddy', c => [cam(mid('me', { a: 0.6, d: 1.6, fov: 40, drop: 0.35 })), ...c, 0.8]);
    beat(s, 'find', b => ({ items: b.items.map(it => (it.at === 'teddy' ? it : { ...it, at: [6.2, 0.3, -0.5], stand: [4.8, 0, 0.2], cmds: [place('me', E1, { pose: 'kneel' }), cam(shot([4.0, 0.9, -0.6], [6.2, 0.35, -0.4], { to: [4.2, 0.85, -0.55], fov: 46, ap: 0.3, dur: 2 })), 0.8,
      show('girl', G1), pose('girl', 'sitGround'), meet('me', 'girl'), look('girl', 'me'), look('me', 'girl'), sfx('sting', null, 0.4), cam(close('girl', { with: 'me', a: 0.4, d: 1.2, h: 0.25, fov: 38 })), 1.0, ...said(it.cmds.flat(3))] })) }));
    beat(s, 'tune', b => ({ cam: shot([3.95, 1.25, -0.75], [5.6, 0.65, 0.05], { to: [4.1, 1.2, -0.7], fov: 52, ap: 0.3, dur: 5 }), begin: [b.begin, act('me', 'reach')], steps: [[pose('girl', 'crouch'), mood('girl', 'anxious')], [walk('girl', G2, { gait: 'walkSlow', pose: 'kneel', yaw: -1.5 })]] }));
    nth(s, 5, c => [heard, place('girl', G2, { pose: 'kneel' }), meet('me', 'girl'), cam(shot([4.6, 1.15, -1.3], [5.2, 0.8, 0.15], { fov: 46, ap: 0.3 })),
      iff('teddy', [act('me', 'give'), 0.6, hold('me'), hold('girl', 'teddy'), mood('girl', 'relieved'), 0.8], [act('me', 'reach'), mood('girl', 'relieved'), 1.0]),
      fadeOut(0.5), pose('girl'), pose('me'), place('me', E2), place('girl', G3), show('bumstead', B2), meet('me', 'bumstead'), turn('girl', 'bumstead'), look('me', null), look('girl', 'bumstead'), look('bumstead', 'girl'),
      cam(shot([1.6, 1.7, 0.4], [2.0, 1.1, -1.7], { fov: 52, ap: 0.2 })), fadeIn(0.6), ...said(c)]);
    nth(s, 6, c => [hold('bumstead', 'papers'), upper('bumstead', 'read'), look('bumstead', null), cam(close('bumstead', { a: 0.5, d: 1.2, h: -0.1, fov: 34 })), 0.8, ...c,
      cam(close('bumstead', { a: 0.3, d: 1.1, fov: 32, push: 0.12, dur: 2, roll: 0.05 })), upper('bumstead'), look('bumstead', 'girl'), 1.4, hold('bumstead'), fadeOut(0.8)]);
    return s;
  }),

  'riverside/flat': s => restage(s, {
    'flat:1': [[beside(0.25)]],
    'flat:2': [[cuts([2.2, photoCam()], [5, beside(0.08, { fov: 30, ap: 0.6, push: 0.2, dur: 5 })])]],
    'flat:3': [[cuts([2.5, ots('wall', 'hand', { sh: 1, fov: 34 })], [6, close('wall', { with: 'hand', a: 0.45, d: 1.3, h: -0.15, fov: 32 })])]],
  }, s => {
    s.init = [guest({ k: 0.6 }), put('hand', byPhoto), g => { g.actor('hand').lookAt = up(rel(g, 'byphoto', 0.6, 0.6), g.pos('byphoto')[1] + 1.3); }, put('wall', g => at(g, -2.4, 0.7)), turn('wall', 'hand'), put('sleep', g => at(g, -1.7, -0.3)), turn('sleep', 'hand')];
    watched(s, 0, c => {
      const L = said(c);
      return [cam(flatWide({ push: 0.12, dur: 4 })), 1.4, L[0], look('hand', 'photo'), act('hand', 'reach'), 0.6, L[1]];
    }, flatWide());
    watched(s, 1, c => [look('hand', null), send('wall', g => toward(g, 'hand', 'wall', 1.7), { speed: 1.4 }), meet('hand', 'wall'), ...said(c)], mid('wall', { with: 'hand', a: 0.7, d: 2.2 }));
    watched(s, 2, c => [cam(close('hand', { with: 'wall', a: -0.5, d: 1.2, fov: 32, push: 0.15, dur: 3 })), look('hand', 'photo'), 1.0, ...c, look('hand', 'wall'), mood('hand', 'smug'),
      cam(close('hand', { with: 'wall', a: -0.35, d: 1.05, h: -0.15, fov: 30, push: 0.12, dur: 2.5, roll: 0.05 })), 1.6, fadeOut(0.8)], mid('hand', { with: 'wall', a: -0.6, d: 2 }));
    return s;
  }),

  'guidebook/call': s => restage(s, {
    call: [
      [close('me', { a: 0.55, d: 1.5, drop: 0.15, fov: 38 })],
      [close('me', { a: [0.75, 0.5], d: 1.2, fov: 32, dur: 4 }), look('me', 'bumstead')],
      [close('me', { a: 0.25, d: 1.2, h: -0.1, fov: 34, hand: 1.5 }), look('me', null)],
      [ots('bumstead', 'me', { sh: 1, fov: 38, ap: 0.4, drop: 0.2 }), look('me', 'bumstead')],
    ],
    'caught:2': [[ots('bumstead', 'me', { sh: 1, fov: 34 }), act('bumstead', 'nod')]],
  }, s => {
    s.init = [guest({ k: 0.6 }), mood('me', 'anxious'), put('bumstead', g => at(g, -2.2, 1.3)), turn('bumstead', 'phone')];
    beat(s, 'find', b => ({ items: b.items.map(it => { const c = it.cmds.flat(3), i = c.findIndex(x => x?.say); return { ...it, cmds: [put('me', onPhone), lift(1), ...c.slice(1, i + 1), upper('me'), lift(0), sfx('phoneHang'), look('me', null)] }; }) }));
    nth(s, 2, c => [send('bumstead', g => toward(g, 'me', 'bumstead', 1.5), { speed: 1.6 }), meet('me', 'bumstead'), ...said(c)]);
    beat(s, 'go', { pre: [{ follow: ['bumstead', 'me'] }], then: [{ follow: ['bumstead', null] }, put('me', g => rel(g, 'door', 0.05, 0.1)), put('bumstead', g => rel(g, 'door', -0.9, 0.9, 0, -0.5)), cam(near('door', [-2.6, -1.6, 1.7], [-0.3, 0.4, 1.2], { fov: 50, ap: 0.15, push: 0.08, dur: 2 })), act('me', 'openDoor'), sfx('door'), 0.7, fadeOut(0.6)] });
    return s;
  }),
};
