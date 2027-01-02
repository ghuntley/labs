import { board, hid } from '../../../story/kit.js';
import { restage, cmds, walk, place, face, look, pose, act, cam, set, shift, sfx, amb, clue, shake, music, all, seq, shot, close, mid, look2, mood, unfollow, followMe, route, ride, show, hide, fx, actor, hold } from '../stage.js';
import { wayX } from '../outskirts.js';

const N = Math.PI;
const on = (dx, z, yaw = N) => [wayX(z) + dx, 0, z, yaw];
// Should anyone reach the slabs before they have moved, they give way at once.
const giveWay = g => { g.things.shift.tick = (t, dt) => { if (t.v < 1 && g.me && g.me.p[2] < -16) t.v = Math.min(1, t.v + dt * 0.6); }; };

const speed = v => ({ prop: ['car', { speed: v }] });
const flee = g => { const a = g.actor('schreber'); if (g.fast) return; g.moveTo(a, 'run2', { speed: 3.0, gait: 'run' }); };

const scenes = {
  'syringe/bridge': s => restage(s, {
    set: { init: [shift('car', [-1.6, 0, -26], 0, { yaw: 0 }), board('bumstead'), board('me', 'pass'), board('schreber', 'back'), mood('schreber', 'anxious')] },
    beats: {
      0: cmds(cam('main'), speed(9), all(shift('car', [-1.6, 0, 4], 4.2, { ease: 'out', yaw: 0.12 }), seq(2.6, sfx('brakes'), speed(2))), speed(0),
        cam(shot([3.8, 0.9, 11], [-1.6, 1.1, 4.5], { to: [3.4, 1.0, 10.4], dur: 4, fov: 45 })), sfx('carDoor'), place('bumstead', 'b1'), place('me', 'start'), 0.5, sfx('carDoor'), place('schreber', 's1'),
        walk('bumstead', [-0.6, 0, 7.5], { speed: 1.3 }), walk('me', [-3.0, 0, 7.2], { speed: 1.2 }), act('schreber', 'lookAround'), 1.8),
      1: { r: 2.5, pre: [walk('bumstead', 'brink2', { speed: 1.6 }), walk('schreber', [2.2, 0, 6], { speed: 1.0, yaw: 0 })] },
      2: cmds(place('bumstead', 'brink2'), place('me', 'brink'), place('schreber', [2.2, 0, 6, 0]), cam(shot([2.6, 2.0, 9.5], [-0.5, 0.8, 40], { to: [2.2, 2.8, 11.5], at2: [0, 1.5, 50], dur: 5, fov: 52 })), 2.6, 'bridge:1',
        clue('The missing bridge', 'Where a bridge stood yesterday there is only black water.'),
        cam(shot([6.5, 1.2, 21], [12.5, -1.5, 17.2], { to: [7.5, 0.9, 20.6], dur: 3, fov: 42 })), look('me', [12.5, -1.5, 17]), 1.8, look('me', null),
        cam(shot([3.4, 1.3, 0.5], [2.2, 1.4, 6], { fov: 45, roll: 0.08 })), face('schreber', N), 0.5, sfx('stepGravel'), music('chase'), flee, 1.0, face('me', N)),
      3: { r: 2.4, pre: [flee] },
      4: cmds(place('schreber', [1.5, 0, -16.5, N], { pose: null }), place('me', [1.4, 0, -14.6, N]), place('bumstead', [-1, 0, -6, N]),
        cam(shot([4.6, 1.1, -17.5], [1.5, 1.0, -15.8], { fov: 48, roll: -0.1 })), act('me', 'shove'), 0.25, sfx('bodyFall'), act('schreber', 'stumble'), shake(0.3), 0.5,
        place('schreber', [1.5, 0, -17, 0.2], { pose: 'sitGround' }), place('me', [1.2, 0, -15.9, N + 0.25], { pose: 'crouch' }), music('mystery'),
        walk('bumstead', [0, 0, -12.5], { speed: 2.5 }), 'bridge:2-3', pose('me'), pose('schreber'), act('schreber', 'getUp'), 1.2),
    },
    say: {
      bridge: { 1: close('bumstead', { ang: 0.6, dist: 1.4, up: -0.15, push: 0.12 }),
        2: close('me', { from: 'schreber', ang: 0.55, dist: 1.3, up: -0.35, roll: 0.08 }),
        3: close('schreber', { from: 'me', ang: -0.6, dist: 1.3, up: 0.45, push: 0.12 }) },
    },
  }),

  'edge/outskirts': s => restage(s, {
    set: { me: ['john', on(0.2, 13)], cast: { bumstead: ['bumstead', on(1.0, 15), { follow: 'me' }], schreber: ['schreber', on(-0.8, 17.5), { gait: 'limp' }] },
      secrets: [{ ...s.secrets[0], at: 'false' }], cam: { dist: 3.6 }, init: [giveWay, mood('schreber', 'fear'), mood('me', 'tense')] },
    beats: {
      0: cmds(unfollow('bumstead'), sfx('slosh'), cam(shot([-3.5, 0.2, 28], [0.5, 1.2, 16], { to: [-2.6, 1.0, 25], at2: [0.3, 2.0, 10], dur: 6, fov: 50 })),
        place('me', on(0.3, 17)), place('bumstead', on(1.3, 18.3)), place('schreber', on(-0.9, 19.2)),
        walk('me', on(0.3, 11.5), { speed: 1.4 }), walk('bumstead', on(1.2, 13), { speed: 1.4 }), walk('schreber', on(-0.8, 15.5), { speed: 1.0 }), 4,
        place('me', on(0.3, 11.5, 0.3)), place('bumstead', on(1.2, 12.6, -0.5)), place('schreber', on(-0.8, 14.6, 2.8)), look2('me', 'schreber'), face('bumstead', 'schreber'),
        'far:1', walk('bumstead', on(0.2, 13.8), { speed: 1.3 }), 0.8, 'far:2', act('bumstead', 'push'), 0.6, face('schreber', N), face('me', N), face('bumstead', N), followMe('bumstead', 'schreber')),
      1: { r: 4, pace: 1.3, via: ['m1', 'm1b', 'm2', 'm2b'], each: [
        [sfx('wave', null, 0.3), sfx('grind'), sfx('groan', null, 0.7), shake(0.25), set('shift', 1, 4.5, { ease: 'linear', bg: true })], [],
        [sfx('wave', null, 0.6), amb('sea'), sfx('wind', null, 0.5)]] },
      2: cmds(set('shift', 1, 0), unfollow('schreber', 'bumstead'), place('me', [0.2, 0, -71, N]), place('bumstead', [1.2, 0, -68.5, N]), place('schreber', [-0.9, 0, -67, N]),
        cam('main'), walk('me', [0.2, 0, -75], { speed: 1.1 }), walk('bumstead', [1.5, 0, -73.5], { speed: 1.4 }), walk('schreber', [-1.3, 0, -72.8], { speed: 1.6 }), sfx('wave', null, 0.8), 3.6,
        place('me', [0.2, 0, -75, N]), place('bumstead', [1.5, 0, -73.5, N]), place('schreber', [-1.3, 0, -72.8, N]), look('me', [0, 3, -84]), 'sound', look('me', null)),
      3: { r: 2.2, then: [place('me', [0.1, 0, -82, N]), cam(shot([3.0, 1.3, -78.5], [0, 1.6, -84], { to: [2.4, 1.4, -79.5], dur: 4, fov: 48 })), act('me', 'push'), 0.4,
        set('door', 1, 1.6, { sfx: 'creak', bg: true }), sfx('door'), sfx('wave'), 1.0, route('me', [[0, 0, -88]], { speed: 1.6 }),
        place('bumstead', [-0.2, 0, -79.5, N]), place('schreber', [-1.2, 0, -78.8, N]), route('bumstead', [[0.3, 0, -86]], { speed: 1.8 }), route('schreber', [[-0.3, 0, -85]], { speed: 1.4 }), 2.2] },
    },
    say: {
      far: { 1: [mid('schreber', { from: 'me', ang: 0.5, dist: 2.0, push: 0.15, up: -0.1 }), act('schreber', 'shake')], 2: close('bumstead', { from: 'schreber', ang: -0.45, dist: 1.3, up: -0.2 }) },
      sound: { 1: close('me', { ang: 0.5, dist: 1.2, up: -0.1, push: 0.15, dur: 3 }) },
    },
  }),
};

