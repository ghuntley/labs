import { restage, cmds, say, over, place, pose, act, show, hide, cam, set, shift, city, sfx, fx, music, all, seq, shake, flash, debris, strain, lift, glide, heard,
  shot, close, mid, low, two, orbit, track, duelCam, look2, mood, actor, quiet } from '../stage.js';

const topple = i => [city('p' + i, b => ({ h: b.h * 0.5, damage: 1, lean: 0.3, twist: 0.5 }), 3, { bg: true, sfx: 'collapse', shake: 0.4 }),
  g => { if (g.fast) return; const b = g.city.get('p' + i); g.emit('fx', { name: 'explosion', pos: [b.x, b.top, b.z], scale: 6 }); g.emit('debris', { pos: [b.x, b.top, b.z], kind: 'stone', count: 24, size: 2 }); }];
const towers = [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'p' + i);
const air = { fit: false };
const mended = g => { const m = g.things.mend; m.n = (m.n || 0) + 1; g.exec({ set: ['mend', m.n / 5], dur: 2, bg: true }); };

export default {
  'duel/below': s => restage(s, {
    beats: {
      1: b => ({ ...b, cam: orbit('me', [3.2, 2.2], [1.6, 0.8], 0.4, 1.4, { dur: 5, fov: 50, roll: 0.12 }) }),
      2: cmds(actor('me', { fixed: false }), place('me', 'foot', { pose: null }), set('slab', 1, 0.4), debris([0, 1, -4], 'metal', 24), shake(0.7), fx('shockwave', 'me', 4),
        cam(low('me', { ang: 0.5, dist: 3.5, seek: true, push: -0.3, dur: 2 })), act('me', 'tuneBurst'),
        glide('book', [0, 3, -14], 1.2), pose('book', 'float'), set('engine', 2, 2, { bg: true }), sfx('machineStart')),
      4: cmds(hide(['f1', 'f2', 'f3', 'f4', 'f5']), 'free:2'),
      6: b => ({ ...b, cmds: [cam(mid('schreber', { from: 'me', ang: 0.5, seek: true })), ...b.cmds] }),
      7: b => ({ ...b, cmds: [cam(two('me', 'book', { seek: true, dist: 12, up: -0.8, fov: 55 })), ...b.cmds] }),
      10: b => ({ ...b, cam: duelCam('me', 'book', { ang: 2.3, k: 0.9, up: 0.8, bias: true, roll: 0.06 }) }),
      11: cmds(cam('vast'), pose('me', 'float'), pose('book', 'float'), sfx('collapse'), shake(1), debris([0, 20, 0], 'stone', 40, 1), fx('shockwave', [0, 2, 1], 8),
        all(lift('me', 30, 4, { ease: 'in' }), lift('book', 34, 4, { ease: 'in' }), seq(0.5, say('rise', { cam: 'vast' }))), flash(1, 0xa0c0ff)),
    },
    say: {
      free: { 1: close('me', { abs: 0.6, dist: 1.3, up: 1.0, drop: 0, push: 0.25, dur: 2.5, roll: 0.1 }), 2: mid('schreber', { from: 'me', ang: 0.4, seek: true, roll: -0.08 }) },
      freed: { 1: close('schreber', { from: 'me', ang: 0.4, seek: true }) },
      book1: { 1: low('book', { from: 'me', ang: 0.35, dist: 2.6, push: 0.25, dur: 4, roll: -0.08 }), 2: close('me', { from: 'book', ang: -0.35, up: -0.25, push: 0.2, dur: 3 }) },
    },
  }),

  'duel/sky': s => restage(s, {
    beats: {
      0: cmds(place('me', [3, 5, 8, 3.14]), place('book', [-3, 8, -6, 0]), cam('burst'), sfx('collapse'), sfx('impact'), fx('shockwave', [0, 10, 0], 12), fx('explosion', [0, 6, 0], 4), debris([0, 15, 0], 'stone', 40, 2), shake(0.8),
        all(glide('me', 'start', 3.5, { ease: 'out' }), glide('book', 'foe', 3.5, { ease: 'out' })),
        actor('me', { fixed: false }), actor('book', { fixed: false }), look2('me', 'book'),
        cam(shot([150, 150, 230], [0, 110, 0], { to: [120, 150, 200], dur: 5, fov: 50, ap: 0 })), 2.5, cam('main'), 2),
      2: b => ({ ...b, steps: [topple(1), [over('book3'), topple(3), city(['p0', 'p5'], { h: 90, twist: 0.6 }, 4, { bg: true })], [...topple(6), sfx('thunder'), flash(0.4, 0x90b0ff)]] }),
      3: cmds(heard, place('me', 'duelJ'), place('book', 'duelB'), look2('me', 'book'), city(['p2', 'p4'], { h: 110 }, 2, { bg: true }), cam(shot([10, 78, -14], [0, 70, -45], { to: [7, 75, -20], dur: 2, fov: 60 })), 1.5),
      4: b => ({ ...b, fronts: b.fronts.map(f => ({ ...f, then: [fx('shockwave', f.b, 10), sfx('grind')] })) }),
      5: b => ({ ...b, cam: duelCam('me', 'book', { ang: 2.2, k: 0.85, up: 3, bias: true, roll: 0.08 }), steps: [topple(7), [fx('shockwave', [0, 71, -39], 8), sfx('thunder'), debris([0, 66, -39], 'stone', 20, 1)]] }),
      6: cmds(cam(close('book', { ...air, from: 'me', ang: 0.5, dist: 2.2, roll: -0.1 })), act('book', 'throw'), sfx('knife'), 0.5, show('blade'), shift('blade', [0, 71.5, -46], 0), { slowmo: 1.2 },
        cam(shot([3.5, 72.2, -33], [0, 71.5, -40], { to: [2.5, 72, -32], dur: 2, fov: 45, roll: 0.1 })), sfx('whoosh'), shift('blade', [0, 71.5, -35], 1.5, { ease: 'out' })),
      7: b => ({ ...b, cam: orbit([0, 71.5, -33.5], 6, 0.8, 1.9, 1.2, { dur: 6, fov: 50, roll: 0.1, ap: 0.3 }), each: quiet((g, v) => { const t = g.things.blade; t.yaw = v * Math.PI; t.pos[2] = -35 + (1 - v) * 2.5; }, 0.5) }),
      8: cmds(cam(shot([4, 72.5, -42], [0, 71.4, -47], { fov: 45, roll: -0.12 })), shift('blade', [0, 71.3, -47.5], 0.35, { ease: 'in' }), hide('blade'), sfx('stab'), flash(0.6, 0x80b0ff), fx('tuneHit', 'book', 3), act('book', 'hitHeavy'), 'end'),
      9: cmds({ chaos: 0.2, churn: 0 }, set('core', 0.3, 4, { bg: true }), cam(shot([14, 76, -40], [0, 70, -60], { to: [12, 70, -54], at2: [0, 60, -74], dur: 2.4, fov: 55 })),
        all(glide('book', [0, 57, -74], 2.2, { ease: 'in', arc: 6 }), seq(2.05, set('tower', 1, 2.2, { ease: 'linear', bg: true }), sfx('crash'), sfx('woodBreak'), sfx('waterRush'), sfx('splashBig'),
          fx('splash', [0, 59, -75], 10), fx('explosion', [0, 59, -75], 3), fx('alienDeath', [0, 59, -75], 6, { color: 0x60a0ff }), sfx('alienSqueal'), shake(0.8))),
        hide('book'), flash(0.7, 0xffa040), debris([0, 58, -75], 'wood', 30, 0.8), set('storm', 0, 5, { bg: true }), 2.5, music('triumph'),
        cam(close('me', { ...air, ang: 0.5, dist: 1.6, up: -0.2, push: 0.15, dur: 3 })), mood('me', 'weary'), 2.5, cam('over'), 4.5),
    },
    say: {
      taunt: { 1: [close('book', { ...air, from: 'me', ang: 0.4, dist: 1.2, up: -0.15, push: 0.25, dur: 4 }), strain('book', 0.6)], 2: [close('me', { ...air, from: 'book', ang: -0.4, dist: 1.2, push: 0.2, dur: 3 }), strain('book', 0)] },
      end: { 1: close('book', { ...air, from: 'me', ang: 0.3, dist: 1.2, roll: 0.15, push: 0.2, dur: 2 }) },
    },
  }),

  'dawn/mend': s => restage(s, {
    beats: {
      0: cmds(pose('me', 'floatTune'), cam(track('me', [1.3, 2.3, 2.6], [0, 2.0, 0], { to: [1.0, 2.3, 2.0], dur: 4, fov: 40, ap: 0.5 })), 'mend', cam(track('me', [3, 5, -7], [0, -25, 60], { to: [5, 8, -12], dur: 5, fov: 60 })), 3),
      1: b => ({ ...b, targets: b.targets.map(t => ({ ...t, then: [mended, sfx('fuse'), fx('spiral', t.b, 12, { color: 0xffd090 })] })) }),
      2: cmds(city(towers, (b, i) => ({ h: 60 + (i % 3) * 12, damage: 0, twist: 0, lean: 0 }), 3.5, { stagger: 0.25, bg: true, sfx: 'rise' }),
        g => { for (const b of g.city.list) if (!b.fixed && !/^p\d$/.test(b.id) && b.damage > 0) g.city.to(b, { damage: 0, lean: 0 }, g.fast ? 0 : 3); }, set('mend', 1, 3, { bg: true }), set('core', 1, 3, { bg: true }), cam('over'), 5),
    },
  }),
};
