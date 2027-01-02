// Staging on the stair that grows.
import { place, act, sfx, fx, shake, pose, debris } from '../../core/dsl.js';
import { T } from './tuning.js';
import { grow, onStair } from './climb.js';
import { shot, close, restage, beat, nth, cutOf, cam, live } from './shots.js';

const setTo = (g, v) => { for (const t of Object.values(g.things)) if (t.move) t.v = v; grow(g.kit, v); };
const stretch = (to, dur, ease = 'inOut') => g => { const v0 = g.things.lid.v, f = g.tween(dur, u => setTo(g, v0 + (to - v0) * u), ease); if (f) g.tweens.push(f); };
const keepAhead = on => g => { g.kit.extra.stair.chase = on; };
const vFor = d => (d - T.stairRunM) / T.stairGrowM;
// Looks up the flight from beside the climber while the lens draws out.
const vertigo = (o = {}) => ({ dur: o.dur || 3, fn(g, t) {
  const p = g.me.p, u = Math.min(1, t / (o.dur || 3)), s = u * u * (3 - 2 * u), back = (o.back ?? 1.6) + (o.pull ?? 1.5) * s;
  return { pos: [o.x ?? 0.7, p[1] + (o.up ?? 1.5) - back * T.stairPitch * 0.6, p[2] + back], at: [0, p[1] + 6, p[2] - 12], fov: (o.fov ?? 50) + (o.zoom ?? 25) * s, ap: 0, roll: (o.roll ?? 0.08) * s * live.motion };
} });

export default {
  'rooftops/stairs': s => restage(s, {
    stairs: [[close('me', { abs: true, a: 2.6, d: 1.5, h: 0.5, fov: 45, roll: -T.rollHardRad, hand: 3 }), act('me', 'gasp')]],
  }, s => {
    nth(s, 0, () => [cam(vertigo({ dur: 3.2, back: 2.0, pull: 0.6, x: 0.8 })), 0.6, sfx('groan'), sfx('grind'), stretch(vFor(30), 2.6), shake(0.4), 2.6]);
    beat(s, 'chase', 0, { pre: keepAhead(true) });
    cutOf(s, 'stairs', c => [keepAhead(false), place('me', 'half'), place('s1', onStair(5, -0.4)), place('s2', onStair(3.5, 0.5)),
      cam(vertigo({ dur: 2.8, roll: 0.14 })), sfx('grind'), sfx('rumble'), stretch(0.85, 2.8, 'in'), shake(0.5), debris(onStair(22, 0, 4), 'stone', 8, 0.06), 2.6, ...c.filter(x => x?.say)]);
    beat(s, 'tune', { at: 'hold', each: (g, v) => setTo(g, 0.85 - v * (0.85 - vFor(36))), cam: { dur: 6, fn: (g, t) => { const p = g.me.p, k = Math.max(0, Math.min(1, (g.things.lid.v - vFor(36)) / 0.5)); return { pos: [2.6 - 1.2 * (1 - k), p[1] + 2.2 - 0.6 * (1 - k), p[2] + 3.2], at: [0, p[1] + 4.5, p[2] - 9], fov: 55 + 20 * k, ap: 0, roll: 0.14 * k * live.motion }; } } });
    nth(s, 4, () => [place('s1', onStair(6, -0.3)), place('s2', onStair(4.5, 0.5)), pose('me'), fx('dust', onStair(24, 0, 1), 0.8)]);
    beat(s, 'chase', 1, { then: [cam(shot(onStair(33, 0.6, 1.8), onStair(40, 0, 1.2), { to: onStair(36, 0.3, 1.6), fov: 50, dur: 1.5, hand: 2 })), sfx('door'), { move: ['me', onStair(36, 0).map((v, i) => (i === 2 ? v - 3.6 : v))], gait: 'run', bg: true, direct: true }, 0.8, { fade: 1, dur: 0.5 }] });
    return s;
  }),
};
