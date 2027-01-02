// The island prison.
import { setup, done, halos } from './base.js';
import { ISLE, terrain } from '../stages/isle.js';

export async function build(ctx) {
  const S = await setup(ctx, 'isle'), { R, rand } = S;
  // The causeway and yard are masonry; keep the ground out from under them.
  const ground = (x, z) => (Math.abs(x) < 3.2 && z > 27 && z < 57.5 ? -9 : Math.abs(x) < 17.6 && z > -30.6 && z < 27.6 ? -0.3 : terrain(x, z));
  S.add(R.terrain({ bounds: [-90, -60, 90, 160], height: ground, cell: 1.5, extend: 300, water: ISLE.water,
    outer: (x, z, d) => (z > 60 ? terrain(Math.max(-79, Math.min(79, x)), Math.min(z, 199)) + d * 0.1 : -12),
    layers: [{ material: 'grass_dry', tint: '#4a5038' }, { material: 'dirt', path: [[0, 58], [2, 70], [8, 90], [10, 160]], width: 5, wobble: 0.8 }, { material: 'rock', tint: '#55555a', mask: (x, z) => (z < 50 ? 1 : 0) }, { material: 'rock', tint: '#5a5a5e', slope: 28 }] }));
  S.add(R.water({ kind: 'sea', pos: [0, ISLE.water, 0], size: [1600, 1600], color: '#08121f', shallow: '#1a3040', waves: 0.18, chop: 0.5, foam: 0.35 }));
  S.bind('hatch', 'hatch');

  const H = [];
  const fire = (p, i = 30, r = 16, o) => { S.light(p, '#ff8a3a', i, r, { flicker: 0.3, ...o }); H.push([...p, 1.8, '#ff8030']); };
  for (const s of [-1, 1]) { fire([s * 4, 4.7, 27.8], 40, 18, { priority: 1.5 }); fire([s * 5.5, 1.8, 61], 25, 14); fire([s * 3.8, 2.2, -4.6], 40, 18); }
  fire([-9, 1.9, -6.5], 25, 14); fire([6.5, 1.9, -6.8], 25, 14);
  fire([15.2, 5.6, -4.6], 25, 12); fire([9, 7.1, -4.6], 25, 12);
  for (const p of [[-9.6, 2.6, -1.6], [-2.8, 3.5, 36], [2.8, 3.5, 44.5], [-2.8, 3.5, 44.5], [2.8, 3.5, 53]]) { S.light(p, '#ffa040', 16, 12, { flicker: 0.1 }); H.push([...p, 1.2, '#ffa040']); }
  S.add(halos(R, H, { k: 0.4 }));

  S.vol({ kind: 'fog', pos: [0, ISLE.water, 30], size: [140, 4, 120], density: 0.1, color: '#6070a0' });
  S.cover('drygrass', [-30, 60, 30, 90], { density: 0.5, avoid: [[-3, 55, 6, 90]] });
  S.cover('weeds', [[-17, -6, -15, 27], [15, -6, 17, 27]], { height: 0, density: 0.4 });

  const D = [];
  for (let i = 0; i < 10; i++) D.push({ kind: i % 3 ? 'grime' : 'puddle', pos: [rand.range(-14, 14), 0.012, rand.range(-5, 25)], size: rand.range(2, 4), opacity: 0.6, drape: false });
  for (let i = 0; i < 4; i++) D.push({ kind: 'cracks', pos: [rand.range(-12, 12), 0.012, rand.range(0, 24)], size: 3, drape: false });
  D.push({ kind: 'poster', pos: [-10.05, 2.2, -3.2], normal: [1, 0, 0], size: 0.6 });
  S.decals(D);
  return done(S);
}
