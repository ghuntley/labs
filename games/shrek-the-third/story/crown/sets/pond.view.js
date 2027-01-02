import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Nt from '../view/nature.js';
import { frog } from '../view/models2.js';
import { WATER, shore, BLUFF } from './pond.js';
const PI = Math.PI;

export const build = stage(async S => {
  const G = S.G, R = S.rand, stone = 'castle_stone*#a8a49c', trim = 'p#b4b0a8';
  const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const H = (x, z) => {
    const d = shore(x) - z; // >0 in water
    let y = d > -0.5 ? -2.2 * sm((d + 0.5) / 2.5) : 0;
    if (z < -34) y += 2.2 * sm((-34 - z) / 5) + Math.max(0, -z - 45) * 0.15;
    const out = Math.max(0, Math.abs(x) - 24, z - 40); y += out * 0.25 * (0.7 + Nt.fbm2(x * 0.05, z * 0.05, 3, 2)) ;
    const b = Math.hypot(x - BLUFF[0], z - BLUFF[2]); y = Math.max(y, BLUFF[1] * sm(1 - (b - 5) / 9) + (b < 5 ? 0 : 0));
    return y;
  };
  const g1 = Nt.rgb('#4a5e3a'), g2 = Nt.rgb('#5e6a44'), mud = Nt.rgb('#4a4034'), rock = Nt.rgb('#6a6660');
  Nt.ground(S, [-120, -120, 120, 120], H, (x, z, y, sl) => Nt.mixc(Nt.mixc(Nt.mixc(g1, g2, 0.5 + Nt.noise2(x * 0.15, z * 0.15)), mud, sm((-y + 0.1) * 3) * (y < -0.05 ? 1 : 0)), rock, sm(sl * 4 - 0.6)), { res: 120 });
  S.water({ kind: 'pond', y: WATER, pos: [0, WATER, -20], size: [90, 44], color: '#2a3a3a', ground: H });

  // paving
  G.span('flagstone*#9a968e', -2.5, -0.2, -3, 2.5, 0.03, 40, { b: 0 });
  G.span('flagstone*#9a968e', -13, -1.5, -5, 13, 0.025, 8, { b: 0 });
  // stone kerb along the shore
  for (let x = -24; x < 24; x += 1.5) { const z0 = shore(x), z1 = shore(x + 1.5), a = Math.atan2(-(z1 - z0), 1.5); G.box(stone, x + 0.75, -1.5, (z0 + z1) / 2 + 0.3, 1.6, 1.62, 0.9, { ry: a, b: 0.04 }); }
  G.box(trim, 0, -1, -5.3, 5, 0.85, 0.8);

  // memorial
  await S.glb('frogstatue', -10, 0, -1.5, 0.5, 1.05);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; Nt.flowers(G, -10 + Math.sin(a) * 3.1, 0, -1.5 + Math.cos(a) * 3.1, 0.4, ['#f4f0f4', '#c8a0d8', '#e8c0d0'], 6); }

  // fountain and choir riser
  await S.glb('fountain', -8, WATER - 0.3, -22, 0, 1.3);
  G.at(6, WATER, -16, -0.3, () => {
    for (let k = 0; k < 3; k++) { G.box(stone, 0, -1, -k * 0.7, 4.4 - k * 0.6, 1.3 + k * 0.35, 0.8); for (let i = 0; i < 7 - k; i++) frog(G, (i - (6 - k) / 2) * 0.55, 0.3 + k * 0.35, -k * 0.7, 1.5, i % 2 ? 'k#5a7a3a' : 'k#6a7a40'); }
    Nt.reeds(S, G, 0, 0, -2.4, 16, 2.6, 3); Nt.reeds(S, G, -1.5, 0, -2.2, 10, 2.2, 4); Nt.reeds(S, G, 1.5, 0, -2.2, 10, 2.2, 5);
  });
  for (let i = 0; i < 70; i++) { const x = R.range(-22, 22), z = R.range(-32, -6); if (Math.abs(x) < 2.5 && z > -22) continue; if (z > shore(x) - 1.5 || Math.hypot(x + 8, z + 22) < 6 || Math.hypot(x - 6, z + 16) < 3.5) continue; Nt.lilypad(G, x, WATER + 0.01, z, R.range(0.3, 0.7), R() < 0.3 ? R.pick(['#f4eef4', '#e8b8d0']) : null, R() * 6); }
  for (let i = 0; i < 26; i++) { const x = R.range(-26, 26); if (Math.abs(x) < 13) continue; Nt.reeds(S, G, x, WATER, shore(x) - 0.8, 8, 1.8, i + 10); }
  for (let i = 0; i < 16; i++) Nt.reeds(S, G, R.range(-25, 25), WATER, -34.5, 8, 2, i + 50);

  // garden
  Nt.hedge(S, G, 14, 6, 14, 22); Nt.hedge(S, G, -14, 9, -14, 23);
  for (const [x, z] of [[8, 22], [-8, 26]]) G.at(x, 0, z, PI, () => { G.box(trim, 0, 0.4, 0, 2, 0.12, 0.6); for (const s of [-0.7, 0.7]) G.box(trim, s, 0, 0, 0.2, 0.4, 0.5); });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) Nt.cypress(S, G, s * 11, 0, 10 + i * 5, 8 + (i % 2) * 2);
    for (let i = 0; i < 12; i++) Nt.flowers(G, s * 3.2, 0, 10 + i * 2.4, 0.5, ['#f0e8f0', '#b890c8', '#d8a0b8'], 8);
    for (let i = 0; i < 5; i++) Nt.tree(S, G, s * (i === 4 && s > 0 ? 17 : 18 + R() * 6), 0, (s > 0 && i > 2 ? -6 : 2) + i * 8, 9 + R() * 3, { color: R.pick(['#6a3a34', '#7a4a3a', '#5a4a3a']), n: 30 });
    for (let i = 0; i < 8; i++) Nt.bush(S, G, s * R.range(15, 22), 0, R.range(0, 38), R.range(0.8, 1.4), '#3e5a34');
    A.planter(G, s * 3.4, 0, 9, 1.5, ['#f4f0f4', '#c8a0d8']); A.planter(G, s * 3.4, 0, 30, 1.5, ['#f4f0f4', '#c8a0d8']);
  }
  for (let i = 0; i < 14; i++) { const x = -30 + i * 4.6; if (i % 2) Nt.cypress(S, G, x, H(x, -40), -40, 11); else Nt.tree(S, G, x, H(x, -43), -43, 10, { color: '#6a3e36', n: 22 }); }
  for (const s of [-1, 1]) Nt.willow(S, G, s * 22, 0, shore(s * 22) + 2, 10, { color: '#5a6a44' });
  A.balustrade(G, trim, -26, -38, 26, -38, H(0, -38) - 0.2, 1.2);
  // mourners
  const spots = []; for (let i = 0; i < 160; i++) { const x = R.range(-12, 12), z = R.range(1, 7.5); if (Math.abs(x) < 2.2 || Math.hypot(x + 10, z + 1.5) < 4.5 || (Math.abs(x) < 7 && z < 3)) continue; spots.push([x, 0.03, z, PI + x * 0.03]); }
  S.crowd(70, 'nobles', spots, 'mourn', { name: 'crowd', colors: ['#1c1a20', '#2a2630', '#24222a', '#332c38'], colors2: ['#4a4450', '#6a6470', '#3a3640'] });
  // bluff, castle, hills
  for (let i = 0; i < 10; i++) { const a = i * 0.7; A.rock(G, BLUFF[0] + Math.sin(a) * 9, H(BLUFF[0] + Math.sin(a) * 9, BLUFF[2] + Math.cos(a) * 9) - 1, BLUFF[2] + Math.cos(a) * 9, 2.5, 'r#6a6660'); }
  Nt.deadTree(G, BLUFF[0] + 4, BLUFF[1], BLUFF[2] - 3, 8);
  await S.glb('castle', 20, 6, -130, 0.2, 1);
  G.box(stone, 20, -5, -125, 140, 12, 60, { b: 0 });
  Nt.hills(S, { r: 200, h: 60, color: '#4a5448' });
  Nt.farForest(S, G, 120, r => { const a = r() * 6.28, d = r.range(45, 110), x = Math.sin(a) * d, z = Math.cos(a) * d; return z < -80 && Math.abs(x - 20) < 70 ? null : [x, H(x, z), z]; }, { cols: ['#3a4a34', '#5a3e36', '#44503a'] });
  for (let i = 0; i < 14; i++) Nt.decal(S, i % 3 ? 'leaves' : 'moss', R.range(-10, 10), 0.03, R.range(-2, 30), R.range(1.5, 3));
  S.volume({ type: 'fog', pos: [0, 0.5, -20], size: [40, 2, 24], intensity: 0.6 });
});
