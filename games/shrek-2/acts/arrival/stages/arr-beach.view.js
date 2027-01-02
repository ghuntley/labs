import { setup, done, many, part } from '../art/stage.js';
import { terrain, water, sky, range } from '../art/land.js';
import { plant, scatter } from '../art/flora.js';
import { standIn, put, Decals } from '../art/dress.js';
import { terrain as H, shore, SEA, ROCKS } from './arr-beach.js';
import { smooth, fbm } from '../../../core/math.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-beach'), moon = S.variant === 'moon', r = S.rand;
  await sky(S);
  await terrain(S, { bounds: [-500, -300, 500, 500], focus: [-80, -70, 80, 70], cell: 1.2, height: H,
    layers: [{ set: 'sand', color: '#e0c898', scale: 5 }, { set: 'sand', color: '#a88c68', scale: 5, rough: 0.35, more: { wet: 0.8 } }, { set: 'grass', color: '#7a9a48', scale: 6 }],
    splat: (x, z, y) => [1 - smooth((y - SEA - 0.15) / 0.25), smooth((y - 2.5 + fbm(x / 8, z / 8, 2, 4) * 3) / 3)], more: { water: SEA } });
  await water(S, { kind: 'sea', pos: [0, SEA, -400], size: [2000, 2000], height: H, color: moon ? '#0a1a3a' : '#0c5a8a', shallow: moon ? '#2a4a7a' : '#50c8c0' });

  const rocks = [[], [], []];
  ROCKS.forEach(([x, z, s], i) => rocks[s > 3 ? 0 : i % 3].push([x, H(x, z), z, i * 1.7, s]));
  for (let i = 0; i < 40; i++) { const f = i % 2 ? 1 : -1, x = f * r.range(20, 60), z = shore(x) + r.range(-25, 10); rocks[1 + (i % 2)].push([x, H(x, z), z, i, r.range(0.8, 4)]); }
  rocks.forEach((l, i) => many(S, 'lib_rock' + i, l));
  many(S, 'lib_stack', [[-70, SEA, -90, 0.4, 1.6], [85, SEA, -130, 2, 2.2], [-150, SEA, -220, 1, 3.5]], { shadow: false });
  range(S, { r: 450, depth: 250, h: 120, y: 0, a0: 0.1, a1: 3.0, color: '#5a7a60', base: '#6a8a50', sharp: 1.2 });

  const back = (x, z) => z - shore(x) > 22 || Math.abs(x) > 30;
  await plant(S, 'palm', scatter(S, 26, [-60, -10, 60, 50], (x, z) => back(x, z) && H(x, z) > 0.5, { s: [0.8, 1.2], gap: 5 }));
  await plant(S, 'bush', scatter(S, 50, [-70, 0, 70, 70], (x, z) => back(x, z) && H(x, z) > 1, { s: [1, 2.2] }), { lo: true });
  S.cover('tallgrass', [-50, 10, 50, 50], { mask: (x, z) => z - shore(x) > 24 || Math.abs(x) > 24, density: 0.5, max: 1500, color: '#a8b060' });

  const on = (x, z, yaw = 0, s = 1) => [x, H(x, z), z, yaw, s];
  many(S, 'lib_wood', [on(-7, 4, 0.5), on(10, 8, 2, 1.2), on(-16, 10, 1), on(20, 14, 0.2, 1.4)]);
  const bits = n => Array.from({ length: n }, () => { const x = r.range(-20, 20); return on(x, shore(x) + r.range(1.5, 14), r() * 6, r.range(0.8, 1.6)); });
  many(S, 'lib_star', bits(14), { shadow: false }); many(S, 'lib_shell', bits(50), { shadow: false });
  if (!moon) {
    put(S, part(S.kit, 'lib_umbrella'), -3.6, H(-3.6, -2.2), -2.2, 0.4);
    put(S, part(S.kit, 'lib_castle'), -6.5, H(-6.5, -3.5), -3.5, 0.3, 0.8);
  } else S.light([0, 4, 5], '#a8c0ff', 14, 14, { haze: 0 });
  put(S, part(S.kit, 'lib_boat'), -12, H(-12, 2) - 0.1, 2, 0.8);
  const D = new Decals(); D.add('shadow', [-12, H(-12, 2) + 0.02, 2], 3, 5, 'up', 0.8, 0.4); await D.build(S);
  await standIn(S);
  return done(S);
}
