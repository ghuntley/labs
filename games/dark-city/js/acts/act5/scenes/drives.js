// Two journeys by night: the inspector drives Emma home, and a cabbie forgets the way to Shell Beach.
import { film, cmds, shot, talk, later, after, mood, path, ghost, keep, prop, mix,
  place, look, act, hide, set, sfx, over, heard, fadeOut } from '../lib/stage.js';
import { aboard, close, roadside, motor, roll, rolling, park, pullUp, swivel, glance } from '../lib/ride.js';
import { homeAt, HALF, LANE, KERBSIDE, OPENING } from '../avenue.js';
import { GLOBE } from '../cabin.js';
import { T } from '../lib/tuning.js';

const ahead = [0, 1.3, 20];
const both = (o = {}) => aboard([0, 1.42, 2.4], [0, 1.3, 0], { to: [0, 1.42, 2.0], fov: 30, ap: 0.35, ...o });
const front = (id, o = {}) => close(id, [0.55, 0.0, 0.38], { fov: 40, ...o });

// ---------------------------------------------------------------- home
const HOME = homeAt(300), D = HOME.p, STOP = HOME.z - 1.5, FROM = OPENING + 30;
const at = (u, out, yaw = 0, h = 0) => [...D(u, h, out), HOME.yaw + yaw];

function homeward(sc) {
  const [drive, ask] = sc.beats, F = 'me', W = 'emma';
  const emma = (o = {}) => front(W, { fov: 38, ...o }), frank = (o = {}) => front(F, { fov: 42, drop: 0.02, ...o });
  const answer = (group, gesture) => talk(group, { 1: [frank({ push: 0.1 }), look(F, W), gesture] });
  // a lamp in the fog, then down to the road as the car comes on
  const L = [-(HALF + 0.55) + 0.75, 4.44, OPENING], eye = [LANE + 0.8, 1.0, OPENING + 9];
  const lamp = { dur: 5, fn(g, t) {
    const c = g.things.car, u = Math.min(1, Math.max(0, (t - 0.8) / 2.6)), e = u * u * (3 - 2 * u);
    return { pos: [eye[0], eye[1] - e * 0.15, eye[2]], at: mix(L, [c.pos[0], 1.0, Math.min(c.pos[2], eye[2] - 5)], e), fov: 26 + e * 12, ap: 0.1 };
  } };
  return {
    ...sc, cam: { dist: 7, fov: 55 },
    init: [...sc.init, g => motor(g), park(LANE, eye[2] - 50), prop('car', { cabin: 1.5 }), mood(W, 'anxious'), mood(F, 'weary')],
    beats: [
      film(
        rolling(9), lamp, 4.8,
        aboard([0.3, 1.0, 6.5], [0, 1.05, 0], { to: [0.1, 1.3, 3.4], at2: [0, 1.2, 0], dur: 4, fov: 36, ap: 0.2 }), glance(W, [-1.2, 1.15, 4]), glance(F, ahead), 3.2,
        emma({ push: 0.1, dur: 3 }), 1.8, glance(W, null),
        park(LANE, FROM), rolling(0), g => { g.things.car.tick = null; },
      ),
      { ...drive, path: [[LANE, 125], [LANE, 165], [LANE, STOP - 18]], max: 13, cap: 0.6, paced: true, pre: [glance(F, ahead), glance(W, [-3, 1.2, 4])],
        each: { 1: [over('drive'), swivel(W, 0.3), look(W, F)] },
        then: cmds(
          shot([-1.6, 0.8, STOP + 7], [KERBSIDE + 1.5, 1, STOP - 12], { at2: [KERBSIDE, 1, STOP], fov: 28, fov2: 40, dur: T.pullUpSec, ap: 0.15 }), sfx('brakes', 'car', 0.5),
          pullUp(KERBSIDE, STOP), glance(F, null),
          aboard([0, 1.36, 0.5], 'me+emma', { fov: 66, ap: 0.3, drop: 0.06 }), heard, 0.8,
        ) },
      { ...ask, cam: emma({ push: 0.12, dur: 8 }), pre: [swivel(W, 0.3, 0), look(W, F)],
        opts: ask.opts.map((o, i) => ({ ...o, cmds: cmds(answer(i ? 'maybe' : 'back', act(F, i ? 'sigh' : 'nod')), emma({ fov: 34, push: 0.06, dur: 3 }), i ? act(W, 'sigh') : glance(W, [-1, 1.0, 4]), 1.4) })) },
      film(
        swivel(W, 0.3, 0), look(W, F),
        talk('hope', { 1: [both({ dur: 5 }), look(F, W), after(2.2, frank({ fov: 38, push: 0.08, dur: 3 }))] }),
        emma({ fov: 36 }), act(W, 'nod'), 1.0, look(W, null), swivel(W, -0.4),
        // she gets out
        aboard([-3.6, 1.2, -3.6], [-1.5, 1.0, 0.6], { fov: 46, ap: 0.3 }), sfx('carDoor', 'car'), prop('car', { doorSide: 'R', doorOpen: 1 }), 0.6,
        place(W, 'alight', { pose: null }), path(W, ['stoop'], { speed: 1.2 }), 1.3,
        // he watches her through the far window
        aboard([-2.3, 1.3, -0.1], F, { fov: 30, ap: 0.4, drop: 0.04, to: [-2.1, 1.3, -0.05], dur: 4 }), swivel(F, -0.6, 0), look(F, W),
        later(0.5, prop('car', { doorOpen: 0 }), later(0.3, sfx('carDoor', 'car'))), 2.4,
        // up the steps
        place(W, at(-1.4, 3.3, Math.PI - 0.6)), shot(D(5.2, 1.3, 4.4), D(-0.6, 1.9, 1.4), { to: D(4.8, 1.35, 4.3), at2: D(0, 2.2, 0.6), dur: 6, fov: 46, ap: 0.2 }),
        path(W, ['stoop', 'doorstep'], { speed: 1.1 }), later(2.0, set('fdoor', 1, 0.8), sfx('door', 'doorstep')), 3.6,
        ghost(W, 1, 0.6), 0.6, hide(W), set('fdoor', 0, 0.6), sfx('doorClose', 'doorstep'),
        frank({ fov: 38, push: 0.08, dur: 3 }), swivel(F, -0.2, 0), glance(F, [-2, 1.2, 3]), act(F, 'sigh'), 1.6, fadeOut(0.8),
      ),
    ],
  };
}

