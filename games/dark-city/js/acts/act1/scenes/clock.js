// Staging of the opening beneath the city. The chamber belongs to another act, so every shot here
// is one of the set's own or is worked out from where its things stand.
import { cam, set, ease, sfx, act, face, pose, look, all, seq, fadeIn, fadeOut, shake, flash, iff, strain, amb } from '../../../core/dsl.js';
import { smooth, lerp } from '../../../core/util.js';
import { edit, on } from '../stage.js';

const V = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// A named shot of the set, tilted and creeping closer.
const named = (name, o = {}) => ({ dur: o.dur || 6, fn(g, t, rig) {
  const sh = g.kit.shots[name] || g.kit.shots.main;
  const v = rig.authored(g, sh, t), u = smooth(t / (o.dur || 6));
  return { ...v, pos: V(v.pos, v.at, (o.push || 0) * u), roll: (v.roll || 0) + lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
} });

// Low behind the watchers, so that they stand black against the great clock.
const watchers = { dur: 5, fn(g, t) {
  const c = g.pos('clock'), m = V(g.actors.get('w3').p, g.actors.get('w2').p, 0.5), u = smooth(t / 5);
  const dx = c[0] - m[0], dz = c[2] - m[2], l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, back = 5.6 - u * 1.2;
  return { pos: [m[0] - fx * back, m[1] + 0.6, m[2] - fz * back], at: V([m[0], m[1] + 1.4, m[2]], c, 0.4), fov: 60, ap: 0.05, roll: 0.04 - u * 0.04 };
} };
const has = n => g => !!g.things[n];
const watch = { w1: ['stranger2', 'r4'], w2: ['stranger3', 'r3'], w3: ['stranger', 'r5'], w4: ['stranger2', 'r2'], w5: ['stranger3', 'r6'], w6: ['stranger', 'r1'] };
const ids = Object.keys(watch);

export default {
  'waking/clock': edit(e => {
    e.cast(Object.fromEntries(ids.map(w => [w, [...watch[w], { face: 'clock' }]])));
    e.init(face('keeper', 'lever'), ...ids.map(w => look(w, 'clock')));
    e.beat(0).cmds = [{ fade: 1, dur: 0 }, cam(named('vast', { roll: -0.05, roll2: 0, dur: 5 })), sfx('clockTickBig', null, 0.7), fadeIn(1.8), 1.8,
      iff(has('engine'), [cam(named('engine', { roll: 0.05, dur: 3 })), sfx('rumble', null, 0.5), 2.2]),
      cam(named('clock', { roll2: 0.04, dur: 4 })), sfx('grind'), shake(0.2), set('clock', 1, 3.6),
      cam(named('clockClose', { roll: 0.08, push: 0.15, dur: 2.5 })), sfx('clockTickBig'), 0.9, sfx('clockTickBig'), 0.9,
      cam(on('keeper', { d: 1.5, ang: -1.25, up: -0.4, drop: 0.2, fov: 40, roll: -0.06, dur: 2 })), sfx('clockChime', null, 0.8), 1.2,
      cam('lever'), act('keeper', 'pull'), 0.3, all(set('lever', 1, 0.45, { ease: 'in' }), seq(0.38, sfx('switchThrow'))),
      { freeze: true }, sfx('clockStop'), sfx('machineStop'), shake(0.35), flash(0.2, 0x90e0e0), amb('frozen'),
      iff(has('engine'), ease('engine', 0, 1.5)), 0.6,
      cam(watchers), ...ids.flatMap(w => [pose(w, 'tuneUp'), strain(w, 0.5)]), iff(has('ranks'), ease('ranks', 1, 2)), sfx('bellToll', null, 0.6), 2.4,
      cam(named('clockClose', { roll: -0.05, push: 0.2, dur: 3 })), 1.0, fadeOut(1.4)];
  }),
};
