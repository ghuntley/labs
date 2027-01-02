// John tails the doctor down a dead end and watches him walk into the brick.
import { film, cmds, shot, on, talk, later, after, turn, mood, path, ghost, keep,
  place, look, act, show, hide, set, sfx, fx, shake, fadeOut } from '../lib/stage.js';
import { ALLEY, WALL } from '../alley.js';
import { T } from '../lib/tuning.js';

const D = WALL.p, G = ALLEY.gate[0], PI = Math.PI;
const at = (u, out, yaw = 0) => [...D(u, 0, out), WALL.yaw + yaw];

export default {
  'bathhouse/alley': sc => {
    const [tail, , search] = sc.beats, J = 'me', S = 'schreber', it = search.items[0];
    const PEEK = [1.5, 0, G - 0.5, -0.3];
    // past John's shoulder, down the passage to the wall
    const over = (o = {}) => shot([1.0, 1.6, G - 2.2], D(-0.2, 1.3, 0), { to: [0.95, 1.6, G - 2.0], dur: 6, fov: 28, ap: 0.15, ...o });
    const long = (o = {}) => shot([0.2, 1.5, G + 5], D(0, 1.45, 0), { to: [0.2, 1.5, G + 5.8], dur: 6, fov: 38, ap: 0.25, ...o });
    const face = (o = {}) => on(J, 'cu', { abs: -0.5, d: 1.2, push: 0.1, dur: 3, fit: false, ...o });
    return {
      ...sc, cam: { dist: 3.4 },
      init: [...(sc.init || []), mood(S, 'anxious'), mood(J, 'tense')],
      beats: [
        film(
          // the doctor turns in from the street
          place(S, [-9.5, 0, -40.2, PI / 2]), hide(J),
          path(S, [[-1, 0, -40], [0.3, 0, -37], [0.3, 0, -24]], { gait: 'limp', speed: 2.0 }),
          shot([-1.5, 1.1, -41.2], [-10, 1.5, -40.2], { at2: [-4, 1.4, -40], dur: 3.5, fov: 40, ap: 0.3 }), 3.0,
          shot([-2.2, 1.6, -41.4], [0.5, 1.5, -32], { to: [-2.0, 1.6, -41.0], dur: 4, fov: 42, ap: 0.2 }), 2.4,
          // John at the corner
          show(J, [-4.4, 0, -39.0, PI / 2]), path(J, [[-3.2, 0, -39.0]], { gait: 'sneak', speed: 1.3, yaw: 0.6 }),
          shot([-1.2, 1.6, -37.6], [-3.3, 1.6, -39], { to: [-1.4, 1.6, -37.8], dur: 4, fov: 38, ap: 0.5 }), 2.0,
          place(J, [0, 0, -24, 0]), place(S, [0.2, 0, -11, 0]),
        ),
        { ...tail, path: [[0.3, 0, 4], [0.2, 0, 24], [0, 0, 30], [0, 0, 36], 'endW'], glance: [1], direct: true, speed: 2.4,
          each: [[sfx('bucket', [2.5, 0.5, 6], 0.25)], [sfx('heartbeat', null, 0.5)]] },
        film(
          place(J, PEEK), place(S, at(0, 1.6, PI)), look(J, S),
          over(), 1.6,
          long(), act(S, 'lookAround'), 1.5,
          // the wall gives way
          set('dim', 1, 0.8, { bg: true }), sfx('tuneDoor', 'hdoor'), show('hdoor'), set('hdoor', 0, 0), sfx('grind', 'hdoor', 0.7),
          set('hdoor', 1, T.portalOpenSec, { bg: true, ease: 'linear' }), fx('spiral', 'hdoor', 1.2, { color: 0x40c8f0 }), shake(0.15), 1.6,
          face({ roll: 0.05 }), mood(J, 'awe'), 1.2, set('hdoor', 1, 0),
          shot(D(1.6, 1.1, 5.5), D(0, 1.4, 0), { to: D(1.3, 1.15, 4.8), dur: 5, fov: 42, ap: 0.3, roll: -0.05 }),
          path(S, ['within'], { gait: 'limp', speed: 1.8 }), later(2.2, ghost(S, 1, 0.7)), 3.0, hide(S), ghost(S, 0, 0),
          long({ dur: 3 }), sfx('grind', 'hdoor', 0.6), set('hdoor', 0, T.portalCloseSec, { ease: 'linear' }), hide('hdoor'), sfx('thud', 'hdoor'),
          set('dim', 0, 1.0, { bg: true }), set('seam', 0.5, 0), set('seam', 0, 2.0, { bg: true }), 1.2,
          face({ d: 1.3 }), look(J, null), mood(J, 'confused'), 1.0, set('seam', 0, 0), set('dim', 0, 0),
        ),
        { ...search, items: [{ ...it, at: D(0, 1.2, 0.1), stand: 'touch', r: 2.2, act: null, cmds: cmds(
          place(J, at(0, 0.65, PI)),
          shot(D(-2.6, 1.5, 2.8), D(0, 1.4, 0.3), { to: D(-2.3, 1.5, 2.5), dur: 5, fov: 40, ap: 0.4 }),
          act(J, 'push'), sfx('thud', 'hdoor', 0.4), 0.9, act(J, 'knock'), sfx('knock', 'hdoor', 0.6),
          set('seam', 0.25, 0.5, { bg: true }), later(0.6, set('seam', 0, 1.2)), sfx('creak', 'hdoor', 0.4), 1.0,
          place(J, at(0.2, 1.3, 0.45)),
          talk('tail:2', { 1: [shot(D(1.5, 1.62, 2.3), D(0.2, 1.6, 1.3), { to: D(1.35, 1.62, 2.2), dur: 4, fov: 34, ap: 0.6 }), look(J, D(-0.5, 1.6, 0)), after(1.6, look(J, null), act(J, 'shake'))] }),
          look(J, null), turn(J, 0), ...keep(it.cmds, 'clue'),
          shot([0, 2.2, G + 2.5], D(0, 1.6, 0), { to: [0, 3.2, G + 2.2], dur: 4, fov: 48, ap: 0.1 }), 2.4, fadeOut(0.8),
        ) }] },
      ],
    };
  },
};