// ---------------------------------------------------------------- the cab
function cabRide(sc) {
  const [, ask, end] = sc.beats, J = 'me', C = 'cabbie';
  const john = (o = {}) => close(J, [0.42, 0.0, 0.62], { fov: 36, ...o });
  const john2 = (o = {}) => close(J, [0.7, 0.04, 0.42], { fov: 40, ...o });
  const driver = (o = {}) => close(C, [0.5, 0.0, 0.4], { fov: 42, drop: 0.03, ...o });
  const shoulder = (o = {}) => aboard([-0.3, 1.42, -0.45], C, { fov: 44, ap: 0.4, drop: 0.06, ...o });
  const glass = (o = {}) => close(C, [0.2, 0.02, 0.38], { fov: 38, drop: 0.02, push: 0.04, tag: 'mirror', ap: 0.3, ...o });
  const G = [GLOBE[0], GLOBE[1] + 0.06, GLOBE[2]];
  const souvenir = (o = {}) => aboard([G[0] - 0.14, G[1] + 0.07, G[2] - 0.4], G, { to: [G[0] - 0.1, G[1] + 0.06, G[2] - 0.32], fov: 26, ap: 0.6, dur: 5, sway: 0.4, ...o });
  const over2 = (o = {}) => aboard([0.05, 1.45, -1.15], [-0.2, 1.25, 2], { fov: 52, ap: 0.2, ...o });
  const [clueA] = keep(ask.opts[0].cmds, 'clue'), [clueB] = keep(end.cmds, 'clue');
  return {
    ...sc,
    init: [...sc.init, g => motor(g), park(LANE, -30), rolling(T.cruiseMps), prop('car', { cabin: 1.5 }), mood(J, 'tense'), mood(C, 'calm')],
    beats: [
      film(
        aboard([0, 1.0, 6.5], [0, 1.1, 0], { to: [0, 1.2, 4.6], at2: [0, 1.2, 0], dur: 3.5, fov: 34, ap: 0.2 }), glance(C, ahead), 3.0,
        talk('cab', {
          1: [aboard([0.15, 1.45, 2.6], [0, 1.25, -0.4], { to: [0.1, 1.45, 2.2], fov: 30, ap: 0.3 }), swivel(J, 0.25), look(J, C)],
          2: [driver(), swivel(C, -0.25), glance(C, [-0.6, 1.35, 0.6]), act(C, 'nod')],
          3: [john({ push: 0.1 }), glance(J, [G[0], 1.1, G[2]]), after(1.2, look(J, C))],
          4: [driver({ fov: 44, push: 0.05 }), swivel(C, -0.4), glance(C, [-0.8, 1.35, 0.2]), act(C, 'laugh'), after(2.0, souvenir({ dur: 3 }))],
          5: [shoulder({ to: [-0.3, 1.42, -0.38] }), swivel(C, -0.7, 0), glance(C, [-0.8, 1.35, -0.6]), act(C, 'nod')],
          6: [glass({ dur: 5 }), swivel(C, 0), glance(C, [0, 1.4, 0.4]), after(2.6, john2({ fov: 36, push: 0.1, roll: 0.04 }), mood(J, 'confused'))],
        }),
      ),
      { ...ask, cam: over2({ to: [0.0, 1.44, -1.05], dur: 8 }), pre: [glance(C, ahead), swivel(J, 0.25, 0), look(J, null)],
        opts: [
          { ...ask.opts[0], cmds: cmds(glance(J, G), souvenir(), 1.2, clueA, 3.0, john2({ fov: 36, push: 0.1, dur: 3 }), mood(J, 'wistful'), 1.8, glance(J, null)) },
          { ...ask.opts[1], cmds: cmds(swivel(J, -0.3), glance(J, [-8, 1.6, -0.5]), aboard([-1.5, 1.3, -2.2], [-6, 2.4, 8], { to: [-1.6, 1.35, -1.8], at2: [-6, 3, 9], fov: 50, ap: 0.1, dur: 4 }), 2.6,
            aboard([5, 7.5, -9], [0, 0, 8], { to: [4, 9, -12], fov: 55, ap: 0, dur: 5 }), 3.0, glance(J, null)) },
        ] },
      film(john({ fov: 34, push: 0.12, dur: 5 }), swivel(J, 0.1), glance(J, [-1, 1.3, 10]), mood(J, 'weary'), clueB, 2.4,
        roadside([-2.5, 1.2, 4], { fov: 40, at: [0, 1, 0] }), roll(T.cruiseMps), 2.2, fadeOut(0.8)),
    ],
  };
}
export default { 'council/drive': homeward, 'bathhouse/cab': cabRide };
