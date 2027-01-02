import { restage, cmds, walk, move, place, face, pose, act, hold, show, hide, cam, set, sfx, fx, music, note, sleep, strain, shot, close, mid, low, ots, look2, mood, track, route } from '../stage.js';

const fell = (who, p = 'lie') => [sleep(who, { pose: p }), sfx('bodyFall')];

export default {
  'glass/foyer': s => restage(s, {
    set: { init: [place('hand', [0, 0, 11.5, Math.PI]), place('wall', [-0.6, 0, 12.3, Math.PI]), place('sleep', [0.6, 0, 12.6, Math.PI]), pose('cop', 'read'), hold('cop2', 'clipboard'), pose('c4', 'armsCrossed')] },
    beats: { 0: b => ({ ...b, points: [
      { ...b.points[0], cam: shot([0.9, 1.75, 1.6], [0, 1.5, 10], { fov: 45 }), cmds: [
        cam(shot([0.9, 1.75, 1.6], [0, 1.5, 10], { to: [0.7, 1.8, 2.0], dur: 6, fov: 42, fov2: 34 })), sfx('door'), set('front', 1, 1.2, { bg: true }),
        walk('wall', 'in2', { speed: 1.3, direct: true }), walk('sleep', 'in4', { speed: 1.2, direct: true }), walk('hand', 'in1', { speed: 1.4, direct: true }), 3.2,
        set('front', 0, 1.5, { bg: true }), cam(shot([-3.6, 1.2, 3.6], [0, 1.4, 6.5], { to: [-3.3, 1.3, 4.2], dur: 4, fov: 50 })), 1.8,
        place('hand', 'in1'), place('wall', 'in2'), place('sleep', 'in4'), pose('cop'), 'foyer:1'] },
      { ...b.points[1], cam: shot([2.2, 2.0, 7.2], [0, 1.4, 3.5], { fov: 45 }), cmds: [
        cam(close('hand', { from: 'cop', ang: 0.35, dist: 1.6, up: -0.2 })), pose('hand', 'command'), strain('hand', 0.4), 'foyer:2',
        cam(shot([2.6, 2.6, 1.2], [0, 0.8, 2.6], { fov: 50, roll: 0.08 })), fx('ripple', 'cop'), sfx('tunePush'), fell('cop'), strain('hand', 0), pose('hand'), 1.2] },
      { ...b.points[2], cam: 'gallery', cmds: [
        hold('cop2'), look2('cop2', 'wall'), mood('cop2', 'fear'), 'foyer:3', pose('wall', 'command'), strain('wall', 0.4), 'foyer:4',
        cam(shot([1.2, 4.5, 0.8], [-0.3, 0.6, 6.8], { to: [1.0, 4.6, 1.4], dur: 4, fov: 62 })), fx('shockwave', 'wall', 2), sfx('tunePush'), fell(['cop2', 'c3', 'c4']), strain('wall', 0), pose('wall'), 2] },
    ] }) },
    say: { foyer: {
      1: mid('cop', { from: 'hand', ang: 0.45, dist: 2.0, up: 0.1 }),
      3: mid('cop2', { from: 'wall', ang: 0.5, roll: 0.08 }),
      4: low('wall', { from: 'cop2', ang: -0.4, dist: 1.8, up: -0.6, push: 0.2, roll: -0.08 }),
    } },
  }),

  'glass/chief': s => restage(s, {
    beats: {
      1: cmds(place('me', 'chiefF'), act('chief', 'wave'), 'chief:1', sfx('sting'), music('dread'),
        show('hand', [0.2, 0, -3.5, Math.PI]), show('wall', [0.5, 0, -2.2, Math.PI]),
        cam(shot([6.6, 1.9, -7.6], [1.6, 1.4, -6], { to: [6.3, 1.85, -7.4], dur: 4, fov: 50 })),
        walk('me', [3.6, 0, -7.8], { speed: 1.5, yaw: 0.6 }), route('wall', [[0.6, 0, -5.8], [2.3, 0, -5.4]], { speed: 1.8 }), route('hand', [[0.4, 0, -6.1], [3.9, 0, -6.2]], { speed: 1.9, wait: true }),
        place('me', [3.6, 0, -7.8, 0.6]), look2('hand', 'chief'), face('wall', 'chief'), mood('chief', 'fear'), 'chief:2',
        pose('hand', 'command'), strain('hand', 0.4), 'chief:3', cam(shot([4.2, 2.2, -4.0], [5.8, 1.0, -6], { fov: 48, roll: 0.1 })), fx('ripple', 'chief'), sfx('tunePush'), fell('chief'), strain('hand', 0), pose('hand'), 1),
      2: cmds(place('me', [3.6, 0, -7.8, 0.3]), cam(shot([6.4, 2.4, -8.4], [2.2, 1.2, -5.6], { fov: 55 })),
        route('hand', [[0.4, 0, -6], [0, 0, 6]], { speed: 2.2 }), route('wall', [[0.6, 0, -6], [0.6, 0, 7]], { speed: 2.2 }), note('They are searching the wrong wing. This is your chance.', 3), 3, hide(['hand', 'wall'])),
    },
    say: { chief: {
      1: ots('chief', 'me', { side: -1 }),
      2: close('hand', { from: 'chief', ang: 0.45, dist: 1.6, up: -0.15, push: 0.15 }),
      3: close('chief', { from: 'hand', ang: -0.4, dist: 1.3, roll: 0.1, push: 0.2, dur: 1.5 }),
    } },
  }),

  'syringe/cell': s => restage(s, {
    beats: {
      0: cmds(cam(track('me', [0.7, 1.5, 2.6], [0, 1.5, 0], { yaw: Math.PI, to: [0.5, 1.6, 1.8], dur: 4, fov: 42 })), 'cell'),
      1: b => ({ ...b, pre: [place('s1', [0, 0, -4, Math.PI]), walk('s1', 'corr2', { speed: 1.2 }), sfx('alienClick')] }),
      2: b => ({ ...b, items: [{ ...b.items[0], cmds: [place('me', [-0.5, 0, -25.0, Math.PI]), cam(shot([1.8, 1.6, -23.4], [-0.2, 1.3, -26], { fov: 48 })), hold('me', 'key'), sfx('keys'), act('me', 'reach', { dur: 0.6 }), sfx('unlock'), hold('me'),
        set('cell', 1, 0.9, { sfx: 'cellDoor' }), move('john', [0.8, 0, -24.2], { speed: 2.2, yaw: -1.57 })] }] }),
      3: b => ({ ...b, pre: [{ follow: ['john', 'me'] }, place('s1', [0, 0, -15, Math.PI]), music('chase')] }),
    },
  }),
};