// ---------------------------------------------------------------- the Fremont
const BX = -5.3, BZ = 15, FL = 0.6;
const seat = (x, z, yaw = 0) => [x, FL + 0.02, z, yaw];
const inBus = (x, y, z) => [BX + x, y, BZ + z];
const bus = p => ({ prop: ['bus', p] });
// The bus draws near while Anna walks to the stop.
const near = g => { const b = g.things.bus; b.pos[2] = -45; b.tick = (t, dt) => { const d = BZ - 12 - t.pos[2]; t.speed = Math.max(0, Math.min(9, d * 0.8)); t.pos[2] += t.speed * dt; }; };
const aboard = (who, x, z, yaw, p = null) => ride(who, 'cabin', [x, FL, z, yaw], p);
const riders = [['p1', 'woman2', -0.85, 1.0], ['p2', 'man', 0.8, -0.6], ['p3', 'woman', -0.8, -1.4]];

scenes['dawn/fremont'] = s => restage(s, {
  set: { me: ['anna', 'seat', { pose: 'sit', fixed: true }],
    cast: { cabbie: hid('cabbie', 'stop'), man: hid('karl', 'stop'), ...Object.fromEntries(riders.map(([id, is]) => [id, hid(is, 'stop')])) } },
  beats: {
    0: cmds(cam('main'), 4, cam('window'), mood('me', 'weary'), 1.2, act('me', 'wake'), 1.2, act('me', 'sigh', { dur: 1.5 }),
      actor('me', { fixed: false }), place('me', 'switch', { pose: null }), cam('front'), set('booth', 0, 0.3, { sfx: 'latch' }), 0.8,
      act('me', 'reach', { dur: 0.6 }), sfx('switchThrow'), set('marquee', 0, 0.5, { ease: 'in' }), 1.0,
      act('me', 'pickUp', { dur: 0.5 }), hide('case'), hold('me', 'suitcase'), walk('me', [-10.5, 0.14, 3], { speed: 1.4 }), 1.6),
    1: { r: 2.5, pre: [actor('me', { fixed: false }), pose('me'), set('marquee', 0, 0), set('booth', 0, 0), hide('case'), hold('me', 'suitcase'), near] },
    2: cmds(place('me', 'stop'), cam(shot([-9.6, 1.5, BZ + 9], [BX, 1.8, BZ + 2], { to: [-9.4, 1.6, BZ + 8.4], dur: 5, fov: 48 })),
      g => { const b = g.things.bus; b.tick = null; b.pos[2] = Math.max(b.pos[2], BZ - 22); }, bus({ speed: 5 }),
      all(shift('bus', [BX, 0, BZ], 3, { ease: 'out' }), seq(1.8, sfx('brakes'))), bus({ speed: 0, doorOpen: 1 }), sfx('hiss'), fx('steamPuff', [BX, 0.4, BZ + 3], 0.6), 0.8,
      cam(shot([-10, 1.7, BZ - 1], [-6.5, 1.5, BZ + 4], { fov: 45 })), walk('me', 'board', { speed: 1.2 }), 1.2),
    3: cmds(bus({ tick: null }), shift('bus', [BX, 0, BZ], 0), hide('bus'), show(['cabin', 'cabbie', 'man', ...riders.map(r => r[0])]),
      ride('cabbie', 'cabin', seat(0.65, 3.8), 'sitDrive'), ride('man', 'cabin', seat(0.62, 1.8), 'sit'), riders.map(([id, , x, z]) => ride(id, 'cabin', seat(x, z), 'sit')),
      aboard('me', -0.25, 3.7, 1.4), cam(shot(inBus(-0.1, 2.3, -0.4), inBus(0.1, 1.8, 3.9), { to: inBus(-0.05, 2.25, 0.2), dur: 5, fov: 50 })), 0.8,
      'bus:1-2', aboard('me', -0.15, 2.3, 2.1), look('man', 'me'), 'bus:3-5', look('man', null),
      ride('me', 'cabin', seat(-0.7, 2.6), 'sit'), hold('me'), cam(close('me', { ang: 0.5, dist: 1.0, fit: false, push: 0.1, dur: 3 })), mood('me', 'wistful'), 2.2,
      hide(['cabin', 'cabbie', 'man', 'me', ...riders.map(r => r[0])]), show('bus'), bus({ doorOpen: 0, speed: 6 }), sfx('hiss'), sfx('carStart'),
      cam(shot([-9.5, 1.6, BZ - 4], [BX, 1.6, BZ + 6], { to: [-9, 2.2, BZ - 2], at2: [BX, 1.8, BZ + 30], dur: 5, fov: 50 })), shift('bus', [BX, 0, BZ + 55], 5, { ease: 'in' })),
  },
  say: {
    bus: {
      1: shot(inBus(0.9, 2.0, 4.5), inBus(-0.25, 2.1, 3.7), { fov: 40, ap: 0.5 }),
      2: shot(inBus(-0.6, 2.2, 4.5), inBus(0.65, 1.8, 3.8), { fov: 38, ap: 0.5 }),
      3: shot(inBus(0.3, 1.9, 1.4), inBus(-0.15, 2.1, 2.3), { fov: 42, ap: 0.5 }),
      4: [shot(inBus(-0.1, 2.15, 3.1), inBus(0.62, 1.8, 1.8), { fov: 34, ap: 0.5 }), act('man', 'nod')],
      5: shot(inBus(0.95, 1.95, 2.4), inBus(-0.15, 2.12, 2.3), { fov: 40, ap: 0.5 }),
    },
  },
});
export default scenes;
