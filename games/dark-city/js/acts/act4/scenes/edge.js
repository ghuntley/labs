import { restage, cmds, walk, move, place, face, look, pose, act, hold, show, hide, cam, set, sfx, fx, music, amb, all, seq, over,
  clue, shake, debris, glide, heard, shot, push, close, mid, low, high, ots, two, orbit, look2, mood, free, byHand, quiet, drive, unfollow, actor } from '../stage.js';

export default {
  'edge/wall': s => restage(s, {
    beats: {
      0: { pre: [mood('me', 'hopeful'), mood('schreber', 'fear')] },
      1: cmds(unfollow('schreber', 'bumstead'), place('me', [0.2, 0, 6.5, 3.14]), place('bumstead', [0.7, 0, 9.5, 3.14]), place('schreber', [-0.5, 0, 11, 3.14]),
        cam(shot([0.3, 1.6, 12.5], [0, 2.2, -8], { to: [0.2, 1.6, 10.5], dur: 3, fov: 45, ap: 0.2 })), walk('me', [0.2, 0, 4.2], { speed: 1.3 }), walk('bumstead', [1.0, 0, 6.5]), walk('schreber', [-0.6, 0, 7.6]), 2.4,
        cam('reveal'), amb('room'), music('sorrow'), walk('me', 'mid', { speed: 1.1 }), walk('bumstead', 'b5', { speed: 1.8 }), walk('schreber', 'doc', { speed: 1.2 }), 4.5,
        place('me', 'mid'), place('bumstead', 'b5'), place('schreber', 'doc')),
      3: cmds(place('me', 'wallF'), cam(shot([0.9, 1.7, -5.6], [-0.6, 1.6, -7.6], { to: [0.6, 1.65, -6.0], dur: 3, fov: 40, ap: 0.6 })), act('me', 'reach', { dur: 1.6 }),
        cam(push([1.5, 2.2, -3.5], [3.9, 7.2, -7.4], 0.2, { fov: 30, dur: 2.5 })), look('me', [3.9, 7.2, -7.4]), 1.8, look('me', null), amb('room'),
        face('me', 'schreber'), 'wall:1-2', face('me', 'plug'), 'wall:3'),
      4: b => ({ ...b, at: [-0.5, 1.8, -7.7], stay: true, sound: 'tear', done: 'tear', burst: 'paper', pre: [place('me', 'wallF')], each: byHand({ each: drive('patch') }, 'tear', { sfx: 'tear', gap: 0.6 }), cam: shot([2.4, 1.5, -3.6], [-0.6, 1.8, -7.4], { fov: 50, roll: 0.06 }) }),
      5: cmds(set('patch', 1, 0.3), act('me', 'tear'), fx('dust', 'patch', 1.2), walk('bumstead', [1.6, 0, -4.6], { speed: 2 }), 'wall:4', place('bumstead', [1.6, 0, -4.6, -2.3])),
      7: b => ({ ...b, at: [-0.5, 1.8, -7.7], stay: true, each: byHand({ each: drive('plug') }, 'smash', { sfx: 'brickHit', gap: 0.65, with: ['bumstead'] }), cam: shot([-3.2, 1.3, -3.4], [0.2, 1.7, -7.4], { fov: 52, roll: -0.07 }), pre: [place('me', [-1.1, 0, -6.6, 3.0]), place('bumstead', 'wallF2'), hold('bumstead', 'pipe')] }),
      8: cmds(set('plug', 2, 0), show(['lip', 'voidlight']), sfx('wind'), debris('plug', 'brick', 30), shake(0.7), hold('me'), hold('bumstead'),
        place('me', [-1.6, 0, -5.6, 2.9]), place('bumstead', [0.7, 0, -6.6, 3.3]), act('bumstead', 'stumble'), cam(shot([-3.6, 1.0, -3.2], [-0.4, 1.8, -8], { fov: 55, roll: 0.1 })), 1.2,
        amb('space'), music('wonder'), act('me', 'pull'), walk('bumstead', [0.7, 0, -6.0], { speed: 1, yaw: 3.4 }), cam('hole'), 3.5, 'breach', clue('Beyond the wall', 'No ocean. Only stars.')),
      9: cmds(show(['hand', 's1', 's2', 's3']), place('hand', [0, 0, 11, 3.14]), sfx('sting'), music('battle'), cam(shot([0.4, 0.7, 1.5], [0, 1.8, 8], { to: [0.3, 0.9, 3], dur: 4, fov: 45, roll: -0.08 })),
        face('me', 'hand'), face('bumstead', 'hand'), pose('schreber', 'cower'), move('hand', [0, 0, 5.2], { speed: 2.2 }), 'truth', free),
      10: b => ({ ...b, pre: [over('fight'), place('hand', 'f4'), pose('schreber', 'cower')], traps: [
        { at: 'stack', hit: [-2, 0, -2.5], label: 'Hurl the crates', cmds: [set('stack', 1, 0.6, { ease: 'out', bg: true }), debris([-3, 1, -3], 'wood', 20)], sfx: 'woodBreak', fx: 'splinters' },
        { at: 'masonry', hit: [2.5, 0, -3.5], label: 'Bring down the masonry', cmds: [set('masonry', 1, 0.7, { ease: 'in', bg: true }), debris([3.5, 1, -3.5], 'brick', 24)], sfx: 'collapse', fx: 'rubble' }] }),
      11: cmds(hide(['s1', 's2']), show('s3', [0.2, 0, -6.2, 3.6]), place('s3', [0.2, 0, -6.2, 3.6], { pose: 'grapple' }), place('bumstead', [-0.6, 0, -6.7, 0.9], { pose: 'grapple' }), hold('bumstead', 'revolver'), place('me', [-3, 0, -2, 2.6]),
        cam(shot([1.8, 1.4, -4.2], [-0.3, 1.5, -6.6], { fov: 45, roll: 0.12 })), sfx('gunshot'), fx('muzzle', 'bumstead'), 0.4, sfx('gunshot'), fx('muzzle', 'bumstead'), 0.3,
        cam(shot([2.2, 1.8, -1.5], [-0.5, 1.9, -8], { to: [1.2, 1.9, -3.5], dur: 2, fov: 55 })), pose('bumstead', 'float'), pose('s3', 'float'),
        all(glide('bumstead', [-1.2, 2.4, -22], 1.8, { ease: 'in' }), glide('s3', [0.6, 3.2, -21], 1.8, { ease: 'in' }), seq(0.5, walk('me', [-0.6, 0, -6.2], { speed: 4 }))),
        cam(shot([-4.5, 4.2, -27], [-0.8, 2.6, -18], { to: [-6, 4.5, -33], at2: [-2, 2.4, -25], dur: 3, fov: 55, roll: 0.3, roll2: 0.6 })), glide('bumstead', [-3, 1, -30], 2.5, { bg: true, ease: 'linear' }), glide('s3', [1.5, 4.5, -29], 2.5, { bg: true, ease: 'linear' }),
        'lost', hide(['bumstead', 's3'])),
    },
    say: {
      wall: { 1: mid('schreber', { from: 'me', ang: 0.35, dist: 2.6, push: 0.2 }), 2: close('me', { from: 'schreber', ang: -0.5, push: 0.15 }), 3: close('me', { ang: 1.0, dist: 1.0, up: -0.2, roll: 0.12, push: 0.2, dur: 1.5 }), 4: mid('bumstead', { from: 'me', ang: -0.4, roll: -0.08 }) },
      breach: { 1: close('me', { ang: 0.55, dist: 1.0, push: 0.15 }), 2: shot([-2.8, 2.3, -3.0], [-0.3, 1.8, -9], { to: [-2.2, 2.1, -3.8], dur: 4, fov: 50 }) },
      truth: { 1: low('hand', { ang: 0.25, dist: 2.0, up: -0.6, push: 0.2, roll: -0.08 }) },
      lost: { 1: '-' },
    },
  }),

  'edge/surrender': s => restage(s, {
    set: { init: [place('hand', [0.55, 0, 3.45, 3.3]), place('emma', [0.25, 0, 3.0, 3.14]), mood('emma', 'fear'), place('me', [0.6, 0, -2.5, 0.05])] },
    beats: {
      1: { cam: close('emma', { from: 'me', ang: 0.25, dist: 1.3, push: 0.1 }) },
      3: b => ({ ...b, each: quiet(b.each), cam: orbit('me', [3, 1.6], [0.6, 1.6], 2.6, 3.6, { dur: 5, fov: 45, roll: 0.15 }) }),
    },
    say: {
      hostage: {
        1: shot([1.7, 1.75, -4.0], [0.3, 1.5, 3.2], { to: [1.5, 1.75, -3.4], dur: 5, fov: 36, fov2: 28, ap: 0.4 }),
        2: shot([-0.5, 1.55, 0.2], [0.6, 1.6, -2.5], { to: [-0.3, 1.55, -0.4], dur: 5, fov: 34, ap: 0.5 }),
        3: close('hand', { from: 'me', ang: 0.55, dist: 1.6, drop: 0.2, push: 0.15 }),
        4: close('emma', { from: 'me', ang: -0.25, dist: 1.3, drop: 0.15, roll: 0.08 }),
        5: close('me', { from: 'emma', ang: 0.3, push: 0.2 }),
        6: low('hand', { from: 'me', ang: 0.5, dist: 2.4 }),
        7: close('hand', { from: 'me', ang: 0.2, dist: 1.4, push: 0.3, dur: 3, roll: -0.1 }),
        8: high('me', { ang: 0.6, push: -0.4, dur: 3 }),
      },
    },
  }),

  'dawn/hand': s => restage(s, {
    beats: {
      1: b => ({ ...b, at: [0, 1.5, -7.9], stay: true, drive: 'form', time: 5, decay: 0, burst: 'pulse', cam: shot([3.4, 1.6, 3.5], [-0.4, 2.2, -8], { to: [2.2, 1.8, 0.5], dur: 8, fov: 55 }), pre: [place('me', [0.8, 0, -1.5, 3.14])], steps: [[sfx('grind'), shake(0.3)], [sfx('rise'), shake(0.3)], [sfx('fuse'), fx('dust', [0, 1, -7.5], 2)]] }),
      2: cmds(heard, set('form', 1, 0), show('hand'), place('hand', [4.2, 0, 3.2, -2.3]), actor('hand', { tremble: 0.4 }), 'hand:1', look2('me', 'hand'), walk('me', [2.8, 0, 1.8], { speed: 1.6 }), music('sorrow'), 2.2, place('me', [2.8, 0, 1.8, 0.785]), face('hand', 'me'), 'hand:2-8'),
      3: { cam: two('me', 'hand', { side: 1, dist: 4.5 }) },
      4: cmds(act('me', 'point'), 'hand:9-10', cam(shot([1.2, 1.6, 0.5], [1, 1.5, 8], { fov: 45 })), walk('hand', [0, 0, 26], { gait: 'stagger', speed: 1.5 }), 3.5, hide('hand')),
    },
    say: {
      hand: {
        1: shot([1.5, 1.6, -0.5], [4.2, 1.6, 3.2], { to: [2.0, 1.6, 0.2], dur: 4, fov: 35, ap: 0.5 }),
        2: ots('hand', 'me'), 3: ots('me', 'hand', { side: -1 }), 4: close('hand', { from: 'me', ang: 0.5 }), 5: [close('me', { from: 'hand', ang: -0.5 }), act('me', 'shrug')],
        6: close('hand', { from: 'me', ang: 0.7, push: 0.2, dur: 6 }), 7: two('me', 'hand', { side: -1, dist: 4.2, up: -0.3 }), 8: close('me', { from: 'hand', ang: -0.35, push: 0.15 }),
        9: close('me', { from: 'hand', ang: -0.6, dist: 1.4 }), 10: mid('hand', { from: 'me', ang: 0.4, push: -0.2 }),
      },
      kind: { 1: close('me', { from: 'hand', ang: -0.4 }), 2: close('hand', { from: 'me', ang: 0.4 }) },
    },
  }),

  'dawn/door': s => restage(s, {
    set: { init: [show('sunlight'), set('form', 1, 0), set('sunlight', 0.08, 0)] },
    beats: {
      0: b => ({ ...b, items: [{ ...b.items[0], act: 'openDoor', stand: [0, 0, -6], cmds: [
        place('me', [0.25, 0, -6.3, 3.14]), cam(shot([1.6, 1.5, -2.8], [0, 1.5, -8], { to: [1.1, 1.55, -3.8], dur: 4, fov: 48 })),
        set('sundoor', 1, 3, { sfx: 'creak', bg: true }), set('sunlight', 1, 2.5, { bg: true }), amb('sea'), sfx('wave'), 2.4,
        cam(shot([0.45, 1.68, -7.6], [0.25, 1.66, -6.3], { to: [0.4, 1.68, -7.3], dur: 3, fov: 34, ap: 0.6 })), mood('me', 'awe'), 2.6,
        cam(shot([-0.35, 1.75, -4.6], [0, 1.3, -14], { to: [-0.3, 1.75, -5.6], dur: 5, fov: 52, ap: 0.1 })), walk('me', [0.3, 0, -7.3], { speed: 0.6 }), 2.8, { post: { exposure: 1.5 }, dur: 2, bg: true }, 0.8, { fade: 1, dur: 1.5, color: 0xfff4e0 }] }] }),
    },
  }),
};
