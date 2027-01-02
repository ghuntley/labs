import { cut, run, over, walk, move, place, face, look, pose, act, hold, show, hide, set, ease, sfx, fx, music, amb, all, seq, side, shake, flash, swap, post, strain, glide, debris, city, wake, sleep } from '../../../core/dsl.js';
import { on, ots, two, shot, push, orbit, cuts, cam, talk, direct, beats, items, later, after, turn, live, mood } from '../lib/stage.js';
import { hid } from '../../../story/kit.js';
import { PHASE, southAt, spyAt, settle } from '../sets/goodwin.js';
import { lerp, clamp, smooth } from '../../../core/util.js';
import { T } from '../lib/tuning.js';

const FAMILY = ['jeremy', 'sylvia', 'jane', 'matthew'];
const V = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const enrich = () => FAMILY.flatMap(n => [swap(n, n + '_rich'), place(n, n + '2', { pose: 'sleepSlump' })]);

// Watches the house change, choosing its angle by how far the change has gone.
const REEL = [
  [0, (t, z) => ({ pos: V([-1.2, 1.36, z + 1.5], [-1.25, 1.34, z + 1.35], t), at: [-0.6, 1.1, 0], fov: 50 })],            // over John's shoulder
  [0.07, t => ({ pos: V([0.9, 1.5, 2.9], [1.3, 1.9, 4.3], t), at: V([0, 1.3, -2], [0, 1.8, -3], t), fov: 58, roll: 0.05 * Math.sin(t * 3) })],
  [0.3, t => ({ pos: V([-2.4, 0.9, 2.4], [-3.2, 1.1, 3.0], t), at: V([0.5, 1.4, -3.5], [0.5, 2.0, -4], t), fov: 58 })],
  [0.455, t => ({ pos: V([0.6, 1.3, 3.6], [0.4, 1.5, 3.0], t), at: V([0, 3.5, 0], [0, 6, 0.5], t), fov: 62 })],
  [0.565, (t, z) => ({ pos: V([-1.4, 1.25, z - 1.0], [-1.45, 1.25, z - 0.7], t), at: [-1.5, 1.2, z + 0.6], fov: 38, ap: 0.5 })],
  [0.625, t => ({ pos: [0, lerp(3.6, 4.8, t), 0.03], at: [0, 0, 0], fov: 58 })],                                           // straight down on the lengthening table
  [0.8, t => ({ pos: V([3.6, 2.6, 3.8], [2.8, 2.2, 4.2], t), at: [0, 1.2, -0.5], fov: 55 })],
  [0.895, t => ({ pos: V([1.7, 1.4, 1.0], [1.6, 1.45, 0.85], t), at: [0.95, 1.3, 0], fov: 40, ap: 0.7 })],
];
const reel = { fn(g) {
  const u = g.things.grow.v; let i = 0; while (i < REEL.length - 1 && u >= REEL[i + 1][0]) i++;
  const a = REEL[i][0], b = REEL[i + 1]?.[0] ?? 1;
  return { ap: 0.1, ...REEL[i][1](smooth((u - a) / (b - a)), southAt(u)) };
} };

// The change runs on its own clock while John keeps his footing, and stalls when he loses it.
const crank = g => {
  const th = g.things.grow; th.carry = true;
  if (g.fast) { th.goal = 1; settle(g); return; }
  g.tweens.push(dt => {
    const task = g.task; if (task?.b.k !== 'balance') return true;
    th.goal = Math.max(th.goal || 0, Math.min(1, task.v));
    if (th.v >= PHASE.swap && !th.swapped) { th.swapped = true; for (const n of FAMILY) g.exec(swap(n, n + '_rich')); g.emit('flash', { k: 0.25, color: 0xffe0b0 }); }
    return false;
  });
};

// Bumstead's coffee. Everything is measured from the cup and the man, whoever built the office.
const cupAt = g => { const c = g.things.coffee.pos, m = g.me.p, d = Math.hypot(c[0] - m[0], c[2] - m[2]) || 1; return { c: [c[0], c[1] + 0.07, c[2]], f: [(c[0] - m[0]) / d, (c[2] - m[2]) / d], h: g.me.head() }; };
const off = (p, f, fw, sd, up) => [p[0] + f[0] * fw + f[1] * sd, p[1] + up, p[2] + f[1] * fw - f[0] * sd];
// From over his shoulder down into the cup as he concentrates.
const intoCup = { fn(g, t, rig) {
  const { c, f, h } = cupAt(g), v = smooth(g.task?.v || 0), wide = off(h, f, -0.8, 0.7, 0.45), near = off(c, f, -0.08, 0.02, 0.3);
  return { pos: rig.fit(g, c, V(wide, near, v), 0.1), at: V(V(c, h, 0.15), c, v), fov: lerp(46, 34, v), ap: lerp(0.3, 0.6, v), roll: v * 0.3 };
} };
const swirl = { fn(g, t) { const { c, f } = cupAt(g), u = smooth(t / 5); return { pos: off(c, f, -0.06, 0, lerp(0.3, 0.2, u)), at: c, fov: 34, ap: 0.5, roll: 0.3 + u * 1.2 }; } };
const across = { fn(g, t, rig) { const { c, f, h } = cupAt(g), u = smooth(t / 5); return { pos: rig.fit(g, h, off(c, f, lerp(0.45, 0.3, u), 0.12, 0.14), 0.15), at: [h[0], h[1] - 0.08, h[2]], fov: 40, ap: 0.7 }; } };
const alone = { fn(g, t, rig) { const { f, h } = cupAt(g), u = smooth(t / 5); return { pos: rig.fit(g, h, off(h, f, lerp(2.2, 3.0, u), 1.2, lerp(0.6, 1.1, u)), 0.2), at: [h[0], h[1] - 0.3, h[2]], fov: 46, ap: 0.2 }; } };

