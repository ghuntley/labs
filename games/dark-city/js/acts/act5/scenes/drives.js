// Two journeys by night: the inspector drives Emma home, and a cabbie forgets the way to Shell Beach.
import { film, cmds, shot, talk, later, after, mood, path, ghost, keep, prop, mix, bend,
  place, look, act, hide, set, sfx, over, heard, fadeOut } from '../lib/stage.js';
import { aboard, single, roadside, motor, roll, rolling, park, pullUp, swivel, glance } from '../lib/ride.js';
import { homeAt, HALF, LANE, KERBSIDE, OPENING } from '../avenue.js';
import { GLOBE } from '../cabin.js';
import { T } from '../lib/tuning.js';

const ahead = [0, 1.3, 20];
const both = (o = {}) => aboard([0, 1.4, 3.2], [0, 1.3, 0], { to: [0, 1.4, 2.9], fov: 20, ap: 0.35, cue: { k: 0.8, other: 1 }, ...o });

// ---------------------------------------------------------------- home
const HOME = homeAt(300), D = HOME.p, STOP = HOME.z - 1.5, FROM = OPENING + 30;
const at = (u, out, yaw = 0, h = 0) => [...D(u, h, out), HOME.yaw + yaw];

function homeward(sc) {
  const [drive, ask] = sc.beats, F = 'me', W = 'emma';
  // long lenses across the car, each rider against their own window
  const emma = (o = {}) => single(W, [0.6, 1.29, 0.58], 0.38, { x: 0.25, y: 0.12, cue: { az: -1.2, el: 0.3, edge: 0.8, k: 0.7 }, ...o });
  const frank = (o = {}) => single(F, [-0.55, 1.34, 0.48], 0.42, { x: -0.25, y: 0.1, cue: { az: 1.25, el: 0.05, edge: 0.8, k: 1.1 }, ...o });
  const answer = (group, gesture) => talk(group, { 1: [frank({ push: 0.1 }), swivel(F, -0.3), look(F, W), gesture] });
  // a lamp in the fog, then down to the road as the car comes on
  const L = [-(HALF + 0.55) + 0.75, 4.44, OPENING], eye = [LANE + 0.6, 1.0, OPENING + 9];
  const lamp = { ref: 1383, dur: 5, fn(g, t) {
    const c = g.things.car, u = Math.min(1, Math.max(0, (t - 0.8) / 2.6)), e = u * u * (3 - 2 * u);
    return { pos: [eye[0], eye[1] - e * 0.15, eye[2]], at: mix([L[0] - 0.4, L[1] - 0.3, L[2]], [c.pos[0], 1.0, Math.min(c.pos[2], eye[2] - 5)], e), fov: 14 + e * 16, ap: 0.1, cue: false };
  } };
  return {
    ...sc, cam: { dist: 6.2, fov: 50 },
    init: [...sc.init, g => motor(g), park(LANE, eye[2] - 50), prop('car', { cabin: 0.3 }), mood(W, 'anxious'), mood(F, 'weary')],
    beats: [
      film(
        rolling(9), lamp, 4.8,
        park(-5.0, OPENING - 6), aboard([0.9, 1.0, 8.5], [-0.55, 1.3, 0], { to: [0.7, 1.05, 7], dur: 4, fov: 28, ap: 0.2, ref: 1390, cue: false, exp: 0.8 }), glance(W, [-1.2, 1.15, 4]), glance(F, ahead), 3.2,
        emma({ push: 0.1, dur: 3 }), 1.8, glance(W, null),
        park(LANE, FROM), rolling(0), g => { g.things.car.tick = null; },
      ),
      { ...drive, path: [[LANE, 125], [LANE, 165], [LANE, STOP - 18]], max: 13, cap: 0.6, paced: true, pre: [glance(F, ahead), glance(W, [-3, 1.2, 4])],
        each: { 1: [over('drive'), swivel(W, 0.35), look(W, F)] },
        then: cmds(
          shot([-1.6, 0.8, STOP + 7], [KERBSIDE + 1.5, 1, STOP - 12], { at2: [KERBSIDE, 1, STOP], fov: 24, fov2: 34, dur: T.pullUpSec, ap: 0.15, cue: false }), sfx('brakes', 'car', 0.5),
          pullUp(KERBSIDE, STOP), glance(F, null),
          both({ dur: 6 }), heard, 0.8,
        ) },
      { ...ask, cam: emma({ push: 0.12, dur: 8 }), pre: [swivel(W, 0.35), look(W, F)],
        opts: ask.opts.map((o, i) => ({ ...o, cmds: cmds(answer(i ? 'maybe' : 'back', act(F, i ? 'sigh' : 'nod')), emma({ push: 0.06, dur: 3 }), i ? act(W, 'sigh') : glance(W, [-1, 1.0, 4]), 1.4) })) },
      film(
        swivel(W, 0.35), look(W, F),
        talk('hope', { 1: [frank({ push: 0.1, dur: 5 }), swivel(F, -0.3), look(F, W)] }),
        emma(), act(W, 'nod'), 1.0, look(W, null), swivel(W, -0.4),
        // she gets out, seen from behind her through the car
        aboard([-0.05, 1.4, 0.0], [-1.4, 1.42, -0.1], { fov: 32, ap: 0.4, ref: 1411, subject: W, cue: { az: -1.3, el: 0.3, k: 0.8 }, exp: 1.3 }), sfx('carDoor', 'car'), prop('car', { doorSide: 'R', doorOpen: 1 }), 0.5,
        bend(W, null), place(W, [KERBSIDE - 1.25, 0, STOP + 0.3, -1.9], { pose: null }), 0.7, path(W, ['alight', 'stoop'], { speed: 0.8 }), 1.3,
        // he watches her through the far window
        swivel(F, -0.45), look(F, W),
        aboard([-3.0, 1.32, 0.55], F, { fov: 17, ap: 0.5, drop: 0, x: 0.2, y: 0.15, to: [-2.8, 1.32, 0.5], dur: 4, ref: 1418, cue: { from: -0.7, el: 0.05, k: 0.8 } }),
        later(0.5, prop('car', { doorOpen: 0 }), later(0.3, sfx('carDoor', 'car'))), 2.4,
        // up the steps
        place(W, at(-1.4, 3.3, Math.PI - 0.6)), shot(D(-7.5, 1.5, 5.5), D(0.6, 2.0, 1.2), { to: D(-7.1, 1.55, 5.4), at2: D(0.8, 2.2, 0.6), dur: 6, fov: 28, ap: 0.2, ref: 1423, subject: W, cue: { az: 1.2, el: 0.5, k: 0.7 }, exp: 0.9 }),
        path(W, ['stoop', 'doorstep'], { speed: 1.1 }), later(2.0, set('fdoor', 1, 0.8), sfx('door', 'doorstep')), 3.6,
        ghost(W, 1, 0.6), 0.6, hide(W), set('fdoor', 0, 0.6), sfx('doorClose', 'doorstep'),
        swivel(F, -0.15), glance(F, [-2, 1.2, 3]), frank({ push: 0.08, dur: 3 }), act(F, 'sigh'), 1.6, fadeOut(0.8),
      ),
    ],
  };
}

