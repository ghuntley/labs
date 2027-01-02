import { setup, done, placeAll } from '../art/stage.js';
import { sky, water, range } from '../art/land.js';
import { standIn, halos, flame, motes, Decals } from '../art/dress.js';
import { LAVA } from './arr-keep.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-keep');
  placeAll(S.kit, S.root);
  await sky(S);
  await water(S, { kind: 'lava', pos: [0, LAVA, 0], size: [500, 500], depth: 5 });
  range(S, { r: 260, depth: 200, h: 140, y: LAVA - 5, color: '#3a3448', base: '#5a2a30', sharp: 2, seed: 8, freq: 4 });

  // lava underlight
  for (const [x, z] of [[0, 15], [-14, 12], [14, 18], [0, 4], [0, 26]]) S.light([x, LAVA + 8, z], '#ff5a20', 220, 36, { flicker: 0.15, haze: 0.4 });
  S.volume({ kind: 'glow', pos: [0, LAVA + 4, 15], radius: 30, color: '#ff5020', intensity: 0.5 });
  // braziers and torches
  for (const s of [-1, 1]) { await flame(S, [s * 4.8, 9.4, -16.5], 1.1, 1.4); S.light([s * 4.8, 11, -16], '#ff8a40', 40, 18, { flicker: 0.3 }); }
  for (const z of [-39.5, -35.5]) S.light([-9.4, 24.6, z], '#ff9040', 14, 10, { flicker: 0.3 });
  S.light([0, 16, -12], '#a8a0ff', 60, 30, { haze: 0 });
  S.light([8, 26, -30], '#a8a0ff', 50, 30, { haze: 0 });
  halos(S, [[-17 + Math.sin(0.3) * 7, 65.5, -39 + Math.cos(0.3) * 7, 6, '#ffb040'], [-4.8, 10.2, -16.5, 2], [4.8, 10.2, -16.5, 2], [0, LAVA + 2, 15, 30, '#ff4010'], [-25, LAVA + 2, 10, 30, '#ff4010'], [25, LAVA + 2, 20, 30, '#ff4010']], { k: 0.35, flicker: 0.1 });
  motes(S, { n: 200, center: [0, 5, 15], size: [50, 30, 30], color: '#ff7a30', px: 0.15, vel: [0.5, 2.5, 0.2], wobble: 1, k: 1.4 });

  await water(S, { kind: 'pond', pos: [-10.4, 8.04, -16], radius: 1.05, depth: 0.2, reflect: 1 });
  const D = new Decals();
  for (let i = 0; i < 14; i++) D.add(i % 2 ? 'scorch' : 'crack', [S.rand.range(-12, 7), 8.01, S.rand.range(-32, -6)], S.rand.range(2, 5), undefined, 'up', i, 0.5);
  for (const z of [-12, -22]) for (const x of [-6, 6]) D.add('shadow', [x, 8.01, z], 4.5, 4.5, 'up', 0, 0.6);
  await D.build(S);
  await standIn(S);
  return done(S, { doors: { towerdoor: { swing: -1 } } });
}
