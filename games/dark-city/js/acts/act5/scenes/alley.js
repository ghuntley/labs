// John tails the doctor down a dead end and watches him walk into the brick.
import { film, cmds, shot, on, talk, later, after, turn, mood, path, keep, lay, release, bend, now,
  place, look, act, show, hide, set, sfx, shake, fadeOut } from '../lib/stage.js';
import { ALLEY, WALL, ROUTE } from '../alley.js';
import { HATCH } from '../hatch.js';
import { T } from '../lib/tuning.js';

const D = WALL.p, PI = Math.PI, [PX, PZ] = ALLEY.post;
const at = (u, out, yaw = 0) => [...D(u, 0, out), WALL.yaw + yaw];
const OUT = [0, 0, -1]; // the way the end wall faces
const form = () => [show('hdoor'), set('hdoor', 0, 0), sfx('tuneDoor', 'hdoor', 0.8), sfx('grind', 'hdoor', 0.5), set('hdoor', HATCH.formed, T.hatchFormSec, { ease: 'linear' })];
const swing = v => set('hdoor', v ? 1 : HATCH.formed, T.hatchSwingSec, { bg: true, ease: 'linear' });

export default {
  'bathhouse/alley': sc => {
    const [tail, , search] = sc.beats, J = 'me', S = 'schreber', it = search.items[0];
    const me = Array.isArray(sc.me) ? [sc.me[0], 'start', ...sc.me.slice(2)] : sc.me;
    // past John's shoulder, down the passage to the wall
    const over = (o = {}) => shot([PX - 0.58, 1.72, PZ - 1.65], D(0.2, 1.6, 0), { to: [PX - 0.6, 1.72, PZ - 1.5], dur: 6, fov: 22, ap: 0.5, x: 0.32, y: 0.02, cue: false, ...o });
    const long = (o = {}) => shot([0.1, 1.6, ALLEY.end - 10.5], D(0.05, 1.6, 0), { to: [0.1, 1.6, ALLEY.end - 10.2], dur: 8, fov: 25, ap: 0.2, cue: false, exp: 1.3, ...o });
    // John half hidden by the timber
    const face = (o = {}) => on(J, 'cu', { abs: 0.3, h: 0.37, fov: 20, x: -0.15, y: 0.1, push: 0.06, dur: 3, fit: false, exp: 0.65, cue: { az: -1.35, el: 0.35, k: 1.1, edge: 0.6, fill: 0.5 }, ...o });
    return {
      ...sc, me, cam: { dist: 3.2, fov: 50 },
      init: [...(sc.init || []), mood(S, 'anxious'), mood(J, 'tense')],
      beats: [
        film(
          // the doctor hurries in from the street
          place(S, [4.0, 0, -4.6, -PI / 2]), hide(J),
          path(S, [[1.0, 0, -4.5], [0.3, 0, -2.5], [ALLEY.archX, 0, 1], [ALLEY.archX, 0, 5]], { gait: 'limp', speed: 1.75 }),
          shot([-1.6, 1.2, -3.3], [2.2, 1.75, -3.7], { at2: [2.2, 1.7, -3.3], dur: 3.2, fov: 42, ap: 0.3, cue: false, ref: 2040 }), 2.6,
          place(S, [0.5, 0, -2.6, 0]), path(S, [[ALLEY.archX, 0, 1], [ALLEY.archX, 0, 6]], { gait: 'limp', speed: 1.75 }),
          shot([0.2, 1.5, -5.6], [1.6, 1.6, 0.4], { to: [0.3, 1.5, -5.0], at2: [1.3, 1.6, 0.4], dur: 4, fov: 38, ap: 0.25, cue: false, ref: 2043 }), 2.6,
          // John at the corner
          show(J, [3.3, 0, -4.4, -PI / 2]), path(J, [[2.3, 0, -4.3]], { gait: 'sneak', speed: 1.2, yaw: -1.4 }),
          shot([0.3, 1.65, -4.6], [2.3, 1.68, -4.3], { to: [0.45, 1.65, -4.6], dur: 4, fov: 17, ap: 0.5, subject: J, x: -0.2, exp: 0.6, cue: { az: -1.9, el: 0.5, k: 0.4, edge: 1.6, fill: 0.2, rig: { key: 0.7, rim: 2 } }, ref: 2045 }), 2.2,
          place(J, [2.2, 0, 12.5, -0.3]), place(S, [0.3, 0, 21, -0.1]),
        ),
        { ...tail, path: [...ROUTE.slice(5), 'endW'], glance: [1], direct: true, speed: T.tailMps,
          each: [[sfx('bucket', [-2.6, 0.5, 20.9], 0.25)], [sfx('heartbeat', null, 0.5)]] },
        film(
          place(J, 'peek'), place(S, [0, 0, 37.5, 0]), look(J, S), bend(J, [0.08, 0, 0.1]),
          path(S, [[0, 0, 40.5], at(0.5, 0.9)], { gait: 'limp', speed: 1.5, yaw: 0.5 }),
          over({ ref: 2049 }), 2.4,
          place(S, at(0.9, 0.9, -PI / 2)), path(S, [at(0.35, 0.8)], { gait: 'limp', speed: 0.9, yaw: PI + 0.5 }),
          long({ ref: 2054 }), act(S, 'turnLook'), 1.6,
          // the wall gives way
          set('dim', 1, 1.2, { bg: true }), shake(0.08), form(), 0.5,
          swing(1), sfx('creak', 'hdoor', 0.7), sfx('latch', 'hdoor', 0.6), 0.7,
          face({ ref: 2061, roll: 0.03, cue: { az: -1.35, el: 0.3, k: 1.0, edge: 1.0, edgeColor: 0x60c8e8, fill: 0.5 } }), mood(J, 'awe'), 1.4, set('hdoor', 1, 0),
          long({ dur: 5 }), path(S, [at(0.1, 0.3), 'within'], { gait: 'limp', speed: 1.3 }), 2.6,
          swing(0), later(T.hatchSwingSec * 0.9, sfx('doorClose', 'hdoor', 0.8)), T.hatchSwingSec + 0.2, set('hdoor', HATCH.formed, 0), hide(S),
          sfx('grind', 'hdoor', 0.4), set('hdoor', 0, T.hatchFadeSec, { ease: 'linear' }), hide('hdoor'),
          set('dim', 0, 1.2, { bg: true }), set('seam', 0.35, 0), set('seam', 0, 2.0, { bg: true }), 1.0,
          face({ ref: 2064, h: 0.36, push: 0.08 }), mood(J, 'confused'), 1.3, set('seam', 0, 0), set('dim', 0, 0), look(J, null), bend(J, null),
        ),
        { ...search, items: [{ ...it, at: D(0, 1.3, 0.1), stand: 'touch', r: 2.2, act: null, cmds: cmds(
          place(J, at(0.05, 0.48, PI)), bend(J, [0.1, 0, 0]), look(J, D(0.15, 1.45, 0)),
          shot(D(1.9, 1.5, 1.5), D(0.05, 1.45, 0.25), { to: D(1.7, 1.5, 1.35), dur: 5, fov: 32, ap: 0.5, subject: J, cue: { az: 1.2, el: 0.6, k: 0.8 }, ref: 2065, exp: 0.7 }),
          // he feels along the bricks for a seam
          lay(J, 'R', D(0.3, 1.5, 0), { n: OUT, to: D(0.55, 1.35, 0), over: 1.6 }), lay(J, 'L', D(-0.25, 1.4, 0), { n: OUT, to: D(-0.4, 1.5, 0), over: 1.6, in: 0.6 }),
          sfx('cloth', 'hdoor', 0.5), 1.6,
          lay(J, 'R', D(0.3, 1.45, 0), { n: OUT, tap: 3, curl: 0.9, in: 0.2 }), later(0.5, sfx('knock', 'hdoor', 0.6)),
          set('seam', 0.15, 0.5, { bg: true }), later(0.8, set('seam', 0, 1.2)), 1.3,
          release(J), set('seam', 0, 0),
          place(J, at(-0.3, 1.4, 1.2)),
          talk('tail:2', { 1: [now(g => { g.me.lookAt = D(1.5, 1.6, 1.0); }), on(J, 'cu', { abs: WALL.yaw + 1.25, h: 0.44, x: 0.15, y: 0.12, push: 0.08, dur: 4, fit: false, exp: 0.7, cue: { az: -1.4, el: 0.45, fill: 0.4 } }), after(1.8, look(J, null), act(J, 'shake'))] }),
          look(J, null), turn(J, 0), ...keep(it.cmds, 'clue'),
          shot([0.2, 1.6, ALLEY.court + 1], D(0, 1.4, 0), { to: [0.2, 1.9, ALLEY.court - 0.5], dur: 4, fov: 30, ap: 0.1, cue: false }), 2.4, fadeOut(0.8),
        ) }] },
      ],
    };
  },
};
