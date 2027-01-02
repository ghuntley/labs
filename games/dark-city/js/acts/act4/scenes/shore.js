// Lessons on a remembered shore. The shore belongs to another act; places are measured from its marks and things.
import { restage, cmds, face, look, pose, act, hold, cam, set, sfx, clue, flash, shake, route,
  track, look2, mood, off, before, along2, put, go2, turn2, fx2, anyShot, view, cu, pair, over2, rush, followMe, unfollow, later } from '../stage.js';

const MEM = 0.45;
const calm = { memory: MEM, warp: 0, aberration: 0 }, wild = { memory: 1, warp: 0.7, aberration: 0.6 };
const arrive = [{ fade: 1, dur: 0, color: 0xfff0d8 }, { fade: 0, dur: 0.9, bg: true }, rush(wild, calm, 1.6), sfx('whooshMemory', null, 0.5)];
const leave = [sfx('whooshMemory', null, 0.7), rush(calm, wild, 0.6), { fade: 1, dur: 0.6, color: 0xfff0d8 }];
const cutIn = [flash(0.4, 0xfff0d0), rush({ warp: 0.5 }, { warp: 0 }, 0.8)];

// Faces against the sky, from a child's height.
const up = (id, o = {}) => cu(id, 'me', { ang: 0.4, dist: 1.25, up: -0.4, drop: 0.08, fov: 40, push: 0.12, ap: 0.5, ...o });
const boy = (from, o = {}) => cu('me', from, { ang: -0.4, dist: 1.0, up: -0.15, drop: 0.06, fov: 40, push: 0.1, ap: 0.5, ...o });
const exact = (id, where, o) => g => g.exec({ place: [id, where(g)], ...o });
const run = (id, where, o = {}) => g => route(id, [where(g).slice(0, 3)], { gait: 'run', speed: 4, ...o })(g);
// Where a thing comes to rest once fully moved.
const rest = (id, lift = 0) => g => { const t = g.things[id], m = t.move || [0, 0, 0]; return [t.pos[0] + m[0], Math.max(0, t.pos[1] + m[1]) + lift, t.pos[2] + m[2], 0]; };
const base = (id, lift = 0) => g => { const t = g.things[id]; return [t.pos[0], Math.max(0, t.pos[1]) + lift, t.pos[2], 0]; };
// A short exercise held in one composed view.
const fixed = (b, { per, ...o }) => ({ ...b, stay: true, ...(b.targets ? { targets: b.targets.map(t => ({ ...t, any: true, range: 80, ...per })) } : {}), ...o });
const toys = [0, 1, 2, 3].map(i => 'toy' + i);
const toysMid = (lift = 1) => g => { const c = [0, lift, 0, 0]; for (const id of toys) { const p = g.things[id].pos; c[0] += p[0] / 4; c[2] += p[2] / 4; } return c; };

// ---------------------------------------------------------------- lesson one
const pier = (back, x = 0) => off('pierEnd', x, 0, -back, Math.PI);
const byBall = before('toy0', 'start', 4.0, 0.5);
const bySpire = before('spire', 'start', 7.5, -2.5);
// Beside the end of the cart, where nothing stands between them.
const byCart = off('kid', -1.7, 0, 0.9), vendorAt = off('vendor', 1.7, 0, 0.9);
// A companion stands ahead and to one side, clear of the camera behind.
const aside = (from, to, side, d = 1.5) => along2(from, to, d, side);
const ballCam = over2('toy0', { ang: 0.6, back: 2.4, up: 0.8, k: 0.55, fov: 50 });

// ---------------------------------------------------------------- lesson two
const shells = (lift = 0) => base('shell2', lift);
const byShells = before(shells(), 'start', 6.5, 3.5);
const byRaft = before(rest('raft'), 'start', 5, 0);
const shellCam = over2(shells(1.2), { th: 'shell2', ang: 0.55, back: 2.6, up: 0.9, k: 0.6, lift: 1.2, fov: 52, orbit: 0.3 });
const raftCam = over2(g => { const p = g.aim('raft'); p[1] += 0.8; return p; }, { th: 'raft', ang: -0.45, back: 3.0, up: 1.1, k: 0.5, fov: 50, orbit: -0.2 });

// ---------------------------------------------------------------- lesson three
const byFire = along2('truck', 'home', 4.5, 0);
const blaze = (lift = 4) => base('home', lift);
const steady = { fn(g, t) {
  const T = g.task, v = T?.v || 0, x = T?.x || 0, h = g.me.head(), f = blaze(0)(g), yaw = Math.atan2(f[0] - h[0], f[2] - h[2]);
  const ang = yaw - 0.75 + v * 0.3, r = 1.15 - v * 0.35;
  return { pos: [h[0] + Math.sin(ang) * r, h[1] - 0.05, h[2] + Math.cos(ang) * r], at: [h[0], h[1] - 0.06, h[2]], fov: 38, ap: 0.5, roll: x * 0.12 + Math.sin(t * 1.3) * 0.02 * (1 - v) };
} };

