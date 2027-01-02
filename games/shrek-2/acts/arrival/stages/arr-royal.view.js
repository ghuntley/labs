import { setup, done, placeAll } from '../art/stage.js';
import { vista } from '../art/vista.js';
import { standIn, halos, Decals } from '../art/dress.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-royal');
  placeAll(S.kit, S.root); S.lamps(0.8, 1.2);
  await vista(S, { mood: 'night', y: -32, hills: 90, fill: 0.06 });
  S.light([-1.5, 4, 0], '#ffc890', 22, 16, { haze: 0.2 });
  S.light([-5.6, 0.9, 0], '#ff8a40', 18, 9, { flicker: 0.3 });
  S.light([4, 3, 0], '#ffd0a0', 12, 9, { haze: 0 });
  for (const z of [-2.5, 2.5]) S.light([6.2, 1.8, z], '#ffc080', 5, 6);
  S.light([-2, 4, -12], '#90a8ff', 30, 18, { haze: 0.1, always: true });
  S.light([-2, 3, -7.5], '#ffc890', 8, 8, { haze: 0 });
  halos(S, [[-1.5, 4.55, 0, 1.6], [6.4, 1.65, -2.5, 0.8], [6.4, 1.65, 2.5, 0.8], [-6.3, 0.6, 0, 1.8, '#ff8030']], { k: 0.3 });
  const D = new Decals(); D.add('shadow', [5.2, 0.31, 0], 4.5, 4.2, 'up', 0, 0.5).add('shadow', [-3, 0.01, 5.4], 3.4, 1.8, 'up', 0, 0.5).add('scorch', [-6.08, 1.25, 0], 1.8, 0.6, Math.PI / 2, 0, 0.25); await D.build(S);
  await standIn(S);
  return done(S, { cache: true, doors: { doors: { double: true, swing: 1 } } });
}
