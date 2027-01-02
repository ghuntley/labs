import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { roadX, height } from './woods.js';

export const build = stage(async S => {
  const G = S.G, R = S.rand, a = Nt.rgb('#3a4a2e'), b = Nt.rgb('#4a4a30'), d = Nt.rgb('#6a5440');
  Nt.ground(S, [-90, -90, 90, 190], height, (x, z) => { const k = Math.max(0, 1 - Math.max(0, Math.abs(x - roadX(z)) - 3.5 - Nt.noise2(x * 0.3, z * 0.3)) / 2.5), y = Math.max(0, 1 - Math.max(0, Math.hypot(x - 3, z + 12) - 7) / 4); return Nt.mixc(Nt.mixc(a, b, 0.5 + Nt.noise2(x * 0.1, z * 0.1)), d, Math.max(k, y)); }, { res: 90, mat: 'forest_floor' });
  await S.glb('appleinn', 0, 0, -20, 0);
  S.light([3.5, 2.5, -14.5], '#ff8a30', 40, 16, { flicker: 'fire' }); S.light([-4, 2.5, -15.5], '#ff8a30', 20, 12);
  S.glow([3.5, 1.6, -16], 6, '#ff8030', 0.4); S.glow([-6, 2.5, -17.2], 3, '#ff8030', 0.3); S.glow([-2.5, 2.5, -17.2], 3, '#ff8030', 0.3);
  G.at(-4.2, 0, -17.3, 0, () => { G.box('w#3a2416', 0, 3.85, 0.05, 4.6, 0.9, 0.1); S.pic(0, 3.9, 0.11, 4.4, 0.8, Pt.sign('The Poisoned Apple', { bg: '#2a1a14', fg: '#d8a050' }), { px: 384 }); });
  // hitching rail, barrels, fence
  G.at(11, 0, -10, Math.PI / 2, () => { for (const s of [-1.5, 1.5]) G.box('w#4a3424', s, 0, 0, 0.15, 1.2, 0.15); G.box('w#5a4030', 0, 1.05, 0, 3.4, 0.12, 0.12); });
  A.barrel(G, 8, 0, -17); A.barrel(G, 8.8, 0, -17.6); A.barrel(G, 8.3, 1, -17.2, 0.8); A.crate(G, -9, 0, -16, 1.1, 0.3); A.crate(G, -10.2, 0, -15.6, 0.9, -0.2);
  for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, z = 4 + (i >> 1) * 6.5, x = roadX(z) + s * 7; G.box('w#4a3a2c', x, -0.2, z, 0.2, 1.5, 0.2, { rz: R.range(-0.15, 0.15) }); if (i % 6 < 2) { G.cyl('w#4a3a2c', x, 0, z, 0.08, 3, { seg: 5 }); G.box('E#ff9a40', x - s * 0.4, 2.4, z, 0.2, 0.3, 0.2, { b: 0 }); G.box('w#4a3a2c', x - s * 0.2, 2.8, z, 0.6, 0.08, 0.08, { b: 0 }); S.glow([x - s * 0.4, 2.55, z], 3, '#ff9030', 0.5); if (i % 12 < 2) S.light([x - s * 0.5, 2.5, z], '#ff9030', 18, 14, { flicker: 'candle' }); } }
  // gnarled trees
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1, z = -30 + (i >> 1) * 5 + R() * 3, x = roadX(z) + s * R.range(10, 26); if (Math.hypot(x, z + 14) < 24) continue;
    const y = height(x, z);
    if (i % 3 === 0) Nt.deadTree(G, x, y, z, R.range(8, 13), { bark: 'b#4a4038' }); else Nt.tree(S, G, x, y, z, R.range(10, 15), { color: R.pick(['#2e4a2e', '#3a4a2a', '#2a3e30']), bark: 'b#4a4038', n: 20 });
  }
  for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1, z = R.range(-10, 140), x = roadX(z) + s * R.range(6, 16), y = height(x, z); if (i % 4 === 0) A.rock(G, x, y - 0.2, z, R.range(0.6, 1.6), 'r#5a5a58'); else if (i % 4 === 1) Nt.mushrooms(G, x, y, z, 1.6, 'e#60c0a0'); else Nt.fern(S, G, x, y, z, R.range(1, 1.8), '#3a5a30'); }
  Nt.farForest(S, G, 200, r => { const x = r.range(-90, 90), z = r.range(-90, 180); return Math.abs(x - roadX(z)) < 24 && z > -35 ? null : [x, height(x, z), z]; }, { h: 18, cols: ['#22342a', '#2a3a2a', '#1e2e28'], pine: 0.7 });
  Nt.hills(S, { r: 220, h: 70, z: 50, color: '#2a3438' });
  for (const z of [20, 60, 100]) S.volume({ type: 'fog', pos: [roadX(z), 1.5, z], size: [30, 3, 30], intensity: 0.8 });
});
