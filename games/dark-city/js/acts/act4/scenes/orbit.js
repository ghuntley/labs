import { clamp, lerp, smooth } from '../../../core/util.js';
import { restage, cmds, over, place, cam, sfx, clue, glide, shake, post, heard, close, headOf, mood, quiet } from '../stage.js';
import { HEART, SUN, polar } from '../orbit.js';

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
// A move about the disc: [bearing, radius, height] from and to.
const sweep = (from, to, at0, at1 = at0, o = {}) => ({ fn(g, t) {
  const u = o.by ? o.by(g, t) : smooth(t / (o.dur || 10)), p = mix(from, to, u);
  return { pos: polar(p[0], p[1], p[2]), at: mix(at0, at1, u), fov: lerp(o.fov || 45, o.fov2 || o.fov || 45, u), ap: 0, roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
} });
// Cuts between shots as the work advances. Each entry: [from progress, make(by) -> shot].
function reel(list) {
  let cur = -1, t0 = 0, last = 0;
  const shots = list.map(([a, make], i) => { const b = list[i + 1]?.[0] ?? 1; return make((g, t) => clamp(Math.max((g.task?.v ?? 1) - a, 0) / (b - a) * 0.7 + t * 0.03, 0, 1)); });
  return { fn(g, t, rig) {
    const v = g.task?.v ?? 0; if (t < last) cur = -1; last = t;
    let i = 0; while (i < list.length - 1 && v >= list[i + 1][0]) i++;
    if (i !== cur) { cur = i; t0 = t; if (rig) rig.key = ''; }
    return shots[i].fn(g, t - t0, rig);
  } };
}
const john = (o = {}) => close('me', { fit: false, ang: 0.35, dist: 1.05, up: 0.02, drop: 0.06, fov: 34, ap: 0.8, push: 0.12, dur: 5, ...o });
// John keeps still in the air while he works.
const hush = quiet(null, 0.15), still = (g, v) => { hush(g, v); if (g.me) { g.me.overlay = null; g.me.pose = 'float'; } };
const inHeart = { me: ['john', [...HEART, 0], { fixed: true, pose: 'float' }] };
// Follows a drifter from a given offset.
const follow = (id, off, off2, o = {}) => ({ fn(g, t) {
  const h = headOf(g.actor(id)), u = smooth(t / (o.dur || 5)), d = mix(off, off2, u), at = o.at ? mix(h, o.at, o.k ?? 0.5) : [h[0], h[1] - (o.drop ?? 0.4), h[2]];
  return { pos: [h[0] + d[0], h[1] + d[1], h[2] + d[2]], at, fov: o.fov || 50, ap: 0, roll: lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u) };
} });
// Draws back from the breach until the whole world is in view, gathering speed.
const pullBack = { fn(g, t) {
  const u = clamp(t / 11, 0, 1), e = u * u * (3 - 2 * u), d = 14 * Math.pow(700 / 14, e);
  const a = lerp(0.05, 0.55, e), y = lerp(22, 170, e * e);
  const c = lerp(250, 0, smooth((u - 0.35) / 0.65));
  return { pos: [Math.sin(a) * d, y, 250 + Math.cos(a) * d * 0.75], at: [0, lerp(21, -45, smooth(u * 1.3)), c], fov: 50, ap: 0, roll: lerp(0.35, 0, e) };
} };
const VIEW = SUN + Math.PI; // opposite the star