// ---------------------------------------------------------------- the cab
function cabRide(sc) {
  const [, ask, end] = sc.beats, J = 'me', C = 'cabbie';
  const john = (o = {}) => single(J, [0.12, 1.38, 0.15], 0.34, { x: -0.2, y: 0.1, cue: { from: 1.2, el: 0.3, k: 0.6 }, ...o });
  const john2 = (o = {}) => single(J, [0.4, 1.4, -0.35], 0.34, { x: -0.2, y: 0.1, cue: { from: 0.3, el: 0.3, k: 0.6 }, ...o });
  const driver = (o = {}) => single(C, [-0.45, 1.33, 0.55], 0.34, { x: 0.15, y: 0.02, cue: { from: -0.2, el: 0.1, k: 0.65 }, ...o });
  // over his shoulder from the back seat
  const shoulder = (o = {}) => aboard([-0.05, 1.4, -0.85], [0.2, 1.28, 0.6], { fov: 36, ap: 0.5, focus: 1.1, subject: C, tag: 'glass', cue: { from: -1.3, el: 0.1, k: 0.6, haze: 0.7 }, ...o });
  const glass = (o = {}) => single(C, [0.05, 1.36, 0.5], 0.3, { push: 0.04, tag: 'mirror', ap: 0.3, y: 0.05, x: 0.1, cue: { from: -1.2, el: 0.1, k: 0.6 }, ...o });
  const G = [GLOBE[0], GLOBE[1] + 0.06, GLOBE[2]];
  const souvenir = (o = {}) => aboard([G[0] - 0.12, G[1] + 0.09, G[2] - 0.42], G, { to: [G[0] - 0.09, G[1] + 0.08, G[2] - 0.34], fov: 24, ap: 0.8, dur: 5, sway: 0.4, cue: false, exp: 0.95, ...o });
  const over2 = (o = {}) => aboard([0.05, 1.42, -1.15], [-0.1, 1.25, 2], { fov: 46, ap: 0.2, tag: 'glass', cue: { k: 0.6, haze: 0.6 }, ...o });
  const [clueA] = keep(ask.opts[0].cmds, 'clue'), [clueB] = keep(end.cmds, 'clue');
  return {
    ...sc,
    init: [...sc.init, g => motor(g), park(LANE, -30), rolling(T.cruiseMps), prop('car', { cabin: 0.3 }), mood(J, 'tense'), mood(C, 'calm')],
    beats: [
      film(
        aboard([0, 1.0, 6.5], [0, 1.1, 0], { to: [0, 1.15, 4.6], at2: [0, 1.18, 0], dur: 3.5, fov: 19, ap: 0.2, ref: 1663, cue: false, exp: 1.0 }), glance(C, ahead), 3.0,
        talk('cab', {
          1: [aboard([0.1, 1.42, 3.4], [0, 1.27, -0.4], { to: [0.08, 1.42, 3.1], fov: 15, ap: 0.3, tag: 'glass', cue: { k: 0.5, other: 1 } }), swivel(J, 0.3, 0.1), look(J, C)],
          2: [driver(), swivel(C, -0.3), glance(C, [-0.6, 1.35, 0.6]), act(C, 'nod')],
          3: [john({ push: 0.1 }), glance(J, [G[0], 1.1, G[2]]), after(1.2, look(J, C))],
          4: [driver({ push: 0.05 }), swivel(C, -0.4), glance(C, [-0.8, 1.35, 0.2]), act(C, 'laugh'), after(2.0, souvenir({ dur: 3 }))],
          5: [shoulder({ to: [-0.1, 1.4, -0.68] }), swivel(C, -0.6), glance(C, [-0.8, 1.35, -0.6]), act(C, 'nod')],
          6: [glass({ dur: 5 }), swivel(C, 0), glance(C, [0, 1.4, 0.4]), after(2.6, john2({ push: 0.1, roll: 0.04 }), mood(J, 'confused'))],
        }),
      ),
      { ...ask, cam: over2({ to: [0.0, 1.41, -1.05], dur: 8 }), pre: [glance(C, ahead), swivel(C, 0), swivel(J, 0.25), look(J, null)],
        opts: [
          { ...ask.opts[0], cmds: cmds(glance(J, G), souvenir(), 1.2, clueA, 3.0, john2({ push: 0.1, dur: 3 }), mood(J, 'wistful'), 1.8, glance(J, null)) },
          { ...ask.opts[1], cmds: cmds(swivel(J, -0.3), glance(J, [-8, 1.6, -0.5]), aboard([-0.3, 1.3, -0.75], [-6, 2.2, 0.6], { to: [-0.35, 1.3, -0.75], at2: [-6, 2.5, 1.6], fov: 34, ap: 0.2, dur: 4, cue: false }), 2.6,
            aboard([5, 7.5, -9], [0, 0, 8], { to: [4, 9, -12], fov: 50, ap: 0, dur: 5, cue: false }), 3.0, glance(J, null)) },
        ] },
      film(john({ push: 0.12, dur: 5 }), swivel(J, 0.1), glance(J, [-1, 1.3, 10]), mood(J, 'weary'), clueB, 2.4,
        roadside([-2.5, 1.2, 4], { fov: 36, at: [0, 1, 0], cue: false }), roll(T.cruiseMps), 2.2, fadeOut(0.8)),
    ],
  };
}
export default { 'council/drive': homeward, 'bathhouse/cab': cabRide };
