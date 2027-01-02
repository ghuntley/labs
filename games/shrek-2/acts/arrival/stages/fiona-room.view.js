import { setup, done, placeAll, bindProp, ambience } from '../art/stage.js';
import { vista } from '../art/vista.js';
import { flame, halos, shaft, motes, Decals } from '../art/dress.js';

const LOOK = {
  day: { mood: 'day', amb: { sky: '#fff0e0', ground: '#806050', fill: 1.1, env: 0.6, sun: 2.2 }, key: '#fff0d8', lamp: 6 },
  morning: { mood: 'morning', amb: { sky: '#fff4e4', ground: '#907058', fill: 1.2, env: 0.6, sun: 2.6, sunColor: '#ffe8c8' }, key: '#ffe8c8', lamp: 3 },
  evening: { mood: 'dusk', amb: { sky: '#b890a8', ground: '#40283a', fill: 0.5, env: 0.25, sun: 0.25, sunColor: '#ffb890' }, key: '#ffb880', lamp: 16 },
  night: { mood: 'night', amb: { sky: '#7090c0', ground: '#202838', fill: 0.6, env: 0.25, sun: 0.9, sunColor: '#90b0ff' }, key: '#7a9ae0', lamp: 5 },
};

export async function build(ctx) {
  const S = await setup(ctx, 'fiona-room'), L = LOOK[S.variant] || LOOK.day, dark = L.mood === 'night' || L.mood === 'dusk';
  placeAll(S.kit, S.root); bindProp(S, 'diary');
  ambience(S, L.amb);
  await vista(S, { mood: L.mood, y: -32, moon: dark ? [-120, 110, -420, 45] : null });
  S.light([0, 3.4, 0.3], dark ? '#ffc890' : '#fff0e0', dark ? (L.mood === 'night' ? 5 : 14) : 10, 16);
  S.light([0, 3, -4], L.key, 14, 12);
  S.light([-1, 0.8, 3.6], '#ff9040', L.mood === 'morning' ? 4 : 12, 8, { flicker: 0.3 });
  S.light([4.6, 1.8, -1.5], '#ffc8a0', L.lamp, 7);
  S.light([-11, 3, 2], '#ffb870', 14, 12);
  S.light([0, 4, -10], dark ? '#8098e0' : '#fff4e0', 10, 14, { haze: 0.2 });
  if (L.mood !== 'morning') await flame(S, [-1, 0.1, 4.65], 0.9, 0.75);
  halos(S, [[0, 4.1, 0.3, 1.6], [5.6, 1.2, -3.35, 0.7], [5.6, 1.2, 0.35, 0.7], [0.15, 1.9, 4.6, 0.6]], { k: dark ? 0.35 : 0.12 });
  if (L.mood !== 'dusk') { shaft(S, [0, 3.4, -5.5], [0.6, 0, -1.5], 1.1, 1.8, L.mood === 'night' ? '#8aa8ff' : '#fff0d0', L.mood === 'night' ? 0.1 : 0.07); motes(S, { n: 80, center: [0, 2, -2.5], size: [5, 3.5, 5], px: 0.025, k: 0.5 }); }
  const D = new Decals(); D.add('shadow', [4.3, 0.01, -1.5], 4, 3.6, 'up', 0, 0.6).add('shadow', [-4.5, 0.01, -4.4], 3, 1.6, 'up', 0, 0.6).add('scorch', [-1, 1.0, 4.28], 1.6, 0.8, Math.PI, 0, 0.25); await D.build(S);
  return done(S, { cache: true, doors: { door: { double: true, swing: 1 }, balcony_doors: { double: true, swing: 1 } } });
}