export default {
  'edge/void': s => restage(s, {
    beats: { 0: cmds(glide('bumstead', [-4, 24, 300], 22, { bg: true, ease: 'linear' }), glide('s3', [9, 17, 296], 22, { bg: true, ease: 'linear' }),
      g => { if (g.fast) return; g.tweens.push(dt => { g.actor('bumstead').yaw += dt * 0.15; g.actor('s3').yaw -= dt * 0.4; return false; }); },
      mood('bumstead', 'awe'),
      cam(follow('bumstead', [0.8, 0.1, 2.0], [1.2, 0.3, 3.0], { dur: 2.5, fov: 50, roll: 0.15, roll2: 0.22, drop: 0.35 })), 2.3,
      cam(follow('bumstead', [1.0, 0.4, -2.8], [1.8, 0.9, -5], { dur: 3, fov: 55, roll: 0.22, roll2: 0.3, drop: 0.5 })), 2.7,
      cam(pullBack), 11,
      cam(sweep([0.9, 330, -190], [0.6, 300, -230], [0, -90, 0], [0, -80, 0], { dur: 6, fov: 55 })), clue('An island in the dark', 'The entire city floats alone in space, walled in, with the machines hanging beneath it.'), 5) },
  }),

  'dawn/ocean': s => restage(s, {
    set: { ...inHeart, init: [place('me', [...HEART, 0])] },
    beats: {
      0: b => ({ ...b, time: 9, each: still, burst: 'ripple', scale: 0.5, begin: [over('ocean'), sfx('waterRush'), sfx('rumble')], steps: [[sfx('wave'), shake(0.2)], [sfx('waterRush')], [sfx('wave')]],
        cam: reel([
          [0, () => john()],
          [0.12, by => sweep([0.7, 400, 70], [0.85, 450, 110], polar(0.45, 260, -10), polar(0.55, 270, -10), { by, fov: 55, roll: 0.1 })],
          [0.42, by => sweep([1.1, 620, 260], [0.9, 760, 330], [0, -30, 0], [0, -20, 0], { by, fov: 50 })],
          [0.75, () => john({ ang: -0.4, dist: 0.95 })],
          [0.86, by => sweep([0.5, 820, 300], [0.6, 880, 320], [0, -20, 0], [0, -20, 0], { by, fov: 48 })],
        ]) }),
      1: b => ({ ...b, time: 7, each: still, burst: 'ripple', scale: 0.5, begin: [heard, over('hills'), sfx('rise')], steps: [[sfx('rumble')], [sfx('grind')]],
        cam: reel([
          [0, () => john({ ang: 0.5, dist: 1.15, up: -0.12 })],
          [0.15, by => sweep([1.15, 430, 45], [1.3, 410, 60], polar(1.45, 280, 8), polar(1.5, 280, 12), { by, fov: 50 })],
          [0.55, by => sweep([1.9, 700, 110], [1.7, 760, 150], [0, 0, 0], [0, 0, 0], { by, fov: 48 })],
        ]) }),
      2: cmds(heard, cam(sweep([0.4, 850, 260], [0.65, 950, 330], [0, -20, 0], [0, -20, 0], { dur: 6, fov: 48 })), 4.5),
    },
  }),

  'dawn/sun': s => restage(s, {
    set: { ...inHeart, init: [{ vista: { ocean: 1, shore: 1 } }, place('me', [...HEART, 0])] },
    beats: {
      0: b => ({ ...b, time: 10, each: still, burst: 'ripple', scale: 0.5, begin: [over('sun'), sfx('groan')], steps: [[sfx('rumble'), shake(0.25)], [sfx('grind')], [post({ exposure: 1.15 }, 3)]],
        cam: reel([
          [0, () => john({ ang: -0.3 })],
          [0.12, by => sweep([VIEW + 0.5, 820, 150], [VIEW + 0.35, 800, 180], polar(SUN, 100, 20), polar(SUN, 100, 30), { by, fov: 48 })],
          [0.45, by => sweep([VIEW + 0.2, 330, 60], [VIEW + 0.15, 300, 75], polar(SUN, 200, 50), polar(SUN, 200, 60), { by, fov: 55, roll: -0.08 })],
          [0.65, () => john({ ang: 0.45, dist: 0.95 })],
          [0.78, by => sweep([VIEW + 0.3, 850, 240], [VIEW + 0.25, 880, 260], polar(SUN, 80, 20), polar(SUN, 80, 30), { by, fov: 48 })],
        ]) }),
      1: cmds(heard, cam(sweep([VIEW + 0.25, 880, 260], [VIEW + 0.1, 760, 200], polar(SUN, 80, 30), polar(SUN, 150, 60), { dur: 7, fov: 48 })), 4.5, { fade: 1, dur: 2, color: 0xfff4e0 }),
    },
  }),
};