export default {
  'goodwins/inside': sc => ({
    ...sc,
    me: ['john', 'spy', { pose: 'kneel' }],
    cast: { ...sc.cast, schreber: ['schreber', 'door', { hold: 'clipboard' }], g1: ['stranger', 'g1', 'work'], g2: ['stranger2', [-1.5, 0, 0.75, 2.4], 'work'] },
    init: [g => { g.things.grow.carry = true; }],
    beats: [
      cut(
        cam(shot([-1.15, 1.36, 4.9], [-0.5, 1.1, 0], { to: [-1.22, 1.34, 4.65], dur: 5, fov: 50, ap: 0.3 })),
        walk('schreber', 'doorIn', { gait: 'limp' }), 2.2,
        // his eyes between blind and sill
        cam(shot([-1.42, 1.22, 2.5], [-1.5, 1.2, 3.9], { to: [-1.45, 1.22, 2.75], dur: 3, fov: 36, ap: 0.6 })), 1.8,
        place('schreber', [1.75, 0, -1.2, -1.0]),
        talk('names', { 1: [shot([0.3, 1.55, 0.5], [1.75, 1.45, -1.2], { to: [0.5, 1.55, 0.28], dur: 5, fov: 36, ap: 0.6 }), after(2.4, cam(shot([0, 1.5, 3.0], [0, 1.0, -0.5], { to: [0, 1.45, 2.6], dur: 5, fov: 50 })), walk('g1', 'door', { speed: 1.4 }), walk('g2', 'door', { speed: 1.6 }))] }),
        hide(['g1', 'g2']), pose('schreber'), hold('schreber', 'syringe'), show('bag'), sfx('latch'),
        place('schreber', [-1.25, 0, -0.75, 0.35]),
        cam(shot([0.2, 1.4, 1.3], [-1.15, 1.25, -0.3], { to: [0.05, 1.38, 1.15], dur: 4, fov: 42, ap: 0.6 })),
        act('schreber', 'inject'), 0.7, sfx('inject'), fx('imprint', 'jeremy', 0.5), 1.0,
        sfx('groan'), shake(0.3), fx('grit', [0, 2.7, 0], 1.5), act('schreber', 'lookAround'), look('schreber', [0, 3, -2]), 1.2, look('schreber', null),
      ),
      { ...sc.beats[1], time: T.transformSec, cam: reel, pose: 'kneel',
        pre: [place('schreber', [-1.6, 0, -1.5, 0.9]), over('hold'), sfx('groan'), sfx('transform'), crank],
        steps: [[sfx('grind'), shake(0.3)], [over('rich')], [sfx('rumble', null, 0.5), shake(0.2)]] },
      cut(g => { g.things.grow.goal = 1; if (g.fast) settle(g); }, { until: g => g.things.grow.v >= 1 }, ...enrich(),
        cam('grand'), walk('schreber', [-1.3, 0, -1.6], { gait: 'limp', yaw: 0.2 }), 3.5, sc.beats[2].cmds[sc.beats[2].cmds.length - 1]),
    ],
  }),

  'goodwins/after': sc => ({
    ...sc, init: [],
    cast: Object.fromEntries(Object.entries(sc.cast).map(([k, [m, at, o]]) => [k, [m, at, { ...o, asleep: true, pose: 'sleepSlump' }]])),
    beats: [cut(
      cam(shot([0, 1.7, 5.0], [0, 1.5, -2], { to: [0, 1.6, 4.5], dur: 6, fov: 50, ap: 0.15 })), 0.8, sfx('clockStart'), sfx('clockTick'), 0.6,
      wake(['jeremy', 'sylvia'], { pose: 'sit' }), wake(['jane', 'matthew'], { pose: 'sitTable' }), 1.4,
      talk('awake', {
        1: [shot([2.9, 1.55, 1.25], [-2.1, 1.15, 0.05], { to: [2.5, 1.52, 1.15], dur: 7, fov: 22, ap: 0.6 }), later(1, act('jeremy', 'point'))],
        2: [shot([-2.9, 1.55, 1.25], [2.1, 1.1, 0.05], { to: [-2.6, 1.52, 1.17], dur: 4, fov: 22, ap: 0.6 }), act('sylvia', 'nod')],
      }),
      cam(shot([0, 1.6, 4.5], [0, 1.5, -2], { to: [0, 1.8, 5.1], dur: 4, fov: 50, ap: 0.1 })), 2.2,
    )],
  }),

  'goodwins/coffee': sc => beats(sc, {
    0: { cam: intoCup, pre: [pose('me', 'sitTable'), look('me', 'coffee'), mood('me', 'weary')], time: 2.2 },
    1: cut(cam(swirl), sfx('heartbeat', null, 0.6), post({ warp: 0.35 }, 1), talk('coffee', { 1: [swirl] }), 0.8,
      cam(across), post({ warp: 0 }, 1.2), mood('me', 'confused'), act('me', 'sigh'), sc.beats[1].cmds[3], 2.2,
      look('me', null), cam(alone), 1.8, { fade: 1, dur: 1 }),
  }),
};