// ---------------------------------------------------------------- lesson four
const karlAt = off('post', 9, 0, 1.0, Math.PI);
const boyAt = before(karlAt, 'start', 7, 0);
const byToys = before(toysMid(0), 'start', 7.0, -1.5);
const toyCam = over2(toysMid(1.8), { ang: 0.35, back: 3.4, up: 1.1, k: 0.65, fov: 62, orbit: 0.2, dur: 10 });

export default {
  'remember/vendor': s => restage(s, {
    set: { init: [mood('me', 'joy'), mood('mother', 'warm'), mood('father', 'warm'), mood('schreber', 'warm'), put('mother', off('porch', 0.3, 0, 0.2)), put('father', aside(byBall, 'toy0', 3.5, 3)), face('father', 'toy0')] },
    beats: {
      0: cmds(arrive, cam('main'), 2.6,
        cutIn, exact('me', pier(30)), run('me', pier(46)), cam(track('me', [0.6, 1.0, 3.4], [0, 0.9, 0], { to: [0.4, 1.0, 2.6], dur: 3, fov: 50, roll: 0.05 })), 2.4,
        cutIn, put('me', byBall), face('me', 'toy0'), face('father', 'me'), cam(boy(null, { ang: 0.5, up: -0.25, push: 0.15, dur: 2.5 })), mood('me', 'curious'), 1.6, face('me', 'toy0')),
      1: b => fixed(b, { time: 1.8, pre: [put('me', byBall), face('me', 'toy0')], cam: ballCam,
        then: [cam(ballCam), act('me', 'laugh'), act('father', 'laugh'), mood('me', 'joy'), 1.2] }),
      2: b => fixed(b, { pre: [put('me', bySpire), face('me', 'spire'), put('father', aside(bySpire, 'spire', -4, 3)), face('father', 'spire'), cutIn],
        cam: over2(base('spire', 1.5), { th: 'spire', ang: -0.55, back: 3.2, pull: 2.5, up: 0.7, rise: 0.8, k: 0.6, lift: 2.2, fov: 58, orbit: -0.3 }),
        per: { then: [sfx('rise'), fx2('dust', base('spire', 0.5), 2, { color: 0xd8b888 })] },
        then: [act('me', 'laugh'), cam(boy('spire', { ang: 0.6, up: -0.2 })), mood('me', 'awe'), 1.4, sfx('shopBell', 'cart'), mood('me', 'joy')] }),
      3: { pre: [followMe('father'), act('schreber', 'wave'), later(3, act('mother', 'wave'))] },
      4: cmds(unfollow('father'), put('me', byCart), put('schreber', vendorAt), put('father', off('kid', 0.3, 0, 0.2)), look2('me', 'schreber'), face('father', 'schreber'),
        cam(view('kid', [-5, 1.2, -1.2], { at: [-1, 1.2, 1.4], to: [-4.6, 1.2, -0.9], dur: 3, fov: 48 })), act('schreber', 'give'), 1.2, 'vendor',
        cam(boy('schreber', { ang: -0.6, up: 0.1 })), mood('me', 'smile'), 1.0, leave),
    },
    say: { vendor: { 1: [up('schreber', { ang: -0.5, dist: 1.3, up: -0.4 }), later(1.5, act('schreber', 'nod'))] } },
  }),

  'remember/post': s => restage(s, {
    set: { init: [set('spire', 1, 0), put('me', byShells), face('me', 'shell2'), put('schreber', aside(byShells, shells(), -3.4, 2.5)), face('schreber', 'me'), mood('me', 'curious'), mood('schreber', 'proud')] },
    beats: {
      0: cmds(arrive, cam(shellCam), act('schreber', 'point'), 2.0),
      1: b => fixed(b, { time: 3, pre: [put('me', byShells), face('me', 'shell2')], cam: shellCam,
        then: [cam(shellCam), fx2('memoryFlash', shells(3), 1), 0.8] }),
      2: b => fixed(b, { pre: [cutIn, put('me', byRaft), face('me', 'raft'), put('schreber', aside(byRaft, rest('raft'), 3.2, 1.5)), face('schreber', 'raft')],
        cam: raftCam,
        per: { then: [sfx('wave'), fx2('splash', rest('raft', 0.3), 2)] }, then: [cam(raftCam), act('me', 'laugh'), 1.0] }),
      3: cmds(put('me', byRaft), put('schreber', before(byRaft, rest('raft'), -0.4, 1.5)), look2('me', 'schreber'), mood('me', 'joy'), 'post',
        cam(boy('schreber', { up: 0.1 })), mood('me', 'curious'), 1.0, hold('schreber'), pose('schreber', 'kneel'), 'why',
        clue('A lifetime in one dose', 'Schreber switched the syringe. These memories were made to train you.'), leave),
    },
    say: {
      post: { 1: [up('schreber', { dist: 1.4 }), act('schreber', 'nod')], 2: [up('schreber', { ang: 0.3, dist: 1.1, roll: 0.05 }), hold('schreber'), act('schreber', 'point')] },
      why: { 1: cu('schreber', 'me', { ang: 0.55, dist: 1.2, up: -0.1, push: 0.15 }), 2: [cu('schreber', 'me', { ang: 0.4, dist: 1.0, up: -0.1, push: 0.2, dur: 6, roll: -0.05 }), rush(calm, { memory: 0.7, warp: 0.25, aberration: 0.3 }, 5)] },
    },
  }),

  'remember/fire': s => restage(s, {
    set: { post: { memory: 0.3, exposure: 0.8 }, init: [put('me', byFire), face('me', 'home'), put('schreber', before(byFire, blaze(0), 1.5, 3.5)), face('schreber', 'me'), mood('me', 'fear'), mood('schreber', 'tender')] },
    beats: {
      0: cmds(arrive, sfx('fireIgnite'), cam(anyShot('home', view('truck', [0, 2.5, 6], { world: true, at: [0, 2, 0], look: 'home', lift: 2, fov: 55, fit: false }))), 2.6,
        cam(over2(blaze(2), { ang: -0.35, back: 2.2, up: 0.9, k: 0.4, fov: 52, fit: false })), go2('schreber', before(byFire, blaze(0), 0.6, 1.0), { speed: 2 }), 1.4,
        put('schreber', before(byFire, blaze(0), 0.6, 1.0)), look2('me', 'schreber'), pose('schreber', 'kneel'), 'fire',
        cam(boy('schreber', { ang: -0.6, up: 0 })), mood('me', 'sad'), 1.0),
      1: b => ({ ...b, cam: steady, pre: [put('me', byFire), face('me', 'home'), put('schreber', before(byFire, blaze(0), -0.5, 1.3), { pose: 'kneel' }), face('schreber', 'me'), look('schreber', 'me'), sfx('heartbeat')],
        steps: [[mood('me', 'sad'), sfx('heartbeat'), fx2('embers', blaze(3), 3)], [mood('me', 'tense'), sfx('woodBreak'), shake(0.2)], [mood('me', 'defiant'), sfx('breath')]] }),
      2: cmds(cam(over2(blaze(3), { ang: -0.3, back: 2.5, pull: 3, up: 0.8, rise: 1, k: 0.5, dur: 3, fov: 55, fit: false })), fx2('embers', blaze(4), 4), sfx('collapse', 'home', 0.6), 1.8, leave),
    },
    say: { fire: { 1: cu('schreber', 'me', { ang: 0.6, dist: 1.15, up: -0.05, push: 0.2, dur: 6, roll: 0.05 }) } },
  }),

  'remember/karl': s => restage(s, {
    set: { init: [set('spire', 1, 0), put('karl', karlAt), put('me', boyAt), put('schreber', aside(byToys, toysMid(0), 3.2, 1.5)), face('karl', 'me'), face('me', 'karl'), mood('me', 'joy'), mood('karl', 'joy'), mood('schreber', 'proud')] },
    beats: {
      0: cmds(arrive, 'karl:1', go2('me', before(karlAt, boyAt, 1.3), { gait: 'run', speed: 4 }), 'karl:2', put('me', before(karlAt, boyAt, 1.3)), look2('me', 'karl'),
        cam(pair('me', 'karl', { dist: 3.2, up: -0.2, drop: 0.3 })), act('karl', 'laugh'), act('me', 'laugh'), 1.4),
      1: b => fixed(b, { pre: [cutIn, put('me', byToys), turn2('me', toysMid()), put('karl', aside(byToys, toysMid(0), -3.6, 2.5)), turn2('karl', toysMid()), face('schreber', 'me')],
        cam: toyCam,
        per: { then: [act('karl', 'gasp')] }, then: [cam(toyCam), act('karl', 'laugh'), act('me', 'laugh'), 1.2] }),
      2: cmds(put('me', byToys), put('schreber', before(byToys, toysMid(0), 0.3, 1.5)), look2('me', 'schreber'), 'karl:3', leave),
    },
    say: { karl: {
      1: [boy('karl', { dist: 1.2, drop: 0.15 }), act('me', 'wave')],
      2: [up('karl', { dist: 2.0, up: -0.3, drop: 0.2 }), act('karl', 'wave')],
      3: [up('schreber', { ang: -0.45, dist: 1.3 }), later(2, act('schreber', 'laugh'))],
    } },
  }),
};
