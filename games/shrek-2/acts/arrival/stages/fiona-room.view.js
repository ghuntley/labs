import { setup, done, placeAll, bindProp, ambience } from '../art/stage.js';
import { vista, outdoors } from '../art/vista.js';
import { standIn, halos, shaft, motes, Decals } from '../art/dress.js';

const LOOK = {
  day: { mood: 'day', amb: { sky: '#fff0e0', ground: '#806050', fill: 1.1, env: 0.6, sun: 2.2 }, key: '#fff0d8', lamp: 6 },
  morning: { mood: 'morning', amb: { sky: '#fff4e4', ground: '#907058', fill: 1.2, env: 0.6, sun: 2.6, sunColor: '#ffe8c8' }, key: '#ffe8c8', lamp: 3 },
  evening: { mood: 'night', amb: { sky: '#b890a8', ground: '#40283a', fill: 0.5, env: 0.25, sun: 0.25, sunColor: '#ffb890' }, key: '#8098e8', lamp: 12, eve: true },
  night: { mood: 'night', amb: { sky: '#7090c0', ground: '#202838', fill: 0.6, env: 0.25, sun: 0.9, sunColor: '#90b0ff' }, key: '#7a9ae0', lamp: 5 },
};

export async function build(ctx) {
  const S = await setup(ctx, 'fiona-room'), L = LOOK[S.variant] || LOOK.day, dark = L.mood === 'night';
  const P = placeAll(S.kit, S.root); bindProp(S, 'diary');
  S.lamps(dark ? 1 : 0, 1.2);
  ambience(S, L.amb);
  if (dark) {
    outdoors(S, P.outside, { sky: '#5a6c98', ground: '#181a28', k: 0.09, key: '#98a8d8', keyK: 0.14, dir: [-0.4, 0.5, -0.7], keep: 0.08 });
    S.tick((dt, t, g) => P.outside.userData.relight?.(!/moonlit/.test(g.lighting || ''), dt || 1));
  }
  await vista(S, { mood: L.mood, y: -32, moon: dark ? [-120, 110, -420, 45] : null, ...(dark ? { fill: 0.06, dim: 0.3 } : {}) });
  if (L.eve) S.light([0, 3.6, 0.3], '#ffd0b0', 24, 10, { target: [0, 0, 0.3], angle: 1.0, haze: 0.05 });
  else S.light([0, 3.5, 0.3], dark ? '#ffd0a8' : '#fff0e0', dark ? 5 : 10, 14, { haze: 0.1 });
  S.light([0, 3, -4.2], L.key, dark ? 8 : 14, 10, { kind: 'window', haze: 0.1 });
  S.light([-1, 0.8, 3.7], '#ff9040', L.mood === 'morning' ? 4 : 10, 7, { kind: 'fire', flicker: 0.3 });
  S.light([4.8, 1.7, -1.5], '#ffcca8', L.lamp, 7, { kind: 'lamp' });
  S.light([-11, 2.8, 2], '#ffc088', 12, 12);
  S.light([-2, 4, -11], dark ? '#98a8e0' : '#fff4e0', dark ? 8 : 10, 14, { kind: dark ? 'moon' : 'window', haze: 0.15 });
  await standIn(S);
  halos(S, S.kit.extras.glows || [], { k: dark ? 0.25 : 0.1, flicker: 0.05 });
  if (!L.eve) { shaft(S, [0, 3.4, -5.5], [0.6, 0, -1.5], 1.1, 1.8, dark ? '#8aa8ff' : '#fff0d0', dark ? 0.1 : 0.07); motes(S, { n: 80, center: [0, 2, -2.5], size: [5, 3.5, 5], px: 0.025, k: 0.5 }); }
  else shaft(S, [0, 3.4, -5.5], [0.4, 0, -2], 1.1, 1.6, '#7088e0', 0.04);
  const D = new Decals(); D.add('shadow', [4.3, 0.01, -1.5], 4, 3.6, 'up', 0, 0.6).add('shadow', [-4.5, 0.01, -4.4], 3, 1.6, 'up', 0, 0.6).add('scorch', [-1, 1.12, 4.29], 1.6, 0.4, Math.PI, 0, 0.2); await D.build(S);
  return done(S, { cache: true, doors: { door: { double: true, swing: 1 }, balcony_doors: { double: true, swing: 1 } } });
}
